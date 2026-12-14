import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, X } from 'lucide-react';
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
  const isCameraView = useDioramaStore((s) => s.isCameraView);
  const exitCameraView = useDioramaStore((s) => s.exitCameraView);
  const isPlacingCamera = useDioramaStore((s) => s.isPlacingCamera);
  const setPlacingCamera = useDioramaStore((s) => s.setPlacingCamera);
  const [showLookHint, setShowLookHint] = useState(false);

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

  // Escape leaves camera view or cancels camera placement on desktop
  useEffect(() => {
    if (!isCameraView && !isPlacingCamera) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCameraView) exitCameraView();
      else setPlacingCamera(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isCameraView, isPlacingCamera, exitCameraView, setPlacingCamera]);

  // Brief "how to look around" hint each time she steps into the camera
  useEffect(() => {
    if (!isCameraView) return;
    setShowLookHint(true);
    const t = window.setTimeout(() => setShowLookHint(false), 3200);
    return () => window.clearTimeout(t);
  }, [isCameraView]);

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
        const thumb = engineRef.current.captureImage('jpeg', 640, 'orbit');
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
      const thumb = engineRef.current?.captureImage('jpeg', 640, 'orbit') ?? null;
      void saveCurrentWorld(thumb);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [isDirty, saveCurrentWorld]);

  const handleManualSave = useCallback(async () => {
    const thumb = engineRef.current?.captureImage('jpeg', 640, 'orbit') ?? null;
    await saveCurrentWorld(thumb);
  }, [saveCurrentWorld]);

  const handleGoHome = useCallback(async () => {
    const thumb = engineRef.current?.captureImage('jpeg', 640, 'orbit') ?? null;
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

      {/* Looking through the placed camera: just Back and Photo */}
      {isCameraView && (
        <>
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 safe-top safe-x">
            <button
              type="button"
              onClick={exitCameraView}
              aria-label="Back to the whole diorama"
              className="storybook-surface pointer-events-auto flex h-14 items-center gap-2 rounded-2xl px-4 text-base font-extrabold text-[#233832] transition hover:bg-[#FFFDF7] active:translate-y-[1px]"
            >
              <ArrowLeft className="h-5 w-5 text-[#3D7A68]" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={handleSnapPhoto}
              aria-label="Take a photo from the camera"
              className="storybook-surface pointer-events-auto flex h-14 items-center gap-2 rounded-2xl px-4 text-base font-extrabold text-[#233832] transition hover:bg-[#FFFDF7] active:translate-y-[1px]"
            >
              <Camera className="h-5 w-5 text-[#E59F24]" />
              <span>Photo</span>
            </button>
          </div>
          {(showLookHint || toast) && (
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center px-4 pb-6 safe-bottom">
              <div className="storybook-surface rounded-full px-4 py-1.5 text-xs font-extrabold text-[#233832]">
                {toast ?? 'Drag to look around, pinch to zoom'}
              </div>
            </div>
          )}
        </>
      )}

      {/* Placing the camera: tap the ground hint with a cancel button */}
      {!isCameraView && !isUiHidden && isPlacingCamera && (
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-20 flex justify-center px-4">
          <div className="storybook-surface pointer-events-auto flex items-center gap-2 rounded-full py-1 pl-4 pr-1 text-sm font-extrabold text-[#233832]">
            <span>Tap the ground to place your camera</span>
            <button
              type="button"
              onClick={() => setPlacingCamera(false)}
              aria-label="Cancel placing the camera"
              className="flex h-12 w-12 items-center justify-center rounded-full text-[#5B6F66] transition hover:bg-[#F3E6CC]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation & Controls */}
      {!isUiHidden && !isCameraView && (
        <TopBar
          onGoHome={handleGoHome}
          onManualSave={handleManualSave}
          onSnapPhoto={handleSnapPhoto}
          onResetView={handleResetView}
        />
      )}

      {/* Selected Placed Object Floating Action Bar */}
      {!isUiHidden && !isCameraView && <SelectionBar />}

      {/* Subtle Transient Toast */}
      {!isUiHidden && !isCameraView && !isPlacingCamera && toast && (
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-10 flex justify-center px-4">
          <div className="storybook-surface rounded-full px-4 py-1.5 text-xs font-extrabold text-[#233832]">
            {toast}
          </div>
        </div>
      )}

      {/* Bottom Storybook Tool Dock */}
      {!isUiHidden && !isCameraView && <ToolDock />}
    </div>
  );
}
