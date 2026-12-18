import type * as THREE from 'three';
import type { WeaponId } from './types';
import { createRealisticDestinyGun } from './realisticGunsSet';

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
  return createRealisticDestinyGun(id);
}
