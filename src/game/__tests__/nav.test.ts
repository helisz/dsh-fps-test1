import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import { NavGrid } from '../nav';
import { OBSTACLES, BLUE_SPAWNS, RED_SPAWNS, groundHeightAt } from '../world/mapData';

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
