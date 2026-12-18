import * as THREE from 'three';
import {
  RigBuilder,
  zGlow,
  zToon,
} from '../zombieCharacterKit';
import {
  createBlobShadow,
  instantiateTemplates,
  mergeGroupByMaterial,
  type MergedMeshTemplate,
} from '../meshBatch';
import { FALLEN_COLORS, CAPTAIN_SCALE, SEPIKS_SCALE, type FallenKind } from './fallenData';

export type FallenAnim =
  | 'idle'
  | 'walk'
  | 'attack'
  | 'aim'
  | 'fire'
  | 'charge'
  | 'stagger'
  | 'blink'
  | 'summon'
  | 'hit';

export interface FallenRig {
  readonly root: THREE.Group;
  readonly dead: boolean;
  update(dt: number, speedRatio: number, anim: FallenAnim, progress: number): void;
  die(): void;
  updateDeath(dt: number): void;
  setShield?(active: boolean, ratio: number, dt: number): void;
  dispose(): void;
}

const MAT = {
  rust: zToon(FALLEN_COLORS.rust, { vibrant: true, roughness: 0.72, metalness: 0.28 }),
  rustDark: zToon(FALLEN_COLORS.rustDark, { vibrant: true, roughness: 0.78, metalness: 0.24 }),
  armor: zToon(FALLEN_COLORS.armor, { roughness: 0.62, metalness: 0.42 }),
  metal: zToon(FALLEN_COLORS.metal, { roughness: 0.5, metalness: 0.58 }),
  metalDark: zToon(FALLEN_COLORS.metalDark, { roughness: 0.55, metalness: 0.52 }),
  cloth: zToon(FALLEN_COLORS.cloth, { roughness: 0.92, metalness: 0.02 }),
  clothDark: zToon(FALLEN_COLORS.clothDark, { roughness: 0.94, metalness: 0.02 }),
  capeRed: zToon('#7a2e27', { vibrant: true, roughness: 0.9, metalness: 0.02 }),
  fur: zToon(FALLEN_COLORS.fur, { roughness: 0.96, metalness: 0.0 }),
  purple: zToon('#5b3f91', { vibrant: true, roughness: 0.55, metalness: 0.42 }),
  purpleDark: zToon('#35284f', { roughness: 0.6, metalness: 0.46 }),
};

const GLOW = {
  arc: zGlow(FALLEN_COLORS.arc),
  arcHot: zGlow(FALLEN_COLORS.arcSoft),
  void: zGlow(FALLEN_COLORS.void),
  voidHot: zGlow(FALLEN_COLORS.voidSoft),
  shrapnel: zGlow(FALLEN_COLORS.shrapnel),
};

interface PartDef {
  name: string;
  parent: string;
  x: number;
  y: number;
  z: number;
}

interface CachedRig {
  templates: Record<string, MergedMeshTemplate[]>;
  parts: PartDef[];
}

const rigCache = new Map<FallenKind, CachedRig>();

function humanoidParts(kind: 'dreg' | 'vandal' | 'captain'): PartDef[] {
  const dreg = kind === 'dreg';
  const captain = kind === 'captain';
  const hipY = dreg ? 0.78 : captain ? 1.04 : 0.98;
  const hipW = dreg ? 0.13 : captain ? 0.18 : 0.15;
  const thigh = dreg ? 0.38 : captain ? 0.48 : 0.44;
  const headY = dreg ? 0.58 : captain ? 0.78 : 0.72;
  const shoulderW = dreg ? 0.27 : captain ? 0.46 : 0.34;
  const shoulderY = dreg ? 0.44 : captain ? 0.64 : 0.55;
  const upperArm = dreg ? 0.28 : captain ? 0.4 : 0.34;
  const lowW = dreg ? 0.29 : captain ? 0.4 : 0.31;
  const lowY = dreg ? 0.27 : captain ? 0.42 : 0.34;
  const parts: PartDef[] = [
    { name: 'torso', parent: 'root', x: 0, y: hipY, z: 0 },
    { name: 'head', parent: 'torso', x: 0, y: headY, z: 0 },
    { name: 'cape', parent: 'torso', x: 0, y: shoulderY - 0.02, z: 0.12 },
    { name: 'weapon', parent: 'torso', x: shoulderW * 0.72, y: shoulderY * 0.72, z: -0.28 },
    { name: 'armL', parent: 'torso', x: -shoulderW, y: shoulderY, z: 0 },
    { name: 'foreL', parent: 'armL', x: 0, y: -upperArm, z: 0 },
    { name: 'armR', parent: 'torso', x: shoulderW, y: shoulderY, z: 0 },
    { name: 'foreR', parent: 'armR', x: 0, y: -upperArm, z: 0 },
    { name: 'legL', parent: 'root', x: -hipW, y: hipY, z: 0 },
    { name: 'shinL', parent: 'legL', x: 0, y: -thigh, z: 0 },
    { name: 'legR', parent: 'root', x: hipW, y: hipY, z: 0 },
    { name: 'shinR', parent: 'legR', x: 0, y: -thigh, z: 0 },
  ];
  if (!dreg) {
    parts.push(
      { name: 'armL2', parent: 'torso', x: -lowW, y: lowY, z: 0 },
      { name: 'foreL2', parent: 'armL2', x: 0, y: -0.24, z: 0 },
      { name: 'armR2', parent: 'torso', x: lowW, y: lowY, z: 0 },
      { name: 'foreR2', parent: 'armR2', x: 0, y: -0.24, z: 0 },
    );
  }
  return parts;
}

