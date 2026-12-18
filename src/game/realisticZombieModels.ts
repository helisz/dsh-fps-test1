import * as THREE from 'three';
import {
  clothSheetGeometry,
  curvedPlateGeometry,
  extrudeGeometry,
  getRealisticMaterials,
  loftGeometry,
  pillowGeometry,
  sculptSphereGeometry,
  sweepGeometry,
  type LoftRing,
} from './realisticKit';
import type { ZombieKind } from './zombieData';

type V3 = [number, number, number];
type Opts = { castShadow?: boolean };

export interface ZombieBuildCtx {
  kind: ZombieKind;
  hipY: number;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  foreL: THREE.Group;
  armR: THREE.Group;
  foreR: THREE.Group;
  legL: THREE.Group;
  shinL: THREE.Group;
  legR: THREE.Group;
  shinR: THREE.Group;
  setSac(g: THREE.Group): void;
  setAcid(o: THREE.Object3D): void;
  setCleaver(s: THREE.Object3D): void;
}

function mk(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = o.castShadow ?? true;
  m.receiveShadow = o.castShadow ?? true;
  parent.add(m);
  return m;
}

function loft(parent: THREE.Object3D, key: string, rings: ReadonlyArray<LoftRing>, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 18, o: Opts = {}): THREE.Mesh {
  return mk(parent, loftGeometry(key, rings, seg), mat, x, y, z, rx, ry, rz, o);
}

function plate(parent: THREE.Object3D, key: string, w: number, h: number, bulge: number, thick: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, u = 10, v = 8, taper = 0.82, o: Opts = {}): THREE.Mesh {
  return mk(parent, curvedPlateGeometry(key, w, h, bulge, thick, u, v, taper), mat, x, y, z, rx, ry, rz, o);
}

function sculpt(parent: THREE.Object3D, key: string, r: number, detail: number, scale: V3, deform: ((x: number, y: number, z: number) => V3) | undefined, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, sculptSphereGeometry(key, r, detail, scale, deform), mat, x, y, z, rx, ry, rz, o);
}

function sweep(parent: THREE.Object3D, key: string, pts: ReadonlyArray<readonly [number, number, number]>, radii: ReadonlyArray<number> | ((t: number) => number), mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tubular = 14, radial = 6, o: Opts = {}): THREE.Mesh {
  return mk(parent, sweepGeometry(key, pts, radii, tubular, radial), mat, x, y, z, rx, ry, rz, o);
}

function cloth(parent: THREE.Object3D, key: string, topW: number, botW: number, h: number, sx: number, sy: number, foldAmp: number, folds: number, jag: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, clothSheetGeometry(key, topW, botW, h, sx, sy, foldAmp, folds, jag), mat, x, y, z, rx, ry, rz, o);
}

function pillow(parent: THREE.Object3D, w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, pillowGeometry(w, h, d, r), mat, x, y, z, rx, ry, rz, o);
}

const torusGeoCache = new Map<string, THREE.TorusGeometry>();
function torusGeo(r: number, tube: number, rs: number, ts: number): THREE.TorusGeometry {
  const key = `${r}:${tube}:${rs}:${ts}`;
  let g = torusGeoCache.get(key);
  if (!g) {
    g = new THREE.TorusGeometry(r, tube, rs, ts);
    g.userData.shared = true;
    torusGeoCache.set(key, g);
  }
  return g;
}
function torus(parent: THREE.Object3D, r: number, tube: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, rs = 7, ts = 18, o: Opts = {}): THREE.Mesh {
  return mk(parent, torusGeo(r, tube, rs, ts), mat, x, y, z, rx, ry, rz, o);
}

function addPustules(parent: THREE.Object3D, list: Array<{ x: number; y: number; z: number; r: number }>, keyPrefix: string): void {
  const m = getRealisticMaterials();
  list.forEach((p, i) => {
    sculpt(parent, `${keyPrefix}-base-${i}`, p.r * 1.15, 1, [1.1, 0.95, 0.9], undefined, m.zombieMeat, p.x, p.y, p.z, 0, 0, 0, { castShadow: false });
    sculpt(parent, `${keyPrefix}-bulb-${i}`, p.r, 2, [1, 0.95, 0.92], undefined, i % 3 === 0 ? m.zombieGlowHot : m.zombieGlow, p.x, p.y, p.z - p.r * 0.2, 0, 0, 0, { castShadow: false });
  });
}

function addZombieHand(
  fore: THREE.Object3D,
  key: string,
  side: number,
  y: number,
  opts: { palm: number; skin: THREE.Material; claw: THREE.Material; fingerR: number; fingerLen: number; acid?: THREE.Material; glove?: THREE.Material },
): void {
  const skin = opts.glove ?? opts.skin;
  sculpt(fore, `${key}-palm`, opts.palm, 2, [1.02, 0.95, 0.82], undefined, skin, 0, y, -0.005);
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * opts.palm * 0.52;
    const baseY = y - opts.palm * 0.72;
    const midY = baseY - opts.fingerLen * 0.55;
    const tipY = baseY - opts.fingerLen;
    sweep(fore, `${key}-finger-${i}`, [
      [fx, baseY, -opts.palm * 0.1],
      [fx + (i - 1.5) * 0.012, midY, -opts.palm * 0.42],
      [fx + (i - 1.5) * 0.02, tipY, -opts.palm * 0.36],
    ], [opts.fingerR, opts.fingerR * 0.95, opts.fingerR * 0.8, opts.fingerR * 0.5], opts.skin, 0, 0, 0, 0, 0, 0, 8, 6);
    sweep(fore, `${key}-claw-${i}`, [
      [fx + (i - 1.5) * 0.02, tipY, -opts.palm * 0.36],
      [fx + (i - 1.5) * 0.025, tipY - opts.fingerLen * 0.34, -opts.palm * 0.58],
    ], [opts.fingerR * 0.65, opts.fingerR * 0.36, 0.003], opts.claw, 0, 0, 0, 0, 0, 0, 6, 5);
    if (opts.acid) {
      sculpt(fore, `${key}-acid-${i}`, opts.fingerR * 0.55, 1, [1, 1.2, 1], undefined, opts.acid, fx + (i - 1.5) * 0.025, tipY - opts.fingerLen * 0.36, -opts.palm * 0.6, 0, 0, 0, { castShadow: false });
    }
  }
  sweep(fore, `${key}-thumb`, [
    [-side * opts.palm * 0.78, y - opts.palm * 0.2, -opts.palm * 0.16],
    [-side * opts.palm * 1.05, y - opts.palm * 0.6, -opts.palm * 0.42],
    [-side * opts.palm * 1.08, y - opts.palm * 0.85, -opts.palm * 0.52],
  ], [opts.fingerR, opts.fingerR * 0.94, opts.fingerR * 0.8, opts.fingerR * 0.55], opts.skin, 0, 0, 0, 0, 0, 0, 8, 6);
  sweep(fore, `${key}-thumb-claw`, [
    [-side * opts.palm * 1.08, y - opts.palm * 0.85, -opts.palm * 0.52],
    [-side * opts.palm * 1.12, y - opts.palm * 1.18, -opts.palm * 0.68],
  ], [opts.fingerR * 0.6, opts.fingerR * 0.32, 0.003], opts.claw, 0, 0, 0, 0, 0, 0, 6, 5);
}

interface HeadOpts {
  radius: number;
  skin: THREE.Material;
  skinDark: THREE.Material;
  eye: THREE.Material;
  eye2?: THREE.Material;
  eyeR?: number;
  eyeGlow2?: THREE.Material;
  hair: 'patchy' | 'wild' | 'bald' | 'brute';
  hairMat: THREE.Material;
  hairDark: THREE.Material;
  brute?: boolean;
  spitter?: boolean;
  acid?: THREE.Material;
}

