export type DetectionClass = 'CUSTOMER' | 'WORKER' | 'FACE' | 'SHOPPING CART';

export interface CctvDetectionBox {
  id: string;
  trackId: string;
  label: DetectionClass;
  confidence: number;
  /** Normalized [0..1] bounding box in 16:9 source retail CCTV coordinates */
  x: number;
  y: number;
  w: number;
  h: number;
  isSensitive: boolean;
  classificationCue?: string;
}

export interface CctvTrackTrail {
  trackId: string;
  role: 'customer' | 'worker';
  color: string;
  points: Array<{ x: number; y: number }>;
}

export interface RetailZoneMetrics {
  customerCount: number;
  workerCount: number;
  storeOccupancy: number;
  checkoutQueueLength: number;
  aisleActivity: 'LOW' | 'MODERATE' | 'HIGH';
}

export interface CctvFrameSnapshot {
  frameIndex: number;
  timestampSec: number;
  detections: CctvDetectionBox[];
  trails: CctvTrackTrail[];
  retailMetrics: RetailZoneMetrics;
  sensitiveCount: number;
  sourceMode: 'DEMO_SIMULATED' | 'LIVE_INFERENCE';
}

export interface CctvInferenceProvider {
  getFrameDetections(timestampSec: number, frameIndex: number): CctvFrameSnapshot;
}

export interface SimulatedPersonState {
  trackId: string;
  role: 'customer' | 'worker';
  x: number;
  y: number;
  scale: number;
  walkPhase: number;
  facingDir: 1 | -1;
  shirtColor: string;
  shirtHighlight: string;
  pantsColor: string;
  hairColor: string;
  skinColor: string;
  carryMode: 'none' | 'basket' | 'bag' | 'push-cart';
  hasEmployeeBadge: boolean;
  isStationary: boolean;
  personBox: { x: number; y: number; w: number; h: number };
  faceBox: { x: number; y: number; w: number; h: number };
}

export interface SimulatedCartState {
  trackId: string;
  x: number;
  y: number;
  scale: number;
  facingDir: 1 | -1;
  cartBox: { x: number; y: number; w: number; h: number };
}

export const CCTV_SOURCE_WIDTH = 640;
export const CCTV_SOURCE_HEIGHT = 360;
const LOOP_DURATION_SEC = 18;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function pingPong(t: number): number {
  const m = ((t % 2) + 2) % 2;
  return m <= 1 ? m : 2 - m;
}

