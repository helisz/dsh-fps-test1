import { Box3, Vector3 } from 'three';
import type { BoxDef } from './types';

export interface BoxHit {
  distance: number;
  point: Vector3;
  normal: Vector3;
}

const EPS = 1e-7;
const scratchHead = new Vector3();
const scratchBody = new Box3();

/** Ray vs axis-aligned box (slab method). Returns the entry hit, or null. */
export function rayBox(origin: Vector3, dir: Vector3, box: Box3, maxDistance = Infinity): BoxHit | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let hitAxis = -1;
  let hitSign = 0;
  // Scalar slab tests avoid allocating temporary arrays for every solid on every raycast.
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;
  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  // X slab
  if (Math.abs(dx) < EPS) {
    if (ox < box.min.x || ox > box.max.x) return null;
  } else {
    let t1 = (box.min.x - ox) / dx;
    let t2 = (box.max.x - ox) / dx;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitAxis = 0;
      hitSign = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dy) < EPS) {
    if (oy < box.min.y || oy > box.max.y) return null;
  } else {
    let t1 = (box.min.y - oy) / dy;
    let t2 = (box.max.y - oy) / dy;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitAxis = 1;
      hitSign = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dz) < EPS) {
    if (oz < box.min.z || oz > box.max.z) return null;
  } else {
    let t1 = (box.min.z - oz) / dz;
    let t2 = (box.max.z - oz) / dz;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitAxis = 2;
      hitSign = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  const t = tmin >= 0 ? tmin : tmax;
  if (t < 0 || t > maxDistance) return null;
  const point = new Vector3(ox + dx * t, oy + dy * t, oz + dz * t);
  const normal = new Vector3();
  if (hitAxis >= 0 && tmin >= 0) {
    if (hitAxis === 0) normal.set(hitSign, 0, 0);
    else if (hitAxis === 1) normal.set(0, hitSign, 0);
    else normal.set(0, 0, hitSign);
  } else {
    // Ray started inside the box.
    normal.set(-dx, -dy, -dz).normalize();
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
  const ocx = origin.x - center.x;
  const ocy = origin.y - center.y;
  const ocz = origin.z - center.z;
  const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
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
  limb: boolean;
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

  scratchHead.set(c.feetX, c.feetY + c.headOffsetY, c.feetZ);
  const th = raySphere(origin, dir, scratchHead, c.headRadius, maxDistance);
  if (th !== null) {
    best = {
      targetId: c.id,
      headshot: true,
      limb: false,
      distance: th,
      point: origin.clone().addScaledVector(dir, th),
    };
  }

  scratchBody.min.set(
    c.feetX - c.bodyHalfWidth,
    c.feetY + c.bodyBottom,
    c.feetZ - c.bodyHalfWidth,
  );
  scratchBody.max.set(
    c.feetX + c.bodyHalfWidth,
    c.feetY + c.bodyTop,
    c.feetZ + c.bodyHalfWidth,
  );
  const tb = rayBox(origin, dir, scratchBody, maxDistance);
  if (tb && (!best || tb.distance < best.distance)) {
    const localY = tb.point.y - c.feetY;
    const radial = Math.hypot(tb.point.x - c.feetX, tb.point.z - c.feetZ);
    const limb =
      localY < c.bodyBottom + (c.bodyTop - c.bodyBottom) * 0.46 ||
      radial > c.bodyHalfWidth + 0.06;
    best = {
      targetId: c.id,
      headshot: false,
      limb,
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
