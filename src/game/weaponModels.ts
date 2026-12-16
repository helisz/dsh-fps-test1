import * as THREE from 'three';
import { PALETTE, addOutline, metalMaterial, toonMaterial } from './artKit';
import type { Team, WeaponId } from './types';

interface GunMaterials {
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  light: THREE.MeshStandardMaterial;
  grip: THREE.MeshToonMaterial;
  wood: THREE.MeshToonMaterial;
  accentBlue: THREE.MeshToonMaterial;
  accentRed: THREE.MeshToonMaterial;
  glow: THREE.MeshBasicMaterial;
  lens: THREE.MeshBasicMaterial;
  glove: THREE.MeshToonMaterial;
  gloveShade: THREE.MeshToonMaterial;
  sleeve: THREE.MeshToonMaterial;
  sleeveRed: THREE.MeshToonMaterial;
}

let mats: GunMaterials | null = null;

function gunMaterials(): GunMaterials {
  if (!mats) {
    mats = {
      dark: metalMaterial('#172638', { roughness: 0.36, envMapIntensity: 1.0 }),
      metal: metalMaterial('#2f455d', { roughness: 0.28, envMapIntensity: 1.1 }),
      light: metalMaterial('#56728e', { roughness: 0.3, envMapIntensity: 1.1 }),
      grip: toonMaterial('#22303e'),
      wood: toonMaterial('#9b5d31'),
      accentBlue: toonMaterial(PALETTE.blue),
      accentRed: toonMaterial(PALETTE.red),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color('#8deaff').multiplyScalar(1.8) }),
      lens: new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff9ff').multiplyScalar(1.8) }),
      glove: toonMaterial('#f4fbff'),
      gloveShade: toonMaterial('#b7d2e7'),
      sleeve: toonMaterial('#2b6cc4'),
      sleeveRed: toonMaterial('#b63c2c'),
    };
  }
  return mats;
}

export interface GunOptions {
  firstPerson?: boolean;
  team?: Team;
}

/** Named sub-objects used by the first-person reload and ADS animations. */
export interface GunParts {
  magazine?: THREE.Object3D;
  magazineSpare?: THREE.Object3D;
  slide?: THREE.Object3D;
  bolt?: THREE.Object3D;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
}

type PartOptions = {
  rx?: number;
  ry?: number;
  rz?: number;
  outline?: number;
  noShadow?: boolean;
};

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: PartOptions = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  if (!opts.noShadow) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  if (opts.outline && opts.outline > 1) addOutline(mesh, opts.outline);
  parent.add(mesh);
  return mesh;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylZ = (r: number, len: number, seg = 10) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateX(Math.PI / 2);
  return g;
};

/**
 * Arms are kept in their own groups so the reload animation can pull the
 * support hand back to the magazine well without disturbing the gun itself.
 */
function addArm(
  group: THREE.Group,
  m: GunMaterials,
  side: 'right' | 'left',
  team: Team,
  handPos: [number, number, number],
  backPos: [number, number, number],
): THREE.Group {
  const armGroup = new THREE.Group();
  const sleeveMat = team === 'red' ? m.sleeveRed : m.sleeve;

  const hand = part(armGroup, box(0.105, 0.1, 0.145), m.glove, handPos[0], handPos[1], handPos[2], {
    rx: 0.12,
    rz: side === 'right' ? -0.12 : 0.18,
    outline: 1.06,
    noShadow: true,
  });
  hand.castShadow = false;

  // Cuff and a chunky stylized forearm reaching back toward the camera.
  const dx = backPos[0] - handPos[0];
  const dy = backPos[1] - handPos[1];
  const dz = backPos[2] - handPos[2];
  const len = Math.hypot(dx, dy, dz);
  const cuff = part(
    armGroup,
    box(0.125, 0.115, 0.11),
    m.gloveShade,
    handPos[0] + dx * 0.2,
    handPos[1] + dy * 0.2,
    handPos[2] + dz * 0.2,
    { noShadow: true },
  );
  cuff.lookAt(new THREE.Vector3(handPos[0], handPos[1], handPos[2]));
  cuff.castShadow = false;

  const arm = part(armGroup, box(0.13, 0.13, len * 0.78), sleeveMat, 0, 0, 0, { noShadow: true });
  arm.position.set(handPos[0] + dx * 0.58, handPos[1] + dy * 0.58, handPos[2] + dz * 0.58);
  arm.lookAt(new THREE.Vector3(handPos[0], handPos[1], handPos[2]));
  arm.castShadow = false;
  if (side === 'left') arm.rotation.z += 0.1;

  group.add(armGroup);
  return armGroup;
}

