import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getPBRTextures } from '../../engine/textures/painterlyTextures';
import { mulberry32 } from '../../engine/textures/noise';
import { addOrganicPuff, enableShadows, makeBarkMat, makeFoliageMat } from './floraBuilders';
import { makeFacetedRockGeometry, placeRocks } from './rockBuilders';

/**
 * Winter Wonderland scenery: bare twiggy trees, frosty shrubs, snowy rocks & cozy props.
 *
 * Bare trees are grown recursively (trunk -> limbs -> branches -> twigs) out of
 * tapered low-poly cylinders, then merged into ONE bark mesh plus ONE snow mesh per
 * tree, so a whole forest stays cheap on iPad Safari.
 */

// ─── Shared materials ────────────────────────────────────────────────────────

let snowMat: THREE.MeshStandardMaterial | null = null;
export function getSnowMat(): THREE.MeshStandardMaterial {
  if (!snowMat) {
    const tex = getPBRTextures('fresh_snow');
    snowMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.78,
      metalness: 0,
    });
  }
  return snowMat;
}

function makeBirchBarkMat(): THREE.MeshStandardMaterial {
  const tex = getPBRTextures('birch_bark');
  return new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.85,
    metalness: 0,
  });
}

export function stdMat(color: string, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
}

// ─── Twiggy branch generator ─────────────────────────────────────────────────

const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/** A tapered cylinder from a to b (radius r0 at a, r1 at b) */
function limbGeometry(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, radial: number) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  dir.divideScalar(len || 1);
  // Overlap slightly into the parent so joints never show a gap
  const overlap = r0 * 0.6;
  const geo = new THREE.CylinderGeometry(r1, r0, len + overlap, radial, 1, false);
  geo.translate(0, (len + overlap) / 2 - overlap, 0);
  _q.setFromUnitVectors(_up, dir);
  _m.compose(a, _q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(_m);
  return geo;
}

