import * as THREE from 'three';
import { getWorldHalfForTiles, sanitizeTileSize, type WorldTileSize } from '../store/types';

export interface GestureCallbacks {
  onSingleDown: (clientX: number, clientY: number, button: number) => 'orbit' | 'tool';
  onSingleMove: (clientX: number, clientY: number) => void;
  onSingleUp: (clientX: number, clientY: number, wasClick: boolean) => void;
  onHoverMove: (clientX: number, clientY: number) => void;
  onCancelTool: () => void;
  canTwoFingerRotateObject?: () => boolean;
  onTwoFingerObjectRotateStart?: () => void;
  onTwoFingerObjectRotateDelta?: (deltaRadians: number) => void;
  onTwoFingerObjectRotateEnd?: () => void;
  /** While true, drags look around and pinches zoom the placed camera instead of orbiting */
  isLookMode?: () => boolean;
  onLook?: (dx: number, dy: number) => void;
  onLookZoom?: (factor: number) => void;
}

interface PointerPos {
  x: number;
  y: number;
}

/**
 * Multi-touch iPad & desktop camera/tool gesture arbiter.
 * - 2-finger pinch/twist/drag ALWAYS zooms, orbits, and pans the camera smoothly.
 * - 1-finger delegates to the active tool (sculpt, paint, drop, drag object) or orbits in View mode.
 * - Desktop right-click drag and scroll wheel always orbit/zoom.
 */
export class GestureController {
  private domElement: HTMLElement;
  private camera: THREE.PerspectiveCamera;
  private callbacks: GestureCallbacks;
  private tileSize: WorldTileSize = 1;
  private defaultRadius = 18.8;
  private minRadius = 8.0;
  private maxRadius = 24.5;
  private panLimit = 3.5;

  // Spherical camera target & damped live state
  private targetTheta = Math.PI * 0.25;
  private targetPhi = 0.94;
  private targetRadius = 18.8;
  private targetLook = new THREE.Vector3(0, 0.25, 0);

  private curTheta = Math.PI * 0.25;
  private curPhi = 0.94;
  private curRadius = 18.8;
  private curLook = new THREE.Vector3(0, 0.25, 0);

  private static readonly ORBIT_DEADZONE_PX = 6;

  private pointers = new Map<number, PointerPos>();
  private activeSingleId: number | null = null;
  private singleMode: 'orbit' | 'tool' | null = null;
  private orbitEngaged = false;
  private downPos: PointerPos = { x: 0, y: 0 };
  private maxDragDist = 0;

  private lastTwoCenter: PointerPos | null = null;
  private lastTwoDist = 0;
  private lastTwoAngle = 0;
  private twoStartCenter: PointerPos = { x: 0, y: 0 };
  private twoStartDist = 0;
  private twoAccumAngle = 0;
  private twoFingerMode: 'undecided' | 'camera' | 'object_rotate' = 'camera';

  constructor(
    domElement: HTMLElement,
    camera: THREE.PerspectiveCamera,
    callbacks: GestureCallbacks
  ) {
    this.domElement = domElement;
    this.camera = camera;
    this.callbacks = callbacks;

    this.updateCameraTransform(1);
    this.bindEvents();
  }

