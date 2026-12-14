import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getPBRTextures } from './textures/painterlyTextures';
import { sampleTerrainHeight } from './terrainMath';
import type { CameraPlacement } from '../store/types';

/** How far the tripod legs splay out from straight down */
const LEG_SPLAY = 0.36;

/**
 * Ground level under the camera. Water and ice count as ground, so the camera
 * never ends up looking out from under the stream.
 */
export function cameraBaseY(heights: Float32Array, waterLevel: number, x: number, z: number): number {
  return Math.max(sampleTerrainHeight(heights, x, z), waterLevel + 0.01);
}

/** World-space eye position for a placed camera */
export function cameraEyePosition(
  camera: CameraPlacement,
  heights: Float32Array,
  waterLevel: number,
  out = new THREE.Vector3()
): THREE.Vector3 {
  return out.set(camera.x, cameraBaseY(heights, waterLevel, camera.x, camera.z) + camera.height, camera.z);
}

/** Applies yaw and pitch so the Three.js camera looks the way the placed camera faces */
export function applyCameraAim(target: THREE.Object3D, camera: CameraPlacement): void {
  target.rotation.set(camera.pitch, camera.yaw, 0, 'YXZ');
}

/**
 * The little storybook camera on a wooden tripod that marks where the
 * look-through camera stands. Its lens faces -Z, the same way a Three.js
 * camera looks, so the model always shows which way the view points.
 */
export class CameraRig {
  public readonly group = new THREE.Group();
  /** Invisible, generous touch target for selecting and dragging the camera */
  public readonly hitbox: THREE.Mesh;

  private head = new THREE.Group();
  private body = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private hitHeight = 1;
  private popProgress = 1;

  constructor() {
    const wood = getPBRTextures('timber_planks');
    const legMat = new THREE.MeshStandardMaterial({
      color: '#B9895A',
      map: wood.map,
      normalMap: wood.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.82,
    });
    const shellMat = new THREE.MeshStandardMaterial({ color: '#D9644C', roughness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#F3E3C3', roughness: 0.7 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#E2B04A', roughness: 0.38, metalness: 0.55 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#2E4A4F', roughness: 0.3, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#7FD3DE',
      roughness: 0.08,
      metalness: 0.1,
      emissive: '#2A6F78',
      emissiveIntensity: 0.35,
    });

    // Tripod legs: unit-length cylinders hanging from the head, stretched to reach the ground
    const legGeo = new THREE.CylinderGeometry(0.018, 0.026, 1, 7);
    legGeo.translate(0, -0.5, 0);
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.rotation.x = LEG_SPLAY;
      pivot.add(leg);
      this.head.add(pivot);
      this.legs.push(leg);
    }

    // Small brass mount on top of the legs
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 12), brassMat);
    mount.position.y = -0.02;
    this.head.add(mount);

    // Rounded red camera body
    const shell = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.22, 0.2, 3, 0.05), shellMat);
    shell.position.y = 0.13;
    this.body.add(shell);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.352, 0.06, 0.212), trimMat);
    band.position.y = 0.09;
    this.body.add(band);

    // Lens barrel pointing forward (-Z) with a brass ring and glassy tip
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 18), lensMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.13, -0.16);
    this.body.add(barrel);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 8, 20), brassMat);
    ring.position.set(0, 0.13, -0.232);
    this.body.add(ring);

    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.066, 20), glassMat);
    glass.rotation.y = Math.PI;
    glass.position.set(0, 0.13, -0.236);
    this.body.add(glass);

    // Viewfinder hump and a shutter button so it reads as "camera" from far away
    const finder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.1), trimMat);
    finder.position.set(-0.07, 0.27, 0.01);
    this.body.add(finder);

    const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.035, 10), brassMat);
    shutter.position.set(0.1, 0.255, 0.02);
    this.body.add(shutter);

    // The body pivots around the lens height so tilting looks natural
    this.body.position.y = -0.13;
    const tilt = new THREE.Group();
    // A touch chunkier than life so it is easy to spot and tap on the iPad
    tilt.scale.setScalar(1.35);
    tilt.add(this.body);
    tilt.name = 'tilt';
    this.head.add(tilt);

    this.group.add(this.head);

    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.hitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1, 10), hitMat);
    this.hitbox.castShadow = false;
    this.group.add(this.hitbox);

    this.group.visible = false;
  }

  /** Places the rig. baseY is the ground under it. */
  public sync(camera: CameraPlacement, baseY: number): void {
    this.group.position.set(camera.x, baseY, camera.z);
    this.head.position.y = camera.height;
    this.head.rotation.y = camera.yaw;
    const tilt = this.head.getObjectByName('tilt');
    if (tilt) tilt.rotation.x = camera.pitch;

    const legLength = camera.height / Math.cos(LEG_SPLAY);
    for (const leg of this.legs) leg.scale.set(1, legLength, 1);

    this.hitHeight = camera.height + 0.4;
    this.hitbox.scale.set(1, this.hitHeight, 1);
    this.hitbox.position.y = this.hitHeight / 2;
  }

  /** Little bounce whenever the camera is dropped in a new spot */
  public pop(): void {
    this.popProgress = 0.01;
  }

  public update(dt: number): void {
    if (this.popProgress >= 1) return;
    this.popProgress = Math.min(1, this.popProgress + dt * 4.2);
    const p = this.popProgress;
    const bounce = 1 + Math.sin(p * Math.PI) * 0.18 * (1 - p);
    this.group.scale.setScalar(p >= 1 ? 1 : Math.min(1.15, p * bounce + (1 - p) * 0.2));
  }
}
