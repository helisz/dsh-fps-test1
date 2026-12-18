import * as THREE from 'three';
import { addOutline, canvasTexture, makeFlareTexture, toonMaterial } from './artKit';
import { autoRoundedBox, capsuleGeometry, detailRadial } from './geometryKit';
import {
  applyTierToObject,
  createBlobShadow,
  instantiateTemplates,
  mergeGroupByMaterial,
  type MergedMeshTemplate,
} from './meshBatch';
import type { SkillId, TdmClassId, Team, WeaponId } from './types';
import { buildGunModel, type GunParts } from './weaponModels';
import {
  BOT_SHIN_FOOT_LEN,
  BOT_THIGH_LEN,
  createBotPersonality,
  computeBotStance,
  footGaitPose,
  smoothStep01,
  solveLegIK,
} from './botAnimation';

export interface BotAnimInput {
  speedRatio: number;
  /** Actual planar speed in m/s; drives stride phase so feet match movement. */
  speed?: number;
  /** Local forward/backward movement ratio (-1 backward .. +1 forward). */
  forwardRatio?: number;
  /** -1 (strafing left) .. +1 (strafing right). */
  strafeRatio?: number;
  /** True while jumping or falling above ground. */
  airborne?: boolean;
  /** Vertical velocity while airborne (m/s). */
  velY?: number;
  /** True while engaging/tracking a visible enemy (raises gun to shoulder aim). */
  aiming?: boolean;
  /** Desired weapon pitch in radians (positive = aiming up, negative = down). */
  aimPitch?: number;
  /** Target bearing relative to body yaw in radians (used to spread aim across torso/head/weapon). */
  aimYaw?: number;
  /** Body turn rate in rad/s for planted-foot turning steps. */
  turnRate?: number;
  /** True while reloading. */
  reloading?: boolean;
  /** 0..1 reload progress. */
  reloadProgress?: number;
  /** True while flashbang-blinded (shows orbiting dizzy stars above head). */
  blinded?: boolean;
  /** Current class, used for class-specific procedural stance. */
  classId?: TdmClassId | null;
  /** 0..1 health fraction; low health adds breathing/tremble and a lower guard. */
  healthRatio?: number;
  /** Ground height offsets relative to the BOT's feet sampled under/near each foot. */
  groundLeft?: number;
  groundRight?: number;
  groundFront?: number;
  groundBack?: number;
}

export type BotAnimEvent =
  | 'footstep'
  | 'reloadOut'
  | 'reloadIn'
  | 'reloadRack'
  | 'pump'
  | 'bolt';

export interface BotRig {
  root: THREE.Group;
  body: THREE.Group;
  weaponId: WeaponId;
  team: Team;
  walkPhase: number;
  walkBlend: number;
  dead: boolean;
  deathT: number;
  deathSign: number;
  falling: boolean;
  legL: THREE.Group;
  legR: THREE.Group;
  footL: THREE.Group;
  footR: THREE.Group;
  armL: THREE.Mesh[];
  armR: THREE.Mesh[];
  gun: THREE.Group;
  /** Audio/effect callback fired on animation contact/mechanical events. */
  onEvent?: (event: BotAnimEvent) => void;
  update(dt: number, input: number | BotAnimInput): void;
  triggerFire(): void;
  triggerThrow(): void;
  triggerFlinch(headshot?: boolean, side?: number, front?: number, strength?: number): void;
  triggerLand(strength?: number): void;
  triggerSkill(skillId: SkillId): void;
  triggerJumpWindup(): void;
  triggerShieldHit(side?: number, front?: number): void;
  /** Brief full-body white flash for spawn-protected hits. */
  triggerShieldFlash(): void;
  startDeath(sign?: number, side?: number, front?: number): void;
  updateDeath(dt: number): void;
  reset(): void;
}

// ---------------------------------------------------------------------------
// 5-head stylized tactical proportions (~1.82m tall, head height ~0.37m):
//   - Feet touch y = 0
//   - Hips / knees at HIP_Y = 0.85, knee at y = 0.45 (long articulated legs)
//   - Waist / upper torso pivot at WAIST_Y = 0.87
//   - Head centre at world y = 1.60 (matches BOT_HEAD_CENTER_HEIGHT = 1.60)
// ---------------------------------------------------------------------------
const HIP_Y = 0.85;
const THIGH_LEN = 0.4;
const WAIST_Y = 0.87;
const HEAD_LOCAL_Y = 0.73; // WAIST_Y + 0.73 = 1.60 world
const UPPER_ARM_LEN = 0.255;
const FORE_ARM_LEN = 0.245;

const DOWN_VEC = new THREE.Vector3(0, -1, 0);
const botShieldFlashMaterial = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  toneMapped: false,
});

// ---------------------------------------------------------------------------
// Shared materials (cached across rigs; Bot.dispose only frees geometries).
// ---------------------------------------------------------------------------
function charToon(
  color: THREE.ColorRepresentation,
  options: THREE.MeshStandardMaterialParameters & { vibrant?: boolean } = {},
): THREE.MeshStandardMaterial {
  return toonMaterial(color, options);
}

let redFaceTexture: THREE.CanvasTexture | null = null;

