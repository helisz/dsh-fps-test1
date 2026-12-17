import { describe, expect, it } from 'vitest';
import { sanitizeSettings } from '../config';
import { HapticsManager, scaleVibrationPattern } from '../haptics';

describe('mobile haptics and vibration settings', () => {
  it('defaults vibration intensity to 0.7 and clamps/rounds stored values', () => {
    expect(sanitizeSettings(null).vibration).toBe(0.7);
    expect(sanitizeSettings({ vibration: 0 }).vibration).toBe(0);
    expect(sanitizeSettings({ vibration: 1.8 }).vibration).toBe(1);
    expect(sanitizeSettings({ vibration: -0.4 }).vibration).toBe(0);
    expect(sanitizeSettings({ vibration: 0.52 }).vibration).toBe(0.5);
  });

  it('scales pulse durations by intensity while preserving pause gaps', () => {
    expect(scaleVibrationPattern(40, 0)).toEqual([]);
    expect(scaleVibrationPattern(40, 0.5)).toEqual([20]);
    expect(scaleVibrationPattern([65, 35, 85], 0.5)).toEqual([33, 35, 43]);
    expect(scaleVibrationPattern(10, 0.1)).toEqual([7]);
  });

  it('clamps HapticsManager intensity safely in headless environments', () => {
    const haptics = new HapticsManager();
    haptics.setIntensity(1.5);
    expect(haptics.getIntensity()).toBe(1);
    haptics.setIntensity(-1);
    expect(haptics.getIntensity()).toBe(0);
    expect(() => {
      haptics.setIntensity(0.8);
      haptics.shot('shotgun');
      haptics.damage(false);
      haptics.damage(true);
      haptics.dispose();
    }).not.toThrow();
  });
});
