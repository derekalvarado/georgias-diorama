import { mulberry32, tileableFbm, tileableWorley } from './noise';
import { painterlyKit as K, registerTextureRecipe, type PainterlyRGB as RGB } from './painterlyTextures';

/**
 * Winter Wonderland painterly recipes. Same gouache approach as the woodland set
 * (posterized value bands, hand-placed dabs, inked forms, luminance-baked relief),
 * in a cool palette: blue-lavender shadows, warm cream highlights, no dark cracks.
 */

const SNOW_TONES: RGB[] = [
  [176, 190, 222],
  [204, 216, 238],
  [230, 238, 248],
  [250, 252, 255],
];

// 1. FRESH SNOW: soft drifts with lavender shadow pools and sparkle flecks
registerTextureRecipe('fresh_snow', (size) => {
  const s = K.createSurface(size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = tileableFbm(u, v, 3, 3, 3101);
      const mid = tileableFbm(u, v, 7, 2, 3137);
      const t = K.posterize(0.35 + broad * 0.6 + mid * 0.25, 4, 0.24);
      K.setPixel(s, y * size + x, K.ramp(SNOW_TONES, t), t, 0.8 + mid * 0.1);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(3163);
  // Wind-sculpted drift scallops: a shadow crescent with a lit cap above it
  for (let i = 0; i < 46; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 10 + rng() * 16;
    const ry = 3 + rng() * 4;
    const rot = (rng() - 0.5) * 0.5;
    K.paintDab(s, cx, cy + ry * 0.8, rx, ry, rot, K.rgba([168, 178, 214], 0.3));
    K.paintDab(s, cx - 1, cy - ry * 0.2, rx * 0.9, ry * 0.8, rot, K.rgba([252, 252, 250], 0.75));
  }
  // Warm cream sun-kissed patches
  for (let i = 0; i < 24; i++) {
    K.paintDab(s, rng() * size, rng() * size, 8 + rng() * 12, 5 + rng() * 6, rng() * Math.PI, K.rgba([255, 246, 232], 0.35));
  }
  // Sparkle flecks
  for (let i = 0; i < 260; i++) {
    const tone: RGB = rng() > 0.4 ? [255, 255, 255] : [196, 222, 255];
    K.paintDab(s, rng() * size, rng() * size, 0.6 + rng() * 0.6, 0.6 + rng() * 0.6, 0, K.rgba(tone, 0.85));
  }

  K.bakeLuminanceIntoHeight(s, 0.55);
  return K.finishSurface(s, 1.4);
});

// 2. FROSTED MOSS: sage velvet cushions with white frost on their sunlit tops
registerTextureRecipe('frosted_moss', (size) => {
  const s = K.createSurface(size);
  const tones: RGB[] = [
    [78, 104, 86],
    [108, 136, 108],
    [146, 170, 138],
    [198, 214, 196],
  ];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 8, 3211, 1.0);
      const f = tileableFbm(u, v, 14, 3, 3229);
      const r = 0.48 + w.cellId * 0.2;
      const dome = Math.sqrt(K.clamp01(1 - (w.f1 * w.f1) / (r * r)));
      const light = K.clamp01(dome * 0.75 + (-w.dx - w.dy) * 0.3 + (f - 0.5) * 0.2);
      const crevice = 1 - K.smoothstep(0.04, 0.22, dome);
      const t = K.posterize(light, 4, 0.2) * (1 - crevice * 0.55);
      let c = K.ramp(tones, t);
      // Frost settles on the lit crowns
      const frost = K.smoothstep(0.62, 0.85, light) * (0.55 + f * 0.45);
      c = K.mixRgb(c, [242, 246, 250], frost * 0.8);
      K.setPixel(s, y * size + x, c, dome * 0.8 + f * 0.2, 0.9);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  const rng = mulberry32(3251);
  for (let i = 0; i < 520; i++) {
    const light = rng() > 0.35;
    K.paintDab(
      s,
      rng() * size,
      rng() * size,
      0.7 + rng() * 1.4,
      0.7 + rng() * 1.2,
      0,
      light ? K.rgba([246, 250, 255], 0.7) : K.rgba([62, 86, 72], 0.35)
    );
  }
  K.bakeLuminanceIntoHeight(s, 0.45);
  return K.finishSurface(s, 2.2);
});

