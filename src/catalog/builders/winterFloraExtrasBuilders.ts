import * as THREE from 'three';
import { mulberry32 } from '../../engine/textures/noise';
import { addOrganicPuff, animateTreeSway, enableShadows, makeBarkMat, makeFoliageMat } from './floraBuilders';
import { buildSnowyPine, getIceMat, getSnowMat, stdMat } from './winterBuilders';

/**
 * Additional Winter Wonderland trees, bushes & groundcover:
 * Fairy-Lit Pine, Alpine Spire Spruce, Hollow Owl Tree,
 * Frosted Reeds, Snowdrop Blooms, Frost Caps (snowy stump + ice mushrooms),
 * and Winterberry Hedge.
 */

// ─── Trees ───────────────────────────────────────────────────────────────────

/** A snowy evergreen wrapped in twinkling warm golden string lights and a star topper */
export function buildFairyLitPine(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5101);
  const root = buildSnowyPine(seed + 17);
  const canopy = root.getObjectByName('sway_canopy') ?? root;

  // Spiral dark-green/bronze fairy light cord winding from bottom tier to tip
  const turns = 4.6;
  const spiralPts: THREE.Vector3[] = [];
  const bulbMatA = new THREE.MeshStandardMaterial({
    color: '#FFF2BD',
    emissive: '#FFBE42',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const bulbMatB = new THREE.MeshStandardMaterial({
    color: '#FFE3B0',
    emissive: '#FF9B3D',
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const bulbsA = new THREE.Group();
  bulbsA.name = 'fairy_bulbs_0';
  const bulbsB = new THREE.Group();
  bulbsB.name = 'fairy_bulbs_1';
  const bulbGeo = new THREE.SphereGeometry(0.036, 7, 6);

  const sampleCount = 46;
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount; // 0 (bottom) -> 1 (near crown)
    const ang = t * Math.PI * 2 * turns + rng() * 0.08;
    const y = 0.08 + t * 2.15;
    // Track just outside Snowy Pine's conical profile (base ~0.95 -> top ~0.12)
    const r = THREE.MathUtils.lerp(0.95, 0.13, t) + Math.sin(t * Math.PI * 5) * 0.035;
    const p = new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r);
    spiralPts.push(p);

    if (i > 0 && i < sampleCount && i % 2 === 0) {
      const bulb = new THREE.Mesh(bulbGeo, (i / 2) % 2 === 0 ? bulbMatA : bulbMatB);
      bulb.position.copy(p);
      bulb.position.y -= 0.025;
      if ((i / 2) % 2 === 0) bulbsA.add(bulb);
      else bulbsB.add(bulb);
    }
  }

  const wireCurve = new THREE.CatmullRomCurve3(spiralPts);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, 56, 0.008, 4, false),
    stdMat('#2B362E', 0.7)
  );
  canopy.add(wire);
  canopy.add(bulbsA);
  canopy.add(bulbsB);

  // Warm golden storybook star topper
  const starMat = new THREE.MeshStandardMaterial({
    color: '#FFE88A',
    emissive: '#FFBE38',
    emissiveIntensity: 1.0,
    roughness: 0.25,
    metalness: 0.25,
  });
  const starGroup = new THREE.Group();
  starGroup.name = 'fairy_star';
  starGroup.position.set(0, 2.52, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 4), starMat);
    ray.position.set(Math.sin(a) * 0.055, Math.cos(a) * 0.055, 0);
    ray.rotation.z = -a;
    starGroup.add(ray);
  }
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), starMat);
  starGroup.add(starCore);
  canopy.add(starGroup);

  const light = new THREE.PointLight('#FFC262', 0.3, 4.8, 1.8);
  light.name = 'fairy_pine_light';
  light.position.set(0, 1.65, 0);
  canopy.add(light);

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateFairyLitPine(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number,
  breeze: boolean
): void {
  animateTreeSway(group, elapsedTime, seed, nightFactor, breeze);

  const twinkleA = 0.8 + Math.sin(elapsedTime * 3.4 + seed) * 0.2;
  const twinkleB = 0.8 + Math.cos(elapsedTime * 2.9 + seed * 1.4) * 0.2;
  const baseGlow = 0.65 + nightFactor * 2.2;

  const grpA = group.getObjectByName('fairy_bulbs_0');
  const firstA = grpA?.children[0] as THREE.Mesh | undefined;
  if (firstA) (firstA.material as THREE.MeshStandardMaterial).emissiveIntensity = baseGlow * twinkleA;

  const grpB = group.getObjectByName('fairy_bulbs_1');
  const firstB = grpB?.children[0] as THREE.Mesh | undefined;
  if (firstB) (firstB.material as THREE.MeshStandardMaterial).emissiveIntensity = baseGlow * twinkleB;

  const star = group.getObjectByName('fairy_star');
  if (star) {
    star.rotation.y = elapsedTime * 0.5 + seed;
    const starMesh = star.children[0] as THREE.Mesh | undefined;
    if (starMesh) {
      (starMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
        (0.8 + nightFactor * 2.4) * (0.9 + Math.sin(elapsedTime * 4.2 + seed) * 0.1);
    }
  }

  const light = group.getObjectByName('fairy_pine_light') as THREE.PointLight | undefined;
  if (light) {
    light.intensity = nightFactor > 0.1 ? (0.35 + nightFactor * 2.2) * (0.92 + Math.sin(elapsedTime * 3.6 + seed) * 0.08) : 0.12;
  }
}

/** Tall, narrow Scandinavian-style snow-laden Alpine spire spruce */
export function buildAlpineSpireSpruce(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5301);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#7C604C');
  const snow = getSnowMat();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.0, 8), barkMat);
  trunk.position.y = 0.48;
  root.add(trunk);

  const drift = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  drift.scale.set(1.0, 0.3, 1.0);
  root.add(drift);

  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  canopy.position.y = 0.56;
  root.add(canopy);

  // 7 tight, tall, steeply drooping snow-mantled tiers
  const tiers = [
    { y: 0.32, r: 0.62, h: 0.85, col: '#1E4035' },
    { y: 0.74, r: 0.54, h: 0.82, col: '#244A3D' },
    { y: 1.15, r: 0.46, h: 0.78, col: '#2B5747' },
    { y: 1.54, r: 0.38, h: 0.74, col: '#336552' },
    { y: 1.92, r: 0.30, h: 0.68, col: '#3C735D' },
    { y: 2.27, r: 0.22, h: 0.60, col: '#478168' },
    { y: 2.58, r: 0.13, h: 0.50, col: '#548E74' },
  ];

  tiers.forEach((t, i) => {
    const phase = i * 1.7 + rng() * 2;
    const boughGeo = new THREE.ConeGeometry(t.r, t.h, 14, 3);
    const bPos = boughGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < bPos.count; v++) {
      const vx = bPos.getX(v);
      const vy = bPos.getY(v);
      const vz = bPos.getZ(v);
      const rad = Math.hypot(vx, vz);
      if (rad < 1e-4) continue;
      const ang = Math.atan2(vz, vx);
      const u = THREE.MathUtils.clamp((vy + t.h * 0.5) / t.h, 0, 1);
      const scallop = 1 + Math.sin(ang * 6 + phase) * 0.14 * (1 - u);
      const droop = (1 - u) * (1 - u) * (0.09 + Math.max(0, Math.sin(ang * 6 + phase)) * 0.06);
      bPos.setXYZ(v, vx * scallop, vy - droop, vz * scallop);
    }
    boughGeo.computeVertexNormals();
    const bough = new THREE.Mesh(boughGeo, makeFoliageMat(t.col, 0.86));
    bough.position.y = t.y;
    canopy.add(bough);

    // Heavy snow hood draped tightly down the steep spire
    const hoodGeo = new THREE.ConeGeometry(t.r * 0.96, t.h * 0.82, 14, 3);
    const hPos = hoodGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < hPos.count; v++) {
      const vx = hPos.getX(v);
      const vy = hPos.getY(v);
      const vz = hPos.getZ(v);
      const rad = Math.hypot(vx, vz);
      if (rad < 1e-4) continue;
      const ang = Math.atan2(vz, vx);
      const u = THREE.MathUtils.clamp((vy + t.h * 0.41) / (t.h * 0.82), 0, 1);
      const pillow = 1.04 + Math.sin(ang * 6 + phase) * 0.12 * (1 - u);
      hPos.setXYZ(v, vx * pillow, vy - (1 - u) * 0.04, vz * pillow);
    }
    hoodGeo.computeVertexNormals();
    const hood = new THREE.Mesh(hoodGeo, snow);
    hood.position.y = t.y + t.h * 0.11;
    canopy.add(hood);
  });

  // Plump snowy tip cap
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), snow);
  tip.scale.set(0.9, 1.35, 0.9);
  tip.position.y = 2.84;
  canopy.add(tip);

  enableShadows(root);
  return root;
}

