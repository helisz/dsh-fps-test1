import * as THREE from 'three';
import type { RigBuilder } from '../zombieCharacterKit';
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
} from '../realisticKit';

type PartMap = Record<string, THREE.Group>;
type MeshOpts = Parameters<RigBuilder['mesh']>[9];
type Rgb3 = [number, number, number];

function addMesh(
  b: RigBuilder,
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
): THREE.Mesh {
  return b.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
}

function addLoft(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  rings: ReadonlyArray<LoftRing>,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  seg = 20,
  opts: MeshOpts = {},
): THREE.Mesh {
  return addMesh(b, parent, loftGeometry(key, rings, seg), mat, x, y, z, rx, ry, rz, opts);
}

function addPlate(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  width: number,
  height: number,
  bulge: number,
  thickness: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
  uSeg = 12,
  vSeg = 10,
  taper = 0.82,
): THREE.Mesh {
  return addMesh(
    b,
    parent,
    curvedPlateGeometry(key, width, height, bulge, thickness, uSeg, vSeg, taper),
    mat,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    opts,
  );
}

function addSweep(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  points: ReadonlyArray<readonly [number, number, number]>,
  radii: ReadonlyArray<number> | ((t: number) => number),
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  tubular = 20,
  radial = 8,
  opts: MeshOpts = {},
): THREE.Mesh {
  return addMesh(b, parent, sweepGeometry(key, points, radii, tubular, radial), mat, x, y, z, rx, ry, rz, opts);
}

function addSculpt(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  radius: number,
  detail: number,
  scale: Rgb3,
  deform: ((x: number, y: number, z: number) => Rgb3) | undefined,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
): THREE.Mesh {
  return addMesh(b, parent, sculptSphereGeometry(key, radius, detail, scale, deform), mat, x, y, z, rx, ry, rz, opts);
}

function addPillow(
  b: RigBuilder,
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  r: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
): THREE.Mesh {
  return addMesh(b, parent, pillowGeometry(w, h, d, r), mat, x, y, z, rx, ry, rz, opts);
}

function latheRings(profile: ReadonlyArray<readonly [number, number, number?]>, steps = 1): LoftRing[] {
  const rings: LoftRing[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const y = a[0] + (b[0] - a[0]) * t;
      const r = a[1] + (b[1] - a[1]) * t;
      const cx = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
      rings.push({ y, rx: r, rz: r, x: cx });
    }
  }
  const last = profile[profile.length - 1];
  rings.push({ y: last[0], rx: last[1], rz: last[1], x: last[2] ?? 0 });
  return rings;
}

function addLathe(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  profile: ReadonlyArray<readonly [number, number, number?]>,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  seg = 20,
  opts: MeshOpts = {},
): THREE.Mesh {
  return addLoft(b, parent, `lathe:${key}`, latheRings(profile), mat, x, y, z, rx, ry, rz, seg, opts);
}

function addDecal(
  b: RigBuilder,
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const mesh = b.plane(parent, w, h, mat, x, y, z, rx, ry, rz);
  mesh.castShadow = false;
  mesh.renderOrder = 3;
}

function hexBolt(
  b: RigBuilder,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  axis: 'x' | 'y' | 'z',
  mat: THREE.Material,
  r = 0.012,
  len = 0.014,
): void {
  const rx = axis === 'z' ? Math.PI / 2 : 0;
  const rz = axis === 'x' ? Math.PI / 2 : 0;
  b.cyl(parent, r, r, len, mat, x, y, z, rx, 0, rz, { shadow: false }, 6);
}

function clothMatFor(kind: 'dreg' | 'vandal' | 'captain'): {
  suit: THREE.Material;
  suit2: THREE.Material;
  cape: THREE.Material;
  armor: THREE.Material;
  armor2: THREE.Material;
  trim: THREE.Material;
} {
  const m = getRealisticMaterials();
  if (kind === 'dreg') {
    return {
      suit: m.clothOlive,
      suit2: m.clothDark,
      cape: m.clothRagged,
      armor: m.armorDark,
      armor2: m.armorSteel,
      trim: m.leatherBrown,
    };
  }
  if (kind === 'captain') {
    return {
      suit: m.clothDark,
      suit2: m.polymerBlack,
      cape: m.clothCape,
      armor: m.armorDark,
      armor2: m.armorSteel,
      trim: m.sepiksPurple,
    };
  }
  return {
    suit: m.clothDark,
    suit2: m.clothOlive,
    cape: m.clothCape,
    armor: m.armorSteel,
    armor2: m.armorDark,
    trim: m.leatherBrown,
  };
}

// ---------------------------------------------------------------------------
// Humanoid builder (Dreg / Vandal / Captain)
// ---------------------------------------------------------------------------

interface HumanoidCfg {
  kind: 'dreg' | 'vandal' | 'captain';
  bulk: number;
  torsoY: number;
  shoulderW: number;
  shoulderY: number;
  upperArm: number;
  foreLen: number;
  fourArms: boolean;
  lowW: number;
  lowY: number;
  upper2: number;
  fore2: number;
  hipY: number;
  hipW: number;
  thigh: number;
  headY: number;
  headR: number;
  smallArm: number;
}

const PROFILES: Record<'dreg' | 'vandal' | 'captain', HumanoidCfg> = {
  dreg: {
    kind: 'dreg',
    bulk: 0.74,
    torsoY: 0.98,
    shoulderW: 0.255,
    shoulderY: 0.44,
    upperArm: 0.28,
    foreLen: 0.27,
    fourArms: false,
    lowW: 0,
    lowY: 0,
    upper2: 0.24,
    fore2: 0.23,
    hipY: 0.78,
    hipW: 0.12,
    thigh: 0.385,
    headY: 0.58,
    headR: 0.175,
    smallArm: 0.88,
  },
  vandal: {
    kind: 'vandal',
    bulk: 1,
    torsoY: 1.05,
    shoulderW: 0.34,
    shoulderY: 0.55,
    upperArm: 0.34,
    foreLen: 0.31,
    fourArms: true,
    lowW: 0.31,
    lowY: 0.34,
    upper2: 0.24,
    fore2: 0.23,
    hipY: 0.98,
    hipW: 0.15,
    thigh: 0.44,
    headY: 0.72,
    headR: 0.21,
    smallArm: 1,
  },
  captain: {
    kind: 'captain',
    bulk: 1.32,
    torsoY: 1.24,
    shoulderW: 0.46,
    shoulderY: 0.64,
    upperArm: 0.4,
    foreLen: 0.34,
    fourArms: true,
    lowW: 0.4,
    lowY: 0.42,
    upper2: 0.27,
    fore2: 0.25,
    hipY: 1.04,
    hipW: 0.18,
    thigh: 0.48,
    headY: 0.78,
    headR: 0.22,
    smallArm: 1.18,
  },
};

function buildArm(
  b: RigBuilder,
  cfg: HumanoidCfg,
  palette: ReturnType<typeof clothMatFor>,
  arm: THREE.Object3D,
  fore: THREE.Object3D,
  side: -1 | 1,
  upperLen: number,
  lowerLen: number,
  scale: number,
  grip: 'grip' | 'open' | 'pistol' | 'claw',
): void {
  const m = getRealisticMaterials();
  const R = cfg.headR;
  const armR = 0.076 * scale;
  // Continuous lofted upper arm with organic bulge.
  addLoft(
    b,
    arm,
    `uarm-${cfg.kind}-${scale}`,
    [
      { y: 0.07, rx: armR * 0.82, rz: armR * 0.78, power: 2 },
      { y: 0.0, rx: armR, rz: armR * 0.94, power: 2 },
      { y: -upperLen * 0.35, rx: armR * 0.98, rz: armR * 0.95, power: 2 },
      { y: -upperLen * 0.72, rx: armR * 0.82, rz: armR * 0.8, power: 2 },
      { y: -upperLen - 0.04, rx: armR * 0.68, rz: armR * 0.66, power: 2 },
    ],
    palette.suit,
    0,
    0,
    0,
    0,
    0,
    0,
    16,
  );
  // Layered upper arm armor + leather band.
  addPlate(b, arm, `sleeve-armor-${cfg.kind}`, 0.15 * scale, upperLen * 0.62, 0.04 * scale, 0.022, palette.armor, side * 0.065 * scale, -upperLen * 0.38, 0, 0, side * (Math.PI / 2), 0, {}, 8, 8);
  addLoft(
    b,
    arm,
    `uarm-band-${cfg.kind}-${scale}`,
    latheRings([
      [-upperLen * 0.58, armR * 0.85],
      [-upperLen * 0.62, armR * 1.02],
      [-upperLen * 0.72, armR * 1.02],
      [-upperLen * 0.76, armR * 0.85],
    ]),
    palette.trim,
    0,
    0,
    0,
    0,
    0,
    0,
    14,
  );
  hexBolt(b, arm, side * 0.085 * scale, -upperLen * 0.36, -0.02, 'x', m.gunMetal, 0.01 * scale);

  // Continuous forearm with muscular taper down to wrist.
  addLoft(
    b,
    fore,
    `forearm-${cfg.kind}-${scale}`,
    [
      { y: 0.05, rx: armR * 0.78, rz: armR * 0.75, power: 2 },
      { y: 0.0, rx: armR * 0.72, rz: armR * 0.7, power: 2 },
      { y: -lowerLen * 0.35, rx: armR * 0.86, rz: armR * 0.8, power: 2 },
      { y: -lowerLen * 0.7, rx: armR * 0.72, rz: armR * 0.68, power: 2 },
      { y: -lowerLen - 0.03, rx: armR * 0.55, rz: armR * 0.53, power: 2 },
    ],
    palette.suit2,
    0,
    0,
    0,
    0,
    0,
    0,
    16,
  );
  // Bracer plate and cloth wraps.
  addPlate(b, fore, `bracer-${cfg.kind}`, 0.125 * scale, lowerLen * 0.68, 0.036 * scale, 0.02, palette.armor2, side * 0.042 * scale, -lowerLen * 0.42, 0, 0, side * (Math.PI / 2), 0, {}, 8, 8);
  for (let i = 0; i < 2; i++) {
    addLoft(
      b,
      fore,
      `fore-wrap-${cfg.kind}-${scale}-${i}`,
      latheRings([
        [-lowerLen * (0.22 + i * 0.28) - 0.015, armR * 0.82],
        [-lowerLen * (0.22 + i * 0.28), armR * 0.9],
        [-lowerLen * (0.22 + i * 0.28) + 0.015, armR * 0.82],
      ]),
      palette.trim,
      0,
      0,
      0,
      0,
      0,
      0,
      14,
      { shadow: false },
    );
  }
  addPlate(b, fore, `elbow-${cfg.kind}`, 0.11 * scale, 0.1 * scale, 0.035, 0.022, palette.armor, 0, 0.015, 0.055 * scale, 0.25, 0, 0, {}, 8, 6);
  hexBolt(b, fore, side * 0.06 * scale, -lowerLen * 0.24, -0.02, 'x', m.gunMetal, 0.009 * scale);

  // Hand: organic palm + individual fingers.
  const handY = -lowerLen - 0.055;
  addSculpt(
    b,
    fore,
    `palm-${cfg.kind}-${scale}`,
    0.055 * scale,
    2,
    [0.82, 0.95, 1.05],
    (x, y, z) => [x * (1 - y * 0.25), y, z],
    palette.suit2,
    0,
    handY,
    -0.015 * scale,
  );
  const fingerBaseY = handY - 0.035 * scale;
  if (grip === 'grip' || grip === 'pistol') {
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.025 * scale;
      addSweep(
        b,
        fore,
        `finger-${cfg.kind}-${scale}-${grip}-${side}-${i}`,
        [
          [fx, fingerBaseY, -0.035 * scale],
          [fx, fingerBaseY - 0.035 * scale, -0.075 * scale],
          [fx * 0.9, fingerBaseY - 0.012 * scale, -0.11 * scale],
        ],
        [0.017 * scale, 0.016 * scale, 0.014 * scale, 0.01 * scale],
        palette.suit2,
        0,
        0,
        0,
        0,
        0,
        0,
        10,
        6,
      );
    }
    addSweep(
      b,
      fore,
      `thumb-${cfg.kind}-${scale}-${grip}-${side}`,
      [
        [side * 0.035 * scale, handY - 0.005, -0.04 * scale],
        [side * 0.02 * scale, handY - 0.04 * scale, -0.075 * scale],
        [side * -0.012 * scale, handY - 0.045 * scale, -0.075 * scale],
      ],
      [0.018 * scale, 0.016 * scale, 0.012 * scale, 0.009 * scale],
      palette.suit2,
      0,
      0,
      0,
      0,
      0,
      0,
      10,
      6,
    );
  } else {
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.026 * scale;
      addSweep(
        b,
        fore,
        `finger-open-${cfg.kind}-${scale}-${side}-${i}`,
        [
          [fx, fingerBaseY, -0.02 * scale],
          [fx * 1.15, fingerBaseY - 0.055 * scale, -0.035 * scale],
          [fx * 1.2, fingerBaseY - 0.095 * scale, -0.07 * scale],
        ],
        [0.017 * scale, 0.016 * scale, 0.013 * scale, 0.008 * scale],
        palette.suit2,
        0,
        0,
        0,
        0,
        0,
        0,
        10,
        6,
      );
    }
    addSweep(
      b,
      fore,
      `thumb-open-${cfg.kind}-${scale}-${side}`,
      [
        [side * 0.04 * scale, handY, -0.02 * scale],
        [side * 0.07 * scale, handY - 0.03 * scale, -0.04 * scale],
        [side * 0.07 * scale, handY - 0.065 * scale, -0.07 * scale],
      ],
      [0.018 * scale, 0.016 * scale, 0.012 * scale, 0.008 * scale],
      palette.suit2,
      0,
      0,
      0,
      0,
      0,
      0,
      10,
      6,
    );
    if (grip === 'claw') {
      for (let i = 0; i < 3; i++) {
        addSweep(
          b,
          fore,
          `claw-${cfg.kind}-${scale}-${side}-${i}`,
          [
            [side * 0.035, handY - 0.02, -0.03 - i * 0.015],
            [side * 0.055, handY - 0.075, -0.075 - i * 0.02],
            [side * 0.02, handY - 0.12, -0.1 - i * 0.02],
          ],
          [0.012 * scale, 0.01 * scale, 0.004 * scale],
          m.bone,
          0,
          0,
          0,
          0,
          0,
          0,
          10,
          6,
        );
      }
    }
  }
  void R;
}

