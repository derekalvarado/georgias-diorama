import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Droplets,
  Equal,
  Eye,
  Flower2,
  Lamp,
  Mountain,
  Paintbrush,
  PawPrint,
  Sparkles,
  Sun,
  Trees,
  Waves,
  Wind,
} from 'lucide-react';
import { getBiome } from '../biomes/biomeRegistry';
import { getCatalogItem, getCatalogItemsForBiome } from '../catalog/catalogRegistry';
import { renderCatalogThumbnail } from '../catalog/thumbnailRenderer';
import { useDioramaStore } from '../store/useDioramaStore';
import type { CatalogCategory, SculptBrush, ToolMode } from '../store/types';
import { useIsSideRailLayout } from './useIsSideRailLayout';

const MODE_BUTTONS: Array<{ id: ToolMode; label: string; icon: typeof Eye }> = [
  { id: 'view', label: 'View', icon: Eye },
  { id: 'sculpt', label: 'Sculpt', icon: Mountain },
  { id: 'paint', label: 'Paint', icon: Paintbrush },
  { id: 'build', label: 'Build', icon: Trees },
  { id: 'light', label: 'Light', icon: Sun },
];

const SCULPT_BRUSHES: Array<{
  id: SculptBrush;
  label: string;
  icon: typeof ArrowUp;
  accent?: string;
  spanFull?: boolean;
}> = [
  { id: 'raise', label: 'Raise', icon: ArrowUp },
  { id: 'lower', label: 'Lower', icon: ArrowDown },
  { id: 'smooth', label: 'Smooth', icon: Waves },
  { id: 'flatten', label: 'Level', icon: Equal },
  { id: 'stream', label: 'Carve Stream', icon: Droplets, accent: '#3E9EB5', spanFull: true },
];

const BRUSH_SIZES = [
  { label: 'S', value: 0.75 },
  { label: 'M', value: 1.3 },
  { label: 'L', value: 2.05 },
];

const BUILD_CATEGORIES: Array<{ id: CatalogCategory; label: string; icon: typeof Trees }> = [
  { id: 'trees', label: 'Trees', icon: Trees },
  { id: 'bushes', label: 'Bushes', icon: Flower2 },
  { id: 'props', label: 'Props', icon: Lamp },
  { id: 'animals', label: 'Animals', icon: PawPrint },
];

const LIGHT_PRESETS = [
  { label: 'Dawn', hour: 6.1 },
  { label: 'Morning', hour: 9.2 },
  { label: 'Midday', hour: 13.0 },
  { label: 'Golden', hour: 16.4 },
  { label: 'Twilight', hour: 19.3 },
  { label: 'Night', hour: 22.4 },
];

