import type { WeaponId } from './types';

/**
 * Cross-platform mobile browser haptics controller:
 * - Android browsers (Chrome / Firefox / Edge / Samsung Internet): Web Vibration API (`navigator.vibrate`)
 *   with pulse durations scaled by the user's configured `intensity` (0..1).
 * - iOS 17.4+ / 18+ Safari & WKWebView browsers: native Taptic Engine trigger via an off-screen
 *   `<input type="checkbox" switch>` + `<label>` click (Apple does not expose `navigator.vibrate`).
 */

const WEAPON_PULSE_MS: Record<WeaponId, number> = {
  pistol: 16,
  smg: 11,
  shotgun: 40,
  lmg: 22,
  sniper: 46,
};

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
  }
}

export class HapticsManager {
  private intensity = 0.7;
  private lastPulseAt = 0;

  setIntensity(intensity: number): void {
    this.intensity = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
    if (this.intensity <= 0 && supportsNavigatorVibrate()) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  }

  getIntensity(): number {
    return this.intensity;
  }

  private pulse(pattern: number | readonly number[], minGapMs = 28, iosTaps = 1): void {
    if (this.intensity <= 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPulseAt < minGapMs) return;
    this.lastPulseAt = now;

    if (supportsNavigatorVibrate()) {
      const scaled = scaleVibrationPattern(pattern, this.intensity);
      if (scaled.length === 0) return;
      try {
        navigator.vibrate(scaled);
      } catch {
        // ignore
      }
      return;
    }

    if (isIosTouchDevice()) {
      const taps = iosTaps > 1 && this.intensity >= 0.55 ? 2 : 1;
      triggerIosTaptic(taps);
    }
  }

  shot(weaponId: WeaponId): void {
    const ms = WEAPON_PULSE_MS[weaponId] ?? 16;
    const heavy = weaponId === 'shotgun' || weaponId === 'sniper';
    const gap = weaponId === 'smg' ? 45 : 30;
    this.pulse(ms, gap, heavy ? 2 : 1);
  }

  hit(headshot: boolean, kill: boolean): void {
    if (kill) {
      this.pulse([18, 22, 28], 20, 2);
    } else if (headshot) {
      this.pulse([16, 18, 20], 20, 2);
    } else {
      this.pulse(12, 35, 1);
    }
  }

  damage(lethal: boolean): void {
    if (lethal) {
      this.pulse([65, 35, 85], 0, 2);
    } else {
      this.pulse(36, 55, 1);
    }
  }

  reload(): void {
    this.pulse(14, 60, 1);
  }

  throwable(): void {
    this.pulse(18, 60, 1);
  }

  explosion(proximity01 = 1): void {
    const p = Math.max(0.25, Math.min(1, proximity01));
    this.pulse([Math.round(48 * p), 24, Math.round(36 * p)], 40, p > 0.5 ? 2 : 1);
  }

  dispose(): void {
    if (supportsNavigatorVibrate()) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  }
}