function buildLeg(
  b: RigBuilder,
  cfg: HumanoidCfg,
  palette: ReturnType<typeof clothMatFor>,
  leg: THREE.Object3D,
  shin: THREE.Object3D,
  side: -1 | 1,
): void {
  const m = getRealisticMaterials();
  const B = cfg.bulk;
  const groundLocal = -(cfg.hipY - cfg.thigh);
  const thighLen = cfg.thigh + 0.05;
  const shinLen = Math.max(0.2, -groundLocal + 0.06);
  addLoft(
    b,
    leg,
    `thigh-${cfg.kind}`,
    [
      { y: 0.07, rx: 0.1 * B, rz: 0.105 * B, power: 2 },
      { y: -0.02, rx: 0.118 * B, rz: 0.12 * B, power: 2 },
      { y: -thighLen * 0.35, rx: 0.108 * B, rz: 0.112 * B, power: 2 },
      { y: -thighLen * 0.72, rx: 0.088 * B, rz: 0.092 * B, power: 2 },
      { y: -thighLen, rx: 0.074 * B, rz: 0.078 * B, power: 2 },
    ],
    palette.suit,
    0,
    0,
    0,
    0,
    0,
    0,
    18,
  );
  // Curved cuisse plate, outer thigh strap and pouch.
  addPlate(b, leg, `cuisse-${cfg.kind}`, 0.17 * B, thighLen * 0.62, 0.05 * B, 0.024, palette.armor, 0, -thighLen * 0.4, -0.075 * B, 0.08, 0, 0, {}, 10, 8);
  addLoft(
    b,
    leg,
    `thigh-strap-${cfg.kind}`,
    latheRings([
      [-thighLen * 0.58, 0.092 * B],
      [-thighLen * 0.62, 0.112 * B],
      [-thighLen * 0.7, 0.112 * B],
      [-thighLen * 0.74, 0.09 * B],
    ]),
    palette.trim,
    0,
    0,
    0,
    0,
    0,
    0,
    14,
  );
  addPillow(b, leg, 0.1 * B, 0.11 * B, 0.07 * B, 0.024, m.leatherBrown, side * 0.115 * B, -thighLen * 0.55, -0.02, 0, side * -0.1, 0);
  hexBolt(b, leg, side * 0.085 * B, -thighLen * 0.3, -0.12 * B, 'z', m.gunMetal, 0.011 * B);

  // Shin/calf continuous loft.
  addLoft(
    b,
    shin,
    `calf-${cfg.kind}`,
    [
      { y: 0.05, rx: 0.08 * B, rz: 0.085 * B, power: 2 },
      { y: -0.03, rx: 0.086 * B, rz: 0.094 * B, power: 2 },
      { y: -shinLen * 0.32, rx: 0.096 * B, rz: 0.104 * B, power: 2 },
      { y: -shinLen * 0.68, rx: 0.072 * B, rz: 0.078 * B, power: 2 },
      { y: -shinLen, rx: 0.056 * B, rz: 0.06 * B, power: 2 },
    ],
    palette.suit2,
    0,
    0,
    0,
    0,
    0,
    0,
    18,
  );
  // Knee guard + greave.
  addSculpt(b, shin, `knee-${cfg.kind}`, 0.072 * B, 2, [1.15, 0.9, 0.72], undefined, palette.armor, 0, 0.015, -0.07 * B);
  addPlate(b, shin, `greave-${cfg.kind}`, 0.145 * B, shinLen * 0.62, 0.045 * B, 0.024, palette.armor, 0, -shinLen * 0.48, -0.072 * B, 0.04, 0, 0, {}, 10, 10);
  addLoft(
    b,
    shin,
    `shin-band-${cfg.kind}`,
    latheRings([
      [-shinLen * 0.5, 0.078 * B],
      [-shinLen * 0.54, 0.095 * B],
      [-shinLen * 0.62, 0.095 * B],
      [-shinLen * 0.66, 0.074 * B],
    ]),
    palette.trim,
    0,
    0,
    0,
    0,
    0,
    0,
    14,
  );
  hexBolt(b, shin, side * 0.075 * B, -shinLen * 0.48, -0.09 * B, 'z', m.gunMetal, 0.011 * B);

  // Armored boot: lofted foot rotated along Z + rubber sole + toe cap.
  const bootY = groundLocal + 0.07;
  addLoft(
    b,
    shin,
    `boot-${cfg.kind}`,
    [
      { y: 0.02, rx: 0.064 * B, rz: 0.07 * B, power: 2.2 },
      { y: -0.08, rx: 0.08 * B, rz: 0.088 * B, power: 2.2 },
      { y: -0.2, rx: 0.086 * B, rz: 0.085 * B, power: 2.2 },
      { y: -0.3, rx: 0.072 * B, rz: 0.062 * B, power: 2.2 },
      { y: -0.33, rx: 0.04 * B, rz: 0.04 * B, power: 2 },
    ],
    palette.armor,
    0,
    bootY + 0.16,
    -0.035,
    Math.PI / 2,
    0,
    0,
    16,
  );
  // Boot ankle collar, sole and metal toe cap.
  addLoft(
    b,
    shin,
    `ankle-${cfg.kind}`,
    latheRings([
      [-shinLen - 0.02, 0.062 * B],
      [-shinLen + 0.01, 0.075 * B],
      [-shinLen + 0.08, 0.072 * B],
    ]),
    palette.trim,
    0,
    0,
    0,
    0,
    0,
    0,
    14,
  );
  addPlate(b, shin, `sole-${cfg.kind}`, 0.17 * B, 0.35 * B, 0.02, 0.036, m.rubber, 0, bootY - 0.015, -0.09 * B, -Math.PI / 2, 0, 0, {}, 8, 8, 0.78);
  addPlate(b, shin, `toecap-${cfg.kind}`, 0.155 * B, 0.12 * B, 0.035, 0.024, palette.armor2, 0, bootY + 0.04, -0.2 * B, 0.08, 0, 0, {}, 8, 6);
}

