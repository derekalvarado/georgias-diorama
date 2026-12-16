import { create } from 'zustand';
import { DEFAULT_BIOME_ID, getBiome } from '../biomes/biomeRegistry';
import type { SceneGroupId } from '../biomes/types';
import {
  CAMERA_DEFAULT_FOV,
  CAMERA_HEIGHTS,
  CAMERA_MAX_FOV,
  CAMERA_MAX_PITCH,
  CAMERA_MIN_FOV,
  CAMERA_MIN_PITCH,
  cloneTerrainData,
  createId,
  deserializeTerrain,
  getCameraEdgeLimit,
  getWorldHalfForTiles,
  sanitizeTileSize,
  type AppScreen,
  type CameraPlacement,
  type CatalogCategory,
  type HistorySnapshot,
  type LightingSettings,
  type PlacedObject,
  type SavedDioramaSummary,
  type SculptBrush,
  type TerrainData,
  type ToolMode,
  type WorldTileSize,
} from './types';
import { createEnchantedBrookPreset, getPresetDef, listPresetsForBiome, type PresetDef } from './presets';
import {
  deleteSavedDiorama,
  duplicateSavedDiorama,
  listSavedDioramas,
  loadDioramaRecord,
  renameSavedDiorama,
  saveDioramaRecord,
} from './persistence';

const MAX_HISTORY = 30;

export interface DioramaStoreState {
  screen: AppScreen;
  activeWorldId: string;
  worldName: string;
  biomeId: string;
  createdAt: number;
  lastSavedAt: number | null;
  isDirty: boolean;

  savedWorlds: SavedDioramaSummary[];
  worldsLoaded: boolean;

  terrain: TerrainData;
  placedObjects: PlacedObject[];
  lighting: LightingSettings;
  terrainRevision: number;

  toolMode: ToolMode;
  isToolDrawerOpen: boolean;
  isUiHidden: boolean;
  sculptBrush: SculptBrush;
  /** Global paint channel 0..7 (forest 0..3, winter 4..7) */
  paintChannel: number;
  /** Which sub-tab (forest / snow) the Paint picker shows */
  paintGroup: SceneGroupId;
  brushSize: number; // world radius 0.6..2.4
  brushStrength: number; // 0.1..1.0

  buildCategory: CatalogCategory;
  /** Which sub-tab (forest / snow) the Build picker shows */
  buildGroup: SceneGroupId;
  activeCatalogId: string;
  selectedObjectId: string | null;

  /** The one look-through camera (null until Georgia places it) */
  camera: CameraPlacement | null;
  /** The camera is selected (shows its selection bar instead of an item's) */
  isCameraSelected: boolean;
  /** Next tap on the ground drops the camera */
  isPlacingCamera: boolean;
  /** Seeing the world through the placed camera */
  isCameraView: boolean;

  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];

  // Actions
  refreshSavedWorlds: () => Promise<void>;
  /** Starts from a preset id (see PRESET_DEFS); 'enchanted_brook' / 'blank' map onto the biome's own showcase / blank */
  startNewWorld: (presetId: string, biomeId?: string, tileSize?: WorldTileSize) => void;
  openSavedWorld: (id: string) => Promise<boolean>;
  saveCurrentWorld: (thumbnailDataUrl?: string | null) => Promise<void>;
  returnToMenu: (thumbnailDataUrl?: string | null) => Promise<void>;
  setWorldName: (name: string) => void;
  renameWorldInGallery: (id: string, name: string) => Promise<void>;
  duplicateWorldInGallery: (id: string) => Promise<void>;
  deleteWorldInGallery: (id: string) => Promise<void>;

  setToolMode: (mode: ToolMode) => void;
  setToolDrawerOpen: (open: boolean) => void;
  toggleToolDrawer: () => void;
  setUiHidden: (hidden: boolean) => void;
  setSculptBrush: (brush: SculptBrush) => void;
  setPaintChannel: (ch: number) => void;
  setPaintGroup: (group: SceneGroupId) => void;
  setBuildGroup: (group: SceneGroupId) => void;
  setBrushSize: (size: number) => void;
  setBrushStrength: (strength: number) => void;
  setBuildCategory: (cat: CatalogCategory) => void;
  setActiveCatalogId: (id: string) => void;
  setSelectedObjectId: (id: string | null) => void;

  setLighting: (patch: Partial<LightingSettings>) => void;

  // Snapshot / Undo-Redo
  pushHistorySnapshot: () => void;
  markTerrainChanged: () => void;
  undo: () => void;
  redo: () => void;

  // Placed objects
  addPlacedObject: (obj: Omit<PlacedObject, 'id'>) => PlacedObject;
  updatePlacedObject: (id: string, patch: Partial<PlacedObject>, recordHistory?: boolean) => void;
  duplicateSelectedObject: () => void;
  deleteSelectedObject: () => void;

  // Look-through camera
  setPlacingCamera: (placing: boolean) => void;
  /** Drops (or moves) the single camera, recording undo history */
  placeCamera: (x: number, z: number, yaw: number) => void;
  updateCamera: (patch: Partial<CameraPlacement>, recordHistory?: boolean) => void;
  removeCamera: () => void;
  setCameraSelected: (selected: boolean) => void;
  enterCameraView: () => void;
  exitCameraView: () => void;
}

