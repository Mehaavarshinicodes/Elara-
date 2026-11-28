export type ModuleId =
  | 'live-camera'
  | 'video-upload'
  | 'video-processing'
  | 'privacy-intelligence'
  | 'privacy-protection'
  | 'privacy-output'
  | 'analytics-report';

export interface WorkflowModuleSpec {
  id: ModuleId;
  stageNumber: number;
  stageTitle: string;
  label: string;
  shortLabel: string;
  accentHex: string;
  position: [number, number, number];
  cameraOffset: [number, number, number];
  summary: string;
  operations: string[];
  privacyNote: string;
  metrics: { label: string; value: string }[];
}

export interface WorkflowPathEdge {
  id: string;
  from: ModuleId;
  to: ModuleId;
  stageIndex: number; // 0..5
  controlPoints: [number, number, number][];
  colorHex: string;
}

export interface WorkflowStageStep {
  index: number;
  stageNumber: number;
  title: string;
  caption: string;
  explanation: string;
  ioFlow: {
    input: string;
    processing: string;
    output: string;
  };
  activeModules: ModuleId[];
  focusTarget: [number, number, number];
  focusCameraPos: [number, number, number];
  durationSec: number;
}

export const WORKFLOW_MODULES: WorkflowModuleSpec[] = [
  {
    id: 'live-camera',
    stageNumber: 1,
    stageTitle: 'Stage 1 · Video Input',
    label: 'Live CCTV Camera',
    shortLabel: 'LIVE CAMERA',
    accentHex: '#2563eb',
    position: [-9.2, 0, -2.4],
    cameraOffset: [-2.4, 4.3, 8.1],
    summary:
      'Captures continuous real-time retail store CCTV footage across shopping aisles and checkout lanes with immediate ephemeral buffering.',
    operations: [
      'Ceiling-mounted aisle & checkout RTSP stream',
      'Live frame buffering & timestamp overlay',
      'Camera operational status monitoring',
    ],
    privacyNote: 'Raw customer and worker faces stay ephemeral in memory and route straight to anonymization.',
    metrics: [
      { label: 'Stream', value: '1080p · 30 fps' },
      { label: 'Status', value: 'Active Feed' },
    ],
  },
  {
    id: 'video-upload',
    stageNumber: 1,
    stageTitle: 'Stage 1 · Video Input',
    label: 'Video Upload',
    shortLabel: 'VIDEO UPLOAD',
    accentHex: '#0ea5e9',
    position: [-9.2, 0, 2.5],
    cameraOffset: [-2.4, 4.3, 8.1],
    summary:
      'Accepts recorded retail store surveillance clips (MP4, MOV, MKV) for batch privacy auditing and automated face redaction.',
    operations: [
      'Container demuxing & codec validation',
      'Thumbnail indexing & timeline scrub',
      'Unified ingress into processing pipeline',
    ],
    privacyNote: 'Uploaded store recordings pass through the exact same privacy-preserving pipeline as live feeds.',
    metrics: [
      { label: 'Formats', value: 'MP4 · MKV · AVI' },
      { label: 'Pipeline', value: 'Batch Ready' },
    ],
  },
  {
    id: 'video-processing',
    stageNumber: 2,
    stageTitle: 'Stage 2 · Video Processing',
    label: 'Video Processing',
    shortLabel: 'VIDEO PROCESSING',
    accentHex: '#0284c7',
    position: [-4.8, 0, 0.05],
    cameraOffset: [3.7, 4.2, 7.2],
    summary:
      'Separates continuous store footage into individual timestamped frames and runs multi-object motion tracking across the shopping aisles.',
    operations: [
      'Frame-by-frame extraction & normalization',
      'Sequential frame timeline buffering',
      'Customer, worker & cart motion tracking',
    ],
    privacyNote: 'Assigns temporary anonymous track IDs (CUST-01, WRK-01) solely to maintain mask continuity.',
    metrics: [
      { label: 'Frame Rate', value: '30 frames/s' },
      { label: 'Track Mode', value: 'Anonymous ID' },
    ],
  },
  {
    id: 'privacy-intelligence',
    stageNumber: 3,
    stageTitle: 'Stage 3 · Privacy Intelligence Engine',
    label: 'Privacy Intelligence Engine',
    shortLabel: 'PRIVACY INTELLIGENCE',
    accentHex: '#4f46e5',
    position: [-0.1, 0, 0.05],
    cameraOffset: [4.0, 4.3, 7.3],
    summary:
      'The core AI engine visually classifies customers vs. uniformed store workers and localizes every face region for redaction without identifying individuals.',
    operations: [
      'Customer & teal-uniform worker classification',
      'Face region detection (no facial recognition)',
      'Shopping cart & aisle object tracking',
      'Confidence scoring & redaction policy',
    ],
    privacyNote:
      'Detects where faces appear without ever computing biometric templates or personal identities.',
    metrics: [
      { label: 'Role Det.', value: '0.96 conf' },
      { label: 'Face Det.', value: '0.93 conf' },
    ],
  },
  {
    id: 'privacy-protection',
    stageNumber: 4,
    stageTitle: 'Stage 4 · Privacy Protection',
    label: 'Privacy Protection',
    shortLabel: 'PRIVACY PROTECTION',
    accentHex: '#0d9488',
    position: [4.7, 0, 0.05],
    cameraOffset: [3.9, 4.2, 7.2],
    summary:
      'Transforms detected face regions in real time by locking dynamic privacy masks over shoppers and workers and applying irreversible pixel blur.',
    operations: [
      'Customer face anonymization & blur',
      'Store worker face masking & blur',
      'Side-by-side before/after verification',
    ],
    privacyNote: 'Before-and-after verification ensures zero identifiable facial pixels leave this stage.',
    metrics: [
      { label: 'Redaction', value: 'Pixel Blur + Mask' },
      { label: 'Coverage', value: '100% Masked' },
    ],
  },
  {
    id: 'privacy-output',
    stageNumber: 5,
    stageTitle: 'Stage 5 · Privacy-Safe Output',
    label: 'Privacy-Safe Output',
    shortLabel: 'PRIVACY-SAFE OUTPUT',
    accentHex: '#0f766e',
    position: [8.8, 0, -2.45],
    cameraOffset: [3.8, 4.1, 7.1],
    summary:
      'Outputs a clean, compliant retail CCTV video stream with all customer and worker faces blurred alongside an auditable Privacy Analysis Report.',
    operations: [
      'Protected store CCTV stream assembly',
      'Anonymized playback timeline verification',
      'Structured retail privacy compliance report',
    ],
    privacyNote: 'Only redacted visual output and aggregate store counts leave the pipeline.',
    metrics: [
      { label: 'Compliance', value: 'Privacy Safe' },
      { label: 'Faces Masked', value: '5 / 5 (100%)' },
    ],
  },
  {
    id: 'analytics-report',
    stageNumber: 6,
    stageTitle: 'Stage 6 · Intelligence & Analytics',
    label: 'Intelligence & Analytics',
    shortLabel: 'ANALYTICS REPORT',
    accentHex: '#6366f1',
    position: [9.15, 0, 2.75],
    cameraOffset: [3.8, 4.1, 7.1],
    summary:
      'Extracts retail store insights—customer occupancy, worker presence, checkout queue length, and aisle flow—strictly from anonymized spatial tracks.',
    operations: [
      'Anonymous customer & worker counting',
      'Checkout queue & aisle flow heatmaps',
      'Identity-free store KPI telemetry',
    ],
    privacyNote: 'Proves actionable retail store intelligence is achievable with zero personal identity data.',
    metrics: [
      { label: 'Occupancy', value: '5 Active' },
      { label: 'Identity Data', value: '0 Stored' },
    ],
  },
];

