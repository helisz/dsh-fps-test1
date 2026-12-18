/**
 * Shared procedural animation math for humanoid BOTs and zombies.
 * Kept pure so gait, leg IK and springs can be unit-tested without Three.js scenes.
 */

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
