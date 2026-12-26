import type { BotLane, Team } from '../types';
import type { SpawnDef } from './mapData';
import { CASTLE_TOWER_CIRCLES } from './castleColliders';

/**
 * DE_CASTLE (Castle Defense) — 50m x 50m asymmetric TDM map.
 *
 * Coordinate convention: game x = Blender x (east +), game z = -Blender y
 * (so north = -z, south = +z), y = up. Spawns/bomb sites were converted from
 * blender/de_castle/layout.json with the same mapping.
 */

/** Playable half extent (bounds clamp keeps players inside the 50x50 footprint). */
export const CASTLE_HALF = 24.8;
/** Navigation grid half extent. */
export const CASTLE_NAV_HALF = 24.8;
export const CASTLE_NAV_CELL = 0.8;

/** Wall-walk height of the north rampart. */
export const CASTLE_RAMPART_Y = 4.6;
/** A-site raised stone platform height. */
export const CASTLE_A_PLATFORM_Y = 0.95;
/** Dry moat floor height. */
export const CASTLE_MOAT_Y = -1.7;

/** Blue = CT (north-west terrace) */
export const CASTLE_BLUE_SPAWNS: SpawnDef[] = [
  { x: -22.4, z: -19.2 },
  { x: -23.2, z: -20.6 },
  { x: -22.0, z: -21.6 },
  { x: -23.4, z: -22.8 },
  { x: -22.6, z: -24.0 },
  { x: -23.6, z: -19.8 },
  { x: -24.2, z: -22.0 },
  { x: -21.9, z: -18.2 },
  { x: -23.8, z: -23.8 },
  { x: -24.0, z: -21.0 },
];

/** Red = T (south-east terrace) */
export const CASTLE_RED_SPAWNS: SpawnDef[] = [
  { x: 21.6, z: 22.4 },
  { x: 22.5, z: 21.5 },
  { x: 23.5, z: 20.8 },
  { x: 21.2, z: 24.0 },
  { x: 23.0, z: 23.4 },
  { x: 24.1, z: 22.2 },
  { x: 22.0, z: 20.0 },
  { x: 23.9, z: 23.6 },
  { x: 21.7, z: 19.3 },
  { x: 23.8, z: 19.5 },
];

export const CASTLE_TEAM_SPAWNS: Record<Team, SpawnDef[]> = {
  blue: CASTLE_BLUE_SPAWNS,
  red: CASTLE_RED_SPAWNS,
};

/** Bomb-site landmarks (A = NE courtyard, B = SW vaulted hall) — used as TDM landmarks / minimap labels. */
export const CASTLE_SITES = {
  a: { x: 13.4, z: -10.6 },
  b: { x: -12.9, z: 9.0 },
} as const;

/** Fallback spawn yaw (facing convention matches the rest of the game: forward = (-sin yaw, -cos yaw)). */
export function castleSpawnYaw(team: Team): number {
  // Blue CT (NW) faces south-east toward the T terrace; Red T (SE) faces north-west.
  return team === 'blue' ? -2.356 : 0.785;
}

/**
 * Walkable surface height at (x, z) in game space.
 *
 * Order matters: A platform / steps, rampart stairs, north wall walk,
 * bridges, moat rubble ramps, then the dry moat trench, else 0.
 */
export function castleGroundHeightAt(x: number, z: number): number {
  // A-site raised platform (Blender x[13.8,17], y[12.8,17] -> game z[-17,-12.8]) and its two south steps.
  if (x >= 13.8 && x <= 17.0 && z >= -17.0 && z <= -12.8) return CASTLE_A_PLATFORM_Y;
  if (x >= 14.4 && x <= 16.4) {
    if (z > -12.8 && z < -12.5) return 0.62;
    if (z >= -12.5 && z <= -12.2) return 0.3;
  }

  // Two rampart stairs (Blender y 10.8 -> 17.0 becomes game z -10.8 -> -17.0, 0 -> 4.6m).
  if (z <= -10.8 && z >= -17.0) {
    const t = Math.max(0, Math.min(1, (-10.8 - z) / 6.2));
    if ((x >= -8.0 && x <= -5.6) || (x >= 10.5 && x <= 12.9)) {
      return CASTLE_RAMPART_Y * t;
    }
  }

  // North wall walkway top.
  if (x >= -18.5 && x <= 18.5 && z >= -18.5 && z <= -17.0) return CASTLE_RAMPART_Y;

  // Bridges and stone bridge stub across the dry moat (deck level 0).
  if (x >= -21.0 && x <= -18.5 && z >= -13.7 && z <= -11.5) return 0; // CT west bridge
  if (x >= -21.0 && x <= -18.5 && z >= -6.85 && z <= -4.35) return 0; // Main Gate bridge stub
  if (x >= 0.4 && x <= 3.6 && z >= 18.5 && z <= 21.0) return 0; // South gatehouse bridge
  if (x >= 18.5 && x <= 21.0 && z >= -0.3 && z <= 2.3) return 0; // East wooden bridge

  // Rubble ramps out of the dry moat.
  if (x >= -12.8 && x <= -10.8 && z >= 18.5 && z <= 21.0) {
    return CASTLE_MOAT_Y * ((21.0 - z) / 2.5); // south ramp: 0 at z=21 -> -1.7 at z=18.5
  }
  if (z >= 13.0 && z <= 15.0 && x >= -21.0 && x <= -18.5) {
    return CASTLE_MOAT_Y * ((x + 21.0) / 2.5); // west ramp: 0 at x=-21 -> -1.7 at x=-18.5
  }
  if (z >= -13.0 && z <= -11.0 && x >= 18.5 && x <= 21.0) {
    return CASTLE_MOAT_Y * ((21.0 - x) / 2.5); // east ramp: 0 at x=21 -> -1.7 at x=18.5
  }

  // Dry moat trench floor (west / east / south strips).
  if (
    (x >= -21.0 && x <= -18.5 && z >= -18.5 && z <= 21.0) ||
    (x >= 18.5 && x <= 21.0 && z >= -18.5 && z <= 21.0) ||
    (z >= 18.5 && z <= 21.0 && x >= -18.5 && x <= 18.5)
  ) {
    return CASTLE_MOAT_Y;
  }

  return 0;
}

