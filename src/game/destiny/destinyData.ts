import { DESTINY_WEAPON_ORDER, WEAPONS } from '../config';
import type { DestinyCardChoiceHud, Difficulty, WeaponId, WeaponType } from '../types';

export interface DestinyWeaponTypeInfo {
  id: WeaponType;
  label: string;
}

export const DESTINY_WEAPON_TYPES: readonly DestinyWeaponTypeInfo[] = [
  { id: 'pistol', label: 'Pistol' },
  { id: 'smg', label: 'Submachine Gun' },
  { id: 'autoRifle', label: 'Auto Rifle' },
  { id: 'sniper', label: 'Sniper Rifle' },
  { id: 'shotgun', label: 'Shotgun' },
  { id: 'lmg', label: 'Heavy Machine Gun' },
];

/** The ten Destiny armory weapons. */
export const DESTINY_LOADOUT_POOL: readonly WeaponId[] = [...DESTINY_WEAPON_ORDER];
export const DESTINY_WEAPON_CHOICES: readonly WeaponId[] = DESTINY_LOADOUT_POOL;
export const DESTINY_LOADOUT_SIZE = 2;

export function destinyWeaponsOfType(type: WeaponType): WeaponId[] {
  return DESTINY_LOADOUT_POOL.filter((id) => WEAPONS[id].weaponType === type);
}
export const DESTINY_WAVES_PER_LEVEL = 3;
export const DESTINY_BIG_BOSS_EVERY = 3;

export const DESTINY_BASE_VITALS = { maxHealth: 100, maxShield: 100 };
export const DESTINY_BASE_REGEN = {
  outOfCombatDelay: 4.0,
  shieldExtraDelay: 1.5,
  healthRegenPerSecond: 20,
  shieldRegenPerSecond: 25,
  dangerHealthRatio: 0.25,
};

export interface DestinyDifficultyMods {
  enemyHpMult: number;
  enemyDamageMult: number;
  /** Extra multiplier applied to damage the player receives in Destiny. */
  damageTakenMult: number;
  /** Enemy projectile speed multiplier (base speed is DESTINY_ENEMY_BULLET_SPEED). */
  bulletSpeedMult: number;
  /** How strongly bots lead their shots toward the player's current velocity. */
  leadFactor: number;
}

export const DESTINY_DIFFICULTY: Record<Difficulty, DestinyDifficultyMods> = {
  easy: { enemyHpMult: 0.85, enemyDamageMult: 0.8, damageTakenMult: 0.85, bulletSpeedMult: 0.9, leadFactor: 0.2 },
  normal: { enemyHpMult: 1, enemyDamageMult: 1, damageTakenMult: 1, bulletSpeedMult: 1, leadFactor: 0.55 },
  hard: { enemyHpMult: 1.2, enemyDamageMult: 1.2, damageTakenMult: 1.2, bulletSpeedMult: 1.1, leadFactor: 0.8 },
};

/** Red-side grunt base health before level/difficulty scaling. */
export const DESTINY_GRUNT_BASE_HP = 100;
export const DESTINY_MINI_BOSS_BASE_HP = 900;
export const DESTINY_BIG_BOSS_BASE_HP = 3000;
export const DESTINY_MINI_BOSS_SCALE = 1.3;
export const DESTINY_BIG_BOSS_SCALE = 1.8;
export const DESTINY_MINI_BOSS_DAMAGE = 22;
export const DESTINY_BIG_BOSS_DAMAGE = 35;
export const DESTINY_ENEMY_BULLET_SPEED = 20;
export const DESTINY_ENEMY_BULLET_MAX_RANGE = 60;
export const DESTINY_ENEMY_BULLET_MAX_ACTIVE = 96;
/** Share of each wave's basic enemies replaced by melee-only walker zombies. */
export const DESTINY_ZOMBIE_SHARE = 0.6;
export const DESTINY_ZOMBIE_SPEED_MULT = 0.95;
export const DESTINY_ZOMBIE_ATTACK_INTERVAL_MULT = 1.25;
/** Global multiplier applied to all Destiny enemy damage (grunts, bosses, projectiles). */
export const DESTINY_ENEMY_DAMAGE_SCALE = 0.5;
/** Destiny-only enemy aggression tuning: slower reactions, shorter bursts, longer pauses. */
export const DESTINY_ENEMY_AGGRESSION = {
  reactionMult: 1.35,
  burstLengthMult: 0.8,
  burstPauseMult: 1.4,
  bossAttackIntervalMult: 1.25,
} as const;

export function destinyEnemyBulletSpeed(difficulty: Difficulty): number {
  return DESTINY_ENEMY_BULLET_SPEED * DESTINY_DIFFICULTY[difficulty].bulletSpeedMult;
}

export function destinyGruntHealth(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(DESTINY_GRUNT_BASE_HP * (1 + 0.2 * (level - 1)) * mods.enemyHpMult);
}

export function destinyMiniBossHealth(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(DESTINY_MINI_BOSS_BASE_HP * (1 + 0.25 * (level - 1)) * mods.enemyHpMult);
}

export function destinyBigBossHealth(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(DESTINY_BIG_BOSS_BASE_HP * (1 + 0.3 * (level - 1)) * mods.enemyHpMult);
}

export function destinyEnemyDamage(level: number, difficulty: Difficulty, base: number): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return base * (1 + 0.1 * (level - 1)) * mods.enemyDamageMult * DESTINY_ENEMY_DAMAGE_SCALE;
}

export type DestinyCardId =
  | 'fleetFeet'
  | 'reinforcedPlating'
  | 'vitality'
  | 'shieldRecharge'
  | 'healthRegen'
  | 'hollowPoints'
  | 'rapidFire'
  | 'extendedMags'
  | 'fastHands'
  | 'headhunter'
  | 'steadyAim';

