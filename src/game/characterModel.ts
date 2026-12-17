import * as THREE from 'three';
import { addOutline, canvasTexture, toonMaterial } from './artKit';
import type { Team, WeaponId } from './types';
import { buildGunModel } from './weaponModels';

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
  armL: THREE.Mesh[];
  armR: THREE.Mesh[];
  gun: THREE.Group;
  update(dt: number, speedRatio: number): void;
  startDeath(sign?: number): void;
  updateDeath(dt: number): void;
  reset(): void;
}

// ---------------------------------------------------------------------------
// Chibi proportions: feet at y = 0, head centre ~1.60 (BOT_HEAD_CENTER_HEIGHT
// is 1.62) and total silhouette ~1.89-1.90. Hands/gun keep the original
// weaponHold coordinates so the gun still lines up with the bot hitboxes.
// ---------------------------------------------------------------------------
const HEAD_Y = 1.57;
const HIP_Y = 0.72;

// ---------------------------------------------------------------------------
// Shared materials (cached across rigs; Bot.dispose only frees geometries).
// A 3-step toon ramp is passed through artKit.toonMaterial for chunkier bands.
// ---------------------------------------------------------------------------
let charGradient: THREE.DataTexture | null = null;

function getCharGradient(): THREE.DataTexture {
  if (!charGradient) {
    const data = new Uint8Array([88, 168, 248]);
    const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    charGradient = tex;
  }
  return charGradient;
}

function charToon(
  color: THREE.ColorRepresentation,
  options: THREE.MeshToonMaterialParameters = {},
): THREE.MeshToonMaterial {
  return toonMaterial(color, { gradientMap: getCharGradient(), ...options });
}

let redFaceTexture: THREE.CanvasTexture | null = null;

/** Sharp desert-ranger face painted onto the head sphere UV (front is u = 0.75). */
function getRedFaceTexture(): THREE.CanvasTexture {
  if (redFaceTexture) return redFaceTexture;
  const tex = canvasTexture(
    512,
    256,
    (ctx) => {
      // Base skin + soft side/cheek shading; hair, headband and cowl cover the rest.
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

      // Thick, angry brows slanting down toward the nose.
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

      // Nose shadow + firm mouth.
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

      // Cheek scar + faint blush.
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
  suit: THREE.MeshToonMaterial;
  suitDark: THREE.MeshToonMaterial;
  armor: THREE.MeshToonMaterial;
  armorLight: THREE.MeshToonMaterial;
  blue: THREE.MeshToonMaterial;
  blueDark: THREE.MeshToonMaterial;
  boot: THREE.MeshToonMaterial;
  sole: THREE.MeshToonMaterial;
  glove: THREE.MeshToonMaterial;
}

interface RedMats {
  shirt: THREE.MeshToonMaterial;
  shirtShade: THREE.MeshToonMaterial;
  pants: THREE.MeshToonMaterial;
  pantsShade: THREE.MeshToonMaterial;
  rig: THREE.MeshToonMaterial;
  rigLight: THREE.MeshToonMaterial;
  rigDark: THREE.MeshToonMaterial;
  red: THREE.MeshToonMaterial;
  redDark: THREE.MeshToonMaterial;
  skin: THREE.MeshToonMaterial;
  hair: THREE.MeshToonMaterial;
  hairLight: THREE.MeshToonMaterial;
  poncho: THREE.MeshToonMaterial;
  boot: THREE.MeshToonMaterial;
  bootDark: THREE.MeshToonMaterial;
  sole: THREE.MeshToonMaterial;
  glove: THREE.MeshToonMaterial;
  gloveDark: THREE.MeshToonMaterial;
  knee: THREE.MeshToonMaterial;
}

interface CharMats {
  ink: THREE.MeshToonMaterial;
  metal: THREE.MeshToonMaterial;
  visor: THREE.MeshBasicMaterial;
  visorCore: THREE.MeshBasicMaterial;
  redFace: THREE.MeshToonMaterial;
  blue: BlueMats;
  red: RedMats;
}

let charMats: CharMats | null = null;

function getMats(): CharMats {
  if (charMats) return charMats;
  const blue: BlueMats = {
    suit: charToon('#2E333B'),
    suitDark: charToon('#22262D'),
    armor: charToon('#3A404A'),
    armorLight: charToon('#4C535F'),
    blue: charToon('#1E88FF'),
    blueDark: charToon('#1263C2'),
    boot: charToon('#20242A'),
    sole: charToon('#131619'),
    glove: charToon('#262B33'),
  };
  const red: RedMats = {
    shirt: charToon('#D9CCB6'),
    shirtShade: charToon('#C2B49C'),
    pants: charToon('#C6B79F'),
    pantsShade: charToon('#A79780'),
    rig: charToon('#3A404A'),
    rigLight: charToon('#4C535F'),
    rigDark: charToon('#2A2E36'),
    red: charToon('#C93B2B'),
    redDark: charToon('#9B2B1F'),
    skin: charToon('#E9BC8F'),
    hair: charToon('#1C1B20'),
    hairLight: charToon('#2E2D35'),
    poncho: charToon('#C0AE90', { side: THREE.DoubleSide }),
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
    visor: new THREE.MeshBasicMaterial({ color: '#49C6FF' }),
    visorCore: new THREE.MeshBasicMaterial({ color: '#D2F7FF' }),
    redFace: charToon('#ffffff', { map: getRedFaceTexture() }),
    blue,
    red,
  };
  return charMats;
}

// ---------------------------------------------------------------------------
// Small geometry helpers (per-rig geometries; shared cached materials).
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
  addPart(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);

const sphere = (parent: THREE.Object3D, mat: THREE.Material, r: number, x: number, y: number, z: number, o: PartOpts = {}, ws = 10, hs = 8) =>
  addPart(parent, new THREE.SphereGeometry(r, ws, hs), mat, x, y, z, o);

const cylinder = (parent: THREE.Object3D, mat: THREE.Material, rt: number, rb: number, h: number, x: number, y: number, z: number, o: PartOpts = {}, seg = 8, open = false) =>
  addPart(parent, new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat, x, y, z, o);

const cone = (parent: THREE.Object3D, mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, o: PartOpts = {}, seg = 5) =>
  addPart(parent, new THREE.ConeGeometry(r, h, seg), mat, x, y, z, o);

function limbBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  thickness: number,
  mat: THREE.Material,
  outline = 1.05,
): THREE.Mesh {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, len), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (outline > 1) addOutline(mesh, outline);
  return mesh;
}