function buildTorsoAndHead(
  b: RigBuilder,
  cfg: HumanoidCfg,
  palette: ReturnType<typeof clothMatFor>,
  g: PartMap,
): void {
  const m = getRealisticMaterials();
  const torso = g.torso;
  const head = g.head;
  const cape = g.cape;
  const B = cfg.bulk;
  const ty = cfg.torsoY;
  const isDreg = cfg.kind === 'dreg';
  const isCaptain = cfg.kind === 'captain';

  // Organic torso under-suit built from smooth lofted superellipse rings.
  addLoft(
    b,
    torso,
    `torso-${cfg.kind}`,
    [
      { y: -0.12 * ty, rx: 0.178 * B, rz: 0.132 * B, power: 2.15 },
      { y: -0.04 * ty, rx: 0.235 * B, rz: 0.17 * B, power: 2.15 },
      { y: 0.08 * ty, rx: 0.198 * B, rz: 0.145 * B, power: 2.15 },
      { y: 0.22 * ty, rx: 0.228 * B, rz: 0.152 * B, power: 2.35 },
      { y: 0.35 * ty, rx: 0.292 * B, rz: 0.184 * B, power: 2.45 },
      { y: 0.44 * ty, rx: 0.258 * B, rz: 0.158 * B, power: 2.25 },
    ],
    palette.suit,
    0,
    0,
    0,
    0,
    0,
    0,
    24,
  );
  // Neck column bridging torso and head.
  addLoft(
    b,
    torso,
    `neck-${cfg.kind}`,
    latheRings([
      [0.39 * ty, 0.115 * B],
      [0.48 * ty, 0.085 * B],
      [0.55 * ty, 0.072 * B],
      [0.61 * ty, 0.082 * B],
    ]),
    palette.suit2,
    0,
    0,
    0.005,
    0,
    0,
    0,
    18,
  );
  // Exposed ribbed waist gasket.
  for (let i = 0; i < 3; i++) {
    addLoft(
      b,
      torso,
      `rib-joint-${cfg.kind}-${i}`,
      latheRings([
        [0.03 * ty + i * 0.045 * ty, 0.19 * B],
        [0.05 * ty + i * 0.045 * ty, 0.21 * B],
        [0.072 * ty + i * 0.045 * ty, 0.19 * B],
      ]),
      m.polymerBlack,
      0,
      0,
      0,
      0,
      0,
      0,
      20,
      { shadow: false },
    );
  }

  // Layered curved chest armor.
  addPlate(b, torso, `chest-main-${cfg.kind}`, 0.4 * B, 0.27 * ty, 0.07 * B, 0.03, palette.armor, 0, 0.3 * ty, -0.125 * B, 0.05, 0, 0, {}, 14, 10, 0.8);
  addPlate(b, torso, `chest-upper-${cfg.kind}`, 0.34 * B, 0.115 * ty, 0.048 * B, 0.026, palette.armor2, 0, 0.415 * ty, -0.105 * B, -0.08, 0, 0, {}, 12, 6, 0.86);
  addPlate(b, torso, `chest-center-${cfg.kind}`, 0.12 * B, 0.17 * ty, 0.03 * B, 0.02, palette.armor2, 0, 0.315 * ty, -0.178 * B, 0.05, 0, 0, {}, 8, 8, 0.8);
  // Abdomen articulated plates.
  for (let i = 0; i < 3; i++) {
    addPlate(
      b,
      torso,
      `ab-${cfg.kind}-${i}`,
      0.255 * B - i * 0.015 * B,
      0.07 * ty,
      0.03 * B,
      0.018,
      i === 1 ? palette.armor2 : palette.armor,
      0,
      (0.17 - i * 0.072) * ty,
      -0.13 * B,
      0.1,
      0,
      0,
      {},
      10,
      5,
      0.9,
    );
  }
  // Side rib plates.
  for (const side of [-1, 1] as const) {
    addPlate(b, torso, `rib-${cfg.kind}-${side}`, 0.12 * B, 0.2 * ty, 0.035 * B, 0.02, palette.armor, side * 0.205 * B, 0.27 * ty, -0.02, 0, side * (Math.PI / 2), side * -0.08, {}, 8, 8);
    addPlate(b, torso, `back-side-${cfg.kind}-${side}`, 0.13 * B, 0.19 * ty, 0.035 * B, 0.02, palette.armor2, side * 0.18 * B, 0.28 * ty, 0.095 * B, 0, side * (Math.PI / 2) + Math.PI, 0, {}, 8, 8);
    addPlate(b, torso, `collar-guard-${cfg.kind}-${side}`, 0.13 * B, 0.11 * B, 0.03, 0.02, palette.armor2, side * 0.15 * B, 0.47 * ty, -0.07 * B, 0.35, side * 0.35, side * -0.25, {}, 8, 5);
  }
  // Back plate.
  addPlate(b, torso, `back-main-${cfg.kind}`, 0.38 * B, 0.29 * ty, 0.06 * B, 0.028, palette.armor, 0, 0.3 * ty, 0.115 * B, -0.04, Math.PI, 0, {}, 12, 10, 0.82);
  // Chest arc core / breather node.
  addLoft(
    b,
    torso,
    `chest-core-${cfg.kind}`,
    latheRings([
      [0, 0.036 * B],
      [0.025, 0.044 * B],
      [0.04, 0.038 * B],
      [0.047, 0.028 * B],
    ]),
    m.gunMetalDark,
    0,
    0.28 * ty,
    -0.2 * B,
    -Math.PI / 2,
    0,
    0,
    18,
  );
  addLoft(
    b,
    torso,
    `chest-core-glow-${cfg.kind}`,
    latheRings([
      [0, 0.012 * B],
      [0.018, 0.022 * B],
      [0.03, 0.016 * B],
    ]),
    m.glowArc,
    0,
    0.28 * ty,
    -0.245 * B,
    -Math.PI / 2,
    0,
    0,
    16,
    { shadow: false },
  );
  // Leather harness, diagonal bandolier and buckle.
  addLoft(
    b,
    torso,
    `belt-${cfg.kind}`,
    latheRings([
      [-0.03, 0.225 * B],
      [0.0, 0.248 * B],
      [0.055, 0.248 * B],
      [0.085, 0.22 * B],
    ]),
    m.leatherBrown,
    0,
    0.015 * ty,
    0,
    0,
    0,
    0,
    22,
  );
  addPlate(b, torso, `buckle-${cfg.kind}`, 0.105 * B, 0.085 * B, 0.02, 0.022, m.gunMetal, 0, 0.015 * ty, -0.235 * B, 0, 0, 0, {}, 8, 6);
  addSweep(
    b,
    torso,
    `bandolier-${cfg.kind}`,
    [
      [0.18 * B, 0.45 * ty, -0.11 * B],
      [0.06 * B, 0.3 * ty, -0.18 * B],
      [-0.06 * B, 0.16 * ty, -0.17 * B],
      [-0.17 * B, 0.04 * ty, -0.12 * B],
    ],
    [0.022 * B, 0.034 * B, 0.036 * B, 0.032 * B, 0.024 * B],
    m.leatherBrown,
    0,
    0,
    0,
    0,
    0,
    0,
    22,
    6,
  );
  // Belt pouches and ether vials.
  for (const side of [-1, 1] as const) {
    addPillow(b, torso, 0.11 * B, 0.115 * B, 0.075 * B, 0.028, m.leatherBrown, side * 0.185 * B, -0.035 * ty, -0.095 * B, 0.06, side * -0.25, 0);
    addPlate(b, torso, `pouch-flap-${cfg.kind}-${side}`, 0.1 * B, 0.05 * B, 0.018, 0.018, m.leatherBrown, side * 0.185 * B, 0.015 * ty, -0.13 * B, 0.06, side * -0.25, 0, {}, 8, 4, 0.9);
    hexBolt(b, torso, side * 0.185 * B, 0.0, -0.155 * B, 'z', m.gunMetal, 0.011 * B);
    // Side ether vial.
    addLathe(
      b,
      torso,
      `vial-${cfg.kind}-${side}`,
      [
        [-0.055, 0.022],
        [-0.045, 0.031],
        [0.04, 0.031],
        [0.052, 0.02],
        [0.06, 0.022],
      ],
      m.gunMetal,
      side * 0.145 * B,
      0.02,
      0.165 * B,
      0,
      0,
      side * -0.1,
      14,
    );
    addLoft(
      b,
      torso,
      `vial-glow-${cfg.kind}-${side}`,
      latheRings([
        [-0.052, 0.018],
        [-0.046, 0.024],
        [-0.02, 0.024],
      ]),
      m.glowArcSoft,
      side * 0.145 * B,
      0.02,
      0.165 * B,
      0,
      0,
      side * -0.1,
      12,
      { shadow: false },
    );
    // Small belt buckle ring / rivets.
    for (let k = 0; k < 2; k++) {
      hexBolt(b, torso, side * (0.12 + k * 0.055) * B, 0.03 * ty, -0.16 * B, 'z', palette.armor2, 0.009 * B);
    }
  }

  // Backpack / ether rebreather unit.
  if (!isDreg) {
    addPlate(b, torso, `pack-shell-${cfg.kind}`, 0.34 * B, 0.33 * ty, 0.085 * B, 0.035, palette.armor2, 0, 0.29 * ty, 0.185 * B, -0.08, Math.PI, 0, {}, 10, 10, 0.84);
    for (const side of [-1, 1] as const) {
      addLathe(
        b,
        torso,
        `pack-tank-${cfg.kind}-${side}`,
        [
          [-0.17, 0.042],
          [-0.15, 0.054],
          [-0.03, 0.056],
          [0.13, 0.056],
          [0.16, 0.04],
          [0.175, 0.02],
        ],
        m.gunMetal,
        side * 0.115 * B,
        0.24 * ty,
        0.235 * B,
        0.08,
        0,
        0,
        18,
      );
      addLoft(
        b,
        torso,
        `pack-band-${cfg.kind}-${side}`,
        latheRings([
          [0.38 * ty, 0.058 * B],
          [0.395 * ty, 0.062 * B],
          [0.415 * ty, 0.058 * B],
        ]),
        palette.armor2,
        side * 0.115 * B,
        0.24 * ty,
        0.26 * B,
        0.08,
        0,
        0,
        16,
      );
      addLoft(
        b,
        torso,
        `pack-gauge-${cfg.kind}-${side}`,
        latheRings([
          [0, 0.024 * B],
          [0.012, 0.032 * B],
          [0.02, 0.026 * B],
        ]),
        m.glowArcSoft,
        side * 0.115 * B,
        0.33 * ty,
        0.3 * B,
        Math.PI / 2,
        0,
        0,
        14,
        { shadow: false },
      );
      // Hoses from pack to collar/head.
      addSweep(
        b,
        torso,
        `pack-hose-${cfg.kind}-${side}`,
        [
          [side * 0.13 * B, 0.38 * ty, 0.23 * B],
          [side * 0.19 * B, 0.46 * ty, 0.17 * B],
          [side * 0.16 * B, 0.53 * ty, 0.07 * B],
          [side * 0.09 * B, 0.57 * ty, -0.02 * B],
        ],
        [0.02, 0.022, 0.02, 0.018, 0.016],
        m.rubber,
        0,
        0,
        0,
        0,
        0,
        0,
        18,
        6,
        { shadow: false },
      );
      // Thruster vent on lower pack.
      addLoft(
        b,
        torso,
        `pack-vent-${cfg.kind}-${side}`,
        latheRings([
          [0, 0.05],
          [0.05, 0.044],
          [0.11, 0.056],
          [0.13, 0.064],
        ]),
        m.gunMetalDark,
        side * 0.14 * B,
        0.1 * ty,
        0.225 * B,
        0.22,
        0,
        side * -0.12,
        16,
      );
      addLoft(
        b,
        torso,
        `pack-vent-glow-${cfg.kind}-${side}`,
        latheRings([
          [0, 0.034],
          [0.012, 0.036],
        ]),
        m.glowArc,
        side * 0.14 * B,
        0.075 * ty,
        0.232 * B,
        0.22,
        0,
        side * -0.12,
        14,
        { shadow: false },
      );
    }
    // Antenna.
    addSweep(
      b,
      torso,
      `pack-antenna-${cfg.kind}`,
      [
        [-0.16 * B, 0.4 * ty, 0.2 * B],
        [-0.172 * B, 0.51 * ty, 0.22 * B],
        [-0.18 * B, 0.64 * ty, 0.24 * B],
      ],
      [0.017, 0.012, 0.008, 0.004],
      m.gunMetal,
      0,
      0,
      0,
      0,
      0,
      0,
      12,
      6,
    );
  } else {
    // Dreg: scavenged pack with a single ether canister and coiled hose.
    addPillow(b, torso, 0.26 * B, 0.28 * ty, 0.12 * B, 0.045, m.leatherBrown, 0, 0.26 * ty, 0.18 * B, -0.08, 0, 0);
    addLathe(
      b,
      torso,
      'dreg-tank',
      [
        [-0.13, 0.036],
        [-0.11, 0.05],
        [0.08, 0.052],
        [0.11, 0.038],
        [0.125, 0.02],
      ],
      m.gunMetal,
      0.12 * B,
      0.24 * ty,
      0.225 * B,
      0.08,
      0,
      0,
      16,
    );
    addLoft(
      b,
      torso,
      'dreg-tank-glow',
      latheRings([
        [0.01, 0.02],
        [0.022, 0.03],
        [0.036, 0.022],
      ]),
      m.glowArcSoft,
      0.12 * B,
      0.29 * ty,
      0.29 * B,
      Math.PI / 2,
      0,
      0,
      12,
      { shadow: false },
    );
    addSweep(
      b,
      torso,
      'dreg-tank-hose',
      [
        [0.12 * B, 0.35 * ty, 0.21 * B],
        [0.17 * B, 0.44 * ty, 0.14 * B],
        [0.13 * B, 0.5 * ty, 0.04 * B],
      ],
      [0.016, 0.018, 0.016, 0.012],
      m.rubber,
      0,
      0,
      0,
      0,
      0,
      0,
      16,
      6,
      { shadow: false },
    );
  }

  // Tattered waist cloth strips to break up the leg silhouette.
  const stripMat = isDreg ? palette.cape : palette.cape;
  addMesh(
    b,
    torso,
    clothSheetGeometry(`waist-front-${cfg.kind}`, 0.28 * B, 0.2 * B, (isCaptain ? 0.48 : 0.36) * B, 10, 10, 0.03, 2, 0.1),
    stripMat,
    0,
    -0.015 * ty,
    -0.17 * B,
    -0.06,
    0,
    0,
    {},
  );
  for (const side of [-1, 1] as const) {
    addMesh(
      b,
      torso,
      clothSheetGeometry(`waist-side-${cfg.kind}-${side}`, 0.16 * B, 0.12 * B, (isCaptain ? 0.38 : 0.28) * B, 8, 8, 0.028, 2, 0.12),
      stripMat,
      side * 0.2 * B,
      -0.02 * ty,
      -0.1 * B,
      -0.05,
      side * 0.5,
      side * -0.08,
      {},
    );
  }
  // ---- Cape / ragged cloak ----
  const capeHeight = isCaptain ? 1.16 : isDreg ? 0.72 : 1.0;
  const capeTop = isCaptain ? 0.66 : isDreg ? 0.42 : 0.52;
  const capeBottom = isCaptain ? 0.88 : isDreg ? 0.58 : 0.74;
  addMesh(
    b,
    cape,
    clothSheetGeometry(`cape-${cfg.kind}`, capeTop, capeBottom, capeHeight, 16, 16, 0.06 * B, isCaptain ? 4 : 3, 0.12),
    palette.cape,
    0,
    0.07,
    0.065,
    0.13,
    0,
    0,
    {},
  );
  // Inner torn layer.
  addMesh(
    b,
    cape,
    clothSheetGeometry(`cape-under-${cfg.kind}`, capeTop * 0.82, capeBottom * 0.86, capeHeight * 0.88, 12, 12, 0.045, 2, 0.16),
    palette.suit2,
    0,
    0.05,
    0.085,
    0.12,
    0,
    0,
    {},
  );
  // Cape shoulder clasps.
  for (const side of [-1, 1] as const) {
    addSculpt(b, cape, `clasp-${cfg.kind}`, 0.042 * B, 2, [1.1, 0.6, 1], undefined, m.gunMetal, side * (isCaptain ? 0.3 : isDreg ? 0.19 : 0.24), 0.08, 0.1);
    hexBolt(b, cape, side * (isCaptain ? 0.3 : isDreg ? 0.19 : 0.24), 0.09, 0.12, 'z', palette.armor2, 0.014 * B);
  }
  // House emblem on cape.
  addDecal(b, cape, m.decalEliksni, 0.26 * B, 0.066 * B, 0, -capeHeight * 0.45, 0.2 * B, 0.12, 0, 0);

  // ---- Fur mantle for Captain (draped over back/shoulders, open at the chest) ----
  if (isCaptain) {
    // Back pelt and side shoulder swags; chest stays clear so the armor reads.
    addPlate(b, torso, 'fur-back-pelt', 0.58 * B, 0.3 * B, 0.09 * B, 0.032, m.fur, 0, 0.47 * ty, 0.12 * B, -0.22, Math.PI, 0, {}, 14, 8, 0.76);
    for (const side of [-1, 1] as const) {
      addPlate(b, torso, `fur-shoulder-swag-${side}`, 0.3 * B, 0.19 * B, 0.065 * B, 0.03, m.fur, side * 0.27 * B, 0.5 * ty, 0.03 * B, 0.08, side * (Math.PI / 2), side * -0.32, {}, 10, 6, 0.72);
    }
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const cz = Math.sin(a) * 0.22 * B;
      // Leave the front of the chest open.
      if (cz < 0.045 * B) continue;
      const cx = Math.cos(a) * 0.31 * B;
      addSculpt(
        b,
        torso,
        `fur-tuft-${i % 4}`,
        0.05 * B,
        2,
        [1.25, 0.62, 0.88],
        (x, y, z) => [x * (1 + Math.sin(y * 18) * 0.16), y * (1 + Math.cos(x * 12) * 0.18), z],
        m.fur,
        cx,
        0.46 * ty + Math.sin(a * 3) * 0.014,
        cz + 0.02 * B,
      );
      if (i % 2 === 0) {
        addSculpt(
          b,
          torso,
          `fur-fringe-${i % 3}`,
          0.04 * B,
          2,
          [1.0, 1.55, 0.85],
          undefined,
          m.fur,
          cx * 0.9,
          0.405 * ty,
          cz * 0.92 + 0.02 * B,
        );
      }
    }
  }

  // ---- Head ----
  const R = cfg.headR;
  // Sculpted skull base with jaw taper and brow ridge.
  addSculpt(
    b,
    head,
    `skull-${cfg.kind}`,
    R,
    3,
    [0.92, 1.04, 0.95],
    (x, y, z) => {
      const jaw = y < -0.02 * R ? 0.78 + (y / R) * 0.18 : 1;
      const brow = y > 0.2 * R && y < 0.55 * R && z < 0 ? 1.07 : 1;
      return [x * jaw * brow, y, z * (z < 0 ? jaw : 1)];
    },
    palette.suit2,
    0,
    0.015,
    0.005,
  );
  // Helmet crown / side shells.
  if (isDreg) {
    addMesh(
      b,
      head,
      clothSheetGeometry('dreg-hood-back', 0.54, 0.7, 0.52, 14, 12, 0.055, 2, 0.06),
      palette.cape,
      0,
      0.23,
      0.13,
      0.2,
      0,
      0,
      {},
    );
    // Side hood folds.
    for (const side of [-1, 1] as const) {
      addPlate(b, head, `hood-side-${side}`, 0.25, 0.4, 0.095, 0.026, palette.cape, side * R * 0.88, -0.01, 0.045, 0.05, side * (Math.PI / 2), side * -0.16, {}, 10, 8, 0.78);
      addPlate(b, head, `hood-front-${side}`, 0.11, 0.32, 0.038, 0.02, palette.cape, side * R * 0.86, -0.07, -0.085, 0.1, side * 0.6, side * -0.25, {}, 8, 8);
    }
    addPlate(b, head, 'dreg-hood-brow', 0.4, 0.13, 0.055, 0.024, palette.cape, 0, 0.165, -0.15, 0.35, 0, 0, {}, 10, 5);
    addPlate(b, head, 'dreg-hood-top', 0.5, 0.42, 0.11, 0.025, palette.cape, 0, 0.205, 0.02, Math.PI / 2, 0, 0, {}, 12, 8, 0.72);
  } else {
    // Vandal / Captain: skull cap + layered temple/back armor.
    const capGeo = b.geo(`helm-cap-${cfg.kind}`, () => new THREE.SphereGeometry(R * 1.07, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.58));
    addMesh(b, head, capGeo, palette.armor2, 0, 0.025, 0.01, 0.12, 0, 0);
    addPlate(b, head, `helm-back-${cfg.kind}`, 0.26 * R * 5, 0.22 * R * 4, 0.045, 0.024, palette.armor2, 0, 0.07, 0.13 * R, -0.1, Math.PI, 0, {}, 10, 8);
    for (const side of [-1, 1] as const) {
      addPlate(b, head, `helm-temple-${cfg.kind}-${side}`, 0.09 * R * 4, 0.12 * R * 4, 0.035, 0.02, palette.armor2, side * 0.175 * R * 4, 0.01, 0.01, 0, side * (Math.PI / 2), 0, {}, 8, 8);
      hexBolt(b, head, side * 0.19 * R * 4, 0.04, 0.0, 'x', m.gunMetal, 0.011);
    }
    // Top crest ridge.
    addPlate(b, head, `helm-crest-${cfg.kind}`, 0.075, 0.32 * R * 3, 0.035, 0.022, palette.armor2, 0, 0.145 * R * 3, -0.01, 0, 0, 0, {}, 8, 8);
  }
  // Faceplate / mask.
  addPlate(b, head, `faceplate-${cfg.kind}`, R * (isDreg ? 1.3 : 1.48), R * (isDreg ? 1.14 : 1.28), R * 0.26, 0.024, palette.armor, 0, 0.005, -R * 0.78, 0.06, 0, 0, {}, 12, 10, 0.84);
  addPlate(b, head, `browplate-${cfg.kind}`, R * 1.6, R * 0.4, R * 0.2, 0.02, palette.armor2, 0, R * 0.52, -R * 0.72, 0.28, 0, 0, {}, 10, 5, 0.92);
  for (const side of [-1, 1] as const) {
    addPlate(b, head, `cheek-${cfg.kind}-${side}`, R * 0.48, R * 1.05, R * 0.2, 0.022, palette.armor2, side * R * 0.78, -R * 0.12, -R * 0.52, 0.04, side * 0.52, side * -0.16, {}, 8, 8);
    hexBolt(b, head, side * R * 0.82, R * 0.18, -R * 0.62, 'x', m.gunMetal, 0.012);
  }
  // Visor recess + glowing eyes (2 for dreg, 4 for vandal/captain).
  addPlate(b, head, `visor-recess-${cfg.kind}`, R * 1.25, R * 0.34, R * 0.1, 0.016, m.polymerBlack, 0, R * 0.22, -R * 0.96, 0.1, 0, 0, {}, 10, 4, 0.94);
  const eyePositions: Array<[number, number, number, boolean]> = isDreg
    ? [
        [-0.32, 0.2, 0.085, false],
        [0.32, 0.2, 0.085, false],
      ]
    : [
        [-0.32, 0.23, 0.1, false],
        [0.32, 0.23, 0.1, false],
        [-0.55, 0.12, 0.065, true],
        [0.55, 0.12, 0.065, true],
      ];
  for (const [ex, ey, er, outer] of eyePositions) {
    addLoft(
      b,
      head,
      `eye-socket-${cfg.kind}-${ex}`,
      latheRings([
        [0, er * 1.1],
        [0.016, er * 1.28],
        [0.026, er * 1.0],
      ]),
      m.gunMetal,
      ex * R * 1.25,
      ey * R,
      -R * 1.01,
      -Math.PI / 2,
      0,
      0,
      16,
    );
    addSculpt(b, head, `eye-lens-${cfg.kind}-${ex}`, er * R, 2, [1.28, 0.58, 0.42], undefined, outer ? m.glowArcSoft : m.glowArc, ex * R * 1.25, ey * R, -R * 1.075, 0, 0, 0, { shadow: false });
  }
  // Rebreather / respirator unit.
  addLathe(
    b,
    head,
    `mask-${cfg.kind}`,
    [
      [-0.02, 0.085 * R * 4],
      [0.02, 0.095 * R * 4],
      [0.075, 0.09 * R * 4],
      [0.11, 0.073 * R * 4],
      [0.125, 0.062 * R * 4],
    ],
    m.gunMetalDark,
    0,
    -R * 0.62,
    -R * 1.1,
    -Math.PI / 2,
    0,
    0,
    18,
  );
  addLoft(
    b,
    head,
    `mask-ring-${cfg.kind}`,
    latheRings([
      [0.04, 0.084 * R * 4],
      [0.052, 0.098 * R * 4],
      [0.066, 0.084 * R * 4],
    ]),
    palette.armor2,
    0,
    -R * 0.62,
    -R * 1.1,
    -Math.PI / 2,
    0,
    0,
    16,
  );
  addLoft(
    b,
    head,
    `mask-vent-${cfg.kind}`,
    latheRings([
      [0, 0.036],
      [0.025, 0.046],
      [0.04, 0.03],
    ]),
    m.gunMetal,
    0,
    -R * 0.62,
    -R * 1.29,
    -Math.PI / 2,
    0,
    0,
    14,
  );
  for (const side of [-1, 1] as const) {
    // Side filter canisters + hoses to collar.
    addLathe(
      b,
      head,
      `filter-${cfg.kind}-${side}`,
      [
        [0, 0.046 * R * 4],
        [0.025, 0.052 * R * 4],
        [0.09, 0.052 * R * 4],
        [0.118, 0.042 * R * 4],
      ],
      m.gunMetal,
      side * R * 0.85,
      -R * 0.74,
      -R * 0.68,
      -Math.PI / 2,
      side * 0.36,
      0,
      14,
    );
    addSweep(
      b,
      head,
      `mask-hose-${cfg.kind}-${side}`,
      [
        [side * R * 0.86, -R * 0.78, -R * 0.6],
        [side * R * 1.25, -R * 1.05, -R * 0.22],
        [side * R * 1.45, -R * 1.42, 0.06],
        [side * R * 0.7, -R * 1.6, 0.18],
      ],
      [0.017, 0.021, 0.019, 0.016, 0.014],
      m.rubber,
      0,
      0,
      0,
      0,
      0,
      0,
      16,
      6,
      { shadow: false },
    );
  }

  // Horns.
  if (!isDreg) {
    const hornCount = isCaptain ? 3 : 2;
    for (const side of [-1, 1] as const) {
      // Main swept-back horn.
      addSweep(
        b,
        head,
        `horn-main-${cfg.kind}-${side}`,
        [
          [side * R * 0.72, R * 0.68, 0.04],
          [side * R * 1.05, R * 1.22, 0.32],
          [side * R * 1.24, R * 1.85, 0.82],
          [side * R * 1.14, R * 2.35, 1.32],
        ],
        isCaptain ? [0.075 * R * 3, 0.06 * R * 3, 0.042 * R * 3, 0.025 * R * 3, 0.006 * R * 3] : [0.045, 0.04, 0.03, 0.018, 0.004],
        m.bone,
        0,
        0,
        0,
        0,
        0,
        0,
        18,
        8,
      );
      for (let k = 1; k < hornCount; k++) {
        const spread = k === 1 ? 1.16 : 0.86;
        addSweep(
          b,
          head,
          `horn-side-${cfg.kind}-${side}-${k}`,
          [
            [side * R * (0.88 + k * 0.08), R * (0.44 - k * 0.18), 0.04],
            [side * R * (1.25 + k * 0.08), R * (0.6 - k * 0.16), 0.26],
            [side * R * (1.45 + k * 0.08), R * (0.86 - k * 0.22), 0.55],
          ],
          [0.034, 0.028, 0.018, 0.004],
          m.armorDark,
          0,
          0,
          0,
          0,
          0,
          0,
          14,
          6,
        );
        void spread;
      }
      // Helmet horn sockets.
      addLoft(
        b,
        head,
        `horn-socket-${cfg.kind}-${side}`,
        latheRings([
          [0, 0.05],
          [0.04, 0.056],
          [0.06, 0.045],
        ]),
        m.gunMetal,
        side * R * 0.74,
        R * 0.68,
        0.04,
        side * 0.5,
        0,
        side * -0.4,
        12,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------

function buildDagger(b: RigBuilder, fore: THREE.Object3D, side: -1 | 1): void {
  const m = getRealisticMaterials();
  const holder = b.group(fore, 0, -0.26, 0.01, `dagger-holder-${side}`);
  holder.rotation.set(-0.42, 0, side * -0.18);
  const blade = (s: THREE.Shape) => {
    // Shape X points forward (-Z after Y rotation), Y is blade width.
    s.moveTo(0.02, 0.03);
    s.lineTo(0.52, 0.02);
    s.lineTo(0.64, -0.015);
    s.lineTo(0.52, -0.06);
    s.lineTo(0.34, -0.075);
    s.lineTo(0.25, -0.045);
    s.lineTo(0.18, -0.07);
    s.lineTo(0.09, -0.06);
    s.lineTo(0.02, -0.035);
    s.lineTo(-0.015, 0);
  };
  addMesh(b, holder, extrudeGeometry(`dreg-blade-${side}`, blade, 0.018, 0.005), m.gunMetal, 0, 0, -0.035, 0, Math.PI / 2, 0);
  // Glowing arc edge strip along lower blade.
  const glow = (s: THREE.Shape) => {
    s.moveTo(0.04, -0.028);
    s.lineTo(0.45, -0.062);
    s.lineTo(0.55, -0.04);
    s.lineTo(0.34, -0.048);
    s.lineTo(0.1, -0.022);
  };
  addMesh(b, holder, extrudeGeometry(`dreg-blade-glow-${side}`, glow, 0.01, 0.002), m.glowArc, 0, 0, -0.035, 0, Math.PI / 2, 0, { shadow: false });
  // Grip + guard.
  addLathe(
    b,
    holder,
    `dagger-grip-${side}`,
    [
      [-0.08, 0.026],
      [-0.06, 0.032],
      [0.06, 0.034],
      [0.085, 0.028],
    ],
    m.leatherBrown,
    0,
    0,
    0.015,
    Math.PI / 2,
    0,
    0,
    14,
  );
  addPillow(b, holder, 0.075, 0.032, 0.055, 0.012, m.gunMetalDark, 0, 0, -0.075);
  hexBolt(b, holder, 0.028, 0.005, -0.085, 'x', m.gunMetal, 0.011);
}

function buildWireRifle(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const w = g.weapon;
  // Receiver profile extruded from a real side silhouette.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'vandal-rifle-receiver',
      (s) => {
        s.moveTo(-0.14, -0.065);
        s.lineTo(0.08, -0.08);
        s.lineTo(0.23, -0.06);
        s.lineTo(0.34, -0.035);
        s.lineTo(0.37, 0.01);
        s.lineTo(0.3, 0.075);
        s.lineTo(0.08, 0.095);
        s.lineTo(-0.08, 0.07);
        s.lineTo(-0.16, 0.03);
      },
      0.07,
      0.01,
    ),
    m.gunMetalDark,
    0,
    0.02,
    0,
    0,
    Math.PI / 2,
    0,
  );
  // Skeleton stock with actual cutout hole.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'vandal-rifle-stock',
      (s) => {
        s.moveTo(-0.46, 0.02);
        s.lineTo(-0.42, 0.075);
        s.lineTo(-0.16, 0.085);
        s.lineTo(-0.12, 0.045);
        s.lineTo(-0.12, -0.045);
        s.lineTo(-0.46, -0.06);
        const hole = new THREE.Path();
        hole.moveTo(-0.4, 0.025);
        hole.lineTo(-0.2, 0.045);
        hole.lineTo(-0.19, -0.015);
        hole.lineTo(-0.38, -0.032);
        s.holes.push(hole);
      },
      0.06,
      0.008,
    ),
    m.armorSteel,
    0,
    0.025,
    0,
    0,
    Math.PI / 2,
    0,
  );
  // Cheek rest + wrapped butt pad.
  addPlate(b, w, 'rifle-cheek', 0.3, 0.075, 0.035, 0.022, m.leatherBrown, 0, 0.067, 0.2, 0, 0, 0, {}, 10, 4);
  addPlate(b, w, 'rifle-buttpad', 0.17, 0.055, 0.03, 0.02, m.rubber, 0, 0.01, 0.455, 0, Math.PI / 2, 0, {}, 8, 6);
  // Wrapped cloth on stock.
  addLoft(b, w, 'rifle-wrap', latheRings([[-0.06, 0.05], [-0.035, 0.064], [0.035, 0.064], [0.06, 0.05]]), m.leatherBrown, 0, 0.03, 0.34, 0, 0, 0, 14);
  // Handguard profile with vents.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'vandal-rifle-handguard',
      (s) => {
        s.moveTo(0.28, -0.02);
        s.lineTo(0.65, -0.03);
        s.lineTo(0.69, 0.02);
        s.lineTo(0.64, 0.072);
        s.lineTo(0.3, 0.082);
      },
      0.058,
      0.008,
    ),
    m.armorDark,
    0,
    0.018,
    0,
    0,
    Math.PI / 2,
    0,
  );
  // Barrel, gas tube, shroud rings, coils and arc core.
  addLathe(b, w, 'rifle-barrel', [[0, 0.022], [0.02, 0.026], [0.45, 0.021], [0.52, 0.018], [0.6, 0.014]], m.gunMetal, 0, 0.025, -0.38, -Math.PI / 2, 0, 0, 20);
  addLathe(b, w, 'rifle-gas-tube', [[0, 0.011], [0.42, 0.008]], m.gunMetal, 0, 0.075, -0.38, -Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 5; i++) {
    addLoft(
      b,
      w,
      `rifle-coil-${i}`,
      latheRings([
        [-0.018, 0.044],
        [0, 0.05],
        [0.018, 0.044],
      ]),
      i % 2 === 0 ? m.copper : m.armorSteel,
      0,
      0.025,
      -0.36 - i * 0.095,
      -Math.PI / 2,
      0,
      0,
      18,
    );
    if (i < 4) {
      addLoft(
        b,
        w,
        `rifle-coil-glow-${i}`,
        latheRings([
          [-0.013, 0.034],
          [0, 0.037],
          [0.013, 0.034],
        ]),
        m.glowArcSoft,
        0,
        0.025,
        -0.41 - i * 0.095,
        Math.PI / 2,
        0,
        0,
        16,
        { shadow: false },
      );
    }
  }
  // Muzzle fork prongs and glowing arc rod.
  for (const side of [-1, 1] as const) {
    addSweep(
      b,
      w,
      `rifle-prong-${side}`,
      [
        [side * 0.035, 0.02, -0.9],
        [side * 0.055, 0.025, -1.0],
        [side * 0.04, 0.03, -1.1],
      ],
      [0.024, 0.02, 0.014, 0.005],
      m.gunMetal,
      0,
      0.02,
      0,
      0,
      0,
      0,
      12,
      6,
    );
  }
  addMesh(
    b,
    w,
    extrudeGeometry(
      'rifle-arc-blade',
      (s) => {
        s.moveTo(0, 0);
        s.lineTo(0.24, 0.03);
        s.lineTo(0.28, 0);
        s.lineTo(0.24, -0.03);
      },
      0.014,
      0.004,
    ),
    m.glowArc,
    0,
    0.025,
    -1.14,
    0,
    Math.PI / 2,
    0,
    { shadow: false },
  );
  // Scope: lathed tube, objective bell, eyepiece, lenses, turrets and wire cable.
  addLathe(
    b,
    w,
    'rifle-scope',
    [
      [-0.18, 0.024],
      [-0.16, 0.032],
      [0.12, 0.032],
      [0.15, 0.025],
    ],
    m.gunMetalDark,
    0,
    0.14,
    0.02,
    -Math.PI / 2,
    0,
    0,
    20,
  );
  addLathe(
    b,
    w,
    'rifle-scope-bell',
    [
      [0, 0.034],
      [0.04, 0.04],
      [0.095, 0.05],
      [0.115, 0.044],
    ],
    m.armorSteel,
    0,
    0.14,
    -0.11,
    -Math.PI / 2,
    0,
    0,
    20,
  );
  addLathe(b, w, 'rifle-scope-eye', [[0, 0.03], [0.06, 0.034], [0.07, 0.027]], m.armorDark, 0, 0.14, 0.18, Math.PI / 2, 0, 0, 18);
  addSculpt(b, w, 'rifle-scope-lens', 0.041, 2, [1, 1, 0.3], undefined, m.lens, 0, 0.14, -0.235, 0, 0, 0, { shadow: false });
  addLoft(b, w, 'rifle-scope-knob-top', latheRings([[0, 0.015], [0.012, 0.019], [0.024, 0.017]]), m.gunMetal, 0, 0.185, -0.02, 0, 0, 0, 12);
  addLoft(b, w, 'rifle-scope-knob-side', latheRings([[0, 0.014], [0.012, 0.018], [0.024, 0.016]]), m.gunMetal, 0.04, 0.14, -0.02, 0, 0, -Math.PI / 2, 12);
  for (const z of [-0.08, 0.08]) {
    addPillow(b, w, 0.07, 0.055, 0.032, 0.01, m.armorDark, 0, 0.09, z);
  }
  addSweep(
    b,
    w,
    'rifle-scope-cable',
    [
      [0.035, 0.13, -0.1],
      [0.06, 0.095, -0.02],
      [0.052, 0.045, 0.08],
      [0.03, 0.015, 0.14],
    ],
    [0.007, 0.008, 0.007, 0.006, 0.005],
    m.rubber,
    0,
    0,
    0,
    0,
    0,
    0,
    16,
    5,
    { shadow: false },
  );
  // Curved under-barrel energy cell with glow tube and ribs.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'vandal-rifle-cell',
      (s) => {
        s.moveTo(-0.02, 0.09);
        s.lineTo(0.16, 0.075);
        s.lineTo(0.19, 0.0);
        s.lineTo(0.13, -0.12);
        s.lineTo(-0.02, -0.12);
        s.lineTo(-0.055, -0.03);
      },
      0.052,
      0.008,
    ),
    m.gunMetalDark,
    0,
    -0.07,
    0.04,
    0,
    Math.PI / 2,
    0,
  );
  addPlate(b, w, 'rifle-cell-panel', 0.13, 0.075, 0.018, 0.018, m.armorSteel, 0, -0.12, -0.155, 0, 0, 0, {}, 8, 5);
  addLoft(b, w, 'rifle-cell-glow', latheRings([[-0.075, 0.014], [0, 0.019], [0.075, 0.014]]), m.glowArcSoft, 0, -0.1, -0.095, 0, 0, 0, 12, { shadow: false });
  for (let i = 0; i < 3; i++) {
    addPillow(b, w, 0.05, 0.018, 0.085, 0.008, m.copper, 0, -0.075 - i * 0.045, -0.07, 0, 0, 0);
  }
  // Grip, trigger guard, rails and bolts.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'rifle-grip',
      (s) => {
        s.moveTo(0.03, 0.03);
        s.lineTo(0.1, 0.03);
        s.lineTo(0.14, -0.055);
        s.lineTo(0.17, -0.15);
        s.lineTo(0.11, -0.155);
        s.lineTo(0.07, -0.06);
        s.lineTo(0.02, -0.025);
      },
      0.056,
      0.01,
    ),
    m.leatherBrown,
    0,
    0.01,
    0.02,
    0,
    Math.PI / 2,
    0,
  );
  addPlate(b, w, 'rifle-trigger-guard', 0.12, 0.04, 0.018, 0.016, m.gunMetalDark, 0, -0.04, -0.02, 0, 0, 0, {}, 8, 4);
  addSweep(b, w, 'rifle-trigger', [[0, -0.02, -0.02], [0, -0.055, -0.03], [0, -0.07, -0.005]], [0.011, 0.009, 0.007], m.gunMetal, 0, 0, 0, 0, 0, 0, 8, 5);
  for (const side of [-1, 1] as const) {
    addPlate(b, w, `rifle-side-rail-${side}`, 0.23, 0.07, 0.025, 0.016, m.armorSteel, side * 0.045, -0.02, -0.16, 0, side * (Math.PI / 2), 0, {}, 8, 5);
    for (let i = 0; i < 4; i++) hexBolt(b, w, side * 0.05, 0.02, 0.05 - i * 0.085, 'x', m.gunMetal, 0.01);
  }
  addDecal(b, w, m.decalWarning, 0.125, 0.032, 0.043, 0.025, -0.03, 0, Math.PI / 2, 0);
}

