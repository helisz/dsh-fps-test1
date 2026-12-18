import type * as THREE from 'three';
import type { WeaponId } from './types';
import { createRealisticDestinyGun } from './realisticGunsSet';
import { createHawkmoonGlbModel } from './hawkmoonModel';

export interface DestinyGunReloadParts {
  magazine?: THREE.Group;
  slide?: THREE.Group;
  bolt?: THREE.Group;
  loadingShell?: THREE.Group;
}

export interface DestinyGunModel {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: DestinyGunReloadParts;
}

export function createDestinyGunModel(id: WeaponId, _outlineScale = 1.05): DestinyGunModel | null {
  // Use the imported/optimized Hawkmoon GLB once preloaded; fall back to the
  // procedural model during the first frames or if the asset fails to load.
  if (id === 'hawkmoon') {
    const imported = createHawkmoonGlbModel();
    if (imported) return imported;
  }
  return createRealisticDestinyGun(id);
}
