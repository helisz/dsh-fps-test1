/**
 * Browser Gamepad API (standard / Xbox layout) reader.
 *
 * Axis and button indices follow the W3C standard mapping:
 *  - axes[0..1] left stick, axes[2..3] right stick
 *  - buttons[0..3] A/B/X/Y, [4..5] LB/RB, [6..7] LT/RT (analog), [9] Start, [10] left stick click
 */

export type GamepadAction =
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'swap'
  | 'skill'
  | 'throwable'
  | 'sprint'
  | 'ads'
  | 'fire'
  | 'pause';

export const GAMEPAD_ACTIONS: readonly GamepadAction[] = [
  'jump',
  'crouch',
  'reload',
  'swap',
  'skill',
  'throwable',
  'sprint',
  'ads',
  'fire',
  'pause',
];

export const GAMEPAD_BUTTON_INDEX: Record<GamepadAction, number> = {
  jump: 0,
  crouch: 1,
  reload: 2,
  swap: 3,
  skill: 4,
  throwable: 5,
  ads: 6,
  fire: 7,
  pause: 9,
  sprint: 10,
};

export const GAMEPAD_TRIGGER_THRESHOLD = 0.45;
export const GAMEPAD_ADS_THRESHOLD = 0.35;
/** After the deadzone, look input is curved for finer micro-aiming. */
export const GAMEPAD_LOOK_RESPONSE_EXP = 1.5;

export interface GamepadSnapshot {
  connected: boolean;
  id: string;
  /** Left stick, right positive. */
  moveX: number;
  /** Left stick, forward positive. */
  moveY: number;
  /** Right stick, right positive (deadzone + response applied). */
  lookX: number;
  /** Right stick, up positive (deadzone + response applied). */
  lookY: number;
  moveMagnitude: number;
  lookMagnitude: number;
  /** Analog right trigger 0..1. */
  fire: number;
  /** Analog left trigger 0..1. */
  ads: number;
  buttons: Record<GamepadAction, boolean>;
  pressed: Record<GamepadAction, boolean>;
  /** True when the player produced any meaningful gamepad input this poll. */
  active: boolean;
}

export type GamepadProvider = () => ArrayLike<Gamepad | null>;

export interface DeadzoneVector {
  x: number;
  y: number;
  magnitude: number;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Radial deadzone with rescaling so the full range past the deadzone is still usable. */
export function applyRadialDeadzone(x: number, y: number, deadzone: number): DeadzoneVector {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0, magnitude: 0 };
  const magnitude = Math.hypot(x, y);
  const dz = Math.max(0, Math.min(0.95, Number.isFinite(deadzone) ? deadzone : 0));
  if (magnitude <= dz || magnitude < 1e-6) return { x: 0, y: 0, magnitude: 0 };
  const scaled = Math.min(1, (magnitude - dz) / (1 - dz));
  const k = scaled / magnitude;
  return { x: x * k, y: y * k, magnitude: scaled };
}

function defaultProvider(): ArrayLike<Gamepad | null> {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  try {
    return navigator.getGamepads() ?? [];
  } catch {
    return [];
  }
}

function buttonValue(pad: Gamepad, index: number): number {
  const button = pad.buttons?.[index];
  if (!button) return 0;
  if (typeof button.value === 'number' && Number.isFinite(button.value)) {
    return clamp01(button.value);
  }
  return button.pressed ? 1 : 0;
}

function buttonDown(pad: Gamepad, index: number): boolean {
  const button = pad.buttons?.[index];
  if (!button) return false;
  return Boolean(button.pressed || (typeof button.value === 'number' && button.value > 0.5));
}

function makeEmptyButtons(): Record<GamepadAction, boolean> {
  const out = {} as Record<GamepadAction, boolean>;
  for (const action of GAMEPAD_ACTIONS) out[action] = false;
  return out;
}

function makeEmptySnapshot(): GamepadSnapshot {
  return {
    connected: false,
    id: '',
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    moveMagnitude: 0,
    lookMagnitude: 0,
    fire: 0,
    ads: 0,
    buttons: makeEmptyButtons(),
    pressed: makeEmptyButtons(),
    active: false,
  };
}

