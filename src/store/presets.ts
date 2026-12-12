import { getBiome, DEFAULT_BIOME_ID } from '../biomes/biomeRegistry';
import {
  DIORAMA_HALF,
  DIORAMA_SIZE,
  GRID_SIZE,
  VERTEX_COUNT,
  createId,
  type LightingSettings,
  type PlacedObject,
  type TerrainData,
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

function setPaintWeights(
  paint: Uint8Array,
  idx: number,
  w0: number,
  w1: number,
  w2: number,
  w3: number
): void {
  const sum = Math.max(0.0001, w0 + w1 + w2 + w3);
  const base = idx * 4;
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

export function createBlankPreset(biomeId = DEFAULT_BIOME_ID): PresetBlueprint {
  const biome = getBiome(biomeId);
  const heights = new Float32Array(VERTEX_COUNT);
  const paint = new Uint8Array(VERTEX_COUNT * 4);

  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gz * GRID_SIZE + gx;
      const x = (gx / (GRID_SIZE - 1)) * DIORAMA_SIZE - DIORAMA_HALF;
      const z = (gz / (GRID_SIZE - 1)) * DIORAMA_SIZE - DIORAMA_HALF;
      // Gentle natural meadow undulation
      const h =
        0.22 +
        Math.sin(x * 0.42) * Math.cos(z * 0.38) * 0.1 +
        Math.sin((x + z) * 0.25) * 0.05;
      heights[idx] = h;
      const mossMix = Math.max(0, Math.sin(x * 0.65 + 1.1) * Math.cos(z * 0.55) * 0.45);
      setPaintWeights(paint, idx, 1 - mossMix, mossMix, 0, 0);
    }
  }

  return {
    id: 'blank',
    biomeId: biome.id,
    name: 'Fresh Meadow',
    subtitle: 'A blank mossy square ready to sculpt from scratch',
    terrain: {
      heights,
      paint,
      waterLevel: biome.waterLevel,
    },
    placedObjects: [],
    lighting: {
      timeOfDay: 16.4,
      sunAzimuth: 38,
      sparkles: true,
      breeze: true,
    },
  };
}

export function createEnchantedBrookPreset(biomeId = DEFAULT_BIOME_ID): PresetBlueprint {
  const biome = getBiome(biomeId);
  const heights = new Float32Array(VERTEX_COUNT);
  const paint = new Uint8Array(VERTEX_COUNT * 4);

  // Winding turquoise brook flowing from back-right to front-left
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

  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gz * GRID_SIZE + gx;
      const x = (gx / (GRID_SIZE - 1)) * DIORAMA_SIZE - DIORAMA_HALF;
      const z = (gz / (GRID_SIZE - 1)) * DIORAMA_SIZE - DIORAMA_HALF;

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

      setPaintWeights(paint, idx, wGrass, wMoss, wPath, wPebbles);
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
      heights,
      paint,
      waterLevel: biome.waterLevel,
    },
    placedObjects,
    lighting: {
      timeOfDay: 16.4,
      sunAzimuth: 38,
      sparkles: true,
      breeze: true,
    },
  };
}