/** A thin, flattened snow ridge that rests along the top of a limb */
function snowRidgeGeometry(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const geo = limbGeometry(a, b, r0 * 0.92, r1 * 0.7, 6);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const lift = r0 * 0.7;
  const tmp = new THREE.Vector3();
  const axis = new THREE.Vector3().subVectors(b, a).normalize();
  for (let i = 0; i < pos.count; i++) {
    tmp.fromBufferAttribute(pos, i);
    // Squash in world Y around the limb's centre line, then lift it onto the top
    const t = THREE.MathUtils.clamp(tmp.clone().sub(a).dot(axis) / a.distanceTo(b), 0, 1);
    const centreY = a.y + (b.y - a.y) * t;
    tmp.y = centreY + (tmp.y - centreY) * 0.45 + lift;
    pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface BareTreeStyle {
  trunkHeight: number;
  trunkRadius: number;
  /** Branch levels below the trunk (3 = limbs, branches, twigs) */
  levels: number;
  /** Children per limb at each level */
  children: number[];
  /** Angle away from the parent, radians, per level */
  spread: number[];
  /** Child length relative to parent */
  lengthFalloff: number;
  /** Child radius relative to parent at spawn point */
  radiusFalloff: number;
  /** How much limbs curve upward as they grow (0..1) */
  upwardBias: number;
  /** Random bend per segment */
  gnarl: number;
  /** First limb length relative to trunk height */
  limbLength: number;
  /** Where along the trunk limbs start (0..1) */
  limbStart: number;
  /** Trunk keeps growing as a central leader */
  leader: boolean;
  rootFlare: boolean;
  /** Fraction of limbs (by level) that carry a snow ridge */
  snowLevels: number;
}

interface GrowCtx {
  rng: () => number;
  style: BareTreeStyle;
  bark: THREE.BufferGeometry[];
  snow: THREE.BufferGeometry[];
}

function perpendicular(dir: THREE.Vector3, azimuth: number): THREE.Vector3 {
  const ref = Math.abs(dir.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  return u.multiplyScalar(Math.cos(azimuth)).addScaledVector(v, Math.sin(azimuth));
}

interface LimbTip {
  p: THREE.Vector3;
  d: THREE.Vector3;
  r: number;
}

function growLimb(
  ctx: GrowCtx,
  start: THREE.Vector3,
  dir: THREE.Vector3,
  length: number,
  radius: number,
  level: number
): LimbTip {
  const { rng, style } = ctx;
  const segs = level === 0 ? 3 : level >= style.levels ? 1 : 2;
  const minR = 0.006;
  const tipRadius = Math.max(minR, radius * (level >= style.levels ? 0.35 : 0.55));
  let p = start.clone();
  let d = dir.clone();
  const nodes: Array<{ p: THREE.Vector3; d: THREE.Vector3; r: number }> = [];
  for (let k = 0; k < segs; k++) {
    if (level > 0) {
      d.add(
        new THREE.Vector3((rng() - 0.5) * style.gnarl, style.upwardBias * 0.35, (rng() - 0.5) * style.gnarl)
      ).normalize();
    } else {
      d.add(new THREE.Vector3((rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08)).normalize();
    }
    const end = p.clone().addScaledVector(d, length / segs);
    const r0 = THREE.MathUtils.lerp(radius, tipRadius, k / segs);
    const r1 = THREE.MathUtils.lerp(radius, tipRadius, (k + 1) / segs);
    const radial = level === 0 ? 8 : level === 1 ? 6 : level === 2 ? 5 : 4;
    ctx.bark.push(limbGeometry(p, end, Math.max(minR, r0), Math.max(minR, r1), radial));
    if (level >= 1 && level <= style.snowLevels && d.y < 0.88 && r0 > 0.012) {
      ctx.snow.push(snowRidgeGeometry(p, end, r0, r1));
    }
    nodes.push({ p: end.clone(), d: d.clone(), r: r1 });
    p = end;
    d = d.clone();
  }

  const tipNode = nodes[nodes.length - 1];
  if (level >= style.levels) return tipNode;

  const childLevel = level + 1;
  const count = style.children[level] ?? 2;
  const spread = style.spread[level] ?? 0.7;
  const golden = 2.39996;
  const az0 = rng() * Math.PI * 2;
  for (let c = 0; c < count; c++) {
    // Spawn along the outer part of the limb (trunk limbs from limbStart upward)
    const t =
      level === 0
        ? style.limbStart + (1 - style.limbStart) * ((c + 0.5 + (rng() - 0.5) * 0.4) / count)
        : 0.35 + 0.65 * ((c + 1) / count) * (0.85 + rng() * 0.15);
    const along = Math.min(nodes.length - 1, Math.floor(t * nodes.length));
    const base = new THREE.Vector3().lerpVectors(start, nodes[nodes.length - 1].p, t);
    const parentDir = nodes[along].d;
    const side = perpendicular(parentDir, az0 + c * golden);
    const childDir = parentDir
      .clone()
      .multiplyScalar(Math.cos(spread))
      .addScaledVector(side, Math.sin(spread))
      .normalize();
    const lengthScale = level === 0 ? style.limbLength * (1.1 - t * 0.35) : style.lengthFalloff;
    const childLen = (level === 0 ? style.trunkHeight : length) * lengthScale * (0.82 + rng() * 0.3);
    const parentR = THREE.MathUtils.lerp(radius, tipRadius, t);
    const childR = Math.max(0.006, parentR * style.radiusFalloff);
    growLimb(ctx, base, childDir, childLen, childR, childLevel);
  }

  // Twig fan off the very tip keeps the silhouette feathery
  if (childLevel === style.levels) {
    const tip = nodes[nodes.length - 1];
    for (let c = 0; c < 2; c++) {
      const side = perpendicular(tip.d, az0 + c * Math.PI + rng());
      const td = tip.d.clone().multiplyScalar(Math.cos(0.5)).addScaledVector(side, Math.sin(0.5)).normalize();
      growLimb(ctx, tip.p, td, length * style.lengthFalloff * 0.8, Math.max(0.006, tip.r * 0.8), childLevel);
    }
  }
  return tipNode;
}

function buildBareTree(seed: number, style: BareTreeStyle, barkMat: THREE.Material): THREE.Group {
  const rng = mulberry32(seed * 131 + 7);
  const ctx: GrowCtx = { rng, style, bark: [], snow: [] };
  const root = new THREE.Group();

  const trunkTop = new THREE.Vector3((rng() - 0.5) * 0.08, style.trunkHeight, (rng() - 0.5) * 0.08);
  const trunkDir = trunkTop.clone().normalize();
  // Trunk (+ optional leader) as level 0
  const trunkTip = growLimb(ctx, new THREE.Vector3(0, -0.05, 0), trunkDir, style.trunkHeight, style.trunkRadius, 0);
  if (style.leader) {
    // The leader continues from wherever the (slightly wandering) trunk actually
    // ended, at the trunk's tip radius, so the two read as one unbroken stem.
    const leaderDir = trunkTip.d
      .clone()
      .add(new THREE.Vector3((rng() - 0.5) * 0.1, 0.4, (rng() - 0.5) * 0.1))
      .normalize();
    growLimb(ctx, trunkTip.p, leaderDir, style.trunkHeight * 0.55, trunkTip.r, 1);
  }

  if (style.rootFlare) {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + rng() * 0.6;
      const out = new THREE.Vector3(Math.cos(ang), -0.35, Math.sin(ang)).normalize();
      ctx.bark.push(
        limbGeometry(
          new THREE.Vector3(0, style.trunkHeight * 0.16, 0),
          new THREE.Vector3(0, style.trunkHeight * 0.16, 0).addScaledVector(out, style.trunkRadius * 2.6),
          style.trunkRadius * 0.7,
          style.trunkRadius * 0.25,
          6
        )
      );
    }
  }

  const barkGeo = mergeGeometries(ctx.bark, false);
  ctx.bark.forEach((g) => g.dispose());
  const barkMesh = new THREE.Mesh(barkGeo, barkMat);
  barkMesh.name = 'bare_tree_bark';
  root.add(barkMesh);

  if (ctx.snow.length > 0) {
    const snowGeo = mergeGeometries(ctx.snow, false);
    ctx.snow.forEach((g) => g.dispose());
    const snowMesh = new THREE.Mesh(snowGeo, getSnowMat());
    snowMesh.name = 'bare_tree_snow';
    root.add(snowMesh);
  }

  // A soft snow drift hugging the base
  const drift = new THREE.Mesh(new THREE.SphereGeometry(style.trunkRadius * 3.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), getSnowMat());
  drift.scale.set(1, 0.32, 1);
  drift.position.y = -0.02;
  root.add(drift);

  enableShadows(root);
  return root;
}

const BARE_OAK: BareTreeStyle = {
  trunkHeight: 1.05,
  trunkRadius: 0.17,
  levels: 3,
  children: [5, 3, 3],
  spread: [1.0, 0.7, 0.62],
  lengthFalloff: 0.6,
  radiusFalloff: 0.62,
  upwardBias: 0.22,
  gnarl: 0.55,
  limbLength: 0.95,
  limbStart: 0.62,
  leader: false,
  rootFlare: true,
  snowLevels: 2,
};

const BARE_BIRCH: BareTreeStyle = {
  trunkHeight: 1.9,
  trunkRadius: 0.085,
  levels: 3,
  children: [7, 3, 2],
  spread: [0.72, 0.55, 0.5],
  lengthFalloff: 0.58,
  radiusFalloff: 0.55,
  upwardBias: 0.45,
  gnarl: 0.35,
  limbLength: 0.42,
  limbStart: 0.38,
  leader: true,
  rootFlare: false,
  snowLevels: 1,
};

const BARE_MAPLE: BareTreeStyle = {
  trunkHeight: 0.85,
  trunkRadius: 0.14,
  levels: 3,
  children: [4, 3, 3],
  spread: [0.62, 0.6, 0.55],
  lengthFalloff: 0.66,
  radiusFalloff: 0.64,
  upwardBias: 0.4,
  gnarl: 0.4,
  limbLength: 1.05,
  limbStart: 0.82,
  leader: false,
  rootFlare: true,
  snowLevels: 2,
};

export function buildBareOak(seed: number): THREE.Group {
  return buildBareTree(seed, BARE_OAK, makeBarkMat('#B9A595'));
}

export function buildBareBirch(seed: number): THREE.Group {
  return buildBareTree(seed, BARE_BIRCH, makeBirchBarkMat());
}

export function buildBareMaple(seed: number): THREE.Group {
  return buildBareTree(seed, BARE_MAPLE, makeBarkMat('#A08878'));
}

/**
 * Storybook snow-laden evergreen pine: deep winter spruce boughs draped in thick,
 * cushioned snow blankets with dark needles peeking beneath each scalloped tier.
 */
export function buildSnowyPine(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3101);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#8C6E56');

  // Warm frosted trunk with subtle natural lean
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 1.05, 8), barkMat);
  trunk.position.y = 0.5;
  trunk.rotation.z = (rng() - 0.5) * 0.05;
  trunk.rotation.x = (rng() - 0.5) * 0.04;
  root.add(trunk);

  // Soft snowdrift hugging the base of the trunk (stays planted while canopy sways)
  const driftGeo = new THREE.SphereGeometry(0.48, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const driftPos = driftGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < driftPos.count; i++) {
    const vx = driftPos.getX(i);
    const vy = driftPos.getY(i);
    const vz = driftPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const bump = 1 + Math.sin(ang * 3 + seed) * 0.08 + Math.cos(ang * 2 - seed * 0.7) * 0.06;
    driftPos.setXYZ(i, vx * bump, vy * 0.28, vz * bump);
  }
  driftGeo.computeVertexNormals();
  const baseDrift = new THREE.Mesh(driftGeo, getSnowMat());
  baseDrift.position.y = -0.02;
  root.add(baseDrift);

  // Swaying evergreen crown (matches Woodland Pine's sway_canopy convention)
  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  canopy.position.y = 0.72;
  root.add(canopy);

  const tiers = [
    { y: 0.34, r: 0.94, h: 0.9, lobes: 7, col: '#274E3E', snowRatio: 0.76 },
    { y: 0.82, r: 0.79, h: 0.86, lobes: 6, col: '#2F5C49', snowRatio: 0.78 },
    { y: 1.28, r: 0.63, h: 0.82, lobes: 6, col: '#386B54', snowRatio: 0.8 },
    { y: 1.71, r: 0.45, h: 0.74, lobes: 5, col: '#447D61', snowRatio: 0.82 },
    { y: 2.1, r: 0.28, h: 0.62, lobes: 5, col: '#528F6E', snowRatio: 0.84 },
  ];

  const snowGeos: THREE.BufferGeometry[] = [];
  const coneGeos: THREE.BufferGeometry[] = [];
  const rotMat = new THREE.Matrix4();
  const transMat = new THREE.Matrix4();

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const phase = i * 1.45 + rng() * 1.2;
    const tierRot = rng() * Math.PI * 2;

    const evalGreen = (ang: number, u: number) => {
      const wave = Math.sin(ang * t.lobes + phase);
      const wave2 = Math.cos(ang * (t.lobes - 2) - phase * 0.7);
      const radialScallop = 1 + wave * 0.13 + wave2 * 0.04;
      const droop = Math.max(0, wave) * 0.085 + 0.04 + wave2 * 0.015;
      const sFactor = 1 - u * 0.82;
      const bell = 1 + (1 - u) * (1 - u) * 0.12;
      const r = t.r * (1 - u) * bell * (1 + (radialScallop - 1) * sFactor);
      const y = -t.h * 0.5 + u * t.h - (1 - u) * (1 - u) * droop;
      return { r, y, wave, wave2 };
    };

    // 1. Scalloped evergreen bough tier
    const boughGeo = new THREE.ConeGeometry(t.r, t.h, 18, 4);
    const bPos = boughGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < bPos.count; v++) {
      const vx = bPos.getX(v);
      const vy = bPos.getY(v);
      const vz = bPos.getZ(v);
      const rad = Math.hypot(vx, vz);
      if (rad < 1e-4) {
        // Keep bottom cap center tucked slightly inside; apex stays centered
        if (vy < 0) bPos.setY(v, -t.h * 0.5 + 0.03);
        continue;
      }
      const ang = Math.atan2(vz, vx);
      const u = THREE.MathUtils.clamp((vy + t.h * 0.5) / t.h, 0, 1);
      const g = evalGreen(ang, u);
      bPos.setXYZ(v, Math.cos(ang) * g.r, g.y, Math.sin(ang) * g.r);
    }
    boughGeo.computeVertexNormals();
    const boughMesh = new THREE.Mesh(boughGeo, makeFoliageMat(t.col, 0.86));
    boughMesh.position.y = t.y;
    boughMesh.rotation.y = tierRot;
    canopy.add(boughMesh);

    // 2. Thick, cushioned snow mantle draped cleanly over the bough tier
    const mantleGeo = new THREE.ConeGeometry(1, 1, 18, 5);
    const mPos = mantleGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < mPos.count; v++) {
      const vx = mPos.getX(v);
      const vy = mPos.getY(v);
      const vz = mPos.getZ(v);
      const rad = Math.hypot(vx, vz);
      const s = THREE.MathUtils.clamp(vy + 0.5, 0, 1);

      if (rad < 1e-4) {
        if (s > 0.5) {
          mPos.setXYZ(v, 0, t.h * 0.5 + 0.052, 0);
        } else {
          // Bottom cap center sits safely inside the green tier
          mPos.setXYZ(v, 0, -t.h * 0.15, 0);
        }
        continue;
      }

      const ang = Math.atan2(vz, vx);
      const wave = Math.sin(ang * t.lobes + phase);
      const wave2 = Math.cos(ang * (t.lobes - 2) - phase * 0.7);
      const uStart = THREE.MathUtils.clamp(1 - t.snowRatio - wave * 0.065 + wave2 * 0.025, 0.09, 0.34);

      let u: number;
      let radialOffset: number;
      let yOffset: number;

      if (s < 0.05) {
        // Bottom tuck ring curls inward into the needles so the snow lip looks plump & solid
        u = uStart + 0.025;
        radialOffset = -0.025;
        yOffset = -0.008;
      } else if (s < 0.25) {
        // Cushioned snow lip resting over the scalloped bough lobes
        u = uStart;
        const pillow = Math.max(0, wave) * 0.022;
        radialOffset = 0.048 + pillow;
        yOffset = 0.028 + pillow * 0.7;
      } else {
        // Smooth snow blanket up the upper bough slope
        const bodyT = (s - 0.2) / 0.8;
        u = THREE.MathUtils.lerp(uStart, 1.0, bodyT);
        const thick = THREE.MathUtils.lerp(0.054, 0.032, bodyT);
        const pillow = Math.max(0, wave) * 0.02 * (1 - bodyT);
        radialOffset = (thick * 0.88 + pillow) * (1 - bodyT * 0.7);
        yOffset = thick * 1.12 + pillow * 0.65;
      }

      const g = evalGreen(ang, u);
      const rSnow = Math.max(0.002, g.r + radialOffset);
      mPos.setXYZ(v, Math.cos(ang) * rSnow, g.y + yOffset, Math.sin(ang) * rSnow);
    }
    rotMat.makeRotationY(tierRot);
    transMat.makeTranslation(0, t.y, 0);
    mantleGeo.applyMatrix4(rotMat);
    mantleGeo.applyMatrix4(transMat);
    mantleGeo.computeVertexNormals();
    snowGeos.push(mantleGeo);

    // 3. Subtle warm pinecones peeking out beneath the lower two bough skirts
    if (i < 2) {
      const count = i === 0 ? 4 : 3;
      for (let c = 0; c < count; c++) {
        const a = tierRot + ((c + 0.35 + rng() * 0.35) / count) * Math.PI * 2;
        const dist = t.r * 0.76;
        const pc = new THREE.SphereGeometry(0.042, 7, 6);
        pc.scale(0.72, 1.32, 0.72);
        pc.translate(Math.cos(a) * dist, t.y - t.h * 0.44, Math.sin(a) * dist);
        coneGeos.push(pc);
      }
    }
  }

  // Blend a subtle snow cap into the top spire tip so it reads soft, not needle-sharp
  const topTuft = new THREE.SphereGeometry(0.055, 10, 8);
  topTuft.scale(0.9, 1.05, 0.9);
  topTuft.translate(0, 2.1 + 0.31 - 0.01, 0);
  snowGeos.push(topTuft);

  const mergedSnow = mergeGeometries(snowGeos, false);
  snowGeos.forEach((g) => g.dispose());
  if (mergedSnow) {
    const snowMesh = new THREE.Mesh(mergedSnow, getSnowMat());
    snowMesh.name = 'snowy_pine_snow';
    canopy.add(snowMesh);
  }

  if (coneGeos.length > 0) {
    const mergedCones = mergeGeometries(coneGeos, false);
    coneGeos.forEach((g) => g.dispose());
    if (mergedCones) {
      canopy.add(new THREE.Mesh(mergedCones, stdMat('#6E4730', 0.82)));
    }
  }

  enableShadows(root);
  return root;
}

