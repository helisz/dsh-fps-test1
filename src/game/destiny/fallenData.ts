import type { Difficulty } from '../types';
import { DESTINY_DIFFICULTY, DESTINY_ENEMY_DAMAGE_SCALE } from './destinyData';

export type FallenMinionKind = 'dreg' | 'vandal' | 'shank';
export type FallenBossKind = 'captain' | 'sepiks';
export type FallenKind = FallenMinionKind | FallenBossKind;

export const FALLEN_NAMES: Record<FallenKind, string> = {
  dreg: 'Dreg',
  vandal: 'Vandal',
  shank: 'Shank',
  captain: 'Captain',
  sepiks: 'Sepiks Prime',
};

export const FALLEN_COLORS = {
  rust: '#8e3a2e',
  rustDark: '#5c241e',
  armor: '#4a382f',
  metal: '#343940',
  metalDark: '#1c2026',
  cloth: '#6b5d4b',
  clothDark: '#3f372d',
  fur: '#d8cfbb',
  arc: '#00f0ff',
  arcSoft: '#8af7ff',
  void: '#a45cff',
  voidSoft: '#deb8ff',
  shrapnel: '#ffb24a',
} as const;

export const CAPTAIN_SCALE = 1.3;
export const SEPIKS_SCALE = 1.8;
export const SUMMON_CAPTAIN_MIN_LEVEL = 6;

export interface FallenMinionDef {
  kind: FallenMinionKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  bodyHalfWidth: number;
  bodyUpper: number;
  bodyLower: number;
  headRadius: number;
  headCenter: number;
  hasHeadshot: boolean;
  attackRange: number;
  attackInterval: number;
  attackWindup: number;
  attackDuration: number;
  hoverHeight: number;
}

export const FALLEN_MINIONS: Record<FallenMinionKind, FallenMinionDef> = {
  dreg: {
    kind: 'dreg',
    name: FALLEN_NAMES.dreg,
    hp: 70,
    speed: 2.95,
    damage: 11,
    radius: 0.34,
    bodyHalfWidth: 0.3,
    bodyUpper: 1.2,
    bodyLower: 0.15,
    headRadius: 0.19,
    headCenter: 1.37,
    hasHeadshot: true,
    attackRange: 1.55,
    attackInterval: 1.35,
    attackWindup: 0.4,
    attackDuration: 0.62,
    hoverHeight: 0,
  },
  vandal: {
    kind: 'vandal',
    name: FALLEN_NAMES.vandal,
    hp: 115,
    speed: 2.1,
    damage: 14,
    radius: 0.38,
    bodyHalfWidth: 0.34,
    bodyUpper: 1.54,
    bodyLower: 0.18,
    headRadius: 0.21,
    headCenter: 1.73,
    hasHeadshot: true,
    attackRange: 16,
    attackInterval: 2.1,
    attackWindup: 0.65,
    attackDuration: 0.55,
    hoverHeight: 0,
  },
  shank: {
    kind: 'shank',
    name: FALLEN_NAMES.shank,
    hp: 68,
    speed: 3.1,
    damage: 6,
    radius: 0.48,
    bodyHalfWidth: 0.48,
    bodyUpper: 1.0,
    bodyLower: 0.0,
    headRadius: 0,
    headCenter: 0,
    hasHeadshot: false,
    attackRange: 13,
    attackInterval: 2.6,
    attackWindup: 0.25,
    attackDuration: 1.5,
    hoverHeight: 2.3,
  },
};

/** Captain base body dimensions before CAPTAIN_SCALE is applied. */
export const CAPTAIN_BASE = {
  radius: 0.55,
  bodyHalfWidth: 0.42,
  bodyUpper: 1.64,
  bodyLower: 0.18,
  headRadius: 0.22,
  headCenter: 1.84,
  baseHp: 900,
  baseShield: 400,
  shrapnelDamage: 12,
  meleeDamage: 30,
  shrapnelPellets: 7,
} as const;

