import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CASTLE_BLUE_SPAWNS,
  CASTLE_HALF,
  CASTLE_MINIMAP,
  CASTLE_RED_SPAWNS,
  CASTLE_TEAM_SPAWNS,
  castleBotGoalRect,
  castleClearOfTowerCircles,
  castleGroundHeightAt,
  castleNavExtraBlocked,
  resolveCastleTowerCircles,
} from '../world/castleData';
import { CASTLE_COLLIDERS, CASTLE_TOWER_CIRCLES } from '../world/castleColliders';
import { NavGrid } from '../nav';
import { World } from '../world/World';
import { MAPS } from '../config';
import { PLAYER_RADIUS } from '../config';

function buildCastleNav(): NavGrid {
  const blockers = CASTLE_COLLIDERS.filter((c) => c.mode === 'solid' && c.minY < 2.0).map(
    (c) =>
      new THREE.Box3(
        new THREE.Vector3(c.minX, c.minY, c.minZ),
        new THREE.Vector3(c.maxX, c.maxY, c.maxZ),
      ),
  );
  return new NavGrid({
    blockers,
    groundHeight: castleGroundHeightAt,
    extraBlocked: castleNavExtraBlocked,
    bounds: { xMin: -24.8, zMin: -24.8, xMax: 24.8, zMax: 24.8, cell: 0.8 },
  });
}