// ─── Bushes ──────────────────────────────────────────────────────────────────

/** Glossy dark holly with red berries and a little snow on top */
export function buildHollyBush(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3301);
  const root = new THREE.Group();
  const deep = makeFoliageMat('#2E6A46', 0.55);
  const mid = makeFoliageMat('#3F8457', 0.55);
  addOrganicPuff(root, 0.36, -0.12, 0.28, 0.05, deep, rng, 0.85);
  addOrganicPuff(root, 0.32, 0.2, 0.26, -0.08, deep, rng, 0.85);
  addOrganicPuff(root, 0.3, 0.02, 0.44, 0.12, mid, rng, 0.85);
  addOrganicPuff(root, 0.24, -0.04, 0.58, -0.06, mid, rng, 0.85);

  const snow = getSnowMat();
  for (const [x, y, z, r] of [
    [-0.05, 0.72, -0.04, 0.17],
    [0.2, 0.5, -0.1, 0.13],
    [-0.22, 0.52, 0.06, 0.13],
  ] as Array<[number, number, number, number]>) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
    cap.scale.set(1.15, 0.42, 1.05);
    cap.position.set(x, y, z);
    root.add(cap);
  }

  const berryMat = stdMat('#D8342E', 0.35);
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const h = 0.18 + rng() * 0.42;
    const rr = 0.3 + rng() * 0.08;
    const cluster = new THREE.Group();
    cluster.position.set(Math.cos(a) * rr, h, Math.sin(a) * rr * 0.9);
    for (let b = 0; b < 3; b++) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 6), berryMat);
      berry.position.set((b - 1) * 0.03, (b % 2) * 0.025, (rng() - 0.5) * 0.02);
      cluster.add(berry);
    }
    root.add(cluster);
  }
  enableShadows(root);
  return root;
}

