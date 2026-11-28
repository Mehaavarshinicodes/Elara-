import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getWorkflowSnapshotAtTime,
  ModuleId,
  WorkflowTimelineSnapshot,
} from '../data/workflowStages';
import { PrivacySceneEngine } from '../scene/PrivacySceneEngine';
import { WorkflowHud } from './WorkflowHud';

export function WorkflowPage() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PrivacySceneEngine | null>(null);

  const [selectedModuleId, setSelectedModuleId] = useState<ModuleId | null>(null);
  const [hoveredModuleId, setHoveredModuleId] = useState<ModuleId | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPresentationMode, setIsPresentationMode] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webGlError, setWebGlError] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<WorkflowTimelineSnapshot>(() =>
    getWorkflowSnapshotAtTime(0),
  );

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new PrivacySceneEngine(mountEl, {
      onSelectModule: (id) => setSelectedModuleId(id),
      onHoverModule: (id) => setHoveredModuleId(id),
      onWorkflowSnapshot: (snap, playing, presentation) => {
        setTimeline(snap);
        setIsPlaying(playing);
        setIsPresentationMode(presentation);
      },
      onWebGlError: (msg) => setWebGlError(msg),
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setControlsCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        engineRef.current?.selectModule(null, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handlePlayPause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.pauseWorkflow();
    } else {
      engine.playWorkflow();
    }
  }, [isPlaying]);

  const handleResetView = useCallback(() => {
    engineRef.current?.resetView();
  }, []);

  const handleShowFullWorkflow = useCallback(() => {
    engineRef.current?.showFullWorkflow();
  }, []);

  const handleSelectModule = useCallback((id: ModuleId | null) => {
    engineRef.current?.selectModule(id, Boolean(id));
  }, []);

  const handleJumpToStage = useCallback((stageIndex: number) => {
    engineRef.current?.jumpToStage(stageIndex);
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#f4f6f9] pt-16"
      data-workflow-playing={isPlaying ? 'true' : 'false'}
      data-presentation-mode={isPresentationMode ? 'true' : 'false'}
      data-selected-module={selectedModuleId ?? 'none'}
      data-active-stage={timeline.stage.stageNumber}
    >
      <div
        ref={canvasMountRef}
        className="relative h-full w-full"
        aria-label="Interactive 3D Elara system architecture visualization"
      />

      {webGlError ? (
        <div className="relative z-20 flex h-full w-full items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">3D Renderer Unavailable</h2>
            <p className="mt-2 text-sm text-slate-600">{webGlError}</p>
          </div>
        </div>
      ) : (
        <WorkflowHud
          selectedModuleId={selectedModuleId}
          hoveredModuleId={hoveredModuleId}
          isPlaying={isPlaying}
          isPresentationMode={isPresentationMode}
          timeline={timeline}
          controlsCollapsed={controlsCollapsed}
          onToggleCollapse={() => setControlsCollapsed((prev) => !prev)}
          onPlayPause={handlePlayPause}
          onResetView={handleResetView}
          onShowFullWorkflow={handleShowFullWorkflow}
          onSelectModule={handleSelectModule}
          onJumpToStage={handleJumpToStage}
        />
      )}
    </main>
  );
}
