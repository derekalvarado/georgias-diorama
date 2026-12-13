import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Hand-modelled animals built in Blender (see scripts/blender/) and shipped as small .glb
 * files in public/models. They are fetched once at startup, then every placed copy is a cheap
 * clone that shares geometry with the original, so builders stay synchronous.
 *
 * If a model is missing or still loading, cloneModel() returns null and the catalog builder
 * falls back to its procedural version, so saves and thumbnails always work.
 */
const MODEL_FILES = {
  snowy_owl: 'models/snowy_owl.glb',
} as const;

export type ModelId = keyof typeof MODEL_FILES;

/**
 * Exact app palette, keyed by the material names set in the Blender scripts. Re-applying them
 * here keeps colours identical to the rest of the catalog (no glTF metal/roughness surprises).
 */
const PALETTE: Record<string, { color: string; roughness: number }> = {
  owl_feather: { color: '#F6F6F4', roughness: 0.9 },
  owl_feather_shade: { color: '#E6E4E0', roughness: 0.9 },
  owl_speck: { color: '#8E8A86', roughness: 0.85 },
  owl_eye: { color: '#F2C230', roughness: 0.3 },
  owl_pupil: { color: '#1A1614', roughness: 0.2 },
  owl_beak: { color: '#4A4440', roughness: 0.5 },
  owl_talon: { color: '#3A3430', roughness: 0.5 },
};

const loaded = new Map<ModelId, THREE.Object3D>();
let preloadPromise: Promise<void> | null = null;

function restyle(root: THREE.Object3D): void {
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const spec = PALETTE[src.name];
    if (!spec) return;
    let m = mats.get(src.name);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: spec.color, roughness: spec.roughness, name: src.name });
      mats.set(src.name, m);
    }
    mesh.material = m;
    src.dispose();
  });
}

async function loadOne(id: ModelId, loader: GLTFLoader): Promise<void> {
  const url = `${import.meta.env.BASE_URL}${MODEL_FILES[id]}`;
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  restyle(root);
  loaded.set(id, root);
}

/** Fetch every model. Never rejects: a failed model just means the procedural fallback is used. */
export function preloadModels(): Promise<void> {
  if (!preloadPromise) {
    const loader = new GLTFLoader();
    preloadPromise = Promise.all(
      (Object.keys(MODEL_FILES) as ModelId[]).map((id) =>
        loadOne(id, loader).catch((err) => {
          console.warn(`[models] ${id} failed to load, using procedural fallback`, err);
        })
      )
    ).then(() => undefined);
  }
  return preloadPromise;
}

/** A fresh copy of a loaded model (shared geometry and materials), or null if not loaded. */
export function cloneModel(id: ModelId): THREE.Group | null {
  const src = loaded.get(id);
  if (!src) return null;
  const group = new THREE.Group();
  group.add(src.clone(true));
  return group;
}
