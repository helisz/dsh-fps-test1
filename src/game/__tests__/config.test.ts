import { describe, expect, it } from 'vitest';
import {
  ALL_WEAPON_ORDER,
  DEFAULT_MATCH_CONFIG,
  DIFFICULTIES,
  MAPS,
  MAX_PENETRATION_TARGETS,
  PLAYER_GRAVITY,
  PLAYER_JUMP_HEIGHT,
  PLAYER_JUMP_VELOCITY,
  SCORE_LIMIT_OPTIONS,
  WEAPONS,
  accuracyPercent,
  damageFalloffAt,
  penetrationDamageMult,
  reserveAmmoFor,
  resolveGraphicsOptions,
  sanitizeConfig,
  sanitizePreferences,
  sanitizeSettings,
  tdmTeamBotCounts,
} from '../config';
import { DEFAULT_TDM_CLASS, TDM_CLASSES, TDM_CLASS_ORDER, getClassGuns, getClassPrimary } from '../classes';

describe('game configuration', () => {
  it('defines three TDM classes with different loadouts and five plausible weapons', () => {
    expect(TDM_CLASS_ORDER).toEqual(['assault', 'support', 'recon']);
    expect(getClassGuns('assault')).toEqual(['shotgun', 'smg']);
    expect(getClassGuns('support')).toEqual(['pistol', 'lmg']);
    expect(getClassGuns('recon')).toEqual(['pistol', 'sniper']);
    expect(TDM_CLASSES.assault.throwableId).toBe('grenade');
    expect(TDM_CLASSES.assault.throwableCount).toBe(1);
    expect(TDM_CLASSES.support.throwableCount).toBe(2);
    expect(TDM_CLASSES.recon.throwableId).toBe('flashbang');
    expect(TDM_CLASSES.recon.throwableCount).toBe(1);
    expect(TDM_CLASSES.assault.skillId).toBe('adrenaline');
    expect(TDM_CLASSES.support.skillId).toBe('ammoCache');
    expect(TDM_CLASSES.recon.skillId).toBe('mark');
    expect(TDM_CLASSES.assault.skillCooldown).toBe(15);
    expect(TDM_CLASSES.support.skillCooldown).toBe(15);
    expect(TDM_CLASSES.recon.skillCooldown).toBe(20);
    const primary = new Set(TDM_CLASS_ORDER.map((id) => getClassPrimary(id)));
    expect(primary.size).toBe(3);
    expect(new Set(TDM_CLASS_ORDER.flatMap((id) => getClassGuns(id))).size).toBe(5);
    expect(ALL_WEAPON_ORDER).toEqual(['pistol', 'smg', 'sniper', 'shotgun', 'lmg']);
    for (const id of ALL_WEAPON_ORDER) {
      const w = WEAPONS[id];
      expect(w.damage).toBeGreaterThan(0);
      expect(w.fireInterval).toBeGreaterThan(0);
      expect(w.reloadTime).toBeGreaterThan(0);
      expect(w.headMult).toBeGreaterThanOrEqual(1);
    }
    expect(WEAPONS.sniper.damage).toBe(190);
    expect(WEAPONS.sniper.limbMult).toBeCloseTo(0.55, 5);
    expect(WEAPONS.sniper.damage).toBeGreaterThanOrEqual(180);
    expect(WEAPONS.pistol.reserveMags).toBe(4);
    expect(WEAPONS.smg.reserveMags).toBe(3);
    expect(WEAPONS.sniper.reserveMags).toBe(2);
    expect(reserveAmmoFor('pistol')).toBe(48);
    expect(reserveAmmoFor('smg')).toBe(90);
    expect(reserveAmmoFor('sniper')).toBe(10);
  });

  it('registers Shipment as a compact 40x40 TDM map', () => {
    const shipment = MAPS.find((m) => m.id === 'shipment');
    expect(shipment).toBeDefined();
    expect(shipment?.name).toBe('Shipment');
    expect(shipment?.mode).toBe('tdm');
    expect(shipment?.size).toBe('40×40m');
    expect(sanitizeConfig({ mapId: 'shipment' }).mapId).toBe('shipment');
  });

  it('defaults TDM options to Normal 5v5, 60 kills and 5 minutes, with 90/120 kill limits', () => {
    expect(sanitizeSettings(null).fov).toBe(75);
    expect(PLAYER_JUMP_HEIGHT).toBeCloseTo(1.1, 6);
    expect((PLAYER_JUMP_VELOCITY * PLAYER_JUMP_VELOCITY) / (2 * PLAYER_GRAVITY)).toBeCloseTo(1.1, 6);
    expect(DEFAULT_MATCH_CONFIG.difficulty).toBe('normal');
    expect(DEFAULT_MATCH_CONFIG.playerTeam).toBe('blue');
    expect(DEFAULT_MATCH_CONFIG.blueSize).toBe(5);
    expect(DEFAULT_MATCH_CONFIG.redSize).toBe(5);
    expect(DEFAULT_MATCH_CONFIG.scoreLimit).toBe(60);
    expect(DEFAULT_MATCH_CONFIG.timeLimit).toBe(300);
    expect(SCORE_LIMIT_OPTIONS).toEqual([15, 30, 45, 60, 90, 120]);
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
    expect(s.godMode).toBe(false);
    expect(sanitizeSettings({ godMode: true }).godMode).toBe(true);
    expect(s.uiScale).toBe(1);
    expect(sanitizeSettings({ uiScale: 3 }).uiScale).toBe(2);
    expect(sanitizeSettings({ uiScale: 0.1 }).uiScale).toBe(0.5);
    expect(s.touchAimAssistPreset).toBe('medium');
    expect(sanitizeSettings({ touchAimAssistPreset: 'high' }).touchAimAssistPreset).toBe('high');
    expect(sanitizeSettings({ touchAimAssistPreset: 'lock' as never }).touchAimAssistPreset).toBe(
      'medium',
    );
    expect(s.sfxVolume).toBe(0.9);
    expect(s.uiVolume).toBe(0.8);
    expect(s.ambientVolume).toBe(0.7);
    expect(s.audioSpatial).toBe('hrtf');
    const audio = sanitizeSettings({
      sfxVolume: 9,
      uiVolume: -2,
      ambientVolume: 0.42,
      audioSpatial: 'equalpower',
    });
    expect(audio.sfxVolume).toBe(1);
    expect(audio.uiVolume).toBe(0);
    expect(audio.ambientVolume).toBe(0.4);
    expect(audio.audioSpatial).toBe('equalpower');
    expect(sanitizeSettings({ audioSpatial: 'bogus' as never }).audioSpatial).toBe('hrtf');
    expect(s.autoFire).toBe(false);
    expect(sanitizeSettings({ autoFire: true }).autoFire).toBe(true);
    expect(sanitizeSettings({ autoFire: 'yes' as never }).autoFire).toBe(false);

    const c = sanitizeConfig({ blueSize: 99, redSize: -5, difficulty: 'nope' as never, scoreLimit: 9999, timeLimit: 1 });
    expect(c.blueSize).toBe(10);
    expect(c.playerClass).toBe('assault');
    expect(sanitizeConfig({ playerClass: 'recon' }).playerClass).toBe('recon');
    expect(sanitizeConfig({ playerClass: 'medic' as never }).playerClass).toBe('assault');
    expect(c.redSize).toBe(1);
    expect(c.difficulty).toBe('normal');
    expect(c.scoreLimit).toBe(120);
    expect(c.timeLimit).toBe(60);
    expect(c.playerTeam).toBe('blue');
    expect(sanitizeConfig({ playerTeam: 'red' }).playerTeam).toBe('red');
    expect(sanitizeConfig({ playerTeam: 'green' as never }).playerTeam).toBe('blue');
    expect(tdmTeamBotCounts(5, 5, 'blue')).toEqual({ blue: 4, red: 5 });
    expect(tdmTeamBotCounts(5, 5, 'red')).toEqual({ blue: 5, red: 4 });
    expect(tdmTeamBotCounts(1, 3, 'blue')).toEqual({ blue: 0, red: 3 });
    expect(tdmTeamBotCounts(3, 1, 'red')).toEqual({ blue: 3, red: 0 });
    expect(sanitizeConfig({ scoreLimit: 90 }).scoreLimit).toBe(90);
    expect(sanitizeConfig({ scoreLimit: 120 }).scoreLimit).toBe(120);

    const p = sanitizePreferences(null);
    expect(p.config.playerClass).toBe('assault');
    expect(p.config.blueSize).toBeGreaterThanOrEqual(1);
    expect(p.settings.fov).toBeGreaterThanOrEqual(60);
    expect(p.settings.autoFire).toBe(false);
  });

  it('spawns the default Assault class on its SMG primary and makes ADS tighter than hip fire', () => {
    expect(DEFAULT_TDM_CLASS).toBe('assault');
    expect(getClassPrimary(DEFAULT_TDM_CLASS)).toBe('smg');
    expect(getClassPrimary(DEFAULT_TDM_CLASS)).not.toBe('pistol');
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

  it('sanitizes and resolves advanced graphics options with anti-aliasing enabled by default', () => {
    const def = sanitizeSettings(null);
    expect(def.antiAlias).toBe(true);
    expect(def.shadows).toBe('auto');
    expect(def.resolutionScale).toBe(0);
    expect(def.postProcessing).toBe('auto');
    expect(def.showFps).toBe(false);

    const desktopAuto = resolveGraphicsOptions(def, false);
    expect(desktopAuto).toEqual({
      tier: 'balanced',
      antiAlias: true,
      shadows: 'low',
      resolutionScale: 1.0,
      postProcessing: false,
      showFps: false,
    });

    const mobileAuto = resolveGraphicsOptions(def, true);
    expect(mobileAuto).toEqual({
      tier: 'low',
      antiAlias: true,
      shadows: 'off',
      resolutionScale: 0.85,
      postProcessing: false,
      showFps: false,
    });

    const custom = sanitizeSettings({
      graphics: 'low',
      antiAlias: false,
      shadows: 'high',
      resolutionScale: 2.5,
      postProcessing: 'on',
      showFps: true,
    });
    expect(custom.resolutionScale).toBe(1.5);
    const low = sanitizeSettings({ resolutionScale: 0.5 });
    expect(low.resolutionScale).toBe(0.5);
    expect(resolveGraphicsOptions(low, true).resolutionScale).toBe(0.5);
    const mid = sanitizeSettings({ resolutionScale: 0.65 });
    expect(mid.resolutionScale).toBe(0.65);
    expect(resolveGraphicsOptions(mid, false).resolutionScale).toBe(0.65);
    const tooLow = sanitizeSettings({ resolutionScale: 0.2 });
    expect(tooLow.resolutionScale).toBe(0.5);
    const resolvedCustom = resolveGraphicsOptions(custom, true);
    expect(resolvedCustom).toEqual({
      tier: 'low',
      antiAlias: false,
      shadows: 'high',
      resolutionScale: 1.5,
      postProcessing: true,
      showFps: true,
    });
  });

  it('formats accuracy safely', () => {
    expect(accuracyPercent(0, 0)).toBe(0);
    expect(accuracyPercent(3, 10)).toBe(30);
  });

  it('balances shotgun damage, falloff and sniper penetration', () => {
    const shotgun = WEAPONS.shotgun;
    expect(shotgun.damage).toBe(30);
    expect(shotgun.pellets).toBe(8);
    expect(shotgun.headMult).toBe(1.5);
    expect(shotgun.fireInterval).toBeCloseTo(0.66, 5);
    expect(shotgun.spreadStanding).toBeCloseTo(0.03, 5);
    expect(shotgun.range).toBe(40);
    expect(shotgun.damageFalloff).toEqual({
      fullRange: 10,
      falloffEnd: 26,
      midMult: 0.62,
      minMult: 0.38,
    });
    expect(damageFalloffAt(5, shotgun)).toBe(1);
    expect(damageFalloffAt(10, shotgun)).toBe(1);
    expect(damageFalloffAt(26, shotgun)).toBeCloseTo(0.62, 5);
    expect(damageFalloffAt(40, shotgun)).toBeCloseTo(0.38, 5);
    expect(damageFalloffAt(18, shotgun)).toBeCloseTo(0.81, 5);
    expect(damageFalloffAt(10, WEAPONS.sniper)).toBe(1);

    expect(MAX_PENETRATION_TARGETS).toBe(3);
    expect(penetrationDamageMult(0)).toBe(1);
    expect(penetrationDamageMult(1)).toBeCloseTo(0.7, 5);
    expect(penetrationDamageMult(2)).toBeCloseTo(0.5, 5);
    expect(penetrationDamageMult(3)).toBe(0);
  });
});