// 3. SNOWY COBBLE: packed, footprinted snow with warm cobbles peeking through
registerTextureRecipe('snowy_cobble', (size) => {
  const s = K.createSurface(size);
  const packed: RGB[] = [
    [196, 196, 208],
    [222, 222, 230],
    [240, 240, 244],
  ];
  const stoneTones: RGB[] = [
    [204, 184, 154],
    [186, 168, 142],
    [176, 172, 162],
    [214, 196, 162],
  ];
  const ink: RGB = [112, 96, 84];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w = tileableWorley(u, v, 7, 3301, 0.72);
      const grain = tileableFbm(u, v, 12, 3, 3323);
      const edge = w.f2 - w.f1;
      // Only some cobbles poke through the snow
      const isStone = edge > 0.16 && w.cellId > 0.45;
      let c = K.ramp(packed, K.posterize(grain, 3, 0.25));
      let h = 0.3 + grain * 0.2;
      if (isStone) {
        const bevel = Math.min(1, (edge - 0.16) / 0.12);
        const base = stoneTones[Math.floor(w.cellId * 97) % stoneTones.length];
        const hl = Math.max(-0.15, Math.min(0.2, (-w.dx - w.dy) * 0.28));
        let stone = K.scaleRgb(base, 1 + hl);
        // Snow cap on the top-left of each stone
        stone = K.mixRgb(stone, [246, 248, 252], K.smoothstep(0.05, 0.25, -w.dy) * 0.75);
        c = K.mixRgb(ink, stone, K.smoothstep(0, 0.35, bevel));
        h = 0.4 + Math.sqrt(bevel) * 0.5;
      }
      K.setPixel(s, y * size + x, c, h, isStone ? 0.75 : 0.85);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);

  // Little boot-print dents
  const rng = mulberry32(3343);
  for (let i = 0; i < 20; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    K.paintDab(s, cx, cy, 4, 7, 0.2, K.rgba([176, 180, 204], 0.45));
    K.paintDab(s, cx - 1, cy - 1, 3, 5.5, 0.2, K.rgba([214, 216, 232], 0.5));
  }
  K.bakeLuminanceIntoHeight(s, 0.35);
  return K.finishSurface(s, 3.2);
});

// 4. ICY PEBBLES: cool slate stones with frosted caps for the frozen pond bed
registerTextureRecipe('icy_pebbles', (size) => {
  const s = K.createSurface(size);
  const bed: RGB[] = [
    [120, 140, 158],
    [144, 164, 180],
    [170, 188, 202],
  ];
  const ink: RGB = [78, 96, 116];
  const palettes: RGB[] = [
    [168, 184, 198],
    [196, 204, 212],
    [150, 168, 186],
    [186, 196, 210],
    [140, 156, 176],
  ];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u, v, 6, 3, 3401);
      K.setPixel(s, y * size + x, K.ramp(bed, K.posterize(n, 3, 0.25)), 0.15 + n * 0.1, 0.5);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);
  const rng = mulberry32(3413);
  const grid = 6;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const cx = ((gx + 0.5 + (rng() - 0.5) * 0.6) / grid) * size;
      const cy = ((gy + 0.5 + (rng() - 0.5) * 0.6) / grid) * size;
      const rx = (size / grid) * (0.3 + rng() * 0.14);
      const ry = rx * (0.65 + rng() * 0.3);
      K.paintPebble(s, cx, cy, rx, ry, rng() * Math.PI, K.jitterRgb(palettes[Math.floor(rng() * palettes.length)], rng, 0.1), ink);
      K.paintDab(s, cx - rx * 0.2, cy - ry * 0.35, rx * 0.55, ry * 0.3, -0.2, K.rgba([244, 248, 252], 0.8));
    }
  }
  for (let i = 0; i < 60; i++) {
    const r = 2 + rng() * 3;
    K.paintPebble(s, rng() * size, rng() * size, r, r * 0.8, rng() * Math.PI, K.jitterRgb(palettes[Math.floor(rng() * palettes.length)], rng, 0.12), ink);
  }
  K.bakeLuminanceIntoHeight(s, 0.9);
  for (let i = 0; i < size * size; i++) s.roughness[i] = 0.5 - s.height[i] * 0.25;
  return K.finishSurface(s, 2.6);
});