/**
 * Bot navigation exclusion: keep bots off the dry moat, the rampart stairs/walkway
 * and the A-site platform (all are player-only routes / unreachable by the 0.34m nav step rule).
 */
/** Circle collision against round towers (exact footprint vs the conservative bullet ray boxes). */
export function castleClearOfTowerCircles(
  x: number,
  z: number,
  clearance: number,
  feetY = 0,
): boolean {
  for (const c of CASTLE_TOWER_CIRCLES) {
    if (feetY + 1.8 < c.minY || feetY > c.maxY) continue;
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = c.r + clearance;
    if (dx * dx + dz * dz < rr * rr) return false;
  }
  return true;
}

/** Push a circle (player/bot) out of round tower footprints. */
export function resolveCastleTowerCircles(
  x: number,
  z: number,
  radius: number,
  feetY = 0,
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let iter = 0; iter < 2; iter++) {
    for (const c of CASTLE_TOWER_CIRCLES) {
      if (feetY + 1.8 < c.minY || feetY > c.maxY) continue;
      const dx = px - c.x;
      const dz = pz - c.z;
      const minD = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-5) {
        px = c.x + minD;
        pz = c.z;
      } else {
        const push = minD / d;
        px = c.x + dx * push;
        pz = c.z + dz * push;
      }
    }
  }
  return { x: px, z: pz };
}