function skeletonParts(kind: FallenKind): PartDef[] {
  if (kind === 'shank') {
    return [{ name: 'body', parent: 'root', x: 0, y: 0, z: 0 }];
  }
  if (kind === 'sepiks') {
    return [
      { name: 'core', parent: 'root', x: 0, y: 0, z: 0 },
      { name: 'eye', parent: 'core', x: 0, y: 0, z: -0.82 },
    ];
  }
  return humanoidParts(kind);
}

function createSkeleton(kind: FallenKind): { root: THREE.Group; groups: Record<string, THREE.Group> } {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  if (kind === 'captain') root.scale.setScalar(CAPTAIN_SCALE);
  if (kind === 'sepiks') root.scale.setScalar(SEPIKS_SCALE);
  const groups: Record<string, THREE.Group> = { root };
  for (const part of skeletonParts(kind)) {
    const g = new THREE.Group();
    g.position.set(part.x, part.y, part.z);
    groups[part.name] = g;
    groups[part.parent].add(g);
  }
  return { root, groups };
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

function buildDreg(b: RigBuilder, g: Record<string, THREE.Group>): void {
  const torso = g.torso;
  b.box(torso, 0.42, 0.42, 0.28, MAT.cloth, 0, 0.2, 0, 0, 0, 0, { outline: 1.05 });
  b.box(torso, 0.36, 0.3, 0.3, MAT.rustDark, 0, 0.19, 0.01, 0, 0, 0, { outline: 1.04 });
  b.box(torso, 0.22, 0.18, 0.04, MAT.metal, 0, 0.28, -0.16, 0.05, 0, 0);
  b.box(torso, 0.46, 0.075, 0.32, MAT.clothDark, 0, -0.02, 0);
  b.box(torso, 0.08, 0.08, 0.06, MAT.metal, 0, -0.01, -0.17);
  b.box(torso, 0.28, 0.46, 0.035, MAT.capeRed, 0, -0.2, 0.16, -0.12, 0, 0);
  b.box(torso, 0.2, 0.38, 0.035, MAT.capeRed, 0, -0.16, -0.16, 0.08, 0, 0);
  b.box(torso, 0.25, 0.12, 0.27, MAT.rust, -0.24, 0.34, 0, 0, 0, 0.22, { outline: 1.04 });
  // Ether harness / back canisters.
  b.cyl(torso, 0.055, 0.06, 0.28, MAT.metalDark, -0.11, 0.25, 0.19);
  b.cyl(torso, 0.055, 0.06, 0.28, MAT.metalDark, 0.11, 0.25, 0.19);
  b.sphere(torso, 0.04, GLOW.arc, -0.11, 0.39, 0.19, 1, 1, 1, { shadow: false }, 6, 5);
  b.sphere(torso, 0.04, GLOW.arc, 0.11, 0.39, 0.19, 1, 1, 1, { shadow: false }, 6, 5);
  // Hood + mask.
  const head = g.head;
  b.sphere(head, 0.21, MAT.rust, 0, 0.02, 0, 0.95, 1.05, 0.95, { outline: 1.06 });
  b.box(head, 0.22, 0.22, 0.1, MAT.metalDark, 0, -0.02, -0.17, 0, 0, 0, { outline: 1.04 });
  b.box(head, 0.15, 0.035, 0.025, GLOW.arc, 0, 0.035, -0.225);
  b.box(head, 0.07, 0.07, 0.08, MAT.metal, 0, -0.09, -0.21);
  b.box(head, 0.04, 0.04, 0.04, MAT.clothDark, -0.075, -0.09, -0.2);
  b.box(head, 0.04, 0.04, 0.04, MAT.clothDark, 0.075, -0.09, -0.2);
  b.cone(head, 0.14, 0.14, MAT.rustDark, 0, 0.16, 0.06, 0.35, 0, 0);
  // Arms + shock daggers.
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? g.armL : g.armR;
    const fore = side < 0 ? g.foreL : g.foreR;
    b.capsule(arm, 0.055, 0.18, MAT.cloth, 0, -0.13, 0, 0, 0, 0, { outline: 1.04 });
    b.box(arm, 0.14, 0.1, 0.15, MAT.rustDark, side * 0.025, -0.03, 0, 0, 0, side * 0.15);
    b.capsule(fore, 0.05, 0.16, MAT.clothDark, 0, -0.11, 0, 0, 0, 0, { outline: 1.04 });
    b.box(fore, 0.085, 0.05, 0.095, MAT.metal, 0, -0.19, 0);
    b.box(fore, 0.05, 0.06, 0.05, MAT.metalDark, 0, -0.24, -0.04);
    b.box(fore, 0.035, 0.025, 0.36, GLOW.arc, 0, -0.25, -0.23);
    b.box(fore, 0.012, 0.012, 0.3, GLOW.arcHot, 0, -0.232, -0.23);
    b.box(fore, 0.1, 0.03, 0.06, MAT.metalDark, 0, -0.24, -0.06);
  }
  // Legs.
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? g.legL : g.legR;
    const shin = side < 0 ? g.shinL : g.shinR;
    b.capsule(leg, 0.075, 0.24, MAT.clothDark, 0, -0.16, 0, 0, 0, 0, { outline: 1.04 });
    b.box(leg, 0.12, 0.09, 0.14, MAT.metal, side * 0.02, -0.1, -0.055);
    b.capsule(shin, 0.065, 0.22, MAT.cloth, 0, -0.17, 0, 0, 0, 0, { outline: 1.04 });
    b.box(shin, 0.11, 0.14, 0.12, MAT.clothDark, 0, -0.12, 0.015);
    b.box(shin, 0.105, 0.1, 0.15, MAT.metalDark, 0, -0.26, -0.05, 0.08, 0, 0);
    b.box(shin, 0.12, 0.04, 0.22, MAT.metalDark, 0, -0.33, -0.07);
  }
}

