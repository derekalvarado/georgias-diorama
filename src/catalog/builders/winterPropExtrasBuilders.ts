import * as THREE from 'three';
import { getPBRTextures } from '../../engine/textures/painterlyTextures';
import { mulberry32 } from '../../engine/textures/noise';
import { enableShadows, makeBarkMat } from './floraBuilders';
import { makeFacetedRock } from './rockBuilders';
import { getIceMat, getSnowMat, stdMat } from './winterBuilders';

/**
 * Additional Winter Wonderland props & cozy structures:
 * Snowy Covered Bridge, Cozy Igloo, Snow Fort, Ice Fishing Spot,
 * Snowy Split-Rail Fence, Winter Brazier & Firewood, Storybook Signpost,
 * Birdhouse Post, and Ice Archway.
 */

// ─── Snowy Covered Bridge ────────────────────────────────────────────────────

export function buildSnowyCoveredBridge(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6101);
  const root = new THREE.Group();
  const plankTex = getPBRTextures('timber_planks');
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#D5C5B2',
    map: plankTex.map,
    normalMap: plankTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.8,
  });
  const beamMat = stdMat('#7D563B', 0.84);
  const roofMat = stdMat('#5F3F2E', 0.86);
  const ironMat = stdMat('#343A42', 0.45, { metalness: 0.55 });
  const snow = getSnowMat();
  const ice = getIceMat();

  const bridgeSpan = 2.65;
  const bridgeWidth = 1.08;
  const archHeight = 0.34;
  const plankCount = 13;

  // Slightly arched timber planks
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1);
    const x = (t - 0.5) * bridgeSpan;
    const archY = Math.sin(t * Math.PI) * archHeight;
    const slope = Math.cos(t * Math.PI) * ((archHeight * Math.PI) / bridgeSpan);

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeSpan / plankCount - 0.025, 0.075, bridgeWidth),
      woodMat
    );
    plank.position.set(x, archY, 0);
    plank.rotation.z = Math.atan(slope);
    root.add(plank);
  }

  // Supporting posts & railings on both sides
  const postXs = [-1.15, -0.58, 0, 0.58, 1.15];
  const roofEaveY = archHeight + 0.94;
  for (const side of [-1, 1]) {
    const z = side * (bridgeWidth * 0.46);
    const railPts: THREE.Vector3[] = [];
    for (const px of postXs) {
      const t = (px + bridgeSpan * 0.5) / bridgeSpan;
      const py = Math.sin(t * Math.PI) * archHeight;
      const isCovered = Math.abs(px) <= 0.9;
      const postH = isCovered ? roofEaveY - py + 0.05 : 0.52;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, postH, 0.09), beamMat);
      post.position.set(px, py + postH * 0.5, z);
      root.add(post);

      if (!isCovered) {
        // Snow cap on open entry posts
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), snow);
        cap.scale.set(1.1, 0.55, 1.1);
        cap.position.set(px, py + postH, z);
        root.add(cap);
      }
      railPts.push(new THREE.Vector3(px, py + 0.44, z));
    }

    const railCurve = new THREE.CatmullRomCurve3(railPts);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 18, 0.036, 6, false), beamMat));
    // Snow dusting along handrail
    const railSnowPts = railPts.map((p) => new THREE.Vector3(p.x, p.y + 0.032, p.z));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railSnowPts), 16, 0.025, 5, false), snow));

    // Low side wainscot wall inside the covered section
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 0.05), woodMat);
    wall.position.set(0, archHeight + 0.14, z);
    root.add(wall);
  }

  // Pitched covered roof spanning the middle section
  const coverLen = 1.66;
  const halfW = bridgeWidth * 0.62;
  const ridgeH = 0.46;
  const slopeAng = Math.atan2(ridgeH, halfW);
  const roofSideLen = Math.hypot(ridgeH, halfW) + 0.14;

  // Gable triangles at both roof ends
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfW, 0);
  gableShape.lineTo(halfW, 0);
  gableShape.lineTo(0, ridgeH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.06, bevelEnabled: false });
  for (const gx of [-coverLen * 0.46, coverLen * 0.46]) {
    const g = new THREE.Mesh(gableGeo, beamMat);
    g.rotation.y = Math.PI / 2;
    g.position.set(gx - 0.03, roofEaveY, 0);
    root.add(g);
  }

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(coverLen + 0.18, 0.055, roofSideLen), roofMat);
    slab.position.set(0, roofEaveY + ridgeH * 0.5 + 0.02, side * (halfW * 0.52));
    slab.rotation.x = side * slopeAng;
    root.add(slab);

    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(coverLen + 0.24, 0.09, roofSideLen + 0.03), snow);
    snowSlab.position.set(0, roofEaveY + ridgeH * 0.5 + 0.085, side * (halfW * 0.52));
    snowSlab.rotation.x = side * slopeAng;
    root.add(snowSlab);

    const eaveLip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, coverLen + 0.24, 7), snow);
    eaveLip.rotation.z = Math.PI / 2;
    eaveLip.position.set(0, roofEaveY + 0.01, side * (halfW + 0.1));
    root.add(eaveLip);

    // Icicles along roof eaves
    for (let i = 0; i < 6; i++) {
      const iceCone = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.08 + rng() * 0.07, 5), ice);
      iceCone.rotation.x = Math.PI;
      iceCone.position.set(-coverLen * 0.45 + (i / 5) * coverLen * 0.9, roofEaveY - 0.06, side * (halfW + 0.11));
      root.add(iceCone);
    }
  }

  // Two warm glowing lanterns hanging under the two gable entries
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#FFF0C2',
    emissive: '#FFAA3B',
    emissiveIntensity: 0.65,
    roughness: 0.22,
  });

  [-coverLen * 0.45, coverLen * 0.45].forEach((lx, idx) => {
    const lg = new THREE.Group();
    lg.position.set(lx, roofEaveY - 0.1, 0);

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 5), ironMat);
    chain.position.y = 0.09;
    lg.add(chain);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.07, 6), ironMat);
    cap.position.y = 0.05;
    lg.add(cap);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.11, 6), glassMat);
    glass.name = `bridge_lantern_glass_${idx}`;
    lg.add(glass);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.025, 6), ironMat);
    base.position.y = -0.065;
    lg.add(base);

    const light = new THREE.PointLight('#FFB452', 0.28, 4.0, 1.8);
    light.name = `bridge_lantern_light_${idx}`;
    lg.add(light);

    root.add(lg);
  });

  enableShadows(root);
  root.traverse((o) => {
    if ((o as THREE.PointLight).isPointLight) o.castShadow = false;
  });
  return root;
}

