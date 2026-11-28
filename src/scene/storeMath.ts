export type StoryStageId =
  | 'hero'
  | 'problem'
  | 'approach'
  | 'workflow'
  | 'action'
  | 'intelligence'
  | 'overview'
  | 'closing';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraKeyframe {
  stage: StoryStageId;
  scrollAt: number;
  position: Vec3Tuple;
  target: Vec3Tuple;
  privacyCueWeight: number;
  analyticsCueWeight: number;
}

export interface CameraSample {
  position: Vec3Tuple;
  target: Vec3Tuple;
  stage: StoryStageId;
  privacyCueWeight: number;
  analyticsCueWeight: number;
}

export interface Waypoint {
  x: number;
  z: number;
  pauseSeconds?: number;
}

export interface ActorPose {
  x: number;
  z: number;
  rotationY: number;
  stridePhase: number;
  isMoving: boolean;
}

/**
 * Isometric-inspired architectural camera choreography across the retail store.
 * Keeps the store visible, well-framed, and light as the user scrolls.
 */
export const CAMERA_KEYFRAMES: readonly CameraKeyframe[] = [
  {
    stage: 'hero',
    scrollAt: 0.0,
    position: { x: 13.0, y: 9.8, z: 13.8 },
    target: { x: -3.2, y: 1.0, z: 0.2 },
    privacyCueWeight: 0,
    analyticsCueWeight: 0,
  },
  {
    stage: 'problem',
    scrollAt: 0.16,
    position: { x: 11.4, y: 8.8, z: 11.2 },
    target: { x: -1.8, y: 1.1, z: -1.8 },
    privacyCueWeight: 0,
    analyticsCueWeight: 0,
  },
  {
    stage: 'approach',
    scrollAt: 0.32,
    position: { x: 8.2, y: 9.6, z: 13.4 },
    target: { x: -0.6, y: 1.1, z: -0.2 },
    privacyCueWeight: 0.85,
    analyticsCueWeight: 0,
  },
  {
    stage: 'workflow',
    scrollAt: 0.48,
    position: { x: 12.8, y: 11.4, z: 9.8 },
    target: { x: -0.8, y: 0.8, z: -0.6 },
    privacyCueWeight: 0.5,
    analyticsCueWeight: 0.25,
  },
  {
    stage: 'action',
    scrollAt: 0.64,
    position: { x: 11.2, y: 8.4, z: 12.4 },
    target: { x: 2.0, y: 1.0, z: 1.8 },
    privacyCueWeight: 1.0,
    analyticsCueWeight: 0,
  },
  {
    stage: 'intelligence',
    scrollAt: 0.78,
    position: { x: 14.4, y: 11.8, z: 12.2 },
    target: { x: -0.6, y: 0.7, z: 0.2 },
    privacyCueWeight: 0.75,
    analyticsCueWeight: 1.0,
  },
  {
    stage: 'overview',
    scrollAt: 0.91,
    position: { x: 12.2, y: 10.4, z: 13.8 },
    target: { x: -1.2, y: 1.0, z: 0.0 },
    privacyCueWeight: 0.4,
    analyticsCueWeight: 0.35,
  },
  {
    stage: 'closing',
    scrollAt: 1.0,
    position: { x: 13.6, y: 10.6, z: 14.2 },
    target: { x: -0.4, y: 1.0, z: 0.0 },
    privacyCueWeight: 0.3,
    analyticsCueWeight: 0.2,
  },
];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return current + diff * t;
}

export function sampleCameraForScroll(scrollProgress: number): CameraSample {
  const s = clamp(scrollProgress, 0, 1);
  let lower = CAMERA_KEYFRAMES[0];
  let upper = CAMERA_KEYFRAMES[CAMERA_KEYFRAMES.length - 1];

  for (let i = 0; i < CAMERA_KEYFRAMES.length - 1; i++) {
    const k0 = CAMERA_KEYFRAMES[i];
    const k1 = CAMERA_KEYFRAMES[i + 1];
    if (s >= k0.scrollAt && s <= k1.scrollAt) {
      lower = k0;
      upper = k1;
      break;
    }
  }

  const span = Math.max(upper.scrollAt - lower.scrollAt, 1e-6);
  const localT = smoothstep((s - lower.scrollAt) / span);
  const nearestStage = localT < 0.5 ? lower.stage : upper.stage;

  return {
    position: {
      x: lerp(lower.position.x, upper.position.x, localT),
      y: lerp(lower.position.y, upper.position.y, localT),
      z: lerp(lower.position.z, upper.position.z, localT),
    },
    target: {
      x: lerp(lower.target.x, upper.target.x, localT),
      y: lerp(lower.target.y, upper.target.y, localT),
      z: lerp(lower.target.z, upper.target.z, localT),
    },
    stage: nearestStage,
    privacyCueWeight: lerp(lower.privacyCueWeight, upper.privacyCueWeight, localT),
    analyticsCueWeight: lerp(lower.analyticsCueWeight, upper.analyticsCueWeight, localT),
  };
}

