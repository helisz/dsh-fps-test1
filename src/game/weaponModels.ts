import * as THREE from 'three';
import { addOutline, metalMaterial, toonMaterial } from './artKit';
import { autoRoundedBox, capsuleGeometry } from './geometryKit';
import {
  createRealisticHmg,
  createRealisticPistol,
  createRealisticShotgun,
  createRealisticSMG,
  createRealisticSniper,
} from './realisticGunsSet';
import { instantiateTemplates, mergeGroupByMaterial, type MergedMeshTemplate } from './meshBatch';
import { createDestinyGunModel } from './destinyGunModels';
import { createWeaponGlbModel, type WeaponGlbMeta } from './weaponGlbModels';
import { WEAPONS } from './config';
import type { MapId, Team, WeaponId } from './types';

interface CachedThirdPersonGun {
  templates: MergedMeshTemplate[];
  muzzlePos: THREE.Vector3;
  parts: Partial<Record<DynamicGunPartKey, CachedGunPart>>;
}

type DynamicGunPartKey = 'slide' | 'bolt' | 'magazine' | 'loadingShell';
const DYNAMIC_GUN_PART_KEYS: DynamicGunPartKey[] = ['slide', 'bolt', 'magazine', 'loadingShell'];

interface CachedGunPart {
  templates: MergedMeshTemplate[];
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
}

function instantiateThirdPersonGun(cached: CachedThirdPersonGun): THREE.Group {
  const group = new THREE.Group();
  instantiateTemplates(group, cached.templates);
  const parts: GunParts = {};
  for (const key of DYNAMIC_GUN_PART_KEYS) {
    const part = cached.parts[key];
    if (!part) continue;
    const partGroup = new THREE.Group();
    partGroup.position.copy(part.pos);
    partGroup.quaternion.copy(part.quat);
    partGroup.scale.copy(part.scale);
    instantiateTemplates(partGroup, part.templates);
    group.add(partGroup);
    parts[key] = partGroup;
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.copy(cached.muzzlePos);
  group.add(muzzle);
  group.userData.muzzle = muzzle;
  group.userData.parts = parts;
  return group;
}

const thirdPersonGunCache = new Map<WeaponId, CachedThirdPersonGun>();

interface GunMaterials {
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  light: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  accentBlue: THREE.MeshStandardMaterial;
  accentRed: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  lens: THREE.MeshBasicMaterial;
  // Blue Spec-Ops first-person arm materials
  blueSuit: THREE.MeshStandardMaterial;
  blueSuitDark: THREE.MeshStandardMaterial;
  blueArmor: THREE.MeshStandardMaterial;
  blueArmorLight: THREE.MeshStandardMaterial;
  blueTrim: THREE.MeshStandardMaterial;
  blueGlove: THREE.MeshStandardMaterial;
  // Red Desert Ranger first-person arm materials
  redShirt: THREE.MeshStandardMaterial;
  redShirtCuff: THREE.MeshStandardMaterial;
  redSkin: THREE.MeshStandardMaterial;
  redWrap: THREE.MeshStandardMaterial;
  redWrapDark: THREE.MeshStandardMaterial;
  redGlove: THREE.MeshStandardMaterial;
  redGloveDark: THREE.MeshStandardMaterial;
}

let mats: GunMaterials | null = null;

interface FpOpticAssets {
  glassMat: THREE.MeshBasicMaterial;
  reticleMat: THREE.MeshBasicMaterial;
  smgDotMat: THREE.MeshBasicMaterial;
  smgGlass: THREE.CircleGeometry;
  smgDot: THREE.CircleGeometry;
  smgMount: THREE.BoxGeometry;
  lmgGlass: THREE.ShapeGeometry;
  lmgMount: THREE.BoxGeometry;
  crossH: THREE.PlaneGeometry;
  crossV: THREE.PlaneGeometry;
}

let fpOpticAssets: FpOpticAssets | null = null;

function roundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return shape;
}

