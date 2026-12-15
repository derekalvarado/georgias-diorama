import * as THREE from 'three';
import {
  buildBunnyWithStyle,
  buildDeerWithStyle,
  buildFoxWithStyle,
} from './animalBuilders';
import { cloneModel } from '../models/modelLibrary';

/**
 * Winter animals, built from the same simple spheres, capsules and cones (and the
 * same proportions) as the original woodland animals. No big eyes, no chibi squish.
 */

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function mat(color: string, roughness = 0.84): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

/** Snowshoe-style white bunny with grey-brown ear tips */
export function buildSnowBunny(seed: number): THREE.Group {
  const g = buildBunnyWithStyle(seed, { furHex: '#F7F5F2', creamHex: '#FFFFFF', earTipHex: '#8C7B6E' });
  // Big snowshoe hind feet
  const body = g.getObjectByName('bunny_body');
  if (body) {
    const footMat = mat('#EDE9E4');
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), footMat);
      foot.scale.set(1.9, 0.5, 0.8);
      foot.position.set(-0.06, 0.025, side * 0.08);
      foot.castShadow = true;
      body.add(foot);
    }
  }
  return g;
}

/** Arctic fox: the seated fox in a thick white winter coat */
export function buildArcticFox(seed: number): THREE.Group {
  return buildFoxWithStyle(seed, { furHex: '#F4F5F7', creamHex: '#FFFFFF', darkHex: '#5A5552' });
}

/** Reindeer: the deer shape in a darker coat, a pale neck ruff and branching antlers */
export function buildReindeer(seed: number): THREE.Group {
  const g = buildDeerWithStyle(seed, {
    coatHex: '#7C5B45',
    bellyHex: '#E9DFCF',
    hoofHex: '#3A2C24',
    spots: false,
  });
  const neck = g.getObjectByName('deer_neck');
  if (neck) {
    const ruffMat = mat('#EFE6D6', 0.9);
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), ruffMat);
    ruff.scale.set(1.0, 1.25, 1.05);
    ruff.position.set(0.1, 0.06, 0);
    neck.add(ruff);

    const antlerMat = mat('#D8C3A0', 0.7);
    const addTine = (parent: THREE.Object3D, len: number, r: number, x: number, y: number, z: number, rx: number, rz: number) => {
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r, len, 5), antlerMat);
      tine.geometry.translate(0, len / 2, 0);
      tine.position.set(x, y, z);
      tine.rotation.set(rx, 0, rz);
      parent.add(tine);
      return tine;
    };
    for (const side of [-1, 1]) {
      const beam = addTine(neck, 0.22, 0.016, 0.1, 0.4, side * 0.05, side * 0.55, 0.45);
      addTine(beam, 0.1, 0.01, 0, 0.07, 0, side * 0.1, -0.9);
      addTine(beam, 0.09, 0.009, 0, 0.14, 0, -side * 0.6, -0.5);
      addTine(beam, 0.08, 0.008, 0, 0.21, 0, side * 0.4, 0.4);
      addTine(beam, 0.07, 0.008, 0, 0.21, 0, -side * 0.5, -0.4);
    }
    // Rosy winter nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), mat('#C9524A', 0.5));
    nose.position.set(0.322, 0.29, 0);
    neck.add(nose);
  }
  enableShadows(g);
  return g;
}

/** Lemming: a round little winter rodent with tiny ears and a stubby tail */
export function buildLemming(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'lemming_body';
  root.add(body);

  const fur = mat('#A57E5A');
  const back = mat('#8A6A50');
  const cream = mat('#F1E4CC', 0.9);
  const pink = mat('#E39A98', 0.6);
  const eye = mat('#1E1614', 0.2);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), fur);
  torso.scale.set(1.35, 0.9, 1.05);
  torso.position.y = 0.085;
  body.add(torso);

  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), back);
  stripe.scale.set(1.9, 0.5, 0.55);
  stripe.position.set(-0.01, 0.152, 0);
  body.add(stripe);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), cream);
  belly.scale.set(1.3, 0.6, 1.0);
  belly.position.set(0.01, 0.05, 0);
  body.add(belly);

  const head = new THREE.Group();
  head.name = 'lemming_head';
  head.position.set(0.11, 0.1, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), fur);
  skull.scale.set(1.1, 0.95, 1.0);
  head.add(skull);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), cream);
  cheek.scale.set(0.9, 0.7, 1.1);
  cheek.position.set(0.03, -0.025, 0);
  head.add(cheek);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), pink);
  nose.position.set(0.078, 0.0, 0);
  head.add(nose);
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eye);
    e.position.set(0.05, 0.022, side * 0.04);
    head.add(e);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), back);
    ear.scale.set(0.6, 1, 1);
    ear.position.set(-0.01, 0.055, side * 0.04);
    head.add(ear);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), pink);
    foot.scale.set(1.4, 0.5, 1);
    foot.position.set(0.06, 0.008, side * 0.05);
    body.add(foot);
    const hind = foot.clone();
    hind.position.set(-0.07, 0.008, side * 0.055);
    body.add(hind);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), fur);
  tail.scale.set(1.4, 0.8, 0.8);
  tail.position.set(-0.135, 0.07, 0);
  body.add(tail);

  enableShadows(root);
  return root;
}