export function castleNavExtraBlocked(x: number, z: number): boolean {
  for (const c of CASTLE_TOWER_CIRCLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = c.r + 0.48;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  const h = castleGroundHeightAt(x, z);
  if (h < -0.6 || h > 0.6) return true;
  if (z >= -18.5 && z <= -10.8) {
    if (x >= -8.0 && x <= -5.6) return true; // stair 1 (well courtyard)
    if (x >= 10.5 && x <= 12.9) return true; // stair 2 (A courtyard)
    if (z <= -17.0 && x >= -18.5 && x <= 18.5) return true; // rampart walkway
  }
  return false;
}

/**
 * Bot lane goal rectangles (same contested regions for both teams; team-specific sniper spots).
 * west = Bombsite B vaulted hall, mid = Middle + Well courtyard, east = A courtyard + east lane.
 */
export function castleBotGoalRect(
  team: Team,
  lane: BotLane,
  isSniper: boolean,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (isSniper) {
    return team === 'blue'
      ? { minX: -7.0, maxX: 8.2, minZ: -15.4, maxZ: -8.8 } // Well Courtyard
      : { minX: 10.2, maxX: 16.2, minZ: -15.8, maxZ: -4.0 }; // A Courtyard
  }
  if (lane === 'west') {
    return { minX: -16.0, maxX: -9.6, minZ: 1.4, maxZ: 16.2 }; // Bombsite B hall
  }
  if (lane === 'east') {
    return { minX: 10.2, maxX: 16.2, minZ: -15.8, maxZ: 12.0 }; // A courtyard + east lane
  }
  return { minX: -7.0, maxX: 8.2, minZ: -15.4, maxZ: 6.2 }; // Middle + Well courtyard
}

// ---------------------------------------------------------------------------
// Minimap outline data (game coordinates; rects are {x, z, w, d} centered).
// ---------------------------------------------------------------------------
export interface CastleMapRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface CastleMapCircle {
  x: number;
  z: number;
  r: number;
}

export const CASTLE_MINIMAP = {
  half: 25,
  moat: [
    { x: -19.75, z: 1.25, w: 2.5, d: 39.5 },
    { x: 19.75, z: 1.25, w: 2.5, d: 39.5 },
    { x: 0, z: 19.75, w: 37, d: 2.5 },
  ] as CastleMapRect[],
  bridges: [
    { x: -19.75, z: -12.6, w: 2.5, d: 2.2 }, // CT west bridge
    { x: -19.75, z: -5.6, w: 2.5, d: 2.5 }, // Main Gate stub
    { x: 2, z: 19.75, w: 3.2, d: 2.5 }, // South gatehouse
    { x: 19.75, z: 1.0, w: 2.5, d: 2.6 }, // East wooden bridge
  ] as CastleMapRect[],
  walls: [
    // north wall
    { x: 0, z: -17.75, w: 37, d: 1.5 },
    // west wall (two segments around CT gate)
    { x: -17.75, z: -16.1, w: 1.5, d: 4.8 },
    { x: -17.75, z: 3.5, w: 1.5, d: 15.0 },
    // east wall (two segments around east gate)
    { x: 17.75, z: -9.4, w: 1.5, d: 18.2 },
    { x: 17.75, z: 10.4, w: 1.5, d: 16.2 },
    // south wall (two segments around gatehouse)
    { x: -9.05, z: 17.75, w: 18.9, d: 1.5 },
    { x: 11.05, z: 17.75, w: 14.9, d: 1.5 },
    // B hall east + north
    { x: -8.5, z: 4.8, w: 0.8, d: 8.8 },
    { x: -8.5, z: 14.5, w: 0.8, d: 5.0 },
    { x: -15.57, z: 0, w: 2.85, d: 0.8 },
    { x: -9.92, z: 0, w: 2.85, d: 0.8 },
    // divider west (NW courtyard <-> middle / well)
    { x: -8.5, z: -15.7, w: 0.8, d: 2.6 },
    { x: -8.5, z: -9.0, w: 0.8, d: 5.2 },
    { x: -8.5, z: -1.8, w: 0.8, d: 3.6 },
    // divider east (A / east lane)
    { x: 9.5, z: -14.7, w: 0.8, d: 4.6 },
    { x: 9.5, z: -7.5, w: 0.8, d: 4.2 },
    { x: 9.5, z: 4.05, w: 0.8, d: 13.3 },
    { x: 9.5, z: 15.55, w: 0.8, d: 2.9 },
    // A south wall
    { x: 9.95, z: -3.0, w: 0.9, d: 0.8 },
    { x: 14.05, z: -3.0, w: 0.9, d: 0.8 },
    // transverse inner gate wall
    { x: -4.15, z: 13.6, w: 8.7, d: 0.9 },
    { x: 6.65, z: 13.6, w: 5.7, d: 0.9 },
    // well/middle arch wall
    { x: -5.25, z: -8.2, w: 6.5, d: 0.7 },
    { x: 6.25, z: -8.2, w: 6.5, d: 0.7 },
    // crypt tunnel west wall
    { x: 14.25, z: 0, w: 0.5, d: 6.0 },
    // stair parapets
    { x: -5.5, z: -13.9, w: 0.26, d: 6.2 },
    { x: 13.27, z: -13.9, w: 0.26, d: 6.2 },
  ] as CastleMapRect[],
  towers: [
    { x: -18.5, z: -18.5, r: 2.55 },
    { x: 18.5, z: -18.5, r: 2.55 },
    { x: -18.5, z: 18.5, r: 2.55 },
    { x: 18.5, z: 18.5, r: 2.55 },
    { x: -19.2, z: -2.75, r: 1.9 },
    { x: -19.2, z: -8.45, r: 1.9 },
    { x: -19.2, z: -10.55, r: 1.32 },
    { x: -19.2, z: -14.65, r: 1.32 },
    { x: -1.2, z: 19.2, r: 1.75 },
    { x: 5.2, z: 19.2, r: 1.75 },
    { x: 19.2, z: 3.35, r: 1.25 },
    { x: 19.2, z: -1.35, r: 1.25 },
  ] as CastleMapCircle[],
  zones: [
    { x: -12.95, z: 8.7, w: 8.1, d: 16.6 }, // B hall
    { x: 13.45, z: -10.2, w: 7.1, d: 13.6 }, // A courtyard
    { x: 0.5, z: -12.78, w: 17.2, d: 8.45 }, // Well courtyard
    { x: 0.5, z: 0.0, w: 17.2, d: 15.8 }, // Middle
    { x: 13.45, z: 7.0, w: 7.1, d: 20.0 }, // East lane
    { x: -12.95, z: -8.7, w: 8.1, d: 16.6 }, // NW courtyard
    { x: 0.5, z: 10.53, w: 17.2, d: 5.25 }, // South approach
    { x: 0.5, z: 15.53, w: 17.2, d: 2.95 }, // Vestibule
    { x: 23.55, z: 6.3, w: 2.7, d: 5.0 }, // Blacksmith
  ] as CastleMapRect[],
  platforms: [
    { x: 15.4, z: -14.9, w: 3.2, d: 4.2 }, // A raised platform
  ] as CastleMapRect[],
  circles: [
    { x: 1.2, z: -13.4, r: 0.95 }, // Well
    { x: 13.2, z: -10.8, r: 0.8 }, // A basin
  ] as CastleMapCircle[],
};
