import * as THREE from 'three';
import { ModuleId, WORKFLOW_MODULES } from '../data/workflowStages';
import { StudioMaterialLibrary } from './materials';
import { ProceduralTexturePack } from './textures';

const _focusScale = new THREE.Vector3();
const _chassisScale = new THREE.Vector3();

export interface BuiltModuleHandle {
  id: ModuleId;
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  selectionRing: THREE.Mesh;
  accentGlowMat: THREE.MeshStandardMaterial;
  baseY: number;
  update: (
    elapsedSec: number,
    activation: number,
    isSelected: boolean,
    isHovered: boolean,
    isBackgroundDimmed: boolean,
  ) => void;
  dispose: () => void;
}

function createRoundedPlinthGeometry(width: number, depth: number, height: number, radius = 0.22): THREE.ExtrudeGeometry {
  const hw = width / 2 - radius;
  const hd = depth / 2 - radius;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - radius);
  shape.lineTo(hw, -hd - radius);
  shape.quadraticCurveTo(hw + radius, -hd - radius, hw + radius, -hd);
  shape.lineTo(hw + radius, hd);
  shape.quadraticCurveTo(hw + radius, hd + radius, hw, hd + radius);
  shape.lineTo(-hw, hd + radius);
  shape.quadraticCurveTo(-hw - radius, hd + radius, -hw - radius, hd);
  shape.lineTo(-hw - radius, -hd);
  shape.quadraticCurveTo(-hw - radius, -hd - radius, -hw, -hd - radius);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function buildAllWorkflowModules(
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
): Record<ModuleId, BuiltModuleHandle> {
  const handles = {} as Record<ModuleId, BuiltModuleHandle>;

  for (const spec of WORKFLOW_MODULES) {
    const isHero = spec.id === 'privacy-intelligence';
    const plinthW = isHero ? 3.2 : 2.55;
    const plinthD = isHero ? 3.2 : 2.35;
    const plinthH = isHero ? 0.24 : 0.18;

    const root = new THREE.Group();
    root.name = `module-${spec.id}`;
    root.position.set(spec.position[0], spec.position[1], spec.position[2]);

    const localDisposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      localDisposables.push(item);
      return item;
    };

    // Soft radial contact shadow grounded at y = 0.015
    const shadowGeo = track(new THREE.PlaneGeometry(plinthW * 1.45, plinthD * 1.45));
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    const contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadowMesh.rotation.x = -Math.PI / 2;
    contactShadowMesh.position.y = 0.015;
    root.add(contactShadowMesh);

    // Floating chassis sub-group (gently hovers on selection/activation)
    const chassis = new THREE.Group();
    chassis.position.y = 0.12;
    root.add(chassis);

    // Lower slate architectural skirt for crisp floor separation
    const skirtGeo = track(createRoundedPlinthGeometry(plinthW + 0.06, plinthD + 0.06, 0.08, 0.25));
    const skirtMesh = new THREE.Mesh(skirtGeo, mats.slateSkirt);
    skirtMesh.position.y = -0.04;
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    chassis.add(skirtMesh);

    // Main beveled plinth
    const plinthGeo = track(createRoundedPlinthGeometry(plinthW, plinthD, plinthH, 0.24));
    const plinthMesh = new THREE.Mesh(plinthGeo, mats.ceramicWhite);
    plinthMesh.position.y = 0.04;
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    chassis.add(plinthMesh);

    // Brushed aluminum inset trim plate
    const trimGeo = track(createRoundedPlinthGeometry(plinthW - 0.26, plinthD - 0.26, 0.04, 0.16));
    const trimMesh = new THREE.Mesh(trimGeo, mats.warmSlateBase);
    trimMesh.position.y = plinthH + 0.06;
    trimMesh.receiveShadow = true;
    chassis.add(trimMesh);

    // Per-module glowing accent material (for active workflow highlight)
    const accentColor = new THREE.Color(spec.accentHex);
    const accentGlowMat = track(
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.28,
        roughness: 0.25,
        metalness: 0.2,
      }),
    );

    // Selection / focus halo ring around pedestal
    const ringGeo = track(
      new THREE.RingGeometry(Math.max(plinthW, plinthD) * 0.62, Math.max(plinthW, plinthD) * 0.67, 48),
    );
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const selectionRing = new THREE.Mesh(ringGeo, ringMat);
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.03;
    root.add(selectionRing);

    // Angled 3D architectural label plaque in front of pedestal (+Z side)
    const labelW = isHero ? 2.6 : 2.25;
    const labelH = labelW * 0.26;
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0, 0.26, plinthD * 0.5 + 0.48);
    plaqueGroup.rotation.x = -Math.PI / 3.1;

    const plaqueBaseGeo = track(new THREE.BoxGeometry(labelW + 0.08, labelH + 0.08, 0.05));
    const plaqueBase = new THREE.Mesh(plaqueBaseGeo, mats.graphiteMetal);
    plaqueBase.castShadow = true;
    plaqueGroup.add(plaqueBase);

    const labelTex = textures.moduleLabels[spec.id];
    const plaqueFaceGeo = track(new THREE.PlaneGeometry(labelW, labelH));
    const plaqueFaceMat = track(
      new THREE.MeshBasicMaterial({
        map: labelTex,
        color: 0xffffff,
      }),
    );
    const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueFace.position.z = 0.028;
    plaqueGroup.add(plaqueFace);
    root.add(plaqueGroup);

    // Invisible simplified proxy hitbox for crisp raycasting
    const hitGeo = track(new THREE.BoxGeometry(plinthW + 0.6, 3.1, plinthD + 0.8));
    const hitProxy = new THREE.Mesh(hitGeo, mats.hitProxy);
    hitProxy.position.set(0, 1.55, 0.15);
    hitProxy.userData.moduleId = spec.id;
    hitProxy.layers.set(1);
    root.add(hitProxy);

    // Build specific 3D geometry per module
    let customUpdate: (
      elapsed: number,
      activation: number,
      isSelected: boolean,
      isBackgroundDimmed: boolean,
    ) => void = () => {};

    if (spec.id === 'live-camera') {
      customUpdate = populateLiveCameraModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'video-upload') {
      customUpdate = populateVideoUploadModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'video-processing') {
      customUpdate = populateVideoProcessingModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'privacy-intelligence') {
      customUpdate = populatePrivacyIntelligenceModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'privacy-protection') {
      customUpdate = populatePrivacyProtectionModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'privacy-output') {
      customUpdate = populatePrivacyOutputModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    } else if (spec.id === 'analytics-report') {
      customUpdate = populateAnalyticsModule(chassis, plinthH, mats, textures, accentGlowMat, track);
    }

    handles[spec.id] = {
      id: spec.id,
      root,
      hitProxy,
      selectionRing,
      accentGlowMat,
      baseY: spec.position[1],
      update: (elapsedSec, activation, isSelected, isHovered, isBackgroundDimmed) => {
        const targetFloat = isSelected ? 0.16 : isHovered ? 0.09 : activation * 0.1;
        chassis.position.y += (0.12 + targetFloat - chassis.position.y) * 0.12;

        // Keep non-selected stages visible in background at slightly smaller scale & subdued glow
        const targetChassisScale = isBackgroundDimmed ? 0.88 : 1.0;
        _chassisScale.setScalar(targetChassisScale);
        chassis.scale.lerp(_chassisScale, 0.12);

        const targetRingOpacity = isSelected
          ? 0.88
          : activation > 0.1
            ? 0.45 * activation
            : isHovered
              ? 0.42
              : 0;
        ringMat.opacity += (targetRingOpacity - ringMat.opacity) * 0.14;

        const targetEmissive = isBackgroundDimmed
          ? 0.08
          : 0.22 + activation * 1.15 + (isSelected ? 0.55 : 0);
        accentGlowMat.emissiveIntensity += (targetEmissive - accentGlowMat.emissiveIntensity) * 0.14;

        customUpdate(elapsedSec, activation, isSelected, isBackgroundDimmed);
      },
      dispose: () => {
        for (const item of localDisposables) item.dispose();
      },
    };
  }

  return handles;
}