export const WORKFLOW_EDGES: WorkflowPathEdge[] = [
  {
    id: 'camera-to-processing',
    from: 'live-camera',
    to: 'video-processing',
    stageIndex: 0,
    colorHex: '#2563eb',
    controlPoints: [
      [-7.75, 0.68, -2.2],
      [-6.85, 0.72, -1.55],
      [-6.25, 0.72, -0.45],
      [-6.0, 0.72, -0.15],
    ],
  },
  {
    id: 'upload-to-processing',
    from: 'video-upload',
    to: 'video-processing',
    stageIndex: 0,
    colorHex: '#0ea5e9',
    controlPoints: [
      [-7.75, 0.68, 2.25],
      [-6.85, 0.72, 1.65],
      [-6.25, 0.72, 0.55],
      [-6.0, 0.72, 0.28],
    ],
  },
  {
    id: 'processing-to-intelligence',
    from: 'video-processing',
    to: 'privacy-intelligence',
    stageIndex: 1,
    colorHex: '#0284c7',
    controlPoints: [
      [-3.45, 0.74, 0.05],
      [-2.65, 0.84, 0.05],
      [-1.95, 0.84, 0.05],
      [-1.65, 0.78, 0.05],
    ],
  },
  {
    id: 'intelligence-to-protection',
    from: 'privacy-intelligence',
    to: 'privacy-protection',
    stageIndex: 2,
    colorHex: '#4f46e5',
    controlPoints: [
      [1.48, 0.78, 0.05],
      [2.2, 0.86, 0.05],
      [2.9, 0.84, 0.05],
      [3.38, 0.74, 0.05],
    ],
  },
  {
    id: 'protection-to-output',
    from: 'privacy-protection',
    to: 'privacy-output',
    stageIndex: 3,
    colorHex: '#0d9488',
    controlPoints: [
      [6.02, 0.72, -0.12],
      [6.7, 0.76, -0.82],
      [7.2, 0.76, -1.85],
      [7.55, 0.72, -2.35],
    ],
  },
  {
    id: 'output-to-analytics',
    from: 'privacy-output',
    to: 'analytics-report',
    stageIndex: 4,
    colorHex: '#6366f1',
    controlPoints: [
      [10.05, 0.72, -2.2],
      [10.75, 0.85, -0.85],
      [10.65, 0.85, 0.65],
      [10.15, 0.72, 1.75],
    ],
  },
];

