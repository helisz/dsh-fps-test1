import type { Team } from '../types';
import type { SpawnDef } from './mapData';

/** Shipment remake: strict official MWIII layout adapted to a 40 x 40m arena. */
export const SHIPMENT_HALF_X = 20;
export const SHIPMENT_HALF_Z = 20;
export const SHIPMENT_WALL_THICKNESS = 2.4;
export const SHIPMENT_WALL_HEIGHT = 9.6;
export const SHIPMENT_DECK_HALF = 23.2;
export const SHIPMENT_NAV_HALF = 19.2;
export const SHIPMENT_NAV_CELL = 0.8;
export const SHIPMENT_ROOF_THICKNESS = 0.14;
export const SHIPMENT_CENTRAL_STACK_EXTRA = 3;

export type ShipmentContainerKind = 'closed' | 'open' | 'halfOpen';
export type ShipmentSkin = 'blue' | 'red';

export interface ShipmentContainerDef {
  id: string;
  x: number;
  z: number;
  /** Local X length / local Z depth before rotation. */
  w: number;
  d: number;
  h: number;
  /** Clockwise rotation in the top-down XZ plane (degrees). */
  rotDeg: number;
  kind: ShipmentContainerKind;
  /** Base skin; stacked upper layers pick red/blue randomly at build time. */
  skin: ShipmentSkin;
  /** Extra container layers stacked on top (central 2x2 towers use 3). */
  stackLayers?: number;
}

export interface ShipmentPropDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotDeg: number;
}

export interface ShipmentBarrelDef {
  x: number;
  z: number;
  r: number;
  h: number;
}

export const SHIPMENT_CONTAINERS: readonly ShipmentContainerDef[] = [
  // Central 2x2 block: three closed stacks + half-open NE stack.
  { id: 'center-nw', x: -5.0, z: -5.0, w: 7.3, d: 5.2, h: 3.0, rotDeg: 0, kind: 'closed', skin: 'blue', stackLayers: SHIPMENT_CENTRAL_STACK_EXTRA },
  { id: 'center-ne', x: 5.9, z: -4.9, w: 7.0, d: 5.2, h: 3.0, rotDeg: 0, kind: 'halfOpen', skin: 'red', stackLayers: SHIPMENT_CENTRAL_STACK_EXTRA },
  { id: 'center-sw', x: -5.2, z: 4.5, w: 7.4, d: 5.3, h: 3.0, rotDeg: 0, kind: 'closed', skin: 'red', stackLayers: SHIPMENT_CENTRAL_STACK_EXTRA },
  { id: 'center-se', x: 5.9, z: 4.8, w: 7.3, d: 5.4, h: 3.0, rotDeg: 0, kind: 'closed', skin: 'blue', stackLayers: SHIPMENT_CENTRAL_STACK_EXTRA },

  // North (Bridge Side) boundary pair.
  { id: 'north-straight', x: 0.0, z: -13.4, w: 7.4, d: 3.1, h: 3.0, rotDeg: 0, kind: 'closed', skin: 'red' },
  { id: 'north-angled', x: 0.9, z: -17.0, w: 7.2, d: 3.0, h: 3.0, rotDeg: 12, kind: 'open', skin: 'blue' },

  // South boundary pair.
  { id: 'south-straight', x: 0.6, z: 13.1, w: 7.4, d: 3.1, h: 3.0, rotDeg: 0, kind: 'closed', skin: 'blue' },
  { id: 'south-angled', x: 0.9, z: 16.8, w: 7.2, d: 3.0, h: 3.0, rotDeg: -13, kind: 'open', skin: 'red' },

  // West side pair: closed outer + open/walk-through inner.
  { id: 'west-closed', x: -18.4, z: -0.2, w: 7.6, d: 2.7, h: 3.0, rotDeg: 90, kind: 'closed', skin: 'blue' },
  { id: 'west-open', x: -15.6, z: -0.2, w: 7.6, d: 2.6, h: 3.0, rotDeg: 90, kind: 'open', skin: 'red' },

  // East side pair: closed inner + open/walk-through outer.
  { id: 'east-closed', x: 15.6, z: -0.2, w: 7.6, d: 2.6, h: 3.0, rotDeg: 90, kind: 'closed', skin: 'red' },
  { id: 'east-open', x: 18.4, z: -0.2, w: 7.6, d: 2.8, h: 3.0, rotDeg: 90, kind: 'open', skin: 'blue' },
];

