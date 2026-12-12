import * as THREE from 'three';
import { buildNormalCanvas, mulberry32, tileableFbm, tileableWorley } from './noise';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

type TextureRecipeBuilder = (size: number) => {
  albedo: HTMLCanvasElement;
  height: Float32Array;
  roughness: Float32Array;
  normalStrength: number;
};

const recipeRegistry = new Map<string, TextureRecipeBuilder>();
const textureCache = new Map<string, PBRTextureSet>();

export function registerTextureRecipe(id: string, builder: TextureRecipeBuilder): void {
  recipeRegistry.set(id, builder);
  textureCache.delete(id);
}

// ---------------------------------------------------------------------------
// Painterly toolkit
//
// The storybook look comes from three tricks layered on top of the noise:
//  1. Posterized value bands (a few flat, soft-edged tones instead of smooth
//     photographic gradients), like gouache laid down in passes.
//  2. Hand-placed brush marks (dabs, blades, scallops) drawn with Canvas2D and
//     wrapped across tile edges so everything stays seamless.
//  3. Warm "ink" outlines around stones, strata and planks, plus a top-left
//     painted highlight, the way an illustrator would pick out forms.
// Height is then re-derived partly from the painted luminance, so the Sobel
// normal relief follows the brushwork instead of fighting it.
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

interface PaintSurface {
  size: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  height: Float32Array;
  roughness: Float32Array;
}