function computeRetailActorsAtTime(timestampSec: number): {
  people: SimulatedPersonState[];
  carts: SimulatedCartState[];
} {
  const tNorm = ((timestampSec % LOOP_DURATION_SEC) + LOOP_DURATION_SEC) % LOOP_DURATION_SEC;

  // Customer 1 (CUST-01): Pushing shopping cart down main center polished aisle
  const c1Cycle = (tNorm / 16) % 2;
  const c1Dir: 1 | -1 = c1Cycle <= 1 ? -1 : 1;
  const c1Prog = c1Cycle <= 1 ? c1Cycle : 2 - c1Cycle;
  const c1x = lerp(0.56, 0.37, c1Prog);
  const c1y = lerp(0.54, 0.84, c1Prog);
  const c1Scale = lerp(0.84, 1.18, c1Prog);

  // Customer 2 (CUST-02): Walking with handheld shopping basket toward Checkout 4 queue
  const c2Cycle = ((tNorm + 4.5) / 14) % 2;
  const c2Dir: 1 | -1 = c2Cycle <= 1 ? 1 : -1;
  const c2Prog = c2Cycle <= 1 ? c2Cycle : 2 - c2Cycle;
  const c2x = lerp(0.45, 0.67, c2Prog);
  const c2y = lerp(0.61, 0.77, c2Prog);
  const c2Scale = lerp(0.92, 1.06, c2Prog);

  // Customer 3 (CUST-03): Entering/browsing from glass entrance toward Checkout 3 / Aisle 5
  const c3Prog = pingPong((tNorm + 2.0) / 13);
  const c3Dir: 1 | -1 = (((tNorm + 2.0) / 13) % 2) <= 1 ? -1 : 1;
  const c3x = lerp(0.70, 0.61, c3Prog);
  const c3y = lerp(0.45, 0.61, c3Prog);
  const c3Scale = lerp(0.76, 0.90, c3Prog);

  // Store Worker 1 (WRK-01): Cashier in teal store polo behind Checkout Counter 4
  const w1Sway = Math.sin(timestampSec * 1.4) * 0.008;
  const w1x = 0.89 + w1Sway;
  const w1y = 0.68;
  const w1Scale = 0.96;

  // Store Worker 2 (WRK-02): Floor associate in matching teal uniform assisting along Aisle 5/6
  const w2Cycle = ((tNorm + 7.0) / 15) % 2;
  const w2Dir: 1 | -1 = w2Cycle <= 1 ? 1 : -1;
  const w2Prog = w2Cycle <= 1 ? w2Cycle : 2 - w2Cycle;
  const w2x = lerp(0.32, 0.49, w2Prog);
  const w2y = lerp(0.71, 0.51, w2Prog);
  const w2Scale = lerp(1.06, 0.82, w2Prog);

  const specs: Array<{
    trackId: string;
    role: 'customer' | 'worker';
    x: number;
    y: number;
    scale: number;
    walkPhase: number;
    facingDir: 1 | -1;
    shirtColor: string;
    shirtHighlight: string;
    pantsColor: string;
    hairColor: string;
    skinColor: string;
    carryMode: 'none' | 'basket' | 'bag' | 'push-cart';
    hasEmployeeBadge: boolean;
    isStationary: boolean;
  }> = [
    {
      trackId: 'CUST-01',
      role: 'customer',
      x: c1x,
      y: c1y,
      scale: c1Scale,
      walkPhase: timestampSec * 5.2,
      facingDir: c1Dir,
      shirtColor: '#9f1239', // casual burgundy jacket
      shirtHighlight: '#be123c',
      pantsColor: '#1e293b',
      hairColor: '#1c1917',
      skinColor: '#cfa082',
      carryMode: 'push-cart',
      hasEmployeeBadge: false,
      isStationary: false,
    },
    {
      trackId: 'CUST-02',
      role: 'customer',
      x: c2x,
      y: c2y,
      scale: c2Scale,
      walkPhase: timestampSec * 5.0 + 1.1,
      facingDir: c2Dir,
      shirtColor: '#854d0e', // casual ochre/camel sweater
      shirtHighlight: '#a16207',
      pantsColor: '#1f2937',
      hairColor: '#3f2e21',
      skinColor: '#dcb496',
      carryMode: 'basket',
      hasEmployeeBadge: false,
      isStationary: false,
    },
    {
      trackId: 'CUST-03',
      role: 'customer',
      x: c3x,
      y: c3y,
      scale: c3Scale,
      walkPhase: timestampSec * 4.8 + 2.3,
      facingDir: c3Dir,
      shirtColor: '#334155', // casual slate hoodie
      shirtHighlight: '#475569',
      pantsColor: '#18181b',
      hairColor: '#171717',
      skinColor: '#b98868',
      carryMode: 'bag',
      hasEmployeeBadge: false,
      isStationary: false,
    },
    {
      trackId: 'WRK-01',
      role: 'worker',
      x: w1x,
      y: w1y,
      scale: w1Scale,
      walkPhase: 0,
      facingDir: -1,
      shirtColor: '#0f766e', // consistent teal store polo uniform
      shirtHighlight: '#14b8a6',
      pantsColor: '#0f172a',
      hairColor: '#292524',
      skinColor: '#d4a383',
      carryMode: 'none',
      hasEmployeeBadge: true,
      isStationary: true,
    },
    {
      trackId: 'WRK-02',
      role: 'worker',
      x: w2x,
      y: w2y,
      scale: w2Scale,
      walkPhase: timestampSec * 5.4 + 0.6,
      facingDir: w2Dir,
      shirtColor: '#0f766e', // matching teal store polo uniform
      shirtHighlight: '#14b8a6',
      pantsColor: '#0f172a',
      hairColor: '#1c1917',
      skinColor: '#c29070',
      carryMode: 'none',
      hasEmployeeBadge: true,
      isStationary: false,
    },
  ];

  const people: SimulatedPersonState[] = specs.map((s) => {
    const hNorm = 0.175 * s.scale;
    const wNorm = 0.056 * s.scale;
    const topY = s.y - hNorm;
    const leftX = s.x - wNorm * 0.5;
    return {
      ...s,
      personBox: {
        x: clamp01(leftX),
        y: clamp01(topY),
        w: wNorm,
        h: hNorm,
      },
      faceBox: {
        x: clamp01(s.x - wNorm * 0.27),
        y: clamp01(topY + hNorm * 0.025),
        w: wNorm * 0.54,
        h: hNorm * 0.2,
      },
    };
  });

  // Shopping cart pushed slightly ahead of CUST-01
  const cartOffsetX = c1Dir * 0.044 * c1Scale;
  const cartOffsetY = c1Dir === -1 ? 0.032 * c1Scale : -0.022 * c1Scale;
  const cartX = c1x + cartOffsetX;
  const cartY = c1y + cartOffsetY;
  const cartW = 0.072 * c1Scale;
  const cartH = 0.088 * c1Scale;

  const carts: SimulatedCartState[] = [
    {
      trackId: 'CART-01',
      x: cartX,
      y: cartY,
      scale: c1Scale,
      facingDir: c1Dir,
      cartBox: {
        x: clamp01(cartX - cartW * 0.5),
        y: clamp01(cartY - cartH),
        w: cartW,
        h: cartH,
      },
    },
  ];

  return { people, carts };
}

