import type * as THREE from 'three';

export type MuzzleFlashWeaponType = 'pistol' | 'smg' | 'shotgun' | 'hmg' | 'lmg' | 'sniper';

export interface MuzzleFlashConfig {
  color: string;
  coreColor: string;
  lightColor: string;
  duration: number;
  adsDuration: number;
  lightIntensity: number;
  lightDistance: number;
  scaleMin: number;
  scaleMax: number;
  baseScale: [number, number, number];
  adsScale: number;
  adsZPush: number;
  adsLightMult: number;
  outlineScale: number;
}

export const FLASH_CONFIGS: Record<'pistol' | 'smg' | 'shotgun' | 'hmg' | 'sniper', MuzzleFlashConfig>;

export interface MuzzleFlashOptions {
  withLight?: boolean;
  renderOrder?: number;
  onScopeFlash?: (info: { color: string; duration: number }) => void;
}

export interface MuzzleFlashTriggerOptions {
  scopeIn?: boolean;
}

export interface MuzzleFlashInstance {
  group: THREE.Group;
  light: THREE.PointLight | null;
  trigger(isADS?: boolean, triggerOpts?: MuzzleFlashTriggerOptions): void;
  update(dt: number): void;
  dispose(): void;
}

export function createMuzzleFlash(
  weaponType: MuzzleFlashWeaponType,
  options?: MuzzleFlashOptions,
): MuzzleFlashInstance;
