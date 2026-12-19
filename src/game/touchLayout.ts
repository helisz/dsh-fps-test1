export type TouchControlId = 'fire' | 'aim' | 'reload' | 'jump' | 'swap' | 'throw' | 'skill';

export const TOUCH_CONTROL_IDS: readonly TouchControlId[] = [
  'fire',
  'aim',
  'reload',
  'jump',
  'swap',
  'throw',
  'skill',
];

export interface TouchControlPosition {
  /** Pixels from the viewport's right edge to the control's right edge. */
  right: number;
  /** Pixels from the viewport's bottom edge to the control's bottom edge. */
  bottom: number;
}

export interface TouchLayoutState {
  enabled: boolean;
  positions: Partial<Record<TouchControlId, TouchControlPosition>>;
}

export interface TouchSafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TouchViewport {
  width: number;
  height: number;
  safe: TouchSafeArea;
}

export const TOUCH_LAYOUT_STORAGE_KEY = 'frostbite:touchLayout:v1';

const ZERO_SAFE: TouchSafeArea = { top: 0, right: 0, bottom: 0, left: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function defaultTouchLayout(): TouchLayoutState {
  return { enabled: false, positions: {} };
}

/** Reads CSS env(safe-area-inset-*) values through a hidden probe element. */
export function readSafeAreaInsets(): TouchSafeArea {
  if (typeof document === 'undefined' || !document.body) return { ...ZERO_SAFE };
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;inset:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const safe: TouchSafeArea = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  probe.remove();
  return safe;
}

export function readTouchViewport(): TouchViewport {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, safe: { ...ZERO_SAFE } };
  }
  const vv = window.visualViewport;
  const width = Math.max(1, (vv && vv.width > 0 ? vv.width : 0) || window.innerWidth || 1);
  const height = Math.max(1, (vv && vv.height > 0 ? vv.height : 0) || window.innerHeight || 1);
  return { width, height, safe: readSafeAreaInsets() };
}

/** Matches the CSS clamp()/media sizes so editor defaults and clamping line up with live buttons. */
export function touchControlBoxSize(
  id: TouchControlId,
  viewport: Pick<TouchViewport, 'width' | 'height'>,
): { width: number; height: number } {
  const vmin = Math.min(viewport.width, viewport.height);
  const fireSize = clamp(vmin * 0.25, 88, 118);
  const btnSize = clamp(vmin * 0.145, 54, 76);
  const compact = viewport.height <= 360 || viewport.width <= 640;
  if (id === 'aim') return { width: fireSize, height: fireSize };
  if (id === 'fire' || id === 'reload' || id === 'jump') {
    return { width: btnSize, height: btnSize };
  }
  if (id === 'swap') {
    const size = compact ? 34 : 44;
    return { width: size, height: size };
  }
  return compact ? { width: 30, height: 34 } : { width: 44, height: 44 };
}

/** Default layout derived from the existing bottom-right 2x2 action cluster + dock CSS. */
export function defaultTouchControlPosition(
  id: TouchControlId,
  viewport: TouchViewport,
): TouchControlPosition {
  const vmin = Math.min(viewport.width, viewport.height);
  const fireSize = clamp(vmin * 0.25, 88, 118);
  const attackSize = clamp(vmin * 0.145, 54, 76);
  const gap = clamp(vmin * 0.016, 6, 12);
  const compact = viewport.height <= 360 || viewport.width <= 640;
  const safe = viewport.safe;
  // Cluster custom-layout defaults mirror the CSS shift: left by 1/2 FIRE size,
  // up by 1/4 FIRE size.
  const baseRight = 12 + safe.right + attackSize * 0.5;
  const baseBottom = 14 + safe.bottom + attackSize * 0.25;
  if (id === 'aim') return { right: baseRight, bottom: baseBottom };
  if (id === 'fire') return { right: baseRight, bottom: baseBottom + fireSize + gap };
  if (id === 'jump') return { right: baseRight + fireSize + gap, bottom: baseBottom };
  if (id === 'reload') return { right: baseRight + fireSize + gap, bottom: baseBottom + fireSize + gap };
  if (id === 'swap') {
    const size = compact ? 34 : 44;
    return {
      right: Math.max(baseRight, viewport.width / 2 - 68 - size),
      bottom: (compact ? 10 : 12) + safe.bottom,
    };
  }
  const dockGap = compact ? 2 : 3;
  const skillBox = touchControlBoxSize('skill', viewport);
  const throwBox = touchControlBoxSize('throw', viewport);
  const dockRight = viewport.width / 2 + 67;
  if (id === 'skill') return { right: dockRight, bottom: (compact ? 10 : 12) + safe.bottom };
  return {
    right: dockRight + Math.max(skillBox.width, throwBox.width) + dockGap,
    bottom: (compact ? 10 : 12) + safe.bottom,
  };
}

