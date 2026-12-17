import { describe, expect, it } from 'vitest';
import { MAPS, WEAPONS, ZOMBIE_WEAPON_ORDER, sanitizeConfig } from '../config';
import { getClassGuns } from '../classes';
import {
  ZOMBIE_DIFFICULTY,
  ZOMBIE_KINDS,
  ZOMBIE_SHOP,
  ZOMBIE_SHOP_WEAPON_ORDER,
  ZOMBIE_WAVE_END_DELAY,
  getBossHealth,
  getZombieReserveAmmo,
  getZombieWave,
  getZombieWaveForDifficulty,
  waveClearBonus,
} from '../zombieData';
import {
  SPOOKY_PLAYER_SPAWN,
  SPOOKY_STAIR,
  SPOOKY_WINDOWS,
  spookyGroundHeightAt,
} from '../world/spookyHouseData';

describe('Zombie Survival data', () => {
  it('waits two seconds after the last kill before completing a wave', () => {
    expect(ZOMBIE_WAVE_END_DELAY).toBe(2);
  });

  it('keeps the five shared weapons and class loadouts intact', () => {
    expect(getClassGuns('assault')).toEqual(['shotgun', 'smg']);
    expect(getClassGuns('support')).toEqual(['pistol', 'lmg']);
    expect(getClassGuns('recon')).toEqual(['pistol', 'sniper']);
    expect(WEAPONS.pistol.reserveMags).toBe(4);
    expect(WEAPONS.smg.reserveMags).toBe(3);
    expect(WEAPONS.sniper.reserveMags).toBe(2);
    expect(WEAPONS.shotgun.pellets).toBe(8);
    expect(WEAPONS.shotgun.magSize).toBe(6);
    expect(WEAPONS.shotgun.reserveMags).toBe(4);
    expect(WEAPONS.lmg.magSize).toBe(80);
    expect(WEAPONS.lmg.reserveMags).toBe(2);
    expect(WEAPONS.lmg.damage).toBeGreaterThan(WEAPONS.smg.damage);
    expect(WEAPONS.shotgun.reloadTime).toBeGreaterThan(WEAPONS.smg.reloadTime);
  });

  it('doubles reserve ammunition in Zombie mode while keeping TDM unchanged', () => {
    expect(getZombieReserveAmmo('pistol')).toBe(96);
    expect(getZombieReserveAmmo('smg')).toBe(180);
    expect(getZombieReserveAmmo('sniper')).toBe(20);
    expect(getZombieReserveAmmo('shotgun')).toBe(48);
    expect(getZombieReserveAmmo('lmg')).toBe(320);
  });

  it('registers Spooky House as a zombie map and sanitizes that selection', () => {
    const map = MAPS.find((m) => m.id === 'spooky-house');
    expect(map).toBeDefined();
    expect(map!.mode).toBe('zombie');
    expect(sanitizeConfig({ mapId: 'spooky-house' }).mapId).toBe('spooky-house');
    expect(sanitizeConfig({ mapId: 'not-a-map' as never }).mapId).toBe('ice-arena');
  });

  it('uses 20% slower base speeds for all zombie kinds including Boss', () => {
    expect(ZOMBIE_KINDS.walker.speed).toBeCloseTo(1.92, 5);
    expect(ZOMBIE_KINDS.runner.speed).toBeCloseTo(3.36, 5);
    expect(ZOMBIE_KINDS.spitter.speed).toBeCloseTo(1.6, 5);
    expect(ZOMBIE_KINDS.brute.speed).toBeCloseTo(1.6, 5);
  });

  it('grows waves and schedules a brute every fifth wave', () => {
    expect(getZombieWave(1)).toEqual({ walkers: 6, runners: 0, spitters: 0, brutes: 0 });
    expect(getZombieWave(2).spitters).toBe(2);
    expect(getZombieWave(3).runners).toBe(3);
    expect(getZombieWave(5).brutes).toBe(1);
    expect(getZombieWave(10).brutes).toBe(1);
    expect(getZombieWave(12).walkers).toBeGreaterThan(getZombieWave(10).walkers);
    expect(getZombieWave(11).brutes).toBe(0);
  });

  it('scales zombie durability, damage, and 20% reduced counts with difficulty while preserving boss count', () => {
    const easy = getZombieWaveForDifficulty(6, 'easy');
    const normal = getZombieWaveForDifficulty(6, 'normal');
    const hard = getZombieWaveForDifficulty(6, 'hard');
    // Base wave 6: walkers 14, runners 4, spitters 4 -> Normal * 0.8 => 11, 3, 3
    expect(normal).toEqual({ walkers: 11, runners: 3, spitters: 3, brutes: 0 });
    expect(hard.walkers).toBeGreaterThanOrEqual(normal.walkers);
    expect(normal.walkers).toBeGreaterThanOrEqual(easy.walkers);
    expect(ZOMBIE_DIFFICULTY.hard.hpMult).toBeGreaterThan(ZOMBIE_DIFFICULTY.normal.hpMult);
    expect(ZOMBIE_DIFFICULTY.easy.damageMult).toBeLessThan(ZOMBIE_DIFFICULTY.normal.damageMult);
    expect(getZombieWaveForDifficulty(5, 'easy').brutes).toBe(1);
    expect(getZombieWaveForDifficulty(5, 'normal').brutes).toBe(1);
    expect(getZombieWaveForDifficulty(5, 'hard').brutes).toBe(1);
    expect(ZOMBIE_DIFFICULTY.hard.activeCap).toBeGreaterThan(ZOMBIE_DIFFICULTY.easy.activeCap);
  });

  it('pays more for later waves and gives bosses more health', () => {
    expect(waveClearBonus(2)).toBeGreaterThan(waveClearBonus(1));
    expect(getBossHealth(10)).toBeGreaterThan(getBossHealth(5));
    expect(getBossHealth(5)).toBeGreaterThanOrEqual(ZOMBIE_KINDS.brute.hp);
  });

  it('sells Rustbore 12 first at 500, Rattler SMG second at 800 and M250 Butcher third at 1800', () => {
    expect(ZOMBIE_WEAPON_ORDER).toEqual(['pistol', 'shotgun', 'smg', 'lmg']);
    expect(ZOMBIE_SHOP_WEAPON_ORDER).toEqual(['shotgun', 'smg', 'lmg']);
    expect(ZOMBIE_SHOP.weaponPrices).toEqual({ shotgun: 500, smg: 800, lmg: 1800 });
    expect(ZOMBIE_SHOP.weaponPrices.shotgun).toBeLessThan(ZOMBIE_SHOP.weaponPrices.smg);
    expect(ZOMBIE_SHOP.weaponPrices.smg).toBeLessThan(ZOMBIE_SHOP.weaponPrices.lmg);
    expect(ZOMBIE_SHOP.ammoPrices).toEqual({ pistol: 50, smg: 90, shotgun: 125, lmg: 200 });
    expect(ZOMBIE_SHOP.health).toEqual({ price: 100, amount: 100 });
    for (const kind of Object.values(ZOMBIE_KINDS)) {
      expect(kind.hp).toBeGreaterThan(0);
      expect(kind.speed).toBeGreaterThan(0);
      expect(kind.damage).toBeGreaterThan(0);
      expect(kind.points).toBeGreaterThan(0);
      expect(kind.attackInterval).toBeGreaterThan(0);
    }
  });
});

