import type { BotLane, Team } from '../types';
import type { SpawnDef } from './mapData';

export type TownSolidKind =
  | 'house'
  | 'castle'
  | 'ruin'
  | 'fountain'
  | 'crate'
  | 'barrel'
  | 'wall'
  | 'barricade';

export interface TownSolidDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: TownSolidKind;
  /** Optional base Y elevation (defaults to 0). */
  baseY?: number;
  /** Optional roof color index or awning style for houses. */
  variant?: number;
  /** Optional awning direction ('n' | 's' | 'e' | 'w'). */
  awning?: 'n' | 's' | 'e' | 'w';
  /** Optional bell tower flag for the NE castle church. */
  bellTower?: boolean;
}

export interface HealthPadDef {
  id: string;
  x: number;
  z: number;
  healAmount: number;
  cooldown: number;
}

/** Italian Town is upscaled 20% horizontally from the original 60x40m layout: 72x48m. */
export const ITALIAN_HALF_X = 36;
export const ITALIAN_HALF_Z = 24;
/** Navigation grid bounds, kept slightly inside the perimeter walls. */
export const ITALIAN_NAV_HALF_X = 35.6;
export const ITALIAN_NAV_HALF_Z = 23.6;

export const ITALIAN_CASTLE_HEIGHT = 1.6;

/** Castle courtyard high-ground footprint (NE corner). */
export const CASTLE_MIN_X = 15.6;
export const CASTLE_MAX_Z = -9.6;

/** Central piazza medallion. */
export const ITALIAN_PIAZZA = { x: 3.6, z: 0, radius: 6.72 } as const;

/**
 * Three wide stone staircases/ramps linking the NE castle courtyard (y = 1.6)
 * smoothly down to the town streets (y = 0). North ramp widened for 10v10 flows.
 */
export const CASTLE_RAMPS = {
  /** Main castle staircase facing SW toward the Central Piazza. */
  main: { minX: 8.4, maxX: 15.6, minZ: -13.92, maxZ: -9.84 },
  /** North flank ramp connecting North Ruins into the castle courtyard. */
  north: { minX: 7.2, maxX: 15.6, minZ: -19.9, maxZ: -16.2 },
  /** East castle gate staircase descending south into East Alley. */
  east: { minX: 20.4, maxX: 24.72, minZ: -9.6, maxZ: -2.4 },
} as const;

export const ITALIAN_HEALTH_PADS: HealthPadDef[] = [
  {
    id: 'piazza-medkit',
    x: -4.0,
    z: -0.5,
    healAmount: 45,
    cooldown: 15,
  },
];

/**
 * Walkable surface height for Italian Town.
 * SW harbor, central piazza, ruins, and alleys sit at y = 0;
 * NE castle courtyard sits at y = 1.6 with three smooth stone ramps.
 */
export function italianGroundHeightAt(x: number, z: number): number {
  if (x >= CASTLE_MIN_X && z <= CASTLE_MAX_Z) {
    return ITALIAN_CASTLE_HEIGHT;
  }
  const { main, north, east } = CASTLE_RAMPS;
  if (x >= main.minX && x < main.maxX && z >= main.minZ && z <= main.maxZ) {
    const t = (x - main.minX) / (main.maxX - main.minX);
    return Math.max(0, Math.min(ITALIAN_CASTLE_HEIGHT, t * ITALIAN_CASTLE_HEIGHT));
  }
  if (x >= north.minX && x < north.maxX && z >= north.minZ && z <= north.maxZ) {
    const t = (x - north.minX) / (north.maxX - north.minX);
    return Math.max(0, Math.min(ITALIAN_CASTLE_HEIGHT, t * ITALIAN_CASTLE_HEIGHT));
  }
  if (x >= east.minX && x <= east.maxX && z > east.minZ && z <= east.maxZ) {
    const t = (east.maxZ - z) / (east.maxZ - east.minZ);
    return Math.max(0, Math.min(ITALIAN_CASTLE_HEIGHT, t * ITALIAN_CASTLE_HEIGHT));
  }
  return 0;
}