export function clampTouchControlPosition(
  id: TouchControlId,
  position: TouchControlPosition,
  viewport: TouchViewport,
): TouchControlPosition {
  const box = touchControlBoxSize(id, viewport);
  const safe = viewport.safe;
  const minRight = safe.right + 4;
  const maxRight = Math.max(minRight, viewport.width - safe.left - box.width - 4);
  const minBottom = safe.bottom + 4;
  const maxBottom = Math.max(minBottom, viewport.height - safe.top - box.height - 4);
  return {
    right: Math.round(clamp(position.right, minRight, maxRight)),
    bottom: Math.round(clamp(position.bottom, minBottom, maxBottom)),
  };
}

export function resolveTouchControlPositions(
  layout: TouchLayoutState,
  viewport: TouchViewport,
): Record<TouchControlId, TouchControlPosition> {
  const out = {} as Record<TouchControlId, TouchControlPosition>;
  for (const id of TOUCH_CONTROL_IDS) {
    const saved = layout.positions[id];
    const base =
      saved && Number.isFinite(saved.right) && Number.isFinite(saved.bottom)
        ? saved
        : defaultTouchControlPosition(id, viewport);
    out[id] = clampTouchControlPosition(id, base, viewport);
  }
  return out;
}

export function sanitizeTouchLayout(input: unknown): TouchLayoutState {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const enabled = raw.enabled === true;
  const positions: Partial<Record<TouchControlId, TouchControlPosition>> = {};
  const rawPositions = raw.positions && typeof raw.positions === 'object'
    ? (raw.positions as Record<string, unknown>)
    : {};
  for (const id of TOUCH_CONTROL_IDS) {
    const entry = rawPositions[id] as { right?: unknown; bottom?: unknown } | null | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const right = Number(entry.right);
    const bottom = Number(entry.bottom);
    if (!Number.isFinite(right) || !Number.isFinite(bottom)) continue;
    positions[id] = {
      right: Math.round(clamp(right, 0, 10000)),
      bottom: Math.round(clamp(bottom, 0, 10000)),
    };
  }
  return { enabled, positions };
}

export function parseTouchLayout(raw: string | null | undefined): TouchLayoutState {
  if (!raw) return defaultTouchLayout();
  try {
    return sanitizeTouchLayout(JSON.parse(raw));
  } catch {
    return defaultTouchLayout();
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;

function browserStorage(): StorageLike {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadTouchLayout(storage: StorageLike = browserStorage()): TouchLayoutState {
  if (!storage) return defaultTouchLayout();
  try {
    return parseTouchLayout(storage.getItem(TOUCH_LAYOUT_STORAGE_KEY));
  } catch {
    return defaultTouchLayout();
  }
}

export function saveTouchLayout(state: TouchLayoutState, storage: StorageLike = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(TOUCH_LAYOUT_STORAGE_KEY, JSON.stringify(sanitizeTouchLayout(state)));
  } catch {
    // Private mode / quota failures are non-fatal; the in-memory layout still applies.
  }
}
