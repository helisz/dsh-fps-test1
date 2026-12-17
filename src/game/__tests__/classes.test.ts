import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TDM_CLASS,
  FLASH_FACING_HALF_ANGLE,
  GRENADE_BASE_DAMAGE,
  TDM_CLASSES,
  TDM_CLASS_ORDER,
  THROWABLE_FUSE,
  flashTimingsAt,
  getClassGuns,
  getClassPrimary,
  grenadeDamageAt,
  isTdmClassId,
  withinFacingCone,
} from '../classes';

describe('TDM classes and throwables', () => {
  it('defines the three approved classes, loadouts and cooldowns', () => {
    expect(TDM_CLASS_ORDER).toEqual(['assault', 'support', 'recon']);
    expect(DEFAULT_TDM_CLASS).toBe('assault');
    expect(getClassGuns('assault')).toEqual(['shotgun', 'smg']);
    expect(getClassGuns('support')).toEqual(['pistol', 'lmg']);
    expect(getClassGuns('recon')).toEqual(['pistol', 'sniper']);
    expect(getClassPrimary('assault')).toBe('smg');
    expect(getClassPrimary('support')).toBe('lmg');
    expect(getClassPrimary('recon')).toBe('sniper');
    expect(TDM_CLASSES.assault.throwableId).toBe('grenade');
    expect(TDM_CLASSES.support.throwableCount).toBe(2);
    expect(TDM_CLASSES.recon.throwableId).toBe('flashbang');
    expect(TDM_CLASSES.assault.skillId).toBe('adrenaline');
    expect(TDM_CLASSES.support.skillId).toBe('ammoCache');
    expect(TDM_CLASSES.recon.skillId).toBe('mark');
    expect(TDM_CLASSES.assault.skillCooldown).toBe(15);
    expect(TDM_CLASSES.support.skillCooldown).toBe(15);
    expect(TDM_CLASSES.recon.skillCooldown).toBe(20);
    expect(THROWABLE_FUSE).toBe(3);
    expect(isTdmClassId('recon')).toBe(true);
    expect(isTdmClassId('medic')).toBe(false);
  });

  it('kills at the core and falls off linearly to zero at 10m', () => {
    expect(grenadeDamageAt(0, false)).toBe(GRENADE_BASE_DAMAGE);
    expect(grenadeDamageAt(5, false)).toBe(100);
    expect(grenadeDamageAt(7.5, false)).toBeCloseTo(50, 5);
    expect(grenadeDamageAt(10, false)).toBe(0);
    expect(grenadeDamageAt(10.01, false)).toBe(0);
    expect(grenadeDamageAt(0, true)).toBe(50);
    expect(grenadeDamageAt(5, true)).toBe(50);
    expect(grenadeDamageAt(7.5, true)).toBeCloseTo(25, 5);
    expect(grenadeDamageAt(10, true)).toBe(0);
  });

  it('applies the approved flash timings and halves the thrower duration', () => {
    expect(flashTimingsAt(0, false)).toEqual({ white: 3, fade: 2 });
    expect(flashTimingsAt(5, false)).toEqual({ white: 3, fade: 2 });
    expect(flashTimingsAt(5.01, false)).toEqual({ white: 1, fade: 1 });
    expect(flashTimingsAt(10, false)).toEqual({ white: 1, fade: 1 });
    expect(flashTimingsAt(10.01, false)).toBeNull();
    expect(flashTimingsAt(0, true)).toEqual({ white: 1.5, fade: 1 });
    expect(flashTimingsAt(7, true)).toEqual({ white: 0.5, fade: 0.5 });
  });

  it('requires targets to face the blast within the approved cone', () => {
    expect(withinFacingCone(0, -1, 0, -1)).toBe(true);
    expect(withinFacingCone(0, -1, 0, 1)).toBe(false);
    expect(withinFacingCone(0, -1, 1, 0)).toBe(false);
    expect(withinFacingCone(1, 0, 0, 0)).toBe(true);
    const edge = FLASH_FACING_HALF_ANGLE - 0.02;
    expect(withinFacingCone(0, -1, Math.sin(edge), -Math.cos(edge))).toBe(true);
    const outside = FLASH_FACING_HALF_ANGLE + 0.02;
    expect(withinFacingCone(0, -1, Math.sin(outside), -Math.cos(outside))).toBe(false);
  });
});
