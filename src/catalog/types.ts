import type * as THREE from 'three';
import type { CatalogCategory } from '../store/types';

export interface CatalogItemDef {
  id: string;
  name: string;
  category: CatalogCategory;
  packId: string;
  defaultScale: number;
  /** Floats on top of water if placed over a stream or pond */
  floatsOnWater?: boolean;
  /** Spans above water surface (like a bridge) rather than sinking to the riverbed */
  bridgesWater?: boolean;
  /** Has lanterns/flames that glow at twilight & night */
  emitsLightAtNight?: boolean;
  build: (seed: number) => THREE.Group;
  animate?: (
    group: THREE.Group,
    elapsedTime: number,
    seed: number,
    nightFactor: number,
    breeze: boolean
  ) => void;
}

export interface CatalogPack {
  id: string;
  name: string;
  items: CatalogItemDef[];
}