function lerpV(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  return a.clone().lerp(b, t);
}

function weaponHold(weaponId: WeaponId): {
  pos: [number, number, number];
  scale: number;
  rightHand: [number, number, number];
  leftHand: [number, number, number];
} {
  if (weaponId === 'pistol') {
    return {
      pos: [0.23, 1.04, -0.27],
      scale: 0.9,
      rightHand: [0.23, 0.99, -0.25],
      leftHand: [0.15, 0.99, -0.31],
    };
  }
  if (weaponId === 'smg') {
    return {
      pos: [0.24, 1.035, -0.29],
      scale: 0.7,
      rightHand: [0.24, 0.98, -0.28],
      leftHand: [0.14, 1.0, -0.55],
    };
  }
  return {
    pos: [0.24, 1.035, -0.27],
    scale: 0.75,
    rightHand: [0.24, 0.98, -0.27],
    leftHand: [0.15, 0.98, -0.6],
  };
}

// ---------------------------------------------------------------------------
// Blue team — full-coverage spec-ops: charcoal suit/armor, blue harness,
// full helmet + antenna/headset, covered face mask and glowing blue visor.
// ---------------------------------------------------------------------------
function makeBlueLeg(side: number, m: BlueMats): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(side * 0.17, HIP_Y, 0);

  // Thigh + blue thigh strap.
  box(leg, m.suit, 0.225, 0.30, 0.26, 0, -0.16, 0, { outline: 1.05 });
  box(leg, m.blue, 0.24, 0.055, 0.275, 0, -0.09, 0, { outline: 1.07 });

  // Thigh holster / rig on the right leg (character right = +X).
  if (side > 0) {
    box(leg, m.armor, 0.085, 0.20, 0.13, 0.145, -0.16, 0.0, { outline: 1.06 });
    box(leg, m.blue, 0.035, 0.17, 0.085, 0.19, -0.16, 0.0);
  }

  // Armored knee pad with blue plate.
  box(leg, m.armor, 0.20, 0.17, 0.11, 0, -0.33, -0.115, { outline: 1.06 });
  box(leg, m.blue, 0.11, 0.085, 0.04, 0, -0.33, -0.177);

  // Shin + blue ankle band + tactical boot.
  box(leg, m.suit, 0.205, 0.27, 0.23, 0, -0.45, 0.01, { outline: 1.05 });
  box(leg, m.blue, 0.235, 0.04, 0.27, 0, -0.50, 0.0);
  box(leg, m.boot, 0.225, 0.20, 0.30, 0, -0.60, -0.02, { outline: 1.05 });
  box(leg, m.armor, 0.23, 0.115, 0.16, 0, -0.635, -0.19, { outline: 1.05 });
  box(leg, m.sole, 0.24, 0.04, 0.36, 0, -0.70, -0.03);
  return leg;
}