export const WORKFLOW_STAGES: WorkflowStageStep[] = [
  {
    index: 0,
    stageNumber: 1,
    title: 'Video Input',
    caption: 'Live retail CCTV camera and recorded clip stream into one pipeline.',
    explanation:
      'The system ingests live ceiling-mounted supermarket CCTV footage and recorded store video clips into one unified privacy pipeline.',
    ioFlow: {
      input: 'Live retail aisle CCTV feed & recorded store clip',
      processing: 'Dual-source ingestion & ephemeral frame buffering',
      output: 'Unified raw store frame stream entering pipeline',
    },
    activeModules: ['live-camera', 'video-upload'],
    focusTarget: [-6.65, 0.35, 0.65],
    focusCameraPos: [-12.8, 5.8, 11.4],
    durationSec: 5.5,
  },
  {
    index: 1,
    stageNumber: 2,
    title: 'Video Processing',
    caption: 'Store footage is divided into sequential timestamped frames for CV analysis.',
    explanation:
      'Continuous retail CCTV footage separates into individual timestamped frames so computer vision models can track shoppers and workers.',
    ioFlow: {
      input: 'Continuous raw retail store video stream',
      processing: 'Frame slicing, sequence timeline & motion tracking',
      output: 'Indexed 4-step frame sequence ready for AI inspection',
    },
    activeModules: ['video-processing'],
    focusTarget: [-3.95, 0.56, 0.2],
    focusCameraPos: [-1.25, 3.95, 6.75],
    durationSec: 5.5,
  },
  {
    index: 2,
    stageNumber: 3,
    title: 'Privacy Intelligence',
    caption: 'AI core classifies customers vs. uniformed workers and locates faces without ID matching.',
    explanation:
      'The Privacy Intelligence Engine distinguishes customers from teal-uniformed store workers and locates every face region without facial recognition.',
    ioFlow: {
      input: 'Sequential extracted store CCTV frames',
      processing: 'Customer, worker uniform & face detection (no ID match)',
      output: 'Tracked bounding boxes & confidence scores',
    },
    activeModules: ['privacy-intelligence'],
    focusTarget: [0.72, 0.62, 0.25],
    focusCameraPos: [3.75, 4.15, 7.05],
    durationSec: 6.5,
  },
  {
    index: 3,
    stageNumber: 4,
    title: 'Privacy Protection',
    caption: 'Before-and-after comparison shows detected customer and worker faces anonymized.',
    explanation:
      'Privacy masks lock onto every detected face in real time, comparing raw detections on the left against blurred, anonymized footage on the right.',
    ioFlow: {
      input: 'Store frames paired with face bounding boxes',
      processing: 'Dynamic privacy mask & pixel-level face blur',
      output: '100% face-anonymized retail video frames',
    },
    activeModules: ['privacy-protection'],
    focusTarget: [5.52, 0.56, 0.2],
    focusCameraPos: [8.25, 3.95, 6.75],
    durationSec: 5.8,
  },
  {
    index: 4,
    stageNumber: 5,
    title: 'Privacy-Safe Output',
    caption: 'Clean anonymized store CCTV stream and compliance report are generated.',
    explanation:
      'The output module delivers a clean, privacy-safe retail video stream with all faces blurred alongside an auditable compliance report.',
    ioFlow: {
      input: 'Anonymized store frame sequence',
      processing: 'Protected stream assembly & compliance verification',
      output: 'Privacy-safe retail CCTV video & audit report',
    },
    activeModules: ['privacy-output'],
    focusTarget: [9.65, 0.54, -1.95],
    focusCameraPos: [12.7, 4.1, 4.4],
    durationSec: 5.5,
  },
  {
    index: 5,
    stageNumber: 6,
    title: 'Intelligence & Analytics',
    caption: 'Store occupancy, checkout queue & aisle flow extracted without personal identity.',
    explanation:
      'Operational analytics measure customer counts, worker coverage, and checkout queue length strictly from anonymized movement trajectories.',
    ioFlow: {
      input: 'Anonymous customer & worker spatial trails',
      processing: 'Queue zone counting & aisle activity telemetry',
      output: 'Identity-free retail store analytics dashboard',
    },
    activeModules: ['analytics-report'],
    focusTarget: [9.95, 0.56, 2.9],
    focusCameraPos: [12.75, 4.05, 9.45],
    durationSec: 5.8,
  },
];

