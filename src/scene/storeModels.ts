import * as THREE from 'three';
import {
  StoreTextureBundle,
  createLaneNumberTexture,
  createSignTexture,
} from './storeMaterials';

export interface HumanActorRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torsoGroup: THREE.Group;
  privacyHalo: THREE.Mesh;
  floorRing: THREE.Mesh;
  role: 'customer' | 'worker';
  cart?: THREE.Group;
}

export interface HumanActorConfig {
  role: 'customer' | 'worker';
  topColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  heightScale?: number;
  withCart?: boolean;
}

export function createRetailEnvironment(
  textures: StoreTextureBundle,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): { group: THREE.Group; extraTextures: THREE.Texture[] } {
  const group = new THREE.Group();
  const extraTextures: THREE.Texture[] = [];

  // Floor base slab (polished warm terrazzo, y = 0)
  const floorGeo = new THREE.PlaneGeometry(34, 30);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorColor,
    bumpMap: textures.floorBump,
    bumpScale: 0.015,
    roughness: 0.42,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle architectural base plinth perimeter beneath floor
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.78,
    metalness: 0.05,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.36, 30.4), plinthMat);
  plinth.position.set(0, -0.19, 0);
  group.add(plinth);

  // Subtle floor zone guidance strip near checkout lanes (y = 0.012 to avoid Z-fighting)
  const guideMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.65,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const guideStrip = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 0.24), guideMat);
  guideStrip.rotation.x = -Math.PI / 2;
  guideStrip.position.set(4.5, 0.012, 3.8);
  group.add(guideStrip);

  // Back wall (-Z) and Left wall (-X) — cutaway architectural isometric shell
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf8f8f5,
    roughness: 0.84,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.48,
    metalness: 0.22,
  });
  const woodFriezeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodWall,
    roughness: 0.68,
    metalness: 0.02,
  });

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 4.6, 0.35), wallMat);
  backWall.position.set(0, 2.3, -11.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Wood architectural header frieze on back wall
  const backFrieze = new THREE.Mesh(new THREE.BoxGeometry(33.8, 0.9, 0.14), woodFriezeMat);
  backFrieze.position.set(0, 3.95, -10.96);
  group.add(backFrieze);

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.6, 26), wallMat);
  leftWall.position.set(-12.2, 2.3, 1.6);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const leftFrieze = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 25.6), woodFriezeMat);
  leftFrieze.position.set(-11.96, 3.95, 1.6);
  group.add(leftFrieze);

  // Baseboard kick trim along walls
  const backBase = new THREE.Mesh(new THREE.BoxGeometry(33.8, 0.16, 0.08), trimMat);
  backBase.position.set(0, 0.08, -11.0);
  group.add(backBase);

  const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 25.6), trimMat);
  leftBase.position.set(-12.0, 0.08, 1.6);
  group.add(leftBase);

  // Rear Refrigerated Dairy & Chilled Beverages Wall (composite multi-part unit)
  const coolerGroup = createRefrigeratedWall(textures, isSoftwareGl);
  coolerGroup.position.set(-1.5, 0, -10.35);
  group.add(coolerGroup);

  // Left-wall Bakery & Dry Goods Shelving Bank
  const wallBank = createWallDisplayBank(textures);
  wallBank.position.set(-11.35, 0, -1.8);
  group.add(wallBank);

  // Architectural wall signage
  const dairySignTex = createSignTexture('Fresh & Chilled', 'Dairy · Bakery · Organic', '#14B8A6', maxAnisotropy);
  const marketSignTex = createSignTexture('Retail Market', 'Aisles 01 – 03', '#2563EB', maxAnisotropy);
  extraTextures.push(dairySignTex, marketSignTex);

  const signMat1 = new THREE.MeshStandardMaterial({ color: 0xffffff, map: dairySignTex, roughness: 0.45 });
  const sign1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 0.08), signMat1);
  sign1.position.set(-1.5, 3.35, -10.85);
  group.add(sign1);

  const signMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, map: marketSignTex, roughness: 0.45 });
  const sign2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 0.08), signMat2);
  sign2.rotation.y = Math.PI / 2;
  sign2.position.set(-11.86, 3.35, -1.8);
  group.add(sign2);

  // Overhead minimalist light baffles & architectural ceiling-mounted dome CCTV cameras
  const ceilingRig = createCeilingLightingAndCameras();
  group.add(ceilingRig);

  return { group, extraTextures };
}

