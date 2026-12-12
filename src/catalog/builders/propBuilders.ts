import * as THREE from 'three';
import { getPBRTextures } from '../../engine/textures/painterlyTextures';
import { mulberry32 } from '../../engine/textures/noise';

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function makeRockGeometry(radius: number, seed: number, squashY = 0.72): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const warp =
      1 +
      Math.sin(vx * 3.8 + seed) * 0.11 +
      Math.cos(vz * 4.2 - seed * 0.7) * 0.1 +
      Math.sin(vy * 5.0 + seed * 1.3) * 0.07;
    pos.setXYZ(i, vx * warp, vy * warp * squashY, vz * warp);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildMossyBoulder(seed: number): THREE.Group {
  const rng = mulberry32(seed + 801);
  const root = new THREE.Group();
  const stoneTex = getPBRTextures('mossy_stone');
  const mossTex = getPBRTextures('woodland_moss');

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.86,
  });

  const mossMat = new THREE.MeshStandardMaterial({
    map: mossTex.map,
    normalMap: mossTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.92,
  });

  const mainRock = new THREE.Mesh(makeRockGeometry(0.48, seed, 0.72), stoneMat);
  mainRock.position.set(0, 0.24, 0);
  root.add(mainRock);

  // Soft mossy cap resting on top of boulder
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
    mossMat
  );
  cap.scale.set(1.02, 0.55, 0.95);
  cap.position.set(0.02, 0.38, -0.02);
  root.add(cap);

  // Companion smaller stone
  const sideRock = new THREE.Mesh(makeRockGeometry(0.24, seed + 17, 0.7), stoneMat);
  sideRock.position.set(0.42, 0.12, 0.22);
  sideRock.rotation.y = rng() * Math.PI;
  root.add(sideRock);

  enableShadows(root);
  return root;
}

export function buildSteppingStones(seed: number): THREE.Group {
  const rng = mulberry32(seed + 855);
  const root = new THREE.Group();
  const stoneTex = getPBRTextures('mossy_stone');
  const mat = new THREE.MeshStandardMaterial({
    color: '#DCD9CE',
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.72,
  });

  const coords = [
    { x: -0.48, z: -0.14, r: 0.22 },
    { x: -0.1, z: 0.12, r: 0.25 },
    { x: 0.28, z: -0.08, r: 0.21 },
    { x: 0.62, z: 0.14, r: 0.19 },
  ];

  for (let i = 0; i < coords.length; i++) {
    const c = coords[i];
    const stone = new THREE.Mesh(makeRockGeometry(c.r, seed + i * 31, 0.34), mat);
    stone.position.set(c.x, 0.04, c.z);
    stone.rotation.y = rng() * Math.PI * 2;
    root.add(stone);
  }

  enableShadows(root);
  return root;
}

export function buildMossyLog(seed: number): THREE.Group {
  const rng = mulberry32(seed + 888);
  const root = new THREE.Group();
  const barkTex = getPBRTextures('wood_bark');
  const mossTex = getPBRTextures('woodland_moss');

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
  });
  const endMat = new THREE.MeshStandardMaterial({ color: '#C8A377', roughness: 0.88 });
  const mossMat = new THREE.MeshStandardMaterial({
    map: mossTex.map,
    roughness: 0.94,
  });

  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.35, 10), [
    barkMat,
    endMat,
    endMat,
  ]);
  log.rotation.z = Math.PI / 2;
  log.position.y = 0.16;
  root.add(log);

  // Moss patches draping the top
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mossMat);
    m.scale.set(1.4, 0.45, 0.9);
    m.position.set(-0.32 + i * 0.34, 0.31, (rng() - 0.5) * 0.05);
    root.add(m);
  }

  // Tiny orange shelf mushrooms
  const shroomMat = new THREE.MeshStandardMaterial({ color: '#E2964A', roughness: 0.65 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.025, 8), shroomMat);
    s.position.set(-0.15 + i * 0.12, 0.22 + (i % 2) * 0.04, 0.18);
    root.add(s);
  }

  enableShadows(root);
  return root;
}

