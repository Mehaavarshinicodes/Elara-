import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKFLOW_MODULES,
  WORKFLOW_EDGES,
  WORKFLOW_STAGES,
  TOTAL_WORKFLOW_DURATION_SEC,
  getWorkflowSnapshotAtTime,
  getStageStartTime,
  getModuleById,
  getAdjacentModuleId,
} from './workflowStages';

test('all 7 modules and 6 stages are defined with unique ids and presentation metadata', () => {
  assert.equal(WORKFLOW_MODULES.length, 7);
  assert.equal(WORKFLOW_STAGES.length, 6);
  assert.equal(WORKFLOW_EDGES.length, 6);

  const ids = new Set(WORKFLOW_MODULES.map((m) => m.id));
  assert.equal(ids.size, 7);

  for (const stage of WORKFLOW_STAGES) {
    assert.ok(stage.explanation.length > 20);
    assert.ok(stage.ioFlow.input.length > 5);
    assert.ok(stage.ioFlow.processing.length > 5);
    assert.ok(stage.ioFlow.output.length > 5);
    assert.equal(stage.focusTarget.length, 3);
    assert.equal(stage.focusCameraPos.length, 3);
  }
});

test('workflow edges reference valid source and target modules', () => {
  const ids = new Set(WORKFLOW_MODULES.map((m) => m.id));
  for (const edge of WORKFLOW_EDGES) {
    assert.ok(ids.has(edge.from), `Invalid edge source: ${edge.from}`);
    assert.ok(ids.has(edge.to), `Invalid edge target: ${edge.to}`);
    assert.ok(edge.controlPoints.length >= 2);
  }
});

test('timeline snapshot maps elapsed time accurately across stages and completion', () => {
  const start = getWorkflowSnapshotAtTime(0);
  assert.equal(start.stageIndex, 0);
  assert.equal(start.stageLocalProgress, 0);
  assert.equal(start.isComplete, false);
  assert.deepEqual(start.completedStageIndices, []);

  for (let i = 0; i < WORKFLOW_STAGES.length; i++) {
    const t = getStageStartTime(i);
    const snap = getWorkflowSnapshotAtTime(t);
    assert.equal(snap.stageIndex, i, `Expected stage ${i} at start time ${t}`);
    assert.equal(snap.isComplete, false);
  }

  const stage3Start = getStageStartTime(2);
  const midStage3 = getWorkflowSnapshotAtTime(stage3Start + 1.0);
  assert.equal(midStage3.stageIndex, 2);
  assert.ok(midStage3.stage.activeModules.includes('privacy-intelligence'));
  assert.deepEqual(midStage3.completedStageIndices, [0, 1]);

  const end = getWorkflowSnapshotAtTime(TOTAL_WORKFLOW_DURATION_SEC + 5);
  assert.equal(end.stageIndex, 5);
  assert.equal(end.overallProgress, 1);
  assert.equal(end.stageLocalProgress, 1);
  assert.equal(end.isComplete, true);
  assert.deepEqual(end.completedStageIndices, [0, 1, 2, 3, 4, 5]);
});

test('module navigation wraps cleanly forward and backward', () => {
  assert.equal(getModuleById('privacy-intelligence').stageNumber, 3);
  assert.equal(getAdjacentModuleId('live-camera', -1), 'analytics-report');
  assert.equal(getAdjacentModuleId('analytics-report', 1), 'live-camera');
  assert.equal(getAdjacentModuleId('video-processing', 1), 'privacy-intelligence');
});