describe('DE Castle map data', () => {
  it('registers Castle Defense as the fourth TDM map (50x50m)', () => {
    const tdm = MAPS.filter((m) => m.mode === 'tdm');
    expect(tdm).toHaveLength(4);
    const castle = MAPS.find((m) => m.id === 'de-castle');
    expect(castle).toBeDefined();
    expect(castle?.mode).toBe('tdm');
    expect(castle?.size).toBe('50×50m');
    expect(tdm[3].id).toBe('de-castle');
  });

  it('exports a non-trivial collider layer', () => {
    expect(CASTLE_COLLIDERS.length).toBeGreaterThan(250);
    const names = new Set(CASTLE_COLLIDERS.map((c) => c.name));
    for (const key of ['north_wall', 'west_wall', 'east_wall', 'south_wall', 'b_hall_east', 'divider_east', 'a_platform', 'well', 'tunnel_west_wall']) {
      expect(names.has(key)).toBe(true);
    }
    expect(CASTLE_COLLIDERS.every((c) => c.minX <= c.maxX && c.minY <= c.maxY && c.minZ <= c.maxZ)).toBe(true);
  });

  it('returns expected walkable heights (moat, bridges, ramps, rampart, stairs, A platform)', () => {
    // Ground & interiors
    expect(castleGroundHeightAt(-22.4, -19.2)).toBe(0);
    expect(castleGroundHeightAt(-12.9, 9.0)).toBe(0);
    expect(castleGroundHeightAt(15.7, 0)).toBe(0);
    // Dry moat floor
    expect(castleGroundHeightAt(-19.75, 10)).toBeCloseTo(-1.7, 5);
    expect(castleGroundHeightAt(19.75, 10)).toBeCloseTo(-1.7, 5);
    expect(castleGroundHeightAt(0, 19.75)).toBeCloseTo(-1.7, 5);
    // Bridges over the moat
    expect(castleGroundHeightAt(-19.75, -12.6)).toBe(0); // CT bridge
    expect(castleGroundHeightAt(-19.75, -5.6)).toBe(0); // main gate stub
    expect(castleGroundHeightAt(2, 19.75)).toBe(0); // south gatehouse bridge
    expect(castleGroundHeightAt(19.75, 1)).toBe(0); // east wooden bridge
    // Rubble ramps from 0 (bank) to -1.7 (moat floor)
    expect(castleGroundHeightAt(-11.8, 21)).toBeCloseTo(0, 5);
    expect(castleGroundHeightAt(-11.8, 18.5)).toBeCloseTo(-1.7, 5);
    expect(castleGroundHeightAt(-21, 14)).toBeCloseTo(0, 5);
    expect(castleGroundHeightAt(-18.5, 14)).toBeCloseTo(-1.7, 5);
    expect(castleGroundHeightAt(21, -12)).toBeCloseTo(0, 5);
    expect(castleGroundHeightAt(18.5, -12)).toBeCloseTo(-1.7, 5);
    // North rampart walkway and stairs
    expect(castleGroundHeightAt(0, -17.75)).toBeCloseTo(4.6, 5);
    expect(castleGroundHeightAt(-6.8, -10.8)).toBeCloseTo(0, 5);
    expect(castleGroundHeightAt(-6.8, -17.0)).toBeCloseTo(4.6, 5);
    expect(castleGroundHeightAt(11.7, -13.9)).toBeCloseTo(2.302, 2);
    // A-site raised platform & two steps
    expect(castleGroundHeightAt(15.5, -15)).toBeCloseTo(0.95, 5);
    expect(castleGroundHeightAt(15.5, -12.65)).toBeCloseTo(0.62, 5);
    expect(castleGroundHeightAt(15.5, -12.35)).toBeCloseTo(0.3, 5);
    expect(castleGroundHeightAt(15.5, -11.9)).toBe(0);
  });

  it('keeps spawns clear of solids for both teams', () => {
    expect(CASTLE_BLUE_SPAWNS).toHaveLength(10);
    expect(CASTLE_RED_SPAWNS).toHaveLength(10);
    expect(CASTLE_TEAM_SPAWNS.blue).toBe(CASTLE_BLUE_SPAWNS);
    for (const spawn of [...CASTLE_BLUE_SPAWNS, ...CASTLE_RED_SPAWNS]) {
      expect(Math.abs(spawn.x)).toBeLessThan(CASTLE_HALF);
      expect(Math.abs(spawn.z)).toBeLessThan(CASTLE_HALF);
      expect(castleGroundHeightAt(spawn.x, spawn.z)).toBe(0);
      for (const c of CASTLE_COLLIDERS) {
        if (c.mode !== 'solid') continue;
        const dx = Math.max(c.minX - spawn.x, 0, spawn.x - c.maxX);
        const dz = Math.max(c.minZ - spawn.z, 0, spawn.z - c.maxZ);
        expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(PLAYER_RADIUS + 0.14);
      }
      expect(castleClearOfTowerCircles(spawn.x, spawn.z, PLAYER_RADIUS + 0.14)).toBe(true);
    }
  });

  it('uses round tower collision so the CT terrace -> bridge diagonal stays open', () => {
    expect(CASTLE_TOWER_CIRCLES.length).toBe(12);
    // The old square approximation corner blocked this point (~0.24m from the box corner).
    expect(castleClearOfTowerCircles(-21.3, -16.52, 0.42)).toBe(true);
    // Real tower surface still blocks and pushes the player out.
    expect(castleClearOfTowerCircles(-20.6, -18.5, 0.38)).toBe(false);
    const pushed = resolveCastleTowerCircles(-20.6, -18.5, 0.38);
    expect(Math.hypot(pushed.x + 18.5, pushed.z + 18.5)).toBeGreaterThanOrEqual(2.58 + 0.38 - 1e-6);
    // Tower colliders are ray-only boxes, so bullets still hit while player XZ collision uses circles.
    const towerBoxes = CASTLE_COLLIDERS.filter((c) => c.name === 'tower');
    expect(towerBoxes.every((c) => c.mode === 'ray')).toBe(true);
  });

  it('builds bot paths from both spawns to all lanes and does not path through the moat/rampart', () => {
    const nav = buildCastleNav();
    expect(nav.getWalkableCount()).toBeGreaterThan(400);
    const ct = CASTLE_BLUE_SPAWNS[0];
    const t = CASTLE_RED_SPAWNS[0];
    const targets: Array<[number, number]> = [
      [-12.8, 8.5], // B hall
      [3.0, -11.0], // Well courtyard
      [13.0, -8.0], // A courtyard
      [12.0, 8.0], // East lane
      [0.0, 0.0], // Middle
    ];
    for (const [tx, tz] of targets) {
      const fromCt = nav.findPath(ct.x, ct.z, tx, tz, 20000);
      const fromT = nav.findPath(t.x, t.z, tx, tz, 20000);
      expect(fromCt, `CT -> ${tx},${tz}`).not.toBeNull();
      expect(fromT, `T -> ${tx},${tz}`).not.toBeNull();
    }
    // Moat floor and rampart are excluded from bot nav
    expect(castleNavExtraBlocked(-19.75, 10)).toBe(true);
    expect(castleNavExtraBlocked(0, -17.75)).toBe(true);
    expect(castleNavExtraBlocked(-6.8, -14)).toBe(true);
    // Every bot goal rect has at least one reachable nav point for both teams/lanes
    for (const team of ['blue', 'red'] as const) {
      for (const lane of ['west', 'mid', 'east'] as const) {
        for (const sniper of [false, true]) {
          const rect = castleBotGoalRect(team, lane, sniper);
          const p = nav.randomPointInRect(rect.minX, rect.maxX, rect.minZ, rect.maxZ, () => 0.42);
          expect(p, `${team}/${lane}/${sniper}`).not.toBeNull();
          if (p) expect(Math.abs(castleGroundHeightAt(p.x, p.z))).toBeLessThan(0.6);
        }
      }
    }
  });

  it('exposes a minimap outline covering the moat, walls, towers, bridges and zones', () => {
    expect(CASTLE_MINIMAP.half).toBe(25);
    expect(CASTLE_MINIMAP.moat.length).toBe(3);
    expect(CASTLE_MINIMAP.bridges.length).toBe(4);
    expect(CASTLE_MINIMAP.walls.length).toBeGreaterThan(15);
    expect(CASTLE_MINIMAP.towers.length).toBe(12);
    expect(CASTLE_MINIMAP.zones.length).toBeGreaterThanOrEqual(9);
  });

  it('spawn facing lanes let a player hold forward ~15m without hitting a wall or falling in the moat', () => {
    const world = new World('de-castle');
    try {
      for (const team of ['blue', 'red'] as const) {
        for (const spawn of world.spawns[team]) {
          const yaw = world.spawnFacingYaw(team, spawn);
          const fx = -Math.sin(yaw);
          const fz = -Math.cos(yaw);
          let x = spawn.x;
          let z = spawn.z;
          const steps = team === 'blue' ? 150 : 180;
          for (let i = 0; i < steps; i++) {
            const next = world.collideMove(x + fx * 0.1, z + fz * 0.1, PLAYER_RADIUS, 0);
            x = next.x;
            z = next.z;
            // Never step off into the dry moat during the initial run along the terrace.
            expect(castleGroundHeightAt(x, z)).toBeGreaterThanOrEqual(0);
          }
          if (team === 'blue') expect(z).toBeGreaterThan(-9.5);
          else expect(z).toBeLessThan(11.0);
        }
      }
    } finally {
      world.dispose();
    }
  });

  it('World("de-castle") exposes collision, raycast, ground height and spawn helpers', () => {
    const world = new World('de-castle');
    try {
      expect(world.spawns.blue).toHaveLength(10);
      expect(world.spawns.red).toHaveLength(10);
      expect(world.groundHeight(0, -17.75)).toBeCloseTo(4.6, 5);
      expect(world.groundHeight(-19.75, 10)).toBeCloseTo(-1.7, 5);
      expect(world.groundHeight(15.5, -15)).toBeCloseTo(0.95, 5);
      expect(world.isPointClear(-22.4, -19.2, PLAYER_RADIUS + 0.14)).toBe(true);
      expect(world.isPointClear(-25.4, 0, PLAYER_RADIUS)).toBe(false);

      // Ground-level player cannot walk into the north bound wall, but a rampart player can walk its top.
      const blocked = world.collideMove(-13, -17.25, 0.38, 0);
      expect(blocked.z).toBeGreaterThan(-16.7);
      const onRampart = world.collideMove(0, -17.75, 0.38, 4.6);
      expect(onRampart.z).toBeCloseTo(-17.75, 5);

      // Open CT gate lets a shot/body pass; the east divider wall at y=1.5 blocks a shot.
      const origin = new THREE.Vector3(-15, 1.5, -12.6);
      const westHit = world.raycast(origin, new THREE.Vector3(-1, 0, 0), 40);
      expect(westHit).not.toBeNull();
      expect(westHit!.point.x).toBeLessThan(-24);
      const midHit = world.raycast(new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(1, 0, 0), 40);
      expect(midHit).not.toBeNull();
      expect(midHit!.distance).toBeCloseTo(9.1, 1);
      expect(midHit!.kind).toBe('wall');

      // Spawn facing & bot lanes are defined for the new map
      expect(Number.isFinite(world.spawnFacingYaw('blue', world.spawns.blue[0]))).toBe(true);
      const rect = world.pickBotGoalRect('blue', 'west', false);
      expect(rect.minX).toBeLessThan(rect.maxX);
    } finally {
      world.dispose();
    }
  });
});
