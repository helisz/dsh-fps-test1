import { WEAPONS } from './config';
import type { WeaponId, WeaponType } from './types';

/**
 * Cross-platform mobile browser haptics controller:
 * - Android browsers (Chrome / Firefox / Edge / Samsung Internet): Web Vibration API (`navigator.vibrate`)
 *   with pulse durations scaled by the user's configured `intensity` (0..1).
 * - iOS 17.4+ / 18+ Safari & WKWebView browsers: native Taptic Engine trigger via an off-screen
 *   `<input type="checkbox" switch>` + `<label>` click (Apple does not expose `navigator.vibrate`).
 */

const WEAPON_PULSE_MS: Record<WeaponType, number> = {
  pistol: 16,
  smg: 11,
  autoRifle: 14,
  shotgun: 40,
  lmg: 22,
  sniper: 46,
};

interface RumbleSpec {
  duration: number;
  strong: number;
  weak: number;
}

const WEAPON_RUMBLE: Record<WeaponType, RumbleSpec> = {
  pistol: { duration: 55, strong: 0.35, weak: 0.6 },
  smg: { duration: 38, strong: 0.25, weak: 0.5 },
  autoRifle: { duration: 46, strong: 0.34, weak: 0.55 },
  shotgun: { duration: 130, strong: 0.85, weak: 0.65 },
  lmg: { duration: 70, strong: 0.5, weak: 0.55 },
  sniper: { duration: 160, strong: 0.95, weak: 0.55 },
};

interface GamepadVibrationActuator {
  playEffect?: (
    type: string,
    params: {
      startDelay: number;
      duration: number;
      strongMagnitude: number;
      weakMagnitude: number;
    },
  ) => unknown;
  reset?: () => unknown;
}

type RumblePad = Gamepad & { vibrationActuator?: GamepadVibrationActuator };

const RUMBLE_PAD_CACHE_MS = 500;
let cachedRumblePads: RumblePad[] = [];
let cachedRumblePadsAt = -Infinity;

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * `navigator.getGamepads()` snapshots are relatively expensive, so rumble-triggering events
 * reuse a short-lived cache instead of re-scanning pads on every shot/hitmarker.
 */
function connectedRumblePads(forceRefresh = false): RumblePad[] {
  const now = nowMs();
  if (!forceRefresh && now - cachedRumblePadsAt < RUMBLE_PAD_CACHE_MS) return cachedRumblePads;
  cachedRumblePadsAt = now;
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    cachedRumblePads = [];
    return cachedRumblePads;
  }
  try {
    const pads = navigator.getGamepads();
    if (!pads) {
      cachedRumblePads = [];
      return cachedRumblePads;
    }
    const out: RumblePad[] = [];
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i] as RumblePad | null;
      if (pad && pad.connected) out.push(pad);
    }
    cachedRumblePads = out;
    return cachedRumblePads;
  } catch {
    cachedRumblePads = [];
    return cachedRumblePads;
  }
}

function playRumble(actuator: GamepadVibrationActuator, spec: RumbleSpec, intensity: number): void {
  if (typeof actuator.playEffect !== 'function') return;
  const k = Math.max(0, Math.min(1, intensity));
  try {
    const result = actuator.playEffect('dual-rumble', {
      startDelay: 0,
      duration: Math.max(20, Math.round(spec.duration)),
      strongMagnitude: Math.max(0, Math.min(1, spec.strong * k)),
      weakMagnitude: Math.max(0, Math.min(1, spec.weak * k)),
    });
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Some browsers expose the actuator but reject playEffect outside a user gesture.
  }
}

function stopAllRumble(): void {
  for (const pad of connectedRumblePads(true)) {
    const actuator = pad.vibrationActuator;
    if (!actuator) continue;
    try {
      if (typeof actuator.reset === 'function') {
        const result = actuator.reset();
        if (result && typeof (result as Promise<unknown>).catch === 'function') {
          (result as Promise<unknown>).catch(() => {});
        }
      } else if (typeof actuator.playEffect === 'function') {
        playRumble(actuator, { duration: 0, strong: 0, weak: 0 }, 0);
      }
    } catch {
      // ignore
    }
  }
}

function supportsNavigatorVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iosUa = /iPad|iPhone|iPod/i.test(ua);
  const ipadDesktopMode = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  return iosUa || ipadDesktopMode;
}

/** Scales vibration durations (even indices) by intensity while preserving pause gaps (odd indices). */
export function scaleVibrationPattern(pattern: number | readonly number[], intensity: number): number[] {
  const k = Math.max(0, Math.min(1, intensity));
  if (k <= 0) return [];
  const arr = typeof pattern === 'number' ? [pattern] : pattern;
  return arr.map((ms, idx) => (idx % 2 === 0 ? Math.max(7, Math.round(ms * k)) : Math.max(10, Math.round(ms))));
}

let sharedIosLabel: HTMLLabelElement | null = null;
let sharedIosContainer: HTMLDivElement | null = null;

function ensureIosSwitchLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (sharedIosLabel && sharedIosContainer?.isConnected) return sharedIosLabel;

  const id = 'frostbite-ios-haptic-switch';
  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.setAttribute('switch', '');
  input.tabIndex = -1;

  const label = document.createElement('label');
  label.htmlFor = id;

  container.appendChild(input);
  container.appendChild(label);
  document.body.appendChild(container);
  sharedIosContainer = container;
  sharedIosLabel = label;
  return label;
}

function triggerIosTaptic(taps = 1): void {
  const label = ensureIosSwitchLabel();
  if (!label) return;
  try {
    label.click();
    if (taps > 1) {
      window.setTimeout(() => {
        try {
          label.click();
        } catch {
          // ignore
        }
      }, 48);
    }
  } catch {
    // ignore
  }
}

/** Fires a quick tactile preview pulse when the user adjusts the Vibration slider in Settings. */
export function pulseHapticPreview(intensity: number): void {
  const k = Math.max(0, Math.min(1, intensity));
  if (k <= 0) return;
  if (supportsNavigatorVibrate()) {
    try {
      navigator.vibrate(scaleVibrationPattern(26, k));
    } catch {
      // ignore
    }
    return;
  }
  if (isIosTouchDevice()) {
    triggerIosTaptic(k >= 0.75 ? 2 : 1);
    return;
  }
  for (const pad of connectedRumblePads()) {
    const actuator = pad.vibrationActuator;
    if (actuator) playRumble(actuator, { duration: 70, strong: 0.25, weak: 0.55 }, k);
  }
}

export class HapticsManager {
  private intensity = 0.7;
  private lastPulseAt = 0;
  private gamepadEnabled = false;

  /** Gate controller rumble behind the "Gamepad support" setting. */
  setGamepadEnabled(enabled: boolean): void {
    this.gamepadEnabled = enabled;
    if (!enabled) stopAllRumble();
  }

  setIntensity(intensity: number): void {
    this.intensity = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
    if (this.intensity <= 0) {
      if (supportsNavigatorVibrate()) {
        try {
          navigator.vibrate(0);
        } catch {
          // ignore
        }
      }
      stopAllRumble();
    }
  }

  getIntensity(): number {
    return this.intensity;
  }

  private pulse(
    pattern: number | readonly number[],
    minGapMs = 28,
    iosTaps = 1,
    rumble?: RumbleSpec,
  ): void {
    if (this.intensity <= 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPulseAt < minGapMs) return;
    this.lastPulseAt = now;

    if (supportsNavigatorVibrate()) {
      const scaled = scaleVibrationPattern(pattern, this.intensity);
      if (scaled.length > 0) {
        try {
          navigator.vibrate(scaled);
        } catch {
          // ignore
        }
      }
    } else if (isIosTouchDevice()) {
      const taps = iosTaps > 1 && this.intensity >= 0.55 ? 2 : 1;
      triggerIosTaptic(taps);
    }

    if (rumble && this.gamepadEnabled) {
      for (const pad of connectedRumblePads()) {
        const actuator = pad.vibrationActuator;
        if (actuator) {
          playRumble(actuator, rumble, this.intensity);
          break;
        }
      }
    }
  }

  shot(weaponId: WeaponId): void {
    const type = WEAPONS[weaponId]?.weaponType ?? (weaponId as WeaponType);
    const ms = WEAPON_PULSE_MS[type] ?? 16;
    const heavy = type === 'shotgun' || type === 'sniper';
    const gap = type === 'smg' || type === 'autoRifle' ? 45 : 30;
    this.pulse(ms, gap, heavy ? 2 : 1, WEAPON_RUMBLE[type] ?? WEAPON_RUMBLE.pistol);
  }

  hit(headshot: boolean, kill: boolean): void {
    if (kill) {
      this.pulse([18, 22, 28], 20, 2, { duration: 140, strong: 0.25, weak: 0.85 });
    } else if (headshot) {
      this.pulse([16, 18, 20], 20, 2, { duration: 90, strong: 0.2, weak: 0.75 });
    } else {
      this.pulse(12, 35, 1, { duration: 50, strong: 0.1, weak: 0.5 });
    }
  }

  damage(lethal: boolean): void {
    if (lethal) {
      this.pulse([65, 35, 85], 0, 2, { duration: 320, strong: 1, weak: 0.8 });
    } else {
      this.pulse(36, 55, 1, { duration: 150, strong: 0.65, weak: 0.55 });
    }
  }

  reload(): void {
    this.pulse(14, 60, 1, { duration: 60, strong: 0.12, weak: 0.28 });
  }

  throwable(): void {
    this.pulse(18, 60, 1, { duration: 80, strong: 0.28, weak: 0.38 });
  }

  explosion(proximity01 = 1): void {
    const p = Math.max(0.25, Math.min(1, proximity01));
    this.pulse(
      [Math.round(48 * p), 24, Math.round(36 * p)],
      40,
      p > 0.5 ? 2 : 1,
      { duration: Math.round(240 * p), strong: 0.85 * p, weak: 0.65 * p },
    );
  }

  dispose(): void {
    if (supportsNavigatorVibrate()) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
    stopAllRumble();
  }
}