export function animateLemming(group: THREE.Group, elapsedTime: number, seed: number): void {
  const body = group.getObjectByName('lemming_body');
  if (body) {
    // Quick little scurry-hop every few seconds
    const phase = (elapsedTime * 1.1 + seed) % 3.2;
    body.position.y = phase < 0.3 ? Math.sin((phase / 0.3) * Math.PI) * 0.05 : 0;
  }
  const head = group.getObjectByName('lemming_head');
  if (head) {
    // Sniff sniff
    head.rotation.z = Math.sin(elapsedTime * 9 + seed) * 0.05;
    head.rotation.y = Math.sin(elapsedTime * 0.9 + seed * 1.3) * 0.35;
  }
}

/**
 * Snowy owl: the Blender-modelled owl (scripts/blender/build_snowy_owl.py). Falls back to the
 * original procedural owl if the model file has not loaded.
 */
export function buildSnowyOwl(seed: number): THREE.Group {
  return cloneModel('snowy_owl') ?? buildSnowyOwlProcedural(seed);
}

/** Procedural snowy owl: round white body with soft grey speckles and golden eyes */
export function buildSnowyOwlProcedural(seed: number): THREE.Group {
  const root = new THREE.Group();
  const white = mat('#F6F6F4', 0.9);
  const speck = mat('#8E8A86', 0.85);
  const gold = mat('#F2C230', 0.3);
  const pupil = mat('#1A1614', 0.2);
  const beakMat = mat('#4A4440', 0.5);
  const talon = mat('#3A3430', 0.5);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), white);
  body.scale.set(0.95, 1.2, 0.95);
  body.position.y = 0.2;
  root.add(body);

  // Folded wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), white);
    wing.scale.set(1.0, 1.3, 0.32);
    wing.position.set(-0.025, 0.19, side * 0.112);
    root.add(wing);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), white);
    foot.scale.set(1.3, 0.6, 1);
    foot.position.set(0.05, 0.03, side * 0.05);
    root.add(foot);
    for (const t of [-0.3, 0, 0.3]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.03, 4), talon);
      claw.rotation.z = -Math.PI / 2;
      claw.position.set(0.085, 0.02, side * 0.05 + t * 0.04);
      root.add(claw);
    }
  }

  // Soft speckles on the back and wings
  const rng = (() => {
    let a = seed * 9301 + 49297;
    return () => ((a = (a * 9301 + 49297) % 233280) / 233280);
  })();
  for (let i = 0; i < 22; i++) {
    // Sit each speckle right on the egg-shaped body surface, back and sides only
    const a = Math.PI * (0.5 + rng());
    const el = (rng() - 0.35) * 1.1;
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 4), speck);
    s.scale.set(1.5, 0.7, 1.5);
    s.position.set(dir.x * 0.15 * 0.95 * 0.99, 0.2 + dir.y * 0.15 * 1.2 * 0.99, dir.z * 0.15 * 0.95 * 0.99);
    s.lookAt(s.position.clone().add(dir));
    root.add(s);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 6), white);
  tail.rotation.z = 1.9;
  tail.position.set(-0.14, 0.08, 0);
  root.add(tail);

  // Swivelling head
  const head = new THREE.Group();
  head.name = 'owl_head';
  head.position.set(0.0, 0.38, 0);
  root.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), white);
  skull.scale.set(1, 0.88, 1.05);
  head.add(skull);
  for (const side of [-1, 1]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), gold);
    iris.scale.set(0.5, 1, 1);
    iris.position.set(0.095, 0.012, side * 0.042);
    head.add(iris);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), pupil);
    p.position.set(0.106, 0.012, side * 0.042);
    head.add(p);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.04, 5), beakMat);
  beak.rotation.z = Math.PI * 0.62;
  beak.position.set(0.108, -0.022, 0);
  head.add(beak);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), speck);
    s.position.set(-0.02 - i * 0.02, 0.085 - i * 0.004, (i % 2 ? 1 : -1) * 0.03);
    head.add(s);
  }

  enableShadows(root);
  return root;
}

