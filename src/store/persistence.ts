import { del, get, set } from 'idb-keyval';
import {
  CURRENT_SCHEMA_VERSION,
  createId,
  deserializeTerrain,
  inferTileSizeFromVertexCount,
  sanitizeCamera,
  sanitizeLighting,
  sanitizeTileSize,
  serializeTerrain,
  type CameraPlacement,
  type LightingSettings,
  type PlacedObject,
  type SavedDioramaRecord,
  type SavedDioramaSummary,
  type TerrainData,
} from './types';

const INDEX_KEY = 'georgias_diorama_index_v1';
const RECORD_PREFIX = 'georgias_diorama_world_v1_';

async function readIndex(): Promise<SavedDioramaSummary[]> {
  try {
    const list = await get<SavedDioramaSummary[]>(INDEX_KEY);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function writeIndex(list: SavedDioramaSummary[]): Promise<void> {
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  await set(INDEX_KEY, sorted);
}

export async function listSavedDioramas(): Promise<SavedDioramaSummary[]> {
  const list = await readIndex();
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Upgrades older saved records to the current shape. schemaVersion 1 is the
 * current format; winter paint (paint2) is optional so v1 worlds load untouched.
 * Records from a newer app version are still opened as best we can and logged.
 */
export function migrateRecord(raw: SavedDioramaRecord): SavedDioramaRecord {
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
  if (version > CURRENT_SCHEMA_VERSION) {
    console.warn(
      `World "${raw.name}" was saved by a newer app version (schema ${version}); opening it anyway.`
    );
  }
  const tileSize =
    raw.tileSize !== undefined
      ? sanitizeTileSize(raw.tileSize)
      : raw.terrain?.tileSize !== undefined
        ? sanitizeTileSize(raw.terrain.tileSize)
        : inferTileSizeFromVertexCount(raw.terrain?.heights?.length ?? 0);
  return {
    ...raw,
    schemaVersion: Math.max(1, Math.min(version, CURRENT_SCHEMA_VERSION)),
    biomeId: raw.biomeId || 'woodland',
    tileSize,
    placedObjects: Array.isArray(raw.placedObjects) ? raw.placedObjects : [],
    lighting: sanitizeLighting(raw.lighting),
    camera: sanitizeCamera(raw.camera, tileSize),
  };
}

export async function loadDioramaRecord(id: string): Promise<SavedDioramaRecord | null> {
  try {
    const rec = await get<SavedDioramaRecord>(RECORD_PREFIX + id);
    return rec ? migrateRecord(rec) : null;
  } catch {
    return null;
  }
}

export async function saveDioramaRecord(params: {
  id: string;
  name: string;
  biomeId: string;
  createdAt: number;
  thumbnailDataUrl: string | null;
  terrain: TerrainData;
  placedObjects: PlacedObject[];
  lighting: LightingSettings;
  camera?: CameraPlacement | null;
}): Promise<SavedDioramaSummary> {
  const now = Date.now();
  const tileSize = sanitizeTileSize(params.terrain.tileSize);
  const record: SavedDioramaRecord = {
    id: params.id,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name: params.name.trim() || 'Untitled Diorama',
    biomeId: params.biomeId,
    tileSize,
    createdAt: params.createdAt,
    updatedAt: now,
    thumbnailDataUrl: params.thumbnailDataUrl,
    terrain: serializeTerrain(params.terrain),
    placedObjects: params.placedObjects.map((o) => ({ ...o })),
    lighting: { ...params.lighting },
  };
  if (params.camera) {
    record.camera = { ...params.camera };
  }

  await set(RECORD_PREFIX + record.id, record);

  const summary: SavedDioramaSummary = {
    id: record.id,
    name: record.name,
    biomeId: record.biomeId,
    tileSize,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    thumbnailDataUrl: record.thumbnailDataUrl,
    objectCount: record.placedObjects.length,
  };

  const index = await readIndex();
  const filtered = index.filter((item) => item.id !== record.id);
  filtered.unshift(summary);
  await writeIndex(filtered);
  return summary;
}

export async function renameSavedDiorama(id: string, newName: string): Promise<SavedDioramaSummary[]> {
  const cleanName = newName.trim() || 'Untitled Diorama';
  const rec = await loadDioramaRecord(id);
  if (rec) {
    rec.name = cleanName;
    rec.updatedAt = Date.now();
    await set(RECORD_PREFIX + id, rec);
  }
  const index = await readIndex();
  const updated = index.map((item) =>
    item.id === id ? { ...item, name: cleanName, updatedAt: Date.now() } : item
  );
  await writeIndex(updated);
  return listSavedDioramas();
}

export async function duplicateSavedDiorama(id: string): Promise<SavedDioramaSummary | null> {
  const rec = await loadDioramaRecord(id);
  if (!rec) return null;
  const terrain = deserializeTerrain(rec.terrain);
  const newId = createId('world');
  return saveDioramaRecord({
    id: newId,
    name: `${rec.name} Copy`,
    biomeId: rec.biomeId,
    createdAt: Date.now(),
    thumbnailDataUrl: rec.thumbnailDataUrl,
    terrain,
    placedObjects: rec.placedObjects.map((o) => ({ ...o, id: createId('obj') })),
    lighting: rec.lighting,
    camera: rec.camera ?? null,
  });
}

export async function deleteSavedDiorama(id: string): Promise<SavedDioramaSummary[]> {
  await del(RECORD_PREFIX + id);
  const index = await readIndex();
  const next = index.filter((item) => item.id !== id);
  await writeIndex(next);
  return listSavedDioramas();
}
