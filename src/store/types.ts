export const GRID_SIZE = 65;
export const VERTEX_COUNT = GRID_SIZE * GRID_SIZE;
export const DIORAMA_SIZE = 12;
export const DIORAMA_HALF = DIORAMA_SIZE / 2;
export const BASE_BOTTOM_Y = -2.25;
export const CURRENT_SCHEMA_VERSION = 1;
/**
 * Paint weights per vertex. Channels 0..3 are the forest layers (the original
 * schemaVersion 1 RGBA splat), channels 4..7 the winter layers.
 */
export const PAINT_CHANNELS = 8;

export interface TerrainData {
  heights: Float32Array;
  /** PAINT_CHANNELS weights per vertex (forest 0..3, winter 4..7), summing to ~255 */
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
  /** Forest layer weights, 4 per vertex (unchanged schemaVersion 1 layout) */
  paint: number[];
  /** Winter layer weights, 4 per vertex. Absent in older saves (treated as zero). */
  paint2?: number[];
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

export function createPaintBuffer(): Uint8Array {
  return new Uint8Array(VERTEX_COUNT * PAINT_CHANNELS);
}

/** Splits the 8-channel paint buffer into two 4-channel halves (forest, winter) */
export function splitPaint(paint: Uint8Array): [Uint8Array, Uint8Array] {
  const a = new Uint8Array(VERTEX_COUNT * 4);
  const b = new Uint8Array(VERTEX_COUNT * 4);
  for (let i = 0; i < VERTEX_COUNT; i++) {
    const src = i * PAINT_CHANNELS;
    const dst = i * 4;
    a[dst] = paint[src];
    a[dst + 1] = paint[src + 1];
    a[dst + 2] = paint[src + 2];
    a[dst + 3] = paint[src + 3];
    b[dst] = paint[src + 4];
    b[dst + 1] = paint[src + 5];
    b[dst + 2] = paint[src + 6];
    b[dst + 3] = paint[src + 7];
  }
  return [a, b];
}

export function serializeTerrain(t: TerrainData): SerializedTerrainData {
  const [forest, winter] = splitPaint(t.paint);
  return {
    heights: Array.from(t.heights, (v) => Math.round(v * 1000) / 1000),
    paint: Array.from(forest),
    paint2: Array.from(winter),
    waterLevel: t.waterLevel,
  };
}

export function deserializeTerrain(s: SerializedTerrainData): TerrainData {
  const heights = new Float32Array(VERTEX_COUNT);
  const paint = createPaintBuffer();
  for (let i = 0; i < Math.min(VERTEX_COUNT, s.heights.length); i++) {
    heights[i] = s.heights[i];
  }
  const forest = s.paint ?? [];
  const winter = s.paint2 ?? [];
  for (let v = 0; v < VERTEX_COUNT; v++) {
    for (let c = 0; c < 4; c++) {
      paint[v * PAINT_CHANNELS + c] = forest[v * 4 + c] ?? 0;
      paint[v * PAINT_CHANNELS + 4 + c] = winter[v * 4 + c] ?? 0;
    }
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