export function animateSnowyOwl(group: THREE.Group, elapsedTime: number, seed: number): void {
  const head = group.getObjectByName('owl_head');
  if (!head) return;
  // Slow, very owl-like head turns with a pause at each end
  const t = (elapsedTime * 0.35 + seed) % 4;
  const target = t < 1.4 ? 0 : t < 2 ? (t - 1.4) / 0.6 : t < 3.4 ? 1 : 1 - (t - 3.4) / 0.6;
  const eased = target * target * (3 - 2 * target);
  head.rotation.y = -0.2 + eased * 1.4;
  head.rotation.z = Math.sin(elapsedTime * 0.8 + seed) * 0.05;
}

function buildCardinal(male: boolean): THREE.Group {
  const bird = new THREE.Group();
  const bodyMat = mat(male ? '#D3302A' : '#B68C6C', 0.7);
  const wingMat = mat(male ? '#A82420' : '#9A6E52', 0.7);
  const crestMat = mat(male ? '#D3302A' : '#C9503E', 0.7);
  const beakMat = mat('#F2873A', 0.45);
  const maskMat = mat('#2A2222', 0.6);
  const eyeMat = mat('#141010', 0.2);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bodyMat);
  body.scale.set(1.35, 1.0, 0.95);
  body.position.y = 0.07;
  bird.add(body);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), wingMat);
    wing.scale.set(1.4, 0.7, 0.35);
    wing.position.set(-0.01, 0.075, side * 0.05);
    bird.add(wing);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.04), wingMat);
  tail.position.set(-0.1, 0.09, 0);
  tail.rotation.z = 0.4;
  bird.add(tail);

  const head = new THREE.Group();
  head.name = 'bird_head';
  head.position.set(0.06, 0.12, 0);
  bird.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), bodyMat);
  head.add(skull);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 6), crestMat);
  crest.position.set(-0.01, 0.045, 0);
  crest.rotation.z = 0.5;
  head.add(crest);
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), maskMat);
  mask.scale.set(0.6, 0.9, 1.3);
  mask.position.set(0.028, -0.004, 0);
  head.add(mask);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 6), beakMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.05, -0.006, 0);
  head.add(beak);
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.006, 5, 5), eyeMat);
    e.position.set(0.028, 0.012, side * 0.026);
    head.add(e);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 4), maskMat);
    leg.position.set(0.0, 0.012, side * 0.02);
    bird.add(leg);
  }
  return bird;
}

/** A pair of cardinals: a bright red male and a warm brown female */
export function buildCardinals(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const male = buildCardinal(true);
  male.name = 'cardinal_1';
  male.position.set(-0.12, 0, -0.06);
  male.rotation.y = 0.4;
  root.add(male);
  const female = buildCardinal(false);
  female.name = 'cardinal_2';
  female.position.set(0.14, 0, 0.1);
  female.rotation.y = -0.8;
  root.add(female);
  enableShadows(root);
  return root;
}

export function animateCardinals(group: THREE.Group, elapsedTime: number, seed: number): void {
  for (let i = 1; i <= 2; i++) {
    const bird = group.getObjectByName(`cardinal_${i}`);
    if (!bird) continue;
    const phase = (elapsedTime * 1.3 + seed + i * 1.7) % 3.0;
    bird.position.y = phase < 0.25 ? Math.sin((phase / 0.25) * Math.PI) * 0.06 : 0;
    const head = bird.getObjectByName('bird_head');
    if (head) {
      // Peck at the snow now and then
      const peck = (elapsedTime * 1.3 + seed + i) % 2.2;
      head.rotation.z = peck > 1.6 && peck < 1.9 ? -0.7 * Math.sin(((peck - 1.6) / 0.3) * Math.PI) : 0;
      head.rotation.y = Math.sin(elapsedTime * 1.1 + i) * 0.3;
    }
  }
}

// ─── Additional Winter Animals ───────────────────────────────────────────────