function buildArcPistol(b: RigBuilder, fore: THREE.Object3D): void {
  const m = getRealisticMaterials();
  // Compact arc sidearm held in the lower-left hand.
  addMesh(
    b,
    fore,
    extrudeGeometry(
      'arc-pistol-body',
      (s) => {
        s.moveTo(-0.13, 0.045);
        s.lineTo(0.13, 0.055);
        s.lineTo(0.15, -0.02);
        s.lineTo(0.03, -0.05);
        s.lineTo(-0.12, -0.035);
      },
      0.05,
      0.008,
    ),
    m.gunMetalDark,
    0,
    -0.19,
    -0.12,
    0,
    Math.PI / 2,
    0,
  );
  addMesh(
    b,
    fore,
    extrudeGeometry(
      'arc-pistol-grip',
      (s) => {
        s.moveTo(-0.02, 0.03);
        s.lineTo(0.06, 0.03);
        s.lineTo(0.07, -0.13);
        s.lineTo(0.01, -0.14);
        s.lineTo(-0.02, -0.06);
      },
      0.044,
      0.008,
    ),
    m.leatherBrown,
    0,
    -0.22,
    -0.07,
    0,
    Math.PI / 2,
    0,
  );
  addLathe(b, fore, 'arc-pistol-barrel', [[0, 0.02], [0.04, 0.024], [0.13, 0.018], [0.16, 0.014]], m.gunMetal, 0, -0.185, -0.28, -Math.PI / 2, 0, 0, 16);
  addLoft(b, fore, 'arc-pistol-core', latheRings([[-0.01, 0.014], [0.01, 0.019], [0.03, 0.014]]), m.glowArc, 0, -0.175, -0.25, -Math.PI / 2, 0, 0, 12, { shadow: false });
  for (const side of [-1, 1] as const) {
    addSweep(
      b,
      fore,
      `arc-pistol-prong-${side}`,
      [
        [side * 0.025, -0.18, -0.38],
        [side * 0.045, -0.18, -0.46],
        [side * 0.025, -0.18, -0.54],
      ],
      [0.014, 0.012, 0.008, 0.003],
      m.gunMetal,
      0,
      0,
      0,
      0,
      0,
      0,
      10,
      6,
    );
  }
  addLoft(b, fore, 'arc-pistol-coil', latheRings([[-0.01, 0.03], [0, 0.036], [0.01, 0.03]]), m.copper, 0, -0.185, -0.31, Math.PI / 2, 0, 0, 16);
}

