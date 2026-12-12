import { useState } from 'react';
import {
  Check,
  Copy,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import { getBiome, listBiomes } from '../biomes/biomeRegistry';
import { useDioramaStore } from '../store/useDioramaStore';
import type { SavedDioramaSummary } from '../store/types';

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function StartScreen() {
  const savedWorlds = useDioramaStore((s) => s.savedWorlds);
  const worldsLoaded = useDioramaStore((s) => s.worldsLoaded);
  const startNewWorld = useDioramaStore((s) => s.startNewWorld);
  const openSavedWorld = useDioramaStore((s) => s.openSavedWorld);
  const renameWorldInGallery = useDioramaStore((s) => s.renameWorldInGallery);
  const duplicateWorldInGallery = useDioramaStore((s) => s.duplicateWorldInGallery);
  const deleteWorldInGallery = useDioramaStore((s) => s.deleteWorldInGallery);

  const biomes = listBiomes();
  const [selectedBiomeId, setSelectedBiomeId] = useState(biomes[0]?.id ?? 'woodland');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const baseUrl = import.meta.env.BASE_URL;
  const latestWorld: SavedDioramaSummary | undefined = savedWorlds[0];
  const activeBiome = getBiome(selectedBiomeId);

  const beginRename = (world: SavedDioramaSummary) => {
    setEditingId(world.id);
    setEditingName(world.name);
    setConfirmDeleteId(null);
  };

  const commitRename = async () => {
    if (!editingId) return;
    await renameWorldInGallery(editingId, editingName);
    setEditingId(null);
  };

  return (
    <div
      className="relative h-full w-full overflow-y-auto safe-top safe-bottom safe-x"
      style={{
        background:
          'radial-gradient(circle at 18% 12%, #FCEAD0 0%, rgba(252, 234, 208, 0) 48%), radial-gradient(circle at 85% 18%, #D4EAF1 0%, rgba(212, 234, 241, 0) 52%), linear-gradient(180deg, #F5EFE2 0%, #E7EEE6 100%)',
      }}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-7 py-5 pb-12">
        {/* Storybook Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            <img
              src={`${baseUrl}icons/icon-192.png`}
              alt="Georgia's Diorama miniature emblem"
              className="h-16 w-16 rounded-2xl border-2 border-[#C9B79C] shadow-md object-cover"
            />
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#2B3A2E]">
                Georgia&apos;s Diorama
              </h1>
              <p className="mt-0.5 text-sm sm:text-base font-medium text-[#5D6E5F]">
                Sculpt hills, carve sparkling streams, and bring little worlds to life
              </p>
            </div>
          </div>

          {latestWorld && (
            <button
              type="button"
              onClick={() => openSavedWorld(latestWorld.id)}
              className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[#4A8B5C] px-5 py-3 text-base font-bold text-[#FAF7F0] shadow-md transition active:scale-[0.98] hover:bg-[#3F7B50]"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>Continue &ldquo;{latestWorld.name}&rdquo;</span>
            </button>
          )}
        </header>

        {/* Create New Diorama Section */}
        <section className="parchment-surface rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#2B3A2E]">
                Start a new diorama
              </h2>
              <p className="text-sm text-[#5D6E5F]">{activeBiome.tagline}</p>
            </div>

            {/* Extensible Biome Picker — grows automatically as future biomes (like Winter) are added */}
            <div className="flex flex-wrap items-center gap-2">
              {biomes.map((b) => {
                const active = b.id === selectedBiomeId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBiomeId(b.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
                      active
                        ? 'bg-[#4A8B5C] text-[#FAF7F0] shadow-sm'
                        : 'bg-[#EFE9DC] text-[#4E5E50] hover:bg-[#E6DEC9]'
                    }`}
                  >
                    <Trees className="h-4 w-4" />
                    <span>{b.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Showcase Preset Card */}
            <button
              type="button"
              onClick={() => startNewWorld('enchanted_brook', selectedBiomeId)}
              className="group flex items-center gap-4 rounded-2xl border-2 border-[#D7C9B0] bg-[#FCF9F2] p-4 text-left shadow-sm transition hover:border-[#4A8B5C] hover:shadow-md active:scale-[0.99]"
            >
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#D7C9B0] bg-[#E8F1EB]">
                <img
                  src={`${baseUrl}icons/icon-512.png`}
                  alt="Enchanted Brook starter scene"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F2E8] px-2.5 py-0.5 text-xs font-bold text-[#3C764D]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ready to customize</span>
                </div>
                <h3 className="mt-1.5 font-display text-lg font-semibold text-[#2B3A2E]">
                  Enchanted Brook
                </h3>
                <p className="mt-0.5 text-sm text-[#5D6E5F]">
                  Starts with a winding stream, lantern bridge, mossy hills, and woodland animals.
                </p>
              </div>
            </button>

            {/* Blank Square Card */}
            <button
              type="button"
              onClick={() => startNewWorld('blank', selectedBiomeId)}
              className="group flex items-center gap-4 rounded-2xl border-2 border-[#D7C9B0] bg-[#FCF9F2] p-4 text-left shadow-sm transition hover:border-[#3E9EB5] hover:shadow-md active:scale-[0.99]"
            >
              <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-[#B7A689] bg-gradient-to-br from-[#EAF3E5] to-[#DFEEE9] text-[#4A8B5C] transition group-hover:from-[#DFF0DC] group-hover:to-[#D0EAEB]">
                <Plus className="h-9 w-9 stroke-[2.4]" />
                <span className="mt-1 text-xs font-bold">Blank</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E4F3F6] px-2.5 py-0.5 text-xs font-bold text-[#2F7D91]">
                  <span>From scratch</span>
                </div>
                <h3 className="mt-1.5 font-display text-lg font-semibold text-[#2B3A2E]">
                  Fresh Meadow Square
                </h3>
                <p className="mt-0.5 text-sm text-[#5D6E5F]">
                  An open mossy square waiting for your own hills, rivers, trails, and creatures.
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Saved Dioramas Gallery */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-xl font-semibold text-[#2B3A2E]">
              My saved dioramas
            </h2>
            <span className="text-sm font-semibold text-[#5D6E5F]">
              {savedWorlds.length} {savedWorlds.length === 1 ? 'world' : 'worlds'}
            </span>
          </div>

          {!worldsLoaded ? (
            <div className="parchment-surface rounded-3xl p-8 text-center text-sm font-semibold text-[#5D6E5F]">
              Opening your diorama shelf...
            </div>
          ) : savedWorlds.length === 0 ? (
            <div className="parchment-surface flex flex-col items-center justify-center rounded-3xl px-6 py-10 text-center">
              <p className="font-display text-lg font-semibold text-[#2B3A2E]">
                Your diorama shelf is waiting
              </p>
              <p className="mt-1 max-w-md text-sm text-[#5D6E5F]">
                Tap Enchanted Brook or Fresh Meadow Square above to start building. Everything you make saves automatically right here on your iPad.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {savedWorlds.map((world) => {
                const biome = getBiome(world.biomeId);
                const isEditing = editingId === world.id;
                const isConfirmDelete = confirmDeleteId === world.id;

                return (
                  <div
                    key={world.id}
                    className="parchment-surface flex flex-col overflow-hidden rounded-3xl transition hover:shadow-lg"
                  >
                    {/* Thumbnail */}
                    <button
                      type="button"
                      onClick={() => openSavedWorld(world.id)}
                      className="relative aspect-[16/11] w-full overflow-hidden bg-[#DCE8E0] text-left"
                    >
                      {world.thumbnailDataUrl ? (
                        <img
                          src={world.thumbnailDataUrl}
                          alt={world.name}
                          className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]"
                        />
                      ) : (
                        <img
                          src={`${baseUrl}icons/icon-512.png`}
                          alt={world.name}
                          className="h-full w-full object-cover opacity-85"
                        />
                      )}
                      <span
                        className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold text-[#FAF7F0] shadow-sm"
                        style={{ backgroundColor: biome.accentColor }}
                      >
                        {biome.name}
                      </span>
                    </button>

                    {/* Card Details */}
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div>
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              maxLength={40}
                              className="w-full rounded-xl border border-[#4A8B5C] bg-white px-2.5 py-1.5 text-sm font-bold text-[#2B3A2E] outline-none"
                            />
                            <button
                              type="button"
                              onClick={commitRename}
                              aria-label="Save name"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4A8B5C] text-white"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel rename"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8E0D0] text-[#5D6E5F]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <h3 className="truncate font-display text-lg font-semibold text-[#2B3A2E]">
                            {world.name}
                          </h3>
                        )}
                        <p className="mt-0.5 text-xs font-semibold text-[#6C7B6E]">
                          Saved {formatRelativeTime(world.updatedAt)} · {world.objectCount} items
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openSavedWorld(world.id)}
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4A8B5C] px-3 py-2 text-sm font-bold text-[#FAF7F0] transition hover:bg-[#3F7B50] active:scale-[0.98]"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Open</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => beginRename(world)}
                          aria-label={`Rename ${world.name}`}
                          className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-[#EFE8DA] text-[#3F4F42] transition hover:bg-[#E4DAC7]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => duplicateWorldInGallery(world.id)}
                          aria-label={`Duplicate ${world.name}`}
                          className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-[#EFE8DA] text-[#3F4F42] transition hover:bg-[#E4DAC7]"
                        >
                          <Copy className="h-4 w-4" />
                        </button>

                        {isConfirmDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              deleteWorldInGallery(world.id);
                              setConfirmDeleteId(null);
                            }}
                            className="flex h-[42px] items-center gap-1 rounded-xl bg-[#C9565B] px-3 text-xs font-bold text-white"
                          >
                            <span>Delete?</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(world.id)}
                            aria-label={`Delete ${world.name}`}
                            className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-[#F7E7E7] text-[#B84A4F] transition hover:bg-[#F0D5D5]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