export function shipmentContainerTotalHeight(def: ShipmentContainerDef): number {
  return def.h * (1 + (def.stackLayers ?? 0));
}

/** Small attached dark annex on the east side of the NE half-open container. */
export const SHIPMENT_NE_ANNEX: ShipmentPropDef = {
  x: 10.1,
  z: -6.5,
  w: 1.3,
  d: 1.3,
  h: 2.4,
  rotDeg: 0,
};

export const SHIPMENT_CRATES: readonly ShipmentPropDef[] = [
  { x: -12.7, z: -12.2, w: 1.8, d: 1.6, h: 1.0, rotDeg: 12 },
  { x: -8.0, z: -12.8, w: 3.2, d: 1.2, h: 1.0, rotDeg: -50 },
  { x: 13.1, z: -12.6, w: 4.2, d: 1.3, h: 1.0, rotDeg: 36 },
  { x: 15.0, z: 8.0, w: 1.6, d: 1.5, h: 1.0, rotDeg: 14 },
  { x: 14.4, z: 13.6, w: 2.8, d: 1.2, h: 1.0, rotDeg: -18 },
  { x: -13.3, z: 13.0, w: 3.2, d: 1.2, h: 1.0, rotDeg: -52 },
];

export const SHIPMENT_BARRELS: readonly ShipmentBarrelDef[] = [
  { x: -9.6, z: -6.8, r: 0.45, h: 1.0 },
  { x: -9.4, z: 3.3, r: 0.45, h: 1.0 },
  { x: 10.0, z: 7.5, r: 0.45, h: 1.0 },
];

export type ShipmentDebrisKind = 'crate' | 'barrel' | 'plank' | 'snow';

export interface ShipmentDebrisDef {
  kind: ShipmentDebrisKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  r?: number;
  rotDeg: number;
  collides: boolean;
}

/** Low corner clutter: NW/NE/SE get small collidable piles; SW only tucked along the wall behind spawn. */
export const SHIPMENT_DEBRIS: readonly ShipmentDebrisDef[] = [
  // NW corner
  { kind: 'crate', x: -18.3, z: -17.5, w: 1.1, d: 1.0, h: 0.9, rotDeg: 12, collides: true },
  { kind: 'crate', x: -17.15, z: -18.55, w: 0.75, d: 0.75, h: 0.62, rotDeg: -18, collides: true },
  { kind: 'barrel', x: -16.35, z: -17.75, w: 0.64, d: 0.64, h: 0.86, r: 0.32, rotDeg: 0, collides: true },
  { kind: 'plank', x: -18.65, z: -18.9, w: 1.7, d: 0.22, h: 0.1, rotDeg: 65, collides: false },
  { kind: 'plank', x: -16.85, z: -18.85, w: 1.3, d: 0.2, h: 0.09, rotDeg: 8, collides: false },
  { kind: 'snow', x: -17.45, z: -17.0, w: 0.9, d: 0.8, h: 0.28, r: 0.45, rotDeg: 0, collides: false },

  // NE corner (outside the red spawn zone)
  { kind: 'crate', x: 18.2, z: -17.8, w: 1.0, d: 0.9, h: 0.85, rotDeg: -10, collides: true },
  { kind: 'crate', x: 17.1, z: -18.6, w: 0.7, d: 0.7, h: 0.55, rotDeg: 22, collides: true },
  { kind: 'barrel', x: 16.3, z: -17.45, w: 0.64, d: 0.64, h: 0.86, r: 0.32, rotDeg: 0, collides: true },
  { kind: 'plank', x: 18.55, z: -18.85, w: 1.6, d: 0.22, h: 0.1, rotDeg: 75, collides: false },
  { kind: 'snow', x: 17.7, z: -16.9, w: 0.8, d: 0.8, h: 0.25, r: 0.4, rotDeg: 0, collides: false },

  // SE corner
  { kind: 'crate', x: 18.1, z: 17.8, w: 1.0, d: 0.9, h: 0.85, rotDeg: -12, collides: true },
  { kind: 'crate', x: 17.0, z: 18.55, w: 0.7, d: 0.7, h: 0.55, rotDeg: 20, collides: true },
  { kind: 'barrel', x: 16.3, z: 17.5, w: 0.64, d: 0.64, h: 0.86, r: 0.32, rotDeg: 0, collides: true },
  { kind: 'plank', x: 18.5, z: 18.85, w: 1.5, d: 0.2, h: 0.1, rotDeg: 70, collides: false },
  { kind: 'snow', x: 17.6, z: 16.9, w: 0.84, d: 0.8, h: 0.26, r: 0.42, rotDeg: 0, collides: false },

  // SW corner: spawn area is here, so only tucked decor behind the spawn line.
  { kind: 'snow', x: -18.8, z: 19.3, w: 0.9, d: 0.8, h: 0.26, r: 0.45, rotDeg: 0, collides: false },
  { kind: 'plank', x: -16.4, z: 19.3, w: 1.6, d: 0.2, h: 0.1, rotDeg: 4, collides: false },
  { kind: 'plank', x: -17.8, z: 19.45, w: 1.2, d: 0.18, h: 0.08, rotDeg: -7, collides: false },
  { kind: 'snow', x: -15.1, z: 19.35, w: 0.7, d: 0.7, h: 0.22, r: 0.35, rotDeg: 0, collides: false },
];

