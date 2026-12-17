import type { Team } from '../types';

export type ObstacleKind = 'crate' | 'ice' | 'snow' | 'pillar';

export interface ObstacleDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: ObstacleKind;
}

export interface SpawnDef {
  x: number;
  z: number;
}

/** Half extents of the walkable arena floor. Perimeter walls start at these planes. */
export const ARENA_HALF_X = 30;
export const ARENA_HALF_Z = 20;
export const WALL_THICKNESS = 2.4;

export const PLATFORM_HALF = 4;
export const PLATFORM_HEIGHT = 1;
export const RAMP_HALF_WIDTH = 1.6;
export const RAMP_OUTER = 8.6;
export const RAMP_RUN = RAMP_OUTER - PLATFORM_HALF;

/** Half cover stays in the 0.9–1.05 m band so a standing player can see and shoot over it. */
export const HALF_COVER_HEIGHT = 1.0;
/** How far below a low cover's top the feet may be to step/vault onto it while airborne. */
export const JUMPABLE_COVER_STEP_TOLERANCE = 0.2;

export const NAV_CELL = 0.8;
export const NAV_X_MIN = -29.6;
export const NAV_Z_MIN = -19.2;
export const NAV_COLS = 75;
export const NAV_ROWS = 49;
export const NAV_CLEARANCE = 0.46;
export const NAV_MAX_STEP = 0.34;

export const PLAYER_START_GROUND_Y = 0;

function mirrorZ(v: number): number {
  return -v;
}

/**
 * All cover is mirrored across both axes so both squads get identical layouts.
 * Coordinates are x (east/west), z (north/south); blue spawns at +z, red at -z.
 */
function makeObstacles(): ObstacleDef[] {
  const out: ObstacleDef[] = [];
  const add = (x: number, z: number, w: number, d: number, h: number, kind: ObstacleKind) => {
    out.push({ x, z, w, d, h, kind });
  };

  // Snow bunkers just in front of each spawn, with a gap in the middle.
  for (const z of [14.0, -14.0]) {
    add(-5.3, z, 5.4, 0.7, HALF_COVER_HEIGHT, 'snow');
    add(5.3, z, 5.4, 0.7, HALF_COVER_HEIGHT, 'snow');
  }

  // The central ice bastion sits on top of the plateau and breaks the direct spawn-to-spawn
  // sightline through the middle of the map.
  add(0, 0, 4.8, 2.4, 4.0, 'ice');

  // Low crates that frame the central lane without blocking the ramps.
  for (const z of [11.5, -11.5]) {
    add(-4.8, z, 2.0, 2.0, HALF_COVER_HEIGHT, 'crate');
    add(4.8, z, 2.0, 2.0, HALF_COVER_HEIGHT, 'crate');
  }

  // Tall ice walls flanking the central platform.
  for (const x of [-8.2, 8.2]) {
    add(x, 0, 1.0, 5.2, 2.2, 'ice');
  }

  // Uniform super-tall ice pillars in the side lanes (same ice material as the center bastion).
  for (const x of [-13.2, 13.2]) {
    for (const z of [5.8, -5.8]) {
      add(x, z, 2.4, 2.4, 18.0, 'pillar');
    }
  }

  // Low snow walls across the wide lanes, forcing decision points.
  for (const x of [-17.2, 17.2]) {
    for (const z of [12.4, -12.4]) {
      add(x, z, 4.0, 0.8, HALF_COVER_HEIGHT, 'snow');
    }
  }

  // Crystal pillars in the outer lanes.
  for (const x of [-22, 22]) {
    add(x, 0, 1.5, 1.5, 2.9, 'pillar');
  }

  // Outer-lane half cover.
  for (const x of [-26, 26]) {
    for (const z of [5.8, -5.8]) {
      add(x, z, 2.0, 2.4, HALF_COVER_HEIGHT, 'crate');
    }
  }

  // Small half-cover stacks near the spawn-side corners.
  for (const x of [-25.6, 25.6]) {
    for (const z of [14.6, -14.6]) {
      add(x, z, 1.6, 1.6, HALF_COVER_HEIGHT, 'crate');
    }
  }

  return out;
}

export const OBSTACLES: ObstacleDef[] = makeObstacles();

const BLUE_SPAWN_COORDS: SpawnDef[] = [
  { x: -6.4, z: 18.2 },
  { x: -4.8, z: 19.0 },
  { x: -3.2, z: 18.2 },
  { x: -1.6, z: 19.1 },
  { x: 0, z: 18.2 },
  { x: 1.6, z: 19.1 },
  { x: 3.2, z: 18.2 },
  { x: 4.8, z: 19.0 },
  { x: 6.4, z: 18.2 },
  { x: 0, z: 19.3 },
];

export const BLUE_SPAWNS: SpawnDef[] = BLUE_SPAWN_COORDS;
export const RED_SPAWNS: SpawnDef[] = BLUE_SPAWN_COORDS.map((s) => ({ x: s.x, z: mirrorZ(s.z) }));

export const TEAM_SPAWNS: Record<Team, SpawnDef[]> = {
  blue: BLUE_SPAWNS,
  red: RED_SPAWNS,
};

export const TEAM_SIDES: Record<Team, 1 | -1> = { blue: 1, red: -1 };

export function spawnYaw(team: Team): number {
  return team === 'blue' ? 0 : Math.PI;
}

/** Walkable surface height at a point. Includes the central plateau and its ramps. */
export function groundHeightAt(x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax <= PLATFORM_HALF && az <= PLATFORM_HALF) return PLATFORM_HEIGHT;
  if (ax <= RAMP_HALF_WIDTH && az > PLATFORM_HALF && az <= RAMP_OUTER) {
    const t = (RAMP_OUTER - az) / RAMP_RUN;
    return Math.max(0, Math.min(PLATFORM_HEIGHT, t * PLATFORM_HEIGHT));
  }
  return 0;
}

export function clampToArena(x: number, z: number, radius: number): { x: number; z: number } {
  return {
    x: Math.max(-ARENA_HALF_X + radius, Math.min(ARENA_HALF_X - radius, x)),
    z: Math.max(-ARENA_HALF_Z + radius, Math.min(ARENA_HALF_Z - radius, z)),
  };
}

/** Nav cells inside the arena center points, with the outer walls kept clear. */
export function navCellCenter(i: number, j: number): { x: number; z: number } {
  return { x: NAV_X_MIN + i * NAV_CELL, z: NAV_Z_MIN + j * NAV_CELL };
}

export function navIndexAt(x: number, z: number): { i: number; j: number } {
  return {
    i: Math.round((x - NAV_X_MIN) / NAV_CELL),
    j: Math.round((z - NAV_Z_MIN) / NAV_CELL),
  };
}

/** Points the bots consider "interesting" in each attack direction. */
export const LANE_CENTERS = [-21, 0, 21] as const;