/** Adds the loaded magazine plus a hidden spare clone for a clean swap animation. */
function attachMagazine(group: THREE.Group, parts: GunParts, magazine: THREE.Object3D, firstPerson: boolean): void {
  parts.magazine = magazine;
  if (!firstPerson) return;
  const spare = magazine.clone(true);
  spare.visible = false;
  spare.name = 'spareMagazine';
  group.add(spare);
  parts.magazineSpare = spare;
}

/**
 * Builds any weapon with its barrel pointing down -Z.
 * The returned group carries userData.muzzle and userData.parts.
 */
export function buildGunModel(weapon: WeaponId, options: GunOptions = {}): THREE.Group {
  const m = gunMaterials();
  const group = new THREE.Group();
  const parts: GunParts = {};
  const fp = !!options.firstPerson;
  const team = options.team ?? 'blue';
  const accent = team === 'red' ? m.accentRed : m.accentBlue;
  const outline = fp ? 1.055 : 1.04;

  if (weapon === 'pistol') {
    // Moving slide group: slide, accent strip, rear/front sights, rear glow and sticker.
    const slide = new THREE.Group();
    group.add(slide);
    part(slide, box(0.112, 0.088, 0.3), m.metal, 0, 0.06, -0.04, { outline });
    part(slide, box(0.118, 0.018, 0.17), accent, 0, 0.071, -0.05, { outline: 0 });
    part(slide, box(0.118, 0.014, 0.012), m.glow, 0, 0.086, 0.075, { outline: 0 });
    part(slide, box(0.018, 0.028, 0.035), m.dark, 0, 0.116, -0.195);
    part(slide, box(0.014, 0.022, 0.028), m.dark, 0, 0.114, 0.075);
    part(slide, box(0.05, 0.05, 0.006), m.glow, 0.0, 0.125, -0.15, { rx: Math.PI / 2, noShadow: true });
    parts.slide = slide;

    // Static frame, barrel and trigger guard.
    part(group, box(0.103, 0.065, 0.23), m.dark, 0, 0.002, -0.015, { outline });
    part(group, cylZ(0.031, 0.11), m.dark, 0, 0.06, -0.225);
    part(group, box(0.065, 0.018, 0.055), m.dark, 0, -0.055, -0.02);
    part(group, box(0.014, 0.06, 0.018), m.dark, 0, -0.08, 0.012);

    // Grip magazine slides out of the frame during a reload.
    const magazine = new THREE.Group();
    group.add(magazine);
    part(magazine, box(0.1, 0.2, 0.12), m.grip, 0, -0.11, 0.065, { rx: -0.22, outline });
    part(magazine, box(0.103, 0.035, 0.125), m.dark, 0, -0.19, 0.082, { rx: -0.22 });
    attachMagazine(group, parts, magazine, fp);

    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.015, -0.095, 0.065], [0.2, -0.29, 0.31]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.055, -0.075, -0.01], [-0.16, -0.3, 0.26]);
    }
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.06, -0.285);
    group.add(muzzle);
    group.userData.muzzle = muzzle;
  } else if (weapon === 'smg') {
    // Receiver + barrel shroud.
    part(group, box(0.135, 0.16, 0.42), m.metal, 0, 0.035, -0.06, { outline });
    part(group, box(0.15, 0.1, 0.26), m.dark, 0, 0.058, -0.36, { outline });
    part(group, cylZ(0.023, 0.24), m.dark, 0, 0.058, -0.5);
    part(group, cylZ(0.038, 0.085, 8), m.light, 0, 0.058, -0.61);
    part(group, box(0.118, 0.032, 0.18), accent, 0, 0.078, -0.26, { outline: 0 });
    part(group, box(0.122, 0.018, 0.13), m.glow, 0, 0.092, 0.045, { noShadow: true });
    // Stock.
    part(group, box(0.085, 0.105, 0.3), m.dark, 0, 0.025, 0.29, { outline });
    part(group, box(0.1, 0.16, 0.04), m.grip, 0, 0.01, 0.46, { outline });
    // Grip and trigger guard.
    part(group, box(0.095, 0.19, 0.105), m.grip, 0, -0.105, 0.04, { rx: -0.22, outline });
    part(group, box(0.07, 0.018, 0.09), m.dark, 0, -0.045, 0.005);
    part(group, box(0.075, 0.16, 0.09), m.grip, 0, -0.055, -0.345, { rx: -0.16, outline });
    part(group, box(0.08, 0.022, 0.095), accent, 0, -0.14, -0.333, { rx: -0.16 });

    // Magazine plus its accent base plate travel together as a group.
    const magazine = new THREE.Group();
    group.add(magazine);
    part(magazine, box(0.056, 0.21, 0.085), m.light, 0, -0.16, -0.085, { rx: 0.14, outline });
    part(magazine, box(0.06, 0.022, 0.09), accent, 0, -0.265, -0.07, { rx: 0.14 });
    attachMagazine(group, parts, magazine, fp);

    // Top rail and sights.
    part(group, box(0.05, 0.035, 0.34), m.dark, 0, 0.14, -0.07);
    part(group, box(0.022, 0.04, 0.028), m.dark, 0, 0.175, -0.155);
    part(group, box(0.03, 0.035, 0.02), m.dark, 0, 0.17, 0.05);
    part(group, box(0.03, 0.03, 0.006), m.glow, 0, 0.178, -0.228, { noShadow: true });
    // Charging handle (racked at the end of a reload).
    parts.bolt = part(group, box(0.065, 0.028, 0.035), m.dark, 0.075, 0.085, -0.06);

    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.09, 0.04], [0.21, -0.3, 0.32]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, -0.075, -0.345], [-0.18, -0.31, 0.19]);
    }
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.058, -0.67);
    group.add(muzzle);
    group.userData.muzzle = muzzle;
  } else if (weapon === 'shotgun') {
    // Receiver, barrel and under-barrel tube.
    part(group, box(0.14, 0.15, 0.34), m.metal, 0, 0.035, -0.03, { outline });
    part(group, box(0.15, 0.11, 0.2), m.dark, 0, 0.05, -0.24, { outline });
    part(group, cylZ(0.026, 0.56), m.dark, 0, 0.075, -0.47);
    part(group, cylZ(0.022, 0.48), m.light, 0, 0.018, -0.43);
    part(group, box(0.13, 0.035, 0.14), accent, 0, 0.1, -0.23, { outline: 0 });
    // Pump forend (moves during the rack animation).
    const pump = new THREE.Group();
    group.add(pump);
    part(pump, box(0.14, 0.115, 0.28), m.wood, 0, 0.018, -0.44, { outline });
    part(pump, box(0.145, 0.022, 0.2), m.dark, 0, -0.035, -0.44);
    parts.bolt = pump;
    // Wood stock and grip.
    part(group, box(0.09, 0.14, 0.34), m.wood, 0, 0.005, 0.29, { outline });
    part(group, box(0.1, 0.18, 0.04), m.dark, 0, -0.005, 0.48, { outline });
    part(group, box(0.095, 0.17, 0.1), m.grip, 0, -0.095, 0.1, { rx: -0.25, outline });
    part(group, box(0.07, 0.018, 0.09), m.dark, 0, -0.04, 0.04);
    // Top rail and bead sight.
    part(group, box(0.04, 0.024, 0.36), m.dark, 0, 0.132, -0.06);
    part(group, box(0.022, 0.036, 0.024), m.dark, 0, 0.158, -0.28);
    part(group, box(0.03, 0.03, 0.006), m.glow, 0, 0.16, -0.325, { noShadow: true });
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.08], [0.22, -0.32, 0.34]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, 0.005, -0.44], [-0.2, -0.3, 0.1]);
    }
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.075, -0.77);
    group.add(muzzle);
    group.userData.muzzle = muzzle;
  } else if (weapon === 'lmg') {
    // Heavy receiver and long barrel shroud.
    part(group, box(0.18, 0.2, 0.44), m.metal, 0, 0.04, -0.04, { outline });
    part(group, box(0.16, 0.14, 0.4), m.dark, 0, 0.045, -0.43, { outline });
    part(group, box(0.16, 0.05, 0.26), m.light, 0, 0.125, -0.44, { outline });
    part(group, cylZ(0.03, 0.46), m.dark, 0, 0.06, -0.83);
    part(group, cylZ(0.045, 0.1, 8), m.light, 0, 0.06, -1.08);
    part(group, box(0.04, 0.06, 0.2), m.dark, 0, 0.1, -0.95);
    // Top rail, carry handle and sights.
    part(group, box(0.06, 0.04, 0.4), m.dark, 0, 0.158, -0.09);
    part(group, box(0.035, 0.04, 0.03), m.dark, 0, 0.198, -0.27);
    part(group, box(0.04, 0.04, 0.025), m.dark, 0, 0.195, 0.08);
    part(group, box(0.03, 0.03, 0.008), m.glow, 0, 0.205, -0.33, { noShadow: true });
    part(group, box(0.045, 0.075, 0.48), m.dark, 0, 0.135, -0.27);
    // Stock and grip.
    part(group, box(0.09, 0.17, 0.32), m.dark, 0, 0.02, 0.32, { outline });
    part(group, box(0.1, 0.2, 0.04), m.grip, 0, 0.02, 0.49, { outline });
    part(group, box(0.1, 0.18, 0.11), m.grip, 0, -0.115, 0.17, { rx: -0.2, outline });
    // Big box magazine.
    const magazine = new THREE.Group();
    group.add(magazine);
    part(magazine, box(0.2, 0.22, 0.24), m.light, 0.02, -0.12, -0.04, { outline });
    part(magazine, box(0.21, 0.035, 0.25), accent, 0.02, -0.235, -0.04);
    attachMagazine(group, parts, magazine, fp);
    // Charging handle.
    parts.bolt = part(group, box(0.14, 0.03, 0.04), m.light, 0.06, 0.09, 0.09);
    // Folded bipod.
    part(group, box(0.018, 0.012, 0.34), m.dark, 0.09, -0.05, -0.69);
    part(group, box(0.018, 0.012, 0.34), m.dark, -0.09, -0.05, -0.69);
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.02, -0.11, 0.14], [0.23, -0.31, 0.36]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, -0.035, -0.38], [-0.2, -0.31, 0.06]);
    }
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.06, -1.14);
    group.add(muzzle);
    group.userData.muzzle = muzzle;
  } else {
    // Sniper rifle: long body, wooden stock, scope, bolt, bipod.
    part(group, box(0.12, 0.145, 0.42), m.metal, 0, 0.025, -0.07, { outline });
    part(group, box(0.105, 0.1, 0.3), m.wood, 0, -0.005, -0.31, { outline });
    part(group, box(0.118, 0.035, 0.18), accent, 0, 0.055, -0.28, { outline: 0 });
    part(group, cylZ(0.025, 0.58), m.dark, 0, 0.06, -0.55);
    part(group, cylZ(0.04, 0.13, 8), m.dark, 0, 0.06, -0.86);
    part(group, box(0.02, 0.043, 0.065), m.light, 0, 0.06, -0.855);
    // Stock with cheek rest and butt.
    part(group, box(0.085, 0.16, 0.34), m.wood, 0, 0.005, 0.27, { outline });
    part(group, box(0.09, 0.065, 0.23), m.wood, 0, 0.095, 0.2, { rx: -0.04 });
    part(group, box(0.1, 0.19, 0.035), m.dark, 0, 0.0, 0.445, { outline });
    part(group, box(0.06, 0.07, 0.08), m.wood, 0, 0.05, 0.39);
    // Grip.
    part(group, box(0.09, 0.17, 0.105), m.grip, 0, -0.11, 0.075, { rx: -0.22, outline });
    // Scope: tube, rings, lenses, turret.
    part(group, cylZ(0.05, 0.27, 12), m.dark, 0, 0.185, -0.11, { outline });
    part(group, cylZ(0.063, 0.075, 12), m.metal, 0, 0.185, -0.245);
    part(group, cylZ(0.058, 0.06, 12), m.metal, 0, 0.185, 0.025);
    part(group, cylZ(0.048, 0.014, 12), m.lens, 0, 0.185, -0.284, { noShadow: true });
    part(group, box(0.03, 0.06, 0.06), m.dark, 0, 0.185, -0.13);
    part(group, box(0.04, 0.085, 0.055), m.dark, 0, 0.12, -0.13);
    part(group, box(0.04, 0.085, 0.055), m.dark, 0, 0.12, 0.02);
    part(group, box(0.036, 0.04, 0.04), m.light, 0.055, 0.185, -0.11);

    // Bolt handle + knob move backwards together during the reload.
    const bolt = new THREE.Group();
    group.add(bolt);
    part(bolt, box(0.13, 0.022, 0.022), m.light, 0.095, 0.1, 0.075, { rz: 0.14 });
    part(bolt, new THREE.SphereGeometry(0.032, 8, 6), m.light, 0.165, 0.088, 0.075);
    parts.bolt = bolt;

    // Bipod.
    part(group, box(0.016, 0.21, 0.016), m.dark, 0.06, -0.075, -0.64, { rz: -0.28 });
    part(group, box(0.016, 0.21, 0.016), m.dark, -0.06, -0.075, -0.64, { rz: 0.28 });
    part(group, box(0.16, 0.025, 0.03), m.dark, 0, 0.025, -0.64);

    // Magazine.
    const magazine = new THREE.Group();
    group.add(magazine);
    part(magazine, box(0.075, 0.13, 0.14), m.light, 0, -0.065, -0.035, { outline });
    attachMagazine(group, parts, magazine, fp);

    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.095, 0.07], [0.22, -0.3, 0.34]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.02, -0.035, -0.32], [-0.2, -0.31, 0.08]);
    }
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.06, -0.935);
    group.add(muzzle);
    group.userData.muzzle = muzzle;
  }

  group.userData.parts = parts;
  return group;
}
