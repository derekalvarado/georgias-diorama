import * as THREE from 'three';

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export interface DeerStyle {
  coatHex: string;
  bellyHex: string;
  hoofHex: string;
  spots: boolean;
}

const FAWN_STYLE: DeerStyle = { coatHex: '#B87B49', bellyHex: '#EBD9BC', hoofHex: '#463226', spots: true };

// 1. SPOTTED FAWN / DEER
export function buildDeer(seed: number): THREE.Group {
  return buildDeerWithStyle(seed, FAWN_STYLE);
}

export function buildDeerWithStyle(_seed: number, style: DeerStyle): THREE.Group {
  const root = new THREE.Group();

  const coatMat = new THREE.MeshStandardMaterial({ color: style.coatHex, roughness: 0.82 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: style.bellyHex, roughness: 0.86 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: style.hoofHex, roughness: 0.72 });
  const spotMat = new THREE.MeshStandardMaterial({ color: '#F7EDD6', roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#221814', roughness: 0.2 });

  // Rounded cozy torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 8, 12), coatMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.44, 0);
  root.add(body);

  // Soft cream underbelly
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bellyMat);
  belly.scale.set(1.5, 0.72, 0.85);
  belly.position.set(0, 0.38, 0);
  root.add(belly);

  // Delicate fawn back spots
  const spots: Array<[number, number, number]> = [
    [-0.14, 0.56, 0.08],
    [-0.03, 0.58, 0.1],
    [0.08, 0.57, 0.07],
    [-0.12, 0.55, -0.09],
    [0.01, 0.58, -0.08],
    [0.11, 0.55, -0.06],
    [-0.06, 0.59, 0.0],
  ];
  for (const [sx, sy, sz] of style.spots ? spots : []) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), spotMat);
    sp.scale.set(1.1, 0.5, 1.1);
    sp.position.set(sx, sy, sz);
    root.add(sp);
  }

  // 4 slender legs + hooves
  const legCoords: Array<[number, number]> = [
    [0.16, 0.075],
    [0.16, -0.075],
    [-0.16, 0.075],
    [-0.16, -0.075],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.38, 7), coatMat);
    leg.position.set(lx, 0.21, lz);
    root.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.05, 7), hoofMat);
    hoof.position.set(lx, 0.025, lz);
    root.add(hoof);
  }

  // Fluffy cream-tipped tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), bellyMat);
  tail.position.set(-0.31, 0.48, 0);
  tail.rotation.z = 0.85;
  root.add(tail);

  // Animated neck + head pivot
  const neckPivot = new THREE.Group();
  neckPivot.name = 'deer_neck';
  neckPivot.position.set(0.22, 0.5, 0);
  root.add(neckPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.34, 8), coatMat);
  neck.position.set(0.06, 0.14, 0);
  neck.rotation.z = -0.35;
  neckPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), coatMat);
  head.scale.set(1.25, 0.92, 0.88);
  head.position.set(0.16, 0.31, 0);
  neckPivot.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bellyMat);
  snout.scale.set(1.15, 0.8, 0.82);
  snout.position.set(0.27, 0.28, 0);
  neckPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), hoofMat);
  nose.position.set(0.32, 0.29, 0);
  neckPivot.add(nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
    eye.position.set(0.21, 0.33, side * 0.072);
    neckPivot.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), coatMat);
    ear.position.set(0.11, 0.41, side * 0.07);
    ear.rotation.z = 0.35;
    ear.rotation.x = side * 0.45;
    neckPivot.add(ear);
  }

  enableShadows(root);
  return root;
}

export function animateDeer(group: THREE.Group, elapsedTime: number, seed: number): void {
  const neck = group.getObjectByName('deer_neck');
  if (!neck) return;
  const cycle = Math.sin(elapsedTime * 0.75 + seed);
  // Gentle grazing dip & curious head lift
  neck.rotation.z = -0.25 + Math.max(0, cycle) * -0.58;
  neck.rotation.y = Math.sin(elapsedTime * 0.42 + seed * 1.7) * 0.16;
}

