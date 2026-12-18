import * as THREE from 'three';
import {
  clothSheetGeometry,
  curvedPlateGeometry,
  getRealisticMaterials,
  loftGeometry,
  pillowGeometry,
  sculptSphereGeometry,
  sweepGeometry,
  type LoftRing,
} from './realisticKit';
import type { Team } from './types';

type V3 = [number, number, number];
type Opts = { castShadow?: boolean };

function mk(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = o.castShadow ?? true;
  m.receiveShadow = o.castShadow ?? true;
  parent.add(m);
  return m;
}

function loft(parent: THREE.Object3D, key: string, rings: ReadonlyArray<LoftRing>, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 20, o: Opts = {}): THREE.Mesh {
  return mk(parent, loftGeometry(key, rings, seg), mat, x, y, z, rx, ry, rz, o);
}

function lathe(parent: THREE.Object3D, key: string, profile: ReadonlyArray<readonly [number, number]>, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 18, o: Opts = {}): THREE.Mesh {
  const rings: LoftRing[] = profile.map(([py, r]) => ({ y: py, rx: r, rz: r }));
  return mk(parent, loftGeometry(`lathe:${key}`, rings, seg), mat, x, y, z, rx, ry, rz, o);
}

function plate(parent: THREE.Object3D, key: string, w: number, h: number, bulge: number, thick: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, u = 10, v = 8, taper = 0.82, o: Opts = {}): THREE.Mesh {
  return mk(parent, curvedPlateGeometry(key, w, h, bulge, thick, u, v, taper), mat, x, y, z, rx, ry, rz, o);
}

function sculpt(parent: THREE.Object3D, key: string, r: number, detail: number, scale: V3, deform: ((x: number, y: number, z: number) => V3) | undefined, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, sculptSphereGeometry(key, r, detail, scale, deform), mat, x, y, z, rx, ry, rz, o);
}

function sweep(parent: THREE.Object3D, key: string, pts: ReadonlyArray<readonly [number, number, number]>, radii: ReadonlyArray<number> | ((t: number) => number), mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tubular = 16, radial = 7, o: Opts = {}): THREE.Mesh {
  return mk(parent, sweepGeometry(key, pts, radii, tubular, radial), mat, x, y, z, rx, ry, rz, o);
}

function cloth(parent: THREE.Object3D, key: string, topW: number, botW: number, h: number, sx: number, sy: number, foldAmp: number, folds: number, jag: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, clothSheetGeometry(key, topW, botW, h, sx, sy, foldAmp, folds, jag), mat, x, y, z, rx, ry, rz, o);
}

function pillow(parent: THREE.Object3D, w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, o: Opts = {}): THREE.Mesh {
  return mk(parent, pillowGeometry(w, h, d, r), mat, x, y, z, rx, ry, rz, o);
}

function bolt(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', r = 0.012): void {
  const rx = axis === 'z' ? Math.PI / 2 : 0;
  const rz = axis === 'x' ? Math.PI / 2 : 0;
  mk(parent, loftGeometry(`bolt:${r}`, [{ y: -0.008, rx: r, rz: r }, { y: 0.008, rx: r, rz: r }], 6), mat, x, y, z, rx, 0, rz, { castShadow: false });
}

// Shared constants matching characterModel.ts skeleton.
export const BOT_HIP_Y = 0.85;
export const BOT_THIGH_LEN = 0.4;
export const BOT_UPPER_ARM = 0.255;
export const BOT_FORE_ARM = 0.245;

function botFingers(fore: THREE.Object3D, team: Team, side: number): void {
  const m = getRealisticMaterials();
  const glove = team === 'blue' ? m.polymerBlack : m.leatherBrown;
  const skin = m.botSkin;
  const baseY = -BOT_FORE_ARM - 0.04;
  // Sculpted palm.
  sculpt(fore, `bot-palm-${team}-${side}`, 0.057, 2, [0.86, 0.94, 1.05], undefined, team === 'blue' ? glove : skin, 0, baseY, -0.01);
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * 0.025;
    sweep(
      fore,
      `bot-finger-${team}-${side}-${i}`,
      [
        [fx, baseY - 0.03, -0.02],
        [fx, baseY - 0.07, -0.055],
        [fx * 0.92, baseY - 0.085, -0.095],
        [fx * 0.86, baseY - 0.055, -0.115],
      ],
      [0.017, 0.016, 0.014, 0.011, 0.009],
      team === 'blue' ? glove : skin,
      0, 0, 0, 0, 0, 0, 8, 6,
    );
  }
  sweep(
    fore,
    `bot-thumb-${team}-${side}`,
    [
      [-side * 0.036, baseY + 0.01, -0.025],
      [-side * 0.055, baseY - 0.025, -0.06],
      [-side * 0.025, baseY - 0.055, -0.085],
    ],
    [0.018, 0.016, 0.013, 0.01],
    team === 'blue' ? glove : skin,
    0, 0, 0, 0, 0, 0, 8, 6,
  );
  void m;
}