function addFramedScreen(
  parent: THREE.Object3D,
  width: number,
  height: number,
  texture: THREE.Texture,
  mats: StudioMaterialLibrary,
  track: <T extends { dispose: () => void }>(item: T) => T,
): { group: THREE.Group; screenMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const frameGeo = track(new THREE.BoxGeometry(width + 0.055, height + 0.055, 0.055));
  const frame = new THREE.Mesh(frameGeo, mats.graphiteMetal);
  frame.castShadow = true;
  group.add(frame);

  const screenGeo = track(new THREE.PlaneGeometry(width, height));
  const screenMat = track(
    new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.42,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.03;
  group.add(screen);

  parent.add(group);
  return { group, screenMat };
}

function populateLiveCameraModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Articulated camera stanchion & gimbal arm anchored cleanly toward back-left
  const baseColGeo = track(new THREE.CylinderGeometry(0.12, 0.17, 0.62, 24));
  const baseCol = new THREE.Mesh(baseColGeo, mats.brushedAluminum);
  baseCol.position.set(-0.62, topY + 0.31, -0.58);
  baseCol.castShadow = true;
  chassis.add(baseCol);

  const gimbal = new THREE.Group();
  gimbal.position.set(-0.62, topY + 0.68, -0.58);
  chassis.add(gimbal);

  const ballGeo = track(new THREE.SphereGeometry(0.12, 20, 16));
  const ball = new THREE.Mesh(ballGeo, mats.graphiteMetal);
  gimbal.add(ball);

  const camBodyGroup = new THREE.Group();
  camBodyGroup.rotation.y = Math.PI * 0.12;
  camBodyGroup.rotation.z = -0.06;
  gimbal.add(camBodyGroup);

  const housingGeo = track(new THREE.BoxGeometry(0.76, 0.38, 0.4));
  const housing = new THREE.Mesh(housingGeo, mats.ceramicWhite);
  housing.position.x = 0.22;
  housing.castShadow = true;
  camBodyGroup.add(housing);

  const visorGeo = track(new THREE.BoxGeometry(0.84, 0.05, 0.46));
  const visor = new THREE.Mesh(visorGeo, mats.brushedAluminum);
  visor.position.set(0.25, 0.21, 0);
  visor.castShadow = true;
  camBodyGroup.add(visor);

  const barrelGeo = track(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 24));
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, mats.darkLensHousing);
  barrel.position.set(0.64, -0.01, 0);
  camBodyGroup.add(barrel);

  const lensGlassGeo = track(new THREE.SphereGeometry(0.11, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.45));
  lensGlassGeo.rotateZ(-Math.PI / 2);
  const lensGlass = new THREE.Mesh(lensGlassGeo, mats.opticalLensGlass);
  lensGlass.position.set(0.7, -0.01, 0);
  camBodyGroup.add(lensGlass);

  const statusRingGeo = track(new THREE.TorusGeometry(0.155, 0.018, 12, 32));
  statusRingGeo.rotateY(Math.PI / 2);
  const statusRing = new THREE.Mesh(statusRingGeo, accentMat);
  statusRing.position.set(0.6, -0.01, 0);
  camBodyGroup.add(statusRing);

  // Balanced overview CCTV monitor (1.58:1 matching 512x324); scales up cleanly when focused
  const { group: feedGroup, screenMat } = addFramedScreen(
    chassis,
    1.44,
    0.911,
    textures.liveFeed,
    mats,
    track,
  );
  const baseFeedY = topY + 0.58;
  feedGroup.position.set(0.24, baseFeedY, 0.44);
  feedGroup.rotation.y = 0.16;
  feedGroup.rotation.x = -0.1;

  const ledGeo = track(new THREE.SphereGeometry(0.038, 12, 10));
  const ledMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.4,
    }),
  );
  const recLed = new THREE.Mesh(ledGeo, ledMat);
  recLed.position.set(0.48, 0.14, 0.21);
  camBodyGroup.add(recLed);

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    const panAmp = 0.14 + activation * 0.14;
    gimbal.rotation.y = Math.sin(elapsed * 0.9) * panAmp;
    screenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.22 + activation * 0.35;
    ledMat.emissiveIntensity = isBackgroundDimmed
      ? 0.15
      : 0.35 + activation * (0.85 + 0.65 * Math.sin(elapsed * 5.0));

    const focused = isSelected || activation > 0.5;
    const targetScale = isSelected ? 1.58 : focused ? 1.44 : 1.0;
    const targetY = focused ? baseFeedY + 0.32 : baseFeedY;
    _focusScale.setScalar(targetScale);
    feedGroup.scale.lerp(_focusScale, 0.14);
    feedGroup.position.y += (targetY - feedGroup.position.y) * 0.14;
  };
}

function populateVideoUploadModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Stacked media cartridges anchored neatly at rear-left
  for (let i = 0; i < 3; i++) {
    const slabGeo = track(new THREE.BoxGeometry(0.95 - i * 0.08, 0.1, 0.8 - i * 0.06));
    const slab = new THREE.Mesh(slabGeo, i === 2 ? mats.studioGlass : mats.ceramicWhite);
    slab.position.set(-0.46, topY + 0.07 + i * 0.14, -0.54);
    slab.castShadow = true;
    chassis.add(slab);
  }

  // 3D Upload arrow emblem floating over media drive
  const arrowGroup = new THREE.Group();
  arrowGroup.position.set(-0.46, topY + 0.64, -0.54);
  const stemGeo = track(new THREE.BoxGeometry(0.12, 0.24, 0.09));
  const stem = new THREE.Mesh(stemGeo, accentMat);
  stem.position.y = -0.07;
  arrowGroup.add(stem);

  const headGeo = track(new THREE.ConeGeometry(0.2, 0.22, 4));
  headGeo.rotateY(Math.PI / 4);
  const head = new THREE.Mesh(headGeo, accentMat);
  head.position.y = 0.13;
  arrowGroup.add(head);
  chassis.add(arrowGroup);

  // Balanced overview recorded clip playback monitor (1.58:1 matching 512x324)
  const { group: thumbGroup, screenMat } = addFramedScreen(
    chassis,
    1.44,
    0.911,
    textures.uploadThumb,
    mats,
    track,
  );
  const baseThumbY = topY + 0.58;
  thumbGroup.position.set(0.24, baseThumbY, 0.44);
  thumbGroup.rotation.y = 0.16;
  thumbGroup.rotation.x = -0.1;

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    arrowGroup.position.y = topY + 0.64 + Math.sin(elapsed * 2.2) * (0.04 + activation * 0.06);
    screenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.22 + activation * 0.34;

    const focused = isSelected || activation > 0.5;
    const targetScale = isSelected ? 1.58 : focused ? 1.44 : 1.0;
    const targetY = focused ? baseThumbY + 0.32 : baseThumbY;
    _focusScale.setScalar(targetScale);
    thumbGroup.scale.lerp(_focusScale, 0.14);
    thumbGroup.position.y += (targetY - thumbGroup.position.y) * 0.14;
  };
}

function populateVideoProcessingModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Dual precision conveyor rails set toward back of chassis
  for (const zOff of [-0.82, -0.18]) {
    const railGeo = track(new THREE.BoxGeometry(1.96, 0.07, 0.08));
    const rail = new THREE.Mesh(railGeo, mats.brushedAluminum);
    rail.position.set(0, topY + 0.07, zOff);
    rail.castShadow = true;
    chassis.add(rail);
  }

  // Central computer-vision scanner gantry arch
  const archGroup = new THREE.Group();
  for (const zOff of [-0.88, -0.12]) {
    const pillarGeo = track(new THREE.BoxGeometry(0.2, 0.92, 0.12));
    const pillar = new THREE.Mesh(pillarGeo, mats.graphiteMetal);
    pillar.position.set(0, topY + 0.48, zOff);
    pillar.castShadow = true;
    archGroup.add(pillar);
  }
  const bridgeGeo = track(new THREE.BoxGeometry(0.24, 0.15, 0.92));
  const bridge = new THREE.Mesh(bridgeGeo, mats.ceramicWhite);
  bridge.position.set(0, topY + 0.98, -0.5);
  bridge.castShadow = true;
  archGroup.add(bridge);

  const scanBeamGeo = track(new THREE.BoxGeometry(0.05, 0.05, 0.8));
  const scanBeam = new THREE.Mesh(scanBeamGeo, accentMat);
  scanBeam.position.set(0, topY + 0.86, -0.5);
  archGroup.add(scanBeam);
  chassis.add(archGroup);

  // Sliding extracted 16:9 video frame wafers moving through the scanner
  const frameWafers: THREE.Mesh[] = [];
  const waferGeo = track(new THREE.BoxGeometry(0.04, 0.48, 0.85));
  const waferMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.processingFrame,
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveMap: textures.processingFrame,
      emissiveIntensity: 0.28,
      roughness: 0.28,
    }),
  );

  for (let i = 0; i < 4; i++) {
    const wafer = new THREE.Mesh(waferGeo, waferMat);
    wafer.position.set(-0.75 + i * 0.5, topY + 0.44, -0.5);
    wafer.castShadow = true;
    chassis.add(wafer);
    frameWafers.push(wafer);
  }

  // Balanced overview Stage 2 Video Processing Monitor upfront
  const { group: procScreen, screenMat: procScreenMat } = addFramedScreen(
    chassis,
    1.52,
    0.962,
    textures.processingMonitor,
    mats,
    track,
  );
  const baseProcY = topY + 0.6;
  procScreen.position.set(0, baseProcY, 0.54);
  procScreen.rotation.x = -0.14;

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    const speed = 0.36 + activation * 0.52;
    for (let i = 0; i < frameWafers.length; i++) {
      const phase = (elapsed * speed + i * 0.25) % 1;
      frameWafers[i].position.x = -0.86 + phase * 1.72;
      const exitBoost = phase > 0.5 ? Math.sin((phase - 0.5) * Math.PI) * 0.08 * activation : 0;
      frameWafers[i].position.y = topY + 0.44 + exitBoost;
      const distCenter = Math.abs(frameWafers[i].position.x);
      const scaleLift = distCenter < 0.22 ? 1.09 : 1.0;
      frameWafers[i].scale.setScalar(scaleLift);
    }
    scanBeam.scale.set(1 + activation * 0.65, 1 + activation * 0.4, 1);
    waferMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.2 + activation * 0.32;
    procScreenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.24 + activation * 0.36;

    const focused = isSelected || activation > 0.5;
    const targetScale = focused ? 1.6 : 1.0;
    const targetY = focused ? baseProcY + 0.34 : baseProcY;
    _focusScale.setScalar(targetScale);
    procScreen.scale.lerp(_focusScale, 0.14);
    procScreen.position.y += (targetY - procScreen.position.y) * 0.14;
  };
}

function populatePrivacyIntelligenceModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Stepped octagonal AI core pedestal set back cleanly behind the hero monitor
  const coreBaseGeo = track(new THREE.CylinderGeometry(0.98, 1.1, 0.16, 8));
  const coreBase = new THREE.Mesh(coreBaseGeo, mats.graphiteMetal);
  coreBase.position.set(0, topY + 0.08, -0.34);
  coreBase.castShadow = true;
  chassis.add(coreBase);

  const ring1Geo = track(new THREE.TorusGeometry(0.68, 0.052, 16, 48));
  const ring1 = new THREE.Mesh(ring1Geo, mats.graphiteMetal);
  ring1.position.set(0, topY + 1.02, -0.34);
  chassis.add(ring1);

  const ring2Geo = track(new THREE.TorusGeometry(0.5, 0.04, 14, 42));
  const ring2 = new THREE.Mesh(ring2Geo, accentMat);
  ring2.position.set(0, topY + 1.02, -0.34);
  chassis.add(ring2);

  const crystalGeo = track(new THREE.OctahedronGeometry(0.34, 0));
  const crystal = new THREE.Mesh(crystalGeo, accentMat);
  crystal.position.set(0, topY + 1.02, -0.34);
  crystal.castShadow = true;
  chassis.add(crystal);

  const domeGeo = track(new THREE.CylinderGeometry(0.88, 0.94, 1.32, 24, 1, true));
  const dome = new THREE.Mesh(domeGeo, mats.studioGlass);
  dome.position.set(0, topY + 0.9, -0.34);
  dome.renderOrder = 3;
  chassis.add(dome);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const strutGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 1.32, 8));
    const strut = new THREE.Mesh(strutGeo, mats.graphiteMetal);
    strut.position.set(Math.cos(angle) * 0.9, topY + 0.9, -0.34 + Math.sin(angle) * 0.9);
    chassis.add(strut);
  }

  const crownGeo = track(new THREE.TorusGeometry(0.88, 0.052, 14, 36));
  crownGeo.rotateX(Math.PI / 2);
  const crown = new THREE.Mesh(crownGeo, mats.graphiteMetal);
  crown.position.set(0, topY + 1.56, -0.34);
  crown.castShadow = true;
  chassis.add(crown);

  // Proportional Hero Computer Vision Monitor in overview (1.82x1.15); expands to ~2.7x1.7 when focused!
  const { group: intelMonitor, screenMat } = addFramedScreen(
    chassis,
    1.82,
    1.15,
    textures.intelligenceFrame,
    mats,
    track,
  );
  const baseIntelY = topY + 0.68;
  intelMonitor.position.set(0, baseIntelY, 0.82);
  intelMonitor.rotation.x = -0.15;

  const reticleGeo = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.88, 1.21, 0.07)));
  const reticleMat = track(
    new THREE.LineBasicMaterial({
      color: 0x4f46e5,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const reticle = new THREE.LineSegments(reticleGeo, reticleMat);
  reticle.position.set(0, 0, 0.055);
  intelMonitor.add(reticle);

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    const spinRate = 0.55 + activation * 1.1;
    ring1.rotation.y = elapsed * spinRate;
    ring1.rotation.x = Math.sin(elapsed * 0.7) * 0.35;
    ring2.rotation.x = elapsed * spinRate * 1.2;
    ring2.rotation.z = elapsed * 0.4;
    crystal.rotation.y = -elapsed * spinRate * 0.8;
    crystal.position.y = topY + 0.98 + Math.sin(elapsed * 1.8) * 0.05;
    screenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.24 + activation * 0.42;
    reticleMat.opacity = isBackgroundDimmed ? 0.16 : 0.42 + activation * 0.58;

    const focused = isSelected || activation > 0.5;
    const targetScale = focused ? 1.54 : 1.0;
    const targetY = focused ? baseIntelY + 0.36 : baseIntelY;
    _focusScale.setScalar(targetScale);
    intelMonitor.scale.lerp(_focusScale, 0.14);
    intelMonitor.position.y += (targetY - intelMonitor.position.y) * 0.14;
  };
}

function populatePrivacyProtectionModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Dual transformation chamber pillars + translucent optical filter prism set toward rear
  for (const xOff of [-0.66, 0.66]) {
    const colGeo = track(new THREE.BoxGeometry(0.2, 0.92, 0.46));
    const col = new THREE.Mesh(colGeo, mats.ceramicWhite);
    col.position.set(xOff, topY + 0.46, -0.54);
    col.castShadow = true;
    chassis.add(col);
  }

  const prismGeo = track(new THREE.BoxGeometry(0.14, 0.98, 0.84));
  const prism = new THREE.Mesh(prismGeo, mats.studioGlass);
  prism.position.set(0, topY + 0.56, -0.54);
  prism.renderOrder = 3;
  chassis.add(prism);

  const maskBarGeo = track(new THREE.BoxGeometry(0.18, 0.14, 0.9));
  const maskBar = new THREE.Mesh(maskBarGeo, accentMat);
  maskBar.position.set(0, topY + 0.56, -0.54);
  chassis.add(maskBar);

  // Balanced overview Before-and-After comparison monitor (1.584:1 matching 640x404)
  const { group: splitScreen, screenMat } = addFramedScreen(
    chassis,
    1.64,
    1.035,
    textures.protectionBeforeAfter,
    mats,
    track,
  );
  const baseSplitY = topY + 0.63;
  splitScreen.position.set(0, baseSplitY, 0.54);
  splitScreen.rotation.x = -0.14;

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    maskBar.position.y = topY + 0.56 + Math.sin(elapsed * 2.1) * (0.24 + activation * 0.1);
    screenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.22 + activation * 0.36;

    const focused = isSelected || activation > 0.5;
    const targetScale = focused ? 1.58 : 1.0;
    const targetY = focused ? baseSplitY + 0.34 : baseSplitY;
    _focusScale.setScalar(targetScale);
    splitScreen.scale.lerp(_focusScale, 0.14);
    splitScreen.position.y += (targetY - splitScreen.position.y) * 0.14;
  };
}

function populatePrivacyOutputModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Balanced overview Anonymized CCTV stream monitor (left-center, 1.58:1 matching 512x324)
  const { group: outMonitor, screenMat: outMat } = addFramedScreen(
    chassis,
    1.42,
    0.899,
    textures.outputStream,
    mats,
    track,
  );
  const baseOutY = topY + 0.62;
  outMonitor.position.set(-0.34, baseOutY, 0.24);
  outMonitor.rotation.y = -0.1;
  outMonitor.rotation.x = -0.1;

  const standGeo = track(new THREE.CylinderGeometry(0.06, 0.12, 0.3, 16));
  const stand = new THREE.Mesh(standGeo, mats.brushedAluminum);
  stand.position.set(-0.34, topY + 0.15, 0.2);
  chassis.add(stand);

  // Structured Privacy Analysis Report tablet (right)
  const { group: repTablet, screenMat: repMat } = addFramedScreen(
    chassis,
    0.72,
    0.88,
    textures.outputReport,
    mats,
    track,
  );
  const baseRepY = topY + 0.56;
  repTablet.position.set(0.72, baseRepY, 0.34);
  repTablet.rotation.y = -0.28;
  repTablet.rotation.x = -0.14;

  const sealGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 24));
  const seal = new THREE.Mesh(sealGeo, accentMat);
  seal.position.set(0.58, topY + 0.04, -0.58);
  chassis.add(seal);

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    outMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.22 + activation * 0.35;
    repMat.emissiveIntensity = isBackgroundDimmed ? 0.05 : 0.08 + activation * 0.12;
    const sealPulse = 1 + Math.sin(elapsed * 3.2) * 0.08 * activation;
    seal.scale.set(sealPulse, 1, sealPulse);

    const focused = isSelected || activation > 0.5;
    const targetScale = focused ? 1.58 : 1.0;
    const targetOutY = focused ? baseOutY + 0.32 : baseOutY;
    _focusScale.setScalar(targetScale);
    outMonitor.scale.lerp(_focusScale, 0.14);
    outMonitor.position.y += (targetOutY - outMonitor.position.y) * 0.14;

    const targetRepX = focused ? 1.24 : 0.72;
    repTablet.position.x += (targetRepX - repTablet.position.x) * 0.14;
    repTablet.position.y += ((focused ? baseRepY + 0.18 : baseRepY) - repTablet.position.y) * 0.14;
  };
}

