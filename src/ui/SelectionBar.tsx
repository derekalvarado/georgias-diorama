import { useRef } from 'react';
import { Check, Copy, Eye, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../catalog/catalogRegistry';
import { useDioramaStore } from '../store/useDioramaStore';
import {
  CAMERA_HEIGHTS,
  MAX_OBJECT_SCALE,
  MIN_OBJECT_SCALE,
  type CameraHeightLevel,
} from '../store/types';
import { useIsSideRailLayout } from './useIsSideRailLayout';

const TWO_PI = Math.PI * 2;
const MIN_SCALE = MIN_OBJECT_SCALE;
const MAX_SCALE = MAX_OBJECT_SCALE;

export function SelectionBar() {
  const isSideRail = useIsSideRailLayout();
  const selectedId = useDioramaStore((s) => s.selectedObjectId);
  const placedObjects = useDioramaStore((s) => s.placedObjects);
  const pushHistorySnapshot = useDioramaStore((s) => s.pushHistorySnapshot);
  const updatePlacedObject = useDioramaStore((s) => s.updatePlacedObject);
  const duplicateSelectedObject = useDioramaStore((s) => s.duplicateSelectedObject);
  const deleteSelectedObject = useDioramaStore((s) => s.deleteSelectedObject);
  const setSelectedObjectId = useDioramaStore((s) => s.setSelectedObjectId);

  const sliderHistoryRecordedRef = useRef(false);
  const isCameraSelected = useDioramaStore((s) => s.isCameraSelected);
  const hasCamera = useDioramaStore((s) => s.camera !== null);

  if (isCameraSelected && hasCamera) return <CameraSelectionBar isSideRail={isSideRail} />;
  if (!selectedId) return null;
  const obj = placedObjects.find((o) => o.id === selectedId);
  if (!obj) return null;
  const def = getCatalogItem(obj.catalogId);

  const normalizedRad = ((obj.rotation % TWO_PI) + TWO_PI) % TWO_PI;
  const rotationDeg = Math.round((normalizedRad * 180) / Math.PI) % 360;
  const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, obj.scale));

  const recordOncePerDrag = () => {
    if (!sliderHistoryRecordedRef.current) {
      pushHistorySnapshot();
      sliderHistoryRecordedRef.current = true;
    }
  };

  const endSliderDrag = () => {
    sliderHistoryRecordedRef.current = false;
  };

  const handleRotationChange = (deg: number) => {
    recordOncePerDrag();
    updatePlacedObject(obj.id, { rotation: (deg * Math.PI) / 180 }, false);
  };

  const handleScaleChange = (scale: number) => {
    recordOncePerDrag();
    const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
    updatePlacedObject(obj.id, { scale: next }, false);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3 ${
        isSideRail ? 'bottom-0 safe-bottom' : 'top-[68px]'
      }`}
    >
      <div className="storybook-surface drawer-enter-up pointer-events-auto flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl px-3.5 py-2">
        <span className="font-display text-[15px] font-bold text-[#233832]">
          {def?.name ?? 'Item'}
        </span>

        <span
          className="hidden h-6 border-l-2 border-dashed border-[#DFCCA8] sm:inline-block"
          aria-hidden="true"
        />

        {/* Rotate & Size Sliders */}
        <div className="flex items-center gap-3.5">
          <label className="flex w-[124px] sm:w-[138px] flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex items-center justify-between">
              <span>Rotate</span>
              <span className="tabular-nums text-[#233832]">{rotationDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={rotationDeg}
              aria-label="Rotate item"
              onPointerDown={endSliderDrag}
              onPointerUp={endSliderDrag}
              onPointerCancel={endSliderDrag}
              onBlur={endSliderDrag}
              onChange={(e) => handleRotationChange(parseFloat(e.target.value))}
              className="storybook-slider amber w-full"
            />
          </label>

          <label className="flex w-[124px] sm:w-[138px] flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex items-center justify-between">
              <span>Size</span>
              <span className="tabular-nums text-[#233832]">{Math.round(clampedScale * 100)}%</span>
            </div>
            <input
              type="range"
              min={MIN_SCALE}
              max={MAX_SCALE}
              step={0.05}
              value={clampedScale}
              aria-label="Resize item"
              onPointerDown={endSliderDrag}
              onPointerUp={endSliderDrag}
              onPointerCancel={endSliderDrag}
              onBlur={endSliderDrag}
              onChange={(e) => handleScaleChange(parseFloat(e.target.value))}
              className="storybook-slider w-full"
            />
          </label>
        </div>

        <span
          className="hidden h-6 border-l-2 border-dashed border-[#DFCCA8] sm:inline-block"
          aria-hidden="true"
        />

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={duplicateSelectedObject}
            aria-label="Copy item"
            title="Duplicate"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C6E3CC] bg-[#E5F4E8] text-[#356C41] transition hover:bg-[#D4ECD9] active:scale-95"
          >
            <Copy className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={deleteSelectedObject}
            aria-label="Remove item"
            title="Remove"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F2C7BF] bg-[#FCEAE6] text-[#C44C3B] transition hover:bg-[#F7D7D0] active:scale-95"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSelectedObjectId(null)}
            aria-label="Done editing item"
            className="storybook-btn storybook-btn-meadow flex h-9 items-center justify-center gap-1 rounded-xl px-3 text-xs font-extrabold"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}

const HEIGHT_OPTIONS: { level: CameraHeightLevel; label: string }[] = [
  { level: 'low', label: 'Low' },
  { level: 'mid', label: 'Mid' },
  { level: 'high', label: 'High' },
];

function nearestHeightLevel(height: number): CameraHeightLevel {
  let best: CameraHeightLevel = 'mid';
  let bestDiff = Infinity;
  for (const { level } of HEIGHT_OPTIONS) {
    const diff = Math.abs(CAMERA_HEIGHTS[level] - height);
    if (diff < bestDiff) {
      best = level;
      bestDiff = diff;
    }
  }
  return best;
}

/** Selection bar for the placed camera: look through it, pick a height, or remove it */
function CameraSelectionBar({ isSideRail }: { isSideRail: boolean }) {
  const height = useDioramaStore((s) => s.camera?.height ?? CAMERA_HEIGHTS.mid);
  const updateCamera = useDioramaStore((s) => s.updateCamera);
  const removeCamera = useDioramaStore((s) => s.removeCamera);
  const enterCameraView = useDioramaStore((s) => s.enterCameraView);
  const setCameraSelected = useDioramaStore((s) => s.setCameraSelected);
  const activeLevel = nearestHeightLevel(height);

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3 ${
        isSideRail ? 'bottom-0 safe-bottom' : 'top-[68px]'
      }`}
    >
      <div className="storybook-surface drawer-enter-up pointer-events-auto flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl px-3.5 py-2">
        <span className="font-display text-[15px] font-bold text-[#233832]">Camera</span>

        <button
          type="button"
          onClick={enterCameraView}
          aria-label="Look through the camera"
          className="storybook-btn storybook-btn-meadow flex h-12 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-extrabold"
        >
          <Eye className="h-5 w-5" />
          <span>Look</span>
        </button>

        <span
          className="hidden h-6 border-l-2 border-dashed border-[#DFCCA8] sm:inline-block"
          aria-hidden="true"
        />

        <div className="flex items-center gap-1" role="radiogroup" aria-label="Camera height">
          {HEIGHT_OPTIONS.map(({ level, label }) => (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={activeLevel === level}
              onClick={() => {
                if (activeLevel !== level) updateCamera({ height: CAMERA_HEIGHTS[level] }, true);
              }}
              className={`flex h-12 min-w-12 items-center justify-center rounded-xl px-3 text-sm font-extrabold transition active:scale-95 ${
                activeLevel === level
                  ? 'border-2 border-[#2A594B] bg-[#3D7A68] text-[#FFFDF8]'
                  : 'border border-[#E4D3B3] bg-[#FFFDF7] text-[#233832] hover:bg-[#F7EDD7]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <span
          className="hidden h-6 border-l-2 border-dashed border-[#DFCCA8] sm:inline-block"
          aria-hidden="true"
        />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={removeCamera}
            aria-label="Remove camera"
            title="Remove"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F2C7BF] bg-[#FCEAE6] text-[#C44C3B] transition hover:bg-[#F7D7D0] active:scale-95"
          >
            <Trash2 className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setCameraSelected(false)}
            aria-label="Done editing camera"
            className="storybook-btn storybook-btn-meadow flex h-12 items-center justify-center gap-1 rounded-xl px-3 text-sm font-extrabold"
          >
            <Check className="h-4 w-4" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
