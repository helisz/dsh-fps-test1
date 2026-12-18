import { describe, expect, it } from 'vitest';
import { NavGrid } from '../nav';
import {
  DESTINY_BIG_BOSS_BASE_HP,
  DESTINY_BIG_BOSS_EVERY,
  DESTINY_CARD_ORDER,
  DESTINY_CARDS,
  DESTINY_DIFFICULTY,
  DESTINY_ENEMY_BULLET_SPEED,
  DESTINY_ENEMY_DAMAGE_SCALE,
  DESTINY_ENEMY_AGGRESSION,
  DESTINY_LOADOUT_POOL,
  DESTINY_LOADOUT_SIZE,
  DESTINY_WEAPON_TYPES,
  DESTINY_WEAPON_CHOICES,
  DESTINY_WAVES_PER_LEVEL,
  DESTINY_ZOMBIE_SHARE,
  DESTINY_ZOMBIE_ATTACK_INTERVAL_MULT,
  destinyBasicEnemyComposition,
  destinyBigBossHealth,
  destinyEnemyDamage,
  destinyEnemyBulletSpeed,
  destinyGruntHealth,
  destinyMiniBossHealth,
  destinyWeaponsOfType,
  destinyModifiersFor,
  emptyDestinyStacks,
  rollDestinyCards,
} from '../destiny/destinyData';
import { MAPS, WEAPONS } from '../config';
import { sanitizeDestinyLoadout } from '../destinyLoadoutPrefs';
import {
  DESTINY_GATE,
  DESTINY_LEVEL_SPAWN,
  DESTINY_PYLONS,
  DESTINY_SPAWN_POINTS,
  destinyGroundHeightAt,
  destinyIsOnMap,
} from '../world/destinyArenaData';

