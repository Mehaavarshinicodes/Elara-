import * as THREE from 'three';
import retailStorePlateUrl from '../assets/images/retail_store_plate_1795617376602.jpg';
import {
  CctvDetectionBox,
  CctvFrameSnapshot,
  CctvInferenceProvider,
  CctvVideoPipeline,
} from './cctvVideoPipeline';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function formatClockTime(sec: number): string {
  const total = Math.floor(sec) % 60;
  const mins = Math.floor(sec / 60) % 60;
  return `14:22:${String(10 + mins).padStart(2, '0')}:${String(total).padStart(2, '0')}`;
}

function formatClipDuration(sec: number, loopSec = 18): string {
  const cur = Math.floor(sec % loopSec);
  return `00:${String(cur).padStart(2, '0')} / 00:${String(loopSec).padStart(2, '0')}`;
}

function drawFooterBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  vidH: number,
  totalH: number,
  accentHex: string,
  leftText: string,
  rightText: string,
  progressRatio?: number,
) {
  const barH = totalH - vidH;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, vidH, w, barH);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, vidH, 5, barH);

  if (typeof progressRatio === 'number') {
    const trackY = vidH + 4;
    const trackW = w - 24;
    ctx.fillStyle = '#334155';
    ctx.fillRect(12, trackY, trackW, 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(12, trackY, Math.max(4, Math.round(trackW * Math.max(0, Math.min(1, progressRatio)))), 4);
  }

  const textY = typeof progressRatio === 'number' ? vidH + barH - 10 : vidH + Math.round(barH * 0.65);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText(leftText, 14, textY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(rightText, w - 12, textY);
  ctx.textAlign = 'left';
}

function drawTopOsdBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg = 'rgba(15, 23, 42, 0.78)',
  fg = '#f8fafc',
) {
  ctx.save();
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  const tw = ctx.measureText(text).width + 14;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, tw, 20, 4);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.fillText(text, x + 7, y + 13);
  ctx.restore();
}

function drawCvDetectionBox(
  ctx: CanvasRenderingContext2D,
  det: CctvDetectionBox,
  vidW: number,
  vidH: number,
  showTrackId: boolean,
  offsetX = 0,
  offsetY = 0,
) {
  const x = offsetX + det.x * vidW;
  const y = offsetY + det.y * vidH;
  const w = det.w * vidW;
  const h = det.h * vidH;

  const colorMap: Record<CctvDetectionBox['label'], string> = {
    CUSTOMER: '#2563eb',
    WORKER: '#0d9488',
    FACE: '#f59e0b',
    'SHOPPING CART': '#0284c7',
  };
  const col = colorMap[det.label];

  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = det.isSensitive ? 2.4 : 2.0;
  ctx.strokeRect(x, y, w, h);

  const tick = Math.min(9, Math.max(4, Math.min(w, h) * 0.28));
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(x, y + tick);
  ctx.lineTo(x, y);
  ctx.lineTo(x + tick, y);
  ctx.moveTo(x + w - tick, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + tick);
  ctx.moveTo(x, y + h - tick);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + tick, y + h);
  ctx.moveTo(x + w - tick, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - tick);
  ctx.stroke();

  if (det.isSensitive) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fillRect(x, y, w, h);
  }

  let labelText = `${det.label} ${det.confidence.toFixed(2)}`;
  if (showTrackId && !det.isSensitive) {
    labelText =
      det.label === 'WORKER'
        ? `WORKER ${det.confidence.toFixed(2)} · UNIFORM`
        : `${det.label} ${det.confidence.toFixed(2)} · ${det.trackId}`;
  }

  ctx.font = '700 10px "IBM Plex Mono", monospace';
  const tw = ctx.measureText(labelText).width + 8;
  // Place FACE tags above the head box, and role/cart tags neatly below their boxes so labels never collide
  const tagY = det.isSensitive
    ? Math.max(offsetY + 2, y - 15)
    : Math.min(offsetY + vidH - 15, y + h + 2);
  const clampedX = Math.max(offsetX + 2, Math.min(offsetX + vidW - tw - 2, x));
  ctx.fillStyle = col;
  ctx.fillRect(clampedX, tagY, tw, 13.5);
  ctx.fillStyle = det.label === 'FACE' ? '#0f172a' : '#ffffff';
  ctx.fillText(labelText, clampedX + 4, tagY + 10);
  ctx.restore();
}

export interface ProceduralTexturePack {
  floorGrid: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  liveFeed: THREE.CanvasTexture;
  uploadThumb: THREE.CanvasTexture;
  processingFrame: THREE.CanvasTexture;
  processingMonitor: THREE.CanvasTexture;
  intelligenceFrame: THREE.CanvasTexture;
  protectionBeforeAfter: THREE.CanvasTexture;
  outputStream: THREE.CanvasTexture;
  outputReport: THREE.CanvasTexture;
  analyticsScreen: THREE.CanvasTexture;
  moduleLabels: Record<string, THREE.CanvasTexture>;
  setInferenceProvider: (provider: CctvInferenceProvider) => void;
  updateLiveTextures: (
    videoTimeSec: number,
    activeStageIndex: number | null,
    stageProgress: number,
    isSoftwareGl: boolean,
  ) => void;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const created: THREE.Texture[] = [];
  const register = (tex: THREE.CanvasTexture) => {
    created.push(tex);
    return tex;
  };

