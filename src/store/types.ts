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

/**
 * The one placeable "look through me" camera. Stored as an optional field on
 * saved worlds, so schemaVersion 1 records without it load unchanged.
 */
export interface CameraPlacement {
  x: number;
  z: number;
  /** Eye height above the ground (or ice / water surface) in world units */
  height: number;
  /** Radians around Y. 0 looks toward -Z. */
  yaw: number;
  /** Radians, negative looks down */
  pitch: number;
  /** Vertical field of view in degrees */
  fov: number;
}

export const CAMERA_HEIGHTS = { low: 0.35, mid: 0.85, high: 1.6 } as const;
export type CameraHeightLevel = keyof typeof CAMERA_HEIGHTS;
export const CAMERA_MIN_PITCH = -1.25;
export const CAMERA_MAX_PITCH = 1.0;
export const CAMERA_MIN_FOV = 28;
export const CAMERA_MAX_FOV = 80;
export const CAMERA_DEFAULT_FOV = 55;
/** Keeps the camera body inside the board, same margin as placed items */
export const CAMERA_EDGE_LIMIT = DIORAMA_HALF - 0.35;

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Cleans a camera from a saved record; returns null if it is missing or unusable */
export function sanitizeCamera(raw: unknown): CameraPlacement | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.x !== 'number' || typeof c.z !== 'number') return null;
  if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) return null;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return {
    x: clamp(c.x, -CAMERA_EDGE_LIMIT, CAMERA_EDGE_LIMIT),
    z: clamp(c.z, -CAMERA_EDGE_LIMIT, CAMERA_EDGE_LIMIT),
    height: clamp(finiteOr(c.height, CAMERA_HEIGHTS.mid), 0.15, 3),
    yaw: finiteOr(c.yaw, 0),
    pitch: clamp(finiteOr(c.pitch, 0), CAMERA_MIN_PITCH, CAMERA_MAX_PITCH),
    fov: clamp(finiteOr(c.fov, CAMERA_DEFAULT_FOV), CAMERA_MIN_FOV, CAMERA_MAX_FOV),
  };
}

export const DEFAULT_SPARKLES = 0.45;
export const DEFAULT_BREEZE = 0.4;
export const MIN_OBJECT_SCALE = 0.55;
export const MAX_OBJECT_SCALE = 2.1;

export interface LightingSettings {
  /** 0..24 hours */
  timeOfDay: number;
  /** 0..360 degrees */
  sunAzimuth: number;
  /** 0..1 snowfall (winter) or firefly/sparkle (woodland) intensity */
  sparkles: number;
  /** 0..1 wind/breeze strength */
  breeze: number;
}

/**
 * Normalizes lighting settings from saved records, migrating legacy boolean
 * `sparkles` and `breeze` toggles cleanly into 0..1 intensity values.
 */
export function sanitizeLighting(raw: unknown): LightingSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const normalizeIntensity = (val: unknown, fallback: number): number => {
    if (typeof val === 'boolean') return val ? fallback : 0;
    if (typeof val === 'number' && Number.isFinite(val)) return clamp(val, 0, 1);
    return fallback;
  };
  return {
    timeOfDay: clamp(finiteOr(obj.timeOfDay, 16), 0, 24),
    sunAzimuth: clamp(finiteOr(obj.sunAzimuth, 38), 0, 360),
    sparkles: normalizeIntensity(obj.sparkles, DEFAULT_SPARKLES),
    breeze: normalizeIntensity(obj.breeze, DEFAULT_BREEZE),
  };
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
  /** The placed look-through camera. Absent in older saves and worlds without one. */
  camera?: CameraPlacement | null;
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
  camera: CameraPlacement | null;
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
