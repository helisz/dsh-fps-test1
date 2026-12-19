import { describe, expect, it } from 'vitest';
import {
  ADS_LOWER_TIME,
  ADS_RAISE_TIME,
  adsRaiseSpread,
  advanceAdsProgress,
} from '../ads';

describe('weapon ADS timing and raise accuracy', () => {
  it('gives the HMG a 0.7s raise/lower and keeps other weapons fast', () => {
    expect(ADS_RAISE_TIME.lmg).toBe(0.7);
    expect(ADS_LOWER_TIME.lmg).toBe(0.7);
    // Sniper scope-in is 30% slower than the original 0.12s.
    expect(ADS_RAISE_TIME.sniper).toBeCloseTo(0.156, 5);
    for (const id of ['pistol', 'smg', 'sniper', 'shotgun'] as const) {
      expect(ADS_RAISE_TIME[id]).toBeLessThanOrEqual(0.2);
      expect(ADS_LOWER_TIME[id]).toBeLessThanOrEqual(0.2);
    }
  });

  it('raises and lowers the HMG over 0.7s while the SMG takes 0.12s to aim', () => {
    expect(advanceAdsProgress(0, true, 0.35, 'lmg')).toBeCloseTo(0.5, 5);
    expect(advanceAdsProgress(0, true, 0.7, 'lmg')).toBe(1);
    expect(advanceAdsProgress(1, false, 0.35, 'lmg')).toBeCloseTo(0.5, 5);
    expect(advanceAdsProgress(1, false, 0.7, 'lmg')).toBe(0);
    expect(advanceAdsProgress(0, true, 0.12, 'smg')).toBe(1);
    expect(advanceAdsProgress(0.2, false, 5, 'lmg')).toBe(0);
  });

  it('makes HMG shots far less accurate while raising, converging only at full aim', () => {
    const hip = 0.016;
    const ads = 0.0045;
    const start = adsRaiseSpread(hip, ads, 0);
    expect(start).toBeGreaterThanOrEqual(hip * 3);
    expect(start).toBeGreaterThanOrEqual(hip + 0.03);
    const half = adsRaiseSpread(hip, ads, 0.5);
    const late = adsRaiseSpread(hip, ads, 0.8);
    expect(half).toBeGreaterThan(late);
    expect(late).toBeGreaterThan(ads);
    expect(adsRaiseSpread(hip, ads, 1)).toBe(ads);
  });
});