// ---------------------------------------------------------------------------
// Exported humanoids
// ---------------------------------------------------------------------------

function buildHumanoid(kind: 'dreg' | 'vandal' | 'captain', b: RigBuilder, g: PartMap): void {
  const cfg = PROFILES[kind];
  const palette = clothMatFor(kind);
  const m = getRealisticMaterials();
  buildTorsoAndHead(b, cfg, palette, g);
  // Arms.
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? g.armL : g.armR;
    const fore = side < 0 ? g.foreL : g.foreR;
    buildArm(b, cfg, palette, arm, fore, side, cfg.upperArm, cfg.foreLen, 1, side > 0 && kind !== 'dreg' ? 'grip' : kind === 'dreg' ? 'grip' : 'grip');
    if (cfg.fourArms) {
      const arm2 = side < 0 ? g.armL2 : g.armR2;
      const fore2 = side < 0 ? g.foreL2 : g.foreR2;
      buildArm(
        b,
        cfg,
        palette,
        arm2,
        fore2,
        side,
        cfg.upper2,
        cfg.fore2,
        cfg.smallArm,
        side < 0 ? (kind === 'vandal' ? 'pistol' : 'claw') : 'claw',
      );
    }
  }
  // Legs.
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? g.legL : g.legR;
    const shin = side < 0 ? g.shinL : g.shinR;
    buildLeg(b, cfg, palette, leg, shin, side);
  }
  // Shoulder pauldrons layered over arms.
  const B = cfg.bulk;
  for (const side of [-1, 1] as const) {
    addPlate(
      b,
      g.torso,
      `pauldron-${kind}-${side}`,
      0.24 * B,
      0.2 * B,
      0.065 * B,
      0.03,
      palette.armor,
      side * (cfg.shoulderW + 0.035),
      cfg.shoulderY + 0.02,
      0,
      0,
      side * (Math.PI / 2),
      side * -0.28,
      {},
      10,
      8,
      0.72,
    );
    addPlate(
      b,
      g.torso,
      `pauldron-top-${kind}-${side}`,
      0.2 * B,
      0.12 * B,
      0.045 * B,
      0.026,
      palette.armor2,
      side * (cfg.shoulderW + 0.015),
      cfg.shoulderY + 0.105,
      0,
      -0.1,
      side * (Math.PI / 2),
      side * -0.15,
      {},
      8,
      5,
      0.8,
    );
    for (let i = -1; i <= 1; i++) {
      if (kind === 'dreg' && i !== 0) continue;
      addSculpt(
        b,
        g.torso,
        `pauldron-bolt-${kind}-${side}-${i}`,
        0.02 * B,
        1,
        [1, 1, 1],
        undefined,
        m.gunMetal,
        side * (cfg.shoulderW + 0.125 * B),
        cfg.shoulderY + 0.06 + i * 0.055 * B,
        i * 0.075 * B,
      );
    }
    // Captain / Vandal shoulder spikes.
    if (kind !== 'dreg') {
      const spike = cfg.shoulderY + 0.15 * B;
      addSweep(
        b,
        g.torso,
        `shoulder-spike-${kind}-${side}`,
        [
          [side * (cfg.shoulderW + 0.08), cfg.shoulderY + 0.07, 0.03],
          [side * (cfg.shoulderW + 0.15), spike, 0.09],
          [side * (cfg.shoulderW + 0.13), spike + 0.09 * B, 0.16],
        ],
        kind === 'captain' ? [0.045, 0.036, 0.022, 0.004] : [0.03, 0.024, 0.015, 0.003],
        m.armorDark,
        0,
        0,
        0,
        0,
        0,
        0,
        12,
        6,
      );
    }
  }
  // Weapons & hand props.
  if (kind === 'dreg') {
    buildDagger(b, g.foreL, -1);
    buildDagger(b, g.foreR, 1);
  } else if (kind === 'vandal') {
    buildWireRifle(b, g);
    buildArcPistol(b, g.foreL2);
  } else {
    buildCaptainCannon(b, g);
    buildArcPistol(b, g.foreL2);
    // Arc shield emitter nodes on chest/shoulders.
    for (const side of [-1, 1] as const) {
      addLoft(b, g.torso, `shield-node-${side}`, latheRings([[0, 0.022], [0.018, 0.03], [0.035, 0.024]]), m.sepiksPurple, side * 0.3 * B, cfg.shoulderY - 0.02, -0.18 * B, -Math.PI / 2, 0, 0, 14);
      addSculpt(b, g.torso, `shield-node-glow-${side}`, 0.026, 2, [1, 1, 0.5], undefined, m.glowArc, side * 0.3 * B, cfg.shoulderY - 0.02, -0.2 * B, 0, 0, 0, { shadow: false });
    }
    addDecal(b, g.torso, m.decalEliksni, 0.34 * B, 0.085 * B, 0, 0.31 * cfg.torsoY, -0.205 * B, 0, 0, 0);
  }
}