function makeItalianSolids(): TownSolidDef[] {
  const out: TownSolidDef[] = [];
  const add = (def: TownSolidDef) => out.push(def);

  // -------------------------------------------------------------------------
  // 1. West Harbor & Port Passage buildings (Spawn A cover & north flank)
  //    No in-map canal pools: the ground stays clean stone paving.
  // -------------------------------------------------------------------------
  add({ x: -33.12, z: 2.16, w: 5.28, d: 13.44, h: 6.2, kind: 'house', variant: 0, awning: 'e' });
  add({ x: -26.64, z: -18.24, w: 10.56, d: 7.68, h: 6.4, kind: 'house', variant: 1, awning: 's' });
  add({ x: -20.16, z: 3.84, w: 6.24, d: 7.2, h: 5.4, kind: 'house', variant: 2, awning: 'e' });
  add({ x: -21.12, z: -6.96, w: 7.2, d: 5.76, h: 5.6, kind: 'house', variant: 0, awning: 's' });
  // Harbor warehouse & quay cover protecting Blue Spawn A
  add({ x: -17.04, z: 13.68, w: 4.08, d: 6.72, h: 4.2, kind: 'house', variant: 1 });

  // -------------------------------------------------------------------------
  // 2. Central Town & Piazza (sightline blockers + octagonal fountain, half-cover 0.92m)
  //    Two north-central houses are separated by a clean ~4m lane to North Ruins.
  // -------------------------------------------------------------------------
  add({ x: -6.3, z: -6.3, w: 5.0, d: 5.6, h: 6.0, kind: 'house', variant: 2, awning: 's' });
  add({ x: 2.6, z: -9.4, w: 4.8, d: 4.6, h: 5.8, kind: 'house', variant: 0, awning: 's' });
  add({ x: 3.6, z: 0, w: 3.48, d: 3.48, h: 0.92, kind: 'fountain' });
  add({ x: -8.52, z: 11.04, w: 4.8, d: 5.52, h: 5.4, kind: 'house', variant: 1, awning: 'e' });
  add({ x: 5.04, z: 9.84, w: 6.24, d: 4.8, h: 5.6, kind: 'house', variant: 2, awning: 'n' });

  // -------------------------------------------------------------------------
  // 3. North Ruins (ancient stone walls & half-cover crates)
  // -------------------------------------------------------------------------
  add({ x: -2.64, z: -16.32, w: 5.28, d: 1.2, h: 1.85, kind: 'ruin' });
  add({ x: 3.84, z: -19.44, w: 5.04, d: 1.2, h: 2.3, kind: 'ruin' });
  add({ x: -10.32, z: -20.16, w: 3.6, d: 2.64, h: 2.8, kind: 'ruin' });
  add({ x: -5.76, z: -20.16, w: 1.92, d: 1.32, h: 0.98, kind: 'crate' });

  // -------------------------------------------------------------------------
  // 4. East Alley & South-East Town (CQC corridor)
  // -------------------------------------------------------------------------
  add({ x: 13.68, z: 3.36, w: 5.52, d: 6.72, h: 5.8, kind: 'house', variant: 0, awning: 'e' });
  add({ x: 32.16, z: 2.88, w: 6.96, d: 12.72, h: 6.2, kind: 'house', variant: 1, awning: 'w' });
  add({ x: 30.96, z: 15.12, w: 8.88, d: 7.44, h: 5.8, kind: 'house', variant: 2 });
  add({ x: 23.28, z: 19.2, w: 6.48, d: 6.0, h: 5.4, kind: 'house', variant: 0, awning: 'n' });

  // -------------------------------------------------------------------------
  // 5. NE Castle Courtyard (Red Spawn B, church bell tower & curtain walls)
  // -------------------------------------------------------------------------
  add({
    x: 29.28,
    z: -18.0,
    w: 8.64,
    d: 7.44,
    h: 7.2,
    baseY: ITALIAN_CASTLE_HEIGHT,
    kind: 'house',
    variant: 1,
    bellTower: true,
  });
  // Castle curtain walls & gatehouse towers bordering the elevated courtyard
  add({ x: 15.6, z: -21.84, w: 1.8, d: 3.84, h: 4.8, kind: 'castle' });
  add({ x: 15.6, z: -15.15, w: 2.88, d: 1.7, h: 5.8, kind: 'castle' });
  add({ x: 17.88, z: -9.24, w: 4.56, d: 1.8, h: 4.8, kind: 'castle' });
  add({ x: 30.24, z: -9.24, w: 10.56, d: 1.8, h: 5.0, kind: 'castle' });

  // -------------------------------------------------------------------------
  // 6. Tactical half-cover (strictly 0.92m ~ 1.02m, below 1.6m camera eye height)
  //    & solid road-end barricades (>= 2.5m tall)
  // -------------------------------------------------------------------------
  // Spawn A harbor cover
  add({ x: -21.6, z: 12.24, w: 1.92, d: 1.68, h: 0.98, kind: 'crate' });
  add({ x: -29.04, z: 13.68, w: 1.68, d: 2.16, h: 0.96, kind: 'barrel' });
  // West Port Passage combat zone
  add({ x: -13.92, z: -5.04, w: 1.92, d: 1.92, h: 1.0, kind: 'crate' });
  add({ x: -15.36, z: -9.36, w: 1.68, d: 1.68, h: 0.96, kind: 'barrel' });
  // North crossing replacement cover (old canal bridge area)
  add({ x: -9.0, z: -12.8, w: 2.0, d: 1.4, h: 0.98, kind: 'crate' });
  // Central Piazza cover
  add({ x: -0.72, z: -2.16, w: 1.8, d: 1.8, h: 0.98, kind: 'crate' });
  add({ x: 7.92, z: 3.12, w: 1.8, d: 1.8, h: 0.96, kind: 'barrel' });
  add({ x: 1.44, z: 5.04, w: 2.16, d: 1.44, h: 0.95, kind: 'crate' });
  // East Alley combat zone cover
  add({ x: 19.2, z: 5.52, w: 1.8, d: 1.8, h: 1.0, kind: 'crate' });
  add({ x: 23.76, z: 10.32, w: 1.68, d: 1.68, h: 0.96, kind: 'barrel' });
  // South waterfront cover
  add({ x: -4.08, z: 20.16, w: 2.16, d: 1.44, h: 0.96, kind: 'crate' });
  add({ x: 9.84, z: 21.12, w: 1.8, d: 1.68, h: 0.96, kind: 'barrel' });
  // South-East replacement cover (old canal bridge area)
  add({ x: 15.8, z: 16.2, w: 1.6, d: 1.6, h: 0.95, kind: 'crate' });
  // Road-end physical barricades (>= 2.5m tall, solid stone rubble + iron gate/timber)
  add({ x: -34.32, z: -10.32, w: 2.16, d: 4.08, h: 2.7, kind: 'barricade' });
  add({ x: 30.2, z: 22.4, w: 4.32, d: 1.44, h: 2.7, kind: 'barricade' });

  return out;
}