export class GamepadInput {
  readonly snapshot: GamepadSnapshot = makeEmptySnapshot();
  private prevButtons = makeEmptyButtons();
  private readonly provider: GamepadProvider;

  constructor(provider: GamepadProvider = defaultProvider) {
    this.provider = provider;
  }

  /** Resets connection and transient state (used when gamepad support is disabled). */
  reset(): void {
    Object.assign(this.snapshot, makeEmptySnapshot());
    this.snapshot.buttons = makeEmptyButtons();
    this.snapshot.pressed = makeEmptyButtons();
    this.prevButtons = makeEmptyButtons();
  }

  clearButtons(): void {
    for (const action of GAMEPAD_ACTIONS) this.snapshot.pressed[action] = false;
  }

  poll(moveDeadzone: number, lookDeadzone: number): void {
    const pads = this.provider();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const candidate = pads[i];
      if (candidate && candidate.connected && candidate.mapping === 'standard') {
        pad = candidate;
        break;
      }
    }
    if (!pad) {
      for (let i = 0; i < pads.length; i++) {
        const candidate = pads[i];
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }
    }

    if (!pad) {
      const empty = makeEmptySnapshot();
      Object.assign(this.snapshot, empty);
      this.snapshot.buttons = empty.buttons;
      this.snapshot.pressed = empty.pressed;
      this.prevButtons = makeEmptyButtons();
      return;
    }

    const axes = pad.axes ?? [];
    const left = applyRadialDeadzone(axes[0] ?? 0, axes[1] ?? 0, moveDeadzone);
    const right = applyRadialDeadzone(axes[2] ?? 0, axes[3] ?? 0, lookDeadzone);
    const lookCurve = Math.pow(right.magnitude, GAMEPAD_LOOK_RESPONSE_EXP);
    const lookScale = right.magnitude > 1e-6 ? lookCurve / right.magnitude : 0;

    const moveX = left.x;
    const moveY = -left.y;
    const lookX = right.x * lookScale;
    const lookY = -right.y * lookScale;

    const fire = buttonValue(pad, GAMEPAD_BUTTON_INDEX.fire);
    const ads = buttonValue(pad, GAMEPAD_BUTTON_INDEX.ads);

    const buttons = this.snapshot.buttons;
    const pressed = this.snapshot.pressed;
    let anyDown = false;
    for (const action of GAMEPAD_ACTIONS) {
      const index = GAMEPAD_BUTTON_INDEX[action];
      let down: boolean;
      if (action === 'fire') down = fire > GAMEPAD_TRIGGER_THRESHOLD;
      else if (action === 'ads') down = ads > GAMEPAD_ADS_THRESHOLD;
      else down = buttonDown(pad, index);
      buttons[action] = down;
      pressed[action] = down && !this.prevButtons[action];
      if (down) anyDown = true;
      this.prevButtons[action] = down;
    }

    const snapshot = this.snapshot;
    snapshot.connected = true;
    snapshot.id = pad.id ?? 'Gamepad';
    snapshot.moveX = moveX;
    snapshot.moveY = moveY;
    snapshot.lookX = lookX;
    snapshot.lookY = lookY;
    snapshot.moveMagnitude = left.magnitude;
    snapshot.lookMagnitude = lookCurve;
    snapshot.fire = fire;
    snapshot.ads = ads;
    snapshot.active =
      snapshot.moveMagnitude > 0.05 ||
      snapshot.lookMagnitude > 0.05 ||
      fire > 0.08 ||
      ads > 0.08 ||
      anyDown;
  }

  endFrame(): void {
    this.clearButtons();
  }
}

/** Lightweight connection check used by the Controller settings tab. */
export function detectConnectedGamepad(): { connected: boolean; id: string } {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return { connected: false, id: '' };
  }
  try {
    const pads = navigator.getGamepads();
    if (!pads) return { connected: false, id: '' };
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad && pad.connected) return { connected: true, id: pad.id };
    }
  } catch {
    // ignore
  }
  return { connected: false, id: '' };
}