export function animateSnowyCoveredBridge(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const flicker = 0.92 + Math.sin(elapsedTime * 5.0 + seed) * 0.08;
  for (let i = 0; i < 2; i++) {
    const light = group.getObjectByName(`bridge_lantern_light_${i}`) as THREE.PointLight | undefined;
    if (light) light.intensity = nightFactor > 0.12 ? (0.3 + nightFactor * 2.0) * flicker : 0.14;
    const glass = group.getObjectByName(`bridge_lantern_glass_${i}`) as THREE.Mesh | undefined;
    if (glass) (glass.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.45 + nightFactor * 2.3) * flicker;
  }
}

// ─── Cozy Igloo ──────────────────────────────────────────────────────────────

export function buildCozyIgloo(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6201);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const blockTintMat = stdMat('#E4F0F7', 0.72);
  const seamIceMat = stdMat('#C2DFEE', 0.55);

  const R = 0.64;

  // Main domed igloo shell
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    snow
  );
  dome.scale.set(1, 0.94, 1);
  root.add(dome);

  // Sculpted snow-block course rings around the dome for storybook igloo readability
  const courses = [0.16, 0.34, 0.51];
  courses.forEach((cy, ci) => {
    const cr = Math.sqrt(Math.max(0.02, R * R - (cy / 0.94) * (cy / 0.94))) + 0.008;
    const seam = new THREE.Mesh(new THREE.TorusGeometry(cr, 0.011, 5, 22), seamIceMat);
    seam.rotation.x = Math.PI / 2;
    seam.position.y = cy;
    root.add(seam);

    // Individual slightly proud ice/snow block facets
    const count = 8 - ci * 2;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ci * 0.4;
      // Leave space for the entrance tunnel on +Z
      if (ci < 2 && Math.sin(a) > 0.68) continue;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.045), k % 2 === 0 ? blockTintMat : snow);
      blk.position.set(Math.cos(a) * (cr - 0.006), cy - 0.06, Math.sin(a) * (cr - 0.006));
      blk.rotation.y = -a + Math.PI / 2;
      blk.rotation.x = -0.25 - ci * 0.28;
      root.add(blk);
    }
  });

  // Top ice-block cap with tiny smoke/vent hole
  const ventRim = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), blockTintMat);
  ventRim.rotation.x = Math.PI / 2;
  ventRim.position.y = R * 0.93;
  root.add(ventRim);

  // Hollow arched snow entrance tunnel projecting forward (+Z), embedded cleanly into the dome
  const tunnelStartZ = 0.44;
  const tunnelDepth = 0.46;
  const tunnelFrontZ = tunnelStartZ + tunnelDepth; // 0.90
  const outerR = 0.25;
  const innerR = 0.155;
  const archSpringY = 0.14;

  const hollowArchShape = new THREE.Shape();
  hollowArchShape.moveTo(-outerR, 0);
  hollowArchShape.lineTo(-innerR, 0);
  hollowArchShape.lineTo(-innerR, archSpringY);
  hollowArchShape.absarc(0, archSpringY, innerR, Math.PI, 0, true);
  hollowArchShape.lineTo(innerR, 0);
  hollowArchShape.lineTo(outerR, 0);
  hollowArchShape.lineTo(outerR, archSpringY);
  hollowArchShape.absarc(0, archSpringY, outerR, 0, Math.PI, false);
  hollowArchShape.closePath();

  const tunnelGeo = new THREE.ExtrudeGeometry(hollowArchShape, {
    depth: tunnelDepth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  const tunnel = new THREE.Mesh(tunnelGeo, snow);
  tunnel.position.set(0, 0, tunnelStartZ);
  root.add(tunnel);

  // Inner arch profile used for recessed shadow liner + deep interior doorway back wall
  const innerArchShape = new THREE.Shape();
  innerArchShape.moveTo(-innerR, 0);
  innerArchShape.lineTo(innerR, 0);
  innerArchShape.lineTo(innerR, archSpringY);
  innerArchShape.absarc(0, archSpringY, innerR, 0, Math.PI, false);
  innerArchShape.closePath();

  // Deep dark back wall recessed well inside the tunnel (just ahead of dome surface R = 0.64)
  const backWallZ = R + 0.015; // 0.655 -> 0.245 units of real recessed tunnel depth
  const deepDarkMat = new THREE.MeshStandardMaterial({
    color: '#0D1219',
    roughness: 1.0,
    metalness: 0,
  });
  const backWall = new THREE.Mesh(new THREE.ShapeGeometry(innerArchShape, 16), deepDarkMat);
  backWall.position.set(0, 0, backWallZ);
  root.add(backWall);

  // Mid-depth shadowed inner liner sleeve stepping from cool twilight shadow into deep darkness
  const midShadeMat = new THREE.MeshStandardMaterial({
    color: '#3A4D61',
    roughness: 0.96,
    metalness: 0,
  });
  const linerShape = new THREE.Shape();
  const linerOuter = innerR + 0.004;
  const linerInner = innerR - 0.01;
  linerShape.moveTo(-linerOuter, 0);
  linerShape.lineTo(-linerInner, 0);
  linerShape.lineTo(-linerInner, archSpringY);
  linerShape.absarc(0, archSpringY, linerInner, Math.PI, 0, true);
  linerShape.lineTo(linerInner, 0);
  linerShape.lineTo(linerOuter, 0);
  linerShape.lineTo(linerOuter, archSpringY);
  linerShape.absarc(0, archSpringY, linerOuter, 0, Math.PI, false);
  linerShape.closePath();

  const innerShadeSleeve = new THREE.Mesh(
    new THREE.ExtrudeGeometry(linerShape, {
      depth: 0.13,
      bevelEnabled: false,
      curveSegments: 16,
    }),
    midShadeMat
  );
  innerShadeSleeve.position.set(0, 0, backWallZ);
  root.add(innerShadeSleeve);

  // Shadowed interior floor strips darkening deeper into the tunnel
  const deepFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(innerR * 2, 0.13),
    new THREE.MeshStandardMaterial({ color: '#1F2B38', roughness: 0.98 })
  );
  deepFloor.rotation.x = -Math.PI / 2;
  deepFloor.position.set(0, 0.008, backWallZ + 0.065);
  root.add(deepFloor);

  const entryFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(innerR * 2, tunnelFrontZ - (backWallZ + 0.13)),
    new THREE.MeshStandardMaterial({ color: '#8DA4B8', roughness: 0.92 })
  );
  entryFloor.rotation.x = -Math.PI / 2;
  entryFloor.position.set(0, 0.007, (backWallZ + 0.13 + tunnelFrontZ) * 0.5);
  root.add(entryFloor);

  // Soft snowdrifts hugging the igloo base
  for (const [x, z, r] of [
    [-0.58, 0.15, 0.36],
    [0.54, -0.22, 0.34],
    [0.05, -0.58, 0.38],
  ] as Array<[number, number, number]>) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
    d.scale.set(1.1, 0.28, 0.85);
    d.position.set(x + (rng() - 0.5) * 0.05, 0, z);
    root.add(d);
  }

  enableShadows(root);
  return root;
}