export interface DestinyCardDef {
  id: DestinyCardId;
  name: string;
  description: string;
  maxStacks: number;
}

export const DESTINY_CARD_ORDER: readonly DestinyCardId[] = [
  'fleetFeet',
  'reinforcedPlating',
  'vitality',
  'shieldRecharge',
  'healthRegen',
  'hollowPoints',
  'rapidFire',
  'extendedMags',
  'fastHands',
  'headhunter',
  'steadyAim',
];

export const DESTINY_CARDS: Record<DestinyCardId, DestinyCardDef> = {
  fleetFeet: {
    id: 'fleetFeet',
    name: 'Fleet Feet',
    description: 'Move speed +10% / stack',
    maxStacks: 5,
  },
  reinforcedPlating: {
    id: 'reinforcedPlating',
    name: 'Reinforced Plating',
    description: '+25 shield / stack, refills',
    maxStacks: 5,
  },
  vitality: {
    id: 'vitality',
    name: 'Vitality',
    description: '+25 health / stack, heals',
    maxStacks: 5,
  },
  shieldRecharge: {
    id: 'shieldRecharge',
    name: 'Shield Recharge',
    description: 'Shield regen +25% / stack',
    maxStacks: 4,
  },
  healthRegen: {
    id: 'healthRegen',
    name: 'Health Regeneration',
    description: 'Health regen +25% / stack',
    maxStacks: 4,
  },
  hollowPoints: {
    id: 'hollowPoints',
    name: 'Hollow Points',
    description: 'Damage +15% / stack',
    maxStacks: 6,
  },
  rapidFire: {
    id: 'rapidFire',
    name: 'Rapid Fire',
    description: 'Fire rate +10% / stack',
    maxStacks: 5,
  },
  extendedMags: {
    id: 'extendedMags',
    name: 'Extended Mags',
    description: 'Magazine +20% / stack',
    maxStacks: 4,
  },
  fastHands: {
    id: 'fastHands',
    name: 'Fast Hands',
    description: 'Reload speed +18% / stack',
    maxStacks: 4,
  },
  headhunter: {
    id: 'headhunter',
    name: 'Headhunter',
    description: 'Headshot +0.2 / stack',
    maxStacks: 3,
  },
  steadyAim: {
    id: 'steadyAim',
    name: 'Steady Aim',
    description: 'Spread/recoil -15% / stack',
    maxStacks: 3,
  },
};

export type DestinyCardStacks = Record<DestinyCardId, number>;

export function emptyDestinyStacks(): DestinyCardStacks {
  return {
    fleetFeet: 0,
    reinforcedPlating: 0,
    vitality: 0,
    shieldRecharge: 0,
    healthRegen: 0,
    hollowPoints: 0,
    rapidFire: 0,
    extendedMags: 0,
    fastHands: 0,
    headhunter: 0,
    steadyAim: 0,
  };
}

export interface DestinyModifiers {
  moveSpeedMult: number;
  damageMult: number;
  fireRateMult: number;
  spreadMult: number;
  recoilMult: number;
  reloadSpeedMult: number;
  magSizeMult: number;
  headshotBonus: number;
  bonusMaxHealth: number;
  bonusMaxShield: number;
  healthRegenMult: number;
  shieldRegenMult: number;
}

export function destinyModifiersFor(stacks: DestinyCardStacks): DestinyModifiers {
  return {
    moveSpeedMult: 1 + 0.1 * stacks.fleetFeet,
    damageMult: 1 + 0.15 * stacks.hollowPoints,
    fireRateMult: 1 + 0.1 * stacks.rapidFire,
    spreadMult: Math.max(0.25, 1 - 0.15 * stacks.steadyAim),
    recoilMult: Math.max(0.25, 1 - 0.15 * stacks.steadyAim),
    reloadSpeedMult: 1 + 0.18 * stacks.fastHands,
    magSizeMult: 1 + 0.2 * stacks.extendedMags,
    headshotBonus: 0.2 * stacks.headhunter,
    bonusMaxHealth: 25 * stacks.vitality,
    bonusMaxShield: 25 * stacks.reinforcedPlating,
    healthRegenMult: 1 + 0.25 * stacks.healthRegen,
    shieldRegenMult: 1 + 0.25 * stacks.shieldRecharge,
  };
}

export function rollDestinyCards(
  stacks: DestinyCardStacks,
  count = 3,
  rng: () => number = Math.random,
): DestinyCardId[] {
  const eligible = DESTINY_CARD_ORDER.filter((id) => stacks[id] < DESTINY_CARDS[id].maxStacks);
  const pool = eligible.slice();
  const out: DestinyCardId[] = [];
  while (out.length < count && pool.length > 0) {
    const index = Math.floor(rng() * pool.length);
    out.push(pool.splice(index, 1)[0]);
  }
  return out;
}

export function destinyCardHud(id: DestinyCardId, stacks: DestinyCardStacks): DestinyCardChoiceHud {
  const def = DESTINY_CARDS[id];
  return {
    id,
    name: def.name,
    description: def.description,
    stacks: stacks[id],
    maxStacks: def.maxStacks,
  };
}

export function rollDestinyGruntCount(rng: () => number = Math.random): number {
  return 3 + Math.floor(rng() * 3);
}

export function destinyBasicEnemyComposition(count: number): { zombies: number; bots: number } {
  const total = Math.max(0, Math.round(count));
  const zombies = Math.min(total, Math.max(0, Math.round(total * DESTINY_ZOMBIE_SHARE)));
  return { zombies, bots: total - zombies };
}

export function destinyLevelScale(level: number): number {
  return 1 + 0.2 * Math.max(0, level - 1);
}
