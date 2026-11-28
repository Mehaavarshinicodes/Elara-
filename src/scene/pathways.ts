import * as THREE from 'three';
import { WORKFLOW_EDGES, WorkflowPathEdge } from '../data/workflowStages';

export interface PathwayEdgeHandle {
  edge: WorkflowPathEdge;
  curve: THREE.CatmullRomCurve3;
  tubeMat: THREE.MeshStandardMaterial;
  particlesPerEdge: number;
}

export interface PathwaysSystem {
  group: THREE.Group;
  update: (elapsedSec: number, activeStageIndex: number, isPlaying: boolean) => void;
  dispose: () => void;
}

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

export function createWorkflowPathways(): PathwaysSystem {
  const group = new THREE.Group();
  group.name = 'workflow-pathways';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const edges: PathwayEdgeHandle[] = [];
  const particlesPerEdge = 5;

  for (const edge of WORKFLOW_EDGES) {
    const pts = edge.controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);

    const tubeGeo = track(new THREE.TubeGeometry(curve, 44, 0.058, 10, false));
    const col = new THREE.Color(edge.colorHex);
    const tubeMat = track(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
      }),
    );
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(tubeMesh);

    // Subtle outer glass sleeve for realistic conduit depth
    const sleeveGeo = track(new THREE.TubeGeometry(curve, 44, 0.095, 10, false));
    const sleeveMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
    group.add(sleeveMesh);

    edges.push({
      edge,
      curve,
      tubeMat,
      particlesPerEdge,
    });
  }

  // InstancedMesh for animated data/video packet capsules gliding along curved paths
  const totalParticles = edges.length * particlesPerEdge;
  const packetGeo = track(new THREE.CapsuleGeometry(0.088, 0.17, 4, 10));
  const packetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.15,
    }),
  );

  const instancedPackets = new THREE.InstancedMesh(packetGeo, packetMat, totalParticles);
  instancedPackets.frustumCulled = false;

  const baseColor = new THREE.Color();
  for (let eIdx = 0; eIdx < edges.length; eIdx++) {
    baseColor.set(edges[eIdx].edge.colorHex);
    for (let p = 0; p < particlesPerEdge; p++) {
      instancedPackets.setColorAt(eIdx * particlesPerEdge + p, baseColor);
    }
  }
  if (instancedPackets.instanceColor) {
    instancedPackets.instanceColor.needsUpdate = true;
  }

  group.add(instancedPackets);

  return {
    group,
    update: (elapsedSec, activeStageIndex, isPlaying) => {
      let idx = 0;
      for (let eIdx = 0; eIdx < edges.length; eIdx++) {
        const handle = edges[eIdx];
        const isStageActive = isPlaying
          ? handle.edge.stageIndex === activeStageIndex || handle.edge.stageIndex === activeStageIndex - 1
          : false;

        const targetEmissive = isStageActive ? 0.95 : 0.22;
        handle.tubeMat.emissiveIntensity +=
          (targetEmissive - handle.tubeMat.emissiveIntensity) * 0.14;

        const speed = isStageActive ? 0.42 : 0.22;
        const sizeMult = isStageActive ? 1.28 : 0.92;

        for (let p = 0; p < handle.particlesPerEdge; p++) {
          const t = (elapsedSec * speed + p / handle.particlesPerEdge) % 1;
          handle.curve.getPointAt(t, _pos);
          handle.curve.getTangentAt(t, _tan).normalize();
          _quat.setFromUnitVectors(_up, _tan);
          _scale.setScalar(sizeMult);
          _mat4.compose(_pos, _quat, _scale);
          instancedPackets.setMatrixAt(idx, _mat4);
          idx++;
        }
      }
      instancedPackets.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