function makeRedLeg(side: number, m: RedMats): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(side * 0.17, HIP_Y, 0);

  // Cargo trouser thigh.
  box(leg, m.pants, 0.225, 0.30, 0.26, 0, -0.16, 0, { outline: 1.05 });
  if (side < 0) {
    // Cargo pocket on the left thigh.
    box(leg, m.pantsShade, 0.075, 0.15, 0.15, -0.135, -0.17, 0.02, { outline: 1.06 });
  } else {
    // Red thigh strap + small red utility pouch on the right thigh.
    box(leg, m.red, 0.24, 0.055, 0.275, 0, -0.10, 0.0, { outline: 1.07 });
    box(leg, m.redDark, 0.08, 0.16, 0.12, 0.145, -0.17, 0.02, { outline: 1.06 });
  }

  // Knee pad with red centre + red strap.
  box(leg, m.knee, 0.20, 0.17, 0.11, 0, -0.33, -0.115, { outline: 1.06 });
  box(leg, m.red, 0.085, 0.06, 0.04, 0, -0.33, -0.177);
  box(leg, m.redDark, 0.23, 0.035, 0.26, 0, -0.245, 0);

  // Trouser shin tucked into a light-brown boot.
  box(leg, m.pants, 0.205, 0.27, 0.23, 0, -0.45, 0.01, { outline: 1.05 });
  box(leg, m.redDark, 0.232, 0.04, 0.265, 0, -0.49, 0.0);
  box(leg, m.boot, 0.225, 0.20, 0.30, 0, -0.60, -0.02, { outline: 1.05 });
  box(leg, m.bootDark, 0.23, 0.12, 0.16, 0, -0.635, -0.19, { outline: 1.05 });
  box(leg, m.sole, 0.24, 0.04, 0.36, 0, -0.70, -0.03);
  return leg;
}

function buildBlueTorso(body: THREE.Group, m: BlueMats): void {
  // Torso core + plates.
  box(body, m.suit, 0.60, 0.52, 0.34, 0, 1.07, 0, { outline: 1.04 });
  box(body, m.armor, 0.46, 0.30, 0.11, 0, 1.15, -0.20, { outline: 1.05 });
  box(body, m.armorLight, 0.36, 0.10, 0.085, 0, 1.30, -0.195, { outline: 1.06 });
  box(body, m.armor, 0.40, 0.13, 0.09, 0, 0.965, -0.195, { outline: 1.05 });

  // Pelvis, belt, buckle and hip pouches.
  box(body, m.suitDark, 0.50, 0.16, 0.32, 0, 0.75, 0, { outline: 1.04 });
  box(body, m.suitDark, 0.62, 0.11, 0.38, 0, 0.80, 0, { outline: 1.04 });
  box(body, m.armorLight, 0.11, 0.075, 0.05, 0, 0.80, -0.205, { outline: 1.06 });
  box(body, m.blue, 0.05, 0.035, 0.045, 0, 0.80, -0.214);
  for (const sx of [-1, 1]) {
    box(body, m.armor, 0.12, 0.14, 0.12, sx * 0.26, 0.76, -0.15, { outline: 1.05 });
  }

  // Rounded pauldrons with blue trim + high collar.
  for (const sx of [-1, 1]) {
    sphere(body, m.armor, 0.145, sx * 0.44, 1.30, 0.0, { sx: 0.94, sy: 0.72, sz: 1.16, rz: -sx * 0.16, outline: 1.06 }, 10, 7);
    box(body, m.blue, 0.065, 0.03, 0.24, sx * 0.455, 1.385, 0.0, { rz: -sx * 0.16 });
  }
  box(body, m.armor, 0.34, 0.10, 0.26, 0, 1.38, 0.01, { outline: 1.05 });

  // Compact back pack with a blue vertical strip.
  box(body, m.suitDark, 0.30, 0.28, 0.12, 0, 1.10, 0.29, { outline: 1.06 });
  box(body, m.blue, 0.065, 0.29, 0.03, 0, 1.10, 0.356);

  // Bright blue harness: shoulder straps, chest strap + buckle, abdominal X.
  for (const sx of [-1, 1]) {
    box(body, m.blue, 0.075, 0.24, 0.045, sx * 0.165, 1.20, -0.262, { outline: 1.08, rz: -sx * 0.1 });
    box(body, m.blue, 0.075, 0.05, 0.34, sx * 0.175, 1.365, -0.03, { rz: -sx * 0.08 });
  }
  box(body, m.blue, 0.34, 0.055, 0.045, 0, 1.10, -0.268, { outline: 1.08 });
  box(body, m.armorLight, 0.12, 0.085, 0.055, 0, 1.10, -0.285, { outline: 1.06 });
  box(body, m.blue, 0.06, 0.045, 0.05, 0, 1.10, -0.30);
  box(body, m.blue, 0.06, 0.32, 0.04, -0.105, 0.975, -0.245, { outline: 1.08, rz: 0.66 });
  box(body, m.blue, 0.06, 0.32, 0.04, 0.105, 0.975, -0.245, { outline: 1.08, rz: -0.66 });
}

