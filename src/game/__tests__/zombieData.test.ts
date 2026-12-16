import { describe, expect, it } from 'vitest';
import { MAPS, WEAPONS, WEAPON_ORDER, sanitizeConfig } from '../config';
import {
  ZOMBIE_DIFFICULTY,
  ZOMBIE_KINDS,
  ZOMBIE_SHOP,
  getBossHealth,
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
  it('adds two zombie-only weapons without changing the TDM loadout', () => {
    expect(WEAPON_ORDER).toEqual(['pistol', 'smg', 'sniper']);
    expect(WEAPONS.shotgun.pellets).toBe(8);
    expect(WEAPONS.shotgun.magSize).toBe(6);
    expect(WEAPONS.lmg.magSize).toBe(80);
    expect(WEAPONS.lmg.damage).toBeGreaterThan(WEAPONS.smg.damage);
    expect(WEAPONS.shotgun.reloadTime).toBeGreaterThan(WEAPONS.smg.reloadTime);
  });

  it('registers Spooky House as a zombie map and sanitizes that selection', () => {
    const map = MAPS.find((m) => m.id === 'spooky-house');
    expect(map).toBeDefined();
    expect(map!.mode).toBe('zombie');
    expect(sanitizeConfig({ mapId: 'spooky-house' }).mapId).toBe('spooky-house');
    expect(sanitizeConfig({ mapId: 'not-a-map' as never }).mapId).toBe('ice-arena');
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

  it('scales zombie durability, damage, and counts with difficulty', () => {
    const easy = getZombieWaveForDifficulty(6, 'easy');
    const normal = getZombieWaveForDifficulty(6, 'normal');
    const hard = getZombieWaveForDifficulty(6, 'hard');
    expect(hard.walkers).toBeGreaterThanOrEqual(normal.walkers);
    expect(normal.walkers).toBeGreaterThanOrEqual(easy.walkers);
    expect(ZOMBIE_DIFFICULTY.hard.hpMult).toBeGreaterThan(ZOMBIE_DIFFICULTY.normal.hpMult);
    expect(ZOMBIE_DIFFICULTY.easy.damageMult).toBeLessThan(ZOMBIE_DIFFICULTY.normal.damageMult);
    expect(getZombieWaveForDifficulty(5, 'easy').brutes).toBe(1);
    expect(ZOMBIE_DIFFICULTY.hard.activeCap).toBeGreaterThan(ZOMBIE_DIFFICULTY.easy.activeCap);
  });

  it('pays more for later waves and gives bosses more health', () => {
    expect(waveClearBonus(2)).toBeGreaterThan(waveClearBonus(1));
    expect(getBossHealth(10)).toBeGreaterThan(getBossHealth(5));
    expect(getBossHealth(5)).toBeGreaterThanOrEqual(ZOMBIE_KINDS.brute.hp);
  });

  it('keeps shop prices and enemy stats positive', () => {
    expect(ZOMBIE_SHOP.weaponPrices.smg).toBeLessThan(ZOMBIE_SHOP.weaponPrices.shotgun);
    expect(ZOMBIE_SHOP.weaponPrices.shotgun).toBeLessThan(ZOMBIE_SHOP.weaponPrices.lmg);
    expect(ZOMBIE_SHOP.health.price).toBeGreaterThan(0);
    expect(ZOMBIE_SHOP.ammoPrices.lmg).toBeGreaterThan(ZOMBIE_SHOP.ammoPrices.pistol);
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
    expect(spookyGroundHeightAt(0, -4.8)).toBeCloseTo(0.8, 5);
    expect(spookyGroundHeightAt(0, SPOOKY_STAIR.landingMinZ + 0.5)).toBe(SPOOKY_STAIR.topY);
    expect(spookyGroundHeightAt(5, -7)).toBe(0);
  });
});