const BLUE_SPAWN_XS = [-19.0, -17.85, -16.7, -15.55, -14.4] as const;
const BLUE_SPAWN_ZS = [15.6, 17.6] as const;
const RED_SPAWN_XS = [5.8, 6.9, 8.0, 9.1, 10.2] as const;
const RED_SPAWN_ZS = [-17.0, -15.0] as const;

function buildSpawns(xs: readonly number[], zs: readonly number[]): SpawnDef[] {
  const out: SpawnDef[] = [];
  for (const z of zs) {
    for (const x of xs) out.push({ x, z });
  }
  return out;
}

export const SHIPMENT_BLUE_SPAWNS: readonly SpawnDef[] = buildSpawns(BLUE_SPAWN_XS, BLUE_SPAWN_ZS);
export const SHIPMENT_RED_SPAWNS: readonly SpawnDef[] = buildSpawns(RED_SPAWN_XS, RED_SPAWN_ZS);
export const SHIPMENT_SPAWNS: Record<Team, SpawnDef[]> = {
  blue: SHIPMENT_BLUE_SPAWNS.map((s) => ({ ...s })),
  red: SHIPMENT_RED_SPAWNS.map((s) => ({ ...s })),
};

export function shipmentGroundHeightAt(_x: number, _z: number): number {
  return 0;
}

export function shipmentSpawnYaw(team: Team): number {
  // Blue SW breaks north-east, red NE breaks south-west.
  return team === 'blue' ? -0.68 : Math.PI - 0.68;
}

export type ShipmentCollisionKind = 'container' | 'crate' | 'barrel' | 'annex' | 'roof';

export interface ShipmentCollisionBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind: ShipmentCollisionKind;
}

const DEG = Math.PI / 180;
const OPEN_WALL_THICKNESS = 0.16;

function pushRotatedRect(
  out: ShipmentCollisionBox[],
  cx: number,
  cz: number,
  w: number,
  d: number,
  rotDeg: number,
  h: number,
  kind: ShipmentCollisionKind,
  slices: number,
  y0 = 0,
): void {
  const rot = rotDeg * DEG;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const n = Math.max(1, slices);
  const seg = w / n;
  for (let i = 0; i < n; i++) {
    const lx = -w / 2 + seg * (i + 0.5);
    const wx = cx + lx * cos;
    const wz = cz + lx * sin;
    const hx = Math.abs((seg / 2) * cos) + Math.abs((d / 2) * sin);
    const hz = Math.abs((seg / 2) * sin) + Math.abs((d / 2) * cos);
    out.push({
      minX: wx - hx,
      maxX: wx + hx,
      minY: y0,
      maxY: y0 + h,
      minZ: wz - hz,
      maxZ: wz + hz,
      kind,
    });
  }
}

