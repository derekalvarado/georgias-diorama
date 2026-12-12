import {
  Check,
  Copy,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { getCatalogItem } from '../catalog/catalogRegistry';
import { useDioramaStore } from '../store/useDioramaStore';

export function SelectionBar() {
  const selectedId = useDioramaStore((s) => s.selectedObjectId);
  const placedObjects = useDioramaStore((s) => s.placedObjects);
  const updatePlacedObject = useDioramaStore((s) => s.updatePlacedObject);
  const duplicateSelectedObject = useDioramaStore((s) => s.duplicateSelectedObject);
  const deleteSelectedObject = useDioramaStore((s) => s.deleteSelectedObject);
  const setSelectedObjectId = useDioramaStore((s) => s.setSelectedObjectId);

  if (!selectedId) return null;
  const obj = placedObjects.find((o) => o.id === selectedId);
  if (!obj) return null;
  const def = getCatalogItem(obj.catalogId);

  const rotateBy = (delta: number) => {
    updatePlacedObject(obj.id, { rotation: obj.rotation + delta }, true);
  };

  const scaleBy = (factor: number) => {
    const next = Math.max(0.55, Math.min(2.1, obj.scale * factor));
    updatePlacedObject(obj.id, { scale: next }, true);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[74px] z-20 flex justify-center px-3">
      <div className="parchment-surface pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-2">
        <span className="mr-1.5 font-display text-sm font-semibold text-[#2B3A2E]">
          {def?.name ?? 'Item'}
        </span>
        <span className="mr-2 hidden sm:inline text-xs font-semibold text-[#6C7B6E]">
          Drag to move • Twist 2 fingers to turn
        </span>

        <button
          type="button"
          onClick={() => rotateBy(-Math.PI / 6)}
          aria-label="Rotate left"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFE8DA] text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => rotateBy(Math.PI / 6)}
          aria-label="Rotate right"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFE8DA] text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <RotateCw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => scaleBy(0.86)}
          aria-label="Make smaller"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFE8DA] text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <Minimize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => scaleBy(1.16)}
          aria-label="Make bigger"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFE8DA] text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={duplicateSelectedObject}
          aria-label="Copy item"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5F2E8] text-[#3B774D] transition hover:bg-[#D5EAD9] active:scale-95"
        >
          <Copy className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={deleteSelectedObject}
          aria-label="Remove item"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7E5E5] text-[#C9565B] transition hover:bg-[#F0D1D1] active:scale-95"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectedObjectId(null)}
          aria-label="Done editing item"
          className="ml-1 flex h-10 items-center justify-center gap-1 rounded-xl bg-[#4A8B5C] px-3 text-xs font-bold text-white transition hover:bg-[#3F7B50] active:scale-95"
        >
          <Check className="h-4 w-4" />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
}
