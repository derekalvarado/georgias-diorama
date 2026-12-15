import * as THREE from 'three';
import { getPBRTextures } from '../../engine/textures/painterlyTextures';
import { mulberry32 } from '../../engine/textures/noise';

export function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export function makeFoliageMat(tintHex: string, roughness = 0.84): THREE.MeshStandardMaterial {
  const leafTex = getPBRTextures('foliage_leaf');
  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: leafTex.map,
    normalMap: leafTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness,
    metalness: 0,
  });
}

export function makeBarkMat(tintHex = '#FFFFFF'): THREE.MeshStandardMaterial {
  const barkTex = getPBRTextures('wood_bark');
  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.9,
    metalness: 0,
  });
}

export function addOrganicPuff(
  parent: THREE.Object3D,
  radius: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rng: () => number,
  scaleY = 0.88
): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 1 + (Math.sin(vx * 5.1 + vy * 3.7) * Math.cos(vz * 4.3) * 0.09);
    pos.setXYZ(i, vx * n, vy * n * scaleY, vz * n);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
  parent.add(mesh);
  return mesh;
}

export function buildOakTree(seed: number): THREE.Group {
  const rng = mulberry32(seed + 101);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#D6B89A');

  // Flared storybook trunk
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.28, 1.35, 9);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.position.y = 0.65;
  trunk.rotation.z = (rng() - 0.5) * 0.08;
  root.add(trunk);

  // Subtle surface roots
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + rng() * 0.5;
    const rootLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.42, 6), barkMat);
    rootLeg.position.set(Math.cos(ang) * 0.2, 0.12, Math.sin(ang) * 0.2);
    rootLeg.rotation.z = -Math.cos(ang) * 0.82;
    rootLeg.rotation.x = Math.sin(ang) * 0.82;
    root.add(rootLeg);
  }

  // Two spreading branches
  for (let b = 0; b < 2; b++) {
    const ang = b * 2.7 + rng() * 0.8;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.65, 6), barkMat);
    branch.position.set(Math.cos(ang) * 0.22, 1.18, Math.sin(ang) * 0.22);
    branch.rotation.z = -Math.cos(ang) * 0.55;
    branch.rotation.x = Math.sin(ang) * 0.55;
    root.add(branch);
  }

  // Sunlit-to-shaded storybook canopy
  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  canopy.position.y = 1.4;
  root.add(canopy);

  const deepMat = makeFoliageMat('#6BA352');
  const midMat = makeFoliageMat('#97C45F');
  const sunMat = makeFoliageMat('#C5DF74');

  // Bottom shadow puffs
  addOrganicPuff(canopy, 0.62, -0.38, 0.08, 0.2, deepMat, rng, 0.82);
  addOrganicPuff(canopy, 0.58, 0.42, 0.12, -0.18, deepMat, rng, 0.82);
  addOrganicPuff(canopy, 0.56, 0.08, 0.05, 0.42, deepMat, rng, 0.82);
  addOrganicPuff(canopy, 0.56, -0.18, 0.1, -0.4, deepMat, rng, 0.82);

  // Mid lush puffs
  addOrganicPuff(canopy, 0.68, 0.0, 0.45, 0.0, midMat, rng, 0.9);
  addOrganicPuff(canopy, 0.5, -0.42, 0.44, -0.15, midMat, rng, 0.88);
  addOrganicPuff(canopy, 0.5, 0.36, 0.46, 0.22, midMat, rng, 0.88);

  // Sunlit golden crown
  addOrganicPuff(canopy, 0.46, -0.1, 0.82, -0.05, sunMat, rng, 0.84);
  addOrganicPuff(canopy, 0.34, 0.24, 0.78, 0.12, sunMat, rng, 0.82);

  enableShadows(root);
  return root;
}