function buildSinglePenguin(isChick: boolean): THREE.Group {
  const g = new THREE.Group();
  const s = isChick ? 0.68 : 1.0;
  const backMat = mat(isChick ? '#7B8592' : '#262E38', 0.72);
  const bellyMat = mat(isChick ? '#EEF1F4' : '#FBFDFE', 0.8);
  const goldMat = mat('#F2A63B', 0.55);
  const beakMat = mat('#E27D32', 0.48);
  const eyeMat = mat('#141212', 0.2);

  // Upright oval torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115 * s, 12, 10), backMat);
  torso.scale.set(0.92, 1.48, 0.96);
  torso.position.y = 0.19 * s;
  g.add(torso);

  // Bright white belly front
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.102 * s, 10, 8), bellyMat);
  belly.scale.set(0.68, 1.38, 0.84);
  belly.position.set(0.036 * s, 0.18 * s, 0);
  g.add(belly);

  // Small tail stub at back
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.038 * s, 0.09 * s, 6), backMat);
  tail.rotation.z = 1.95;
  tail.position.set(-0.105 * s, 0.08 * s, 0);
  g.add(tail);

  // Flippers
  for (const side of [-1, 1]) {
    const flipperPivot = new THREE.Group();
    flipperPivot.name = side < 0 ? 'penguin_flipper_l' : 'penguin_flipper_r';
    flipperPivot.position.set(0.0, 0.28 * s, side * 0.1 * s);
    const flipper = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 8, 6), backMat);
    flipper.scale.set(0.55, 1.85, 0.28);
    flipper.position.set(0.0, -0.075 * s, side * 0.015 * s);
    flipper.rotation.x = side * 0.22;
    flipperPivot.add(flipper);
    g.add(flipperPivot);

    // Webbed orange feet
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.034 * s, 7, 5), beakMat);
    foot.scale.set(1.55, 0.42, 1.05);
    foot.position.set(0.035 * s, 0.014 * s, side * 0.05 * s);
    g.add(foot);
  }

  // Head
  const head = new THREE.Group();
  head.name = 'penguin_head';
  head.position.set(0.01 * s, 0.36 * s, 0);
  g.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 11, 9), backMat);
  skull.scale.set(1.02, 0.96, 0.96);
  head.add(skull);

  if (isChick) {
    // Pale face mask on fluffy chick
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.058 * s, 8, 7), bellyMat);
    face.scale.set(0.6, 0.85, 0.9);
    face.position.set(0.036 * s, -0.008 * s, 0);
    head.add(face);
  } else {
    // Golden emperor-penguin ear patches
    for (const side of [-1, 1]) {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.032 * s, 7, 6), goldMat);
      patch.scale.set(0.7, 1.1, 0.35);
      patch.position.set(0.015 * s, -0.025 * s, side * 0.065 * s);
      head.add(patch);
    }
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02 * s, 0.075 * s, 6), beakMat);
  beak.rotation.z = -Math.PI / 2 - 0.1;
  beak.position.set(0.095 * s, -0.008 * s, 0);
  head.add(beak);

  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.01 * s, 6, 6), eyeMat);
    e.position.set(0.058 * s, 0.016 * s, side * 0.044 * s);
    head.add(e);
  }

  return g;
}

/** A playful pair of waddling penguins (adult + fluffy chick) */
export function buildPenguins(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const adult = buildSinglePenguin(false);
  adult.name = 'penguin_adult';
  adult.position.set(-0.1, 0, -0.05);
  adult.rotation.y = 0.25;
  root.add(adult);

  const chick = buildSinglePenguin(true);
  chick.name = 'penguin_chick';
  chick.position.set(0.14, 0, 0.11);
  chick.rotation.y = -0.45;
  root.add(chick);

  enableShadows(root);
  return root;
}

export function animatePenguins(group: THREE.Group, elapsedTime: number, seed: number): void {
  const adult = group.getObjectByName('penguin_adult');
  if (adult) {
    const waddle = Math.sin(elapsedTime * 3.1 + seed);
    adult.rotation.x = waddle * 0.1;
    adult.position.y = Math.abs(waddle) * 0.012;
    const fl = adult.getObjectByName('penguin_flipper_l');
    const fr = adult.getObjectByName('penguin_flipper_r');
    if (fl) fl.rotation.x = -0.15 - Math.abs(waddle) * 0.16;
    if (fr) fr.rotation.x = 0.15 + Math.abs(waddle) * 0.16;
  }
  const chick = group.getObjectByName('penguin_chick');
  if (chick) {
    const hop = (elapsedTime * 1.4 + seed) % 3.2;
    chick.position.y = hop < 0.28 ? Math.sin((hop / 0.28) * Math.PI) * 0.045 : 0;
    chick.rotation.x = Math.sin(elapsedTime * 4.2 + seed + 1.2) * 0.12;
  }
}

