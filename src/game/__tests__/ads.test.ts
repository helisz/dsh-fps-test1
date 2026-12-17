import { describe, expect, it } from 'vitest';
import {
  ADS_RAISE_TIME,
  adsRaiseSpread,
  advanceAdsProgress,
} from '../ads';

describe('weapon ADS timing and raise accuracy', () => {
  it('gives the HMG a 0.8s raise and keeps other weapons fast', () => {
    expect(ADS_RAISE_TIME.lmg).toBe(0.8);
    for (const id of ['pistol', 'smg', 'sniper', 'shotgun'] as const) {
      expect(ADS_RAISE_TIME[id]).toBeLessThanOrEqual(0.2);
    }
  });

  it('reaches full aim at 0.8s for the HMG and 0.12s for the SMG, then lowers smoothly', () => {
    expect(advanceAdsProgress(0, true, 0.4, 'lmg')).toBeCloseTo(0.5, 5);
    expect(advanceAdsProgress(0, true, 0.8, 'lmg')).toBe(1);
    expect(advanceAdsProgress(0, true, 0.12, 'smg')).toBe(1);
    expect(advanceAdsProgress(1, false, 0.075, 'lmg')).toBeCloseTo(0.5, 5);
    expect(advanceAdsProgress(0.2, false, 5, 'lmg')).toBe(0);
  });

  it('makes HMG shots far less accurate while raising, converging only at full aim', () => {
    const hip = 0.008;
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
