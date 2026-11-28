import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoRetailInferenceProvider } from './cctvVideoPipeline';

test('DemoRetailInferenceProvider classifies customers, uniformed workers, faces, and shopping carts consistently', () => {
  const provider = new DemoRetailInferenceProvider();
  const snapA = provider.getFrameDetections(1.5, 45);
  const snapB = provider.getFrameDetections(4.2, 126);

  assert.equal(snapA.sourceMode, 'DEMO_SIMULATED');
  assert.equal(snapA.retailMetrics.customerCount, 3);
  assert.equal(snapA.retailMetrics.workerCount, 2);
  assert.equal(snapA.retailMetrics.storeOccupancy, 5);
  assert.equal(snapA.sensitiveCount, 5); // 3 customer faces + 2 worker faces
  assert.equal(snapA.trails.length, 5);

  const workerDet = snapA.detections.find((d) => d.label === 'WORKER');
  const customerDet = snapA.detections.find((d) => d.label === 'CUSTOMER');
  const cartDet = snapA.detections.find((d) => d.label === 'SHOPPING CART');
  assert.ok(workerDet && workerDet.classificationCue === 'TEAL UNIFORM');
  assert.ok(customerDet && customerDet.confidence >= 0.9);
  assert.ok(cartDet && cartDet.trackId === 'CART-01');

  for (const det of snapA.detections) {
    assert.ok(det.x >= 0 && det.x <= 1, `x out of range: ${det.x}`);
    assert.ok(det.y >= 0 && det.y <= 1, `y out of range: ${det.y}`);
    assert.ok(det.w > 0 && det.h > 0);
    assert.ok(det.confidence > 0.8 && det.confidence <= 1);
  }

  // Same customer & worker track IDs persist across frames as moving customer advances
  const cust1A = snapA.detections.find((d) => d.trackId === 'CUST-01' && d.label === 'CUSTOMER');
  const cust1B = snapB.detections.find((d) => d.trackId === 'CUST-01' && d.label === 'CUSTOMER');
  assert.ok(cust1A && cust1B);
  assert.notEqual(cust1A.x, cust1B.x);
});