export interface FoxStyle {
  furHex: string;
  creamHex: string;
  darkHex: string;
}

const RED_FOX_STYLE: FoxStyle = { furHex: '#DC6A2B', creamHex: '#FAF1E0', darkHex: '#332520' };

// 2. SEATED RED FOX (matching Georgia's storybook concept!)
export function buildFox(seed: number): THREE.Group {
  return buildFoxWithStyle(seed, RED_FOX_STYLE);
}

export function buildFoxWithStyle(_seed: number, style: FoxStyle): THREE.Group {
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({ color: style.furHex, roughness: 0.8 });
  const creamMat = new THREE.MeshStandardMaterial({ color: style.creamHex, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: style.darkHex, roughness: 0.65 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1A1311', roughness: 0.18 });

  // Plump seated body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), furMat);
  body.scale.set(0.95, 1.18, 0.92);
  body.position.set(0, 0.2, 0);
  root.add(body);

  // Snowy cream chest bib
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), creamMat);
  chest.scale.set(0.95, 1.05, 0.72);
  chest.position.set(0.09, 0.22, 0);
  root.add(chest);

  // Front dark paws tucked neatly
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.2, 7), darkMat);
    leg.position.set(0.11, 0.1, side * 0.058);
    root.add(leg);
  }

  // Animated head
  const headGroup = new THREE.Group();
  headGroup.name = 'fox_head';
  headGroup.position.set(0.06, 0.42, 0);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), furMat);
  head.scale.set(1.08, 0.92, 1.04);
  headGroup.add(head);

  // Cream cheek puffs & pointed snout
  const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), creamMat);
  cheeks.scale.set(0.92, 0.6, 1.12);
  cheeks.position.set(0.03, -0.045, 0);
  headGroup.add(cheeks);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 8), furMat);
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.16, -0.02, 0);
  headGroup.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), darkMat);
  nose.position.set(0.23, -0.02, 0);
  headGroup.add(nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat);
    eye.position.set(0.11, 0.025, side * 0.075);
    headGroup.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 6), furMat);
    ear.position.set(-0.01, 0.14, side * 0.085);
    ear.rotation.x = side * 0.22;
    headGroup.add(ear);

    const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 6), darkMat);
    earTip.position.set(-0.01, 0.2, side * 0.095);
    earTip.rotation.x = side * 0.22;
    headGroup.add(earTip);
  }

  // Fluffy curved white-tipped bushy tail
  const tailPivot = new THREE.Group();
  tailPivot.name = 'fox_tail';
  tailPivot.position.set(-0.12, 0.1, 0.02);
  root.add(tailPivot);

  const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furMat);
  tailBase.scale.set(1.6, 0.85, 0.88);
  tailBase.position.set(-0.12, 0.04, 0.08);
  tailBase.rotation.y = 0.55;
  tailPivot.add(tailBase);

  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.18, 8), creamMat);
  tailTip.position.set(-0.22, 0.08, 0.2);
  tailTip.rotation.z = 1.25;
  tailTip.rotation.y = 0.8;
  tailPivot.add(tailTip);

  enableShadows(root);
  return root;
}

export function animateFox(group: THREE.Group, elapsedTime: number, seed: number): void {
  const tail = group.getObjectByName('fox_tail');
  if (tail) {
    tail.rotation.y = Math.sin(elapsedTime * 2.2 + seed) * 0.18;
  }
  const head = group.getObjectByName('fox_head');
  if (head) {
    head.rotation.y = Math.sin(elapsedTime * 0.85 + seed * 1.4) * 0.24;
    head.rotation.x = Math.sin(elapsedTime * 0.6 + seed) * 0.08;
  }
}

export interface BunnyStyle {
  furHex: string;
  creamHex: string;
  /** Optional darker ear tips (snowshoe hare look) */
  earTipHex?: string;
}