export function makeRealisticBotLeg(team: Team, side: -1 | 1): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } {
  const m = getRealisticMaterials();
  const leg = new THREE.Group();
  leg.position.set(side * 0.145, BOT_HIP_Y, 0);
  const shin = new THREE.Group();
  shin.position.set(0, -BOT_THIGH_LEN, 0);
  leg.add(shin);
  const foot = new THREE.Group();
  foot.position.set(0, -0.34, 0);
  shin.add(foot);
  const blue = team === 'blue';
  const suit = blue ? m.clothDark : m.botTan;
  const suitAlt = blue ? m.polymerBlack : m.botTanDark;
  const accent = blue ? m.botBlueAccent : m.botRedCloth;
  const boot = blue ? m.polymerBlack : m.leatherBrown;
  const bootDark = blue ? m.armorDark : m.botTanDark;

  // Organic thigh.
  loft(
    leg,
    `bot-thigh-${team}`,
    [
      { y: 0.06, rx: 0.1, rz: 0.108, power: 2.15 },
      { y: -0.03, rx: 0.108, rz: 0.115, power: 2.15 },
      { y: -0.16, rx: 0.098, rz: 0.104, power: 2.1 },
      { y: -0.3, rx: 0.085, rz: 0.09, power: 2.1 },
      { y: -BOT_THIGH_LEN - 0.02, rx: 0.075, rz: 0.08, power: 2.1 },
    ],
    suit,
    0, 0, 0, 0, 0, 0, 20,
  );
  // Thigh armor / cargo panel.
  plate(leg, `bot-thigh-plate-${team}`, 0.15, 0.27, 0.042, 0.022, blue ? m.armorDark : m.botTanDark, 0, -0.18, -0.078, 0.04, 0, 0, 8, 8, 0.8);
  // Thigh strap + holster/pouch.
  loft(
    leg,
    `bot-thigh-strap-${team}`,
    [
      { y: -0.28, rx: 0.084, rz: 0.09 },
      { y: -0.26, rx: 0.096, rz: 0.102 },
      { y: -0.2, rx: 0.1, rz: 0.106 },
      { y: -0.18, rx: 0.086, rz: 0.092 },
    ],
    accent,
    0, 0, 0, 0, 0, 0, 18,
  );
  if (blue) {
    pillow(leg, 0.07, 0.16, 0.09, 0.025, side > 0 ? m.armorDark : m.botBlueDark, side * 0.135, -0.2, 0.0, 0, 0, 0);
    plate(leg, 'bot-holster-trim', 0.075, 0.08, 0.02, 0.016, m.botBlueAccent, side * 0.135, -0.13, -0.04, 0, side * Math.PI / 2, 0, 6, 5);
  } else {
    pillow(leg, 0.075, 0.14, 0.095, 0.025, m.botTanDark, side * 0.13, -0.2, 0.01, 0, 0, 0);
    pillow(leg, 0.08, 0.05, 0.1, 0.018, m.botRedCloth, side * 0.13, -0.13, 0.015, 0, 0, 0);
  }
  bolt(leg, m.gunMetal, side * 0.1, -0.15, -0.06, 'x', 0.011);

  // Shin / calf.
  loft(
    shin,
    `bot-calf-${team}`,
    [
      { y: 0.05, rx: 0.08, rz: 0.086, power: 2.1 },
      { y: -0.04, rx: 0.084, rz: 0.094, power: 2.1 },
      { y: -0.14, rx: 0.09, rz: 0.1, power: 2.1 },
      { y: -0.26, rx: 0.073, rz: 0.08, power: 2.1 },
      { y: -0.35, rx: 0.061, rz: 0.066, power: 2.1 },
    ],
    suitAlt,
    0, 0, 0, 0, 0, 0, 20,
  );
  // Knee armor.
  sculpt(shin, `bot-knee-${team}`, 0.075, 2, [1.05, 0.92, 0.68], undefined, blue ? m.armorDark : m.leatherBrown, 0, -0.015, -0.075);
  plate(shin, `bot-knee-plate-${team}`, 0.115, 0.095, 0.03, 0.018, blue ? m.armorSteel : m.botTanDark, 0, -0.015, -0.095, 0.05, 0, 0, 6, 5);
  // Shin guard / wraps.
  plate(shin, `bot-greave-${team}`, 0.125, 0.24, 0.035, 0.018, blue ? m.armorDark : m.botTanDark, 0, -0.18, -0.072, 0.02, 0, 0, 8, 8, 0.84);
  loft(
    shin,
    `bot-shin-band-${team}`,
    [
      { y: -0.29, rx: 0.068, rz: 0.075 },
      { y: -0.27, rx: 0.082, rz: 0.089 },
      { y: -0.22, rx: 0.085, rz: 0.092 },
      { y: -0.2, rx: 0.073, rz: 0.08 },
    ],
    blue ? m.botBlueAccent : m.botRedCloth,
    0, 0, 0, 0, 0, 0, 18,
  );
  if (!blue) {
    for (let i = 0; i < 3; i++) {
      pillow(shin, 0.08, 0.016, 0.022, 0.006, m.botRedCloth, 0, -0.24 - i * 0.036, -0.083 - i * 0.003);
    }
  }

  // Boot: lofted foot + sole + toe/heel guards.
  const bootGeo = loftGeometry(`bot-boot-${team}`, [
    { y: 0.02, rx: 0.065, rz: 0.07, power: 2.2 },
    { y: -0.07, rx: 0.08, rz: 0.088, power: 2.2 },
    { y: -0.18, rx: 0.086, rz: 0.08, power: 2.2 },
    { y: -0.28, rx: 0.072, rz: 0.06, power: 2.1 },
    { y: -0.31, rx: 0.04, rz: 0.038, power: 2 },
  ], 18);
  mk(foot, bootGeo, boot, 0, 0.13, -0.035, Math.PI / 2, 0, 0);
  plate(foot, `bot-sole-${team}`, 0.18, 0.36, 0.02, 0.036, m.rubber, 0, -0.085, -0.09, -Math.PI / 2, 0, 0, 8, 8, 0.78);
  plate(foot, `bot-toecap-${team}`, 0.16, 0.13, 0.038, 0.024, blue ? m.armorDark : bootDark, 0, 0.005, -0.2, 0.08, 0, 0, 8, 6);
  plate(foot, `bot-heel-${team}`, 0.14, 0.09, 0.025, 0.02, bootDark, 0, 0.045, 0.085, -0.12, Math.PI, 0, 6, 5);
  loft(
    foot,
    `bot-ankle-${team}`,
    [
      { y: 0.02, rx: 0.072, rz: 0.078 },
      { y: 0.05, rx: 0.085, rz: 0.09 },
      { y: 0.09, rx: 0.078, rz: 0.082 },
    ],
    accent,
    0, 0, -0.01, 0, 0, 0, 16,
  );
  return { leg, shin, foot };
}