export const TOTAL_WORKFLOW_DURATION_SEC = WORKFLOW_STAGES.reduce(
  (acc, step) => acc + step.durationSec,
  0,
);

export interface WorkflowTimelineSnapshot {
  stageIndex: number;
  stage: WorkflowStageStep;
  stageLocalProgress: number; // 0..1 within current stage
  overallProgress: number; // 0..1 across entire workflow
  completedStageIndices: number[];
  isComplete: boolean;
}

export function getWorkflowSnapshotAtTime(elapsedSec: number): WorkflowTimelineSnapshot {
  const clamped = Math.max(0, Math.min(elapsedSec, TOTAL_WORKFLOW_DURATION_SEC));
  const isComplete = elapsedSec >= TOTAL_WORKFLOW_DURATION_SEC - 0.0001;
  let cursor = 0;
  for (let i = 0; i < WORKFLOW_STAGES.length; i++) {
    const stage = WORKFLOW_STAGES[i];
    const end = cursor + stage.durationSec;
    if (clamped < end || i === WORKFLOW_STAGES.length - 1) {
      const local = stage.durationSec > 0 ? Math.min(1, (clamped - cursor) / stage.durationSec) : 1;
      const completedStageIndices: number[] = [];
      for (let j = 0; j < i; j++) completedStageIndices.push(j);
      if (isComplete && i === WORKFLOW_STAGES.length - 1) {
        completedStageIndices.push(i);
      }
      return {
        stageIndex: i,
        stage,
        stageLocalProgress: local,
        overallProgress:
          TOTAL_WORKFLOW_DURATION_SEC > 0 ? clamped / TOTAL_WORKFLOW_DURATION_SEC : 1,
        completedStageIndices,
        isComplete,
      };
    }
    cursor = end;
  }

  const last = WORKFLOW_STAGES[WORKFLOW_STAGES.length - 1];
  return {
    stageIndex: WORKFLOW_STAGES.length - 1,
    stage: last,
    stageLocalProgress: 1,
    overallProgress: 1,
    completedStageIndices: [0, 1, 2, 3, 4, 5],
    isComplete: true,
  };
}

export function getStageStartTime(stageIndex: number): number {
  const safeIndex = Math.max(0, Math.min(stageIndex, WORKFLOW_STAGES.length - 1));
  let t = 0;
  for (let i = 0; i < safeIndex; i++) {
    t += WORKFLOW_STAGES[i].durationSec;
  }
  return t;
}

export function getModuleById(id: ModuleId): WorkflowModuleSpec {
  const found = WORKFLOW_MODULES.find((m) => m.id === id);
  if (!found) {
    throw new Error(`Unknown workflow module id: ${id}`);
  }
  return found;
}

export function getAdjacentModuleId(currentId: ModuleId, direction: -1 | 1): ModuleId {
  const idx = WORKFLOW_MODULES.findIndex((m) => m.id === currentId);
  if (idx === -1) return WORKFLOW_MODULES[0].id;
  const nextIdx = (idx + direction + WORKFLOW_MODULES.length) % WORKFLOW_MODULES.length;
  return WORKFLOW_MODULES[nextIdx].id;
}