/** Gnarled snow-capped tree trunk with a warm glowing owl hollow and hanging icicles */
export function buildHollowOwlTree(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5401);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#7F624E');
  const darkBarkMat = stdMat('#4B372B', 0.92);
  const snow = getSnowMat();
  const ice = getIceMat();

  // Wide gnarled trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 1.75, 10), barkMat);
  trunk.position.y = 0.86;
  trunk.rotation.z = (rng() - 0.5) * 0.06;
  root.add(trunk);

  // Flared roots + snowy mound
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.4;
    const rt = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.14, 0.54, 7), barkMat);
    rt.position.set(Math.cos(a) * 0.34, 0.12, Math.sin(a) * 0.34);
    rt.rotation.z = -Math.cos(a) * 0.95;
    rt.rotation.x = Math.sin(a) * 0.95;
    root.add(rt);
  }
  const baseSnow = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  baseSnow.scale.set(1.05, 0.24, 1.05);
  root.add(baseSnow);

  // Thick snow pillow crowning the broken/forked top
  const crownSnow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), snow);
  crownSnow.scale.set(1.05, 0.55, 1.05);
  crownSnow.position.y = 1.7;
  root.add(crownSnow);

  // Three crooked snow-laden branches with icicles
  const branches: Array<[number, number, number, number]> = [
    [-0.22, 1.48, 0.02, 0.85],
    [0.24, 1.56, -0.05, -0.78],
    [0.04, 1.62, -0.22, 0.25],
  ];
  branches.forEach(([bx, by, bz, rz], idx) => {
    const bLen = 0.72 + idx * 0.08;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, by, bz);
    bGroup.rotation.z = rz;
    bGroup.rotation.x = idx === 2 ? -0.72 : (rng() - 0.5) * 0.25;

    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, bLen, 7), barkMat);
    limb.position.y = bLen * 0.5;
    bGroup.add(limb);

    // Snow ridge on top of branch
    const bSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, bLen * 0.75, 4, 6), snow);
    bSnow.position.set(rz > 0 ? -0.04 : 0.04, bLen * 0.52, 0);
    bGroup.add(bSnow);

    root.add(bGroup);

    // Hanging icicles underneath each limb
    for (let k = 0; k < 2; k++) {
      const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.12 + rng() * 0.08, 5), ice);
      icicle.rotation.x = Math.PI;
      icicle.position.set(bx + Math.sign(bx || 1) * (0.22 + k * 0.18), by + 0.18 - k * 0.04, bz + 0.04);
      root.add(icicle);
    }
  });

  // Cozy glowing owl hollow on the front (+Z) face
  const hollowY = 0.98;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.036, 7, 14), darkBarkMat);
  rim.scale.set(0.86, 1.15, 0.7);
  rim.position.set(0, hollowY, 0.305);
  root.add(rim);

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FFE3A0',
    emissive: '#FFAA3B',
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const hollowGlow = new THREE.Mesh(new THREE.CircleGeometry(0.125, 14), glowMat);
  hollowGlow.scale.set(0.86, 1.15, 1);
  hollowGlow.position.set(0, hollowY, 0.312);
  hollowGlow.name = 'hollow_glow';
  root.add(hollowGlow);

  // Cute wooden perch peg & snowy ledge under hollow
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.16, 6), barkMat);
  perch.rotation.x = Math.PI / 2;
  perch.position.set(0, hollowY - 0.18, 0.38);
  root.add(perch);
  const perchSnow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), snow);
  perchSnow.scale.set(1.4, 0.45, 1.0);
  perchSnow.position.set(0, hollowY - 0.15, 0.37);
  root.add(perchSnow);

  // Tiny warm-cream shelf fungi on the side bark
  const fungiMat = stdMat('#EDE0C8', 0.78);
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.065 - i * 0.01, 0.04, 0.024, 8), fungiMat);
    sh.position.set(0.28, 0.42 + i * 0.1, 0.14 - i * 0.05);
    root.add(sh);
  }

  const light = new THREE.PointLight('#FFB452', 0.25, 3.8, 1.8);
  light.name = 'hollow_light';
  light.position.set(0, hollowY, 0.56);
  root.add(light);

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateHollowOwlTree(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const flicker = 0.92 + Math.sin(elapsedTime * 3.8 + seed) * 0.06 + Math.cos(elapsedTime * 6.4) * 0.02;
  const glow = group.getObjectByName('hollow_glow') as THREE.Mesh | undefined;
  if (glow) {
    (glow.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.55 + nightFactor * 2.2) * flicker;
  }
  const light = group.getObjectByName('hollow_light') as THREE.PointLight | undefined;
  if (light) {
    light.intensity = nightFactor > 0.12 ? (0.3 + nightFactor * 1.9) * flicker : 0.12;
  }
}

