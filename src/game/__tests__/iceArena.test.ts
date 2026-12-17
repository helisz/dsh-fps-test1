import { describe, expect, it } from 'vitest';
import { HALF_COVER_HEIGHT, OBSTACLES } from '../world/mapData';
import { iceObstacleLayers } from '../world/World';

describe('Ice Arena cover and collider geometry', () => {
  it('keeps crate and snow cover in legal half-cover or full-cover bands', () => {
    const crateAndSnow = OBSTACLES.filter((o) => o.kind === 'crate' || o.kind === 'snow');
    expect(crateAndSnow.length).toBeGreaterThan(0);
    for (const o of crateAndSnow) {
      const legal = (o.h >= 0.9 && o.h <= 1.05) || o.h >= 1.65;
      expect(legal, `${o.kind} at ${o.x},${o.z} has h=${o.h}`).toBe(true);
    }
    expect(HALF_COVER_HEIGHT).toBeGreaterThanOrEqual(0.9);
    expect(HALF_COVER_HEIGHT).toBeLessThanOrEqual(1.05);
  });

  it('replaces the four tall crate stacks with uniform 18m ice pillars', () => {
    const fullCrates = OBSTACLES.filter((o) => o.kind === 'crate' && o.h >= 1.65);
    expect(fullCrates).toHaveLength(0);
    const tallPillars = OBSTACLES.filter((o) => o.kind === 'pillar' && o.h >= 10);
    expect(tallPillars).toHaveLength(4);
    for (const o of tallPillars) {
      expect(o.h).toBe(18);
      expect(Math.abs(o.x)).toBeCloseTo(13.2, 5);
      expect(Math.abs(o.z)).toBeCloseTo(5.8, 5);
      const layers = iceObstacleLayers(o);
      expect(layers).toHaveLength(1);
      expect(layers[0].w).toBe(o.w);
      expect(layers[0].d).toBe(o.d);
      expect(layers[0].h).toBe(o.h);
    }
  });

  it('builds cover layers inside the visible footprint with tops at the cover height', () => {
    for (const def of OBSTACLES) {
      const layers = iceObstacleLayers(def);
      expect(layers[0].y0).toBe(0);
      for (const layer of layers) {
        expect(layer.w).toBeGreaterThan(0);
        expect(layer.d).toBeGreaterThan(0);
        expect(layer.h).toBeGreaterThan(0);
        expect(layer.w).toBeLessThanOrEqual(def.w + 1e-9);
        expect(layer.d).toBeLessThanOrEqual(def.d + 1e-9);
      }
      const top = layers[layers.length - 1];
      expect(top.y0 + top.h).toBeCloseTo(def.h, 6);
      if (def.kind === 'snow') expect(layers).toHaveLength(2);
      if (def.kind === 'pillar') expect(layers).toHaveLength(def.h >= 10 ? 1 : 3);
    }
  });
});