const COTTONTAIL_STYLE: BunnyStyle = { furHex: '#D3B89C', creamHex: '#F9F3E7' };
const WHITE_BUNNY_STYLE: BunnyStyle = { furHex: '#F6F3EE', creamHex: '#FFFFFF' };

// 3. COTTONTAIL BUNNY
export function buildBunny(seed: number): THREE.Group {
  return buildBunnyWithStyle(seed, COTTONTAIL_STYLE);
}

/** Same cottontail shape in a soft all-white coat */
export function buildWhiteBunny(seed: number): THREE.Group {
  return buildBunnyWithStyle(seed, WHITE_BUNNY_STYLE);
}

export function buildBunnyWithStyle(_seed: number, style: BunnyStyle): THREE.Group {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bunny_body';
  root.add(bodyGroup);

  const furMat = new THREE.MeshStandardMaterial({ color: style.furHex, roughness: 0.86 });
  const creamMat = new THREE.MeshStandardMaterial({ color: style.creamHex, roughness: 0.88 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: '#E99DA2', roughness: 0.65 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1E1614', roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), furMat);
  body.scale.set(1.18, 0.92, 0.94);
  body.position.set(0, 0.13, 0);
  bodyGroup.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), furMat);
  head.position.set(0.12, 0.23, 0);
  bodyGroup.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), pinkMat);
  nose.position.set(0.21, 0.22, 0);
  bodyGroup.add(nose);

  // Cotton-ball tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), creamMat);
  tail.position.set(-0.15, 0.13, 0);
  bodyGroup.add(tail);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), eyeMat);
    eye.position.set(0.18, 0.255, side * 0.058);
    bodyGroup.add(eye);

    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 5, 6), furMat);
    ear.name = side === -1 ? 'bunny_ear_l' : 'bunny_ear_r';
    ear.position.set(0.1, 0.36, side * 0.042);
    ear.rotation.z = 0.18;
    ear.rotation.x = side * 0.16;
    bodyGroup.add(ear);

    if (style.earTipHex) {
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.023, 6, 6),
        new THREE.MeshStandardMaterial({ color: style.earTipHex, roughness: 0.8 })
      );
      tip.scale.set(1, 1.3, 1);
      tip.position.set(0, 0.072, 0);
      ear.add(tip);
    }
  }

  enableShadows(root);
  return root;
}

export function animateBunny(group: THREE.Group, elapsedTime: number, seed: number): void {
  const body = group.getObjectByName('bunny_body');
  if (body) {
    // Periodic tiny joyful hop
    const phase = (elapsedTime * 0.9 + seed) % 4.0;
    const hop = phase < 0.45 ? Math.sin((phase / 0.45) * Math.PI) * 0.11 : 0;
    body.position.y = hop;
  }
  const earL = group.getObjectByName('bunny_ear_l');
  if (earL) {
    earL.rotation.z = 0.18 + Math.sin(elapsedTime * 4.5 + seed) * 0.1;
  }
}

// 4. POND DUCKS (Mallard + Golden Duck pair floating on streams!)
function buildSingleDuck(isMallard: boolean): THREE.Group {
  const duck = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isMallard ? '#8E7B6A' : '#F3C64E',
    roughness: 0.72,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: isMallard ? '#246B48' : '#F6CE5A',
    roughness: 0.55,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: isMallard ? '#5C4D42' : '#E3AE38',
    roughness: 0.76,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#E89B34', roughness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1B1614', roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), bodyMat);
  body.scale.set(1.38, 0.78, 0.92);
  body.position.set(0, 0.06, 0);
  duck.add(body);

  // Tail tuft
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 6), wingMat);
  tail.position.set(-0.17, 0.1, 0);
  tail.rotation.z = 0.9;
  duck.add(tail);

  // Wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), wingMat);
    wing.scale.set(1.25, 0.58, 0.38);
    wing.position.set(-0.01, 0.08, side * 0.095);
    duck.add(wing);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), headMat);
  head.position.set(0.13, 0.17, 0);
  duck.add(head);

  if (isMallard) {
    // Classic white neck ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.013, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.12, 0.12, 0);
    duck.add(ring);
  }

  const beak = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 6), beakMat);
  beak.scale.set(1.45, 0.45, 0.78);
  beak.position.set(0.21, 0.155, 0);
  duck.add(beak);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 5, 5), eyeMat);
    eye.position.set(0.175, 0.185, side * 0.048);
    duck.add(eye);
  }

  return duck;
}