describe('Spooky House layout data', () => {
  it('provides eight exterior window entries, two per side', () => {
    expect(SPOOKY_WINDOWS).toHaveLength(8);
    expect(new Set(SPOOKY_WINDOWS.map((w) => w.id)).size).toBe(8);
    for (const wall of ['north', 'south', 'east', 'west'] as const) {
      expect(SPOOKY_WINDOWS.filter((w) => w.wall === wall)).toHaveLength(2);
    }
  });

  it('spawns the player on the ground floor and provides a walkable ramp to the landing', () => {
    expect(spookyGroundHeightAt(SPOOKY_PLAYER_SPAWN.x, SPOOKY_PLAYER_SPAWN.z)).toBe(0);
    expect(spookyGroundHeightAt(0, SPOOKY_STAIR.rampMaxZ)).toBe(0);
    const rampMidZ = (SPOOKY_STAIR.rampMinZ + SPOOKY_STAIR.rampMaxZ) / 2;
    expect(spookyGroundHeightAt(0, rampMidZ)).toBeCloseTo(SPOOKY_STAIR.topY * 0.5, 5);
    expect(spookyGroundHeightAt(0, SPOOKY_STAIR.landingMinZ)).toBe(SPOOKY_STAIR.topY);
    expect(spookyGroundHeightAt(0, SPOOKY_STAIR.landingMinZ + 0.5)).toBe(SPOOKY_STAIR.topY);
    expect(spookyGroundHeightAt(5, -7)).toBe(0);
  });
});
