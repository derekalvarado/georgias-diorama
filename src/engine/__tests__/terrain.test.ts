import { describe, expect, it } from 'vitest';
import { createBlankPreset } from '../../store/presets';
import { PAINT_CHANNELS } from '../../store/types';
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

    // Every vertex's 8 paint channels should sum closely to 255
    for (let i = 0; i < preset.terrain.heights.length; i++) {
      const b = i * PAINT_CHANNELS;
      let sum = 0;
      for (let c = 0; c < PAINT_CHANNELS; c++) sum += preset.terrain.paint[b + c];
      expect(sum).toBeGreaterThanOrEqual(251);
      expect(sum).toBeLessThanOrEqual(259);
    }
  });

  it('paints snow-group layers into a woodland world and back', () => {
    const preset = createBlankPreset('woodland');
    for (let i = 0; i < 8; i++) applyPaintBrush(preset.terrain, 0, 0, 4, 1.2, 1.0);
    expect(samplePaintChannel(preset.terrain.paint, 0, 0, 4)).toBeGreaterThan(0.7);
    expect(samplePaintChannel(preset.terrain.paint, 0, 0, 0)).toBeLessThan(0.2);
    for (let i = 0; i < 8; i++) applyPaintBrush(preset.terrain, 0, 0, 1, 1.2, 1.0);
    expect(samplePaintChannel(preset.terrain.paint, 0, 0, 1)).toBeGreaterThan(0.7);
  });

  it('carves winter streams with the winter bed layer', () => {
    const preset = createBlankPreset('winter');
    for (let i = 0; i < 6; i++) {
      applySculptBrush(preset.terrain, 1.0, -1.0, 'stream', 1.4, 0.9, 0.25, { ground: 4, bank: 5, bed: 7 });
    }
    expect(samplePaintChannel(preset.terrain.paint, 1.0, -1.0, 7)).toBeGreaterThan(0.5);
    expect(samplePaintChannel(preset.terrain.paint, 1.0, -1.0, 3)).toBe(0);
  });

  it('sculpts and paints outer tiles accurately on 2x2 and 3x3 worlds', () => {
    const world2 = createBlankPreset('woodland', 2);
    const before2 = sampleTerrainHeight(world2.terrain.heights, 9.5, -8.5);
    applySculptBrush(world2.terrain, 9.5, -8.5, 'raise', 1.5, 0.9);
    expect(sampleTerrainHeight(world2.terrain.heights, 9.5, -8.5)).toBeGreaterThan(before2 + 0.02);

    const world3 = createBlankPreset('winter', 3);
    for (let i = 0; i < 6; i++) {
      applyPaintBrush(world3.terrain, -14.0, 13.5, 6, 1.4, 0.9);
    }
    expect(samplePaintChannel(world3.terrain.paint, -14.0, 13.5, 6)).toBeGreaterThan(0.6);
    expect(samplePaintChannel(world3.terrain.paint, 0, 0, 6)).toBe(0);
  });
});