// 5. FROSTY CLIFF: cool stone strata with snow piled on every ledge
registerTextureRecipe('frosty_cliff', (size) => {
  const s = K.createSurface(size);
  const bands: RGB[] = [
    [130, 128, 140],
    [158, 154, 162],
    [116, 112, 126],
    [146, 140, 150],
  ];
  const inkCol: RGB = [76, 72, 92];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave = (tileableFbm(u, v, 3, 3, 3501) - 0.5) * 0.22;
      const detail = tileableFbm(u, v, 10, 3, 3517);
      const streak = tileableFbm(u, v * 4, 4, 2, 3529);
      const pos = (((v + wave) % 1) + 1) % 1;
      const st = K.strataColor(bands, pos, detail, streak);
      let c = K.mixRgb(st.color, inkCol, st.ink * 0.7);
      // A thick snow lip sits right on top of each ledge
      const snowLip = st.lip > 0 ? K.smoothstep(0.1, 0.5, st.lip + detail * 0.3) : 0;
      c = K.mixRgb(c, [242, 246, 252], snowLip * 0.95);
      K.setPixel(s, y * size + x, c, 0.5 + snowLip * 0.4 - st.ink * 0.4 + detail * 0.15, 0.88);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);
  const rng = mulberry32(3541);
  for (let i = 0; i < 40; i++) {
    K.paintDab(s, rng() * size, rng() * size, 3 + rng() * 6, 1.5 + rng() * 2, (rng() - 0.5) * 0.3, K.rgba([246, 250, 255], 0.7));
  }
  K.bakeLuminanceIntoHeight(s, 0.4);
  return K.finishSurface(s, 2.4);
});