export const SEPIKS_BASE = {
  /** Unscaled core radius; diameter 2m before SEPIKS_SCALE -> 3.6m at 1.8x. */
  radius: 1.0,
  baseHp: 3000,
  orbDamage: 18,
  beamDamage: 42,
  orbCount: 3,
  armorDamageMult: 0.7,
  eyeRadius: 0.42,
  eyeOffset: 0.82,
  teleportCooldown: 7.5,
  attackInterval: 2.8,
  chargeDuration: 1.2,
} as const;

export const SEPIKS_ANCHORS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: 0, y: 5.4, z: 0 },
  { x: -10.5, y: 5.2, z: -10.5 },
  { x: 10.5, y: 5.2, z: -10.5 },
  { x: 0, y: 5.2, z: 10.5 },
];

export const DESTINY_SUMMON_PHASES = [0.75, 0.5, 0.25] as const;
export const DESTINY_ENRAGE_RATIO = 0.3;

function shuffle<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Basic wave composition: 4-5 Fallen minions mixing Dreg, Vandal and Shank. */
export function rollDestinyFallenWave(wave: number, rng: () => number = Math.random): FallenMinionKind[] {
  const total = 4 + Math.floor(rng() * 2);
  const shankMax = wave <= 1 ? 1 : 2;
  const baseShanks = Math.max(1, Math.round(total * (wave <= 1 ? 0.18 : 0.22)));
  const bonusShank = total >= 5 && wave > 1 && rng() < 0.35 ? 1 : 0;
  const shanks = Math.min(shankMax, baseShanks + bonusShank);
  const vandals = Math.max(1, Math.round(total * 0.32));
  const dregs = Math.max(1, total - shanks - vandals);
  const out: FallenMinionKind[] = [];
  for (let i = 0; i < dregs; i++) out.push('dreg');
  for (let i = 0; i < vandals; i++) out.push('vandal');
  for (let i = 0; i < shanks; i++) out.push('shank');
  while (out.length > total) out.pop();
  while (out.length < total) out.push('dreg');
  return shuffle(out, rng);
}

/** Sepiks Prime phase summons: Dreg/Vandal/Shank, optionally a Captain at high levels. */
export function rollDestinySummonWave(
  level: number,
  phaseIndex: number,
  rng: () => number = Math.random,
): FallenMinionKind[] {
  const base: FallenMinionKind[] = ['dreg', 'vandal', 'shank'];
  if (phaseIndex >= 2 && level >= SUMMON_CAPTAIN_MIN_LEVEL) return base;
  return shuffle(base.slice(), rng);
}

export function wantsSummonCaptain(level: number, phaseIndex: number): boolean {
  return level >= SUMMON_CAPTAIN_MIN_LEVEL && phaseIndex === DESTINY_SUMMON_PHASES.length - 1;
}

export function fallenMinionHealth(kind: FallenMinionKind, level: number, difficulty: Difficulty): number {
  const def = FALLEN_MINIONS[kind];
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(def.hp * (1 + 0.2 * (level - 1)) * mods.enemyHpMult);
}

export function captainHealth(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(CAPTAIN_BASE.baseHp * (1 + 0.25 * (level - 1)) * mods.enemyHpMult);
}

export function captainShield(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(CAPTAIN_BASE.baseShield * (1 + 0.2 * (level - 1)) * mods.enemyHpMult);
}

export function sepiksHealth(level: number, difficulty: Difficulty): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return Math.round(SEPIKS_BASE.baseHp * (1 + 0.3 * (level - 1)) * mods.enemyHpMult);
}

export function fallenEnemyDamage(level: number, difficulty: Difficulty, base: number): number {
  const mods = DESTINY_DIFFICULTY[difficulty];
  return base * (1 + 0.1 * (level - 1)) * mods.enemyDamageMult * DESTINY_ENEMY_DAMAGE_SCALE;
}
