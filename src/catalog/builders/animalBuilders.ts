import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Storybook chibi animals
//
// Style rules (see GEMINI.md "Storybook Painterly"):
//  - Chibi proportions: heads about as big as bodies, stubby little limbs.
//  - Big glossy oval eyes with a white glint, soft blush cheeks.
//  - Smooth, blended forms: shared high-segment spheres, lathe profiles and
//    tapered tubes instead of cones/cylinders bolted together.
//
// Performance: every geometry and material is built once and shared by all
// instances (nothing in the engine disposes per-object resources), so placing
// ten bunnies costs ten sets of draw calls but zero extra GPU buffers.
// ---------------------------------------------------------------------------

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function mat(color: string, roughness = 0.85): THREE.Material {
  const key = `std:${color}:${roughness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness });
    matCache.set(key, m);
  }
  return m;
}

/** Material that takes its colour from per-vertex colours (for soft fur gradients). */
function vcMat(roughness = 0.85): THREE.Material {
  const key = `vc:${roughness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness });
    matCache.set(key, m);
  }
  return m;
}

function glintMat(): THREE.Material {
  let m = matCache.get('glint');
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    matCache.set('glint', m);
  }
  return m;
}

const sphere = (): THREE.BufferGeometry =>
  cachedGeo('sphere', () => new THREE.SphereGeometry(1, 24, 16));
const smallSphere = (): THREE.BufferGeometry =>
  cachedGeo('sphere-s', () => new THREE.SphereGeometry(1, 12, 8));

function blob(
  parent: THREE.Object3D,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  small = false
): THREE.Mesh {
  const m = new THREE.Mesh(small ? smallSphere() : sphere(), material);
  m.position.set(...pos);
  m.scale.set(...scale);
  parent.add(m);
  return m;
}

/** Soft leaf/teardrop solid of revolution, height 1, max radius ~0.5. `point` 0 = round tip, 1 = pointy tip. */
function leafGeo(point: number): THREE.BufferGeometry {
  return cachedGeo(`leaf:${point}`, () => {
    const pts: THREE.Vector2[] = [];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const y = i / steps;
      const r = 0.5 * Math.pow(Math.sin(Math.PI * y), 0.7) * (1 - point * 0.55 * y);
      pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
    }
    return new THREE.LatheGeometry(pts, 16);
  });
}

/** Leaf geometry with a two-tone vertex colour split along its height (fox ear tips, etc). */
function twoToneLeafGeo(point: number, base: string, tip: string, split: number): THREE.BufferGeometry {
  return cachedGeo(`leaf2:${point}:${base}:${tip}:${split}`, () => {
    const g = leafGeo(point).clone();
    const pos = g.attributes.position;
    const a = new THREE.Color(base);
    const b = new THREE.Color(tip);
    const c = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = THREE.MathUtils.smoothstep(pos.getY(i), split - 0.06, split + 0.06);
      c.copy(a).lerp(b, t);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
}

/** Rounded stubby leg: smooth lathe profile with a soft foot, height 1, radius ~0.5. */
function stubGeo(): THREE.BufferGeometry {
  return cachedGeo('stub', () => {
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.0001, 0)];
    // rounded foot
    for (let i = 1; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(0.5 * Math.sin(a), 0.14 - 0.14 * Math.cos(a)));
    }
    pts.push(new THREE.Vector2(0.44, 0.55));
    pts.push(new THREE.Vector2(0.5, 1));
    return new THREE.LatheGeometry(pts, 14);
  });
}

/**
 * Smooth tube along a curve whose radius follows `radii` (sampled evenly along
 * the curve). Optional per-vertex colour by curve progress t in [0,1].
 */