/** A snow-buried shrub: rounded snow mound with bare twig tips poking out */
export function buildSnowyShrub(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3401);
  const root = new THREE.Group();
  const snow = getSnowMat();
  addOrganicPuff(root, 0.36, 0, 0.16, 0, snow, rng, 0.62);
  addOrganicPuff(root, 0.26, 0.28, 0.12, 0.14, snow, rng, 0.62);
  addOrganicPuff(root, 0.24, -0.26, 0.1, -0.12, snow, rng, 0.62);

  const twigStyle: BareTreeStyle = {
    trunkHeight: 0.3,
    trunkRadius: 0.02,
    levels: 2,
    children: [3, 2],
    spread: [0.5, 0.5],
    lengthFalloff: 0.6,
    radiusFalloff: 0.6,
    upwardBias: 0.4,
    gnarl: 0.5,
    limbLength: 0.9,
    limbStart: 0.4,
    leader: false,
    rootFlare: false,
    snowLevels: 0,
  };
  const barkMat = makeBarkMat('#8C7262');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.6;
    const twigs = buildBareTree(seed + i * 13, twigStyle, barkMat);
    twigs.remove(twigs.children[twigs.children.length - 1]); // no base drift for tiny twigs
    twigs.position.set(Math.cos(a) * 0.22, 0.2, Math.sin(a) * 0.2);
    twigs.rotation.set((rng() - 0.5) * 0.6, rng() * 6.28, (rng() - 0.5) * 0.6);
    root.add(twigs);
  }
  enableShadows(root);
  return root;
}

