import { describe, expect, it } from 'vitest';
import { createBlankPreset } from '../../store/presets';
import {
  applyPaintBrush,
  applySculptBrush,
  samplePaintChannel,
  sampleTerrainHeight,
} from '../terrainMath';

describe('terrainMath', () => {
  it('raises and lowers terrain smoothly around brush center', () => {
    const preset = createBlankPreset();
    const before = sampleTerrainHeight(preset.terrain.heights, 0, 0);

    applySculptBrush(preset.terrain, 0, 0, 'raise', 1.5, 0.8);
    const raised = sampleTerrainHeight(preset.terrain.heights, 0, 0);
    expect(raised).toBeGreaterThan(before + 0.02);

    applySculptBrush(preset.terrain, 0, 0, 'lower', 1.5, 0.8);
    applySculptBrush(preset.terrain, 0, 0, 'lower', 1.5, 0.8);
    const lowered = sampleTerrainHeight(preset.terrain.heights, 0, 0);
    expect(lowered).toBeLessThan(before);
  });

  it('carves a stream below waterLevel and paints river pebbles', () => {
    const preset = createBlankPreset();
    for (let i = 0; i < 6; i++) {
      applySculptBrush(preset.terrain, 1.0, -1.0, 'stream', 1.4, 0.9);
    }

    const bedHeight = sampleTerrainHeight(preset.terrain.heights, 1.0, -1.0);
    expect(bedHeight).toBeLessThan(preset.terrain.waterLevel);

    const pebbleWeight = samplePaintChannel(preset.terrain.paint, 1.0, -1.0, 3);
    expect(pebbleWeight).toBeGreaterThan(0.5);
  });

  it('paints a cobblestone path while keeping vertex weights normalized', () => {
    const preset = createBlankPreset();
    for (let i = 0; i < 6; i++) {
      applyPaintBrush(preset.terrain, -2.0, 2.0, 2, 1.2, 0.9);
    }

    const pathWeight = samplePaintChannel(preset.terrain.paint, -2.0, 2.0, 2);
    expect(pathWeight).toBeGreaterThan(0.6);

    // Every vertex's 4 paint channels should sum closely to 255
    for (let i = 0; i < preset.terrain.heights.length; i++) {
      const b = i * 4;
      const sum =
        preset.terrain.paint[b] +
        preset.terrain.paint[b + 1] +
        preset.terrain.paint[b + 2] +
        preset.terrain.paint[b + 3];
      expect(sum).toBeGreaterThanOrEqual(253);
      expect(sum).toBeLessThanOrEqual(257);
    }
  });
});