describe('Destiny mode data', () => {
  it('registers the Destiny arena as its own map and mode', () => {
    const map = MAPS.find((m) => m.id === 'destiny-arena');
    expect(map?.mode).toBe('destiny');
    expect(map?.size).toBe('32×32m');
    expect(DESTINY_WEAPON_CHOICES).toEqual(DESTINY_LOADOUT_POOL);
    expect(DESTINY_LOADOUT_POOL).toHaveLength(10);
    expect(new Set(DESTINY_LOADOUT_POOL).size).toBe(10);
    expect(DESTINY_LOADOUT_SIZE).toBe(2);
    expect(DESTINY_WAVES_PER_LEVEL).toBe(3);
    expect(DESTINY_BIG_BOSS_EVERY).toBe(3);
  });

  it('groups the ten Destiny armory weapons into six selectable types', () => {
    expect(DESTINY_WEAPON_TYPES.map((t) => t.id)).toEqual([
      'pistol',
      'smg',
      'autoRifle',
      'sniper',
      'shotgun',
      'lmg',
    ]);
    expect(destinyWeaponsOfType('pistol')).toEqual(['theLastWord', 'hawkmoon']);
    expect(destinyWeaponsOfType('smg')).toEqual(['zhaloSupercell']);
    expect(destinyWeaponsOfType('autoRifle')).toEqual(['surosRegime', 'necrochasm']);
    expect(destinyWeaponsOfType('sniper')).toEqual(['iceBreaker', 'blackSpindle']);
    expect(destinyWeaponsOfType('shotgun')).toEqual(['fourthHorseman', 'universalRemote']);
    expect(destinyWeaponsOfType('lmg')).toEqual(['thunderlord']);
    for (const id of DESTINY_LOADOUT_POOL) {
      expect(WEAPONS[id].destinyOnly).toBe(true);
      expect(WEAPONS[id].weaponType).toBeTruthy();
    }
  });

  it('sets auto rifle damage 30% above SMG and fire rate 30% slower', () => {
    const smg = WEAPONS.smg;
    for (const id of ['surosRegime', 'necrochasm'] as const) {
      const rifle = WEAPONS[id];
      expect(rifle.weaponType).toBe('autoRifle');
      expect(rifle.damage).toBe(24);
      expect(rifle.damage / smg.damage).toBeCloseTo(1.3, 1);
      expect(rifle.fireInterval).toBeCloseTo(smg.fireInterval / 0.7, 3);
    }
  });

  it('sanitizes two-weapon Destiny loadouts and rejects duplicates or unknown guns', () => {
    expect(sanitizeDestinyLoadout(['theLastWord', 'surosRegime'])).toEqual([
      'theLastWord',
      'surosRegime',
    ]);
    expect(sanitizeDestinyLoadout(['theLastWord', 'theLastWord'])).toEqual([]);
    expect(sanitizeDestinyLoadout(['theLastWord'])).toEqual([]);
    expect(sanitizeDestinyLoadout(['smg', 'theLastWord'])).toEqual([]);
    expect(sanitizeDestinyLoadout(['theLastWord', 'bogus'])).toEqual([]);
  });

  it('rolls three unique upgrade cards and respects max stacks', () => {
    const stacks = emptyDestinyStacks();
    const seq = [0.05, 0.1, 0.2];
    let i = 0;
    const cards = rollDestinyCards(stacks, 3, () => seq[i++ % seq.length]);
    expect(cards).toHaveLength(3);
    expect(new Set(cards).size).toBe(3);
    for (const id of DESTINY_CARD_ORDER) stacks[id] = DESTINY_CARDS[id].maxStacks;
    expect(rollDestinyCards(stacks)).toEqual([]);
  });

  it('computes stacking modifiers and scales enemy stats by level and difficulty', () => {
    const stacks = emptyDestinyStacks();
    stacks.hollowPoints = 2;
    stacks.rapidFire = 1;
    stacks.extendedMags = 1;
    stacks.vitality = 2;
    stacks.reinforcedPlating = 1;
    stacks.steadyAim = 1;
    const mods = destinyModifiersFor(stacks);
    expect(mods.damageMult).toBeCloseTo(1.3, 5);
    expect(mods.fireRateMult).toBeCloseTo(1.1, 5);
    expect(mods.magSizeMult).toBeCloseTo(1.2, 5);
    expect(mods.bonusMaxHealth).toBe(50);
    expect(mods.bonusMaxShield).toBe(25);
    expect(mods.spreadMult).toBeCloseTo(0.85, 5);

    expect(destinyGruntHealth(1, 'normal')).toBe(100);
    expect(destinyGruntHealth(2, 'normal')).toBe(120);
    expect(destinyGruntHealth(1, 'hard')).toBeGreaterThan(destinyGruntHealth(1, 'normal'));
    expect(destinyMiniBossHealth(1, 'normal')).toBe(900);
    expect(destinyBigBossHealth(1, 'normal')).toBe(DESTINY_BIG_BOSS_BASE_HP);
    expect(destinyBigBossHealth(4, 'normal')).toBeGreaterThan(destinyBigBossHealth(1, 'normal'));
    expect(destinyEnemyDamage(1, 'hard', 10)).toBeCloseTo(
      10 * DESTINY_DIFFICULTY.hard.enemyDamageMult * DESTINY_ENEMY_DAMAGE_SCALE,
      5,
    );
    expect(DESTINY_ENEMY_DAMAGE_SCALE).toBe(0.5);
    expect(DESTINY_ENEMY_AGGRESSION.reactionMult).toBeGreaterThan(1);
    expect(DESTINY_ENEMY_AGGRESSION.burstPauseMult).toBeGreaterThan(1);
    expect(DESTINY_ENEMY_AGGRESSION.burstLengthMult).toBeLessThan(1);
    expect(DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult).toBeGreaterThan(1);
    expect(DESTINY_ZOMBIE_SHARE).toBe(0.6);
    expect(DESTINY_ZOMBIE_ATTACK_INTERVAL_MULT).toBeGreaterThan(1);
    expect(destinyBasicEnemyComposition(3)).toEqual({ zombies: 2, bots: 1 });
    expect(destinyBasicEnemyComposition(4)).toEqual({ zombies: 2, bots: 2 });
    expect(destinyBasicEnemyComposition(5)).toEqual({ zombies: 3, bots: 2 });
    expect(DESTINY_ENEMY_BULLET_SPEED).toBe(20);
    expect(destinyEnemyBulletSpeed('easy')).toBeCloseTo(18, 5);
    expect(destinyEnemyBulletSpeed('normal')).toBe(20);
    expect(destinyEnemyBulletSpeed('hard')).toBeCloseTo(22, 5);
    expect(DESTINY_DIFFICULTY.easy.leadFactor).toBeLessThan(DESTINY_DIFFICULTY.normal.leadFactor);
    expect(DESTINY_DIFFICULTY.normal.leadFactor).toBeLessThan(DESTINY_DIFFICULTY.hard.leadFactor);
    expect(DESTINY_DIFFICULTY.hard.damageTakenMult).toBeGreaterThan(
      DESTINY_DIFFICULTY.normal.damageTakenMult,
    );
  });

  it('builds a walkable 32x32 arena with raised platforms, ramps and gate bridge', () => {
    expect(destinyGroundHeightAt(0, 0)).toBe(0);
    expect(destinyGroundHeightAt(-11.5, -11.5)).toBe(2);
    expect(destinyGroundHeightAt(11.5, -11.5)).toBe(2);
    expect(destinyGroundHeightAt(-11.5, -5.5)).toBeCloseTo(1, 5);
    expect(destinyGroundHeightAt(-11.5, -3)).toBeCloseTo(0, 5);
    expect(destinyIsOnMap(0, 0)).toBe(true);
    expect(destinyIsOnMap(DESTINY_GATE.spawn.x, DESTINY_GATE.spawn.z)).toBe(true);
    expect(destinyIsOnMap(22, 0)).toBe(false);
    for (const point of DESTINY_SPAWN_POINTS) {
      expect(destinyIsOnMap(point.x, point.z)).toBe(true);
    }
    for (const pylon of DESTINY_PYLONS) {
      expect(destinyIsOnMap(pylon.x, pylon.z)).toBe(true);
    }
    expect(destinyIsOnMap(DESTINY_LEVEL_SPAWN.x, DESTINY_LEVEL_SPAWN.z)).toBe(true);

    const nav = new NavGrid({
      blockers: [],
      groundHeight: destinyGroundHeightAt,
      extraBlocked: (x, z) => !destinyIsOnMap(x, z),
    });
    const path = nav.findPath(
      DESTINY_LEVEL_SPAWN.x,
      DESTINY_LEVEL_SPAWN.z,
      -11.5,
      -11.5,
    );
    expect(path).not.toBeNull();
  });
});
