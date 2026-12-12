import type { BiomeDefinition } from './types';
import { WOODLAND_BIOME } from './woodlandBiome';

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

// Register Phase 1 built-in biomes.
// Future biomes (e.g., winter, autumn, fairy) simply call registerBiome(...).
registerBiome(WOODLAND_BIOME);
