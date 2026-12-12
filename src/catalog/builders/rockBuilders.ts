import * as THREE from 'three';
import { getPBRTextures } from '../../engine/textures/painterlyTextures';
import { mulberry32 } from '../../engine/textures/noise';

/**
 * Chunky faceted storybook rocks.
 *
 * Every rock starts as a low-detail icosahedron, gets its shared corners jittered,
 * then is "chiselled" by a few cutting planes so it reads as a blocky stone with
 * big flat facets instead of a smooth egg. Up-facing facets are split into a
 * second material group and wear a moss cap, so a rock is a single mesh with
 * two draw calls and roughly 40-80 triangles.
 */

export interface FacetedRockOptions {
  /** Approximate radius in world units before stretch */
  radius: number;
  seed: number;
  /** Per-axis stretch applied to the unit shape (x, y, z) */
  stretch?: [number, number, number];
  /** Icosahedron subdivision: 0 = very blocky (20 faces), 1 = chunky (80 faces) */
  detail?: number;
  /** Random corner displacement, as a fraction of radius */
  jitter?: number;
  /** Number of random chisel planes slicing flat facets into the sides */
  chisel?: number;
  /** Slice a broad flat top (great for moss caps and stacking) */
  flatTop?: boolean;
  /** Facets whose normal.y exceeds this get moss. > 1 disables moss. */
  mossThreshold?: number;
  /** Multiplier tint for the stone (keeps texture detail, shifts hue) */
  stoneTint?: THREE.ColorRepresentation;
  /** How far the base sinks below y = 0 so it looks settled into the turf */
  sink?: number;
}

let stoneMaterial: THREE.MeshStandardMaterial | null = null;
let mossMaterial: THREE.MeshStandardMaterial | null = null;

/** Rock materials are shared across every rock so the iPad keeps one shader + texture set. */
export function getRockMaterials(): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  if (!stoneMaterial || !mossMaterial) {
    const stoneTex = getPBRTextures('mossy_stone');
    const mossTex = getPBRTextures('woodland_moss');
    stoneMaterial = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.9,
      vertexColors: true,
      flatShading: true,
    });
    mossMaterial = new THREE.MeshStandardMaterial({
      map: mossTex.map,
      normalMap: mossTex.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.95,
      vertexColors: true,
      flatShading: true,
    });
  }
  return [stoneMaterial, mossMaterial];
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();

export function makeFacetedRockGeometry(opts: FacetedRockOptions): THREE.BufferGeometry {
  const {
    radius,
    seed,
    stretch = [1, 0.72, 1],
    detail = 1,
    jitter = 0.16,
    chisel = 3,
    flatTop = true,
    mossThreshold = 0.62,
    stoneTint = '#FFFFFF',
    sink = 0.06,
  } = opts;
  const rng = mulberry32(seed * 7919 + 13);
  const base = new THREE.IcosahedronGeometry(1, detail);
  const src = base.getAttribute('position') as THREE.BufferAttribute;
  const count = src.count;
  const pts: THREE.Vector3[] = [];

  // 1. Jitter shared corners consistently (geometry is non-indexed, so key by position)
  const offsets = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(src, i);
    const key = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;
    let f = offsets.get(key);
    if (f === undefined) {
      f = 1 + (rng() - 0.5) * 2 * jitter;
      offsets.set(key, f);
    }
    p.multiplyScalar(f);
    p.set(p.x * stretch[0], p.y * stretch[1], p.z * stretch[2]);
    pts.push(p);
  }
  base.dispose();

  // 2. Chisel: project anything past a random plane back onto it -> big flat facets
  const planes: Array<{ n: THREE.Vector3; keep: number }> = [];
  if (flatTop) {
    planes.push({
      n: new THREE.Vector3((rng() - 0.5) * 0.35, 1, (rng() - 0.5) * 0.35).normalize(),
      keep: 0.7 + rng() * 0.12,
    });
  }
  for (let k = 0; k < chisel; k++) {
    const theta = rng() * Math.PI * 2;
    const tilt = (rng() - 0.35) * 0.9; // mostly sideways, a little up or down
    planes.push({
      n: new THREE.Vector3(Math.cos(theta), tilt, Math.sin(theta)).normalize(),
      keep: 0.74 + rng() * 0.14,
    });
  }
  for (const plane of planes) {
    let maxDot = -Infinity;
    for (const p of pts) maxDot = Math.max(maxDot, p.dot(plane.n));
    const d = maxDot * plane.keep;
    for (const p of pts) {
      const over = p.dot(plane.n) - d;
      if (over > 0) p.addScaledVector(plane.n, -over);
    }
  }

  // 3. Flat base, then rest it on y = 0 with a little sink
  let minY = Infinity;
  for (const p of pts) minY = Math.min(minY, p.y);
  const floor = minY * 0.55;
  for (const p of pts) {
    if (p.y < floor) p.y = floor;
  }
  for (const p of pts) {
    p.y -= floor;
    p.multiplyScalar(radius);
    p.y -= sink * radius;
  }

  // 4. Emit triangles, sorted stone-first then moss, with flat normals + box UVs
  const tint = new THREE.Color(stoneTint);
  const stone: number[][] = [[], [], [], []]; // pos, normal, uv, color
  const moss: number[][] = [[], [], [], []];
  const col = new THREE.Color();
  const uvScale = 0.75;
  for (let i = 0; i < count; i += 3) {
    _a.copy(pts[i]);
    _b.copy(pts[i + 1]);
    _c.copy(pts[i + 2]);
    _ab.subVectors(_b, _a);
    _ac.subVectors(_c, _a);
    _n.crossVectors(_ab, _ac);
    const area = _n.length();
    if (area < 1e-6 * radius * radius) continue; // collapsed by chiselling
    _n.divideScalar(area);

    const isMoss = _n.y > mossThreshold + (rng() - 0.5) * 0.18;
    const out = isMoss ? moss : stone;
    const shade = 0.9 + rng() * 0.14;
    if (isMoss) {
      col.setRGB(0.92 * shade, 1.0 * shade, 0.82 * shade);
    } else {
      col.copy(tint).multiplyScalar(shade);
    }

    const ax = Math.abs(_n.x);
    const ay = Math.abs(_n.y);
    const az = Math.abs(_n.z);
    for (const v of [_a, _b, _c]) {
      out[0].push(v.x, v.y, v.z);
      out[1].push(_n.x, _n.y, _n.z);
      if (ay >= ax && ay >= az) out[2].push(v.x * uvScale, v.z * uvScale);
      else if (ax >= az) out[2].push(v.z * uvScale, v.y * uvScale);
      else out[2].push(v.x * uvScale, v.y * uvScale);
      out[3].push(col.r, col.g, col.b);
    }
  }

  const geo = new THREE.BufferGeometry();
  const stoneVerts = stone[0].length / 3;
  const mossVerts = moss[0].length / 3;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...stone[0], ...moss[0]], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([...stone[1], ...moss[1]], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...stone[2], ...moss[2]], 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute([...stone[3], ...moss[3]], 3));
  geo.addGroup(0, stoneVerts, 0);
  if (mossVerts > 0) geo.addGroup(stoneVerts, mossVerts, 1);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

