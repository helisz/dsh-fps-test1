import type * as THREE from 'three';

export interface ThrowableModel {
  group: THREE.Group;
  pin: THREE.Group;
  lever: THREE.Group;
  dispose(): void;
}

export function createFragGrenade(): ThrowableModel;
export function createFlashbang(): ThrowableModel;
