import {
  DIORAMA_HALF,
  DIORAMA_SIZE,
  GRID_SIZE,
  type SculptBrush,
  type TerrainData,
} from '../store/types';

export const MIN_TERRAIN_HEIGHT = -1.42;
export const MAX_TERRAIN_HEIGHT = 3.1;

export function worldToGridCoord(worldCoord: number): number {
  const t = (worldCoord + DIORAMA_HALF) / DIORAMA_SIZE;
  return Math.max(0, Math.min(GRID_SIZE - 1, t * (GRID_SIZE - 1)));
}

export function gridToWorldCoord(gridCoord: number): number {
  return (gridCoord / (GRID_SIZE - 1)) * DIORAMA_SIZE - DIORAMA_HALF;
}

/** Smooth bilinear interpolation of terrain height at world (x, z) */
export function sampleTerrainHeight(heights: Float32Array, x: number, z: number): number {
  const gx = worldToGridCoord(x);
  const gz = worldToGridCoord(z);
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(GRID_SIZE - 1, x0 + 1);
  const z1 = Math.min(GRID_SIZE - 1, z0 + 1);
  const fx = gx - x0;
  const fz = gz - z0;

  const h00 = heights[z0 * GRID_SIZE + x0];
  const h10 = heights[z0 * GRID_SIZE + x1];
  const h01 = heights[z1 * GRID_SIZE + x0];
  const h11 = heights[z1 * GRID_SIZE + x1];

  const hx0 = h00 + (h10 - h00) * fx;
  const hx1 = h01 + (h11 - h01) * fx;
  return hx0 + (hx1 - hx0) * fz;
}

/** Sample normalized paint weight [0..1] for channel (0..3) at world (x, z) */
export function samplePaintChannel(
  paint: Uint8Array,
  x: number,
  z: number,
  channel: 0 | 1 | 2 | 3
): number {
  const gx = Math.round(worldToGridCoord(x));
  const gz = Math.round(worldToGridCoord(z));
  return paint[(gz * GRID_SIZE + gx) * 4 + channel] / 255;
}

function normalizePaintVertex(paint: Uint8Array, idx: number, weights: [number, number, number, number]): void {
  const sum = Math.max(0.0001, weights[0] + weights[1] + weights[2] + weights[3]);
  const base = idx * 4;
  paint[base] = Math.round((weights[0] / sum) * 255);
  paint[base + 1] = Math.round((weights[1] / sum) * 255);
  paint[base + 2] = Math.round((weights[2] / sum) * 255);
  paint[base + 3] = Math.round((weights[3] / sum) * 255);
}

export function applyPaintBrush(
  terrain: TerrainData,
  worldX: number,
  worldZ: number,
  channel: 0 | 1 | 2 | 3,
  radius: number,
  strength: number
): boolean {
  const { paint } = terrain;
  const step = DIORAMA_SIZE / (GRID_SIZE - 1);
  const cellRadius = Math.ceil(radius / step);
  const cx = Math.round(worldToGridCoord(worldX));
  const cz = Math.round(worldToGridCoord(worldZ));
  let changed = false;

  for (let gz = Math.max(0, cz - cellRadius); gz <= Math.min(GRID_SIZE - 1, cz + cellRadius); gz++) {
    const vz = gridToWorldCoord(gz);
    for (let gx = Math.max(0, cx - cellRadius); gx <= Math.min(GRID_SIZE - 1, cx + cellRadius); gx++) {
      const vx = gridToWorldCoord(gx);
      const dist = Math.hypot(vx - worldX, vz - worldZ);
      if (dist > radius) continue;

      const t = 1 - dist / radius;
      const falloff = t * t * (3 - 2 * t) * Math.min(1, strength * 0.45);
      const idx = gz * GRID_SIZE + gx;
      const base = idx * 4;

      const w: [number, number, number, number] = [
        paint[base] / 255,
        paint[base + 1] / 255,
        paint[base + 2] / 255,
        paint[base + 3] / 255,
      ];

      for (let c = 0; c < 4; c++) {
        const target = c === channel ? 1 : 0;
        w[c] = w[c] + (target - w[c]) * falloff;
      }

      normalizePaintVertex(paint, idx, w);
      changed = true;
    }
  }
  return changed;
}