export function buildPineTree(seed: number): THREE.Group {
  const rng = mulberry32(seed + 202);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#B89678');

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.95, 8), barkMat);
  trunk.position.y = 0.46;
  root.add(trunk);

  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  canopy.position.y = 0.6;
  root.add(canopy);

  const tiers = [
    { y: 0.32, r: 0.94, h: 0.9, col: '#488153' },
    { y: 0.82, r: 0.8, h: 0.88, col: '#549059' },
    { y: 1.3, r: 0.64, h: 0.85, col: '#63A160' },
    { y: 1.75, r: 0.46, h: 0.78, col: '#78B568' },
    { y: 2.15, r: 0.28, h: 0.64, col: '#92C772' },
  ];

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const geo = new THREE.ConeGeometry(t.r, t.h, 9, 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      if (vy < 0) {
        const ang = Math.atan2(vz, vx);
        const scallop = 1 + Math.sin(ang * 5 + i * 1.4) * 0.11;
        pos.setXYZ(v, vx * scallop, vy - Math.abs(Math.sin(ang * 4.5)) * 0.08, vz * scallop);
      }
    }
    geo.computeVertexNormals();
    const cone = new THREE.Mesh(geo, makeFoliageMat(t.col, 0.86));
    cone.position.y = t.y;
    cone.rotation.y = rng() * Math.PI;
    canopy.add(cone);
  }

  enableShadows(root);
  return root;
}

export function buildBirchTree(seed: number): THREE.Group {
  const rng = mulberry32(seed + 303);
  const root = new THREE.Group();

  // Pale birch bark with subtle dark markings
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EFE9DC';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#524940';
  for (let i = 0; i < 22; i++) {
    const y = rng() * 124;
    const x = rng() * 44;
    ctx.fillRect(x, y, 8 + rng() * 16, 2 + rng() * 2.5);
  }
  const birchTex = new THREE.CanvasTexture(canvas);
  birchTex.colorSpace = THREE.SRGBColorSpace;

  const birchMat = new THREE.MeshStandardMaterial({
    map: birchTex,
    roughness: 0.82,
    metalness: 0,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.55, 8), birchMat);
  trunk.position.y = 0.76;
  trunk.rotation.z = (rng() - 0.5) * 0.12;
  root.add(trunk);

  const canopy = new THREE.Group();
  canopy.name = 'sway_canopy';
  canopy.position.y = 1.42;
  root.add(canopy);

  const matA = makeFoliageMat('#8CC25C');
  const matB = makeFoliageMat('#C8E272');
  const matC = makeFoliageMat('#E5DF76');

  addOrganicPuff(canopy, 0.45, -0.22, 0.05, 0.15, matA, rng, 0.9);
  addOrganicPuff(canopy, 0.44, 0.25, 0.15, -0.14, matA, rng, 0.9);
  addOrganicPuff(canopy, 0.48, 0.0, 0.42, 0.02, matB, rng, 0.92);
  addOrganicPuff(canopy, 0.34, 0.14, 0.7, 0.08, matC, rng, 0.85);

  enableShadows(root);
  return root;
}

export function buildBerryBush(seed: number): THREE.Group {
  const rng = mulberry32(seed + 404);
  const root = new THREE.Group();
  const baseMat = makeFoliageMat('#4D8A46');
  const hiMat = makeFoliageMat('#74B154');

  addOrganicPuff(root, 0.36, 0, 0.24, 0, baseMat, rng, 0.85);
  addOrganicPuff(root, 0.27, -0.24, 0.18, 0.14, baseMat, rng, 0.84);
  addOrganicPuff(root, 0.26, 0.24, 0.2, -0.12, hiMat, rng, 0.86);
  addOrganicPuff(root, 0.24, 0.05, 0.36, 0.12, hiMat, rng, 0.85);

  const isBlue = seed % 2 === 1;
  const berryMat = new THREE.MeshStandardMaterial({
    color: isBlue ? '#4B74C4' : '#D9434F',
    roughness: 0.35,
    metalness: 0.05,
  });
  const berryGeo = new THREE.SphereGeometry(0.045, 7, 7);

  for (let i = 0; i < 14; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.3 + rng() * 1.05;
    const rad = 0.34 + rng() * 0.1;
    const b = new THREE.Mesh(berryGeo, berryMat);
    b.position.set(
      Math.sin(phi) * Math.cos(theta) * rad,
      0.22 + Math.cos(phi) * rad * 0.72,
      Math.sin(phi) * Math.sin(theta) * rad
    );
    root.add(b);
  }

  enableShadows(root);
  return root;
}

export function buildFernCluster(seed: number): THREE.Group {
  const rng = mulberry32(seed + 505);
  const root = new THREE.Group();
  const frondMat = new THREE.MeshStandardMaterial({
    color: '#5B9A48',
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const len = 0.45 + rng() * 0.24;
    const geo = new THREE.PlaneGeometry(0.18, len, 2, 5);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v) + len * 0.5; // shift pivot to base
      const t = vy / len;
      const taper = Math.sin(t * Math.PI) * (1 - t * 0.25);
      const arch = Math.sin(t * Math.PI * 0.8) * 0.14;
      pos.setXYZ(v, vx * taper, vy * 0.75, arch + t * t * 0.24);
    }
    geo.computeVertexNormals();
    const frond = new THREE.Mesh(geo, frondMat);
    frond.rotation.y = ang;
    frond.rotation.x = 0.25 + rng() * 0.25;
    frond.position.y = 0.02;
    root.add(frond);
  }

  enableShadows(root);
  return root;
}

