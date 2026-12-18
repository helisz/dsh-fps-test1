import { describe, expect, it } from 'vitest';
import {
  CAPTAIN_BASE,
  CAPTAIN_SCALE,
  FALLEN_MINIONS,
  SEPIKS_BASE,
  SEPIKS_SCALE,
  SUMMON_CAPTAIN_MIN_LEVEL,
  captainHealth,
  captainShield,
  fallenMinionHealth,
  rollDestinyFallenWave,
  rollDestinySummonWave,
  sepiksHealth,
  wantsSummonCaptain,
} from '../destiny/fallenData';

describe('Destiny Fallen enemy data', () => {
  it('uses the confirmed boss scales: Captain 1.3x and Sepiks 1.8x', () => {
    expect(CAPTAIN_SCALE).toBe(1.3);
    expect(SEPIKS_SCALE).toBe(1.8);
    const captainHeight = CAPTAIN_BASE.headCenter * CAPTAIN_SCALE;
    const sepiksDiameter = SEPIKS_BASE.radius * 2 * SEPIKS_SCALE;
    expect(captainHeight).toBeGreaterThan(2.2);
    expect(sepiksDiameter).toBeCloseTo(3.6, 5);
  });

  it('defines Dreg, Vandal and Shank with distinct combat roles', () => {
    expect(FALLEN_MINIONS.dreg.hasHeadshot).toBe(true);
    expect(FALLEN_MINIONS.vandal.hasHeadshot).toBe(true);
    expect(FALLEN_MINIONS.shank.hasHeadshot).toBe(false);
    expect(FALLEN_MINIONS.dreg.speed).toBeGreaterThan(FALLEN_MINIONS.vandal.speed);
    expect(FALLEN_MINIONS.vandal.attackRange).toBeGreaterThan(FALLEN_MINIONS.dreg.attackRange);
    expect(FALLEN_MINIONS.shank.hoverHeight).toBeGreaterThan(1.5);
  });

  it('rolls 4-5 basic Fallen minions with all three minion kinds present', () => {
    let sawDreg = false;
    let sawVandal = false;
    let sawShank = false;
    let seed = 0x1234;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let wave = 1; wave <= 3; wave++) {
      for (let i = 0; i < 40; i++) {
        const entries = rollDestinyFallenWave(wave, rng);
        expect(entries.length).toBeGreaterThanOrEqual(4);
        expect(entries.length).toBeLessThanOrEqual(5);
        sawDreg = sawDreg || entries.includes('dreg');
        sawVandal = sawVandal || entries.includes('vandal');
        sawShank = sawShank || entries.includes('shank');
        const shanks = entries.filter((k) => k === 'shank').length;
        expect(shanks).toBeLessThanOrEqual(wave <= 1 ? 1 : 2);
      }
    }
    expect(sawDreg && sawVandal && sawShank).toBe(true);
  });

  it('scales Captain shield, Sepiks health and high-level summons', () => {
    expect(captainHealth(1, 'normal')).toBe(CAPTAIN_BASE.baseHp);
    expect(captainShield(1, 'normal')).toBe(CAPTAIN_BASE.baseShield);
    expect(sepiksHealth(1, 'normal')).toBe(SEPIKS_BASE.baseHp);
    expect(captainHealth(2, 'hard')).toBeGreaterThan(captainHealth(1, 'normal'));
    expect(captainShield(2, 'hard')).toBeGreaterThan(captainShield(1, 'normal'));
    expect(sepiksHealth(2, 'hard')).toBeGreaterThan(sepiksHealth(1, 'normal'));
    expect(fallenMinionHealth('dreg', 1, 'normal')).toBeLessThan(
      fallenMinionHealth('vandal', 1, 'normal'),
    );
    expect(rollDestinySummonWave(1, 2)).toHaveLength(3);
    expect(wantsSummonCaptain(1, 2)).toBe(false);
    expect(wantsSummonCaptain(SUMMON_CAPTAIN_MIN_LEVEL, 1)).toBe(false);
    expect(wantsSummonCaptain(SUMMON_CAPTAIN_MIN_LEVEL, 2)).toBe(true);
  });
});
