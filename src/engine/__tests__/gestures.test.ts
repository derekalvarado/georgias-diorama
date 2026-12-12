import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GestureController } from '../GestureController';

type Listener = (e: unknown) => void;

function createMockElement() {
  const listeners = new Map<string, Set<Listener>>();
  const captured = new Set<number>();

  return {
    addEventListener(type: string, fn: Listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Listener) {
      listeners.get(type)?.delete(fn);
    },
    setPointerCapture(id: number) {
      captured.add(id);
    },
    hasPointerCapture(id: number) {
      return captured.has(id);
    },
    releasePointerCapture(id: number) {
      captured.delete(id);
    },
    dispatch(type: string, event: Record<string, unknown>) {
      for (const fn of listeners.get(type) ?? []) {
        fn({ preventDefault: () => {}, button: 0, ...event });
      }
    },
  };
}

describe('GestureController 2-finger object twist vs camera zoom', () => {
  it('rotates a selected object clockwise on 2-finger clockwise twist without moving the camera', () => {
    const dom = createMockElement();
    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.2, 160);

    let starts = 0;
    let ends = 0;
    let totalDelta = 0;

    const controller = new GestureController(dom as unknown as HTMLElement, camera, {
      onSingleDown: () => 'orbit',
      onSingleMove: () => {},
      onSingleUp: () => {},
      onHoverMove: () => {},
      onCancelTool: () => {},
      canTwoFingerRotateObject: () => true,
      onTwoFingerObjectRotateStart: () => {
        starts++;
      },
      onTwoFingerObjectRotateDelta: (d) => {
        totalDelta += d;
      },
      onTwoFingerObjectRotateEnd: () => {
        ends++;
      },
    });

    const camBefore = camera.position.clone();

    // Two fingers down horizontally: A at (500, 400), B at (640, 400)
    dom.dispatch('pointerdown', { pointerId: 1, clientX: 500, clientY: 400 });
    dom.dispatch('pointerdown', { pointerId: 2, clientX: 640, clientY: 400 });

    // Twist finger B 90° clockwise around A in 6 smooth steps
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      dom.dispatch('pointermove', {
        pointerId: 2,
        clientX: 500 + Math.cos(a) * 140,
        clientY: 400 + Math.sin(a) * 140,
      });
    }

    dom.dispatch('pointerup', { pointerId: 2, clientX: 500, clientY: 540 });
    dom.dispatch('pointerup', { pointerId: 1, clientX: 500, clientY: 400 });

    controller.update(0.1);

    expect(starts).toBe(1);
    expect(ends).toBe(1);
    expect(totalDelta).toBeCloseTo(-Math.PI / 2, 2);
    expect(camera.position.distanceTo(camBefore)).toBeLessThan(0.001);

    controller.dispose();
  });

  it('keeps camera pinch-zoom when 2 fingers pinch even if an object is selected', () => {
    const dom = createMockElement();
    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.2, 160);

    let rotateStarts = 0;

    const controller = new GestureController(dom as unknown as HTMLElement, camera, {
      onSingleDown: () => 'orbit',
      onSingleMove: () => {},
      onSingleUp: () => {},
      onHoverMove: () => {},
      onCancelTool: () => {},
      canTwoFingerRotateObject: () => true,
      onTwoFingerObjectRotateStart: () => {
        rotateStarts++;
      },
      onTwoFingerObjectRotateDelta: () => {},
    });

    const distBefore = camera.position.length();

    dom.dispatch('pointerdown', { pointerId: 1, clientX: 460, clientY: 400 });
    dom.dispatch('pointerdown', { pointerId: 2, clientX: 540, clientY: 400 });

    // Spread fingers apart to zoom in (pure pinch, zero twist)
    dom.dispatch('pointermove', { pointerId: 1, clientX: 400, clientY: 400 });
    dom.dispatch('pointermove', { pointerId: 2, clientX: 600, clientY: 400 });
    dom.dispatch('pointerup', { pointerId: 2, clientX: 600, clientY: 400 });
    dom.dispatch('pointerup', { pointerId: 1, clientX: 400, clientY: 400 });

    controller.update(0.5);

    expect(rotateStarts).toBe(0);
    expect(camera.position.length()).toBeLessThan(distBefore - 1.0);

    controller.dispose();
  });

  it('distinguishes a single tap from orbit drag and 2-finger pan/pinch for full-screen reveal', () => {
    const dom = createMockElement();
    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.2, 160);
    const upClicks: boolean[] = [];

    const controller = new GestureController(dom as unknown as HTMLElement, camera, {
      onSingleDown: () => 'orbit',
      onSingleMove: () => {},
      onSingleUp: (_x, _y, wasClick) => {
        upClicks.push(wasClick);
      },
      onHoverMove: () => {},
      onCancelTool: () => {},
    });

    // 1. 1-finger orbit drag -> wasClick should be false (stays full screen)
    dom.dispatch('pointerdown', { pointerId: 1, clientX: 300, clientY: 300 });
    dom.dispatch('pointermove', { pointerId: 1, clientX: 380, clientY: 310 });
    dom.dispatch('pointerup', { pointerId: 1, clientX: 380, clientY: 310 });
    expect(upClicks).toEqual([false]);

    // 2. 2-finger pan/pinch -> must not fire a tap click at all (stays full screen)
    dom.dispatch('pointerdown', { pointerId: 2, clientX: 300, clientY: 300 });
    dom.dispatch('pointerdown', { pointerId: 3, clientX: 380, clientY: 300 });
    dom.dispatch('pointermove', { pointerId: 2, clientX: 360, clientY: 320 });
    dom.dispatch('pointermove', { pointerId: 3, clientX: 440, clientY: 320 });
    dom.dispatch('pointerup', { pointerId: 3, clientX: 440, clientY: 320 });
    dom.dispatch('pointerup', { pointerId: 2, clientX: 360, clientY: 320 });
    expect(upClicks).toEqual([false]);

    // 3. Single tap -> wasClick should be true (reveals buttons)
    dom.dispatch('pointerdown', { pointerId: 4, clientX: 420, clientY: 360 });
    dom.dispatch('pointerup', { pointerId: 4, clientX: 422, clientY: 361 });
    expect(upClicks).toEqual([false, true]);

    controller.dispose();
  });
});
