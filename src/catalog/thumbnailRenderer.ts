import * as THREE from 'three';
import { getCatalogItem } from './catalogRegistry';

const thumbCache = new Map<string, string>();

let sharedRenderer: THREE.WebGLRenderer | null = null;

/**
 * Renders crisp miniature 3D turntable thumbnails of catalog items onto an offscreen canvas
 * so the iPad Build drawer displays genuine miniatures of every tree, bush, prop, and animal.
 */
export function renderCatalogThumbnail(catalogId: string): string {
  const cached = thumbCache.get(catalogId);
  if (cached) return cached;

  const def = getCatalogItem(catalogId);
  if (!def) return '';

  try {
    if (!sharedRenderer) {
      sharedRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      sharedRenderer.setSize(144, 144);
      sharedRenderer.setPixelRatio(1);
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.08;
    }

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#FFF5E4', '#7C6955', 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFE4B5', 1.9);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#B8DDF2', 0.55);
    rim.position.set(-4, 3, -4);
    scene.add(rim);

    const mesh = def.build(42);
    mesh.rotation.y = 0.55;
    scene.add(mesh);

    // Auto-frame bounding box nicely
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    const dist = maxDim * 2.15;
    camera.position.set(center.x + dist * 0.72, center.y + dist * 0.56, center.z + dist * 0.78);
    camera.lookAt(center);

    sharedRenderer.render(scene, camera);
    const dataUrl = sharedRenderer.domElement.toDataURL('image/png');
    thumbCache.set(catalogId, dataUrl);
    return dataUrl;
  } catch {
    return '';
  }
}