function buildZombieHead(c: ZombieBuildCtx, o: HeadOpts): void {
  const m = getRealisticMaterials();
  const head = c.head;
  const R = o.radius;
  // Sculpted gaunt / heavy skull.
  sculpt(head, `zskull-${c.kind}`, R, 3, [0.95, 1.04, 0.93], (x, y, z) => {
    if (o.brute) {
      return [x * (1 + Math.max(0, y) * 0.18), y, z];
    }
    const jaw = y < -0.04 * R ? 0.8 + (y / R) * 0.16 : 1;
    const cheek = y < 0.1 * R && y > -0.45 * R && z < -0.2 * R ? (o.spitter ? 1.14 : 1.06) : 1;
    const brow = y > 0.2 * R && y < 0.55 * R && z < 0 ? 1.1 : 1;
    return [x * jaw * cheek, y, z * (z < 0 ? jaw * 0.96 : 1) * brow];
  }, o.skin, 0, 0, 0);
  // Heavy brow ridge / cheekbones.
  if (o.brute) {
    sweep(head, 'zbrute-brow', [[-0.25, 0.125, -0.285], [0, 0.15, -0.315], [0.25, 0.125, -0.285]], [0.08, 0.095, 0.09, 0.08], o.skinDark, 0, 0, 0, 0, 0, 0, 12, 6);
    for (const side of [-1, 1] as const) {
      sculpt(head, `zbrute-cheek-${side}`, 0.095, 2, [1, 0.78, 0.75], undefined, o.skinDark, side * 0.19, -0.095, -0.23);
    }
    sculpt(head, 'zbrute-jaw', 0.19, 2, [1.3, 0.62, 1.0], undefined, o.skinDark, 0, -0.27, -0.17);
    sculpt(head, 'zbrute-chin', 0.095, 2, [1.35, 0.6, 0.85], undefined, o.skin, 0, -0.35, -0.24);
  } else {
    sweep(head, `zbrow-${c.kind}`, [[-0.17, 0.09, -0.17], [0, 0.11, -0.2], [0.17, 0.09, -0.17]], [0.034, 0.046, 0.045, 0.034], o.skinDark, 0, 0, 0, 0, 0, 0, 10, 6);
    for (const side of [-1, 1] as const) {
      sculpt(head, `zcheek-${c.kind}-${side}`, 0.055, 2, [1, 0.72, 0.7], undefined, o.skinDark, side * 0.125, -0.035, -0.15);
    }
  }
  // Ears.
  for (const side of [-1, 1] as const) {
    sculpt(head, `zear-${c.kind}-${side}`, R * 0.29, 2, [0.45, 1, 0.76], undefined, o.skinDark, side * R * 0.98, 0, 0.02);
  }
  // Eye sockets / sunken eye cavities.
  const eyeX = R * (o.brute ? 0.23 : 0.25);
  const eyeY = R * (o.brute ? 0.1 : 0.08);
  const eyeZ = -R * 0.86;
  const eyeR = (o.eyeR ?? 0.12) * R;
  for (const side of [-1, 1] as const) {
    sculpt(head, `zsocket-${c.kind}-${side}`, eyeR * 1.6, 1, [1.25, 0.82, 0.45], undefined, m.polymerBlack, side * eyeX, eyeY, eyeZ + eyeR * 0.35, 0, 0, 0, { castShadow: false });
    sculpt(head, `zeye-${c.kind}-${side}`, eyeR, 2, [1.22, 0.58, 0.55], undefined, side > 0 && o.eye2 ? o.eye2 : o.eye, side * eyeX, eyeY, eyeZ + eyeR * 0.15, 0, 0, 0, { castShadow: false });
    sculpt(head, `zpupil-${c.kind}-${side}`, eyeR * 0.28, 1, [0.8, 0.85, 0.45], undefined, m.polymerBlack, side * eyeX + eyeR * 0.05, eyeY - eyeR * 0.03, eyeZ - eyeR * 0.35, 0, 0, 0, { castShadow: false });
    // Heavy drooping eyelid / brow shadow.
    sculpt(head, `zlid-${c.kind}-${side}`, eyeR * 1.25, 2, [1.15, 0.48, 0.5], undefined, o.skinDark, side * eyeX, eyeY + eyeR * 0.55, eyeZ + eyeR * 0.3, 0.2, 0, 0, { castShadow: false });
    if (o.eyeGlow2) {
      sculpt(head, `zeye-core-${c.kind}-${side}`, eyeR * 0.24, 1, [1, 1, 0.45], undefined, o.eyeGlow2, side * eyeX + eyeR * 0.04, eyeY, eyeZ - eyeR * 0.05, 0, 0, 0, { castShadow: false });
    }
  }
  // Nose cavity / bridge.
  sculpt(head, `znose-${c.kind}`, R * 0.12, 2, [0.75, 1.45, 1.05], undefined, o.skin, 0, -R * 0.14, -R * 0.94);
  sculpt(head, `zNostril-${c.kind}`, R * 0.075, 1, [1.3, 0.55, 0.4], undefined, m.polymerBlack, 0, -R * 0.3, -R * 0.98, 0, 0, 0, { castShadow: false });
  // Open maw: dark cavity, gums, tongue, 3D teeth/fangs.
  const mouthY = -R * (o.brute ? 0.4 : 0.42);
  const mouthZ = -R * 0.88;
  sculpt(head, `zmaw-${c.kind}`, R * (o.brute ? 0.3 : 0.21), 2, [1.25, 0.62, 0.5], undefined, m.polymerBlack, 0, mouthY - R * 0.07, mouthZ + R * 0.06, 0, 0, 0, { castShadow: false });
  sweep(head, `ztongue-${c.kind}`, [[0, mouthY, mouthZ + 0.02], [0.01, mouthY - R * 0.1, mouthZ - R * 0.06], [0.015, mouthY - R * 0.22, mouthZ - R * 0.02]], [R * 0.13, R * 0.11, R * 0.075, R * 0.04], m.zombieMeat, 0, 0, 0, 0, 0, 0, 10, 6, { castShadow: false });
  for (const side of [-1, 1] as const) {
    sculpt(head, `zgum-${c.kind}-${side}`, R * 0.15, 2, [1.2, 0.35, 0.5], undefined, m.zombieMeat, side * R * 0.22, mouthY + R * 0.08, mouthZ, 0, 0, 0, { castShadow: false });
    sweep(head, `zscar-${c.kind}-${side}`, [[side * R * 0.35, R * 0.32, -R * 0.65], [side * R * 0.48, R * 0.15, -R * 0.45]], [0.016, 0.018, 0.01], m.zombieMeat, 0, 0, 0, 0, 0, 0, 8, 5, { castShadow: false });
  }
  const toothScale = o.brute ? 1.45 : o.spitter ? 1.1 : 1;
  for (let i = 0; i < 5; i++) {
    const tx = (i - 2) * R * 0.14;
    const big = o.brute ? i === 0 || i === 4 : false;
    mk(
      head,
      loftGeometry(`ztooth:${c.kind}:${toothScale}`, [
        { y: 0, rx: R * (big ? 0.085 : 0.052) * toothed(toothScale), rz: R * (big ? 0.065 : 0.045) * toothed(toothScale) },
        { y: -R * (big ? 0.34 : 0.2), rx: 0.004, rz: 0.004 },
      ], 6),
      o.spitter ? m.zombieBone : m.zombieBone,
      tx,
      mouthY + R * 0.06,
      mouthZ - R * 0.08,
      big ? 0.1 : 0,
      0,
      (i - 2) * 0.06,
      { castShadow: false },
    );
  }
  for (let i = 0; i < 4; i++) {
    const tx = (i - 1.5) * R * 0.15;
    const big = o.brute && (i === 0 || i === 3);
    mk(
      head,
      loftGeometry(`ztoothlow:${c.kind}:${toothScale}`, [
        { y: 0, rx: R * (big ? 0.09 : 0.05) * toothed(toothScale), rz: R * (big ? 0.07 : 0.042) * toothed(toothScale) },
        { y: R * (big ? 0.36 : 0.2), rx: 0.004, rz: 0.004 },
      ], 6),
      m.zombieBone,
      tx,
      mouthY - R * 0.2,
      mouthZ - R * 0.07,
      big ? -0.08 : 0,
      0,
      (i - 1.5) * 0.07,
      { castShadow: false },
    );
  }
  // Hair / scalp details.
  if (o.hair === 'patchy') {
    sculpt(head, 'zhair-cap', R * 1.01, 2, [0.98, 0.72, 0.96], (x, y) => [x, y, 0], o.hairMat, 0, R * 0.55, R * 0.08);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      sweep(head, `zhair-${i}`, [
        [Math.cos(a) * R * 0.75, R * 0.72, Math.sin(a) * R * 0.65 + 0.02],
        [Math.cos(a) * R * 1.05, R * 1.05, Math.sin(a) * R * 0.85 - R * 0.05],
        [Math.cos(a) * R * 1.15, R * 1.0, Math.sin(a) * R * 1.05 - R * 0.15],
      ], [R * 0.16, R * 0.13, R * 0.07, 0.005], i % 2 === 0 ? o.hairMat : o.hairDark, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
    }
  } else if (o.hair === 'wild') {
    sculpt(head, 'zhair-cap', R * 1.02, 2, [0.97, 0.82, 0.98], undefined, o.hairMat, 0, R * 0.55, R * 0.08);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const reach = i % 2 === 0 ? 1.35 : 1.15;
      sweep(head, `zwild-${i}`, [
        [Math.cos(a) * R * 0.6, R * 0.6, Math.sin(a) * R * 0.55 + 0.02],
        [Math.cos(a) * R * 1.0, R * 1.15, Math.sin(a) * R * 0.9],
        [Math.cos(a) * R * reach, R * 0.9, Math.sin(a) * R * 1.05 - R * 0.12],
      ], [R * 0.16, R * 0.12, R * 0.055, 0.004], i % 3 === 0 ? o.hairDark : o.hairMat, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
    }
  } else if (o.hair === 'bald') {
    for (let i = 0; i < 7; i++) {
      const a = 0.4 + i * 0.62;
      sweep(head, `zstrand-${i}`, [
        [Math.cos(a) * R * 0.75, R * 0.85, Math.sin(a) * R * 0.55],
        [Math.cos(a) * R * 1.02, R * 1.05, Math.sin(a) * R * 0.78],
      ], [R * 0.07, R * 0.04, 0.003], o.hairMat, 0, 0, 0, 0, 0, 0, 8, 4, { castShadow: false });
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = 0.7 + i * 0.55;
      sweep(head, `zbristle-${i}`, [
        [Math.cos(a) * R * 0.5, R * 0.9, Math.sin(a) * R * 0.55],
        [Math.cos(a) * R * 0.75, R * 1.08, Math.sin(a) * R * 0.75],
      ], [R * 0.06, R * 0.035, 0.003], o.hairDark, 0, 0, 0, 0, 0, 0, 8, 4, { castShadow: false });
    }
  }
  if (o.spitter && o.acid) {
    sculpt(head, 'zspit-burn-1', R * 0.18, 2, [1.3, 0.5, 1], undefined, o.acid, R * 0.4, R * 0.4, -R * 0.35, 0, 0, 0, { castShadow: false });
    sculpt(head, 'zspit-burn-2', R * 0.14, 2, [1.2, 0.5, 1], undefined, o.acid, -R * 0.48, R * 0.28, -R * 0.3, 0, 0, 0, { castShadow: false });
    // Acid drool from the maw.
    sweep(head, 'zspit-drool-a', [[R * 0.12, mouthY - R * 0.08, mouthZ - R * 0.1], [R * 0.16, mouthY - R * 0.45, mouthZ - R * 0.2], [R * 0.14, mouthY - R * 0.75, mouthZ - R * 0.08]], [R * 0.07, R * 0.055, R * 0.045, R * 0.03], m.zombieGlow, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
    sculpt(head, 'zspit-droplet', R * 0.08, 2, [1, 1.25, 1], undefined, m.zombieGlowHot, R * 0.14, mouthY - R * 0.8, mouthZ - R * 0.07, 0, 0, 0, { castShadow: false });
  }
}

function toothed(v: number): number {
  return 0.75 + v * 0.3;
}

export function buildRealisticZombie(c: ZombieBuildCtx): void {
  const m = getRealisticMaterials();
  const ty = (worldY: number): number => worldY - c.hipY;
  if (c.kind === 'walker') buildWalker(c, m, ty);
  else if (c.kind === 'runner') buildRunner(c, m, ty);
  else if (c.kind === 'spitter') buildSpitter(c, m, ty);
  else buildBrute(c, m, ty);
}

// ---------------------------------------------------------------------------
// WALKER
// ---------------------------------------------------------------------------
function buildWalker(c: ZombieBuildCtx, m: ReturnType<typeof getRealisticMaterials>, ty: (y: number) => number): void {
  const thighLen = 0.39;
  const floor = -(c.hipY - thighLen);
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? c.legL : c.legR;
    const shin = side < 0 ? c.shinL : c.shinR;
    leg.position.set(side * 0.145, c.hipY, 0.01);
    // Thigh with torn pant and exposed knee.
    loft(leg, 'zw-thigh', [
      { y: 0.05, rx: 0.09, rz: 0.095 }, { y: -0.03, rx: 0.1, rz: 0.105 }, { y: -0.18, rx: 0.088, rz: 0.092 },
      { y: -0.3, rx: 0.076, rz: 0.08 }, { y: -thighLen - 0.02, rx: 0.066, rz: 0.07 },
    ], m.zombiePants, 0, 0, 0, 0, 0, 0, 16);
    sculpt(leg, 'zw-knee-skin', 0.07, 2, [1.02, 1.0, 0.55], undefined, m.zombieSkinDark, side * 0.01, -thighLen + 0.02, -0.075);
    plate(leg, 'zw-thigh-tatter', 0.13, 0.14, 0.025, 0.018, m.zombiePantsDark, 0, -0.25, -0.075, 0.08, 0, side * 0.12, 6, 5);
    shin.position.set(0, -thighLen, 0);
    loft(shin, 'zw-calf', [
      { y: 0.05, rx: 0.074, rz: 0.078 }, { y: -0.04, rx: 0.08, rz: 0.088 }, { y: -0.14, rx: 0.076, rz: 0.082 },
      { y: -0.25, rx: 0.058, rz: 0.062 }, { y: -floor - 0.06, rx: 0.048, rz: 0.05 },
    ], m.zombiePants, 0, 0, 0, 0, 0, 0, 16);
    // Boot shaft + foot + sole.
    loft(shin, 'zw-boot-shaft', [
      { y: floor + 0.34, rx: 0.085, rz: 0.088 }, { y: floor + 0.28, rx: 0.095, rz: 0.098 },
      { y: floor + 0.15, rx: 0.085, rz: 0.09 }, { y: floor + 0.08, rx: 0.08, rz: 0.086 },
    ], m.zombieBoot, 0, 0, 0.005, 0, 0, 0, 16);
    torus(shin, 0.095, 0.018, m.zombieBootDark, 0, floor + 0.32, 0.005, Math.PI / 2, 0, 0, 6, 16);
    const boot = loftGeometry(`zw-boot-${side}`, [
      { y: 0.02, rx: 0.065, rz: 0.07 }, { y: -0.06, rx: 0.082, rz: 0.09 }, { y: -0.17, rx: 0.09, rz: 0.08 },
      { y: -0.26, rx: 0.075, rz: 0.06 }, { y: -0.29, rx: 0.04, rz: 0.035 },
    ], 16);
    mk(shin, boot, m.zombieBoot, 0, floor + 0.19, -0.035, Math.PI / 2, 0, 0);
    plate(shin, 'zw-sole', 0.18, 0.34, 0.018, 0.032, m.zombieSole, 0, floor + 0.028, -0.085, -Math.PI / 2, 0, 0, 8, 8, 0.78);
    if (side < 0) {
      // Torn open toe with exposed toes.
      sculpt(shin, 'zw-foot-skin', 0.075, 2, [1.05, 0.72, 0.72], undefined, m.zombieSkinDark, 0, floor + 0.075, -0.19);
      for (let i = 0; i < 3; i++) sculpt(shin, `zw-toe-${i}`, 0.032, 1, [0.95, 0.82, 1.15], undefined, i === 1 ? m.zombieSkinDark : m.zombieSkin, (i - 1) * 0.05, floor + 0.065, -0.225);
    } else {
      plate(shin, 'zw-toecap', 0.155, 0.12, 0.035, 0.022, m.zombieBootDark, 0, floor + 0.075, -0.205, 0.08, 0, 0, 6, 5);
    }
    for (let i = 0; i < 3; i++) pillow(shin, 0.11, 0.014, 0.018, 0.005, m.zombieRope, 0, floor + 0.2 + i * 0.042, -0.13 - i * 0.007);
  }

  // Torso skin / ribcage / torn shirt.
  sculpt(c.torso, 'zw-pelvis', 0.2, 3, [1.22, 0.72, 0.92], undefined, m.zombiePants, 0, ty(0.81), 0.01);
  loft(c.torso, 'zw-torso', [
    { y: ty(0.75), rx: 0.19, rz: 0.14 }, { y: ty(0.86), rx: 0.21, rz: 0.145 }, { y: ty(1.0), rx: 0.235, rz: 0.16 },
    { y: ty(1.16), rx: 0.26, rz: 0.17 }, { y: ty(1.29), rx: 0.28, rz: 0.17 }, { y: ty(1.37), rx: 0.2, rz: 0.135 },
  ], m.zombieSkin, 0, 0, 0, 0, 0, 0, 22);
  // Exposed chest wound with ribs and meat.
  sculpt(c.torso, 'zw-chest-wound', 0.14, 2, [1.05, 1.55, 0.32], undefined, m.zombieMeat, 0.01, ty(1.0), -0.155);
  for (let i = 0; i < 4; i++) {
    const yy = ty(0.88 + i * 0.062);
    sweep(c.torso, `zw-rib-${i}`, [[-0.09, yy, -0.19], [0.015, yy + 0.01, -0.205], [0.085, yy + 0.004, -0.17]], [0.016, 0.015, 0.013, 0.01], m.zombieBone, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
  }
  // Torn shirt panels front/back and ragged hem.
  plate(c.torso, 'zw-shirt-front-l', 0.24, 0.5, 0.06, 0.022, m.zombieCloth, -0.13, ty(1.05), -0.135, 0.04, 0, -0.06, 12, 12, 0.82);
  plate(c.torso, 'zw-shirt-front-r', 0.18, 0.44, 0.045, 0.022, m.zombieCloth, 0.16, ty(1.08), -0.135, 0.04, 0, 0.08, 10, 10, 0.82);
  cloth(c.torso, 'zw-shirt-back', 0.5, 0.54, 0.56, 14, 12, 0.04, 2, 0.16, m.zombieCloth, 0, ty(1.35), 0.145, 0.09, Math.PI, 0);
  for (let i = 0; i < 5; i++) {
    cloth(c.torso, `zw-hem-${i}`, 0.07, 0.055, 0.14 + (i % 2) * 0.05, 4, 5, 0.01, 1, 0.04, m.zombieClothDark, -0.18 + i * 0.09, ty(0.78), i % 2 === 0 ? -0.135 : 0.135, 0.05, i % 2 === 0 ? 0 : Math.PI, 0);
  }
  // Rope belt + knot + hanging end.
  loft(c.torso, 'zw-belt', [{ y: ty(0.87), rx: 0.215, rz: 0.152 }, { y: ty(0.89), rx: 0.228, rz: 0.16 }, { y: ty(0.915), rx: 0.215, rz: 0.152 }], m.zombieRope, 0, 0, 0, 0, 0, 0, 22);
  sculpt(c.torso, 'zw-belt-knot', 0.048, 2, [1.15, 0.95, 0.85], undefined, m.zombieRope, 0, ty(0.88), -0.165);
  sweep(c.torso, 'zw-belt-end', [[0.03, ty(0.87), -0.17], [0.07, ty(0.8), -0.185], [0.05, ty(0.73), -0.17]], [0.022, 0.018, 0.014, 0.01], m.zombieRope, 0, 0, 0, 0, 0, 0, 10, 5);
  // Shoulder tear on +X, pustules left/back.
  sculpt(c.torso, 'zw-shoulder-skin', 0.08, 2, [0.95, 0.95, 0.85], undefined, m.zombieSkinDark, 0.29, ty(1.29), -0.02);
  plate(c.torso, 'zw-shoulder-tear', 0.11, 0.07, 0.03, 0.018, m.zombieClothDark, 0.32, ty(1.34), -0.04, 0, 0, -0.5, 6, 4);
  // Back tear with ribs.
  sculpt(c.torso, 'zw-back-wound', 0.13, 2, [1, 1.4, 0.3], undefined, m.zombieMeat, -0.05, ty(1.0), 0.155);
  for (let i = 0; i < 3; i++) sweep(c.torso, `zw-back-rib-${i}`, [[-0.14, ty(0.94 + i * 0.065), 0.18], [-0.04, ty(0.95 + i * 0.065), 0.2], [0.04, ty(0.95 + i * 0.065), 0.175]], [0.014, 0.014, 0.012, 0.009], m.zombieBone, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
  addPustules(c.torso, [
    { x: -0.29, y: ty(1.32), z: -0.01, r: 0.055 }, { x: -0.24, y: ty(1.27), z: 0.09, r: 0.043 },
    { x: -0.15, y: ty(1.12), z: 0.19, r: 0.065 }, { x: -0.05, y: ty(1.21), z: 0.205, r: 0.036 },
    { x: -0.2, y: ty(1.22), z: -0.1, r: 0.032 },
  ], 'zw-pust');
  // Arms.
  c.armL.position.set(-0.305, ty(1.29), 0);
  c.armR.position.set(0.305, ty(1.29), 0);
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? c.armL : c.armR;
    const fore = side < 0 ? c.foreL : c.foreR;
    loft(arm, 'zw-uarm', [{ y: 0.06, rx: 0.075, rz: 0.072 }, { y: -0.02, rx: 0.085, rz: 0.08 }, { y: -0.14, rx: 0.075, rz: 0.072 }, { y: -0.28, rx: 0.06, rz: 0.058 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    // Torn short sleeve.
    loft(arm, 'zw-sleeve', [{ y: 0.09, rx: 0.092, rz: 0.087 }, { y: 0.04, rx: 0.105, rz: 0.098 }, { y: -0.06, rx: 0.098, rz: 0.092 }, { y: -0.1, rx: 0.085, rz: 0.08 }], m.zombieCloth, 0, 0, 0, 0, 0, 0, 14);
    fore.position.set(0, -0.26, 0);
    loft(fore, 'zw-fore', [{ y: 0.04, rx: 0.06, rz: 0.058 }, { y: -0.02, rx: 0.064, rz: 0.062 }, { y: -0.12, rx: 0.056, rz: 0.053 }, { y: -0.26, rx: 0.042, rz: 0.04 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    if (side < 0) {
      for (let i = 0; i < 3; i++) loft(fore, `zw-band-${i}`, [{ y: -0.06 - i * 0.06, rx: 0.056, rz: 0.054 }, { y: -0.035 - i * 0.06, rx: 0.066, rz: 0.063 }, { y: -0.005 - i * 0.06, rx: 0.062, rz: 0.06 }], i === 1 ? m.zombieCloth : m.zombieClothDark, 0, 0, 0, 0, 0, 0, 12);
    }
    addZombieHand(fore, `zw-hand-${side}`, side, -0.26, { palm: 0.07, skin: m.zombieSkin, claw: m.zombieBone, fingerR: 0.021, fingerLen: 0.075 });
  }
  // Head.
  c.head.position.set(0, ty(1.61), -0.025);
  buildZombieHead(c, { radius: 0.24, skin: m.zombieSkin, skinDark: m.zombieSkinDark, eye: m.zombieEyePale, eye2: m.zombieEyePale, eyeR: 0.115, hair: 'patchy', hairMat: m.botHair, hairDark: m.zombieBootDark });
}

// ---------------------------------------------------------------------------
// RUNNER
// ---------------------------------------------------------------------------
function buildRunner(c: ZombieBuildCtx, m: ReturnType<typeof getRealisticMaterials>, ty: (y: number) => number): void {
  const thighLen = 0.38;
  const floor = -(c.hipY - thighLen);
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? c.legL : c.legR;
    const shin = side < 0 ? c.shinL : c.shinR;
    leg.position.set(side * 0.095, c.hipY, 0.01);
    // Shorts + bare skinny thigh.
    loft(leg, 'zr-shorts', [{ y: 0.06, rx: 0.09, rz: 0.092 }, { y: -0.02, rx: 0.1, rz: 0.1 }, { y: -0.12, rx: 0.096, rz: 0.096 }, { y: -0.17, rx: 0.086, rz: 0.088 }], m.zombieShorts, 0, 0, 0, 0, 0, 0, 16);
    loft(leg, 'zr-thigh', [{ y: -0.13, rx: 0.062, rz: 0.064 }, { y: -0.2, rx: 0.058, rz: 0.06 }, { y: -0.3, rx: 0.052, rz: 0.054 }, { y: -thighLen - 0.01, rx: 0.048, rz: 0.05 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 16);
    sculpt(leg, 'zr-knee', 0.055, 2, [1.0, 1.0, 0.68], undefined, m.zombieSkinDark, 0, -thighLen + 0.01, -0.055);
    shin.position.set(0, -thighLen, 0);
    loft(shin, 'zr-shin', [{ y: 0.04, rx: 0.05, rz: 0.052 }, { y: -0.06, rx: 0.055, rz: 0.062 }, { y: -0.18, rx: 0.045, rz: 0.05 }, { y: -floor - 0.09, rx: 0.036, rz: 0.04 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 16);
    // Shin wraps.
    for (let i = 0; i < 3; i++) loft(shin, `zr-wrap-${i}`, [{ y: -0.09 - i * 0.065, rx: 0.048, rz: 0.053 }, { y: -0.07 - i * 0.065, rx: 0.06, rz: 0.064 }, { y: -0.04 - i * 0.065, rx: 0.056, rz: 0.06 }], i % 2 === 0 ? m.zombieCloth : m.zombieClothDark, 0, 0, 0, 0, 0, 0, 14);
    // Sneaker.
    loft(shin, 'zr-sneaker-top', [{ y: floor + 0.16, rx: 0.06, rz: 0.065 }, { y: floor + 0.1, rx: 0.072, rz: 0.078 }, { y: floor + 0.06, rx: 0.076, rz: 0.08 }], m.zombieSneaker, 0, 0, -0.005, 0, 0, 0, 16);
    const shoe = loftGeometry(`zr-shoe-${side}`, [
      { y: 0.02, rx: 0.064, rz: 0.07 }, { y: -0.06, rx: 0.076, rz: 0.086 }, { y: -0.16, rx: 0.08, rz: 0.075 },
      { y: -0.24, rx: 0.066, rz: 0.055 }, { y: -0.27, rx: 0.038, rz: 0.032 },
    ], 16);
    mk(shin, shoe, m.zombieSneaker, 0, floor + 0.16, -0.04, Math.PI / 2, 0, 0);
    plate(shin, 'zr-sole', 0.16, 0.31, 0.015, 0.03, m.zombieSole, 0, floor + 0.005, -0.075, -Math.PI / 2, 0, 0, 8, 8, 0.78);
    plate(shin, 'zr-toe', 0.14, 0.09, 0.03, 0.018, m.zombieSneakerDark, 0, floor + 0.07, -0.19, 0.08, 0, 0, 6, 4);
  }

  // Torso: lean, sinewy, faded tank top.
  sculpt(c.torso, 'zr-pelvis', 0.17, 3, [1.16, 0.68, 0.86], undefined, m.zombieShorts, 0, ty(0.78), 0.01);
  loft(c.torso, 'zr-torso', [
    { y: ty(0.73), rx: 0.17, rz: 0.125 }, { y: ty(0.84), rx: 0.18, rz: 0.13 }, { y: ty(0.98), rx: 0.19, rz: 0.135 },
    { y: ty(1.12), rx: 0.22, rz: 0.14 }, { y: ty(1.25), rx: 0.24, rz: 0.14 }, { y: ty(1.33), rx: 0.16, rz: 0.11 },
  ], m.zombieSkin, 0, 0, 0, 0, 0, 0, 22);
  // Exposed abdomen ribs / wound.
  sculpt(c.torso, 'zr-belly-wound', 0.11, 2, [1.0, 1.4, 0.3], undefined, m.zombieMeat, -0.06, ty(0.88), -0.125);
  for (let i = 0; i < 3; i++) sweep(c.torso, `zr-rib-${i}`, [[-0.12, ty(0.82 + i * 0.055), -0.145], [-0.05, ty(0.825 + i * 0.055), -0.158], [0.015, ty(0.82 + i * 0.055), -0.14]], [0.011, 0.011, 0.009, 0.007], m.zombieBone, 0, 0, 0, 0, 0, 0, 8, 5, { castShadow: false });
  // Tank top front / back cloth panels with thin straps.
  plate(c.torso, 'zr-tank-front', 0.31, 0.36, 0.052, 0.02, m.zombieTank, 0, ty(1.08), -0.125, 0.04, 0, 0, 12, 10, 0.82);
  cloth(c.torso, 'zr-tank-back', 0.34, 0.4, 0.48, 12, 10, 0.035, 2, 0.14, m.zombieTank, 0, ty(1.3), 0.13, 0.08, Math.PI, 0);
  for (const side of [-1, 1] as const) {
    sweep(c.torso, `zr-strap-${side}`, [[side * 0.1, ty(1.3), -0.08], [side * 0.14, ty(1.31), 0.0], [side * 0.11, ty(1.29), 0.09]], [0.028, 0.03, 0.028, 0.024], m.zombieTank, 0, 0, 0, 0, 0, 0, 10, 5);
  }
  // Ragged hem strips + neckline.
  for (let i = 0; i < 4; i++) cloth(c.torso, `zr-hem-${i}`, 0.1, 0.08, 0.11 + (i % 2) * 0.04, 5, 5, 0.015, 1, 0.04, m.zombieTank, -0.14 + i * 0.095, ty(0.9), -0.13, 0.06, 0, 0);
  // Glowing acid veins on neck/shoulder.
  sweep(c.torso, 'zr-vein-1', [[-0.07, ty(1.18), -0.09], [-0.09, ty(1.27), -0.05], [-0.06, ty(1.33), 0.0]], [0.011, 0.009, 0.007, 0.004], m.zombieGlow, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
  sweep(c.torso, 'zr-vein-2', [[0.07, ty(1.19), -0.085], [0.09, ty(1.28), -0.04], [0.06, ty(1.32), 0.01]], [0.01, 0.008, 0.006, 0.004], m.zombieGlow, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
  addPustules(c.torso, [
    { x: 0.255, y: ty(1.27), z: -0.03, r: 0.033 }, { x: -0.25, y: ty(1.25), z: 0.02, r: 0.03 },
    { x: 0.15, y: ty(1.16), z: 0.14, r: 0.036 },
  ], 'zr-pust');

  // Arms: thin, wrapped, clawed.
  c.armL.position.set(-0.245, ty(1.22), 0);
  c.armR.position.set(0.245, ty(1.22), 0);
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? c.armL : c.armR;
    const fore = side < 0 ? c.foreL : c.foreR;
    sculpt(arm, `zr-shoulder-${side}`, 0.062, 2, [1, 0.95, 0.95], undefined, m.zombieSkin, 0, 0.005, 0);
    loft(arm, 'zr-uarm', [{ y: 0.04, rx: 0.056, rz: 0.055 }, { y: -0.06, rx: 0.054, rz: 0.052 }, { y: -0.18, rx: 0.048, rz: 0.046 }, { y: -0.29, rx: 0.04, rz: 0.04 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    sweep(arm, `zr-arm-vein-${side}`, [[side * 0.03, -0.05, -0.04], [side * 0.02, -0.16, -0.04], [side * 0.01, -0.25, -0.03]], [0.008, 0.007, 0.006, 0.004], m.zombieGlow, 0, 0, 0, 0, 0, 0, 8, 4, { castShadow: false });
    // Torn tank shoulder scrap.
    plate(arm, `zr-shoulder-scrap-${side}`, 0.12, 0.08, 0.03, 0.016, m.zombieTank, side * 0.01, -0.02, 0, 0, side * Math.PI / 2, 0, 6, 4);
    fore.position.set(0, -0.28, 0);
    loft(fore, 'zr-fore', [{ y: 0.04, rx: 0.044, rz: 0.043 }, { y: -0.04, rx: 0.046, rz: 0.044 }, { y: -0.16, rx: 0.038, rz: 0.036 }, { y: -0.28, rx: 0.03, rz: 0.03 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    for (let i = 0; i < 3; i++) loft(fore, `zr-fore-wrap-${i}`, [{ y: -0.09 - i * 0.052, rx: 0.04, rz: 0.039 }, { y: -0.07 - i * 0.052, rx: 0.05, rz: 0.048 }, { y: -0.04 - i * 0.052, rx: 0.045, rz: 0.043 }], i % 2 === 0 ? m.zombieCloth : m.zombieClothDark, 0, 0, 0, 0, 0, 0, 12);
    addZombieHand(fore, `zr-hand-${side}`, side, -0.28, { palm: 0.055, skin: m.zombieSkin, claw: m.zombieBone, fingerR: 0.018, fingerLen: 0.08 });
  }
  // Head: thin, wild hair, glowing red eyes, roaring maw.
  c.head.position.set(0, ty(1.54), -0.03);
  buildZombieHead(c, { radius: 0.22, skin: m.zombieSkin, skinDark: m.zombieSkinDark, eye: m.zombieEyeRed, eyeR: 0.125, hair: 'wild', hairMat: m.botHair, hairDark: m.zombieBootDark, eyeGlow2: m.zombieEyeRed });
}

// ---------------------------------------------------------------------------
// SPITTER
// ---------------------------------------------------------------------------
function buildSpitter(c: ZombieBuildCtx, m: ReturnType<typeof getRealisticMaterials>, ty: (y: number) => number): void {
  const thighLen = 0.4;
  const floor = -(c.hipY - thighLen);
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? c.legL : c.legR;
    const shin = side < 0 ? c.shinL : c.shinR;
    leg.position.set(side * 0.16, c.hipY, 0.01);
    loft(leg, 'zs-thigh', [{ y: 0.06, rx: 0.1, rz: 0.105 }, { y: -0.03, rx: 0.112, rz: 0.116 }, { y: -0.18, rx: 0.1, rz: 0.104 }, { y: -0.32, rx: 0.084, rz: 0.088 }, { y: -thighLen - 0.02, rx: 0.074, rz: 0.078 }], m.zombiePants, 0, 0, 0, 0, 0, 0, 16);
    sculpt(leg, 'zs-knee-skin', 0.075, 2, [1.05, 1, 0.55], undefined, m.zombieSkinDark, side * 0.012, -thighLen + 0.02, -0.085);
    plate(leg, 'zs-thigh-tatter', 0.14, 0.14, 0.028, 0.018, m.zombiePantsDark, 0, -0.26, -0.082, 0.08, 0, side * 0.12, 6, 5);
    shin.position.set(0, -thighLen, 0);
    loft(shin, 'zs-calf', [{ y: 0.05, rx: 0.08, rz: 0.085 }, { y: -0.05, rx: 0.088, rz: 0.094 }, { y: -0.16, rx: 0.082, rz: 0.088 }, { y: -0.28, rx: 0.064, rz: 0.068 }, { y: -floor - 0.05, rx: 0.052, rz: 0.055 }], m.zombiePants, 0, 0, 0, 0, 0, 0, 16);
    loft(shin, 'zs-boot-shaft', [{ y: floor + 0.35, rx: 0.092, rz: 0.096 }, { y: floor + 0.28, rx: 0.1, rz: 0.105 }, { y: floor + 0.14, rx: 0.09, rz: 0.095 }, { y: floor + 0.07, rx: 0.086, rz: 0.092 }], m.zombieBoot, 0, 0, 0.005, 0, 0, 0, 16);
    torus(shin, 0.1, 0.02, m.zombieBootDark, 0, floor + 0.33, 0.005, Math.PI / 2, 0, 0, 6, 16);
    const boot = loftGeometry(`zs-boot-${side}`, [
      { y: 0.02, rx: 0.07, rz: 0.075 }, { y: -0.06, rx: 0.088, rz: 0.095 }, { y: -0.18, rx: 0.095, rz: 0.085 },
      { y: -0.27, rx: 0.08, rz: 0.062 }, { y: -0.3, rx: 0.042, rz: 0.037 },
    ], 16);
    mk(shin, boot, m.zombieBoot, 0, floor + 0.18, -0.04, Math.PI / 2, 0, 0);
    plate(shin, 'zs-sole', 0.19, 0.36, 0.018, 0.034, m.zombieSole, 0, floor + 0.015, -0.09, -Math.PI / 2, 0, 0, 8, 8, 0.78);
    plate(shin, 'zs-toe', 0.17, 0.12, 0.035, 0.022, m.zombieBootDark, 0, floor + 0.07, -0.21, 0.08, 0, 0, 6, 5);
    for (let i = 0; i < 3; i++) pillow(shin, 0.12, 0.015, 0.018, 0.005, m.zombieRope, 0, floor + 0.2 + i * 0.045, -0.14 - i * 0.007);
  }

  // Hunched bloated torso.
  sculpt(c.torso, 'zs-pelvis', 0.22, 3, [1.18, 0.7, 0.9], undefined, m.zombiePants, 0, ty(0.82), 0.01);
  loft(c.torso, 'zs-torso', [
    { y: ty(0.75), rx: 0.2, rz: 0.15 }, { y: ty(0.88), rx: 0.25, rz: 0.18 }, { y: ty(1.03), rx: 0.29, rz: 0.21 },
    { y: ty(1.2), rx: 0.3, rz: 0.21 }, { y: ty(1.34), rx: 0.27, rz: 0.17 }, { y: ty(1.4), rx: 0.2, rz: 0.13 },
  ], m.zombieSkin, 0, 0, 0, 0, 0, 0, 22);
  // Dirty apron front + straps + back knot.
  plate(c.torso, 'zs-apron', 0.43, 0.66, 0.075, 0.025, m.botTanDark, 0, ty(1.03), -0.175, 0.03, 0, 0, 14, 14, 0.8);
  cloth(c.torso, 'zs-apron-hem', 0.46, 0.44, 0.25, 12, 8, 0.035, 2, 0.18, m.botTanDark, 0, ty(0.81), -0.185, 0.04, 0, 0);
  for (const side of [-1, 1] as const) {
    sweep(c.torso, `zs-apron-strap-${side}`, [[side * 0.13, ty(1.3), -0.19], [side * 0.17, ty(1.36), -0.05], [side * 0.12, ty(1.32), 0.15]], [0.024, 0.026, 0.024, 0.02], m.zombieRope, 0, 0, 0, 0, 0, 0, 12, 5);
    // Acid blobs on apron.
  }
  loft(c.torso, 'zs-waist-tie', [{ y: ty(0.9), rx: 0.27, rz: 0.2 }, { y: ty(0.925), rx: 0.285, rz: 0.21 }, { y: ty(0.95), rx: 0.27, rz: 0.2 }], m.zombieRope, 0, 0, 0, 0, 0, 0, 22);
  sculpt(c.torso, 'zs-tie-knot', 0.05, 2, [1.1, 0.9, 0.8], undefined, m.zombieRope, 0, ty(0.93), 0.22);
  sweep(c.torso, 'zs-tie-tail-1', [[0.02, ty(0.93), 0.22], [0.06, ty(0.83), 0.235], [0.04, ty(0.75), 0.225]], [0.022, 0.018, 0.014, 0.009], m.zombieRope, 0, 0, 0, 0, 0, 0, 10, 5);
  sweep(c.torso, 'zs-tie-tail-2', [[-0.03, ty(0.92), 0.22], [-0.07, ty(0.82), 0.235], [-0.05, ty(0.76), 0.22]], [0.022, 0.018, 0.014, 0.009], m.zombieRope, 0, 0, 0, 0, 0, 0, 10, 5);
  addPustules(c.torso, [
    { x: -0.1, y: ty(1.06), z: -0.25, r: 0.048 }, { x: 0.13, y: ty(0.94), z: -0.255, r: 0.056 },
    { x: 0.0, y: ty(0.78), z: -0.235, r: 0.04 }, { x: -0.19, y: ty(0.8), z: -0.21, r: 0.034 },
    { x: -0.32, y: ty(1.34), z: -0.02, r: 0.05 }, { x: 0.34, y: ty(1.32), z: -0.03, r: 0.048 },
    { x: 0.0, y: ty(1.09), z: 0.22, r: 0.06 }, { x: -0.12, y: ty(1.21), z: 0.21, r: 0.05 },
  ], 'zs-pust');
  // Acid drips on apron.
  for (const [dx, dy, len] of [[-0.1, 1.02, 0.14], [0.13, 0.9, 0.2], [-0.02, 0.78, 0.12]] as const) {
    sweep(c.torso, `zs-drip-${dx}`, [[dx, ty(dy), -0.26], [dx + 0.01, ty(dy - 0.06), -0.265], [dx, ty(dy - len), -0.25]], [0.02, 0.016, 0.011, 0.004], m.zombieGlow, 0, 0, 0, 0, 0, 0, 8, 5, { castShadow: false });
  }
  // Acid sac as separate animated group. Pivot matches old rig (torso local y ty(1.19), z -0.255).
  const sac = new THREE.Group();
  sac.position.set(0, ty(1.19), -0.255);
  c.torso.add(sac);
  c.setSac(sac);
  // Layered swollen membrane.
  sculpt(sac, 'zs-sac-main', 0.19, 3, [1.0, 1.02, 0.82], undefined, m.zombieSac, 0, 0.04, 0, 0, 0, 0, { castShadow: false });
  sculpt(sac, 'zs-sac-l', 0.135, 2, [1.0, 0.95, 0.85], undefined, m.zombieSac, -0.165, 0.06, 0.01, 0, 0, 0, { castShadow: false });
  sculpt(sac, 'zs-sac-r', 0.14, 2, [1.0, 0.95, 0.85], undefined, m.zombieSac, 0.17, 0.07, 0.0, 0, 0, 0, { castShadow: false });
  sculpt(sac, 'zs-sac-top', 0.11, 2, [1.0, 1.1, 0.85], undefined, m.zombieSac, 0, 0.25, 0.01, 0, 0, 0, { castShadow: false });
  sculpt(sac, 'zs-sac-low', 0.13, 2, [1.05, 0.85, 0.85], undefined, m.zombieGlow, 0, -0.11, 0.0, 0, 0, 0, { castShadow: false });
  // Bright cores.
  for (const [x, y, r] of [[-0.03, 0.08, 0.055], [0.11, 0.0, 0.04], [-0.15, 0.02, 0.038]] as const) {
    sculpt(sac, `zs-sac-core-${x}`, r, 2, [1, 1.15, 0.5], undefined, m.zombieGlow, x, y, -0.13, 0, 0, 0, { castShadow: false });
  }
  // Veins and membrane dark patches.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    sweep(sac, `zs-sac-vein-${i}`, [
      [Math.cos(a) * 0.23, 0.05 + Math.sin(a) * 0.16, -0.02],
      [Math.cos(a + 0.4) * 0.16, 0.03 + Math.sin(a + 0.4) * 0.11, -0.13],
      [Math.cos(a + 0.8) * 0.07, 0.02 + Math.sin(a + 0.8) * 0.06, -0.165],
    ], [0.02, 0.018, 0.014, 0.009], m.zombieMeat, 0, 0, 0, 0, 0, 0, 10, 5, { castShadow: false });
  }
  // Drips.
  for (const [x, y, len] of [[-0.13, -0.15, 0.17], [0.06, -0.19, 0.25], [0.17, -0.12, 0.14], [-0.02, -0.22, 0.2]] as const) {
    sweep(sac, `zs-sac-drop-${x}`, [[x, y, 0.0], [x + 0.01, y - len * 0.5, -0.02], [x, y - len, -0.01]], [0.04, 0.03, 0.018, 0.004], m.zombieGlow, 0, 0, 0, 0, 0, 0, 8, 5, { castShadow: false });
    sculpt(sac, `zs-sac-drop-tip-${x}`, 0.022, 1, [1, 1.2, 1], undefined, m.zombieGlowHot, x, y - len - 0.02, -0.01, 0, 0, 0, { castShadow: false });
  }

  // Long arms with acid claws.
  c.armL.position.set(-0.335, ty(1.31), 0);
  c.armR.position.set(0.335, ty(1.31), 0);
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? c.armL : c.armR;
    const fore = side < 0 ? c.foreL : c.foreR;
    loft(arm, 'zs-uarm', [{ y: 0.07, rx: 0.076, rz: 0.074 }, { y: -0.02, rx: 0.088, rz: 0.084 }, { y: -0.14, rx: 0.074, rz: 0.071 }, { y: -0.26, rx: 0.058, rz: 0.056 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    // Pustule shoulder growth.
    sculpt(arm, `zs-shoulder-pust-${side}`, 0.052, 2, [1.1, 0.95, 0.9], undefined, m.zombieGlow, side * 0.02, 0.03, -0.03, 0, 0, 0, { castShadow: false });
    fore.position.set(0, -0.25, 0);
    loft(fore, 'zs-fore', [{ y: 0.05, rx: 0.062, rz: 0.06 }, { y: -0.02, rx: 0.064, rz: 0.062 }, { y: -0.14, rx: 0.054, rz: 0.052 }, { y: -0.25, rx: 0.04, rz: 0.038 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 14);
    // Hanging skin flap.
    plate(fore, `zs-flap-${side}`, 0.09, 0.22, 0.02, 0.014, m.zombieSkinDark, side * 0.045, -0.15, 0.02, 0, side * Math.PI / 2, side * 0.1, 6, 8);
    addZombieHand(fore, `zs-hand-${side}`, side, -0.25, { palm: 0.075, skin: m.zombieSkin, claw: m.zombieBone, fingerR: 0.023, fingerLen: 0.085, acid: m.zombieGlow });
  }
  // Head: bald, acid eyes, drooling maw. Preserve acidOrigin.
  c.head.position.set(0, ty(1.64), -0.035);
  buildZombieHead(c, { radius: 0.24, skin: m.zombieSkin, skinDark: m.zombieSkinDark, eye: m.zombieGlow, eyeR: 0.11, hair: 'bald', hairMat: m.botHair, hairDark: m.zombieBootDark, spitter: true, acid: m.zombieGlow });
  const acid = new THREE.Object3D();
  acid.position.set(0, -0.13, -0.34);
  c.head.add(acid);
  c.setAcid(acid);
  void m;
}

// ---------------------------------------------------------------------------
// BRUTE
// ---------------------------------------------------------------------------
function addChainLinks(parent: THREE.Object3D, key: string, pts: ReadonlyArray<readonly [number, number, number]>, linkR: number, tube: number, count: number): void {
  const m = getRealisticMaterials();
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    const e = new THREE.Euler().setFromQuaternion(q);
    const mesh = mk(parent, torusGeo(linkR, tube, 5, 10), m.armorDark, p.x, p.y, p.z, e.x + (i % 2) * Math.PI / 2, e.y, e.z);
    mesh.scale.set(1, 1.25, 1);
  }
  void key;
}

function buildBrute(c: ZombieBuildCtx, m: ReturnType<typeof getRealisticMaterials>, ty: (y: number) => number): void {
  const thighLen = 0.54;
  const floor = -(c.hipY - thighLen);
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? c.legL : c.legR;
    const shin = side < 0 ? c.shinL : c.shinR;
    leg.position.set(side * 0.3, c.hipY, 0.02);
    loft(leg, 'zb-thigh', [{ y: 0.12, rx: 0.18, rz: 0.185 }, { y: 0.0, rx: 0.205, rz: 0.21 }, { y: -0.2, rx: 0.185, rz: 0.19 }, { y: -0.4, rx: 0.155, rz: 0.16 }, { y: -thighLen - 0.02, rx: 0.13, rz: 0.135 }], m.zombiePants, 0, 0, 0, 0, 0, 0, 20);
    sculpt(leg, 'zb-knee-skin', 0.115, 2, [1.1, 1, 0.55], undefined, m.zombieSkinDark, side * 0.02, -thighLen + 0.02, -0.13);
    plate(leg, 'zb-thigh-rag', 0.2, 0.16, 0.05, 0.024, m.zombiePantsDark, 0, -0.36, -0.14, 0.08, 0, side * 0.12, 8, 6);
    shin.position.set(0, -thighLen, 0);
    loft(shin, 'zb-calf', [{ y: 0.08, rx: 0.15, rz: 0.16 }, { y: -0.06, rx: 0.165, rz: 0.18 }, { y: -0.2, rx: 0.155, rz: 0.17 }, { y: -0.36, rx: 0.13, rz: 0.14 }, { y: -floor - 0.05, rx: 0.105, rz: 0.112 }], m.zombiePants, 0, 0, 0, 0, 0, 0, 20);
    // Heavy boot shaft, foot, sole, steel toe.
    loft(shin, 'zb-boot-shaft', [{ y: floor + 0.52, rx: 0.17, rz: 0.175 }, { y: floor + 0.4, rx: 0.19, rz: 0.195 }, { y: floor + 0.2, rx: 0.175, rz: 0.185 }, { y: floor + 0.08, rx: 0.18, rz: 0.19 }], m.zombieBoot, 0, 0, 0.015, 0, 0, 0, 20);
    torus(shin, 0.188, 0.03, m.zombieBootDark, 0, floor + 0.48, 0.015, Math.PI / 2, 0, 0, 7, 20);
    const boot = loftGeometry(`zb-boot-${side}`, [
      { y: 0.02, rx: 0.15, rz: 0.16 }, { y: -0.1, rx: 0.18, rz: 0.19 }, { y: -0.3, rx: 0.19, rz: 0.17 },
      { y: -0.44, rx: 0.16, rz: 0.13 }, { y: -0.48, rx: 0.08, rz: 0.07 },
    ], 20);
    mk(shin, boot, m.zombieBoot, 0, floor + 0.31, -0.08, Math.PI / 2, 0, 0);
    plate(shin, 'zb-sole', 0.36, 0.58, 0.025, 0.046, m.zombieSole, 0, floor + 0.03, -0.13, -Math.PI / 2, 0, 0, 10, 10, 0.78);
    sculpt(shin, 'zb-toe-steel', 0.125, 3, [1.3, 0.72, 0.72], undefined, m.armorSteel, 0, floor + 0.11, -0.35);
    for (let i = 0; i < 2; i++) {
      plate(shin, `zb-boot-strap-${i}`, 0.32, 0.045, 0.02, 0.018, m.zombieBootDark, 0, floor + 0.2 + i * 0.1, -0.26 - i * 0.03, 0.1, 0, 0, 8, 4);
      pillow(shin, 0.07, 0.075, 0.05, 0.016, m.armorSteel, 0.07, floor + 0.2 + i * 0.1, -0.29 - i * 0.03);
    }
  }

  // Massive torso sculpted from organic muscle masses.
  sculpt(c.torso, 'zb-pelvis', 0.42, 3, [1.12, 0.78, 0.88], undefined, m.zombiePants, 0, ty(1.13), 0.02);
  sculpt(c.torso, 'zb-belly', 0.45, 3, [1.08, 0.82, 0.85], undefined, m.zombieSkin, 0, ty(1.4), 0.0);
  sculpt(c.torso, 'zb-chest', 0.48, 3, [1.12, 0.9, 0.82], undefined, m.zombieSkin, 0, ty(1.76), 0.0);
  for (const side of [-1, 1] as const) {
    sculpt(c.torso, `zb-lat-${side}`, 0.27, 3, [1.0, 1.25, 1.0], undefined, m.zombieSkin, side * 0.4, ty(1.75), 0.18);
    sculpt(c.torso, `zb-pec-${side}`, 0.25, 3, [1.05, 0.8, 0.72], undefined, m.zombieSkin, side * 0.21, ty(1.92), -0.24);
    sculpt(c.torso, `zb-shoulder-${side}`, 0.3, 3, [1.0, 0.96, 1.0], undefined, m.zombieSkin, side * 0.61, ty(2.05), 0.0);
    sculpt(c.torso, `zb-trap-${side}`, 0.27, 3, [1.0, 0.85, 1.05], undefined, m.zombieSkin, side * 0.29, ty(2.3), 0.06);
    // Veins / muscle separation.
    sweep(c.torso, `zb-vein-${side}`, [[side * 0.08, ty(1.35), -0.31], [side * 0.22, ty(1.65), -0.33], [side * 0.14, ty(1.95), -0.34], [side * 0.3, ty(2.15), -0.22]], [0.022, 0.025, 0.02, 0.014], m.zombieMeat, 0, 0, 0, 0, 0, 0, 12, 5, { castShadow: false });
  }
  // Neck + upper back hump.
  loft(c.torso, 'zb-neck', [{ y: ty(2.24), rx: 0.21, rz: 0.21 }, { y: ty(2.36), rx: 0.19, rz: 0.19 }, { y: ty(2.46), rx: 0.17, rz: 0.17 }], m.zombieSkinDark, 0, 0, 0.01, 0, 0, 0, 18);
  sculpt(c.torso, 'zb-hump', 0.34, 3, [1.12, 0.72, 0.92], undefined, m.zombieSkin, 0, ty(2.5), 0.21);
  sculpt(c.torso, 'zb-hump-dark', 0.27, 3, [1.05, 0.8, 0.88], undefined, m.zombieSkinDark, 0, ty(2.36), 0.2);
  // Scars / stitches.
  for (const [x, y, z] of [[-0.33, 2.1, -0.28], [0.3, 2.22, -0.27], [0.42, 1.88, -0.28]] as const) {
    sweep(c.torso, `zb-scar-${x}`, [[x - 0.08, ty(y), z], [x + 0.08, ty(y + 0.04), z]], [0.016, 0.016, 0.01], m.zombieMeat, 0, 0, 0, 0, 0, 0, 8, 5, { castShadow: false });
    for (let i = 0; i < 3; i++) sweep(c.torso, `zb-stitch-${x}-${i}`, [[x - 0.05 + i * 0.05, ty(y - 0.02), z - 0.005], [x - 0.045 + i * 0.05, ty(y + 0.055), z - 0.005]], [0.008, 0.007, 0.006], m.zombieBone, 0, 0, 0, 0, 0, 0, 6, 4, { castShadow: false });
  }
  // Bloodied apron cloth front + ragged hem.
  cloth(c.torso, 'zb-apron', 0.7, 0.82, 1.1, 16, 16, 0.055, 3, 0.12, m.zombieClothDark, 0, ty(2.02), -0.385, 0.05, 0, 0);
  // Blood stains on apron.
  for (const [x, y, r] of [[-0.2, 1.62, 0.17], [0.16, 1.34, 0.14], [0.02, 1.85, 0.1]] as const) {
    sculpt(c.torso, `zb-blood-${x}`, r, 2, [1.0, 1.25, 0.16], undefined, m.zombieMeat, x, ty(y), -0.43, 0.05, 0, 0, { castShadow: false });
  }
  // Apron straps over shoulders, buckles.
  for (const side of [-1, 1] as const) {
    sweep(c.torso, `zb-apron-strap-${side}`, [[side * 0.22, ty(2.02), -0.39], [side * 0.3, ty(2.19), -0.12], [side * 0.29, ty(2.08), 0.27]], [0.036, 0.04, 0.036, 0.03], m.zombieBoot, 0, 0, 0, 0, 0, 0, 14, 6);
    pillow(c.torso, 0.085, 0.08, 0.04, 0.015, m.armorSteel, side * 0.22, ty(2.01), -0.43);
  }
  // Chest bar + hook on chain.
  sweep(c.torso, 'zb-chest-bar', [[-0.24, ty(1.98), -0.415], [0.24, ty(1.98), -0.415]], [0.03, 0.034, 0.03], m.zombieBootDark, 0, 0, 0, 0, 0, 0, 10, 6);
  addChainLinks(c.torso, 'zb-hook-chain', [[0.09, ty(1.97), -0.44], [0.09, ty(1.88), -0.46], [0.1, ty(1.8), -0.45]], 0.035, 0.011, 3);
  sweep(c.torso, 'zb-hook', [[0.1, ty(1.8), -0.45], [0.1, ty(1.72), -0.46], [0.16, ty(1.68), -0.46], [0.16, ty(1.74), -0.45]], [0.022, 0.02, 0.018, 0.015, 0.008], m.armorSteel, 0, 0, 0, 0, 0, 0, 12, 6);
  // Rope belt.
  loft(c.torso, 'zb-belt', [{ y: ty(1.29), rx: 0.46, rz: 0.36 }, { y: ty(1.33), rx: 0.48, rz: 0.37 }, { y: ty(1.36), rx: 0.46, rz: 0.355 }], m.zombieRope, 0, 0, 0, 0, 0, 0, 26);
  sculpt(c.torso, 'zb-belt-knot', 0.06, 2, [1.1, 0.95, 0.85], undefined, m.zombieRope, 0, ty(1.32), -0.39);
  // Chains: waist, diagonal chest, back X.
  addChainLinks(c.torso, 'zb-chain-waist', [[0.44, ty(1.33), -0.14], [0.29, ty(1.29), -0.36], [0.0, ty(1.27), -0.4], [-0.29, ty(1.29), -0.37], [-0.44, ty(1.33), -0.15]], 0.045, 0.014, 9);
  addChainLinks(c.torso, 'zb-chain-diag', [[0.42, ty(2.14), -0.34], [0.3, ty(2.02), -0.43], [0.1, ty(1.84), -0.45], [-0.14, ty(1.65), -0.44], [-0.36, ty(1.46), -0.41], [-0.45, ty(1.38), -0.34]], 0.05, 0.016, 12);
  addChainLinks(c.torso, 'zb-chain-back-x1', [[0.4, ty(2.16), 0.32], [0.18, ty(1.96), 0.42], [-0.02, ty(1.76), 0.44], [-0.24, ty(1.55), 0.4], [-0.44, ty(1.38), 0.32]], 0.048, 0.015, 10);
  addChainLinks(c.torso, 'zb-chain-back-x2', [[-0.4, ty(2.16), 0.32], [-0.18, ty(1.96), 0.42], [0.02, ty(1.76), 0.44], [0.24, ty(1.55), 0.4], [0.44, ty(1.38), 0.32]], 0.048, 0.015, 10);
  // Pustules.
  addPustules(c.torso, [
    { x: 0.36, y: ty(2.18), z: 0.28, r: 0.075 }, { x: -0.35, y: ty(2.19), z: 0.27, r: 0.07 },
    { x: 0.0, y: ty(2.66), z: 0.39, r: 0.07 }, { x: 0.22, y: ty(2.42), z: 0.39, r: 0.06 },
    { x: -0.2, y: ty(2.45), z: 0.38, r: 0.055 }, { x: 0.26, y: ty(1.94), z: 0.39, r: 0.05 },
    { x: -0.3, y: ty(1.9), z: 0.37, r: 0.045 }, { x: 0.5, y: ty(2.18), z: 0.08, r: 0.05 },
    { x: -0.5, y: ty(2.15), z: 0.1, r: 0.048 },
  ], 'zb-pust');
  // Arms.
  c.armL.position.set(-0.64, ty(2.05), 0);
  c.armR.position.set(0.64, ty(2.05), 0);
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? c.armL : c.armR;
    const fore = side < 0 ? c.foreL : c.foreR;
    sculpt(arm, `zb-shoulder-${side}`, 0.25, 3, [1, 0.98, 1], undefined, m.zombieSkin, 0, 0.02, 0);
    loft(arm, 'zb-uarm', [{ y: 0.08, rx: 0.16, rz: 0.16 }, { y: -0.08, rx: 0.2, rz: 0.2 }, { y: -0.24, rx: 0.185, rz: 0.18 }, { y: -0.42, rx: 0.155, rz: 0.15 }, { y: -0.46, rx: 0.14, rz: 0.135 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 20);
    sculpt(arm, 'zb-bicep', 0.18, 2, [0.9, 1.25, 0.85], undefined, m.zombieSkin, side * 0.02, -0.2, -0.06);
    fore.position.set(0, -0.44, 0);
    loft(fore, 'zb-fore', [{ y: 0.06, rx: 0.145, rz: 0.14 }, { y: -0.04, rx: 0.165, rz: 0.16 }, { y: -0.22, rx: 0.155, rz: 0.15 }, { y: -0.38, rx: 0.135, rz: 0.13 }, { y: -0.42, rx: 0.12, rz: 0.115 }], m.zombieSkin, 0, 0, 0, 0, 0, 0, 20);
    sculpt(fore, 'zb-forearm-muscle', 0.165, 2, [0.95, 1.15, 0.95], undefined, m.zombieSkin, 0, -0.16, -0.03);
    // Spiked leather/metal bracer.
    loft(fore, 'zb-bracer', [{ y: -0.35, rx: 0.175, rz: 0.17 }, { y: -0.31, rx: 0.205, rz: 0.2 }, { y: -0.2, rx: 0.205, rz: 0.2 }, { y: -0.16, rx: 0.17, rz: 0.165 }], m.zombieBoot, 0, 0, 0, 0, 0, 0, 18);
    loft(fore, 'zb-bracer-band-1', [{ y: -0.27, rx: 0.19, rz: 0.185 }, { y: -0.25, rx: 0.21, rz: 0.205 }, { y: -0.22, rx: 0.21, rz: 0.205 }, { y: -0.2, rx: 0.19, rz: 0.185 }], m.armorSteel, 0, 0, 0, 0, 0, 0, 18);
    loft(fore, 'zb-bracer-band-2', [{ y: -0.15, rx: 0.185, rz: 0.18 }, { y: -0.13, rx: 0.2, rz: 0.195 }, { y: -0.1, rx: 0.2, rz: 0.195 }, { y: -0.08, rx: 0.185, rz: 0.18 }], m.armorSteel, 0, 0, 0, 0, 0, 0, 18);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      sweep(fore, `zb-spike-${side}-${i}`, [[Math.sin(a) * 0.18, -0.24, Math.cos(a) * 0.17], [Math.sin(a) * 0.27, -0.24, Math.cos(a) * 0.25]], [0.04, 0.025, 0.003], m.armorSteel, 0, 0, 0, 0, 0, 0, 8, 5);
    }
    // Massive fist / fingers.
    sculpt(fore, `zb-palm-${side}`, 0.2, 3, [1.08, 0.95, 1.0], undefined, m.zombieSkin, 0, -0.53, 0);
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.09;
      const baseY = -0.63;
      sweep(fore, `zb-finger-${side}-${i}`, [[fx, baseY, -0.03], [fx, baseY - 0.1, -0.12], [fx * 0.95, baseY - 0.19, -0.16]], [0.062, 0.06, 0.052, 0.038], m.zombieSkin, 0, 0, 0, 0, 0, 0, 10, 6);
      sculpt(fore, `zb-knuckle-${side}-${i}`, 0.058, 2, [1, 0.9, 1], undefined, m.zombieSkinDark, fx, baseY - 0.14, -0.17, 0, 0, 0, { castShadow: false });
    }
    sweep(fore, `zb-thumb-${side}`, [[-side * 0.17, -0.5, -0.06], [-side * 0.26, -0.58, -0.17], [-side * 0.18, -0.68, -0.24]], [0.065, 0.062, 0.05, 0.035], m.zombieSkin, 0, 0, 0, 0, 0, 0, 10, 6);
    // Left arm chain wrap.
    if (side < 0) {
      addChainLinks(arm, 'zb-arm-chain', [[-0.2, -0.12, 0.08], [-0.23, -0.24, 0.0], [-0.2, -0.36, -0.08], [-0.12, -0.44, -0.08]], 0.045, 0.014, 5);
      addChainLinks(fore, 'zb-fore-chain', [[-0.17, -0.06, 0.08], [-0.21, -0.15, 0.0], [-0.18, -0.24, -0.08]], 0.04, 0.013, 3);
    }
  }
  // Cleaver on right hip + chain + hook at left hip. Keep socket marker at old position.
  const socket = new THREE.Object3D();
  socket.position.set(0.53, ty(1.33), -0.2);
  c.torso.add(socket);
  c.setCleaver(socket);
  addChainLinks(c.torso, 'zb-cleaver-chain', [[0.42, ty(1.33), -0.22], [0.49, ty(1.24), -0.23], [0.53, ty(1.2), -0.22]], 0.035, 0.012, 3);
  // Cleaver visual: broad blade extruded from silhouette.
  const cleaver = extrudeGeometry('zb-cleaver-blade', (s) => {
    s.moveTo(-0.02, 0.02);
    s.lineTo(0.34, 0.06);
    s.lineTo(0.4, -0.06);
    s.lineTo(0.37, -0.24);
    s.lineTo(0.12, -0.26);
    s.lineTo(0.04, -0.16);
    s.lineTo(-0.06, -0.14);
    const hole = new THREE.Path();
    hole.moveTo(0.3, -0.04);
    hole.lineTo(0.32, -0.09);
    hole.lineTo(0.27, -0.09);
    hole.lineTo(0.25, -0.04);
    s.holes.push(hole);
  }, 0.03, 0.008);
  mk(c.torso, cleaver, m.armorSteel, 0.53, ty(1.19), -0.205, 0.9, 0, 0.16);
  loft(c.torso, 'zb-cleaver-handle', [{ y: -0.1, rx: 0.026, rz: 0.026 }, { y: 0.04, rx: 0.032, rz: 0.032 }, { y: 0.1, rx: 0.03, rz: 0.03 }], m.zombieBoot, 0.45, ty(1.27), -0.18, 0, 0, -0.5, 10);
  plate(c.torso, 'zb-cleaver-strap', 0.3, 0.07, 0.03, 0.018, m.zombieBootDark, 0.45, ty(1.35), -0.2, 0, 0, 0.5, 8, 4);
  // Left hip hook.
  sweep(c.torso, 'zb-hip-hook', [[-0.53, ty(1.19), -0.15], [-0.56, ty(1.1), -0.15], [-0.62, ty(1.06), -0.14], [-0.62, ty(1.13), -0.13]], [0.026, 0.024, 0.02, 0.016, 0.006], m.armorSteel, 0, 0, 0, 0, 0, 0, 12, 6);
  // Head: small scarred skull, heavy brow, crimson eyes, fanged maw.
  c.head.position.set(0, ty(2.52), -0.07);
  buildZombieHead(c, { radius: 0.33, skin: m.zombieSkin, skinDark: m.zombieSkinDark, eye: m.zombieEyeRed, eyeR: 0.095, hair: 'brute', hairMat: m.botHair, hairDark: m.zombieBootDark, brute: true, eyeGlow2: m.zombieEyeRed });
}
