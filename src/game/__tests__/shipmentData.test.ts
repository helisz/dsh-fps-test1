import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { NavGrid } from '../nav';
import { rayBox } from '../physics';
import {
  SHIPMENT_BARRELS,
  SHIPMENT_BLUE_SPAWNS,
  SHIPMENT_CONTAINERS,
  SHIPMENT_CRATES,
  SHIPMENT_DEBRIS,
  SHIPMENT_NAV_CELL,
  SHIPMENT_NAV_HALF,
  SHIPMENT_RED_SPAWNS,
  SHIPMENT_WALL_HEIGHT,
  shipmentCollisionBoxes,
  shipmentContainerTotalHeight,
  shipmentGroundHeightAt,
} from '../world/shipmentData';

const collision = shipmentCollisionBoxes();
const navBlockers = collision
  .filter((c) => c.kind !== 'roof')
  .map(
    (c) => new Box3(new Vector3(c.minX, c.minY, c.minZ), new Vector3(c.maxX, c.maxY, c.maxZ)),
  );
const rayBlockers = collision.map(
  (c) => new Box3(new Vector3(c.minX, c.minY, c.minZ), new Vector3(c.maxX, c.maxY, c.maxZ)),
);
const nav = new NavGrid({
  blockers: navBlockers,
  groundHeight: shipmentGroundHeightAt,
  bounds: {
    xMin: -SHIPMENT_NAV_HALF,
    zMin: -SHIPMENT_NAV_HALF,
    xMax: SHIPMENT_NAV_HALF,
    zMax: SHIPMENT_NAV_HALF,
    cell: SHIPMENT_NAV_CELL,
  },
});