const initialPreset = createEnchantedBrookPreset(DEFAULT_BIOME_ID);

/** Maps a preset id (or legacy 'enchanted_brook' / 'blank' kind) onto the chosen biome's preset */
function resolvePreset(presetId: string, biomeId?: string): PresetDef {
  if (!biomeId) return getPresetDef(presetId);
  const options = listPresetsForBiome(biomeId);
  const exact = options.find((p) => p.id === presetId);
  if (exact) return exact;
  const kind = presetId === 'blank' || presetId.startsWith('blank') ? 'blank' : 'showcase';
  return options.find((p) => p.kind === kind) ?? options[0];
}

/** Pickers open on the sub-tab that matches the world, on that group's first paint layer */
function groupDefaultsForBiome(biomeId: string) {
  const biome = getBiome(biomeId);
  return {
    paintGroup: biome.group,
    buildGroup: biome.group,
    paintChannel: biome.paintChannelOffset,
  };
}

function captureSnapshot(
  terrain: TerrainData,
  placedObjects: PlacedObject[],
  camera: CameraPlacement | null
): HistorySnapshot {
  return {
    heights: new Float32Array(terrain.heights),
    paint: new Uint8Array(terrain.paint),
    placedObjects: placedObjects.map((o) => ({ ...o })),
    camera: camera ? { ...camera } : null,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function cleanCameraPatch(c: CameraPlacement, tileSize: WorldTileSize = 1): CameraPlacement {
  const edgeLimit = getCameraEdgeLimit(tileSize);
  return {
    ...c,
    x: clamp(c.x, -edgeLimit, edgeLimit),
    z: clamp(c.z, -edgeLimit, edgeLimit),
    pitch: clamp(c.pitch, CAMERA_MIN_PITCH, CAMERA_MAX_PITCH),
    fov: clamp(c.fov, CAMERA_MIN_FOV, CAMERA_MAX_FOV),
  };
}

function maxHistoryForTiles(tileSize: WorldTileSize): number {
  return tileSize === 3 ? 20 : MAX_HISTORY;
}

/** Camera interaction state cleared whenever a world opens or closes */
const CAMERA_UI_RESET = {
  isCameraSelected: false,
  isPlacingCamera: false,
  isCameraView: false,
} as const;

export const useDioramaStore = create<DioramaStoreState>((set, get) => ({
  screen: 'menu',
  activeWorldId: createId('world'),
  worldName: initialPreset.name,
  biomeId: initialPreset.biomeId,
  createdAt: Date.now(),
  lastSavedAt: null,
  isDirty: false,

  savedWorlds: [],
  worldsLoaded: false,

  terrain: cloneTerrainData(initialPreset.terrain),
  placedObjects: initialPreset.placedObjects,
  lighting: { ...initialPreset.lighting },
  terrainRevision: 1,

  toolMode: 'view',
  isToolDrawerOpen: false,
  isUiHidden: false,
  sculptBrush: 'raise',
  paintChannel: 0,
  paintGroup: 'forest',
  brushSize: 1.3,
  brushStrength: 0.3,

  buildCategory: 'trees',
  buildGroup: 'forest',
  activeCatalogId: 'oak_tree',
  selectedObjectId: null,

  camera: null,
  ...CAMERA_UI_RESET,

  undoStack: [],
  redoStack: [],

  refreshSavedWorlds: async () => {
    const list = await listSavedDioramas();
    set({ savedWorlds: list, worldsLoaded: true });
  },

  startNewWorld: (presetId, biomeId, tileSize = 1) => {
    const cleanSize = sanitizeTileSize(tileSize);
    const def = resolvePreset(presetId, biomeId);
    const preset = def.create(cleanSize);
    const count = get().savedWorlds.length + 1;
    const defaultName = def.defaultName(count);

    set((s) => ({
      ...groupDefaultsForBiome(preset.biomeId),
      screen: 'editor',
      activeWorldId: createId('world'),
      worldName: defaultName,
      biomeId: preset.biomeId,
      createdAt: Date.now(),
      lastSavedAt: null,
      isDirty: true,
      terrain: cloneTerrainData(preset.terrain),
      placedObjects: preset.placedObjects.map((o) => ({ ...o })),
      lighting: { ...preset.lighting },
      camera: null,
      ...CAMERA_UI_RESET,
      terrainRevision: s.terrainRevision + 1,
      selectedObjectId: null,
      toolMode: 'view',
      isToolDrawerOpen: false,
      isUiHidden: false,
      undoStack: [],
      redoStack: [],
    }));
  },

  openSavedWorld: async (id) => {
    const rec = await loadDioramaRecord(id);
    if (!rec) return false;
    const terrain = deserializeTerrain(rec.terrain);
    set((s) => ({
      ...groupDefaultsForBiome(rec.biomeId),
      screen: 'editor',
      activeWorldId: rec.id,
      worldName: rec.name,
      biomeId: rec.biomeId,
      createdAt: rec.createdAt,
      lastSavedAt: rec.updatedAt,
      isDirty: false,
      terrain,
      placedObjects: rec.placedObjects.map((o) => ({ ...o })),
      lighting: { ...rec.lighting },
      camera: rec.camera ? { ...rec.camera } : null,
      ...CAMERA_UI_RESET,
      terrainRevision: s.terrainRevision + 1,
      selectedObjectId: null,
      toolMode: 'view',
      isToolDrawerOpen: false,
      isUiHidden: false,
      undoStack: [],
      redoStack: [],
    }));
    return true;
  },

  saveCurrentWorld: async (thumbnailDataUrl) => {
    const s = get();
    const existing = s.savedWorlds.find((w) => w.id === s.activeWorldId);
    const thumb = thumbnailDataUrl !== undefined ? thumbnailDataUrl : existing?.thumbnailDataUrl ?? null;
    const summary = await saveDioramaRecord({
      id: s.activeWorldId,
      name: s.worldName,
      biomeId: s.biomeId,
      createdAt: s.createdAt,
      thumbnailDataUrl: thumb,
      terrain: s.terrain,
      placedObjects: s.placedObjects,
      lighting: s.lighting,
      camera: s.camera,
    });
    const list = await listSavedDioramas();
    set({
      savedWorlds: list,
      lastSavedAt: summary.updatedAt,
      isDirty: false,
    });
  },

  returnToMenu: async (thumbnailDataUrl) => {
    await get().saveCurrentWorld(thumbnailDataUrl);
    set({
      screen: 'menu',
      selectedObjectId: null,
      isUiHidden: false,
      ...CAMERA_UI_RESET,
    });
  },

  setWorldName: (name) => set({ worldName: name, isDirty: true }),

  renameWorldInGallery: async (id, name) => {
    const list = await renameSavedDiorama(id, name);
    set((s) => ({
      savedWorlds: list,
      worldName: s.activeWorldId === id ? name : s.worldName,
    }));
  },

  duplicateWorldInGallery: async (id) => {
    await duplicateSavedDiorama(id);
    const list = await listSavedDioramas();
    set({ savedWorlds: list });
  },

  deleteWorldInGallery: async (id) => {
    const list = await deleteSavedDiorama(id);
    set({ savedWorlds: list });
  },

  setToolMode: (mode) =>
    set((s) => ({
      toolMode: mode,
      isToolDrawerOpen: mode !== 'view',
      selectedObjectId: mode === 'sculpt' || mode === 'paint' ? null : s.selectedObjectId,
      isCameraSelected: mode === 'sculpt' || mode === 'paint' ? false : s.isCameraSelected,
      isPlacingCamera: false,
    })),

  setToolDrawerOpen: (isToolDrawerOpen) => set({ isToolDrawerOpen }),
  toggleToolDrawer: () =>
    set((s) => ({
      isToolDrawerOpen: s.toolMode === 'view' ? false : !s.isToolDrawerOpen,
    })),
  setUiHidden: (isUiHidden) =>
    set((s) => ({
      isUiHidden,
      isToolDrawerOpen: isUiHidden ? false : s.isToolDrawerOpen,
    })),

  setSculptBrush: (sculptBrush) => set({ sculptBrush }),
  setPaintChannel: (paintChannel) => set({ paintChannel }),
  setPaintGroup: (paintGroup) => set({ paintGroup }),
  setBuildGroup: (buildGroup) => set({ buildGroup }),
  setBrushSize: (brushSize) => set({ brushSize }),
  setBrushStrength: (brushStrength) => set({ brushStrength }),
  setBuildCategory: (buildCategory) => set({ buildCategory }),
  setActiveCatalogId: (activeCatalogId) =>
    set({ activeCatalogId, toolMode: 'build', selectedObjectId: null, isCameraSelected: false, isPlacingCamera: false }),
  setSelectedObjectId: (selectedObjectId) =>
    set((s) => ({
      selectedObjectId,
      isCameraSelected: selectedObjectId ? false : s.isCameraSelected,
    })),

  setLighting: (patch) =>
    set((s) => ({
      lighting: { ...s.lighting, ...patch },
      isDirty: true,
    })),

  pushHistorySnapshot: () => {
    const s = get();
    const snap = captureSnapshot(s.terrain, s.placedObjects, s.camera);
    const maxHist = maxHistoryForTiles(s.terrain.tileSize);
    const nextUndo = [...s.undoStack, snap];
    if (nextUndo.length > maxHist) {
      nextUndo.shift();
    }
    set({ undoStack: nextUndo, redoStack: [] });
  },

  markTerrainChanged: () =>
    set((s) => ({
      terrainRevision: s.terrainRevision + 1,
      isDirty: true,
    })),

  undo: () => {
    const s = get();
    if (s.undoStack.length === 0) return;
    const prev = s.undoStack[s.undoStack.length - 1];
    const currentSnap = captureSnapshot(s.terrain, s.placedObjects, s.camera);
    const maxHist = maxHistoryForTiles(s.terrain.tileSize);
    const nextTerrain: TerrainData = {
      tileSize: s.terrain.tileSize,
      heights: new Float32Array(prev.heights),
      paint: new Uint8Array(prev.paint),
      waterLevel: s.terrain.waterLevel,
    };
    set({
      terrain: nextTerrain,
      placedObjects: prev.placedObjects.map((o) => ({ ...o })),
      camera: prev.camera ? { ...prev.camera } : null,
      isCameraSelected: false,
      isCameraView: false,
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack, currentSnap].slice(-maxHist),
      terrainRevision: s.terrainRevision + 1,
      selectedObjectId: null,
      isDirty: true,
    });
  },

  redo: () => {
    const s = get();
    if (s.redoStack.length === 0) return;
    const next = s.redoStack[s.redoStack.length - 1];
    const currentSnap = captureSnapshot(s.terrain, s.placedObjects, s.camera);
    const maxHist = maxHistoryForTiles(s.terrain.tileSize);
    const nextTerrain: TerrainData = {
      tileSize: s.terrain.tileSize,
      heights: new Float32Array(next.heights),
      paint: new Uint8Array(next.paint),
      waterLevel: s.terrain.waterLevel,
    };
    set({
      terrain: nextTerrain,
      placedObjects: next.placedObjects.map((o) => ({ ...o })),
      camera: next.camera ? { ...next.camera } : null,
      isCameraSelected: false,
      isCameraView: false,
      redoStack: s.redoStack.slice(0, -1),
      undoStack: [...s.undoStack, currentSnap].slice(-maxHist),
      terrainRevision: s.terrainRevision + 1,
      selectedObjectId: null,
      isDirty: true,
    });
  },

  addPlacedObject: (obj) => {
    get().pushHistorySnapshot();
    const placed: PlacedObject = {
      ...obj,
      id: createId('obj'),
    };
    set((s) => ({
      placedObjects: [...s.placedObjects, placed],
      selectedObjectId: placed.id,
      isCameraSelected: false,
      isDirty: true,
    }));
    return placed;
  },

  updatePlacedObject: (id, patch, recordHistory = false) => {
    if (recordHistory) {
      get().pushHistorySnapshot();
    }
    set((s) => ({
      placedObjects: s.placedObjects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      isDirty: true,
    }));
  },

  duplicateSelectedObject: () => {
    const s = get();
    if (!s.selectedObjectId) return;
    const orig = s.placedObjects.find((o) => o.id === s.selectedObjectId);
    if (!orig) return;
    get().pushHistorySnapshot();
    const offset = 0.65;
    const limit = getWorldHalfForTiles(s.terrain.tileSize) - 0.7;
    const copy: PlacedObject = {
      ...orig,
      id: createId('obj'),
      x: Math.max(-limit, Math.min(limit, orig.x + offset)),
      z: Math.max(-limit, Math.min(limit, orig.z + offset * 0.5)),
      rotation: orig.rotation + 0.45,
      seed: Math.floor(Math.random() * 10000),
    };
    set((curr) => ({
      placedObjects: [...curr.placedObjects, copy],
      selectedObjectId: copy.id,
      isDirty: true,
    }));
  },

  deleteSelectedObject: () => {
    const s = get();
    if (!s.selectedObjectId) return;
    get().pushHistorySnapshot();
    set((curr) => ({
      placedObjects: curr.placedObjects.filter((o) => o.id !== curr.selectedObjectId),
      selectedObjectId: null,
      isDirty: true,
    }));
  },
  setPlacingCamera: (isPlacingCamera) =>
    set((s) => ({
      isPlacingCamera,
      selectedObjectId: isPlacingCamera ? null : s.selectedObjectId,
      isCameraSelected: isPlacingCamera ? false : s.isCameraSelected,
      isToolDrawerOpen: isPlacingCamera ? false : s.isToolDrawerOpen,
    })),

  placeCamera: (x, z, yaw) => {
    get().pushHistorySnapshot();
    set((s) => ({
      camera: cleanCameraPatch(
        {
          height: s.camera?.height ?? CAMERA_HEIGHTS.mid,
          pitch: s.camera?.pitch ?? -0.08,
          fov: s.camera?.fov ?? CAMERA_DEFAULT_FOV,
          x,
          z,
          yaw,
        },
        s.terrain.tileSize
      ),
      isPlacingCamera: false,
      isCameraSelected: true,
      selectedObjectId: null,
      isDirty: true,
    }));
  },

  updateCamera: (patch, recordHistory = false) => {
    const s = get();
    const current = s.camera;
    if (!current) return;
    if (recordHistory) get().pushHistorySnapshot();
    set({
      camera: cleanCameraPatch({ ...current, ...patch }, s.terrain.tileSize),
      isDirty: true,
    });
  },

  removeCamera: () => {
    if (!get().camera) return;
    get().pushHistorySnapshot();
    set({ camera: null, ...CAMERA_UI_RESET, isDirty: true });
  },

  setCameraSelected: (isCameraSelected) =>
    set((s) => ({
      isCameraSelected: isCameraSelected && s.camera !== null,
      selectedObjectId: isCameraSelected ? null : s.selectedObjectId,
    })),

  enterCameraView: () => {
    if (!get().camera) return;
    set({
      isCameraView: true,
      isPlacingCamera: false,
      isToolDrawerOpen: false,
      isUiHidden: false,
    });
  },

  exitCameraView: () => set({ isCameraView: false }),
}));
