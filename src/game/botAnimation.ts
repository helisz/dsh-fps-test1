/**
 * Shared procedural animation math for humanoid BOTs and zombies.
 * Kept pure so gait, leg IK and springs can be unit-tested without Three.js scenes.
 */

import type { TdmClassId, WeaponId } from './types';

export const BOT_THIGH_LEN = 0.4;
export const BOT_SHIN_FOOT_LEN = 0.45;
export const BOT_STRIDE_CYCLE_METERS = 1.65;
export const BOT_STANCE_FRACTION = 0.58;

export function clampAnim(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function smoothStep01(v: number): number {
  const t = clampAnim(v, 0, 1);
  return t * t * (3 - 2 * t);
}

export interface FootGaitPose {
  /** Foot target along local forward/back (+ = behind, - = ahead), in metres. */
  z: number;
  /** Vertical lift above ground, in metres. */
  lift: number;
  stance: boolean;
  /** 0..1 within-phase contact weight. */
  contact: number;
}

/**
 * Foot trajectory for a speed-matched gait.
 * During stance the foot travels backward linearly at the same speed the root moves
 * forward, locking it to the ground; during swing it eases forward with an arc lift.
 */
export function footGaitPose(
  phase: number,
  stanceFraction = BOT_STANCE_FRACTION,
  cycleTravel = BOT_STANCE_FRACTION * BOT_STRIDE_CYCLE_METERS,
  liftHeight = 0.16,
): FootGaitPose {
  const twoPi = Math.PI * 2;
  let wrapped = phase % twoPi;
  if (wrapped < 0) wrapped += twoPi;
  const u = wrapped / twoPi;
  if (u < stanceFraction) {
    const progress = u / stanceFraction;
    return {
      z: -cycleTravel / 2 + cycleTravel * progress,
      lift: 0,
      stance: true,
      contact: 1,
    };
  }
  const swing = (u - stanceFraction) / Math.max(1e-4, 1 - stanceFraction);
  const eased = swing * swing * (3 - 2 * swing);
  return {
    z: cycleTravel / 2 - cycleTravel * eased,
    lift: Math.sin(swing * Math.PI) * liftHeight,
    stance: false,
    contact: 0,
  };
}

export interface LegIKSolution {
  /** Hip pitch rotation around +X (+ swings foot toward -Z / forward). */
  hip: number;
  /** Relative knee rotation (negative bends the shin backward). */
  knee: number;
  reachable: boolean;
}

/** Planar two-bone leg IK in local Y/Z from hip to sole. */
export function solveLegIK(
  hipY: number,
  footY: number,
  footZ: number,
  thighLen = BOT_THIGH_LEN,
  shinLen = BOT_SHIN_FOOT_LEN,
): LegIKSolution {
  const dy = footY - hipY;
  const dz = footZ;
  const rawDist = Math.hypot(dy, dz);
  const minDist = Math.abs(thighLen - shinLen) + 0.02;
  const maxDist = thighLen + shinLen;
  const reachable = rawDist >= minDist && rawDist <= maxDist;
  const dist = clampAnim(rawDist, minDist, maxDist);
  const baseAngle = Math.atan2(-dz, -dy);
  const cosHip = clampAnim(
    (thighLen * thighLen + dist * dist - shinLen * shinLen) / (2 * thighLen * dist),
    -1,
    1,
  );
  const hipOffset = Math.acos(cosHip);
  const cosKnee = clampAnim(
    (thighLen * thighLen + shinLen * shinLen - dist * dist) / (2 * thighLen * shinLen),
    -1,
    1,
  );
  const kneeBend = Math.PI - Math.acos(cosKnee);
  return {
    hip: baseAngle + hipOffset,
    knee: -kneeBend,
    reachable,
  };
}

export interface SpringState {
  pos: number;
  vel: number;
}

/** Semi-implicit damped spring step with optional position clamp. */
export function stepSpring(
  state: SpringState,
  stiffness: number,
  damping: number,
  dt: number,
  min = -Infinity,
  max = Infinity,
): void {
  state.vel += (-stiffness * state.pos - damping * state.vel) * dt;
  state.pos += state.vel * dt;
  if (state.pos < min) {
    state.pos = min;
    if (state.vel < 0) state.vel = 0;
  } else if (state.pos > max) {
    state.pos = max;
    if (state.vel > 0) state.vel = 0;
  }
}

export interface BotPersonality {
  /** Animation speed multiplier (0.92..1.08). */
  tempo: number;
  /** Stride amplitude / posture width multiplier. */
  stride: number;
  /** Idle sway / breath / scan multiplier. */
  sway: number;
  /** Recoil kick multiplier. */
  recoil: number;
  /** Head/aim lead responsiveness. */
  aimLead: number;
  /** Death variant 0..1. */
  deathVariant: number;
}

/** Gives every BOT a stable but slightly different animation personality. */
export function createBotPersonality(rng: () => number = Math.random): BotPersonality {
  return {
    tempo: 0.92 + rng() * 0.16,
    stride: 0.93 + rng() * 0.14,
    sway: 0.8 + rng() * 0.45,
    recoil: 0.9 + rng() * 0.2,
    aimLead: 0.88 + rng() * 0.24,
    deathVariant: rng(),
  };
}

export interface BotStanceSpec {
  /** Locomotion stride/cadence multiplier for this weapon + class. */
  strideScale: number;
  /** Extra crouch (negative = taller) added to moving/idle stance. */
  crouch: number;
  /** Extra forward lean (positive) or upright posture (negative). */
  lean: number;
  /** Secondary-motion multiplier for idle/aim sway/tremble. */
  sway: number;
  /** Additional outward foot spacing in metres. */
  stanceWidth: number;
  /** How quickly torso/head lead the aim target. */
  headLead: number;
}

/**
 * Weapon- and class-specific procedural stance. Shared by the rig and its tests so
 * heavy weapons feel planted while recon/assault classes read more agile.
 */
export function computeBotStance(
  weaponId: WeaponId,
  classId?: TdmClassId | null,
): BotStanceSpec {
  const spec: BotStanceSpec = {
    strideScale: 1,
    crouch: 0,
    lean: 0,
    sway: 1,
    stanceWidth: 0.012,
    headLead: 1,
  };
  if (weaponId === 'lmg') {
    spec.strideScale *= 0.9;
    spec.crouch += 0.025;
    spec.lean += 0.015;
    spec.stanceWidth = Math.max(spec.stanceWidth, 0.05);
    spec.sway *= 0.8;
    spec.headLead *= 0.9;
  } else if (weaponId === 'sniper') {
    spec.strideScale *= 0.86;
    spec.crouch += 0.02;
    spec.stanceWidth = Math.max(spec.stanceWidth, 0.04);
    spec.sway *= 0.65;
    spec.headLead *= 1.05;
  } else if (weaponId === 'shotgun') {
    spec.strideScale *= 0.96;
    spec.crouch += 0.03;
    spec.lean += 0.025;
    spec.stanceWidth = Math.max(spec.stanceWidth, 0.035);
    spec.sway *= 0.9;
  } else if (weaponId === 'smg' || weaponId === 'pistol') {
    spec.strideScale *= 1.06;
    spec.crouch -= 0.01;
    spec.sway *= 0.95;
    spec.stanceWidth = 0.012;
  }
  if (classId === 'assault') {
    spec.lean += 0.02;
    spec.sway *= 1.05;
  } else if (classId === 'support') {
    spec.crouch += 0.015;
    spec.stanceWidth += 0.02;
    spec.sway *= 0.85;
    spec.strideScale *= 0.95;
  } else if (classId === 'recon') {
    spec.crouch += 0.015;
    spec.strideScale *= 1.03;
    spec.sway *= 0.8;
    spec.headLead *= 1.15;
  }
  return spec;
}