function taperedTube(
  points: THREE.Vector3[],
  radii: number[],
  colorAt?: (t: number) => THREE.Color,
  tubular = 28,
  radial = 14
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  const radiusAt = (t: number): number => {
    const f = t * (radii.length - 1);
    const i = Math.min(Math.floor(f), radii.length - 2);
    const k = f - i;
    const s = k * k * (3 - 2 * k);
    return radii[i] + (radii[i + 1] - radii[i]) * s;
  };

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, p);
    const r = Math.max(radiusAt(t), 0.0005);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const col = colorAt?.(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      v.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      positions.push(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r);
      if (col) colors.push(col.r, col.g, col.b);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = (i + 1) * (radial + 1) + j;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Places a face feature on the surface of an ellipsoid head centred at the
 * parent's origin. `dir` is a rough direction from the head centre; returns
 * the surface point and outward normal in parent space.
 */
function onHead(
  radius: number,
  scale: [number, number, number],
  dir: [number, number, number]
): { p: THREE.Vector3; n: THREE.Vector3 } {
  const d = new THREE.Vector3(...dir).normalize();
  const p = new THREE.Vector3(d.x * scale[0], d.y * scale[1], d.z * scale[2]).multiplyScalar(radius);
  const n = new THREE.Vector3(d.x / scale[0], d.y / scale[1], d.z / scale[2]).normalize();
  return { p, n };
}

/** Big glossy chibi eye with a white glint, sitting on the head surface. */
function addEye(
  head: THREE.Object3D,
  radius: number,
  scale: [number, number, number],
  dir: [number, number, number],
  size: number,
  color = '#241914'
): void {
  const { p, n } = onHead(radius, scale, dir);
  const eye = new THREE.Mesh(sphere(), mat(color, 0.25));
  eye.position.copy(p).addScaledVector(n, -size * 0.28);
  eye.quaternion.setFromUnitVectors(Z_AXIS, n);
  eye.scale.set(size * 0.82, size * 1.08, size * 0.55);
  head.add(eye);

  const glint = new THREE.Mesh(smallSphere(), glintMat());
  glint.position
    .copy(p)
    .addScaledVector(n, size * 0.1)
    .add(new THREE.Vector3(0, size * 0.36, 0));
  glint.scale.setScalar(size * 0.26);
  head.add(glint);

  const glint2 = new THREE.Mesh(smallSphere(), glintMat());
  glint2.position
    .copy(p)
    .addScaledVector(n, size * 0.12)
    .add(new THREE.Vector3(0, -size * 0.34, 0));
  glint2.scale.setScalar(size * 0.13);
  head.add(glint2);
}

/** Flat rosy cheek patch on the head surface. */
function addBlush(
  head: THREE.Object3D,
  radius: number,
  scale: [number, number, number],
  dir: [number, number, number],
  size: number
): void {
  const { p, n } = onHead(radius, scale, dir);
  const b = new THREE.Mesh(smallSphere(), mat('#F2A1A0', 0.9));
  b.position.copy(p).addScaledVector(n, -size * 0.12);
  b.quaternion.setFromUnitVectors(Z_AXIS, n);
  b.scale.set(size, size * 0.62, size * 0.22);
  head.add(b);
}

/** A flattened leaf ear (thin along local X, so its face points forward along +X). */
function addEar(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  innerMaterial: THREE.Material | null,
  pos: [number, number, number],
  size: [number, number, number],
  rot: [number, number, number],
  name?: string
): THREE.Group {
  const g = new THREE.Group();
  if (name) g.name = name;
  g.position.set(...pos);
  g.rotation.set(...rot);
  const outer = new THREE.Mesh(geo, material);
  outer.scale.set(size[0], size[1], size[2]);
  g.add(outer);
  if (innerMaterial) {
    const inner = new THREE.Mesh(leafGeo(0.4), innerMaterial);
    inner.scale.set(size[0] * 0.5, size[1] * 0.72, size[2] * 0.58);
    inner.position.set(size[0] * 0.28, size[1] * 0.1, 0);
    g.add(inner);
  }
  parent.add(g);
  return g;
}

function enableShadows(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      // Tiny facial details don't need to cast shadows: saves shadow-pass work on iPad.
      const tiny = m.scale.x < 0.03 && m.scale.y < 0.03;
      m.castShadow = !tiny;
      m.receiveShadow = true;
    }
  });
}