function buildVandal(b: RigBuilder, g: Record<string, THREE.Group>, captain: boolean): void {
  const torso = g.torso;
  const bulk = captain ? 1.38 : 1;
  b.box(torso, 0.46 * bulk, 0.54 * bulk, 0.3 * bulk, MAT.cloth, 0, 0.2, 0, 0, 0, 0, { outline: 1.05 });
  b.box(torso, 0.44 * bulk, 0.4 * bulk, 0.35 * bulk, MAT.rust, 0, 0.28, -0.015, 0, 0, 0, { outline: 1.05 });
  b.box(torso, 0.3 * bulk, 0.16 * bulk, 0.06, MAT.armor, 0, 0.38, -0.19 * bulk, 0.08, 0, 0);
  b.box(torso, 0.075, 0.075, 0.05, GLOW.arc, 0, 0.32, -0.21 * bulk);
  b.box(torso, 0.5 * bulk, 0.085, 0.34 * bulk, MAT.clothDark, 0, -0.03, 0);
  b.box(torso, 0.09, 0.09, 0.06, MAT.metal, 0, -0.005, -0.19 * bulk);
  // Tattered cape + spine armor.
  const cape = g.cape;
  b.box(cape, 0.56 * bulk, 0.65 * bulk, 0.045, MAT.capeRed, 0, -0.34 * bulk, 0.18, -0.12, 0, 0);
  b.box(cape, 0.42 * bulk, 0.35 * bulk, 0.05, MAT.rustDark, 0, -0.68 * bulk, 0.24, -0.2, 0, 0);
  b.box(cape, 0.5 * bulk, 0.12, 0.12, MAT.metalDark, 0, 0.1, 0.13);
  b.box(cape, 0.08, 0.28, 0.04, GLOW.arc, 0, 0.08, 0.2);
  if (captain) {
    // Family crest on the cape + thruster pack.
    b.box(cape, 0.2, 0.12, 0.025, MAT.fur, 0, -0.3, 0.165, -0.12, 0, 0);
    b.box(cape, 0.07, 0.36, 0.025, MAT.fur, 0, -0.4, 0.19, -0.16, 0, 0);
    b.box(cape, 0.24, 0.06, 0.025, MAT.fur, 0, -0.52, 0.22, -0.18, 0, 0);
    b.cyl(cape, 0.085, 0.095, 0.34, MAT.metalDark, -0.22, 0.16, 0.28, 0.12, 0, 0);
    b.cyl(cape, 0.085, 0.095, 0.34, MAT.metalDark, 0.22, 0.16, 0.28, 0.12, 0, 0);
    b.sphere(cape, 0.07, GLOW.arc, -0.24, -0.02, 0.31, 1, 1, 1, { shadow: false }, 6, 5);
    b.sphere(cape, 0.07, GLOW.arc, 0.24, -0.02, 0.31, 1, 1, 1, { shadow: false }, 6, 5);
  } else {
    b.cyl(cape, 0.06, 0.07, 0.34, MAT.metalDark, 0.2, 0.16, 0.24, 0.15, 0, 0);
    b.sphere(cape, 0.05, GLOW.arc, 0.21, -0.02, 0.28, 1, 1, 1, { shadow: false }, 6, 5);
  }
  // Head / helmet.
  const head = g.head;
  b.sphere(head, 0.23, MAT.metalDark, 0, 0.01, 0, 0.94, 1.02, 0.95, { outline: 1.06 });
  b.box(head, 0.3, 0.22, 0.12, MAT.armor, 0, 0.02, -0.15, 0, 0, 0, { outline: 1.04 });
  b.box(head, 0.075, 0.04, 0.03, GLOW.arc, -0.08, 0.045, -0.22);
  b.box(head, 0.075, 0.04, 0.03, GLOW.arc, 0.08, 0.045, -0.22);
  b.box(head, 0.15, 0.05, 0.07, MAT.metal, 0, -0.09, -0.19);
  // Horns / crown.
  b.cone(head, 0.06, 0.26, MAT.metal, -0.14, 0.2, 0.01, 0, 0, 0.45);
  b.cone(head, 0.06, 0.26, MAT.metal, 0.14, 0.2, 0.01, 0, 0, -0.45);
  if (captain) {
    b.cone(head, 0.05, 0.2, MAT.rustDark, 0, 0.24, 0.02);
    b.cone(head, 0.04, 0.16, MAT.rustDark, -0.2, 0.14, 0.03, 0, 0, 0.75);
    b.cone(head, 0.04, 0.16, MAT.rustDark, 0.2, 0.14, 0.03, 0, 0, -0.75);
    // White fur collar.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.sphere(torso, 0.1, MAT.fur, Math.cos(a) * 0.3, 0.53, Math.sin(a) * 0.24, 1.15, 0.9, 1.05, {}, 7, 5);
    }
  }
  // Shoulder armor + spikes.
  for (const side of [-1, 1] as const) {
    const sw = (captain ? 0.46 : 0.34) + 0.05;
    b.box(torso, 0.22 * bulk, 0.16 * bulk, 0.3 * bulk, MAT.rust, side * sw, captain ? 0.65 : 0.55, 0, 0, 0, side * -0.18, { outline: 1.04 });
    b.box(torso, 0.16, 0.1, 0.24, MAT.metal, side * (sw + 0.02), captain ? 0.75 : 0.64, 0, 0, 0, side * -0.22);
    if (captain) {
      for (let i = -1; i <= 1; i++) {
        b.cone(torso, 0.045, 0.2, MAT.metalDark, side * (sw + 0.06), 0.82, i * 0.1, 0, 0, side * -0.5);
      }
    }
  }
  // Four arms.
  for (const side of [-1, 1] as const) {
    const arm = side < 0 ? g.armL : g.armR;
    const fore = side < 0 ? g.foreL : g.foreR;
    const arm2 = side < 0 ? g.armL2 : g.armR2;
    const fore2 = side < 0 ? g.foreL2 : g.foreR2;
    b.capsule(arm, 0.065, 0.22, MAT.cloth, 0, -0.16, 0, 0, 0, 0, { outline: 1.04 });
    b.box(arm, 0.15, 0.12, 0.16, MAT.rustDark, side * 0.015, -0.02, 0);
    b.capsule(fore, 0.058, 0.22, MAT.clothDark, 0, -0.13, 0, 0, 0, 0, { outline: 1.04 });
    b.box(fore, 0.1, 0.08, 0.11, MAT.metalDark, 0, -0.23, 0);
    b.capsule(arm2, 0.052, 0.15, MAT.clothDark, 0, -0.12, 0, 0, 0, 0, { outline: 1.03 });
    b.capsule(fore2, 0.046, 0.16, MAT.cloth, 0, -0.1, 0, 0, 0, 0, { outline: 1.03 });
    b.box(fore2, 0.085, 0.07, 0.09, MAT.metal, 0, -0.17, 0);
  }
  // Legs.
  for (const side of [-1, 1] as const) {
    const leg = side < 0 ? g.legL : g.legR;
    const shin = side < 0 ? g.shinL : g.shinR;
    b.capsule(leg, 0.09 * bulk, 0.28 * bulk, MAT.clothDark, 0, -0.19 * bulk, 0, 0, 0, 0, { outline: 1.04 });
    b.box(leg, 0.16 * bulk, 0.2 * bulk, 0.16, MAT.rustDark, 0, -0.12 * bulk, -0.06, 0.08, 0, 0, { outline: 1.04 });
    b.capsule(shin, 0.08 * bulk, 0.25 * bulk, MAT.rustDark, 0, -0.2 * bulk, 0, 0, 0, 0, { outline: 1.04 });
    b.box(shin, 0.15 * bulk, 0.2 * bulk, 0.15, MAT.metal, 0, -0.16 * bulk, 0.01);
    b.box(shin, 0.14 * bulk, 0.12 * bulk, 0.2, MAT.metalDark, 0, -0.34 * bulk, -0.05, 0.06, 0, 0);
    b.box(shin, 0.16 * bulk, 0.05, 0.28, MAT.metalDark, 0, -0.43 * bulk, -0.07);
  }
  // Wire rifle / shrapnel launcher.
  const weapon = g.weapon;
  if (captain) {
    b.box(weapon, 0.18, 0.2, 0.72, MAT.metalDark, 0, 0, -0.1, 0, 0, 0, { outline: 1.05 });
    b.cyl(weapon, 0.075, 0.085, 0.7, MAT.metal, 0, 0.015, -0.65, Math.PI / 2, 0, 0);
    b.cyl(weapon, 0.12, 0.12, 0.2, MAT.rustDark, 0, -0.03, 0.22, 0, 0, Math.PI / 2);
    b.cyl(weapon, 0.13, 0.13, 0.08, MAT.metalDark, 0, 0.015, -0.98, Math.PI / 2, 0, 0);
    b.box(weapon, 0.08, 0.14, 0.2, MAT.metalDark, 0, -0.16, 0.12, 0.2, 0, 0);
    b.box(weapon, 0.1, 0.035, 0.42, GLOW.shrapnel, 0, 0.115, -0.36);
    b.sphere(weapon, 0.075, GLOW.shrapnel, 0, -0.06, 0.23, 1, 1, 1, { shadow: false }, 6, 5);
  } else {
    b.box(weapon, 0.08, 0.12, 0.62, MAT.metalDark, 0, 0, -0.08, 0, 0, 0, { outline: 1.04 });
    b.cyl(weapon, 0.03, 0.035, 0.72, MAT.metal, 0, 0.02, -0.6, Math.PI / 2, 0, 0);
    b.cyl(weapon, 0.055, 0.055, 0.24, MAT.metalDark, 0, 0.115, -0.2, Math.PI / 2, 0, 0);
    b.box(weapon, 0.035, 0.035, 0.18, GLOW.arc, 0, 0.13, -0.17);
    b.box(weapon, 0.07, 0.05, 0.16, GLOW.arc, 0, 0.02, -0.86);
    b.box(weapon, 0.075, 0.15, 0.11, MAT.metalDark, 0, -0.12, 0.08, 0.18, 0, 0);
    // Lower-left arc pistol.
    const pistol = g.foreL2 ?? torso;
    b.box(pistol, 0.07, 0.1, 0.22, MAT.metalDark, 0, -0.2, -0.15, 0, 0, 0);
    b.box(pistol, 0.04, 0.035, 0.13, GLOW.arc, 0, -0.17, -0.29);
  }
}