export const ITALIAN_SOLIDS: TownSolidDef[] = makeItalianSolids();

/** Blue spawns along the SW Harbor quay, spread toward center for fairer rotations. */
export const ITALIAN_BLUE_SPAWNS: SpawnDef[] = [
  { x: -22.0, z: 19.0 },
  { x: -19.5, z: 19.0 },
  { x: -17.0, z: 19.0 },
  { x: -14.7, z: 19.0 },
  { x: -13.0, z: 19.0 },
  { x: -22.0, z: 21.0 },
  { x: -19.5, z: 21.0 },
  { x: -17.0, z: 21.0 },
  { x: -14.7, z: 21.0 },
  { x: -13.0, z: 21.0 },
];

/** Red spawns in NE Castle Courtyard (elevated y = 1.6), facing SW. */
export const ITALIAN_RED_SPAWNS: SpawnDef[] = [
  { x: 18.72, z: -18.48 },
  { x: 20.88, z: -19.92 },
  { x: 23.04, z: -18.48 },
  { x: 19.68, z: -15.84 },
  { x: 22.08, z: -15.12 },
  { x: 23.76, z: -12.96 },
  { x: 18.96, z: -12.48 },
  { x: 21.12, z: -12.24 },
  { x: 22.32, z: -21.12 },
  { x: 18.48, z: -20.64 },
];

export const ITALIAN_TEAM_SPAWNS: Record<Team, SpawnDef[]> = {
  blue: ITALIAN_BLUE_SPAWNS,
  red: ITALIAN_RED_SPAWNS,
};

export function italianSpawnYaw(team: Team): number {
  // Forward convention is (-sin(yaw), -cos(yaw)): blue SW faces NE, red NE faces SW.
  return team === 'blue' ? -0.78 : 2.36;
}

/**
 * Tactical goal rectangles for bots on Italian Town so squads fight across
 * Port Passage / North Ruins ('west'), Central Piazza ('mid'), and South Bridge / East Alley ('east').
 */
export function italianBotGoalRect(
  team: Team,
  lane: BotLane,
  isSniper: boolean,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (isSniper) {
    if (team === 'blue') {
      return { minX: -26.4, maxX: -7.2, minZ: 4.8, maxZ: 20.4 };
    }
    return { minX: 16.8, maxX: 26.4, minZ: -20.4, maxZ: -10.8 };
  }
  if (lane === 'west') {
    // North flank: Port Passage <-> North Ruins
    return team === 'blue'
      ? { minX: -14.4, maxX: 13.2, minZ: -21.6, maxZ: -10.8 }
      : { minX: -28.8, maxX: -9.6, minZ: -13.2, maxZ: 8.4 };
  }
  if (lane === 'east') {
    // South flank: Quay <-> East Alley
    return team === 'blue'
      ? { minX: 15.6, maxX: 26.4, minZ: -6.0, maxZ: 14.4 }
      : { minX: -14.4, maxX: 18.0, minZ: 13.2, maxZ: 21.6 };
  }
  // Mid lane: Central Piazza fountain battle
  return { minX: -4.8, maxX: 10.8, minZ: -4.8, maxZ: 6.0 };
}