/** Plump creamy-white harp seal pup lounging on snow or pond ice */
export function buildSealPup(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const fur = mat('#F7F4EE', 0.88);
  const cream = mat('#ECE5D8', 0.9);
  const noseMat = mat('#221E20', 0.25);
  const eyeMat = mat('#141214', 0.18);

  // Plump tapered body lying along X
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.145, 13, 10), fur);
  torso.scale.set(1.65, 0.78, 0.98);
  torso.position.set(0.02, 0.105, 0);
  root.add(torso);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), cream);
  rump.scale.set(1.45, 0.65, 0.82);
  rump.position.set(-0.18, 0.075, 0);
  root.add(rump);

  // Side flippers
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), cream);
    fin.scale.set(1.35, 0.28, 0.72);
    fin.position.set(0.08, 0.03, side * 0.14);
    fin.rotation.y = -side * 0.45;
    root.add(fin);
  }

  // Wiggling hind tail flippers
  const tail = new THREE.Group();
  tail.name = 'seal_tail';
  tail.position.set(-0.29, 0.055, 0);
  for (const side of [-1, 1]) {
    const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cream);
    fluke.scale.set(1.5, 0.26, 0.65);
    fluke.position.set(-0.07, 0.01, side * 0.045);
    fluke.rotation.y = side * 0.35;
    fluke.rotation.z = -0.18;
    tail.add(fluke);
  }
  root.add(tail);

  // Upturned curious head
  const head = new THREE.Group();
  head.name = 'seal_head';
  head.position.set(0.22, 0.155, 0);
  root.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 9), fur);
  skull.scale.set(1.08, 0.95, 1.0);
  head.add(skull);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fur);
  snout.scale.set(1.05, 0.75, 0.95);
  snout.position.set(0.078, -0.018, 0);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 6), noseMat);
  nose.scale.set(0.8, 0.75, 1.15);
  nose.position.set(0.125, -0.008, 0);
  head.add(nose);

  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.017, 7, 6), eyeMat);
    e.position.set(0.068, 0.024, side * 0.056);
    head.add(e);
  }

  enableShadows(root);
  return root;
}

export function animateSealPup(group: THREE.Group, elapsedTime: number, seed: number): void {
  const tail = group.getObjectByName('seal_tail');
  if (tail) {
    tail.rotation.y = Math.sin(elapsedTime * 2.8 + seed) * 0.24;
    tail.rotation.z = Math.sin(elapsedTime * 1.4 + seed) * 0.08;
  }
  const head = group.getObjectByName('seal_head');
  if (head) {
    head.rotation.y = Math.sin(elapsedTime * 0.9 + seed) * 0.26;
    head.rotation.z = 0.08 + Math.sin(elapsedTime * 1.8 + seed) * 0.07;
  }
}

/** Warm creamy-ivory storybook polar bear */
export function buildPolarBear(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const coat = mat('#F3ECE0', 0.88);
  const cream = mat('#E3D8C6', 0.9);
  const dark = mat('#282220', 0.35);

  // Broad, sturdy bear body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), coat);
  torso.scale.set(1.48, 0.95, 0.95);
  torso.position.set(0, 0.34, 0);
  root.add(torso);

  // Broad shoulders
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 9), coat);
  shoulder.scale.set(1.05, 1.05, 1.02);
  shoulder.position.set(0.18, 0.36, 0);
  root.add(shoulder);

  // Four sturdy stocky bear legs + paws
  const legCoords: Array<[number, number]> = [
    [0.19, 0.12],
    [0.19, -0.12],
    [-0.19, 0.12],
    [-0.19, -0.12],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.28, 8), coat);
    leg.position.set(lx, 0.15, lz);
    root.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), cream);
    paw.scale.set(1.25, 0.48, 1.0);
    paw.position.set(lx + 0.02, 0.028, lz);
    root.add(paw);
  }

  // Round bobtail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 6), coat);
  tail.position.set(-0.33, 0.34, 0);
  root.add(tail);

  // Gently moving head & long polar-bear neck/snout
  const head = new THREE.Group();
  head.name = 'bear_head';
  head.position.set(0.32, 0.4, 0);
  root.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.18, 9), coat);
  neck.rotation.z = -Math.PI / 2 + 0.2;
  neck.position.set(0.04, 0.02, 0);
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 9), coat);
  skull.scale.set(1.18, 0.94, 0.96);
  skull.position.set(0.13, 0.04, 0);
  head.add(skull);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.072, 9, 7), cream);
  snout.scale.set(1.32, 0.78, 0.85);
  snout.position.set(0.24, 0.015, 0);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), dark);
  nose.scale.set(0.85, 0.75, 1.15);
  nose.position.set(0.328, 0.032, 0);
  head.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), coat);
    ear.scale.set(0.65, 1.0, 0.9);
    ear.position.set(0.08, 0.135, side * 0.078);
    head.add(ear);

    const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), dark);
    e.position.set(0.22, 0.07, side * 0.062);
    head.add(e);
  }

  enableShadows(root);
  return root;
}