export function buildLanternBridge(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const plankTex = getPBRTextures('timber_planks');
  const woodMat = new THREE.MeshStandardMaterial({
    map: plankTex.map,
    normalMap: plankTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.78,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: '#A27046',
    map: plankTex.map,
    roughness: 0.82,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#3D3B38',
    roughness: 0.5,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#FFF1C7',
    emissive: '#FFAA3B',
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  const bridgeSpan = 2.65;
  const bridgeWidth = 1.05;
  const archHeight = 0.44;
  const plankCount = 13;

  // Curved arched wooden deck planks
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1); // 0..1
    const x = (t - 0.5) * bridgeSpan;
    const archY = Math.sin(t * Math.PI) * archHeight;
    const slope = Math.cos(t * Math.PI) * (archHeight * Math.PI / bridgeSpan);

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeSpan / plankCount - 0.025, 0.075, bridgeWidth),
      woodMat
    );
    plank.position.set(x, archY, 0);
    plank.rotation.z = Math.atan(slope);
    root.add(plank);
  }

  // Side support stringers & curved railings
  const postPositions = [-1.18, -0.58, 0, 0.58, 1.18];
  for (const side of [-1, 1]) {
    const z = side * (bridgeWidth * 0.46);
    const railPts: THREE.Vector3[] = [];
    const midRailPts: THREE.Vector3[] = [];

    for (const px of postPositions) {
      const t = (px + bridgeSpan * 0.5) / bridgeSpan;
      const py = Math.sin(t * Math.PI) * archHeight;

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.54, 0.095), postMat);
      post.position.set(px, py + 0.26, z);
      root.add(post);

      // Cute rounded post cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.12), postMat);
      cap.position.set(px, py + 0.54, z);
      root.add(cap);

      railPts.push(new THREE.Vector3(px, py + 0.48, z));
      midRailPts.push(new THREE.Vector3(px, py + 0.27, z));
    }

    const topCurve = new THREE.CatmullRomCurve3(railPts);
    const topRail = new THREE.Mesh(new THREE.TubeGeometry(topCurve, 20, 0.038, 6, false), postMat);
    root.add(topRail);

    const midCurve = new THREE.CatmullRomCurve3(midRailPts);
    const midRail = new THREE.Mesh(new THREE.TubeGeometry(midCurve, 20, 0.024, 6, false), postMat);
    root.add(midRail);
  }

  // Two hanging cozy lanterns at diagonal bridge ends
  const lanternCoords: Array<[number, number]> = [
    [-1.18, -bridgeWidth * 0.46],
    [1.18, bridgeWidth * 0.46],
  ];

  lanternCoords.forEach(([lx, lz], idx) => {
    const t = (lx + bridgeSpan * 0.5) / bridgeSpan;
    const py = Math.sin(t * Math.PI) * archHeight;
    const lanternGroup = new THREE.Group();
    lanternGroup.position.set(lx + (lx < 0 ? -0.09 : 0.09), py + 0.34, lz);

    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.025), ironMat);
    hook.position.set(lx < 0 ? 0.05 : -0.05, 0.12, 0);
    lanternGroup.add(hook);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.08, 6), ironMat);
    roof.position.y = 0.07;
    lanternGroup.add(roof);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 6), glassMat);
    glass.name = `lantern_glass_${idx}`;
    lanternGroup.add(glass);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.03, 6), ironMat);
    base.position.y = -0.07;
    lanternGroup.add(base);

    const light = new THREE.PointLight('#FFB347', 0.3, 4.2, 1.8);
    light.name = `lantern_light_${idx}`;
    light.position.y = 0;
    lanternGroup.add(light);

    root.add(lanternGroup);
  });

  enableShadows(root);
  return root;
}

