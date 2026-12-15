import { Box3, Vector3 } from 'three';
import type { BoxDef } from './types';

export interface BoxHit {
  distance: number;
  point: Vector3;
  normal: Vector3;
}

const EPS = 1e-7;

/** Ray vs axis-aligned box (slab method). Returns the entry hit, or null. */
export function rayBox(origin: Vector3, dir: Vector3, box: Box3, maxDistance = Infinity): BoxHit | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let hitAxis = -1;
  let hitSign = 0;
  const o = [origin.x, origin.y, origin.z];
  const d = [dir.x, dir.y, dir.z];
  const mn = [box.min.x, box.min.y, box.min.z];
  const mx = [box.max.x, box.max.y, box.max.z];

  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < EPS) {
      if (o[a] < mn[a] || o[a] > mx[a]) return null;
      continue;
    }
    let t1 = (mn[a] - o[a]) / d[a];
    let t2 = (mx[a] - o[a]) / d[a];
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitAxis = a;
      hitSign = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  const t = tmin >= 0 ? tmin : tmax;
  if (t < 0 || t > maxDistance) return null;
  const point = new Vector3(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
  const normal = new Vector3();
  if (hitAxis >= 0 && tmin >= 0) {
    if (hitAxis === 0) normal.set(hitSign, 0, 0);
    else if (hitAxis === 1) normal.set(0, hitSign, 0);
    else normal.set(0, 0, hitSign);
  } else {
    // Ray started inside the box.
    normal.set(-dir.x, -dir.y, -dir.z).normalize();
  }
  return { distance: t, point, normal };
}

/** Ray vs sphere. Returns entering distance or null. */
export function raySphere(
  origin: Vector3,
  dir: Vector3,
  center: Vector3,
  radius: number,
  maxDistance = Infinity,
): number | null {
  const oc = origin.clone().sub(center);
  const b = oc.dot(dir);
  const c = oc.dot(oc) - radius * radius;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  let t = -b - root;
  if (t < 0) t = -b + root;
  if (t < 0 || t > maxDistance) return null;
  return t;
}

export function rayPlaneY(
  origin: Vector3,
  dir: Vector3,
  y: number,
  maxDistance = Infinity,
  normalSign: 1 | -1 = 1,
): BoxHit | null {
  if (Math.abs(dir.y) < EPS) return null;
  const t = (y - origin.y) / dir.y;
  if (t < 0 || t > maxDistance) return null;
  return {
    distance: t,
    point: new Vector3(origin.x + dir.x * t, y, origin.z + dir.z * t),
    normal: new Vector3(0, normalSign, 0),
  };
}

export interface CharacterHit {
  targetId: string;
  headshot: boolean;
  distance: number;
  point: Vector3;
}

export interface CharacterBox {
  id: string;
  feetX: number;
  feetY: number;
  feetZ: number;
  headshotHeight: number;
  bodyHalfWidth: number;
  bodyTop: number;
  bodyBottom: number;
  headRadius: number;
  headOffsetY: number;
}

/**
 * Checks head sphere and body box for a character. This is intentionally generous
 * and reads clearly for both the player and bots.
 */
export function rayCharacter(origin: Vector3, dir: Vector3, c: CharacterBox, maxDistance: number): CharacterHit | null {
  let best: CharacterHit | null = null;

  const headCenter = new Vector3(c.feetX, c.feetY + c.headOffsetY, c.feetZ);
  const th = raySphere(origin, dir, headCenter, c.headRadius, maxDistance);
  if (th !== null) {
    best = {
      targetId: c.id,
      headshot: true,
      distance: th,
      point: origin.clone().addScaledVector(dir, th),
    };
  }

  const bodyBox = new Box3(
    new Vector3(c.feetX - c.bodyHalfWidth, c.feetY + c.bodyBottom, c.feetZ - c.bodyHalfWidth),
    new Vector3(c.feetX + c.bodyHalfWidth, c.feetY + c.bodyTop, c.feetZ + c.bodyHalfWidth),
  );
  const tb = rayBox(origin, dir, bodyBox, maxDistance);
  if (tb && (!best || tb.distance < best.distance)) {
    best = {
      targetId: c.id,
      headshot: false,
      distance: tb.distance,
      point: tb.point,
    };
  }
  return best;
}

export function makeBox(minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): Box3 {
  return new Box3(new Vector3(minX, minY, minZ), new Vector3(maxX, maxY, maxZ));
}

export function boxFromDef(def: BoxDef): Box3 {
  return makeBox(def.minX, def.maxX, def.minY, def.maxY, def.minZ, def.maxZ);
}

/**
 * Push a circle (x,z,radius) out of a list of solid boxes. Ignores y by design:
 * every movement obstacle is a full-height blocker from the floor.
 */
export function resolveCircleXZ(
  pos: { x: number; z: number },
  radius: number,
  boxes: Box3[],
  y?: number,
): { x: number; z: number; collided: boolean } {
  let x = pos.x;
  let z = pos.z;
  let collided = false;
  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      if (y !== undefined && (y + 1.8 < box.min.y || y > box.max.y)) continue;
      const nx = Math.max(box.min.x, Math.min(x, box.max.x));
      const nz = Math.max(box.min.z, Math.min(z, box.max.z));
      let dx = x - nx;
      let dz = z - nz;
      const dist2 = dx * dx + dz * dz;
      if (dist2 >= radius * radius) continue;
      if (dist2 > 1e-8) {
        const dist = Math.sqrt(dist2);
        const push = radius - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      } else {
        // Center is inside the box: exit along the nearest face.
        const left = x - box.min.x;
        const right = box.max.x - x;
        const top = z - box.min.z;
        const bottom = box.max.z - z;
        const m = Math.min(left, right, top, bottom);
        if (m === left) x = box.min.x - radius;
        else if (m === right) x = box.max.x + radius;
        else if (m === top) z = box.min.z - radius;
        else z = box.max.z + radius;
      }
      collided = true;
      void dx;
      void dz;
    }
  }
  return { x, z, collided };
}

/** Squared distance from a point to a box footprint in the XZ plane. 0 when inside. */
export function distanceToBoxXZ2(px: number, pz: number, box: Box3): number {
  const dx = Math.max(box.min.x - px, 0, px - box.max.x);
  const dz = Math.max(box.min.z - pz, 0, pz - box.max.z);
  return dx * dx + dz * dz;
}

export function isClearOfBoxes(px: number, pz: number, clearance: number, boxes: Box3[]): boolean {
  const c2 = clearance * clearance;
  for (const box of boxes) {
    if (distanceToBoxXZ2(px, pz, box) < c2) return false;
  }
  return true;
}

export function angleDelta(current: number, target: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

/** Deterministic-ish cone spread helper that stays inside the cone. */
export function spreadDirection(dir: Vector3, spreadRadians: number, randA = Math.random(), randB = Math.random()): Vector3 {
  if (spreadRadians <= 0) return dir.clone();
  const angle = randA * Math.PI * 2;
  const radius = Math.sqrt(randB) * Math.tan(spreadRadians);
  const up = Math.abs(dir.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const right = new Vector3().crossVectors(dir, up).normalize();
  const up2 = new Vector3().crossVectors(right, dir).normalize();
  return dir
    .clone()
    .addScaledVector(right, Math.cos(angle) * radius)
    .addScaledVector(up2, Math.sin(angle) * radius)
    .normalize();
}
