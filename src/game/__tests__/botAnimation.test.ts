import { describe, expect, it } from 'vitest';
import {
  BOT_SHIN_FOOT_LEN,
  BOT_THIGH_LEN,
  computeBotStance,
  createBotPersonality,
  footGaitPose,
  smoothStep01,
  solveLegIK,
  stepSpring,
  type SpringState,
} from '../botAnimation';

describe('bot animation math', () => {
  it('locks the stance foot linearly while the swing foot lifts and returns', () => {
    const stanceA = footGaitPose(Math.PI * 2 * 0.05);
    const stanceB = footGaitPose(Math.PI * 2 * 0.25);
    expect(stanceA.stance).toBe(true);
    expect(stanceA.lift).toBe(0);
    expect(stanceB.stance).toBe(true);
    expect(stanceB.z).toBeGreaterThan(stanceA.z);

    const swingMid = footGaitPose(Math.PI * 2 * 0.79);
    expect(swingMid.stance).toBe(false);
    expect(swingMid.lift).toBeGreaterThan(0.1);

    const fullCycleA = footGaitPose(Math.PI * 2 * 0.1);
    const fullCycleB = footGaitPose(Math.PI * 2 * 1.1);
    expect(fullCycleB.z).toBeCloseTo(fullCycleA.z, 6);
    expect(fullCycleB.lift).toBeCloseTo(fullCycleA.lift, 6);
  });

  it('solves two-bone leg IK to the requested sole position', () => {
    const hipY = 0.85;
    const targetY = 0;
    const targetZ = 0;
    const ik = solveLegIK(hipY, targetY, targetZ);
    expect(ik.reachable).toBe(true);
    expect(ik.knee).toBeLessThanOrEqual(0);
    // Reconstruct the ankle/sole endpoint from the solved angles.
    const thighAngle = ik.hip;
    const shinAngle = ik.hip + ik.knee;
    const y =
      hipY - BOT_THIGH_LEN * Math.cos(thighAngle) - BOT_SHIN_FOOT_LEN * Math.cos(shinAngle);
    const z =
      -BOT_THIGH_LEN * Math.sin(thighAngle) - BOT_SHIN_FOOT_LEN * Math.sin(shinAngle);
    expect(y).toBeCloseTo(targetY, 4);
    expect(z).toBeCloseTo(targetZ, 4);

    const forward = solveLegIK(hipY, 0.12, -0.32);
    expect(forward.hip).toBeGreaterThan(0);
    expect(forward.knee).toBeLessThan(0);
    const outOfReach = solveLegIK(hipY, 0, 2.5);
    expect(outOfReach.reachable).toBe(false);
  });

  it('damps recoil springs back to rest and clamps limits', () => {
    const spring: SpringState = { pos: 0, vel: 10 };
    stepSpring(spring, 135, 19, 1 / 60, -0.15, 0.9);
    expect(spring.pos).toBeGreaterThan(0);
    expect(spring.pos).toBeLessThanOrEqual(0.9);
    for (let i = 0; i < 240; i++) stepSpring(spring, 135, 19, 1 / 60, -0.15, 0.9);
    expect(Math.abs(spring.pos)).toBeLessThan(0.001);
    expect(Math.abs(spring.vel)).toBeLessThan(0.01);
  });

  it('keeps per-bot personality within safe bounded range', () => {
    const a = createBotPersonality(() => 0.25);
    const b = createBotPersonality(() => 0.75);
    expect(a.tempo).toBeGreaterThanOrEqual(0.92);
    expect(a.tempo).toBeLessThanOrEqual(1.08);
    expect(b.stride).toBeGreaterThan(a.stride);
    expect(smoothStep01(-1)).toBe(0);
    expect(smoothStep01(2)).toBe(1);
  });

  it('gives heavy weapons wider, steadier stances and recon faster aim lead', () => {
    const lmg = computeBotStance('lmg', 'support');
    const smg = computeBotStance('smg', 'assault');
    const recon = computeBotStance('pistol', 'recon');
    expect(lmg.stanceWidth).toBeGreaterThan(smg.stanceWidth);
    expect(lmg.sway).toBeLessThan(smg.sway);
    expect(lmg.strideScale).toBeLessThan(smg.strideScale);
    expect(lmg.crouch).toBeGreaterThan(smg.crouch);
    expect(recon.headLead).toBeGreaterThan(1);
    expect(recon.strideScale).toBeGreaterThan(computeBotStance('pistol', 'support').strideScale);
  });
});