function createRefrigeratedWall(
  textures: StoreTextureBundle,
  isSoftwareGl: boolean
): THREE.Group {
  const unit = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.46,
    metalness: 0.18,
  });
  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.55,
  });
  const backDisplayMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.shelfProducts,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.24,
    depthWrite: false,
    clearcoat: 1.0,
  });

  // Main outer body
  const body = new THREE.Mesh(new THREE.BoxGeometry(15.6, 2.55, 1.05), housingMat);
  body.position.set(0, 1.275, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  unit.add(body);

  // Interior lit display plane
  const displayPlane = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 2.05), backDisplayMat);
  displayPlane.position.set(0, 1.32, 0.535);
  unit.add(displayPlane);

  // Top canopy light strip
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.18, 1.2), darkFrameMat);
  canopy.position.set(0, 2.62, 0.05);
  unit.add(canopy);

  // Glass doors & vertical mullions
  const doorCount = 8;
  const doorWidth = 14.8 / doorCount;
  for (let i = 0; i <= doorCount; i++) {
    const x = -7.4 + i * doorWidth;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 0.08), darkFrameMat);
    mullion.position.set(x, 1.32, 0.56);
    unit.add(mullion);
    if (i < doorCount) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.07), darkFrameMat);
      handle.position.set(x + doorWidth - 0.18, 1.26, 0.61);
      unit.add(handle);
    }
  }

  const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 2.1), glassMat);
  glassFront.position.set(0, 1.32, 0.58);
  glassFront.renderOrder = 2;
  unit.add(glassFront);

  return unit;
}

function createWallDisplayBank(textures: StoreTextureBundle): THREE.Group {
  const bank = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.65,
    metalness: 0.12,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xd6c2a5,
    roughness: 0.72,
    metalness: 0.04,
  });
  const goodsMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.shelfProducts,
    roughness: 0.7,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.35, 11.4), frameMat);
  body.position.set(0, 1.175, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  bank.add(body);

  const woodCap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 11.5), oakMat);
  woodCap.position.set(0.04, 2.4, 0);
  bank.add(woodCap);

  const frontGoods = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.9), goodsMat);
  frontGoods.rotation.y = Math.PI / 2;
  frontGoods.position.set(0.49, 1.22, 0);
  bank.add(frontGoods);

  return bank;
}

function createCeilingLightingAndCameras(): THREE.Group {
  const rig = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.45,
    metalness: 0.35,
  });
  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfffdf7,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });

  // Subtle architectural ceiling light tracks along back/left perimeter so they never obstruct isometric sightlines
  const trackPositions = [
    { x: -3.5, y: 4.5, z: -9.0, w: 18, d: 0.16 },
    { x: -10.0, y: 4.5, z: -0.5, w: 0.16, d: 16 },
  ];
  for (const t of trackPositions) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(t.w, 0.1, t.d), railMat);
    housing.position.set(t.x, t.y, t.z);
    rig.add(housing);

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.08, t.w - 0.1), 0.04, Math.max(0.08, t.d - 0.1)),
      emitterMat
    );
    diffuser.position.set(t.x, t.y - 0.06, t.z);
    rig.add(diffuser);
  }

  // Subtle realistic white dome CCTV cameras mounted on back/left architectural wall brackets
  const camCoords = [
    { x: -6.8, y: 4.15, z: -10.55 },
    { x: 4.8, y: 4.15, z: -10.55 },
    { x: -11.55, y: 4.15, z: 2.2 },
  ];
  const domeBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.15,
  });
  const domeLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.1,
    metalness: 0.35,
    clearcoat: 1.0,
  });
  const accentRingMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.35,
    metalness: 0.2,
  });

  for (const c of camCoords) {
    const cam = new THREE.Group();
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.12, 16), domeBodyMat);
    mount.position.y = 0.06;
    cam.add(mount);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 20), accentRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.0;
    cam.add(ring);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      domeLensMat
    );
    dome.position.y = 0.0;
    cam.add(dome);

    cam.position.set(c.x, c.y, c.z);
    rig.add(cam);
  }

  return rig;
}

