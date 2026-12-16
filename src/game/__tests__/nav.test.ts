import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { NavGrid } from '../nav';
import { rayBox } from '../physics';
import { OBSTACLES, BLUE_SPAWNS, RED_SPAWNS, groundHeightAt } from '../world/mapData';
import {
  ITALIAN_BLUE_SPAWNS,
  ITALIAN_CASTLE_HEIGHT,
  ITALIAN_HEALTH_PADS,
  ITALIAN_RED_SPAWNS,
  ITALIAN_SOLIDS,
  italianGroundHeightAt,
} from '../world/italianTownData';

const blockers = OBSTACLES.map(o => new Box3(
  { x: o.x - o.w / 2, y: 0, z: o.z - o.d / 2 } as any,
  { x: o.x + o.w / 2, y: o.h, z: o.z + o.d / 2 } as any,
));
const nav = new NavGrid({ blockers });

describe('map navigation', () => {
  it('has a healthy walkable grid', () => {
    expect(nav.getWalkableCount()).toBeGreaterThan(1800);
  });
  it('every spawn has a nearby nav point', () => {
    for (const s of [...BLUE_SPAWNS, ...RED_SPAWNS]) {
      const p = nav.nearestPoint(s.x, s.z);
      expect(p, `spawn ${s.x},${s.z}`).not.toBeNull();
      expect(Math.hypot(p!.x - s.x, p!.z - s.z)).toBeLessThan(1.2);
    }
  });
  it('connects both spawns through multiple routes', () => {
    const path = nav.findPath(BLUE_SPAWNS[4].x, BLUE_SPAWNS[4].z, RED_SPAWNS[4].x, RED_SPAWNS[4].z);
    expect(path).not.toBeNull();
    for (const lane of [-21, 0, 21]) {
      const p = nav.findPath(BLUE_SPAWNS[4].x, BLUE_SPAWNS[4].z, RED_SPAWNS[0].x + lane, RED_SPAWNS[0].z);
      expect(p, `lane ${lane}`).not.toBeNull();
    }
  });
  it('reaches the central plateau via a ramp despite the ice bastion', () => {
    const path = nav.findPath(0, 18, 0, 2);
    expect(path).not.toBeNull();
    const end = path![path!.length - 1];
    expect(groundHeightAt(end.x, end.z)).toBeGreaterThan(0.9);
    // A nav point on the ramp should carry a mid-height value, proving the ramp is walkable.
    const rampPoint = nav.nearestPoint(0, 6);
    expect(rampPoint).not.toBeNull();
    expect(rampPoint!.y).toBeGreaterThan(0.15);
    expect(rampPoint!.y).toBeLessThan(0.95);
    // And the bastion itself must not be a walkable cell at the world origin.
    const center = nav.nearestPoint(0, 0);
    if (center) {
      expect(Math.hypot(center.x, center.z)).toBeGreaterThan(1.2);
    }
  });
  it('connects all walkable cluster', () => {
    // flood fill from a spawn cell using 8-neighbor height constraints only via findPath samples
    const start = nav.nearestPoint(0, 18)!;
    const pts = nav.getWalkablePoints();
    let reachable = 0;
    for (let k = 0; k < pts.length; k += 37) {
      const p = nav.findPath(start.x, start.z, pts[k].x, pts[k].z);
      if (p) reachable++;
    }
    expect(reachable).toBeGreaterThan(Math.ceil(pts.length / 37) * 0.9);
  });
});

const italianBlockers = ITALIAN_SOLIDS.filter((o) => o.kind !== 'canal').map((o) => {
  const baseY = o.baseY ?? 0;
  return new Box3(
    new Vector3(o.x - o.w / 2, baseY, o.z - o.d / 2),
    new Vector3(o.x + o.w / 2, baseY + o.h, o.z + o.d / 2),
  );
});
const italianNav = new NavGrid({ blockers: italianBlockers, groundHeight: italianGroundHeightAt });