// 1. SPOTTED FAWN / DEER
export function buildDeer(_seed: number): THREE.Group {
  const root = new THREE.Group();

  const coat = mat('#C28450');
  const cream = mat('#F4E6CC', 0.88);
  const dark = mat('#4A3428', 0.6);
  const pinkInner = mat('#EFC0B0', 0.85);

  // Soft bean-shaped body
  blob(root, coat, [0, 0.3, 0], [0.22, 0.155, 0.15]);
  blob(root, cream, [0.02, 0.255, 0], [0.17, 0.1, 0.12]);
  // Chest fluff blending body into neck
  blob(root, cream, [0.15, 0.33, 0], [0.085, 0.1, 0.095]);

  // Back spots
  const spots: Array<[number, number, number, number]> = [
    [-0.12, 0.43, 0.06, 0.03],
    [-0.02, 0.45, 0.08, 0.026],
    [0.07, 0.44, 0.05, 0.022],
    [-0.09, 0.43, -0.07, 0.028],
    [0.03, 0.45, -0.06, 0.024],
    [-0.15, 0.4, 0.0, 0.022],
  ];
  for (const [x, , z, r] of spots) {
    // Sit each spot right on the body ellipsoid's surface
    const y = 0.3 + 0.155 * Math.sqrt(Math.max(0, 1 - (x / 0.22) ** 2 - (z / 0.15) ** 2)) - 0.004;
    blob(root, cream, [x, y, z], [r, r * 0.4, r], true);
  }

  // Stubby little legs with dark hooves
  const legs: Array<[number, number]> = [
    [0.12, 0.08],
    [0.12, -0.08],
    [-0.12, 0.08],
    [-0.12, -0.08],
  ];
  for (const [x, z] of legs) {
    const leg = new THREE.Mesh(stubGeo(), coat);
    leg.position.set(x, 0.03, z);
    leg.scale.set(0.08, 0.22, 0.08);
    root.add(leg);
    const hoof = new THREE.Mesh(stubGeo(), dark);
    hoof.position.set(x, 0, z);
    hoof.scale.set(0.084, 0.05, 0.084);
    root.add(hoof);
  }

  // Cottony tail
  blob(root, cream, [-0.22, 0.38, 0], [0.05, 0.06, 0.045], true);

  // Neck + head pivot (grazing animation)
  const neckPivot = new THREE.Group();
  neckPivot.name = 'deer_neck';
  neckPivot.position.set(0.14, 0.38, 0);
  root.add(neckPivot);

  const neck = new THREE.Mesh(
    cachedGeo('deer-neck', () =>
      taperedTube(
        [new THREE.Vector3(-0.02, -0.04, 0), new THREE.Vector3(0.04, 0.08, 0), new THREE.Vector3(0.08, 0.18, 0)],
        [0.085, 0.072, 0.065]
      )
    ),
    coat
  );
  neckPivot.add(neck);

  const head = new THREE.Group();
  head.position.set(0.1, 0.26, 0);
  neckPivot.add(head);
  const R = 0.135;
  const HS: [number, number, number] = [1.05, 0.95, 1.0];
  blob(head, coat, [0, 0, 0], [R * HS[0], R * HS[1], R * HS[2]]);
  // Cream muzzle that melts into the face
  blob(head, cream, [0.095, -0.05, 0], [0.08, 0.065, 0.082]);
  blob(head, dark, [0.172, -0.032, 0], [0.024, 0.018, 0.03], true);

  for (const side of [-1, 1]) {
    addEye(head, R, HS, [0.55, 0.14, side * 0.7], 0.033);
    addBlush(head, R, HS, [0.5, -0.32, side * 0.78], 0.026);
    // Big soft floppy ears sticking out sideways
    addEar(
      head,
      leafGeo(0.35),
      coat,
      pinkInner,
      [-0.02, 0.09, side * 0.11],
      [0.035, 0.16, 0.085],
      [side * 1.15, 0, 0.25]
    );
  }

  enableShadows(root);
  return root;
}

export function animateDeer(group: THREE.Group, elapsedTime: number, seed: number): void {
  const neck = group.getObjectByName('deer_neck');
  if (!neck) return;
  const cycle = Math.sin(elapsedTime * 0.75 + seed);
  // Gentle grazing dip & curious head lift
  neck.rotation.z = 0.08 + Math.max(0, cycle) * -0.62;
  neck.rotation.y = Math.sin(elapsedTime * 0.42 + seed * 1.7) * 0.16;
}