export function buildRealisticBotTorso(team: Team, body: THREE.Group, torso: THREE.Group): void {
  const m = getRealisticMaterials();
  const blue = team === 'blue';
  // Pelvis / hips attached to body group at hip height (world coordinates).
  sculpt(body, `bot-hip-${team}`, 0.19, 3, [1.13, 0.72, 0.78], undefined, blue ? m.polymerBlack : m.botTan, 0, BOT_HIP_Y + 0.01, 0);
  loft(
    body,
    `bot-belt-${team}`,
    [
      { y: BOT_HIP_Y + 0.04, rx: 0.205, rz: 0.15 },
      { y: BOT_HIP_Y + 0.075, rx: 0.218, rz: 0.16 },
      { y: BOT_HIP_Y + 0.11, rx: 0.205, rz: 0.15 },
    ],
    blue ? m.leatherBrown : m.botRedCloth,
    0, 0, 0, 0, 0, 0, 22,
  );
  plate(body, `bot-buckle-${team}`, 0.09, 0.065, 0.018, 0.02, blue ? m.armorSteel : m.gunMetalDark, 0, BOT_HIP_Y + 0.075, -0.16, 0, 0, 0, 6, 5);
  for (const side of [-1, 1] as const) {
    pillow(body, 0.095, 0.11, 0.075, 0.025, blue ? m.armorDark : m.botTanDark, side * 0.19, BOT_HIP_Y + 0.05, -0.075, 0.05, side * -0.25, 0);
    plate(body, `bot-pouch-flap-${team}-${side}`, 0.085, 0.045, 0.015, 0.015, blue ? m.botBlueAccent : m.botRedCloth, side * 0.19, BOT_HIP_Y + 0.095, -0.11, 0.05, side * -0.25, 0, 6, 4, 0.9);
  }
  if (!blue) {
    // Red hip sash tails.
    cloth(body, 'bot-red-sash', 0.16, 0.2, 0.38, 8, 10, 0.024, 2, 0.08, m.botRedCloth, -0.17, BOT_HIP_Y + 0.06, -0.12, -0.05, 0.25, 0.08);
  }

  // Organic torso under-suit local y=0 at waist (world .87).
  const suit = blue ? m.clothDark : m.botTan;
  loft(
    torso,
    `bot-torso-${team}`,
    [
      { y: -0.09, rx: 0.185, rz: 0.14, power: 2.15 },
      { y: 0.02, rx: 0.2, rz: 0.145, power: 2.15 },
      { y: 0.16, rx: 0.228, rz: 0.155, power: 2.2 },
      { y: 0.32, rx: 0.27, rz: 0.18, power: 2.3 },
      { y: 0.45, rx: 0.295, rz: 0.18, power: 2.25 },
      { y: 0.53, rx: 0.23, rz: 0.145, power: 2.1 },
    ],
    suit,
    0, 0, 0, 0, 0, 0, 24,
  );
  // Neck.
  loft(
    torso,
    `bot-neck-${team}`,
    [
      { y: 0.5, rx: 0.085, rz: 0.088 },
      { y: 0.58, rx: 0.075, rz: 0.078 },
      { y: 0.68, rx: 0.082, rz: 0.085 },
    ],
    blue ? m.polymerBlack : m.botSkin,
    0, 0, 0, 0, 0, 0, 16,
  );

  if (blue) {
    // Layered charcoal sci-fi armor.
    plate(torso, 'bot-chest-blue', 0.42, 0.28, 0.075, 0.03, m.armorDark, 0, 0.31, -0.14, 0.05, 0, 0, 14, 10, 0.8);
    plate(torso, 'bot-chest-upper-blue', 0.35, 0.12, 0.05, 0.026, m.armorSteel, 0, 0.44, -0.12, -0.1, 0, 0, 12, 6, 0.86);
    plate(torso, 'bot-abdomen-blue', 0.3, 0.11, 0.034, 0.022, m.armorDark, 0, 0.12, -0.14, 0.08, 0, 0, 10, 5, 0.9);
    for (const side of [-1, 1] as const) {
      plate(torso, `bot-rib-blue-${side}`, 0.13, 0.22, 0.035, 0.022, m.armorDark, side * 0.215, 0.28, -0.02, 0, side * Math.PI / 2, side * -0.08, 8, 8);
      // Chest harness straps with cyan glow lines.
      sweep(torso, `bot-blue-strap-${side}`, [[side * 0.1, 0.51, -0.12], [side * 0.13, 0.36, -0.195], [side * 0.11, 0.18, -0.175], [side * 0.09, 0.04, -0.13]], [0.028, 0.032, 0.032, 0.03, 0.026], m.botBlueAccent, 0, 0, 0, 0, 0, 0, 16, 6);
      plate(torso, `bot-shoulder-blue-${side}`, 0.25, 0.2, 0.065, 0.03, m.armorSteel, side * 0.3, 0.47, 0, 0, side * Math.PI / 2, side * -0.25, 10, 7, 0.72);
      plate(torso, `bot-shoulder-trim-${side}`, 0.19, 0.045, 0.025, 0.018, m.botBlueAccent, side * 0.3, 0.54, 0, 0, side * Math.PI / 2, side * -0.2, 8, 4, 0.85);
      bolt(torso, m.armorSteel, side * 0.32, 0.46, -0.04, 'x', 0.014);
    }
    plate(torso, 'bot-back-blue', 0.38, 0.3, 0.06, 0.028, m.armorDark, 0, 0.3, 0.13, -0.04, Math.PI, 0, 12, 9, 0.82);
    // Tactical back pack with cyan strip.
    pillow(torso, 0.25, 0.28, 0.11, 0.035, m.polymerBlack, 0, 0.31, 0.2, -0.05, 0, 0);
    plate(torso, 'bot-pack-trim', 0.055, 0.22, 0.016, 0.014, m.botBlueAccent, 0, 0.31, 0.255, -0.05, 0, 0, 5, 5, 0.95);
    for (let i = 0; i < 3; i++) {
      pillow(torso, 0.16, 0.024, 0.02, 0.008, m.armorSteel, 0, 0.21 + i * 0.05, 0.245, -0.05, 0, 0);
    }
    // Armored collar.
    loft(torso, 'bot-collar-blue', [{ y: 0.5, rx: 0.155, rz: 0.125 }, { y: 0.54, rx: 0.175, rz: 0.14 }, { y: 0.6, rx: 0.145, rz: 0.12 }], m.armorDark, 0, 0, 0.005, 0, 0, 0, 20);
    // Chest buckle / core.
    plate(torso, 'bot-chest-plate-blue', 0.11, 0.085, 0.02, 0.022, m.armorSteel, 0, 0.32, -0.21, 0, 0, 0, 6, 5);
    pillow(torso, 0.05, 0.036, 0.02, 0.008, m.botBlueAccent, 0, 0.32, -0.228);
  } else {
    // Sand shirt + dark tactical chest rig.
    plate(torso, 'bot-rig-red', 0.38, 0.3, 0.062, 0.028, m.botScarf, 0, 0.3, -0.14, 0.04, 0, 0, 12, 9, 0.82);
    loft(torso, 'bot-cummerbund-red', [{ y: 0.07, rx: 0.225, rz: 0.155 }, { y: 0.11, rx: 0.238, rz: 0.162 }, { y: 0.19, rx: 0.228, rz: 0.155 }, { y: 0.22, rx: 0.215, rz: 0.15 }], m.botScarf, 0, 0, 0.005, 0, 0, 0, 22);
    // Four magazine pouches across the chest.
    for (let i = 0; i < 4; i++) {
      const px = -0.135 + i * 0.09;
      pillow(torso, 0.075, 0.145, 0.06, 0.02, m.polymerBlack, px, 0.25, -0.205, 0.05, 0, 0);
      pillow(torso, 0.07, 0.03, 0.065, 0.012, m.botScarf, px, 0.32, -0.21, 0.05, 0, 0);
    }
    plate(torso, 'bot-rig-strap-red', 0.34, 0.045, 0.02, 0.016, m.gunMetalDark, 0, 0.335, -0.195, 0.05, 0, 0, 10, 4, 0.95);
    for (const side of [-1, 1] as const) {
      plate(torso, `bot-shoulder-strap-${side}`, 0.065, 0.23, 0.022, 0.016, m.polymerBlack, side * 0.135, 0.45, -0.13, -0.1, 0, side * -0.1, 5, 6);
      plate(torso, `bot-poncho-side-${side}`, 0.34, 0.26, 0.075, 0.022, m.botPoncho, side * 0.205, 0.42, 0.01, 0.05, side * Math.PI / 2, side * -0.25, 12, 8, 0.7);
    }
    // Back poncho drape + folds.
    cloth(torso, 'bot-poncho-back', 0.55, 0.68, 0.44, 14, 12, 0.045, 3, 0.025, m.botPoncho, 0, 0.5, 0.12, 0.12, Math.PI, 0);
    // Front poncho cowl collar + V-shape opening.
    plate(torso, 'bot-poncho-cowl', 0.42, 0.2, 0.075, 0.024, m.botPoncho, 0, 0.49, 0.015, -0.15, 0, 0, 12, 7, 0.8);
    loft(torso, 'bot-poncho-neck', [{ y: 0.5, rx: 0.17, rz: 0.14 }, { y: 0.56, rx: 0.195, rz: 0.155 }, { y: 0.61, rx: 0.15, rz: 0.125 }], m.botPoncho, 0, 0, 0.015, 0, 0, 0, 20);
    for (const side of [-1, 1] as const) {
      sweep(torso, `bot-poncho-trim-${side}`, [[side * 0.11, 0.53, -0.145], [side * 0.19, 0.44, -0.225], [side * 0.26, 0.32, -0.18]], [0.017, 0.019, 0.017, 0.013], m.botRedCloth, 0, 0, 0, 0, 0, 0, 14, 5);
    }
    // Red geometric hem accents on poncho.
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      pillow(torso, 0.085, 0.032, 0.02, 0.008, m.botRedCloth, Math.sin(a) * 0.25, 0.2, 0.03 + Math.cos(a) * 0.13, 0, a, 0);
    }
    // Back patch / ranger emblem.
    plate(torso, 'bot-ranger-back-rig', 0.28, 0.24, 0.04, 0.022, m.botTanDark, 0, 0.33, 0.16, 0, Math.PI, 0, 10, 8);
  }
}

