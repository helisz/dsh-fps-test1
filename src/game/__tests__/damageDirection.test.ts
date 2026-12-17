import { describe, expect, it } from 'vitest';
import {
  damageWorldBearing,
  normalizeRadians,
  relativeDamageAngle,
} from '../damageDirection';

describe('damage direction indicator math', () => {
  it('maps world deltas to bearings with north at 0 and clockwise positive', () => {
    expect(damageWorldBearing(0, -10)).toBeCloseTo(0, 5); // ahead
    expect(damageWorldBearing(10, 0)).toBeCloseTo(Math.PI / 2, 5); // right
    expect(damageWorldBearing(0, 10)).toBeCloseTo(Math.PI, 5); // behind
    expect(damageWorldBearing(-10, 0)).toBeCloseTo(-Math.PI / 2, 5); // left
  });

  it('rotates the indicator with camera yaw', () => {
    const ahead = damageWorldBearing(0, -10);
    expect(relativeDamageAngle(ahead, 0)).toBeCloseTo(0, 5);
    expect(relativeDamageAngle(ahead, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 5);
    expect(relativeDamageAngle(ahead, -Math.PI / 2)).toBeCloseTo(-Math.PI / 2, 5);
    // Behind wraps to PI / -PI.
    expect(Math.abs(relativeDamageAngle(damageWorldBearing(0, 10), 0))).toBeCloseTo(Math.PI, 5);
    // Omni fallback has no direction.
    expect(relativeDamageAngle(null, 1.2)).toBe(0);
    expect(normalizeRadians(Math.PI * 3)).toBeCloseTo(Math.PI, 5);
  });
});
