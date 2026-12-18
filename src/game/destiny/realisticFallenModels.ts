import * as THREE from 'three';
import type { RigBuilder } from '../zombieCharacterKit';
import {
  chamferBox,
  extrudeGeometry,
  getRealisticMaterials,
  tubeGeometry,
} from '../realisticKit';

type PartMap = Record<string, THREE.Group>;
type MeshOpts = Parameters<RigBuilder['mesh']>[9];

function rb(
  b: RigBuilder,
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
  radius = 0.012,
): THREE.Mesh {
  return b.mesh(parent, chamferBox(w, h, d, radius), mat, x, y, z, rx, ry, rz, opts);
}

function rcyl(
  b: RigBuilder,
  parent: THREE.Object3D,
  rTop: number,
  rBottom: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
  seg = 18,
): THREE.Mesh {
  return b.cyl(parent, rTop, rBottom, h, mat, x, y, z, rx, ry, rz, opts, seg);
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
  rcyl(b, parent, r, r, len, mat, x, y, z, rx, 0, rz, { shadow: false }, 6);
}

function tube(
  b: RigBuilder,
  parent: THREE.Object3D,
  key: string,
  points: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  opts: MeshOpts = {},
): THREE.Mesh {
  return b.mesh(parent, tubeGeometry(key, points, radius, 18, 5), mat, x, y, z, rx, ry, rz, opts);
}