/** Bright red winter stems in an upright clump, a classic pop of colour on snow */
export function buildRedTwigDogwood(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3501);
  const root = new THREE.Group();
  const stemStyle: BareTreeStyle = {
    trunkHeight: 0.7,
    trunkRadius: 0.022,
    levels: 2,
    children: [2, 2],
    spread: [0.35, 0.4],
    lengthFalloff: 0.55,
    radiusFalloff: 0.7,
    upwardBias: 0.7,
    gnarl: 0.25,
    limbLength: 0.5,
    limbStart: 0.55,
    leader: false,
    rootFlare: false,
    snowLevels: 0,
  };
  const red = stdMat('#C7392F', 0.55);
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * 0.22;
    const stems = buildBareTree(seed + i * 7, { ...stemStyle, trunkHeight: 0.5 + rng() * 0.35 }, red);
    stems.remove(stems.children[stems.children.length - 1]);
    stems.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    stems.rotation.set((Math.cos(a) * d) * 0.9, rng() * 6.28, -(Math.sin(a) * d) * 0.9);
    root.add(stems);
  }
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), getSnowMat());
  mound.scale.set(1, 0.36, 1);
  root.add(mound);
  enableShadows(root);
  return root;
}

// ─── Rocks ───────────────────────────────────────────────────────────────────

export function buildSnowyBoulder(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3601);
  const root = new THREE.Group();
  placeRocks(root, [
    { x: 0, z: 0, radius: 0.5, seed, stretch: [1.08, 0.78, 0.92], chisel: 4, cap: 'snow', mossThreshold: 0.5, stoneTint: '#E4E6F0', rotY: rng() * 6.28 },
    { x: 0.46, z: 0.26, radius: 0.2, seed: seed + 17, stretch: [1, 0.7, 0.9], detail: 0, chisel: 2, cap: 'snow', mossThreshold: 0.6, stoneTint: '#E4E6F0', rotY: rng() * 6.28 },
  ]);
  return root;
}

export function buildSnowyBoulderPile(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3701);
  const root = new THREE.Group();
  const j = (v: number) => v + (rng() - 0.5) * 0.08;
  const tint = '#E4E6F0';
  placeRocks(root, [
    { x: j(-0.1), z: j(-0.05), radius: 0.46, seed, stretch: [1.05, 0.9, 0.95], chisel: 4, cap: 'snow', mossThreshold: 0.5, stoneTint: tint, rotY: rng() * 6.28 },
    { x: j(0.42), z: j(0.2), radius: 0.3, seed: seed + 11, stretch: [1.1, 0.75, 0.9], chisel: 3, cap: 'snow', mossThreshold: 0.5, stoneTint: tint, rotY: rng() * 6.28, tiltZ: -0.12 },
    { x: j(-0.5), z: j(0.32), radius: 0.26, seed: seed + 23, stretch: [0.95, 0.8, 1.1], chisel: 3, cap: 'snow', mossThreshold: 0.5, stoneTint: tint, rotY: rng() * 6.28, tiltX: 0.1 },
    { x: j(0.18), z: j(-0.5), radius: 0.22, seed: seed + 37, stretch: [1, 0.85, 1], detail: 0, chisel: 2, cap: 'snow', mossThreshold: 0.55, stoneTint: tint, rotY: rng() * 6.28 },
    { x: j(0.62), z: j(-0.18), radius: 0.11, seed: seed + 41, stretch: [1, 0.7, 1], detail: 0, chisel: 1, cap: 'snow', mossThreshold: 0.6, stoneTint: tint, rotY: rng() * 6.28 },
  ]);
  return root;
}

