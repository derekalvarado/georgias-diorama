import { getBiome, DEFAULT_BIOME_ID } from '../biomes/biomeRegistry';
import {
  getGridSizeForTiles,
  getVertexCountForTiles,
  getWorldHalfForTiles,
  getWorldSizeForTiles,
  PAINT_CHANNELS,
  createId,
  createPaintBuffer,
  type LightingSettings,
  type PlacedObject,
  type TerrainData,
  type WorldTileSize,
} from './types';

export interface PresetBlueprint {
  id: string;
  biomeId: string;
  name: string;
  subtitle: string;
  terrain: TerrainData;
  placedObjects: PlacedObject[];
  lighting: LightingSettings;
}

/**
 * Writes one vertex's weights for a biome's 4 own layers (starting at its global
 * channel offset), normalized so the vertex sums to 255. Other channels stay 0.
 */
function setPaintWeights(
  paint: Uint8Array,
  idx: number,
  w0: number,
  w1: number,
  w2: number,
  w3: number,
  channelOffset = 0
): void {
  const sum = Math.max(0.0001, w0 + w1 + w2 + w3);
  const base = idx * PAINT_CHANNELS + channelOffset;
  paint[base] = Math.round((w0 / sum) * 255);
  paint[base + 1] = Math.round((w1 / sum) * 255);
  paint[base + 2] = Math.round((w2 / sum) * 255);
  paint[base + 3] = Math.round((w3 / sum) * 255);
}

/** Distance from point (x,z) to a polyline */
function distToCurve(x: number, z: number, pts: Array<[number, number]>): number {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
    const px = ax + abx * t;
    const pz = az + abz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }
  return minD;
}

export function createBlankPreset(
  biomeId = DEFAULT_BIOME_ID,
  tileSize: WorldTileSize = 1
): PresetBlueprint {
  const biome = getBiome(biomeId);
  const gridSize = getGridSizeForTiles(tileSize);
  const worldSize = getWorldSizeForTiles(tileSize);
  const worldHalf = getWorldHalfForTiles(tileSize);
  const heights = new Float32Array(getVertexCountForTiles(tileSize));
  const paint = createPaintBuffer(tileSize);

  for (let gz = 0; gz < gridSize; gz++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const idx = gz * gridSize + gx;
      const x = (gx / (gridSize - 1)) * worldSize - worldHalf;
      const z = (gz / (gridSize - 1)) * worldSize - worldHalf;
      // Gentle natural meadow undulation
      const h =
        0.22 +
        Math.sin(x * 0.42) * Math.cos(z * 0.38) * 0.1 +
        Math.sin((x + z) * 0.25) * 0.05;
      heights[idx] = h;
      const mossMix = Math.max(0, Math.sin(x * 0.65 + 1.1) * Math.cos(z * 0.55) * 0.45);
      setPaintWeights(paint, idx, 1 - mossMix, mossMix, 0, 0, biome.paintChannelOffset);
    }
  }

  const isWinter = biome.group === 'winter';
  return {
    id: 'blank',
    biomeId: biome.id,
    name: isWinter ? 'Fresh Snowfield' : 'Fresh Meadow',
    subtitle: isWinter
      ? 'A quiet snowy square ready to sculpt from scratch'
      : 'A blank mossy square ready to sculpt from scratch',
    terrain: {
      tileSize,
      heights,
      paint,
      waterLevel: biome.waterLevel,
    },
    placedObjects: [],
    lighting: {
      timeOfDay: isWinter ? 15.6 : 16.4,
      sunAzimuth: 38,
      sparkles: 0.45,
      breeze: 0.4,
    },
  };
}

