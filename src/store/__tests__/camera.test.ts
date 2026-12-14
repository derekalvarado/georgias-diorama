import { describe, expect, it } from 'vitest';
import { migrateRecord } from '../persistence';
import { createEnchantedBrookPreset } from '../presets';
import {
  CAMERA_HEIGHTS,
  CAMERA_MAX_FOV,
  CAMERA_MAX_PITCH,
  CURRENT_SCHEMA_VERSION,
  DIORAMA_HALF,
  sanitizeCamera,
  serializeTerrain,
  type SavedDioramaRecord,
} from '../types';
import { useDioramaStore } from '../useDioramaStore';
import { cameraEyePosition } from '../../engine/CameraRig';

function baseRecord(): SavedDioramaRecord {
  const preset = createEnchantedBrookPreset();
  return {
    id: 'world_test',
    schemaVersion: 1,
    name: 'Test',
    biomeId: 'woodland',
    createdAt: 1,
    updatedAt: 2,
    thumbnailDataUrl: null,
    terrain: serializeTerrain(preset.terrain),
    placedObjects: [],
    lighting: { timeOfDay: 12, sunAzimuth: 40, sparkles: true, breeze: true },
  };
}

describe('placeable camera', () => {
  it('keeps old schemaVersion 1 saves loading with no camera', () => {
    const rec = migrateRecord(baseRecord());
    expect(rec.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(rec.camera).toBeNull();
  });

  it('loads a saved camera and cleans out bad values', () => {
    const rec = migrateRecord({
      ...baseRecord(),
      camera: { x: 99, z: -1, height: 0.85, yaw: 1.2, pitch: 9, fov: 500 },
    });
    expect(rec.camera).not.toBeNull();
    expect(rec.camera!.x).toBeLessThan(DIORAMA_HALF);
    expect(rec.camera!.pitch).toBe(CAMERA_MAX_PITCH);
    expect(rec.camera!.fov).toBe(CAMERA_MAX_FOV);
    expect(rec.camera!.yaw).toBeCloseTo(1.2);
    expect(sanitizeCamera({ x: 'nope', z: 1 })).toBeNull();
    expect(sanitizeCamera(null)).toBeNull();
  });

  it('places only one camera and undo / redo restore it', () => {
    const store = useDioramaStore.getState();
    store.startNewWorld('blank');
    expect(useDioramaStore.getState().camera).toBeNull();

    useDioramaStore.getState().placeCamera(1, 2, 0.5);
    expect(useDioramaStore.getState().camera).toMatchObject({ x: 1, z: 2, yaw: 0.5 });
    expect(useDioramaStore.getState().isCameraSelected).toBe(true);

    // Placing again moves the same camera and keeps its height and lens
    useDioramaStore.getState().updateCamera({ height: CAMERA_HEIGHTS.high, fov: 40 }, true);
    useDioramaStore.getState().placeCamera(-3, -3, 0);
    const moved = useDioramaStore.getState().camera!;
    expect(moved).toMatchObject({ x: -3, z: -3, height: CAMERA_HEIGHTS.high, fov: 40 });

    useDioramaStore.getState().undo();
    expect(useDioramaStore.getState().camera).toMatchObject({ x: 1, z: 2, height: CAMERA_HEIGHTS.high });
    useDioramaStore.getState().undo();
    useDioramaStore.getState().undo();
    expect(useDioramaStore.getState().camera).toBeNull();
    useDioramaStore.getState().redo();
    expect(useDioramaStore.getState().camera).toMatchObject({ x: 1, z: 2 });
  });

  it('enters and leaves camera view, and removing the camera exits it', () => {
    useDioramaStore.getState().startNewWorld('blank');
    useDioramaStore.getState().enterCameraView();
    expect(useDioramaStore.getState().isCameraView).toBe(false);

    useDioramaStore.getState().placeCamera(0, 0, 0);
    useDioramaStore.getState().enterCameraView();
    expect(useDioramaStore.getState().isCameraView).toBe(true);
    useDioramaStore.getState().exitCameraView();
    expect(useDioramaStore.getState().isCameraView).toBe(false);

    useDioramaStore.getState().enterCameraView();
    useDioramaStore.getState().removeCamera();
    expect(useDioramaStore.getState().camera).toBeNull();
    expect(useDioramaStore.getState().isCameraView).toBe(false);
  });

  it('clamps aim so the camera never flips upside down', () => {
    useDioramaStore.getState().startNewWorld('blank');
    useDioramaStore.getState().placeCamera(0, 0, 0);
    useDioramaStore.getState().updateCamera({ pitch: 5, fov: 1 });
    const cam = useDioramaStore.getState().camera!;
    expect(cam.pitch).toBe(CAMERA_MAX_PITCH);
    expect(cam.fov).toBeGreaterThan(1);
  });

  it('rides up and down with sculpted terrain and stays above water', () => {
    const preset = createEnchantedBrookPreset();
    const heights = new Float32Array(preset.terrain.heights.length).fill(0.5);
    const cam = { x: 0, z: 0, height: 0.85, yaw: 0, pitch: 0, fov: 55 };
    expect(cameraEyePosition(cam, heights, -1).y).toBeCloseTo(1.35, 2);
    heights.fill(2);
    expect(cameraEyePosition(cam, heights, -1).y).toBeCloseTo(2.85, 2);
    heights.fill(-0.5);
    expect(cameraEyePosition(cam, heights, 0.2).y).toBeCloseTo(0.2 + 0.01 + 0.85, 2);
  });
});
