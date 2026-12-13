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