function pushRotatedWall(
  out: ShipmentCollisionBox[],
  cx: number,
  cz: number,
  rotDeg: number,
  localX: number,
  localZ: number,
  length: number,
  thickness: number,
  h: number,
): void {
  const rot = rotDeg * DEG;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const n = Math.max(1, Math.ceil(length / 0.9));
  const seg = length / n;
  for (let i = 0; i < n; i++) {
    const lx = localX - length / 2 + seg * (i + 0.5);
    const lz = localZ;
    const wx = cx + lx * cos - lz * sin;
    const wz = cz + lx * sin + lz * cos;
    const hx = Math.abs((seg / 2) * cos) + Math.abs((thickness / 2) * sin);
    const hz = Math.abs((seg / 2) * sin) + Math.abs((thickness / 2) * cos);
    out.push({
      minX: wx - hx,
      maxX: wx + hx,
      minY: 0,
      maxY: h,
      minZ: wz - hz,
      maxZ: wz + hz,
      kind: 'container',
    });
  }
}

/** Build AABB collision boxes approximating the official Shipping layout. */
export function shipmentCollisionBoxes(): ShipmentCollisionBox[] {
  const out: ShipmentCollisionBox[] = [];

  for (const def of SHIPMENT_CONTAINERS) {
    const axisAligned = Math.abs(def.rotDeg % 90) < 0.001;
    if (def.kind === 'open') {
      // Two long walls; both ends stay open for walk-through/hiding.
      const wallZ = def.d / 2 - OPEN_WALL_THICKNESS / 2;
      pushRotatedWall(out, def.x, def.z, def.rotDeg, 0, -wallZ, def.w, OPEN_WALL_THICKNESS, def.h);
      pushRotatedWall(out, def.x, def.z, def.rotDeg, 0, wallZ, def.w, OPEN_WALL_THICKNESS, def.h);
      // Roof is ray-only collision (blocking bullets from above) and never blocks walking.
      pushRotatedRect(
        out,
        def.x,
        def.z,
        def.w,
        def.d,
        def.rotDeg,
        SHIPMENT_ROOF_THICKNESS,
        'roof',
        axisAligned ? 1 : 5,
        def.h,
      );
      continue;
    }
    const slices = axisAligned ? 1 : 5;
    pushRotatedRect(
      out,
      def.x,
      def.z,
      def.w,
      def.d,
      def.rotDeg,
      shipmentContainerTotalHeight(def),
      'container',
      slices,
    );
  }

  pushRotatedRect(
    out,
    SHIPMENT_NE_ANNEX.x,
    SHIPMENT_NE_ANNEX.z,
    SHIPMENT_NE_ANNEX.w,
    SHIPMENT_NE_ANNEX.d,
    SHIPMENT_NE_ANNEX.rotDeg,
    SHIPMENT_NE_ANNEX.h,
    'annex',
    1,
  );

  for (const def of SHIPMENT_CRATES) {
    const axisAligned = Math.abs(def.rotDeg % 90) < 0.001;
    pushRotatedRect(out, def.x, def.z, def.w, def.d, def.rotDeg, def.h, 'crate', axisAligned ? 1 : 3);
  }

  for (const b of SHIPMENT_BARRELS) {
    const half = b.r * 0.78;
    out.push({
      minX: b.x - half,
      maxX: b.x + half,
      minY: 0,
      maxY: b.h,
      minZ: b.z - half,
      maxZ: b.z + half,
      kind: 'barrel',
    });
  }

  for (const d of SHIPMENT_DEBRIS) {
    if (!d.collides) continue;
    if (d.kind === 'barrel') {
      const half = (d.r ?? d.w / 2) * 0.78;
      out.push({
        minX: d.x - half,
        maxX: d.x + half,
        minY: 0,
        maxY: d.h,
        minZ: d.z - half,
        maxZ: d.z + half,
        kind: 'barrel',
      });
    } else if (d.kind === 'crate') {
      const axisAligned = Math.abs(d.rotDeg % 90) < 0.001;
      pushRotatedRect(out, d.x, d.z, d.w, d.d, d.rotDeg, d.h, 'crate', axisAligned ? 1 : 3);
    }
  }

  return out;
}
