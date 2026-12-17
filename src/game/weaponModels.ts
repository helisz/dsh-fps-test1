import * as THREE from 'three';
import { PALETTE, addOutline, metalMaterial, toonMaterial } from './artKit';
import { createCartoonSMG } from './smgModel';
import { createCartoonPistol } from './pistolModel';
import { createCartoonShotgun } from './shotgunModel';
import { createCartoonSniper } from './sniperModel';
import { createCartoonHmg } from './hmgModel';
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

  // Viewmodel reload code uses this anchor to keep the glove on the magazine/pump.
  armGroup.userData.handPos = new THREE.Vector3(handPos[0], handPos[1], handPos[2]);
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
  const outline = fp ? 1.055 : 1.04;

  if (weapon === 'pistol') {
    const pistol = createCartoonPistol(outline);
    group.add(pistol.group);
    parts.slide = pistol.reloadParts.slide;
    attachMagazine(group, parts, pistol.reloadParts.magazine, fp);
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.095, 0.13], [0.2, -0.29, 0.32]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.05, -0.085, 0.09], [-0.17, -0.3, 0.27]);
    }
    group.userData.muzzle = pistol.muzzlePoint;
    } else if (weapon === 'smg') {
    // The reusable cartoon SMG from the reference sheet: holo sight, orange
    // handguard, energy cell, PEW PEW receiver, taped grip and skeleton stock.
    const smg = createCartoonSMG({ outlineScale: outline });
    group.add(smg.group);
    attachMagazine(group, parts, smg.reloadParts.magazine, fp);
    parts.bolt = smg.reloadParts.chargingHandle;

    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.11], [0.21, -0.32, 0.34]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.015, -0.105, -0.385], [-0.18, -0.33, 0.16]);
    }
    // The muzzle anchor lives inside the SMG group; viewmodel and bots resolve it.
    group.userData.muzzle = smg.muzzlePoint;
  } else if (weapon === 'shotgun') {
    // The reusable pump shotgun: twin tubes, orange pump, reflex sight and shell saddle.
    const shotgun = createCartoonShotgun(outline);
    group.add(shotgun.group);
    parts.bolt = shotgun.reloadParts.pump;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.13], [0.22, -0.32, 0.35]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, 0.03, -0.48], [-0.2, -0.28, 0.12]);
    }
    group.userData.muzzle = shotgun.muzzlePoint;
    } else if (weapon === 'lmg') {
    // The reusable cartoon HMG: perforated shroud, carry handle, ammo box and belt.
    const hmg = createCartoonHmg(outline);
    group.add(hmg.group);
    attachMagazine(group, parts, hmg.reloadParts.ammoBox, fp);
    parts.bolt = hmg.reloadParts.chargingHandle;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.02, -0.11, 0.2], [0.23, -0.33, 0.39]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, -0.02, -0.32], [-0.2, -0.3, 0.08]);
    }
    group.userData.muzzle = hmg.muzzlePoint;
    } else {
    // The reusable cartoon anti-materiel sniper: long barrel, big scope, box mag and thumbhole stock.
    const sniper = createCartoonSniper(outline);
    group.add(sniper.group);
    attachMagazine(group, parts, sniper.reloadParts.magazine, fp);
    parts.bolt = sniper.reloadParts.bolt;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.17], [0.22, -0.3, 0.35]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.015, 0.02, -0.34], [-0.2, -0.3, 0.1]);
    }
    group.userData.muzzle = sniper.muzzlePoint;
    }

  group.userData.parts = parts;
  return group;
}