export function animatePolarBear(group: THREE.Group, elapsedTime: number, seed: number): void {
  const head = group.getObjectByName('bear_head');
  if (head) {
    head.rotation.y = Math.sin(elapsedTime * 0.7 + seed) * 0.22;
    head.rotation.z = Math.sin(elapsedTime * 1.4 + seed) * 0.06;
  }
}

/** Friendly fluffy sled husky with curled plume tail and red winter collar */
export function buildSledHusky(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const grey = mat('#646E7B', 0.85);
  const white = mat('#F6F8FA', 0.88);
  const collarMat = mat('#CC392E', 0.55);
  const tagMat = mat('#E5BE52', 0.3);
  const iceEye = mat('#6BC2E6', 0.2);
  const dark = mat('#221E1E', 0.25);

  // Athletic dog torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), grey);
  torso.scale.set(1.62, 0.92, 0.88);
  torso.position.set(0, 0.29, 0);
  root.add(torso);

  // Fluffy white chest & underside
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), white);
  chest.scale.set(1.25, 0.82, 0.85);
  chest.position.set(0.07, 0.26, 0);
  root.add(chest);

  // 4 slender white legs with grey upper shoulders
  const legPos: Array<[number, number]> = [
    [0.14, 0.07],
    [0.14, -0.07],
    [-0.14, 0.07],
    [-0.14, -0.07],
  ];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.24, 7), white);
    leg.position.set(lx, 0.12, lz);
    root.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), white);
    paw.scale.set(1.25, 0.55, 0.95);
    paw.position.set(lx + 0.015, 0.016, lz);
    root.add(paw);
  }

  // Cheerful red sled collar with tiny brass tag
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 6, 12), collarMat);
  collar.rotation.y = Math.PI / 2;
  collar.rotation.x = 0.3;
  collar.position.set(0.18, 0.35, 0);
  root.add(collar);
  const tag = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), tagMat);
  tag.position.set(0.245, 0.27, 0);
  root.add(tag);

  // Fluffy curled plume tail wagging overhead
  const tailPivot = new THREE.Group();
  tailPivot.name = 'husky_tail';
  tailPivot.position.set(-0.2, 0.34, 0);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.08, 0.1, 0),
    new THREE.Vector3(-0.03, 0.2, 0),
    new THREE.Vector3(0.06, 0.2, 0),
  ]);
  tailPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.042, 7, false), grey));
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), white);
  tailTip.position.set(0.06, 0.2, 0);
  tailPivot.add(tailTip);
  root.add(tailPivot);

  // Alert husky head with mask & perky ears
  const head = new THREE.Group();
  head.name = 'husky_head';
  head.position.set(0.21, 0.42, 0);
  root.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.095, 11, 9), grey);
  skull.scale.set(1.08, 0.96, 0.94);
  head.add(skull);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.075, 9, 7), white);
  face.scale.set(0.9, 0.78, 0.92);
  face.position.set(0.036, -0.022, 0);
  head.add(face);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), white);
  snout.scale.set(1.42, 0.72, 0.78);
  snout.position.set(0.115, -0.02, 0);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), dark);
  nose.position.set(0.178, -0.008, 0);
  head.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.095, 5), grey);
    ear.position.set(-0.005, 0.11, side * 0.052);
    ear.rotation.x = side * 0.15;
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), iceEye);
    eye.position.set(0.078, 0.022, side * 0.046);
    head.add(eye);
  }

  enableShadows(root);
  return root;
}