export function createGondolaAisle(
  aisleLabel: string,
  subLabel: string,
  accentHex: string,
  seedOffset: number,
  maxAnisotropy: number
): { group: THREE.Group; signTexture: THREE.CanvasTexture } {
  const group = new THREE.Group();
  const length = 7.4;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.45,
  });
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.62,
    metalness: 0.08,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.42,
    metalness: 0.12,
  });

  // Base plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, length), frameMat);
  base.position.set(0, 0.11, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Center divider spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.88, length - 0.08), shelfMat);
  spine.position.set(0, 1.06, 0);
  spine.castShadow = true;
  group.add(spine);

  // End cap header frames
  for (const endZ of [-length / 2, length / 2]) {
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.98, 0.12), frameMat);
    endCap.position.set(0, 0.99, endZ);
    endCap.castShadow = true;
    group.add(endCap);
  }

  // 4 shelf tiers + colorful stocked retail packages
  const productColors = [
    0x2563eb,
    0x14b8a6,
    0xf59e0b,
    0xef4444,
    0x8b5cf6,
    0x10b981,
    0xf97316,
    0x0ea5e9,
    0xe2e8f0,
    0xfde68a,
  ];
  const prodMats = productColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.58,
        metalness: 0.04,
      })
  );
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  let seed = 101 + seedOffset * 37;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const shelfHeights = [0.46, 0.94, 1.42, 1.88];
  for (let s = 0; s < shelfHeights.length; s++) {
    const y = shelfHeights[s];
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, length - 0.14), shelfMat);
    deck.position.set(0, y, 0);
    deck.receiveShadow = true;
    group.add(deck);

    // Price tag rail on both sides
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.05, length - 0.16), railMat);
      rail.position.set(side * 0.585, y, 0);
      group.add(rail);

      // Stocked product boxes along shelf (grouped by color blocks like real supermarket categories)
      if (s < 3) {
        let zCursor = -length / 2 + 0.42;
        while (zCursor < length / 2 - 0.42) {
          const blockMat = prodMats[Math.floor(rand() * prodMats.length)];
          const blockCount = 2 + Math.floor(rand() * 3);
          const itemW = 0.24 + rand() * 0.1;
          const itemH = 0.24 + rand() * 0.13;
          const itemD = 0.2 + rand() * 0.14;
          for (let b = 0; b < blockCount && zCursor < length / 2 - 0.35; b++) {
            const item = new THREE.Mesh(boxGeo, blockMat);
            item.scale.set(itemW, itemH, itemD);
            item.position.set(side * (0.28 + (rand() - 0.5) * 0.05), y + 0.03 + itemH / 2, zCursor);
            item.castShadow = false;
            item.receiveShadow = true;
            group.add(item);
            zCursor += itemD + 0.06;
          }
          zCursor += 0.14;
        }
      }
    }
  }

  // Clean elevated aisle header blade sign
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 10), poleMat);
  pole.position.set(0, 2.34, 0);
  group.add(pole);

  const signTexture = createSignTexture(aisleLabel, subLabel, accentHex, maxAnisotropy);
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: signTexture,
    roughness: 0.42,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.52, 0.06), signMat);
  signBoard.position.set(0, 2.75, 0);
  group.add(signBoard);

  return { group, signTexture };
}

