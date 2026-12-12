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

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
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

/** Helper to draw wrapped painterly brush strokes seamlessly across tile boundaries */
function drawWrappedStroke(
  size: number,
  drawFn: (ox: number, oy: number) => void
): void {
  for (let oy = -size; oy <= size; oy += size) {
    for (let ox = -size; ox <= size; ox += size) {
      drawFn(ox, oy);
    }
  }
}

// 1. MEADOW GRASS: sunlit chartreuse-to-emerald painterly grass dabs & tiny clover highlights
registerTextureRecipe('meadow_grass', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const deep: [number, number, number] = [84, 134, 62];
  const mid: [number, number, number] = [126, 178, 78];
  const sun: [number, number, number] = [171, 208, 102];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm(u, v, 6, 4, 17);
      const n2 = tileableFbm(u, v, 24, 3, 91);
      let c = mixRgb(deep, mid, n1);
      c = mixRgb(c, sun, Math.max(0, (n1 - 0.52) * 1.9 + (n2 - 0.5) * 0.45));
      const idx = y * size + x;
      height[idx] = n1 * 0.45 + n2 * 0.55;
      roughness[idx] = 0.82 + n2 * 0.14;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Hand-painted grass blade clusters & clover flecks
  const rng = mulberry32(404);
  for (let i = 0; i < 650; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const len = 7 + rng() * 14;
    const angle = -Math.PI * 0.5 + (rng() - 0.5) * 0.9;
    const tone = rng();
    ctx.strokeStyle =
      tone > 0.72
        ? 'rgba(196, 224, 118, 0.55)'
        : tone > 0.35
          ? 'rgba(116, 169, 71, 0.52)'
          : 'rgba(66, 112, 54, 0.48)';
    ctx.lineWidth = 1.6 + rng() * 2.1;
    ctx.lineCap = 'round';
    drawWrappedStroke(size, (ox, oy) => {
      const px = bx + ox;
      const py = by + oy;
      if (px < -20 || px > size + 20 || py < -20 || py > size + 20) return;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(
        px + Math.cos(angle) * len * 0.5 + 2,
        py + Math.sin(angle) * len * 0.5,
        px + Math.cos(angle) * len,
        py + Math.sin(angle) * len
      );
      ctx.stroke();
    });
  }

  // Tiny sunlit wildflowers & clover dots sprinkled in the paint
  for (let i = 0; i < 65; i++) {
    const fx = rng() * size;
    const fy = rng() * size;
    const r = 1.6 + rng() * 2.2;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(252, 246, 206, 0.72)' : 'rgba(182, 219, 108, 0.65)';
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return { albedo: canvas, height, roughness, normalStrength: 2.2 };
});

// 2. WOODLAND MOSS: rich velvety moss cushions with soft stippled highlights
registerTextureRecipe('woodland_moss', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const shadow: [number, number, number] = [44, 83, 49];
  const velvet: [number, number, number] = [74, 128, 66];
  const bright: [number, number, number] = [132, 174, 82];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 9, 211, 0.8);
      const f = tileableFbm(u, v, 14, 4, 307);
      const cushion = Math.max(0, 1 - w.f1 * 1.35);
      let c = mixRgb(shadow, velvet, cushion * 0.75 + f * 0.35);
      c = mixRgb(c, bright, Math.max(0, cushion * f - 0.25) * 1.45);
      const idx = y * size + x;
      height[idx] = cushion * 0.7 + f * 0.3;
      roughness[idx] = 0.88 + (1 - cushion) * 0.1;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const rng = mulberry32(991);
  for (let i = 0; i < 480; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 2 + rng() * 4.5;
    ctx.fillStyle =
      rng() > 0.55 ? 'rgba(138, 181, 86, 0.35)' : 'rgba(38, 74, 42, 0.35)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return { albedo: canvas, height, roughness, normalStrength: 3.1 };
});