export function createEnchantedBrookPreset(
  biomeId = DEFAULT_BIOME_ID,
  tileSize: WorldTileSize = 1
): PresetBlueprint {
  const biome = getBiome(biomeId);
  const gridSize = getGridSizeForTiles(tileSize);
  const worldSize = getWorldSizeForTiles(tileSize);
  const worldHalf = getWorldHalfForTiles(tileSize);
  const heights = new Float32Array(getVertexCountForTiles(tileSize));
  const paint = createPaintBuffer(tileSize);

  // Winding turquoise brook flowing through the heart of the diorama
  const streamCurve: Array<[number, number]> = [
    [2.6, -6.4],
    [1.8, -4.0],
    [0.5, -1.6],
    [-0.3, 0.4],
    [-1.1, 2.7],
    [-1.7, 4.7],
    [-2.0, 6.4],
  ];

  // Cobblestone path crossing the brook at the bridge
  const pathCurve: Array<[number, number]> = [
    [-4.8, -3.2],
    [-2.8, -2.0],
    [-1.2, -0.7],
    [0.15, -0.15],
    [1.8, 0.7],
    [3.5, 1.9],
    [4.9, 3.3],
  ];

  for (let gz = 0; gz < gridSize; gz++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const idx = gz * gridSize + gx;
      const x = (gx / (gridSize - 1)) * worldSize - worldHalf;
      const z = (gz / (gridSize - 1)) * worldSize - worldHalf;

      // Rolling storybook hills higher in the back-left and back-right
      const backHill =
        Math.exp(-((x + 3.2) ** 2 + (z + 3.4) ** 2) / 14) * 0.92 +
        Math.exp(-((x - 3.9) ** 2 + (z + 2.8) ** 2) / 12) * 0.65 +
        Math.exp(-((x - 3.2) ** 2 + (z - 2.6) ** 2) / 15) * 0.34;

      const gentleWave =
        Math.sin(x * 0.55) * Math.cos(z * 0.5) * 0.09 +
        Math.sin(x * 0.25 - z * 0.3) * 0.06;

      let h = 0.24 + backHill + gentleWave;

      // Carve stream bed
      const dStream = distToCurve(x, z, streamCurve);
      const streamWidth = 1.48 + Math.sin(z * 0.7) * 0.18;
      if (dStream < streamWidth + 0.9) {
        const t = Math.max(0, 1 - dStream / (streamWidth + 0.9));
        const smooth = t * t * (3 - 2 * t);
        const bedTarget = biome.waterLevel - 0.62 - Math.max(0, (1 - dStream / streamWidth) * 0.22);
        h = h * (1 - smooth) + bedTarget * smooth;
      }

      // Gently flatten bridge crossing along path
      const dPath = distToCurve(x, z, pathCurve);
      if (dPath < 0.9 && dStream > streamWidth * 0.75) {
        const pt = 1 - dPath / 0.9;
        h = h * (1 - pt * 0.25) + 0.28 * (pt * 0.25);
      }

      heights[idx] = h;

      // Paint weights: [grass, moss, path, pebbles]
      let wGrass = 0.76;
      let wMoss = 0.24 + Math.max(0, Math.sin(x * 0.7 + z * 0.5) * 0.35);
      let wPath = 0;
      let wPebbles = 0;

      if (dStream < streamWidth + 0.45) {
        const pt = Math.max(0, 1 - dStream / (streamWidth + 0.45));
        wPebbles = pt * pt * 2.2;
        wMoss += (1 - pt) * 0.65;
        wGrass *= 1 - pt * 0.9;
      }

      if (dPath < 0.85 && h > biome.waterLevel + 0.06) {
        const pt = Math.max(0, 1 - dPath / 0.85);
        wPath = pt * pt * 2.4;
      }

      setPaintWeights(paint, idx, wGrass, wMoss, wPath, wPebbles, biome.paintChannelOffset);
    }
  }

  const placedObjects: PlacedObject[] = [
    // Trees framing the scene
    { id: createId('obj'), catalogId: 'oak_tree', x: -4.2, z: -3.4, yOffset: 0, rotation: 0.4, scale: 1.15, seed: 101 },
    { id: createId('obj'), catalogId: 'oak_tree', x: -2.4, z: -4.1, yOffset: 0, rotation: 2.1, scale: 1.0, seed: 102 },
    { id: createId('obj'), catalogId: 'pine_tree', x: -0.4, z: -4.4, yOffset: 0, rotation: 0.9, scale: 1.18, seed: 103 },
    { id: createId('obj'), catalogId: 'birch_tree', x: 3.4, z: -3.5, yOffset: 0, rotation: 1.5, scale: 0.92, seed: 104 },
    { id: createId('obj'), catalogId: 'oak_tree', x: 4.1, z: -1.6, yOffset: 0, rotation: 3.7, scale: 1.08, seed: 105 },

    // Arched lantern bridge spanning the turquoise brook
    { id: createId('obj'), catalogId: 'lantern_bridge', x: -0.05, z: -0.1, yOffset: 0.24, rotation: 0.42, scale: 1.05, seed: 201 },

    // Mossy boulders & river stones
    { id: createId('obj'), catalogId: 'mossy_boulder', x: -3.5, z: 0.7, yOffset: 0, rotation: 0.8, scale: 1.05, seed: 301 },
    { id: createId('obj'), catalogId: 'mossy_boulder', x: 1.9, z: -2.1, yOffset: 0, rotation: 2.4, scale: 0.95, seed: 302 },
    { id: createId('obj'), catalogId: 'mossy_boulder', x: -2.5, z: 2.3, yOffset: 0, rotation: 1.2, scale: 0.82, seed: 303 },
    { id: createId('obj'), catalogId: 'stepping_stones', x: -1.35, z: 3.6, yOffset: 0, rotation: 0.3, scale: 0.95, seed: 304 },

    // Bushes, ferns, wildflowers & toadstools
    { id: createId('obj'), catalogId: 'berry_bush', x: -1.9, z: -2.7, yOffset: 0, rotation: 0.3, scale: 1.0, seed: 401 },
    { id: createId('obj'), catalogId: 'berry_bush', x: 3.9, z: 0.4, yOffset: 0, rotation: 1.9, scale: 0.95, seed: 402 },
    { id: createId('obj'), catalogId: 'fern_cluster', x: -4.3, z: -0.8, yOffset: 0, rotation: 0.6, scale: 1.05, seed: 403 },
    { id: createId('obj'), catalogId: 'wildflowers', x: 0.8, z: 3.5, yOffset: 0, rotation: 0.5, scale: 1.1, seed: 404 },
    { id: createId('obj'), catalogId: 'wildflowers', x: -3.6, z: 2.1, yOffset: 0, rotation: 2.1, scale: 1.0, seed: 405 },
    { id: createId('obj'), catalogId: 'wildflowers', x: 3.2, z: -0.2, yOffset: 0, rotation: 1.2, scale: 0.95, seed: 406 },
    { id: createId('obj'), catalogId: 'mushrooms', x: 3.0, z: -2.6, yOffset: 0, rotation: 0.9, scale: 1.0, seed: 407 },

    // Woodland Animals
    { id: createId('obj'), catalogId: 'deer', x: -2.8, z: -0.6, yOffset: 0, rotation: 1.15, scale: 1.0, seed: 501 },
    { id: createId('obj'), catalogId: 'fox', x: 1.5, z: 2.5, yOffset: 0, rotation: -0.6, scale: 1.0, seed: 502 },
    { id: createId('obj'), catalogId: 'bunny', x: 3.4, z: 1.4, yOffset: 0, rotation: -1.2, scale: 1.0, seed: 503 },
    { id: createId('obj'), catalogId: 'ducks', x: -1.05, z: 2.1, yOffset: 0, rotation: 0.35, scale: 1.0, seed: 504 },
  ];

  return {
    id: 'enchanted_brook',
    biomeId: biome.id,
    name: 'Enchanted Brook',
    subtitle: 'Winding turquoise stream, lantern bridge & woodland friends',
    terrain: {
      tileSize,
      heights,
      paint,
      waterLevel: biome.waterLevel,
    },
    placedObjects,
    lighting: {
      timeOfDay: 16.4,
      sunAzimuth: 38,
      sparkles: 0.45,
      breeze: 0.4,
    },
  };
}