let iceMat: THREE.MeshStandardMaterial | null = null;
export function getIceMat(): THREE.MeshStandardMaterial {
  if (!iceMat) {
    iceMat = new THREE.MeshStandardMaterial({
      color: '#BFE7F7',
      emissive: '#7FC4E6',
      emissiveIntensity: 0.18,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });
  }
  return iceMat;
}

/** Translucent faceted ice crystals, the winter cousin of the craggy spires */
export function buildIceCrystals(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3801);
  const root = new THREE.Group();
  const spikes: Array<[number, number, number, number, number]> = [
    [0, 0, 0.22, 3.0, 0.05],
    [0.26, 0.12, 0.17, 2.2, -0.3],
    [-0.22, 0.18, 0.15, 1.8, 0.35],
    [0.1, -0.24, 0.13, 1.6, -0.2],
    [-0.12, -0.16, 0.1, 1.2, 0.5],
  ];
  const mats = [getIceMat(), getIceMat()];
  spikes.forEach(([x, z, r, tall, tilt], i) => {
    const geo = makeFacetedRockGeometry({
      radius: r,
      seed: seed + i * 31,
      stretch: [0.7, tall, 0.7],
      detail: 0,
      jitter: 0.1,
      chisel: 3,
      flatTop: false,
      mossThreshold: 2,
      sink: 0.12,
    });
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set(x, 0, z);
    mesh.rotation.set(tilt * 0.4, rng() * 6.28, tilt);
    root.add(mesh);
  });
  const drift = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), getSnowMat());
  drift.scale.set(1, 0.22, 1);
  root.add(drift);
  enableShadows(root);
  return root;
}

// ─── Props ───────────────────────────────────────────────────────────────────

export function buildSnowyLog(seed: number): THREE.Group {
  const rng = mulberry32(seed + 3901);
  const root = new THREE.Group();
  const bark = makeBarkMat('#A88E7A');
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 1.15, 10), bark);
  log.rotation.z = Math.PI / 2;
  log.position.y = 0.15;
  root.add(log);
  const ringMat = stdMat('#E2C79E', 0.85);
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.CircleGeometry(0.175, 12), ringMat);
    ring.position.set(side * 0.578, 0.15, 0);
    ring.rotation.y = side * Math.PI / 2;
    root.add(ring);
  }
  const cap = new THREE.Mesh(
    snowRidgeGeometry(new THREE.Vector3(-0.54, 0.15, 0), new THREE.Vector3(0.54, 0.15, 0), 0.165, 0.15),
    getSnowMat()
  );
  root.add(cap);
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 6), bark);
  stub.position.set(0.18 + rng() * 0.1, 0.32, 0.06);
  stub.rotation.z = -0.5;
  root.add(stub);
  enableShadows(root);
  return root;
}

/** A classic three-ball snowman with a knit hat, scarf, carrot nose & twig arms */
export function buildSnowman(seed: number): THREE.Group {
  const rng = mulberry32(seed + 4001);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const coal = stdMat('#2E2A2C', 0.6);
  const balls: Array<[number, number]> = [
    [0.3, 0.24],
    [0.22, 0.66],
    [0.16, 0.98],
  ];
  for (const [r, y] of balls) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), snow);
    b.position.y = y;
    b.scale.set(1, 0.92, 1);
    root.add(b);
  }

  const head = new THREE.Group();
  head.name = 'snowman_head';
  head.position.y = 0.98;
  root.add(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), coal);
    eye.position.set(0.13, 0.04, side * 0.055);
    head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 8), stdMat('#F08A2C', 0.55));
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(0.22, 0.0, 0);
  head.add(nose);
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.25;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.013, 5, 5), coal);
    m.position.set(Math.cos(a) * 0.145, -0.065 - Math.cos(a * 2) * 0.012, Math.sin(a) * 0.145);
    head.add(m);
  }
  // Knit hat with a pom-pom
  const hatMat = stdMat('#3E78B8', 0.9);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  hat.position.y = 0.07;
  hat.scale.set(1, 1.1, 1);
  head.add(hat);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.03, 8, 18), stdMat('#F2E9DC', 0.9));
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.075;
  head.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), stdMat('#F2E9DC', 0.95));
  pom.position.y = 0.245;
  head.add(pom);

  // Scarf
  const scarfMat = stdMat('#D8473C', 0.9);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 20), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.85;
  root.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.03), scarfMat);
  tail.position.set(0.1, 0.74, 0.12);
  tail.rotation.set(0.25, 0, 0.2);
  tail.name = 'snowman_scarf';
  root.add(tail);

  // Coal buttons
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), coal);
    btn.position.set(0.215 - i * 0.008, 0.58 + i * 0.1 - 0.05, 0);
    root.add(btn);
  }

  // Twig arms
  const armStyle: BareTreeStyle = {
    trunkHeight: 0.34,
    trunkRadius: 0.014,
    levels: 1,
    children: [2],
    spread: [0.6],
    lengthFalloff: 0.5,
    radiusFalloff: 0.7,
    upwardBias: 0.2,
    gnarl: 0.3,
    limbLength: 0.4,
    limbStart: 0.7,
    leader: false,
    rootFlare: false,
    snowLevels: 0,
  };
  const armMat = makeBarkMat('#7A5E4C');
  for (const side of [-1, 1]) {
    const arm = buildBareTree(seed + (side > 0 ? 3 : 5), armStyle, armMat);
    arm.remove(arm.children[arm.children.length - 1]);
    arm.position.set(0, 0.7, side * 0.18);
    arm.rotation.set(side * (1.1 + rng() * 0.2), 0, 0);
    root.add(arm);
  }

  enableShadows(root);
  return root;
}