// ─── Bushes & Groundcover ────────────────────────────────────────────────────

/** Frost-tipped lakeside reeds and snow-capped cattails */
export function buildFrostedReeds(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5501);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const bladeMatA = stdMat('#8FA086', 0.85);
  const bladeMatB = stdMat('#B8AD92', 0.85);
  const cattailMat = stdMat('#6B442E', 0.88);
  const tipFrostMat = stdMat('#EBF3F8', 0.72);

  // Small snow/frost base tuft
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  base.scale.set(1.1, 0.28, 1.0);
  root.add(base);

  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  root.add(canopy);

  // Arching frosted reed blades
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const h = 0.45 + rng() * 0.42;
    const spread = 0.14 + rng() * 0.2;
    const bx = Math.cos(a) * (0.04 + rng() * 0.12);
    const bz = Math.sin(a) * (0.04 + rng() * 0.12);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, 0, bz),
      new THREE.Vector3(bx + Math.cos(a) * spread * 0.45, h * 0.58, bz + Math.sin(a) * spread * 0.45),
      new THREE.Vector3(bx + Math.cos(a) * spread, h, bz + Math.sin(a) * spread),
    ]);
    const reed = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 8, 0.013, 5, false),
      i % 2 === 0 ? bladeMatA : bladeMatB
    );
    canopy.add(reed);

    // Tiny frost tip
    const tipPt = curve.getPoint(1);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 5, 5), tipFrostMat);
    tip.scale.set(0.8, 1.6, 0.8);
    tip.position.copy(tipPt);
    canopy.add(tip);
  }

  // 5 velvety cattails with tiny snow caps
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3 + (rng() - 0.5) * 0.3;
    const r = 0.08 + rng() * 0.1;
    const h = 0.68 + rng() * 0.24;
    const leanX = Math.cos(a) * 0.1;
    const leanZ = Math.sin(a) * 0.1;

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, h, 5), bladeMatB);
    stalk.position.set(Math.cos(a) * r + leanX * 0.5, h * 0.5, Math.sin(a) * r + leanZ * 0.5);
    stalk.rotation.z = -leanX * 0.7;
    stalk.rotation.x = leanZ * 0.7;
    canopy.add(stalk);

    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 7), cattailMat);
    head.position.set(Math.cos(a) * r + leanX * 0.86, h * 0.84, Math.sin(a) * r + leanZ * 0.86);
    head.rotation.z = -leanX * 0.7;
    head.rotation.x = leanZ * 0.7;
    canopy.add(head);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), snow);
    cap.position.set(head.position.x, head.position.y + 0.075, head.position.z);
    canopy.add(cap);
  }

  enableShadows(root);
  return root;
}