// 6. PERMAFROST CUTAWAY: thick snow blanket over frozen earth, pebbles, icicles &
// cool blue frost motes. Tiles horizontally; v=0 is the snowy rim.
registerTextureRecipe('permafrost_cutaway', (size) => {
  const s = K.createSurface(size);
  const bands: RGB[] = [
    [118, 96, 86],
    [150, 124, 106],
    [174, 152, 132],
    [128, 108, 98],
  ];
  const inkCol: RGB = [72, 58, 58];
  const snowDepth = 0.17;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave = (tileableFbm(u, v * 0.5, 2, 3, 3601) - 0.5) * 0.2;
      const detail = tileableFbm(u, v, 12, 3, 3617);
      const streak = tileableFbm(u, v * 4, 3, 2, 3631);
      const pos = K.clamp01(v * 0.98 + wave + 0.01);
      const st = K.strataColor(bands, pos, detail, streak);
      let c = st.color;
      if (st.band > 0) {
        c = K.mixRgb(c, [214, 214, 226], st.lip * 0.4);
        c = K.mixRgb(c, inkCol, st.ink * 0.75);
      }
      // Frost creeps into the upper soil
      c = K.mixRgb(c, [206, 214, 232], (1 - K.smoothstep(snowDepth, snowDepth + 0.25, v)) * 0.35);
      K.setPixel(s, y * size + x, c, 0.5 + st.lip * 0.25 - st.ink * 0.35 + detail * 0.2, 0.9);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);
  const rng = mulberry32(3643);

  for (let i = 0; i < 16; i++) {
    const r = 4 + rng() * 7;
    const py = size * (0.32 + rng() * 0.62);
    const tone: RGB = rng() > 0.5 ? [196, 196, 204] : [156, 150, 158];
    K.paintPebble(s, rng() * size, py, r, r * (0.68 + rng() * 0.25), (rng() - 0.5) * 0.6, K.jitterRgb(tone, rng, 0.12), inkCol, false);
  }
  // Cool glinting frost motes
  for (let i = 0; i < 14; i++) {
    const gx = rng() * size;
    const gy = size * (0.3 + rng() * 0.65);
    const r = 1.2 + rng() * 1.6;
    K.forEachWrap(size, gx, gy, r * 3, (px, py) => {
      const rad = s.ctx.createRadialGradient(px, py, 0.3, px, py, r * 2.6);
      rad.addColorStop(0, 'rgba(240, 250, 255, 0.95)');
      rad.addColorStop(0.35, 'rgba(180, 220, 255, 0.5)');
      rad.addColorStop(1, 'rgba(160, 200, 255, 0)');
      s.ctx.fillStyle = rad;
      s.ctx.beginPath();
      s.ctx.arc(px, py, r * 2.6, 0, Math.PI * 2);
      s.ctx.fill();
    }, false);
  }

  // Snow blanket: soft shadow under it, then a scalloped, drippy lower edge
  const shadow = s.ctx.createLinearGradient(0, size * snowDepth, 0, size * (snowDepth + 0.08));
  shadow.addColorStop(0, 'rgba(70, 70, 110, 0.45)');
  shadow.addColorStop(1, 'rgba(70, 70, 110, 0)');
  s.ctx.fillStyle = shadow;
  s.ctx.fillRect(0, size * snowDepth, size, size * 0.08);

  const grad = s.ctx.createLinearGradient(0, 0, 0, size * snowDepth);
  grad.addColorStop(0, 'rgba(252, 253, 255, 1)');
  grad.addColorStop(0.7, 'rgba(226, 234, 248, 1)');
  grad.addColorStop(1, 'rgba(196, 206, 232, 1)');
  s.ctx.fillStyle = grad;
  s.ctx.fillRect(0, 0, size, size * snowDepth * 0.82);
  for (let i = 0; i < 18; i++) {
    const bx = (i / 18) * size + rng() * 6;
    K.paintDab(s, bx, size * snowDepth * 0.8, 9 + rng() * 6, 5 + rng() * 4, 0, K.rgba([212, 222, 242], 1), false);
  }
  // Icicles hanging from the blanket
  for (let i = 0; i < 26; i++) {
    const ix = rng() * size;
    const top = size * snowDepth * (0.85 + rng() * 0.1);
    const len = 6 + rng() * 16;
    const w = 1.6 + rng() * 2;
    K.forEachWrap(size, ix, top, len, (px) => {
      s.ctx.fillStyle = K.rgba([210, 232, 248], 0.95);
      s.ctx.beginPath();
      s.ctx.moveTo(px - w, top);
      s.ctx.lineTo(px + w, top);
      s.ctx.lineTo(px, top + len);
      s.ctx.closePath();
      s.ctx.fill();
      s.ctx.fillStyle = K.rgba([255, 255, 255], 0.9);
      s.ctx.fillRect(px - w * 0.5, top, w * 0.4, len * 0.6);
    }, false);
  }
  // Sparkle on the blanket top
  for (let i = 0; i < 70; i++) {
    K.paintDab(s, rng() * size, rng() * size * snowDepth * 0.7, 0.7, 0.7, 0, K.rgba([255, 255, 255], 0.9), false);
  }

  K.bakeLuminanceIntoHeight(s, 0.45);
  return K.finishSurface(s, 2.4);
});

// 7. BIRCH BARK: creamy white bark with soft grey lenticel dashes (no harsh black)
registerTextureRecipe('birch_bark', (size) => {
  const s = K.createSurface(size);
  const tones: RGB[] = [
    [206, 204, 200],
    [228, 226, 220],
    [242, 240, 234],
    [252, 250, 246],
  ];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u * 4, v, 4, 3, 3701);
      const t = K.posterize(n, 4, 0.2);
      K.setPixel(s, y * size + x, K.ramp(tones, t), t, 0.85);
    }
  }
  s.ctx.putImageData(s.img, 0, 0);
  const rng = mulberry32(3719);
  for (let i = 0; i < 70; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const len = 6 + rng() * 18;
    K.paintDab(s, cx, cy, len, 1.2 + rng() * 1.4, (rng() - 0.5) * 0.12, K.rgba([96, 92, 96], 0.55 + rng() * 0.25));
  }
  for (let i = 0; i < 30; i++) {
    K.paintDab(s, rng() * size, rng() * size, 4 + rng() * 6, 3 + rng() * 4, 0, K.rgba([222, 196, 170], 0.35));
  }
  K.bakeLuminanceIntoHeight(s, 0.4);
  return K.finishSurface(s, 1.8);
});