export function buildDucks(_seed: number): THREE.Group {
  const root = new THREE.Group();

  const mallard = buildSingleDuck(true);
  mallard.name = 'duck_1';
  mallard.position.set(-0.18, 0, -0.08);
  mallard.rotation.y = 0.35;
  root.add(mallard);

  const golden = buildSingleDuck(false);
  golden.name = 'duck_2';
  golden.position.set(0.22, 0, 0.16);
  golden.rotation.y = -0.65;
  golden.scale.setScalar(0.92);
  root.add(golden);

  enableShadows(root);
  return root;
}

export function animateDucks(group: THREE.Group, elapsedTime: number, seed: number): void {
  const d1 = group.getObjectByName('duck_1');
  if (d1) {
    d1.position.y = Math.sin(elapsedTime * 2.4 + seed) * 0.022;
    d1.rotation.z = Math.sin(elapsedTime * 1.9 + seed) * 0.06;
    d1.rotation.y = 0.35 + Math.sin(elapsedTime * 0.7 + seed) * 0.18;
  }
  const d2 = group.getObjectByName('duck_2');
  if (d2) {
    d2.position.y = Math.sin(elapsedTime * 2.6 + seed + 1.4) * 0.022;
    d2.rotation.z = Math.cos(elapsedTime * 2.0 + seed) * 0.06;
    d2.rotation.y = -0.65 + Math.cos(elapsedTime * 0.65 + seed) * 0.18;
  }
}

