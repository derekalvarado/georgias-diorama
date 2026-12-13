import { useRef } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../catalog/catalogRegistry';
import { useDioramaStore } from '../store/useDioramaStore';
import { useIsSideRailLayout } from './useIsSideRailLayout';

const TWO_PI = Math.PI * 2;
const MIN_SCALE = 0.55;
const MAX_SCALE = 2.1;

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
