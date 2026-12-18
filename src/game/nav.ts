import type { NavPoint } from './types';
import {
  NAV_CELL,
  NAV_CLEARANCE,
  NAV_COLS,
  NAV_MAX_STEP,
  NAV_ROWS,
  NAV_X_MIN,
  NAV_Z_MIN,
  groundHeightAt,
} from './world/mapData';
import { isClearOfBoxes } from './physics';
import { Box3 } from 'three';

interface HeapNode {
  index: number;
  f: number;
}

class MinHeap {
  private items: HeapNode[] = [];

  get size(): number {
    return this.items.length;
  }

  push(node: HeapNode): void {
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop(): HeapNode | undefined {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export interface NavBuildInput {
  /** Solids that block bot movement (do not include boundary walls). */
  blockers: Box3[];
  clearance?: number;
  extraBlocked?: (x: number, z: number) => boolean;
  groundHeight?: (x: number, z: number) => number;
  /** Optional custom map bounds; defaults to the original 60x40 Ice Arena grid. */
  bounds?: { xMin: number; zMin: number; xMax: number; zMax: number; cell?: number };
}

/**
 * A compact walkability grid plus A* + string-pulled paths.
 * The grid includes elevated platforms and ramps; height steps are used to block
 * routes that would require jumping.
 */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;
  private readonly xMin: number;
  private readonly zMin: number;
  private readonly xMax: number;
  private readonly zMax: number;
  private walkable: Uint8Array;
  private heights: Float32Array;
  private clearance: number;
  private blockers: Box3[];
  private extraBlocked?: (x: number, z: number) => boolean;
  private heightFn: (x: number, z: number) => number;
  private walkableCount = 0;

  constructor(input: NavBuildInput) {
    this.blockers = input.blockers;
    this.clearance = input.clearance ?? NAV_CLEARANCE;
    this.extraBlocked = input.extraBlocked;
    this.heightFn = input.groundHeight ?? groundHeightAt;
    const bounds = input.bounds;
    this.cell = bounds?.cell ?? NAV_CELL;
    if (bounds) {
      this.xMin = bounds.xMin;
      this.zMin = bounds.zMin;
      this.cols = Math.max(1, Math.floor((bounds.xMax - bounds.xMin) / this.cell + 1e-6) + 1);
      this.rows = Math.max(1, Math.floor((bounds.zMax - bounds.zMin) / this.cell + 1e-6) + 1);
    } else {
      this.xMin = NAV_X_MIN;
      this.zMin = NAV_Z_MIN;
      this.cols = NAV_COLS;
      this.rows = NAV_ROWS;
    }
    this.xMax = this.xMin + (this.cols - 1) * this.cell;
    this.zMax = this.zMin + (this.rows - 1) * this.cell;
    this.walkable = new Uint8Array(this.cols * this.rows);
    this.heights = new Float32Array(this.cols * this.rows);
    this.rebuild();
  }

  rebuild(): void {
    this.walkable.fill(0);
    this.walkableCount = 0;
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.cols; i++) {
        const idx = this.idx(i, j);
        const { x, z } = this.center(i, j);
        const h = this.heightFn(x, z);
        this.heights[idx] = h;
        const ok = this.isPointBuildable(x, z);
        this.walkable[idx] = ok ? 1 : 0;
        if (ok) this.walkableCount++;
      }
    }
  }

  private isPointBuildable(x: number, z: number): boolean {
    if (!this.isInBounds(x, z)) return false;
    if (!isClearOfBoxes(x, z, this.clearance, this.blockers)) return false;
    if (this.extraBlocked?.(x, z)) return false;
    return true;
  }

  private isInBounds(x: number, z: number): boolean {
    return x >= this.xMin - 0.02 && x <= this.xMax + 0.02 && z >= this.zMin - 0.02 && z <= this.zMax + 0.02;
  }

  idx(i: number, j: number): number {
    return j * this.cols + i;
  }

  center(i: number, j: number): { x: number; z: number } {
    return { x: this.xMin + i * this.cell, z: this.zMin + j * this.cell };
  }

  isWalkableIndex(idx: number): boolean {
    return this.walkable[idx] === 1;
  }

  isWalkableCell(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.cols && j < this.rows && this.walkable[this.idx(i, j)] === 1;
  }

  heightAtIndex(idx: number): number {
    return this.heights[idx];
  }

  pointAtIndex(idx: number): NavPoint {
    const j = Math.floor(idx / this.cols);
    const i = idx - j * this.cols;
    const c = this.center(i, j);
    return { x: c.x, z: c.z, y: this.heights[idx] };
  }

