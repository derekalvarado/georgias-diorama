export const GRID_SIZE = 65;
export const VERTEX_COUNT = GRID_SIZE * GRID_SIZE;
export const DIORAMA_SIZE = 12;
export const DIORAMA_HALF = DIORAMA_SIZE / 2;
export const BASE_BOTTOM_Y = -2.25;
export const CURRENT_SCHEMA_VERSION = 1;

export interface TerrainData {
  heights: Float32Array;
  /** RGBA weights (4 bytes per vertex) corresponding to active biome's 4 paintLayers */
  paint: Uint8Array;
  waterLevel: number;
}

export interface PlacedObject {
  id: string;
  catalogId: string;
  x: number;
  z: number;
  yOffset: number;
  rotation: number;
  scale: number;
  seed: number;
}

export interface LightingSettings {
  /** 0..24 hours */
  timeOfDay: number;
  /** 0..360 degrees */
  sunAzimuth: number;
  sparkles: boolean;
  breeze: boolean;
}

export interface SerializedTerrainData {
  heights: number[];
  paint: number[];
  waterLevel: number;
}

export interface SavedDioramaRecord {
  id: string;
  schemaVersion: number;
  name: string;
  biomeId: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl: string | null;
  terrain: SerializedTerrainData;
  placedObjects: PlacedObject[];
  lighting: LightingSettings;
}

export interface SavedDioramaSummary {
  id: string;
  name: string;
  biomeId: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl: string | null;
  objectCount: number;
}

export type AppScreen = 'menu' | 'editor';
export type ToolMode = 'view' | 'sculpt' | 'paint' | 'build' | 'light';
export type SculptBrush = 'raise' | 'lower' | 'stream' | 'smooth' | 'flatten';
export type CatalogCategory = 'trees' | 'bushes' | 'props' | 'animals';

export interface HistorySnapshot {
  heights: Float32Array;
  paint: Uint8Array;
  placedObjects: PlacedObject[];
}

export function cloneTerrainData(t: TerrainData): TerrainData {
  return {
    heights: new Float32Array(t.heights),
    paint: new Uint8Array(t.paint),
    waterLevel: t.waterLevel,
  };
}

export function serializeTerrain(t: TerrainData): SerializedTerrainData {
  return {
    heights: Array.from(t.heights, (v) => Math.round(v * 1000) / 1000),
    paint: Array.from(t.paint),
    waterLevel: t.waterLevel,
  };
}

export function deserializeTerrain(s: SerializedTerrainData): TerrainData {
  const heights = new Float32Array(VERTEX_COUNT);
  const paint = new Uint8Array(VERTEX_COUNT * 4);
  for (let i = 0; i < Math.min(VERTEX_COUNT, s.heights.length); i++) {
    heights[i] = s.heights[i];
  }
  for (let i = 0; i < Math.min(VERTEX_COUNT * 4, s.paint.length); i++) {
    paint[i] = s.paint[i];
  }
  return {
    heights,
    paint,
    waterLevel: s.waterLevel,
  };
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