describe('Shipment map layout and navigation', () => {
  it('matches the official container / prop structure', () => {
    expect(SHIPMENT_CONTAINERS).toHaveLength(12);
    expect(SHIPMENT_CONTAINERS.filter((c) => c.kind === 'closed')).toHaveLength(7);
    expect(SHIPMENT_CONTAINERS.filter((c) => c.kind === 'open')).toHaveLength(4);
    expect(SHIPMENT_CONTAINERS.filter((c) => c.kind === 'halfOpen')).toHaveLength(1);
    expect(SHIPMENT_CRATES).toHaveLength(6);
    expect(SHIPMENT_BARRELS).toHaveLength(3);
    expect(SHIPMENT_DEBRIS.length).toBeGreaterThanOrEqual(12);
    expect(SHIPMENT_WALL_HEIGHT).toBe(9.6);
    expect(new Set(SHIPMENT_CONTAINERS.map((c) => c.skin))).toEqual(new Set(['blue', 'red']));
    expect(SHIPMENT_BLUE_SPAWNS).toHaveLength(10);
    expect(SHIPMENT_RED_SPAWNS).toHaveLength(10);

    const blue = SHIPMENT_BLUE_SPAWNS.reduce(
      (acc, s) => ({ x: acc.x + s.x / SHIPMENT_BLUE_SPAWNS.length, z: acc.z + s.z / SHIPMENT_BLUE_SPAWNS.length }),
      { x: 0, z: 0 },
    );
    const red = SHIPMENT_RED_SPAWNS.reduce(
      (acc, s) => ({ x: acc.x + s.x / SHIPMENT_RED_SPAWNS.length, z: acc.z + s.z / SHIPMENT_RED_SPAWNS.length }),
      { x: 0, z: 0 },
    );
    // Diagonal spawns: blue southwest, red northeast.
    expect(blue.x).toBeLessThan(-12);
    expect(blue.z).toBeGreaterThan(12);
    expect(red.x).toBeGreaterThan(5);
    expect(red.z).toBeLessThan(-12);
  });

  it('stacks the central containers 4 high and gives every non-closed container a roof', () => {
    const central = SHIPMENT_CONTAINERS.filter((c) => c.id.startsWith('center-'));
    expect(central).toHaveLength(4);
    for (const c of central) {
      expect(c.stackLayers).toBe(3);
      expect(shipmentContainerTotalHeight(c)).toBeCloseTo(12, 5);
      // Solid ray box reaches the top of the stacked tower.
      const maxY = Math.max(
        ...collision
          .filter(
            (b) =>
              b.kind === 'container' &&
              b.minX >= c.x - c.w / 2 - 0.01 &&
              b.maxX <= c.x + c.w / 2 + 0.01 &&
              b.minZ >= c.z - c.d / 2 - 0.01 &&
              b.maxZ <= c.z + c.d / 2 + 0.01,
          )
          .map((b) => b.maxY),
      );
      expect(maxY).toBeCloseTo(12, 5);
    }

    const openDefs = SHIPMENT_CONTAINERS.filter((c) => c.kind === 'open');
    expect(openDefs).toHaveLength(4);
    const roofs = collision.filter((c) => c.kind === 'roof');
    expect(roofs.length).toBeGreaterThanOrEqual(4);
    for (const roof of roofs) {
      expect(roof.minY).toBeCloseTo(3, 5);
      expect(roof.maxY).toBeCloseTo(3.14, 5);
    }
    // Rays from above hit the open container roof instead of falling through into its interior.
    const origin = new Vector3(-15.6, 8, 0);
    const down = new Vector3(0, -1, 0);
    const hitRoof = collision
      .filter((c) => c.kind === 'roof')
      .some((c) => {
        const box = new Box3(new Vector3(c.minX, c.minY, c.minZ), new Vector3(c.maxX, c.maxY, c.maxZ));
        const hit = rayBox(origin, down, box, 20);
        return hit !== null && hit.distance < 8;
      });
    expect(hitRoof).toBe(true);
  });

  it('keeps spawns clear, connected and supports walk-through open containers', () => {
    expect(nav.cols).toBe(49);
    expect(nav.rows).toBe(49);
    for (const s of [...SHIPMENT_BLUE_SPAWNS, ...SHIPMENT_RED_SPAWNS]) {
      for (const box of navBlockers) {
        const nx = Math.max(box.min.x, Math.min(s.x, box.max.x));
        const nz = Math.max(box.min.z, Math.min(s.z, box.max.z));
        expect(Math.hypot(s.x - nx, s.z - nz), `spawn ${s.x},${s.z} inside blocker`).toBeGreaterThan(0.45);
      }
      const near = nav.nearestPoint(s.x, s.z);
      expect(near, `spawn ${s.x},${s.z} nav`).not.toBeNull();
      expect(Math.hypot(near!.x - s.x, near!.z - s.z)).toBeLessThan(1.25);
    }

    const path = nav.findPath(SHIPMENT_BLUE_SPAWNS[0].x, SHIPMENT_BLUE_SPAWNS[0].z, SHIPMENT_RED_SPAWNS[9].x, SHIPMENT_RED_SPAWNS[9].z);
    expect(path).not.toBeNull();

    // West open container interior should be walkable and connected end-to-end.
    const inside = nav.nearestPoint(-15.6, 0);
    expect(inside).not.toBeNull();
    expect(Math.abs(inside!.x - -15.6)).toBeLessThan(1.2);
    const through = nav.findPath(-15.6, -5.5, -15.6, 5.5);
    expect(through).not.toBeNull();

    const points = nav.getWalkablePoints();
    let reachable = 0;
    let sampled = 0;
    const start = nav.nearestPoint(SHIPMENT_BLUE_SPAWNS[0].x, SHIPMENT_BLUE_SPAWNS[0].z);
    for (let k = 0; k < points.length; k += 29) {
      sampled++;
      if (start && nav.findPath(start.x, start.z, points[k].x, points[k].z)) reachable++;
    }
    expect(reachable).toBeGreaterThan(Math.ceil(sampled * 0.92));
  });

  it('blocks direct spawn-to-spawn sightlines with the official container layout', () => {
    let blockedPairs = 0;
    for (const b of SHIPMENT_BLUE_SPAWNS) {
      for (const r of SHIPMENT_RED_SPAWNS) {
        const from = new Vector3(b.x, 1.56, b.z);
        const to = new Vector3(r.x, 1.56, r.z);
        const dir = to.clone().sub(from);
        const dist = dir.length();
        dir.multiplyScalar(1 / dist);
        const blocked = rayBlockers.some((box) => {
          const hit = rayBox(from, dir, box, dist);
          return hit !== null && hit.distance < dist - 0.15;
        });
        if (blocked) blockedPairs++;
      }
    }
    // The official layout still leaves some gaps, but the majority of direct spawn duels are cut.
    expect(blockedPairs).toBeGreaterThan(70);
  });
});
