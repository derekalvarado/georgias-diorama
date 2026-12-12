import * as THREE from 'three';

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

// 1. SPOTTED FAWN / DEER
export function buildDeer(_seed: number): THREE.Group {
  const root = new THREE.Group();

  const coatMat = new THREE.MeshStandardMaterial({ color: '#B87B49', roughness: 0.82 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#EBD9BC', roughness: 0.86 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#463226', roughness: 0.72 });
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
  for (const [sx, sy, sz] of spots) {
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

// 2. SEATED RED FOX (matching Georgia's storybook concept!)
export function buildFox(_seed: number): THREE.Group {
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({ color: '#DC6A2B', roughness: 0.8 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#FAF1E0', roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#332520', roughness: 0.65 });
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

// 3. COTTONTAIL BUNNY
export function buildBunny(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bunny_body';
  root.add(bodyGroup);

  const furMat = new THREE.MeshStandardMaterial({ color: '#D3B89C', roughness: 0.86 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#F9F3E7', roughness: 0.88 });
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