function buildCaptainCannon(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const w = g.weapon;
  // Heavy shrapnel cannon: extruded body, lathed barrel, revolving chambers, muzzle brake.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'captain-cannon-body',
      (s) => {
        s.moveTo(-0.3, -0.11);
        s.lineTo(0.1, -0.14);
        s.lineTo(0.36, -0.1);
        s.lineTo(0.4, 0.02);
        s.lineTo(0.28, 0.14);
        s.lineTo(-0.06, 0.17);
        s.lineTo(-0.34, 0.11);
      },
      0.14,
      0.018,
    ),
    m.gunMetalDark,
    0,
    0.0,
    0,
    0,
    Math.PI / 2,
    0,
  );
  // Stock / rear brace.
  addMesh(
    b,
    w,
    extrudeGeometry(
      'captain-cannon-stock',
      (s) => {
        s.moveTo(-0.62, 0.04);
        s.lineTo(-0.55, 0.14);
        s.lineTo(-0.28, 0.16);
        s.lineTo(-0.24, -0.1);
        s.lineTo(-0.58, -0.16);
        const hole = new THREE.Path();
        hole.moveTo(-0.52, 0.06);
        hole.lineTo(-0.32, 0.08);
        hole.lineTo(-0.32, -0.05);
        hole.lineTo(-0.5, -0.09);
        s.holes.push(hole);
      },
      0.1,
      0.015,
    ),
    m.armorDark,
    0,
    0.01,
    0,
    0,
    Math.PI / 2,
    0,
  );
  // Heavy ribbed barrel with wide flared muzzle.
  addLathe(
    b,
    w,
    'captain-cannon-barrel',
    [
      [0, 0.085],
      [0.08, 0.095],
      [0.22, 0.085],
      [0.34, 0.078],
      [0.38, 0.086],
      [0.48, 0.11],
      [0.54, 0.135],
      [0.57, 0.12],
    ],
    m.gunMetalDark,
    0,
    0.015,
    -0.42,
    -Math.PI / 2,
    0,
    0,
    24,
  );
  for (let i = 0; i < 4; i++) {
    addLoft(
      b,
      w,
      `cannon-band-${i}`,
      latheRings([
        [-0.028, 0.094],
        [0, 0.112],
        [0.028, 0.094],
      ]),
      i === 1 ? m.copper : m.armorSteel,
      0,
      0.015,
      -0.46 - i * 0.105,
      Math.PI / 2,
      0,
      0,
      22,
    );
  }
  addLathe(b, w, 'cannon-core', [[0, 0.045], [0.52, 0.04]], m.glowArcSoft, 0, 0.015, -0.42, -Math.PI / 2, 0, 0, 16, { shadow: false });
  // Rotary chamber drum on the side.
  addLathe(
    b,
    w,
    'cannon-drum',
    [
      [-0.085, 0.105],
      [-0.055, 0.13],
      [0.055, 0.13],
      [0.085, 0.105],
    ],
    m.armorSteel,
    0.12,
    0.04,
    0.02,
    Math.PI / 2,
    0,
    0,
    20,
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addLathe(
      b,
      w,
      `cannon-chamber-${i}`,
      [
        [-0.09, 0.019],
        [-0.075, 0.027],
        [0.075, 0.03],
        [0.09, 0.023],
      ],
      m.copper,
      0.12 + Math.sin(a) * 0.075,
      0.04 + Math.cos(a) * 0.075,
      0.02,
      -Math.PI / 2,
      0,
      0,
      12,
    );
  }
  // Top sight/carry rail, grip, trigger guard and ornaments.
  addPlate(b, w, 'cannon-top-rail', 0.3, 0.09, 0.035, 0.024, m.armorSteel, 0, 0.165, 0.1, 0, 0, 0, {}, 10, 5);
  addLathe(b, w, 'cannon-sight', [[0, 0.03], [0.025, 0.036], [0.07, 0.028]], m.gunMetal, 0, 0.21, 0.02, 0, 0, 0, 16);
  addLoft(b, w, 'cannon-sight-lens', latheRings([[0.068, 0.024], [0.075, 0.02]]), m.lens, 0, 0.21, -0.052, 0, 0, 0, 16, { shadow: false });
  addMesh(
    b,
    w,
    extrudeGeometry(
      'cannon-grip',
      (s) => {
        s.moveTo(0.02, 0.02);
        s.lineTo(0.1, 0.02);
        s.lineTo(0.15, -0.08);
        s.lineTo(0.18, -0.18);
        s.lineTo(0.1, -0.19);
        s.lineTo(0.05, -0.08);
      },
      0.075,
      0.014,
    ),
    m.leatherBrown,
    0,
    -0.02,
    0.02,
    0,
    Math.PI / 2,
    0,
  );
  addPlate(b, w, 'cannon-guard', 0.16, 0.045, 0.02, 0.018, m.armorSteel, 0, -0.12, 0.0, 0, 0, 0, {}, 8, 4);
  // Spikes and sigils.
  for (const side of [-1, 1] as const) {
    addSweep(
      b,
      w,
      `cannon-spike-${side}`,
      [
        [side * 0.09, 0.1, -0.12],
        [side * 0.14, 0.19, -0.02],
        [side * 0.13, 0.26, 0.1],
      ],
      [0.04, 0.032, 0.018, 0.003],
      m.armorDark,
      0,
      0,
      0,
      0,
      0,
      0,
      12,
      6,
    );
    hexBolt(b, w, side * 0.095, 0.04, 0.06, 'x', m.gunMetal, 0.016);
  }
  addDecal(b, w, m.decalWarning, 0.18, 0.046, 0.083, 0.04, -0.06, 0, Math.PI / 2, 0);
  addDecal(b, w, m.decalUnitMark, 0.22, 0.055, 0.066, 0.03, 0.34, 0, Math.PI / 2, 0);
}

export function buildDregRealistic(b: RigBuilder, g: PartMap): void {
  buildHumanoid('dreg', b, g);
}
export function buildVandalRealistic(b: RigBuilder, g: PartMap): void {
  buildHumanoid('vandal', b, g);
}
export function buildCaptainRealistic(b: RigBuilder, g: PartMap): void {
  buildHumanoid('captain', b, g);
}

// ---------------------------------------------------------------------------
// Shank: realistic armored hover drone
// ---------------------------------------------------------------------------