function buildRedTorso(body: THREE.Group, m: RedMats): void {
  // Shirt torso + dark chest rig + cummerbund.
  box(body, m.shirt, 0.60, 0.52, 0.34, 0, 1.07, 0, { outline: 1.04 });
  box(body, m.rig, 0.46, 0.34, 0.12, 0, 1.12, -0.20, { outline: 1.05 });
  box(body, m.rig, 0.56, 0.13, 0.36, 0, 0.93, 0, { outline: 1.05 });
  box(body, m.rigDark, 0.07, 0.22, 0.045, -0.17, 1.31, -0.19, { outline: 1.06 });
  box(body, m.rigDark, 0.07, 0.22, 0.045, 0.17, 1.31, -0.19, { outline: 1.06 });

  // Four magazine pouches with a lighter flap strip.
  for (const px of [-0.165, -0.055, 0.055, 0.165]) {
    box(body, m.rigDark, 0.095, 0.17, 0.075, px, 1.005, -0.28, { outline: 1.06 });
  }
  box(body, m.rigLight, 0.42, 0.045, 0.085, 0, 1.078, -0.283);

  // Pelvis, red belt + buckle, red waist pouches (front sides + back).
  box(body, m.pantsShade, 0.50, 0.16, 0.32, 0, 0.75, 0, { outline: 1.04 });
  box(body, m.red, 0.63, 0.12, 0.39, 0, 0.80, 0, { outline: 1.05 });
  box(body, m.rigLight, 0.11, 0.08, 0.05, 0, 0.80, -0.212, { outline: 1.06 });
  for (const sx of [-1, 1]) {
    box(body, m.red, 0.13, 0.15, 0.13, sx * 0.27, 0.76, -0.08, { outline: 1.06 });
    box(body, m.redDark, 0.135, 0.055, 0.14, sx * 0.27, 0.825, -0.085);
  }
  // Sand short poncho: low shawl dome with a front V opening, soft cowl, red
  // trim along the V edges, and a red hem band + zig-zag teeth.
  const gap = 1.2;
  const phiStart = Math.PI * 1.5 + gap / 2;
  const phiLen = Math.PI * 2 - gap;
  const dome = addPart(
    body,
    new THREE.SphereGeometry(1, 14, 8, phiStart, phiLen, 0, Math.PI * 0.5),
    m.poncho,
    0,
    1.2,
    0.02,
    { sx: 0.54, sy: 0.28, sz: 0.40, outline: 1.035 },
  );
  dome.name = 'poncho';
  // Cowl: short collar + rolled scarf around the neck.
  cylinder(body, m.poncho, 0.15, 0.23, 0.10, 0, 1.44, 0.02, { sz: 0.9, outline: 1.05 }, 10, true);
  const roll = addPart(body, new THREE.TorusGeometry(0.17, 0.046, 6, 12), m.poncho, 0, 1.475, 0.02, { rx: Math.PI / 2, sz: 0.9, outline: 1.06 });
  roll.name = 'poncho-cowl';

  // Red trim following the two front V edges.
  for (const sx of [-1, 1]) {
    body.add(
      limbBetween(
        new THREE.Vector3(sx * 0.16, 1.43, -0.165),
        new THREE.Vector3(sx * 0.30, 1.21, -0.335),
        0.034,
        m.red,
        1.0,
      ),
    );
  }
  // Red hem band (6 arc segments).
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const phi = phiStart + ((i + 0.5) / segs) * phiLen;
    const rx = 0.545;
    const rz = 0.405;
    const tx = Math.sin(phi) * rx;
    const tz = Math.cos(phi) * rz;
    box(body, m.red, 0.42, 0.045, 0.035, -Math.cos(phi) * rx, 1.202, 0.02 + Math.sin(phi) * rz, {
      ry: Math.atan2(-tz, tx),
    });
  }
  // Red zig-zag teeth below the hem.
  for (let i = 0; i < 4; i++) {
    const phi = phiStart + ((i + 0.6) / 4) * phiLen;
    cone(body, m.red, 0.045, 0.075, -Math.cos(phi) * 0.53, 1.155, 0.02 + Math.sin(phi) * 0.395, {
      rx: Math.PI,
      sz: 0.7,
    }, 3);
  }
}