// 3. COBBLE PATH: warm sandy earth embedded with hand-painted stepping stones
registerTextureRecipe('cobble_path', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const dirtDark: [number, number, number] = [148, 114, 79];
  const dirtWarm: [number, number, number] = [202, 168, 122];

  const stoneTones: Array<[number, number, number]> = [
    [224, 206, 173],
    [206, 186, 152],
    [194, 174, 146],
    [216, 194, 155],
    [186, 178, 160],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 7, 523, 0.72);
      const grain = tileableFbm(u, v, 16, 4, 613);
      const edge = w.f2 - w.f1;
      const isStone = edge > 0.14 && w.cellId > 0.22;

      let c = mixRgb(dirtDark, dirtWarm, grain);
      let h = grain * 0.28;
      let r = 0.88;

      if (isStone) {
        const bevel = Math.min(1, (edge - 0.14) / 0.14);
        const stoneBase = stoneTones[Math.floor(w.cellId * stoneTones.length) % stoneTones.length];
        // Subtle painterly top-left sunlit highlight on each stepping stone
        const highlight = Math.max(-0.15, Math.min(0.22, (-w.dx - w.dy) * 0.28));
        const litStone: [number, number, number] = [
          stoneBase[0] * (1 + highlight) + (grain - 0.5) * 18,
          stoneBase[1] * (1 + highlight) + (grain - 0.5) * 16,
          stoneBase[2] * (1 + highlight) + (grain - 0.5) * 14,
        ];
        c = mixRgb(dirtDark, litStone, bevel);
        h = 0.32 + Math.sqrt(bevel) * 0.62 + (grain - 0.5) * 0.06;
        r = 0.72 + (1 - bevel) * 0.16;
      }

      const idx = y * size + x;
      height[idx] = h;
      roughness[idx] = r;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 4.0 };
});

// 4. RIVER PEBBLES: smooth multi-toned stream stones for carved turquoise channels
registerTextureRecipe('river_pebbles', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const sand: [number, number, number] = [118, 128, 118];
  const palettes: Array<[number, number, number]> = [
    [136, 152, 154],
    [164, 152, 128],
    [188, 184, 166],
    [104, 119, 122],
    [154, 134, 108],
    [126, 146, 138],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wBig = tileableWorley(u, v, 10, 709, 0.8);
      const wSmall = tileableWorley(u, v, 20, 811, 0.82);
      const n = tileableFbm(u, v, 12, 3, 907);

      const eBig = wBig.f2 - wBig.f1;
      const eSmall = wSmall.f2 - wSmall.f1;

      let c = mixRgb(sand, [148, 156, 142], n);
      let h = 0.18 + n * 0.12;
      let r = 0.55;

      if (eBig > 0.08) {
        const dome = Math.min(1, (eBig - 0.08) / 0.2);
        const col = palettes[Math.floor(wBig.cellId * palettes.length) % palettes.length];
        const shade = 0.86 + dome * 0.22;
        c = mixRgb(sand, [col[0] * shade, col[1] * shade, col[2] * shade], Math.min(1, dome * 1.4));
        h = 0.25 + Math.sqrt(dome) * 0.72;
        r = 0.35 + (1 - dome) * 0.25;
      } else if (eSmall > 0.1) {
        const dome = Math.min(1, (eSmall - 0.1) / 0.18);
        const col = palettes[Math.floor(wSmall.cellId * palettes.length) % palettes.length];
        c = mixRgb(sand, col, dome);
        h = 0.22 + dome * 0.4;
        r = 0.42;
      }

      const idx = y * size + x;
      height[idx] = h;
      roughness[idx] = r;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 3.8 };
});

// 5. CLIFF EARTH: warm painterly terracotta & stone for steep sculpted slopes
registerTextureRecipe('cliff_earth', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const umber: [number, number, number] = [112, 74, 52];
  const sienna: [number, number, number] = [166, 114, 76];
  const ochre: [number, number, number] = [196, 152, 108];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = tileableFbm(u * 0.5, v * 2.0, 6, 4, 1013);
      const detail = tileableFbm(u, v, 18, 3, 1091);
      const band = Math.sin((v * 5.0 + strata * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      let c = mixRgb(umber, sienna, band);
      c = mixRgb(c, ochre, Math.max(0, detail - 0.48) * 1.2);
      const idx = y * size + x;
      height[idx] = band * 0.55 + detail * 0.45;
      roughness[idx] = 0.88 + detail * 0.1;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 3.4 };
});