/** Delicate nodding white-and-ice-blue winter snowdrop flowers poking through snow */
export function buildSnowdropBlooms(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5601);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const stemMat = stdMat('#558467', 0.82);
  const leafMat = stdMat('#699B7C', 0.84);
  const petalMat = stdMat('#FAFDFE', 0.45);
  const innerBellMat = stdMat('#A5DCF0', 0.42);

  // Pillowy patch of snow
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  mound.scale.set(1.15, 0.22, 1.05);
  root.add(mound);

  const spots = [
    { x: 0, z: 0, h: 0.34, ang: 0.4 },
    { x: -0.17, z: 0.1, h: 0.28, ang: 2.3 },
    { x: 0.16, z: 0.12, h: 0.3, ang: 5.5 },
    { x: -0.11, z: -0.15, h: 0.26, ang: 3.9 },
    { x: 0.14, z: -0.13, h: 0.25, ang: 0.9 },
    { x: 0.02, z: 0.19, h: 0.24, ang: 1.6 },
  ];

  for (const sp of spots) {
    const a = sp.ang + (rng() - 0.5) * 0.35;
    const dx = Math.cos(a);
    const dz = Math.sin(a);

    // Narrow arching leaves at the stem base
    for (const s of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.17, 4), leafMat);
      leaf.scale.set(0.45, 1, 1.2);
      leaf.position.set(sp.x + dx * 0.03 * s, 0.09, sp.z + dz * 0.03 * s);
      leaf.rotation.z = -dx * 0.32 * s;
      leaf.rotation.x = dz * 0.32 * s;
      root.add(leaf);
    }

    // Hooked nodding stem
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sp.x, 0.02, sp.z),
      new THREE.Vector3(sp.x + dx * 0.03, sp.h * 0.85, sp.z + dz * 0.03),
      new THREE.Vector3(sp.x + dx * 0.09, sp.h, sp.z + dz * 0.09),
      new THREE.Vector3(sp.x + dx * 0.13, sp.h - 0.045, sp.z + dz * 0.13),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.009, 5, false), stemMat));

    // Nodding bell flower at the hook tip
    const tip = curve.getPoint(1);
    const bellGroup = new THREE.Group();
    bellGroup.position.copy(tip);
    bellGroup.rotation.z = -dx * 0.28;
    bellGroup.rotation.x = dz * 0.28;

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 7), innerBellMat);
    inner.position.y = -0.025;
    bellGroup.add(inner);

    for (let p = 0; p < 3; p++) {
      const pa = (p / 3) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 6), petalMat);
      petal.scale.set(0.62, 1.45, 0.36);
      petal.position.set(Math.cos(pa) * 0.028, -0.028, Math.sin(pa) * 0.028);
      petal.rotation.y = -pa;
      petal.rotation.z = -Math.cos(pa) * 0.34;
      petal.rotation.x = Math.sin(pa) * 0.34;
      bellGroup.add(petal);
    }
    root.add(bellGroup);
  }

  enableShadows(root);
  return root;
}