/** Kidney-shaped pond distance: < 1 inside, 1 at the shoreline */
function pondDistance(x: number, z: number): number {
  const cx = -1.0;
  const cz = 1.3;
  const ang = 0.35;
  const dx = x - cx;
  const dz = z - cz;
  const rx = dx * Math.cos(ang) - dz * Math.sin(ang);
  const rz = dx * Math.sin(ang) + dz * Math.cos(ang);
  const theta = Math.atan2(rz, rx);
  const wobble = 1 + Math.sin(theta * 3 + 0.6) * 0.08 + Math.cos(theta * 2 - 0.4) * 0.06;
  return Math.hypot(rx / 2.7, rz / 1.95) / wobble;
}

export function createFrozenPondPreset(
  biomeId = 'winter',
  tileSize: WorldTileSize = 1
): PresetBlueprint {
  const biome = getBiome(biomeId);
  const gridSize = getGridSizeForTiles(tileSize);
  const worldSize = getWorldSizeForTiles(tileSize);
  const worldHalf = getWorldHalfForTiles(tileSize);
  const heights = new Float32Array(getVertexCountForTiles(tileSize));
  const paint = createPaintBuffer(tileSize);

  // Trodden snowy path from the cabin door down to the pond and out the front
  const pathCurve: Array<[number, number]> = [
    [3.4, -2.0],
    [2.5, -0.9],
    [1.9, 0.5],
    [2.0, 2.4],
    [2.6, 4.3],
    [3.0, 6.4],
  ];

  for (let gz = 0; gz < gridSize; gz++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const idx = gz * gridSize + gx;
      const x = (gx / (gridSize - 1)) * worldSize - worldHalf;
      const z = (gz / (gridSize - 1)) * worldSize - worldHalf;

      // Soft snow-drift hills, tallest at the back
      const hills =
        Math.exp(-((x + 3.4) ** 2 + (z + 3.6) ** 2) / 13) * 1.0 +
        Math.exp(-((x - 3.6) ** 2 + (z + 3.9) ** 2) / 10) * 0.55 +
        Math.exp(-((x + 4.4) ** 2 + (z - 3.0) ** 2) / 8) * 0.32;
      const drifts = Math.sin(x * 0.6 + z * 0.2) * 0.07 + Math.cos(z * 0.7 - x * 0.3) * 0.05;
      let h = 0.26 + hills + drifts;

      // Scoop out the pond basin with a gentle snowy shelf around it
      const pd = pondDistance(x, z);
      if (pd < 1.6) {
        const t = Math.max(0, Math.min(1, (1.6 - pd) / 0.75));
        const smooth = t * t * (3 - 2 * t);
        const bedTarget = biome.waterLevel - 0.48 - Math.max(0, 1 - pd) * 0.2;
        h = h * (1 - smooth) + bedTarget * smooth;
      }

      // Level the cabin pad
      const cabinD = Math.hypot(x - 3.6, z + 3.0);
      if (cabinD < 1.6) {
        const t = 1 - cabinD / 1.6;
        h = h * (1 - t * 0.85) + 0.42 * t * 0.85;
      }

      heights[idx] = h;

      // Paint: [fresh snow, frosted moss, snowy path, icy pebbles]
      let wSnow = 1.0;
      let wMoss = Math.max(0, Math.sin(x * 0.8 - z * 0.45 + 0.7) * Math.cos(z * 0.6) * 0.5);
      let wPath = 0;
      let wPebbles = 0;

      if (pd < 1.25) {
        const t = Math.max(0, Math.min(1, (1.25 - pd) / 0.3));
        wPebbles = t * 2.2;
        wSnow *= 1 - t * 0.9;
        wMoss *= 1 - t;
      }

      const dPath = distToCurve(x, z, pathCurve);
      if (dPath < 0.8 && pd > 1.15) {
        const t = 1 - dPath / 0.8;
        wPath = t * t * 2.4;
      }

      setPaintWeights(paint, idx, wSnow, wMoss, wPath, wPebbles, biome.paintChannelOffset);
    }
  }

  const o = (
    catalogId: string,
    x: number,
    z: number,
    rotation: number,
    scale: number,
    seed: number
  ): PlacedObject => ({ id: createId('obj'), catalogId, x, z, yOffset: 0, rotation, scale, seed });

  const placedObjects: PlacedObject[] = [
    // Snowy pines and bare twiggy trees framing the back and sides
    o('snowy_pine', -3.4, -4.8, 2.1, 1.06, 609),
    o('snowy_pine', 2.2, -4.7, 1.5, 0.94, 610),
    o('snowy_pine', 4.8, -4.6, 0.8, 1.1, 608),
    o('bare_oak', -4.4, -3.5, 0.4, 1.15, 601),
    o('bare_birch', -2.0, -4.6, 1.2, 1.0, 602),
    o('bare_maple', -0.4, -4.6, 2.3, 1.05, 603),
    o('bare_birch', 0.9, -4.3, 0.2, 0.9, 604),
    o('bare_oak', 5.0, 0.6, 2.8, 1.05, 605),
    o('bare_maple', -4.9, 0.4, 1.7, 0.95, 606),
    o('bare_birch', 4.7, 3.8, 0.9, 0.92, 607),

    // Cozy cabin with lantern posts along the path
    o('log_cabin', 3.6, -3.1, -0.45, 1.0, 701),
    o('lantern_post', 2.2, -0.9, 0, 1.0, 702),
    o('lantern_post', 2.7, 3.2, 0, 1.0, 703),
    o('sled', 4.6, -1.4, 0.9, 1.0, 704),
    o('snowman', 0.5, 4.0, -0.5, 1.0, 705),

    // Snowy rocks, shrubs and the frozen pond edge
    o('snowy_boulder', -3.9, 2.6, 0.7, 1.0, 801),
    o('snowy_boulder_pile', 1.6, -2.4, 2.1, 0.9, 802),
    o('ice_crystals', -4.4, -1.6, 0.3, 0.9, 803),
    o('snowy_log', -2.2, -2.3, 0.5, 1.0, 804),
    o('holly_bush', -3.1, -2.9, 0.2, 1.0, 901),
    o('holly_bush', 4.2, 1.9, 1.7, 0.95, 902),
    o('snowy_shrub', -4.6, 4.4, 0.4, 1.0, 903),
    o('red_twig_dogwood', 0.6, -2.9, 1.1, 1.0, 904),
    o('red_twig_dogwood', -2.9, 4.6, 2.2, 0.9, 905),

    // Winter friends
    o('reindeer', -2.6, -1.3, 0.95, 1.0, 1001),
    o('snow_bunny', 1.45, 3.65, -1.2, 1.0, 1002),
    o('snow_bunny', -0.1, 5.0, 2.2, 0.9, 1003),
    o('lemming', 3.5, 0.9, -2.2, 1.0, 1004),
    o('arctic_fox', -4.0, 1.4, 0.4, 1.0, 1005),
    o('snowy_owl', -2.2, -2.3, 1.6, 1.0, 1006),
    o('cardinals', 4.2, -1.0, -0.8, 1.0, 1007),
  ];
  // The owl perches on the snowy log
  placedObjects[placedObjects.length - 2].yOffset = 0.24;

  return {
    id: 'frozen_pond',
    biomeId: biome.id,
    name: 'Frozen Pond',
    subtitle: 'Icy pond, glowing cabin & winter friends',
    terrain: {
      tileSize,
      heights,
      paint,
      waterLevel: biome.waterLevel,
    },
    placedObjects,
    lighting: {
      timeOfDay: 15.6,
      sunAzimuth: 32,
      sparkles: 0.45,
      breeze: 0.4,
    },
  };
}

