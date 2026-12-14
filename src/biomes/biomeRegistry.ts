import type { BiomeDefinition, SceneGroupId, TerrainLayerDef } from './types';
import { WOODLAND_BIOME } from './woodlandBiome';
import { WINTER_BIOME } from './winterBiome';

export const DEFAULT_BIOME_ID = 'woodland';

const biomeMap = new Map<string, BiomeDefinition>();

export function registerBiome(biome: BiomeDefinition): void {
  biomeMap.set(biome.id, biome);
}

export function getBiome(id: string): BiomeDefinition {
  return biomeMap.get(id) ?? WOODLAND_BIOME;
}

export function listBiomes(): BiomeDefinition[] {
  return Array.from(biomeMap.values());
}

// ─── Scene groups (forest / snow sub-tabs) ───────────────────────────────────

export const SCENE_GROUPS: Array<{ id: SceneGroupId; label: string }> = [
  { id: 'forest', label: 'Forest' },
  { id: 'winter', label: 'Snow' },
];

/** The first registered biome that owns a scene group supplies that group's paint layers. */
export function getBiomeForGroup(group: SceneGroupId): BiomeDefinition {
  for (const biome of biomeMap.values()) {
    if (biome.group === group) return biome;
  }
  return WOODLAND_BIOME;
}

export interface GlobalPaintLayer extends TerrainLayerDef {
  /** Global paint channel 0..7 stored in TerrainData.paint */
  channel: number;
  group: SceneGroupId;
}

function getAllGroupPaintLayers(group: SceneGroupId): GlobalPaintLayer[] {
  const biome = getBiomeForGroup(group);
  return biome.paintLayers.map((layer, i) => ({
    ...layer,
    channel: biome.paintChannelOffset + i,
    group,
  }));
}

/** Paint layers shown in the Paint catalog for a scene group (excludes hidden legacy channels). */
export function getPaintLayersForGroup(group: SceneGroupId): GlobalPaintLayer[] {
  return getAllGroupPaintLayers(group).filter((layer) => !layer.hidden);
}

/** All 8 paint layers in global channel order (forest 0..3, winter 4..7) for GPU splatting. */
export function listAllPaintLayers(): GlobalPaintLayer[] {
  return SCENE_GROUPS.flatMap((g) => getAllGroupPaintLayers(g.id)).sort(
    (a, b) => a.channel - b.channel
  );
}

export function getPaintLayer(channel: number): GlobalPaintLayer {
  const all = listAllPaintLayers();
  return all.find((l) => l.channel === channel) ?? all[0];
}

// Built-in biomes. Future biomes (autumn, fairy) simply call registerBiome(...).
registerBiome(WOODLAND_BIOME);
registerBiome(WINTER_BIOME);
