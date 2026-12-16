import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../../engine/textures/painterlyTextures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../engine/textures/painterlyTextures')>();
  return {
    ...actual,
    getPBRTextures: () => ({
      map: new THREE.Texture(),
      normalMap: new THREE.Texture(),
      roughnessMap: new THREE.Texture(),
    }),
  };
});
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

describe('winter wonderland', () => {
  it('registers the winter biome with snow-group paint layers on channels 4..7 (hiding frosted moss from catalog)', async () => {
    const { listAllPaintLayers, getPaintLayersForGroup } = await import('../../biomes/biomeRegistry');
    const winter = getBiome('winter');
    expect(winter.name).toBe('Winter Wonderland');
    expect(winter.waterStyle.frozen).toBe(true);
    const visibleWinterPaint = getPaintLayersForGroup('winter');
    expect(visibleWinterPaint.map((l) => l.channel)).toEqual([4, 6, 7]);
    expect(visibleWinterPaint.map((l) => l.id)).not.toContain('frosted_moss');
    expect(listAllPaintLayers().length).toBe(8);
  });

  it('lists every winter catalog item under the snow sub-tab, with a build function', async () => {
    const { getCatalogItemsForGroup, getCatalogItem } = await import('../../catalog/catalogRegistry');
    const animals = getCatalogItemsForGroup('winter', 'animals').map((i) => i.id);
    expect(animals).toEqual(
      expect.arrayContaining([
        'snow_bunny',
        'lemming',
        'arctic_fox',
        'reindeer',
        'snowy_owl',
        'cardinals',
        'penguins',
        'seal_pup',
        'polar_bear',
        'sled_husky',
        'snowy_moose',
        'snow_ermine',
      ])
    );
    const trees = getCatalogItemsForGroup('winter', 'trees').map((i) => i.id);
    expect(trees).toEqual(
      expect.arrayContaining([
        'snowy_pine',
        'fairy_lit_pine',
        'alpine_spire_spruce',
        'hollow_owl_tree',
        'bare_oak',
        'bare_birch',
        'bare_maple',
      ])
    );
    const bushes = getCatalogItemsForGroup('winter', 'bushes').map((i) => i.id);
    expect(bushes).toEqual(
      expect.arrayContaining([
        'holly_bush',
        'snowy_shrub',
        'red_twig_dogwood',
        'frosted_reeds',
        'snowdrop_blooms',
        'frost_caps',
        'winterberry_hedge',
      ])
    );
    const props = getCatalogItemsForGroup('winter', 'props').map((i) => i.id);
    expect(props).toEqual(
      expect.arrayContaining([
        'snowy_bridge',
        'cozy_igloo',
        'snow_fort',
        'ice_fishing_spot',
        'snowy_fence',
        'winter_brazier',
        'winter_signpost',
        'birdhouse_post',
        'ice_archway',
      ])
    );
    expect(getCatalogItem('snowy_pine')?.animate).toBeDefined();
    expect(getCatalogItem('snowy_bridge')?.bridgesWater).toBe(true);
    expect(getCatalogItem('ice_fishing_spot')?.floatsOnWater).toBe(true);
    expect(getCatalogItem('penguins')?.floatsOnWater).toBe(true);
    expect(getCatalogItem('seal_pup')?.floatsOnWater).toBe(true);

    // Every winter item builds and animates cleanly without throwing
    const allWinter = getCatalogItemsForGroup('winter');
    const seen = new Set<string>();
    for (const item of allWinter) {
      expect(seen.has(item.id), `duplicate catalog id ${item.id}`).toBe(false);
      seen.add(item.id);
      const meshGroup = item.build(42);
      expect(meshGroup).toBeInstanceOf(THREE.Group);
      expect(meshGroup.children.length, `${item.id} has no geometry`).toBeGreaterThan(0);
      if (item.animate) {
        expect(() => item.animate!(meshGroup, 1.5, 42, 0.85, 0.6)).not.toThrow();
      }
    }

    expect(getCatalogItemsForGroup('forest', 'animals').map((i) => i.id)).toContain('white_bunny');
    expect(getCatalogItem('white_bunny')?.packId).toBe('woodland');
  });

  it('starts a Frozen Pond world whose objects all exist in the catalog', async () => {
    const { getCatalogItem } = await import('../../catalog/catalogRegistry');
    const { sampleTerrainHeight } = await import('../../engine/terrainMath');
    useDioramaStore.getState().startNewWorld('frozen_pond', 'winter');
    const s = useDioramaStore.getState();
    expect(s.biomeId).toBe('winter');
    expect(s.paintGroup).toBe('winter');
    expect(s.buildGroup).toBe('winter');
    expect(s.paintChannel).toBe(4);
    expect(s.placedObjects.some((obj) => obj.catalogId === 'snowy_pine')).toBe(true);
    for (const obj of s.placedObjects) {
      const def = getCatalogItem(obj.catalogId);
      expect(def, obj.catalogId).toBeDefined();
      if (!def?.floatsOnWater && !def?.bridgesWater && obj.catalogId !== 'snowy_boulder') {
        const groundY = sampleTerrainHeight(s.terrain.heights, obj.x, obj.z);
        expect(groundY, `${obj.catalogId} at (${obj.x}, ${obj.z})`).toBeGreaterThan(s.terrain.waterLevel + 0.03);
      }
    }
  });

  it('maps the legacy blank preset onto the winter snowfield', () => {
    useDioramaStore.getState().startNewWorld('blank', 'winter');
    expect(useDioramaStore.getState().worldName).toMatch(/Snowfield/);
  });

  it('round-trips winter paint and still loads old saves without paint2', () => {
    const preset = createEnchantedBrookPreset('winter');
    const serialized = serializeTerrain(preset.terrain);
    expect(serialized.paint2?.length).toBe(serialized.paint.length);
    const restored = deserializeTerrain(serialized);
    expect(Array.from(restored.paint)).toEqual(Array.from(preset.terrain.paint));

    // An old schemaVersion 1 save: 4 forest channels per vertex, no paint2
    const old = { ...serializeTerrain(createEnchantedBrookPreset('woodland').terrain) };
    delete old.paint2;
    const loaded = deserializeTerrain(old);
    expect(loaded.paint[0]).toBe(old.paint[0]);
    expect(loaded.paint[4]).toBe(0);
    expect(loaded.paint[8 + 1]).toBe(old.paint[4 + 1]);
  });

  it('migrates records, converts legacy boolean sparkles/breeze, and keeps schemaVersion 1', async () => {
    const { migrateRecord } = await import('../persistence');
    const rec = migrateRecord({
      id: 'x',
      schemaVersion: 1,
      name: 'Old',
      biomeId: '',
      createdAt: 0,
      updatedAt: 0,
      thumbnailDataUrl: null,
      terrain: serializeTerrain(createEnchantedBrookPreset().terrain),
      placedObjects: [],
      lighting: {
        timeOfDay: 12,
        sunAzimuth: 0,
        sparkles: true as unknown as number,
        breeze: false as unknown as number,
      },
    });
    expect(rec.schemaVersion).toBe(1);
    expect(rec.biomeId).toBe('woodland');
    expect(rec.lighting.sparkles).toBeGreaterThan(0);
    expect(rec.lighting.sparkles).toBeLessThanOrEqual(1);
    expect(rec.lighting.breeze).toBe(0);
    expect(rec.tileSize).toBe(1);
  });

  it('supports 2x2 and 3x3 worlds across presets, serialization, undo/redo, and camera bounds', () => {
    const store = useDioramaStore.getState();

    // 2x2 Enchanted Brook
    store.startNewWorld('enchanted_brook', 'woodland', 2);
    const s2 = useDioramaStore.getState();
    expect(s2.terrain.tileSize).toBe(2);
    expect(s2.terrain.heights.length).toBe(129 * 129);
    expect(s2.terrain.paint.length).toBe(129 * 129 * 8);

    const restored2 = deserializeTerrain(serializeTerrain(s2.terrain));
    expect(restored2.tileSize).toBe(2);
    expect(restored2.heights.length).toBe(129 * 129);

    // 3x3 Frozen Pond
    store.startNewWorld('frozen_pond', 'winter', 3);
    const s3 = useDioramaStore.getState();
    expect(s3.terrain.tileSize).toBe(3);
    expect(s3.terrain.heights.length).toBe(193 * 193);

    // Camera can be placed in outer tiles (beyond the 1x1 ±6 border)
    s3.placeCamera(14.5, -13.2, 0.5);
    expect(useDioramaStore.getState().camera).toMatchObject({ x: 14.5, z: -13.2 });

    // Undo / redo preserves tileSize
    useDioramaStore.getState().undo();
    expect(useDioramaStore.getState().terrain.tileSize).toBe(3);
    useDioramaStore.getState().redo();
    expect(useDioramaStore.getState().terrain.tileSize).toBe(3);

    // Legacy serialized terrain without tileSize infers size from vertex count
    const raw3 = serializeTerrain(s3.terrain);
    delete raw3.tileSize;
    expect(deserializeTerrain(raw3).tileSize).toBe(3);
  });
});
