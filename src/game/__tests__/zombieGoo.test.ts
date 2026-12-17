import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ZombieMode, type ZombieHost } from '../zombieMode';
import {
  GOO_AOE_RADIUS,
  GOO_LOS_OFFSET,
  GOO_PLAYER_CHEST_HEIGHT,
  firstGooImpact,
  gooArcHeight,
  gooImpactHitsPlayer,
  gooPositionAt,
} from '../zombieGoo';

describe('Spitter goo arc and wall collision', () => {
  const start = new THREE.Vector3(0, 1.3, 6);
  const target = new THREE.Vector3(0, 0.12, -6);

  it('samples the lobbed arc with exact endpoints and ascent above the chord', () => {
    const arc = gooArcHeight(start, target);
    expect(arc).toBeCloseTo(0.9 + start.distanceTo(target) * 0.04, 6);

    const a = gooPositionAt(start, target, arc, 0);
    expect(a.x).toBeCloseTo(0, 6);
    expect(a.y).toBeCloseTo(1.3, 6);
    expect(a.z).toBeCloseTo(6, 6);

    const b = gooPositionAt(start, target, arc, 1);
    expect(b.x).toBeCloseTo(0, 6);
    expect(b.y).toBeCloseTo(0.12, 6);
    expect(b.z).toBeCloseTo(-6, 6);

    const mid = gooPositionAt(start, target, arc, 0.5);
    expect(mid.z).toBeCloseTo(0, 6);
    expect(mid.y).toBeCloseTo((1.3 + 0.12) / 2 + arc, 6);

    // Out-of-range times clamp to the endpoints.
    expect(gooPositionAt(start, target, arc, -2).z).toBeCloseTo(6, 6);
    expect(gooPositionAt(start, target, arc, 2).z).toBeCloseTo(-6, 6);
  });

  it('clamps the arc height for very short and very long throws', () => {
    expect(gooArcHeight(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0))).toBe(0.9);
    expect(gooArcHeight(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0.1))).toBeCloseTo(0.904, 6);
    expect(gooArcHeight(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 80))).toBe(2.2);
  });

  it('stops at the first wall crossing along a flight segment', () => {
    // Vertical wall plane at z = 0, solid only when crossed from +z to -z.
    const wallWorld = {
      raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance = 220) {
        if (dir.z < 0 && origin.z >= 0) {
          const d = (0 - origin.z) / dir.z;
          if (d >= 0 && d <= maxDistance) {
            return {
              point: origin.clone().addScaledVector(dir, d),
              normal: new THREE.Vector3(0, 0, 1),
              distance: d,
            };
          }
        }
        return null;
      },
    };

    const hit = firstGooImpact(wallWorld, new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, 1.2, -5));
    expect(hit).not.toBeNull();
    expect(hit!.point.z).toBeCloseTo(0, 6);
    expect(hit!.point.x).toBeCloseTo(0, 6);
    expect(hit!.point.y).toBeCloseTo(1.1, 6);
    expect(hit!.normal!.z).toBe(1);

    // A segment that never reaches the wall (or has zero length) is clear.
    expect(firstGooImpact(wallWorld, new THREE.Vector3(0, 1, -2), new THREE.Vector3(0, 1, -8))).toBeNull();
    expect(firstGooImpact(wallWorld, new THREE.Vector3(0, 1, 1), new THREE.Vector3(0, 1, 1))).toBeNull();
  });

  it('never splashes through a wall: LOS from the impact to the player blocks damage', () => {
    const openWorld = { groundHeight: () => 0, lineBlocked: () => false };
    const wallWorld = { groundHeight: () => 0, lineBlocked: () => true };
    const impact = { point: new THREE.Vector3(0, 0.12, 0), normal: null };
    const player = { x: 0, y: 0, z: 1, alive: true };

    expect(gooImpactHitsPlayer(impact, player, openWorld)).toBe(true);
    // The goo stops on the spitter's side of the wall; the player stands behind it.
    expect(gooImpactHitsPlayer(impact, player, wallWorld)).toBe(false);
  });

  it('offsets the LOS ray along the hit normal so same-side wall splash still works', () => {
    let seenFrom: THREE.Vector3 | null = null;
    let seenTo: THREE.Vector3 | null = null;
    const probe = {
      groundHeight: () => 0,
      lineBlocked: (from: THREE.Vector3, to: THREE.Vector3) => {
        seenFrom = from;
        seenTo = to;
        return false;
      },
    };
    // Wall hit at z = 5, normal pointing back toward the spitter (+z); player is on that side.
    const hit = gooImpactHitsPlayer(
      { point: new THREE.Vector3(0, 1, 5), normal: new THREE.Vector3(0, 0, 1) },
      { x: 0, y: 0, z: 4, alive: true },
      probe,
    );
    expect(hit).toBe(true);
    expect(seenFrom!.z).toBeCloseTo(5 + GOO_LOS_OFFSET, 6);
    expect(seenTo!.z).toBeCloseTo(4, 6);
    expect(seenTo!.y).toBeCloseTo(GOO_PLAYER_CHEST_HEIGHT, 6);
  });

  it('limits splash to the radius, the same floor band, and living players', () => {
    const probe = { groundHeight: () => 0, lineBlocked: () => false };
    const impact = { point: new THREE.Vector3(0, 0.12, 0), normal: null };

    expect(gooImpactHitsPlayer(impact, { x: GOO_AOE_RADIUS - 0.01, y: 0, z: 0, alive: true }, probe)).toBe(true);
    expect(gooImpactHitsPlayer(impact, { x: GOO_AOE_RADIUS + 0.01, y: 0, z: 0, alive: true }, probe)).toBe(false);
    // A player on the landing (1.6m up) cannot be splashed from the ground floor.
    expect(gooImpactHitsPlayer(impact, { x: 0, y: 1.6, z: 0, alive: true }, probe)).toBe(false);
    expect(gooImpactHitsPlayer(impact, { x: 0, y: 0, z: 0, alive: false }, probe)).toBe(false);
  });
});