function getFpOpticAssets(): FpOpticAssets {
  if (!fpOpticAssets) {
    const markShared = <T extends THREE.BufferGeometry>(geo: T): T => {
      geo.userData.shared = true;
      return geo;
    };
    fpOpticAssets = {
      glassMat: new THREE.MeshBasicMaterial({
        color: '#00F0FF',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      reticleMat: new THREE.MeshBasicMaterial({
        color: '#E2FF00',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      smgDotMat: new THREE.MeshBasicMaterial({
        color: '#ff2b2b',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      smgGlass: markShared(new THREE.CircleGeometry(0.09, 40)),
      smgDot: markShared(new THREE.CircleGeometry(0.0016, 12)),
      smgMount: markShared(new THREE.BoxGeometry(0.045, 0.04, 0.08)),
      lmgGlass: markShared(new THREE.ShapeGeometry(roundedRectShape(0.22, 0.12, 0.014), 6)),
      lmgMount: markShared(new THREE.BoxGeometry(0.06, 0.05, 0.08)),
      // Aspect ratio matches the HMG HUD target: 16px long × 1.5px thick (pixel-compensated in ViewModel).
      crossH: markShared(new THREE.PlaneGeometry(0.021, 0.00196875)),
      crossV: markShared(new THREE.PlaneGeometry(0.00196875, 0.021)),
    };
  }
  return fpOpticAssets;
}

/**
 * Frameless light-blue first-person optics for the SMG (round) and HMG/pistol holo (flat rectangle).
 * The glass and red reticle are physical gun geometry so both follow the weapon model
 * through ADS, sway, recoil and reload animations.
 */
function attachFirstPersonOptic(
  group: THREE.Group,
  weapon: 'smg' | 'lmg' | 'pistol',
  m: GunMaterials,
): void {
  const assets = getFpOpticAssets();
  const glass = new THREE.Mesh(
    weapon === 'smg' ? assets.smgGlass : assets.lmgGlass,
    assets.glassMat,
  );
  glass.name = weapon === 'smg' ? 'smgOpticGlass' : 'lmgOpticGlass';
  glass.renderOrder = 5;

  const reticle = new THREE.Group();
  reticle.name = weapon === 'smg' ? 'smgOpticReticle' : 'lmgOpticReticle';
  reticle.renderOrder = 6;

  let mount: THREE.Mesh;
  if (weapon === 'smg') {
    glass.position.set(0, 0.32, -0.02);
    reticle.position.set(0, 0.32, -0.018);
    const dot = new THREE.Mesh(assets.smgDot, assets.reticleMat);
    dot.renderOrder = 6;
    reticle.add(dot);
    mount = new THREE.Mesh(assets.smgMount, m.dark);
    mount.position.set(0, 0.245, -0.02);
  } else {
    glass.position.set(0, 0.335, -0.08);
    reticle.position.set(0, 0.335, -0.078);
    const h = new THREE.Mesh(assets.crossH, assets.reticleMat);
    h.renderOrder = 6;
    const v = new THREE.Mesh(assets.crossV, assets.reticleMat);
    v.renderOrder = 6;
    reticle.add(h, v);
    mount = new THREE.Mesh(assets.lmgMount, m.dark);
    mount.position.set(0, 0.25, -0.08);
  }

  group.add(mount, glass, reticle);
  group.userData.opticReticle = reticle;
}

function gunMaterials(): GunMaterials {
  if (!mats) {
    mats = {
      dark: metalMaterial('#2d4156', { roughness: 0.38, metalness: 0.62, envMapIntensity: 1.35 }),
      metal: metalMaterial('#48627c', { roughness: 0.36, metalness: 0.62, envMapIntensity: 1.4 }),
      light: metalMaterial('#7b9ab5', { roughness: 0.34, metalness: 0.58, envMapIntensity: 1.45 }),
      grip: toonMaterial('#374a5c', { roughness: 0.82, metalness: 0.05 }),
      wood: toonMaterial('#727d89', { roughness: 0.82, metalness: 0.05 }),
      accentBlue: toonMaterial('#00F0FF', { roughness: 0.55, metalness: 0.1, vibrant: true }),
      accentRed: toonMaterial('#FF2A85', { roughness: 0.55, metalness: 0.1, vibrant: true }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color('#00F0FF').multiplyScalar(1.35) }),
      lens: new THREE.MeshBasicMaterial({ color: new THREE.Color('#00F0FF').multiplyScalar(1.25) }),
      blueSuit: toonMaterial('#2E333B'),
      blueSuitDark: toonMaterial('#22262D'),
      blueArmor: toonMaterial('#3A404A'),
      blueArmorLight: toonMaterial('#4E5663'),
      blueTrim: toonMaterial('#00F0FF', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
      blueGlove: toonMaterial('#262B33'),
      redShirt: toonMaterial('#D9CCB6'),
      redShirtCuff: toonMaterial('#C0B197'),
      redSkin: toonMaterial('#E9BC8F'),
      redWrap: toonMaterial('#FF2A85', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
      redWrapDark: toonMaterial('#FF3B30', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
      redGlove: toonMaterial('#6E4E36'),
      redGloveDark: toonMaterial('#523926'),
    };
  }
  return mats;
}

export interface GunOptions {
  firstPerson?: boolean;
  team?: Team;
  mapId?: MapId;
}

/** Named sub-objects used by the first-person reload and ADS animations. */
export interface GunParts {
  magazine?: THREE.Object3D;
  magazineSpare?: THREE.Object3D;
  loadingShell?: THREE.Object3D;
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

const box = (w: number, h: number, d: number) => autoRoundedBox(w, h, d, 2, 0.28, 'hero');
const capsuleZ = (radius: number, length: number, segments = 12) =>
  capsuleGeometry(radius, length, segments, 'z');
/**
 * Faction-accurate first-person arms:
 * - Blue (TDM): Spec-Ops charcoal sleeve, armored bracer, blue wrist band, dark full tactical glove + blue knuckle plate.
 * - Red (Zombie Survival): Desert Ranger rolled beige shirt cuff, bare tan forearm, red wrist wraps, brown fingerless glove.
 * Kept in their own groups so reload animations move the support hand independently.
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
  const s = side === 'right' ? 1 : -1;
  const handTarget = new THREE.Vector3(handPos[0], handPos[1], handPos[2]);
  const dx = backPos[0] - handPos[0];
  const dy = backPos[1] - handPos[1];
  const dz = backPos[2] - handPos[2];
  const len = Math.max(0.18, Math.hypot(dx, dy, dz));

  // Hand cluster positioned at handPos
  const handRoot = new THREE.Group();
  handRoot.position.set(handPos[0], handPos[1], handPos[2]);
  handRoot.rotation.set(0.12, 0, side === 'right' ? -0.14 : 0.22);
  armGroup.add(handRoot);

  // Forearm pivot aimed along the hand -> backPos axis (+Z points from hand toward shoulder)
  const foreRoot = new THREE.Group();
  foreRoot.position.copy(handTarget);
  foreRoot.lookAt(new THREE.Vector3(backPos[0], backPos[1], backPos[2]));
  if (side === 'left') foreRoot.rotation.z += 0.1;
  armGroup.add(foreRoot);

  if (team === 'blue') {
    // --- Blue Spec-Ops: full dark tactical glove with blue armored knuckles ---
    part(handRoot, box(0.098, 0.086, 0.115), m.blueGlove, 0, 0, 0.015, { outline: 1.06, noShadow: true });
    // Sculpted curled fingers + thumb wrapping grip/forend
    for (let i = 0; i < 4; i++) {
      part(
        handRoot,
        capsuleZ(0.0155, 0.052, 10),
        m.blueSuitDark,
        -0.034 + i * 0.0225,
        -0.018,
        -0.058,
        { rx: 0.25, outline: 1.06, noShadow: true },
      );
    }
    part(handRoot, capsuleZ(0.019, 0.056, 10), m.blueGlove, -s * 0.056, 0.02, -0.018, {
      ry: s * 0.28,
      outline: 1.06,
      noShadow: true,
    });
    // Bright blue armored knuckle plate on back of glove
    part(handRoot, box(0.078, 0.024, 0.044), m.blueTrim, 0, 0.044, -0.008, { noShadow: true });
    part(handRoot, box(0.088, 0.022, 0.048), m.blueArmor, 0, 0.04, 0.034, { noShadow: true });

    // Blue wrist strap + layered armored bracer + charcoal tactical sleeve
    part(foreRoot, box(0.102, 0.092, 0.042), m.blueTrim, 0, 0, 0.085, { outline: 1.06, noShadow: true });
    part(foreRoot, capsuleZ(0.05, len * 0.36, 12), m.blueSuitDark, 0, 0, 0.09 + len * 0.22, { outline: 1.05, noShadow: true });
    // Armored forearm bracer shell + ridge + blue trim stripe
    part(foreRoot, box(0.122, 0.11, len * 0.34), m.blueArmor, 0, 0.006, 0.11 + len * 0.21, { outline: 1.06, noShadow: true });
    part(foreRoot, box(0.048, 0.024, len * 0.28), m.blueArmorLight, 0, 0.062, 0.11 + len * 0.21, { noShadow: true });
    part(foreRoot, box(0.022, 0.04, len * 0.26), m.blueTrim, s * 0.064, 0.008, 0.11 + len * 0.21, { noShadow: true });
    // Upper sleeve
    part(foreRoot, capsuleZ(0.058, len * 0.46, 12), m.blueSuit, 0, 0, 0.11 + len * 0.62, { outline: 1.05, noShadow: true });
  } else {
    // --- Red Desert Ranger: brown fingerless glove + red wrist wrap + bare tan forearm + rolled beige cuff ---
    // Brown fingerless glove body + darker wrist strap
    part(handRoot, box(0.098, 0.084, 0.092), m.redGlove, 0, 0, 0.022, { outline: 1.06, noShadow: true });
    part(handRoot, box(0.102, 0.022, 0.038), m.redGloveDark, 0, 0.038, 0.038, { noShadow: true });
    // Exposed tan fingers + exposed thumb tip
    for (let i = 0; i < 4; i++) {
      part(
        handRoot,
        capsuleZ(0.015, 0.050, 10),
        m.redSkin,
        -0.033 + i * 0.022,
        -0.016,
        -0.046,
        { rx: 0.26, outline: 1.06, noShadow: true },
      );
    }
    part(handRoot, capsuleZ(0.018, 0.052, 10), m.redSkin, -s * 0.056, 0.018, -0.014, {
      ry: s * 0.28,
      outline: 1.06,
      noShadow: true,
    });
    part(handRoot, box(0.038, 0.04, 0.034), m.redGlove, -s * 0.054, 0.016, 0.014, { noShadow: true });

    // Layered red cloth wrist bandage wraps
    part(foreRoot, box(0.104, 0.094, 0.052), m.redWrap, 0, 0, 0.092, { outline: 1.06, noShadow: true });
    part(foreRoot, box(0.108, 0.096, 0.034), m.redWrapDark, 0, 0, 0.132, { rz: 0.12, noShadow: true });
    part(foreRoot, box(0.106, 0.094, 0.028), m.redWrap, 0, 0, 0.16, { rz: -0.1, noShadow: true });
    // Bare tan forearm
    part(foreRoot, capsuleZ(0.046, len * 0.32, 12), m.redSkin, 0, 0, 0.14 + len * 0.2, { outline: 1.05, noShadow: true });
    // Thick rolled-up sand-beige shirt cuff + beige sleeve
    part(foreRoot, box(0.132, 0.126, 0.072), m.redShirtCuff, 0, 0, 0.14 + len * 0.4, { outline: 1.06, noShadow: true });
    part(foreRoot, capsuleZ(0.058, len * 0.4, 12), m.redShirt, 0, 0, 0.14 + len * 0.65, { outline: 1.05, noShadow: true });
  }

  // Viewmodel reload code uses this anchor to keep the hand on the magazine/pump.
  armGroup.userData.handPos = handTarget;
  armGroup.userData.backPos = new THREE.Vector3(backPos[0], backPos[1], backPos[2]);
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

function addArmAnchor(
  group: THREE.Group,
  hand: [number, number, number],
  back: [number, number, number],
): THREE.Group {
  const arm = new THREE.Group();
  arm.userData.handPos = new THREE.Vector3(...hand);
  arm.userData.backPos = new THREE.Vector3(...back);
  group.add(arm);
  return arm;
}

function buildGlbGunGroup(
  weapon: WeaponId,
  model: THREE.Group,
  meta: WeaponGlbMeta,
  fp: boolean,
  m: GunMaterials,
  variant: 'base' | 'castle' = 'base',
): THREE.Group {
  const group = new THREE.Group();
  group.add(model);
  const parts: GunParts = {};
  if (fp) {
    parts.rightArm = addArmAnchor(group, meta.anchors.rightHand, meta.anchors.rightBack);
    parts.leftArm = addArmAnchor(group, meta.anchors.leftHand, meta.anchors.leftBack);
    if (weapon === 'smg' && variant !== 'castle') {
      // The imported SMG already has a built-in optic; keep only the glowing reticle dot
      // inside its lens instead of stacking the old procedural holo housing on top.
      const assets = getFpOpticAssets();
      const reticle = new THREE.Group();
      reticle.name = 'smgOpticReticle';
      reticle.renderOrder = 6;
      reticle.position.set(0, 0.2533, -0.05);
      const dot = new THREE.Mesh(assets.smgDot, assets.smgDotMat);
      dot.renderOrder = 6;
      reticle.add(dot);
      group.add(reticle);
      group.userData.opticReticle = reticle;
    } else if (weapon === 'lmg') {
      const opticWrap = new THREE.Group();
      const mountY = 0.25;
      const opticScale = 0.598;
      // Keep the mount base seated cleanly at the same rail height after shrinking the optic by 35%.
      const wrapY = meta.bounds.max.y - 0.02 - mountY * opticScale;
      opticWrap.position.set(0, wrapY, 0.1706);
      opticWrap.scale.setScalar(opticScale);
      attachFirstPersonOptic(opticWrap, weapon, m);
      group.add(opticWrap);
      group.userData.opticReticle = opticWrap.userData.opticReticle;
    } else if (weapon === 'pistol') {
      // Compact holo sight seated on the new pistol's flat slide top (y ~0.183).
      const opticWrap = new THREE.Group();
      opticWrap.position.set(0, 0.1045, 0.0972);
      opticWrap.scale.setScalar(0.34);
      attachFirstPersonOptic(opticWrap, weapon, m);
      group.add(opticWrap);
      group.userData.opticReticle = opticWrap.userData.opticReticle;
    }
    if (weapon === 'lmg') {
      const magazine = model.getObjectByName('lmg_magazine');
      if (magazine) {
        parts.magazine = magazine;
        const spare = magazine.clone(true);
        spare.name = 'lmg_magazine_spare';
        spare.visible = false;
        group.add(spare);
        parts.magazineSpare = spare;
      }
    }
    if (weapon === 'pistol') {
      const slide = model.getObjectByName('pistol_slide');
      if (slide) parts.slide = slide;
      const magazine = model.getObjectByName('pistol_magazine');
      if (magazine) {
        parts.magazine = magazine;
        const spare = magazine.clone(true);
        spare.name = 'pistol_magazine_spare';
        spare.visible = false;
        group.add(spare);
        parts.magazineSpare = spare;
      }
    }
    if (weapon === 'smg') {
      const magazine = model.getObjectByName('smg_magazine');
      if (magazine) {
        parts.magazine = magazine;
        const spare = magazine.clone(true);
        spare.name = 'smg_magazine_spare';
        spare.visible = false;
        group.add(spare);
        parts.magazineSpare = spare;
      }
    }
    if (weapon === 'sniper') {
      const magazine = model.getObjectByName('sniper_magazine');
      if (magazine) {
        parts.magazine = magazine;
        const spare = magazine.clone(true);
        spare.name = 'sniper_magazine_spare';
        spare.visible = false;
        group.add(spare);
        parts.magazineSpare = spare;
      }
    }
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.copy(meta.muzzle);
  group.add(muzzle);
  group.userData.muzzle = muzzle;
  group.userData.parts = parts;
  group.userData.glbModel = true;
  group.userData.glbVariant = variant;
  return group;
}

export function buildGunModel(weapon: WeaponId, options: GunOptions = {}): THREE.Group {
  const fp = !!options.firstPerson;
  const team = options.team ?? 'blue';
  const glb = createWeaponGlbModel(weapon, options.mapId);
  if (glb) {
    return buildGlbGunGroup(weapon, glb.scene, glb.meta, fp, gunMaterials(), glb.variant);
  }

  if (!fp) {
    const cached = thirdPersonGunCache.get(weapon);
    if (cached) {
      return instantiateThirdPersonGun(cached);
    }
  }

  const m = gunMaterials();
  const group = new THREE.Group();
  const parts: GunParts = {};
  const outline = fp ? 1.055 : 1.04;

  const destinyModel = createDestinyGunModel(weapon, outline);
  if (destinyModel) {
    group.add(destinyModel.group);
    const rp = destinyModel.reloadParts;
    if (rp.slide) parts.slide = rp.slide;
    if (rp.bolt) parts.bolt = rp.bolt;
    if (rp.loadingShell) parts.loadingShell = rp.loadingShell;
    if (rp.magazine) attachMagazine(group, parts, rp.magazine, fp);
    if (fp) {
      const type = WEAPONS[weapon].weaponType;
      if (type === 'pistol') {
        if (weapon === 'hawkmoon') {
          // Imported Hawkmoon grip sits slightly higher/shorter than the procedural revolver.
          parts.rightArm = addArm(group, m, 'right', team, [0.018, -0.032, 0.145], [0.2, -0.29, 0.32]);
          parts.leftArm = addArm(group, m, 'left', team, [-0.048, -0.078, 0.112], [-0.17, -0.3, 0.27]);
        } else {
          parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.095, 0.13], [0.2, -0.29, 0.32]);
          parts.leftArm = addArm(group, m, 'left', team, [-0.05, -0.085, 0.09], [-0.17, -0.3, 0.27]);
        }
      } else if (type === 'smg' || type === 'autoRifle') {
        parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.11], [0.21, -0.32, 0.34]);
        parts.leftArm = addArm(group, m, 'left', team, [-0.015, -0.105, -0.385], [-0.18, -0.33, 0.16]);
      } else if (type === 'shotgun') {
        parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.13], [0.22, -0.32, 0.35]);
        parts.leftArm = addArm(group, m, 'left', team, [-0.005, 0.03, -0.48], [-0.2, -0.28, 0.12]);
      } else if (type === 'lmg') {
        parts.rightArm = addArm(group, m, 'right', team, [0.02, -0.11, 0.2], [0.23, -0.33, 0.39]);
        parts.leftArm = addArm(group, m, 'left', team, [-0.005, -0.02, -0.32], [-0.2, -0.3, 0.08]);
      } else {
        parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.17], [0.22, -0.3, 0.35]);
        parts.leftArm = addArm(group, m, 'left', team, [-0.015, 0.02, -0.34], [-0.2, -0.3, 0.1]);
      }
    }
    group.userData.muzzle = destinyModel.muzzlePoint;
  } else if (weapon === 'pistol') {
    const pistol = createRealisticPistol();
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
    const smg = createRealisticSMG();
    group.add(smg.group);
    attachMagazine(group, parts, smg.reloadParts.magazine, fp);
    parts.bolt = smg.reloadParts.chargingHandle;

    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.11], [0.21, -0.32, 0.34]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.015, -0.105, -0.385], [-0.18, -0.33, 0.16]);
      attachFirstPersonOptic(group, 'smg', m);
    }
    // The muzzle anchor lives inside the SMG group; viewmodel and bots resolve it.
    group.userData.muzzle = smg.muzzlePoint;
  } else if (weapon === 'shotgun') {
    // The reusable pump shotgun: twin tubes, orange pump, reflex sight and shell saddle.
    const shotgun = createRealisticShotgun();
    group.add(shotgun.group);
    parts.bolt = shotgun.reloadParts.pump;
    parts.loadingShell = shotgun.reloadParts.loadingShell;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.13], [0.22, -0.32, 0.35]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, 0.03, -0.48], [-0.2, -0.28, 0.12]);
    }
    group.userData.muzzle = shotgun.muzzlePoint;
  } else if (weapon === 'lmg') {
    // The reusable cartoon HMG: perforated shroud, carry handle, ammo box and belt.
    const hmg = createRealisticHmg();
    group.add(hmg.group);
    attachMagazine(group, parts, hmg.reloadParts.ammoBox, fp);
    parts.bolt = hmg.reloadParts.chargingHandle;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.02, -0.11, 0.2], [0.23, -0.33, 0.39]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.005, -0.02, -0.32], [-0.2, -0.3, 0.08]);
      attachFirstPersonOptic(group, 'lmg', m);
    }
    group.userData.muzzle = hmg.muzzlePoint;
  } else {
    // The reusable cartoon anti-materiel sniper: long barrel, big scope, box mag and thumbhole stock.
    const sniper = createRealisticSniper();
    group.add(sniper.group);
    attachMagazine(group, parts, sniper.reloadParts.magazine, fp);
    parts.bolt = sniper.reloadParts.bolt;
    if (fp) {
      parts.rightArm = addArm(group, m, 'right', team, [0.01, -0.1, 0.17], [0.22, -0.3, 0.35]);
      parts.leftArm = addArm(group, m, 'left', team, [-0.015, 0.02, -0.34], [-0.2, -0.3, 0.1]);
    }
    group.userData.muzzle = sniper.muzzlePoint;
  }

  if (fp) {
    // Merge every realistic first-person gun's static body by material; keep only animated parts/arms/optics separate.
    const exclude = new Set<THREE.Object3D>();
    const optReticle = group.userData.opticReticle as THREE.Object3D | undefined;
    for (const key of DYNAMIC_GUN_PART_KEYS) {
      const dynamicPart = parts[key];
      if (dynamicPart) exclude.add(dynamicPart);
    }
    if (parts.magazineSpare) exclude.add(parts.magazineSpare);
    if (parts.rightArm) exclude.add(parts.rightArm);
    if (parts.leftArm) exclude.add(parts.leftArm);
    if (optReticle) exclude.add(optReticle);
    const muzzleObj = group.userData.muzzle as THREE.Object3D | undefined;
    if (muzzleObj) exclude.add(muzzleObj);
    group.traverse((obj) => {
      if (obj.name === 'smgOpticGlass' || obj.name === 'lmgOpticGlass') exclude.add(obj);
    });
    mergeGroupByMaterial(group, { exclude });
  }

  if (!fp) {
    // Bake 3rd-person weapon into a handful of merged meshes (shared across all bots).
    const muzzlePos = new THREE.Vector3(0, 0.04, -0.45);
    const origMuzzle = group.userData.muzzle as THREE.Object3D | undefined;
    if (origMuzzle) {
      group.updateMatrixWorld(true);
      origMuzzle.getWorldPosition(muzzlePos);
      group.worldToLocal(muzzlePos);
    }
    // Keep animated mechanical parts (slide / charging handle or pump / magazine / shell)
    // separate from the static batch so bots can animate reloads and firing mechanisms.
    group.updateMatrixWorld(true);
    const invRoot = group.matrixWorld.clone().invert();
    const partCache: Partial<Record<DynamicGunPartKey, CachedGunPart>> = {};
    for (const key of DYNAMIC_GUN_PART_KEYS) {
      const partObj = parts[key];
      if (!partObj) continue;
      const local = new THREE.Matrix4().multiplyMatrices(invRoot, partObj.matrixWorld);
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      local.decompose(pos, quat, scale);
      partObj.parent?.remove(partObj);
      const partTemplates = mergeGroupByMaterial(partObj, {
        disableCastShadow: true,
        markShared: true,
      });
      if (partTemplates.length > 0) {
        partCache[key] = { templates: partTemplates, pos, quat, scale };
      }
    }
    const templates = mergeGroupByMaterial(group, {
      disableCastShadow: true,
      markShared: true,
    });
    const cached: CachedThirdPersonGun = { templates, muzzlePos, parts: partCache };
    thirdPersonGunCache.set(weapon, cached);
    return instantiateThirdPersonGun(cached);
  }

  group.userData.parts = parts;
  return group;
}
