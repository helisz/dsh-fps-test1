/** Normalize an angle in radians into [-PI, PI]. */
export function normalizeRadians(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

/**
 * World bearing for a damage source relative to the player.
 * 0 = north (-Z), positive = clockwise (east / player's right when yaw = 0).
 */
export function damageWorldBearing(dx: number, dz: number): number {
  return Math.atan2(dx, -dz);
}

/**
 * Screen-space clockwise rotation (radians, 0 = top / forward) for an indicator
 * with the given world bearing and current camera yaw.
 */
export function relativeDamageAngle(bearing: number | null, viewYaw: number): number {
  if (bearing === null) return 0;
  return normalizeRadians(bearing + viewYaw);
}