export function animateSnowman(group: THREE.Group, elapsedTime: number, seed: number, _night: number, breeze: number): void {
  const scarf = group.getObjectByName('snowman_scarf');
  const amp = Math.max(0, Math.min(1, breeze)) * 2.4;
  if (scarf) scarf.rotation.z = 0.2 + Math.sin(elapsedTime * 3.1 + seed) * 0.12 * amp;
  const head = group.getObjectByName('snowman_head');
  if (head) head.rotation.y = Math.sin(elapsedTime * 0.4 + seed) * 0.08;
}

/** A little log cabin with a snowy roof, stone chimney and warm glowing windows */
export function buildLogCabin(seed: number): THREE.Group {
  const rng = mulberry32(seed + 4101);
  const root = new THREE.Group();
  const logMat = makeBarkMat('#C49A74');
  const endMat = stdMat('#E6C696', 0.85);
  const W = 1.3;
  const D = 1.0;
  const H = 0.8;
  const logR = 0.065;
  const rows = Math.floor(H / (logR * 2));

  for (let r = 0; r < rows; r++) {
    const y = logR + r * logR * 2;
    for (const side of [-1, 1]) {
      // Front/back walls (along X)
      const lx = new THREE.Mesh(new THREE.CylinderGeometry(logR, logR, W + 0.22, 8), logMat);
      lx.rotation.z = Math.PI / 2;
      lx.position.set(0, y + (r % 2) * 0.004, (side * D) / 2);
      root.add(lx);
      // Side walls (along Z)
      const lz = new THREE.Mesh(new THREE.CylinderGeometry(logR, logR, D + 0.22, 8), logMat);
      lz.rotation.x = Math.PI / 2;
      lz.position.set((side * W) / 2, y + logR * 0.5, 0);
      root.add(lz);
      for (const s2 of [-1, 1]) {
        const end = new THREE.Mesh(new THREE.CircleGeometry(logR * 0.92, 8), endMat);
        end.position.set((s2 * (W + 0.22)) / 2 + s2 * 0.001, y, (side * D) / 2);
        end.rotation.y = (s2 * Math.PI) / 2;
        root.add(end);
      }
    }
  }
  // Inner box so there are no see-through gaps between round logs
  const core = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, H, D - 0.04), stdMat('#7A5640', 0.9));
  core.position.y = H / 2;
  root.add(core);

  // Gable triangles
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-D / 2, 0);
  gableShape.lineTo(D / 2, 0);
  gableShape.lineTo(0, 0.48);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W - 0.02, bevelEnabled: false });
  gableGeo.translate(0, 0, -(W - 0.02) / 2);
  const gable = new THREE.Mesh(gableGeo, stdMat('#A87A56', 0.9));
  gable.rotation.y = Math.PI / 2;
  gable.position.y = H;
  root.add(gable);

  // Roof planes with thick snow
  const roofMat = stdMat('#6E4A38', 0.85);
  const slope = Math.atan2(0.48, D / 2);
  const roofLen = Math.hypot(0.48, D / 2) + 0.2;
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.42, 0.06, roofLen), roofMat);
    roof.position.set(0, H + 0.24 + 0.03, (side * (D / 2 + 0.1)) / 2);
    roof.rotation.x = side * slope;
    root.add(roof);
    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.46, 0.09, roofLen + 0.02), getSnowMat());
    snowSlab.position.set(0, H + 0.24 + 0.1, (side * (D / 2 + 0.1)) / 2);
    snowSlab.rotation.x = side * slope;
    root.add(snowSlab);
    // Rounded snow lip on the eave
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, W + 0.46, 8), getSnowMat());
    lip.rotation.z = Math.PI / 2;
    lip.position.set(0, H + 0.02, side * (D / 2 + 0.2));
    root.add(lip);
    // Icicles
    for (let i = 0; i < 6; i++) {
      const ice = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08 + rng() * 0.08, 5), getIceMat());
      ice.rotation.x = Math.PI;
      ice.position.set(-W / 2 + 0.1 + (i / 5) * (W - 0.2), H - 0.06, side * (D / 2 + 0.22));
      root.add(ice);
    }
  }

  // Stone chimney with a snow cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.2), stdMat('#9A948E', 0.9, { flatShading: true }));
  chimney.position.set(W * 0.28, H + 0.4, -0.12);
  root.add(chimney);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.07, 0.25), getSnowMat());
  chimCap.position.set(W * 0.28, H + 0.74, -0.12);
  root.add(chimCap);

  // Door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.04), stdMat('#7B4B2E', 0.8));
  door.position.set(-0.22, 0.23, D / 2 + 0.07);
  root.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), stdMat('#E0B44C', 0.3, { metalness: 0.4 }));
  knob.position.set(-0.13, 0.23, D / 2 + 0.1);
  root.add(knob);

  // Glowing windows
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#FFE1A0',
    emissive: '#FFB54A',
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const frameMat = stdMat('#5E3B28', 0.8);
  const windows: Array<[number, number, number, number]> = [
    [0.28, 0.42, D / 2 + 0.07, 0],
    [W / 2 + 0.07, 0.42, 0.05, Math.PI / 2],
  ];
  windows.forEach(([x, y, z, ry], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.03), frameMat);
    g.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.2), i === 0 ? glassMat : glassMat);
    glass.position.z = 0.018;
    glass.name = `cabin_glass_${i}`;
    g.add(glass);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.02), frameMat);
    barV.position.z = 0.022;
    g.add(barV);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), frameMat);
    barH.position.z = 0.022;
    g.add(barH);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.08), getSnowMat());
    sill.position.set(0, -0.15, 0.03);
    g.add(sill);
    root.add(g);
  });
  const light = new THREE.PointLight('#FFB45A', 0.3, 4.5, 1.8);
  light.name = 'cabin_light';
  light.position.set(0.2, 0.5, D / 2 + 0.4);
  root.add(light);

  // Snow drifted against the walls
  for (const [x, z, sx] of [
    [0.45, D / 2 + 0.05, 0.5],
    [-W / 2 - 0.05, 0.1, 0.45],
    [0.0, -D / 2 - 0.05, 0.6],
  ] as Array<[number, number, number]>) {
    const drift = new THREE.Mesh(new THREE.SphereGeometry(sx, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), getSnowMat());
    drift.scale.set(1, 0.28, 0.45);
    drift.position.set(x, 0, z);
    root.add(drift);
  }

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateLogCabin(group: THREE.Group, elapsedTime: number, seed: number, nightFactor: number): void {
  const flicker = 0.93 + Math.sin(elapsedTime * 4.3 + seed) * 0.05 + Math.sin(elapsedTime * 7.1) * 0.02;
  const light = group.getObjectByName('cabin_light') as THREE.PointLight | undefined;
  if (light) light.intensity = nightFactor > 0.12 ? (0.4 + nightFactor * 2.2) * flicker : 0.15;
  const glass = group.getObjectByName('cabin_glass_0') as THREE.Mesh | undefined;
  if (glass) {
    (glass.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.5 + nightFactor * 2.2) * flicker;
  }
}

