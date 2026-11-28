import { useEffect, useRef, useState } from 'react';
import { RetailStoreScene } from '../scene/RetailStoreScene';

export type AppPage = 'home' | 'workflow' | 'project';

interface PersistentStoreCanvasProps {
  activePage: AppPage;
}

export function PersistentStoreCanvas({ activePage }: PersistentStoreCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RetailStoreScene | null>(null);
  const activePageRef = useRef<AppPage>(activePage);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  activePageRef.current = activePage;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let instance: RetailStoreScene | null = null;
    try {
      instance = new RetailStoreScene(container);
      sceneRef.current = instance;
    } catch {
      setWebglUnavailable(true);
      return;
    }

    let scrollRaf = 0;
    const syncScroll = () => {
      scrollRaf = 0;
      if (!sceneRef.current) return;
      if (activePageRef.current !== 'home') {
        sceneRef.current.setScrollProgress(0.08);
        return;
      }
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      sceneRef.current.setScrollProgress(progress);
    };

    const onScroll = () => {
      if (scrollRaf === 0) {
        scrollRaf = requestAnimationFrame(syncScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    syncScroll();

    return () => {
      cancelAnimationFrame(scrollRaf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      instance?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;
    if (activePage !== 'home') {
      sceneRef.current.setScrollProgress(0.08);
    } else {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      sceneRef.current.setScrollProgress(
        Math.min(1, Math.max(0, window.scrollY / maxScroll))
      );
    }
  }, [activePage]);

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden bg-[#FAFAF8] pointer-events-none"
      aria-hidden="true"
    >
      {/* Dedicated empty mount container for WebGLRenderer */}
      <div
        ref={mountRef}
        data-testid="retail-3d-canvas"
        className="w-full h-full"
      />

      {webglUnavailable && (
        <div className="absolute inset-0 bg-[#FAFAF8] flex items-center justify-center">
          <div className="w-[82%] h-[78%] rounded-2xl border border-[#E5E7EB] bg-gradient-to-br from-[#FFFFFF] via-[#F3F4F6] to-[#E5E7EB]/60" />
        </div>
      )}

      {/* Subtle left-edge readability scrim while keeping the 3D retail store vivid and unobstructed */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            activePage === 'home'
              ? 'linear-gradient(90deg, rgba(250,250,248,0.34) 0%, rgba(250,250,248,0.08) 42%, rgba(250,250,248,0.0) 100%)'
              : 'rgba(250,250,248,0.74)',
        }}
      />
    </div>
  );
}