function buildBlueHead(head: THREE.Group, m: BlueMats, c: CharMats): void {
  // Neck seal.
  cylinder(head, m.suitDark, 0.12, 0.13, 0.16, 0, -0.27, 0.01, {}, 8);

  // Helmet shell + crest + brow housing.
  sphere(head, m.armor, 0.275, 0, 0.035, 0.025, { sy: 0.97, outline: 1.045 }, 12, 9);
  box(head, m.armorLight, 0.095, 0.05, 0.27, 0, 0.295, 0.03, { outline: 1.06 });
  box(head, m.armor, 0.37, 0.115, 0.075, 0, 0.07, -0.225, { outline: 1.05 });

  // Narrow glowing blue visor: centre bar + angled wings + hot core.
  box(head, c.visor, 0.25, 0.055, 0.035, 0, 0.064, -0.272);
  box(head, c.visorCore, 0.13, 0.02, 0.04, 0, 0.064, -0.274);
  const wingL = box(head, c.visor, 0.115, 0.048, 0.035, -0.165, 0.086, -0.235);
  wingL.rotation.set(0, 0.62, -0.3);
  const wingR = box(head, c.visor, 0.115, 0.048, 0.035, 0.165, 0.086, -0.235);
  wingR.rotation.set(0, -0.62, 0.3);

  // Covered face mask: jaw plate, angular cheek plates, vent slits.
  box(head, m.suitDark, 0.30, 0.21, 0.17, 0, -0.13, -0.145, { outline: 1.05 });
  const chL = box(head, m.armor, 0.085, 0.17, 0.11, -0.125, -0.075, -0.175, { outline: 1.06 });
  chL.rotation.y = 0.42;
  const chR = box(head, m.armor, 0.085, 0.17, 0.11, 0.125, -0.075, -0.175, { outline: 1.06 });
  chR.rotation.y = -0.42;
  for (const yy of [-0.14, -0.185]) box(head, c.ink, 0.055, 0.018, 0.025, 0, yy, -0.232);

  // Ear pods + headset with boom mic (character left = -X).
  for (const sx of [-1, 1]) {
    const pod = cylinder(head, m.armor, 0.078, 0.078, 0.07, sx * 0.255, 0.02, 0.02, { outline: 1.07 }, 10);
    pod.rotation.z = Math.PI / 2;
  }
  const ear = cylinder(head, m.armorLight, 0.05, 0.05, 0.05, -0.278, 0.02, 0.0, { outline: 1.08 }, 8);
  ear.rotation.z = Math.PI / 2;
  const boom = limbBetween(new THREE.Vector3(-0.285, -0.03, -0.04), new THREE.Vector3(-0.17, -0.13, -0.22), 0.028, c.ink, 1.08);
  head.add(boom);
  box(head, c.ink, 0.05, 0.04, 0.05, -0.155, -0.14, -0.235, { outline: 1.08 });

  // Short side antenna (character right = +X), top ~1.89 world.
  const base = cylinder(head, c.metal, 0.035, 0.04, 0.07, 0.27, 0.13, 0.07, {}, 6);
  base.rotation.z = -0.14;
  const rod = cylinder(head, c.metal, 0.012, 0.014, 0.16, 0.29, 0.21, 0.07, { outline: 1.1 }, 5);
  rod.rotation.z = -0.14;
  const band = cylinder(head, m.blue, 0.019, 0.019, 0.045, 0.286, 0.275, 0.07, {}, 5);
  band.rotation.z = -0.14;
}