/** Sharp desert-ranger face painted onto the head sphere UV (front is u = 0.75). */
function getRedFaceTexture(): THREE.CanvasTexture {
  if (redFaceTexture) return redFaceTexture;
  const tex = canvasTexture(
    512,
    256,
    (ctx) => {
      ctx.fillStyle = '#EBBE90';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = 'rgba(196,138,92,0.32)';
      ctx.beginPath();
      ctx.ellipse(292, 128, 46, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(476, 128, 46, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,226,190,0.3)';
      ctx.beginPath();
      ctx.ellipse(384, 152, 36, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      const eye = (x: number, y: number) => {
        ctx.fillStyle = '#F9F5EC';
        ctx.beginPath();
        ctx.ellipse(x, y, 17, 12.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#74482A';
        ctx.beginPath();
        ctx.arc(x + 1, y + 0.5, 9.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3A2414';
        ctx.beginPath();
        ctx.arc(x + 1, y + 1, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14100E';
        ctx.beginPath();
        ctx.arc(x + 1, y + 1, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x - 3.6, y - 4.6, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#171310';
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 19, y - 4);
        ctx.quadraticCurveTo(x, y - 17, x + 19, y - 7);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(70,40,22,0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 12, y + 11);
        ctx.quadraticCurveTo(x, y + 15, x + 13, y + 10);
        ctx.stroke();
      };
      eye(352, 126);
      eye(416, 126);

      ctx.strokeStyle = '#141210';
      ctx.lineCap = 'round';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(330, 101);
      ctx.quadraticCurveTo(350, 101, 374, 111);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(438, 101);
      ctx.quadraticCurveTo(418, 101, 394, 111);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(120,70,40,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(384, 140);
      ctx.quadraticCurveTo(387, 149, 381, 151);
      ctx.stroke();
      ctx.strokeStyle = '#5A3020';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(366, 168);
      ctx.quadraticCurveTo(384, 163, 403, 169);
      ctx.stroke();

      // Cheek scar + faint blush
      ctx.strokeStyle = '#9A4632';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(338, 136);
      ctx.lineTo(347, 154);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(343, 146);
      ctx.lineTo(351, 143);
      ctx.stroke();
      ctx.fillStyle = 'rgba(210,130,90,0.18)';
      ctx.beginPath();
      ctx.ellipse(342, 148, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(426, 148, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    { srgb: true, anisotropy: 4 },
  );
  tex.userData.keep = true;
  redFaceTexture = tex;
  return tex;
}

interface BlueMats {
  suit: THREE.MeshStandardMaterial;
  suitDark: THREE.MeshStandardMaterial;
  armor: THREE.MeshStandardMaterial;
  armorLight: THREE.MeshStandardMaterial;
  blue: THREE.MeshStandardMaterial;
  blueDark: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  sole: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
}

interface RedMats {
  shirt: THREE.MeshStandardMaterial;
  shirtShade: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  pantsShade: THREE.MeshStandardMaterial;
  rig: THREE.MeshStandardMaterial;
  rigLight: THREE.MeshStandardMaterial;
  rigDark: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  redDark: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  hairLight: THREE.MeshStandardMaterial;
  poncho: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  bootDark: THREE.MeshStandardMaterial;
  sole: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
  gloveDark: THREE.MeshStandardMaterial;
  knee: THREE.MeshStandardMaterial;
}

interface CharMats {
  ink: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  visor: THREE.MeshBasicMaterial;
  visorCore: THREE.MeshBasicMaterial;
  redFace: THREE.MeshStandardMaterial;
  blue: BlueMats;
  red: RedMats;
}

let charMats: CharMats | null = null;

function getMats(): CharMats {
  if (charMats) return charMats;
  const blue: BlueMats = {
    suit: charToon('#242A31'),
    suitDark: charToon('#171B20'),
    armor: charToon('#323A44'),
    armorLight: charToon('#4E5A67'),
    blue: charToon('#00F0FF', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
    blueDark: charToon('#00A8C4', { vibrant: true, roughness: 0.6, metalness: 0.1 }),
    boot: charToon('#1B1F24'),
    sole: charToon('#0E1114'),
    glove: charToon('#22272E'),
  };
  const red: RedMats = {
    shirt: charToon('#B8AB94'),
    shirtShade: charToon('#9C8F79'),
    pants: charToon('#A89B85'),
    pantsShade: charToon('#867A67'),
    rig: charToon('#313842'),
    rigLight: charToon('#4A5562'),
    rigDark: charToon('#22272E'),
    red: charToon('#FF2A85', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
    redDark: charToon('#FF3B30', { vibrant: true, roughness: 0.55, metalness: 0.1 }),
    skin: charToon('#E9BC8F'),
    hair: charToon('#1C1B20'),
    hairLight: charToon('#2E2D35'),
    poncho: charToon('#A69880', { side: THREE.DoubleSide }),
    boot: charToon('#B08A5E'),
    bootDark: charToon('#8C6A45'),
    sole: charToon('#3A2E24'),
    glove: charToon('#6E4E36'),
    gloveDark: charToon('#543A28'),
    knee: charToon('#B29C7C'),
  };
  charMats = {
    ink: charToon('#15171B'),
    metal: charToon('#2B3038'),
    visor: new THREE.MeshBasicMaterial({ color: '#00F0FF' }),
    visorCore: new THREE.MeshBasicMaterial({ color: '#E8FDFF' }),
    redFace: charToon('#ffffff', { map: getRedFaceTexture() }),
    blue,
    red,
  };
  return charMats;
}

// ---------------------------------------------------------------------------
// Small geometry helpers
// ---------------------------------------------------------------------------
interface PartOpts {
  outline?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  shadow?: boolean;
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  o: PartOpts = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (o.rx) mesh.rotation.x = o.rx;
  if (o.ry) mesh.rotation.y = o.ry;
  if (o.rz) mesh.rotation.z = o.rz;
  if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) {
    mesh.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  }
  const shadow = o.shadow !== false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  if (o.outline && o.outline > 1) addOutline(mesh, o.outline);
  parent.add(mesh);
  return mesh;
}

const box = (parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, o: PartOpts = {}) =>
  addPart(parent, autoRoundedBox(w, h, d, 2, 0.24, 'character'), mat, x, y, z, o);

const sphere = (parent: THREE.Object3D, mat: THREE.Material, r: number, x: number, y: number, z: number, o: PartOpts = {}, ws = 10, hs = 8) =>
  addPart(parent, new THREE.SphereGeometry(r, detailRadial(Math.max(ws, 16), 10), detailRadial(Math.max(hs, 12), 8)), mat, x, y, z, o);

const cylinder = (parent: THREE.Object3D, mat: THREE.Material, rt: number, rb: number, h: number, x: number, y: number, z: number, o: PartOpts = {}, seg = 8, open = false) =>
  addPart(parent, new THREE.CylinderGeometry(rt, rb, h, detailRadial(Math.max(seg, 14), 8), 1, open), mat, x, y, z, o);

const cone = (parent: THREE.Object3D, mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, o: PartOpts = {}, seg = 5) =>
  addPart(parent, new THREE.ConeGeometry(r, h, detailRadial(Math.max(seg, 8), 6)), mat, x, y, z, o);

const capsule = (parent: THREE.Object3D, mat: THREE.Material, radius: number, totalLen: number, x: number, y: number, z: number, o: PartOpts = {}) =>
  addPart(parent, capsuleGeometry(radius, Math.max(0.005, totalLen - radius * 2), 12, 'y'), mat, x, y, z, o);

function limbBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  thickness: number,
  mat: THREE.Material,
  outline = 1.05,
): THREE.Mesh {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mesh = new THREE.Mesh(capsuleGeometry(thickness * 0.5, Math.max(0.005, len - thickness), 8, 'z'), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (outline > 1) addOutline(mesh, outline);
  return mesh;
}

interface WeaponHoldSpec {
  /** Gun root offset in weaponPivot local space (aiming). */
  aimPos: [number, number, number];
  /** Gun root offset in weaponPivot local space (low-ready patrol/walk). */
  readyPos: [number, number, number];
  readyRot: [number, number, number];
  scale: number;
  /** Grip target in gun-local space (before gun scale). */
  rightGripLocal: [number, number, number];
  /** Support hand target in gun-local space (before gun scale). */
  leftGripLocal: [number, number, number];
}

function weaponHold(weaponId: WeaponId): WeaponHoldSpec {
  if (weaponId === 'pistol') {
    return {
      aimPos: [0.18, 0.04, -0.34],
      readyPos: [0.21, -0.06, -0.25],
      readyRot: [-0.26, 0.14, 0.08],
      scale: 0.78,
      rightGripLocal: [0.01, -0.085, 0.12],
      leftGripLocal: [-0.045, -0.095, 0.09],
    };
  }
  if (weaponId === 'smg') {
    return {
      aimPos: [0.19, 0.02, -0.27],
      readyPos: [0.22, -0.07, -0.23],
      readyRot: [-0.22, 0.24, 0.1],
      scale: 0.64,
      rightGripLocal: [0.01, -0.09, 0.1],
      leftGripLocal: [-0.015, -0.09, -0.36],
    };
  }
  if (weaponId === 'shotgun') {
    return {
      aimPos: [0.19, 0.01, -0.27],
      readyPos: [0.22, -0.08, -0.22],
      readyRot: [-0.22, 0.24, 0.1],
      scale: 0.66,
      rightGripLocal: [0.01, -0.09, 0.12],
      leftGripLocal: [-0.005, 0.01, -0.44],
    };
  }
  if (weaponId === 'lmg') {
    return {
      aimPos: [0.2, -0.02, -0.25],
      readyPos: [0.22, -0.1, -0.21],
      readyRot: [-0.18, 0.2, 0.08],
      scale: 0.62,
      rightGripLocal: [0.02, -0.1, 0.18],
      leftGripLocal: [-0.005, -0.02, -0.3],
    };
  }
  // Sniper
  return {
    aimPos: [0.19, 0.02, -0.25],
    readyPos: [0.22, -0.07, -0.21],
    readyRot: [-0.2, 0.26, 0.1],
    scale: 0.68,
    rightGripLocal: [0.01, -0.09, 0.15],
    leftGripLocal: [-0.015, 0.01, -0.32],
  };
}

// ---------------------------------------------------------------------------
// Articulated 5-head Legs (hip -> thigh -> knee/shin -> boot touching y = 0)
// ---------------------------------------------------------------------------
function makeBlueLeg(
  side: number,
  m: BlueMats,
): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } {
  const leg = new THREE.Group();
  leg.position.set(side * 0.145, HIP_Y, 0);

  // Thigh + blue thigh strap
  box(leg, m.suit, 0.185, 0.39, 0.21, 0, -0.2, 0, { outline: 1.05 });
  box(leg, m.blue, 0.2, 0.048, 0.225, 0, -0.12, 0, { outline: 1.07 });
  box(leg, m.blue, 0.196, 0.036, 0.22, 0, -0.26, 0);

  // Blue tactical thigh holster on right leg (+X) and pouch on left (-X)
  if (side > 0) {
    box(leg, m.blue, 0.075, 0.19, 0.115, 0.125, -0.19, 0.0, { outline: 1.06 });
    box(leg, m.armor, 0.045, 0.12, 0.08, 0.145, -0.15, -0.02);
  } else {
    box(leg, m.blue, 0.06, 0.15, 0.1, -0.12, -0.2, 0.0, { outline: 1.06 });
  }

  const shin = new THREE.Group();
  shin.position.set(0, -THIGH_LEN, 0);
  leg.add(shin);
  const foot = new THREE.Group();
  foot.position.set(0, -0.34, 0);
  shin.add(foot);

  // Armored knee pad with bright blue plate
  box(shin, m.armor, 0.175, 0.15, 0.095, 0, -0.02, -0.105, { outline: 1.06 });
  box(shin, m.blue, 0.105, 0.085, 0.035, 0, -0.02, -0.156);

  // Shin + ankle strap + tactical boot (bottom at y = -0.45 => world y = 0)
  box(shin, m.suit, 0.165, 0.29, 0.185, 0, -0.16, 0.01, { outline: 1.05 });
  box(shin, m.blue, 0.185, 0.035, 0.205, 0, -0.26, 0);
  box(foot, m.boot, 0.185, 0.18, 0.27, 0, -0.005, -0.025, { outline: 1.05 });
  box(foot, m.armor, 0.19, 0.095, 0.13, 0, -0.04, -0.155, { outline: 1.05 });
  box(foot, m.sole, 0.2, 0.036, 0.32, 0, -0.092, -0.035);
  box(foot, m.blue, 0.204, 0.018, 0.16, 0, -0.082, -0.1);

  return { leg, shin, foot };
}

function makeRedLeg(
  side: number,
  m: RedMats,
): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } {
  const leg = new THREE.Group();
  leg.position.set(side * 0.145, HIP_Y, 0);

  // Sand cargo trouser thigh
  box(leg, m.pants, 0.185, 0.39, 0.21, 0, -0.2, 0, { outline: 1.05 });
  if (side < 0) {
    box(leg, m.pantsShade, 0.065, 0.15, 0.135, -0.118, -0.2, 0.015, { outline: 1.06 });
    box(leg, m.pantsShade, 0.195, 0.035, 0.22, 0, -0.12, 0);
  } else {
    box(leg, m.red, 0.2, 0.048, 0.225, 0, -0.13, 0, { outline: 1.07 });
    box(leg, m.redDark, 0.072, 0.16, 0.11, 0.122, -0.19, 0.015, { outline: 1.06 });
  }

  const shin = new THREE.Group();
  shin.position.set(0, -THIGH_LEN, 0);
  leg.add(shin);
  const foot = new THREE.Group();
  foot.position.set(0, -0.34, 0);
  shin.add(foot);

  // Tan knee pad with red straps
  box(shin, m.knee, 0.175, 0.15, 0.095, 0, -0.02, -0.105, { outline: 1.06 });
  box(shin, m.red, 0.075, 0.055, 0.035, 0, -0.02, -0.156);
  box(shin, m.redDark, 0.19, 0.03, 0.205, 0, -0.01, 0);

  // Trouser shin tucked into laced sand-brown boot
  box(shin, m.pants, 0.165, 0.27, 0.185, 0, -0.155, 0.01, { outline: 1.05 });
  box(shin, m.redDark, 0.185, 0.032, 0.2, 0, -0.255, 0);
  box(foot, m.boot, 0.185, 0.19, 0.27, 0, 0, -0.025, { outline: 1.05 });
  box(foot, m.bootDark, 0.19, 0.1, 0.13, 0, -0.04, -0.155, { outline: 1.05 });
  // Red boot laces accent
  for (let i = 0; i < 3; i++) {
    box(shin, m.red, 0.08, 0.016, 0.02, 0, -0.285 - i * 0.036, -0.162);
  }
  box(foot, m.sole, 0.2, 0.036, 0.32, 0, -0.092, -0.035);

  return { leg, shin, foot };
}

// ---------------------------------------------------------------------------
// 5-head Torsos (local y = 0 is WAIST_Y = 0.87; top of shoulders ~ y = 0.54)
// ---------------------------------------------------------------------------
function buildBlueTorso(pelvis: THREE.Group, torso: THREE.Group, m: BlueMats): void {
  // Pelvis & utility belt on hips
  box(pelvis, m.suitDark, 0.43, 0.15, 0.26, 0, HIP_Y - 0.01, 0, { outline: 1.04 });
  box(pelvis, m.suitDark, 0.49, 0.095, 0.3, 0, HIP_Y + 0.04, 0, { outline: 1.04 });
  box(pelvis, m.armorLight, 0.095, 0.065, 0.045, 0, HIP_Y + 0.04, -0.165, { outline: 1.06 });
  box(pelvis, m.blue, 0.045, 0.03, 0.04, 0, HIP_Y + 0.04, -0.174);
  for (const sx of [-1, 1]) {
    box(pelvis, m.armor, 0.1, 0.12, 0.1, sx * 0.21, HIP_Y + 0.01, -0.11, { outline: 1.05 });
  }

  // Torso core + sculpted charcoal armor plates
  box(torso, m.suit, 0.46, 0.5, 0.27, 0, 0.28, 0, { outline: 1.04 });
  box(torso, m.armor, 0.38, 0.28, 0.09, 0, 0.34, -0.155, { outline: 1.05 });
  box(torso, m.armorLight, 0.3, 0.09, 0.075, 0, 0.47, -0.15, { outline: 1.06 });
  box(torso, m.armor, 0.33, 0.12, 0.08, 0, 0.16, -0.15, { outline: 1.05 });

  // Rounded pauldrons with blue trim + armored collar
  for (const sx of [-1, 1]) {
    sphere(torso, m.armor, 0.125, sx * 0.33, 0.47, 0, { sx: 0.92, sy: 0.72, sz: 1.12, rz: -sx * 0.18, outline: 1.06 }, 10, 7);
    box(torso, m.blue, 0.055, 0.028, 0.2, sx * 0.345, 0.54, 0, { rz: -sx * 0.18 });
  }
  box(torso, m.armor, 0.27, 0.09, 0.22, 0, 0.55, 0.01, { outline: 1.05 });

  // Compact tactical back pack with glowing-blue vertical strip
  box(torso, m.suitDark, 0.26, 0.28, 0.11, 0, 0.3, 0.2, { outline: 1.06 });
  box(torso, m.blue, 0.055, 0.26, 0.03, 0, 0.3, 0.262);

  // Signature bright blue chest harness + buckle + abdominal side accents
  for (const sx of [-1, 1]) {
    box(torso, m.blue, 0.062, 0.24, 0.04, sx * 0.135, 0.39, -0.205, { outline: 1.08, rz: -sx * 0.1 });
    box(torso, m.blue, 0.062, 0.045, 0.29, sx * 0.145, 0.535, -0.02, { rz: -sx * 0.08 });
    box(torso, m.blue, 0.045, 0.18, 0.035, sx * 0.12, 0.18, -0.195, { rz: sx * 0.35 });
  }
  box(torso, m.blue, 0.28, 0.05, 0.04, 0, 0.31, -0.21, { outline: 1.08 });
  box(torso, m.armorLight, 0.1, 0.075, 0.05, 0, 0.31, -0.225, { outline: 1.06 });
  box(torso, m.blue, 0.05, 0.036, 0.045, 0, 0.31, -0.238);
}

function buildRedTorso(pelvis: THREE.Group, torso: THREE.Group, m: RedMats): void {
  // Pelvis + red sash belt + red utility pouches
  box(pelvis, m.pantsShade, 0.43, 0.15, 0.26, 0, HIP_Y - 0.01, 0, { outline: 1.04 });
  box(pelvis, m.red, 0.5, 0.105, 0.31, 0, HIP_Y + 0.04, 0, { outline: 1.05 });
  box(pelvis, m.rigLight, 0.095, 0.07, 0.045, 0, HIP_Y + 0.04, -0.172, { outline: 1.06 });
  for (const sx of [-1, 1]) {
    box(pelvis, m.red, 0.11, 0.13, 0.11, sx * 0.22, HIP_Y + 0.01, -0.07, { outline: 1.06 });
    box(pelvis, m.redDark, 0.115, 0.045, 0.118, sx * 0.22, HIP_Y + 0.068, -0.074);
  }

  // Sand shirt torso + dark tactical 4-mag chest rig + cummerbund
  box(torso, m.shirt, 0.45, 0.5, 0.26, 0, 0.28, 0, { outline: 1.04 });
  box(torso, m.rig, 0.39, 0.31, 0.1, 0, 0.3, -0.15, { outline: 1.05 });
  box(torso, m.rig, 0.46, 0.12, 0.28, 0, 0.14, 0, { outline: 1.05 });
  for (const sx of [-1, 1]) {
    box(torso, m.rigDark, 0.058, 0.2, 0.04, sx * 0.14, 0.47, -0.145, { outline: 1.06 });
  }
  for (const px of [-0.135, -0.045, 0.045, 0.135]) {
    box(torso, m.rigDark, 0.078, 0.155, 0.068, px, 0.21, -0.215, { outline: 1.06 });
  }
  box(torso, m.rigLight, 0.35, 0.038, 0.075, 0, 0.278, -0.218);

  // Signature sand poncho shawl + cowl + red geometric zig-zag trim
  const gap = 1.25;
  const phiStart = Math.PI * 1.5 + gap / 2;
  const phiLen = Math.PI * 2 - gap;
  addPart(
    torso,
    new THREE.SphereGeometry(1, 16, 12, phiStart, phiLen, 0, Math.PI * 0.5),
    m.poncho,
    0,
    0.37,
    0.02,
    { sx: 0.44, sy: 0.23, sz: 0.33, outline: 1.035 },
  );
  cylinder(torso, m.poncho, 0.13, 0.19, 0.09, 0, 0.57, 0.015, { sz: 0.9, outline: 1.05 }, 10, true);
  addPart(torso, new THREE.TorusGeometry(0.145, 0.042, 6, 12), m.poncho, 0, 0.605, 0.015, {
    rx: Math.PI / 2,
    sz: 0.9,
    outline: 1.06,
  });

  // Red front V-trim & hem stripe + zig-zag teeth
  for (const sx of [-1, 1]) {
    torso.add(
      limbBetween(
        new THREE.Vector3(sx * 0.13, 0.56, -0.14),
        new THREE.Vector3(sx * 0.25, 0.38, -0.27),
        0.028,
        m.red,
        1.0,
      ),
    );
  }
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const phi = phiStart + ((i + 0.5) / segs) * phiLen;
    const rx = 0.445;
    const rz = 0.335;
    const tx = Math.sin(phi) * rx;
    const tz = Math.cos(phi) * rz;
    box(torso, m.red, 0.34, 0.036, 0.03, -Math.cos(phi) * rx, 0.375, 0.02 + Math.sin(phi) * rz, {
      ry: Math.atan2(-tz, tx),
    });
  }
  for (let i = 0; i < 4; i++) {
    const phi = phiStart + ((i + 0.6) / 4) * phiLen;
    cone(torso, m.red, 0.038, 0.06, -Math.cos(phi) * 0.435, 0.335, 0.02 + Math.sin(phi) * 0.325, {
      rx: Math.PI,
      sz: 0.7,
    }, 3);
  }
}

// ---------------------------------------------------------------------------
// 5-head Heads (local y = 0 is world y = 1.60; head height ~0.37–0.40m)
// ---------------------------------------------------------------------------
function buildBlueHead(head: THREE.Group, m: BlueMats, c: CharMats): void {
  cylinder(head, m.suitDark, 0.095, 0.105, 0.14, 0, -0.2, 0.01, {}, 8);

  // Full tactical helmet shell + NVG front mount + crest
  sphere(head, m.armor, 0.195, 0, 0.025, 0.015, { sy: 0.98, outline: 1.045 }, 12, 9);
  box(head, m.armorLight, 0.072, 0.04, 0.21, 0, 0.21, 0.02, { outline: 1.06 });
  // Front NVG bracket
  box(head, m.armorLight, 0.068, 0.072, 0.048, 0, 0.135, -0.172, { outline: 1.07 });
  box(head, m.suitDark, 0.038, 0.038, 0.052, 0, 0.135, -0.184);
  box(head, m.armor, 0.28, 0.088, 0.06, 0, 0.045, -0.165, { outline: 1.05 });

  // Glowing cyan-blue V-visor
  box(head, c.visor, 0.19, 0.042, 0.03, 0, 0.04, -0.2, {});
  box(head, c.visorCore, 0.105, 0.018, 0.034, 0, 0.04, -0.203, {});
  const wingL = box(head, c.visor, 0.09, 0.036, 0.03, -0.125, 0.058, -0.172);
  wingL.rotation.set(0, 0.62, -0.3);
  const wingR = box(head, c.visor, 0.09, 0.036, 0.03, 0.125, 0.058, -0.172);
  wingR.rotation.set(0, -0.62, 0.3);

  // Respirator jaw mask + angular cheek plates + vent slits
  box(head, m.suitDark, 0.225, 0.16, 0.13, 0, -0.1, -0.105, { outline: 1.05 });
  const chL = box(head, m.armor, 0.068, 0.13, 0.085, -0.095, -0.058, -0.132, { outline: 1.06 });
  chL.rotation.y = 0.42;
  const chR = box(head, m.armor, 0.068, 0.13, 0.085, 0.095, -0.058, -0.132, { outline: 1.06 });
  chR.rotation.y = -0.42;
  for (const yy of [-0.105, -0.14]) box(head, c.ink, 0.045, 0.015, 0.02, 0, yy, -0.172);

  // Ear pods + left boom mic + right radio antenna
  for (const sx of [-1, 1]) {
    const pod = cylinder(head, m.armor, 0.062, 0.062, 0.058, sx * 0.185, 0.015, 0.015, { outline: 1.07 }, 10);
    pod.rotation.z = Math.PI / 2;
  }
  const ear = cylinder(head, m.armorLight, 0.042, 0.042, 0.042, -0.204, 0.015, 0, { outline: 1.08 }, 8);
  ear.rotation.z = Math.PI / 2;
  head.add(limbBetween(new THREE.Vector3(-0.21, -0.02, -0.03), new THREE.Vector3(-0.125, -0.1, -0.168), 0.022, c.ink, 1.08));
  box(head, c.ink, 0.04, 0.032, 0.04, -0.115, -0.105, -0.178, { outline: 1.08 });

  const base = cylinder(head, c.metal, 0.028, 0.032, 0.055, 0.195, 0.1, 0.055, {}, 6);
  base.rotation.z = -0.14;
  const rod = cylinder(head, c.metal, 0.01, 0.012, 0.14, 0.212, 0.175, 0.055, { outline: 1.1 }, 5);
  rod.rotation.z = -0.14;
  const band = cylinder(head, m.blue, 0.016, 0.016, 0.036, 0.21, 0.228, 0.055, {}, 5);
  band.rotation.z = -0.14;
}

function buildRedHead(head: THREE.Group, m: RedMats, c: CharMats): THREE.Group {
  cylinder(head, m.skin, 0.09, 0.1, 0.14, 0, -0.2, 0.01, {}, 8);

  // Face sphere with sharp cartoon expression
  sphere(head, c.redFace, 0.17, 0, 0.015, 0, { sy: 1.02, sz: 0.95, outline: 1.045 }, 18, 12);

  // Hair cap + spiky black hair crown
  addPart(
    head,
    new THREE.SphereGeometry(0.184, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m.hair,
    0,
    0.032,
    0.02,
    { rx: 0.38, outline: 1.05 },
  );

  const spikes: Array<[number, number, number, number, number, number, boolean, THREE.MeshStandardMaterial?]> = [
    [0.0, 0.185, 0.01, -0.18, 0.02, 0.06, true],
    [-0.1, 0.175, -0.025, -0.1, 0.0, 0.5, true],
    [0.1, 0.175, -0.025, -0.1, 0.0, -0.5, true],
    [0.01, 0.188, 0.11, 0.6, 0.0, 0.05, false],
    [-0.11, 0.152, 0.115, 0.62, 0.0, 0.42, false],
    [0.11, 0.152, 0.115, 0.62, 0.0, -0.42, false],
    [-0.125, 0.152, -0.085, -0.9, 0.0, 0.42, false, m.hairLight],
    [0.125, 0.152, -0.085, -0.9, 0.0, -0.42, false, m.hairLight],
    [0.01, 0.168, -0.108, -0.72, 0.0, 0.06, false],
  ];
  for (const [x, y, z, rx, ry, rz, outline, mat] of spikes) {
    cone(head, mat ?? m.hair, 0.062, 0.125, x, y, z, { rx, ry, rz, outline: outline ? 1.07 : 0 }, 5);
  }
  box(head, m.hair, 0.03, 0.082, 0.058, -0.164, -0.01, -0.025);
  box(head, m.hair, 0.03, 0.082, 0.058, 0.164, -0.01, -0.025);

  // Red headband + knot + dual flowing tails
  cylinder(head, m.red, 0.16, 0.164, 0.064, 0, 0.104, 0, { sz: 0.97, outline: 1.06 }, 14, true);
  sphere(head, m.red, 0.048, -0.135, 0.108, 0.115, { outline: 1.08 }, 8, 6);
  const tail = new THREE.Group();
  tail.position.set(-0.14, 0.108, 0.085);
  head.add(tail);
  box(tail, m.red, 0.06, 0.034, 0.145, -0.06, 0.016, 0.016, { ry: -0.85, rx: -0.05 });
  box(tail, m.red, 0.052, 0.03, 0.13, -0.15, -0.005, 0.042, { ry: -1.05, rx: -0.15 });
  box(tail, m.redDark, 0.046, 0.026, 0.12, -0.24, -0.042, 0.058, { ry: -1.25, rx: -0.25 });
  box(tail, m.redDark, 0.054, 0.028, 0.125, -0.05, -0.042, 0, { ry: -0.65, rx: 0.08 });
  box(tail, m.redDark, 0.048, 0.025, 0.115, -0.135, -0.08, 0.016, { ry: -0.9, rx: 0.12 });
  box(tail, m.red, 0.042, 0.023, 0.1, -0.21, -0.122, 0.025, { ry: -1.1, rx: 0.15 });

  // Single left earpiece + boom mic
  const ear = cylinder(head, m.rigDark, 0.04, 0.04, 0.046, -0.175, 0, 0.01, { outline: 1.08 }, 8);
  ear.rotation.z = Math.PI / 2;
  head.add(limbBetween(new THREE.Vector3(-0.186, -0.018, -0.016), new THREE.Vector3(-0.1, -0.084, -0.154), 0.019, c.ink, 1.08));
  box(head, c.ink, 0.038, 0.03, 0.038, -0.088, -0.088, -0.165, { outline: 1.08 });

  return tail;
}

// ---------------------------------------------------------------------------
// Articulated 2-Bone IK Arms (upper arm + forearm/hand extending along -Y)
// ---------------------------------------------------------------------------
interface ArticulatedArm {
  upper: THREE.Group;
  fore: THREE.Group;
  meshes: THREE.Mesh[];
}

function buildArticulatedArm(torso: THREE.Group, team: Team, side: number, c: CharMats): ArticulatedArm {
  const upper = new THREE.Group();
  const fore = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const push = (m: THREE.Mesh) => {
    meshes.push(m);
    return m;
  };

  if (team === 'blue') {
    const m = c.blue;
    // Upper arm sleeve
    push(capsule(upper, m.suit, 0.064, UPPER_ARM_LEN, 0, -UPPER_ARM_LEN / 2, 0, { outline: 1.05 }));
    // Forearm + layered armored bracer + blue wrist strap + tactical glove
    push(capsule(fore, m.suitDark, 0.054, FORE_ARM_LEN * 0.88, 0, -FORE_ARM_LEN * 0.44, 0, { outline: 1.05 }));
    push(box(fore, m.armor, 0.142, FORE_ARM_LEN * 0.5, 0.142, 0, -FORE_ARM_LEN * 0.42, 0, { outline: 1.06 }));
    push(box(fore, m.blue, 0.132, 0.038, 0.132, 0, -FORE_ARM_LEN * 0.78, 0));
    push(box(fore, m.glove, 0.115, 0.125, 0.115, 0, -FORE_ARM_LEN - 0.035, 0, { outline: 1.05 }));
    push(box(fore, m.blue, 0.075, 0.05, 0.03, 0, -FORE_ARM_LEN - 0.035, side * 0.055));
  } else {
    const m = c.red;
    // Rolled beige shirt upper sleeve + folded cuff
    push(capsule(upper, m.shirt, 0.065, UPPER_ARM_LEN * 0.88, 0, -UPPER_ARM_LEN * 0.44, 0, { outline: 1.05 }));
    push(box(upper, m.shirtShade, 0.155, 0.068, 0.155, 0, -UPPER_ARM_LEN * 0.84, 0, { outline: 1.06 }));
    // Bare tan forearm + red wrist bandage + brown fingerless glove
    push(capsule(fore, m.skin, 0.052, FORE_ARM_LEN * 0.88, 0, -FORE_ARM_LEN * 0.44, 0, { outline: 1.05 }));
    push(box(fore, m.red, 0.126, 0.062, 0.126, 0, -FORE_ARM_LEN * 0.72, 0, { outline: 1.06 }));
    push(box(fore, m.glove, 0.114, 0.088, 0.114, 0, -FORE_ARM_LEN - 0.015, 0, { outline: 1.05 }));
    push(box(fore, m.skin, 0.098, 0.055, 0.098, 0, -FORE_ARM_LEN - 0.072, 0, { outline: 1.05 }));
  }

  torso.add(upper, fore);
  return { upper, fore, meshes };
}

/** Exact analytical 2-bone arm IK in torso-local coordinates. */
function solveTwoBoneArm(
  arm: ArticulatedArm,
  shoulder: THREE.Vector3,
  handTarget: THREE.Vector3,
  poleHint: THREE.Vector3,
  tmpVec: THREE.Vector3,
  tmpDir: THREE.Vector3,
  tmpBend: THREE.Vector3,
  tmpElbow: THREE.Vector3,
): void {
  tmpVec.subVectors(handTarget, shoulder);
  const rawDist = tmpVec.length();
  const maxReach = UPPER_ARM_LEN + FORE_ARM_LEN - 0.005;
  const dist = Math.max(0.06, Math.min(maxReach, rawDist));
  if (rawDist > 1e-5) tmpDir.copy(tmpVec).multiplyScalar(1 / rawDist);
  else tmpDir.set(0, -1, 0);

  const cosA = Math.max(
    -1,
    Math.min(1, (UPPER_ARM_LEN * UPPER_ARM_LEN + dist * dist - FORE_ARM_LEN * FORE_ARM_LEN) / (2 * UPPER_ARM_LEN * dist)),
  );
  const along = UPPER_ARM_LEN * cosA;
  const perp = Math.sqrt(Math.max(0, UPPER_ARM_LEN * UPPER_ARM_LEN - along * along));

  // Orthogonalize poleHint against shoulder->hand axis
  tmpBend.copy(poleHint).addScaledVector(tmpDir, -poleHint.dot(tmpDir));
  if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0.2);
  tmpBend.normalize();

  tmpElbow.copy(shoulder).addScaledVector(tmpDir, along).addScaledVector(tmpBend, perp);

  // Align upper arm (-Y -> shoulder->elbow)
  arm.upper.position.copy(shoulder);
  tmpVec.subVectors(tmpElbow, shoulder).normalize();
  arm.upper.quaternion.setFromUnitVectors(DOWN_VEC, tmpVec);

  // Align forearm (-Y -> elbow->hand)
  arm.fore.position.copy(tmpElbow);
  tmpVec.subVectors(handTarget, tmpElbow);
  if (tmpVec.lengthSq() > 1e-6) tmpVec.normalize();
  else tmpVec.copy(DOWN_VEC);
  arm.fore.quaternion.setFromUnitVectors(DOWN_VEC, tmpVec);
}

let sharedBotFlare: THREE.Texture | null = null;

function getBotFlare(): THREE.Texture {
  if (!sharedBotFlare) {
    sharedBotFlare = makeFlareTexture();
    sharedBotFlare.userData.keep = true;
  }
  return sharedBotFlare;
}

let sharedShellGeo: THREE.BoxGeometry | null = null;
let sharedShellMat: THREE.MeshStandardMaterial | null = null;

function getShellAssets(): { geo: THREE.BoxGeometry; mat: THREE.MeshStandardMaterial } {
  if (!sharedShellGeo) {
    sharedShellGeo = new THREE.BoxGeometry(0.018, 0.014, 0.034);
    sharedShellGeo.userData.shared = true;
  }
  if (!sharedShellMat) {
    sharedShellMat = new THREE.MeshStandardMaterial({
      color: '#e8b24a',
      roughness: 0.35,
      metalness: 0.75,
    });
  }
  return { geo: sharedShellGeo, mat: sharedShellMat };
}

let sharedMagBodyGeo: THREE.BoxGeometry | null = null;
let sharedMagAccentGeo: THREE.BoxGeometry | null = null;
let sharedMagBodyMat: THREE.MeshStandardMaterial | null = null;
let sharedMagAccentMat: THREE.MeshStandardMaterial | null = null;

function createSimpleMagazine(): THREE.Group {
  if (!sharedMagBodyGeo) {
    sharedMagBodyGeo = new THREE.BoxGeometry(0.065, 0.2, 0.095);
    sharedMagBodyGeo.userData.shared = true;
    sharedMagAccentGeo = new THREE.BoxGeometry(0.072, 0.03, 0.102);
    sharedMagAccentGeo.userData.shared = true;
    sharedMagBodyMat = new THREE.MeshStandardMaterial({
      color: '#2f353d',
      roughness: 0.55,
      metalness: 0.45,
    });
    sharedMagAccentMat = new THREE.MeshStandardMaterial({
      color: '#d8d0bd',
      roughness: 0.45,
      metalness: 0.55,
    });
  }
  const group = new THREE.Group();
  const body = new THREE.Mesh(sharedMagBodyGeo!, sharedMagBodyMat!);
  const accent = new THREE.Mesh(sharedMagAccentGeo!, sharedMagAccentMat!);
  accent.position.y = -0.095;
  group.add(body, accent);
  return group;
}

interface BotBoneTemplates {
  body: MergedMeshTemplate[];
  legL: MergedMeshTemplate[];
  shinL: MergedMeshTemplate[];
  footL: MergedMeshTemplate[];
  legR: MergedMeshTemplate[];
  shinR: MergedMeshTemplate[];
  footR: MergedMeshTemplate[];
  torso: MergedMeshTemplate[];
  head: MergedMeshTemplate[];
  tail: MergedMeshTemplate[] | null;
  armRUpper: MergedMeshTemplate[];
  armRFore: MergedMeshTemplate[];
  armLUpper: MergedMeshTemplate[];
  armLFore: MergedMeshTemplate[];
  legLPos: THREE.Vector3;
  shinLPos: THREE.Vector3;
  footLPos: THREE.Vector3;
  legRPos: THREE.Vector3;
  shinRPos: THREE.Vector3;
  footRPos: THREE.Vector3;
  tailPos: THREE.Vector3 | null;
  tailRot: THREE.Euler | null;
}

let sharedStarGeo: THREE.BufferGeometry | null = null;
let sharedStarMat: THREE.MeshBasicMaterial | null = null;
let sharedStarOutlineMat: THREE.MeshBasicMaterial | null = null;

function createStunStars(): { group: THREE.Group; stars: THREE.Mesh[] } {
  if (!sharedStarGeo) {
    const shape = new THREE.Shape();
    const outerR = 0.068;
    const innerR = 0.03;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    sharedStarGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false });
    sharedStarGeo.translate(0, 0, -0.009);
    sharedStarGeo.userData.shared = true;
  }
  if (!sharedStarMat) {
    sharedStarMat = new THREE.MeshBasicMaterial({ color: '#E2FF00', toneMapped: false });
  }
  if (!sharedStarOutlineMat) {
    sharedStarOutlineMat = new THREE.MeshBasicMaterial({ color: '#111111', side: THREE.BackSide });
  }

  const group = new THREE.Group();
  group.name = 'stunStars';
  group.position.set(0, 0.36, 0);
  group.visible = false;

  const stars: THREE.Mesh[] = [];
  const radius = 0.25;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(sharedStarGeo, sharedStarMat);
    star.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    group.add(star);
    stars.push(star);
  }
  return { group, stars };
}

const botBoneTemplateCache = new Map<Team, BotBoneTemplates>();

export function createBotRig(team: Team, weaponId: WeaponId): BotRig {
  const c = getMats();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(createBlobShadow(1.05));

  let legL: THREE.Group;
  let shinL: THREE.Group;
  let footL: THREE.Group;
  let legR: THREE.Group;
  let shinR: THREE.Group;
  let footR: THREE.Group;
  const torso = new THREE.Group();
  torso.position.set(0, WAIST_Y, 0);
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, HEAD_LOCAL_Y, 0);
  torso.add(head);

  let tail: THREE.Group | null = null;
  let armRight: ArticulatedArm;
  let armLeft: ArticulatedArm;

  const cached = botBoneTemplateCache.get(team);
  if (cached) {
    legL = new THREE.Group();
    legL.position.copy(cached.legLPos);
    shinL = new THREE.Group();
    shinL.position.copy(cached.shinLPos);
    legL.add(shinL);
    footL = new THREE.Group();
    footL.position.copy(cached.footLPos);
    shinL.add(footL);

    legR = new THREE.Group();
    legR.position.copy(cached.legRPos);
    shinR = new THREE.Group();
    shinR.position.copy(cached.shinRPos);
    legR.add(shinR);
    footR = new THREE.Group();
    footR.position.copy(cached.footRPos);
    shinR.add(footR);

    body.add(legL, legR);
    instantiateTemplates(body, cached.body);
    instantiateTemplates(legL, cached.legL);
    instantiateTemplates(shinL, cached.shinL);
    instantiateTemplates(footL, cached.footL);
    instantiateTemplates(legR, cached.legR);
    instantiateTemplates(shinR, cached.shinR);
    instantiateTemplates(footR, cached.footR);
    instantiateTemplates(torso, cached.torso);
    instantiateTemplates(head, cached.head);

    if (cached.tail && cached.tailPos && cached.tailRot) {
      tail = new THREE.Group();
      tail.position.copy(cached.tailPos);
      tail.rotation.copy(cached.tailRot);
      head.add(tail);
      instantiateTemplates(tail, cached.tail);
    }

    const rUpper = new THREE.Group();
    const rFore = new THREE.Group();
    torso.add(rUpper, rFore);
    const rMeshes = [
      ...instantiateTemplates(rUpper, cached.armRUpper),
      ...instantiateTemplates(rFore, cached.armRFore),
    ];
    armRight = { upper: rUpper, fore: rFore, meshes: rMeshes };

    const lUpper = new THREE.Group();
    const lFore = new THREE.Group();
    torso.add(lUpper, lFore);
    const lMeshes = [
      ...instantiateTemplates(lUpper, cached.armLUpper),
      ...instantiateTemplates(lFore, cached.armLFore),
    ];
    armLeft = { upper: lUpper, fore: lFore, meshes: lMeshes };
  } else {
    // ---- Articulated Legs (thigh + knee/shin) ----
    const leftLeg = team === 'blue' ? makeBlueLeg(-1, c.blue) : makeRedLeg(-1, c.red);
    const rightLeg = team === 'blue' ? makeBlueLeg(1, c.blue) : makeRedLeg(1, c.red);
    legL = leftLeg.leg;
    shinL = leftLeg.shin;
    footL = leftLeg.foot;
    legR = rightLeg.leg;
    shinR = rightLeg.shin;
    footR = rightLeg.foot;
    body.add(legL, legR);

    // ---- Pelvis + Articulated Upper Torso ----
    if (team === 'blue') buildBlueTorso(body, torso, c.blue);
    else buildRedTorso(body, torso, c.red);

    // ---- Head ----
    if (team === 'blue') buildBlueHead(head, c.blue, c);
    else tail = buildRedHead(head, c.red, c);

    // ---- Articulated IK Arms ----
    armRight = buildArticulatedArm(torso, team, 1, c);
    armLeft = buildArticulatedArm(torso, team, -1, c);

    // Bake each rigid bone's static meshes by material and cache across all bots of this team.
    const bodyT = mergeGroupByMaterial(body, {
      exclude: new Set([legL, legR, torso]),
      markShared: true,
    });
    const legLT = mergeGroupByMaterial(legL, { exclude: new Set([shinL]), markShared: true });
    const shinLT = mergeGroupByMaterial(shinL, { exclude: new Set([footL]), markShared: true });
    const footLT = mergeGroupByMaterial(footL, { markShared: true });
    const legRT = mergeGroupByMaterial(legR, { exclude: new Set([shinR]), markShared: true });
    const shinRT = mergeGroupByMaterial(shinR, { exclude: new Set([footR]), markShared: true });
    const footRT = mergeGroupByMaterial(footR, { markShared: true });
    const torsoT = mergeGroupByMaterial(torso, {
      exclude: new Set([head, armRight.upper, armRight.fore, armLeft.upper, armLeft.fore]),
      markShared: true,
    });
    const headEx = tail ? new Set<THREE.Object3D>([tail]) : undefined;
    const headT = mergeGroupByMaterial(head, { exclude: headEx, markShared: true });
    const tailT = tail ? mergeGroupByMaterial(tail, { disableCastShadow: true, markShared: true }) : null;
    const armRUpperT = mergeGroupByMaterial(armRight.upper, { markShared: true });
    const armRForeT = mergeGroupByMaterial(armRight.fore, { markShared: true });
    const armLUpperT = mergeGroupByMaterial(armLeft.upper, { markShared: true });
    const armLForeT = mergeGroupByMaterial(armLeft.fore, { markShared: true });

    armRight.meshes = [
      ...(armRight.upper.children.filter((ch): ch is THREE.Mesh => (ch as THREE.Mesh).isMesh)),
      ...(armRight.fore.children.filter((ch): ch is THREE.Mesh => (ch as THREE.Mesh).isMesh)),
    ];
    armLeft.meshes = [
      ...(armLeft.upper.children.filter((ch): ch is THREE.Mesh => (ch as THREE.Mesh).isMesh)),
      ...(armLeft.fore.children.filter((ch): ch is THREE.Mesh => (ch as THREE.Mesh).isMesh)),
    ];

    botBoneTemplateCache.set(team, {
      body: bodyT,
      legL: legLT,
      shinL: shinLT,
      footL: footLT,
      legR: legRT,
      shinR: shinRT,
      footR: footRT,
      torso: torsoT,
      head: headT,
      tail: tailT,
      armRUpper: armRUpperT,
      armRFore: armRForeT,
      armLUpper: armLUpperT,
      armLFore: armLForeT,
      legLPos: legL.position.clone(),
      shinLPos: shinL.position.clone(),
      footLPos: footL.position.clone(),
      legRPos: legR.position.clone(),
      shinRPos: shinR.position.clone(),
      footRPos: footR.position.clone(),
      tailPos: tail ? tail.position.clone() : null,
      tailRot: tail ? tail.rotation.clone() : null,
    });
  }

  // ---- Weapon Mount + Muzzle Flash ----
  const hold = weaponHold(weaponId);
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, 0.36, -0.05);
  torso.add(weaponPivot);

  const gun = buildGunModel(weaponId, { firstPerson: false, team });
  gun.position.set(...hold.aimPos);
  gun.scale.setScalar(hold.scale);
  weaponPivot.add(gun);

  const flashMat = new THREE.SpriteMaterial({
    map: getBotFlare(),
    color: new THREE.Color('#ffe8a3').multiplyScalar(1.9),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const muzzleFlash = new THREE.Sprite(flashMat);
  muzzleFlash.scale.setScalar(weaponId === 'sniper' ? 0.55 : 0.36);
  const muzzleObj = gun.userData.muzzle as THREE.Object3D | undefined;
  if (muzzleObj) muzzleFlash.position.copy(muzzleObj.position);
  else muzzleFlash.position.set(0, 0.04, -0.45);
  muzzleFlash.visible = false;
  gun.add(muzzleFlash);

  // ---- Animated weapon parts, shell casings and personality ----
  const gunParts = (gun.userData.parts as GunParts | undefined) ?? {};
  const partRest = new Map<THREE.Object3D, { pos: THREE.Vector3; quat: THREE.Quaternion }>();
  const partKeys = ['slide', 'bolt', 'magazine', 'loadingShell'] as const;
  for (const key of partKeys) {
    const part = gunParts[key];
    if (part) partRest.set(part, { pos: part.position.clone(), quat: part.quaternion.clone() });
  }
  const personality = createBotPersonality();
  const shellAssets = getShellAssets();
  const shellPool: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    life: number;
    active: boolean;
  }> = [];
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(shellAssets.geo, shellAssets.mat);
    mesh.visible = false;
    mesh.castShadow = false;
    root.add(mesh);
    shellPool.push({ mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, active: false });
  }
  let shellCursor = 0;
  let pumpT = 0;
  let boltCycleT = 0;
  let skillT = 0;
  let skillDuration = 0.65;
  let skillKind: SkillId | null = null;
  let flinchStrength = 1;
  const gunDropStart = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  let gunDropped = false;
  const handMag = createSimpleMagazine();
  handMag.visible = false;
  handMag.position.set(0, -0.29, -0.02);
  armLeft.fore.add(handMag);
  const droppedMag = createSimpleMagazine();
  droppedMag.visible = false;
  root.add(droppedMag);
  const droppedMagVel = new THREE.Vector3();
  const droppedMagSpin = new THREE.Vector3();
  let droppedMagLife = 0;
  let jumpWindupT = 0;
  let shieldShockT = 0;
  let shieldShockSide = 0;
  let shieldShockFront = 1;
  let lowHealthBlend = 0;
  let blindStaggerPhase = Math.random() * Math.PI * 2;
  let prevStanceL = false;
  let prevStanceR = false;
  let prevReloading = false;
  let reloadOutSent = false;
  let reloadInSent = false;
  let reloadRackSent = false;
  let pumpSoundSent = false;
  let boltSoundSent = false;

  // Reusable math temporaries
  const shoulderR = new THREE.Vector3(0.285, 0.455, 0.015);
  const shoulderL = new THREE.Vector3(-0.285, 0.455, 0.015);
  const poleR = new THREE.Vector3(0.75, -0.55, 0.35);
  const poleL = new THREE.Vector3(-0.75, -0.55, 0.35);
  const poleThrowL = new THREE.Vector3(-0.85, 0.25, 0.3);
  const handRTarget = new THREE.Vector3();
  const handLTarget = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpBend = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();
  const tmpGunPos = new THREE.Vector3();

  // State machine variables
  const idleSeed = Math.random() * Math.PI * 2;
  let elapsed = 0;
  let aimBlend = 0.5;
  let airBlend = 0;
  let blindBlend = 0;
  let aimPitchSmooth = 0;
  let aimYawSmooth = 0;
  let moveForward = 0;
  let moveStrafe = 0;
  let prevAirborne = false;
  let takeoffT = 0;
  let recoilPos = 0;
  let recoilVel = 0;
  let recoilYawPos = 0;
  let recoilYawVel = 0;
  let flashTime = 0;
  let flinchT = 0;
  let flinchHead = false;
  let flinchDuration = 0.2;
  let flinchSide = 0;
  let flinchFront = 1;
  let throwT = 0;
  let landT = 0;
  let landStrength = 0.5;
  let turnBlend = 0;
  let turnDir = 0;
  let turnStepPhase = 0;
  let deathSide = 0;
  let deathFront = 0;
  const smooth01 = smoothStep01;

  const updateHandsIK = (reloading: boolean, reloadProgress: number) => {
    // Transform right & left grip points from gun-local into torso-local
    weaponPivot.updateMatrix();
    gun.updateMatrix();
    handRTarget.set(...hold.rightGripLocal).applyMatrix4(gun.matrix).applyMatrix4(weaponPivot.matrix);

    if (throwT > 0) {
      // Overhead toss arc with left hand
      const p = 1 - throwT / 0.44;
      if (p < 0.45) {
        const w = p / 0.45;
        handLTarget.set(-0.34 - 0.08 * w, 0.48 + 0.28 * w, 0.12 + 0.16 * w);
      } else {
        const f = (p - 0.45) / 0.55;
        handLTarget.set(-0.36 + 0.22 * f, 0.76 - 0.34 * f, 0.28 - 0.72 * f);
      }
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleThrowL, tmpVec, tmpDir, tmpBend, tmpElbow);
    } else if (skillT > 0 && skillKind) {
      const p = Math.max(0, Math.min(1, 1 - skillT / Math.max(0.1, skillDuration)));
      const arc = Math.sin(p * Math.PI);
      if (skillKind === 'adrenaline') {
        handLTarget.set(-0.16 - 0.06 * Math.sin(p * Math.PI * 2), 0.5 - 0.18 * arc, -0.16 + 0.08 * arc);
      } else if (skillKind === 'mark') {
        handLTarget.set(-0.2 + 0.1 * arc, 0.62 + 0.06 * arc, -0.1 - 0.28 * arc);
      } else {
        handLTarget.set(-0.3 + 0.2 * arc, 0.36 - 0.24 * arc, -0.02 - 0.24 * arc);
      }
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleThrowL, tmpVec, tmpDir, tmpBend, tmpElbow);
    } else if (reloading) {
      // Left hand drops to hip/belt pouch, grabs fresh mag, slaps into receiver
      const rp = Math.max(0, Math.min(1, reloadProgress));
      tmpGunPos.set(...hold.leftGripLocal).applyMatrix4(gun.matrix).applyMatrix4(weaponPivot.matrix);
      const pouchPos = tmpVec.set(-0.22, 0.08, -0.18);
      const magPos = tmpDir.set(0.08, 0.22, -0.34);
      if (rp < 0.18) {
        handLTarget.lerpVectors(tmpGunPos, magPos, rp / 0.18);
      } else if (rp < 0.42) {
        handLTarget.lerpVectors(magPos, pouchPos, (rp - 0.18) / 0.24);
      } else if (rp < 0.62) {
        handLTarget.copy(pouchPos);
        handLTarget.y += Math.sin(((rp - 0.42) / 0.2) * Math.PI) * 0.025;
      } else if (rp < 0.84) {
        handLTarget.lerpVectors(pouchPos, magPos, (rp - 0.62) / 0.22);
      } else {
        handLTarget.lerpVectors(magPos, tmpGunPos, (rp - 0.84) / 0.16);
      }
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleL, tmpVec, tmpDir, tmpBend, tmpElbow);
    } else if (blindBlend > 0.05) {
      // Blinded bots raise their free arm to shield their eyes.
      handLTarget.set(...hold.leftGripLocal).applyMatrix4(gun.matrix).applyMatrix4(weaponPivot.matrix);
      handLTarget.lerp(tmpGunPos.set(-0.16, 0.63, -0.1), Math.min(0.55, blindBlend * 0.55));
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleL, tmpVec, tmpDir, tmpBend, tmpElbow);
    } else {
      handLTarget.set(...hold.leftGripLocal).applyMatrix4(gun.matrix).applyMatrix4(weaponPivot.matrix);
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleL, tmpVec, tmpDir, tmpBend, tmpElbow);
    }

    solveTwoBoneArm(armRight, shoulderR, handRTarget, poleR, tmpVec, tmpDir, tmpBend, tmpElbow);
  };

  // ---- Orbiting cartoon dizzy stars when flashbang-blinded ----
  const stun = createStunStars();
  head.add(stun.group);

  // ---- Spawn-protection body flash (swaps mesh materials without cloning shared ones) ----
  const shieldExclude = new Set<THREE.Object3D>();
  gun.traverse((obj) => shieldExclude.add(obj));
  stun.group.traverse((obj) => shieldExclude.add(obj));
  const shieldMeshes: THREE.Mesh[] = [];
  const shieldOriginals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  body.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || shieldExclude.has(mesh)) return;
    shieldMeshes.push(mesh);
    shieldOriginals.set(mesh, mesh.material);
  });
  let shieldFlashT = 0;
  let shieldFlashOn = false;
  const setShieldFlash = (on: boolean) => {
    if (shieldFlashOn === on) return;
    shieldFlashOn = on;
    for (const mesh of shieldMeshes) {
      if (on) {
        mesh.material = botShieldFlashMaterial;
      } else {
        const original = shieldOriginals.get(mesh);
        if (original) mesh.material = original;
      }
    }
  };

  // Initial pose
  updateHandsIK(false, 0);
  applyTierToObject(root);

  const ejectShell = () => {
    const slot =
      shellPool.find((s) => !s.active) ?? shellPool[shellCursor++ % shellPool.length];
    if (!slot) return;
    slot.active = true;
    slot.life = 0.85;
    slot.mesh.visible = true;
    slot.mesh.position.set(
      0.16 + Math.random() * 0.08,
      1.18 + Math.random() * 0.08,
      -0.25 - Math.random() * 0.1,
    );
    slot.mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
    slot.vel.set(1.1 + Math.random() * 0.6, 1.3 + Math.random() * 0.6, 0.15 + Math.random() * 0.4);
    slot.spin.set(
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 14,
    );
  };

  const rig: BotRig = {
    root,
    body,
    weaponId,
    team,
    walkPhase: Math.random() * Math.PI * 2,
    walkBlend: 0,
    dead: false,
    deathT: 0,
    deathSign: 1,
    falling: false,
    legL,
    legR,
    footL,
    footR,
    armL: armLeft.meshes,
    armR: armRight.meshes,
    gun,
    onEvent: undefined,

    triggerFire() {
      const kick =
        weaponId === 'sniper'
          ? 9.6
          : weaponId === 'shotgun'
            ? 10
            : weaponId === 'pistol'
              ? 7.2
              : weaponId === 'lmg'
                ? 5.8
                : 4.8;
      const scaledKick = kick * personality.recoil;
      recoilVel += scaledKick;
      recoilYawVel += (Math.random() - 0.5) * kick * 1.4;
      if (weaponId === 'shotgun') pumpT = 0.5;
      else if (weaponId === 'sniper') boltCycleT = 0.55;
      pumpSoundSent = false;
      boltSoundSent = false;
      if (weaponId !== 'lmg' || Math.random() < 0.5) ejectShell();
      flashTime = weaponId === 'sniper' ? 0.08 : 0.05;
      muzzleFlash.visible = true;
      muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
    },

    triggerThrow() {
      throwT = 0.44;
    },

    triggerFlinch(headshot = false, side = 0, front = 1, strength = 1) {
      flinchHead = headshot;
      flinchDuration = (headshot ? 0.3 : 0.22) * (0.85 + 0.25 * Math.min(1.6, strength));
      flinchT = flinchDuration;
      flinchSide = Math.max(-1, Math.min(1, side));
      flinchFront = Math.max(-1, Math.min(1, front));
      flinchStrength = Math.max(0.4, Math.min(1.8, strength));
    },

    triggerSkill(skillId: SkillId) {
      skillKind = skillId;
      skillDuration = skillId === 'mark' ? 0.7 : skillId === 'ammoCache' ? 0.85 : 0.65;
      skillT = skillDuration;
    },

    triggerJumpWindup() {
      jumpWindupT = 0.13;
    },

    triggerShieldHit(side = 0, front = 1) {
      shieldFlashT = 0.18;
      setShieldFlash(true);
      shieldShockT = 0.28;
      shieldShockSide = Math.max(-1, Math.min(1, side));
      shieldShockFront = Math.max(-1, Math.min(1, front));
      flinchHead = false;
      flinchDuration = 0.24;
      flinchT = flinchDuration;
      flinchSide = shieldShockSide;
      flinchFront = shieldShockFront;
      flinchStrength = 0.85;
    },

    triggerLand(strength = 0.5) {
      landT = 0.26;
      landStrength = Math.max(0.15, Math.min(1, strength));
    },

    triggerShieldFlash() {
      shieldFlashT = 0.14;
      setShieldFlash(true);
    },

    update(dt: number, inputOrSpeed: number | BotAnimInput) {
      if (rig.dead) return;
      elapsed += dt;

      const inp: BotAnimInput = typeof inputOrSpeed === 'number' ? { speedRatio: inputOrSpeed } : inputOrSpeed;
      const speedRatio = Math.max(0, Math.min(1.2, inp.speedRatio));
      const minMoveSpeed = 4.25;
      const speedMs = inp.speed ?? speedRatio * minMoveSpeed;
      const strafeTarget = Math.max(-1, Math.min(1, inp.strafeRatio ?? 0));
      const forwardTarget = Math.max(
        -1.15,
        Math.min(1.15, inp.forwardRatio ?? (Math.abs(strafeTarget) > 0.02 ? 0 : speedRatio)),
      );
      const airborne = !!inp.airborne;
      const velY = inp.velY ?? 0;
      const aiming = inp.aiming ?? false;
      const aimPitchTarget = Math.max(-0.55, Math.min(0.55, inp.aimPitch ?? 0));
      const aimYawTarget = Math.max(-0.7, Math.min(0.7, inp.aimYaw ?? 0));
      const reloading = !!inp.reloading;
      const reloadProgress = inp.reloadProgress ?? 0;
      const blinded = !!inp.blinded;
      const turnRateTarget = Math.max(-8, Math.min(8, inp.turnRate ?? 0));
      const healthRatio = Math.max(0, Math.min(1, inp.healthRatio ?? 1));
      const groundL = Math.max(-0.45, Math.min(0.45, inp.groundLeft ?? 0));
      const groundR = Math.max(-0.45, Math.min(0.45, inp.groundRight ?? 0));
      const groundF = Math.max(-0.45, Math.min(0.45, inp.groundFront ?? 0));
      const groundB = Math.max(-0.45, Math.min(0.45, inp.groundBack ?? 0));
      const stance = computeBotStance(weaponId, inp.classId);

      // Decay one-shot overlays
      if (flashTime > 0) {
        flashTime -= dt;
        if (flashTime <= 0) muzzleFlash.visible = false;
      }
      if (flinchT > 0) flinchT = Math.max(0, flinchT - dt);
      if (throwT > 0) throwT = Math.max(0, throwT - dt);
      if (landT > 0) landT = Math.max(0, landT - dt);
      if (takeoffT > 0) takeoffT = Math.max(0, takeoffT - dt);
      if (jumpWindupT > 0) jumpWindupT = Math.max(0, jumpWindupT - dt);
      if (shieldShockT > 0) shieldShockT = Math.max(0, shieldShockT - dt);
      if (pumpT > 0) pumpT = Math.max(0, pumpT - dt);
      if (boltCycleT > 0) boltCycleT = Math.max(0, boltCycleT - dt);
      if (droppedMag.visible) {
        droppedMagLife -= dt;
        droppedMagVel.y -= 9.8 * dt;
        droppedMag.position.addScaledVector(droppedMagVel, dt);
        droppedMag.rotation.x += droppedMagSpin.x * dt;
        droppedMag.rotation.y += droppedMagSpin.y * dt;
        droppedMag.rotation.z += droppedMagSpin.z * dt;
        if (droppedMagLife <= 0 || droppedMag.position.y < 0.04) {
          droppedMag.visible = false;
        }
      }
      if (skillT > 0) {
        skillT = Math.max(0, skillT - dt);
        if (skillT <= 0) skillKind = null;
      }
      for (const shell of shellPool) {
        if (!shell.active) continue;
        shell.life -= dt;
        shell.vel.y -= 9.8 * dt;
        shell.mesh.position.addScaledVector(shell.vel, dt);
        shell.mesh.rotation.x += shell.spin.x * dt;
        shell.mesh.rotation.y += shell.spin.y * dt;
        shell.mesh.rotation.z += shell.spin.z * dt;
        if (shell.life <= 0 || shell.mesh.position.y < 0.02) {
          shell.active = false;
          shell.mesh.visible = false;
        }
      }
      if (shieldFlashT > 0) {
        shieldFlashT -= dt;
        if (shieldFlashT <= 0) {
          shieldFlashT = 0;
          setShieldFlash(false);
        }
      }

      // Detect airborne transitions for take-off push and landing cushion.
      if (airborne && !prevAirborne) {
        takeoffT = 0.22;
        jumpWindupT = 0;
      } else if (!airborne && prevAirborne && landT <= 0) {
        landT = 0.2;
        landStrength = Math.max(landStrength, 0.4);
      }
      prevAirborne = airborne;

      // Low-health guard / heavy breathing, shield shock, blind stagger phase.
      const lowHealthTarget = healthRatio < 0.4 ? Math.min(1, (0.4 - healthRatio) / 0.4) : 0;
      lowHealthBlend += (lowHealthTarget - lowHealthBlend) * (1 - Math.exp(-5 * dt));
      blindStaggerPhase += dt * (3.4 + 2.2 * blindBlend);

      // Mechanical animation events (reload stages, pump/bolt cycles).
      if (reloading && !prevReloading) {
        reloadOutSent = false;
        reloadInSent = false;
        reloadRackSent = false;
      }
      if (reloading) {
        const rpEvent = Math.max(0, Math.min(1, reloadProgress));
        if (!reloadOutSent && rpEvent >= 0.16) {
          reloadOutSent = true;
          rig.onEvent?.('reloadOut');
          if (weaponId !== 'shotgun') {
            droppedMag.visible = true;
            droppedMagLife = 0.8;
            droppedMag.position.set(0.17, 1.05, -0.32);
            droppedMag.rotation.set(0, 0, 0);
            droppedMagVel.set(0.45 + Math.random() * 0.25, 0.25, -0.15 - Math.random() * 0.15);
            droppedMagSpin.set(2.2, 1.4, (Math.random() - 0.5) * 3);
          }
        }
        if (!reloadInSent && rpEvent >= 0.62) {
          reloadInSent = true;
          rig.onEvent?.('reloadIn');
        }
        if (!reloadRackSent && rpEvent >= 0.8) {
          reloadRackSent = true;
          rig.onEvent?.('reloadRack');
        }
      }
      prevReloading = reloading;
      if (pumpT > 0 && !pumpSoundSent && 1 - pumpT / 0.5 >= 0.3) {
        pumpSoundSent = true;
        rig.onEvent?.('pump');
      }
      if (boltCycleT > 0 && !boltSoundSent && 1 - boltCycleT / 0.55 >= 0.3) {
        boltSoundSent = true;
        rig.onEvent?.('bolt');
      }

      // Smooth movement vector and layered aim.
      const moveDamp = 1 - Math.exp(-13 * dt);
      const prevMoveForward = moveForward;
      const prevMoveStrafe = moveStrafe;
      moveForward += (forwardTarget - moveForward) * moveDamp;
      moveStrafe += (strafeTarget - moveStrafe) * moveDamp;
      const accelForward = dt > 1e-4 ? (moveForward - prevMoveForward) / dt : 0;
      const accelStrafe = dt > 1e-4 ? (moveStrafe - prevMoveStrafe) / dt : 0;

      rig.walkBlend +=
        (Math.min(1.2, speedMs / minMoveSpeed) - rig.walkBlend) * (1 - Math.exp(-10 * dt));
      aimBlend += ((aiming && !reloading ? 1 : 0) - aimBlend) * (1 - Math.exp(-9 * dt));
      airBlend += ((airborne ? 1 : 0) - airBlend) * (1 - Math.exp(-14 * dt));
      aimPitchSmooth += (aimPitchTarget - aimPitchSmooth) * (1 - Math.exp(-14 * dt));
      aimYawSmooth += (aimYawTarget - aimYawSmooth) * (1 - Math.exp(-12 * dt));
      blindBlend += ((blinded ? 1 : 0) - blindBlend) * (1 - Math.exp(-7 * dt));

      // Weapon recoil springs (kick + yaw jitter).
      const recoilK = weaponId === 'sniper' ? 95 : 135;
      const recoilC = weaponId === 'sniper' ? 15 : 19;
      recoilVel += (-recoilK * recoilPos - recoilC * recoilVel) * dt;
      recoilPos += recoilVel * dt;
      const recoilYawK = recoilK * 0.8;
      recoilYawVel += (-recoilYawK * recoilYawPos - recoilC * recoilYawVel) * dt;
      recoilYawPos += recoilYawVel * dt;
      recoilPos = Math.max(-0.15, Math.min(0.9, recoilPos));
      recoilYawPos = Math.max(-0.45, Math.min(0.45, recoilYawPos));

      // ---- 1. Lower-body locomotion: speed-matched stride + foot-lock IK ----
      const absForward = Math.abs(moveForward);
      const absStrafe = Math.abs(moveStrafe);
      const lateralWeight = absForward + absStrafe > 0.05 ? absStrafe / (absForward + absStrafe) : 0;
      const forwardWeight = 1 - lateralWeight;
      const groundSpeedNorm = Math.max(0, Math.min(1.2, speedMs / minMoveSpeed));
      const phaseDir =
        absForward >= absStrafe ? (moveForward >= 0 ? 1 : -1) : moveStrafe >= 0 ? 1 : -1;
      const strideCycleMeters = 1.25 * stance.strideScale;
      if (!airborne && groundSpeedNorm > 0.05) {
        const strideRate = ((2 * Math.PI * speedMs) / strideCycleMeters) * personality.tempo;
        rig.walkPhase = (rig.walkPhase + dt * strideRate * phaseDir) % (Math.PI * 2);
        if (rig.walkPhase < 0) rig.walkPhase += Math.PI * 2;
      }

      const phase = rig.walkPhase;
      const strideBlend = Math.max(0, Math.min(1.2, rig.walkBlend));
      const backward = moveForward < -0.08;
      const windupAmt =
        jumpWindupT > 0
          ? Math.sin(Math.min(1, (1 - jumpWindupT / 0.13) * 1.35) * (Math.PI / 2))
          : 0;
      const cycleTravel = 0.58 * strideCycleMeters * personality.stride;
      const strideAmount = Math.min(1, Math.max(0, Math.hypot(moveForward, moveStrafe)));
      const poseL = footGaitPose(phase, 0.58, cycleTravel, 0.15);
      const poseR = footGaitPose(phase + Math.PI, 0.58, cycleTravel, 0.15);

      // Turn steps: alternate foot lifts while the body pivots.
      const turnTarget = airborne
        ? 0
        : Math.max(0, Math.min(1, (Math.abs(turnRateTarget) - 0.55) / 2.6));
      turnBlend += (turnTarget - turnBlend) * (1 - Math.exp(-9 * dt));
      turnDir = turnRateTarget >= 0 ? 1 : -1;
      if (turnBlend > 0.02) {
        turnStepPhase = (turnStepPhase + dt * (5.5 + 5.5 * turnBlend)) % (Math.PI * 2);
      }
      const turnLiftL = Math.max(0, Math.sin(turnStepPhase)) * turnBlend;
      const turnLiftR = Math.max(0, -Math.sin(turnStepPhase)) * turnBlend;

      // Idle weight shift and support-foot transfer keep the stance alive.
      const idleWeight =
        (1 - Math.min(1, strideBlend)) *
        (1 - airBlend) *
        Math.sin(elapsed * 0.7 + idleSeed) *
        personality.sway *
        stance.sway *
        (1 + 0.45 * lowHealthBlend);
      const supportShift =
        -Math.sin(phase) * 0.018 * strideBlend * forwardWeight * (backward ? -1 : 1);
      body.position.x =
        supportShift +
        idleWeight * 0.014 +
        moveStrafe * 0.012 * strideBlend +
        Math.sin(blindStaggerPhase) * 0.026 * blindBlend;
      body.position.z = 0;
      const takeoffAmt = takeoffT > 0 ? Math.sin((takeoffT / 0.22) * Math.PI) : 0;
      const landSquash =
        landT > 0 ? Math.sin((landT / 0.26) * Math.PI) * (0.55 + 0.45 * landStrength) : 0;
      const throwPhase = throwT > 0 ? 1 - throwT / 0.44 : 0;
      const throwArc = throwT > 0 ? Math.sin(throwPhase * Math.PI) : 0;
      const skillProgress =
        skillT > 0 ? Math.max(0, Math.min(1, 1 - skillT / Math.max(0.1, skillDuration))) : 0;
      const skillArc = skillT > 0 ? Math.sin(skillProgress * Math.PI) : 0;
      const skillCrouch =
        skillKind === 'ammoCache' ? 0.05 * skillArc : skillKind === 'adrenaline' ? 0.025 * skillArc : 0;
      // A slight crouch while moving gives the legs room to stride while feet stay locked.
      const strideCrouch =
        (0.098 + 0.014 * Math.cos(phase * 2)) * Math.min(1, strideBlend) +
        stance.crouch * Math.min(1, strideBlend) +
        lowHealthBlend * 0.028 +
        windupAmt * 0.115;
      body.position.y =
        -strideCrouch +
        idleWeight * 0.004 -
        landSquash * 0.12 +
        takeoffAmt * 0.02 -
        throwArc * 0.022 -
        skillCrouch;

      // 3D foot targets: lateral foot placement + slope/ground offsets from per-foot sampling.
      const slopePitch = Math.max(-0.45, Math.min(0.45, Math.atan2(groundF - groundB, 0.6)));
      const slopeRoll = Math.max(-0.35, Math.min(0.35, Math.atan2(groundR - groundL, 0.36)));
      const zFootL = poseL.z * forwardWeight * strideAmount;
      const zFootR = poseR.z * forwardWeight * strideAmount;
      const blindLiftL = Math.max(0, Math.sin(blindStaggerPhase)) * 0.065 * blindBlend;
      const blindLiftR = Math.max(0, -Math.sin(blindStaggerPhase)) * 0.065 * blindBlend;
      const liftL = poseL.lift * strideAmount + turnLiftL * 0.11 + blindLiftL;
      const liftR = poseR.lift * strideAmount + turnLiftR * 0.11 + blindLiftR;
      const groundTargetL = groundL - body.position.y + liftL;
      const groundTargetR = groundR - body.position.y + liftR;
      const outward =
        stance.stanceWidth * (0.35 + 0.65 * Math.min(1, strideBlend)) * (1 + 0.5 * lowHealthBlend);
      const lateralFootL = -poseL.z * lateralWeight * strideAmount;
      const lateralFootR = -poseR.z * lateralWeight * strideAmount;
      const dxL = -outward + lateralFootL;
      const dxR = outward + lateralFootR;
      const dropL = Math.max(0.22, HIP_Y - groundTargetL);
      const dropR = Math.max(0.22, HIP_Y - groundTargetR);
      const legZL = Math.max(
        -0.55,
        Math.min(0.55, Math.atan2(dxL, dropL) + turnLiftL * 0.03 * turnDir),
      );
      const legZR = Math.max(
        -0.55,
        Math.min(0.55, Math.atan2(dxR, dropR) + turnLiftR * 0.03 * turnDir),
      );
      const cosZL = Math.max(0.55, Math.cos(legZL));
      const cosZR = Math.max(0.55, Math.cos(legZR));
      const ikL = solveLegIK(
        HIP_Y,
        HIP_Y + (groundTargetL - HIP_Y) / cosZL,
        zFootL / cosZL,
        BOT_THIGH_LEN,
        BOT_SHIN_FOOT_LEN,
      );
      const ikR = solveLegIK(
        HIP_Y,
        HIP_Y + (groundTargetR - HIP_Y) / cosZR,
        zFootR / cosZR,
        BOT_THIGH_LEN,
        BOT_SHIN_FOOT_LEN,
      );

      // Airborne tuck, take-off extension and landing cushion.
      const apexTuck = Math.max(0, Math.min(1, (velY + 2.5) / 6.5));
      const aLegLx = 0.58 * apexTuck + 0.14;
      const aLegRx = -0.32 * apexTuck - 0.08;
      const aKneeL = -0.95 * apexTuck - 0.25;
      const aKneeR = -0.65 * apexTuck - 0.18;
      const airTuckBlend = airBlend * (1 - takeoffAmt * 0.55);
      legL.rotation.x = ikL.hip * (1 - airBlend) + aLegLx * airTuckBlend;
      legR.rotation.x = ikR.hip * (1 - airBlend) + aLegRx * airTuckBlend;
      legL.rotation.z = legZL * (1 - airBlend * 0.5);
      legR.rotation.z = legZR * (1 - airBlend * 0.5);
      shinL.rotation.x = ikL.knee * (1 - airBlend) + aKneeL * airTuckBlend;
      shinR.rotation.x = ikR.knee * (1 - airBlend) + aKneeR * airTuckBlend;
      // Dedicated foot bones keep boot soles flat in stance and toe-off in swing.
      const groundedBlend = 1 - airBlend;
      const toeL = poseL.stance ? 0 : -0.28 * Math.min(1, liftL / 0.15);
      const toeR = poseR.stance ? 0 : -0.28 * Math.min(1, liftR / 0.15);
      footL.rotation.x =
        -(legL.rotation.x + shinL.rotation.x) * groundedBlend +
        toeL * groundedBlend +
        slopePitch * groundedBlend -
        0.15 * airBlend;
      footR.rotation.x =
        -(legR.rotation.x + shinR.rotation.x) * groundedBlend +
        toeR * groundedBlend +
        slopePitch * groundedBlend -
        0.15 * airBlend;
      footL.rotation.z = -legL.rotation.z * groundedBlend + slopeRoll * groundedBlend;
      footR.rotation.z = -legR.rotation.z * groundedBlend + slopeRoll * groundedBlend;
      // Footstep audio/cue events fire on actual stance contacts rather than distance.
      if (!airborne && groundedBlend > 0.6 && strideAmount > 0.12) {
        if (poseL.stance && !prevStanceL) rig.onEvent?.('footstep');
        if (poseR.stance && !prevStanceR) rig.onEvent?.('footstep');
      }
      prevStanceL = poseL.stance;
      prevStanceR = poseR.stance;

      // Directional hit flinch envelope.
      const flinchAmt =
        (flinchT > 0 ? Math.sin((1 - flinchT / flinchDuration) * Math.PI) : 0) * flinchStrength;
      const flinchPitch = flinchFront * flinchAmt * (flinchHead ? 0.34 : 0.18);
      const flinchRoll = -flinchSide * flinchAmt * (flinchHead ? 0.3 : 0.16);
      const flinchYaw = flinchSide * flinchAmt * 0.16;
      const shieldShock =
        shieldShockT > 0 ? Math.sin((1 - shieldShockT / 0.28) * Math.PI) : 0;
      const lowBreath =
        Math.sin(elapsed * (3.1 + lowHealthBlend * 2.2) + idleSeed) * lowHealthBlend;

      // ---- 2. Upper body: layered aim, lean, strafe roll, flinch, blind sway ----
      const throwTwist = throwArc * 0.36;
      const idleBreath =
        Math.sin(elapsed * 2.2 + idleSeed) *
        0.014 *
        personality.sway *
        stance.sway *
        (1 - Math.min(1, strideBlend));
      const blindSway =
        Math.sin(elapsed * 2.5 + idleSeed) * blindBlend * personality.sway * stance.sway;
      const blindPitch = blindBlend * 0.1;
      const skillLean =
        skillKind === 'ammoCache'
          ? 0.12 * skillArc
          : skillKind === 'adrenaline'
            ? 0.07 * skillArc
            : -0.05 * skillArc;
      const skillRoll =
        skillKind === 'mark'
          ? 0.1 * skillArc
          : skillKind === 'adrenaline'
            ? -0.08 * skillArc
            : 0;
      const aimPitchApplied = aimPitchSmooth * aimBlend;
      const aimYawApplied = aimYawSmooth * aimBlend;
      const backwardLean = backward ? 0.055 * Math.min(1, absForward) : 0;
      const forwardLean =
        -0.07 * Math.min(1, strideBlend) -
        0.04 * aimBlend -
        landSquash * 0.14 +
        flinchPitch +
        recoilPos * 0.055 +
        aimPitchApplied * 0.12 +
        takeoffAmt * 0.05 +
        blindPitch -
        accelForward * 0.008 +
        backwardLean +
        skillLean -
        throwArc * 0.12 +
        stance.lean * Math.min(1, strideBlend) +
        windupAmt * 0.11 +
        lowHealthBlend * 0.03 +
        lowBreath * 0.02 -
        shieldShockFront * 0.11 * shieldShock;
      const strafeRoll =
        -moveStrafe * 0.11 * Math.min(1, strideBlend) * (1 - airBlend) +
        Math.sin(phase) * 0.022 * strideBlend * forwardWeight * (1 - airBlend) -
        accelStrafe * 0.008 +
        flinchRoll +
        idleWeight * 0.055 +
        blindSway * 0.07 +
        landSquash * 0.04 +
        skillRoll +
        throwArc * 0.06 -
        shieldShockSide * 0.13 * shieldShock +
        Math.sin(blindStaggerPhase) * 0.09 * blindBlend +
        lowHealthBlend * 0.015;
      const torsoYaw =
        -0.11 * aimBlend +
        aimYawApplied * 0.38 +
        Math.sin(phase) * 0.05 * strideBlend * forwardWeight * (1 - aimBlend * 0.6) +
        throwTwist +
        flinchYaw +
        recoilYawPos * 0.04 -
        turnDir * turnBlend * 0.06 +
        (skillKind === 'mark' ? 0.12 * skillArc : 0) +
        shieldShockSide * 0.08 * shieldShock;

      torso.position.y = WAIST_Y + idleBreath * 0.45 - landSquash * 0.04;
      torso.rotation.set(forwardLean, torsoYaw, strafeRoll);

      // ---- 3. Head: aim lead, idle scan, flinch and blind wobble ----
      const scanYaw =
        (1 - aimBlend) *
        Math.sin(elapsed * 0.85 + idleSeed) *
        0.18 *
        stance.headLead *
        (1 + 0.35 * lowHealthBlend);
      head.rotation.set(
        aimPitchSmooth * 0.62 * aimBlend +
          flinchPitch * 0.55 -
          forwardLean * 0.45 +
          landSquash * 0.12 -
          blindPitch * 0.5 +
          lowBreath * 0.03 +
          shieldShockFront * 0.08 * shieldShock,
        -torsoYaw * 0.65 +
          scanYaw +
          aimYawSmooth * 0.4 * aimBlend * stance.headLead +
          flinchRoll * 0.3 +
          turnDir * turnBlend * 0.16 +
          shieldShockSide * 0.07 * shieldShock,
        -strafeRoll * 0.45 + flinchRoll * 0.5 + blindSway * 0.08 - shieldShockSide * 0.14 * shieldShock,
      );

      if (tail) {
        const flutter = 0.2 + 0.8 * Math.min(1, strideBlend) + 0.6 * airBlend;
        tail.rotation.x =
          -0.08 -
          0.22 * Math.min(1, strideBlend) +
          Math.sin(elapsed * 7.5 + idleSeed) * 0.14 * flutter;
        tail.rotation.z =
          Math.sin(elapsed * 5.2 + idleSeed + 0.7) * 0.1 * flutter - moveStrafe * 0.18;
      }

      // ---- 4. Weapon pivot: layered aim yaw/pitch + recoil springs ----
      const rx = hold.readyRot[0] * (1 - aimBlend);
      const ry = hold.readyRot[1] * (1 - aimBlend);
      const rz = hold.readyRot[2] * (1 - aimBlend);
      const reloadCant = reloading ? Math.sin(Math.min(1, reloadProgress) * Math.PI) : 0;

      weaponPivot.rotation.set(
        rx +
          aimPitchSmooth * aimBlend +
          recoilPos * 0.14 +
          reloadCant * 0.24 +
          flinchPitch * 0.35 -
          blindPitch * 1.2 +
          idleBreath * 0.5 -
          windupAmt * 0.1 -
          lowHealthBlend * 0.035 +
          Math.sin(elapsed * 22 + idleSeed) * 0.012 * lowHealthBlend,
        ry +
          aimYawSmooth * 0.32 * aimBlend +
          reloadCant * -0.25 +
          recoilYawPos * 0.14 +
          flinchRoll * 0.25 +
          shieldShockSide * 0.12 * shieldShock,
        rz +
          reloadCant * -0.58 +
          strafeRoll * 0.35 -
          flinchRoll * 0.45 +
          blindSway * 0.1 -
          shieldShockSide * 0.14 * shieldShock +
          Math.sin(elapsed * 19 + idleSeed * 1.7) * 0.01 * lowHealthBlend,
      );
      gun.position.set(
        hold.readyPos[0] +
          (hold.aimPos[0] - hold.readyPos[0]) * aimBlend +
          Math.sin(elapsed * 1.7 + idleSeed) * 0.0035 +
          Math.sin(elapsed * 23 + idleSeed) * 0.003 * lowHealthBlend,
        hold.readyPos[1] +
          (hold.aimPos[1] - hold.readyPos[1]) * aimBlend +
          Math.sin(phase * 2) * 0.01 * strideBlend +
          recoilPos * 0.015 -
          landSquash * 0.02 +
          idleBreath * 0.45 -
          windupAmt * 0.025 +
          Math.cos(elapsed * 27 + idleSeed) * 0.0025 * lowHealthBlend,
        hold.readyPos[2] +
          (hold.aimPos[2] - hold.readyPos[2]) * aimBlend +
          recoilPos * 0.075,
      );

      // ---- 4b. Weapon mechanical parts: slide / bolt / pump / reloading magazine ----
      const resetPart = (part: THREE.Object3D | undefined) => {
        if (!part) return;
        const rest = partRest.get(part);
        if (!rest) return;
        part.position.copy(rest.pos);
        part.quaternion.copy(rest.quat);
        part.visible = true;
      };
      for (const key of partKeys) resetPart(gunParts[key]);
      const rp = Math.max(0, Math.min(1, reloadProgress));
      handMag.visible =
        reloading &&
        weaponId !== 'shotgun' &&
        ((rp >= 0.14 && rp < 0.44) || (rp >= 0.6 && rp < 0.88));
      const reloadRack = reloading
        ? Math.sin(Math.max(0, Math.min(1, (rp - 0.78) / 0.2)) * Math.PI) * 0.15
        : 0;
      const pumpPhase = pumpT > 0 ? 1 - pumpT / 0.5 : -1;
      const pumpOffset =
        pumpPhase >= 0
          ? Math.sin(Math.max(0, Math.min(1, (pumpPhase - 0.06) / 0.78)) * Math.PI) * 0.17
          : 0;
      const boltPhase = boltCycleT > 0 ? 1 - boltCycleT / 0.55 : -1;
      const boltOffset =
        boltPhase >= 0
          ? Math.sin(Math.max(0, Math.min(1, (boltPhase - 0.06) / 0.78)) * Math.PI) * 0.18
          : 0;
      const mechBack = Math.max(0, recoilPos);
      if (gunParts.slide) gunParts.slide.position.z += mechBack * 0.16 + reloadRack * 0.9;
      if (gunParts.bolt) {
        if (weaponId === 'shotgun') {
          gunParts.bolt.position.z += pumpOffset + reloadRack * 0.8;
        } else if (weaponId === 'sniper') {
          const back = Math.max(boltOffset, reloadRack);
          gunParts.bolt.position.z += back + mechBack * 0.025;
          gunParts.bolt.rotateZ(back * 2.8);
        } else {
          gunParts.bolt.position.z += mechBack * 0.085 + reloadRack;
        }
      }
      if (gunParts.magazine && weaponId !== 'shotgun') {
        const rest = partRest.get(gunParts.magazine);
        if (reloading) {
          let magShift = 0;
          let magTilt = 0;
          let visible = true;
          if (rp >= 0.16 && rp < 0.42) {
            const u = (rp - 0.16) / 0.26;
            magShift = -0.38 * u;
            magTilt = -0.55 * u;
            if (u > 0.94) visible = false;
          } else if (rp >= 0.42 && rp < 0.62) {
            visible = false;
          } else if (rp >= 0.62 && rp < 0.86) {
            const u = (rp - 0.62) / 0.24;
            magShift = -0.34 * (1 - u);
            magTilt = -0.4 * (1 - u);
          }
          gunParts.magazine.visible = visible;
          if (rest) {
            gunParts.magazine.position.y = rest.pos.y + magShift;
            gunParts.magazine.position.z = rest.pos.z + Math.abs(magShift) * 0.12;
            gunParts.magazine.rotateX(magTilt);
          }
        }
      }
      if (gunParts.loadingShell && reloading && rp > 0.2 && rp < 0.7) {
        const u = Math.max(0, Math.min(1, (rp - 0.2) / 0.5));
        gunParts.loadingShell.position.z -= 0.04 * Math.sin(u * Math.PI * 2);
      }
      if (skillT > 0) {
        const kind = skillKind;
        if (kind === 'adrenaline') weaponPivot.rotation.z += -0.14 * skillArc;
        else if (kind === 'mark') weaponPivot.rotation.x += -0.08 * skillArc;
        else weaponPivot.rotation.x += 0.14 * skillArc;
      }
      if (throwArc > 0) weaponPivot.rotation.x += -0.22 * throwArc;

      // ---- 5. Analytical 2-Bone Arm IK ----
      updateHandsIK(reloading, reloadProgress);

      // ---- 6. Flashbang Dizzy Stars ----
      stun.group.visible = blinded;
      if (blinded) {
        stun.group.rotation.y += dt * 4.4;
        stun.group.rotation.z = Math.sin(elapsed * 5.2 + idleSeed) * 0.14;
        for (let i = 0; i < stun.stars.length; i++) {
          const s = stun.stars[i];
          s.position.y = Math.sin(elapsed * 7.5 + i * 2.1) * 0.032;
          s.rotation.y = -stun.group.rotation.y + elapsed * 3.0;
        }
      }
    },

    startDeath(sign = 1, side = 0, front = 0) {
      if (rig.dead) return;
      rig.dead = true;
      rig.deathT = 0;
      rig.falling = true;
      rig.deathSign = sign >= 0 ? 1 : -1;
      deathSide = Math.max(-1, Math.min(1, side));
      deathFront = Math.max(-1, Math.min(1, front));
      muzzleFlash.visible = false;
      stun.group.visible = false;
      flashTime = 0;
      shieldFlashT = 0;
      recoilPos = 0;
      recoilVel = 0;
      recoilYawPos = 0;
      recoilYawVel = 0;
      flinchT = 0;
      throwT = 0;
      landT = 0;
      takeoffT = 0;
      blindBlend = 0;
      pumpT = 0;
      boltCycleT = 0;
      skillT = 0;
      skillKind = null;
      jumpWindupT = 0;
      shieldShockT = 0;
      lowHealthBlend = 0;
      handMag.visible = false;
      droppedMag.visible = false;
      prevReloading = false;
      for (const shell of shellPool) {
        shell.active = false;
        shell.mesh.visible = false;
      }
      for (const part of partRest.keys()) {
        const rest = partRest.get(part);
        if (!rest) continue;
        part.position.copy(rest.pos);
        part.quaternion.copy(rest.quat);
        part.visible = true;
      }
      // Weapon leaves the hands and falls independently of the collapsing body.
      root.updateMatrixWorld(true);
      const invRoot = root.matrixWorld.clone().invert();
      const dropLocal = new THREE.Matrix4().multiplyMatrices(invRoot, gun.matrixWorld);
      const dropScale = new THREE.Vector3();
      dropLocal.decompose(gunDropStart.pos, gunDropStart.quat, dropScale);
      gunDropStart.scale = dropScale.x;
      gunDropped = true;
      root.add(gun);
      gun.position.copy(gunDropStart.pos);
      gun.quaternion.copy(gunDropStart.quat);
      gun.scale.setScalar(gunDropStart.scale);
      weaponPivot.position.set(0, 0.36, -0.05);
      weaponPivot.rotation.set(0, 0, 0);
      setShieldFlash(false);
      legL.rotation.x = 0.08;
      legR.rotation.x = -0.08;
      shinL.rotation.x = -0.18;
      shinR.rotation.x = -0.12;
      footL.rotation.set(0, 0, 0);
      footR.rotation.set(0, 0, 0);
    },

    updateDeath(dt: number) {
      if (!rig.falling) return;
      rig.deathT = Math.min(1, rig.deathT + dt * 1.9);
      const raw = rig.deathT;
      const buckle = smooth01(raw / 0.34);
      const fall = smooth01((raw - 0.12) / 0.58);
      const settle = smooth01((raw - 0.68) / 0.32);
      const bounce =
        Math.sin(Math.min(1, Math.max(0, (raw - 0.62) / 0.38)) * Math.PI) * (1 - settle) * 0.05;
      const fallAngle = rig.deathSign * (Math.PI * 0.48) * fall;
      const sideRoll = deathSide * (Math.PI * 0.32) * fall;
      // 1) Knees buckle under the hit, torso folds.
      // 2) Body topples away from the shot with slight bounce.
      // 3) Limbs splay and weapon slips as the corpse settles.
      body.rotation.x = fallAngle;
      body.rotation.z =
        sideRoll + Math.sin(raw * Math.PI) * 0.08 * rig.deathSign + deathSide * 0.06 * fall;
      body.position.x = deathSide * 0.14 * fall;
      body.position.y = -0.2 * buckle * (1 - fall) + 0.16 * fall + bounce;
      body.position.z = deathFront * 0.08 * fall;
      torso.position.y = WAIST_Y - 0.025 * buckle;
      torso.rotation.set(
        -0.28 * buckle + 0.2 * fall + 0.06 * deathFront * fall,
        deathSide * 0.16 * fall,
        deathSide * 0.28 * fall + 0.08 * rig.deathSign * fall,
      );
      head.rotation.set(
        -0.2 * buckle + 0.2 * fall,
        -deathSide * 0.2 * fall,
        deathSide * 0.35 * fall,
      );
      legL.rotation.set(
        0.3 * buckle + 0.25 * fall * (1 + 0.3 * deathSide),
        -deathSide * 0.08 * fall,
        -0.08 * buckle - 0.12 * fall - deathSide * 0.08 * fall,
      );
      legR.rotation.set(
        -0.18 * buckle + 0.16 * fall * (1 - 0.3 * deathSide),
        -deathSide * 0.08 * fall,
        0.08 * buckle + 0.12 * fall - deathSide * 0.08 * fall,
      );
      shinL.rotation.x = -0.9 * buckle - 0.45 * fall;
      shinR.rotation.x = -0.7 * buckle - 0.35 * fall;
      footL.rotation.x = 0.22 * fall;
      footR.rotation.x = 0.18 * fall;

      const splay = smooth01((raw - 0.08) / 0.5);
      handLTarget.set(-0.33 - 0.2 * splay, 0.44 - 0.4 * splay, 0.05 + 0.16 * splay);
      handRTarget.set(0.33 + 0.2 * splay, 0.44 - 0.4 * splay, 0.05 + 0.12 * splay);
      solveTwoBoneArm(armLeft, shoulderL, handLTarget, poleL, tmpVec, tmpDir, tmpBend, tmpElbow);
      solveTwoBoneArm(armRight, shoulderR, handRTarget, poleR, tmpVec, tmpDir, tmpBend, tmpElbow);
      if (gunDropped) {
        const drop = smooth01((raw - 0.12) / 0.58);
        const groundY = 0.035;
        gun.position.set(
          gunDropStart.pos.x + deathSide * 0.42 * drop,
          Math.max(
            groundY,
            gunDropStart.pos.y - (gunDropStart.pos.y - groundY) * drop + bounce * 0.8,
          ),
          gunDropStart.pos.z + (deathFront || 0.35) * 0.3 * drop - 0.12 * drop,
        );
        gun.quaternion.copy(gunDropStart.quat);
        gun.rotateX(-1.22 * drop);
        gun.rotateZ(deathSide * 1.05 * drop + rig.deathSign * 0.85 * drop);
        gun.scale.setScalar(gunDropStart.scale);
        gun.visible = true;
      }
      if (raw >= 1) {
        rig.falling = false;
      }
    },

    reset() {
      rig.dead = false;
      rig.falling = false;
      rig.deathT = 0;
      rig.walkBlend = 0;
      aimBlend = 0.5;
      airBlend = 0;
      blindBlend = 0;
      aimPitchSmooth = 0;
      aimYawSmooth = 0;
      moveForward = 0;
      moveStrafe = 0;
      prevAirborne = false;
      takeoffT = 0;
      recoilPos = 0;
      recoilVel = 0;
      recoilYawPos = 0;
      recoilYawVel = 0;
      flashTime = 0;
      flinchT = 0;
      flinchDuration = 0.2;
      flinchSide = 0;
      flinchFront = 1;
      throwT = 0;
      landT = 0;
      landStrength = 0.5;
      turnBlend = 0;
      turnDir = 0;
      turnStepPhase = 0;
      deathSide = 0;
      deathFront = 0;
      pumpT = 0;
      boltCycleT = 0;
      skillT = 0;
      skillDuration = 0.65;
      skillKind = null;
      flinchStrength = 1;
      jumpWindupT = 0;
      shieldShockT = 0;
      shieldShockSide = 0;
      shieldShockFront = 1;
      lowHealthBlend = 0;
      prevStanceL = false;
      prevStanceR = false;
      prevReloading = false;
      reloadOutSent = false;
      reloadInSent = false;
      reloadRackSent = false;
      pumpSoundSent = false;
      boltSoundSent = false;
      handMag.visible = false;
      droppedMag.visible = false;
      for (const shell of shellPool) {
        shell.active = false;
        shell.mesh.visible = false;
      }
      for (const part of partRest.keys()) {
        const rest = partRest.get(part);
        if (!rest) continue;
        part.position.copy(rest.pos);
        part.quaternion.copy(rest.quat);
        part.visible = true;
      }
      if (gunDropped) {
        weaponPivot.add(gun);
        gunDropped = false;
      }
      shieldFlashT = 0;
      setShieldFlash(false);
      muzzleFlash.visible = false;
      stun.group.visible = false;
      body.rotation.set(0, 0, 0);
      body.position.set(0, 0, 0);
      torso.position.set(0, WAIST_Y, 0);
      torso.rotation.set(0, 0, 0);
      legL.rotation.set(0, 0, 0);
      legR.rotation.set(0, 0, 0);
      shinL.rotation.set(0, 0, 0);
      shinR.rotation.set(0, 0, 0);
      footL.rotation.set(0, 0, 0);
      footR.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      weaponPivot.position.set(0, 0.36, -0.05);
      weaponPivot.rotation.set(0, 0, 0);
      gun.position.set(...hold.aimPos);
      gun.rotation.set(0, 0, 0);
      gun.scale.setScalar(hold.scale);
      gun.visible = true;
      if (tail) tail.rotation.set(0, 0, 0);
      updateHandsIK(false, 0);
    },
  };

  return rig;
}