export function createProduceIsland(): THREE.Group {
  const island = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xd8c3a5,
    roughness: 0.72,
    metalness: 0.03,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.18,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xb08968,
    roughness: 0.82,
    metalness: 0.02,
  });

  // Base pedestal
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.74, 4.4), darkBaseMat);
  base.position.set(0, 0.37, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  island.add(base);

  // Oak tabletop rim
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.12, 4.6), oakMat);
  top.position.set(0, 0.79, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  island.add(top);

  // Center raised wooden divider ridge
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 4.2), oakMat);
  ridge.position.set(0, 1.04, 0);
  island.add(ridge);

  // Wooden produce crates with stylized fresh produce mounds (apples, citrus, greens, pears)
  const produceColors = [0xdc2626, 0xf59e0b, 0x16a34a, 0x84cc16, 0xea580c, 0x22c55e];
  const sphereGeo = new THREE.SphereGeometry(0.11, 10, 8);
  let idx = 0;

  for (const sideX of [-0.68, 0.68]) {
    for (let z = -1.48; z <= 1.49; z += 0.98) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.82), crateMat);
      crate.position.set(sideX, 0.94, z);
      crate.rotation.z = sideX < 0 ? 0.14 : -0.14;
      island.add(crate);

      const fruitMat = new THREE.MeshStandardMaterial({
        color: produceColors[idx % produceColors.length],
        roughness: 0.48,
        metalness: 0.02,
      });
      idx++;

      for (let fx = -0.26; fx <= 0.27; fx += 0.26) {
        for (let fz = -0.22; fz <= 0.23; fz += 0.22) {
          const fruit = new THREE.Mesh(sphereGeo, fruitMat);
          fruit.position.set(sideX + fx, 1.06, z + fz);
          island.add(fruit);
        }
      }
    }
  }

  return island;
}

export function createCheckoutLane(
  laneNumber: string,
  maxAnisotropy: number
): { group: THREE.Group; laneTexture: THREE.CanvasTexture } {
  const lane = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.55,
    metalness: 0.12,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.46,
    metalness: 0.24,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.78,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x2563eb,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // Main counter cabinet
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 3.2), bodyMat);
  cabinet.position.set(0, 0.44, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  lane.add(cabinet);

  // Dark kickplate base
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 3.24), slateMat);
  kick.position.set(0, 0.07, 0);
  lane.add(kick);

  // Conveyor belt (dark matte rubber)
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 1.65), slateMat);
  belt.position.set(0, 0.9, -0.58);
  lane.add(belt);

  // Stainless bagging area & scanner plate
  const bagging = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 1.1), steelMat);
  bagging.position.set(0, 0.9, 0.92);
  lane.add(bagging);

  // POS terminal stand & display
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.36, 10), slateMat);
  stand.position.set(-0.24, 1.06, 0.36);
  lane.add(stand);

  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.04), slateMat);
  monitor.position.set(-0.24, 1.28, 0.36);
  monitor.rotation.y = Math.PI * 0.18;
  lane.add(monitor);

  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.21), screenMat);
  display.position.set(-0.22, 1.28, 0.382);
  display.rotation.y = Math.PI * 0.18;
  lane.add(display);

  // Tall lane number indicator pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 12), steelMat);
  pole.position.set(0.34, 1.25, 0.2);
  lane.add(pole);

  const laneTexture = createLaneNumberTexture(laneNumber, maxAnisotropy);
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: laneTexture,
    roughness: 0.35,
  });
  const cubeSign = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), signMat);
  cubeSign.position.set(0.34, 2.55, 0.2);
  lane.add(cubeSign);

  // Cashier stool
  const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.18, 0.56, 10), slateMat);
  stoolLeg.position.set(-0.82, 0.28, 0.42);
  lane.add(stoolLeg);
  const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 14), slateMat);
  stoolSeat.position.set(-0.82, 0.58, 0.42);
  lane.add(stoolSeat);

  return { group: lane, laneTexture };
}

export function createShoppingCart(contactShadowTex: THREE.CanvasTexture): THREE.Group {
  const cart = new THREE.Group();

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.2,
    metalness: 0.82,
  });
  const basketMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.68,
    transparent: true,
    opacity: 0.72,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.42,
    metalness: 0.08,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.7,
    metalness: 0.15,
  });

  // Soft contact shadow grounded at y = 0.014
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  cart.add(shadow);

  // 4 caster wheels
  const wheelGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wx of [-0.24, 0.24]) {
    for (const wz of [-0.32, 0.34]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, 0.065, wz);
      cart.add(wheel);
    }
  }

  // Lower chassis tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.72), chromeMat);
  tray.position.set(0, 0.18, 0.02);
  cart.add(tray);

  // Rear upright frame rails
  for (const rx of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.82, 8), chromeMat);
    rail.position.set(rx, 0.56, -0.34);
    rail.rotation.x = -0.14;
    cart.add(rail);
  }

  // Basket main volume + upper chrome rim
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.72), basketMat);
  basket.position.set(0, 0.68, 0.04);
  basket.castShadow = true;
  cart.add(basket);

  // Grocery items inside cart for natural retail realism
  const item1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.2, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })
  );
  item1.position.set(-0.1, 0.64, 0.1);
  cart.add(item1);

  const item2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.22, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55 })
  );
  item2.position.set(0.11, 0.65, -0.05);
  cart.add(item2);

  // Push handle bar
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.54, 10), handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.95, -0.4);
  cart.add(handle);

  return cart;
}