function buildShank(b: RigBuilder, g: Record<string, THREE.Group>): void {
  const body = g.body;
  b.box(body, 0.58, 0.46, 0.5, MAT.rust, 0, 0.04, 0, 0, 0, 0, { outline: 1.06 });
  b.box(body, 0.46, 0.34, 0.44, MAT.metalDark, 0, 0, 0.02);
  b.box(body, 0.28, 0.12, 0.08, MAT.armor, 0, 0.18, -0.25);
  b.box(body, 0.34, 0.14, 0.06, MAT.rustDark, 0, -0.15, -0.24);
  // Four thruster/wing pods.
  for (const side of [-1, 1] as const) {
    b.box(body, 0.46, 0.07, 0.24, MAT.rust, side * 0.52, 0.13, -0.06, 0, side * 0.35, side * 0.2, { outline: 1.04 });
    b.box(body, 0.36, 0.06, 0.22, MAT.rustDark, side * 0.5, -0.03, 0.22, 0, side * -0.45, side * 0.16);
    b.cyl(body, 0.035, 0.05, 0.18, MAT.metal, side * 0.73, 0.09, -0.05, Math.PI / 2, 0, 0);
    b.sphere(body, 0.06, GLOW.arc, side * 0.76, 0.09, 0.05, 1, 1, 1, { shadow: false }, 6, 5);
    b.cyl(body, 0.03, 0.045, 0.16, MAT.metal, side * 0.7, -0.05, 0.19, Math.PI / 2, 0, 0);
    b.sphere(body, 0.05, GLOW.arc, side * 0.72, -0.05, 0.28, 1, 1, 1, { shadow: false }, 6, 5);
  }
  // Twin under-slung cannons.
  for (const side of [-1, 1] as const) {
    b.cyl(body, 0.055, 0.07, 0.42, MAT.metalDark, side * 0.24, -0.25, -0.28, Math.PI / 2, 0, 0, {}, 8);
    b.cyl(body, 0.04, 0.045, 0.22, MAT.metal, side * 0.24, -0.25, -0.56, Math.PI / 2, 0, 0, {}, 7);
    b.sphere(body, 0.045, GLOW.arc, side * 0.24, -0.25, -0.68, 1, 1, 1, { shadow: false }, 6, 5);
  }
  // Optical eye housing + antennae.
  b.cyl(body, 0.16, 0.17, 0.1, MAT.metalDark, 0, 0.02, -0.27, Math.PI / 2, 0, 0, {}, 10);
  b.cyl(body, 0.04, 0.04, 0.28, MAT.metal, -0.16, 0.34, 0.05, 0, 0, 0.12);
  b.cyl(body, 0.04, 0.04, 0.28, MAT.metal, 0.16, 0.34, 0.05, 0, 0, -0.12);
}