export class DemoRetailInferenceProvider implements CctvInferenceProvider {
  public getFrameDetections(timestampSec: number, frameIndex: number): CctvFrameSnapshot {
    const { people, carts } = computeRetailActorsAtTime(timestampSec);
    const detections: CctvDetectionBox[] = [];
    const trails: CctvTrackTrail[] = [];

    let customerCount = 0;
    let workerCount = 0;
    let queueCount = 0;

    people.forEach((p, idx) => {
      if (p.role === 'customer') {
        customerCount++;
        // Count customers near checkout right half (x >= 0.58, y >= 0.55)
        if (p.x >= 0.58 && p.y >= 0.55) {
          queueCount++;
        }
      } else {
        workerCount++;
      }

      const roleConf = p.role === 'customer' ? 0.96 - idx * 0.01 : 0.94;
      const faceConf = 0.93 - (idx % 3) * 0.015;

      detections.push({
        id: `${p.trackId}-role`,
        trackId: p.trackId,
        label: p.role === 'customer' ? 'CUSTOMER' : 'WORKER',
        confidence: Number(roleConf.toFixed(2)),
        ...p.personBox,
        isSensitive: false,
        classificationCue: p.role === 'worker' ? 'TEAL UNIFORM' : undefined,
      });

      detections.push({
        id: `${p.trackId}-face`,
        trackId: p.trackId,
        label: 'FACE',
        confidence: Number(faceConf.toFixed(2)),
        ...p.faceBox,
        isSensitive: true,
      });

      const pts: Array<{ x: number; y: number }> = [];
      for (let s = 10; s >= 0; s--) {
        const past = computeRetailActorsAtTime(Math.max(0, timestampSec - s * 0.22)).people[idx];
        if (past) pts.push({ x: past.x, y: past.y });
      }
      trails.push({
        trackId: p.trackId,
        role: p.role,
        color: p.role === 'customer' ? '#3b82f6' : '#0d9488',
        points: pts,
      });
    });

    carts.forEach((c) => {
      detections.push({
        id: `${c.trackId}-cart`,
        trackId: c.trackId,
        label: 'SHOPPING CART',
        confidence: 0.89,
        ...c.cartBox,
        isSensitive: false,
      });
    });

    return {
      frameIndex,
      timestampSec,
      detections,
      trails,
      retailMetrics: {
        customerCount,
        workerCount,
        storeOccupancy: customerCount + workerCount,
        checkoutQueueLength: Math.max(1, queueCount),
        aisleActivity: customerCount >= 3 ? 'HIGH' : 'MODERATE',
      },
      sensitiveCount: detections.filter((d) => d.isSensitive).length,
      sourceMode: 'DEMO_SIMULATED',
    };
  }
}