  public setTileSize(tileSize: WorldTileSize): void {
    const clean = sanitizeTileSize(tileSize);
    this.tileSize = clean;
    this.defaultRadius = clean === 1 ? 18.8 : clean === 2 ? 31.0 : 44.0;
    this.minRadius = clean === 1 ? 8.0 : 7.5;
    this.maxRadius = clean === 1 ? 24.5 : clean === 2 ? 46.0 : 68.0;
    this.panLimit = getWorldHalfForTiles(clean) - 2.5;
    this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius));
    this.targetLook.x = Math.max(-this.panLimit, Math.min(this.panLimit, this.targetLook.x));
    this.targetLook.z = Math.max(-this.panLimit, Math.min(this.panLimit, this.targetLook.z));
  }

  public getLookTarget(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.curLook);
  }

  public resetView(): void {
    this.targetTheta = Math.PI * 0.25;
    this.targetPhi = this.tileSize === 1 ? 0.94 : 0.98;
    this.targetRadius = this.defaultRadius;
    this.targetLook.set(0, 0.25, 0);
  }

  public snapToShowcaseAngle(): void {
    this.resetView();
    this.curTheta = this.targetTheta;
    this.curPhi = this.targetPhi;
    this.curRadius = this.targetRadius;
    this.curLook.copy(this.targetLook);
    this.updateCameraTransform(1);
  }

  public update(dt: number): void {
    const damp = 1 - Math.exp(-Math.min(0.1, dt) * 12);
    this.curTheta += (this.targetTheta - this.curTheta) * damp;
    this.curPhi += (this.targetPhi - this.curPhi) * damp;
    this.curRadius += (this.targetRadius - this.curRadius) * damp;
    this.curLook.lerp(this.targetLook, damp);
    this.updateCameraTransform(1);
  }

  private updateCameraTransform(_factor: number): void {
    const sinPhi = Math.sin(this.curPhi);
    const x = this.curLook.x + this.curRadius * sinPhi * Math.sin(this.curTheta);
    const y = this.curLook.y + this.curRadius * Math.cos(this.curPhi);
    const z = this.curLook.z + this.curRadius * sinPhi * Math.cos(this.curTheta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.curLook);
  }

  private orbitBy(dx: number, dy: number): void {
    this.targetTheta -= dx * 0.0068;
    this.targetPhi = Math.max(0.28, Math.min(1.36, this.targetPhi - dy * 0.0062));
  }

  private zoomBy(factor: number): void {
    this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius * factor));
  }

  private panBy(dx: number, dy: number): void {
    const scale = this.targetRadius * 0.0012;
    const right = new THREE.Vector3(Math.cos(this.curTheta), 0, -Math.sin(this.curTheta));
    const forward = new THREE.Vector3(-Math.sin(this.curTheta), 0, -Math.cos(this.curTheta));
    this.targetLook.addScaledVector(right, -dx * scale);
    this.targetLook.addScaledVector(forward, dy * scale);
    this.targetLook.x = Math.max(-this.panLimit, Math.min(this.panLimit, this.targetLook.x));
    this.targetLook.z = Math.max(-this.panLimit, Math.min(this.panLimit, this.targetLook.z));
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button === 2) {
      e.preventDefault();
    }
    this.domElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size >= 2) {
      // Entering multi-touch camera gesture — immediately cancel any active 1-finger tool stroke
      if (this.singleMode === 'tool') {
        this.callbacks.onCancelTool();
      }
      this.activeSingleId = null;
      this.singleMode = null;
      this.orbitEngaged = false;
      this.initTwoFingerState();
      return;
    }

    this.activeSingleId = e.pointerId;
    this.orbitEngaged = false;
    this.downPos = { x: e.clientX, y: e.clientY };
    this.maxDragDist = 0;

    if (e.button === 1 || e.button === 2) {
      this.singleMode = 'orbit';
    } else {
      this.singleMode = this.callbacks.onSingleDown(e.clientX, e.clientY, e.button);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) {
      this.callbacks.onHoverMove(e.clientX, e.clientY);
      return;
    }

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size >= 2) {
      this.handleTwoFingerMove();
      return;
    }

    if (e.pointerId === this.activeSingleId) {
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      if (dist > this.maxDragDist) this.maxDragDist = dist;

      if (this.singleMode === 'orbit') {
        if (!this.orbitEngaged) {
          if (dist < GestureController.ORBIT_DEADZONE_PX) return;
          this.orbitEngaged = true;
        }
        if (this.callbacks.isLookMode?.()) {
          this.callbacks.onLook?.(dx, dy);
        } else {
          this.orbitBy(dx, dy);
        }
      } else if (this.singleMode === 'tool') {
        this.callbacks.onSingleMove(e.clientX, e.clientY);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.domElement.hasPointerCapture(e.pointerId)) {
      this.domElement.releasePointerCapture(e.pointerId);
    }

    if (this.pointers.size < 2) {
      if (this.twoFingerMode === 'object_rotate') {
        this.callbacks.onTwoFingerObjectRotateEnd?.();
      }
      this.lastTwoCenter = null;
      this.twoFingerMode = 'camera';
    }

    if (e.pointerId === this.activeSingleId) {
      const wasClick = this.maxDragDist < 10;
      this.callbacks.onSingleUp(e.clientX, e.clientY, wasClick);
      this.activeSingleId = null;
      this.singleMode = null;
      this.orbitEngaged = false;
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.07 : 0.935;
    if (this.callbacks.isLookMode?.()) {
      this.callbacks.onLookZoom?.(factor);
      return;
    }
    this.zoomBy(factor);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private initTwoFingerState(): void {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    const center = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
    const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);

    this.lastTwoCenter = center;
    this.lastTwoDist = dist;
    this.lastTwoAngle = angle;

    this.twoStartCenter = center;
    this.twoStartDist = dist;
    this.twoAccumAngle = 0;
    this.twoFingerMode = this.callbacks.canTwoFingerRotateObject?.() ? 'undecided' : 'camera';
  }

  private handleTwoFingerMove(): void {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    const center = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
    const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);

    if (this.lastTwoCenter) {
      const dcx = center.x - this.lastTwoCenter.x;
      const dcy = center.y - this.lastTwoCenter.y;

      let dAngle = angle - this.lastTwoAngle;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      this.twoAccumAngle += dAngle;

      if (this.twoFingerMode === 'undecided') {
        const pinchRatioChange =
          Math.abs(dist - this.twoStartDist) / Math.max(40, this.twoStartDist);
        const centerShift = Math.hypot(
          center.x - this.twoStartCenter.x,
          center.y - this.twoStartCenter.y
        );

        if (Math.abs(this.twoAccumAngle) >= 0.085) {
          // Clear 2-finger twist while an object is selected -> rotate the object!
          this.twoFingerMode = 'object_rotate';
          this.callbacks.onTwoFingerObjectRotateStart?.();
          this.callbacks.onTwoFingerObjectRotateDelta?.(-this.twoAccumAngle);
        } else if (pinchRatioChange >= 0.13 || centerShift >= 26) {
          // Clear pinch-zoom or pan/tilt -> control camera as usual
          this.twoFingerMode = 'camera';
        }
      } else if (this.twoFingerMode === 'object_rotate') {
        // Clockwise twist on screen (dAngle > 0) turns Three.js Y rotation clockwise (-dAngle)
        this.callbacks.onTwoFingerObjectRotateDelta?.(-dAngle);
      }

      if (this.twoFingerMode === 'camera' && this.callbacks.isLookMode?.()) {
        // Looking through the placed camera: pinch zooms the lens, nothing else
        this.callbacks.onLookZoom?.(this.lastTwoDist / dist);
      } else if (this.twoFingerMode === 'camera') {
        // Vertical 2-finger drag tilts pitch, horizontal pans gently, pinch zooms, twist rotates!
        this.orbitBy(0, dcy * 0.85);
        this.panBy(dcx * 0.7, 0);

        const pinchRatio = this.lastTwoDist / dist;
        this.zoomBy(pinchRatio);

        this.targetTheta += dAngle * 1.15;
      }
    }

    this.lastTwoCenter = center;
    this.lastTwoDist = dist;
    this.lastTwoAngle = angle;
  }

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
  }
}