function buildSepiks(b: RigBuilder, g: Record<string, THREE.Group>): void {
  const core = g.core;
  b.sphere(core, 0.88, MAT.metalDark, 0, 0, 0, 1, 1, 1, { outline: 1.05 }, 16, 12);
  // Layered purple armor plates around the sphere.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.sin(a) * 0.7;
    const z = Math.cos(a) * 0.7;
    b.box(core, 0.46, 0.3, 0.32, MAT.purple, x, 0.48, z, 0.55, 0, 0, { outline: 1.04 });
    b.box(core, 0.5, 0.34, 0.3, MAT.purpleDark, x, -0.47, z, -0.55, 0, 0, { outline: 1.04 });
    b.box(core, 0.38, 0.5, 0.32, i % 2 === 0 ? MAT.purple : MAT.purpleDark, x, 0, z, 0, a, 0, { outline: 1.04 });
  }
  // Top/bottom caps.
  b.cyl(core, 0.46, 0.62, 0.24, MAT.purple, 0, 0.82, 0, 0, 0, 0, { outline: 1.04 }, 12);
  b.cyl(core, 0.5, 0.38, 0.3, MAT.metalDark, 0, -0.75, 0, 0, 0, 0, { outline: 1.04 }, 12);
  // Glowing seams.
  for (let i = 0; i < 4; i++) {
    b.torus(core, 0.88, 0.025, GLOW.void, 0, 0, 0, (i * Math.PI) / 4, 0, Math.PI / 2, { shadow: false }, 5, 16);
  }
  b.cyl(core, 0.43, 0.43, 0.12, MAT.metal, 0, 0, -0.82, Math.PI / 2, 0, 0);
  b.torus(core, 0.38, 0.055, MAT.rustDark, 0, 0, -0.89, 0, 0, 0, { shadow: false }, 6, 16);
  b.torus(core, 0.2, 0.035, GLOW.void, 0, 0, -0.9, 0, 0, 0, { shadow: false }, 5, 14);
  // Hanging cables beneath.
  for (const [dx, dz, len] of [
    [-0.35, 0.12, 0.55],
    [0.35, 0.12, 0.55],
    [0, -0.16, 0.7],
    [-0.16, 0.32, 0.48],
    [0.16, 0.32, 0.48],
  ] as const) {
    b.capsule(core, 0.035, len, MAT.metalDark, dx, -0.95 - len * 0.4, dz, 0, 0, dx * 0.6);
    b.sphere(core, 0.05, GLOW.void, dx, -0.95 - len * 0.82, dz, 1, 1, 1, { shadow: false }, 6, 5);
  }
}

