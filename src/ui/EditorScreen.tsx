import { useCallback, useEffect, useRef, useState } from 'react';
import { DioramaEngine } from '../engine/DioramaEngine';
import { useDioramaStore } from '../store/useDioramaStore';
import { SelectionBar } from './SelectionBar';
import { ToolDock } from './ToolDock';
import { TopBar } from './TopBar';

export function EditorScreen() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DioramaEngine | null>(null);
  const saveCurrentWorld = useDioramaStore((s) => s.saveCurrentWorld);
  const returnToMenu = useDioramaStore((s) => s.returnToMenu);
  const worldName = useDioramaStore((s) => s.worldName);
  const isDirty = useDioramaStore((s) => s.isDirty);
  const isUiHidden = useDioramaStore((s) => s.isUiHidden);
  const setUiHidden = useDioramaStore((s) => s.setUiHidden);

  const [toast, setToast] = useState<string | null>(
    'Drag to turn, pinch to zoom, or tap any item to edit'
  );

  // Auto-dismiss initial gesture hint
  useEffect(() => {
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, []);

  // Allow Escape key to reveal UI from full-screen view
  useEffect(() => {
    if (!isUiHidden) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUiHidden(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isUiHidden, setUiHidden]);

  // Mount Three.js DioramaEngine
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const engine = new DioramaEngine(el);
    engineRef.current = engine;

    // Capture an initial thumbnail shortly after opening a brand-new world
    const initSave = window.setTimeout(() => {
      const s = useDioramaStore.getState();
      if (s.lastSavedAt === null && engineRef.current) {
        const thumb = engineRef.current.captureImage('jpeg', 640);
        void s.saveCurrentWorld(thumb);
      }
    }, 800);

    return () => {
      window.clearTimeout(initSave);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Gentle auto-save debounce so iPad Safari never loses work
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      const thumb = engineRef.current?.captureImage('jpeg', 640) ?? null;
      void saveCurrentWorld(thumb);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [isDirty, saveCurrentWorld]);

  const handleManualSave = useCallback(async () => {
    const thumb = engineRef.current?.captureImage('jpeg', 640) ?? null;
    await saveCurrentWorld(thumb);
  }, [saveCurrentWorld]);

  const handleGoHome = useCallback(async () => {
    const thumb = engineRef.current?.captureImage('jpeg', 640) ?? null;
    await returnToMenu(thumb);
  }, [returnToMenu]);

  const handleSnapPhoto = useCallback(() => {
    const dataUrl = engineRef.current?.captureImage('png', 1600);
    if (!dataUrl) return;
    const slug = (worldName || 'diorama').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${slug}.png`;
    a.click();
    setToast('Postcard photo saved!');
    window.setTimeout(() => setToast(null), 2400);
  }, [worldName]);

  const handleResetView = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#E7EEE6]">
      {/* Full-bleed 3D Canvas */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Top Navigation & Controls */}
      {!isUiHidden && (
        <TopBar
          onGoHome={handleGoHome}
          onManualSave={handleManualSave}
          onSnapPhoto={handleSnapPhoto}
          onResetView={handleResetView}
        />
      )}

      {/* Selected Placed Object Floating Action Bar */}
      {!isUiHidden && <SelectionBar />}

      {/* Subtle Transient Toast */}
      {!isUiHidden && toast && (
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-10 flex justify-center px-4">
          <div className="storybook-surface rounded-full px-4 py-1.5 text-xs font-extrabold text-[#233832]">
            {toast}
          </div>
        </div>
      )}

      {/* Bottom Storybook Tool Dock */}
      {!isUiHidden && <ToolDock />}
    </div>
  );
}