export function buildShankRealistic(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const body = g.body;
  // Sculpted central hull.
  addSculpt(
    b,
    body,
    'shank-hull',
    0.36,
    3,
    [1.02, 0.8, 1.28],
    (x, y, z) => [x * (1 - Math.abs(y) * 0.18), y * (1 - Math.abs(z) * 0.12), z],
    m.gunMetalDark,
    0,
    0.02,
    0,
  );
  // Layered curved armor top/side panels.
  addPlate(b, body, 'shank-top-armor', 0.42, 0.26, 0.1, 0.03, m.armorDark, 0, 0.25, 0.02, Math.PI / 2, 0, 0, {}, 12, 8, 0.8);
  addPlate(b, body, 'shank-belly', 0.38, 0.24, 0.075, 0.028, m.armorDark, 0, -0.21, 0.04, -Math.PI / 2, 0, 0, {}, 10, 8, 0.8);
  for (const side of [-1, 1] as const) {
    addPlate(b, body, `shank-side-${side}`, 0.26, 0.34, 0.075, 0.028, m.armorSteel, side * 0.32, 0.02, 0.02, 0, side * (Math.PI / 2), 0, {}, 10, 8, 0.8);
    addPlate(b, body, `shank-side-trim-${side}`, 0.14, 0.22, 0.035, 0.02, m.sepiksPurple, side * 0.36, 0.03, 0.02, 0, side * (Math.PI / 2), 0, {}, 8, 6);
    hexBolt(b, body, side * 0.385, 0.06, 0.08, 'x', m.gunMetal, 0.015);
    hexBolt(b, body, side * 0.385, 0.03, -0.06, 'x', m.gunMetal, 0.015);
  }
  // Front optical sensor housing.
  addLathe(
    b,
    body,
    'shank-eye-housing',
    [
      [-0.02, 0.19],
      [0.04, 0.215],
      [0.13, 0.2],
      [0.17, 0.16],
      [0.18, 0.13],
    ],
    m.gunMetalDark,
    0,
    0.02,
    -0.3,
    -Math.PI / 2,
    0,
    0,
    24,
  );
  addLoft(b, body, 'shank-eye-bezel', latheRings([[-0.025, 0.14], [0, 0.162], [0.02, 0.14]]), m.armorSteel, 0, 0.02, -0.47, -Math.PI / 2, 0, 0, 22);
  addSculpt(b, body, 'shank-eye-lens', 0.135, 3, [1, 1, 0.55], undefined, m.lens, 0, 0.02, -0.485, 0, 0, 0, { shadow: false });
  addSculpt(b, body, 'shank-eye-core', 0.065, 2, [1, 1, 0.45], undefined, m.glowArc, 0, 0.02, -0.535, 0, 0, 0, { shadow: false });
  addLoft(b, body, 'shank-eye-ring', latheRings([[-0.012, 0.12], [0, 0.14], [0.012, 0.12]]), m.glowArcSoft, 0, 0.02, -0.5, -Math.PI / 2, 0, 0, 22, { shadow: false });
  // Small paired sensor lenses.
  for (const side of [-1, 1] as const) {
    addSculpt(b, body, `shank-sensor-lens-${side}`, 0.032, 2, [1, 1, 0.5], undefined, m.glowArc, side * 0.115, 0.125, -0.42, 0, 0, 0, { shadow: false });
  }
  // Four armored thruster wings with ducted fans.
  const wings: Array<{ side: -1 | 1; y: number; z: number; ry: number; rz: number; len: number; scale: number }> = [
    { side: -1, y: 0.15, z: 0.02, ry: -0.32, rz: -0.2, len: 0.62, scale: 1 },
    { side: 1, y: 0.15, z: 0.02, ry: 0.32, rz: 0.2, len: 0.62, scale: 1 },
    { side: -1, y: -0.1, z: 0.18, ry: -0.55, rz: 0.22, len: 0.5, scale: 0.85 },
    { side: 1, y: -0.1, z: 0.18, ry: 0.55, rz: -0.22, len: 0.5, scale: 0.85 },
  ];
  for (const w of wings) {
    const tipX = w.side * (0.35 + w.len * 0.68);
    addPlate(b, body, `shank-wing-${w.side}-${w.y}`, w.len, 0.22 * w.scale, 0.075, 0.032, m.armorSteel, w.side * (0.34 + w.len * 0.34), w.y, w.z, 0, w.ry, w.rz, {}, 12, 6, 0.5);
    addPlate(b, body, `shank-wing-inner-${w.side}-${w.y}`, w.len * 0.72, 0.14 * w.scale, 0.04, 0.024, m.sepiksPurple, w.side * (0.34 + w.len * 0.3), w.y + 0.025, w.z - 0.04, 0.1, w.ry, w.rz, {}, 10, 5, 0.62);
    // Wing strut.
    addSweep(
      b,
      body,
      `shank-strut-${w.side}-${w.y}`,
      [
        [w.side * 0.25, w.y * 0.5, w.z],
        [w.side * 0.48, w.y, w.z],
        [w.side * 0.65, w.y, w.z],
      ],
      [0.035, 0.03, 0.026, 0.022],
      m.gunMetalDark,
      0,
      0,
      0,
      0,
      0,
      0,
      12,
      6,
    );
    // Ducted fan thruster ring + hub + blades + glow.
    const fx = tipX;
    const fy = w.y + (w.scale < 1 ? -0.02 : 0.02);
    const fz = w.z + (w.side < 0 ? -0.03 : -0.03);
    addMesh(b, body, new THREE.TorusGeometry(0.13 * w.scale, 0.032 * w.scale, 10, 24), m.gunMetalDark, fx, fy, fz, 0, 0, 0);
    addMesh(b, body, new THREE.TorusGeometry(0.1 * w.scale, 0.012 * w.scale, 8, 24), m.armorSteel, fx, fy, fz, 0, 0, 0);
    addLoft(b, body, `shank-fan-hub-${w.side}-${w.y}`, latheRings([[-0.04, 0.03 * w.scale], [0, 0.045 * w.scale], [0.04, 0.03 * w.scale]]), m.gunMetal, fx, fy, fz, Math.PI / 2, 0, 0, 14);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      addPlate(b, body, `shank-fan-blade-${w.side}-${w.y}-${k}`, 0.09 * w.scale, 0.035 * w.scale, 0.012, 0.012, m.armorDark, fx + Math.cos(a) * 0.045 * w.scale, fy + Math.sin(a) * 0.045 * w.scale, fz, 0, 0, a, {}, 5, 4);
    }
    addSculpt(b, body, `shank-fan-glow-${w.side}-${w.y}`, 0.062 * w.scale, 2, [1, 1, 0.4], undefined, m.glowArcSoft, fx, fy, fz + 0.02, 0, 0, 0, { shadow: false });
    hexBolt(b, body, fx, fy + 0.16 * w.scale, fz, 'y', m.gunMetal, 0.016 * w.scale);
  }
  // Twin under-slung cannons.
  for (const side of [-1, 1] as const) {
    addLathe(
      b,
      body,
      `shank-cannon-${side}`,
      [
        [0, 0.05],
        [0.06, 0.068],
        [0.14, 0.066],
        [0.2, 0.058],
        [0.46, 0.052],
        [0.52, 0.064],
        [0.56, 0.055],
      ],
      m.gunMetalDark,
      side * 0.24,
      -0.26,
      -0.22,
      -Math.PI / 2,
      0,
      0,
      20,
    );
    for (let i = 0; i < 3; i++) {
      addLoft(b, body, `shank-cannon-ring-${side}-${i}`, latheRings([[-0.02, 0.062], [0, 0.076], [0.02, 0.062]]), i === 0 ? m.copper : m.armorSteel, side * 0.24, -0.26, -0.34 - i * 0.11, Math.PI / 2, 0, 0, 18);
    }
    addLoft(b, body, `shank-cannon-coil-${side}`, latheRings([[-0.01, 0.045], [0, 0.052], [0.01, 0.045]]), m.glowArc, side * 0.24, -0.26, -0.54, Math.PI / 2, 0, 0, 16, { shadow: false });
    addSculpt(b, body, `shank-cannon-muzzle-${side}`, 0.044, 2, [1, 1, 0.5], undefined, m.glowArc, side * 0.24, -0.26, -0.7, 0, 0, 0, { shadow: false });
    // Ammo feed hose from hull to cannon.
    addSweep(
      b,
      body,
      `shank-feed-${side}`,
      [
        [side * 0.16, -0.13, -0.05],
        [side * 0.24, -0.2, -0.1],
        [side * 0.26, -0.25, -0.26],
        [side * 0.24, -0.26, -0.36],
      ],
      [0.024, 0.028, 0.026, 0.024, 0.02],
      m.rubber,
      0,
      0,
      0,
      0,
      0,
      0,
      16,
      6,
      { shadow: false },
    );
  }
  // Top antenna, tail stabilizer and rear vents.
  addSweep(
    b,
    body,
    'shank-antenna',
    [
      [0.12, 0.25, 0.16],
      [0.14, 0.4, 0.2],
      [0.13, 0.56, 0.24],
    ],
    [0.017, 0.013, 0.009, 0.004],
    m.gunMetal,
    0,
    0,
    0,
    0,
    0,
    0,
    12,
    6,
  );
  addSculpt(b, body, 'shank-antenna-tip', 0.024, 2, [1, 1, 1], undefined, m.glowArc, 0.13, 0.58, 0.25, 0, 0, 0, { shadow: false });
  addPlate(b, body, 'shank-tail-fin', 0.12, 0.22, 0.04, 0.024, m.armorDark, 0, 0.12, 0.42, -0.55, 0, 0, {}, 8, 6, 0.6);
  addLathe(b, body, 'shank-rear-vent', [[0, 0.1], [0.06, 0.14], [0.1, 0.12]], m.gunMetalDark, 0, 0.02, 0.42, Math.PI / 2, 0, 0, 18);
  for (let i = 0; i < 4; i++) {
    addLoft(b, body, `shank-rear-vent-glow-${i}`, latheRings([[-0.006, 0.022], [0.006, 0.026]]), m.glowArcSoft, (i - 1.5) * 0.045, 0.02, 0.48, Math.PI / 2, 0, 0, 10, { shadow: false });
  }
  addDecal(b, body, m.decalWarning, 0.17, 0.044, 0.2, 0.16, 0.2, -0.1, Math.PI / 4, -0.3);
  addDecal(b, body, m.decalEliksni, 0.17, 0.044, -0.2, 0.15, 0.22, -0.1, -Math.PI / 4, 0.3);
}

// ---------------------------------------------------------------------------
// Sepiks Prime: upgraded curved mechanical Servitor
// ---------------------------------------------------------------------------

