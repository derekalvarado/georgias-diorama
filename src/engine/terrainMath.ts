import {
  DIORAMA_HALF,
  DIORAMA_SIZE,
  GRID_SIZE,
  PAINT_CHANNELS,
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

/** Sample normalized paint weight [0..1] for global channel (0..7) at world (x, z) */
export function samplePaintChannel(
  paint: Uint8Array,
  x: number,
  z: number,
  channel: number
): number {
  const gx = Math.round(worldToGridCoord(x));
  const gz = Math.round(worldToGridCoord(z));
  return paint[(gz * GRID_SIZE + gx) * PAINT_CHANNELS + channel] / 255;
}

/** Reads one vertex's paint weights as 0..1 floats */
function readPaintVertex(paint: Uint8Array, idx: number): number[] {
  const base = idx * PAINT_CHANNELS;
  const w: number[] = new Array(PAINT_CHANNELS);
  for (let c = 0; c < PAINT_CHANNELS; c++) w[c] = paint[base + c] / 255;
  return w;
}

/** Writes weights back so the vertex's channels sum to ~255 */
function normalizePaintVertex(paint: Uint8Array, idx: number, weights: number[]): void {
  let sum = 0;
  for (let c = 0; c < PAINT_CHANNELS; c++) sum += Math.max(0, weights[c]);
  sum = Math.max(0.0001, sum);
  const base = idx * PAINT_CHANNELS;
  for (let c = 0; c < PAINT_CHANNELS; c++) {
    paint[base + c] = Math.round((Math.max(0, weights[c]) / sum) * 255);
  }
}

export function applyPaintBrush(
  terrain: TerrainData,
  worldX: number,
  worldZ: number,
  channel: number,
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
      const w = readPaintVertex(paint, idx);

      for (let c = 0; c < PAINT_CHANNELS; c++) {
        const target = c === channel ? 1 : 0;
        w[c] = w[c] + (target - w[c]) * falloff;
      }

      normalizePaintVertex(paint, idx, w);
      changed = true;
    }
  }
  return changed;
}

/** Global paint channels the Stream / Raise brushes use for ground, mossy bank & stream bed */
export interface StreamPaintChannels {
  ground: number;
  bank: number;
  bed: number;
}

export const WOODLAND_STREAM_PAINT: StreamPaintChannels = { ground: 0, bank: 1, bed: 3 };

export function applySculptBrush(
  terrain: TerrainData,
  worldX: number,
  worldZ: number,
  brush: SculptBrush,
  radius: number,
  strength: number,
  flattenTarget = 0.25,
  streamPaint: StreamPaintChannels = WOODLAND_STREAM_PAINT
): boolean {
  const { ground, bank, bed } = streamPaint;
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
        if (next > waterLevel + 0.05 && paint[idx * PAINT_CHANNELS + bed] > 30) {
          const w = readPaintVertex(paint, idx);
          w[ground] += falloff * 0.088;
          w[bank] += falloff * 0.044;
          w[bed] = Math.max(0, w[bed] - falloff * 0.125);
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
        const w = readPaintVertex(paint, idx);
        if (u > 0.32) {
          // Riverbed pebbles in the channel
          const pBlend = Math.min(1, falloff * 0.25);
          for (let c = 0; c < PAINT_CHANNELS; c++) {
            if (c === bed) continue;
            w[c] *= c === bank ? 1 - pBlend * 0.6 : 1 - pBlend;
          }
          w[bed] = Math.min(1, w[bed] + pBlend);
        } else {
          // Lush damp moss rim along stream banks
          const mBlend = falloff * 0.175;
          w[bank] = Math.min(1, w[bank] + mBlend);
          w[ground] *= 1 - mBlend * 0.5;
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
