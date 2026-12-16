import type { BotLane, Team } from '../types';
import type { SpawnDef } from './mapData';

export type TownSolidKind =
  | 'house'
  | 'castle'
  | 'ruin'
  | 'fountain'
  | 'canal'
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

export const ITALIAN_CASTLE_HEIGHT = 1.6;

/** Castle courtyard high-ground footprint (NE corner). */
export const CASTLE_MIN_X = 13.0;
export const CASTLE_MAX_Z = -8.0;

/**
 * Three wide stone staircases/ramps linking the NE castle courtyard (y = 1.6)
 * smoothly down to the town streets (y = 0).
 */
export const CASTLE_RAMPS = {
  /** Main castle staircase facing SW toward the Central Piazza. */
  main: { minX: 7.0, maxX: 13.0, minZ: -11.6, maxZ: -8.2 },
  /** North flank ramp connecting North Ruins into the castle courtyard. */
  north: { minX: 7.0, maxX: 13.0, minZ: -16.6, maxZ: -13.8 },
  /** East castle gate staircase descending south into East Alley. */
  east: { minX: 17.0, maxX: 20.6, minZ: -8.0, maxZ: -2.0 },
} as const;

export const ITALIAN_HEALTH_PADS: HealthPadDef[] = [
  {
    id: 'west-market-medkit',
    x: -12.2,
    z: 3.6,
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
  // 1. Shallow Mediterranean canal (wadeable VisualOnly water — no invisible barrier)
  //    Crossed by 3 wide stone bridges (North/Port, Central Piazza, South Canal).
  // -------------------------------------------------------------------------
  add({ x: -7.5, z: -5.8, w: 3.8, d: 6.8, h: 0.08, kind: 'canal' });
  add({ x: -2.6, z: 7.4, w: 3.8, d: 8.2, h: 0.08, kind: 'canal' });
  add({ x: 5.4, z: 13.6, w: 11.4, d: 3.6, h: 0.08, kind: 'canal' });

  // -------------------------------------------------------------------------
  // 2. West Harbor & Port Passage buildings (Spawn A cover & north flank)
  // -------------------------------------------------------------------------
  add({ x: -27.6, z: 1.8, w: 4.4, d: 11.2, h: 6.2, kind: 'house', variant: 0, awning: 'e' });
  add({ x: -22.2, z: -15.2, w: 8.8, d: 6.4, h: 6.4, kind: 'house', variant: 1, awning: 's' });
  add({ x: -16.8, z: 3.2, w: 5.2, d: 6.0, h: 5.4, kind: 'house', variant: 2, awning: 'e' });
  add({ x: -17.6, z: -5.8, w: 6.0, d: 4.8, h: 5.6, kind: 'house', variant: 0, awning: 's' });
  // Harbor warehouse & quay cover wall protecting Blue Spawn A
  add({ x: -14.2, z: 11.4, w: 3.4, d: 5.6, h: 4.2, kind: 'house', variant: 1 });

  // -------------------------------------------------------------------------
  // 3. Central Town & Piazza (sightline blockers + octagonal fountain, half-cover 0.92m)
  // -------------------------------------------------------------------------
  add({ x: -1.4, z: -5.2, w: 5.8, d: 4.8, h: 6.0, kind: 'house', variant: 2, awning: 's' });
  add({ x: 3.6, z: -7.6, w: 5.4, d: 3.8, h: 5.8, kind: 'house', variant: 0, awning: 's' });
  add({ x: 3.0, z: 0.0, w: 2.9, d: 2.9, h: 0.92, kind: 'fountain' });
  add({ x: -7.6, z: 9.2, w: 4.0, d: 4.6, h: 5.4, kind: 'house', variant: 1, awning: 'e' });
  add({ x: 4.2, z: 8.2, w: 5.2, d: 4.0, h: 5.6, kind: 'house', variant: 2, awning: 'n' });

  // -------------------------------------------------------------------------
  // 4. North Ruins (ancient stone walls & half-cover crates)
  // -------------------------------------------------------------------------
  add({ x: -2.2, z: -13.6, w: 4.4, d: 1.0, h: 1.85, kind: 'ruin' });
  add({ x: 3.2, z: -16.2, w: 4.2, d: 1.0, h: 2.3, kind: 'ruin' });
  add({ x: -8.6, z: -16.8, w: 3.0, d: 2.2, h: 2.8, kind: 'ruin' });
  add({ x: -4.8, z: -16.8, w: 1.6, d: 1.1, h: 0.98, kind: 'crate' });

  // -------------------------------------------------------------------------
  // 5. East Alley & South-East Town (CQC corridor)
  // -------------------------------------------------------------------------
  add({ x: 11.4, z: 2.8, w: 4.6, d: 5.6, h: 5.8, kind: 'house', variant: 0, awning: 'e' });
  add({ x: 26.8, z: 2.4, w: 5.8, d: 10.6, h: 6.2, kind: 'house', variant: 1, awning: 'w' });
  add({ x: 25.8, z: 12.6, w: 7.4, d: 6.2, h: 5.8, kind: 'house', variant: 2 });
  add({ x: 19.0, z: 16.0, w: 5.4, d: 5.0, h: 5.4, kind: 'house', variant: 0, awning: 'n' });

  // -------------------------------------------------------------------------
  // 6. NE Castle Courtyard (Red Spawn B, church bell tower & curtain walls)
  // -------------------------------------------------------------------------
  add({
    x: 24.4,
    z: -15.0,
    w: 7.2,
    d: 6.2,
    h: 7.2,
    baseY: ITALIAN_CASTLE_HEIGHT,
    kind: 'house',
    variant: 1,
    bellTower: true,
  });
  // Castle curtain walls & gatehouse towers bordering the elevated courtyard
  add({ x: 13.0, z: -18.2, w: 1.5, d: 3.2, h: 4.8, kind: 'castle' });
  add({ x: 13.0, z: -12.7, w: 2.4, d: 1.9, h: 5.8, kind: 'castle' });
  add({ x: 14.9, z: -7.7, w: 3.8, d: 1.5, h: 4.8, kind: 'castle' });
  add({ x: 25.2, z: -7.7, w: 8.8, d: 1.5, h: 5.0, kind: 'castle' });

  // -------------------------------------------------------------------------
  // 7. Tactical half-cover (strictly 0.92m ~ 1.02m, below 1.6m camera eye height)
  //    & solid road-end barricades (>= 2.5m tall)
  // -------------------------------------------------------------------------
  // Spawn A harbor cover
  add({ x: -18.0, z: 10.2, w: 1.6, d: 1.4, h: 0.98, kind: 'crate' });
  add({ x: -24.2, z: 11.4, w: 1.4, d: 1.8, h: 0.96, kind: 'barrel' });
  // West Port Passage combat zone
  add({ x: -11.6, z: -4.2, w: 1.6, d: 1.6, h: 1.0, kind: 'crate' });
  add({ x: -12.8, z: -7.8, w: 1.4, d: 1.4, h: 0.96, kind: 'barrel' });
  // Central Piazza cover
  add({ x: -0.6, z: -1.8, w: 1.5, d: 1.5, h: 0.98, kind: 'crate' });
  add({ x: 6.6, z: 2.6, w: 1.5, d: 1.5, h: 0.96, kind: 'barrel' });
  add({ x: 1.2, z: 4.2, w: 1.8, d: 1.2, h: 0.95, kind: 'crate' });
  // East Alley combat zone cover
  add({ x: 16.0, z: 4.6, w: 1.5, d: 1.5, h: 1.0, kind: 'crate' });
  add({ x: 19.8, z: 8.6, w: 1.4, d: 1.4, h: 0.96, kind: 'barrel' });
  // South waterfront cover
  add({ x: -3.4, z: 16.8, w: 1.8, d: 1.2, h: 0.96, kind: 'crate' });
  add({ x: 8.2, z: 17.6, w: 1.5, d: 1.4, h: 0.96, kind: 'barrel' });
  // Road-end physical barricades (>= 2.5m tall, solid stone rubble + iron gate/timber)
  add({ x: -28.6, z: -8.6, w: 1.8, d: 3.4, h: 2.7, kind: 'barricade' });
  add({ x: 22.8, z: 18.8, w: 3.6, d: 1.2, h: 2.7, kind: 'barricade' });

  return out;
}

export const ITALIAN_SOLIDS: TownSolidDef[] = makeItalianSolids();

/** Blue spawns at SW Harbor (low ground), facing NE into town. */
export const ITALIAN_BLUE_SPAWNS: SpawnDef[] = [
  { x: -23.5, z: 16.8 },
  { x: -21.5, z: 17.4 },
  { x: -19.5, z: 16.8 },
  { x: -17.5, z: 17.4 },
  { x: -22.5, z: 14.6 },
  { x: -20.2, z: 14.2 },
  { x: -18.2, z: 15.0 },
  { x: -25.2, z: 15.6 },
  { x: -23.2, z: 15.6 },
  { x: -16.2, z: 16.2 },
];

/** Red spawns in NE Castle Courtyard (elevated y = 1.6), facing SW. */
export const ITALIAN_RED_SPAWNS: SpawnDef[] = [
  { x: 15.6, z: -15.4 },
  { x: 17.4, z: -16.6 },
  { x: 19.2, z: -15.4 },
  { x: 16.4, z: -13.2 },
  { x: 18.4, z: -12.6 },
  { x: 19.8, z: -10.8 },
  { x: 15.8, z: -10.4 },
  { x: 17.6, z: -10.2 },
  { x: 18.6, z: -17.6 },
  { x: 15.4, z: -17.2 },
];

export const ITALIAN_TEAM_SPAWNS: Record<Team, SpawnDef[]> = {
  blue: ITALIAN_BLUE_SPAWNS,
  red: ITALIAN_RED_SPAWNS,
};

export function italianSpawnYaw(team: Team): number {
  // Blue at SW faces NE (-2.35 rad); Red at NE faces SW (0.78 rad).
  return team === 'blue' ? -2.35 : 0.78;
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
      return { minX: -22, maxX: -6, minZ: 4, maxZ: 17 };
    }
    return { minX: 14, maxX: 22, minZ: -17, maxZ: -9 };
  }
  if (lane === 'west') {
    // North flank: Port Passage <-> North Ruins
    return team === 'blue'
      ? { minX: -12, maxX: 11, minZ: -18, maxZ: -9 }
      : { minX: -24, maxX: -8, minZ: -11, maxZ: 7 };
  }
  if (lane === 'east') {
    // South flank: Canal Bridge <-> East Alley
    return team === 'blue'
      ? { minX: 13, maxX: 22, minZ: -5, maxZ: 12 }
      : { minX: -12, maxX: 15, minZ: 11, maxZ: 18 };
  }
  // Mid lane: Central Piazza fountain battle
  return { minX: -4, maxX: 9, minZ: -4, maxZ: 5 };
}
