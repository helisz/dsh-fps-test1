import { WEAPONS } from './config';
import type { WeaponId, WeaponType } from './types';

/** Time to raise the gun fully into its ADS pose. The HMG is intentionally heavy. */
export const ADS_RAISE_TIME: Record<WeaponType, number> = {
  pistol: 0.12,
  smg: 0.12,
  autoRifle: 0.16,
  sniper: 0.156, // +30% scope-in time
  shotgun: 0.12,
  lmg: 0.7,
};
/** The HMG also lowers over 0.7s; lighter guns drop quickly. */
export const ADS_LOWER_TIME: Record<WeaponType, number> = {
  pistol: 0.15,
  smg: 0.15,
  autoRifle: 0.16,
  sniper: 0.15,
  shotgun: 0.15,
  lmg: 0.7,
};
/** Weapons whose shots are heavily punished while the gun is still being raised. */
export const ADS_RAISE_SPREAD_WEAPONS: readonly WeaponType[] = ['lmg'];
export const ADS_RAISE_SPREAD_MULT = 3;
export const ADS_RAISE_SPREAD_ADD = 0.03;
/** ADS progress after which the original HUD crosshair hides for SMG/HMG 3D optic reticles. */
export const ADS_OPTIC_HIDE_CROSSHAIR_AT = 0.7;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Advance the 0..1 aim blend; linear so the HMG reaches full ADS in exactly 0.8s. */
export function advanceAdsProgress(current: number, aiming: boolean, dt: number, weaponId: WeaponId): number {
  const step = Math.max(0, dt);
  const type = WEAPONS[weaponId]?.weaponType ?? weaponId;
  if (aiming) return clamp01(current + step / Math.max(0.001, ADS_RAISE_TIME[type]));
  return clamp01(current - step / Math.max(0.001, ADS_LOWER_TIME[type]));
}

/**
 * Spread while raising. Starts at least 3x the hip spread (and hip + 0.03 rad),
 * then converges quadratically; only full ADS gets the tight scoped spread.
 */
export function adsRaiseSpread(hip: number, ads: number, progress: number): number {
  const p = clamp01(progress);
  if (p >= 1) return ads;
  const start = Math.max(hip * ADS_RAISE_SPREAD_MULT, hip + ADS_RAISE_SPREAD_ADD);
  return start + (ads - start) * p * p;
}