// ─── Snow Fort & Snowball Stack ──────────────────────────────────────────────

export function buildSnowFort(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6301);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const shadeSnow = stdMat('#E2EEF6', 0.78);
  const poleMat = makeBarkMat('#7C5A40');
  const flagMat = stdMat('#D94136', 0.65, { side: THREE.DoubleSide });
  const trimMat = stdMat('#FAF0DC', 0.65, { side: THREE.DoubleSide });

  // Curved semi-circular crenelated snow-brick battlement
  const arcRadius = 0.62;
  const startA = -Math.PI * 0.68;
  const endA = Math.PI * 0.68;
  const courses = 3;
  const blocksPerCourse = 7;

  for (let row = 0; row < courses; row++) {
    const y = 0.08 + row * 0.145;
    const count = row % 2 === 0 ? blocksPerCourse : blocksPerCourse - 1;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const a = THREE.MathUtils.lerp(startA, endA, t);
      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.135, 0.17),
        (i + row) % 2 === 0 ? snow : shadeSnow
      );
      blk.position.set(Math.sin(a) * arcRadius, y, Math.cos(a) * arcRadius);
      blk.rotation.y = a + (rng() - 0.5) * 0.06;
      root.add(blk);
    }
  }

  // Crenellations (merlons) along top rim
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const a = THREE.MathUtils.lerp(startA + 0.12, endA - 0.12, t);
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.17), snow);
    merlon.position.set(Math.sin(a) * arcRadius, 0.51, Math.cos(a) * arcRadius);
    merlon.rotation.y = a;
    root.add(merlon);
  }

  // Cheerful pennant flag planted on the right-front corner
  const flagX = Math.sin(endA - 0.15) * arcRadius;
  const flagZ = Math.cos(endA - 0.15) * arcRadius;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.96, 6), poleMat);
  pole.position.set(flagX, 0.48, flagZ);
  root.add(pole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), trimMat);
  finial.position.set(flagX, 0.97, flagZ);
  root.add(finial);

  const flagPivot = new THREE.Group();
  flagPivot.name = 'fort_flag';
  flagPivot.position.set(flagX, 0.85, flagZ);
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0.09);
  pennantShape.lineTo(0.32, 0.0);
  pennantShape.lineTo(0, -0.09);
  pennantShape.closePath();
  const pennant = new THREE.Mesh(new THREE.ShapeGeometry(pennantShape), flagMat);
  flagPivot.add(pennant);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.012), trimMat);
  stripe.position.set(0.06, 0, 0);
  flagPivot.add(stripe);
  root.add(flagPivot);

  // Pyramid stack of ready-to-throw snowballs inside the fort!
  const ballGeo = new THREE.SphereGeometry(0.072, 9, 7);
  const pileOrigin = new THREE.Vector3(-0.14, 0.07, 0.06);
  const ballOffsets: Array<[number, number, number]> = [
    [-0.08, 0, -0.06],
    [0.08, 0, -0.06],
    [0.0, 0, 0.08],
    [0.0, 0.11, 0.0],
    [-0.24, 0, 0.08],
  ];
  for (const [bx, by, bz] of ballOffsets) {
    const ball = new THREE.Mesh(ballGeo, snow);
    ball.position.set(pileOrigin.x + bx, pileOrigin.y + by, pileOrigin.z + bz);
    root.add(ball);
  }

  enableShadows(root);
  return root;
}

