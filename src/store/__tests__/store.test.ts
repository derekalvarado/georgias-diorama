import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getBiome, listBiomes, registerBiome } from '../../biomes/biomeRegistry';
import { WOODLAND_BIOME } from '../../biomes/woodlandBiome';
import { getCatalogItemsForBiome, registerCatalogPack } from '../../catalog/catalogRegistry';
import { createEnchantedBrookPreset } from '../presets';
import { deserializeTerrain, serializeTerrain } from '../types';
import { useDioramaStore } from '../useDioramaStore';

describe('diorama store, serialization & biome extensibility', () => {
  it('round-trips terrain heights and paint weights cleanly', () => {
    const preset = createEnchantedBrookPreset();
    const serialized = serializeTerrain(preset.terrain);
    const restored = deserializeTerrain(serialized);

    expect(restored.waterLevel).toBe(preset.terrain.waterLevel);
    expect(restored.heights.length).toBe(preset.terrain.heights.length);
    expect(restored.paint.length).toBe(preset.terrain.paint.length);

    for (let i = 0; i < 200; i += 7) {
      expect(restored.heights[i]).toBeCloseTo(preset.terrain.heights[i], 2);
      expect(restored.paint[i * 4]).toBe(preset.terrain.paint[i * 4]);
    }
  });

  it('supports undo and redo for object placement and removal', () => {
    const store = useDioramaStore.getState();
    store.startNewWorld('blank');

    expect(useDioramaStore.getState().placedObjects.length).toBe(0);

    const added = useDioramaStore.getState().addPlacedObject({
      catalogId: 'fox',
      x: 1,
      z: 1,
      yOffset: 0,
      rotation: 0,
      scale: 1,
      seed: 12,
    });

    expect(useDioramaStore.getState().placedObjects.length).toBe(1);
    expect(useDioramaStore.getState().placedObjects[0].id).toBe(added.id);

    useDioramaStore.getState().undo();
    expect(useDioramaStore.getState().placedObjects.length).toBe(0);

    useDioramaStore.getState().redo();
    expect(useDioramaStore.getState().placedObjects.length).toBe(1);
    expect(useDioramaStore.getState().placedObjects[0].catalogId).toBe('fox');
  });

  it('allows future biomes and catalog packs (such as winter) to register cleanly', () => {
    const initialCount = listBiomes().length;
    registerCatalogPack({
      id: 'winter_test',
      name: 'Winter Test Pack',
      items: [
        {
          id: 'test_snowman',
          name: 'Snowman',
          category: 'props',
          packId: 'winter_test',
          defaultScale: 1,
          build: () => new THREE.Group(),
        },
      ],
    });
    registerBiome({
      ...WOODLAND_BIOME,
      id: 'winter_test',
      name: 'Winter Wonderland',
      catalogPackIds: ['winter_test'],
    });

    expect(listBiomes().length).toBe(initialCount + 1);
    expect(getBiome('winter_test').name).toBe('Winter Wonderland');
    const items = getCatalogItemsForBiome('winter_test');
    expect(items.map((i) => i.id)).toEqual(['test_snowman']);
  });
});
