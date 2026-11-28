import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Waypoint,
  computeCartTransform,
  lerpAngle,
  sampleActorPath,
  sampleCameraForScroll,
} from './storeMath';
import { StoreTextureBundle, createStoreTextures } from './storeMaterials';
import {
  HumanActorRig,
  createCheckoutLane,
  createGondolaAisle,
  createHumanActor,
  createProduceIsland,
  createRetailEnvironment,
  createShoppingCart,
} from './storeModels';

interface AnimatedActorEntry {
  rig: HumanActorRig;
  path: Waypoint[];
  speed: number;
  offset: number;
  currentYaw: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RetailStoreScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: StoreTextureBundle;
  private extraTextures: THREE.Texture[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private actors: AnimatedActorEntry[] = [];
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private reducedMotion = false;
  private scrollProgress = 0;
  private activeStage = 'hero';

  // Pre-allocated scratch vectors for zero-GC animation loop
  private readonly targetCamPos = new THREE.Vector3(13.0, 9.8, 13.8);
  private readonly targetLookAt = new THREE.Vector3(-3.2, 1.0, 0.2);
  private readonly currentLookAt = new THREE.Vector3(-3.2, 1.0, 0.2);
  private lastTimestamp = 0;
  private simTime = 0;
  private privacyCueSmoothed = 0;
  private analyticsCueSmoothed = 0;
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;

  private readonly handleResizeBound: () => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;
  private readonly motionQuery: MediaQueryList | null;
  private readonly handleMotionChangeBound: (e: MediaQueryListEvent) => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();
    this.motionQuery =
      typeof window !== 'undefined' && 'matchMedia' in window
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = this.motionQuery?.matches ?? false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xfafaf8);
    this.scene.fog = new THREE.Fog(0xfafaf8, 42, 86);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 140);
    this.camera.position.copy(this.targetCamPos);
    this.camera.lookAt(this.currentLookAt);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Studio IBL environment map for authentic metallic carts & glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    const maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
    this.textures = createStoreTextures(maxAnisotropy);

    this.setupLighting();
    this.buildSupermarket(maxAnisotropy);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.renderSingleFrame();
    };
    this.handleMotionChangeBound = (e: MediaQueryListEvent) => {
      this.reducedMotion = e.matches;
      this.renderSingleFrame();
    };

    window.addEventListener('resize', this.handleResizeBound, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMoveBound, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);
    this.motionQuery?.addEventListener('change', this.handleMotionChangeBound);

    this.container.setAttribute('data-scene-ready', 'true');
    this.container.setAttribute('data-stage', this.activeStage);

    // Initial render immediately so first paint shows the bright 3D supermarket
    this.updateActors(0.016, 0);
    this.renderSingleFrame();

    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private setupLighting(): void {
    // Cool-sky / warm-floor hemisphere bounce
    const hemi = new THREE.HemisphereLight(0xf0f7ff, 0xe7dfd2, 0.76);
    hemi.position.set(0, 20, 0);
    this.scene.add(hemi);

    // Warm architectural key directional light
    const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.2);
    keyLight.position.set(14, 22, 12);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 52;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    // Subtle cool rim/fill from rear-left
    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.42);
    rimLight.position.set(-14, 12, -10);
    this.scene.add(rimLight);
  }

  private buildSupermarket(maxAnisotropy: number): void {
    const env = createRetailEnvironment(this.textures, maxAnisotropy, this.isSoftwareGl);
    this.scene.add(env.group);
    this.extraTextures.push(...env.extraTextures);

    // 3 double-sided supermarket retail aisles
    const aisleSpecs = [
      { x: -7.6, z: -3.2, label: 'Aisle 01', sub: 'Pantry & Grains', accent: '#2563EB', seed: 1 },
      { x: -4.1, z: -3.2, label: 'Aisle 02', sub: 'Beverages & Care', accent: '#14B8A6', seed: 2 },
      { x: -0.6, z: -3.2, label: 'Aisle 03', sub: 'Daily Essentials', accent: '#8B5CF6', seed: 3 },
    ];
    for (const spec of aisleSpecs) {
      const aisle = createGondolaAisle(spec.label, spec.sub, spec.accent, spec.seed, maxAnisotropy);
      aisle.group.position.set(spec.x, 0, spec.z);
      this.scene.add(aisle.group);
      this.extraTextures.push(aisle.signTexture);
    }

    // Central-front Fresh Produce Display Island
    const produceIsland = createProduceIsland();
    produceIsland.position.set(-4.2, 0, 4.3);
    this.scene.add(produceIsland);

    // 3 Modern Checkout Counters on the right zone
    const checkoutCoords = [
      { x: 3.6, z: 1.4, num: '1' },
      { x: 6.4, z: 1.4, num: '2' },
      { x: 9.2, z: 1.4, num: '3' },
    ];
    for (const laneSpec of checkoutCoords) {
      const lane = createCheckoutLane(laneSpec.num, maxAnisotropy);
      lane.group.position.set(laneSpec.x, 0, laneSpec.z);
      this.scene.add(lane.group);
      this.extraTextures.push(lane.laneTexture);
    }

    // Parked shopping carts near store entrance (front-left)
    for (let i = 0; i < 3; i++) {
      const parked = createShoppingCart(this.textures.contactShadow);
      parked.position.set(-9.4, 0, 6.2 + i * 0.72);
      parked.rotation.y = Math.PI / 2;
      this.scene.add(parked);
    }

    // Populate animated customers (casual clothing) and workers (consistent teal uniforms + dark trousers)
    this.spawnStorePeople();
  }

  private spawnStorePeople(): void {
    const actorSpecs: Array<{
      role: 'customer' | 'worker';
      topColor: number;
      pantsColor: number;
      skinColor: number;
      hairColor: number;
      heightScale: number;
      withCart: boolean;
      speed: number;
      offset: number;
      path: Waypoint[];
    }> = [
      // Store Worker 1 — Teal uniform patrolling main horizontal walkway & checking Aisle 01–03
      {
        role: 'worker',
        topColor: 0x0d9488,
        pantsColor: 0x1e293b,
        skinColor: 0xe6b89c,
        hairColor: 0x292524,
        heightScale: 1.0,
        withCart: false,
        speed: 1.08,
        offset: 0,
        path: [
          { x: -9.3, z: -7.8, pauseSeconds: 2.2 },
          { x: 2.0, z: -7.8, pauseSeconds: 1.6 },
          { x: 2.0, z: 1.4, pauseSeconds: 2.4 },
          { x: -2.3, z: 1.4, pauseSeconds: 1.5 },
          { x: -2.3, z: -7.8, pauseSeconds: 1.2 },
        ],
      },
      // Store Worker 2 — Teal uniform tending Produce Island & Aisle 02
      {
        role: 'worker',
        topColor: 0x14b8a6,
        pantsColor: 0x1f2937,
        skinColor: 0xd9a07b,
        hairColor: 0x1c1917,
        heightScale: 0.96,
        withCart: false,
        speed: 0.95,
        offset: 5.5,
        path: [
          { x: -5.85, z: -6.2, pauseSeconds: 2.6 },
          { x: -5.85, z: 1.4, pauseSeconds: 1.2 },
          { x: -2.3, z: 4.3, pauseSeconds: 2.8 },
          { x: -6.1, z: 4.3, pauseSeconds: 2.0 },
          { x: -5.85, z: 1.4, pauseSeconds: 0.8 },
        ],
      },
      // Store Worker 3 — Teal uniform operating Checkout Lane 1 (gentle natural motion)
      {
        role: 'worker',
        topColor: 0x0d9488,
        pantsColor: 0x1e293b,
        skinColor: 0xf1c7ad,
        hairColor: 0x451a03,
        heightScale: 0.97,
        withCart: false,
        speed: 0.55,
        offset: 1.8,
        path: [
          { x: 2.85, z: 1.65, pauseSeconds: 4.0 },
          { x: 2.85, z: 1.25, pauseSeconds: 3.0 },
        ],
      },
      // Store Worker 4 — Teal uniform operating Checkout Lane 2
      {
        role: 'worker',
        topColor: 0x14b8a6,
        pantsColor: 0x1e293b,
        skinColor: 0xc6865c,
        hairColor: 0x18181b,
        heightScale: 1.02,
        withCart: false,
        speed: 0.52,
        offset: 3.1,
        path: [
          { x: 5.65, z: 1.55, pauseSeconds: 3.8 },
          { x: 5.65, z: 1.15, pauseSeconds: 3.4 },
        ],
      },
      // Customer 1 — Pushing shopping cart down Aisle 02 toward Checkout Lane 1
      {
        role: 'customer',
        topColor: 0x3b82f6,
        pantsColor: 0x334155,
        skinColor: 0xedc4a8,
        hairColor: 0x3f2a1d,
        heightScale: 1.0,
        withCart: true,
        speed: 0.92,
        offset: 2.0,
        path: [
          { x: -5.85, z: -7.2, pauseSeconds: 1.6 },
          { x: -5.85, z: 1.4, pauseSeconds: 1.2 },
          { x: 4.75, z: 1.4, pauseSeconds: 2.5 },
          { x: 4.75, z: 5.6, pauseSeconds: 1.4 },
          { x: -1.4, z: 7.4, pauseSeconds: 1.2 },
          { x: -9.3, z: 3.0, pauseSeconds: 1.2 },
          { x: -9.3, z: -7.2, pauseSeconds: 1.4 },
        ],
      },
      // Customer 2 — Pushing shopping cart around Aisle 03 & Chilled Wall
      {
        role: 'customer',
        topColor: 0xd97706,
        pantsColor: 0x374151,
        skinColor: 0xdba684,
        hairColor: 0x1f2937,
        heightScale: 0.96,
        withCart: true,
        speed: 0.88,
        offset: 11.4,
        path: [
          { x: -2.35, z: -8.2, pauseSeconds: 2.4 },
          { x: 1.4, z: -8.2, pauseSeconds: 1.8 },
          { x: 1.4, z: -1.0, pauseSeconds: 2.2 },
          { x: 1.4, z: 5.6, pauseSeconds: 1.4 },
          { x: -2.35, z: 1.8, pauseSeconds: 1.5 },
        ],
      },
      // Customer 3 — Casual cream knitwear browsing Fresh Produce & Aisle 01
      {
        role: 'customer',
        topColor: 0xe7e5e4,
        pantsColor: 0x475569,
        skinColor: 0xf0c7ab,
        hairColor: 0x78350f,
        heightScale: 0.95,
        withCart: false,
        speed: 0.98,
        offset: 4.2,
        path: [
          { x: -6.4, z: 5.6, pauseSeconds: 2.2 },
          { x: -6.4, z: 2.2, pauseSeconds: 2.0 },
          { x: -9.35, z: -0.5, pauseSeconds: 2.4 },
          { x: -9.35, z: -6.5, pauseSeconds: 2.1 },
          { x: -5.85, z: -8.2, pauseSeconds: 1.8 },
          { x: -5.85, z: 1.5, pauseSeconds: 1.6 },
          { x: -2.2, z: 6.4, pauseSeconds: 1.8 },
        ],
      },
      // Customer 4 — Soft olive jacket queuing at Checkout Lane 2 & walking out
      {
        role: 'customer',
        topColor: 0x4d7c0f,
        pantsColor: 0x1f2937,
        skinColor: 0xc98f69,
        hairColor: 0x1c1917,
        heightScale: 1.03,
        withCart: true,
        speed: 0.85,
        offset: 7.0,
        path: [
          { x: 7.55, z: -2.6, pauseSeconds: 1.5 },
          { x: 7.55, z: 1.2, pauseSeconds: 3.4 },
          { x: 7.55, z: 6.0, pauseSeconds: 1.2 },
          { x: 1.4, z: 6.8, pauseSeconds: 1.0 },
          { x: 1.4, z: -5.2, pauseSeconds: 1.8 },
          { x: 7.55, z: -5.2, pauseSeconds: 1.6 },
        ],
      },
      // Customer 5 — Muted violet sweater browsing Chilled Wall & Aisle 03
      {
        role: 'customer',
        topColor: 0x7c3aed,
        pantsColor: 0x334155,
        skinColor: 0xe9bfa4,
        hairColor: 0x27272a,
        heightScale: 0.94,
        withCart: false,
        speed: 1.02,
        offset: 14.0,
        path: [
          { x: -4.2, z: -8.6, pauseSeconds: 2.8 },
          { x: 3.2, z: -8.6, pauseSeconds: 2.4 },
          { x: 4.8, z: -4.2, pauseSeconds: 1.6 },
          { x: 4.8, z: 4.6, pauseSeconds: 2.0 },
          { x: -1.8, z: 7.2, pauseSeconds: 1.4 },
          { x: -2.35, z: -2.0, pauseSeconds: 2.0 },
        ],
      },
      // Customer 6 — Charcoal cardigan browsing Produce Island
      {
        role: 'customer',
        topColor: 0x475569,
        pantsColor: 0x78716c,
        skinColor: 0xf1c7ad,
        hairColor: 0x6b7280,
        heightScale: 0.99,
        withCart: false,
        speed: 0.82,
        offset: 3.3,
        path: [
          { x: -2.35, z: 2.9, pauseSeconds: 2.8 },
          { x: -2.35, z: 6.1, pauseSeconds: 2.2 },
          { x: -6.15, z: 6.1, pauseSeconds: 2.4 },
          { x: -6.15, z: 2.9, pauseSeconds: 2.2 },
        ],
      },
    ];

    for (const spec of actorSpecs) {
      const rig = createHumanActor(spec, this.textures.contactShadow);
      this.scene.add(rig.root);

      if (spec.withCart) {
        const cart = createShoppingCart(this.textures.contactShadow);
        rig.cart = cart;
        this.scene.add(cart);
      }

      const initialPose = sampleActorPath(spec.path, spec.speed, 0, spec.offset);
      rig.root.position.set(initialPose.x, 0, initialPose.z);
      rig.root.rotation.y = initialPose.rotationY;

      this.actors.push({
        rig,
        path: spec.path,
        speed: spec.speed,
        offset: spec.offset,
        currentYaw: initialPose.rotationY,
      });
    }
  }

  public setScrollProgress(progress: number): void {
    this.scrollProgress = Math.min(1, Math.max(0, progress));
    if (this.reducedMotion) {
      const sample = sampleCameraForScroll(this.scrollProgress);
      this.camera.position.set(sample.position.x, sample.position.y, sample.position.z);
      this.currentLookAt.set(sample.target.x, sample.target.y, sample.target.z);
      this.camera.lookAt(this.currentLookAt);
      this.applyVisualCues(sample.privacyCueWeight, sample.analyticsCueWeight);
      this.renderSingleFrame();
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.reducedMotion) return;
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    this.pointerParallaxX = nx * 0.55;
    this.pointerParallaxY = ny * 0.25;
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderSingleFrame();
  }

  private applyVisualCues(privacyWeight: number, analyticsWeight: number): void {
    for (const entry of this.actors) {
      const haloMat = entry.rig.privacyHalo.material as THREE.MeshStandardMaterial;
      haloMat.opacity = privacyWeight * 0.42;
      entry.rig.privacyHalo.visible = privacyWeight > 0.02;

      const ringMat = entry.rig.floorRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = analyticsWeight * 0.55;
      entry.rig.floorRing.visible = analyticsWeight > 0.02;
    }
  }

  private updateActors(dt: number, elapsed: number): void {
    const turnAlpha = 1 - Math.exp(-7.5 * dt);

    for (const entry of this.actors) {
      const pose = sampleActorPath(entry.path, entry.speed, elapsed, entry.offset);
      entry.rig.root.position.set(pose.x, 0, pose.z);
      entry.currentYaw = lerpAngle(entry.currentYaw, pose.rotationY, turnAlpha);
      entry.rig.root.rotation.y = entry.currentYaw;

      const swing = pose.isMoving ? Math.sin(pose.stridePhase) * 0.36 : 0;
      const bob = pose.isMoving ? Math.abs(Math.sin(pose.stridePhase)) * 0.028 : 0;

      entry.rig.leftLeg.rotation.x = swing;
      entry.rig.rightLeg.rotation.x = -swing;
      entry.rig.torsoGroup.position.y = 0.82 + bob;

      if (entry.rig.cart) {
        // Arms raised slightly forward holding shopping cart handle
        entry.rig.leftArm.rotation.x = -0.62;
        entry.rig.rightArm.rotation.x = -0.62;
        const cartPos = computeCartTransform(
          { x: pose.x, z: pose.z, rotationY: entry.currentYaw },
          0.78
        );
        entry.rig.cart.position.set(cartPos.x, 0, cartPos.z);
        entry.rig.cart.rotation.y = cartPos.rotationY;
      } else {
        entry.rig.leftArm.rotation.x = -swing * 0.72;
        entry.rig.rightArm.rotation.x = swing * 0.72;
      }
    }
  }

  private renderSingleFrame(): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 85);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.12);
    this.lastTimestamp = now;

    if (!this.reducedMotion && !this.contextLost) {
      this.simTime += dt;

      const sample = sampleCameraForScroll(this.scrollProgress);
      if (sample.stage !== this.activeStage) {
        this.activeStage = sample.stage;
        this.container.setAttribute('data-stage', sample.stage);
      }

      const camLambda = 4.2;
      this.targetCamPos.set(
        sample.position.x + this.pointerParallaxX,
        sample.position.y - this.pointerParallaxY,
        sample.position.z
      );
      this.targetLookAt.set(sample.target.x, sample.target.y, sample.target.z);

      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.targetCamPos.x,
        camLambda,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.targetCamPos.y,
        camLambda,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.targetCamPos.z,
        camLambda,
        dt
      );

      this.currentLookAt.x = THREE.MathUtils.damp(
        this.currentLookAt.x,
        this.targetLookAt.x,
        camLambda,
        dt
      );
      this.currentLookAt.y = THREE.MathUtils.damp(
        this.currentLookAt.y,
        this.targetLookAt.y,
        camLambda,
        dt
      );
      this.currentLookAt.z = THREE.MathUtils.damp(
        this.currentLookAt.z,
        this.targetLookAt.z,
        camLambda,
        dt
      );
      this.camera.lookAt(this.currentLookAt);

      this.privacyCueSmoothed = THREE.MathUtils.damp(
        this.privacyCueSmoothed,
        sample.privacyCueWeight,
        5.0,
        dt
      );
      this.analyticsCueSmoothed = THREE.MathUtils.damp(
        this.analyticsCueSmoothed,
        sample.analyticsCueWeight,
        5.0,
        dt
      );
      this.applyVisualCues(this.privacyCueSmoothed, this.analyticsCueSmoothed);

      this.updateActors(dt, this.simTime);
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestoredBound
    );
    this.motionQuery?.removeEventListener('change', this.handleMotionChangeBound);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.textures.dispose();
    this.extraTextures.forEach((t) => t.dispose());
    this.envRenderTarget?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