function buildMeshes(kind: FallenKind, b: RigBuilder, groups: Record<string, THREE.Group>): void {
  if (kind === 'dreg') buildDreg(b, groups);
  else if (kind === 'vandal') buildVandal(b, groups, false);
  else if (kind === 'captain') buildVandal(b, groups, true);
  else if (kind === 'shank') buildShank(b, groups);
  else buildSepiks(b, groups);
  if (kind === 'shank') {
    const body = groups.body;
    // Extra antenna + top fin.
    b.cone(body, 0.08, 0.22, MAT.rustDark, 0, 0.35, 0.08);
  }
}

const eyeGeo = new THREE.SphereGeometry(1, 10, 8);
eyeGeo.userData.shared = true;
const haloGeo = new THREE.TorusGeometry(1, 0.08, 6, 20);
haloGeo.userData.shared = true;
const shieldGeo = new THREE.IcosahedronGeometry(1, 1);
shieldGeo.userData.shared = true;

class FallenRigImpl implements FallenRig {
  readonly root: THREE.Group;
  dead = false;
  private readonly kind: FallenKind;
  private readonly groups: Record<string, THREE.Group>;
  private readonly basePos = new Map<string, THREE.Vector3>();
  private readonly baseRot = new Map<string, THREE.Euler>();
  private walkPhase = Math.random() * Math.PI * 2;
  private elapsed = 0;
  private deathT = 0;
  private deathSide = Math.random() < 0.5 ? -1 : 1;
  private eyeMesh: THREE.Mesh | null = null;
  private eyeHalo: THREE.Mesh | null = null;
  private shieldMesh: THREE.Mesh | null = null;
  private shieldMat: THREE.MeshBasicMaterial | null = null;
  private shieldRing: THREE.Mesh | null = null;
  private shieldPulse = 0;