export function animateLanternBridge(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const glow = 0.25 + nightFactor * 2.1;
  const flicker = 0.92 + Math.sin(elapsedTime * 5.2 + seed) * 0.08;

  for (let i = 0; i < 2; i++) {
    const light = group.getObjectByName(`lantern_light_${i}`) as THREE.PointLight | undefined;
    if (light) {
      light.intensity = nightFactor > 0.12 ? glow * flicker : 0.15;
    }
    const glass = group.getObjectByName(`lantern_glass_${i}`) as THREE.Mesh | undefined;
    if (glass && (glass.material as THREE.MeshStandardMaterial).emissiveIntensity !== undefined) {
      (glass.material as THREE.MeshStandardMaterial).emissiveIntensity =
        (0.45 + nightFactor * 2.4) * flicker;
    }
  }
}

export function buildCampfire(seed: number): THREE.Group {
  const rng = mulberry32(seed + 920);
  const root = new THREE.Group();
  const stoneTex = getPBRTextures('mossy_stone');
  const barkTex = getPBRTextures('wood_bark');

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    roughness: 0.88,
  });
  const logMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    roughness: 0.9,
  });

  // Ring of 8 hearth stones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.Mesh(makeRockGeometry(0.11, seed + i * 9, 0.72), stoneMat);
    s.position.set(Math.cos(a) * 0.34, 0.06, Math.sin(a) * 0.34);
    root.add(s);
  }

  // Crossed logs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.3;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.56, 7), logMat);
    log.position.set(0, 0.12, 0);
    log.rotation.z = Math.PI / 2 - 0.38;
    log.rotation.y = a;
    root.add(log);
  }

  // Glowing ember mound
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#FF6B2B',
    emissive: '#FF5511',
    emissiveIntensity: 1.5,
    roughness: 0.7,
  });
  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), emberMat);
  embers.scale.set(1.2, 0.4, 1.2);
  embers.position.y = 0.05;
  root.add(embers);

  // Layered cartoon-painterly flame tongues
  const flameGroup = new THREE.Group();
  flameGroup.name = 'campfire_flames';
  flameGroup.position.y = 0.12;
  root.add(flameGroup);

  const outerFlameMat = new THREE.MeshStandardMaterial({
    color: '#FF7C2B',
    emissive: '#FF641A',
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  const innerFlameMat = new THREE.MeshStandardMaterial({
    color: '#FFE066',
    emissive: '#FFC93C',
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const mainFlame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7), outerFlameMat);
  mainFlame.position.y = 0.19;
  flameGroup.add(mainFlame);

  const coreFlame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), innerFlameMat);
  coreFlame.position.set(0.02, 0.14, 0.01);
  flameGroup.add(coreFlame);

  for (let i = 0; i < 2; i++) {
    const sideFlame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 6), outerFlameMat);
    sideFlame.position.set((i === 0 ? -1 : 1) * 0.08, 0.12, (rng() - 0.5) * 0.08);
    sideFlame.rotation.z = (i === 0 ? 1 : -1) * 0.22;
    flameGroup.add(sideFlame);
  }

  const fireLight = new THREE.PointLight('#FF8E3C', 1.4, 5.5, 1.7);
  fireLight.name = 'campfire_light';
  fireLight.position.y = 0.42;
  root.add(fireLight);

  enableShadows(root);
  return root;
}

export function animateCampfire(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const flames = group.getObjectByName('campfire_flames');
  const flicker =
    0.88 +
    Math.sin(elapsedTime * 9.5 + seed) * 0.08 +
    Math.sin(elapsedTime * 15.3 + seed * 2) * 0.06;

  if (flames) {
    flames.scale.set(0.95 + (flicker - 0.88) * 0.6, flicker * 1.05, 0.95 + (flicker - 0.88) * 0.6);
    flames.rotation.y = Math.sin(elapsedTime * 3.1 + seed) * 0.22;
  }

  const light = group.getObjectByName('campfire_light') as THREE.PointLight | undefined;
  if (light) {
    light.intensity = (0.75 + nightFactor * 2.4) * flicker;
  }
}