// 2. SEATED RED FOX
export function buildFox(_seed: number): THREE.Group {
  const root = new THREE.Group();

  const fur = mat('#E2732F');
  const cream = mat('#FBF2E2', 0.88);
  const dark = mat('#3A2A24', 0.65);

  // Pear-shaped seated body
  const body = new THREE.Mesh(
    cachedGeo('fox-body', () => {
      const pts: THREE.Vector2[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const r = Math.sin(Math.PI * t) * (0.16 - 0.06 * t) + 0.0001;
        pts.push(new THREE.Vector2(r, t * 0.3));
      }
      return new THREE.LatheGeometry(pts, 20);
    }),
    fur
  );
  body.position.set(0, 0.0, 0);
  root.add(body);
  // Fluffy cream bib
  blob(root, cream, [0.075, 0.15, 0], [0.075, 0.11, 0.09]);

  // Tucked haunches + tiny dark paws
  for (const side of [-1, 1]) {
    blob(root, fur, [-0.02, 0.06, side * 0.1], [0.1, 0.07, 0.06]);
    blob(root, dark, [0.11, 0.022, side * 0.045], [0.04, 0.025, 0.035]);
    blob(root, dark, [0.05, 0.02, side * 0.13], [0.05, 0.022, 0.035]);
  }

  // Big animated head
  const headGroup = new THREE.Group();
  headGroup.name = 'fox_head';
  headGroup.position.set(0.02, 0.37, 0);
  root.add(headGroup);
  const R = 0.138;
  const HS: [number, number, number] = [1.0, 0.92, 1.12];
  blob(headGroup, fur, [0, 0, 0], [R * HS[0], R * HS[1], R * HS[2]]);
  // Cream cheek ruffs and little rounded muzzle
  for (const side of [-1, 1]) {
    blob(headGroup, cream, [0.06, -0.06, side * 0.07], [0.08, 0.06, 0.075]);
  }
  blob(headGroup, cream, [0.13, -0.045, 0], [0.065, 0.05, 0.06]);
  blob(headGroup, dark, [0.192, -0.03, 0], [0.022, 0.017, 0.026], true);

  const earGeo = twoToneLeafGeo(0.85, '#E2732F', '#3A2A24', 0.68);
  for (const side of [-1, 1]) {
    addEye(headGroup, R, HS, [0.66, 0.16, side * 0.58], 0.037);
    addBlush(headGroup, R, HS, [0.52, -0.22, side * 0.72], 0.025);
    addEar(
      headGroup,
      earGeo,
      vcMat(),
      mat('#FBE3D2', 0.88),
      [-0.01, 0.1, side * 0.085],
      [0.05, 0.17, 0.12],
      [side * 0.3, 0, 0.05]
    );
  }

  // Huge curly bushy tail with a white tip, one smooth piece
  const tailPivot = new THREE.Group();
  tailPivot.name = 'fox_tail';
  tailPivot.position.set(-0.1, 0.04, 0);
  root.add(tailPivot);
  const orange = new THREE.Color('#E2732F');
  const white = new THREE.Color('#FBF2E2');
  const tail = new THREE.Mesh(
    cachedGeo('fox-tail', () =>
      taperedTube(
        [
          new THREE.Vector3(0.02, 0.0, 0),
          new THREE.Vector3(-0.1, 0.03, 0.06),
          new THREE.Vector3(-0.13, 0.12, 0.16),
          new THREE.Vector3(-0.04, 0.2, 0.22),
          new THREE.Vector3(0.04, 0.24, 0.2),
        ],
        [0.035, 0.085, 0.105, 0.085, 0.0],
        (t) => orange.clone().lerp(white, THREE.MathUtils.smoothstep(t, 0.74, 0.82))
      )
    ),
    vcMat()
  );
  tailPivot.add(tail);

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

  const fur = mat('#D8BC9C');
  const cream = mat('#FAF4E8', 0.9);
  const pink = mat('#EE9FA6', 0.7);
  const pinkInner = mat('#F3C3C2', 0.85);

  // Round loaf body
  blob(bodyGroup, fur, [-0.02, 0.1, 0], [0.13, 0.11, 0.115]);
  blob(bodyGroup, cream, [0.04, 0.085, 0], [0.08, 0.075, 0.085]);
  // Big back feet + little front paws
  for (const side of [-1, 1]) {
    blob(bodyGroup, cream, [0.0, 0.018, side * 0.08], [0.075, 0.025, 0.04]);
    blob(bodyGroup, cream, [0.09, 0.022, side * 0.035], [0.032, 0.025, 0.028], true);
  }
  // Cotton-ball tail
  blob(bodyGroup, cream, [-0.15, 0.11, 0], [0.048, 0.048, 0.048]);

  // Huge round head
  const head = new THREE.Group();
  head.position.set(0.07, 0.24, 0);
  bodyGroup.add(head);
  const R = 0.11;
  const HS: [number, number, number] = [1.0, 0.92, 1.06];
  blob(head, fur, [0, 0, 0], [R * HS[0], R * HS[1], R * HS[2]]);
  // Puffy muzzle cheeks + tiny pink nose
  for (const side of [-1, 1]) {
    blob(head, cream, [0.09, -0.04, side * 0.028], [0.04, 0.034, 0.038], true);
  }
  blob(head, pink, [0.128, -0.016, 0], [0.016, 0.012, 0.018], true);

  for (const side of [-1, 1]) {
    addEye(head, R, HS, [0.66, 0.12, side * 0.6], 0.032);
    addBlush(head, R, HS, [0.5, -0.3, side * 0.76], 0.022);
    addEar(
      head,
      leafGeo(0.1),
      fur,
      pinkInner,
      [-0.02, 0.07, side * 0.045],
      [0.035, 0.2, 0.065],
      [side * 0.22, 0, 0.12],
      side === -1 ? 'bunny_ear_l' : 'bunny_ear_r'
    );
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
    earL.rotation.z = 0.12 + Math.sin(elapsedTime * 4.5 + seed) * 0.12;
  }
}

