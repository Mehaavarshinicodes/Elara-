import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_KEYFRAMES,
  clampSliderPercent,
  computeCartTransform,
  sampleActorPath,
  sampleCameraForScroll,
  stepSliderPercent,
} from './storeMath';

test('sampleCameraForScroll starts at hero and ends at closing without NaN', () => {
  const start = sampleCameraForScroll(0);
  const end = sampleCameraForScroll(1);

  assert.equal(start.stage, 'hero');
  assert.equal(end.stage, 'closing');
  assert.equal(start.position.x, CAMERA_KEYFRAMES[0].position.x);
  assert.equal(end.position.z, CAMERA_KEYFRAMES[CAMERA_KEYFRAMES.length - 1].position.z);

  const clampedLow = sampleCameraForScroll(-0.4);
  const clampedHigh = sampleCameraForScroll(1.8);
  assert.deepEqual(clampedLow.position, start.position);
  assert.deepEqual(clampedHigh.position, end.position);
});

test('sampleCameraForScroll activates privacy and analytics cues on target stages', () => {
  const approach = sampleCameraForScroll(0.32);
  const action = sampleCameraForScroll(0.64);
  const intelligence = sampleCameraForScroll(0.78);

  assert.equal(approach.stage, 'approach');
  assert.ok(approach.privacyCueWeight > 0.7);
  assert.equal(action.stage, 'action');
  assert.equal(action.privacyCueWeight, 1);
  assert.equal(intelligence.stage, 'intelligence');
  assert.equal(intelligence.analyticsCueWeight, 1);
});

test('sampleActorPath moves smoothly between waypoints and pauses cleanly', () => {
  const path = [
    { x: 0, z: 0, pauseSeconds: 2 },
    { x: 0, z: 4, pauseSeconds: 0 },
  ];

  // During initial pause at waypoint 0
  const paused = sampleActorPath(path, 2, 1.0);
  assert.equal(paused.isMoving, false);
  assert.equal(paused.x, 0);
  assert.equal(paused.z, 0);

  // Midpoint of first walk segment (elapsed 3.0s = 2s pause + 1s walk at 2u/s => z=2)
  const walking = sampleActorPath(path, 2, 3.0);
  assert.equal(walking.isMoving, true);
  assert.ok(Math.abs(walking.x) < 1e-6);
  assert.ok(Math.abs(walking.z - 2) < 1e-6);
  assert.ok(Math.abs(walking.rotationY - 0) < 1e-6);

  // Wraps around smoothly after full loop (2s pause + 2s forward + 2s back = 6s)
  const wrapped = sampleActorPath(path, 2, 9.0);
  assert.ok(Math.abs(wrapped.z - 2) < 1e-6);
});

test('computeCartTransform places cart directly ahead along facing vector', () => {
  const cartNorth = computeCartTransform({ x: 1, z: 2, rotationY: 0 }, 0.8);
  assert.ok(Math.abs(cartNorth.x - 1) < 1e-6);
  assert.ok(Math.abs(cartNorth.z - 2.8) < 1e-6);

  const cartEast = computeCartTransform({ x: 1, z: 2, rotationY: Math.PI / 2 }, 0.8);
  assert.ok(Math.abs(cartEast.x - 1.8) < 1e-6);
  assert.ok(Math.abs(cartEast.z - 2) < 1e-6);
});

test('slider clamping and keyboard stepping stay within safe visible bounds', () => {
  assert.equal(clampSliderPercent(-10), 4);
  assert.equal(clampSliderPercent(120), 96);
  assert.equal(clampSliderPercent(Number.NaN), 50);
  assert.equal(stepSliderPercent(50, 5), 55);
  assert.equal(stepSliderPercent(94, 10), 96);
  assert.equal(stepSliderPercent(6, -10), 4);
});