function drawRetailPerson(
  ctx: CanvasRenderingContext2D,
  person: SimulatedPersonState,
  w: number,
  h: number,
) {
  const cx = person.x * w;
  const footY = person.y * h;
  const totalH = person.personBox.h * h;
  const bodyW = totalH * 0.35;
  const stride = person.isStationary ? 0 : Math.sin(person.walkPhase);
  const bob = person.isStationary ? 0 : Math.abs(Math.cos(person.walkPhase)) * totalH * 0.016;

  ctx.save();

  // Soft overhead LED store floor contact shadow
  const shadowGrad = ctx.createRadialGradient(cx, footY, 1, cx, footY, totalH * 0.24);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 35, 0.36)');
  shadowGrad.addColorStop(0.55, 'rgba(15, 23, 35, 0.14)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 35, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(cx, footY + 1, totalH * 0.21, totalH * 0.065, 0, 0, Math.PI * 2);
  ctx.fill();

  const hipY = footY - totalH * 0.44 - bob;
  const shoulderY = footY - totalH * 0.78 - bob;
  const headCenterY = footY - totalH * 0.89 - bob;
  const headR = totalH * 0.094;

  // Back leg & shoe
  const legSpread = stride * totalH * 0.11;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = Math.max(3, bodyW * 0.31);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - bodyW * 0.15, hipY);
  ctx.lineTo(cx - bodyW * 0.15 - legSpread, footY - 2);
  ctx.stroke();

  // Back arm
  ctx.strokeStyle = person.shirtColor;
  ctx.lineWidth = Math.max(2.5, bodyW * 0.24);
  ctx.beginPath();
  ctx.moveTo(cx - bodyW * 0.36 * person.facingDir, shoulderY + 3);
  ctx.lineTo(cx - bodyW * 0.42 * person.facingDir + legSpread * 0.6, hipY + 3);
  ctx.stroke();

  // Front leg
  ctx.strokeStyle = person.pantsColor;
  ctx.lineWidth = Math.max(3, bodyW * 0.33);
  ctx.beginPath();
  ctx.moveTo(cx + bodyW * 0.15, hipY);
  ctx.lineTo(cx + bodyW * 0.15 + legSpread, footY - 1);
  ctx.stroke();

  // Shoes
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.ellipse(cx - bodyW * 0.15 - legSpread, footY, bodyW * 0.2, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + bodyW * 0.15 + legSpread, footY, bodyW * 0.2, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shirt / Jacket / Store Uniform torso
  const torsoGrad = ctx.createLinearGradient(cx - bodyW * 0.5, shoulderY, cx + bodyW * 0.5, hipY);
  torsoGrad.addColorStop(0, person.shirtHighlight);
  torsoGrad.addColorStop(0.55, person.shirtColor);
  torsoGrad.addColorStop(1, person.role === 'worker' ? '#115e59' : '#0f172a');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.roundRect(cx - bodyW * 0.48, shoulderY, bodyW * 0.96, hipY - shoulderY + 4, 5);
  ctx.fill();

  // Store Worker Collar & Employee ID Badge cue
  if (person.hasEmployeeBadge) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx + bodyW * 0.1, shoulderY + (hipY - shoulderY) * 0.22, bodyW * 0.25, bodyW * 0.18);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(cx + bodyW * 0.12, shoulderY + (hipY - shoulderY) * 0.25, bodyW * 0.21, 2);
  }

  // Front arm (reaching toward cart if pushing cart, or carrying basket/bag)
  ctx.strokeStyle = person.shirtHighlight;
  ctx.lineWidth = Math.max(2.5, bodyW * 0.24);
  ctx.beginPath();
  ctx.moveTo(cx + bodyW * 0.34 * person.facingDir, shoulderY + 4);
  if (person.carryMode === 'push-cart') {
    ctx.lineTo(cx + bodyW * 0.65 * person.facingDir, hipY - 4);
  } else {
    ctx.lineTo(cx + bodyW * 0.4 * person.facingDir - legSpread * 0.6, hipY + 4);
  }
  ctx.stroke();

  // Optional handheld shopping basket or bag for customers
  if (person.carryMode === 'basket') {
    const bx = cx + bodyW * 0.44 * person.facingDir;
    const by = hipY + 2;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(bx - bodyW * 0.32, by, bodyW * 0.64, bodyW * 0.44, 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - bodyW * 0.32, by, bodyW * 0.64, bodyW * 0.44);
  } else if (person.carryMode === 'bag') {
    const bx = cx - bodyW * 0.44 * person.facingDir;
    const by = hipY + 2;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx - bodyW * 0.24, by, bodyW * 0.48, bodyW * 0.48);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - bodyW * 0.24, by, bodyW * 0.48, bodyW * 0.48);
  }

  // Neck
  ctx.fillStyle = person.skinColor;
  ctx.fillRect(cx - headR * 0.35, shoulderY - headR * 0.35, headR * 0.7, headR * 0.55);

  // Shaded head & facial structure (clear in Stage 1-3, genuinely blurred in Stage 4-6)
  const headGrad = ctx.createRadialGradient(
    cx - headR * 0.25,
    headCenterY - headR * 0.25,
    1,
    cx,
    headCenterY,
    headR * 1.15,
  );
  headGrad.addColorStop(0, person.skinColor);
  headGrad.addColorStop(1, '#8c6248');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, headCenterY, headR * 0.86, headR, 0, 0, Math.PI * 2);
  ctx.fill();

  // Natural hair volume
  ctx.fillStyle = person.hairColor;
  ctx.beginPath();
  ctx.ellipse(cx, headCenterY - headR * 0.36, headR * 0.88, headR * 0.66, 0, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();

  // Subtle shaded eye/brow features
  ctx.fillStyle = 'rgba(28, 25, 23, 0.58)';
  const eyeOffset = person.facingDir * headR * 0.14;
  ctx.fillRect(cx + eyeOffset - headR * 0.34, headCenterY - headR * 0.08, headR * 0.22, 1.6);
  ctx.fillRect(cx + eyeOffset + headR * 0.12, headCenterY - headR * 0.08, headR * 0.22, 1.6);

  ctx.restore();
}

