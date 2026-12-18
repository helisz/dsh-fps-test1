import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Shared low-poly bevel kit.
 * RoundedBoxGeometry at segments=2 is 48 triangles (4x a BoxGeometry) and keeps
 * the same bounding box, so collision / raycast / placement data never changes.
 */
const roundedBoxCache = new Map<string, THREE.BufferGeometry>();
type GeometryDetail = 'low' | 'balanced' | 'high';
let geometryDetail: GeometryDetail = 'balanced';

/** Tie geometry density to the existing graphics quality tier (mobile/low fallback). */
export function setGeometryDetail(tier: GeometryDetail): void {
  geometryDetail = tier;
}

export function getGeometryDetail(): GeometryDetail {
  return geometryDetail;
}

export function detailSegments(high = 2): number {
  return geometryDetail === 'low' ? 1 : high;
}

export function detailRadial(high: number, low = 10): number {
  return geometryDetail === 'low' ? Math.min(high, low) : high;
}

export function roundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius = 0.04,
  segments = 2,
): THREE.BufferGeometry {
  const minDim = Math.min(w, h, d);
  // Keep tiny rails, decals, strips and cards cheap and avoid degenerate bevels.
  if (minDim < 0.025) return new THREE.BoxGeometry(w, h, d);
  const r = Math.min(Math.max(0.001, radius), minDim * 0.28);
  if (r < 0.004) return new THREE.BoxGeometry(w, h, d);
  const seg = Math.max(1, Math.min(detailSegments(2), segments));
  const key = `${w.toFixed(4)}:${h.toFixed(3)}:${d.toFixed(4)}:${r.toFixed(4)}:${seg}`;
  const cached = roundedBoxCache.get(key);
  if (cached) return cached;
  const geo = new RoundedBoxGeometry(w, h, d, seg, r);
  geo.userData.shared = true;
  roundedBoxCache.set(key, geo);
  return geo;
}

/** Rounded box with a sensible radius derived from its smallest dimension. */
export type BoxScope = 'scene' | 'character' | 'hero';

export function autoRoundedBox(
  w: number,
  h: number,
  d: number,
  segments = 2,
  radiusScale = 0.22,
  scope: BoxScope = 'scene',
): THREE.BufferGeometry {
  const minDim = Math.min(w, h, d);
  const radius = Math.min(0.055, minDim * radiusScale);
  if (geometryDetail === 'low') {
    if (scope === 'hero') return roundedBoxGeometry(w, h, d, radius, 1);
    return new THREE.BoxGeometry(w, h, d);
  }
  if (geometryDetail === 'balanced') {
    const threshold = scope === 'scene' ? 0.18 : scope === 'character' ? 0.09 : 0;
    if (minDim < threshold) return new THREE.BoxGeometry(w, h, d);
    return roundedBoxGeometry(w, h, d, radius, scope === 'hero' ? 2 : 1);
  }
  const threshold = scope === 'scene' ? 0.08 : 0;
  if (minDim < threshold) return new THREE.BoxGeometry(w, h, d);
  return roundedBoxGeometry(w, h, d, radius, segments);
}

/** Balanced/Low tiers drop shadow casting for small decorative pieces. */
export function castsShadowAtTier(minDim: number, requested = true): boolean {
  if (!requested) return false;
  if (geometryDetail === 'low') return false;
  if (geometryDetail === 'balanced') return minDim >= 0.22;
  return true;
}

/** Cylinder with a mobile-safe minimum radial segment count. */
export function smoothCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 16,
  openEnded = false,
): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    detailRadial(Math.max(radialSegments, 12), 9),
    1,
    openEnded,
  );
}

/** Capsule aligned to an axis (default Y), useful for limbs, fingers and handles. */
export function capsuleGeometry(
  radius: number,
  length: number,
  radialSegments = 12,
  axis: 'x' | 'y' | 'z' = 'y',
): THREE.CapsuleGeometry {
  const geo = new THREE.CapsuleGeometry(
    radius,
    Math.max(0.001, length),
    4,
    detailRadial(Math.max(radialSegments, 8), 7),
  );
  if (axis === 'x') geo.rotateZ(Math.PI / 2);
  else if (axis === 'z') geo.rotateX(Math.PI / 2);
  return geo;
}
