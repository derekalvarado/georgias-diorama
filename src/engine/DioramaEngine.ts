import * as THREE from 'three';
import { getBiome, getPaintLayer } from '../biomes/biomeRegistry';
import { getCatalogItem } from '../catalog/catalogRegistry';
import { useDioramaStore } from '../store/useDioramaStore';
import {
  CAMERA_MAX_FOV,
  CAMERA_MIN_FOV,
  getCameraEdgeLimit,
  getWorldHalfForTiles,
  MAX_OBJECT_SCALE,
  MIN_OBJECT_SCALE,
  sanitizeTileSize,
  type CameraPlacement,
  type PlacedObject,
  type WorldTileSize,
} from '../store/types';
import { AtmosphereSystem } from './AtmosphereSystem';
import { CameraRig, applyCameraAim, cameraBaseY, cameraEyePosition } from './CameraRig';
import { GestureController } from './GestureController';
import { TerrainSystem, type DirtyBrushRegion } from './TerrainSystem';
import { WaterSystem } from './WaterSystem';
import { applyPaintBrush, applySculptBrush, sampleTerrainHeight } from './terrainMath';

/** Stand-in id so the shared drag / rotate code can move the camera too */
const CAMERA_DRAG_ID = '__camera__';
/** Seconds the view takes to fly into or out of the placed camera */
const CAMERA_FLY_SECONDS = 0.6;

interface LiveObjectEntry {
  data: PlacedObject;
  group: THREE.Group;
  popProgress: number; // 0..1 squash-and-stretch pop-in animation
  baseHeight: number; // Unscaled local top Y, used to anchor the pull-up scale handle cleanly
}