export function animateSledHusky(group: THREE.Group, elapsedTime: number, seed: number): void {
  const tail = group.getObjectByName('husky_tail');
  if (tail) {
    tail.rotation.x = Math.sin(elapsedTime * 7.2 + seed) * 0.34;
  }
  const head = group.getObjectByName('husky_head');
  if (head) {
    head.rotation.y = Math.sin(elapsedTime * 1.1 + seed) * 0.2;
    head.rotation.x = Math.sin(elapsedTime * 0.8 + seed * 1.3) * 0.1;
  }
}

/** Gentle shaggy snowy moose with broad snow-dusted palmate antlers */
export function buildSnowyMoose(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const coat = mat('#4E3629', 0.9);
  const darkLeg = mat('#3A281F', 0.88);
  const stocking = mat('#B6A38E', 0.88);
  const antlerMat = mat('#DCC7A6', 0.72);
  const snowDust = mat('#F4F8FB', 0.82);
  const eyeMat = mat('#1A1412', 0.2);

  // Broad dark body + characteristic moose shoulder hump
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), coat);
  torso.scale.set(1.58, 1.0, 0.92);
  torso.position.set(0, 0.54, 0);
  root.add(torso);

  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.18, 11, 8), coat);
  hump.scale.set(1.1, 1.05, 0.95);
  hump.position.set(0.2, 0.65, 0);
  root.add(hump);

  // Long stately legs with pale lower stockings
  const legPos: Array<[number, number]> = [
    [0.22, 0.11],
    [0.22, -0.11],
    [-0.22, 0.11],
    [-0.22, -0.11],
  ];
  for (const [lx, lz] of legPos) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.34, 7), darkLeg);
    upper.position.set(lx, 0.34, lz);
    root.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.22, 7), stocking);
    lower.position.set(lx, 0.12, lz);
    root.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.04, 6), eyeMat);
    hoof.position.set(lx, 0.02, lz);
    root.add(hoof);
  }

  // Short tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 5), coat);
  tail.rotation.z = 2.4;
  tail.position.set(-0.37, 0.56, 0);
  root.add(tail);

  // Heavy head, bulbous moose muzzle, chin bell, and broad palmate antlers
  const head = new THREE.Group();
  head.name = 'moose_head';
  head.position.set(0.32, 0.66, 0);
  root.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.24, 9), coat);
  neck.rotation.z = -Math.PI / 2 + 0.32;
  neck.position.set(0.06, 0.02, 0);
  head.add(neck);

  // Characteristic throat bell ("dewlap")
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), darkLeg);
  bell.scale.set(0.7, 1.65, 0.6);
  bell.position.set(0.12, -0.09, 0);
  head.add(bell);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 11, 9), coat);
  skull.scale.set(1.25, 0.92, 0.9);
  skull.position.set(0.18, 0.06, 0);
  head.add(skull);

  // Broad drooping moose snout
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), darkLeg);
  snout.scale.set(1.55, 0.92, 0.88);
  snout.position.set(0.32, 0.01, 0);
  head.add(snout);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), coat);
    ear.scale.set(0.55, 1.55, 0.75);
    ear.position.set(0.12, 0.15, side * 0.08);
    ear.rotation.x = side * 0.45;
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), eyeMat);
    eye.position.set(0.24, 0.08, side * 0.075);
    head.add(eye);

    // Broad palmate antler paddles + tines + snow dusting, solidly rooted in the skull
    const antlerGroup = new THREE.Group();
    antlerGroup.position.set(0.165, 0.11, side * 0.045);

    // Curved beam emerging from inside the brow directly into the palm center
    const beamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.015, 0),
      new THREE.Vector3(0.0, 0.038, side * 0.085),
      new THREE.Vector3(0.015, 0.105, side * 0.165),
    ]);
    const beam = new THREE.Mesh(new THREE.TubeGeometry(beamCurve, 8, 0.022, 6, false), antlerMat);
    antlerGroup.add(beam);

    // Sweeping upward-cupped palmate paddle anchored directly on the beam tip
    const palmGroup = new THREE.Group();
    palmGroup.position.set(0.015, 0.105, side * 0.165);
    palmGroup.rotation.x = -side * 0.52;
    antlerGroup.add(palmGroup);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.105, 9, 7), antlerMat);
    palm.scale.set(1.25, 0.3, 1.38);
    palm.position.set(0, 0, side * 0.035);
    palmGroup.add(palm);

    // Thin snow dusting nestled inside the cupped antler palm
    const aSnow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 5), snowDust);
    aSnow.scale.set(1.05, 0.25, 1.05);
    aSnow.position.set(0, 0.024, side * 0.035);
    palmGroup.add(aSnow);

    // Rim tines rooted directly into the outer edge of the palm
    for (let t = 0; t < 4; t++) {
      const tx = -0.075 + t * 0.052;
      const tz = side * (0.145 + (t === 1 || t === 2 ? 0.02 : -0.01));
      const tine = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.1, 5), antlerMat);
      tine.position.set(tx, 0.028, tz);
      tine.rotation.x = side * 0.55;
      tine.rotation.z = (t - 1.5) * -0.18;
      palmGroup.add(tine);
    }
    head.add(antlerGroup);
  }

  enableShadows(root);
  return root;
}