function drawShoppingCart(
  ctx: CanvasRenderingContext2D,
  cart: SimulatedCartState,
  w: number,
  h: number,
) {
  const cx = cart.x * w;
  const footY = cart.y * h;
  const cw = cart.cartBox.w * w;
  const ch = cart.cartBox.h * h;

  ctx.save();

  // Soft floor shadow under cart
  const shad = ctx.createRadialGradient(cx, footY, 2, cx, footY, cw * 0.65);
  shad.addColorStop(0, 'rgba(15, 23, 35, 0.34)');
  shad.addColorStop(1, 'rgba(15, 23, 35, 0)');
  ctx.fillStyle = shad;
  ctx.beginPath();
  ctx.ellipse(cx, footY + 1, cw * 0.56, ch * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx - cw * 0.32, footY - 2, 3, 0, Math.PI * 2);
  ctx.arc(cx + cw * 0.32, footY - 2, 3, 0, Math.PI * 2);
  ctx.fill();

  // Lower metal frame
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.36, footY - 4);
  ctx.lineTo(cx + cw * 0.36, footY - 4);
  ctx.lineTo(cx + cw * 0.24, footY - ch * 0.42);
  ctx.moveTo(cx - cw * 0.32, footY - 4);
  ctx.lineTo(cx - cw * 0.36, footY - ch * 0.88);
  ctx.stroke();

  // Wire basket body + grocery items inside
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.38, footY - ch * 0.78);
  ctx.lineTo(cx + cw * 0.42, footY - ch * 0.74);
  ctx.lineTo(cx + cw * 0.34, footY - ch * 0.36);
  ctx.lineTo(cx - cw * 0.3, footY - ch * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Grocery items peeking inside cart
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(cx - cw * 0.18, footY - ch * 0.68, cw * 0.22, ch * 0.24);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(cx + cw * 0.06, footY - ch * 0.64, cw * 0.18, ch * 0.2);

  // Red ergonomic push handle
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.42 * cart.facingDir, footY - ch * 0.88);
  ctx.lineTo(cx - cw * 0.26 * cart.facingDir, footY - ch * 0.88);
  ctx.stroke();

  ctx.restore();
}