function createSurface(size: number): PaintSurface {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return {
    size,
    canvas,
    ctx,
    img: ctx.createImageData(size, size),
    height: new Float32Array(size * size),
    roughness: new Float32Array(size * size),
  };
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function scaleRgb(c: RGB, k: number): RGB {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** Soft-stepped quantization: flat painted tones with gently blended edges */
function posterize(t: number, steps: number, softness = 0.18): number {
  const s = clamp01(t) * steps;
  const i = Math.min(steps - 1, Math.floor(s));
  const f = s - i;
  return (i + smoothstep(0.5 - softness, 0.5 + softness, f)) / steps;
}

/** Picks a colour from a ramp of painted tones using a 0..1 value */
function ramp(colors: RGB[], t: number): RGB {
  const scaled = clamp01(t) * (colors.length - 1);
  const i0 = Math.min(colors.length - 2, Math.floor(scaled));
  return mixRgb(colors[i0], colors[i0 + 1], scaled - i0);
}

function setPixel(s: PaintSurface, idx: number, c: RGB, h: number, r: number): void {
  s.height[idx] = h;
  s.roughness[idx] = r;
  const d = s.img.data;
  d[idx * 4] = clampByte(c[0]);
  d[idx * 4 + 1] = clampByte(c[1]);
  d[idx * 4 + 2] = clampByte(c[2]);
  d[idx * 4 + 3] = 255;
}

function rgba(c: RGB, a: number): string {
  return `rgba(${clampByte(c[0])}, ${clampByte(c[1])}, ${clampByte(c[2])}, ${a})`;
}

function jitterRgb(c: RGB, rng: () => number, amount: number): RGB {
  const k = 1 + (rng() - 0.5) * amount;
  return scaleRgb(c, k);
}

/** Runs a draw call at every tile-wrapped copy that could touch the canvas */
function forEachWrap(
  size: number,
  x: number,
  y: number,
  reach: number,
  draw: (px: number, py: number) => void,
  wrapY = true
): void {
  const yOffsets = wrapY ? [-size, 0, size] : [0];
  for (const oy of yOffsets) {
    for (let ox = -size; ox <= size; ox += size) {
      const px = x + ox;
      const py = y + oy;
      if (px < -reach || px > size + reach || py < -reach || py > size + reach) continue;
      draw(px, py);
    }
  }
}

/** A soft rotated elliptical paint dab */
function paintDab(
  s: PaintSurface,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  fill: string,
  wrapY = true
): void {
  const { ctx } = s;
  forEachWrap(
    s.size,
    x,
    y,
    Math.max(rx, ry) + 2,
    (px, py) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    wrapY
  );
}

/** A tapered, slightly bent brush blade (grass, drooping turf, bark flicks) */
function paintBlade(
  s: PaintSurface,
  x: number,
  y: number,
  len: number,
  angle: number,
  width: number,
  fill: string,
  bend: number,
  wrapY = true
): void {
  const { ctx } = s;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  forEachWrap(
    s.size,
    x,
    y,
    len + width + 4,
    (px, py) => {
      const tx = px + ca * len + bend;
      const ty = py + sa * len;
      const nx = -sa * width * 0.5;
      const ny = ca * width * 0.5;
      const mx = px + ca * len * 0.55 + bend * 0.6;
      const my = py + sa * len * 0.55;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(px + nx, py + ny);
      ctx.quadraticCurveTo(mx + nx * 0.7, my + ny * 0.7, tx, ty);
      ctx.quadraticCurveTo(mx - nx * 0.7, my - ny * 0.7, px - nx, py - ny);
      ctx.closePath();
      ctx.fill();
    },
    wrapY
  );
}

/** Round storybook pebble: flat body, ink rim, painted top-left highlight */
function paintPebble(
  s: PaintSurface,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  body: RGB,
  ink: RGB,
  wrapY = true
): void {
  const { ctx } = s;
  forEachWrap(
    s.size,
    x,
    y,
    Math.max(rx, ry) + 4,
    (px, py) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      // Soft contact shadow under the stone
      ctx.fillStyle = rgba(ink, 0.28);
      ctx.beginPath();
      ctx.ellipse(rx * 0.12, ry * 0.22, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body
      ctx.fillStyle = rgba(body, 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lower shade pass
      ctx.fillStyle = rgba(scaleRgb(body, 0.78), 0.7);
      ctx.beginPath();
      ctx.ellipse(rx * 0.12, ry * 0.3, rx * 0.82, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lit cap
      ctx.fillStyle = rgba(mixRgb(body, [255, 248, 228], 0.42), 0.85);
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.28, rx * 0.52, ry * 0.36, -0.25, 0, Math.PI * 2);
      ctx.fill();
      // Ink outline
      ctx.strokeStyle = rgba(ink, 0.75);
      ctx.lineWidth = Math.max(1, Math.min(rx, ry) * 0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
    wrapY
  );
}

/** Blends the painted luminance into the height field so normals follow brushwork */
function bakeLuminanceIntoHeight(s: PaintSurface, weight: number): void {
  const data = s.ctx.getImageData(0, 0, s.size, s.size).data;
  for (let i = 0; i < s.size * s.size; i++) {
    const lum = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
    s.height[i] = s.height[i] * (1 - weight) + lum * weight;
  }
}

function finishSurface(s: PaintSurface, normalStrength: number) {
  return { albedo: s.canvas, height: s.height, roughness: s.roughness, normalStrength };
}

function buildRoughnessCanvas(rough: Float32Array, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const b = clampByte(rough[i] * 255);
    img.data[i * 4] = b;
    img.data[i * 4 + 1] = b;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// 1. MEADOW GRASS: sunlit yellow-green gouache with clumped, tip-lit grass tufts
registerTextureRecipe('meadow_grass', (size) => {
  const s = createSurface(size);
  const tones: RGB[] = [
    [98, 150, 56],
    [134, 184, 64],
    [168, 206, 78],
    [206, 224, 106],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = tileableFbm(u, v, 3, 3, 17);
      const mid = tileableFbm(u, v, 8, 2, 91);
      const t = posterize(broad * 0.8 + mid * 0.35 - 0.08, 4, 0.22);
      const c = ramp(tones, t);
      const idx = y * size + x;
      setPixel(s, idx, c, t, 0.84 + mid * 0.12);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(404);

  // Broad wet-in-wet patches that break up the tiling
  for (let i = 0; i < 70; i++) {
    const tone = rng() > 0.5 ? tones[3] : tones[0];
    paintDab(s, rng() * size, rng() * size, 12 + rng() * 18, 7 + rng() * 9, rng() * Math.PI, rgba(tone, 0.16));
  }

  // Grass clumps: shadow pool, then blades fanning up from dark to sunlit tips
  for (let i = 0; i < 230; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const spread = 4 + rng() * 5;
    paintDab(s, cx, cy + 1.5, spread * 1.1, spread * 0.45, 0, rgba([62, 102, 46], 0.32));
    const blades = 4 + Math.floor(rng() * 4);
    for (let b = 0; b < blades; b++) {
      const k = b / (blades - 1);
      const angle = -Math.PI * 0.5 + (k - 0.5) * 1.3 + (rng() - 0.5) * 0.3;
      const len = 6 + rng() * 8;
      const tone = mixRgb(tones[1], tones[3], 0.25 + rng() * 0.75);
      paintBlade(s, cx + (k - 0.5) * spread, cy, len, angle, 2.2 + rng() * 1.6, rgba(tone, 0.85), (rng() - 0.5) * 3);
    }
    // A single bright highlight flick on top
    if (rng() > 0.4) {
      paintBlade(s, cx, cy - 2, 4 + rng() * 4, -Math.PI * 0.5 + (rng() - 0.5) * 0.6, 1.6, rgba([222, 232, 146], 0.8), 0);
    }
  }

  // Sparse storybook wildflowers: white daisies, butter yellows, lavender, poppy red
  const flowerTones: RGB[] = [
    [252, 248, 232],
    [252, 248, 232],
    [250, 214, 92],
    [178, 150, 220],
    [226, 92, 70],
  ];
  for (let i = 0; i < 22; i++) {
    const fx = rng() * size;
    const fy = rng() * size;
    const petal = flowerTones[Math.floor(rng() * flowerTones.length)];
    const r = 1.1 + rng() * 0.9;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      paintDab(s, fx + Math.cos(a) * r, fy + Math.sin(a) * r, r, r * 0.8, a, rgba(petal, 0.95));
    }
    paintDab(s, fx, fy, r * 0.7, r * 0.7, 0, rgba([246, 196, 64], 1));
  }

  bakeLuminanceIntoHeight(s, 0.7);
  return finishSurface(s, 1.8);
});

// 2. WOODLAND MOSS: plump velvety cushions, top-lit in three painted tones
registerTextureRecipe('woodland_moss', (size) => {
  const s = createSurface(size);
  const tones: RGB[] = [
    [40, 78, 46],
    [66, 116, 58],
    [102, 150, 70],
    [150, 186, 92],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const big = tileableWorley(u, v, 6, 211, 1.0);
      const small = tileableWorley(u, v, 13, 233, 1.0);
      const f = tileableFbm(u, v, 16, 3, 307);
      const rBig = 0.5 + big.cellId * 0.22;
      const domeBig = Math.sqrt(clamp01(1 - (big.f1 * big.f1) / (rBig * rBig)));
      const domeSmall = Math.sqrt(clamp01(1 - (small.f1 * small.f1) / 0.36));
      const useBig = domeBig >= domeSmall * 0.85;
      const w = useBig ? big : small;
      const dome = useBig ? domeBig : domeSmall * 0.85;
      const light = clamp01(dome * 0.75 + (-w.dx - w.dy) * 0.3 + (f - 0.5) * 0.2);
      const crevice = 1 - smoothstep(0.04, 0.22, dome);
      const t = posterize(light, 4, 0.2) * (1 - crevice * 0.6);
      const idx = y * size + x;
      setPixel(s, idx, ramp(tones, t), dome * 0.8 + f * 0.2, 0.88 + (1 - dome) * 0.1);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  // Stippled velvet: tiny light & dark dots like a dry stencil brush
  const rng = mulberry32(991);
  for (let i = 0; i < 700; i++) {
    const light = rng() > 0.45;
    paintDab(
      s,
      rng() * size,
      rng() * size,
      0.8 + rng() * 1.6,
      0.8 + rng() * 1.4,
      0,
      light ? rgba([176, 204, 108], 0.55) : rgba([32, 64, 40], 0.4)
    );
  }

  bakeLuminanceIntoHeight(s, 0.45);
  return finishSurface(s, 2.4);
});

// 3. COBBLE PATH: warm sandy dirt, dry-brush streaks & a few outlined stepping stones
registerTextureRecipe('cobble_path', (size) => {
  const s = createSurface(size);
  const dirt: RGB[] = [
    [168, 128, 88],
    [196, 158, 110],
    [218, 184, 136],
    [232, 204, 158],
  ];
  const ink: RGB = [104, 74, 50];
  const stoneTones: RGB[] = [
    [214, 200, 174],
    [196, 186, 166],
    [222, 208, 180],
    [184, 178, 166],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = tileableFbm(u, v, 3, 3, 613);
      const fine = tileableFbm(u, v, 20, 2, 641);
      const t = posterize(broad * 0.85 + fine * 0.3 - 0.05, 4, 0.24);
      const idx = y * size + x;
      setPixel(s, idx, ramp(dirt, t), t * 0.4, 0.9);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(523);
  // Dry-brush streaks: long pale and shadowy swipes
  for (let i = 0; i < 90; i++) {
    const tone = rng() > 0.55 ? dirt[3] : dirt[0];
    paintDab(s, rng() * size, rng() * size, 10 + rng() * 16, 1.6 + rng() * 2.2, (rng() - 0.5) * 0.5, rgba(tone, 0.32));
  }
  // Gravel specks
  for (let i = 0; i < 160; i++) {
    const r = 0.8 + rng() * 1.4;
    paintDab(s, rng() * size, rng() * size, r, r * 0.8, rng(), rgba(rng() > 0.5 ? [150, 118, 86] : [238, 222, 190], 0.7));
  }
  // Stepping stones, spaced on a jittered grid so they never pile up
  const grid = 4;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      if (rng() < 0.5) continue;
      const cx = ((gx + 0.5 + (rng() - 0.5) * 0.5) / grid) * size;
      const cy = ((gy + 0.5 + (rng() - 0.5) * 0.5) / grid) * size;
      const rx = size * (0.06 + rng() * 0.04);
      const ry = rx * (0.62 + rng() * 0.25);
      const tone = jitterRgb(stoneTones[Math.floor(rng() * stoneTones.length)], rng, 0.08);
      paintPebble(s, cx, cy, rx, ry, (rng() - 0.5) * 0.8, tone, ink);
      // Smaller companion pebbles
      for (let k = 0; k < 2; k++) {
        if (rng() < 0.5) continue;
        const a = rng() * Math.PI * 2;
        const pr = rx * (0.25 + rng() * 0.2);
        paintPebble(
          s,
          cx + Math.cos(a) * rx * 1.5,
          cy + Math.sin(a) * ry * 1.6,
          pr,
          pr * 0.75,
          rng(),
          jitterRgb(stoneTones[1], rng, 0.1),
          ink
        );
      }
    }
  }

  bakeLuminanceIntoHeight(s, 0.85);
  return finishSurface(s, 2.6);
});

// 4. RIVER PEBBLES: rounded, outlined stream stones in cool slate & warm sand
registerTextureRecipe('river_pebbles', (size) => {
  const s = createSurface(size);
  const bed: RGB[] = [
    [96, 112, 104],
    [118, 132, 120],
    [138, 148, 132],
  ];
  const ink: RGB = [60, 74, 74];
  const palettes: RGB[] = [
    [150, 166, 166],
    [176, 164, 138],
    [198, 194, 176],
    [122, 140, 142],
    [166, 146, 118],
    [140, 160, 150],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u, v, 6, 3, 907);
      const t = posterize(n, 3, 0.25);
      const idx = y * size + x;
      setPixel(s, idx, ramp(bed, t), 0.15 + n * 0.1, 0.6);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(709);
  // Big stones on a jittered grid, small fill stones scattered between
  const grid = 6;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const cx = ((gx + 0.5 + (rng() - 0.5) * 0.6) / grid) * size;
      const cy = ((gy + 0.5 + (rng() - 0.5) * 0.6) / grid) * size;
      const rx = (size / grid) * (0.3 + rng() * 0.14);
      const ry = rx * (0.65 + rng() * 0.3);
      paintPebble(s, cx, cy, rx, ry, rng() * Math.PI, jitterRgb(palettes[Math.floor(rng() * palettes.length)], rng, 0.1), ink);
    }
  }
  for (let i = 0; i < 70; i++) {
    const r = 2 + rng() * 3;
    paintPebble(s, rng() * size, rng() * size, r, r * (0.7 + rng() * 0.3), rng() * Math.PI, jitterRgb(palettes[Math.floor(rng() * palettes.length)], rng, 0.12), ink);
  }

  bakeLuminanceIntoHeight(s, 0.9);
  for (let i = 0; i < size * size; i++) s.roughness[i] = 0.62 - s.height[i] * 0.3;
  return finishSurface(s, 2.8);
});

/** Shared painted strata used by both the slope and the cutaway skirt */
function strataColor(
  bands: RGB[],
  pos: number,
  detail: number,
  streak: number
): { color: RGB; ink: number; lip: number; band: number } {
  const scaled = pos * bands.length;
  const band = Math.floor(scaled);
  const frac = scaled - band;
  const base = bands[((band % bands.length) + bands.length) % bands.length];
  // Ink line along the top of each band, then a sunlit lip just under it
  const ink = 1 - smoothstep(0.0, 0.035, frac);
  const lip = smoothstep(0.03, 0.06, frac) * (1 - smoothstep(0.08, 0.16, frac));
  const shade = 0.92 + posterize(detail, 3, 0.25) * 0.12 + (streak - 0.5) * 0.1;
  let color = scaleRgb(base, shade);
  // Lower part of each band falls into a soft painted shadow
  color = mixRgb(color, scaleRgb(color, 0.86), smoothstep(0.6, 1.0, frac));
  return { color, ink, lip, band };
}

// 5. CLIFF EARTH: tileable painted strata for steep sculpted slopes
registerTextureRecipe('cliff_earth', (size) => {
  const s = createSurface(size);
  const bands: RGB[] = [
    [168, 110, 70],
    [196, 146, 96],
    [150, 96, 62],
    [184, 128, 84],
  ];
  const inkCol: RGB = [86, 52, 34];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave = (tileableFbm(u, v, 3, 3, 1013) - 0.5) * 0.22;
      const detail = tileableFbm(u, v, 10, 3, 1091);
      const streak = tileableFbm(u, v * 4, 4, 2, 1117);
      const pos = (((v + wave) % 1) + 1) % 1;
      const st = strataColor(bands, pos, detail, streak);
      let c = mixRgb(st.color, [232, 196, 146], st.lip * 0.45);
      c = mixRgb(c, inkCol, st.ink * 0.85);
      const idx = y * size + x;
      setPixel(s, idx, c, 0.5 + st.lip * 0.3 - st.ink * 0.4 + detail * 0.2, 0.9);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(1031);
  for (let i = 0; i < 14; i++) {
    const r = 2.5 + rng() * 4.5;
    paintPebble(s, rng() * size, rng() * size, r, r * (0.7 + rng() * 0.25), rng() * Math.PI, jitterRgb([176, 166, 146], rng, 0.15), inkCol);
  }

  bakeLuminanceIntoHeight(s, 0.4);
  return finishSurface(s, 2.6);
});

// 6. EARTH CUTAWAY: layered storybook soil with grassy overhang, outlined pebbles,
// dangling roots & warm glowing motes. Tiles horizontally; v=0 is the grass rim.
registerTextureRecipe('earth_cutaway', (size) => {
  const s = createSurface(size);
  const bands: RGB[] = [
    [138, 90, 56],
    [190, 128, 80],
    [214, 164, 108],
    [158, 102, 66],
  ];
  const inkCol: RGB = [78, 46, 28];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave = (tileableFbm(u, v * 0.5, 2, 3, 1201) - 0.5) * 0.2;
      const detail = tileableFbm(u, v, 12, 3, 1277);
      const streak = tileableFbm(u, v * 4, 3, 2, 1291);
      const pos = clamp01(v * 0.98 + wave + 0.01);
      const st = strataColor(bands, pos, detail, streak);
      let c = st.color;
      if (st.band > 0) {
        c = mixRgb(c, [236, 196, 140], st.lip * 0.35);
        c = mixRgb(c, inkCol, st.ink * 0.8);
      }
      const idx = y * size + x;
      setPixel(s, idx, c, 0.5 + st.lip * 0.25 - st.ink * 0.35 + detail * 0.2, 0.9);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(1453);

  // Embedded storybook pebbles, mostly in the lower clay bands
  for (let i = 0; i < 18; i++) {
    const r = 4 + rng() * 7;
    const py = size * (0.24 + rng() * 0.7);
    const tone = rng() > 0.5 ? ([204, 192, 168] as RGB) : ([162, 150, 132] as RGB);
    paintPebble(s, rng() * size, py, r, r * (0.68 + rng() * 0.25), (rng() - 0.5) * 0.6, jitterRgb(tone, rng, 0.12), inkCol, false);
  }

  // Dangling roots: dark core stroke with a thin lit edge, a branch or two each
  const drawRoot = (x0: number, y0: number, len: number, width: number, depth: number) => {
    const midX = x0 + (rng() - 0.5) * len * 0.35;
    const endX = midX + (rng() - 0.5) * len * 0.4;
    const endY = y0 + len;
    forEachWrap(
      size,
      x0,
      y0,
      len + 8,
      (px, py) => {
        const dx = px - x0;
        const dy = py - y0;
        for (const pass of [0, 1]) {
          s.ctx.strokeStyle = pass === 0 ? rgba([88, 52, 32], 0.9) : rgba([168, 118, 78], 0.55);
          s.ctx.lineWidth = pass === 0 ? width : Math.max(0.8, width * 0.35);
          s.ctx.lineCap = 'round';
          const off = pass === 0 ? 0 : -width * 0.25;
          s.ctx.beginPath();
          s.ctx.moveTo(x0 + dx + off, y0 + dy);
          s.ctx.bezierCurveTo(x0 + dx + off, y0 + dy + len * 0.35, midX + dx + off, y0 + dy + len * 0.65, endX + dx + off, endY + dy);
          s.ctx.stroke();
        }
      },
      false
    );
    if (depth > 0) {
      const branches = 1 + Math.floor(rng() * 2);
      for (let b = 0; b < branches; b++) {
        const t = 0.35 + rng() * 0.4;
        const bx = x0 + (midX - x0) * t * 1.6;
        drawRoot(bx, y0 + len * t, len * (0.35 + rng() * 0.2), width * 0.55, depth - 1);
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    drawRoot(((i + rng() * 0.6) / 3) * size, size * 0.06, size * (0.2 + rng() * 0.25), 3 + rng() * 2, 2);
  }

  // Warm glowing mineral motes
  for (let i = 0; i < 12; i++) {
    const gx = rng() * size;
    const gy = size * (0.3 + rng() * 0.65);
    const r = 1.4 + rng() * 1.8;
    forEachWrap(
      size,
      gx,
      gy,
      r * 3,
      (px, py) => {
        const rad = s.ctx.createRadialGradient(px, py, 0.3, px, py, r * 2.6);
        rad.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
        rad.addColorStop(0.35, 'rgba(255, 210, 120, 0.55)');
        rad.addColorStop(1, 'rgba(255, 190, 100, 0)');
        s.ctx.fillStyle = rad;
        s.ctx.beginPath();
        s.ctx.arc(px, py, r * 2.6, 0, Math.PI * 2);
        s.ctx.fill();
      },
      false
    );
  }

  // Grassy overhang along the rim: dark soil shadow, then drooping turf blades
  const shadow = s.ctx.createLinearGradient(0, 0, 0, size * 0.16);
  shadow.addColorStop(0, 'rgba(62, 38, 22, 0.75)');
  shadow.addColorStop(1, 'rgba(62, 38, 22, 0)');
  s.ctx.fillStyle = shadow;
  s.ctx.fillRect(0, 0, size, size * 0.16);

  s.ctx.fillStyle = rgba([96, 140, 58], 1);
  s.ctx.fillRect(0, 0, size, size * 0.04);
  for (let i = 0; i < 110; i++) {
    const bx = rng() * size;
    const len = size * (0.05 + rng() * 0.09);
    const tone = mixRgb([86, 130, 54], [178, 206, 98], rng());
    paintBlade(s, bx, 0, len, Math.PI * 0.5 + (rng() - 0.5) * 0.5, 3 + rng() * 3, rgba(tone, 0.95), (rng() - 0.5) * 4, false);
  }
  for (let i = 0; i < 26; i++) {
    paintDab(s, rng() * size, size * (0.02 + rng() * 0.03), 6 + rng() * 7, 3 + rng() * 2.5, 0, rgba(mixRgb([120, 166, 70], [196, 218, 112], rng()), 0.95), false);
  }

  bakeLuminanceIntoHeight(s, 0.45);
  return finishSurface(s, 2.6);
});

// 7. WOOD BARK: warm vertical ridges, inked furrows & sunlit flicks
registerTextureRecipe('wood_bark', (size) => {
  const s = createSurface(size);
  const tones: RGB[] = [
    [120, 82, 56],
    [158, 112, 76],
    [188, 142, 100],
    [212, 172, 126],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // u*6 with period 2 = tall vertical plates that still tile seamlessly
      const ridge = tileableFbm(u * 6, v, 2, 3, 1601);
      const fine = tileableFbm(u * 4, v, 6, 2, 1657);
      const t = posterize(ridge * 0.85 + fine * 0.25 - 0.05, 4, 0.2);
      const idx = y * size + x;
      setPixel(s, idx, ramp(tones, t), t, 0.88);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(1609);
  // Furrows: long wavy dark lines with a light edge beside them
  for (let i = 0; i < 16; i++) {
    const x0 = rng() * size;
    const wobble = 2 + rng() * 4;
    const phase = rng() * Math.PI * 2;
    const furrowWidth = 1.6 + rng() * 1.2;
    forEachWrap(size, x0, 0, wobble + 4, (px) => {
      for (const pass of [0, 1]) {
        s.ctx.strokeStyle = pass === 0 ? rgba([78, 50, 32], 0.8) : rgba([224, 186, 140], 0.45);
        s.ctx.lineWidth = pass === 0 ? furrowWidth : 1;
        s.ctx.beginPath();
        for (let yy = 0; yy <= size; yy += 8) {
          const xx = px + (pass === 0 ? 0 : 2) + Math.sin((yy / size) * Math.PI * 4 + phase) * wobble;
          if (yy === 0) s.ctx.moveTo(xx, yy);
          else s.ctx.lineTo(xx, yy);
        }
        s.ctx.stroke();
      }
    }, false);
  }
  // Short sunlit flicks
  for (let i = 0; i < 60; i++) {
    paintBlade(s, rng() * size, rng() * size, 6 + rng() * 10, Math.PI * 0.5 + (rng() - 0.5) * 0.2, 1.6 + rng(), rgba(tones[3], 0.45), 0);
  }

  bakeLuminanceIntoHeight(s, 0.6);
  return finishSurface(s, 2.8);
});

// 8. TIMBER PLANKS: honey planks with inked seams, grain lines, lit edges & nails
registerTextureRecipe('timber_planks', (size) => {
  const s = createSurface(size);
  const plankCount = 6;
  const plankTones: RGB[] = [
    [190, 138, 88],
    [204, 154, 100],
    [178, 126, 80],
    [214, 166, 112],
    [196, 146, 94],
    [184, 132, 84],
  ];
  const ink: RGB = [92, 58, 34];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankF = (v * plankCount) % 1;
    const plankIdx = Math.floor(v * plankCount);
    const base = plankTones[plankIdx % plankTones.length];
    const seam = 1 - smoothstep(0.0, 0.06, Math.min(plankF, 1 - plankF));
    const topLit = smoothstep(0.04, 0.1, plankF) * (1 - smoothstep(0.12, 0.22, plankF));
    const bottomShade = smoothstep(0.7, 0.95, plankF);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = tileableFbm(u, v * plankCount, 4, 3, 1733 + plankIdx * 19);
      let c = scaleRgb(base, 0.9 + posterize(grain, 3, 0.25) * 0.18);
      c = mixRgb(c, [240, 206, 156], topLit * 0.4);
      c = mixRgb(c, scaleRgb(c, 0.8), bottomShade * 0.6);
      c = mixRgb(c, ink, seam * 0.9);
      const idx = y * size + x;
      setPixel(s, idx, c, 0.65 + grain * 0.2 + topLit * 0.1 - seam * 0.6, 0.78 + (1 - grain) * 0.12);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(1747);
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    // Grain lines
    for (let g = 0; g < 4; g++) {
      const gy = y0 + plankH * (0.25 + rng() * 0.55);
      const amp = 0.8 + rng() * 1.6;
      const phase = rng() * Math.PI * 2;
      s.ctx.strokeStyle = rgba([128, 84, 50], 0.4);
      s.ctx.lineWidth = 0.9;
      s.ctx.beginPath();
      for (let xx = 0; xx <= size; xx += 8) {
        const yy = gy + Math.sin((xx / size) * Math.PI * 2 * 3 + phase) * amp;
        if (xx === 0) s.ctx.moveTo(xx, yy);
        else s.ctx.lineTo(xx, yy);
      }
      s.ctx.stroke();
    }
    // A butt joint with nails on either side
    const jx = rng() * size;
    s.ctx.fillStyle = rgba(ink, 0.85);
    forEachWrap(size, jx, y0, 6, (px) => s.ctx.fillRect(px - 1, y0 + 2, 2, plankH - 4), false);
    for (const side of [-6, 6]) {
      paintDab(s, jx + side, y0 + plankH * 0.5, 1.6, 1.6, 0, rgba([70, 62, 56], 0.9), false);
      paintDab(s, jx + side - 0.5, y0 + plankH * 0.5 - 0.5, 0.6, 0.6, 0, rgba([210, 200, 186], 0.8), false);
    }
    // Knot
    if (rng() > 0.5) {
      const kx = rng() * size;
      const ky = y0 + plankH * (0.35 + rng() * 0.3);
      paintDab(s, kx, ky, 4 + rng() * 2, 2 + rng(), 0, rgba([120, 78, 46], 0.7), false);
      paintDab(s, kx, ky, 1.6, 1, 0, rgba(ink, 0.8), false);
    }
  }

  bakeLuminanceIntoHeight(s, 0.3);
  return finishSurface(s, 2.4);
});

// 9. MOSSY STONE: soft grey-blue faceted granite with lit tops & moss freckles
registerTextureRecipe('mossy_stone', (size) => {
  const s = createSurface(size);
  const tones: RGB[] = [
    [112, 120, 122],
    [146, 152, 148],
    [176, 180, 170],
    [210, 210, 196],
  ];
  const inkCol: RGB = [76, 82, 84];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 5, 1871, 0.8);
      const n = tileableFbm(u, v, 8, 3, 1901);
      const edge = w.f2 - w.f1;
      const facetLight = clamp01(0.55 + (-w.dx - w.dy) * 0.35 + (n - 0.5) * 0.4);
      const t = posterize(facetLight, 4, 0.18);
      let c = ramp(tones, t);
      const crack = 1 - smoothstep(0.02, 0.07, edge);
      c = mixRgb(c, inkCol, crack * 0.7);
      const idx = y * size + x;
      setPixel(s, idx, c, t * 0.6 + smoothstep(0.0, 0.2, edge) * 0.4, 0.82 + (1 - t) * 0.12);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(1913);
  // Moss freckles & lichen spots
  for (let i = 0; i < 40; i++) {
    const tone = rng() > 0.3 ? mixRgb([92, 140, 66], [150, 186, 90], rng()) : ([214, 204, 150] as RGB);
    const r = 1.5 + rng() * 3.5;
    paintDab(s, rng() * size, rng() * size, r, r * 0.8, rng() * Math.PI, rgba(tone, 0.55));
  }
  for (let i = 0; i < 180; i++) {
    paintDab(s, rng() * size, rng() * size, 0.7, 0.7, 0, rgba(rng() > 0.5 ? [232, 230, 220] : [92, 98, 100], 0.45));
  }

  bakeLuminanceIntoHeight(s, 0.4);
  return finishSurface(s, 2.6);
});

// 10. FOLIAGE LEAF: pale, near-neutral leaf clumps so each material's tint sets the hue.
// Each clump is a shadow scallop, a mid-tone rosette and a top-left sunlit cap.
registerTextureRecipe('foliage_leaf', (size) => {
  const s = createSurface(size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u, v, 4, 3, 2029);
      const t = posterize(n, 3, 0.25);
      const idx = y * size + x;
      setPixel(s, idx, mixRgb([150, 168, 128], [196, 210, 166], t), 0.3 + t * 0.2, 0.8 + n * 0.12);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(2111);
  const clumps = 64;
  for (let i = 0; i < clumps; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const r = 16 + rng() * 14;
    // Shadow scallop under the clump
    paintDab(s, cx + r * 0.2, cy + r * 0.3, r * 1.05, r * 0.9, 0, rgba([112, 132, 96], 0.55));
    // Rosette of round leaves
    const leaves = 7 + Math.floor(rng() * 4);
    for (let l = 0; l < leaves; l++) {
      const a = (l / leaves) * Math.PI * 2 + rng() * 0.4;
      const d = r * (0.45 + rng() * 0.25);
      const lr = r * (0.36 + rng() * 0.14);
      const lightness = clamp01(0.5 - Math.cos(a + Math.PI * 0.75) * 0.45 + (rng() - 0.5) * 0.2);
      const tone = mixRgb([176, 194, 146], [236, 240, 200], lightness);
      paintDab(s, cx + Math.cos(a) * d, cy + Math.sin(a) * d, lr, lr * 0.85, a, rgba(tone, 1));
    }
    paintDab(s, cx, cy, r * 0.45, r * 0.4, 0, rgba([214, 224, 180], 1));
    // Sunlit cap & a couple of sparkle flecks
    paintDab(s, cx - r * 0.25, cy - r * 0.3, r * 0.42, r * 0.28, -0.4, rgba([250, 250, 222], 0.85));
    paintDab(s, cx - r * 0.35, cy - r * 0.45, r * 0.12, r * 0.09, 0, rgba([255, 255, 240], 0.9));
  }

  bakeLuminanceIntoHeight(s, 0.8);
  return finishSurface(s, 2.2);
});

export function getPBRTextures(recipeId: string, maxAnisotropy = 4): PBRTextureSet {
  const cached = textureCache.get(recipeId);
  if (cached) return cached;

  const builder = recipeRegistry.get(recipeId) ?? recipeRegistry.get('meadow_grass')!;
  const size = 256; // Fast instant generation on iPad, crisp painterly brushwork + normal relief
  const { albedo, height, roughness, normalStrength } = builder(size);
  const normalCanvas = buildNormalCanvas(height, size, normalStrength);
  const roughCanvas = buildRoughnessCanvas(roughness, size);

  const configure = (tex: THREE.CanvasTexture, isSRGB: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    if (isSRGB) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  const set: PBRTextureSet = {
    map: configure(new THREE.CanvasTexture(albedo), true),
    normalMap: configure(new THREE.CanvasTexture(normalCanvas), false),
    roughnessMap: configure(new THREE.CanvasTexture(roughCanvas), false),
  };

  textureCache.set(recipeId, set);
  return set;
}
