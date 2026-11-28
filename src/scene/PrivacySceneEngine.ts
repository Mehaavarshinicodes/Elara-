import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getModuleById,
  getStageStartTime,
  getWorkflowSnapshotAtTime,
  ModuleId,
  TOTAL_WORKFLOW_DURATION_SEC,
  WORKFLOW_MODULES,
  WorkflowStageStep,
  WorkflowTimelineSnapshot,
} from '../data/workflowStages';
import { createStudioMaterials } from './materials';
import { buildAllWorkflowModules } from './modulesBuilder';
import { createWorkflowPathways } from './pathways';
import { CctvInferenceProvider } from './cctvVideoPipeline';
import { createProceduralTextures, ProceduralTexturePack } from './textures';

export interface SceneCallbacks {
  onSelectModule: (id: ModuleId | null) => void;
  onHoverModule: (id: ModuleId | null) => void;
  onWorkflowSnapshot: (
    snapshot: WorkflowTimelineSnapshot,
    isPlaying: boolean,
    isPresentationMode: boolean,
  ) => void;
  onWebGlError: (message: string) => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(0.0, 15.6, 24.4);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.55, 0.2);

const _mouse = new THREE.Vector2();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PrivacySceneEngine {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private selectedId: ModuleId | null = null;
  private hoveredId: ModuleId | null = null;
  private isPlaying = false;
  private presentationMode = false;
  private lastStageIndex = -1;
  private workflowTimeSec = 0;

  private cameraTransitionActive = false;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private lastHudNotifyMs = 0;
  private lastHoverCheckMs = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private raycaster = new THREE.Raycaster();
  private hitProxies: THREE.Mesh[] = [];
  private cleanupFns: Array<() => void> = [];

  private texturesPack: ProceduralTexturePack | null = null;
  private updateSceneFn!: (elapsedSec: number, deltaSec: number, workflowDeltaSec: number) => void;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.init();
  }

  private init(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebGlError('WebGL is unavailable in this browser environment.');
      return;
    }

    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'privacy-scene-canvas');
    this.container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
      this.callbacks.onWebGlError('3D graphics context was interrupted.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    this.scene = scene;
    scene.background = new THREE.Color(0xeef1f6);
    scene.fog = new THREE.Fog(0xeef1f6, 32, 72);

    const camera = new THREE.PerspectiveCamera(33, width / height, 0.2, 120);
    this.camera = camera;
    camera.position.copy(DEFAULT_CAMERA_POS);

    // Studio environment reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-Point Studio Lighting Rig (warm key, cool hemisphere fill, soft rear rim)
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0xcbd5e1, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.3);
    keyLight.position.set(10, 18, 12);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rimLight.position.set(-12, 9, -14);
    scene.add(rimLight);

    // Procedural Textures & Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    this.texturesPack = textures;
    const mats = createStudioMaterials(this.isSoftwareGl);

    // Architectural studio floor plane
    const floorGeo = new THREE.PlaneGeometry(90, 68);
    const floorMat = new THREE.MeshStandardMaterial({
      map: textures.floorGrid,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Build all 7 composite modules
    const modules = buildAllWorkflowModules(mats, textures);
    for (const spec of WORKFLOW_MODULES) {
      const handle = modules[spec.id];
      scene.add(handle.root);
      this.hitProxies.push(handle.hitProxy);
    }

    // Build curved 3D connector pathways + animated flow particles
    const pathways = createWorkflowPathways();
    scene.add(pathways.group);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    this.controls = controls;
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7;
    controls.maxDistance = 38;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2.22;
    controls.update();

    controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    // Raycaster configured for layer 1 proxy hitboxes
    this.raycaster.layers.set(1);

    // Pointer interaction handlers
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverCheckMs < 45) return;
      this.lastHoverCheckMs = now;
      const hitId = this.pickModuleAt(e.clientX, e.clientY);
      if (hitId !== this.hoveredId) {
        this.hoveredId = hitId;
        dom.style.cursor = hitId ? 'pointer' : 'grab';
        this.callbacks.onHoverModule(hitId);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // Dragged camera, not a click
      const hitId = this.pickModuleAt(e.clientX, e.clientY);
      if (hitId) {
        this.selectModule(hitId, true);
      } else if (this.selectedId !== null || this.presentationMode) {
        this.showFullWorkflow();
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Scene update closure
    this.updateSceneFn = (elapsedSec, deltaSec, workflowDeltaSec) => {
      if (this.isPlaying) {
        this.workflowTimeSec += workflowDeltaSec;
        if (this.workflowTimeSec >= TOTAL_WORKFLOW_DURATION_SEC) {
          this.workflowTimeSec = TOTAL_WORKFLOW_DURATION_SEC;
          this.isPlaying = false;
          const endSnap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
          this.callbacks.onWorkflowSnapshot(endSnap, false, this.presentationMode);
        }
      }

      const snapshot = getWorkflowSnapshotAtTime(this.workflowTimeSec);

      // Focus camera smoothly whenever the active presentation stage advances
      if (this.presentationMode && snapshot.stageIndex !== this.lastStageIndex) {
        this.lastStageIndex = snapshot.stageIndex;
        this.focusStageCamera(snapshot.stage);
        this.callbacks.onWorkflowSnapshot(snapshot, this.isPlaying, true);
      }

      const nowMs = performance.now();
      if (this.isPlaying && nowMs - this.lastHudNotifyMs > 110) {
        this.lastHudNotifyMs = nowMs;
        this.callbacks.onWorkflowSnapshot(snapshot, true, this.presentationMode);
      }

      // Smooth exponential camera preset transitions
      if (this.cameraTransitionActive) {
        const alpha = 1 - Math.exp(-5.0 * workflowDeltaSec);
        camera.position.lerp(_desiredCamPos, alpha);
        controls.target.lerp(_desiredTarget, alpha);
        if (
          camera.position.distanceTo(_desiredCamPos) < 0.04 &&
          controls.target.distanceTo(_desiredTarget) < 0.04
        ) {
          camera.position.copy(_desiredCamPos);
          controls.target.copy(_desiredTarget);
          this.cameraTransitionActive = false;
        }
      }

      controls.update();

      // Update shared CCTV video pipeline & stage monitor textures continuously
      textures.updateLiveTextures(
        elapsedSec,
        this.presentationMode ? snapshot.stageIndex : null,
        snapshot.stageLocalProgress,
        this.isSoftwareGl,
      );

      // Update modules (enlarge/highlight focused stage; subtly recede background stages)
      const hasAnyFocus = this.presentationMode || this.selectedId !== null;
      for (const spec of WORKFLOW_MODULES) {
        const mod = modules[spec.id];
        const isStageActive =
          this.presentationMode && snapshot.stage.activeModules.includes(spec.id);
        const isSelectedMod = this.selectedId === spec.id;
        const isCompleted =
          this.presentationMode && snapshot.completedStageIndices.includes(spec.stageNumber - 1);
        const activation = isStageActive || isSelectedMod ? 1.0 : isCompleted ? 0.3 : 0.0;
        const isBackgroundDimmed = hasAnyFocus && !isStageActive && !isSelectedMod;
        mod.update(
          elapsedSec,
          activation,
          isSelectedMod,
          this.hoveredId === spec.id,
          isBackgroundDimmed,
        );
      }

      // Update pathways & particles
      pathways.update(elapsedSec, snapshot.stageIndex, this.presentationMode);
    };

    // Cleanup registry
    this.cleanupFns.push(() => {
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      for (const spec of WORKFLOW_MODULES) {
        modules[spec.id].dispose();
      }
      pathways.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      mats.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
    });

    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private pickModuleAt(clientX: number, clientY: number): ModuleId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.moduleId as ModuleId) ?? null;
    }
    return null;
  }

  private startLoop(): void {
    const startMs = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          polls++;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED && polls < 12) {
            this.frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => {
              if (!this.disposed) {
                this.frameId = requestAnimationFrame(cb);
              }
            }, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 8);
      } else {
        this.frameId = window.setTimeout(() => {
          if (!this.disposed) {
            this.frameId = requestAnimationFrame(cb);
          }
        }, 80);
      }
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDeltaSec = Math.max(0.001, (now - this.lastTimeMs) / 1000);
      const deltaSec = Math.min(0.1, rawDeltaSec);
      const workflowDeltaSec = Math.min(0.35, rawDeltaSec);
      this.lastTimeMs = now;
      const elapsedSec = (now - startMs) / 1000;

      this.updateSceneFn(elapsedSec, deltaSec, workflowDeltaSec);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  private focusStageCamera(stage: WorkflowStageStep): void {
    _desiredTarget.set(stage.focusTarget[0], stage.focusTarget[1], stage.focusTarget[2]);
    _desiredCamPos.set(
      stage.focusCameraPos[0],
      stage.focusCameraPos[1],
      stage.focusCameraPos[2],
    );
    this.cameraTransitionActive = true;
  }

  public selectModule(id: ModuleId | null, focusCamera = true): void {
    if (!id) {
      this.showFullWorkflow();
      return;
    }
    this.isPlaying = false;
    this.presentationMode = false;
    this.lastStageIndex = -1;
    const snap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
    this.callbacks.onWorkflowSnapshot(snap, false, false);
    this.selectedId = id;
    this.callbacks.onSelectModule(id);
    if (focusCamera) {
      const mod = getModuleById(id);
      const xBias = mod.stageNumber === 1 ? 1.25 : 0.9;
      _desiredTarget.set(mod.position[0] + xBias, 0.72, mod.position[2] + 0.15);
      _desiredCamPos.set(
        mod.position[0] + mod.cameraOffset[0],
        mod.position[1] + mod.cameraOffset[1],
        mod.position[2] + mod.cameraOffset[2],
      );
      this.cameraTransitionActive = true;
    }
  }

  public playWorkflow(): void {
    if (this.workflowTimeSec >= TOTAL_WORKFLOW_DURATION_SEC - 0.05) {
      this.workflowTimeSec = 0;
    }
    this.selectedId = null;
    this.callbacks.onSelectModule(null);
    this.isPlaying = true;
    this.presentationMode = true;
    const snap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
    this.lastStageIndex = snap.stageIndex;
    this.focusStageCamera(snap.stage);
    this.callbacks.onWorkflowSnapshot(snap, true, true);
  }

  public pauseWorkflow(): void {
    this.isPlaying = false;
    const snap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
    this.callbacks.onWorkflowSnapshot(snap, false, this.presentationMode);
  }

  public jumpToStage(stageIndex: number): void {
    this.selectedId = null;
    this.callbacks.onSelectModule(null);
    this.workflowTimeSec = getStageStartTime(stageIndex);
    this.presentationMode = true;
    const snap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
    this.lastStageIndex = snap.stageIndex;
    this.focusStageCamera(snap.stage);
    this.callbacks.onWorkflowSnapshot(snap, this.isPlaying, true);
  }

  public resetView(): void {
    this.selectedId = null;
    this.isPlaying = false;
    this.presentationMode = false;
    this.lastStageIndex = -1;
    this.workflowTimeSec = 0;
    this.callbacks.onSelectModule(null);
    this.callbacks.onWorkflowSnapshot(getWorkflowSnapshotAtTime(0), false, false);
    _desiredCamPos.copy(DEFAULT_CAMERA_POS);
    _desiredTarget.copy(DEFAULT_TARGET);
    this.cameraTransitionActive = true;
  }

  public showFullWorkflow(): void {
    this.selectedId = null;
    this.isPlaying = false;
    this.presentationMode = false;
    this.lastStageIndex = -1;
    this.callbacks.onSelectModule(null);
    const snap = getWorkflowSnapshotAtTime(this.workflowTimeSec);
    this.callbacks.onWorkflowSnapshot(snap, false, false);
    _desiredCamPos.copy(DEFAULT_CAMERA_POS);
    _desiredTarget.copy(DEFAULT_TARGET);
    this.cameraTransitionActive = true;
  }

  public setInferenceProvider(provider: CctvInferenceProvider): void {
    this.texturesPack?.setInferenceProvider(provider);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
  }
}