function formatCompactHour(hour: number): string {
  const h24 = Math.floor(((hour % 24) + 24) % 24);
  const mins = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins.toString().padStart(2, '0')} ${suffix}`;
}

export function ToolDock() {
  const isSideRail = useIsSideRailLayout();

  const biomeId = useDioramaStore((s) => s.biomeId);
  const toolMode = useDioramaStore((s) => s.toolMode);
  const isToolDrawerOpen = useDioramaStore((s) => s.isToolDrawerOpen);
  const setToolMode = useDioramaStore((s) => s.setToolMode);
  const setToolDrawerOpen = useDioramaStore((s) => s.setToolDrawerOpen);
  const toggleToolDrawer = useDioramaStore((s) => s.toggleToolDrawer);

  const sculptBrush = useDioramaStore((s) => s.sculptBrush);
  const setSculptBrush = useDioramaStore((s) => s.setSculptBrush);
  const paintChannel = useDioramaStore((s) => s.paintChannel);
  const setPaintChannel = useDioramaStore((s) => s.setPaintChannel);
  const brushSize = useDioramaStore((s) => s.brushSize);
  const setBrushSize = useDioramaStore((s) => s.setBrushSize);
  const brushStrength = useDioramaStore((s) => s.brushStrength);
  const setBrushStrength = useDioramaStore((s) => s.setBrushStrength);

  const buildCategory = useDioramaStore((s) => s.buildCategory);
  const setBuildCategory = useDioramaStore((s) => s.setBuildCategory);
  const activeCatalogId = useDioramaStore((s) => s.activeCatalogId);
  const setActiveCatalogId = useDioramaStore((s) => s.setActiveCatalogId);

  const lighting = useDioramaStore((s) => s.lighting);
  const setLighting = useDioramaStore((s) => s.setLighting);

  const biome = getBiome(biomeId);
  const categoryItems = useMemo(
    () => getCatalogItemsForBiome(biomeId, buildCategory),
    [biomeId, buildCategory]
  );

  // Lazily render crisp 3D miniature thumbnails for visible catalog items (and active item chip)
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (toolMode !== 'build') return;
    let cancelled = false;
    const neededIds = new Set(categoryItems.map((i) => i.id));
    if (activeCatalogId) neededIds.add(activeCatalogId);
    const missing = [...neededIds].filter((id) => !thumbs[id]);
    if (missing.length === 0) return;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const id of missing) {
        next[id] = renderCatalogThumbnail(id);
      }
      setThumbs((prev) => ({ ...prev, ...next }));
    }, 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [toolMode, categoryItems, activeCatalogId, thumbs]);

  const activeSizeLabel =
    BRUSH_SIZES.find((sz) => Math.abs(brushSize - sz.value) < 0.15)?.label ?? 'M';
  const activePaintLayer = biome.paintLayers[paintChannel] ?? biome.paintLayers[0];
  const activeSculptDef =
    SCULPT_BRUSHES.find((b) => b.id === sculptBrush) ?? SCULPT_BRUSHES[0];
  const activeCatalogItem = getCatalogItem(activeCatalogId);
  const activeCategoryDef =
    BUILD_CATEGORIES.find((c) => c.id === buildCategory) ?? BUILD_CATEGORIES[0];

  const handleModeTap = (mode: ToolMode) => {
    if (mode === toolMode && mode !== 'view') {
      toggleToolDrawer();
    } else {
      setToolMode(mode);
    }
  };

  const getModeAccent = (id: ToolMode): string => {
    if (id === 'light') return '#E89B3C';
    if (id === 'paint') return '#2B3A2E';
    if (id === 'sculpt' && sculptBrush === 'stream') return '#3E9EB5';
    return '#4A8B5C';
  };

  // Compact shared size segmented control
  const renderSizeSelector = () => (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold text-[#5D6E5F]">Size</span>
      <div className="flex items-center gap-1 rounded-xl bg-[#EFE8DA] p-0.5">
        {BRUSH_SIZES.map((sz) => {
          const active = Math.abs(brushSize - sz.value) < 0.15;
          return (
            <button
              key={sz.label}
              type="button"
              onClick={() => setBrushSize(sz.value)}
              className={`flex h-7 w-8 items-center justify-center rounded-lg text-[11px] font-extrabold transition ${
                active
                  ? 'bg-[#4A8B5C] text-white shadow-xs'
                  : 'text-[#3B4B3E] hover:bg-[#E5DCC9]'
              }`}
            >
              {sz.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  // Compact header bar for the contextual drawer
  const renderDrawerHeader = (title: string, subtitle?: string) => {
    const CloseIcon = isSideRail ? ChevronLeft : ChevronDown;
    return (
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="font-display text-sm font-semibold text-[#2B3A2E]">{title}</span>
          {subtitle && (
            <span className="truncate text-[11px] font-bold text-[#6A796B]">{subtitle}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setToolDrawerOpen(false)}
          aria-label="Hide tool panel"
          title="Hide panel"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFE8DA]/90 text-[#455648] transition hover:bg-[#E4DAC7] active:scale-95"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    );
  };

  // Compact collapsed chip so Georgia sees what's equipped and can reopen in 1 tap
  const renderCollapsedChip = () => {
    if (toolMode === 'view' || isToolDrawerOpen) return null;
    const ExpandIcon = isSideRail ? ChevronRight : ChevronUp;
    const SculptIcon = activeSculptDef.icon;

    return (
      <button
        type="button"
        onClick={() => setToolDrawerOpen(true)}
        aria-label="Show tool options"
        className={`parchment-surface pointer-events-auto flex h-9 items-center gap-2 rounded-full px-3 text-xs font-extrabold text-[#2B3A2E] transition hover:bg-[#FAF7F0] active:scale-95 ${
          isSideRail ? 'drawer-enter-side' : 'drawer-enter-up'
        }`}
      >
        {toolMode === 'sculpt' && (
          <>
            <SculptIcon
              className="h-3.5 w-3.5"
              style={{ color: activeSculptDef.accent ?? '#4A8B5C' }}
            />
            <span>{activeSculptDef.id === 'stream' ? 'Stream' : activeSculptDef.label}</span>
            <span className="rounded-md bg-[#EFE8DA] px-1.5 py-0.5 text-[10px] text-[#5D6E5F]">
              {activeSizeLabel}
            </span>
          </>
        )}

        {toolMode === 'paint' && (
          <>
            <span
              className="h-3.5 w-3.5 rounded-full border border-white shadow-xs"
              style={{ backgroundColor: activePaintLayer.swatchHex }}
            />
            <span>{activePaintLayer.label}</span>
            <span className="rounded-md bg-[#EFE8DA] px-1.5 py-0.5 text-[10px] text-[#5D6E5F]">
              {activeSizeLabel}
            </span>
          </>
        )}

        {toolMode === 'build' && (
          <>
            {thumbs[activeCatalogId] ? (
              <img
                src={thumbs[activeCatalogId]}
                alt=""
                className="h-5 w-5 object-contain"
              />
            ) : (
              <Trees className="h-3.5 w-3.5 text-[#4A8B5C]" />
            )}
            <span className="max-w-[110px] truncate">{activeCatalogItem?.name ?? 'Item'}</span>
          </>
        )}

        {toolMode === 'light' && (
          <>
            <Sun className="h-3.5 w-3.5 text-[#E89B3C]" />
            <span>{formatCompactHour(lighting.timeOfDay)}</span>
          </>
        )}

        <ExpandIcon className="h-3.5 w-3.5 text-[#6A796B]" />
      </button>
    );
  };

  // Compact contextual drawer contents
  const renderDrawer = () => {
    if (toolMode === 'view' || !isToolDrawerOpen) return null;

    const animClass = isSideRail ? 'drawer-enter-side' : 'drawer-enter-up';

    if (toolMode === 'sculpt') {
      return (
        <div
          className={`parchment-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[202px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
              : 'w-fit max-w-[calc(100vw-24px)]'
          }`}
        >
          {renderDrawerHeader('Sculpt')}

          <div
            className={
              isSideRail
                ? 'grid grid-cols-2 gap-1.5'
                : 'flex flex-wrap items-center justify-center gap-1.5'
            }
          >
            {SCULPT_BRUSHES.map((b) => {
              const Icon = b.icon;
              const active = sculptBrush === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSculptBrush(b.id)}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                    isSideRail && b.spanFull ? 'col-span-2' : ''
                  } ${
                    active
                      ? 'text-white shadow-xs'
                      : 'bg-[#EFE8DA]/90 text-[#3B4B3E] hover:bg-[#E5DCC9]'
                  }`}
                  style={active ? { backgroundColor: b.accent ?? '#4A8B5C' } : undefined}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{!isSideRail && b.id === 'stream' ? 'Stream' : b.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className={`border-t border-[#DFD3BF]/80 pt-2 ${
              isSideRail
                ? 'flex flex-col gap-2'
                : 'flex flex-wrap items-center justify-center gap-3'
            }`}
          >
            {renderSizeSelector()}

            <label
              className={`flex flex-col gap-1 text-[11px] font-bold text-[#5D6E5F] ${
                isSideRail ? 'w-full' : 'min-w-[140px] max-w-[190px] flex-1'
              }`}
            >
              <div className="flex justify-between">
                <span>Power</span>
                <span className="text-[#2B3A2E]">{Math.round(brushStrength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={brushStrength}
                onChange={(e) => setBrushStrength(parseFloat(e.target.value))}
                className={`storybook-slider w-full ${sculptBrush === 'stream' ? 'teal' : ''}`}
              />
            </label>
          </div>
        </div>
      );
    }

    if (toolMode === 'paint') {
      return (
        <div
          className={`parchment-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[194px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
              : 'w-fit max-w-[calc(100vw-24px)]'
          }`}
        >
          {renderDrawerHeader('Paint')}

          <div
            className={
              isSideRail
                ? 'flex flex-col gap-1.5'
                : 'grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:justify-center'
            }
          >
            {biome.paintLayers.map((layer, idx) => {
              const ch = idx as 0 | 1 | 2 | 3;
              const active = paintChannel === ch;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setPaintChannel(ch)}
                  className={`flex min-h-[38px] items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                    active
                      ? 'bg-[#2B3A2E] text-[#FAF7F0] shadow-xs'
                      : 'bg-[#EFE8DA]/90 text-[#3B4B3E] hover:bg-[#E5DCC9]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-white shadow-xs"
                    style={{ backgroundColor: layer.swatchHex }}
                  />
                  <span className="truncate">{layer.label}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#DFD3BF]/80 pt-2">{renderSizeSelector()}</div>
        </div>
      );
    }

    if (toolMode === 'build') {
      return (
        <div
          className={`parchment-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[222px] max-h-[calc(100vh-120px)]'
              : 'w-fit max-w-[calc(100vw-24px)]'
          }`}
        >
          {renderDrawerHeader('Build', activeCategoryDef.label)}

          {/* Category Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#EFE8DA]/90 p-1">
            {BUILD_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = buildCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setBuildCategory(cat.id)}
                  aria-label={cat.label}
                  title={cat.label}
                  className={`flex h-9 items-center justify-center rounded-lg transition active:scale-95 ${
                    active
                      ? 'bg-[#4A8B5C] text-[#FAF7F0] shadow-xs'
                      : 'text-[#455648] hover:bg-[#E5DCC9]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>

          {/* Compact 3D Miniature Grid (side rail) or Tight Horizontal Strip (portrait) */}
          <div
            className={
              isSideRail
                ? 'no-scrollbar grid grid-cols-2 gap-1.5 overflow-y-auto pr-0.5'
                : 'no-scrollbar flex items-stretch gap-1.5 overflow-x-auto pb-0.5'
            }
          >
            {categoryItems.map((item) => {
              const active = activeCatalogId === item.id;
              const thumb = thumbs[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveCatalogId(item.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border-2 p-1.5 transition active:scale-95 ${
                    isSideRail ? 'w-full' : 'w-[84px] shrink-0'
                  } ${
                    active
                      ? 'border-[#4A8B5C] bg-[#E8F4EB] shadow-xs'
                      : 'border-transparent bg-[#F5EFE2]/90 hover:bg-[#ECE4D4]'
                  }`}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/65">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.name}
                        className="h-11 w-11 object-contain drop-shadow-xs"
                      />
                    ) : (
                      <Trees className="h-5 w-5 text-[#8BA08D]" />
                    )}
                  </div>
                  <span className="w-full truncate text-center text-[11px] font-bold text-[#2B3A2E]">
                    {item.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // Light Drawer
    return (
      <div
        className={`parchment-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
          isSideRail
            ? 'w-[226px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
            : 'w-[min(360px,calc(100vw-24px))]'
        }`}
      >
        {renderDrawerHeader('Light', formatCompactHour(lighting.timeOfDay))}

        {/* Quick Time-of-Day Presets */}
        <div className="grid grid-cols-3 gap-1">
          {LIGHT_PRESETS.map((p) => {
            const active = Math.abs(lighting.timeOfDay - p.hour) < 0.7;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => setLighting({ timeOfDay: p.hour })}
                className={`h-8 rounded-lg px-2 text-xs font-bold transition active:scale-95 ${
                  active
                    ? 'bg-[#E89B3C] text-white shadow-xs'
                    : 'bg-[#EFE8DA]/90 text-[#3B4B3E] hover:bg-[#E5DCC9]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Sliders */}
        <div className="flex flex-col gap-2 pt-0.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#5D6E5F]">
            <div className="flex justify-between">
              <span>Time</span>
              <span className="text-[#2B3A2E]">{Math.floor(lighting.timeOfDay)}:00</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={0.1}
              value={lighting.timeOfDay}
              onChange={(e) => setLighting({ timeOfDay: parseFloat(e.target.value) })}
              className="storybook-slider amber w-full"
              style={{
                background:
                  'linear-gradient(90deg, #253059 0%, #EA9A7C 25%, #8CCCEC 50%, #F7C785 72%, #595D8F 84%, #253059 100%)',
              }}
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#5D6E5F]">
            <div className="flex justify-between">
              <span>Sun angle</span>
              <span className="text-[#2B3A2E]">{Math.round(lighting.sunAzimuth)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={lighting.sunAzimuth}
              onChange={(e) => setLighting({ sunAzimuth: parseFloat(e.target.value) })}
              className="storybook-slider amber w-full"
            />
          </label>
        </div>

        {/* Magic Atmosphere Toggles */}
        <div className="grid grid-cols-2 gap-1.5 border-t border-[#DFD3BF]/80 pt-2">
          <button
            type="button"
            onClick={() => setLighting({ sparkles: !lighting.sparkles })}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition active:scale-95 ${
              lighting.sparkles
                ? 'bg-[#F8E7C8] text-[#9A5D12]'
                : 'bg-[#EFE8DA]/90 text-[#5D6E5F]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Fireflies</span>
          </button>

          <button
            type="button"
            onClick={() => setLighting({ breeze: !lighting.breeze })}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition active:scale-95 ${
              lighting.breeze
                ? 'bg-[#E2F2F5] text-[#287285]'
                : 'bg-[#EFE8DA]/90 text-[#5D6E5F]'
            }`}
          >
            <Wind className="h-3.5 w-3.5 shrink-0" />
            <span>Breeze</span>
          </button>
        </div>
      </div>
    );
  };

  if (isSideRail) {
    return (
      <div className="pointer-events-none fixed left-0 top-1/2 z-20 flex -translate-y-1/2 items-center gap-2 safe-left">
        {/* Vertical Studio Tool Rail */}
        <nav
          aria-label="Diorama tools"
          className="parchment-surface pointer-events-auto flex flex-col items-center gap-1 rounded-2xl p-1.5"
        >
          {MODE_BUTTONS.map((m) => {
            const Icon = m.icon;
            const active = toolMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeTap(m.id)}
                aria-pressed={active}
                title={active && m.id !== 'view' ? `${m.label} (tap to hide/show)` : m.label}
                className={`relative flex h-[48px] w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-extrabold leading-none transition active:scale-95 ${
                  active ? 'text-[#FAF7F0] shadow-sm' : 'text-[#3C4E40] hover:bg-[#EFE8DA]'
                }`}
                style={active ? { backgroundColor: getModeAccent(m.id) } : undefined}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span>{m.label}</span>
                {m.id === 'paint' && active && (
                  <span
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white"
                    style={{ backgroundColor: activePaintLayer.swatchHex }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Contextual Side Drawer or Collapsed Chip */}
        {renderDrawer()}
        {renderCollapsedChip()}
      </div>
    );
  }

  // Portrait / Narrow Bottom Layout
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 safe-bottom safe-x">
      {renderDrawer()}
      {renderCollapsedChip()}

      <nav
        aria-label="Diorama tools"
        className="parchment-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1"
      >
        {MODE_BUTTONS.map((m) => {
          const Icon = m.icon;
          const active = toolMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeTap(m.id)}
              aria-pressed={active}
              className={`relative flex h-12 min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 text-[11px] font-extrabold leading-none transition active:scale-95 ${
                active ? 'text-[#FAF7F0] shadow-sm' : 'text-[#3C4E40] hover:bg-[#EFE8DA]'
              }`}
              style={active ? { backgroundColor: getModeAccent(m.id) } : undefined}
            >
              <Icon className="h-4 w-4" />
              <span>{m.label}</span>
              {m.id === 'paint' && active && (
                <span
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white"
                  style={{ backgroundColor: activePaintLayer.swatchHex }}
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