function populateAnalyticsModule(
  chassis: THREE.Group,
  plinthH: number,
  mats: StudioMaterialLibrary,
  textures: ProceduralTexturePack,
  accentMat: THREE.MeshStandardMaterial,
  track: <T extends { dispose: () => void }>(item: T) => T,
) {
  const topY = plinthH + 0.06;

  // Balanced overview Analytics display screen (1.58:1 matching 512x324)
  const { group: anScreen, screenMat } = addFramedScreen(
    chassis,
    1.58,
    1.0,
    textures.analyticsScreen,
    mats,
    track,
  );
  const baseAnY = topY + 0.8;
  anScreen.position.set(0, baseAnY, -0.22);
  anScreen.rotation.x = -0.1;

  // Compact 3D extruded occupancy bar columns on front deck
  const barHeights = [0.22, 0.36, 0.3, 0.48, 0.4];
  const bars: { mesh: THREE.Mesh; baseH: number }[] = [];
  for (let i = 0; i < barHeights.length; i++) {
    const h = barHeights[i];
    const barGeo = track(new THREE.BoxGeometry(0.16, h, 0.16));
    const bar = new THREE.Mesh(barGeo, i === 3 ? accentMat : mats.brushedAluminum);
    bar.position.set(-0.56 + i * 0.28, topY + h / 2, 0.58);
    bar.castShadow = true;
    chassis.add(bar);
    bars.push({ mesh: bar, baseH: h });
  }

  return (elapsed: number, activation: number, isSelected: boolean, isBackgroundDimmed: boolean) => {
    screenMat.emissiveIntensity = isBackgroundDimmed ? 0.08 : 0.22 + activation * 0.34;
    for (let i = 0; i < bars.length; i++) {
      const wave = 1 + Math.sin(elapsed * 2.0 + i * 0.9) * (0.08 + activation * 0.18);
      bars[i].mesh.scale.y = wave;
      bars[i].mesh.position.y = topY + (bars[i].baseH * wave) / 2;
    }

    const focused = isSelected || activation > 0.5;
    const targetScale = focused ? 1.58 : 1.0;
    const targetY = focused ? baseAnY + 0.36 : baseAnY;
    _focusScale.setScalar(targetScale);
    anScreen.scale.lerp(_focusScale, 0.14);
    anScreen.position.y += (targetY - anScreen.position.y) * 0.14;
  };
}
