import { DESTINY_LOADOUT_POOL } from './destiny/destinyData';
import type { WeaponId } from './types';

const STORAGE_KEY = 'frostbite:destiny-loadout:v1';

export function sanitizeDestinyLoadout(input: unknown): WeaponId[] {
  if (!Array.isArray(input) || input.length !== 2) return [];
  const first = input[0];
  const second = input[1];
  if (typeof first !== 'string' || typeof second !== 'string') return [];
  if (first === second) return [];
  if (!DESTINY_LOADOUT_POOL.includes(first as WeaponId)) return [];
  if (!DESTINY_LOADOUT_POOL.includes(second as WeaponId)) return [];
  return [first as WeaponId, second as WeaponId];
}

export function readDestinyLoadout(): WeaponId[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return sanitizeDestinyLoadout(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeDestinyLoadout(ids: readonly WeaponId[]): void {
  const clean = sanitizeDestinyLoadout(ids);
  if (clean.length !== 2) return;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Storage can be unavailable in private browsing; the loadout still works for this run.
  }
}