export class DioramaEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  /** The orbit camera that GestureController drives */
  private camera: THREE.PerspectiveCamera;
  /** Looks out from the placed camera */
  private povCamera: THREE.PerspectiveCamera;
  /** Blended pose used while flying between the two views */
  private flyCamera: THREE.PerspectiveCamera;
  private cameraRig: CameraRig;
  /** 0 = orbit view, 1 = looking through the placed camera */
  private viewBlend = 0;
  private lastCameraRef: CameraPlacement | null = null;
  private lookRecordedHistory = false;

  private terrainSystem: TerrainSystem;
  private waterSystem: WaterSystem;
  private atmosphereSystem: AtmosphereSystem;
  private gestures: GestureController;

  private objectsGroup = new THREE.Group();
  private liveObjects = new Map<string, LiveObjectEntry>();

  private brushRing: THREE.Mesh;
  private selectionGizmo: THREE.Group;
  private selectionRing: THREE.Mesh;
  private rotateHandleHitbox: THREE.Mesh;
  private scaleGizmo: THREE.Group;
  private scaleHandleVisual: THREE.Group;
  private scaleHandleHitbox: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private fallbackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Active tool drag state
  private isSculptingOrPainting = false;
  private flattenTargetY = 0.25;
  private draggingObjectId: string | null = null;
  private dragOffset = new THREE.Vector3();
  private dragStartClient = new THREE.Vector2();
  private dragMovedBeyondThreshold = false;
  private dragRecordedHistory = false;
  private rotatingObjectId: string | null = null;
  private rotatePlaneY = 0;
  private rotateStartObjAngle = 0;
  private rotateStartPointerAngle = 0;
  private rotateRecordedHistory = false;
  private scalingObjectId: string | null = null;
  private scaleStartClientY = 0;
  private scaleStartValue = 1;
  private scaleRecordedHistory = false;

  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private lastTerrainRevision = -1;
  private currentBiomeId: string;
  private currentTileSize: WorldTileSize;
  private shadowFocus = new THREE.Vector3();
  private unsubscribeStore: () => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const state = useDioramaStore.getState();
    this.currentBiomeId = state.biomeId;
    this.currentTileSize = sanitizeTileSize(state.terrain.tileSize);
    const biome = getBiome(this.currentBiomeId);

    // 1. Renderer tuned for crisp iPad Retina + soft painterly shadows
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    const aspect = (container.clientWidth || 1) / Math.max(1, container.clientHeight || 1);
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.2, 320);
    // Tighter near plane so a tree right beside the placed camera doesn't clip strangely
    this.povCamera = new THREE.PerspectiveCamera(55, aspect, 0.03, 280);
    this.flyCamera = new THREE.PerspectiveCamera(36, aspect, 0.03, 280);

    // 3. Core 3D Systems
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.terrainSystem = new TerrainSystem(biome, maxAniso, this.currentTileSize);
    this.waterSystem = new WaterSystem(biome, this.currentTileSize);
    this.atmosphereSystem = new AtmosphereSystem(biome, this.currentTileSize);

    this.scene.add(this.atmosphereSystem.group);
    this.scene.add(this.terrainSystem.group);
    this.scene.add(this.waterSystem.group);
    this.scene.add(this.objectsGroup);

    this.cameraRig = new CameraRig();
    this.scene.add(this.cameraRig.group);

    // 4. Tactile Brush Ring & Selection Halo + Rotate Handle
    this.brushRing = this.createRingIndicator('#FAF7F0', 1.0);
    this.brushRing.visible = false;
    this.scene.add(this.brushRing);

    const gizmo = this.createSelectionGizmo();
    this.selectionGizmo = gizmo.group;
    this.selectionRing = gizmo.ring;
    this.rotateHandleHitbox = gizmo.handleHitbox;
    this.selectionGizmo.visible = false;
    this.scene.add(this.selectionGizmo);

    const scaleGizmo = this.createScaleGizmo();
    this.scaleGizmo = scaleGizmo.group;
    this.scaleHandleVisual = scaleGizmo.visual;
    this.scaleHandleHitbox = scaleGizmo.handleHitbox;
    this.scaleGizmo.visible = false;
    this.scene.add(this.scaleGizmo);

    // 5. Multi-touch iPad & Desktop Gesture Controller
    this.gestures = new GestureController(this.renderer.domElement, this.camera, {
      onSingleDown: this.handleSingleDown,
      onSingleMove: this.handleSingleMove,
      onSingleUp: this.handleSingleUp,
      onHoverMove: this.handleHoverMove,
      onCancelTool: this.handleCancelTool,
      canTwoFingerRotateObject: this.canTwoFingerRotateObject,
      onTwoFingerObjectRotateStart: this.handleTwoFingerRotateStart,
      onTwoFingerObjectRotateDelta: this.handleTwoFingerRotateDelta,
      isLookMode: this.isLookMode,
      onLook: this.handleLook,
      onLookZoom: this.handleLookZoom,
    });

    // 6. Sync initial diorama state
    this.gestures.setTileSize(this.currentTileSize);
    this.gestures.snapToShowcaseAngle();
    this.syncTerrainIfNeeded(true);
    this.syncPlacedObjects(state.placedObjects, false);
    this.syncCameraRig(false);
    this.updateSelectionRing();

    // 7. Subscribe to Zustand store updates
    this.unsubscribeStore = useDioramaStore.subscribe((next) => {
      const nextTileSize = sanitizeTileSize(next.terrain.tileSize);
      if (nextTileSize !== this.currentTileSize) {
        this.currentTileSize = nextTileSize;
        this.terrainSystem.setTileSize(nextTileSize);
        this.waterSystem.setTileSize(nextTileSize);
        this.atmosphereSystem.setTileSize(nextTileSize);
        this.gestures.setTileSize(nextTileSize);
        this.gestures.snapToShowcaseAngle();
      }
      if (next.biomeId !== this.currentBiomeId) {
        this.currentBiomeId = next.biomeId;
        const nextBiome = getBiome(next.biomeId);
        this.terrainSystem.setBiome(nextBiome);
        this.waterSystem.setBiome(nextBiome);
        this.atmosphereSystem.setBiome(nextBiome);
      }
      this.syncTerrainIfNeeded(false);
      this.syncPlacedObjects(next.placedObjects, true);
      this.syncCameraRig(true);
      this.updateSelectionRing();
      if (
        next.isCameraView ||
        next.isPlacingCamera ||
        next.isUiHidden ||
        (next.toolMode !== 'sculpt' && next.toolMode !== 'paint' && next.toolMode !== 'build')
      ) {
        this.brushRing.visible = false;
      }
    });

    // 8. Responsive container sizing (iPad orientation rotation + split view)
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.startLoop();
  }

  private createRingIndicator(colorHex: string, radius: number): THREE.Mesh {
    const geo = new THREE.RingGeometry(radius * 0.86, radius, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 10;
    return mesh;
  }

  private createSelectionGizmo(): {
    group: THREE.Group;
    ring: THREE.Mesh;
    handleHitbox: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const ring = this.createRingIndicator('#E89B3C', 0.74);
    group.add(ring);

    // Stem connecting selection ring to the grab-and-spin handle orb
    const stemGeo = new THREE.PlaneGeometry(0.08, 0.38);
    stemGeo.rotateX(-Math.PI / 2);
    const stemMat = new THREE.MeshBasicMaterial({
      color: '#E89B3C',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(0, 0, 0.91);
    stem.renderOrder = 10;
    group.add(stem);

    // Outer amber ring + cream knob for tactile 1-finger rotation
    const knobRing = this.createRingIndicator('#E89B3C', 0.21);
    knobRing.position.set(0, 0.01, 1.15);
    knobRing.renderOrder = 11;
    group.add(knobRing);

    const knobGeo = new THREE.SphereGeometry(0.14, 16, 12);
    const knobMat = new THREE.MeshBasicMaterial({
      color: '#FFF7E6',
      depthTest: false,
    });
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.set(0, 0.04, 1.15);
    knob.renderOrder = 12;
    group.add(knob);

    // Generous invisible touch hitbox so kids' fingers grab the rotate knob easily on iPad
    const hitGeo = new THREE.SphereGeometry(0.4, 10, 8);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    });
    const handleHitbox = new THREE.Mesh(hitGeo, hitMat);
    handleHitbox.position.set(0, 0.05, 1.15);
    group.add(handleHitbox);

    return { group, ring, handleHitbox };
  }

  /** Pull-up vertical scale handle shown above a selected placed object */
  private createScaleGizmo(): {
    group: THREE.Group;
    visual: THREE.Group;
    handleHitbox: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const visual = new THREE.Group();
    group.add(visual);

    const accentMat = new THREE.MeshBasicMaterial({
      color: '#4D8F5B',
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    const creamMat = new THREE.MeshBasicMaterial({
      color: '#FFFDF7',
      depthTest: false,
    });

    // Vertical stem rising above the top of the selected object
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 8), accentMat);
    stem.position.set(0, 0.21, 0);
    stem.renderOrder = 10;
    visual.add(stem);

    // Outer sage-green collar + cream tactile grab orb
    const outerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), accentMat);
    outerOrb.position.set(0, 0.46, 0);
    outerOrb.renderOrder = 11;
    visual.add(outerOrb);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), creamMat);
    knob.position.set(0, 0.46, 0);
    knob.renderOrder = 12;
    visual.add(knob);

    // Crisp upward-pointing arrow cap showing "pull up to grow"
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.17, 10), accentMat);
    arrow.position.set(0, 0.67, 0);
    arrow.renderOrder = 12;
    visual.add(arrow);

    // Generous invisible touch hitbox for effortless iPad grabbing
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    });
    const handleHitbox = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), hitMat);
    handleHitbox.position.set(0, 0.5, 0);
    group.add(handleHitbox);

    return { group, visual, handleHitbox };
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;
    for (const cam of [this.camera, this.povCamera, this.flyCamera]) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    this.renderer.setSize(w, h);
  }

  public resetCamera(): void {
    const state = useDioramaStore.getState();
    if (state.isCameraView) state.exitCameraView();
    this.gestures.resetView();
  }

  /** Places the tripod model where the store says the camera is */
  private syncCameraRig(animateMoves: boolean): void {
    const { camera, terrain } = useDioramaStore.getState();
    const prev = this.lastCameraRef;
    this.lastCameraRef = camera;
    if (!camera) {
      this.cameraRig.group.visible = false;
      return;
    }
    this.cameraRig.group.visible = true;
    this.cameraRig.sync(camera, cameraBaseY(terrain.heights, terrain.waterLevel, camera.x, camera.z));
    // Pop when it is freshly dropped (not while dragging or aiming)
    if (animateMoves && prev !== camera && (!prev || Math.hypot(prev.x - camera.x, prev.z - camera.z) > 0.9)) {
      if (!this.draggingObjectId) this.cameraRig.pop();
    }
  }

  /** Where the view should be looking from when fully inside the placed camera */
  private updatePovCamera(): void {
    const { camera, terrain } = useDioramaStore.getState();
    if (!camera) return;
    cameraEyePosition(camera, terrain.heights, terrain.waterLevel, this.povCamera.position);
    applyCameraAim(this.povCamera, camera);
    if (this.povCamera.fov !== camera.fov) {
      this.povCamera.fov = camera.fov;
      this.povCamera.updateProjectionMatrix();
    }
    this.povCamera.updateMatrixWorld();
  }

  /** Steps the fly-in / fly-out and returns the camera to draw this frame with */
  private resolveRenderCamera(dt: number): THREE.PerspectiveCamera {
    const state = useDioramaStore.getState();
    const target = state.isCameraView && state.camera ? 1 : 0;
    if (this.viewBlend !== target) {
      const step = dt / CAMERA_FLY_SECONDS;
      this.viewBlend = target > this.viewBlend
        ? Math.min(1, this.viewBlend + step)
        : Math.max(0, this.viewBlend - step);
    }
    if (state.camera) this.updatePovCamera();

    // The tripod hides once we are mostly "inside" it
    this.cameraRig.group.visible = Boolean(state.camera) && this.viewBlend < 0.6;

    if (this.viewBlend <= 0 || !state.camera) return this.camera;
    if (this.viewBlend >= 1) return this.povCamera;

    const t = this.viewBlend * this.viewBlend * (3 - 2 * this.viewBlend);
    this.camera.updateMatrixWorld();
    this.flyCamera.position.lerpVectors(this.camera.position, this.povCamera.position, t);
    this.flyCamera.quaternion.slerpQuaternions(this.camera.quaternion, this.povCamera.quaternion, t);
    this.flyCamera.fov = THREE.MathUtils.lerp(this.camera.fov, this.povCamera.fov, t);
    this.flyCamera.near = THREE.MathUtils.lerp(this.camera.near, this.povCamera.near, t);
    this.flyCamera.updateProjectionMatrix();
    return this.flyCamera;
  }

  /** Which way the orbit view faces along the ground, as a placed-camera yaw */
  private orbitFacingYaw(): number {
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    return Math.atan2(-fwd.x, -fwd.z);
  }

  private raycastCameraRig(clientX: number, clientY: number): number | null {
    if (!this.cameraRig.group.visible) return null;
    this.setPointerRay(clientX, clientY);
    const hits = this.raycaster.intersectObject(this.cameraRig.hitbox, false);
    return hits.length > 0 ? hits[0].distance : null;
  }

  private setPointerRay(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
  }

  private isLookMode = (): boolean => {
    const state = useDioramaStore.getState();
    return state.isCameraView && state.camera !== null;
  };

  private handleLook = (dx: number, dy: number): void => {
    const state = useDioramaStore.getState();
    const cam = state.camera;
    if (!cam) return;
    if (!this.lookRecordedHistory) {
      state.pushHistorySnapshot();
      this.lookRecordedHistory = true;
    }
    // Drag the world: about one screen of finger travel per field of view
    const h = Math.max(1, this.renderer.domElement.clientHeight);
    const radPerPx = THREE.MathUtils.degToRad(cam.fov) / h;
    state.updateCamera({ yaw: cam.yaw + dx * radPerPx, pitch: cam.pitch + dy * radPerPx }, false);
  };

  private handleLookZoom = (factor: number): void => {
    const state = useDioramaStore.getState();
    const cam = state.camera;
    if (!cam) return;
    const fov = Math.max(CAMERA_MIN_FOV, Math.min(CAMERA_MAX_FOV, cam.fov * factor));
    if (Math.abs(fov - cam.fov) > 0.01) state.updateCamera({ fov }, false);
  };

  /** Captures a clean PNG postcard or compact JPEG thumbnail without tool gizmos */
  public captureImage(
    format: 'png' | 'jpeg' = 'png',
    maxWidth = 1280,
    view: 'current' | 'orbit' = 'current'
  ): string {
    const prevBrush = this.brushRing.visible;
    const prevSel = this.selectionGizmo.visible;
    const prevScale = this.scaleGizmo.visible;
    const prevRig = this.cameraRig.group.visible;
    this.brushRing.visible = false;
    this.selectionGizmo.visible = false;
    this.scaleGizmo.visible = false;

    // Gallery thumbnails always use the orbit view; photos use whatever is on screen
    const useOrbit = view === 'orbit' || this.viewBlend <= 0;
    if (useOrbit) {
      this.cameraRig.group.visible = useDioramaStore.getState().camera !== null;
    }
    this.renderer.render(this.scene, useOrbit ? this.camera : this.resolveRenderCamera(0));

    this.brushRing.visible = prevBrush;
    this.selectionGizmo.visible = prevSel;
    this.scaleGizmo.visible = prevScale;
    this.cameraRig.group.visible = prevRig;

    const src = this.renderer.domElement;
    if (src.width <= maxWidth && format === 'png') {
      return src.toDataURL('image/png');
    }

    const scale = Math.min(1, maxWidth / src.width);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(src.width * scale));
    out.height = Math.max(1, Math.round(src.height * scale));
    const ctx = out.getContext('2d')!;
    ctx.drawImage(src, 0, 0, out.width, out.height);
    return format === 'jpeg' ? out.toDataURL('image/jpeg', 0.84) : out.toDataURL('image/png');
  }

  private syncTerrainIfNeeded(force: boolean): void {
    const state = useDioramaStore.getState();
    if (!force && state.terrainRevision === this.lastTerrainRevision) return;
    this.lastTerrainRevision = state.terrainRevision;
    this.terrainSystem.syncFromTerrainData(state.terrain);
    this.waterSystem.syncFromTerrainData(state.terrain);
    this.realignAllPlacedObjects();
  }

  private computeObjectGroundY(obj: PlacedObject): number {
    const { terrain } = useDioramaStore.getState();
    const def = getCatalogItem(obj.catalogId);
    const groundY = sampleTerrainHeight(terrain.heights, obj.x, obj.z);

    if (def?.bridgesWater) {
      const bankSpan = 1.25 * obj.scale;
      const cosR = Math.cos(obj.rotation);
      const sinR = Math.sin(obj.rotation);
      const hA = sampleTerrainHeight(terrain.heights, obj.x - cosR * bankSpan, obj.z + sinR * bankSpan);
      const hB = sampleTerrainHeight(terrain.heights, obj.x + cosR * bankSpan, obj.z - sinR * bankSpan);
      const bankY = Math.max(terrain.waterLevel + 0.14, (hA + hB) * 0.5);
      return bankY + obj.yOffset * 0.35;
    }

    // On a frozen pond everything stands on the ice instead of sinking to the bed
    if (getBiome(useDioramaStore.getState().biomeId).waterStyle.frozen) {
      return Math.max(groundY, terrain.waterLevel + 0.01) + obj.yOffset;
    }

    if (def?.floatsOnWater) {
      return Math.max(groundY, terrain.waterLevel - 0.015) + obj.yOffset;
    }
    return groundY + obj.yOffset;
  }

  private syncPlacedObjects(objects: PlacedObject[], animateNew: boolean): void {
    const nextIds = new Set(objects.map((o) => o.id));

    // Remove deleted objects
    for (const [id, entry] of this.liveObjects) {
      if (!nextIds.has(id)) {
        this.objectsGroup.remove(entry.group);
        this.liveObjects.delete(id);
      }
    }

    // Add or update existing
    for (const obj of objects) {
      let entry = this.liveObjects.get(obj.id);
      if (!entry) {
        const def = getCatalogItem(obj.catalogId);
        if (!def) continue;
        const group = def.build(obj.seed);
        const bounds = new THREE.Box3().setFromObject(group);
        const baseHeight = Number.isFinite(bounds.max.y) ? Math.max(0.25, bounds.max.y) : 1.0;
        group.userData.placedId = obj.id;
        group.traverse((child) => {
          child.userData.placedId = obj.id;
        });
        this.objectsGroup.add(group);
        entry = {
          data: { ...obj },
          group,
          popProgress: animateNew ? 0.01 : 1,
          baseHeight,
        };
        this.liveObjects.set(obj.id, entry);
      } else {
        entry.data = { ...obj };
      }

      const y = this.computeObjectGroundY(obj);
      entry.group.position.set(obj.x, y, obj.z);
      entry.group.rotation.y = obj.rotation;
      if (entry.popProgress >= 1) {
        entry.group.scale.setScalar(obj.scale);
      }
    }
  }

  private realignAllPlacedObjects(dirtyRegion?: DirtyBrushRegion): void {
    const dirtyR = dirtyRegion ? dirtyRegion.radius + 1.8 : 0;
    const dirtyRSq = dirtyR * dirtyR;
    for (const entry of this.liveObjects.values()) {
      if (dirtyRegion) {
        const dx = entry.data.x - dirtyRegion.x;
        const dz = entry.data.z - dirtyRegion.z;
        if (dx * dx + dz * dz > dirtyRSq) continue;
      }
      const y = this.computeObjectGroundY(entry.data);
      entry.group.position.set(entry.data.x, y, entry.data.z);
    }
    this.syncCameraRig(false);
    this.updateSelectionRing();
  }

  private updateSelectionRing(): void {
    const { selectedObjectId, isUiHidden, isCameraView, isCameraSelected, camera } =
      useDioramaStore.getState();
    if (isCameraView || isUiHidden) {
      this.selectionGizmo.visible = false;
      this.scaleGizmo.visible = false;
      return;
    }
    if (isCameraSelected && camera) {
      this.selectionGizmo.visible = true;
      this.selectionGizmo.position.set(camera.x, this.cameraRig.group.position.y + 0.06, camera.z);
      this.selectionGizmo.rotation.y = camera.yaw;
      this.selectionGizmo.scale.setScalar(0.7);
      this.scaleGizmo.visible = false;
      return;
    }
    if (!selectedObjectId) {
      this.selectionGizmo.visible = false;
      this.scaleGizmo.visible = false;
      return;
    }
    const entry = this.liveObjects.get(selectedObjectId);
    if (!entry) {
      this.selectionGizmo.visible = false;
      this.scaleGizmo.visible = false;
      return;
    }
    this.selectionGizmo.visible = true;
    this.selectionGizmo.position.set(
      entry.group.position.x,
      entry.group.position.y + 0.06,
      entry.group.position.z
    );
    this.selectionGizmo.rotation.y = entry.data.rotation;
    const s = Math.max(0.65, entry.data.scale * 0.95);
    this.selectionGizmo.scale.setScalar(s);

    // Position the pull-up scale handle cleanly just above the top of the selected object
    this.scaleGizmo.visible = true;
    const topY = entry.group.position.y + Math.max(0.35, entry.baseHeight * entry.data.scale) + 0.08;
    this.scaleGizmo.position.set(entry.group.position.x, topY, entry.group.position.z);
  }

  private raycastHorizontalPlane(clientX: number, clientY: number, planeY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.dragPlane.set(new THREE.Vector3(0, 1, 0), -planeY);
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.dragPlane, pt) ? pt : null;
  }

  private raycastRotateHandle(clientX: number, clientY: number): boolean {
    if (!this.selectionGizmo.visible) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.intersectObject(this.rotateHandleHitbox, false).length > 0;
  }

  private raycastScaleHandle(clientX: number, clientY: number): boolean {
    if (!this.scaleGizmo.visible) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.intersectObject(this.scaleHandleHitbox, false).length > 0;
  }

  private raycastTerrain(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObject(this.terrainSystem.topMesh, false);
    if (hits.length > 0) {
      return hits[0].point;
    }

    // Fallback onto horizontal plane clamped within diorama square for smooth edge sculpting
    const worldHalf = getWorldHalfForTiles(this.currentTileSize);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.fallbackPlane, pt)) {
      if (Math.abs(pt.x) <= worldHalf + 0.5 && Math.abs(pt.z) <= worldHalf + 0.5) {
        pt.x = Math.max(-worldHalf, Math.min(worldHalf, pt.x));
        pt.z = Math.max(-worldHalf, Math.min(worldHalf, pt.z));
        return pt;
      }
    }
    return null;
  }

  private raycastPlacedObjectDistance(clientX: number, clientY: number): number | null {
    this.setPointerRay(clientX, clientY);
    const hits = this.raycaster.intersectObjects(this.objectsGroup.children, true);
    for (const h of hits) {
      if (h.object.userData.placedId) return h.distance;
    }
    return null;
  }

  private raycastPlacedObject(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.objectsGroup.children, true);
    for (const h of hits) {
      const pid = h.object.userData.placedId as string | undefined;
      if (pid) return pid;
    }
    return null;
  }

  private updateBrushRingAt(pt: THREE.Vector3 | null): void {
    const state = useDioramaStore.getState();
    if (
      state.isCameraView ||
      state.isPlacingCamera ||
      state.isUiHidden ||
      !pt ||
      (state.toolMode !== 'sculpt' && state.toolMode !== 'paint' && state.toolMode !== 'build')
    ) {
      this.brushRing.visible = false;
      return;
    }

    const h = sampleTerrainHeight(state.terrain.heights, pt.x, pt.z);
    this.brushRing.visible = true;
    this.brushRing.position.set(pt.x, Math.max(h, state.terrain.waterLevel) + 0.05, pt.z);

    const mat = this.brushRing.material as THREE.MeshBasicMaterial;
    if (state.toolMode === 'build') {
      this.brushRing.scale.setScalar(0.55);
      mat.color.set('#4A8B5C');
    } else if (state.toolMode === 'sculpt' && state.sculptBrush === 'stream') {
      this.brushRing.scale.setScalar(state.brushSize);
      mat.color.set('#47C5DB');
    } else if (state.toolMode === 'paint') {
      this.brushRing.scale.setScalar(state.brushSize);
      mat.color.set(getPaintLayer(state.paintChannel).swatchHex);
    } else {
      this.brushRing.scale.setScalar(state.brushSize);
      mat.color.set('#FAF7F0');
    }
  }

  /** The world's own ground / bank / bed layers, as global paint channels */
  private streamPaintChannels(biomeId: string): { ground: number; bank: number; bed: number } {
    const biome = getBiome(biomeId);
    const o = biome.paintChannelOffset;
    return {
      ground: o + biome.streamPaint.ground,
      bank: o + biome.streamPaint.bank,
      bed: o + biome.streamPaint.bed,
    };
  }

  private applyStrokeAt(pt: THREE.Vector3): void {
    const state = useDioramaStore.getState();
    let changed = false;
    if (state.toolMode === 'sculpt') {
      changed = applySculptBrush(
        state.terrain,
        pt.x,
        pt.z,
        state.sculptBrush,
        state.brushSize,
        state.brushStrength,
        this.flattenTargetY,
        this.streamPaintChannels(state.biomeId)
      );
    } else if (state.toolMode === 'paint') {
      changed = applyPaintBrush(
        state.terrain,
        pt.x,
        pt.z,
        state.paintChannel,
        state.brushSize,
        state.brushStrength
      );
    }
    if (changed) {
      const dirty: DirtyBrushRegion = { x: pt.x, z: pt.z, radius: state.brushSize };
      this.terrainSystem.syncFromTerrainData(state.terrain, dirty);
      this.waterSystem.syncFromTerrainData(state.terrain, dirty);
      this.realignAllPlacedObjects(dirty);
      state.markTerrainChanged();
      this.lastTerrainRevision = useDioramaStore.getState().terrainRevision;
    }
  }

  private dismissToolDrawerIfOpen(): void {
    const state = useDioramaStore.getState();
    if (state.isToolDrawerOpen) {
      state.setToolDrawerOpen(false);
    }
  }

  private handleSingleDown = (clientX: number, clientY: number): 'orbit' | 'tool' => {
    const state = useDioramaStore.getState();

    // Looking through the camera: drags look around (GestureController routes them)
    if (state.isCameraView) {
      this.brushRing.visible = false;
      this.lookRecordedHistory = false;
      return 'orbit';
    }

    // In full-screen view, dragging always orbits the diorama and never activates editing tools
    // While placing the camera, a tap drops it on release and a drag still turns the map
    if (state.isUiHidden || state.isPlacingCamera) {
      return 'orbit';
    }

    // The selected camera: spin it with the knob or drag it somewhere new
    if (
      state.isCameraSelected &&
      state.camera &&
      (state.toolMode === 'view' || state.toolMode === 'light' || state.toolMode === 'build')
    ) {
      const cam = state.camera;
      if (this.raycastRotateHandle(clientX, clientY)) {
        const planeY = this.cameraRig.group.position.y;
        const pt = this.raycastHorizontalPlane(clientX, clientY, planeY);
        if (pt) {
          this.dismissToolDrawerIfOpen();
          this.rotatingObjectId = CAMERA_DRAG_ID;
          this.rotatePlaneY = planeY;
          this.rotateStartObjAngle = cam.yaw;
          this.rotateStartPointerAngle = Math.atan2(pt.x - cam.x, pt.z - cam.z);
          this.rotateRecordedHistory = false;
          return 'tool';
        }
      }
      if (this.raycastCameraRig(clientX, clientY) !== null) {
        const pt = this.raycastTerrain(clientX, clientY);
        if (pt) {
          this.dismissToolDrawerIfOpen();
          this.draggingObjectId = CAMERA_DRAG_ID;
          this.dragOffset.set(cam.x - pt.x, 0, cam.z - pt.z);
          this.dragStartClient.set(clientX, clientY);
          this.dragMovedBeyondThreshold = false;
          this.dragRecordedHistory = false;
          return 'tool';
        }
      }
    }

    // Sculpt / Paint modes
    if (state.toolMode === 'sculpt' || state.toolMode === 'paint') {
      const pt = this.raycastTerrain(clientX, clientY);
      if (!pt) return 'orbit';
      this.dismissToolDrawerIfOpen();
      state.pushHistorySnapshot();
      this.isSculptingOrPainting = true;
      this.flattenTargetY = sampleTerrainHeight(state.terrain.heights, pt.x, pt.z);
      this.updateBrushRingAt(pt);
      this.applyStrokeAt(pt);
      return 'tool';
    }

    // Only manipulate an object that is ALREADY selected (prevents accidental moves when rotating the map)
    if (
      state.selectedObjectId &&
      (state.toolMode === 'view' || state.toolMode === 'light' || state.toolMode === 'build')
    ) {
      const existing = state.placedObjects.find((o) => o.id === state.selectedObjectId);
      const entry = this.liveObjects.get(state.selectedObjectId);

      // 1. Check the green pull-up 3D scale handle first for effortless 1-finger resizing
      if (existing && entry && this.raycastScaleHandle(clientX, clientY)) {
        this.dismissToolDrawerIfOpen();
        this.scalingObjectId = existing.id;
        this.scaleStartClientY = clientY;
        this.scaleStartValue = existing.scale;
        this.scaleRecordedHistory = false;
        return 'tool';
      }

      // 2. Check the golden 3D rotate handle knob for effortless 1-finger turning
      if (existing && entry && this.raycastRotateHandle(clientX, clientY)) {
        const planeY = entry.group.position.y;
        const pt = this.raycastHorizontalPlane(clientX, clientY, planeY);
        if (pt) {
          this.dismissToolDrawerIfOpen();
          this.rotatingObjectId = existing.id;
          this.rotatePlaneY = planeY;
          this.rotateStartObjAngle = existing.rotation;
          this.rotateStartPointerAngle = Math.atan2(pt.x - existing.x, pt.z - existing.z);
          this.rotateRecordedHistory = false;
          return 'tool';
        }
      }

      // 2. Otherwise check dragging directly on the selected object to move it
      const hitObjectId = this.raycastPlacedObject(clientX, clientY);
      if (hitObjectId && hitObjectId === state.selectedObjectId) {
        const pt = this.raycastTerrain(clientX, clientY);
        if (existing && pt) {
          this.dismissToolDrawerIfOpen();
          this.draggingObjectId = hitObjectId;
          this.dragOffset.set(existing.x - pt.x, 0, existing.z - pt.z);
          this.dragStartClient.set(clientX, clientY);
          this.dragMovedBeyondThreshold = false;
          this.dragRecordedHistory = false;
          return 'tool';
        }
      }
    }

    // Unselected items, empty ground, or sky in View/Light/Build -> 1-finger drag orbits the map
    if (state.toolMode === 'build') {
      this.brushRing.visible = false;
    }
    return 'orbit';
  };

  private handleSingleMove = (clientX: number, clientY: number): void => {
    const state = useDioramaStore.getState();

    if (this.isSculptingOrPainting) {
      const pt = this.raycastTerrain(clientX, clientY);
      this.updateBrushRingAt(pt);
      if (pt) this.applyStrokeAt(pt);
      return;
    }

    if (this.scalingObjectId) {
      const existing = state.placedObjects.find((o) => o.id === this.scalingObjectId);
      if (!existing) return;
      const dy = this.scaleStartClientY - clientY; // Dragging upward increases size
      if (!this.scaleRecordedHistory && Math.abs(dy) >= 2) {
        state.pushHistorySnapshot();
        this.scaleRecordedHistory = true;
      }
      const nextScale = Math.max(
        MIN_OBJECT_SCALE,
        Math.min(MAX_OBJECT_SCALE, this.scaleStartValue * Math.exp(dy * 0.006))
      );
      state.updatePlacedObject(this.scalingObjectId, { scale: nextScale }, false);
      return;
    }

    if (this.rotatingObjectId === CAMERA_DRAG_ID) {
      const cam = state.camera;
      const pt = this.raycastHorizontalPlane(clientX, clientY, this.rotatePlaneY);
      if (!cam || !pt) return;
      if (!this.rotateRecordedHistory) {
        state.pushHistorySnapshot();
        this.rotateRecordedHistory = true;
      }
      const delta = Math.atan2(pt.x - cam.x, pt.z - cam.z) - this.rotateStartPointerAngle;
      state.updateCamera({ yaw: this.rotateStartObjAngle + delta }, false);
      return;
    }

    if (this.scalingObjectId) {
      this.scalingObjectId = null;
      this.scaleRecordedHistory = false;
      return;
    }

    if (this.rotatingObjectId) {
      const existing = state.placedObjects.find((o) => o.id === this.rotatingObjectId);
      const pt = this.raycastHorizontalPlane(clientX, clientY, this.rotatePlaneY);
      if (!existing || !pt) return;
      if (!this.rotateRecordedHistory) {
        state.pushHistorySnapshot();
        this.rotateRecordedHistory = true;
      }
      const curPointerAngle = Math.atan2(pt.x - existing.x, pt.z - existing.z);
      const delta = curPointerAngle - this.rotateStartPointerAngle;
      state.updatePlacedObject(this.rotatingObjectId, { rotation: this.rotateStartObjAngle + delta }, false);
      return;
    }

    if (this.draggingObjectId) {
      if (!this.dragMovedBeyondThreshold) {
        const moved = Math.hypot(
          clientX - this.dragStartClient.x,
          clientY - this.dragStartClient.y
        );
        if (moved < 6) return;
        this.dragMovedBeyondThreshold = true;
      }
      const pt = this.raycastTerrain(clientX, clientY);
      if (!pt) return;
      if (!this.dragRecordedHistory) {
        state.pushHistorySnapshot();
        this.dragRecordedHistory = true;
      }
      const edge = getWorldHalfForTiles(state.terrain.tileSize) - 0.35;
      const nx = Math.max(-edge, Math.min(edge, pt.x + this.dragOffset.x));
      const nz = Math.max(-edge, Math.min(edge, pt.z + this.dragOffset.z));
      if (this.draggingObjectId === CAMERA_DRAG_ID) {
        state.updateCamera({ x: nx, z: nz }, false);
        return;
      }
      state.updatePlacedObject(this.draggingObjectId, { x: nx, z: nz }, false);
      return;
    }

    if (state.toolMode === 'build') {
      const pt = this.raycastTerrain(clientX, clientY);
      this.updateBrushRingAt(pt);
    }
  };

  private handleSingleUp = (clientX: number, clientY: number, wasClick: boolean): void => {
    const state = useDioramaStore.getState();

    if (state.isCameraView) {
      this.lookRecordedHistory = false;
      return;
    }

    if (state.isUiHidden) {
      if (wasClick) {
        state.setUiHidden(false);
      }
      return;
    }

    if (state.isPlacingCamera) {
      if (!wasClick) return;
      const pt = this.raycastTerrain(clientX, clientY);
      if (pt) {
        const edgeLimit = getCameraEdgeLimit(state.terrain.tileSize);
        const x = Math.max(-edgeLimit, Math.min(edgeLimit, pt.x));
        const z = Math.max(-edgeLimit, Math.min(edgeLimit, pt.z));
        // Face the same way Georgia was looking, so she sees what she expected
        state.placeCamera(x, z, this.orbitFacingYaw());
      }
      return;
    }

    if (this.isSculptingOrPainting) {
      this.isSculptingOrPainting = false;
      return;
    }

    if (this.scalingObjectId) {
      this.scalingObjectId = null;
      this.scaleRecordedHistory = false;
      return;
    }

    if (this.rotatingObjectId) {
      this.rotatingObjectId = null;
      this.rotateRecordedHistory = false;
      return;
    }

    if (this.draggingObjectId) {
      this.draggingObjectId = null;
      this.dragMovedBeyondThreshold = false;
      this.dragRecordedHistory = false;
      return;
    }

    if (wasClick && state.camera && state.toolMode !== 'sculpt' && state.toolMode !== 'paint') {
      // Tapping the camera selects it, unless a placed item is clearly in front of it
      const rigDist = this.raycastCameraRig(clientX, clientY);
      if (rigDist !== null) {
        const objDist = this.raycastPlacedObjectDistance(clientX, clientY);
        if (objDist === null || rigDist <= objDist + 0.2) {
          this.dismissToolDrawerIfOpen();
          state.setCameraSelected(true);
          return;
        }
      }
    }

    if (wasClick) {
      if (state.toolMode === 'build') {
        const hitObj = this.raycastPlacedObject(clientX, clientY);
        if (hitObj) {
          this.dismissToolDrawerIfOpen();
          state.setSelectedObjectId(hitObj);
          return;
        }
        const pt = this.raycastTerrain(clientX, clientY);
        if (pt) {
          const def = getCatalogItem(state.activeCatalogId);
          if (def) {
            this.dismissToolDrawerIfOpen();
            const edge = getWorldHalfForTiles(state.terrain.tileSize) - 0.35;
            const clampedX = Math.max(-edge, Math.min(edge, pt.x));
            const clampedZ = Math.max(-edge, Math.min(edge, pt.z));
            state.addPlacedObject({
              catalogId: def.id,
              x: clampedX,
              z: clampedZ,
              yOffset: def.bridgesWater ? 0.12 : 0,
              rotation: Math.random() * Math.PI * 2,
              scale: def.defaultScale * (0.94 + Math.random() * 0.14),
              seed: Math.floor(Math.random() * 10000),
            });
          }
        }
      } else if (state.toolMode === 'view' || state.toolMode === 'light') {
        if (state.toolMode === 'light') {
          this.dismissToolDrawerIfOpen();
        }
        const hitObj = this.raycastPlacedObject(clientX, clientY);
        state.setSelectedObjectId(hitObj);
        if (!hitObj) state.setCameraSelected(false);
      }
    }
  };

  private handleHoverMove = (clientX: number, clientY: number): void => {
    const state = useDioramaStore.getState();
    if (state.isCameraView || state.isPlacingCamera || state.isUiHidden) {
      this.brushRing.visible = false;
      return;
    }
    if (state.toolMode === 'sculpt' || state.toolMode === 'paint' || state.toolMode === 'build') {
      const pt = this.raycastTerrain(clientX, clientY);
      this.updateBrushRingAt(pt);
    }
  };

  private handleCancelTool = (): void => {
    this.isSculptingOrPainting = false;
    this.draggingObjectId = null;
    this.dragMovedBeyondThreshold = false;
    this.dragRecordedHistory = false;
    this.rotatingObjectId = null;
    this.rotateRecordedHistory = false;
    this.scalingObjectId = null;
    this.scaleRecordedHistory = false;
  };

  private canTwoFingerRotateObject = (): boolean => {
    const state = useDioramaStore.getState();
    if (state.isUiHidden || state.isCameraView) return false;
    return Boolean(
      (state.selectedObjectId || (state.isCameraSelected && state.camera)) &&
        (state.toolMode === 'view' || state.toolMode === 'light' || state.toolMode === 'build')
    );
  };

  private handleTwoFingerRotateStart = (): void => {
    const state = useDioramaStore.getState();
    if (!state.selectedObjectId && !state.isCameraSelected) return;
    state.pushHistorySnapshot();
  };

  private handleTwoFingerRotateDelta = (deltaRadians: number): void => {
    const state = useDioramaStore.getState();
    if (state.isCameraSelected && state.camera) {
      state.updateCamera({ yaw: state.camera.yaw + deltaRadians }, false);
      return;
    }
    if (!state.selectedObjectId) return;
    const existing = state.placedObjects.find((o) => o.id === state.selectedObjectId);
    if (!existing) return;
    state.updatePlacedObject(
      existing.id,
      { rotation: existing.rotation + deltaRadians },
      false
    );
  };

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsedTime += dt;

      const state = useDioramaStore.getState();
      this.gestures.update(dt);

      const focusCenter =
        state.isCameraView && state.camera
          ? { x: state.camera.x, z: state.camera.z }
          : this.gestures.getLookTarget(this.shadowFocus);
      const atmos = this.atmosphereSystem.applyLighting(state.lighting, this.elapsedTime, focusCenter);
      this.terrainSystem.update(this.elapsedTime, state.lighting.breeze);
      this.waterSystem.update(this.elapsedTime, atmos.sunDirection, atmos.sunColor, atmos.nightFactor);

      // Animate placed items & pop-in bounce
      for (const entry of this.liveObjects.values()) {
        if (entry.popProgress < 1) {
          entry.popProgress = Math.min(1, entry.popProgress + dt * 4.2);
          // Joyful overshoot bounce curve
          const p = entry.popProgress;
          const bounce = 1 + Math.sin(p * Math.PI) * 0.18 * (1 - p);
          entry.group.scale.setScalar(entry.data.scale * Math.min(1.15, p * bounce + (1 - p) * 0.2));
          if (entry.popProgress >= 1) {
            entry.group.scale.setScalar(entry.data.scale);
          }
        }
        const def = getCatalogItem(entry.data.catalogId);
        def?.animate?.(
          entry.group,
          this.elapsedTime,
          entry.data.seed,
          atmos.nightFactor,
          state.lighting.breeze
        );
      }

      if (this.selectionGizmo.visible) {
        const pulse = 1 + Math.sin(this.elapsedTime * 4.0) * 0.045;
        this.selectionRing.scale.setScalar(pulse);
      }
      if (this.scaleGizmo.visible) {
        this.scaleHandleVisual.position.y = this.scalingObjectId
          ? 0
          : Math.sin(this.elapsedTime * 3.4) * 0.025;
      }

      this.cameraRig.update(dt);
      this.renderer.render(this.scene, this.resolveRenderCamera(dt));
    };
    tick();
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.unsubscribeStore();
    this.resizeObserver.disconnect();
    this.gestures.dispose();
    this.terrainSystem.dispose();
    this.waterSystem.dispose();
    this.atmosphereSystem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
