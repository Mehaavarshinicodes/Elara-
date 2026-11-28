import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getAdjacentModuleId,
  getModuleById,
  ModuleId,
  WORKFLOW_STAGES,
  WorkflowTimelineSnapshot,
} from '../data/workflowStages';

interface WorkflowHudProps {
  selectedModuleId: ModuleId | null;
  hoveredModuleId: ModuleId | null;
  isPlaying: boolean;
  isPresentationMode: boolean;
  timeline: WorkflowTimelineSnapshot;
  controlsCollapsed: boolean;
  onToggleCollapse: () => void;
  onPlayPause: () => void;
  onResetView: () => void;
  onShowFullWorkflow: () => void;
  onSelectModule: (id: ModuleId | null) => void;
  onJumpToStage: (stageIndex: number) => void;
}

export function WorkflowHud({
  selectedModuleId,
  hoveredModuleId,
  isPlaying,
  isPresentationMode,
  timeline,
  controlsCollapsed,
  onToggleCollapse,
  onPlayPause,
  onResetView,
  onShowFullWorkflow,
  onSelectModule,
  onJumpToStage,
}: WorkflowHudProps) {
  const selectedModule = selectedModuleId ? getModuleById(selectedModuleId) : null;
  const hoveredModule = hoveredModuleId ? getModuleById(hoveredModuleId) : null;
  const currentStage = timeline.stage;
  const stagePct = Math.round(timeline.stageLocalProgress * 100);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 top-16 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Row: Clean Editorial Title (Left) + Optional Compact Module Info Card (Right) */}
      <div className="flex items-start justify-between gap-4">
        <header className="pointer-events-auto max-w-md rounded-xl border border-slate-200/90 bg-white/95 px-4 py-3 shadow-sm">
          <p className="text-xs font-medium tracking-wide text-[#6d5ce6]">
            AI-Powered CCTV Privacy Protection System
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <img
              src="/elara-logo.png"
              alt="Elara"
              className="h-6 w-auto object-contain select-none"
            />
            <span className="text-xs font-medium text-slate-500">· 3D Pipeline</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            Drag to rotate · Scroll to zoom · Click any 3D module to inspect
          </p>
        </header>

        {/* Selected Module Info Panel OR Stage Presentation Card OR Hover Tooltip */}
        {selectedModule ? (
          <aside
            aria-label="Selected module details"
            className="pointer-events-auto max-h-[56vh] w-full max-w-sm overflow-y-auto rounded-xl border border-slate-200 bg-white/96 p-4 shadow-md sm:max-h-none sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-medium text-[#6d5ce6]">
                  {selectedModule.stageTitle}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">{selectedModule.label}</h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectModule(null)}
                aria-label="Close module details"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{selectedModule.summary}</p>

            <div className="mt-3.5 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-semibold text-slate-900">Pipeline Operations</h3>
              <ul className="mt-1.5 space-y-1">
                {selectedModule.operations.map((op) => (
                  <li key={op} className="text-xs text-slate-600">
                    · {op}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              {selectedModule.metrics.map((metric) => (
                <div key={metric.label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-500">{metric.label}</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
                    {metric.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-lg bg-teal-50/90 px-3 py-2 text-xs text-teal-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>{selectedModule.privacyNote}</span>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => onSelectModule(getAdjacentModuleId(selectedModule.id, -1))}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => onSelectModule(getAdjacentModuleId(selectedModule.id, 1))}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Next Module
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </aside>
        ) : isPresentationMode ? (
          <aside
            aria-label="Workflow stage presentation"
            aria-live="polite"
            className="pointer-events-auto max-h-[56vh] w-full max-w-sm overflow-y-auto rounded-xl border border-slate-200 bg-white/96 p-4 shadow-md sm:max-h-none sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wide text-[#6d5ce6]">
                  STAGE 0{currentStage.stageNumber} OF 0{WORKFLOW_STAGES.length}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">{currentStage.title}</h2>
              </div>
              <button
                type="button"
                onClick={onShowFullWorkflow}
                aria-label="Exit presentation mode"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Stage progress bar */}
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-150"
                style={{ width: `${stagePct}%` }}
              />
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-700">
              {currentStage.explanation}
            </p>

            {/* Input / Processing / Output stage flow */}
            <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-3">
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-slate-500">
                  INPUT
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-800">
                  {currentStage.ioFlow.input}
                </div>
              </div>
              <div className="rounded-lg bg-blue-50/70 px-3 py-2">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-[#6d5ce6]">
                  PROCESSING
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-800">
                  {currentStage.ioFlow.processing}
                </div>
              </div>
              <div className="rounded-lg bg-teal-50/80 px-3 py-2">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-teal-700">
                  OUTPUT
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-800">
                  {currentStage.ioFlow.output}
                </div>
              </div>
            </div>

            {/* Stage-by-stage navigation */}
            <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={timeline.stageIndex === 0}
                onClick={() => onJumpToStage(Math.max(0, timeline.stageIndex - 1))}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev Stage
              </button>
              <button
                type="button"
                disabled={timeline.stageIndex === WORKFLOW_STAGES.length - 1}
                onClick={() =>
                  onJumpToStage(Math.min(WORKFLOW_STAGES.length - 1, timeline.stageIndex + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Next Stage
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </aside>
        ) : (
          hoveredModule && (
            <div
              aria-live="polite"
              className="pointer-events-auto max-w-xs rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm"
            >
              <div className="font-mono text-xs font-medium text-[#6d5ce6]">
                {hoveredModule.stageTitle}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {hoveredModule.label}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">Click module to inspect</div>
            </div>
          )
        )}
      </div>

      {/* Bottom Center: Collapsible Studio Control Dock */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!controlsCollapsed}
          className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide Controls
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <nav
            aria-label="Workflow controls"
            className="pointer-events-auto w-full max-w-5xl rounded-xl border border-slate-200 bg-white/96 p-3 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Primary Action Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPlayPause}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      Pause Workflow
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Play Workflow
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onShowFullWorkflow}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5 text-slate-600" />
                  Show Full Workflow
                </button>

                <button
                  type="button"
                  onClick={onResetView}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
                  Reset View
                </button>
              </div>

              {/* Overall Workflow Progress Readout */}
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-800">
                  {timeline.stage.stageNumber}. {timeline.stage.title}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-500">
                  {Math.round(timeline.overallProgress * 100)}%
                </span>
              </div>
            </div>

            {/* Interactive 6-Stage Step Selector */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
              {WORKFLOW_STAGES.map((step) => {
                const isStageCurrent =
                  (isPresentationMode && timeline.stageIndex === step.index) ||
                  (selectedModule ? selectedModule.stageNumber === step.stageNumber : false);
                const isCompleted =
                  isPresentationMode && timeline.completedStageIndices.includes(step.index);
                const shortStageNames: Record<number, string> = {
                  1: 'Video Input',
                  2: 'Processing',
                  3: 'Intelligence',
                  4: 'Protection',
                  5: 'Safe Output',
                  6: 'Analytics',
                };

                return (
                  <button
                    key={step.stageNumber}
                    type="button"
                    onClick={() => onJumpToStage(step.index)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
                      isStageCurrent
                        ? 'bg-slate-900 font-semibold text-white'
                        : isCompleted
                          ? 'bg-teal-50 font-medium text-teal-900 hover:bg-teal-100'
                          : 'bg-slate-100/80 font-medium text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <span className="font-mono text-[11px] opacity-80">0{step.stageNumber}</span>
                    <span>{shortStageNames[step.stageNumber] ?? step.title}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
