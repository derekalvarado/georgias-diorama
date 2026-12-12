import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Compass,
  Home,
  Maximize2,
  Menu,
  Moon,
  Pencil,
  Redo2,
  Save,
  Sun,
  Sunrise,
  Sunset,
  Undo2,
  X,
} from 'lucide-react';
import { useDioramaStore } from '../store/useDioramaStore';

interface TopBarProps {
  onGoHome: () => void;
  onManualSave: () => Promise<void>;
  onSnapPhoto: () => void;
  onResetView: () => void;
}

function formatHour(hour: number): string {
  const h24 = Math.floor(((hour % 24) + 24) % 24);
  const mins = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins.toString().padStart(2, '0')} ${suffix}`;
}

export function TopBar({ onGoHome, onManualSave, onSnapPhoto, onResetView }: TopBarProps) {
  const worldName = useDioramaStore((s) => s.worldName);
  const setWorldName = useDioramaStore((s) => s.setWorldName);
  const isDirty = useDioramaStore((s) => s.isDirty);
  const undoCount = useDioramaStore((s) => s.undoStack.length);
  const redoCount = useDioramaStore((s) => s.redoStack.length);
  const undo = useDioramaStore((s) => s.undo);
  const redo = useDioramaStore((s) => s.redo);
  const timeOfDay = useDioramaStore((s) => s.lighting.timeOfDay);
  const toolMode = useDioramaStore((s) => s.toolMode);
  const setToolMode = useDioramaStore((s) => s.setToolMode);
  const toggleToolDrawer = useDioramaStore((s) => s.toggleToolDrawer);
  const setUiHidden = useDioramaStore((s) => s.setUiHidden);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(worldName);
  const [justSaved, setJustSaved] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Close menu when tapping outside or pressing Escape
  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
        setIsEditingName(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isEditingName) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, isEditingName]);

  const handleSaveClick = async () => {
    await onManualSave();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const handlePhotoClick = () => {
    setIsMenuOpen(false);
    setIsEditingName(false);
    onSnapPhoto();
  };

  const handleWorldsClick = () => {
    setIsMenuOpen(false);
    setIsEditingName(false);
    onGoHome();
  };

  const commitName = () => {
    setWorldName(draftName.trim() || 'Untitled Diorama');
    setIsEditingName(false);
  };

  const TimeIcon =
    timeOfDay < 5.5 || timeOfDay >= 20.5
      ? Moon
      : timeOfDay < 8
        ? Sunrise
        : timeOfDay < 15.8
          ? Sun
          : Sunset;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-end gap-2 safe-top safe-x">
      {/* Right Cluster: Undo/Redo, Reset Camera, Time Pill, Menu */}
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="parchment-surface flex h-12 items-center rounded-2xl p-1">
          <button
            type="button"
            onClick={undo}
            disabled={undoCount === 0}
            aria-label="Undo"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#2B3A2E] transition hover:bg-[#EFE8DA] disabled:opacity-35"
          >
            <Undo2 className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoCount === 0}
            aria-label="Redo"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#2B3A2E] transition hover:bg-[#EFE8DA] disabled:opacity-35"
          >
            <Redo2 className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onResetView}
          aria-label="Reset camera view"
          title="Reset view"
          className="parchment-surface flex h-12 w-12 items-center justify-center rounded-2xl text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <Compass className="h-5 w-5 text-[#3E9EB5]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setIsMenuOpen(false);
            setIsEditingName(false);
            setUiHidden(true);
          }}
          aria-label="Full screen mode"
          title="Full screen"
          className="parchment-surface flex h-12 w-12 items-center justify-center rounded-2xl text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <Maximize2 className="h-5 w-5 text-[#4A8B5C]" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (toolMode === 'light') {
              toggleToolDrawer();
            } else {
              setToolMode('light');
            }
          }}
          aria-label="Adjust lighting and time of day"
          className="parchment-surface flex h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <TimeIcon className="h-4 w-4 text-[#E89B3C]" />
          <span>{formatHour(timeOfDay)}</span>
        </button>

        {/* Menu Button & Popover (right of Time of Day picker) */}
        <div ref={menuContainerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsMenuOpen((open) => {
                if (open) setIsEditingName(false);
                return !open;
              });
            }}
            aria-label="Open scene menu"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            className={`flex h-12 w-12 items-center justify-center rounded-2xl transition active:scale-[0.97] ${
              isMenuOpen
                ? 'bg-[#2B3A2E] text-[#FAF7F0] shadow-md'
                : 'parchment-surface text-[#2B3A2E] hover:bg-[#FAF7F0]'
            }`}
          >
            {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              aria-label="Scene menu"
              className="parchment-surface drawer-enter-up absolute right-0 top-[56px] z-30 flex w-[252px] flex-col gap-1.5 rounded-2xl p-2.5"
            >
              {/* Scene Name & Inline Rename */}
              <div className="flex flex-col gap-1 px-0.5 pb-1">
                <span className="px-1 text-[11px] font-bold text-[#6A796B]">Scene name</span>
                {isEditingName ? (
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={commitName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitName();
                      if (e.key === 'Escape') setIsEditingName(false);
                    }}
                    autoFocus
                    maxLength={36}
                    aria-label="Edit scene name"
                    className="h-11 w-full rounded-xl border border-[#4A8B5C] bg-white px-3 text-sm font-bold text-[#2B3A2E] outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(worldName);
                      setIsEditingName(true);
                    }}
                    title="Tap to rename diorama"
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl bg-[#EFE8DA]/90 px-3 py-2 text-left transition hover:bg-[#E5DCC9] active:scale-[0.98]"
                  >
                    <span className="truncate font-display text-sm font-semibold text-[#2B3A2E]">
                      {worldName}
                    </span>
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-[#6A796B]" />
                  </button>
                )}
              </div>

              <div className="h-px bg-[#DFD3BF]/80" />

              {/* Save */}
              <button
                type="button"
                role="menuitem"
                onClick={handleSaveClick}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold transition active:scale-[0.98] ${
                  justSaved
                    ? 'bg-[#E8F4EB] text-[#3C7A4F]'
                    : 'bg-[#EFE8DA]/80 text-[#2B3A2E] hover:bg-[#E5DCC9]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {justSaved ? (
                    <Check className="h-4 w-4 text-[#4A8B5C]" />
                  ) : (
                    <Save className="h-4 w-4 text-[#4A8B5C]" />
                  )}
                  <span>{justSaved ? 'Saved!' : 'Save'}</span>
                </span>
                {!justSaved && isDirty && (
                  <span className="h-2 w-2 rounded-full bg-[#E89B3C]" aria-hidden="true" />
                )}
              </button>

              {/* Photo */}
              <button
                type="button"
                role="menuitem"
                onClick={handlePhotoClick}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl bg-[#EFE8DA]/80 px-3 py-2 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#E5DCC9] active:scale-[0.98]"
              >
                <Camera className="h-4 w-4 text-[#E89B3C]" />
                <span>Photo</span>
              </button>

              {/* Worlds */}
              <button
                type="button"
                role="menuitem"
                onClick={handleWorldsClick}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl bg-[#EFE8DA]/80 px-3 py-2 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#E5DCC9] active:scale-[0.98]"
              >
                <Home className="h-4 w-4 text-[#4A8B5C]" />
                <span>Worlds</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
