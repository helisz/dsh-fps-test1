export interface SpookyWindowDef {
  id: string;
  /** Which outer wall the window sits in. */
  wall: 'north' | 'south' | 'east' | 'west';
  /** Window center on the wall plane. */
  x: number;
  z: number;
  /** Approach point outside the house. */
  outside: { x: number; z: number };
  /** Landing point inside the room after vaulting the sill. */
  inside: { x: number; z: number };
}

export const SPOOKY_PLAYER_SPAWN = { x: 0, z: 7.2 };
export const SPOOKY_BOSS_SPAWN = { x: 0, z: 14.2 };

export const SPOOKY_STAIR = {
  minX: -2.2,
  maxX: 2.2,
  rampMinZ: -6.4,
  rampMaxZ: -3.2,
  landingMinZ: -8.4,
  landingMaxZ: -6.4,
  topY: 1.6,
};

export const SPOOKY_HOUSE = {
  minX: -12,
  maxX: 12,
  minZ: -9,
  maxZ: 9,
  wallHeight: 3.2,
  hallHeight: 4.8,
};

export const SPOOKY_WINDOWS: SpookyWindowDef[] = [
  {
    id: 'north-dining',
    wall: 'north',
    x: -8,
    z: -9,
    outside: { x: -8, z: -11 },
    inside: { x: -8, z: -7.5 },
  },
  {
    id: 'north-study',
    wall: 'north',
    x: 8,
    z: -9,
    outside: { x: 8, z: -11 },
    inside: { x: 8, z: -7.5 },
  },
  {
    id: 'west-fireplace',
    wall: 'west',
    x: -12,
    z: -1,
    outside: { x: -14, z: -1 },
    inside: { x: -10.5, z: -1 },
  },
  {
    id: 'west-roundtable',
    wall: 'west',
    x: -12,
    z: 6,
    outside: { x: -14, z: 6 },
    inside: { x: -10.5, z: 6 },
  },
  {
    id: 'east-defense',
    wall: 'east',
    x: 12,
    z: -1,
    outside: { x: 14, z: -1 },
    inside: { x: 10.5, z: -1 },
  },
  {
    id: 'east-supply',
    wall: 'east',
    x: 12,
    z: 6,
    outside: { x: 14, z: 6 },
    inside: { x: 10.5, z: 6 },
  },
  {
    id: 'south-roundtable',
    wall: 'south',
    x: -8,
    z: 9,
    outside: { x: -8, z: 11 },
    inside: { x: -8, z: 7.5 },
  },
  {
    id: 'south-supply',
    wall: 'south',
    x: 8,
    z: 9,
    outside: { x: 8, z: 11 },
    inside: { x: 8, z: 7.5 },
  },
];

/** Walkable height of the Spooky House floor, staircase ramp, and landing. */
export function spookyGroundHeightAt(x: number, z: number): number {
  const s = SPOOKY_STAIR;
  if (x >= s.minX && x <= s.maxX) {
    if (z >= s.landingMinZ && z <= s.landingMaxZ) return s.topY;
    if (z >= s.rampMinZ && z <= s.rampMaxZ) {
      const t = (z - s.rampMaxZ) / (s.rampMinZ - s.rampMaxZ);
      return Math.max(0, Math.min(1, t)) * s.topY;
    }
  }
  return 0;
}