export function buildRealisticBotHead(team: Team, head: THREE.Group): THREE.Group | null {
  const m = getRealisticMaterials();
  const blue = team === 'blue';
  if (blue) {
    // Full sealed tactical helmet.
    loft(head, 'bot-helmet-neck', [{ y: -0.23, rx: 0.085, rz: 0.088 }, { y: -0.16, rx: 0.078, rz: 0.08 }, { y: -0.09, rx: 0.088, rz: 0.09 }], m.polymerBlack, 0, 0, 0.01, 0, 0, 0, 18);
    sculpt(head, 'bot-helmet-shell', 0.19, 3, [0.94, 1.02, 0.98], (x, y, z) => [x * (1 - Math.max(0, -y) * 0.16), y, z], m.gunMetalDark, 0, 0.025, 0.01);
    // Layered helmet plates.
    plate(head, 'bot-helm-crown', 0.35, 0.25, 0.07, 0.028, m.armorSteel, 0, 0.12, 0.01, -Math.PI / 2 + 0.24, 0, 0, 12, 8, 0.78);
    plate(head, 'bot-helm-brow', 0.36, 0.14, 0.055, 0.024, m.armorDark, 0, 0.105, -0.135, 0.1, 0, 0, 12, 6, 0.88);
    for (const side of [-1, 1] as const) {
      plate(head, `bot-helm-cheek-${side}`, 0.16, 0.18, 0.045, 0.022, m.armorSteel, side * 0.12, -0.01, -0.09, 0, side * 0.55, side * -0.06, 8, 7);
      // Comm ear pods.
      lathe(head, `bot-helmet-pod-${side}`, [[-0.03, 0.055], [0, 0.068], [0.03, 0.055]], m.armorDark, side * 0.185, 0.015, 0.01, 0, 0, Math.PI / 2, 14);
      lathe(head, `bot-helmet-pod-cap-${side}`, [[0, 0.035], [0.025, 0.04]], m.botBlueAccent, side * 0.205, 0.015, 0.01, 0, 0, Math.PI / 2, 12);
    }
    // Glowing angular visor lenses + frame.
    plate(head, 'bot-visor-frame', 0.29, 0.075, 0.035, 0.018, m.polymerBlack, 0, 0.045, -0.17, 0.02, 0, 0, 10, 5, 0.92);
    for (const side of [-1, 1] as const) {
      plate(head, `bot-visor-lens-${side}`, 0.115, 0.038, 0.02, 0.012, m.botVisorGlow, side * 0.067, 0.045, -0.19, 0.02, side * -0.18, side * -0.12, 8, 4, 0.8, { castShadow: false });
      plate(head, `bot-visor-core-${side}`, 0.07, 0.014, 0.01, 0.006, m.botVisorCore, side * 0.065, 0.045, -0.203, 0.02, side * -0.18, side * -0.12, 6, 3, 0.8, { castShadow: false });
    }
    // Jaw respirator + cheek vents.
    plate(head, 'bot-helm-jaw', 0.22, 0.13, 0.06, 0.028, m.armorDark, 0, -0.075, -0.135, -0.08, 0, 0, 10, 6, 0.8);
    lathe(head, 'bot-helm-mask', [[-0.02, 0.04], [0.01, 0.052], [0.05, 0.044], [0.062, 0.03]], m.gunMetalDark, 0, -0.11, -0.13, -Math.PI / 2, 0, 0, 16);
    for (let i = 0; i < 2; i++) {
      pillow(head, 0.09, 0.012, 0.02, 0.004, m.polymerBlack, 0, -0.105 - i * 0.028, -0.2, 0, 0, 0, { castShadow: false });
    }
    // NVG mount + antenna.
    pillow(head, 0.065, 0.06, 0.05, 0.015, m.polymerBlack, 0, 0.135, -0.18);
    pillow(head, 0.035, 0.032, 0.045, 0.01, m.armorSteel, 0, 0.13, -0.2);
    loft(head, 'bot-helmet-ridge', [{ y: 0.16, rx: 0.035, rz: 0.105 }, { y: 0.19, rx: 0.028, rz: 0.12 }, { y: 0.215, rx: 0.02, rz: 0.095 }], m.armorSteel, 0, 0.02, 0.025, 0, 0, 0, 12);
    sweep(head, 'bot-antenna', [[0.185, 0.06, 0.06], [0.205, 0.15, 0.08], [0.2, 0.27, 0.1]], [0.017, 0.012, 0.008, 0.004], m.gunMetal, 0, 0, 0, 0, 0, 0, 12, 6);
    sculpt(head, 'bot-antenna-tip', 0.018, 1, [1, 1, 1], undefined, m.botBlueAccent, 0.2, 0.28, 0.1, 0, 0, 0, { castShadow: false });
    // Collar hoses.
    for (const side of [-1, 1] as const) {
      sweep(head, `bot-helm-hose-${side}`, [[side * 0.14, -0.07, -0.1], [side * 0.2, -0.15, 0.0], [side * 0.16, -0.22, 0.06]], [0.02, 0.022, 0.02, 0.016], m.rubber, 0, 0, 0, 0, 0, 0, 14, 6, { castShadow: false });
    }
    return null;
  }
  // Desert ranger: wrapped head, goggles, scarf, red headband with flowing tails.
  loft(head, 'bot-red-neck', [{ y: -0.23, rx: 0.088, rz: 0.09 }, { y: -0.16, rx: 0.08, rz: 0.083 }, { y: -0.08, rx: 0.086, rz: 0.088 }], m.botSkin, 0, 0, 0.01, 0, 0, 0, 16);
  // Sculpted face / skull.
  sculpt(head, 'bot-red-skull', 0.172, 3, [0.9, 1.04, 0.95], (x, y, z) => {
    const jaw = y < -0.03 ? 0.78 + (y / 0.172) * 0.16 : 1;
    const cheek = y > -0.12 && y < 0.02 && z < -0.05 ? 1.05 : 1;
    return [x * jaw * cheek, y, z * (z < 0 ? jaw : 1)];
  }, m.botSkin, 0, 0.015, 0);
  // Nose + brow + ears.
  sculpt(head, 'bot-red-nose', 0.03, 2, [0.75, 1.35, 1.15], undefined, m.botSkin, 0, 0.0, -0.172);
  plate(head, 'bot-red-brow', 0.22, 0.055, 0.025, 0.016, m.botSkin, 0, 0.075, -0.145, 0.18, 0, 0, 8, 4);
  for (const side of [-1, 1] as const) {
    sculpt(head, `bot-red-ear-${side}`, 0.048, 2, [0.45, 1.05, 0.78], undefined, m.botSkin, side * 0.158, 0.0, 0.015);
  }
  // Shemagh headwrap / cowl around skull and neck.
  cloth(head, 'bot-red-scarf-front', 0.42, 0.36, 0.24, 12, 8, 0.035, 2, 0.02, m.botScarf, 0, 0.06, -0.105, -0.18, 0, 0);
  cloth(head, 'bot-red-scarf-back', 0.46, 0.42, 0.38, 12, 10, 0.04, 2, 0.02, m.botScarf, 0, 0.14, 0.105, 0.16, Math.PI, 0);
  plate(head, 'bot-red-hood-top', 0.38, 0.34, 0.09, 0.022, m.botScarf, 0, 0.16, 0.02, Math.PI / 2, 0, 0, 12, 8, 0.78);
  loft(head, 'bot-red-cowl', [{ y: -0.2, rx: 0.14, rz: 0.135 }, { y: -0.12, rx: 0.165, rz: 0.145 }, { y: -0.04, rx: 0.14, rz: 0.125 }], m.botScarf, 0, 0, 0.015, 0, 0, 0, 20);
  // Reflective desert goggles.
  plate(head, 'bot-red-goggle-strap', 0.35, 0.07, 0.03, 0.018, m.leatherBrown, 0, 0.055, -0.01, 0, 0, 0, 10, 5, 0.86);
  plate(head, 'bot-red-goggle-frame', 0.27, 0.095, 0.04, 0.02, m.gunMetalDark, 0, 0.055, -0.145, 0.06, 0, 0, 10, 5, 0.84);
  for (const side of [-1, 1] as const) {
    plate(head, `bot-red-goggle-lens-${side}`, 0.105, 0.062, 0.03, 0.014, m.lens, side * 0.066, 0.055, -0.168, 0.06, side * -0.18, side * -0.1, 8, 5, 0.82, { castShadow: false });
  }
  // Beard / stubble along jaw.
  for (let i = 0; i < 5; i++) {
    const x = -0.09 + i * 0.045;
    sweep(head, `bot-red-beard-${i}`, [[x, -0.055, -0.14], [x * 0.9, -0.11, -0.12], [x * 0.75, -0.155, -0.075]], [0.022, 0.02, 0.014, 0.006], m.botHair, 0, 0, 0, 0, 0, 0, 10, 5);
  }
  // Red headband + knot.
  loft(head, 'bot-red-headband', [{ y: 0.11, rx: 0.182, rz: 0.176 }, { y: 0.13, rx: 0.188, rz: 0.18 }, { y: 0.155, rx: 0.178, rz: 0.17 }], m.botRedCloth, 0, 0, 0.01, 0, 0, 0, 22);
  sculpt(head, 'bot-red-headband-knot', 0.036, 1, [1.1, 0.9, 0.8], undefined, m.botRedCloth, -0.15, 0.13, 0.09);
  // Flowing cloth tails animated as a group.
  const tail = new THREE.Group();
  tail.position.set(-0.15, 0.13, 0.1);
  head.add(tail);
  cloth(tail, 'bot-red-tail-a', 0.09, 0.075, 0.38, 6, 10, 0.022, 2, 0.05, m.botRedCloth, -0.12, 0.02, 0.04, 0.12, -0.85, 0.1);
  cloth(tail, 'bot-red-tail-b', 0.07, 0.06, 0.3, 6, 8, 0.02, 2, 0.05, m.botRedClothDark, -0.08, 0.0, 0.02, 0.2, -0.55, -0.05);
  // Small rebel / ranger pauldron cloth on head? skip.
  return tail;
}