// 6. EARTH CUTAWAY: iconic layered terracotta soil, embedded stones, dangling roots & golden motes!
registerTextureRecipe('earth_cutaway', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const layerColors: Array<[number, number, number]> = [
    [118, 78, 50],   // Top dark loam right under grass
    [168, 116, 76],  // Warm terracotta band
    [206, 162, 114], // Sandy ochre clay
    [144, 92, 60],   // Rich sienna
    [102, 64, 44],   // Deep umber base
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = top rim, 1 = bottom
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave = (tileableFbm(u, v * 0.5, 4, 3, 1201) - 0.5) * 0.16;
      const detail = tileableFbm(u, v, 16, 4, 1277);
      const pos = Math.max(0, Math.min(0.999, v + wave));
      const scaled = pos * (layerColors.length - 1);
      const i0 = Math.floor(scaled);
      const i1 = Math.min(layerColors.length - 1, i0 + 1);
      const frac = scaled - i0;
      const smoothFrac = frac * frac * (3 - 2 * frac);

      let c = mixRgb(layerColors[i0], layerColors[i1], smoothFrac);
      // Painterly brush variation
      c = [
        c[0] + (detail - 0.5) * 24,
        c[1] + (detail - 0.5) * 18,
        c[2] + (detail - 0.5) * 14,
      ];

      // Embedded rounded pebbles in cutaway strata
      const w = tileableWorley(u, v, 8, 1321, 0.8);
      let h = 0.4 + detail * 0.3;
      if (w.f1 < 0.2 && w.cellId > 0.62 && v > 0.14 && v < 0.92) {
        const dome = 1 - w.f1 / 0.2;
        const stoneCol: [number, number, number] =
          w.cellId > 0.8 ? [184, 174, 152] : [132, 122, 108];
        c = mixRgb(c, stoneCol, Math.min(1, dome * 1.6));
        h = 0.6 + dome * 0.4;
      }

      const idx = y * size + x;
      height[idx] = h;
      roughness[idx] = 0.88;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Hand-painted overhanging mossy turf shadow right along top seam
  const grad = ctx.createLinearGradient(0, 0, 0, size * 0.12);
  grad.addColorStop(0, 'rgba(64, 96, 46, 0.85)');
  grad.addColorStop(0.55, 'rgba(72, 46, 28, 0.45)');
  grad.addColorStop(1, 'rgba(72, 46, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size * 0.12);

  // Dangling storybook tree roots near the top edge
  const rng = mulberry32(1453);
  for (let i = 0; i < 18; i++) {
    const rx = rng() * size;
    const len = size * (0.14 + rng() * 0.22);
    ctx.strokeStyle = 'rgba(92, 54, 32, 0.82)';
    ctx.lineWidth = 3.2 + rng() * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    const midX = rx + (rng() - 0.5) * 28;
    const endX = midX + (rng() - 0.5) * 34;
    ctx.bezierCurveTo(rx, len * 0.35, midX, len * 0.68, endX, len);
    ctx.stroke();

    // Small root branch
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(midX, len * 0.58);
    ctx.lineTo(midX + (rng() > 0.5 ? 16 : -16), len * 0.82);
    ctx.stroke();
  }

  // Subtle warm glowing mineral flecks as seen in Georgia's concept art
  for (let i = 0; i < 24; i++) {
    const gx = rng() * size;
    const gy = size * (0.2 + rng() * 0.72);
    const r = 2 + rng() * 3.5;
    const rad = ctx.createRadialGradient(gx, gy, 0.5, gx, gy, r * 2.2);
    rad.addColorStop(0, 'rgba(255, 224, 152, 0.85)');
    rad.addColorStop(1, 'rgba(255, 198, 108, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(gx, gy, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return { albedo: canvas, height, roughness, normalStrength: 3.6 };
});

// 7. WOOD BARK: warm chestnut tree bark with vertical painterly ridges
registerTextureRecipe('wood_bark', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const dark: [number, number, number] = [88, 56, 36];
  const warm: [number, number, number] = [142, 95, 62];
  const hi: [number, number, number] = [174, 126, 86];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ridge = tileableFbm(u * 3.0, v * 0.6, 6, 4, 1601);
      const fine = tileableFbm(u * 2.0, v, 16, 3, 1657);
      let c = mixRgb(dark, warm, ridge);
      c = mixRgb(c, hi, Math.max(0, ridge - 0.62) * 1.8);
      const idx = y * size + x;
      height[idx] = ridge * 0.75 + fine * 0.25;
      roughness[idx] = 0.86 + (1 - ridge) * 0.1;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 4.2 };
});

// 8. TIMBER PLANKS: cozy storybook honey-walnut wood planks for bridges & props
registerTextureRecipe('timber_planks', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const dark: [number, number, number] = [124, 82, 48];
  const honey: [number, number, number] = [184, 134, 84];
  const light: [number, number, number] = [212, 166, 112];

  const plankCount = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankF = (v * plankCount) % 1;
    const plankIdx = Math.floor(v * plankCount);
    const seam = plankF < 0.045 || plankF > 0.955 ? 0 : 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = tileableFbm(u * 0.8, v * 4.0, 8, 4, 1733 + plankIdx * 19);
      const plankTint = ((plankIdx * 37) % 10) / 10 - 0.5;
      let c = mixRgb(dark, honey, 0.35 + grain * 0.65 + plankTint * 0.15);
      c = mixRgb(c, light, Math.max(0, grain - 0.65) * 1.4);
      if (seam === 0) {
        c = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55];
      }
      const idx = y * size + x;
      height[idx] = seam ? 0.6 + grain * 0.35 : 0.1;
      roughness[idx] = 0.74 + (1 - grain) * 0.16;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 3.0 };
});