// ─── Starter preset catalog (drives the start screen cards per biome) ────────

export interface PresetDef {
  id: string;
  biomeId: string;
  kind: 'showcase' | 'blank';
  name: string;
  subtitle: string;
  /** Default world name, given how many worlds already exist */
  defaultName: (count: number) => string;
  create: (tileSize?: WorldTileSize) => PresetBlueprint;
}

export const PRESET_DEFS: PresetDef[] = [
  {
    id: 'enchanted_brook',
    biomeId: 'woodland',
    kind: 'showcase',
    name: 'Enchanted Brook',
    subtitle: 'Stream, lantern bridge & woodland friends',
    defaultName: (n) => `Enchanted Brook #${n}`,
    create: (tileSize = 1) => createEnchantedBrookPreset('woodland', tileSize),
  },
  {
    id: 'blank',
    biomeId: 'woodland',
    kind: 'blank',
    name: 'Fresh Meadow',
    subtitle: 'An open mossy square to build from scratch',
    defaultName: (n) => `My Meadow #${n}`,
    create: (tileSize = 1) => createBlankPreset('woodland', tileSize),
  },
  {
    id: 'frozen_pond',
    biomeId: 'winter',
    kind: 'showcase',
    name: 'Frozen Pond',
    subtitle: 'Icy pond, glowing cabin & winter friends',
    defaultName: (n) => `Frozen Pond #${n}`,
    create: (tileSize = 1) => createFrozenPondPreset('winter', tileSize),
  },
  {
    id: 'blank_snow',
    biomeId: 'winter',
    kind: 'blank',
    name: 'Fresh Snowfield',
    subtitle: 'A quiet snowy square to build from scratch',
    defaultName: (n) => `My Snowfield #${n}`,
    create: (tileSize = 1) => createBlankPreset('winter', tileSize),
  },
];

export function listPresetsForBiome(biomeId: string): PresetDef[] {
  const list = PRESET_DEFS.filter((p) => p.biomeId === biomeId);
  return list.length > 0 ? list : PRESET_DEFS.filter((p) => p.biomeId === 'woodland');
}

export function getPresetDef(id: string): PresetDef {
  return PRESET_DEFS.find((p) => p.id === id) ?? PRESET_DEFS[0];
}