  private nearestWalkableIndex(x: number, z: number, maxRing = 8): number {
    let i = Math.round((x - this.xMin) / this.cell);
    let j = Math.round((z - this.zMin) / this.cell);
    i = Math.max(0, Math.min(this.cols - 1, i));
    j = Math.max(0, Math.min(this.rows - 1, j));
    const startIdx = this.idx(i, j);
    if (this.walkable[startIdx] === 1) return startIdx;

    let best = -1;
    let bestD = Infinity;
    for (let r = 1; r <= maxRing; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const ni = i + di;
          const nj = j + dj;
          if (!this.isWalkableCell(ni, nj)) continue;
          const c = this.center(ni, nj);
          const d = (c.x - x) ** 2 + (c.z - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = this.idx(ni, nj);
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  nearestPoint(x: number, z: number): NavPoint | null {
    const idx = this.nearestWalkableIndex(x, z);
    return idx >= 0 ? this.pointAtIndex(idx) : null;
  }

  /** A* search returning smoothed world-space points (excluding the start cell). */
  findPath(fromX: number, fromZ: number, toX: number, toZ: number, maxExpansions = 9000): NavPoint[] | null {
    const start = this.nearestWalkableIndex(fromX, fromZ);
    const goal = this.nearestWalkableIndex(toX, toZ);
    if (start < 0 || goal < 0) return null;
    if (start === goal) {
      const p = this.pointAtIndex(goal);
      return [p];
    }

    const n = this.cols * this.rows;
    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(n);
    cameFrom.fill(-1);
    const closed = new Uint8Array(n);
    const open = new MinHeap();
    const gx = goal % this.cols;
    const gz = Math.floor(goal / this.cols);

    const heuristic = (idx: number): number => {
      const ix = idx % this.cols;
      const iz = Math.floor(idx / this.cols);
      const dx = Math.abs(ix - gx);
      const dz = Math.abs(iz - gz);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };

    gScore[start] = 0;
    open.push({ index: start, f: heuristic(start) });
    let expansions = 0;

    while (open.size > 0) {
      const current = open.pop()!;
      const ci = current.index;
      if (closed[ci]) continue;
      closed[ci] = 1;
      if (ci === goal) {
        return this.reconstruct(cameFrom, start, goal);
      }
      if (++expansions > maxExpansions) break;

      const ix = ci % this.cols;
      const iz = Math.floor(ci / this.cols);
      const curH = this.heights[ci];

      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oz === 0) continue;
          const nx = ix + ox;
          const nz = iz + oz;
          if (!this.isWalkableCell(nx, nz)) continue;
          const ni = this.idx(nx, nz);
          const nh = this.heights[ni];
          if (Math.abs(nh - curH) > NAV_MAX_STEP) continue;
          if (ox !== 0 && oz !== 0) {
            // No corner cutting: both adjacent cardinal cells must be reachable too.
            if (!this.isWalkableCell(ix + ox, iz) || !this.isWalkableCell(ix, iz + oz)) continue;
            const h1 = this.heights[this.idx(ix + ox, iz)];
            const h2 = this.heights[this.idx(ix, iz + oz)];
            if (Math.abs(h1 - curH) > NAV_MAX_STEP || Math.abs(h2 - curH) > NAV_MAX_STEP) continue;
          }
          const step = ox !== 0 && oz !== 0 ? Math.SQRT2 : 1;
          const tentative = gScore[ci] + step;
          if (tentative < gScore[ni]) {
            gScore[ni] = tentative;
            cameFrom[ni] = ci;
            open.push({ index: ni, f: tentative + heuristic(ni) });
          }
        }
      }
    }
    return null;
  }

  private reconstruct(cameFrom: Int32Array, start: number, goal: number): NavPoint[] {
    const cells: number[] = [];
    let cur = goal;
    let guard = 0;
    while (cur !== -1 && guard++ < 5000) {
      cells.push(cur);
      if (cur === start) break;
      cur = cameFrom[cur];
    }
    cells.reverse();
    const points = cells.map((idx) => this.pointAtIndex(idx));
    return this.smooth(points);
  }

  /** Pull the path tight while ensuring every sampled point stays clear and connected. */
  private smooth(points: NavPoint[]): NavPoint[] {
    if (points.length <= 2) return points.slice(1);
    const out: NavPoint[] = [];
    let anchor = 0;
    while (anchor < points.length - 1) {
      let next = points.length - 1;
      while (next > anchor + 1 && !this.segmentWalkable(points[anchor], points[next])) next--;
      out.push(points[next]);
      anchor = next;
    }
    return out;
  }

  segmentWalkable(a: NavPoint, b: NavPoint): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(len / 0.25));
    let prevH = a.y;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      if (!this.isInBounds(x, z)) return false;
      if (!isClearOfBoxes(x, z, this.clearance - 0.02, this.blockers)) return false;
      if (this.extraBlocked?.(x, z)) return false;
      const h = this.heightFn(x, z);
      if (Math.abs(h - prevH) > NAV_MAX_STEP + 0.03) return false;
      prevH = h;
    }
    return true;
  }

  /** Random walkable nav point in an XZ rectangle. */
  randomPointInRect(x1: number, x2: number, z1: number, z2: number, rng: () => number = Math.random): NavPoint | null {
    const i1 = Math.max(0, Math.ceil((Math.min(x1, x2) - this.xMin) / this.cell));
    const i2 = Math.min(this.cols - 1, Math.floor((Math.max(x1, x2) - this.xMin) / this.cell));
    const j1 = Math.max(0, Math.ceil((Math.min(z1, z2) - this.zMin) / this.cell));
    const j2 = Math.min(this.rows - 1, Math.floor((Math.max(z1, z2) - this.zMin) / this.cell));
    const candidates: number[] = [];
    for (let j = j1; j <= j2; j++) {
      for (let i = i1; i <= i2; i++) {
        if (this.isWalkableCell(i, j)) candidates.push(this.idx(i, j));
      }
    }
    if (candidates.length === 0) return null;
    const idx = candidates[Math.floor(rng() * candidates.length)];
    return this.pointAtIndex(idx);
  }

  getWalkableCount(): number {
    return this.walkableCount;
  }

  getWalkablePoints(): NavPoint[] {
    const out: NavPoint[] = [];
    for (let i = 0; i < this.walkable.length; i++) if (this.walkable[i]) out.push(this.pointAtIndex(i));
    return out;
  }
}