export function animateSnowFort(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  _nightFactor: number,
  breeze: number
): void {
  const flag = group.getObjectByName('fort_flag');
  if (flag) {
    const amp = Math.max(0, Math.min(1, breeze)) * 2.4;
    flag.rotation.y = amp > 0 ? Math.sin(elapsedTime * 3.8 + seed) * 0.24 * amp : 0.1;
  }
}

// ─── Ice Fishing Spot ────────────────────────────────────────────────────────

export function buildIceFishingSpot(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6401);
  const root = new THREE.Group();
  const snow = getSnowMat();
  const ice = getIceMat();
  const woodMat = stdMat('#A5744B', 0.82);
  const darkWoodMat = stdMat('#6D4B32', 0.85);
  const ironMat = stdMat('#3E4852', 0.45, { metalness: 0.55 });

  // Dark icy water hole disc resting flush on the frozen pond
  const waterHoleMat = new THREE.MeshStandardMaterial({
    color: '#19455D',
    roughness: 0.12,
    metalness: 0.1,
  });
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.018, 18), waterHoleMat);
  hole.position.y = 0.01;
  root.add(hole);

  // Chipped crystalline ice collar + small snow shavings around the hole
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 6, 18), ice);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.02;
  root.add(rim);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.3;
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + rng() * 0.025, 0), i % 3 === 0 ? snow : ice);
    chip.scale.set(1.2, 0.55, 0.9);
    chip.position.set(Math.cos(a) * (0.33 + rng() * 0.06), 0.025, Math.sin(a) * (0.33 + rng() * 0.06));
    chip.rotation.y = rng() * 6.28;
    root.add(chip);
  }

  // Cute 3-legged wooden stool beside the hole
  const stool = new THREE.Group();
  stool.position.set(-0.46, 0, -0.08);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.155, 0.042, 10), woodMat);
  seat.position.y = 0.28;
  stool.add(seat);
  const seatSnow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), snow);
  seatSnow.scale.set(1.1, 0.22, 1.0);
  seatSnow.position.set(-0.02, 0.3, -0.02);
  stool.add(seatSnow);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 6), darkWoodMat);
    leg.position.set(Math.cos(a) * 0.09, 0.14, Math.sin(a) * 0.09);
    leg.rotation.z = -Math.cos(a) * 0.16;
    leg.rotation.x = Math.sin(a) * 0.16;
    stool.add(leg);
  }
  root.add(stool);

  // Little metal bucket with a cheerful silver-blue fish tail peeking out
  const bucket = new THREE.Group();
  bucket.position.set(0.36, 0, -0.28);
  const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.2, 10), stdMat('#728A9E', 0.4, { metalness: 0.55 }));
  pail.position.y = 0.1;
  bucket.add(pail);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 5, 12, Math.PI), ironMat);
  handle.position.y = 0.19;
  handle.rotation.z = 0.35;
  bucket.add(handle);
  const fishBody = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), stdMat('#7FAED0', 0.35));
  fishBody.scale.set(0.7, 1.4, 0.5);
  fishBody.position.set(0.02, 0.21, 0);
  fishBody.rotation.z = -0.3;
  bucket.add(fishBody);
  const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.06, 4), stdMat('#5F90B5', 0.4));
  fishTail.position.set(0.05, 0.28, 0);
  fishTail.rotation.z = 2.8;
  bucket.add(fishTail);
  root.add(bucket);

  // Propped bamboo fishing pole curving over the hole + bobber
  const rodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.02, 0.36),
    new THREE.Vector3(-0.2, 0.42, 0.22),
    new THREE.Vector3(-0.08, 0.62, 0.1),
    new THREE.Vector3(0.02, 0.64, 0.02),
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(rodCurve, 14, 0.011, 5, false), stdMat('#B88E56', 0.72)));

  // Fishing line down to bobber
  const line = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.003, 0.62, 4),
    stdMat('#E8F1F8', 0.4)
  );
  line.position.set(0.02, 0.33, 0.02);
  root.add(line);

  // Red-and-white bobber floating on the hole
  const bobber = new THREE.Group();
  bobber.name = 'fishing_bobber';
  bobber.position.set(0.02, 0.032, 0.02);
  const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), stdMat('#DF3C2E', 0.35));
  const bobBot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), stdMat('#FFFFFF', 0.4));
  bobber.add(bobTop, bobBot);
  root.add(bobber);

  // Cozy mini storm lantern resting near the ice hole
  const lantern = new THREE.Group();
  lantern.position.set(-0.32, 0, -0.34);
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.035, 8), ironMat);
  lBase.position.y = 0.018;
  lantern.add(lBase);
  const lGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.11, 7),
    new THREE.MeshStandardMaterial({ color: '#FFE8AD', emissive: '#FFAD3E', emissiveIntensity: 0.7, roughness: 0.2 })
  );
  lGlass.name = 'fishing_lantern_glass';
  lGlass.position.y = 0.09;
  lantern.add(lGlass);
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.055, 8), ironMat);
  lCap.position.y = 0.17;
  lantern.add(lCap);
  const light = new THREE.PointLight('#FFB34B', 0.25, 3.2, 1.8);
  light.name = 'fishing_lantern_light';
  light.position.y = 0.1;
  lantern.add(light);
  root.add(lantern);

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateIceFishingSpot(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const bobber = group.getObjectByName('fishing_bobber');
  if (bobber) {
    // Gentle ripple bob with an occasional excited nibble dip!
    const nibblePhase = (elapsedTime * 0.75 + seed) % 4.0;
    const dip = nibblePhase < 0.35 ? -Math.sin((nibblePhase / 0.35) * Math.PI) * 0.018 : 0;
    bobber.position.y = 0.032 + Math.sin(elapsedTime * 3.2 + seed) * 0.005 + dip;
  }
  const flicker = 0.92 + Math.sin(elapsedTime * 5.6 + seed) * 0.08;
  const light = group.getObjectByName('fishing_lantern_light') as THREE.PointLight | undefined;
  if (light) light.intensity = nightFactor > 0.12 ? (0.28 + nightFactor * 1.7) * flicker : 0.12;
  const glass = group.getObjectByName('fishing_lantern_glass') as THREE.Mesh | undefined;
  if (glass) (glass.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.45 + nightFactor * 2.2) * flicker;
}