// 5. CUTE POND FROG (plump storybook frog with big shiny eyes, rosy cheeks, croaking throat & hop!)
export function buildFrog(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'frog_body';
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#5FB855', roughness: 0.56 });
  const spotMat = new THREE.MeshStandardMaterial({ color: '#3E8A42', roughness: 0.64 });
  const footMat = new THREE.MeshStandardMaterial({ color: '#74C85E', roughness: 0.6 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#F3ECBF', roughness: 0.78 });
  const blushMat = new THREE.MeshStandardMaterial({ color: '#F2919B', roughness: 0.72 });
  const smileMat = new THREE.MeshStandardMaterial({ color: '#2B4226', roughness: 0.55 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#FFFDF6', roughness: 0.24 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#1A1614', roughness: 0.12 });
  const shineMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    emissive: '#FFFFFF',
    emissiveIntensity: 0.25,
    roughness: 0.08,
  });

  // Plump seated pear-shaped torso tilted gently upright
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), skinMat);
  torso.scale.set(1.22, 0.88, 1.08);
  torso.rotation.z = 0.24;
  torso.position.set(-0.015, 0.132, 0);
  bodyGroup.add(torso);

  // Soft buttercream belly
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 10), bellyMat);
  belly.scale.set(1.12, 0.78, 0.94);
  belly.rotation.z = 0.24;
  belly.position.set(0.02, 0.098, 0);
  bodyGroup.add(belly);

  // Inflatable croaking throat sac under the chin
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bellyMat);
  throat.name = 'frog_throat';
  throat.scale.set(1.05, 0.85, 1.05);
  throat.position.set(0.128, 0.125, 0);
  bodyGroup.add(throat);

  // Broad cute frog head & rounded happy snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), skinMat);
  head.scale.set(1.12, 0.78, 1.18);
  head.position.set(0.085, 0.195, 0);
  bodyGroup.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10), skinMat);
  snout.scale.set(1.05, 0.62, 1.18);
  snout.position.set(0.13, 0.175, 0);
  bodyGroup.add(snout);

  // Sweet curved storybook smile hugging the front of the snout
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.184, 0.181, -0.092),
    new THREE.Vector3(0.215, 0.166, -0.056),
    new THREE.Vector3(0.228, 0.16, 0),
    new THREE.Vector3(0.215, 0.166, 0.056),
    new THREE.Vector3(0.184, 0.181, 0.092),
  ]);
  const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 18, 0.0048, 6, false), smileMat);
  bodyGroup.add(smile);

  // Cute clover-green back spots visible from above
  const backSpots: Array<[number, number, number, number]> = [
    [-0.085, 0.228, 0.048, 0.028],
    [-0.025, 0.246, -0.052, 0.024],
    [-0.132, 0.188, -0.036, 0.022],
    [-0.055, 0.242, 0.004, 0.02],
    [-0.115, 0.205, 0.068, 0.018],
  ];
  for (const [sx, sy, sz, sr] of backSpots) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 6), spotMat);
    spot.scale.set(1.2, 0.45, 1.05);
    spot.rotation.z = 0.25;
    spot.position.set(sx, sy, sz);
    bodyGroup.add(spot);
  }

  for (const side of [-1, 1]) {
    // Delicate tiny nostrils
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), smileMat);
    nostril.scale.set(0.7, 0.65, 0.9);
    nostril.position.set(0.214, 0.206, side * 0.028);
    bodyGroup.add(nostril);

    // Soft flush rosy coral-pink cheek blush
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), blushMat);
    cheek.scale.set(0.92, 0.56, 0.24);
    cheek.rotation.y = side * -0.58;
    cheek.position.set(0.166, 0.184, side * 0.096);
    bodyGroup.add(cheek);

    // Big perched storybook eyes on top of head
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 10), skinMat);
    eyeSocket.position.set(0.098, 0.268, side * 0.068);
    bodyGroup.add(eyeSocket);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), scleraMat);
    sclera.position.set(0.118, 0.273, side * 0.076);
    bodyGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), pupilMat);
    pupil.position.set(0.139, 0.276, side * 0.084);
    bodyGroup.add(pupil);

    // Sparkling double catchlights tucked flush on the glossy pupil
    const shineBig = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), shineMat);
    shineBig.position.set(0.157, 0.289, side * 0.092);
    bodyGroup.add(shineBig);

    const shineSmall = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 6, 6), shineMat);
    shineSmall.position.set(0.16, 0.267, side * 0.095);
    bodyGroup.add(shineSmall);

    // Folded plump hind thigh
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), skinMat);
    thigh.scale.set(1.36, 0.76, 0.74);
    thigh.rotation.y = side * -0.32;
    thigh.rotation.z = 0.18;
    thigh.position.set(-0.055, 0.092, side * 0.128);
    bodyGroup.add(thigh);

    // Tucked hind calf
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.092, 6, 8), skinMat);
    calf.rotation.z = Math.PI / 2 - 0.1;
    calf.rotation.y = side * -0.22;
    calf.position.set(-0.065, 0.04, side * 0.148);
    bodyGroup.add(calf);

    // Webbed hind foot + 3 splayed toes with round frog toe-pads
    const hindFoot = new THREE.Group();
    hindFoot.position.set(0.008, 0.014, side * 0.162);
    hindFoot.rotation.y = side * -0.38;
    bodyGroup.add(hindFoot);

    const hindPad = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), footMat);
    hindPad.scale.set(1.25, 0.36, 1.08);
    hindFoot.add(hindPad);

    for (const toeAngle of [-0.42, 0, 0.42]) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.044, 4, 6), footMat);
      toe.rotation.z = Math.PI / 2;
      toe.rotation.y = toeAngle;
      toe.position.set(Math.cos(toeAngle) * 0.038, 0, -Math.sin(toeAngle) * 0.038);
      hindFoot.add(toe);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), footMat);
      tip.scale.set(1.0, 0.7, 1.0);
      tip.position.set(Math.cos(toeAngle) * 0.064, 0, -Math.sin(toeAngle) * 0.064);
      hindFoot.add(tip);
    }

    // Chubby front arm
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.088, 6, 8), skinMat);
    arm.position.set(0.108, 0.074, side * 0.106);
    arm.rotation.z = 0.46;
    arm.rotation.x = side * -0.1;
    bodyGroup.add(arm);

    // Cute 3-fingered front hand with round toe-pads
    const frontHand = new THREE.Group();
    frontHand.position.set(0.15, 0.013, side * 0.112);
    frontHand.rotation.y = side * -0.22;
    bodyGroup.add(frontHand);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), footMat);
    palm.scale.set(1.1, 0.42, 1.0);
    frontHand.add(palm);

    for (const fingerAngle of [-0.48, 0, 0.48]) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.028, 4, 6), footMat);
      finger.rotation.z = Math.PI / 2;
      finger.rotation.y = fingerAngle;
      finger.position.set(Math.cos(fingerAngle) * 0.024, 0, -Math.sin(fingerAngle) * 0.024);
      frontHand.add(finger);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 6, 6), footMat);
      tip.scale.set(1.0, 0.72, 1.0);
      tip.position.set(Math.cos(fingerAngle) * 0.042, 0, -Math.sin(fingerAngle) * 0.042);
      frontHand.add(tip);
    }
  }

  enableShadows(root);
  return root;
}

