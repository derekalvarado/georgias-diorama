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
import { useIsSideRailLayout } from './useIsSideRailLayout';

export function SelectionBar() {
  const isSideRail = useIsSideRailLayout();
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
    <div
      className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3 ${
        isSideRail ? 'bottom-0 safe-bottom' : 'top-[68px]'
      }`}
    >
      <div className="parchment-surface drawer-enter-up pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5">
        <span className="px-1.5 font-display text-sm font-semibold text-[#2B3A2E]">
          {def?.name ?? 'Item'}
        </span>

        <span className="mx-0.5 h-5 w-px bg-[#DFD3BF]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => rotateBy(-Math.PI / 6)}
          aria-label="Rotate left"
          title="Rotate left"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE8DA]/90 text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => rotateBy(Math.PI / 6)}
          aria-label="Rotate right"
          title="Rotate right"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE8DA]/90 text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <RotateCw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => scaleBy(0.86)}
          aria-label="Make smaller"
          title="Smaller"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE8DA]/90 text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <Minimize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => scaleBy(1.16)}
          aria-label="Make bigger"
          title="Bigger"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE8DA]/90 text-[#2B3A2E] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={duplicateSelectedObject}
          aria-label="Copy item"
          title="Duplicate"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5F2E8] text-[#3B774D] transition hover:bg-[#D5EAD9] active:scale-95"
        >
          <Copy className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={deleteSelectedObject}
          aria-label="Remove item"
          title="Remove"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7E5E5] text-[#C9565B] transition hover:bg-[#F0D1D1] active:scale-95"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setSelectedObjectId(null)}
          aria-label="Done editing item"
          className="ml-0.5 flex h-9 items-center justify-center gap-1 rounded-xl bg-[#4A8B5C] px-2.5 text-xs font-bold text-white transition hover:bg-[#3F7B50] active:scale-95"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
}
