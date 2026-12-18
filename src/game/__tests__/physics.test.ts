import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { rayBox, rayCharacter, raySphere, resolveCircleXZ, spreadDirection } from '../physics';

describe('hitscan and collision math', () => {
  it('finds box hits and misses', () => {
    const box = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1));
    const hit = rayBox(new Vector3(-5, 1, 0), new Vector3(1, 0, 0), box, 20);
    expect(hit).not.toBeNull();
    expect(hit!.distance).toBeCloseTo(4, 5);
    expect(hit!.normal.x).toBe(-1);
    expect(rayBox(new Vector3(-5, 5, 0), new Vector3(1, 0, 0), box, 20)).toBeNull();
  });

  it('distinguishes headshots from body shots', () => {
    const origin = new Vector3(0, 1.6, 6);
    const headshot = rayCharacter(origin, new Vector3(0, 0, -1), {
      id: 'target', feetX: 0, feetY: 0, feetZ: 0, headshotHeight: 0,
      bodyHalfWidth: 0.36, bodyTop: 1.38, bodyBottom: 0.25,
      headRadius: 0.235, headOffsetY: 1.62,
    }, 40);
    expect(headshot?.headshot).toBe(true);
    expect(headshot?.limb).toBe(false);
    const body = rayCharacter(new Vector3(0, 1.0, 6), new Vector3(0, 0, -1), {
      id: 'target', feetX: 0, feetY: 0, feetZ: 0, headshotHeight: 0,
      bodyHalfWidth: 0.36, bodyTop: 1.38, bodyBottom: 0.25,
      headRadius: 0.235, headOffsetY: 1.62,
    }, 40);
    expect(body?.headshot).toBe(false);
    expect(body?.limb).toBe(false);
    const leg = rayCharacter(new Vector3(0, 0.45, 6), new Vector3(0, 0, -1), {
      id: 'target', feetX: 0, feetY: 0, feetZ: 0, headshotHeight: 0,
      bodyHalfWidth: 0.36, bodyTop: 1.38, bodyBottom: 0.25,
      headRadius: 0.235, headOffsetY: 1.62,
    }, 40);
    expect(leg?.headshot).toBe(false);
    expect(leg?.limb).toBe(true);
    const arm = rayCharacter(new Vector3(0.34, 1.05, 6), new Vector3(0, 0, -1), {
      id: 'target', feetX: 0, feetY: 0, feetZ: 0, headshotHeight: 0,
      bodyHalfWidth: 0.36, bodyTop: 1.38, bodyBottom: 0.25,
      headRadius: 0.235, headOffsetY: 1.62,
    }, 40);
    expect(arm?.limb).toBe(true);
    expect(raySphere(origin, new Vector3(0, 0, -1), new Vector3(10, 0, 0), 0.25, 40)).toBeNull();
  });

  it('pushes characters out of cover', () => {
    const box = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 3, 1));
    const result = resolveCircleXZ({ x: 0.2, z: 0 }, 0.38, [box]);
    expect(Math.hypot(result.x - 0.2, result.z)).toBeGreaterThan(0.05);
    const clear = resolveCircleXZ({ x: 4, z: 4 }, 0.38, [box]);
    expect(clear.collided).toBe(false);
  });

  it('keeps spreads inside the requested cone', () => {
    const dir = new Vector3(0, 0, -1);
    const spread = spreadDirection(dir, 0.05, 0.25, 0.9);
    const angle = dir.angleTo(spread);
    expect(angle).toBeLessThanOrEqual(0.050001);
    expect(spread.length()).toBeCloseTo(1, 5);
  });
});
