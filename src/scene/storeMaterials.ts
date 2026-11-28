import * as THREE from 'three';

export interface StoreTextureBundle {
  floorColor: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  woodWall: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  shelfProducts: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createSignTexture(
  label: string,
  sublabel: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 512, 160);

  // Subtle architectural top bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 16);

  // Crisp subtle border
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 156);

  ctx.fillStyle = '#111827';
  ctx.font = '600 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 74);

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(sublabel, 256, 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createLaneNumberTexture(
  laneNumber: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#14B8A6';
  ctx.fillRect(0, 0, 256, 20);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 132px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(laneNumber, 128, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createStoreTextures(maxAnisotropy: number): StoreTextureBundle {
  // 1. Warm light architectural terrazzo floor tile
  const [floorCanvas, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#ECEAE3';
  fctx.fillRect(0, 0, 512, 512);

  // Subtle terrazzo mineral flecks
  const fleckColors = ['#DBD7CE', '#D2CEC4', '#E2DFD6', '#CBD2D9', '#BCC7D0'];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    fctx.fillStyle = fleckColors[Math.floor(rand() * fleckColors.length)];
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.2 + rand() * 2.6;
    fctx.beginPath();
    fctx.arc(x, y, r, 0, Math.PI * 2);
    fctx.fill();
  }

  // Clean 2x2 ceramic tile grout lines
  fctx.strokeStyle = '#CFCBC1';
  fctx.lineWidth = 3.5;
  fctx.strokeRect(1.5, 1.5, 253, 253);
  fctx.strokeRect(257.5, 1.5, 253, 253);
  fctx.strokeRect(1.5, 257.5, 253, 253);
  fctx.strokeRect(257.5, 257.5, 253, 253);

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(11, 11);
  floorColor.anisotropy = maxAnisotropy;

  // 2. Subtle linear bump map for tile seams
  const [bumpCanvas, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#EAEAEA';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#888888';
  bctx.lineWidth = 3;
  bctx.strokeRect(1.5, 1.5, 125, 125);
  bctx.strokeRect(129.5, 1.5, 125, 125);
  bctx.strokeRect(1.5, 129.5, 125, 125);
  bctx.strokeRect(129.5, 129.5, 125, 125);

  const floorBump = new THREE.CanvasTexture(bumpCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(11, 11);
  floorBump.anisotropy = maxAnisotropy;

  // 3. Architectural warm light oak slat frieze texture
  const [woodCanvas, wctx] = makeCanvas(512, 256);
  wctx.fillStyle = '#E2D6C3';
  wctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 24) {
    wctx.fillStyle = x % 48 === 0 ? '#D8C7AE' : '#E5DAC8';
    wctx.fillRect(x, 0, 18, 256);
    wctx.fillStyle = '#B8A68E';
    wctx.fillRect(x + 18, 0, 6, 256);
  }
  const woodWall = new THREE.CanvasTexture(woodCanvas);
  woodWall.colorSpace = THREE.SRGBColorSpace;
  woodWall.wrapS = THREE.RepeatWrapping;
  woodWall.wrapT = THREE.RepeatWrapping;
  woodWall.repeat.set(4, 1);
  woodWall.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow disc
  const [shadowCanvas, sctx] = makeCanvas(128, 128);
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(17, 24, 39, 0.42)');
  grad.addColorStop(0.55, 'rgba(17, 24, 39, 0.16)');
  grad.addColorStop(1, 'rgba(17, 24, 39, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 5. Stocked shelf product rows texture (for interior cooler backdrop)
  const [shelfCanvas, pctx] = makeCanvas(512, 512);
  pctx.fillStyle = '#F8FAFC';
  pctx.fillRect(0, 0, 512, 512);
  const packPalette = [
    '#3B82F6',
    '#14B8A6',
    '#F59E0B',
    '#10B981',
    '#6366F1',
    '#E11D48',
    '#0EA5E9',
    '#F97316',
    '#E5E7EB',
  ];
  for (let row = 0; row < 5; row++) {
    const yBase = 24 + row * 98;
    pctx.fillStyle = '#CBD5E1';
    pctx.fillRect(0, yBase + 72, 512, 10);
    let xCur = 12;
    while (xCur < 490) {
      const w = 22 + Math.floor(rand() * 24);
      const h = 44 + Math.floor(rand() * 24);
      pctx.fillStyle = packPalette[Math.floor(rand() * packPalette.length)];
      pctx.fillRect(xCur, yBase + 72 - h, w, h);
      pctx.fillStyle = 'rgba(255,255,255,0.65)';
      pctx.fillRect(xCur + 3, yBase + 72 - h + 8, Math.max(4, w - 6), 8);
      xCur += w + 6;
    }
  }
  const shelfProducts = new THREE.CanvasTexture(shelfCanvas);
  shelfProducts.colorSpace = THREE.SRGBColorSpace;
  shelfProducts.anisotropy = maxAnisotropy;

  return {
    floorColor,
    floorBump,
    woodWall,
    contactShadow,
    shelfProducts,
    dispose: () => {
      floorColor.dispose();
      floorBump.dispose();
      woodWall.dispose();
      contactShadow.dispose();
      shelfProducts.dispose();
    },
  };
}
