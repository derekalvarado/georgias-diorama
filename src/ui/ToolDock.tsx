import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  Droplets,
  Equal,
  Flower2,
  Lamp,
  Leaf,
  Mountain,
  MousePointer2,
  Paintbrush,
  PawPrint,
  Snowflake,
  Sparkles,
  Sun,
  Trees,
  Waves,
  Wind,
} from 'lucide-react';
import { getBiome, getPaintLayer, getPaintLayersForGroup, SCENE_GROUPS } from '../biomes/biomeRegistry';
import type { SceneGroupId } from '../biomes/types';
import { getCatalogItemsForGroup } from '../catalog/catalogRegistry';
import { renderCatalogThumbnail } from '../catalog/thumbnailRenderer';
import { useDioramaStore } from '../store/useDioramaStore';
import type { CatalogCategory, SculptBrush, ToolMode } from '../store/types';
import { useIsSideRailLayout } from './useIsSideRailLayout';

const MODE_BUTTONS: Array<{ id: ToolMode; label: string; icon: typeof MousePointer2 }> = [
  { id: 'view', label: 'Move', icon: MousePointer2 },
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
  { id: 'stream', label: 'Carve Stream', icon: Droplets, accent: '#42A4BA', spanFull: true },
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

const GROUP_ICONS: Record<SceneGroupId, typeof Leaf> = {
  forest: Leaf,
  winter: Snowflake,
};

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

  const paintGroup = useDioramaStore((s) => s.paintGroup);
  const setPaintGroup = useDioramaStore((s) => s.setPaintGroup);
  const buildGroup = useDioramaStore((s) => s.buildGroup);
  const setBuildGroup = useDioramaStore((s) => s.setBuildGroup);
  const buildCategory = useDioramaStore((s) => s.buildCategory);
  const setBuildCategory = useDioramaStore((s) => s.setBuildCategory);
  const activeCatalogId = useDioramaStore((s) => s.activeCatalogId);
  const setActiveCatalogId = useDioramaStore((s) => s.setActiveCatalogId);

  const lighting = useDioramaStore((s) => s.lighting);
  const setLighting = useDioramaStore((s) => s.setLighting);

  const isSnowy = getBiome(biomeId).particleStyle === 'snowflakes';
  const categoryItems = useMemo(
    () => getCatalogItemsForGroup(buildGroup, buildCategory),
    [buildGroup, buildCategory]
  );
  const groupPaintLayers = useMemo(() => getPaintLayersForGroup(paintGroup), [paintGroup]);

  // Lazily render crisp 3D miniature thumbnails for visible catalog items
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (toolMode !== 'build') return;
    let cancelled = false;
    const missing = categoryItems.map((i) => i.id).filter((id) => !thumbs[id]);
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
  }, [toolMode, categoryItems, thumbs]);

  const activePaintLayer = getPaintLayer(paintChannel);
  const activeCategoryDef =
    BUILD_CATEGORIES.find((c) => c.id === buildCategory) ?? BUILD_CATEGORIES[0];

  const handleModeTap = (mode: ToolMode) => {
    if (mode === toolMode && mode !== 'view') {
      toggleToolDrawer();
    } else {
      setToolMode(mode);
    }
  };

  const getModeStyle = (id: ToolMode): { bg: string; lip: string } => {
    if (id === 'view') return { bg: '#3D7A68', lip: '#2A594B' };
    if (id === 'build') return { bg: '#E86A58', lip: '#C44C3B' };
    if (id === 'light') return { bg: '#E9A92A', lip: '#C28515' };
    if (id === 'paint') return { bg: '#233832', lip: '#14241F' };
    if (id === 'sculpt' && sculptBrush === 'stream') return { bg: '#42A4BA', lip: '#2C7C8E' };
    return { bg: '#4D8F5B', lip: '#356C41' };
  };

  // Compact shared size segmented control
  const renderSizeSelector = () => (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-extrabold text-[#5B6F66]">Size</span>
      <div className="flex items-center gap-1 rounded-xl bg-[#F4E8CE] p-0.5">
        {BRUSH_SIZES.map((sz) => {
          const active = Math.abs(brushSize - sz.value) < 0.15;
          return (
            <button
              key={sz.label}
              type="button"
              onClick={() => setBrushSize(sz.value)}
              className={`flex h-7 w-8 items-center justify-center rounded-lg text-[11px] font-extrabold transition ${
                active
                  ? 'bg-[#4D8F5B] text-[#FFFDF8] shadow-[0_2px_0_#356C41]'
                  : 'text-[#354B43] hover:bg-[#EADBB9]'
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
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="font-display text-[15px] font-bold text-[#233832]">{title}</span>
          {subtitle && (
            <span className="truncate text-[11px] font-extrabold text-[#5B6F66]">{subtitle}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setToolDrawerOpen(false)}
          aria-label="Hide tool panel"
          title="Hide panel"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E4D3B3] bg-[#F4E8CE] text-[#354B43] transition hover:bg-[#EADBB9] active:scale-95"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    );
  };

  // Forest leaf / snowflake sub-tabs shared by the Paint and Build pickers (48px touch targets)
  const renderGroupTabs = (
    active: SceneGroupId,
    onPick: (g: SceneGroupId) => void,
    accent: { bg: string; lip: string }
  ) => (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4E8CE]/95 p-1" role="tablist" aria-label="Scene group">
      {SCENE_GROUPS.map((g) => {
        const Icon = GROUP_ICONS[g.id];
        const on = active === g.id;
        return (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={g.label}
            title={g.label}
            onClick={() => onPick(g.id)}
            className={`flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition active:scale-95 ${
              on ? 'text-[#FFFDF8]' : 'text-[#354B43] hover:bg-[#EADBB9]'
            }`}
            style={on ? { backgroundColor: accent.bg, boxShadow: `0 2px 0 ${accent.lip}` } : undefined}
          >
            <Icon className="h-5 w-5" />
            <span>{g.label}</span>
          </button>
        );
      })}
    </div>
  );

  // Compact contextual drawer contents
  const renderDrawer = () => {
    if (toolMode === 'view' || !isToolDrawerOpen) return null;

    const animClass = isSideRail ? 'drawer-enter-side' : 'drawer-enter-up';

    if (toolMode === 'sculpt') {
      return (
        <div
          className={`storybook-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[206px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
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
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition active:translate-y-[1px] ${
                    isSideRail && b.spanFull ? 'col-span-2' : ''
                  } ${
                    active
                      ? 'text-[#FFFDF8]'
                      : 'bg-[#F4E8CE]/90 text-[#354B43] hover:bg-[#EADBB9]'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: b.accent ?? '#4D8F5B',
                          boxShadow: `0 2px 0 ${b.accent ? '#2C7C8E' : '#356C41'}`,
                        }
                      : undefined
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{!isSideRail && b.id === 'stream' ? 'Stream' : b.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className={`border-t-2 border-dashed border-[#DFCCA8] pt-2 ${
              isSideRail
                ? 'flex flex-col gap-2'
                : 'flex flex-wrap items-center justify-center gap-3'
            }`}
          >
            {renderSizeSelector()}

            <label
              className={`flex flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66] ${
                isSideRail ? 'w-full' : 'min-w-[140px] max-w-[190px] flex-1'
              }`}
            >
              <div className="flex justify-between">
                <span>Power</span>
                <span className="text-[#233832]">{Math.round(brushStrength * 100)}%</span>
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
          className={`storybook-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[198px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
              : 'w-fit max-w-[calc(100vw-24px)]'
          }`}
        >
          {renderDrawerHeader('Paint')}

          {renderGroupTabs(paintGroup, setPaintGroup, { bg: '#233832', lip: '#13221D' })}

          <div
            className={
              isSideRail
                ? 'flex flex-col gap-1.5'
                : 'grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:justify-center'
            }
          >
            {groupPaintLayers.map((layer) => {
              const ch = layer.channel;
              const active = paintChannel === ch;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setPaintChannel(ch)}
                  className={`flex min-h-[38px] items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition active:translate-y-[1px] ${
                    active
                      ? 'bg-[#233832] text-[#FFFDF8] shadow-[0_2px_0_#13221D]'
                      : 'bg-[#F4E8CE]/90 text-[#354B43] hover:bg-[#EADBB9]'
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

          <div className="border-t-2 border-dashed border-[#DFCCA8] pt-2">{renderSizeSelector()}</div>
        </div>
      );
    }

    if (toolMode === 'build') {
      return (
        <div
          className={`storybook-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
            isSideRail
              ? 'w-[240px] max-h-[calc(100vh-120px)]'
              : 'w-fit max-w-[calc(100vw-24px)]'
          }`}
        >
          {renderDrawerHeader('Build', activeCategoryDef.label)}

          {/* Category Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F4E8CE]/95 p-1">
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
                      ? 'bg-[#E86A58] text-[#FFFDF8] shadow-[0_2px_0_#C44C3B]'
                      : 'text-[#354B43] hover:bg-[#EADBB9]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>

          {/* Forest / Snow sub-tabs */}
          {renderGroupTabs(buildGroup, setBuildGroup, { bg: '#E86A58', lip: '#C44C3B' })}

          {/* Compact 3D Miniature Sticker Grid (side rail) or Tight Horizontal Strip (portrait) */}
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
                      ? 'border-[#E86A58] bg-[#FEF0EC] shadow-[0_2px_0_rgba(196,76,59,0.28)]'
                      : 'border-[#E6D7BA] bg-[#FFFDF7] hover:bg-[#F9F0DD]'
                  }`}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#FFF8E7]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.name}
                        className="h-11 w-11 object-contain drop-shadow-xs"
                      />
                    ) : (
                      <Trees className="h-5 w-5 text-[#7CA083]" />
                    )}
                  </div>
                  <span className="w-full truncate text-center text-[10.5px] font-extrabold text-[#233832]">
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
        className={`storybook-surface pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5 ${animClass} ${
          isSideRail
            ? 'w-[228px] max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar'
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
                className={`h-8 rounded-lg px-2 text-xs font-extrabold transition active:translate-y-[1px] ${
                  active
                    ? 'bg-[#F5C13B] text-[#352911] shadow-[0_2px_0_#C28A14]'
                    : 'bg-[#F4E8CE]/90 text-[#354B43] hover:bg-[#EADBB9]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Sliders */}
        <div className="flex flex-col gap-2 pt-0.5">
          <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex justify-between">
              <span>Time</span>
              <span className="text-[#233832]">{Math.floor(lighting.timeOfDay)}:00</span>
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

          <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex justify-between">
              <span>Sun angle</span>
              <span className="text-[#233832]">{Math.round(lighting.sunAzimuth)}°</span>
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

        {/* Magic Atmosphere Sliders */}
        <div className="flex flex-col gap-2 border-t-2 border-dashed border-[#DFCCA8] pt-2">
          <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1">
                {isSnowy ? (
                  <Snowflake className="h-3.5 w-3.5 shrink-0 text-[#3F89AB]" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C98614]" />
                )}
                <span>{isSnowy ? 'Snowfall' : 'Fireflies'}</span>
              </span>
              <span className="text-[#233832]">
                {lighting.sparkles <= 0 ? 'Off' : `${Math.round(lighting.sparkles * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={lighting.sparkles}
              onChange={(e) => setLighting({ sparkles: parseFloat(e.target.value) })}
              className={`storybook-slider ${isSnowy ? 'teal' : 'amber'} w-full`}
              style={{
                background: isSnowy
                  ? 'linear-gradient(90deg, #E8E1D3 0%, #B4DDF0 55%, #5EAAD0 100%)'
                  : 'linear-gradient(90deg, #E8E1D3 0%, #F7DA84 55%, #ECA628 100%)',
              }}
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#5B6F66]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Wind className="h-3.5 w-3.5 shrink-0 text-[#32889B]" />
                <span>Breeze</span>
              </span>
              <span className="text-[#233832]">
                {lighting.breeze <= 0 ? 'Calm' : `${Math.round(lighting.breeze * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={lighting.breeze}
              onChange={(e) => setLighting({ breeze: parseFloat(e.target.value) })}
              className="storybook-slider teal w-full"
              style={{
                background: 'linear-gradient(90deg, #E8E1D3 0%, #A9DCE5 55%, #46A4B8 100%)',
              }}
            />
          </label>
        </div>
      </div>
    );
  };

  if (isSideRail) {
    return (
      <div className="pointer-events-none fixed left-0 top-1/2 z-20 flex -translate-y-1/2 items-center gap-2 safe-left">
        {/* Vertical Storybook Tool Rail */}
        <nav
          aria-label="Diorama tools"
          className="storybook-surface pointer-events-auto flex flex-col items-center gap-1 rounded-2xl p-1.5"
        >
          {MODE_BUTTONS.map((m) => {
            const Icon = m.icon;
            const active = toolMode === m.id;
            const modeStyle = getModeStyle(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeTap(m.id)}
                aria-pressed={active}
                aria-expanded={m.id !== 'view' ? active && isToolDrawerOpen : undefined}
                title={active && m.id !== 'view' ? `${m.label} (tap to hide/show)` : m.label}
                className={`relative flex h-[48px] w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-extrabold leading-none transition active:translate-y-[1px] ${
                  active ? 'text-[#FFFDF8]' : 'text-[#354B43] hover:bg-[#F3E6CC]'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: modeStyle.bg,
                        boxShadow: `0 2.5px 0 ${modeStyle.lip}`,
                      }
                    : undefined
                }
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

        {/* Contextual Side Drawer */}
        {renderDrawer()}
      </div>
    );
  }

  // Portrait / Narrow Bottom Layout
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 safe-bottom safe-x">
      {renderDrawer()}

      <nav
        aria-label="Diorama tools"
        className="storybook-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1"
      >
        {MODE_BUTTONS.map((m) => {
          const Icon = m.icon;
          const active = toolMode === m.id;
          const modeStyle = getModeStyle(m.id);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeTap(m.id)}
              aria-pressed={active}
              aria-expanded={m.id !== 'view' ? active && isToolDrawerOpen : undefined}
              className={`relative flex h-12 min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 text-[11px] font-extrabold leading-none transition active:translate-y-[1px] ${
                active ? 'text-[#FFFDF8]' : 'text-[#354B43] hover:bg-[#F3E6CC]'
              }`}
              style={
                active
                  ? {
                      backgroundColor: modeStyle.bg,
                      boxShadow: `0 2.5px 0 ${modeStyle.lip}`,
                    }
                  : undefined
              }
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