// ─── Snowy Split-Rail Fence ──────────────────────────────────────────────────

export function buildSnowyFence(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6501);
  const root = new THREE.Group();
  const woodMat = makeBarkMat('#9D7D62');
  const snow = getSnowMat();

  const postXs = [-0.72, 0.0, 0.72];
  for (const px of postXs) {
    const h = 0.56 + (rng() - 0.5) * 0.05;
    const tilt = (rng() - 0.5) * 0.07;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 7), woodMat);
    post.position.set(px, h * 0.5, 0);
    post.rotation.z = tilt;
    root.add(post);

    // Cute rounded snow cap on each post
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58), snow);
    cap.scale.set(1.05, 0.58, 1.05);
    cap.position.set(px - Math.sin(tilt) * h * 0.5, h, 0);
    root.add(cap);
  }

  // Two split rails spanning across the 3 posts + snow ribbon on the upper rail
  for (const [ry, hasSnow] of [
    [0.2, false],
    [0.42, true],
  ] as Array<[number, boolean]>) {
    for (const bx of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.76, 6), woodMat);
      rail.rotation.z = Math.PI / 2 + (rng() - 0.5) * 0.04;
      rail.position.set(bx, ry, (rng() - 0.5) * 0.02);
      root.add(rail);

      if (hasSnow) {
        const sRibbon = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.64, 4, 6), snow);
        sRibbon.rotation.z = Math.PI / 2;
        sRibbon.scale.set(0.65, 1, 1.05);
        sRibbon.position.set(bx, ry + 0.032, rail.position.z);
        root.add(sRibbon);
      }
    }
  }

  enableShadows(root);
  return root;
}

