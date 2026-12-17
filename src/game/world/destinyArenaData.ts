import type { BotLane, Team } from '../types';

export const DESTINY_HALF = 16;
export const DESTINY_RAISED_HEIGHT = 2.0;

export interface DestinyRaisedPlatform {
  id: 'left' | 'right';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ramp: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const DESTINY_RAISED_PLATFORMS: readonly DestinyRaisedPlatform[] = [
  {
    id: 'left',
    minX: -15,
    maxX: -8,
    minZ: -15,
    maxZ: -8,
    ramp: { minX: -14, maxX: -9, minZ: -8, maxZ: -3 },
  },
  {
    id: 'right',
    minX: 8,
    maxX: 15,
    minZ: -15,
    maxZ: -8,
    ramp: { minX: 9, maxX: 14, minZ: -8, maxZ: -3 },
  },
];

export const DESTINY_GATE = {
  minX: -14,
  maxX: -10,
  z: 16,
  triggerZ: 14.8,
  spawn: { x: -12, z: 18.25 },
  bridge: { minX: -14.4, maxX: -9.6, minZ: 15.8, maxZ: 19.4 },
} as const;

export const DESTINY_PORTAL = { x: 0, z: 0, radius: 1.35 } as const;
export const DESTINY_LEVEL_SPAWN = { x: 3.2, z: 11.0 } as const;
export const DESTINY_BOSS_SPAWN = { x: 0, z: 0 } as const;

export interface DestinySpawnPoint {
  name: string;
  x: number;
  z: number;
}

export const DESTINY_SPAWN_POINTS: readonly DestinySpawnPoint[] = [
  { name: 'Spawn_High_L', x: -11.5, z: -11.5 },
  { name: 'Spawn_High_R', x: 11.5, z: -11.5 },
  { name: 'Spawn_Ground_W', x: -12.5, z: 4.5 },
  { name: 'Spawn_Ground_E', x: 12.5, z: 4.5 },
];

export const DESTINY_PYLONS: readonly { x: number; z: number }[] = [
  { x: -9, z: 0 },
  { x: 9, z: 0 },
  { x: 0, z: -9 },
  { x: 0, z: 9 },
];

export const DESTINY_L_WALLS: readonly {
  x: number;
  z: number;
  sx: 1 | -1;
  sz: 1 | -1;
}[] = [
  { x: -5.8, z: -5.8, sx: -1, sz: -1 },
  { x: 5.8, z: -5.8, sx: 1, sz: -1 },
  { x: -5.8, z: 5.8, sx: -1, sz: 1 },
  { x: 5.8, z: 5.8, sx: 1, sz: 1 },
];

/** Walkable surface height for the Destiny arena. */
export function destinyGroundHeightAt(x: number, z: number): number {
  for (const platform of DESTINY_RAISED_PLATFORMS) {
    if (
      x >= platform.minX &&
      x <= platform.maxX &&
      z >= platform.minZ &&
      z <= platform.maxZ
    ) {
      return DESTINY_RAISED_HEIGHT;
    }
  }
  for (const platform of DESTINY_RAISED_PLATFORMS) {
    const ramp = platform.ramp;
    if (x >= ramp.minX && x <= ramp.maxX && z > ramp.minZ && z <= ramp.maxZ) {
      const t = Math.max(0, Math.min(1, (ramp.maxZ - z) / (ramp.maxZ - ramp.minZ)));
      return t * DESTINY_RAISED_HEIGHT;
    }
  }
  return 0;
}

/** True when a coordinate is on the playable platform or its entrance bridge. */
export function destinyIsOnMap(x: number, z: number): boolean {
  if (Math.abs(x) <= DESTINY_HALF - 0.25 && Math.abs(z) <= DESTINY_HALF - 0.25) return true;
  const b = DESTINY_GATE.bridge;
  return x >= b.minX + 0.25 && x <= b.maxX - 0.25 && z >= b.minZ && z <= b.maxZ - 0.25;
}

export function destinySpawnYaw(): number {
  return 0;
}

export function destinyBotGoalRect(
  team: Team,
  lane: BotLane,
  isSniper: boolean,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const lanes: Record<BotLane, [number, number]> = {
    west: [-13.5, -5.5],
    mid: [-4.5, 4.5],
    east: [5.5, 13.5],
  };
  const [minX, maxX] = lanes[lane];
  if (team === 'blue') {
    return isSniper
      ? { minX, maxX, minZ: 0, maxZ: 12 }
      : { minX, maxX, minZ: -12, maxZ: 2 };
  }
  return isSniper
    ? { minX, maxX, minZ: -6, maxZ: 8 }
    : { minX, maxX, minZ: 0, maxZ: 13 };
}
