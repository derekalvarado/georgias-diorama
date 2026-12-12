export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Seamless tileable 2D value noise in [0, 1] for u,v in [0, 1) */
export function tileableValueNoise(
  u: number,
  v: number,
  period: number,
  seed: number
): number {
  const x = ((u % 1) + 1) % 1 * period;
  const y = ((v % 1) + 1) % 1 * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = fade(x - x0);
  const fy = fade(y - y0);

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy);
}

/** Seamless tileable multi-octave fBm in [0, 1] */
export function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, period, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

export interface WorleySample {
  f1: number;
  f2: number;
  cellId: number;
  dx: number;
  dy: number;
}

/** Seamless tileable Worley / cellular noise for pebbles & cobblestones */
export function tileableWorley(
  u: number,
  v: number,
  cells: number,
  seed: number,
  jitter = 0.78
): WorleySample {
  const x = (((u % 1) + 1) % 1) * cells;
  const y = (((v % 1) + 1) % 1) * cells;
  const cx = Math.floor(x);
  const cy = Math.floor(y);

  let f1 = 999;
  let f2 = 999;
  let bestId = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = ((cx + ox) % cells + cells) % cells;
      const gy = ((cy + oy) % cells + cells) % cells;
      const px = cx + ox + 0.5 + (hash2D(gx, gy, seed) - 0.5) * jitter;
      const py = cy + oy + 0.5 + (hash2D(gx, gy, seed + 511) - 0.5) * jitter;
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        bestId = hash2D(gx, gy, seed + 1301);
        bestDx = dx;
        bestDy = dy;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }

  return { f1, f2, cellId: bestId, dx: bestDx, dy: bestDy };
}

/** Converts a [0..1] tileable float height grid into an RGBA normal map canvas */
export function buildNormalCanvas(
  heights: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}