// ─── Firewood Stack & Stone Brazier ──────────────────────────────────────────

export function buildWinterBrazier(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6601);
  const root = new THREE.Group();
  const barkMat = makeBarkMat('#8C674B');
  const endWoodMat = stdMat('#DFC092', 0.85);
  const ironMat = stdMat('#3A414A', 0.45, { metalness: 0.6 });
  const snow = getSnowMat();

  // Raised stone hearth ring with snow-dusted stones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = makeFacetedRock({
      radius: 0.12,
      seed: seed + i * 13,
      stretch: [1.05, 0.85, 0.95],
      detail: 0,
      chisel: 2,
      cap: 'snow',
      mossThreshold: 0.58,
      stoneTint: '#D8DCE6',
    });
    stone.position.set(Math.cos(a) * 0.31 - 0.18, 0.02, Math.sin(a) * 0.31);
    stone.rotation.y = a;
    root.add(stone);
  }

  // Iron fire bowl cradled inside the stones
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.19, 0.15, 10), ironMat);
  bowl.position.set(-0.18, 0.11, 0);
  root.add(bowl);

  // Glowing coals
  const coals = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#FF6B28', emissive: '#FF5212', emissiveIntensity: 1.5, roughness: 0.65 })
  );
  coals.scale.set(1.05, 0.35, 1.05);
  coals.position.set(-0.18, 0.19, 0);
  root.add(coals);

  // Crossed burning logs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.25;
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.42, 7), barkMat);
    l.position.set(-0.18, 0.23, 0);
    l.rotation.z = Math.PI / 2 - 0.36;
    l.rotation.y = a;
    root.add(l);
  }

  // Animated flames
  const flames = new THREE.Group();
  flames.name = 'brazier_flames';
  flames.position.set(-0.18, 0.24, 0);
  const outerMat = new THREE.MeshStandardMaterial({ color: '#FF7C2B', emissive: '#FF6218', emissiveIntensity: 2.0, roughness: 0.3 });
  const innerMat = new THREE.MeshStandardMaterial({ color: '#FFE26A', emissive: '#FFC83A', emissiveIntensity: 2.4, roughness: 0.2 });

  const mainFlame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 7), outerMat);
  mainFlame.position.y = 0.2;
  flames.add(mainFlame);
  const coreFlame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 6), innerMat);
  coreFlame.position.set(0.02, 0.14, 0.01);
  flames.add(coreFlame);
  for (const s of [-1, 1]) {
    const sideFlame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), outerMat);
    sideFlame.position.set(s * 0.08, 0.12, (rng() - 0.5) * 0.06);
    sideFlame.rotation.z = -s * 0.22;
    flames.add(sideFlame);
  }
  root.add(flames);

  const light = new THREE.PointLight('#FF8E3C', 1.3, 5.2, 1.7);
  light.name = 'brazier_light';
  light.position.set(-0.18, 0.54, 0);
  root.add(light);

  // Neatly stacked firewood pile beside the brazier with a snow blanket on top
  const stackGroup = new THREE.Group();
  stackGroup.position.set(0.46, 0, 0.04);
  stackGroup.rotation.y = -0.25;
  const rows = [
    { count: 4, y: 0.05 },
    { count: 3, y: 0.135 },
    { count: 2, y: 0.22 },
  ];
  const logGeo = new THREE.CylinderGeometry(0.046, 0.048, 0.42, 7);
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const z = (i - (row.count - 1) * 0.5) * 0.095;
      const log = new THREE.Mesh(logGeo, [barkMat, endWoodMat, endWoodMat]);
      log.rotation.z = Math.PI / 2;
      log.position.set((rng() - 0.5) * 0.03, row.y, z);
      stackGroup.add(log);
    }
  }
  const stackSnow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), snow);
  stackSnow.scale.set(1.25, 0.36, 0.88);
  stackSnow.position.set(0, 0.25, 0);
  stackGroup.add(stackSnow);
  root.add(stackGroup);

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateWinterBrazier(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const flames = group.getObjectByName('brazier_flames');
  const flicker =
    0.88 + Math.sin(elapsedTime * 9.3 + seed) * 0.08 + Math.sin(elapsedTime * 14.8 + seed * 2) * 0.06;
  if (flames) {
    flames.scale.set(0.95 + (flicker - 0.88) * 0.6, flicker * 1.05, 0.95 + (flicker - 0.88) * 0.6);
    flames.rotation.y = Math.sin(elapsedTime * 3.0 + seed) * 0.22;
  }
  const light = group.getObjectByName('brazier_light') as THREE.PointLight | undefined;
  if (light) light.intensity = (0.7 + nightFactor * 2.3) * flicker;
}

// ─── Storybook Signpost ──────────────────────────────────────────────────────

