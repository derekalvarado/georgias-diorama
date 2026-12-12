import { useState } from 'react';
import {
  Camera,
  Check,
  Compass,
  Home,
  Moon,
  Redo2,
  Save,
  Sun,
  Sunrise,
  Sunset,
  Undo2,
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

  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(worldName);
  const [justSaved, setJustSaved] = useState(false);

  const handleSaveClick = async () => {
    await onManualSave();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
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
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 safe-top safe-x">
      {/* Left Cluster: Home, Title, Save, Photo */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Back to my worlds"
          className="parchment-surface flex h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <Home className="h-5 w-5 text-[#4A8B5C]" />
          <span className="hidden sm:inline">Worlds</span>
        </button>

        <div className="parchment-surface flex h-12 items-center gap-2 rounded-2xl px-3.5">
          {isEditingName ? (
            <div className="flex items-center gap-1.5">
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
                className="w-36 sm:w-44 rounded-lg border border-[#4A8B5C] bg-white px-2 py-1 text-sm font-bold text-[#2B3A2E] outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftName(worldName);
                setIsEditingName(true);
              }}
              title="Tap to rename diorama"
              className="max-w-[150px] sm:max-w-[210px] truncate font-display text-base font-semibold text-[#2B3A2E]"
            >
              {worldName}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveClick}
          aria-label="Save diorama"
          className={`parchment-surface flex h-12 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-bold transition active:scale-[0.97] ${
            justSaved
              ? 'text-[#3C7A4F]'
              : isDirty
                ? 'text-[#2B3A2E]'
                : 'text-[#6A796B]'
          }`}
        >
          {justSaved ? <Check className="h-4 w-4 text-[#4A8B5C]" /> : <Save className="h-4 w-4" />}
          <span className="hidden md:inline">{justSaved ? 'Saved' : 'Save'}</span>
        </button>

        <button
          type="button"
          onClick={onSnapPhoto}
          aria-label="Save postcard photo"
          className="parchment-surface flex h-12 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <Camera className="h-5 w-5 text-[#E89B3C]" />
          <span className="hidden md:inline">Photo</span>
        </button>
      </div>

      {/* Right Cluster: Undo/Redo, Reset Camera, Time Pill */}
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
          className="parchment-surface flex h-12 w-12 items-center justify-center rounded-2xl text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <Compass className="h-5 w-5 text-[#3E9EB5]" />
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
          className="parchment-surface hidden sm:flex h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-[0.97]"
        >
          <TimeIcon className="h-4 w-4 text-[#E89B3C]" />
          <span>{formatHour(timeOfDay)}</span>
        </button>
      </div>
    </div>
  );
}