/** Snowy pine stump surrounded by pale crystalline Frost Cap mushrooms */
export function buildFrostCaps(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5701);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#8C725D');
  const cutWoodMat = stdMat('#D6BFA2', 0.85);
  const snow = getSnowMat();
  const ice = getIceMat();
  const stemMat = stdMat('#EFF6FA', 0.72);
  const capMat = new THREE.MeshStandardMaterial({
    color: '#9EDAF2',
    emissive: '#5EA8CC',
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  const spotMat = stdMat('#FFFFFF', 0.6);

  // Weathered pine stump
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.32, 9), [barkMat, cutWoodMat, barkMat]);
  stump.position.set(-0.08, 0.15, -0.04);
  root.add(stump);

  // Soft snow cap resting on half the stump
  const stumpSnow = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), snow);
  stumpSnow.scale.set(1.05, 0.38, 0.95);
  stumpSnow.position.set(-0.11, 0.3, -0.06);
  root.add(stumpSnow);

  // Cluster of Frost Cap mushrooms around & beside the stump
  const specs = [
    { x: 0.22, y: 0, z: 0.08, s: 1.05 },
    { x: 0.05, y: 0, z: 0.24, s: 0.78 },
    { x: 0.34, y: 0, z: -0.1, s: 0.68 },
    { x: -0.26, y: 0, z: 0.18, s: 0.62 },
    { x: 0.01, y: 0.29, z: 0.04, s: 0.52 },
  ];

  for (const sp of specs) {
    const m = new THREE.Group();
    m.position.set(sp.x, sp.y, sp.z);
    m.scale.setScalar(sp.s);
    m.rotation.z = (rng() - 0.5) * 0.22;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.062, 0.22, 8), stemMat);
    stem.position.y = 0.11;
    m.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      capMat
    );
    cap.position.y = 0.2;
    m.add(cap);

    // Translucent frost rim collar
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.014, 5, 12), ice);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.2;
    m.add(rim);

    // Tiny snowy speckles on cap
    for (let d = 0; d < 5; d++) {
      const a = (d / 5) * Math.PI * 2 + rng() * 0.4;
      const elev = 0.35 + rng() * 0.5;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 5), spotMat);
      dot.position.set(
        Math.cos(a) * Math.sin(elev) * 0.142,
        0.2 + Math.cos(elev) * 0.142,
        Math.sin(a) * Math.sin(elev) * 0.142
      );
      m.add(dot);
    }
    root.add(m);
  }

  enableShadows(root);
  return root;
}