/**
 * Samples a closed waypoint loop at time `elapsedSeconds` for natural
 * walking speed and realistic browsing/queuing pauses.
 */
export function sampleActorPath(
  waypoints: readonly Waypoint[],
  speedUnitsPerSec: number,
  elapsedSeconds: number,
  timeOffsetSeconds = 0
): ActorPose {
  if (waypoints.length === 0) {
    return { x: 0, z: 0, rotationY: 0, stridePhase: 0, isMoving: false };
  }
  if (waypoints.length === 1) {
    return {
      x: waypoints[0].x,
      z: waypoints[0].z,
      rotationY: 0,
      stridePhase: 0,
      isMoving: false,
    };
  }

  const speed = Math.max(speedUnitsPerSec, 0.05);
  const segments: Array<{
    from: Waypoint;
    to: Waypoint;
    walkDuration: number;
    pauseDuration: number;
    heading: number;
  }> = [];

  let totalLoopDuration = 0;
  for (let i = 0; i < waypoints.length; i++) {
    const from = waypoints[i];
    const to = waypoints[(i + 1) % waypoints.length];
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dz);
    const walkDuration = dist / speed;
    const pauseDuration = Math.max(0, from.pauseSeconds ?? 0);
    const heading = dist > 1e-4 ? Math.atan2(dx, dz) : 0;
    segments.push({ from, to, walkDuration, pauseDuration, heading });
    totalLoopDuration += pauseDuration + walkDuration;
  }

  if (totalLoopDuration <= 1e-6) {
    return {
      x: waypoints[0].x,
      z: waypoints[0].z,
      rotationY: 0,
      stridePhase: 0,
      isMoving: false,
    };
  }

  const rawTime = elapsedSeconds + timeOffsetSeconds;
  let t = ((rawTime % totalLoopDuration) + totalLoopDuration) % totalLoopDuration;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (t < seg.pauseDuration) {
      return {
        x: seg.from.x,
        z: seg.from.z,
        rotationY: seg.heading,
        stridePhase: 0,
        isMoving: false,
      };
    }
    t -= seg.pauseDuration;

    if (t <= seg.walkDuration || i === segments.length - 1) {
      const ratio = seg.walkDuration > 1e-6 ? clamp(t / seg.walkDuration, 0, 1) : 1;
      const x = lerp(seg.from.x, seg.to.x, ratio);
      const z = lerp(seg.from.z, seg.to.z, ratio);
      const stridePhase = (elapsedSeconds + timeOffsetSeconds) * speed * 4.2;
      return {
        x,
        z,
        rotationY: seg.heading,
        stridePhase,
        isMoving: true,
      };
    }
    t -= seg.walkDuration;
  }

  return {
    x: waypoints[0].x,
    z: waypoints[0].z,
    rotationY: 0,
    stridePhase: 0,
    isMoving: false,
  };
}

/**
 * Places a shopping cart cleanly ahead of a walking shopper along their facing yaw.
 */
export function computeCartTransform(
  actor: Pick<ActorPose, 'x' | 'z' | 'rotationY'>,
  forwardOffset = 0.82
): { x: number; z: number; rotationY: number } {
  return {
    x: actor.x + Math.sin(actor.rotationY) * forwardOffset,
    z: actor.z + Math.cos(actor.rotationY) * forwardOffset,
    rotationY: actor.rotationY,
  };
}

export function clampSliderPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return clamp(Math.round(value * 10) / 10, 4, 96);
}

export function stepSliderPercent(current: number, delta: number): number {
  return clampSliderPercent(current + delta);
}