export function animateFrog(group: THREE.Group, elapsedTime: number, seed: number): void {
  const body = group.getObjectByName('frog_body');
  if (body) {
    // Playful periodic crouch -> hop -> squishy landing cycle
    const cycle = (elapsedTime * 0.85 + seed * 1.3) % 4.2;
    let y = 0;
    let scaleY = 1;
    let scaleXZ = 1;
    let pitch = 0;

    if (cycle < 0.22) {
      // Cute anticipation crouch
      const t = Math.sin((cycle / 0.22) * Math.PI);
      scaleY = 1 - t * 0.14;
      scaleXZ = 1 + t * 0.08;
      pitch = -t * 0.08;
    } else if (cycle < 0.74) {
      // Joyful bouncy hop arc
      const u = (cycle - 0.22) / 0.52;
      const arc = Math.sin(u * Math.PI);
      y = arc * 0.16;
      scaleY = 1 + arc * 0.12;
      scaleXZ = 1 - arc * 0.06;
      pitch = (0.5 - u) * 0.34;
    } else if (cycle < 0.94) {
      // Soft squishy landing
      const t = Math.sin(((cycle - 0.74) / 0.2) * Math.PI);
      scaleY = 1 - t * 0.11;
      scaleXZ = 1 + t * 0.07;
    } else {
      // Subtle gentle idle breathing
      const breath = Math.sin(elapsedTime * 3.1 + seed) * 0.025;
      scaleY = 1 + breath;
      scaleXZ = 1 - breath * 0.5;
    }

    body.position.y = y;
    body.scale.set(scaleXZ, scaleY, scaleXZ);
    body.rotation.z = pitch;
  }

  const throat = group.getObjectByName('frog_throat');
  if (throat) {
    // Rhythmic breathing plus a cute double-croak puff while resting
    const croakCycle = (elapsedTime * 0.85 + seed * 1.3) % 4.2;
    let croak = 0;
    if (croakCycle > 1.6 && croakCycle < 2.15) {
      croak = Math.sin(((croakCycle - 1.6) / 0.55) * Math.PI);
    } else if (croakCycle > 2.35 && croakCycle < 2.85) {
      croak = Math.sin(((croakCycle - 2.35) / 0.5) * Math.PI) * 0.85;
    }
    const baseBreath = 0.06 * (0.5 + 0.5 * Math.sin(elapsedTime * 4.2 + seed));
    const puff = 1 + baseBreath + croak * 0.34;
    throat.scale.set(1.05 * puff, 0.85 * puff, 1.05 * puff);
  }
}