// 4. POND DUCKS (Mallard + Golden Duckling)
function buildSingleDuck(isMallard: boolean): THREE.Group {
  const duck = new THREE.Group();

  const bodyMat = mat(isMallard ? '#9A8574' : '#F5CB55', 0.8);
  const headMat = mat(isMallard ? '#2C7A52' : '#F8D468', 0.6);
  const wingMat = mat(isMallard ? '#6B5A4D' : '#EAB540', 0.8);
  const chestMat = mat(isMallard ? '#8C5A44' : '#F8D468', 0.8);
  const beakMat = mat('#F0A23C', 0.5);

  // Plump round body with an upturned tail
  blob(duck, bodyMat, [0, 0.06, 0], [0.13, 0.095, 0.11]);
  blob(duck, chestMat, [0.07, 0.07, 0], [0.075, 0.08, 0.09]);
  const tail = new THREE.Mesh(leafGeo(0.8), wingMat);
  tail.position.set(-0.1, 0.08, 0);
  tail.rotation.z = 1.05;
  tail.scale.set(0.07, 0.1, 0.05);
  duck.add(tail);

  for (const side of [-1, 1]) {
    const wing = blob(duck, wingMat, [-0.02, 0.09, side * 0.085], [0.085, 0.05, 0.03]);
    wing.rotation.z = -0.2;
  }

  // Big head sitting right on the body (no neck: maximum chibi)
  const head = new THREE.Group();
  head.position.set(0.08, 0.19, 0);
  duck.add(head);
  const R = 0.078;
  const HS: [number, number, number] = [1.0, 0.95, 1.0];
  blob(head, headMat, [0, 0, 0], [R, R * HS[1], R]);

  if (isMallard) {
    const ring = new THREE.Mesh(
      cachedGeo('duck-ring', () => new THREE.TorusGeometry(0.06, 0.012, 8, 20)),
      mat('#FBF8F2', 0.8)
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.075, 0.125, 0);
    duck.add(ring);
  } else {
    // Duckling hair tuft
    const tuft = new THREE.Mesh(leafGeo(0.9), headMat);
    tuft.position.set(-0.01, R * 0.85, 0);
    tuft.rotation.z = 0.35;
    tuft.scale.set(0.035, 0.05, 0.02);
    head.add(tuft);
  }

  // Rounded little bill
  blob(head, beakMat, [0.085, -0.018, 0], [0.042, 0.016, 0.036]);
  blob(head, beakMat, [0.078, -0.032, 0], [0.034, 0.011, 0.03], true);

  for (const side of [-1, 1]) {
    addEye(head, R, HS, [0.62, 0.2, side * 0.62], 0.024);
    addBlush(head, R, HS, [0.4, -0.25, side * 0.85], 0.017);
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
  golden.scale.setScalar(0.85);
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