/** A wrought-iron lantern post with a snow-capped lamp */
export function buildLanternPost(seed: number): THREE.Group {
  const root = new THREE.Group();
  const iron = stdMat('#2F3A44', 0.5, { metalness: 0.4 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.05, 8), iron);
  post.position.y = 0.52;
  root.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 8), iron);
  foot.position.y = 0.04;
  root.add(foot);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.04, 6), iron);
  lampBase.position.y = 1.06;
  root.add(lampBase);
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.16, 6),
    new THREE.MeshStandardMaterial({ color: '#FFE6A8', emissive: '#FFB54A', emissiveIntensity: 0.6, roughness: 0.25 })
  );
  glass.name = 'lantern_post_glass';
  glass.position.y = 1.16;
  root.add(glass);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 6), iron);
  roof.position.y = 1.29;
  root.add(roof);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), getSnowMat());
  cap.scale.set(1, 0.6, 1);
  cap.position.y = 1.31;
  root.add(cap);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 10), stdMat('#C8312B', 0.6));
  bow.position.set(0.035, 0.86, 0);
  bow.rotation.y = Math.PI / 2;
  root.add(bow);
  const light = new THREE.PointLight('#FFB347', 0.3, 3.6, 1.8);
  light.name = 'lantern_post_light';
  light.position.y = 1.16;
  root.add(light);
  void seed;
  enableShadows(root);
  return root;
}

export function animateLanternPost(group: THREE.Group, elapsedTime: number, seed: number, nightFactor: number): void {
  const flicker = 0.92 + Math.sin(elapsedTime * 5.2 + seed) * 0.08;
  const light = group.getObjectByName('lantern_post_light') as THREE.PointLight | undefined;
  if (light) light.intensity = nightFactor > 0.12 ? (0.25 + nightFactor * 2.0) * flicker : 0.15;
  const glass = group.getObjectByName('lantern_post_glass') as THREE.Mesh | undefined;
  if (glass) (glass.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.45 + nightFactor * 2.4) * flicker;
}

/** A little red wooden sled with curled runners */
export function buildSled(seed: number): THREE.Group {
  const rng = mulberry32(seed + 4201);
  const root = new THREE.Group();
  const runnerMat = stdMat('#3A3F48', 0.45, { metalness: 0.5 });
  const woodMat = stdMat('#C8402F', 0.7);
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 0.02, side * 0.16),
      new THREE.Vector3(0.3, 0.02, side * 0.16),
      new THREE.Vector3(0.42, 0.06, side * 0.16),
      new THREE.Vector3(0.46, 0.16, side * 0.16),
      new THREE.Vector3(0.38, 0.2, side * 0.16),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.014, 6, false), runnerMat));
    for (const x of [-0.3, 0.0, 0.26]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5), runnerMat);
      strut.position.set(x, 0.07, side * 0.16);
      root.add(strut);
    }
  }
  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.42), woodMat);
    slat.position.set(-0.32 + i * 0.15, 0.13, 0);
    root.add(slat);
  }
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 5, 16, Math.PI), stdMat('#D9C59A', 0.9));
  rope.position.set(0.44, 0.14, 0);
  rope.rotation.set(Math.PI / 2, 0, Math.PI / 2 + (rng() - 0.5) * 0.3);
  root.add(rope);
  enableShadows(root);
  return root;
}