export function makeFacetedRock(opts: FacetedRockOptions): THREE.Mesh {
  const mesh = new THREE.Mesh(makeFacetedRockGeometry(opts), getRockMaterials());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface RockPlacement extends FacetedRockOptions {
  x: number;
  z: number;
  y?: number;
  rotY?: number;
  tiltX?: number;
  tiltZ?: number;
}

function placeRocks(root: THREE.Group, rocks: RockPlacement[]): void {
  for (const r of rocks) {
    const mesh = makeFacetedRock(r);
    mesh.position.set(r.x, r.y ?? 0, r.z);
    mesh.rotation.set(r.tiltX ?? 0, r.rotY ?? 0, r.tiltZ ?? 0);
    root.add(mesh);
  }
}

// ─── Catalog builders ────────────────────────────────────────────────────────

/** One big chunky mossy boulder with a little buddy. Replaces the old egg. */
export function buildMossyBoulder(seed: number): THREE.Group {
  const rng = mulberry32(seed + 801);
  const root = new THREE.Group();
  placeRocks(root, [
    {
      x: 0,
      z: 0,
      radius: 0.5,
      seed,
      stretch: [1.08, 0.78, 0.92],
      chisel: 4,
      rotY: rng() * Math.PI * 2,
    },
    {
      x: 0.46,
      z: 0.26,
      radius: 0.2,
      seed: seed + 17,
      stretch: [1, 0.7, 0.9],
      detail: 0,
      chisel: 2,
      mossThreshold: 0.75,
      rotY: rng() * Math.PI * 2,
    },
  ]);
  return root;
}

/** A tumbled pile: one hero boulder, two medium rocks, and a scatter of pebbles. */
export function buildBoulderPile(seed: number): THREE.Group {
  const rng = mulberry32(seed + 1201);
  const root = new THREE.Group();
  const jitter = (v: number) => v + (rng() - 0.5) * 0.08;
  placeRocks(root, [
    { x: jitter(-0.1), z: jitter(-0.05), radius: 0.46, seed, stretch: [1.05, 0.9, 0.95], chisel: 4, rotY: rng() * 6.28 },
    { x: jitter(0.42), z: jitter(0.2), radius: 0.3, seed: seed + 11, stretch: [1.1, 0.75, 0.9], chisel: 3, rotY: rng() * 6.28, tiltZ: -0.12 },
    { x: jitter(-0.5), z: jitter(0.32), radius: 0.26, seed: seed + 23, stretch: [0.95, 0.8, 1.1], chisel: 3, rotY: rng() * 6.28, tiltX: 0.1 },
    { x: jitter(0.18), z: jitter(-0.5), radius: 0.22, seed: seed + 37, stretch: [1, 0.85, 1], detail: 0, chisel: 2, rotY: rng() * 6.28 },
    { x: jitter(0.62), z: jitter(-0.18), radius: 0.11, seed: seed + 41, stretch: [1, 0.7, 1], detail: 0, chisel: 1, mossThreshold: 2, rotY: rng() * 6.28 },
    { x: jitter(-0.22), z: jitter(0.6), radius: 0.1, seed: seed + 53, stretch: [1.1, 0.65, 0.9], detail: 0, chisel: 1, mossThreshold: 2, rotY: rng() * 6.28 },
    { x: jitter(-0.68), z: jitter(-0.2), radius: 0.09, seed: seed + 59, stretch: [1, 0.7, 1], detail: 0, chisel: 1, mossThreshold: 2, rotY: rng() * 6.28 },
  ]);
  return root;
}

/** Tall leaning crag stones, like the old standing rocks at the edge of a wood. */
export function buildCraggySpires(seed: number): THREE.Group {
  const rng = mulberry32(seed + 1301);
  const root = new THREE.Group();
  placeRocks(root, [
    { x: 0, z: 0, radius: 0.3, seed, stretch: [0.85, 2.6, 0.7], chisel: 4, mossThreshold: 0.7, rotY: rng() * 6.28, tiltZ: 0.06 },
    { x: 0.32, z: 0.14, radius: 0.24, seed: seed + 7, stretch: [0.8, 2.0, 0.75], chisel: 3, mossThreshold: 0.7, rotY: rng() * 6.28, tiltZ: -0.16 },
    { x: -0.26, z: 0.22, radius: 0.2, seed: seed + 19, stretch: [0.9, 1.4, 0.8], chisel: 3, mossThreshold: 0.7, rotY: rng() * 6.28, tiltX: 0.12 },
    { x: 0.1, z: 0.42, radius: 0.13, seed: seed + 29, stretch: [1, 0.8, 1], detail: 0, chisel: 2, rotY: rng() * 6.28 },
    { x: -0.4, z: -0.12, radius: 0.1, seed: seed + 31, stretch: [1, 0.7, 1], detail: 0, chisel: 1, mossThreshold: 2, rotY: rng() * 6.28 },
  ]);
  return root;
}

/** Stacked flat slabs, like a little layered cliff shelf. Warmer sandstone tint. */
export function buildSlateLedge(seed: number): THREE.Group {
  const rng = mulberry32(seed + 1401);
  const root = new THREE.Group();
  const tint = '#F4E6CF';
  const slabs: RockPlacement[] = [];
  let y = 0;
  const layers = [
    { r: 0.58, h: 0.32 },
    { r: 0.46, h: 0.3 },
    { r: 0.32, h: 0.28 },
  ];
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i];
    slabs.push({
      x: (rng() - 0.5) * 0.14 - i * 0.06,
      z: (rng() - 0.5) * 0.14 - i * 0.04,
      y,
      radius: L.r,
      seed: seed + i * 13,
      stretch: [1.15, L.h, 0.95],
      detail: 1,
      jitter: 0.1,
      chisel: 5,
      mossThreshold: i === layers.length - 1 ? 0.6 : 0.8,
      stoneTint: tint,
      sink: 0.02,
      rotY: rng() * 0.6 - 0.3,
    });
    y += L.r * L.h * 0.95;
  }
  slabs.push({
    x: 0.58, z: 0.3, radius: 0.15, seed: seed + 71, stretch: [1.2, 0.45, 1], detail: 0,
    chisel: 2, mossThreshold: 2, stoneTint: tint, rotY: rng() * 6.28,
  });
  placeRocks(root, slabs);
  return root;
}

/** A spill of small chunky brook stones. Low and flat so they sit nicely in water too. */
export function buildBrookPebbles(seed: number): THREE.Group {
  const rng = mulberry32(seed + 1501);
  const root = new THREE.Group();
  const rocks: RockPlacement[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * 0.62;
    rocks.push({
      x: Math.cos(a) * d,
      z: Math.sin(a) * d,
      radius: 0.08 + rng() * 0.1,
      seed: seed + i * 17,
      stretch: [1 + rng() * 0.3, 0.45 + rng() * 0.2, 0.9],
      detail: rng() > 0.5 ? 1 : 0,
      jitter: 0.12,
      chisel: 2,
      mossThreshold: rng() > 0.6 ? 0.85 : 2,
      stoneTint: rng() > 0.5 ? '#E9EEF0' : '#F2EADF',
      sink: 0.1,
      rotY: rng() * 6.28,
    });
  }
  placeRocks(root, rocks);
  return root;
}
