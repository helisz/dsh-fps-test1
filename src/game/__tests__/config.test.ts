import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRIMARY_WEAPON,
  DIFFICULTIES,
  WEAPONS,
  WEAPON_ORDER,
  accuracyPercent,
  reserveAmmoFor,
  sanitizeConfig,
  sanitizePreferences,
  sanitizeSettings,
} from '../config';

describe('game configuration', () => {
  it('always exposes three distinct weapons with plausible numbers', () => {
    expect(WEAPON_ORDER).toEqual(['pistol', 'smg', 'sniper']);
    const mags = WEAPON_ORDER.map((id) => WEAPONS[id].magSize);
    expect(new Set(mags).size).toBe(3);
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      expect(w.damage).toBeGreaterThan(0);
      expect(w.fireInterval).toBeGreaterThan(0);
      expect(w.reloadTime).toBeGreaterThan(0);
      expect(w.headMult).toBeGreaterThanOrEqual(1);
    }
    expect(WEAPONS.sniper.damage).toBeGreaterThanOrEqual(100);
    expect(WEAPONS.pistol.reserveMags).toBe(4);
    expect(WEAPONS.smg.reserveMags).toBe(3);
    expect(WEAPONS.sniper.reserveMags).toBe(2);
    expect(reserveAmmoFor('pistol')).toBe(48);
    expect(reserveAmmoFor('smg')).toBe(90);
    expect(reserveAmmoFor('sniper')).toBe(10);
  });

  it('keeps difficulty changes strictly in the AI domain', () => {
    for (const id of ['easy', 'normal', 'hard'] as const) {
      const d = DIFFICULTIES[id];
      expect(d.reactionMin).toBeGreaterThan(0);
      expect(d.reactionMax).toBeGreaterThanOrEqual(d.reactionMin);
      expect(d.aimErrorMult).toBeGreaterThan(0);
    }
    expect(DIFFICULTIES.easy.reactionMin).toBeGreaterThan(DIFFICULTIES.hard.reactionMin);
    expect(DIFFICULTIES.easy.aimErrorMult).toBeGreaterThan(DIFFICULTIES.hard.aimErrorMult);
    expect(DIFFICULTIES.hard.turnRate).toBeGreaterThan(DIFFICULTIES.easy.turnRate);
    expect(DIFFICULTIES.hard.erraticStrength).toBeGreaterThan(DIFFICULTIES.normal.erraticStrength);
    expect(DIFFICULTIES.normal.erraticStrength).toBeGreaterThan(DIFFICULTIES.easy.erraticStrength);
    expect(DIFFICULTIES.hard.strafeSwitchMin).toBeLessThan(DIFFICULTIES.easy.strafeSwitchMin);
  });

  it('sanitizes stored preferences and clamps values', () => {
    const s = sanitizeSettings({ sensitivity: 99, fov: 3, volume: 10, gore: false, graphics: 'ultra' as never });
    expect(s.sensitivity).toBe(3);
    expect(s.fov).toBe(60);
    expect(s.volume).toBe(1);
    expect(s.gore).toBe(false);
    expect(s.graphics).toBe('auto');
    expect(s.autoFire).toBe(false);
    expect(sanitizeSettings({ autoFire: true }).autoFire).toBe(true);
    expect(sanitizeSettings({ autoFire: 'yes' as never }).autoFire).toBe(false);

    const c = sanitizeConfig({ blueSize: 99, redSize: -5, difficulty: 'nope' as never, scoreLimit: 9999, timeLimit: 1 });
    expect(c.blueSize).toBe(10);
    expect(c.redSize).toBe(1);
    expect(c.difficulty).toBe('normal');
    expect(c.scoreLimit).toBe(100);
    expect(c.timeLimit).toBe(60);

    const p = sanitizePreferences(null);
    expect(p.config.blueSize).toBeGreaterThanOrEqual(1);
    expect(p.settings.fov).toBeGreaterThanOrEqual(60);
    expect(p.settings.autoFire).toBe(false);
  });

  it('starts on the SMG primary and makes ADS tighter than hip fire', () => {
    expect(DEFAULT_PRIMARY_WEAPON).toBe('smg');
    expect(DEFAULT_PRIMARY_WEAPON).not.toBe('pistol');
    for (const id of ['pistol', 'smg'] as const) {
      const w = WEAPONS[id];
      expect(w.scopeFov).toBeLessThan(90);
      expect(w.scopedSpread).toBeLessThan(w.spreadStanding);
      expect(w.scopedMovingSpread).toBeLessThan(w.spreadMoving);
    }
  });

  it('keeps supported graphics quality values', () => {
    expect(sanitizeSettings({ graphics: 'high' }).graphics).toBe('high');
    expect(sanitizeSettings({ graphics: 'balanced' }).graphics).toBe('balanced');
    expect(sanitizeSettings({ graphics: 'low' }).graphics).toBe('low');
    expect(sanitizeSettings({ graphics: 'auto' }).graphics).toBe('auto');
  });

  it('formats accuracy safely', () => {
    expect(accuracyPercent(0, 0)).toBe(0);
    expect(accuracyPercent(3, 10)).toBe(30);
  });
});