export interface CctvHistoryFrame {
  canvas: HTMLCanvasElement;
  timestampSec: number;
  frameIndex: number;
}

export class CctvVideoPipeline {
  public readonly sourceCanvas: HTMLCanvasElement;
  private readonly sourceCtx: CanvasRenderingContext2D;
  private readonly blurScratchCanvas: HTMLCanvasElement;
  private readonly blurScratchCtx: CanvasRenderingContext2D;
  private readonly grainCanvas: HTMLCanvasElement;
  private readonly historyFrames: Array<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    timestampSec: number;
    frameIndex: number;
  }> = [];
  private lastHistoryCaptureSec = -999;
  private bgImage: HTMLImageElement | null = null;
  private bgReady = false;
  private lastRenderedBucket = -1;
  private inferenceProvider: CctvInferenceProvider;

  public constructor(
    backgroundImageUrl: string,
    inferenceProvider: CctvInferenceProvider = new DemoRetailInferenceProvider(),
    onBackgroundLoaded?: () => void,
  ) {
    this.inferenceProvider = inferenceProvider;

    this.sourceCanvas = document.createElement('canvas');
    this.sourceCanvas.width = CCTV_SOURCE_WIDTH;
    this.sourceCanvas.height = CCTV_SOURCE_HEIGHT;
    const sCtx = this.sourceCanvas.getContext('2d');
    if (!sCtx) throw new Error('Failed to create CCTV source canvas context');
    this.sourceCtx = sCtx;

    this.blurScratchCanvas = document.createElement('canvas');
    this.blurScratchCanvas.width = 16;
    this.blurScratchCanvas.height = 16;
    const bCtx = this.blurScratchCanvas.getContext('2d');
    if (!bCtx) throw new Error('Failed to create blur scratch canvas context');
    this.blurScratchCtx = bCtx;

    for (let i = 0; i < 4; i++) {
      const hc = document.createElement('canvas');
      hc.width = 160;
      hc.height = 90;
      const hCtx = hc.getContext('2d');
      if (hCtx) {
        this.historyFrames.push({
          canvas: hc,
          ctx: hCtx,
          timestampSec: 0,
          frameIndex: i,
        });
      }
    }

    // Pre-bake subtle indoor security camera vignette & CMOS scanline layer once
    this.grainCanvas = document.createElement('canvas');
    this.grainCanvas.width = CCTV_SOURCE_WIDTH;
    this.grainCanvas.height = CCTV_SOURCE_HEIGHT;
    const gCtx = this.grainCanvas.getContext('2d');
    if (gCtx) {
      const vig = gCtx.createRadialGradient(
        CCTV_SOURCE_WIDTH * 0.5,
        CCTV_SOURCE_HEIGHT * 0.5,
        CCTV_SOURCE_WIDTH * 0.32,
        CCTV_SOURCE_WIDTH * 0.5,
        CCTV_SOURCE_HEIGHT * 0.5,
        CCTV_SOURCE_WIDTH * 0.66,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(8, 15, 26, 0.2)');
      gCtx.fillStyle = vig;
      gCtx.fillRect(0, 0, CCTV_SOURCE_WIDTH, CCTV_SOURCE_HEIGHT);

      gCtx.fillStyle = 'rgba(255, 255, 255, 0.02)';
      for (let y = 0; y < CCTV_SOURCE_HEIGHT; y += 3) {
        gCtx.fillRect(0, y, CCTV_SOURCE_WIDTH, 1);
      }
    }

    if (typeof Image !== 'undefined' && backgroundImageUrl) {
      const img = new Image();
      img.onload = () => {
        this.bgReady = true;
        this.lastRenderedBucket = -1;
        this.lastHistoryCaptureSec = -999;
        this.renderSourceFrame(0);
        onBackgroundLoaded?.();
      };
      img.src = backgroundImageUrl;
      this.bgImage = img;
    }

    this.renderSourceFrame(0);
  }

  public setInferenceProvider(provider: CctvInferenceProvider): void {
    this.inferenceProvider = provider;
  }

  public getHistoryFrames(): CctvHistoryFrame[] {
    return this.historyFrames.map((h) => ({
      canvas: h.canvas,
      timestampSec: h.timestampSec,
      frameIndex: h.frameIndex,
    }));
  }

  public renderSourceFrame(timestampSec: number): CctvFrameSnapshot {
    const frameIndex = Math.floor(timestampSec * 30);
    const bucket = Math.floor(timestampSec * 20);
    const snapshot = this.inferenceProvider.getFrameDetections(timestampSec, frameIndex);

    if (bucket === this.lastRenderedBucket && this.bgReady) {
      return snapshot;
    }
    this.lastRenderedBucket = bucket;

    const ctx = this.sourceCtx;
    const w = CCTV_SOURCE_WIDTH;
    const h = CCTV_SOURCE_HEIGHT;

    if (this.bgReady && this.bgImage) {
      ctx.drawImage(this.bgImage, 0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#cbd5e1');
      g.addColorStop(0.55, '#e2e8f0');
      g.addColorStop(1, '#94a3b8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    const { people, carts } = computeRetailActorsAtTime(timestampSec);

    type DrawItem =
      | { kind: 'person'; y: number; data: SimulatedPersonState }
      | { kind: 'cart'; y: number; data: SimulatedCartState };

    const items: DrawItem[] = [
      ...people.map((p) => ({ kind: 'person' as const, y: p.y, data: p })),
      ...carts.map((c) => ({ kind: 'cart' as const, y: c.y, data: c })),
    ].sort((a, b) => a.y - b.y);

    for (const item of items) {
      if (item.kind === 'person') {
        drawRetailPerson(ctx, item.data, w, h);
      } else {
        drawShoppingCart(ctx, item.data, w, h);
      }
    }

    ctx.drawImage(this.grainCanvas, 0, 0);

    // Seed or shift 4-slot temporal frame extraction ring buffer every 0.45s
    if (this.lastHistoryCaptureSec < -100 && this.historyFrames.length === 4) {
      for (let i = 0; i < 4; i++) {
        const slot = this.historyFrames[i];
        slot.ctx.drawImage(this.sourceCanvas, 0, 0, 160, 90);
        slot.timestampSec = Math.max(0, timestampSec - (3 - i) * 0.45);
        slot.frameIndex = Math.max(0, frameIndex - (3 - i) * 14);
      }
      this.lastHistoryCaptureSec = timestampSec;
    } else if (
      this.historyFrames.length === 4 &&
      Math.abs(timestampSec - this.lastHistoryCaptureSec) >= 0.45
    ) {
      for (let i = 0; i < 3; i++) {
        const dst = this.historyFrames[i];
        const src = this.historyFrames[i + 1];
        dst.ctx.drawImage(src.canvas, 0, 0);
        dst.timestampSec = src.timestampSec;
        dst.frameIndex = src.frameIndex;
      }
      const newest = this.historyFrames[3];
      newest.ctx.drawImage(this.sourceCanvas, 0, 0, 160, 90);
      newest.timestampSec = timestampSec;
      newest.frameIndex = frameIndex;
      this.lastHistoryCaptureSec = timestampSec;
    }

    return snapshot;
  }

  /**
   * Composites real pixel-level blur directly from sourceCanvas into targetCtx
   * for all sensitive regions (customer & worker faces) so Stage 4 & Stage 5 genuinely anonymize pixels.
   */
  public applyPixelBlurRegions(
    targetCtx: CanvasRenderingContext2D,
    vidX: number,
    vidY: number,
    vidW: number,
    vidH: number,
    detections: CctvDetectionBox[],
    options: {
      minNormalizedX?: number;
      showMaskBadge?: boolean;
      blurStrength?: number;
      maskTintAlpha?: number;
    } = {},
  ): void {
    const {
      minNormalizedX = 0,
      showMaskBadge = true,
      blurStrength = 1,
      maskTintAlpha = 0.24,
    } = options;
    const sw = this.sourceCanvas.width;
    const sh = this.sourceCanvas.height;
    const clampedStrength = Math.max(0.15, Math.min(1, blurStrength));
    const bW = Math.max(3, Math.round(12 - clampedStrength * 8));
    const bH = Math.max(2, Math.round(9 - clampedStrength * 6));

    for (const det of detections) {
      if (!det.isSensitive) continue;
      if (det.x + det.w * 0.5 < minNormalizedX) continue;

      const pad = 0.005;
      const sx = Math.max(0, Math.floor((det.x - pad) * sw));
      const sy = Math.max(0, Math.floor((det.y - pad) * sh));
      const sWidth = Math.max(4, Math.min(sw - sx, Math.ceil((det.w + pad * 2) * sw)));
      const sHeight = Math.max(4, Math.min(sh - sy, Math.ceil((det.h + pad * 2) * sh)));

      const dx = vidX + (det.x - pad) * vidW;
      const dy = vidY + (det.y - pad) * vidH;
      const dw = (det.w + pad * 2) * vidW;
      const dh = (det.h + pad * 2) * vidH;

      this.blurScratchCtx.clearRect(0, 0, bW, bH);
      this.blurScratchCtx.imageSmoothingEnabled = true;
      this.blurScratchCtx.drawImage(this.sourceCanvas, sx, sy, sWidth, sHeight, 0, 0, bW, bH);

      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.roundRect(dx, dy, dw, dh, 4);
      targetCtx.clip();
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.drawImage(this.blurScratchCanvas, 0, 0, bW, bH, dx, dy, dw, dh);
      targetCtx.fillStyle = `rgba(13, 148, 136, ${maskTintAlpha})`;
      targetCtx.fillRect(dx, dy, dw, dh);
      targetCtx.restore();

      if (showMaskBadge) {
        targetCtx.save();
        targetCtx.strokeStyle = 'rgba(20, 184, 166, 0.95)';
        targetCtx.lineWidth = 1.8;
        targetCtx.strokeRect(dx, dy, dw, dh);
        targetCtx.restore();
      }
    }
  }
}
