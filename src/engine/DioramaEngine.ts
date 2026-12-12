import * as THREE from 'three';
import { getBiome } from '../biomes/biomeRegistry';
import { getCatalogItem } from '../catalog/catalogRegistry';
import { useDioramaStore } from '../store/useDioramaStore';
import { DIORAMA_HALF, type PlacedObject } from '../store/types';
import { AtmosphereSystem } from './AtmosphereSystem';
import { GestureController } from './GestureController';
import { TerrainSystem } from './TerrainSystem';
import { WaterSystem } from './WaterSystem';
import { applyPaintBrush, applySculptBrush, sampleTerrainHeight } from './terrainMath';

interface LiveObjectEntry {
  data: PlacedObject;
  group: THREE.Group;
  popProgress: number; // 0..1 squash-and-stretch pop-in animation
}

export class DioramaEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private terrainSystem: TerrainSystem;
  private waterSystem: WaterSystem;
  private atmosphereSystem: AtmosphereSystem;
  private gestures: GestureController;

  private objectsGroup = new THREE.Group();
  private liveObjects = new Map<string, LiveObjectEntry>();

  private brushRing: THREE.Mesh;
  private selectionRing: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private fallbackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Active tool drag state
  private isSculptingOrPainting = false;
  private flattenTargetY = 0.25;
  private draggingObjectId: string | null = null;
  private dragOffset = new THREE.Vector3();
  private dragStartClient = new THREE.Vector2();
  private dragMovedBeyondThreshold = false;
  private dragRecordedHistory = false;

  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private lastTerrainRevision = -1;
  private currentBiomeId: string;
  private unsubscribeStore: () => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    const state = useDioramaStore.getState();
    this.currentBiomeId = state.biomeId;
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
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.2, 160);

    // 3. Core 3D Systems
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.terrainSystem = new TerrainSystem(biome, maxAniso);
    this.waterSystem = new WaterSystem(biome);
    this.atmosphereSystem = new AtmosphereSystem(biome);

    this.scene.add(this.atmosphereSystem.group);
    this.scene.add(this.terrainSystem.group);
    this.scene.add(this.waterSystem.group);
    this.scene.add(this.objectsGroup);

    // 4. Tactile Brush Ring & Selection Halo
    this.brushRing = this.createRingIndicator('#FAF7F0', 1.0);
    this.brushRing.visible = false;
    this.scene.add(this.brushRing);

    this.selectionRing = this.createRingIndicator('#E89B3C', 0.72);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // 5. Multi-touch iPad & Desktop Gesture Controller
    this.gestures = new GestureController(this.renderer.domElement, this.camera, {
      onSingleDown: this.handleSingleDown,
      onSingleMove: this.handleSingleMove,
      onSingleUp: this.handleSingleUp,
      onHoverMove: this.handleHoverMove,
      onCancelTool: this.handleCancelTool,
    });

    // 6. Sync initial diorama state
    this.syncTerrainIfNeeded(true);
    this.syncPlacedObjects(state.placedObjects, false);
    this.updateSelectionRing();

    // 7. Subscribe to Zustand store updates
    this.unsubscribeStore = useDioramaStore.subscribe((next) => {
      if (next.biomeId !== this.currentBiomeId) {
        this.currentBiomeId = next.biomeId;
        const nextBiome = getBiome(next.biomeId);
        this.terrainSystem.setBiome(nextBiome);
        this.waterSystem.setBiome(nextBiome);
        this.atmosphereSystem.setBiome(nextBiome);
      }
      this.syncTerrainIfNeeded(false);
      this.syncPlacedObjects(next.placedObjects, true);
      this.updateSelectionRing();
      if (next.toolMode !== 'sculpt' && next.toolMode !== 'paint' && next.toolMode !== 'build') {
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

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public resetCamera(): void {
    this.gestures.resetView();
  }

  /** Captures a clean PNG postcard or compact JPEG thumbnail without tool gizmos */
  public captureImage(format: 'png' | 'jpeg' = 'png', maxWidth = 1280): string {
    const prevBrush = this.brushRing.visible;
    const prevSel = this.selectionRing.visible;
    this.brushRing.visible = false;
    this.selectionRing.visible = false;

    this.renderer.render(this.scene, this.camera);

    this.brushRing.visible = prevBrush;
    this.selectionRing.visible = prevSel;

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

    if (def?.floatsOnWater) {
      return Math.max(groundY, terrain.waterLevel - 0.015) + obj.yOffset;
    }
    if (def?.bridgesWater) {
      const bankSpan = 1.25 * obj.scale;
      const cosR = Math.cos(obj.rotation);
      const sinR = Math.sin(obj.rotation);
      const hA = sampleTerrainHeight(terrain.heights, obj.x - cosR * bankSpan, obj.z + sinR * bankSpan);
      const hB = sampleTerrainHeight(terrain.heights, obj.x + cosR * bankSpan, obj.z - sinR * bankSpan);
      const bankY = Math.max(terrain.waterLevel + 0.14, (hA + hB) * 0.5);
      return bankY + obj.yOffset * 0.35;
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
        group.userData.placedId = obj.id;
        group.traverse((child) => {
          child.userData.placedId = obj.id;
        });
        this.objectsGroup.add(group);
        entry = {
          data: { ...obj },
          group,
          popProgress: animateNew ? 0.01 : 1,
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

  private realignAllPlacedObjects(): void {
    for (const entry of this.liveObjects.values()) {
      const y = this.computeObjectGroundY(entry.data);
      entry.group.position.set(entry.data.x, y, entry.data.z);
    }
    this.updateSelectionRing();
  }

  private updateSelectionRing(): void {
    const { selectedObjectId } = useDioramaStore.getState();
    if (!selectedObjectId) {
      this.selectionRing.visible = false;
      return;
    }
    const entry = this.liveObjects.get(selectedObjectId);
    if (!entry) {
      this.selectionRing.visible = false;
      return;
    }
    this.selectionRing.visible = true;
    this.selectionRing.position.set(
      entry.group.position.x,
      entry.group.position.y + 0.06,
      entry.group.position.z
    );
    const s = Math.max(0.55, entry.data.scale * 0.95);
    this.selectionRing.scale.setScalar(s);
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
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.fallbackPlane, pt)) {
      if (Math.abs(pt.x) <= DIORAMA_HALF + 0.5 && Math.abs(pt.z) <= DIORAMA_HALF + 0.5) {
        pt.x = Math.max(-DIORAMA_HALF, Math.min(DIORAMA_HALF, pt.x));
        pt.z = Math.max(-DIORAMA_HALF, Math.min(DIORAMA_HALF, pt.z));
        return pt;
      }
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
    if (!pt || (state.toolMode !== 'sculpt' && state.toolMode !== 'paint' && state.toolMode !== 'build')) {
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
      const biome = getBiome(state.biomeId);
      this.brushRing.scale.setScalar(state.brushSize);
      mat.color.set(biome.paintLayers[state.paintChannel].swatchHex);
    } else {
      this.brushRing.scale.setScalar(state.brushSize);
      mat.color.set('#FAF7F0');
    }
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
        this.flattenTargetY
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
      this.terrainSystem.syncFromTerrainData(state.terrain);
      this.waterSystem.syncFromTerrainData(state.terrain);
      this.realignAllPlacedObjects();
      state.markTerrainChanged();
      this.lastTerrainRevision = useDioramaStore.getState().terrainRevision;
    }
  }

  private handleSingleDown = (clientX: number, clientY: number): 'orbit' | 'tool' => {
    const state = useDioramaStore.getState();

    // Sculpt / Paint modes
    if (state.toolMode === 'sculpt' || state.toolMode === 'paint') {
      const pt = this.raycastTerrain(clientX, clientY);
      if (!pt) return 'orbit';
      state.pushHistorySnapshot();
      this.isSculptingOrPainting = true;
      this.flattenTargetY = sampleTerrainHeight(state.terrain.heights, pt.x, pt.z);
      this.updateBrushRingAt(pt);
      this.applyStrokeAt(pt);
      return 'tool';
    }

    // Only drag an object that is ALREADY selected (prevents accidental moves when rotating the map)
    if (
      state.selectedObjectId &&
      (state.toolMode === 'view' || state.toolMode === 'light' || state.toolMode === 'build')
    ) {
      const hitObjectId = this.raycastPlacedObject(clientX, clientY);
      if (hitObjectId && hitObjectId === state.selectedObjectId) {
        const pt = this.raycastTerrain(clientX, clientY);
        const existing = state.placedObjects.find((o) => o.id === hitObjectId);
        if (existing && pt) {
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
      const nx = Math.max(-DIORAMA_HALF + 0.35, Math.min(DIORAMA_HALF - 0.35, pt.x + this.dragOffset.x));
      const nz = Math.max(-DIORAMA_HALF + 0.35, Math.min(DIORAMA_HALF - 0.35, pt.z + this.dragOffset.z));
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

    if (this.isSculptingOrPainting) {
      this.isSculptingOrPainting = false;
      return;
    }

    if (this.draggingObjectId) {
      this.draggingObjectId = null;
      this.dragMovedBeyondThreshold = false;
      this.dragRecordedHistory = false;
      return;
    }

    if (wasClick) {
      if (state.toolMode === 'build') {
        const hitObj = this.raycastPlacedObject(clientX, clientY);
        if (hitObj) {
          state.setSelectedObjectId(hitObj);
          return;
        }
        const pt = this.raycastTerrain(clientX, clientY);
        if (pt) {
          const def = getCatalogItem(state.activeCatalogId);
          if (def) {
            const clampedX = Math.max(-DIORAMA_HALF + 0.35, Math.min(DIORAMA_HALF - 0.35, pt.x));
            const clampedZ = Math.max(-DIORAMA_HALF + 0.35, Math.min(DIORAMA_HALF - 0.35, pt.z));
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
        const hitObj = this.raycastPlacedObject(clientX, clientY);
        state.setSelectedObjectId(hitObj);
      }
    }
  };

  private handleHoverMove = (clientX: number, clientY: number): void => {
    const state = useDioramaStore.getState();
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
  };

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsedTime += dt;

      const state = useDioramaStore.getState();
      this.gestures.update(dt);

      const atmos = this.atmosphereSystem.applyLighting(state.lighting, this.elapsedTime);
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

      if (this.selectionRing.visible) {
        const pulse = 1 + Math.sin(this.elapsedTime * 4.0) * 0.05;
        const selEntry = state.selectedObjectId ? this.liveObjects.get(state.selectedObjectId) : null;
        if (selEntry) {
          this.selectionRing.scale.setScalar(Math.max(0.55, selEntry.data.scale * 0.95) * pulse);
        }
      }

      this.renderer.render(this.scene, this.camera);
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
