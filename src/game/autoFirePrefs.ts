import type { MapId } from './types';

export type AutoFireMode = 'tdm' | 'zombie';
export type AutoFireByMode = Record<AutoFireMode, boolean>;

/** Separate key so TDM and Zombie Survival remember independent auto-fire choices. */
export const AUTO_FIRE_STORAGE_KEY = 'frostbite:autofire:v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function autoFireModeForMap(mapId: MapId): AutoFireMode {
  return mapId === 'spooky-house' || mapId === 'destiny-arena' ? 'zombie' : 'tdm';
}

export function defaultAutoFireByMode(fallback: boolean): AutoFireByMode {
  return { tdm: fallback, zombie: fallback };
}

/** Missing/invalid entries fall back to the legacy single auto-fire value. */
export function parseAutoFireByMode(raw: string | null, fallback: boolean): AutoFireByMode {
  const result = defaultAutoFireByMode(fallback);
  if (!raw) return result;
  try {
    const data = JSON.parse(raw) as Record<string, unknown> | null;
    if (data && typeof data === 'object') {
      if (typeof data.tdm === 'boolean') result.tdm = data.tdm;
      if (typeof data.zombie === 'boolean') result.zombie = data.zombie;
    }
  } catch {
    // Corrupt storage: treat it as unset and use the fallback.
  }
  return result;
}

export function readAutoFireByMode(storage: StorageLike | null | undefined, fallback: boolean): AutoFireByMode {
  if (!storage) return defaultAutoFireByMode(fallback);
  try {
    return parseAutoFireByMode(storage.getItem(AUTO_FIRE_STORAGE_KEY), fallback);
  } catch {
    return defaultAutoFireByMode(fallback);
  }
}

export function writeAutoFireByMode(storage: StorageLike | null | undefined, value: AutoFireByMode): void {
  if (!storage) return;
  try {
    storage.setItem(AUTO_FIRE_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Private windows can reject writes; settings still work for this session.
  }
}