function decal(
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

// ---------------------------------------------------------------------------
// Vandal: realistic House of Devils / Eliksni shock trooper
// ---------------------------------------------------------------------------

export function buildVandalRealistic(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const torso = g.torso;
  const head = g.head;
  const cape = g.cape;
  const weapon = g.weapon;

  // ---- Torso under-suit + layered chest armor ----
  rb(b, torso, 0.43, 0.48, 0.26, m.clothDark, 0, 0.19, 0);
  rb(b, torso, 0.36, 0.19, 0.22, m.clothOlive, 0, -0.02, 0.01);
  // Ribbed abdomen plates.
  for (let i = 0; i < 3; i++) {
    rb(b, torso, 0.3 - i * 0.02, 0.058, 0.075, i === 1 ? m.armorDark : m.armorSteel, 0, 0.115 - i * 0.06, -0.145, 0.08, 0, 0, {}, 0.01);
  }
  // Main chest plate layers.
  rb(b, torso, 0.37, 0.26, 0.085, m.armorSteel, 0, 0.3, -0.135, 0.05, 0, 0, {}, 0.018);
  rb(b, torso, 0.31, 0.095, 0.095, m.armorDark, 0, 0.425, -0.11, -0.08, 0, 0, {}, 0.014);
  rb(b, torso, 0.13, 0.17, 0.035, m.armorSteel, 0, 0.32, -0.19, 0.06, 0, 0, {}, 0.01);
  rb(b, torso, 0.09, 0.085, 0.04, m.gunMetalDark, 0, 0.285, -0.205);
  // Chest reactor / arc cell.
  rcyl(b, torso, 0.036, 0.036, 0.02, m.gunMetal, 0, 0.295, -0.228, Math.PI / 2, 0, 0, {}, 18);
  rcyl(b, torso, 0.024, 0.024, 0.024, m.glowArc, 0, 0.295, -0.236, Math.PI / 2, 0, 0, { shadow: false }, 16);
  for (const side of [-1, 1] as const) {
    rb(b, torso, 0.085, 0.19, 0.1, m.armorDark, side * 0.185, 0.28, -0.075, 0, side * 0.25, side * -0.12, {}, 0.014);
    rb(b, torso, 0.07, 0.12, 0.075, m.armorSteel, side * 0.195, 0.18, -0.095, 0, side * 0.3, side * -0.08, {}, 0.01);
    hexBolt(b, torso, side * 0.205, 0.32, -0.13, 'x', m.gunMetal, 0.011);
    hexBolt(b, torso, side * 0.205, 0.24, -0.135, 'x', m.gunMetal, 0.01);
  }
  // Diagonal leather bandolier with buckles and small arc cell canister.
  rb(b, torso, 0.075, 0.43, 0.03, m.leatherBrown, 0.02, 0.25, -0.175, 0, 0, 0.56, {}, 0.008);
  rb(b, torso, 0.045, 0.05, 0.025, m.gunMetal, 0.13, 0.39, -0.185, 0, 0, 0.56, {}, 0.006);
  rcyl(b, torso, 0.036, 0.036, 0.13, m.gunMetal, 0.17, 0.13, -0.165, 0, 0, 0.12, {}, 14);
  rcyl(b, torso, 0.026, 0.026, 0.02, m.glowArcSoft, 0.185, 0.198, -0.165, 0, 0, 0.12, { shadow: false }, 12);
  // Heavy belt with pouches, ether vials and buckle.
  rb(b, torso, 0.47, 0.075, 0.31, m.leatherBrown, 0, 0.005, 0.01, 0, 0, 0, {}, 0.014);
  rb(b, torso, 0.095, 0.085, 0.035, m.gunMetal, 0, 0.0, -0.172, 0, 0, 0, {}, 0.008);
  for (const side of [-1, 1] as const) {
    rb(b, torso, 0.105, 0.105, 0.08, m.leatherBrown, side * 0.19, -0.045, -0.085, 0.08, side * -0.15, 0, {}, 0.012);
    rb(b, torso, 0.082, 0.03, 0.06, m.clothDark, side * 0.19, 0.008, -0.088, 0.08, side * -0.15, 0, {}, 0.008);
    rcyl(b, torso, 0.026, 0.026, 0.095, m.gunMetal, side * 0.14, 0.045, 0.145, 0.15, 0, side * -0.1, {}, 12);
    rcyl(b, torso, 0.019, 0.019, 0.02, m.glowArcSoft, side * 0.14, 0.1, 0.152, 0.15, 0, side * -0.1, { shadow: false }, 10);
  }
  // Backpack: ether tanks, breather unit, hoses and thruster vents.
  rb(b, torso, 0.28, 0.31, 0.15, m.armorDark, 0, 0.27, 0.19, 0.04, 0, 0, {}, 0.02);
  rb(b, torso, 0.22, 0.12, 0.075, m.gunMetalDark, 0, 0.36, 0.255, 0.08, 0, 0, {}, 0.014);
  for (const side of [-1, 1] as const) {
    rcyl(b, torso, 0.052, 0.054, 0.3, m.gunMetal, side * 0.105, 0.25, 0.27, 0.08, 0, 0, {}, 18);
    rcyl(b, torso, 0.056, 0.056, 0.045, m.armorSteel, side * 0.105, 0.39, 0.285, 0.08, 0, 0, {}, 16);
    rcyl(b, torso, 0.033, 0.033, 0.03, m.glowArcSoft, side * 0.105, 0.325, 0.335, Math.PI / 2, 0, 0, { shadow: false }, 12);
    rcyl(b, torso, 0.045, 0.045, 0.045, m.gunMetalDark, side * 0.105, 0.1, 0.285, 0.08, 0, 0, {}, 14);
    // Hoses looping from backpack to collar.
    tube(
      b,
      torso,
      `vandal-pack-hose-${side}`,
      [
        [side * 0.11, 0.36, 0.27],
        [side * 0.17, 0.42, 0.2],
        [side * 0.16, 0.48, 0.08],
        [side * 0.1, 0.49, -0.02],
      ],
      0.017,
      m.rubber,
      0,
      0,
      0,
      0,
      0,
      0,
      { shadow: false },
    );
    // Backpack thruster nozzles.
    rcyl(b, torso, 0.038, 0.052, 0.1, m.gunMetalDark, side * 0.14, 0.12, 0.28, 0.25, 0, side * -0.15, {}, 16);
    rcyl(b, torso, 0.04, 0.04, 0.02, m.glowArc, side * 0.14, 0.07, 0.28, 0.25, 0, side * -0.15, { shadow: false }, 14);
    // Pack bolts.
    hexBolt(b, torso, side * 0.085, 0.4, 0.29, 'z', m.armorSteel, 0.01);
  }
  // Rear pack antenna.
  rcyl(b, torso, 0.008, 0.012, 0.3, m.gunMetal, -0.18, 0.47, 0.2, 0.1, 0, 0.16, { shadow: false }, 8);
  rb(b, torso, 0.028, 0.045, 0.028, m.gunMetalDark, -0.182, 0.63, 0.218, 0.1, 0, 0.16);

  // ---- Tattered layered cape ----
  const capeShape = (s: THREE.Shape) => {
    s.moveTo(-0.28, 0.22);
    s.lineTo(0.28, 0.22);
    s.lineTo(0.33, 0.04);
    s.lineTo(0.29, -0.16);
    s.lineTo(0.34, -0.35);
    s.lineTo(0.24, -0.44);
    s.lineTo(0.18, -0.68);
    s.lineTo(0.07, -0.53);
    s.lineTo(-0.02, -0.72);
    s.lineTo(-0.12, -0.5);
    s.lineTo(-0.23, -0.6);
    s.lineTo(-0.27, -0.33);
    s.lineTo(-0.34, -0.12);
    s.lineTo(-0.3, 0.08);
  };
  b.mesh(
    cape,
    extrudeGeometry('vandal-cape-main', capeShape, 0.02, 0.006),
    m.clothMaroon,
    0,
    -0.28,
    0.085,
    0.16,
    0,
    0,
    {},
  );
  // Inner ragged under-layer.
  const underShape = (s: THREE.Shape) => {
    s.moveTo(-0.22, 0.15);
    s.lineTo(0.23, 0.15);
    s.lineTo(0.25, -0.14);
    s.lineTo(0.17, -0.42);
    s.lineTo(0.06, -0.3);
    s.lineTo(-0.04, -0.5);
    s.lineTo(-0.14, -0.33);
    s.lineTo(-0.25, -0.4);
    s.lineTo(-0.27, -0.14);
  };
  b.mesh(
    cape,
    extrudeGeometry('vandal-cape-under', underShape, 0.016, 0.004),
    m.clothDark,
    0,
    -0.26,
    0.06,
    0.14,
    0,
    0,
    {},
  );
  // Shoulder mantle / hood wrap.
  rb(b, torso, 0.5, 0.085, 0.3, m.clothDark, 0, 0.42, 0.01, 0.05, 0, 0, {}, 0.025);
  rb(b, torso, 0.58, 0.065, 0.22, m.clothMaroon, 0, 0.455, 0.07, 0.18, 0, 0, {}, 0.02);
  // Back plate above cape and Eliksni sigil.
  rb(b, torso, 0.4, 0.18, 0.055, m.armorDark, 0, 0.23, -0.155, 0.05, Math.PI, 0, {}, 0.012);
  rb(b, torso, 0.27, 0.055, 0.03, m.armorSteel, 0, 0.31, -0.19, 0.05, Math.PI, 0, {}, 0.008);
  decal(b, torso, m.decalEliksni, 0.27, 0.068, 0, 0.17, -0.187, 0, Math.PI, 0.03);
  // Cape shoulder clasps.
  for (const side of [-1, 1] as const) {
    rb(b, cape, 0.07, 0.055, 0.035, m.gunMetal, side * 0.22, 0.04, 0.105, 0, 0, side * 0.1, {}, 0.008);
    hexBolt(b, cape, side * 0.22, 0.04, 0.125, 'z', m.armorSteel, 0.012);
  }
  // Emblem on cape back.
  decal(b, cape, m.decalEliksni, 0.26, 0.066, 0, -0.36, 0.113, 0.16, 0, 0);

  // ---- Head: cowl, helmet, four eyes, rebreather, horns ----
  rb(b, head, 0.12, 0.13, 0.13, m.clothDark, 0, -0.18, 0.01, 0.15, 0, 0, {}, 0.03);
  b.sphere(head, 0.19, m.clothDark, 0, 0, 0.015, 1.02, 1.02, 0.98, {}, 24, 16);
  // Helmet crown: curved plate cap and rear skull plate.
  b.mesh(
    head,
    b.geo('vandal-helm-cap', () => new THREE.SphereGeometry(0.215, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    m.armorDark,
    0,
    0.02,
    0.01,
    0.12,
    0,
    0,
    {},
  );
  rb(b, head, 0.26, 0.065, 0.22, m.armorSteel, 0, 0.125, 0.025, 0.08, 0, 0, {}, 0.018);
  rb(b, head, 0.31, 0.075, 0.08, m.armorSteel, 0, 0.095, 0.145, 0.05, 0, 0, {}, 0.014);
  // Angular faceplate and cheek guards.
  rb(b, head, 0.27, 0.15, 0.11, m.armorSteel, 0, 0.015, -0.145, 0.06, 0, 0, {}, 0.018);
  rb(b, head, 0.22, 0.075, 0.1, m.armorDark, 0, -0.075, -0.15, -0.05, 0, 0, {}, 0.012);
  for (const side of [-1, 1] as const) {
    rb(b, head, 0.075, 0.155, 0.13, m.armorDark, side * 0.125, -0.005, -0.095, 0, side * 0.25, side * -0.1, {}, 0.012);
    hexBolt(b, head, side * 0.14, 0.06, -0.14, 'x', m.armorSteel, 0.01);
  }
  // Recessed visor slot + four glowing eyes.
  rb(b, head, 0.225, 0.062, 0.025, m.gunMetalDark, 0, 0.035, -0.205, 0.04, 0, 0, {}, 0.006);
  for (const side of [-1, 1] as const) {
    for (const [ex, ey, er] of [
      [0.052, 0.043, 0.019],
      [0.098, 0.03, 0.014],
    ] as const) {
      rcyl(b, head, er + 0.009, er + 0.009, 0.02, m.gunMetal, side * ex, ey, -0.218, Math.PI / 2, 0, 0, {}, 14);
      rcyl(b, head, er, er, 0.02, m.glowArc, side * ex, ey, -0.224, Math.PI / 2, 0, 0, { shadow: false }, 12);
    }
  }
  // Brow ridge and center ridge.
  rb(b, head, 0.29, 0.036, 0.06, m.armorDark, 0, 0.082, -0.19, 0.22, 0, 0, {}, 0.012);
  rb(b, head, 0.032, 0.14, 0.06, m.armorSteel, 0, 0.15, -0.175, 0.35, 0, 0, {}, 0.01);
  // Breather / rebreather unit with ribbed filters and hoses.
  rcyl(b, head, 0.058, 0.065, 0.095, m.gunMetalDark, 0, -0.105, -0.19, Math.PI / 2, 0, 0, {}, 18);
  rcyl(b, head, 0.046, 0.05, 0.026, m.gunMetal, 0, -0.105, -0.245, Math.PI / 2, 0, 0, {}, 16);
  for (let i = 0; i < 3; i++) {
    rcyl(b, head, 0.068, 0.068, 0.009, m.armorDark, 0, -0.105, -0.175 - i * 0.025, Math.PI / 2, 0, 0, { shadow: false }, 16);
  }
  for (const side of [-1, 1] as const) {
    rcyl(b, head, 0.032, 0.038, 0.07, m.gunMetal, side * 0.085, -0.11, -0.15, Math.PI / 2, side * 0.35, 0, {}, 14);
    rcyl(b, head, 0.026, 0.026, 0.02, m.rubber, side * 0.085, -0.11, -0.188, Math.PI / 2, side * 0.35, 0, { shadow: false }, 12);
    tube(
      b,
      head,
      `vandal-mask-hose-${side}`,
      [
        [side * 0.085, -0.115, -0.16],
        [side * 0.17, -0.14, -0.06],
        [side * 0.18, -0.17, 0.08],
        [side * 0.12, -0.18, 0.14],
      ],
      0.017,
      m.rubber,
      0,
      0,
      0,
      0,
      0,
      0,
      { shadow: false },
    );
  }
  // Four swept-back horns: two large crown horns and two smaller temple horns.
  for (const side of [-1, 1] as const) {
    tube(
      b,
      head,
      `vandal-horn-big-${side}`,
      [
        [side * 0.13, 0.11, 0.02],
        [side * 0.2, 0.2, 0.1],
        [side * 0.23, 0.32, 0.24],
        [side * 0.2, 0.43, 0.36],
      ],
      0.034,
      m.bone,
      0,
      0,
      0,
      0,
      0,
      0,
    );
    b.cone(head, 0.03, 0.11, m.bone, side * 0.195, 0.46, 0.39, 0.75, 0, side * -0.18);
    tube(
      b,
      head,
      `vandal-horn-small-${side}`,
      [
        [side * 0.16, 0.02, 0.07],
        [side * 0.23, 0.05, 0.15],
        [side * 0.27, 0.01, 0.24],
      ],
      0.022,
      m.armorDark,
      0,
      0,
      0,
      0,
      0,
      0,
    );
    b.cone(head, 0.017, 0.08, m.armorSteel, side * 0.285, 0.0, 0.27, 0.15, 0, side * -0.35);
    // Temple armor and antenna.
    rb(b, head, 0.045, 0.1, 0.12, m.armorSteel, side * 0.175, 0.035, 0.02, 0, 0, side * -0.1, {}, 0.01);
    hexBolt(b, head, side * 0.202, 0.055, 0.03, 'x', m.gunMetal, 0.01);
  }
  // Hood edge / top cowl cloth pieces.
  rb(b, head, 0.3, 0.06, 0.09, m.clothMaroon, 0, 0.187, 0.12, -0.35, 0, 0, {}, 0.02);
  rb(b, head, 0.055, 0.17, 0.19, m.clothDark, -0.18, 0.02, 0.07, 0, 0.15, 0.1, {}, 0.02);
  rb(b, head, 0.055, 0.17, 0.19, m.clothDark, 0.18, 0.02, 0.07, 0, -0.15, -0.1, {}, 0.02);

  // ---- Shoulder armor and four arms ----
  for (const side of [-1, 1] as const) {
    const sw = 0.34;
    const arm = side < 0 ? g.armL : g.armR;
    const fore = side < 0 ? g.foreL : g.foreR;
    const arm2 = side < 0 ? g.armL2 : g.armR2;
    const fore2 = side < 0 ? g.foreL2 : g.foreR2;

    // Layered pauldron (two plates + spike + rim bolts).
    rb(b, torso, 0.24, 0.16, 0.3, m.armorSteel, side * (sw + 0.055), 0.55, 0, 0, 0, side * -0.2, {}, 0.018);
    rb(b, torso, 0.19, 0.1, 0.34, m.armorDark, side * (sw + 0.1), 0.63, 0, 0, 0, side * -0.32, {}, 0.014);
    rb(b, torso, 0.07, 0.18, 0.16, m.armorSteel, side * (sw + 0.15), 0.62, 0.02, 0, 0, side * -0.35, {}, 0.01);
    b.cone(torso, 0.034, 0.15, m.gunMetal, side * (sw + 0.12), 0.72, -0.08, 0, 0, side * -0.42);
    hexBolt(b, torso, side * (sw + 0.16), 0.6, 0.05, 'x', m.gunMetal, 0.012);
    hexBolt(b, torso, side * (sw + 0.15), 0.58, -0.07, 'x', m.gunMetal, 0.011);

    // Upper primary arm.
    b.capsule(arm, 0.062, 0.22, m.clothDark, 0, -0.16, 0, 0, 0, 0, {}, 12);
    rb(b, arm, 0.115, 0.18, 0.13, m.armorSteel, side * 0.018, -0.12, -0.015, 0, 0, side * -0.05, {}, 0.012);
    rb(b, arm, 0.125, 0.045, 0.15, m.leatherBrown, 0, -0.22, 0, 0, 0, 0, {}, 0.008);
    hexBolt(b, arm, side * 0.08, -0.08, -0.02, 'x', m.gunMetal, 0.01);
    b.capsule(fore, 0.055, 0.2, m.clothDark, 0, -0.13, 0, 0, 0, 0, {}, 12);
    rb(b, fore, 0.105, 0.19, 0.115, m.armorSteel, 0, -0.13, 0, 0, 0, 0, {}, 0.016);
    rb(b, fore, 0.12, 0.06, 0.13, m.armorDark, 0, -0.045, 0, 0, 0, 0, {}, 0.012);
    rb(b, fore, 0.09, 0.05, 0.1, m.gunMetal, 0, -0.255, 0, 0, 0, 0, {}, 0.01);
    // Primary hand: palm + fingers wrapping weapon.
    rb(b, fore, 0.075, 0.085, 0.095, m.clothDark, 0, -0.29, -0.01, 0.1, 0, 0, {}, 0.016);
    for (let i = 0; i < 3; i++) {
      b.capsule(fore, 0.016, 0.045, m.leatherBrown, side * -0.025 + i * 0.02, -0.33, -0.03, 0.5, 0, 0, {}, 8);
    }

    // Secondary lower arm.
    b.capsule(arm2, 0.05, 0.14, m.clothDark, 0, -0.1, 0, 0, 0, 0, {}, 10);
    rb(b, arm2, 0.095, 0.1, 0.11, m.armorSteel, side * 0.01, -0.12, 0, 0, 0, side * -0.08, {}, 0.012);
    b.capsule(fore2, 0.046, 0.15, m.clothDark, 0, -0.09, 0, 0, 0, 0, {}, 10);
    rb(b, fore2, 0.085, 0.14, 0.095, m.armorDark, 0, -0.1, 0, 0, 0, 0, {}, 0.012);
    rb(b, fore2, 0.08, 0.06, 0.085, m.clothDark, 0, -0.19, -0.01, 0, 0, 0, {}, 0.014);
    for (let i = 0; i < 3; i++) {
      b.capsule(fore2, 0.014, 0.04, m.armorDark, side * -0.02 + i * 0.02, -0.235, -0.025, 0.45, 0, 0, {}, 7);
    }
  }

  // ---- Legs: armored thighs, knees, greaves, boots ----
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? g.legL : g.legR;
    const shin = side < 0 ? g.shinL : g.shinR;
    b.capsule(leg, 0.088, 0.28, m.clothDark, 0, -0.19, 0, 0, 0, 0, {}, 14);
    rb(b, leg, 0.175, 0.24, 0.17, m.armorSteel, 0, -0.14, -0.05, 0.06, 0, 0, {}, 0.02);
    rb(b, leg, 0.16, 0.085, 0.17, m.armorDark, 0, -0.03, -0.02, 0, 0, 0, {}, 0.014);
    rb(b, leg, 0.185, 0.05, 0.185, m.leatherBrown, 0, -0.22, -0.02, 0, 0, 0, {}, 0.01);
    rb(b, leg, 0.09, 0.09, 0.07, m.leatherBrown, side * 0.12, -0.17, -0.02, 0, 0, 0, {}, 0.01);
    hexBolt(b, leg, side * 0.105, -0.11, -0.1, 'x', m.gunMetal, 0.012);
    b.capsule(shin, 0.078, 0.25, m.clothDark, 0, -0.2, 0, 0, 0, 0, {}, 14);
    rb(b, shin, 0.155, 0.23, 0.155, m.armorSteel, 0, -0.17, 0.01, 0.03, 0, 0, {}, 0.018);
    rb(b, shin, 0.15, 0.095, 0.17, m.armorDark, 0, -0.04, 0.0, 0, 0, 0, {}, 0.014);
    rb(b, shin, 0.17, 0.05, 0.19, m.armorDark, 0, -0.305, -0.02, 0.04, 0, 0, {}, 0.012);
    // Boot.
    rb(b, shin, 0.18, 0.13, 0.25, m.leatherBrown, 0, -0.38, -0.05, 0.04, 0, 0, {}, 0.018);
    rb(b, shin, 0.19, 0.04, 0.34, m.rubber, 0, -0.44, -0.08, 0, 0, 0, {}, 0.012);
    rb(b, shin, 0.17, 0.085, 0.14, m.armorSteel, 0, -0.395, -0.15, 0.08, 0, 0, {}, 0.014);
    rb(b, shin, 0.19, 0.05, 0.12, m.armorDark, 0, -0.43, -0.21, 0, 0, 0, {}, 0.01);
  }

  // ---- Wire Rifle: long Eliksni arc sniper with coil barrel, scope, cell and fork muzzle ----
  rb(b, weapon, 0.078, 0.115, 0.39, m.gunMetalDark, 0, 0, -0.09, 0, 0, 0, {}, 0.014);
  rb(b, weapon, 0.085, 0.025, 0.33, m.armorSteel, 0, 0.072, -0.1, 0, 0, 0, {}, 0.008);
  rb(b, weapon, 0.068, 0.022, 0.28, m.armorSteel, 0, -0.072, -0.08, 0, 0, 0, {}, 0.008);
  // Skeleton stock and wrapped butt.
  rb(b, weapon, 0.045, 0.03, 0.31, m.gunMetalDark, 0, 0.042, 0.29, 0.07, 0, 0, {}, 0.008);
  rb(b, weapon, 0.05, 0.03, 0.3, m.armorSteel, 0, -0.045, 0.29, -0.1, 0, 0, {}, 0.008);
  rb(b, weapon, 0.055, 0.16, 0.045, m.armorDark, 0, 0.0, 0.435, 0.05, 0, 0, {}, 0.01);
  rb(b, weapon, 0.065, 0.19, 0.025, m.rubber, 0, 0.0, 0.46, 0.05, 0, 0, {}, 0.008);
  rb(b, weapon, 0.065, 0.06, 0.08, m.leatherBrown, 0, 0.055, 0.2, 0, 0, 0.15, {}, 0.012);
  // Long barrel + shroud + energy coils.
  rcyl(b, weapon, 0.019, 0.022, 0.78, m.gunMetal, 0, 0.018, -0.58, Math.PI / 2, 0, 0, {}, 22);
  rcyl(b, weapon, 0.036, 0.04, 0.24, m.armorDark, 0, 0.018, -0.29, Math.PI / 2, 0, 0, {}, 20);
  for (let i = 0; i < 5; i++) {
    rcyl(b, weapon, 0.041, 0.041, 0.022, i % 2 === 0 ? m.copper : m.gunMetal, 0, 0.018, -0.36 - i * 0.065, Math.PI / 2, 0, 0, { shadow: false }, 18);
  }
  for (let i = 0; i < 4; i++) {
    rb(b, weapon, 0.085, 0.022, 0.026, m.gunMetalDark, 0, 0.018, -0.34 - i * 0.085, 0, 0, 0, { shadow: false }, 0.005);
  }
  // Muzzle fork and glowing arc core.
  for (const side of [-1, 1] as const) {
    rb(b, weapon, 0.022, 0.022, 0.2, m.gunMetal, side * 0.035, 0.018, -0.93, 0, 0, side * 0.06, {}, 0.006);
    b.cone(weapon, 0.022, 0.09, m.armorSteel, side * 0.042, 0.018, -1.04, Math.PI / 2, 0, 0);
  }
  rcyl(b, weapon, 0.014, 0.014, 0.22, m.glowArc, 0, 0.018, -0.81, Math.PI / 2, 0, 0, { shadow: false }, 12);
  // Scope with objective bell, knobs, glowing lens, mounts and cable.
  rb(b, weapon, 0.06, 0.03, 0.17, m.gunMetalDark, 0, 0.098, -0.04, 0, 0, 0, {}, 0.007);
  rcyl(b, weapon, 0.031, 0.031, 0.31, m.gunMetalDark, 0, 0.118, -0.06, Math.PI / 2, 0, 0, {}, 20);
  rcyl(b, weapon, 0.041, 0.036, 0.085, m.armorSteel, 0, 0.118, -0.24, Math.PI / 2, 0, 0, {}, 20);
  rcyl(b, weapon, 0.029, 0.029, 0.07, m.armorDark, 0, 0.118, 0.12, Math.PI / 2, 0, 0, {}, 18);
  rcyl(b, weapon, 0.029, 0.029, 0.012, m.lens, 0, 0.118, -0.285, Math.PI / 2, 0, 0, { shadow: false }, 18);
  rcyl(b, weapon, 0.014, 0.014, 0.03, m.gunMetal, 0, 0.158, -0.07, 0, 0, 0, {}, 8);
  rcyl(b, weapon, 0.014, 0.014, 0.03, m.gunMetal, 0.038, 0.118, -0.07, 0, 0, Math.PI / 2, {}, 8);
  for (const z of [-0.16, 0.04]) {
    rb(b, weapon, 0.07, 0.045, 0.035, m.gunMetalDark, 0, 0.092, z, 0, 0, 0, {}, 0.006);
  }
  tube(
    b,
    weapon,
    'vandal-scope-cable',
    [
      [0.032, 0.118, -0.1],
      [0.06, 0.08, -0.05],
      [0.05, 0.045, 0.03],
    ],
    0.007,
    m.rubber,
    0,
    0,
    0,
    0,
    0,
    0,
    { shadow: false },
  );
  // Under-barrel energy cell (Fallen magazine) and trigger group.
  const cell = b.group(weapon, 0, -0.075, -0.01, 'vandal-rifle-cell');
  rb(b, cell, 0.08, 0.15, 0.11, m.gunMetalDark, 0, 0, 0, 0.05, 0, 0, {}, 0.014);
  rb(b, cell, 0.088, 0.022, 0.12, m.armorSteel, 0, -0.082, 0.008, 0.05, 0, 0, {}, 0.008);
  rcyl(b, cell, 0.018, 0.018, 0.16, m.glowArcSoft, 0, -0.01, -0.062, Math.PI / 2, 0, 0, { shadow: false }, 12);
  for (let i = 0; i < 3; i++) {
    rb(b, cell, 0.09, 0.018, 0.09, m.copper, 0, 0.04 - i * 0.045, 0.0, 0.05, 0, 0, { shadow: false }, 0.006);
  }
  rb(b, weapon, 0.055, 0.15, 0.085, m.clothDark, 0, -0.13, 0.1, -0.22, 0, 0, {}, 0.018);
  rb(b, weapon, 0.065, 0.025, 0.12, m.gunMetalDark, 0, -0.095, 0.04, 0, 0, 0, {}, 0.008);
  rb(b, weapon, 0.02, 0.07, 0.02, m.gunMetal, 0, -0.07, -0.015, 0.25, 0, 0, {}, 0.005);
  rb(b, weapon, 0.02, 0.02, 0.12, m.gunMetalDark, 0, -0.125, 0.055, 0, 0, 0, {}, 0.006);
  // Side rails, bolts and cloth wrap.
  for (const side of [-1, 1] as const) {
    rb(b, weapon, 0.012, 0.075, 0.2, m.armorSteel, side * 0.047, 0.005, -0.1, 0, 0, 0, {}, 0.006);
    for (let i = 0; i < 4; i++) {
      hexBolt(b, weapon, side * 0.053, 0.035, -0.17 + i * 0.09, 'x', m.gunMetal, 0.008);
    }
  }
  decal(b, weapon, m.decalWarning, 0.115, 0.029, 0.041, 0.025, -0.08, 0, Math.PI / 2, 0);

  // ---- Lower-left arc pistol (secondary weapon) ----
  const pistol = g.foreL2 ?? torso;
  rb(b, pistol, 0.06, 0.085, 0.2, m.gunMetalDark, 0, -0.2, -0.16, 0, 0, 0, {}, 0.012);
  rb(b, pistol, 0.045, 0.075, 0.08, m.clothDark, 0, -0.255, -0.08, -0.22, 0, 0, {}, 0.012);
  rcyl(b, pistol, 0.013, 0.013, 0.15, m.gunMetal, 0, -0.185, -0.3, Math.PI / 2, 0, 0, {}, 14);
  rcyl(b, pistol, 0.01, 0.01, 0.1, m.glowArcSoft, 0, -0.17, -0.27, Math.PI / 2, 0, 0, { shadow: false }, 10);
  for (const side of [-1, 1] as const) {
    rb(b, pistol, 0.012, 0.02, 0.075, m.armorSteel, side * 0.03, -0.185, -0.37, 0, 0, side * -0.12, {}, 0.004);
  }
  rb(b, pistol, 0.055, 0.02, 0.11, m.armorSteel, 0, -0.15, -0.14, 0, 0, 0, {}, 0.006);
  hexBolt(b, pistol, 0.035, -0.205, -0.17, 'x', m.gunMetal, 0.007);
}

// ---------------------------------------------------------------------------
// Sepiks Prime: realistic armored Servitor
// ---------------------------------------------------------------------------

export function buildSepiksRealistic(b: RigBuilder, g: PartMap): void {
  const m = getRealisticMaterials();
  const core = g.core;

  // Core sphere built in two shells: dark inner machinery + purple armor slices.
  b.sphere(core, 0.8, m.sepiksCoreGlow, 0, 0, 0, 1, 1, 1, {}, 32, 20);
  const plateCount = 8;
  for (let i = 0; i < plateCount; i++) {
    const phiStart = (i / plateCount) * Math.PI * 2 + 0.055;
    const phiLen = (Math.PI * 2) / plateCount - 0.11;
    const upper = i % 2 === 0;
    const mat = upper ? m.sepiksPurple : m.gunMetal;
    b.mesh(
      core,
      b.geo(`sepiks-shell-${i}-${upper}`, () => new THREE.SphereGeometry(0.92, 14, 10, phiStart, phiLen, 0.28, Math.PI - 0.56)),
      mat,
      0,
      0,
      0,
      0,
      0,
      0,
      {},
    );
    // Rivets along armor plate edges.
    for (let k = 0; k < 3; k++) {
      const theta = 0.42 + k * 0.85;
      const phi = phiStart + phiLen * 0.5;
      const r = 0.935;
      hexBolt(
        b,
        core,
        Math.sin(phi) * Math.sin(theta) * r,
        Math.cos(theta) * r,
        Math.cos(phi) * Math.sin(theta) * r,
        'z',
        m.armorSteel,
        0.012,
      );
    }
  }
  // Glowing void seams between the shells.
  for (const rot of [
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
    [0, 0, Math.PI / 2],
    [Math.PI / 3, 0.4, Math.PI / 3],
  ] as const) {
    b.torus(core, 0.94, 0.017, m.glowVoid, 0, 0, 0, rot[0], rot[1], rot[2], { shadow: false }, 6, 36);
  }
  // Structural equatorial bands + clamp brackets.
  b.torus(core, 0.965, 0.042, m.gunMetalDark, 0, 0.16, 0, Math.PI / 2, 0, 0, {}, 8, 36);
  b.torus(core, 0.955, 0.03, m.armorSteel, 0, -0.36, 0, Math.PI / 2, 0, 0, {}, 8, 36);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    rb(b, core, 0.16, 0.12, 0.12, m.sepiksDark, Math.sin(a) * 0.86, 0.16, Math.cos(a) * 0.86, 0, a, 0, {}, 0.012);
    rb(b, core, 0.1, 0.08, 0.08, m.gunMetal, Math.sin(a) * 1.0, 0.16, Math.cos(a) * 1.0, 0, a, 0, {}, 0.01);
    hexBolt(b, core, Math.sin(a) * 0.98, 0.21, Math.cos(a) * 0.98, 'y', m.armorSteel, 0.018);
  }

  // Top cap: armor collar, vents, sensor mast and antenna.
  b.cyl(core, 0.54, 0.62, 0.2, m.sepiksDark, 0, 0.82, 0, 0, 0, 0, {}, 28);
  b.cyl(core, 0.44, 0.5, 0.12, m.sepiksPurple, 0, 0.96, 0, 0, 0, 0, {}, 24);
  b.torus(core, 0.55, 0.032, m.armorSteel, 0, 0.91, 0, Math.PI / 2, 0, 0, {}, 8, 30);
  b.torus(core, 0.43, 0.022, m.glowVoid, 0, 0.925, 0, Math.PI / 2, 0, 0, { shadow: false }, 6, 28);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rb(b, core, 0.12, 0.085, 0.05, i % 2 === 0 ? m.sepiksPurple : m.gunMetal, Math.sin(a) * 0.42, 1.02, Math.cos(a) * 0.42, 0, a, 0, {}, 0.01);
  }
  rcyl(b, core, 0.1, 0.14, 0.18, m.gunMetalDark, 0, 1.08, 0, 0, 0, 0, {}, 20);
  b.sphere(core, 0.11, m.lens, 0, 1.2, 0, 1, 0.8, 1, {}, 20, 14);
  b.torus(core, 0.14, 0.02, m.gunMetal, 0, 1.16, 0, Math.PI / 2, 0, 0, {}, 6, 20);
  rcyl(b, core, 0.015, 0.02, 0.42, m.gunMetal, -0.28, 1.18, 0.12, 0.15, 0, 0.2, {}, 10);
  b.sphere(core, 0.035, m.glowVoidSoft, -0.305, 1.38, 0.13, 1, 1, 1, { shadow: false }, 12, 8);

  // Bottom cap: socket ring, thruster vents and cable manifold.
  b.cyl(core, 0.56, 0.46, 0.24, m.sepiksDark, 0, -0.82, 0, 0, 0, 0, {}, 28);
  b.cyl(core, 0.4, 0.48, 0.1, m.gunMetal, 0, -0.96, 0, 0, 0, 0, {}, 24);
  b.torus(core, 0.56, 0.036, m.armorSteel, 0, -0.92, 0, Math.PI / 2, 0, 0, {}, 8, 30);
  b.torus(core, 0.34, 0.02, m.glowVoid, 0, -0.94, 0, Math.PI / 2, 0, 0, { shadow: false }, 6, 24);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rb(b, core, 0.12, 0.1, 0.09, i % 2 === 0 ? m.sepiksPurple : m.gunMetalDark, Math.sin(a) * 0.55, -0.76, Math.cos(a) * 0.55, 0.2, a, 0, {}, 0.012);
  }

  // Front eye assembly: machined rings, bolts, petal armor and void glow around the lens.
  rcyl(b, core, 0.4, 0.46, 0.12, m.sepiksDark, 0, 0, -0.72, Math.PI / 2, 0, 0, {}, 28);
  b.torus(core, 0.39, 0.06, m.armorSteel, 0, 0, -0.8, 0, 0, 0, {}, 10, 36);
  b.torus(core, 0.32, 0.04, m.gunMetalDark, 0, 0, -0.84, 0, 0, 0, {}, 8, 32);
  b.torus(core, 0.29, 0.018, m.glowVoid, 0, 0, -0.85, 0, 0, 0, { shadow: false }, 6, 32);
  b.torus(core, 0.43, 0.024, m.glowVoidSoft, 0, 0, -0.77, 0, 0, 0, { shadow: false }, 6, 36);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.sin(a) * 0.4;
    const y = Math.cos(a) * 0.4;
    rb(b, core, 0.06, 0.13, 0.16, i % 2 === 0 ? m.sepiksPurple : m.sepiksDark, x * 1.08, y * 1.08, -0.77, 0, 0, -a, {}, 0.014);
    hexBolt(b, core, x * 1.12, y * 1.12, -0.85, 'z', m.armorSteel, 0.016, 0.025);
    // Radial lens hood / iris fins.
    rb(b, core, 0.035, 0.11, 0.1, m.gunMetal, Math.sin(a + Math.PI / 10) * 0.34, Math.cos(a + Math.PI / 10) * 0.34, -0.86, 0, 0, -(a + Math.PI / 10), {}, 0.008);
  }
  // Upper brow armor cowl over eye.
  rb(b, core, 0.44, 0.12, 0.28, m.sepiksPurple, 0, 0.36, -0.64, 0.34, 0, 0, {}, 0.02);
  rb(b, core, 0.3, 0.055, 0.16, m.armorSteel, 0, 0.46, -0.68, 0.3, 0, 0, {}, 0.012);
  // Lower jaw armor.
  rb(b, core, 0.4, 0.13, 0.24, m.sepiksDark, 0, -0.34, -0.64, -0.35, 0, 0, {}, 0.016);
  rb(b, core, 0.22, 0.06, 0.15, m.gunMetal, 0, -0.43, -0.69, -0.3, 0, 0, {}, 0.01);

  // Side sensor / armor pods with vents and cabling.
  for (const side of [-1, 1] as const) {
    rb(b, core, 0.14, 0.32, 0.26, m.sepiksDark, side * 0.82, 0.05, 0.05, 0, 0, side * -0.15, {}, 0.02);
    rb(b, core, 0.1, 0.18, 0.17, m.sepiksPurple, side * 0.93, 0.08, 0.02, 0, 0, side * -0.25, {}, 0.016);
    for (let i = 0; i < 3; i++) {
      rb(b, core, 0.02, 0.055, 0.16, m.gunMetalDark, side * 0.985, -0.02 - i * 0.065, 0.02, 0, 0, side * -0.25, { shadow: false }, 0.005);
    }
    rcyl(b, core, 0.055, 0.07, 0.18, m.gunMetal, side * 0.78, 0.34, 0.18, Math.PI / 2, 0, side * 0.55, {}, 16);
    rcyl(b, core, 0.035, 0.035, 0.03, m.glowVoidSoft, side * 0.78, 0.34, 0.28, Math.PI / 2, 0, side * 0.55, { shadow: false }, 12);
    hexBolt(b, core, side * 0.99, 0.17, 0.04, 'x', m.armorSteel, 0.022);
    hexBolt(b, core, side * 0.99, -0.06, 0.04, 'x', m.armorSteel, 0.018);
  }

  // Hover/jet pods tucked around the lower hemisphere.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * 0.55 + i * Math.PI * 0.45;
    const px = Math.sin(a) * 0.72;
    const pz = Math.cos(a) * 0.72;
    rcyl(b, core, 0.12, 0.16, 0.28, m.gunMetalDark, px, -0.58, pz, 0.25, 0, -a * 0.2, {}, 18);
    rcyl(b, core, 0.1, 0.1, 0.04, m.glowVoidSoft, px, -0.73, pz, 0.25, 0, -a * 0.2, { shadow: false }, 16);
    b.torus(core, 0.13, 0.025, m.sepiksPurple, px, -0.52, pz, 0.25, 0, -a * 0.2, {}, 6, 18);
  }

  // Hanging cable bundles with clamps and glowing tips.
  const cables: Array<[[number, number, number], [number, number, number], [number, number, number], number]> = [
    [[-0.3, -0.95, 0.15], [-0.37, -1.25, 0.19], [-0.28, -1.48, 0.14], 0.034],
    [[0.3, -0.95, 0.15], [0.38, -1.22, 0.2], [0.31, -1.44, 0.17], 0.034],
    [[0.0, -0.98, -0.18], [0.02, -1.28, -0.23], [0.0, -1.56, -0.16], 0.03],
    [[-0.14, -0.96, 0.33], [-0.18, -1.18, 0.42], [-0.11, -1.36, 0.4], 0.022],
    [[0.15, -0.96, 0.33], [0.2, -1.2, 0.43], [0.17, -1.33, 0.38], 0.022],
    [[-0.5, -0.8, -0.02], [-0.58, -1.02, -0.03], [-0.52, -1.17, -0.01], 0.026],
    [[0.5, -0.8, -0.02], [0.59, -1.01, -0.04], [0.55, -1.15, 0.0], 0.026],
    [[0.17, -0.95, -0.27], [0.24, -1.22, -0.32], [0.18, -1.42, -0.25], 0.024],
  ];
  cables.forEach(([p0, p1, p2, radius], index) => {
    tube(b, core, `sepiks-cable-${index}`, [p0, p1, p2], radius, index % 3 === 0 ? m.copper : m.rubber, 0, 0, 0, 0, 0, 0);
    rcyl(b, core, radius * 1.5, radius * 1.5, 0.065, m.armorSteel, p0[0], p0[1] - 0.03, p0[2], 0, 0, 0, {}, 10);
    rcyl(b, core, radius * 1.2, radius * 1.2, 0.045, m.gunMetal, p1[0], p1[1], p1[2], 0, 0, 0, {}, 10);
    b.sphere(core, radius * 0.9, index % 4 === 0 ? m.glowVoid : m.glowVoidSoft, p2[0], p2[1] - 0.02, p2[2], 1, 1, 1, { shadow: false }, 12, 8);
  });

  // Service panels / bolts on the purple shell.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    rb(b, core, 0.11, 0.16, 0.045, m.sepiksDark, Math.sin(a) * 0.91, -0.15, Math.cos(a) * 0.91, 0, a, 0, {}, 0.01);
    hexBolt(b, core, Math.sin(a) * 0.94, -0.1, Math.cos(a) * 0.94, 'z', m.armorSteel, 0.014);
    hexBolt(b, core, Math.sin(a) * 0.94, -0.21, Math.cos(a) * 0.94, 'z', m.armorSteel, 0.014);
  }
  decal(b, core, m.decalUnitMark, 0.34, 0.085, 0.38, -0.16, -0.82, 0, -0.45, 0.3);
  decal(b, core, m.decalWarning, 0.26, 0.065, -0.55, 0.15, -0.68, 0, -1.15, -0.3);

  // Eye group stays empty; the dynamic eye lens/halo meshes are inserted by FallenRigImpl.
  void g.eye;
}