/** Rounded frosted evergreen hedge studded with bright coral-red & pearly winterberries */
export function buildWinterberryHedge(seed: number): THREE.Group {
  const rng = mulberry32(seed + 5801);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const leafA = makeFoliageMat('#2D584B', 0.85);
  const leafB = makeFoliageMat('#3A6D5E', 0.84);
  const redBerry = stdMat('#E04632', 0.35);
  const pearlBerry = stdMat('#F7F4EC', 0.32);

  // Low elongated hedge mound built from organic evergreen puffs
  const lobes: Array<[number, number, number, number]> = [
    [-0.36, 0.24, 0.02, 0.3],
    [0, 0.3, -0.02, 0.36],
    [0.36, 0.24, 0.03, 0.3],
    [-0.18, 0.22, 0.14, 0.24],
    [0.2, 0.21, -0.14, 0.24],
  ];
  lobes.forEach(([x, y, z, r], i) => {
    addOrganicPuff(root, r, x, y, z, i % 2 === 0 ? leafA : leafB, rng, 0.86);
  });

  // Cushioned snow pillows resting on top of the hedge
  for (const [x, y, z, r] of [
    [-0.34, 0.46, 0, 0.23],
    [0, 0.55, -0.02, 0.28],
    [0.34, 0.46, 0.02, 0.22],
  ] as Array<[number, number, number, number]>) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), snow);
    cap.scale.set(1.12, 0.45, 1.05);
    cap.position.set(x, y, z);
    root.add(cap);
  }

  // Cheerful berry clusters peeking out along the sides
  const berryGeo = new THREE.SphereGeometry(0.03, 6, 6);
  for (let i = 0; i < 20; i++) {
    const bx = (rng() - 0.5) * 0.96;
    const ang = rng() * Math.PI * 2;
    const rz = 0.25 + rng() * 0.08;
    const by = 0.14 + rng() * 0.26;
    const berry = new THREE.Mesh(berryGeo, i % 3 === 0 ? pearlBerry : redBerry);
    berry.position.set(bx, by, Math.sin(ang) * rz);
    root.add(berry);
  }

  enableShadows(root);
  return root;
}
