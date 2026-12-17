import * as THREE from 'three';

/** Radius (metres) of the spitter goo splash. */
export const GOO_AOE_RADIUS = 2.0;
/** Maximum vertical gap (metres) between the impact's floor and the player's feet. */
export const GOO_VERTICAL_TOLERANCE = 1.45;
/** Offset off a wall/floor face so the LOS ray does not start inside the collider. */
export const GOO_LOS_OFFSET = 0.06;
/** Height of the player's chest used for the splash line-of-sight test. */
export const GOO_PLAYER_CHEST_HEIGHT = 1.05;

/** Apex height of the goo arc above the straight start -> target chord. */
export function gooArcHeight(start: THREE.Vector3, target: THREE.Vector3): number {
  return Math.max(0.9, Math.min(2.2, 0.9 + start.distanceTo(target) * 0.04));
}

/** Position on the goo arc at normalized flight time t (0 = release, 1 = target). */
export function gooPositionAt(
  start: THREE.Vector3,
  target: THREE.Vector3,
  arcHeight: number,
  t: number,
): THREE.Vector3 {
  const u = Math.max(0, Math.min(1, t));
  return new THREE.Vector3(
    start.x + (target.x - start.x) * u,
    start.y + (target.y - start.y) * u + Math.sin(u * Math.PI) * arcHeight,
    start.z + (target.z - start.z) * u,
  );
}

export interface GooRayWorld {
  raycast(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance?: number,
  ): { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null;
}

export interface GooImpact {
  point: THREE.Vector3;
  /** Surface normal at a collision, or null for the intended landing point. */
  normal: THREE.Vector3 | null;
}

/** First wall/obstacle hit along one straight goo flight segment, or null when the segment is clear. */
export function firstGooImpact(world: GooRayWorld, from: THREE.Vector3, to: THREE.Vector3): GooImpact | null {
  const step = to.clone().sub(from);
  const dist = step.length();
  if (dist <= 1e-5) return null;
  const dir = step.multiplyScalar(1 / dist);
  const hit = world.raycast(from, dir, dist);
  if (!hit) return null;
  return { point: hit.point.clone(), normal: hit.normal.clone() };
}

export interface GooLosWorld {
  groundHeight(x: number, z: number): number;
  lineBlocked(from: THREE.Vector3, to: THREE.Vector3): boolean;
}

export interface GooPlayerTarget {
  x: number;
  y: number;
  z: number;
  alive: boolean;
}

/**
 * Whether a splash at `impact` may damage the player: horizontal range, same floor band,
 * and line of sight from the impact to the player's chest. The LOS ray starts slightly off
 * the hit surface along its normal so it never starts inside the collider; a wall between
 * the impact and the player blocks the splash.
 */
export function gooImpactHitsPlayer(
  impact: GooImpact,
  player: GooPlayerTarget,
  world: GooLosWorld,
  radius: number = GOO_AOE_RADIUS,
): boolean {
  if (!player.alive) return false;
  if (Math.hypot(player.x - impact.point.x, player.z - impact.point.z) > radius) return false;
  const groundY = world.groundHeight(impact.point.x, impact.point.z);
  if (Math.abs(player.y - groundY) >= GOO_VERTICAL_TOLERANCE) return false;
  const from = impact.point.clone();
  if (impact.normal) from.addScaledVector(impact.normal, GOO_LOS_OFFSET);
  const chest = new THREE.Vector3(player.x, player.y + GOO_PLAYER_CHEST_HEIGHT, player.z);
  return !world.lineBlocked(from, chest);
}