export function buildRealisticBotArm(team: Team, torso: THREE.Group, side: -1 | 1): { upper: THREE.Group; fore: THREE.Group; meshes: THREE.Mesh[] } {
  const m = getRealisticMaterials();
  const upper = new THREE.Group();
  const fore = new THREE.Group();
  torso.add(upper, fore);
  const blue = team === 'blue';
  const skin = blue ? m.polymerBlack : m.botSkin;
  const sleeve = blue ? m.polymerBlack : m.botTan;
  const armR = blue ? 0.083 : 0.074;

  // Upper arm loft.
  loft(
    upper,
    `bot-uarm-${team}`,
    [
      { y: 0.06, rx: armR * 0.85, rz: armR * 0.82 },
      { y: 0, rx: armR, rz: armR * 0.95 },
      { y: -0.1, rx: armR * 0.96, rz: armR * 0.93 },
      { y: -0.2, rx: armR * 0.8, rz: armR * 0.78 },
      { y: -BOT_UPPER_ARM - 0.03, rx: armR * 0.68, rz: armR * 0.66 },
    ],
    sleeve,
    0, 0, 0, 0, 0, 0, 16,
  );
  if (blue) {
    // Upper arm armor sleeve + shoulder cap.
    plate(upper, 'bot-arm-armor-blue', 0.15, 0.17, 0.042, 0.022, m.armorDark, side * 0.06, -0.08, 0, 0, side * Math.PI / 2, 0, 8, 7);
    plate(upper, 'bot-arm-trim-blue', 0.13, 0.04, 0.025, 0.016, m.botBlueAccent, side * 0.065, -0.18, 0, 0, side * Math.PI / 2, 0, 6, 4);
    bolt(upper, m.armorSteel, side * 0.08, -0.06, -0.02, 'x', 0.011);
  } else {
    // Rolled sleeve cuff.
    loft(upper, 'bot-red-cuff', [{ y: -0.17, rx: armR * 0.88, rz: armR * 0.86 }, { y: -0.19, rx: armR * 1.06, rz: armR * 1.02 }, { y: -0.24, rx: armR * 1.02, rz: armR * 0.98 }, { y: -0.26, rx: armR * 0.83, rz: armR * 0.8 }], m.botTanDark, 0, 0, 0, 0, 0, 0, 16);
  }

  // Forearm loft.
  loft(
    fore,
    `bot-forearm-${team}`,
    [
      { y: 0.04, rx: armR * 0.78, rz: armR * 0.75 },
      { y: 0, rx: armR * 0.72, rz: armR * 0.7 },
      { y: -0.09, rx: armR * 0.84, rz: armR * 0.79 },
      { y: -0.18, rx: armR * 0.7, rz: armR * 0.66 },
      { y: -BOT_FORE_ARM - 0.02, rx: armR * 0.55, rz: armR * 0.52 },
    ],
    blue ? m.polymerBlack : skin,
    0, 0, 0, 0, 0, 0, 16,
  );
  if (blue) {
    // Armored bracer + blue wrist ring + glove.
    plate(fore, 'bot-bracer-blue', 0.125, 0.19, 0.038, 0.02, m.armorDark, side * 0.045, -0.13, 0, 0, side * Math.PI / 2, 0, 8, 8);
    loft(fore, 'bot-wrist-blue', [{ y: -0.205, rx: armR * 0.68, rz: armR * 0.66 }, { y: -0.19, rx: armR * 0.8, rz: armR * 0.77 }, { y: -0.155, rx: armR * 0.8, rz: armR * 0.77 }, { y: -0.14, rx: armR * 0.68, rz: armR * 0.66 }], m.botBlueAccent, 0, 0, 0, 0, 0, 0, 16);
    bolt(fore, m.armorSteel, side * 0.058, -0.12, -0.02, 'x', 0.009);
  } else {
    // Bandage wraps + leather glove cuff.
    for (let i = 0; i < 2; i++) {
      loft(fore, `bot-red-wrap-${i}`, [{ y: -0.12 - i * 0.065, rx: armR * 0.7, rz: armR * 0.67 }, { y: -0.11 - i * 0.065, rx: armR * 0.83, rz: armR * 0.79 }, { y: -0.075 - i * 0.065, rx: armR * 0.83, rz: armR * 0.79 }, { y: -0.06 - i * 0.065, rx: armR * 0.71, rz: armR * 0.68 }], i === 0 ? m.botRedCloth : m.botTanDark, 0, 0, 0, 0, 0, 0, 16);
    }
    plate(fore, 'bot-glove-cuff', 0.12, 0.075, 0.03, 0.018, m.leatherBrown, 0, -0.205, 0, 0, side * Math.PI / 2, 0, 8, 5);
  }
  botFingers(fore, team, side);
  return { upper, fore, meshes: [] };
}
