/**
 * Frame-time gate for the RAF loop. `limit <= 0` means unlocked.
 * Keeps a running timestamp target so 60/90/120 caps work on high-refresh screens.
 */
export function gateFrame(
  timestamp: number,
  limit: number,
  nextFrameTimestamp: number,
): { allowed: boolean; nextFrameTimestamp: number } {
  if (limit <= 0) return { allowed: true, nextFrameTimestamp: 0 };
  const interval = 1000 / limit;
  let next = nextFrameTimestamp === 0 ? timestamp : nextFrameTimestamp;
  if (timestamp + 0.5 < next) {
    return { allowed: false, nextFrameTimestamp: next };
  }
  next += interval;
  if (next < timestamp - interval) next = timestamp + interval;
  return { allowed: true, nextFrameTimestamp: next };
}