export function buildWildflowers(seed: number): THREE.Group {
  const rng = mulberry32(seed + 606);
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#5A9446', roughness: 0.85 });
  const centerMat = new THREE.MeshStandardMaterial({ color: '#F5C443', roughness: 0.65 });
  const petalPalette = ['#FFFDF5', '#F06A5B', '#9D84D9', '#FFD154', '#F49AC1'];

  // Tiny leafy base blades
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + rng() * 0.5;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), stemMat);
    leaf.position.set(Math.cos(ang) * 0.16, 0.08, Math.sin(ang) * 0.16);
    leaf.rotation.z = -Math.cos(ang) * 0.45;
    leaf.rotation.x = Math.sin(ang) * 0.45;
    root.add(leaf);
  }

  // 9 colorful storybook blossoms
  for (let i = 0; i < 9; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * 0.36;
    const h = 0.2 + rng() * 0.22;
    const fx = Math.cos(ang) * dist;
    const fz = Math.sin(ang) * dist;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, h, 5), stemMat);
    stem.position.set(fx, h * 0.5, fz);
    root.add(stem);

    const col = petalPalette[Math.floor(rng() * petalPalette.length)];
    const petalMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 });

    if (col === '#9D84D9') {
      // Lavender spike
      for (let b = 0; b < 4; b++) {
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.036 - b * 0.004, 6, 6), petalMat);
        bud.position.set(fx, h - 0.04 + b * 0.045, fz);
        root.add(bud);
      }
    } else {
      // Daisy / poppy bloom
      const head = new THREE.Group();
      head.position.set(fx, h, fz);
      head.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), centerMat);
      head.add(center);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), petalMat);
        pet.scale.set(1.1, 0.45, 0.8);
        pet.position.set(Math.cos(pa) * 0.045, 0, Math.sin(pa) * 0.045);
        head.add(pet);
      }
      root.add(head);
    }
  }

  enableShadows(root);
  return root;
}

export function buildMushrooms(seed: number): THREE.Group {
  const rng = mulberry32(seed + 707);
  const root = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: '#F6EBD4', roughness: 0.8 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#D44B3E', roughness: 0.55 });
  const spotMat = new THREE.MeshStandardMaterial({ color: '#FFFBF0', roughness: 0.7 });

  const specs = [
    { x: 0, z: 0, s: 1.0 },
    { x: -0.2, z: 0.14, s: 0.72 },
    { x: 0.18, z: 0.12, s: 0.62 },
    { x: 0.08, z: -0.18, s: 0.52 },
  ];

  for (const sp of specs) {
    const m = new THREE.Group();
    m.position.set(sp.x, 0, sp.z);
    m.scale.setScalar(sp.s);
    m.rotation.z = (rng() - 0.5) * 0.22;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.24, 8), stemMat);
    stem.position.y = 0.12;
    m.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      capMat
    );
    cap.position.y = 0.21;
    m.add(cap);

    for (let d = 0; d < 6; d++) {
      const a = (d / 6) * Math.PI * 2 + rng() * 0.4;
      const elev = 0.35 + rng() * 0.55;
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 5, 5), spotMat);
      spot.position.set(
        Math.cos(a) * Math.sin(elev) * 0.155,
        0.21 + Math.cos(elev) * 0.155,
        Math.sin(a) * Math.sin(elev) * 0.155
      );
      m.add(spot);
    }
    root.add(m);
  }

  enableShadows(root);
  return root;
}

export function animateTreeSway(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  _nightFactor: number,
  breeze: number
): void {
  const canopy = group.getObjectByName('sway_canopy');
  if (!canopy) return;
  const amp = Math.max(0, Math.min(1, breeze)) * 2.4;
  if (amp <= 0) {
    canopy.rotation.z = 0;
    canopy.rotation.x = 0;
    return;
  }
  canopy.rotation.z = Math.sin(elapsedTime * 1.25 + seed) * 0.032 * amp;
  canopy.rotation.x = Math.cos(elapsedTime * 0.95 + seed * 1.3) * 0.022 * amp;
}
