import { describe, expect, it } from 'vitest';
import { sanitizeSettings } from '../config';
import {
  GAMEPAD_BUTTON_INDEX,
  GamepadInput,
  applyRadialDeadzone,
  type GamepadAction,
  type GamepadProvider,
} from '../gamepad';

function makePad(overrides: Partial<Gamepad> = {}): Gamepad {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  return {
    id: 'Xbox Wireless Controller',
    index: 0,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons,
    vibrationActuator: null,
    hapticActuators: [],
    ...overrides,
  } as unknown as Gamepad;
}

function providerFor(pad: Gamepad | null): GamepadProvider {
  return () => [pad];
}

function setButton(pad: Gamepad, action: GamepadAction, value: number, pressed?: boolean): void {
  const index = GAMEPAD_BUTTON_INDEX[action];
  (pad.buttons as Array<{ pressed: boolean; touched: boolean; value: number }>)[index] = {
    pressed: pressed ?? value > 0.5,
    touched: value > 0,
    value,
  };
}

describe('radial deadzone', () => {
  it('zeroes vectors inside the deadzone and rescales past it without changing direction', () => {
    expect(applyRadialDeadzone(0.1, 0.1, 0.15)).toEqual({ x: 0, y: 0, magnitude: 0 });
    const out = applyRadialDeadzone(0, 1, 0.2);
    expect(out.x).toBe(0);
    expect(out.y).toBeCloseTo(1);
    expect(out.magnitude).toBeCloseTo(1);
    const mid = applyRadialDeadzone(0.6, 0, 0.2);
    expect(mid.magnitude).toBeCloseTo((0.6 - 0.2) / (1 - 0.2));
    expect(mid.x).toBeCloseTo(mid.magnitude);
  });
});

describe('GamepadInput', () => {
  it('maps standard Xbox axes and buttons', () => {
    const pad = makePad({
      axes: [0.6, -0.8, 0.5, -0.5],
    });
    setButton(pad, 'jump', 1);
    setButton(pad, 'crouch', 1);
    setButton(pad, 'reload', 1);
    setButton(pad, 'swap', 1);
    setButton(pad, 'skill', 1);
    setButton(pad, 'throwable', 1);
    setButton(pad, 'ads', 0.8);
    setButton(pad, 'fire', 0.9);
    setButton(pad, 'pause', 1);
    setButton(pad, 'sprint', 1);

    const input = new GamepadInput(providerFor(pad));
    input.poll(0.15, 0.15);
    const snap = input.snapshot;
    expect(snap.connected).toBe(true);
    expect(snap.id).toContain('Xbox');
    expect(snap.moveX).toBeGreaterThan(0);
    expect(snap.moveY).toBeGreaterThan(0);
    expect(snap.lookX).toBeGreaterThan(0);
    expect(snap.lookY).toBeGreaterThan(0);
    expect(snap.fire).toBeCloseTo(0.9);
    expect(snap.ads).toBeCloseTo(0.8);
    for (const action of [
      'jump',
      'crouch',
      'reload',
      'swap',
      'skill',
      'throwable',
      'ads',
      'fire',
      'pause',
      'sprint',
    ] as const) {
      expect(snap.buttons[action]).toBe(true);
      expect(snap.pressed[action]).toBe(true);
    }
    expect(snap.active).toBe(true);
  });

  it('uses trigger thresholds and tracks press edges across frames', () => {
    const pad = makePad({ axes: [0, 0, 0, 0] });
    const input = new GamepadInput(providerFor(pad));
    setButton(pad, 'fire', 0.3);
    setButton(pad, 'ads', 0.5);
    input.poll(0.15, 0.15);
    expect(input.snapshot.buttons.fire).toBe(false);
    expect(input.snapshot.buttons.ads).toBe(true);
    input.endFrame();
    expect(input.snapshot.pressed.ads).toBe(false);

    setButton(pad, 'fire', 0.8);
    input.poll(0.15, 0.15);
    expect(input.snapshot.pressed.fire).toBe(true);
    input.endFrame();
    input.poll(0.15, 0.15);
    expect(input.snapshot.buttons.fire).toBe(true);
    expect(input.snapshot.pressed.fire).toBe(false);

    setButton(pad, 'fire', 0);
    input.poll(0.15, 0.15);
    setButton(pad, 'fire', 0.8);
    input.poll(0.15, 0.15);
    expect(input.snapshot.pressed.fire).toBe(true);
  });

  it('applies the look response curve and reports disconnection', () => {
    const pad = makePad({ axes: [0, 0, 0.5, 0] });
    const input = new GamepadInput(providerFor(pad));
    input.poll(0.1, 0);
    const expected = Math.pow(0.5, 1.5);
    expect(input.snapshot.lookX).toBeCloseTo(expected);
    expect(input.snapshot.lookMagnitude).toBeCloseTo(expected);

    input.reset();
    expect(input.snapshot.connected).toBe(false);
    expect(input.snapshot.active).toBe(false);
    expect(input.snapshot.moveX).toBe(0);
  });

  it('reads no pad safely', () => {
    const input = new GamepadInput(() => []);
    expect(() => input.poll(0.15, 0.15)).not.toThrow();
    expect(input.snapshot.connected).toBe(false);
    expect(input.snapshot.buttons.jump).toBe(false);
  });
});

describe('gamepad settings defaults and sanitization', () => {
  it('defaults to gamepad support off, medium aim assist and safe tuning values', () => {
    const def = sanitizeSettings(null);
    expect(def.gamepadEnabled).toBe(false);
    expect(def.gamepadSensitivity).toBe(1);
    expect(def.gamepadAdsSensitivity).toBe(1);
    expect(def.gamepadMoveDeadzone).toBe(0.15);
    expect(def.gamepadLookDeadzone).toBe(0.15);
    expect(def.aimAssistPreset).toBe('medium');
  });

  it('clamps sensitivity, deadzones and invalid presets', () => {
    const s = sanitizeSettings({
      gamepadEnabled: true,
      gamepadSensitivity: 99,
      gamepadAdsSensitivity: 0.01,
      gamepadMoveDeadzone: 0.9,
      gamepadLookDeadzone: -1,
      aimAssistPreset: 'nope' as never,
    });
    expect(s.gamepadEnabled).toBe(true);
    expect(s.gamepadSensitivity).toBe(3);
    expect(s.gamepadAdsSensitivity).toBe(0.2);
    expect(s.gamepadMoveDeadzone).toBe(0.35);
    expect(s.gamepadLookDeadzone).toBe(0);
    expect(s.aimAssistPreset).toBe('medium');
    expect(sanitizeSettings({ aimAssistPreset: 'lock' }).aimAssistPreset).toBe('lock');
  });
});
