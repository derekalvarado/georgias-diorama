import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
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
import { getCatalogItemsForBiome } from '../catalog/catalogRegistry';
import { renderCatalogThumbnail } from '../catalog/thumbnailRenderer';
import { useDioramaStore } from '../store/useDioramaStore';
import type { CatalogCategory, SculptBrush, ToolMode } from '../store/types';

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
}> = [
  { id: 'raise', label: 'Raise', icon: ArrowUp },
  { id: 'lower', label: 'Lower', icon: ArrowDown },
  { id: 'stream', label: 'Stream', icon: Droplets, accent: '#3E9EB5' },
  { id: 'smooth', label: 'Smooth', icon: Waves },
  { id: 'flatten', label: 'Level', icon: Equal },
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

export function ToolDock() {
  const biomeId = useDioramaStore((s) => s.biomeId);
  const toolMode = useDioramaStore((s) => s.toolMode);
  const setToolMode = useDioramaStore((s) => s.setToolMode);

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

  // Lazily render crisp 3D miniature thumbnails for visible catalog items
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (toolMode !== 'build') return;
    let cancelled = false;
    const missing = categoryItems.filter((item) => !thumbs[item.id]);
    if (missing.length === 0) return;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const item of missing) {
        next[item.id] = renderCatalogThumbnail(item.id);
      }
      setThumbs((prev) => ({ ...prev, ...next }));
    }, 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [toolMode, categoryItems, thumbs]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 safe-bottom safe-x">
      {/* Contextual Tool Tray */}
      {toolMode === 'sculpt' && (
        <div className="parchment-surface pointer-events-auto flex w-full max-w-2xl flex-col gap-3 rounded-3xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SCULPT_BRUSHES.map((b) => {
              const Icon = b.icon;
              const active = sculptBrush === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSculptBrush(b.id)}
                  className={`flex min-h-[46px] items-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-bold transition active:scale-95 ${
                    active
                      ? 'text-white shadow-sm'
                      : 'bg-[#EFE8DA] text-[#3B4B3E] hover:bg-[#E5DCC9]'
                  }`}
                  style={
                    active
                      ? { backgroundColor: b.accent ?? '#4A8B5C' }
                      : undefined
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{b.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 border-t border-[#DFD3BF] pt-2.5">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs font-bold text-[#5D6E5F]">Size</span>
              {BRUSH_SIZES.map((sz) => {
                const active = Math.abs(brushSize - sz.value) < 0.15;
                return (
                  <button
                    key={sz.label}
                    type="button"
                    onClick={() => setBrushSize(sz.value)}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold transition ${
                      active
                        ? 'bg-[#4A8B5C] text-white'
                        : 'bg-[#EFE8DA] text-[#3B4B3E]'
                    }`}
                  >
                    {sz.label}
                  </button>
                );
              })}
            </div>

            <label className="flex min-w-[160px] flex-1 max-w-[220px] items-center gap-2.5 text-xs font-bold text-[#5D6E5F]">
              <span>Power</span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={brushStrength}
                onChange={(e) => setBrushStrength(parseFloat(e.target.value))}
                className={`storybook-slider flex-1 ${sculptBrush === 'stream' ? 'teal' : ''}`}
              />
            </label>
          </div>
        </div>
      )}

      {toolMode === 'paint' && (
        <div className="parchment-surface pointer-events-auto flex w-full max-w-xl flex-col gap-3 rounded-3xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {biome.paintLayers.map((layer, idx) => {
              const ch = idx as 0 | 1 | 2 | 3;
              const active = paintChannel === ch;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setPaintChannel(ch)}
                  className={`flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2 text-sm font-bold transition active:scale-95 ${
                    active
                      ? 'bg-[#2B3A2E] text-[#FAF7F0] shadow-sm'
                      : 'bg-[#EFE8DA] text-[#3B4B3E] hover:bg-[#E5DCC9]'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full border-2 border-white shadow-sm"
                    style={{ backgroundColor: layer.swatchHex }}
                  />
                  <span>{layer.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-2 border-t border-[#DFD3BF] pt-2.5">
            <span className="mr-1 text-xs font-bold text-[#5D6E5F]">Brush size</span>
            {BRUSH_SIZES.map((sz) => {
              const active = Math.abs(brushSize - sz.value) < 0.15;
              return (
                <button
                  key={sz.label}
                  type="button"
                  onClick={() => setBrushSize(sz.value)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold transition ${
                    active
                      ? 'bg-[#4A8B5C] text-white'
                      : 'bg-[#EFE8DA] text-[#3B4B3E]'
                  }`}
                >
                  {sz.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {toolMode === 'build' && (
        <div className="parchment-surface pointer-events-auto flex w-full max-w-3xl flex-col gap-2.5 rounded-3xl px-3.5 py-3">
          {/* Category Tabs */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {BUILD_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = buildCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setBuildCategory(cat.id)}
                    className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold transition ${
                      active
                        ? 'bg-[#4A8B5C] text-[#FAF7F0] shadow-sm'
                        : 'bg-[#EFE8DA] text-[#455648] hover:bg-[#E5DCC9]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline text-xs font-semibold text-[#6A796B]">
              Tap ground to place
            </span>
          </div>

          {/* Scrollable 3D Miniature Catalog Strip */}
          <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-1 pt-0.5">
            {categoryItems.map((item) => {
              const active = activeCatalogId === item.id;
              const thumb = thumbs[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveCatalogId(item.id)}
                  className={`flex w-[110px] shrink-0 flex-col items-center gap-1 rounded-2xl border-2 p-2 transition active:scale-95 ${
                    active
                      ? 'border-[#4A8B5C] bg-[#E8F4EB] shadow-sm'
                      : 'border-transparent bg-[#F5EFE2] hover:bg-[#ECE4D4]'
                  }`}
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/60">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.name}
                        className="h-16 w-16 object-contain drop-shadow-sm"
                      />
                    ) : (
                      <Trees className="h-6 w-6 text-[#8BA08D]" />
                    )}
                  </div>
                  <span className="w-full truncate text-center text-xs font-bold text-[#2B3A2E]">
                    {item.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {toolMode === 'light' && (
        <div className="parchment-surface pointer-events-auto flex w-full max-w-2xl flex-col gap-3 rounded-3xl px-4 py-3.5">
          {/* Quick Time-of-Day Presets */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {LIGHT_PRESETS.map((p) => {
              const active = Math.abs(lighting.timeOfDay - p.hour) < 0.7;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setLighting({ timeOfDay: p.hour })}
                  className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-sm font-bold transition active:scale-95 ${
                    active
                      ? 'bg-[#E89B3C] text-white shadow-sm'
                      : 'bg-[#EFE8DA] text-[#3B4B3E] hover:bg-[#E5DCC9]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-[#5D6E5F]">
              <div className="flex justify-between">
                <span>Time of day</span>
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

            <label className="flex flex-col gap-1.5 text-xs font-bold text-[#5D6E5F]">
              <div className="flex justify-between">
                <span>Sun direction</span>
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
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#DFD3BF] pt-2.5">
            <button
              type="button"
              onClick={() => setLighting({ sparkles: !lighting.sparkles })}
              className={`flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                lighting.sparkles
                  ? 'bg-[#F8E7C8] text-[#9A5D12]'
                  : 'bg-[#EFE8DA] text-[#5D6E5F]'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>Sparkles &amp; fireflies</span>
            </button>

            <button
              type="button"
              onClick={() => setLighting({ breeze: !lighting.breeze })}
              className={`flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                lighting.breeze
                  ? 'bg-[#E2F2F5] text-[#287285]'
                  : 'bg-[#EFE8DA] text-[#5D6E5F]'
              }`}
            >
              <Wind className="h-4 w-4" />
              <span>Gentle breeze</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Mode Dock */}
      <nav
        aria-label="Diorama tools"
        className="parchment-surface pointer-events-auto flex items-center gap-1.5 rounded-3xl p-1.5"
      >
        {MODE_BUTTONS.map((m) => {
          const Icon = m.icon;
          const active = toolMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setToolMode(m.id)}
              className={`flex min-h-[52px] min-w-[64px] sm:min-w-[84px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-2xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition active:scale-95 ${
                active
                  ? 'bg-[#4A8B5C] text-[#FAF7F0] shadow-md'
                  : 'text-[#3C4E40] hover:bg-[#EFE8DA]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