export function buildWinterSignpost(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6701);
  const root = new THREE.Group();
  const postMat = makeBarkMat('#8A684D');
  const snow = getSnowMat();
  const ironMat = stdMat('#383E46', 0.45, { metalness: 0.55 });
  const bellMat = stdMat('#E2B649', 0.3, { metalness: 0.55 });

  // Soft snow tuft at base
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  base.scale.set(1, 0.35, 1);
  root.add(base);

  // Slightly charming tilted timber post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.065, 1.12, 8), postMat);
  post.position.y = 0.55;
  post.rotation.z = (rng() - 0.5) * 0.08;
  root.add(post);

  const postCap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), snow);
  postCap.scale.set(1.05, 0.65, 1.05);
  postCap.position.set(-Math.sin(post.rotation.z) * 0.56, 1.11, 0);
  root.add(postCap);

  // 3 angled directional arrow boards in warm storybook colors
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.22, -0.065);
  arrowShape.lineTo(0.18, -0.065);
  arrowShape.lineTo(0.3, 0);
  arrowShape.lineTo(0.18, 0.065);
  arrowShape.lineTo(-0.22, 0.065);
  arrowShape.closePath();
  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.032, bevelEnabled: false });
  arrowGeo.translate(0, 0, -0.016);

  const boards: Array<{ y: number; ry: number; rz: number; col: string }> = [
    { y: 0.92, ry: 0.25, rz: 0.05, col: '#B9473A' },
    { y: 0.75, ry: 2.35, rz: -0.06, col: '#3B6A58' },
    { y: 0.58, ry: -1.1, rz: 0.04, col: '#B68552' },
  ];

  for (const b of boards) {
    const bg = new THREE.Group();
    bg.position.set(0, b.y, 0);
    bg.rotation.set(0, b.ry, b.rz);

    const sign = new THREE.Mesh(arrowGeo, stdMat(b.col, 0.78));
    sign.position.x = 0.06;
    bg.add(sign);

    // Strip of snow along the top edge of the arrow board
    const topSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.36, 4, 6), snow);
    topSnow.rotation.z = Math.PI / 2;
    topSnow.position.set(0.06, 0.072, 0);
    bg.add(topSnow);

    root.add(bg);
  }

  // Small bracket & dangling brass bell near top
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.018), ironMat);
  bracket.position.set(-0.08, 1.04, 0.02);
  root.add(bracket);

  const bellPivot = new THREE.Group();
  bellPivot.name = 'signpost_bell';
  bellPivot.position.set(-0.14, 1.03, 0.02);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.075, 8), bellMat);
  bell.position.y = -0.055;
  bellPivot.add(bell);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), ironMat);
  clapper.position.y = -0.095;
  bellPivot.add(clapper);
  root.add(bellPivot);

  enableShadows(root);
  return root;
}

export function animateWinterSignpost(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  _nightFactor: number,
  breeze: number
): void {
  const bell = group.getObjectByName('signpost_bell');
  if (bell) {
    const amp = Math.max(0, Math.min(1, breeze)) * 2.4;
    bell.rotation.z = Math.sin(elapsedTime * 3.4 + seed) * 0.22 * amp;
  }
}

// ─── Birdhouse Post ──────────────────────────────────────────────────────────

export function buildBirdhousePost(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6801);
  const root = new THREE.Group();
  const postMat = makeBarkMat('#8C6A4E');
  const wallMat = stdMat('#6D97A8', 0.78);
  const trimMat = stdMat('#F0E2C8', 0.8);
  const roofMat = stdMat('#7B4834', 0.82);
  const snow = getSnowMat();
  const ice = getIceMat();

  // Snow mound base
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  base.scale.set(1, 0.32, 1);
  root.add(base);

  // Wooden post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.92, 8), postMat);
  post.position.y = 0.45;
  post.rotation.z = (rng() - 0.5) * 0.06;
  root.add(post);

  // Cottage birdhouse perched on top
  const house = new THREE.Group();
  house.position.set(0, 0.9, 0);

  // Floor & seed ledge
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.38), trimMat);
  tray.position.y = 0.015;
  house.add(tray);

  // Cottage body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.26), wallMat);
  body.position.y = 0.16;
  house.add(body);

  // Gable prism
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.14, 0);
  gableShape.lineTo(0.14, 0);
  gableShape.lineTo(0, 0.15);
  gableShape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gableShape, { depth: 0.26, bevelEnabled: false }),
    wallMat
  );
  gable.position.set(0, 0.3, -0.13);
  house.add(gable);

  // Dark circular entrance hole & perch dowel
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 12), stdMat('#241B17', 0.95));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, 0.19, 0.13);
  house.add(hole);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), trimMat);
  perch.rotation.x = Math.PI / 2;
  perch.position.set(0, 0.11, 0.17);
  house.add(perch);

  // Scattered seeds on front ledge
  const seedMat = stdMat('#DFB15B', 0.7);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 5), seedMat);
    s.position.set(-0.08 + rng() * 0.16, 0.036, 0.145 + rng() * 0.03);
    house.add(s);
  }

  // Pitched roof + fluffy snow cap + tiny icicles
  const slope = Math.atan2(0.15, 0.14);
  const rLen = Math.hypot(0.15, 0.14) + 0.09;
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.028, 0.36), roofMat);
    r.position.set(side * 0.09, 0.37, 0);
    r.rotation.z = -side * slope;
    house.add(r);

    const sCap = new THREE.Mesh(new THREE.BoxGeometry(rLen + 0.02, 0.055, 0.38), snow);
    sCap.position.set(side * 0.095, 0.405, 0);
    sCap.rotation.z = -side * slope;
    house.add(sCap);

    for (let k = 0; k < 3; k++) {
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.055 + rng() * 0.035, 5), ice);
      ic.rotation.x = Math.PI;
      ic.position.set(side * 0.2, 0.27, -0.11 + k * 0.11);
      house.add(ic);
    }
  }

  root.add(house);
  enableShadows(root);
  return root;
}