export function createHumanActor(
  config: HumanActorConfig,
  contactShadowTex: THREE.CanvasTexture
): HumanActorRig {
  const root = new THREE.Group();
  const scale = config.heightScale ?? 1.0;

  const skinMat = new THREE.MeshStandardMaterial({
    color: config.skinColor,
    roughness: 0.64,
    metalness: 0.02,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: config.topColor,
    roughness: config.role === 'worker' ? 0.52 : 0.74,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: config.pantsColor,
    roughness: 0.78,
    metalness: 0.03,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.65,
    metalness: 0.08,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: config.hairColor,
    roughness: 0.85,
    metalness: 0.02,
  });

  // Grounded contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Subtle floor ring for Retail Intelligence section (anonymous tracking cue, opacity driven by scroll)
  const ringColor = config.role === 'worker' ? 0x14b8a6 : 0x2563eb;
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.44, 0.52, 28),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.022;
  root.add(floorRing);

  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  // Left & Right Legs pivoted at hip (y = 0.82)
  const makeLeg = (offsetX: number) => {
    const hip = new THREE.Group();
    hip.position.set(offsetX, 0.82, 0);

    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.6, 6, 10), pantsMat);
    legMesh.position.y = -0.37;
    legMesh.castShadow = true;
    hip.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.775, 0.04);
    hip.add(shoe);

    return hip;
  };

  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  body.add(leftLeg, rightLeg);

  // Upper torso group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.82, 0);
  body.add(torsoGroup);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
  pelvis.position.y = 0.06;
  torsoGroup.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 12), topMat);
  torso.scale.set(1.06, 1.0, 0.72);
  torso.position.y = 0.36;
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Store Worker uniform collar & small chest ID badge detail (no face/identity)
  if (config.role === 'worker') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 })
    );
    collar.position.y = 0.62;
    torsoGroup.add(collar);

    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.045, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    badge.position.set(0.09, 0.45, 0.135);
    torsoGroup.add(badge);
  }

  // Arms pivoted at shoulder (y = 0.54 relative to torsoGroup)
  const makeArm = (offsetX: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(offsetX, 0.54, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.16, 5, 8), topMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 5, 8), skinMat);
    forearm.position.y = -0.34;
    shoulder.add(forearm);

    return shoulder;
  };

  const leftArm = makeArm(-0.25);
  const rightArm = makeArm(0.25);
  torsoGroup.add(leftArm, rightArm);

  // Neck, Head, and Hair cap
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.09, 10), skinMat);
  neck.position.y = 0.66;
  torsoGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinMat);
  head.scale.set(0.95, 1.06, 0.98);
  head.position.y = 0.81;
  head.castShadow = true;
  torsoGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.83, -0.01);
  torsoGroup.add(hair);

  // Subtle translucent privacy protection shield around the head region (fades in smoothly during Privacy sections)
  const privacyHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 16, 12),
    new THREE.MeshStandardMaterial({
      color: config.role === 'worker' ? 0x14b8a6 : 0x2563eb,
      transparent: true,
      opacity: 0,
      roughness: 0.15,
      metalness: 0.05,
      depthWrite: false,
    })
  );
  privacyHalo.position.y = 0.81;
  privacyHalo.renderOrder = 3;
  torsoGroup.add(privacyHalo);

  return {
    root,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torsoGroup,
    privacyHalo,
    floorRing,
    role: config.role,
  };
}