describe('Italian Town navigation & sightlines', () => {
  it('has a healthy walkable grid and valid spawns on both harbor and castle', () => {
    expect(italianNav.getWalkableCount()).toBeGreaterThan(1100);
    for (const s of [...ITALIAN_BLUE_SPAWNS, ...ITALIAN_RED_SPAWNS]) {
      const p = italianNav.nearestPoint(s.x, s.z);
      expect(p, `italian spawn ${s.x},${s.z}`).not.toBeNull();
      expect(Math.hypot(p!.x - s.x, p!.z - s.z)).toBeLessThan(1.4);
    }
    expect(italianGroundHeightAt(ITALIAN_RED_SPAWNS[0].x, ITALIAN_RED_SPAWNS[0].z)).toBeCloseTo(
      ITALIAN_CASTLE_HEIGHT,
      2,
    );
  });

  it('connects SW harbor spawn to NE castle spawn and reaches the health pickup pad', () => {
    const blue = ITALIAN_BLUE_SPAWNS[0];
    const red = ITALIAN_RED_SPAWNS[0];
    const path = italianNav.findPath(blue.x, blue.z, red.x, red.z);
    expect(path).not.toBeNull();

    // Reach central piazza, north ruins, south canal bridge, and health pad
    const waypoints: Array<[number, number, string]> = [
      [0.5, 0.5, 'central piazza'],
      [-2.0, -16.0, 'north ruins'],
      [13.4, 13.8, 'south canal bridge'],
      [17.5, 2.0, 'east alley'],
      [ITALIAN_HEALTH_PADS[0].x, ITALIAN_HEALTH_PADS[0].z, 'health pad'],
    ];
    for (const [wx, wz, label] of waypoints) {
      const wpPath = italianNav.findPath(blue.x, blue.z, wx, wz);
      expect(wpPath, `route to ${label}`).not.toBeNull();
    }
  });

  it('enforces half-cover height (0.9-1.05m), >=2.5m barricades, and wadeable shallow canal', () => {
    for (const s of ITALIAN_SOLIDS) {
      if (s.kind === 'crate' || s.kind === 'barrel' || s.kind === 'fountain') {
        expect(s.h, `${s.kind} at (${s.x},${s.z})`).toBeGreaterThanOrEqual(0.9);
        expect(s.h, `${s.kind} at (${s.x},${s.z})`).toBeLessThanOrEqual(1.05);
      }
      if (s.kind === 'barricade') {
        expect(s.h, `barricade at (${s.x},${s.z})`).toBeGreaterThanOrEqual(2.5);
      }
    }
    // Shallow canal centers must be walkable (wadeable, no invisible green collider)
    for (const c of ITALIAN_SOLIDS.filter((o) => o.kind === 'canal')) {
      const p = italianNav.nearestPoint(c.x, c.z);
      expect(p, `canal at (${c.x},${c.z})`).not.toBeNull();
      expect(Math.hypot(p!.x - c.x, p!.z - c.z)).toBeLessThan(0.75);
    }
  });

  it('blocks direct spawn-to-spawn sightlines between Spawn A and Spawn B', () => {
    for (const b of ITALIAN_BLUE_SPAWNS) {
      const from = new Vector3(b.x, italianGroundHeightAt(b.x, b.z) + 1.64, b.z);
      for (const r of ITALIAN_RED_SPAWNS) {
        const to = new Vector3(r.x, italianGroundHeightAt(r.x, r.z) + 1.64, r.z);
        const dir = to.clone().sub(from);
        const dist = dir.length();
        dir.multiplyScalar(1 / dist);
        const blocked = italianBlockers.some((box) => {
          const hit = rayBox(from, dir, box, dist);
          return hit !== null && hit.distance < dist - 0.1;
        });
        expect(blocked, `unblocked sightline from (${b.x},${b.z}) to (${r.x},${r.z})`).toBe(true);
      }
    }
  });
});
