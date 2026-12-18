import { describe, expect, it } from 'vitest';
import { VITALS_CONFIG, WEAPONS } from '../../game/config';
import { VitalsSystem, type VitalsRegenConfig } from '../VitalsSystem';

function makeVitals(
  mode: 'tdm' | 'zombie' = 'tdm',
  regen: VitalsRegenConfig = VITALS_CONFIG.regen,
  hooks: ConstructorParameters<typeof VitalsSystem>[2] = {},
) {
  return new VitalsSystem(VITALS_CONFIG[mode], regen, hooks);
}

describe('VitalsSystem', () => {
  it('uses the configured TDM (100 + 80) and Zombie (100 + 100) pools', () => {
    const tdm = makeVitals('tdm');
    expect(tdm.maxHealth).toBe(100);
    expect(tdm.maxShield).toBe(80);
    expect(tdm.health + tdm.shield).toBe(180);

    const zombie = makeVitals('zombie');
    expect(zombie.maxHealth).toBe(100);
    expect(zombie.maxShield).toBe(100);
    expect(zombie.health + zombie.shield).toBe(200);
  });

  it('drains shield before health, emits shield break once, and spills overflow into health', () => {
    const breaks: number[] = [];
    const vitals = makeVitals('tdm', VITALS_CONFIG.regen, {
      onShieldBroken: () => breaks.push(1),
    });

    const first = vitals.applyDamage(50);
    expect(first.shieldDamage).toBe(50);
    expect(first.healthDamage).toBe(0);
    expect(first.shieldBroken).toBe(false);
    expect(vitals.shield).toBe(30);
    expect(vitals.health).toBe(100);

    const second = vitals.applyDamage(50);
    expect(second.shieldDamage).toBe(30);
    expect(second.healthDamage).toBe(20);
    expect(second.shieldBroken).toBe(true);
    expect(vitals.shield).toBe(0);
    expect(vitals.health).toBe(80);
    expect(breaks).toHaveLength(1);

    // Further damage with shield already at zero does not fire the break hook again.
    vitals.applyDamage(10);
    expect(breaks).toHaveLength(1);
    expect(vitals.health).toBe(70);
  });

  it('one-shots a full 180 pool with sniper torso/head hits but not limbs', () => {
    const sniper = WEAPONS.sniper;
    const body = sniper.damage;
    const limb = sniper.damage * (sniper.limbMult ?? 1);
    const head = sniper.damage * sniper.headMult;
    expect(body).toBe(190);
    expect(limb).toBeCloseTo(104.5, 6);
    expect(limb).toBeLessThan(180);
    expect(head).toBeCloseTo(342, 6);

    const bodyTarget = makeVitals('tdm');
    const bodyShot = bodyTarget.applyDamage(body);
    expect(bodyShot.lethal).toBe(true);
    expect(bodyTarget.health).toBe(0);
    expect(bodyTarget.shield).toBe(0);

    const limbTarget = makeVitals('tdm');
    const limbShot = limbTarget.applyDamage(limb);
    expect(limbShot.lethal).toBe(false);
    expect(limbTarget.health).toBeGreaterThan(0);

    const headTarget = makeVitals('tdm');
    const headShot = headTarget.applyDamage(head);
    expect(headShot.lethal).toBe(true);
    expect(headShot.healthDamage).toBe(100);
    expect(headShot.shieldDamage).toBe(80);
  });

  it('interrupts regeneration and resets the out-of-combat timer on any damage', () => {
    const regen = { ...VITALS_CONFIG.regen, outOfCombatDelay: 2, shieldExtraDelay: 1, healthRegenPerSecond: 50, shieldRegenPerSecond: 50 };
    const starts: number[] = [];
    const vitals = makeVitals('tdm', regen, { onShieldRegenStart: () => starts.push(1) });

    vitals.applyDamage(120); // shield 0, health 60
    vitals.update(2.5); // past health delay, before shield delay (3s)
    expect(vitals.health).toBeGreaterThan(60);
    expect(vitals.shield).toBe(0);

    vitals.applyDamage(1); // interrupts and resets
    const healthAfterHit = vitals.health;
    const shieldAfterHit = vitals.shield;
    vitals.update(1.99);
    expect(vitals.health).toBe(healthAfterHit);
    expect(vitals.shield).toBe(shieldAfterHit);
    expect(starts).toHaveLength(0);
  });

  it('starts health first, then shield after the extra delay, with both allowed together', () => {
    const regen = { ...VITALS_CONFIG.regen, outOfCombatDelay: 2, shieldExtraDelay: 1, healthRegenPerSecond: 10, shieldRegenPerSecond: 20 };
    const starts: number[] = [];
    const vitals = makeVitals('tdm', regen, { onShieldRegenStart: () => starts.push(1) });
    vitals.applyDamage(140); // shield 0, health 40

    vitals.update(1.9);
    expect(vitals.health).toBe(40);
    expect(vitals.shield).toBe(0);

    vitals.update(0.2); // health starts at t=2s
    expect(vitals.health).toBeGreaterThan(40);
    expect(vitals.shield).toBe(0);
    expect(starts).toHaveLength(0);

    const healthBefore = vitals.health;
    const shieldBefore = vitals.shield;
    vitals.update(1.0); // crosses shield delay at t=3s
    expect(vitals.health).toBeGreaterThan(healthBefore);
    expect(vitals.shield).toBeGreaterThan(shieldBefore);
    expect(starts).toHaveLength(1);
  });

  it('waits the full shield delay even when health is already full', () => {
    const regen = { ...VITALS_CONFIG.regen, outOfCombatDelay: 2, shieldExtraDelay: 1, healthRegenPerSecond: 10, shieldRegenPerSecond: 20 };
    const starts: number[] = [];
    const vitals = makeVitals('tdm', regen, { onShieldRegenStart: () => starts.push(1) });
    vitals.applyDamage(40); // shield 40, health still 100
    vitals.update(2.5);
    expect(vitals.health).toBe(100);
    expect(vitals.shield).toBe(40);
    expect(starts).toHaveLength(0);
    vitals.update(0.6);
    expect(vitals.shield).toBeGreaterThan(40);
    expect(starts).toHaveLength(1);
  });

  it('toggles danger only when health drops below 25% and clears it on heal/reset', () => {
    const transitions: boolean[] = [];
    const vitals = makeVitals('tdm', VITALS_CONFIG.regen, {
      onDangerChange: (danger) => transitions.push(danger),
    });

    vitals.applyDamage(180 - 30); // health 30
    expect(vitals.danger).toBe(false);
    expect(transitions).toEqual([]);

    vitals.applyDamage(5); // health 25 -> not below 25%
    expect(vitals.danger).toBe(false);

    vitals.applyDamage(1); // health 24 -> danger
    expect(vitals.danger).toBe(true);
    expect(transitions).toEqual([true]);

    vitals.healHealth(1); // back to 25 -> safe
    expect(vitals.danger).toBe(false);
    expect(transitions).toEqual([true, false]);
  });

  it('supports external heal + shield refill and mode reconfiguration', () => {
    const vitals = makeVitals('tdm');
    vitals.applyDamage(130); // shield 0, health 50
    vitals.healHealth(30);
    vitals.refillShield();
    expect(vitals.health).toBe(80);
    expect(vitals.shield).toBe(80);

    vitals.configure(VITALS_CONFIG.zombie, VITALS_CONFIG.regen);
    expect(vitals.health).toBe(100);
    expect(vitals.shield).toBe(100);
    expect(vitals.danger).toBe(false);
  });

  it('reconfigure keeps current pools and fills only newly gained capacity', () => {
    const vitals = makeVitals('zombie');
    vitals.applyDamage(130); // shield 0, health 70
    vitals.reconfigure({ maxHealth: 125, maxShield: 125 }, VITALS_CONFIG.regen, 25, 25);
    expect(vitals.maxHealth).toBe(125);
    expect(vitals.maxShield).toBe(125);
    expect(vitals.health).toBe(95);
    expect(vitals.shield).toBe(25);
  });
});
