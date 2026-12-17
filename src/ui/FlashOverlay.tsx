import type { FlashHud } from '../game/types';

/** Full-screen flashbang whiteout. Driven by engine game-time so pause freezes it. */
export function FlashOverlay({ flash }: { flash: FlashHud }) {
  const { whiteRemaining, fadeRemaining, fadeDuration } = flash;
  if (whiteRemaining <= 0 && fadeRemaining <= 0) return null;
  const opacity =
    whiteRemaining > 0 ? 1 : fadeDuration > 0 ? Math.max(0, Math.min(1, fadeRemaining / fadeDuration)) : 0;
  if (opacity <= 0) return null;
  return <div className="flash-overlay" style={{ opacity }} aria-hidden="true" />;
}