export function applySculptBrush(
  terrain: TerrainData,
  worldX: number,
  worldZ: number,
  brush: SculptBrush,
  radius: number,
  strength: number,
  flattenTarget = 0.25
): boolean {
  const { heights, paint, waterLevel } = terrain;
  const step = DIORAMA_SIZE / (GRID_SIZE - 1);
  const cellRadius = Math.ceil(radius / step);
  const cx = Math.round(worldToGridCoord(worldX));
  const cz = Math.round(worldToGridCoord(worldZ));
  let changed = false;

  // Snapshot heights if smoothing so neighborhood average is symmetric
  const sourceHeights = brush === 'smooth' ? new Float32Array(heights) : heights;

  for (let gz = Math.max(0, cz - cellRadius); gz <= Math.min(GRID_SIZE - 1, cz + cellRadius); gz++) {
    const vz = gridToWorldCoord(gz);
    for (let gx = Math.max(0, cx - cellRadius); gx <= Math.min(GRID_SIZE - 1, cx + cellRadius); gx++) {
      const vx = gridToWorldCoord(gx);
      const dist = Math.hypot(vx - worldX, vz - worldZ);
      if (dist > radius) continue;

      const u = 1 - dist / radius;
      const falloff = 0.5 - 0.5 * Math.cos(u * Math.PI); // Smooth raised-cosine dome
      const idx = gz * GRID_SIZE + gx;
      const curr = heights[idx];

      if (brush === 'raise') {
        const next = Math.min(MAX_TERRAIN_HEIGHT, curr + falloff * strength * 0.044);
        heights[idx] = next;
        // If lifting riverbed above water, gradually regrow grass/moss
        if (next > waterLevel + 0.05 && paint[idx * 4 + 3] > 30) {
          const base = idx * 4;
          const w: [number, number, number, number] = [
            paint[base] / 255 + falloff * 0.088,
            paint[base + 1] / 255 + falloff * 0.044,
            paint[base + 2] / 255,
            Math.max(0, paint[base + 3] / 255 - falloff * 0.125),
          ];
          normalizePaintVertex(paint, idx, w);
        }
        changed = true;
      } else if (brush === 'lower') {
        heights[idx] = Math.max(MIN_TERRAIN_HEIGHT, curr - falloff * strength * 0.044);
        changed = true;
      } else if (brush === 'stream') {
        // Carve a graceful turquoise stream channel & paint river pebbles + mossy banks
        const targetBed = waterLevel - 0.68;
        const blend = Math.min(1, falloff * strength * 0.132);
        if (curr > targetBed) {
          heights[idx] = Math.max(targetBed, curr + (targetBed - curr) * blend);
        }
        const base = idx * 4;
        const w: [number, number, number, number] = [
          paint[base] / 255,
          paint[base + 1] / 255,
          paint[base + 2] / 255,
          paint[base + 3] / 255,
        ];
        if (u > 0.32) {
          // Riverbed pebbles in the channel
          const pBlend = Math.min(1, falloff * 0.25);
          w[0] *= 1 - pBlend;
          w[1] *= 1 - pBlend * 0.6;
          w[2] *= 1 - pBlend;
          w[3] = Math.min(1, w[3] + pBlend);
        } else {
          // Lush damp moss rim along stream banks
          const mBlend = falloff * 0.175;
          w[1] = Math.min(1, w[1] + mBlend);
          w[0] *= 1 - mBlend * 0.5;
        }
        normalizePaintVertex(paint, idx, w);
        changed = true;
      } else if (brush === 'smooth') {
        let sum = 0;
        let count = 0;
        for (let oz = -1; oz <= 1; oz++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = gx + ox;
            const nz = gz + oz;
            if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
              sum += sourceHeights[nz * GRID_SIZE + nx];
              count++;
            }
          }
        }
        const avg = sum / count;
        heights[idx] = curr + (avg - curr) * Math.min(1, falloff * strength * 0.17);
        changed = true;
      } else if (brush === 'flatten') {
        heights[idx] = curr + (flattenTarget - curr) * Math.min(1, falloff * strength * 0.138);
        changed = true;
      }
    }
  }

  return changed;
}