function buildRedHead(head: THREE.Group, m: RedMats, c: CharMats): THREE.Group {
  // Neck.
  cylinder(head, m.skin, 0.115, 0.125, 0.16, 0, -0.27, 0.01, {}, 8);

  // Face sphere with painted sharp expression.
  sphere(head, c.redFace, 0.205, 0, 0.02, 0, { sy: 1.02, sz: 0.95, outline: 1.045 }, 18, 12);

  // Hair cap tilted so the front hairline sits at the headband and the back covers the nape.
  const cap = addPart(
    head,
    new THREE.SphereGeometry(0.222, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m.hair,
    0,
    0.04,
    0.025,
    { rx: 0.38, outline: 1.05 },
  );
  cap.name = 'hair-cap';

  // Spiky black hair — a handful of chunky cones, outlines only on the big ones.
  const spikes: Array<[number, number, number, number, number, number, boolean, THREE.MeshToonMaterial?]> = [
    [0.0, 0.215, 0.01, -0.18, 0.02, 0.06, true],
    [-0.12, 0.207, -0.03, -0.1, 0.0, 0.5, true],
    [0.12, 0.207, -0.03, -0.1, 0.0, -0.5, true],
    [0.01, 0.22, 0.13, 0.6, 0.0, 0.05, false],
    [-0.13, 0.18, 0.14, 0.62, 0.0, 0.42, false],
    [0.13, 0.18, 0.14, 0.62, 0.0, -0.42, false],
    [-0.15, 0.18, -0.1, -0.9, 0.0, 0.42, false, m.hairLight],
    [0.15, 0.18, -0.1, -0.9, 0.0, -0.42, false, m.hairLight],
    [0.01, 0.20, -0.13, -0.72, 0.0, 0.06, false],
  ];
  for (const [x, y, z, rx, ry, rz, outline, mat] of spikes) {
    cone(head, mat ?? m.hair, 0.075, 0.15, x, y, z, { rx, ry, rz, outline: outline ? 1.07 : 0 }, 5);
  }
  // Sideburns.
  box(head, m.hair, 0.035, 0.10, 0.07, -0.198, -0.01, -0.03);
  box(head, m.hair, 0.035, 0.10, 0.07, 0.198, -0.01, -0.03);

  // Red headband + knot + flowing tails (tail group animated gently in update).
  cylinder(head, m.red, 0.19, 0.194, 0.075, 0, 0.125, 0.0, { sz: 0.97, outline: 1.06 }, 14, true);
  sphere(head, m.red, 0.058, -0.16, 0.13, 0.14, { outline: 1.08 }, 8, 6);
  const tail = new THREE.Group();
  tail.position.set(-0.17, 0.13, 0.10);
  head.add(tail);
  // Main tail sweeps out toward the character's left (viewer right).
  box(tail, m.red, 0.07, 0.04, 0.17, -0.07, 0.02, 0.02, { ry: -0.85, rx: -0.05 });
  box(tail, m.red, 0.062, 0.036, 0.15, -0.18, -0.005, 0.05, { ry: -1.05, rx: -0.15 });
  box(tail, m.redDark, 0.055, 0.032, 0.14, -0.29, -0.05, 0.07, { ry: -1.25, rx: -0.25 });
  // Second, lower tail.
  box(tail, m.redDark, 0.065, 0.034, 0.15, -0.06, -0.05, 0.0, { ry: -0.65, rx: 0.08 });
  box(tail, m.redDark, 0.058, 0.03, 0.14, -0.16, -0.095, 0.02, { ry: -0.9, rx: 0.12 });
  box(tail, m.red, 0.05, 0.028, 0.12, -0.25, -0.145, 0.03, { ry: -1.1, rx: 0.15 });

  // Single earpiece + boom mic on the character's left ear.
  const ear = cylinder(head, m.rigDark, 0.048, 0.048, 0.055, -0.212, 0.0, 0.01, { outline: 1.08 }, 8);
  ear.rotation.z = Math.PI / 2;
  const boom = limbBetween(new THREE.Vector3(-0.225, -0.02, -0.02), new THREE.Vector3(-0.12, -0.1, -0.185), 0.022, c.ink, 1.08);
  head.add(boom);
  box(head, c.ink, 0.045, 0.035, 0.045, -0.105, -0.105, -0.2, { outline: 1.08 });

  return tail;
}

// ---------------------------------------------------------------------------
// Arms: static gun-holding pose shared by both teams; sleeves/look differ.
// ---------------------------------------------------------------------------
function buildArms(
  body: THREE.Group,
  team: Team,
  hold: ReturnType<typeof weaponHold>,
  c: CharMats,
): { armL: THREE.Mesh[]; armR: THREE.Mesh[] } {
  const armL: THREE.Mesh[] = [];
  const armR: THREE.Mesh[] = [];
  const push = (arr: THREE.Mesh[], mesh: THREE.Mesh) => {
    body.add(mesh);
    arr.push(mesh);
    return mesh;
  };
  const seg = (arr: THREE.Mesh[], a: THREE.Vector3, b: THREE.Vector3, t0: number, t1: number, thick: number, mat: THREE.Material, outline = 1.05) =>
    push(arr, limbBetween(lerpV(a, b, t0), lerpV(a, b, t1), thick, mat, outline));

  const sides: Array<{ arr: THREE.Mesh[]; sx: number; hand: [number, number, number]; elbow: THREE.Vector3 }> = [
    { arr: armR, sx: 1, hand: hold.rightHand, elbow: new THREE.Vector3(0.44, 1.06, -0.08) },
    { arr: armL, sx: -1, hand: hold.leftHand, elbow: new THREE.Vector3(-0.35, 1.05, -0.17) },
  ];

  for (const s of sides) {
    const shoulder = new THREE.Vector3(s.sx * 0.42, 1.31, 0.02);
    const hand = new THREE.Vector3(s.hand[0], s.hand[1], s.hand[2]);
    if (team === 'blue') {
      const m = c.blue;
      push(s.arr, limbBetween(shoulder, s.elbow, 0.175, m.suit, 1.05));
      push(s.arr, limbBetween(s.elbow, hand, 0.15, m.suitDark, 1.05));
      seg(s.arr, s.elbow, hand, 0.18, 0.72, 0.18, m.armor, 1.06); // armored bracer
      seg(s.arr, s.elbow, hand, 0.78, 0.93, 0.16, m.blue, 1.0); // blue wrist band
      const glove = box(body, m.glove, 0.15, 0.14, 0.18, hand.x, hand.y, hand.z, { outline: 1.05 });
      if (s.sx < 0) glove.rotation.z = 0.3;
      s.arr.push(glove);
      const knuckle = box(body, m.blue, 0.085, 0.035, 0.10, hand.x, hand.y + 0.075, hand.z - 0.02);
      s.arr.push(knuckle);
    } else {
      const m = c.red;
      push(s.arr, limbBetween(shoulder, s.elbow, 0.175, m.shirt, 1.05));
      seg(s.arr, shoulder, s.elbow, 0.68, 0.92, 0.195, m.shirtShade, 1.06); // rolled cuff
      push(s.arr, limbBetween(s.elbow, hand, 0.135, m.skin, 1.05)); // bare forearm
      seg(s.arr, s.elbow, hand, 0.78, 0.94, 0.16, m.red, 1.0); // red wrist wrap
      const glove = box(body, m.glove, 0.15, 0.135, 0.18, hand.x, hand.y, hand.z, { outline: 1.05 });
      if (s.sx < 0) glove.rotation.z = 0.3;
      s.arr.push(glove);
      const knuckle = box(body, m.skin, 0.10, 0.045, 0.06, hand.x, hand.y + 0.062, hand.z - 0.05);
      s.arr.push(knuckle);
    }
  }
  return { armL, armR };
}

export function createBotRig(team: Team, weaponId: WeaponId): BotRig {
  const c = getMats();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // ---- Legs ----
  const legL = team === 'blue' ? makeBlueLeg(-1, c.blue) : makeRedLeg(-1, c.red);
  const legR = team === 'blue' ? makeBlueLeg(1, c.blue) : makeRedLeg(1, c.red);
  body.add(legL, legR);

  // ---- Torso ----
  if (team === 'blue') buildBlueTorso(body, c.blue);
  else buildRedTorso(body, c.red);

  // ---- Head ----
  const head = new THREE.Group();
  head.position.set(0, HEAD_Y, 0);
  body.add(head);
  let tail: THREE.Group | null = null;
  if (team === 'blue') buildBlueHead(head, c.blue, c);
  else tail = buildRedHead(head, c.red, c);

  // ---- Gun + arms ----
  const hold = weaponHold(weaponId);
  const gun = buildGunModel(weaponId, { firstPerson: false, team });
  gun.position.set(hold.pos[0], hold.pos[1], hold.pos[2]);
  gun.scale.setScalar(hold.scale);
  body.add(gun);
  const { armL, armR } = buildArms(body, team, hold, c);

  let walkPhase = Math.random() * Math.PI * 2;
  let walkBlend = 0;

  const rig: BotRig = {
    root,
    body,
    weaponId,
    team,
    walkPhase,
    walkBlend,
    dead: false,
    deathT: 0,
    deathSign: 1,
    falling: false,
    legL,
    legR,
    armL,
    armR,
    gun,
    update(dt: number, speedRatio: number) {
      if (rig.dead) return;
      const targetBlend = Math.max(0, Math.min(1, speedRatio));
      rig.walkBlend += (targetBlend - rig.walkBlend) * (1 - Math.exp(-10 * dt));
      const stride = 8.6 * (0.7 + 0.3 * rig.walkBlend);
      rig.walkPhase += dt * stride * (0.25 + 0.75 * rig.walkBlend);
      rig.walkPhase %= Math.PI * 2;
      const swing = Math.sin(rig.walkPhase) * 0.62 * rig.walkBlend;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      body.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.028 * rig.walkBlend;
      body.rotation.z = Math.sin(rig.walkPhase) * 0.012 * rig.walkBlend;
      head.rotation.z = -Math.sin(rig.walkPhase) * 0.018 * rig.walkBlend;
      // Tiny idle breathing.
      head.position.y = HEAD_Y + Math.sin(performance.now() * 0.0015 + walkPhase * 0.2) * 0.006 * (1 - rig.walkBlend);
      // Red headband tails flutter a little while moving.
      if (tail) {
        tail.rotation.x = -0.04 + Math.sin(rig.walkPhase * 1.4) * 0.13 * rig.walkBlend + Math.sin(performance.now() * 0.0018) * 0.025;
        tail.rotation.z = Math.sin(rig.walkPhase * 0.9 + 0.7) * 0.08 * rig.walkBlend;
      }
    },
    startDeath(sign = 1) {
      if (rig.dead) return;
      rig.dead = true;
      rig.deathT = 0;
      rig.falling = true;
      rig.deathSign = sign >= 0 ? 1 : -1;
      legL.rotation.x = 0;
      legR.rotation.x = 0;
    },
    updateDeath(dt: number) {
      if (!rig.falling) return;
      rig.deathT = Math.min(1, rig.deathT + dt * 2.6);
      const t = 1 - Math.pow(1 - rig.deathT, 3);
      body.rotation.x = rig.deathSign * (Math.PI / 2) * t;
      body.rotation.z = Math.sin(rig.deathT * Math.PI) * 0.08 * rig.deathSign;
      body.position.y = 0.2 * t + Math.sin(rig.deathT * Math.PI) * 0.05;
      if (rig.deathT >= 1) {
        rig.falling = false;
      }
    },
    reset() {
      rig.dead = false;
      rig.falling = false;
      rig.deathT = 0;
      rig.walkBlend = 0;
      body.rotation.set(0, 0, 0);
      body.position.set(0, 0, 0);
      legL.rotation.x = 0;
      legR.rotation.x = 0;
      head.position.y = HEAD_Y;
      head.rotation.z = 0;
      if (tail) tail.rotation.set(0, 0, 0);
    },
  };

  return rig;
}