export function buildSepiksRealistic(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const core = g.core;

  // Inner glowing machinery core and high-detail shell.
  addSculpt(b, core, 'sepiks-core', 0.79, 4, [1, 1, 1], undefined, m.sepiksCoreGlow, 0, 0, 0, 0, 0, 0, {});
  // Two shell layers: inner dark base plating + outer purple armor plates with gaps.
  const plateCount = 8;
  for (let i = 0; i < plateCount; i++) {
    const phiStart = (i / plateCount) * Math.PI * 2 + 0.045;
    const phiLen = (Math.PI * 2) / plateCount - 0.09;
    const upper = i % 2 === 0;
    addMesh(
      b,
      core,
      b.geo(`sepiks-shell-inner-${i}`, () => new THREE.SphereGeometry(0.885, 16, 12, phiStart + 0.05, phiLen - 0.1, 0.25, Math.PI - 0.5)),
      m.sepiksDark,
      0,
      0,
      0,
    );
    addMesh(
      b,
      core,
      b.geo(`sepiks-shell-outer-${i}`, () => new THREE.SphereGeometry(0.935, 16, 12, phiStart, phiLen, 0.38, Math.PI - 0.76)),
      upper ? m.sepiksPurple : m.gunMetal,
      0,
      0,
      0,
    );
    // Reinforced plate edge bolts.
    const phiMid = phiStart + phiLen * 0.5;
    for (let k = 0; k < 3; k++) {
      const theta = 0.62 + k * 0.82;
      const r = 0.955;
      hexBolt(
        b,
        core,
        Math.sin(theta) * Math.sin(phiMid) * r,
        Math.cos(theta) * r,
        Math.sin(theta) * Math.cos(phiMid) * r,
        'z',
        m.armorSteel,
        0.013,
      );
    }
  }
  // Glowing seams between shell segments.
  for (let i = 0; i < plateCount; i++) {
    const phi = (i / plateCount) * Math.PI * 2 + 0.02;
    addSweep(
      b,
      core,
      `sepiks-seam-${i}`,
      [
        [Math.sin(0.36) * Math.sin(phi) * 0.925, Math.cos(0.36) * 0.925, Math.sin(0.36) * Math.cos(phi) * 0.925],
        [Math.sin(Math.PI / 2) * Math.sin(phi) * 0.93, 0, Math.sin(Math.PI / 2) * Math.cos(phi) * 0.93],
        [Math.sin(Math.PI - 0.36) * Math.sin(phi) * 0.91, Math.cos(Math.PI - 0.36) * 0.91, Math.sin(Math.PI - 0.36) * Math.cos(phi) * 0.91],
      ],
      [0.008, 0.011, 0.008],
      m.glowVoid,
      0,
      0,
      0,
      0,
      0,
      0,
      16,
      5,
      { shadow: false },
    );
  }
  // Structural rings / gyroscope bands with clamps.
  addMesh(b, core, new THREE.TorusGeometry(0.98, 0.035, 10, 48), m.gunMetalDark, 0, 0.13, 0, Math.PI / 2, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.965, 0.024, 8, 48), m.armorSteel, 0, -0.32, 0, Math.PI / 2, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.97, 0.016, 8, 48), m.glowVoid, 0, 0.13, 0, Math.PI / 2, 0, 0, { shadow: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    addPillow(b, core, 0.16, 0.13, 0.11, 0.035, i % 2 === 0 ? m.sepiksPurple : m.sepiksDark, Math.sin(a) * 0.88, 0.13, Math.cos(a) * 0.88, 0, a, 0);
    hexBolt(b, core, Math.sin(a) * 1.04, 0.13, Math.cos(a) * 1.04, 'y', m.armorSteel, 0.022);
  }
  // Top cap: lathed collar, vent ring, sensor dome, antenna.
  addLathe(
    b,
    core,
    'sepiks-top-cap',
    [
      [0.72, 0.62],
      [0.83, 0.58],
      [0.93, 0.5],
      [1.02, 0.46],
      [1.08, 0.34],
      [1.12, 0.23],
      [1.13, 0.12],
    ],
    m.sepiksDark,
    0,
    0,
    0,
    0,
    0,
    0,
    32,
  );
  addMesh(b, core, new THREE.TorusGeometry(0.54, 0.035, 10, 40), m.sepiksPurple, 0, 0.94, 0, Math.PI / 2, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.45, 0.018, 8, 36), m.glowVoid, 0, 1.03, 0, Math.PI / 2, 0, 0, { shadow: false });
  addLathe(b, core, 'sepiks-sensor-mast', [[0, 0.12], [0.05, 0.14], [0.14, 0.11], [0.2, 0.09]], m.gunMetalDark, 0, 1.11, 0, 0, 0, 0, 24);
  addLoft(b, core, 'sepiks-sensor-dome', latheRings([[0, 0.12], [0.03, 0.125], [0.1, 0.1], [0.14, 0.06]]), m.lens, 0, 1.31, 0, 0, 0, 0, 22);
  addSweep(
    b,
    core,
    'sepiks-antenna',
    [
      [-0.24, 1.0, 0.12],
      [-0.33, 1.18, 0.16],
      [-0.38, 1.42, 0.2],
    ],
    [0.02, 0.014, 0.009, 0.004],
    m.gunMetal,
    0,
    0,
    0,
    0,
    0,
    0,
    14,
    6,
  );
  addSculpt(b, core, 'sepiks-antenna-tip', 0.035, 2, [1, 1, 1], undefined, m.glowVoidSoft, -0.38, 1.44, 0.2, 0, 0, 0, { shadow: false });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPlate(b, core, `sepiks-top-petal-${i}`, 0.14, 0.1, 0.04, 0.024, i % 2 === 0 ? m.sepiksPurple : m.gunMetal, Math.sin(a) * 0.43, 0.94, Math.cos(a) * 0.43, 0.5, a, 0, {}, 7, 5);
  }
  // Bottom manifold + hover pods.
  addLathe(
    b,
    core,
    'sepiks-bottom-cap',
    [
      [-0.72, 0.62],
      [-0.85, 0.56],
      [-0.94, 0.46],
      [-1.0, 0.34],
      [-1.04, 0.22],
    ],
    m.sepiksDark,
    0,
    0,
    0,
    0,
    0,
    0,
    30,
  );
  addMesh(b, core, new THREE.TorusGeometry(0.54, 0.035, 10, 40), m.armorSteel, 0, -0.93, 0, Math.PI / 2, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.36, 0.018, 8, 32), m.glowVoid, 0, -0.99, 0, Math.PI / 2, 0, 0, { shadow: false });
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * 0.55 + i * Math.PI * 0.45;
    const px = Math.sin(a) * 0.72;
    const pz = Math.cos(a) * 0.72;
    addLathe(
      b,
      core,
      `sepiks-hover-pod-${i}`,
      [
        [-0.14, 0.09],
        [-0.02, 0.135],
        [0.14, 0.115],
        [0.24, 0.08],
      ],
      m.gunMetalDark,
      px,
      -0.58,
      pz,
      0.24,
      0,
      -a * 0.2,
      20,
    );
    addLathe(b, core, `sepiks-hover-glow-${i}`, [[0, 0.085], [0.03, 0.1], [0.05, 0.06]], m.glowVoidSoft, px, -0.74, pz, 0.24, 0, -a * 0.2, 18, { shadow: false });
    addMesh(b, core, new THREE.TorusGeometry(0.145, 0.028, 8, 24), m.sepiksPurple, px, -0.66, pz, 0.24, 0, -a * 0.2);
  }
  // Front eye assembly: lathed cowl, layered petal plates, bezel rings and lens fins.
  addLathe(
    b,
    core,
    'sepiks-eye-cowl',
    [
      [-0.7, 0.5],
      [-0.78, 0.46],
      [-0.86, 0.42],
      [-0.92, 0.39],
      [-0.96, 0.36],
    ],
    m.sepiksDark,
    0,
    0,
    0,
    Math.PI / 2,
    0,
    0,
    32,
  );
  addMesh(b, core, new THREE.TorusGeometry(0.46, 0.06, 12, 44), m.armorSteel, 0, 0, -0.86, 0, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.35, 0.036, 10, 40), m.gunMetalDark, 0, 0, -0.93, 0, 0, 0);
  addMesh(b, core, new THREE.TorusGeometry(0.305, 0.022, 8, 40), m.glowVoid, 0, 0, -0.95, 0, 0, 0, { shadow: false });
  addMesh(b, core, new THREE.TorusGeometry(0.5, 0.022, 8, 44), m.glowVoidSoft, 0, 0, -0.78, 0, 0, 0, { shadow: false });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.sin(a) * 0.48;
    const y = Math.cos(a) * 0.48;
    addPlate(b, core, `sepiks-eye-petal-${i}`, 0.16, 0.25, 0.075, 0.032, i % 2 === 0 ? m.sepiksPurple : m.sepiksDark, x, y, -0.76, 0, 0, -a, {}, 8, 8, 0.55);
    hexBolt(b, core, Math.sin(a) * 0.52, Math.cos(a) * 0.52, -0.86, 'z', m.armorSteel, 0.022, 0.028);
    addPlate(b, core, `sepiks-iris-${i}`, 0.05, 0.13, 0.035, 0.02, m.gunMetal, Math.sin(a + Math.PI / 10) * 0.38, Math.cos(a + Math.PI / 10) * 0.38, -0.93, 0, 0, -(a + Math.PI / 10), {}, 5, 5, 0.6);
  }
  // Brow and chin cowls.
  addPlate(b, core, 'sepiks-brow', 0.56, 0.2, 0.09, 0.04, m.sepiksPurple, 0, 0.43, -0.68, 0.42, 0, 0, {}, 12, 6);
  addPlate(b, core, 'sepiks-brow-trim', 0.4, 0.075, 0.035, 0.024, m.armorSteel, 0, 0.54, -0.74, 0.35, 0, 0, {}, 10, 4);
  addPlate(b, core, 'sepiks-jaw', 0.5, 0.22, 0.085, 0.036, m.sepiksDark, 0, -0.44, -0.66, -0.4, 0, 0, {}, 12, 6);
  addPlate(b, core, 'sepiks-jaw-trim', 0.32, 0.085, 0.03, 0.022, m.gunMetal, 0, -0.56, -0.71, -0.35, 0, 0, {}, 10, 4);
  // Side sensor pods with curved armor and vents.
  for (const side of [-1, 1] as const) {
    addSculpt(b, core, `sepiks-pod-${side}`, 0.22, 3, [0.62, 1.3, 0.95], undefined, m.sepiksDark, side * 0.86, 0.02, 0.02);
    addPlate(b, core, `sepiks-pod-armor-${side}`, 0.26, 0.36, 0.08, 0.03, m.sepiksPurple, side * 0.94, 0.03, -0.02, 0, side * (Math.PI / 2), 0, {}, 10, 8);
    for (let k = 0; k < 3; k++) {
      addPillow(b, core, 0.035, 0.08, 0.2, 0.012, m.glowVoidSoft, side * 0.985, -0.05 - k * 0.08, 0.02, 0, 0, 0, { shadow: false });
    }
    addSweep(
      b,
      core,
      `sepiks-pod-antenna-${side}`,
      [
        [side * 0.82, 0.28, 0.1],
        [side * 0.95, 0.42, 0.14],
        [side * 0.98, 0.58, 0.2],
      ],
      [0.024, 0.017, 0.011, 0.004],
      m.gunMetal,
      0,
      0,
      0,
      0,
      0,
      0,
      12,
      6,
    );
    addSculpt(b, core, `sepiks-pod-light-${side}`, 0.03, 2, [1, 1, 1], undefined, m.glowVoidSoft, side * 0.98, 0.6, 0.21, 0, 0, 0, { shadow: false });
    hexBolt(b, core, side * 1.0, 0.18, 0.0, 'x', m.armorSteel, 0.025);
    hexBolt(b, core, side * 1.0, -0.12, 0.0, 'x', m.armorSteel, 0.02);
  }
  // Hanging cable bundles with metal clamps and glowing tips.
  const cables: Array<[Rgb3, Rgb3, Rgb3, number, THREE.Material]> = [
    [[-0.3, -0.95, 0.15], [-0.37, -1.25, 0.19], [-0.28, -1.48, 0.14], 0.034, m.rubber],
    [[0.3, -0.95, 0.15], [0.38, -1.2, 0.2], [0.31, -1.44, 0.17], 0.034, m.rubber],
    [[0.0, -0.99, -0.18], [0.02, -1.28, -0.23], [0.0, -1.56, -0.16], 0.03, m.copper],
    [[-0.14, -0.96, 0.33], [-0.18, -1.18, 0.42], [-0.11, -1.36, 0.4], 0.022, m.rubber],
    [[0.15, -0.96, 0.33], [0.2, -1.2, 0.43], [0.17, -1.33, 0.38], 0.022, m.rubber],
    [[-0.5, -0.82, -0.02], [-0.58, -1.0, -0.03], [-0.52, -1.17, -0.01], 0.026, m.rubber],
    [[0.5, -0.82, -0.02], [0.59, -1.0, -0.04], [0.55, -1.15, 0.0], 0.026, m.rubber],
    [[0.17, -0.95, -0.27], [0.24, -1.2, -0.32], [0.18, -1.42, -0.25], 0.024, m.rubber],
  ];
  cables.forEach(([p0, p1, p2, radius, mat], index) => {
    addSweep(
      b,
      core,
      `sepiks-cable-${index}`,
      [p0, p1, p2],
      [radius * 1.15, radius, radius * 0.9, radius * 0.7],
      mat,
      0,
      0,
      0,
      0,
      0,
      0,
      20,
      6,
    );
    addLathe(b, core, `sepiks-cable-clamp-${index}`, [[0, radius * 1.6], [0.04, radius * 1.75], [0.08, radius * 1.6]], m.armorSteel, p0[0], p0[1] - 0.07, p0[2], 0, 0, 0, 12);
    addLathe(b, core, `sepiks-cable-mid-${index}`, [[0, radius * 1.25], [0.028, radius * 1.4], [0.055, radius * 1.25]], m.gunMetal, p1[0], p1[1] - 0.02, p1[2], 0, 0, 0, 10);
    addSculpt(b, core, `sepiks-cable-tip-${index}`, radius * 0.9, 2, [1, 1, 1], undefined, index % 4 === 0 ? m.glowVoid : m.glowVoidSoft, p2[0], p2[1] - 0.025, p2[2], 0, 0, 0, { shadow: false });
  });
  // Service panels, vents, bolts and decals.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    addPlate(b, core, `sepiks-service-${i}`, 0.16, 0.22, 0.04, 0.026, m.sepiksDark, Math.sin(a) * 0.93, -0.14, Math.cos(a) * 0.93, 0, a, 0, {}, 8, 6);
    hexBolt(b, core, Math.sin(a) * 0.96, -0.07, Math.cos(a) * 0.96, 'z', m.armorSteel, 0.017);
    hexBolt(b, core, Math.sin(a) * 0.96, -0.21, Math.cos(a) * 0.96, 'z', m.armorSteel, 0.017);
  }
  addDecal(b, core, m.decalUnitMark, 0.34, 0.085, 0.4, -0.18, -0.82, 0, -0.45, 0.35);
  addDecal(b, core, m.decalWarning, 0.26, 0.065, -0.56, 0.16, -0.68, 0, -1.15, -0.3);
  void g.eye;
}
