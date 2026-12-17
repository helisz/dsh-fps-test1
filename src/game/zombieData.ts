import { ZOMBIE_WEAPON_ORDER, reserveAmmoFor } from './config';
import type { Difficulty, WeaponId } from './types';

export type ZombieKind = 'walker' | 'runner' | 'spitter' | 'brute';

export interface ZombieKindDef {
  kind: ZombieKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  /** Horizontal distance at which the zombie starts an attack. */
  attackRange: number;
  attackInterval: number;
  /** Delay between starting the attack animation and applying damage. */
  windup: number;
  points: number;
  radius: number;
  headRadius: number;
  headCenter: number;
  bodyHeight: number;
  bodyLower: number;
  bodyUpper: number;
  eyeHeight: number;
  /** Spitters and bosses use special attack modes. */
  ranged?: boolean;
  boss?: boolean;
}

export const ZOMBIE_KINDS: Record<ZombieKind, ZombieKindDef> = {
  walker: {
    kind: 'walker',
    name: 'Walker',
    hp: 90,
    speed: 1.92,
    damage: 10,
    attackRange: 1.08,
    attackInterval: 1.1,
    windup: 0.3,
    points: 15,
    radius: 0.34,
    headRadius: 0.2,
    headCenter: 1.61,
    bodyHeight: 1.84,
    bodyLower: 0.22,
    bodyUpper: 1.38,
    eyeHeight: 1.59,
  },
  runner: {
    kind: 'runner',
    name: 'Runner',
    hp: 55,
    speed: 3.36,
    damage: 8,
    attackRange: 1.0,
    attackInterval: 0.8,
    windup: 0.2,
    points: 20,
    radius: 0.3,
    headRadius: 0.19,
    headCenter: 1.54,
    bodyHeight: 1.76,
    bodyLower: 0.22,
    bodyUpper: 1.32,
    eyeHeight: 1.52,
  },
  spitter: {
    kind: 'spitter',
    name: 'Spitter',
    hp: 110,
    speed: 1.6,
    damage: 12,
    attackRange: 14,
    attackInterval: 3.2,
    windup: 0.78,
    points: 35,
    radius: 0.4,
    headRadius: 0.21,
    headCenter: 1.64,
    bodyHeight: 1.88,
    bodyLower: 0.22,
    bodyUpper: 1.42,
    eyeHeight: 1.62,
    ranged: true,
  },
  brute: {
    kind: 'brute',
    name: 'Butcher',
    hp: 900,
    speed: 1.6,
    damage: 28,
    attackRange: 2.05,
    attackInterval: 2.4,
    windup: 0.8,
    points: 250,
    radius: 0.62,
    headRadius: 0.3,
    headCenter: 2.52,
    bodyHeight: 2.94,
    bodyLower: 0.28,
    bodyUpper: 2.22,
    eyeHeight: 2.38,
    boss: true,
  },
};

export interface ZombieDifficultyMods {
  countMult: number;
  hpMult: number;
  damageMult: number;
  speedMult: number;
  activeCap: number;
}

export const ZOMBIE_DIFFICULTY: Record<Difficulty, ZombieDifficultyMods> = {
  easy: { countMult: 0.9, hpMult: 0.85, damageMult: 0.75, speedMult: 0.9, activeCap: 16 },
  normal: { countMult: 1, hpMult: 1, damageMult: 1, speedMult: 1, activeCap: 20 },
  hard: { countMult: 1.15, hpMult: 1.2, damageMult: 1.25, speedMult: 1.08, activeCap: 24 },
};

export const ZOMBIE_WAVE_COUNT_SCALE = 0.8;

export interface ZombieWaveComposition {
  walkers: number;
  runners: number;
  spitters: number;
  brutes: number;
}

const BASE_WAVES: ZombieWaveComposition[] = [
  { walkers: 6, runners: 0, spitters: 0, brutes: 0 },
  { walkers: 8, runners: 0, spitters: 2, brutes: 0 },
  { walkers: 10, runners: 3, spitters: 2, brutes: 0 },
  { walkers: 12, runners: 4, spitters: 3, brutes: 0 },
  { walkers: 12, runners: 4, spitters: 3, brutes: 1 },
  { walkers: 14, runners: 4, spitters: 4, brutes: 0 },
  { walkers: 16, runners: 5, spitters: 4, brutes: 0 },
  { walkers: 16, runners: 6, spitters: 5, brutes: 0 },
  { walkers: 18, runners: 6, spitters: 5, brutes: 0 },
  { walkers: 18, runners: 6, spitters: 6, brutes: 1 },
];

/** Raw wave composition before difficulty scaling. */
export function getZombieWave(wave: number): ZombieWaveComposition {
  if (wave <= BASE_WAVES.length) return { ...BASE_WAVES[Math.max(1, wave) - 1] };
  const n = wave - BASE_WAVES.length;
  return {
    walkers: 18 + n * 2,
    runners: 6 + Math.floor((n + 1) / 2),
    spitters: 6 + Math.floor(n / 2),
    brutes: wave % 5 === 0 ? 1 : 0,
  };
}

/** Wave composition after applying difficulty and the 20% wave-count reduction (boss count is never reduced). */
export function getZombieWaveForDifficulty(wave: number, difficulty: Difficulty): ZombieWaveComposition {
  const base = getZombieWave(wave);
  const mult = ZOMBIE_DIFFICULTY[difficulty].countMult * ZOMBIE_WAVE_COUNT_SCALE;
  return {
    walkers: Math.max(1, Math.round(base.walkers * mult)),
    runners: Math.round(base.runners * mult),
    spitters: Math.round(base.spitters * mult),
    brutes: base.brutes,
  };
}

export function getBossHealth(wave: number): number {
  const bossIndex = Math.max(1, Math.floor(wave / 5));
  return Math.round(900 * Math.pow(1.35, bossIndex - 1));
}

export function waveClearBonus(wave: number): number {
  return 50 + 25 * wave;
}

/** Zombie Survival doubles reserve ammunition for every weapon (TDM stays unchanged). */
export function getZombieReserveAmmo(id: WeaponId): number {
  return reserveAmmoFor(id) * 2;
}

export const ZOMBIE_SHOP = {
  weaponPrices: {
    shotgun: 500,
    smg: 800,
    lmg: 1800,
  } as const,
  ammoPrices: {
    pistol: 50,
    smg: 90,
    shotgun: 125,
    lmg: 200,
  } as const,
  health: {
    price: 100,
    amount: 100,
  },
} as const;

export const ZOMBIE_START_WEAPON = 'pistol' as const;
/** Weapons sold in the between-wave shop, in display order; the starting pistol is excluded. */
export const ZOMBIE_SHOP_WEAPON_ORDER: readonly WeaponId[] = ZOMBIE_WEAPON_ORDER.filter(
  (id) => id !== ZOMBIE_START_WEAPON,
);
export const ZOMBIE_WAVE_SPAWN_INTERVAL = 0.9;
/** Seconds after the last zombie falls before the wave is declared complete. */
export const ZOMBIE_WAVE_END_DELAY = 2;