  constructor(kind: FallenKind) {
    this.kind = kind;
    const sk = createSkeleton(kind);
    this.root = sk.root;
    this.groups = sk.groups;
    for (const part of skeletonParts(kind)) {
      const grp = this.groups[part.name];
      this.basePos.set(part.name, grp.position.clone());
      this.baseRot.set(part.name, grp.rotation.clone());
    }
    const cached = rigCache.get(kind);
    if (cached) {
      for (const part of cached.parts) {
        const grp = this.groups[part.name];
        if (grp) instantiateTemplates(grp, cached.templates[part.name] ?? []);
      }
    } else {
      const b = new RigBuilder();
      buildMeshes(kind, b, this.groups);
      const parts = skeletonParts(kind);
      const templates: Record<string, MergedMeshTemplate[]> = {};
      for (const part of parts) {
        const grp = this.groups[part.name];
        const exclude = new Set<THREE.Object3D>();
        for (const other of parts) {
          if (other.parent === part.name) exclude.add(this.groups[other.name]);
        }
        templates[part.name] = mergeGroupByMaterial(grp, { exclude, markShared: true });
      }
      b.dispose();
      rigCache.set(kind, { templates, parts });
    }
    if (kind !== 'shank' && kind !== 'sepiks') {
      this.root.add(createBlobShadow(kind === 'captain' ? 1.2 : kind === 'vandal' ? 0.95 : 0.8));
    } else if (kind === 'shank') {
      this.eyeMesh = new THREE.Mesh(eyeGeo, GLOW.arc);
      this.eyeMesh.scale.setScalar(0.12);
      this.eyeMesh.position.set(0, 0.02, -0.34);
      this.eyeMesh.castShadow = false;
      this.groups.body.add(this.eyeMesh);
    } else if (kind === 'sepiks') {
      const eye = this.groups.eye;
      this.eyeMesh = new THREE.Mesh(eyeGeo, GLOW.voidHot);
      this.eyeMesh.scale.setScalar(0.34);
      this.eyeMesh.castShadow = false;
      eye.add(this.eyeMesh);
      this.eyeHalo = new THREE.Mesh(haloGeo, GLOW.void);
      this.eyeHalo.scale.setScalar(0.42);
      this.eyeHalo.castShadow = false;
      eye.add(this.eyeHalo);
    }
    if (kind === 'captain') {
      this.shieldMat = new THREE.MeshBasicMaterial({
        color: '#39e9ff',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      this.shieldMesh = new THREE.Mesh(shieldGeo, this.shieldMat);
      this.shieldMesh.scale.set(1.15, 1.45, 1.05);
      this.shieldMesh.position.set(0, 1.2, 0);
      this.shieldMesh.visible = false;
      this.shieldMesh.castShadow = false;
      this.root.add(this.shieldMesh);
      this.shieldRing = new THREE.Mesh(haloGeo, GLOW.arc);
      this.shieldRing.scale.setScalar(1.15);
      this.shieldRing.rotation.x = Math.PI / 2;
      this.shieldRing.position.set(0, 1.2, 0);
      this.shieldRing.visible = false;
      this.shieldRing.castShadow = false;
      this.root.add(this.shieldRing);
    }
  }

  update(dt: number, speedRatio: number, anim: FallenAnim, progress: number): void {
    if (this.dead) return;
    this.elapsed += dt;
    const sr = Math.max(0, Math.min(1.4, speedRatio));
    const p = Math.max(0, Math.min(1, progress));
    if (this.kind === 'shank') {
      const body = this.groups.body;
      body.position.y = Math.sin(this.elapsed * 3.1) * 0.1;
      body.rotation.z = Math.sin(this.elapsed * 1.8) * 0.07 + Math.sin(this.walkPhase) * 0.12 * sr;
      body.rotation.x = (sr > 0.05 ? 0.14 : 0.02) + Math.sin(this.elapsed * 2.3) * 0.03;
      if (anim === 'attack' || anim === 'fire') {
        body.rotation.x = 0.2 + Math.sin(p * Math.PI) * 0.12;
      } else if (anim === 'hit') {
        body.rotation.z += 0.2 * Math.sin(p * Math.PI);
      }
      if (this.eyeMesh) {
        const s = 0.12 + Math.sin(this.elapsed * 5.2) * 0.025;
        this.eyeMesh.scale.setScalar(s);
      }
      return;
    }
    if (this.kind === 'sepiks') {
      const core = this.groups.core;
      const eye = this.groups.eye;
      core.position.y = Math.sin(this.elapsed * 1.35) * 0.12;
      core.rotation.y = Math.sin(this.elapsed * 0.4) * 0.05;
      const charge = anim === 'charge' ? Math.sin(Math.min(1, p) * Math.PI) : 0;
      const summon = anim === 'summon' ? Math.sin(this.elapsed * 12) * 0.035 : 0;
      core.rotation.z = summon;
      core.position.x = summon * 0.5;
      if (this.eyeMesh) {
        const s = 0.34 * (1 + Math.sin(this.elapsed * 4.2) * 0.06) + charge * 0.25;
        this.eyeMesh.scale.setScalar(s);
      }
      if (this.eyeHalo) {
        const s = 0.42 * (1 + Math.sin(this.elapsed * 3.1) * 0.05) + charge * 0.3;
        this.eyeHalo.scale.setScalar(s);
        this.eyeHalo.rotation.z = this.elapsed * 0.6;
      }
      eye.position.z = -0.82 - charge * 0.06;
      return;
    }
    // Humanoids: Dreg / Vandal / Captain.
    this.walkPhase += dt * (sr > 0.05 ? 4.2 + sr * 5.2 : 1.5);
    const swing = Math.sin(this.walkPhase);
    const amp = sr > 0.05 ? 0.55 + sr * 0.25 : 0.03;
    const torso = this.groups.torso;
    const baseHip = this.basePos.get('torso')?.y ?? 0.9;
    torso.position.y = baseHip + Math.abs(Math.cos(this.walkPhase)) * 0.032 * (sr > 0.05 ? 1 : 0.3);
    torso.rotation.x = sr > 0.05 ? -0.08 - sr * 0.08 : -0.03;
    torso.rotation.z = anim === 'stagger' ? Math.sin(p * Math.PI) * 0.18 : 0;
    if (anim === 'blink') {
      torso.rotation.x = -0.28;
      torso.position.y = baseHip - 0.12;
    } else if (anim === 'hit') {
      torso.rotation.x = 0.1 + Math.sin(p * Math.PI) * 0.16;
    }
    const legL = this.groups.legL;
    const legR = this.groups.legR;
    const shinL = this.groups.shinL;
    const shinR = this.groups.shinR;
    legL.rotation.x = swing * amp;
    legR.rotation.x = -swing * amp;
    shinL.rotation.x = Math.max(0, -swing) * amp * 0.9;
    shinR.rotation.x = Math.max(0, swing) * amp * 0.9;
    const armL = this.groups.armL;
    const armR = this.groups.armR;
    const foreL = this.groups.foreL;
    const foreR = this.groups.foreR;
    armL.rotation.set(swing * amp * 0.55, 0, 0.08);
    armR.rotation.set(-swing * amp * 0.55, 0, -0.08);
    foreL.rotation.set(0.18, 0, 0);
    foreR.rotation.set(0.18, 0, 0);
    const weapon = this.groups.weapon;
    if (this.kind === 'dreg') {
      const attack = anim === 'attack' ? Math.sin(Math.min(1, p) * Math.PI) : 0;
      armL.rotation.x = 0.45 + attack * 1.1;
      armR.rotation.x = 0.45 + attack * 1.1;
      armL.rotation.z = -0.2 - attack * 0.15;
      armR.rotation.z = 0.2 + attack * 0.15;
      foreL.rotation.x = 0.65 + attack * 0.6;
      foreR.rotation.x = 0.65 + attack * 0.6;
    } else {
      const aim = anim === 'aim' || anim === 'fire' || anim === 'attack' || anim === 'charge';
      if (weapon) {
        weapon.rotation.x = aim ? (this.kind === 'captain' ? 0.12 : 0.05) : 0.55;
        weapon.position.z = -0.3 - (anim === 'fire' || anim === 'attack' ? Math.sin(p * Math.PI) * 0.08 : 0);
      }
      if (this.kind === 'vandal') {
        if (aim) {
          armR.rotation.x = 1.15;
          foreR.rotation.x = 0.85;
          armL.rotation.x = 0.95;
          foreL.rotation.x = 0.8;
          if (this.groups.armL2) this.groups.armL2.rotation.x = 0.8;
          if (this.groups.foreL2) this.groups.foreL2.rotation.x = 0.7;
        }
        if (anim === 'attack') {
          armR.rotation.x = -0.3 + p * 1.4;
        }
      } else {
        // Captain: heavier four-arm stance and recoil/blink/stagger.
        const blink = anim === 'blink' ? Math.sin(Math.min(1, p) * Math.PI) : 0;
        armL.rotation.x = 0.5 + blink * 0.4;
        armR.rotation.x = 0.75 + blink * 0.4;
        foreL.rotation.x = 0.7;
        foreR.rotation.x = 0.65;
        if (aim) {
          armR.rotation.x = 1.05;
          foreR.rotation.x = 0.8;
        }
        if (anim === 'attack') {
          armR.rotation.x = -0.5 + p * 1.6;
          armL.rotation.x = -0.5 + p * 1.6;
          foreL.rotation.x = 0.4 + p * 0.8;
          foreR.rotation.x = 0.4 + p * 0.8;
        }
        if (anim === 'stagger') {
          armL.rotation.x = 0.2;
          armR.rotation.x = 0.2;
          torso.rotation.z = Math.sin(p * Math.PI) * 0.2;
        }
      }
      if (this.groups.armL2 && this.kind === 'vandal') {
        this.groups.armL2.rotation.x = aim ? 0.8 : swing * amp * 0.35;
        this.groups.foreL2.rotation.x = aim ? 0.65 : 0.2;
        this.groups.armR2.rotation.x = swing * amp * 0.35;
        this.groups.foreR2.rotation.x = 0.2;
      }
    }
    if (this.groups.cape) {
      this.groups.cape.rotation.x = Math.sin(this.elapsed * 2.1) * 0.05 + sr * 0.08;
    }
    if (anim === 'attack' && this.kind !== 'dreg') {
      torso.rotation.x -= Math.sin(p * Math.PI) * 0.08;
    }
    if (anim === 'attack' && this.kind === 'captain') {
      torso.rotation.x -= Math.sin(p * Math.PI) * 0.12;
    }
  }

  setShield(active: boolean, ratio: number, dt: number): void {
    if (!this.shieldMesh || !this.shieldMat) return;
    this.shieldPulse += dt;
    this.shieldMesh.visible = active;
    if (this.shieldRing) this.shieldRing.visible = active;
    if (!active) return;
    const pulse = 0.14 + Math.sin(this.shieldPulse * 5.5) * 0.035;
    this.shieldMat.opacity = pulse + Math.max(0, ratio) * 0.04;
    const s = 1.15 + Math.sin(this.shieldPulse * 4.1) * 0.02;
    this.shieldMesh.scale.set(s, 1.45, 1.05);
    if (this.shieldRing) {
      this.shieldRing.rotation.z = this.shieldPulse * 1.4;
      this.shieldRing.scale.setScalar(1.12 + Math.sin(this.shieldPulse * 3.8) * 0.03);
    }
  }

  die(): void {
    this.dead = true;
    this.deathT = 0;
  }

  updateDeath(dt: number): void {
    if (!this.dead) return;
    this.deathT = Math.min(1, this.deathT + dt * 1.55);
    const t = this.deathT;
    if (this.kind === 'shank') {
      const body = this.groups.body;
      body.rotation.z += dt * 5;
      body.rotation.x += dt * 2.5;
      body.position.y = -t * t * 2.6;
      body.position.x = this.deathSide * t * 0.5;
      if (this.eyeMesh) this.eyeMesh.scale.setScalar(Math.max(0.01, 0.12 * (1 - t)));
    } else if (this.kind === 'sepiks') {
      const core = this.groups.core;
      core.position.x = Math.sin(this.deathT * 42) * 0.1 * (1 - t * 0.5);
      core.rotation.z = Math.sin(this.deathT * 30) * 0.16;
      const s = 1 + Math.sin(t * Math.PI) * 0.08;
      core.scale.setScalar(s);
      core.position.y = -t * 0.9;
      if (this.eyeMesh) this.eyeMesh.scale.setScalar(Math.max(0.02, 0.34 * (1 - t * 0.7)));
    } else {
      const fall = t * t;
      this.root.rotation.x = this.deathSide * 1.25 * fall;
      this.root.rotation.z = -this.deathSide * 0.22 * fall;
      this.torsoFall(fall);
    }
    if (this.shieldMesh) this.shieldMesh.visible = false;
    if (this.shieldRing) this.shieldRing.visible = false;
  }

  private torsoFall(fall: number): void {
    const torso = this.groups.torso;
    if (!torso) return;
    torso.rotation.x = -0.04 + fall * 0.35;
    for (const name of ['armL', 'armR', 'foreL', 'foreR', 'legL', 'legR']) {
      const grp = this.groups[name];
      if (grp) grp.rotation.x *= 1 - fall * 0.5;
    }
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.shieldMat?.dispose();
  }
}

export function createFallenRig(kind: FallenKind): FallenRig {
  return new FallenRigImpl(kind);
}