export function animateSnowyMoose(group: THREE.Group, elapsedTime: number, seed: number): void {
  const head = group.getObjectByName('moose_head');
  if (head) {
    head.rotation.z = Math.sin(elapsedTime * 0.75 + seed) * 0.08;
    head.rotation.y = Math.sin(elapsedTime * 0.45 + seed * 1.2) * 0.16;
  }
}

/** Tiny snowy-white ermine (stoat) with black tail tip peeking out from a snow mound */
export function buildSnowErmine(_seed: number): THREE.Group {
  const root = new THREE.Group();
  const snowMound = mat('#E6F0F7', 0.85);
  const fur = mat('#FCFCFA', 0.86);
  const cream = mat('#F1EBDC', 0.9);
  const blackTip = mat('#1E1C1E', 0.4);
  const noseMat = mat('#282022', 0.25);

  // Cupped snow burrow mound at base
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMound);
  mound.scale.set(1.15, 0.48, 1.05);
  root.add(mound);

  const burrowRim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 12), mat('#D5E6F2', 0.8));
  burrowRim.rotation.x = Math.PI / 2;
  burrowRim.position.y = 0.075;
  root.add(burrowRim);

  // Peeking upright ermine body
  const body = new THREE.Group();
  body.name = 'ermine_body';
  body.position.y = 0.08;
  root.add(body);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.14, 5, 8), fur);
  torso.position.y = 0.08;
  torso.rotation.z = -0.14;
  body.add(torso);

  // Cute tucked front paws
  for (const side of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), cream);
    paw.scale.set(1.3, 0.7, 0.85);
    paw.position.set(0.048, 0.09, side * 0.032);
    body.add(paw);
  }

  // Signature snowy tail with crisp jet-black tip draped over the mound
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.03, 0),
    new THREE.Vector3(-0.12, 0.05, 0.02),
    new THREE.Vector3(-0.18, 0.03, 0.06),
  ]);
  body.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.016, 6, false), fur));
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 6), blackTip);
  tailTip.scale.set(1.6, 0.85, 0.85);
  tailTip.position.set(-0.205, 0.026, 0.075);
  body.add(tailTip);

  // Curious sleek head
  const head = new THREE.Group();
  head.name = 'ermine_head';
  head.position.set(0.025, 0.19, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), fur);
  skull.scale.set(1.25, 0.86, 0.92);
  head.add(skull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), noseMat);
  nose.position.set(0.058, -0.004, 0);
  head.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), fur);
    ear.scale.set(0.55, 1.0, 0.95);
    ear.position.set(-0.012, 0.042, side * 0.032);
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), blackTip);
    eye.position.set(0.035, 0.012, side * 0.028);
    head.add(eye);
  }

  enableShadows(root);
  return root;
}

export function animateSnowErmine(group: THREE.Group, elapsedTime: number, seed: number): void {
  const body = group.getObjectByName('ermine_body');
  if (body) {
    // Playful pop-up peek and occasional duck down into the snow burrow
    const cycle = (elapsedTime * 0.55 + seed) % 4.0;
    const duck = cycle > 3.1 ? Math.sin(((cycle - 3.1) / 0.9) * Math.PI) * 0.065 : 0;
    body.position.y = 0.08 - duck + Math.sin(elapsedTime * 2.2 + seed) * 0.008;
  }
  const head = group.getObjectByName('ermine_head');
  if (head) {
    head.rotation.y = Math.sin(elapsedTime * 1.9 + seed) * 0.52;
    head.rotation.z = Math.sin(elapsedTime * 3.1 + seed) * 0.08;
  }
}
