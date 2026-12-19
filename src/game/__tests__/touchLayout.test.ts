import { describe, expect, it } from 'vitest';
import {
  TOUCH_CONTROL_IDS,
  TOUCH_LAYOUT_STORAGE_KEY,
  clampTouchControlPosition,
  defaultTouchControlPosition,
  loadTouchLayout,
  parseTouchLayout,
  resolveTouchControlPositions,
  sanitizeTouchLayout,
  saveTouchLayout,
  type TouchViewport,
} from '../touchLayout';

function memoryStorage(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

const viewport: TouchViewport = {
  width: 844,
  height: 390,
  safe: { top: 0, right: 44, bottom: 21, left: 44 },
};

describe('touch button layout preferences', () => {
  it('produces defaults for every control inside the safe viewport', () => {
    const positions = resolveTouchControlPositions({ enabled: false, positions: {} }, viewport);
    expect(Object.keys(positions).sort()).toEqual([...TOUCH_CONTROL_IDS].sort());
    for (const id of TOUCH_CONTROL_IDS) {
      const pos = positions[id];
      expect(pos.right).toBeGreaterThanOrEqual(viewport.safe.right + 4);
      expect(pos.bottom).toBeGreaterThanOrEqual(viewport.safe.bottom + 4);
    }
    // Action cluster is shifted left by 1/2 and up by 1/4 of the FIRE button size.
    const attackSize = 390 * 0.145;
    expect(positions.aim.right).toBe(Math.round(12 + 44 + attackSize * 0.5));
    expect(positions.aim.bottom).toBe(Math.round(14 + 21 + attackSize * 0.25));
    expect(positions.fire.bottom).toBeGreaterThan(positions.aim.bottom);
    expect(positions.fire.right).toBe(positions.aim.right);
    expect(positions.reload.right).toBeGreaterThan(positions.aim.right);
  });

  it('uses saved right/bottom offsets and clamps them inside the viewport', () => {
    const positions = resolveTouchControlPositions(
      { enabled: true, positions: { fire: { right: 500, bottom: 500 }, aim: { right: -20, bottom: 0 } } },
      viewport,
    );
    expect(positions.fire.right).toBeLessThanOrEqual(viewport.width);
    expect(positions.fire.bottom).toBeLessThanOrEqual(viewport.height);
    expect(positions.aim.right).toBe(viewport.safe.right + 4);
    expect(positions.aim.bottom).toBe(viewport.safe.bottom + 4);
  });

  it('clamps individual positions by control size and safe area', () => {
    const clamped = clampTouchControlPosition('aim', { right: 9999, bottom: -30 }, viewport);
    expect(clamped.right).toBeLessThan(viewport.width);
    expect(clamped.bottom).toBe(viewport.safe.bottom + 4);
    const attackSize = 390 * 0.145;
    const def = defaultTouchControlPosition('aim', viewport);
    expect(def.right).toBeCloseTo(12 + viewport.safe.right + attackSize * 0.5, 5);
    expect(def.bottom).toBeCloseTo(14 + viewport.safe.bottom + attackSize * 0.25, 5);
  });

  it('sanitizes invalid persisted data', () => {
    expect(sanitizeTouchLayout(null)).toEqual({ enabled: false, positions: {} });
    expect(
      sanitizeTouchLayout({
        enabled: true,
        positions: {
          fire: { right: '40', bottom: 55.4 },
          aim: { right: 'nope', bottom: 10 },
          nope: { right: 10, bottom: 10 },
        },
      }),
    ).toEqual({ enabled: true, positions: { fire: { right: 40, bottom: 55 } } });
    expect(parseTouchLayout('{bad json')).toEqual({ enabled: false, positions: {} });
  });

  it('loads and saves to local storage without throwing when unavailable', () => {
    const storage = memoryStorage();
    saveTouchLayout({ enabled: true, positions: { jump: { right: 120, bottom: 80 } } }, storage);
    expect(storage.getItem(TOUCH_LAYOUT_STORAGE_KEY)).toContain('"jump"');
    expect(loadTouchLayout(storage)).toEqual({
      enabled: true,
      positions: { jump: { right: 120, bottom: 80 } },
    });
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadTouchLayout(broken)).toEqual({ enabled: false, positions: {} });
    expect(() =>
      saveTouchLayout({ enabled: true, positions: {} }, broken),
    ).not.toThrow();
  });
});
