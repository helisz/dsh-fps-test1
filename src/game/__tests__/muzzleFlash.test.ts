import { describe, expect, it, vi } from 'vitest';
import { FLASH_CONFIGS, createMuzzleFlash } from '../muzzleFlash.js';

describe('muzzleFlash (Borderlands cel-shaded)', () => {
  it('defines distinct configs for all 5 weapon types', () => {
    expect(Object.keys(FLASH_CONFIGS)).toEqual(['pistol', 'smg', 'shotgun', 'hmg', 'sniper']);
    expect(FLASH_CONFIGS.pistol.duration).toBe(0.04);
    expect(FLASH_CONFIGS.smg.duration).toBe(0.045);
    expect(FLASH_CONFIGS.shotgun.duration).toBe(0.07);
    expect(FLASH_CONFIGS.hmg.duration).toBe(0.055);
    expect(FLASH_CONFIGS.hmg.adsDuration).toBe(0.04);
    expect(FLASH_CONFIGS.sniper.color).toBe('#33F0FF');
    expect(FLASH_CONFIGS.sniper.lightColor).toBe('#33F0FF');
  });

  it('triggers, decays light linearly, and hides group after duration', () => {
    const flash = createMuzzleFlash('shotgun');
    expect(flash.group.visible).toBe(false);
    expect(flash.light?.intensity).toBe(0);

    flash.trigger(false);
    expect(flash.group.visible).toBe(true);
    expect(flash.light?.intensity).toBeCloseTo(FLASH_CONFIGS.shotgun.lightIntensity, 4);

    flash.update(FLASH_CONFIGS.shotgun.duration / 2);
    expect(flash.group.visible).toBe(true);
    expect(flash.light?.intensity).toBeCloseTo(FLASH_CONFIGS.shotgun.lightIntensity * 0.5, 4);

    flash.update(FLASH_CONFIGS.shotgun.duration);
    expect(flash.group.visible).toBe(false);
    expect(flash.light?.intensity).toBe(0);
    flash.dispose();
  });

  it('reduces light intensity and pushes flash along -Z in ADS mode', () => {
    const flash = createMuzzleFlash('pistol');
    flash.trigger(true);
    expect(flash.group.visible).toBe(true);
    expect(flash.light?.intensity).toBeCloseTo(
      FLASH_CONFIGS.pistol.lightIntensity * FLASH_CONFIGS.pistol.adsLightMult,
      4,
    );
    const offsetGroup = flash.group.children[0];
    expect(offsetGroup.position.z).toBeLessThan(0);
    flash.dispose();
  });

  it('hides 3D mesh and emits onScopeFlash when sniper fires in full Scope-In ADS', () => {
    const onScopeFlash = vi.fn();
    const flash = createMuzzleFlash('sniper', { onScopeFlash });
    flash.trigger(true, { scopeIn: true });

    const offsetGroup = flash.group.children[0];
    const meshRoot = offsetGroup.children[0];
    expect(meshRoot.visible).toBe(false);
    expect(onScopeFlash).toHaveBeenCalledWith({
      color: '#33F0FF',
      duration: FLASH_CONFIGS.sniper.adsDuration,
    });
    expect(flash.light?.intensity).toBeGreaterThan(0);

    // Half-ADS keeps side muzzle-brake vents visible
    flash.trigger(true, { scopeIn: false });
    expect(meshRoot.visible).toBe(true);
    flash.dispose();
  });

  it('maps lmg alias cleanly to hmg config', () => {
    const flash = createMuzzleFlash('lmg');
    flash.trigger(false);
    expect(flash.light?.intensity).toBeCloseTo(FLASH_CONFIGS.hmg.lightIntensity, 4);
    flash.dispose();
  });
});