// 9. MOSSY STONE: weathered painted granite boulders
registerTextureRecipe('mossy_stone', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);

  const deep: [number, number, number] = [110, 118, 114];
  const warmStone: [number, number, number] = [166, 170, 158];
  const highlight: [number, number, number] = [204, 206, 194];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 6, 1871, 0.75);
      const n = tileableFbm(u, v, 12, 4, 1901);
      const facet = Math.min(1, (w.f2 - w.f1) * 1.8);
      let c = mixRgb(deep, warmStone, facet * 0.6 + n * 0.45);
      c = mixRgb(c, highlight, Math.max(0, n - 0.62) * 1.6);
      const idx = y * size + x;
      height[idx] = facet * 0.55 + n * 0.45;
      roughness[idx] = 0.82 + (1 - facet) * 0.14;
      img.data[idx * 4] = clampByte(c[0]);
      img.data[idx * 4 + 1] = clampByte(c[1]);
      img.data[idx * 4 + 2] = clampByte(c[2]);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { albedo: canvas, height, roughness, normalStrength: 3.5 };
});

// 10. FOLIAGE LEAF: painterly leaf cluster texture for trees & bushes
registerTextureRecipe('foliage_leaf', (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5D9447';
  ctx.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = tileableFbm(x / size, y / size, 12, 3, 2029);
      height[y * size + x] = n;
      roughness[y * size + x] = 0.78 + n * 0.14;
    }
  }

  const rng = mulberry32(2111);
  const leafPalette = [
    '#3F733B',
    '#4E8842',
    '#6BA349',
    '#89BC56',
    '#A8CE66',
  ];

  for (let i = 0; i < 420; i++) {
    const lx = rng() * size;
    const ly = rng() * size;
    const rx = 8 + rng() * 14;
    const ry = 6 + rng() * 10;
    const rot = rng() * Math.PI * 2;
    const color = leafPalette[Math.floor(rng() * leafPalette.length)];
    drawWrappedStroke(size, (ox, oy) => {
      const px = lx + ox;
      const py = ly + oy;
      if (px < -24 || px > size + 24 || py < -24 || py > size + 24) return;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  return { albedo: canvas, height, roughness, normalStrength: 2.5 };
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
