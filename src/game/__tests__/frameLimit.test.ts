import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../config';
import { gateFrame } from '../frameLimit';

function simulate(refreshHz: number, limit: number, frames: number) {
  const step = 1000 / refreshHz;
  let next = 0;
  let allowed = 0;
  for (let i = 0; i < frames; i++) {
    const result = gateFrame(i * step, limit, next);
    next = result.nextFrameTimestamp;
    if (result.allowed) allowed++;
  }
  return allowed;
}

describe('FPS limit setting', () => {
  it('defaults to 60 and accepts only 0 / 60 / 90 / 120', () => {
    expect(DEFAULT_SETTINGS.fpsLimit).toBe(60);
    expect(sanitizeSettings({}).fpsLimit).toBe(60);
    expect(sanitizeSettings({ fpsLimit: 90 }).fpsLimit).toBe(90);
    expect(sanitizeSettings({ fpsLimit: 120 }).fpsLimit).toBe(120);
    expect(sanitizeSettings({ fpsLimit: 0 }).fpsLimit).toBe(0);
    expect(sanitizeSettings({ fpsLimit: 45 as never }).fpsLimit).toBe(60);
  });

  it('caps a 120 Hz display to 60 FPS and leaves unlocked at display rate', () => {
    expect(simulate(120, 60, 120)).toBe(60);
    expect(simulate(120, 0, 120)).toBe(120);
  });

  it('caps a 60 Hz display at display rate and keeps 90/120 targets from dropping frames', () => {
    expect(simulate(60, 60, 60)).toBe(60);
    expect(simulate(60, 120, 60)).toBe(60);
    expect(simulate(120, 90, 120)).toBeGreaterThan(80);
    expect(simulate(120, 90, 120)).toBeLessThanOrEqual(91);
  });
});