describe('Spitter goo projectile collision in ZombieMode', () => {
  function build(worldOverrides: {
    raycast?: (origin: THREE.Vector3, direction: THREE.Vector3, maxDistance?: number) => unknown;
    lineBlocked?: (from: THREE.Vector3, to: THREE.Vector3) => boolean;
  }) {
    const scene = new THREE.Scene();
    const damage: number[] = [];
    const splats: Array<{ x: number; y: number; z: number }> = [];
    const player = { x: 0, y: 0, z: 0, alive: true };
    const world = {
      scene,
      groundHeight: () => 0,
      raycast: () => null,
      lineBlocked: () => false,
      ...worldOverrides,
    };
    const host = {
      world,
      player,
      store: { emit: () => undefined },
      audio: {
        waveStart: () => undefined,
        zombieThrow: () => undefined,
        gooSplat: (p: { x: number; y: number; z: number }) => {
          splats.push(p);
        },
      },
      zombieDamagePlayer: (amount: number) => {
        damage.push(amount);
      },
      zombieReleaseControlForShop: () => undefined,
      zombieBreakFrontDoor: () => undefined,
    } as unknown as ZombieHost;
    const mode = new ZombieMode(host, 'normal');
    return {
      mode,
      player,
      damage,
      splats,
      throwAtPlayerFrom(z: number): void {
        const spitter = { x: player.x, y: 0, z, def: { eyeHeight: 1.58, name: 'Spitter' }, damage: 12 };
        (mode as unknown as { throwGoo(a: unknown): void }).throwGoo(spitter);
      },
      advance(seconds: number): void {
        const step = 1 / 60;
        for (let t = 0; t < seconds; t += step) {
          (mode as unknown as { updateProjectiles(dt: number): void }).updateProjectiles(step);
        }
      },
      projectileCount(): number {
        return (mode as unknown as { projectiles: unknown[] }).projectiles.length;
      },
    };
  }

  it('damages the player when the arc to the target is clear', () => {
    const h = build({});
    h.throwAtPlayerFrom(6);
    h.advance(2);
    expect(h.damage).toEqual([12]);
    expect(h.splats).toHaveLength(1);
    expect(h.splats[0].z).toBeCloseTo(0, 2);
    expect(h.projectileCount()).toBe(0);
  });

  it('stops at a wall between the spitter and the player and never damages through it', () => {
    const h = build({
      raycast: (origin, dir, maxDistance = 220) => {
        if (dir.z < 0 && origin.z >= 0) {
          const d = (0 - origin.z) / dir.z;
          if (d >= 0 && d <= maxDistance) {
            return {
              point: origin.clone().addScaledVector(dir, d),
              normal: new THREE.Vector3(0, 0, 1),
              distance: d,
            };
          }
        }
        return null;
      },
      // Wall at z = 0; anything on the -z side of it cannot see the impact on its +z face.
      lineBlocked: (from, to) => from.z > -0.05 && to.z < -0.05,
    });
    h.player.z = -2;
    h.throwAtPlayerFrom(6);
    h.advance(2);
    expect(h.damage).toEqual([]);
    expect(h.projectileCount()).toBe(0);
    expect(h.splats).toHaveLength(1);
    expect(h.splats[0].z).toBeCloseTo(0, 2);
  });

  it('does not splash the player after they step behind cover during the throw', () => {
    const h = build({
      lineBlocked: (from, to) => from.z > -0.5 && to.z < -0.5,
    });
    h.player.z = 0;
    h.throwAtPlayerFrom(6); // target = open floor at z = 0 at release time
    h.player.z = -1.5; // steps behind cover at z = -0.5 while the goo is in flight
    h.advance(2);
    expect(h.damage).toEqual([]);
    expect(h.splats).toHaveLength(1);
    expect(h.splats[0].z).toBeCloseTo(0, 2);
  });
});