  // 1. Subtle architectural studio floor grid
  const [gridCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#eef1f6';
  gCtx.fillRect(0, 0, 512, 512);
  gCtx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
  gCtx.lineWidth = 1.5;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  gCtx.fillStyle = 'rgba(71, 85, 105, 0.36)';
  for (let x = 0; x <= 512; x += step) {
    for (let y = 0; y <= 512; y += step) {
      gCtx.beginPath();
      gCtx.arc(x, y, 2.2, 0, Math.PI * 2);
      gCtx.fill();
    }
  }
  const floorGrid = register(finalizeTexture(gridCanvas, maxAnisotropy, true));
  floorGrid.wrapS = THREE.RepeatWrapping;
  floorGrid.wrapT = THREE.RepeatWrapping;
  floorGrid.repeat.set(16, 12);

  // 2. Soft radial contact shadow disc
  const [shadowCanvas, sCtx] = makeCanvas(256, 256);
  const rad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  rad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  rad.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
  rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sCtx.fillStyle = rad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = register(finalizeTexture(shadowCanvas, maxAnisotropy, true));

  let pipelineRef: CctvVideoPipeline | null = null;

  // 3. Stage 1A: Live Retail Camera Monitor (512x324)
  const [liveCanvas, lCtx] = makeCanvas(512, 324);
  const liveFeed = register(finalizeTexture(liveCanvas, maxAnisotropy, true));

  // 4. Stage 1B: Recorded Store Clip Upload Monitor (512x324)
  const [upCanvas, uCtx] = makeCanvas(512, 324);
  const uploadThumb = register(finalizeTexture(upCanvas, maxAnisotropy, true));

  // 5A. Stage 2: Sliding 3D Frame Wafer Texture (512x288)
  const [procWaferCanvas, pwCtx] = makeCanvas(512, 288);
  const processingFrame = register(finalizeTexture(procWaferCanvas, maxAnisotropy, true));

  // 5B. Stage 2: Retail Video Processing Monitor (512x324)
  const [procMonCanvas, pmCtx] = makeCanvas(512, 324);
  const processingMonitor = register(finalizeTexture(procMonCanvas, maxAnisotropy, true));

  // 6. Stage 3: Privacy Intelligence Engine Monitor (640x404)
  const [intelCanvas, iCtx] = makeCanvas(640, 404);
  const intelligenceFrame = register(finalizeTexture(intelCanvas, maxAnisotropy, true));

  // 7. Stage 4: Privacy Protection Before/After Monitor (640x404)
  const [protCanvas, prCtx] = makeCanvas(640, 404);
  const protectionBeforeAfter = register(finalizeTexture(protCanvas, maxAnisotropy, true));

  // 8. Stage 5A: Privacy-Safe Output Stream Monitor (512x324)
  const [outCanvas, oCtx] = makeCanvas(512, 324);
  const outputStream = register(finalizeTexture(outCanvas, maxAnisotropy, true));

  // 9. Stage 5B: Privacy Audit Report Tablet (360x440)
  const [repCanvas, rCtx] = makeCanvas(360, 440);
  const outputReport = register(finalizeTexture(repCanvas, maxAnisotropy, true));

  // 10. Stage 6: Retail Intelligence & Analytics Monitor (512x324)
  const [anCanvas, aCtx] = makeCanvas(512, 324);
  const analyticsScreen = register(finalizeTexture(anCanvas, maxAnisotropy, true));

  // 11. 3D Module Pedestal Label Plaques
  const labelSpecs: Array<[string, string, string, string]> = [
    ['live-camera', 'STAGE 1A', 'LIVE CAMERA', '#2563eb'],
    ['video-upload', 'STAGE 1B', 'VIDEO UPLOAD', '#0ea5e9'],
    ['video-processing', 'STAGE 2', 'VIDEO PROCESSING', '#0284c7'],
    ['privacy-intelligence', 'STAGE 3 · CORE AI', 'PRIVACY INTELLIGENCE', '#4f46e5'],
    ['privacy-protection', 'STAGE 4', 'PRIVACY PROTECTION', '#0d9488'],
    ['privacy-output', 'STAGE 5', 'PRIVACY-SAFE OUTPUT', '#0f766e'],
    ['analytics-report', 'STAGE 6', 'ANALYTICS REPORT', '#6366f1'],
  ];

  const moduleLabels: Record<string, THREE.CanvasTexture> = {};
  for (const [id, kicker, title, accent] of labelSpecs) {
    const [lc, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(4, 4, 504, 120, 16);
    ctx.fill();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(22, 24, 10, 80, 5);
    ctx.fill();

    ctx.fillStyle = '#ccc4f9';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText(kicker, 48, 50);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 33px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(title, 48, 94);

    moduleLabels[id] = register(finalizeTexture(lc, maxAnisotropy, true));
  }

  const drawLiveMonitor = (pipe: CctvVideoPipeline, snap: CctvFrameSnapshot) => {
    const w = 512;
    const vh = 288;
    lCtx.drawImage(pipe.sourceCanvas, 0, 0, w, vh);

    drawTopOsdBadge(lCtx, 10, 10, 'CAM-02 · AISLES & CHECKOUT');
    drawTopOsdBadge(lCtx, w - 160, 10, formatClockTime(snap.timestampSec));

    const recOn = Math.floor(snap.timestampSec * 2) % 2 === 0;
    lCtx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    lCtx.beginPath();
    lCtx.roundRect(10, vh - 28, 60, 20, 4);
    lCtx.fill();
    lCtx.fillStyle = recOn ? '#ef4444' : '#7f1d1d';
    lCtx.beginPath();
    lCtx.arc(22, vh - 18, 4.5, 0, Math.PI * 2);
    lCtx.fill();
    lCtx.fillStyle = '#f8fafc';
    lCtx.font = '700 10px "IBM Plex Mono", monospace';
    lCtx.fillText('REC', 32, vh - 14);

    drawFooterBar(
      lCtx,
      w,
      vh,
      324,
      '#2563eb',
      'RETAIL STORE LIVE FEED · 1080P',
      `30 FPS · F#${String(snap.frameIndex % 9999).padStart(4, '0')}`,
    );
    liveFeed.needsUpdate = true;
  };

  const drawUploadMonitor = (pipe: CctvVideoPipeline, snap: CctvFrameSnapshot) => {
    const w = 512;
    const vh = 288;
    uCtx.drawImage(pipe.sourceCanvas, 0, 0, w, vh);

    drawTopOsdBadge(uCtx, 10, 10, 'CLIP: STORE_AISLE_CAM02.MP4');
    drawTopOsdBadge(uCtx, w - 122, 10, 'PLAYING 1.0x', 'rgba(14, 165, 233, 0.85)');

    uCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    uCtx.fillRect(w - 86, vh - 54, 76, 44);
    uCtx.drawImage(pipe.sourceCanvas, w - 84, vh - 52, 72, 40);
    uCtx.strokeStyle = '#38bdf8';
    uCtx.lineWidth = 1.5;
    uCtx.strokeRect(w - 84, vh - 52, 72, 40);

    const loopProgress = (snap.timestampSec % 18) / 18;
    const frameInClip = Math.floor(loopProgress * 540);
    drawFooterBar(
      uCtx,
      w,
      vh,
      324,
      '#0ea5e9',
      `FRM ${String(frameInClip).padStart(3, '0')}/540`,
      formatClipDuration(snap.timestampSec, 18),
      loopProgress,
    );
    uploadThumb.needsUpdate = true;
  };

  const drawProcessingOutputs = (
    pipe: CctvVideoPipeline,
    snap: CctvFrameSnapshot,
    isActiveStage: boolean,
    stageProgress: number,
  ) => {
    pwCtx.drawImage(pipe.sourceCanvas, 0, 0, 512, 288);
    drawTopOsdBadge(
      pwCtx,
      10,
      10,
      `FRAME #${String(snap.frameIndex % 9999).padStart(4, '0')} · EXTRACTED`,
      'rgba(2, 132, 199, 0.9)',
    );
    processingFrame.needsUpdate = true;

    const w = 512;
    pmCtx.fillStyle = '#0b1120';
    pmCtx.fillRect(0, 0, w, 324);

    // Top extracted hero frame with animated CV extraction scan-line
    const frameW = 368;
    const frameH = 204;
    const frameX = (w - frameW) / 2;
    const frameY = 6;
    pmCtx.drawImage(pipe.sourceCanvas, frameX, frameY, frameW, frameH);

    const scanPhase = isActiveStage
      ? (stageProgress * 2.5) % 1
      : (snap.timestampSec * 0.65) % 1;
    const scanY = frameY + scanPhase * frameH;
    const scanGrad = pmCtx.createLinearGradient(0, scanY - 14, 0, scanY + 4);
    scanGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    scanGrad.addColorStop(0.8, 'rgba(56, 189, 248, 0.35)');
    scanGrad.addColorStop(1, 'rgba(56, 189, 248, 0.9)');
    pmCtx.fillStyle = scanGrad;
    pmCtx.fillRect(frameX, Math.max(frameY, scanY - 14), frameW, 18);

    pmCtx.strokeStyle = isActiveStage ? '#38bdf8' : '#0284c7';
    pmCtx.lineWidth = 2.2;
    pmCtx.strokeRect(frameX, frameY, frameW, frameH);

    drawTopOsdBadge(
      pmCtx,
      frameX + 8,
      12,
      `EXTRACTED FRAME #${String(snap.frameIndex % 9999).padStart(4, '0')}`,
      'rgba(2, 132, 199, 0.92)',
    );
    drawTopOsdBadge(
      pmCtx,
      frameX + frameW - 118,
      12,
      formatClockTime(snap.timestampSec),
      'rgba(15, 23, 42, 0.86)',
    );

    // Sequential 4-frame temporal extraction filmstrip with real history snapshots + arrows
    const stripY = frameY + frameH + 10;
    const thumbW = 104;
    const thumbH = 58;
    const gap = 18;
    const startX = (w - (thumbW * 4 + gap * 3)) / 2;
    const history = pipe.getHistoryFrames();
    const activeSlot = Math.floor((snap.timestampSec * 2.2) % 4);

    for (let i = 0; i < 4; i++) {
      const tx = startX + i * (thumbW + gap);
      const hist = history[i];
      if (hist) {
        pmCtx.drawImage(hist.canvas, tx, stripY, thumbW, thumbH);
      } else {
        pmCtx.drawImage(pipe.sourceCanvas, tx, stripY, thumbW, thumbH);
      }

      const isCurrent = i === 3 || (isActiveStage && i === activeSlot);
      pmCtx.strokeStyle = isCurrent ? '#38bdf8' : '#334155';
      pmCtx.lineWidth = isCurrent ? 2.2 : 1.2;
      pmCtx.strokeRect(tx, stripY, thumbW, thumbH);

      const fNum = hist ? hist.frameIndex : Math.max(0, snap.frameIndex - (3 - i) * 14);
      const fTs = hist ? hist.timestampSec : Math.max(0, snap.timestampSec - (3 - i) * 0.45);
      pmCtx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      pmCtx.fillRect(tx, stripY + thumbH - 16, thumbW, 16);
      pmCtx.fillStyle = isCurrent ? '#7dd3fc' : '#cbd5e1';
      pmCtx.font = '700 8.5px "IBM Plex Mono", monospace';
      pmCtx.fillText(
        `#${String(fNum % 9999).padStart(4, '0')} · ${formatClockTime(fTs).slice(3)}`,
        tx + 4,
        stripY + thumbH - 4,
      );

      // Flow arrow between sequential frames
      if (i < 3) {
        const ax = tx + thumbW + 3;
        const ay = stripY + thumbH * 0.5;
        pmCtx.fillStyle = '#38bdf8';
        pmCtx.font = '700 12px "IBM Plex Mono", monospace';
        pmCtx.fillText('→', ax, ay + 4);
      }
    }

    const loopProgress = (snap.timestampSec % 18) / 18;
    drawFooterBar(
      pmCtx,
      w,
      284,
      324,
      '#0284c7',
      'FRAME EXTRACTION · 4-STEP SEQUENCE',
      `30 FPS · T=${snap.timestampSec.toFixed(1)}s`,
      loopProgress,
    );
    processingMonitor.needsUpdate = true;
  };

  const drawIntelligenceMonitor = (
    pipe: CctvVideoPipeline,
    snap: CctvFrameSnapshot,
    isActiveStage: boolean,
    stageProgress: number,
  ) => {
    const w = 640;
    const vh = 360;
    iCtx.drawImage(pipe.sourceCanvas, 0, 0, w, vh);

    // Subtle CV coordinate grid overlay to distinguish AI Analysis screen visually
    iCtx.save();
    iCtx.strokeStyle = 'rgba(99, 102, 241, 0.14)';
    iCtx.lineWidth = 1;
    for (let gx = 80; gx < w; gx += 80) {
      iCtx.beginPath();
      iCtx.moveTo(gx, 0);
      iCtx.lineTo(gx, vh);
      iCtx.stroke();
    }
    for (let gy = 72; gy < vh; gy += 72) {
      iCtx.beginPath();
      iCtx.moveTo(0, gy);
      iCtx.lineTo(w, gy);
      iCtx.stroke();
    }
    iCtx.restore();

    // Live tracking paths behind customers and workers
    for (const trail of snap.trails) {
      if (trail.points.length < 2) continue;
      iCtx.save();
      iCtx.strokeStyle = trail.color;
      iCtx.lineWidth = 2.0;
      iCtx.setLineDash([4, 3]);
      iCtx.beginPath();
      trail.points.forEach((pt, idx) => {
        const px = pt.x * w;
        const py = pt.y * vh;
        if (idx === 0) iCtx.moveTo(px, py);
        else iCtx.lineTo(px, py);
      });
      iCtx.stroke();
      iCtx.restore();
    }

    for (const det of snap.detections) {
      drawCvDetectionBox(iCtx, det, w, vh, true);
    }

    // Continuous vertical CV analysis sweep bar
    const sweepRatio = isActiveStage
      ? (stageProgress * 1.8) % 1
      : (snap.timestampSec * 0.4) % 1;
    const sx = sweepRatio * w;
    const grad = iCtx.createLinearGradient(sx - 30, 0, sx + 6, 0);
    grad.addColorStop(0, 'rgba(79, 70, 229, 0)');
    grad.addColorStop(0.85, 'rgba(79, 70, 229, 0.22)');
    grad.addColorStop(1, 'rgba(79, 70, 229, 0.72)');
    iCtx.fillStyle = grad;
    iCtx.fillRect(Math.max(0, sx - 30), 0, 36, vh);

    drawTopOsdBadge(
      iCtx,
      10,
      10,
      'AI CV ENGINE · CUSTOMER / WORKER / FACE',
      'rgba(79, 70, 229, 0.94)',
    );
    drawTopOsdBadge(iCtx, w - 180, 10, 'NO FACE RECOGNITION', 'rgba(15, 23, 42, 0.86)');

    const m = snap.retailMetrics;
    drawFooterBar(
      iCtx,
      w,
      vh,
      404,
      '#4f46e5',
      `DEMO MODE · ${m.customerCount} CUSTOMERS · ${m.workerCount} WORKERS`,
      `${snap.sensitiveCount} FACES + CART TRACKED`,
    );
    intelligenceFrame.needsUpdate = true;
  };

  const drawProtectionMonitor = (
    pipe: CctvVideoPipeline,
    snap: CctvFrameSnapshot,
    isActiveStage: boolean,
    stageProgress: number,
  ) => {
    const w = 640;
    const vh = 360;
    const panelW = 316;
    const rightX = 324;

    // Focus tightly on the main store aisle & checkout region (x: 0.26..0.95, y: 0.24..0.96)
    const cx0 = 0.26;
    const cwNorm = 0.69;
    const cy0 = 0.24;
    const chNorm = 0.72;

    const srcCropX = cx0 * pipe.sourceCanvas.width;
    const srcCropY = cy0 * pipe.sourceCanvas.height;
    const srcCropW = cwNorm * pipe.sourceCanvas.width;
    const srcCropH = chNorm * pipe.sourceCanvas.height;

    const mapX = (nx: number) => (nx - cx0) / cwNorm;
    const mapY = (ny: number) => (ny - cy0) / chNorm;

    prCtx.fillStyle = '#0f172a';
    prCtx.fillRect(0, 0, w, vh);

    // LEFT PANEL: BEFORE (Original retail CCTV with visible raw faces & detection boxes)
    prCtx.save();
    prCtx.beginPath();
    prCtx.rect(0, 0, panelW, vh);
    prCtx.clip();
    prCtx.drawImage(
      pipe.sourceCanvas,
      srcCropX,
      srcCropY,
      srcCropW,
      srcCropH,
      0,
      0,
      panelW,
      vh,
    );
    for (const det of snap.detections) {
      if (!det.isSensitive) continue;
      const mapped: CctvDetectionBox = {
        ...det,
        x: mapX(det.x),
        y: mapY(det.y),
        w: det.w / cwNorm,
        h: det.h / chNorm,
      };
      if (mapped.x + mapped.w > 0 && mapped.x < 1) {
        drawCvDetectionBox(prCtx, mapped, panelW, vh, false, 0, 0);
      }
    }
    prCtx.restore();

    // Continuous 3.2s transformation cycle so Stage 4 always visibly animates:
    // 0.00..0.25: face region lock -> 0.25..0.65: mask generation & progressive blur -> 0.65..1.00: full privacy blur
    const cyclePhase = isActiveStage
      ? (stageProgress * 1.6) % 1
      : (snap.timestampSec / 3.2) % 1;
    const blurRamp = Math.max(0.18, Math.min(1.0, (cyclePhase - 0.15) / 0.55));

    // RIGHT PANEL: AFTER (Live anonymization process: mask generation sweep + progressive blur)
    prCtx.save();
    prCtx.beginPath();
    prCtx.rect(rightX, 0, panelW, vh);
    prCtx.clip();
    prCtx.drawImage(
      pipe.sourceCanvas,
      srcCropX,
      srcCropY,
      srcCropW,
      srcCropH,
      rightX,
      0,
      panelW,
      vh,
    );

    const mappedSensitive: CctvDetectionBox[] = snap.detections
      .filter((d) => d.isSensitive)
      .map((d) => ({
        ...d,
        x: mapX(d.x),
        y: mapY(d.y),
        w: d.w / cwNorm,
        h: d.h / chNorm,
      }))
      .filter((d) => d.x + d.w > 0 && d.x < 1);

    for (const rawDet of snap.detections) {
      if (!rawDet.isSensitive) continue;
      const mx = mapX(rawDet.x);
      const my = mapY(rawDet.y);
      const mw = rawDet.w / cwNorm;
      const mh = rawDet.h / chNorm;
      if (mx + mw <= 0 || mx >= 1) continue;

      pipe.applyPixelBlurRegions(
        prCtx,
        rightX - (cx0 / cwNorm) * panelW,
        -(cy0 / chNorm) * vh,
        panelW / cwNorm,
        vh / chNorm,
        [rawDet],
        {
          showMaskBadge: true,
          blurStrength: blurRamp,
          maskTintAlpha: 0.22 + blurRamp * 0.25,
        },
      );

      // Animated privacy mask generation brackets closing onto each face
      const fx = rightX + mx * panelW;
      const fy = my * vh;
      const fw = mw * panelW;
      const fh = mh * vh;
      const expand = (1 - blurRamp) * 6;
      prCtx.strokeStyle = blurRamp > 0.7 ? '#14b8a6' : '#f59e0b';
      prCtx.lineWidth = 2.0;
      prCtx.strokeRect(fx - expand, fy - expand, fw + expand * 2, fh + expand * 2);

      const tagText = blurRamp > 0.65 ? 'BLURRED' : 'MASKING';
      prCtx.fillStyle = blurRamp > 0.65 ? '#0d9488' : '#d97706';
      prCtx.fillRect(Math.max(rightX + 2, fx - 4), Math.max(30, fy - 15), 48, 13);
      prCtx.fillStyle = '#ffffff';
      prCtx.font = '700 8.5px "IBM Plex Mono", monospace';
      prCtx.fillText(tagText, Math.max(rightX + 5, fx - 1), Math.max(39, fy - 5.5));
    }

    // Subtle vertical mask-generation scanline across right panel
    const maskScanY = (cyclePhase * vh) % vh;
    const scanGrad = prCtx.createLinearGradient(0, maskScanY - 16, 0, maskScanY + 4);
    scanGrad.addColorStop(0, 'rgba(20, 184, 166, 0)');
    scanGrad.addColorStop(1, 'rgba(20, 184, 166, 0.42)');
    prCtx.fillStyle = scanGrad;
    prCtx.fillRect(rightX, Math.max(0, maskScanY - 16), panelW, 20);

    prCtx.strokeStyle = '#14b8a6';
    prCtx.lineWidth = 2.5;
    prCtx.strokeRect(rightX + 1, 1, panelW - 2, vh - 2);
    prCtx.restore();

    // Center divider & transformation arrow badge
    prCtx.fillStyle = '#14b8a6';
    prCtx.fillRect(panelW, 0, rightX - panelW, vh);
    prCtx.fillStyle = '#0f172a';
    prCtx.beginPath();
    prCtx.arc(w / 2, vh / 2, 18, 0, Math.PI * 2);
    prCtx.fill();
    prCtx.strokeStyle = '#14b8a6';
    prCtx.lineWidth = 2.5;
    prCtx.stroke();
    prCtx.fillStyle = '#5eead4';
    prCtx.font = '700 18px "IBM Plex Mono", monospace';
    prCtx.textAlign = 'center';
    prCtx.fillText('→', w / 2, vh / 2 + 6);
    prCtx.textAlign = 'left';

    drawTopOsdBadge(prCtx, 10, 10, 'BEFORE · ORIGINAL + FACES', 'rgba(180, 83, 9, 0.94)');
    drawTopOsdBadge(
      prCtx,
      rightX + 10,
      10,
      `AFTER · MASK & BLUR ${Math.round(blurRamp * 100)}%`,
      'rgba(13, 148, 136, 0.96)',
    );

    drawFooterBar(
      prCtx,
      w,
      vh,
      404,
      '#0d9488',
      'TRANSFORMATION · DETECT → MASK → BLUR FACES',
      `${mappedSensitive.length} REGIONS ANONYMIZING`,
      blurRamp,
    );
    protectionBeforeAfter.needsUpdate = true;
  };

  const drawOutputMonitors = (
    pipe: CctvVideoPipeline,
    snap: CctvFrameSnapshot,
    isActiveStage: boolean,
    stageProgress: number,
  ) => {
    const w = 512;
    const vh = 288;
    oCtx.drawImage(pipe.sourceCanvas, 0, 0, w, vh);

    // Stage 5 shows ONLY the completed protected retail CCTV video:
    // clean pixel-blurred customer & worker faces with ZERO detection boxes or mask overlays
    pipe.applyPixelBlurRegions(oCtx, 0, 0, w, vh, snap.detections, {
      minNormalizedX: 0,
      showMaskBadge: false,
      blurStrength: 1.0,
      maskTintAlpha: 0.08,
    });

    // Clean playback OSD + Privacy Protection Status indicator
    drawTopOsdBadge(oCtx, 10, 10, 'FINAL OUTPUT · STORE_PROTECTED.MP4');
    drawTopOsdBadge(
      oCtx,
      w - 178,
      10,
      '● PRIVACY SAFE · 100%',
      'rgba(15, 118, 110, 0.95)',
    );

    const loopProgress = (snap.timestampSec % 18) / 18;
    drawFooterBar(
      oCtx,
      w,
      vh,
      324,
      '#0f766e',
      `PROTECTED VIDEO · ${snap.retailMetrics.customerCount} CUST + ${snap.retailMetrics.workerCount} WRK BLURRED`,
      formatClipDuration(snap.timestampSec, 18),
      loopProgress,
    );
    outputStream.needsUpdate = true;

    const revealCount = isActiveStage ? Math.max(2, Math.min(6, Math.ceil(stageProgress * 6))) : 6;
    rCtx.fillStyle = '#ffffff';
    rCtx.fillRect(0, 0, 360, 440);
    rCtx.fillStyle = '#0f766e';
    rCtx.fillRect(0, 0, 360, 58);
    rCtx.fillStyle = '#ffffff';
    rCtx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    rCtx.fillText('RETAIL PRIVACY REPORT', 20, 36);

    const m = snap.retailMetrics;
    const rows: [string, string, string][] = [
      ['STATUS', 'PRIVACY PROTECTED', '#0f766e'],
      ['CUSTOMER FACES', `${m.customerCount} BLURRED (100%)`, '#0f172a'],
      ['WORKER FACES', `${m.workerCount} BLURRED (100%)`, '#0f172a'],
      ['UNIFORM CLASS.', 'ACTIVE (TEAL POLO)', '#0d9488'],
      ['FACE RECOG.', 'DISABLED (0 IDs)', '#4f46e5'],
      ['COMPLIANCE', '100% VERIFIED', '#0f766e'],
    ];
    rows.forEach(([k, v, col], idx) => {
      const y = 104 + idx * 52;
      const visible = idx < revealCount;
      rCtx.fillStyle = visible ? '#f8fafc' : '#f1f5f9';
      rCtx.fillRect(18, y - 24, 324, 40);
      rCtx.strokeStyle = visible ? '#cbd5e1' : '#e2e8f0';
      rCtx.strokeRect(18, y - 24, 324, 40);
      rCtx.fillStyle = '#64748b';
      rCtx.font = '600 11px "IBM Plex Mono", monospace';
      rCtx.fillText(k, 28, y);
      rCtx.fillStyle = visible ? col : '#94a3b8';
      rCtx.font = '700 11px "IBM Plex Mono", monospace';
      rCtx.fillText(visible ? v : 'VERIFYING...', 154, y);
    });
    outputReport.needsUpdate = true;
  };

  const drawAnalyticsMonitor = (pipe: CctvVideoPipeline, snap: CctvFrameSnapshot) => {
    const w = 512;
    const vh = 288;
    const videoW = 368;
    const sideX = 368;
    const sideW = w - videoW;

    aCtx.fillStyle = '#0f172a';
    aCtx.fillRect(0, 0, w, 324);

    // Left 368x288 panel: Anonymized retail CCTV with movement trails & checkout zone
    const srcCropX = 0.14 * pipe.sourceCanvas.width;
    const srcCropW = 0.84 * pipe.sourceCanvas.width;
    const mapX = (nx: number) => (nx - 0.14) / 0.84;

    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(0, 0, videoW, vh);
    aCtx.clip();
    aCtx.drawImage(
      pipe.sourceCanvas,
      srcCropX,
      0,
      srcCropW,
      pipe.sourceCanvas.height,
      0,
      0,
      videoW,
      vh,
    );

    // Anonymize all faces first so analytics strictly run on privacy-safe feed
    pipe.applyPixelBlurRegions(
      aCtx,
      -(0.14 / 0.84) * videoW,
      0,
      videoW / 0.84,
      vh,
      snap.detections,
      {
        minNormalizedX: 0,
        showMaskBadge: false,
      },
    );

    // Virtual Checkout Queue Zone highlight
    const zx = mapX(0.59) * videoW;
    const zw = (0.36 / 0.84) * videoW;
    aCtx.setLineDash([5, 4]);
    aCtx.strokeStyle = 'rgba(20, 184, 166, 0.9)';
    aCtx.lineWidth = 1.6;
    aCtx.strokeRect(zx, vh * 0.54, zw, vh * 0.34);
    aCtx.setLineDash([]);
    aCtx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    aCtx.fillRect(zx, vh * 0.54 - 13, 98, 13);
    aCtx.fillStyle = '#5eead4';
    aCtx.font = '700 8px "IBM Plex Mono", monospace';
    aCtx.fillText('CHECKOUT ZONE', zx + 4, vh * 0.54 - 3);

    // Draw movement trails for customers (blue) and workers (teal)
    for (const trail of snap.trails) {
      if (trail.points.length < 2) continue;
      aCtx.strokeStyle = trail.color;
      aCtx.lineWidth = 2.6;
      aCtx.beginPath();
      trail.points.forEach((pt, idx) => {
        const px = mapX(pt.x) * videoW;
        const py = pt.y * vh;
        if (idx === 0) aCtx.moveTo(px, py);
        else aCtx.lineTo(px, py);
      });
      aCtx.stroke();

      const head = trail.points[trail.points.length - 1];
      const hx = mapX(head.x) * videoW;
      const hy = head.y * vh;
      aCtx.fillStyle = trail.color;
      aCtx.beginPath();
      aCtx.arc(hx, hy, 4.2, 0, Math.PI * 2);
      aCtx.fill();

      aCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      aCtx.fillRect(hx + 6, hy - 12, 48, 13);
      aCtx.fillStyle = '#f8fafc';
      aCtx.font = '700 8.5px "IBM Plex Mono", monospace';
      aCtx.fillText(trail.trackId, hx + 8, hy - 2.5);
    }
    drawTopOsdBadge(aCtx, 8, 8, 'ANONYMOUS FLOW MAP', 'rgba(99, 102, 241, 0.92)');
    aCtx.restore();

    // Right 144x288 Analytics KPI Telemetry Sidebar
    aCtx.fillStyle = '#111827';
    aCtx.fillRect(sideX, 0, sideW, vh);
    aCtx.fillStyle = '#6366f1';
    aCtx.fillRect(sideX, 0, 2, vh);

    aCtx.fillStyle = '#a5b4fc';
    aCtx.font = '700 9.5px "IBM Plex Mono", monospace';
    aCtx.fillText('STORE METRICS', sideX + 12, 22);

    const m = snap.retailMetrics;
    const kpis: Array<[string, string, string]> = [
      ['CUSTOMERS', String(m.customerCount), '#60a5fa'],
      ['WORKERS', String(m.workerCount), '#2dd4bf'],
      ['OCCUPANCY', String(m.storeOccupancy), '#f8fafc'],
      ['QUEUE LEN', String(m.checkoutQueueLength), '#fbbf24'],
      ['AISLE FLOW', m.aisleActivity, '#a5b4fc'],
    ];

    kpis.forEach(([label, val, col], idx) => {
      const ky = 36 + idx * 46;
      aCtx.fillStyle = '#1e293b';
      aCtx.beginPath();
      aCtx.roundRect(sideX + 10, ky, sideW - 20, 38, 5);
      aCtx.fill();

      aCtx.fillStyle = '#94a3b8';
      aCtx.font = '600 8.5px "IBM Plex Mono", monospace';
      aCtx.fillText(label, sideX + 18, ky + 14);

      aCtx.fillStyle = col;
      aCtx.font = '700 13px "IBM Plex Mono", monospace';
      aCtx.fillText(val, sideX + 18, ky + 30);
    });

    drawFooterBar(
      aCtx,
      w,
      vh,
      324,
      '#6366f1',
      `ANALYTICS · ${m.storeOccupancy} ACTIVE · QUEUE ${m.checkoutQueueLength}`,
      '0 IDENTITIES STORED',
    );
    analyticsScreen.needsUpdate = true;
  };

  let lastUpdateSec = -1;
  let frameCounter = 0;

  const updateLiveTextures = (
    videoTimeSec: number,
    activeStageIndex: number | null,
    stageProgress: number,
    isSoftwareGl: boolean,
  ) => {
    if (!pipelineRef) return;
    const minInterval = isSoftwareGl ? 0.11 : 0.045;
    if (lastUpdateSec >= 0 && Math.abs(videoTimeSec - lastUpdateSec) < minInterval) {
      return;
    }
    lastUpdateSec = videoTimeSec;
    frameCounter++;

    const snap = pipelineRef.renderSourceFrame(videoTimeSec);
    const refreshBackground = !isSoftwareGl || activeStageIndex === null || frameCounter % 3 === 1;

    if (refreshBackground || activeStageIndex === 0) {
      drawLiveMonitor(pipelineRef, snap);
      drawUploadMonitor(pipelineRef, snap);
    }
    if (refreshBackground || activeStageIndex === 1) {
      drawProcessingOutputs(pipelineRef, snap, activeStageIndex === 1, stageProgress);
    }
    if (refreshBackground || activeStageIndex === 2) {
      drawIntelligenceMonitor(pipelineRef, snap, activeStageIndex === 2, stageProgress);
    }
    if (refreshBackground || activeStageIndex === 3) {
      drawProtectionMonitor(pipelineRef, snap, activeStageIndex === 3, stageProgress);
    }
    if (refreshBackground || activeStageIndex === 4) {
      drawOutputMonitors(pipelineRef, snap, activeStageIndex === 4, stageProgress);
    }
    if (refreshBackground || activeStageIndex === 5) {
      drawAnalyticsMonitor(pipelineRef, snap);
    }
  };

  pipelineRef = new CctvVideoPipeline(retailStorePlateUrl, undefined, () => {
    lastUpdateSec = -1;
    updateLiveTextures(0, null, 0, false);
  });

  updateLiveTextures(0, null, 0, false);

  return {
    floorGrid,
    contactShadow,
    liveFeed,
    uploadThumb,
    processingFrame,
    processingMonitor,
    intelligenceFrame,
    protectionBeforeAfter,
    outputStream,
    outputReport,
    analyticsScreen,
    moduleLabels,
    setInferenceProvider: (provider) => {
      pipelineRef?.setInferenceProvider(provider);
      lastUpdateSec = -1;
    },
    updateLiveTextures,
    dispose: () => {
      for (const tex of created) {
        tex.dispose();
      }
    },
  };
}