// ─── Ice Archway ─────────────────────────────────────────────────────────────

export function buildIceArchway(seed: number): THREE.Group {
  const rng = mulberry32(seed + 6901);
  const root = new THREE.Group();
  const ice = getIceMat();
  const frostMat = new THREE.MeshStandardMaterial({
    color: '#DDF3FC',
    emissive: '#8ECDEC',
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.05,
    flatShading: true,
  });
  const snow = getSnowMat();

  // Two sculpted crystalline ice arch ribs meeting at a storybook gothic/pointed apex
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.86, 0.0, 0),
      new THREE.Vector3(side * 0.84, 0.72, 0),
      new THREE.Vector3(side * 0.58, 1.38, 0),
      new THREE.Vector3(0, 1.72, 0),
    ]);
    const archGeo = new THREE.TubeGeometry(curve, 16, 0.135, 6, false);
    root.add(new THREE.Mesh(archGeo, ice));

    // Faceted ice crystal clusters flanking each pillar base
    const crystalOffsets: Array<[number, number, number, number]> = [
      [side * 0.94, 0.0, 0.16, 0.48],
      [side * 1.06, 0.0, -0.1, 0.38],
      [side * 0.76, 0.0, -0.18, 0.34],
    ];
    for (const [cx, cy, cz, ch] of crystalOffsets) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, ch, 5), frostMat);
      sp.position.set(cx, cy + ch * 0.45, cz);
      sp.rotation.z = -side * (0.12 + rng() * 0.14);
      root.add(sp);
    }

    // Soft snow cushion hugging each pillar base
    const baseSnow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow);
    baseSnow.scale.set(1.05, 0.32, 0.95);
    baseSnow.position.set(side * 0.9, 0, 0);
    root.add(baseSnow);
  }

  // Faceted crystal crown crest at the apex
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), frostMat);
  crest.scale.set(0.8, 1.45, 0.75);
  crest.position.set(0, 1.84, 0);
  root.add(crest);

  // Hanging magical star lantern suspended beneath the arch keystone
  const lanternGroup = new THREE.Group();
  lanternGroup.name = 'arch_star_lantern';
  lanternGroup.position.set(0, 1.38, 0);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 5), stdMat('#C6DCEB', 0.4));
  cord.position.y = 0.16;
  lanternGroup.add(cord);

  const starMat = new THREE.MeshStandardMaterial({
    color: '#FFF2C0',
    emissive: '#FFC959',
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 4), starMat);
    spike.position.set(Math.sin(a) * 0.055, Math.cos(a) * 0.055, 0);
    spike.rotation.z = -a;
    lanternGroup.add(spike);
  }
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), starMat);
  starCore.name = 'arch_star_core';
  lanternGroup.add(starCore);

  const light = new THREE.PointLight('#FFD27A', 0.32, 4.6, 1.8);
  light.name = 'arch_star_light';
  lanternGroup.add(light);
  root.add(lanternGroup);

  enableShadows(root);
  light.castShadow = false;
  return root;
}

export function animateIceArchway(
  group: THREE.Group,
  elapsedTime: number,
  seed: number,
  nightFactor: number
): void {
  const star = group.getObjectByName('arch_star_lantern');
  if (star) {
    star.rotation.y = elapsedTime * 0.75 + seed;
    star.position.y = 1.38 + Math.sin(elapsedTime * 1.9 + seed) * 0.02;
  }
  const pulse = 0.9 + Math.sin(elapsedTime * 3.4 + seed) * 0.1;
  const core = group.getObjectByName('arch_star_core') as THREE.Mesh | undefined;
  if (core) (core.material as THREE.MeshStandardMaterial).emissiveIntensity = (0.7 + nightFactor * 2.4) * pulse;
  const light = group.getObjectByName('arch_star_light') as THREE.PointLight | undefined;
  if (light) light.intensity = nightFactor > 0.1 ? (0.35 + nightFactor * 2.2) * pulse : 0.16;
}
