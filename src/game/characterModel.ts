import * as THREE from 'three';
import { addOutline, toonMaterial } from './artKit';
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

interface TeamMats {
  jacket: THREE.MeshToonMaterial;
  jacketShade: THREE.MeshToonMaterial;
  helm: THREE.MeshToonMaterial;
  accent: THREE.MeshToonMaterial;
  pants: THREE.MeshToonMaterial;
  boots: THREE.MeshToonMaterial;
  fur: THREE.MeshToonMaterial;
  pack: THREE.MeshToonMaterial;
  lens: THREE.MeshBasicMaterial;
}

let teamMats: Record<Team, TeamMats> | null = null;
let commonMats: {
  skin: THREE.MeshToonMaterial;
  dark: THREE.MeshToonMaterial;
  white: THREE.MeshToonMaterial;
  ink: THREE.MeshBasicMaterial;
} | null = null;

function getTeamMats(team: Team): TeamMats {
  if (!teamMats) {
    teamMats = {
      blue: {
        jacket: toonMaterial('#2f70d6'),
        jacketShade: toonMaterial('#1d4c9f'),
        helm: toonMaterial('#e9f6ff'),
        accent: toonMaterial('#79c5ff'),
        pants: toonMaterial('#203350'),
        boots: toonMaterial('#18263b'),
        fur: toonMaterial('#f8fcff'),
        pack: toonMaterial('#383f4d'),
        lens: new THREE.MeshBasicMaterial({ color: '#8eeeff' }),
      },
      red: {
        jacket: toonMaterial('#dd5135'),
        jacketShade: toonMaterial('#9e2f24'),
        helm: toonMaterial('#fff0df'),
        accent: toonMaterial('#ffb35f'),
        pants: toonMaterial('#3b2230'),
        boots: toonMaterial('#2a1a22'),
        fur: toonMaterial('#fff7ed'),
        pack: toonMaterial('#4b382f'),
        lens: new THREE.MeshBasicMaterial({ color: '#ffe08a' }),
      },
    };
  }
  return teamMats[team];
}

function getCommonMats() {
  if (!commonMats) {
    commonMats = {
      skin: toonMaterial('#f0c59f'),
      dark: toonMaterial('#1a283b'),
      white: toonMaterial('#f7fcff'),
      ink: new THREE.MeshBasicMaterial({ color: '#122033' }),
    };
  }
  return commonMats;
}

function meshWithOutline(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  outline = 1.045,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (outline > 1) addOutline(mesh, outline);
  return mesh;
}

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

export function createBotRig(team: Team, weaponId: WeaponId): BotRig {
  const tm = getTeamMats(team);
  const cm = getCommonMats();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // ---- Legs ----
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const pants = meshWithOutline(new THREE.BoxGeometry(0.21, 0.56, 0.24), tm.pants, 0, -0.28, 0);
    leg.add(pants);
    const cuff = meshWithOutline(new THREE.BoxGeometry(0.26, 0.11, 0.29), tm.fur, 0, -0.55, 0, 0);
    leg.add(cuff);
    const boot = meshWithOutline(new THREE.BoxGeometry(0.23, 0.16, 0.36), tm.boots, 0, -0.65, -0.05);
    leg.add(boot);
    const toe = meshWithOutline(new THREE.BoxGeometry(0.235, 0.11, 0.17), tm.accent, 0, -0.64, -0.19, 0);
    leg.add(toe);
    return leg;
  };
  const legL = makeLeg(-0.17);
  const legR = makeLeg(0.17);
  body.add(legL, legR);

  // ---- Torso ----
  const torso = meshWithOutline(new THREE.BoxGeometry(0.62, 0.62, 0.35), tm.jacket, 0, 1.04, 0, 1.04);
  body.add(torso);

  // Belt and buckle.
  const belt = meshWithOutline(new THREE.BoxGeometry(0.65, 0.1, 0.38), tm.boots, 0, 0.78, 0, 0);
  body.add(belt);
  const buckle = meshWithOutline(new THREE.BoxGeometry(0.13, 0.08, 0.04), tm.accent, 0, 0.79, -0.205, 0);
  body.add(buckle);

  // Chest rig / vest.
  const vest = meshWithOutline(new THREE.BoxGeometry(0.48, 0.34, 0.375), tm.jacketShade, 0, 1.1, -0.018, 1.03);
  body.add(vest);
  for (const px of [-0.15, 0, 0.15]) {
    const pouch = meshWithOutline(new THREE.BoxGeometry(0.12, 0.15, 0.06), tm.pack, px, 0.98, -0.22, 0);
    body.add(pouch);
    const flap = meshWithOutline(new THREE.BoxGeometry(0.125, 0.035, 0.07), tm.accent, px, 1.055, -0.22, 0);
    body.add(flap);
  }

  // Shoulder pads.
  for (const sx of [-1, 1]) {
    const pad = meshWithOutline(new THREE.SphereGeometry(0.16, 8, 6), tm.accent, sx * 0.36, 1.3, 0, 1.04);
    pad.scale.set(1.15, 0.78, 1.05);
    body.add(pad);
  }

  // Backpack and snow bedroll.
  const pack = meshWithOutline(new THREE.BoxGeometry(0.38, 0.44, 0.2), tm.pack, 0, 1.06, 0.275, 1.03);
  body.add(pack);
  const roll = meshWithOutline(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 8), tm.fur, 0, 1.33, 0.27, 1.03);
  roll.rotation.z = Math.PI / 2;
  body.add(roll);
  for (const sx of [-0.18, 0.18]) {
    const strap = meshWithOutline(new THREE.BoxGeometry(0.04, 0.5, 0.22), tm.accent, sx, 1.08, 0.27, 0);
    body.add(strap);
  }

  // ---- Head ----
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0);
  body.add(head);

  const skull = meshWithOutline(new THREE.SphereGeometry(0.225, 10, 8), cm.skin, 0, 0, 0, 1.045);
  skull.scale.set(1.02, 1, 0.96);
  head.add(skull);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), cm.ink);
    eye.position.set(sx * 0.078, 0.025, -0.2);
    head.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.025), tm.boots);
    brow.position.set(sx * 0.078, 0.075, -0.206);
    brow.rotation.z = sx * -0.18;
    head.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), cm.skin);
    ear.position.set(sx * 0.225, 0.0, 0.0);
    ear.scale.set(0.55, 1, 0.75);
    head.add(ear);
  }
  // Nose and a simple cheek.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 5), cm.skin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.015, -0.225);
  head.add(nose);

  // Goggles: a dark strap around the helmet, then two chunky round lenses.
  const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 12, 1, true), cm.dark);
  bandMesh.position.set(0, 0.07, 0);
  head.add(bandMesh);
  for (const sx of [-1, 1]) {
    const frame = meshWithOutline(new THREE.CylinderGeometry(0.08, 0.08, 0.045, 10), cm.dark, sx * 0.085, 0.055, -0.195, 0);
    frame.rotation.x = Math.PI / 2;
    head.add(frame);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.059, 0.05, 10), tm.lens);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx * 0.085, 0.055, -0.2);
    head.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.04), cm.dark);
  bridge.position.set(0, 0.055, -0.205);
  head.add(bridge);

  // Helmet / fur hat.
  const helmet = meshWithOutline(
    new THREE.SphereGeometry(0.265, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    tm.helm,
    0,
    0.055,
    0.0,
    1.045,
  );
  head.add(helmet);
  const furRim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.048, 6, 14), tm.fur);
  furRim.rotation.x = Math.PI / 2;
  furRim.position.set(0, 0.07, 0);
  head.add(furRim);
  const stripe = meshWithOutline(new THREE.BoxGeometry(0.07, 0.02, 0.4), tm.accent, 0, 0.292, 0.02, 0);
  stripe.rotation.x = -0.05;
  head.add(stripe);
  for (const sx of [-1, 1]) {
    const flap = meshWithOutline(new THREE.BoxGeometry(0.085, 0.2, 0.17), tm.helm, sx * 0.245, -0.06, 0.03, 0);
    flap.rotation.z = sx * 0.12;
    head.add(flap);
    const flapTrim = meshWithOutline(new THREE.BoxGeometry(0.09, 0.055, 0.18), tm.fur, sx * 0.253, -0.16, 0.03, 0);
    head.add(flapTrim);
  }
  const pom = meshWithOutline(new THREE.SphereGeometry(0.065, 8, 6), tm.fur, 0, 0.34, 0.02, 1.03);
  head.add(pom);

  // ---- Arms and gun ----
  const hold = weaponHold(weaponId);
  const gun = buildGunModel(weaponId, { firstPerson: false, team });
  gun.position.set(hold.pos[0], hold.pos[1], hold.pos[2]);
  gun.scale.setScalar(hold.scale);
  body.add(gun);

  const armL: THREE.Mesh[] = [];
  const armR: THREE.Mesh[] = [];

  // Right arm: shoulder -> elbow -> hand (grip).
  armR.push(limbBetween(new THREE.Vector3(0.39, 1.27, 0.02), new THREE.Vector3(0.4, 1.04, -0.09), 0.17, tm.jacket));
  armR.push(limbBetween(new THREE.Vector3(0.4, 1.04, -0.09), new THREE.Vector3(hold.rightHand[0], hold.rightHand[1], hold.rightHand[2]), 0.155, tm.jacketShade));
  // Left arm: shoulder -> elbow -> support hand, crossing to the gun.
  armL.push(limbBetween(new THREE.Vector3(-0.39, 1.27, 0.02), new THREE.Vector3(-0.32, 1.02, -0.18), 0.17, tm.jacket));
  armL.push(limbBetween(new THREE.Vector3(-0.32, 1.02, -0.18), new THREE.Vector3(hold.leftHand[0], hold.leftHand[1], hold.leftHand[2]), 0.155, tm.jacketShade));
  body.add(...armL, ...armR);

  for (const [sx, target] of [
    [1, hold.rightHand],
    [-1, hold.leftHand],
  ] as Array<[number, [number, number, number]]>) {
    const glove = meshWithOutline(
      new THREE.BoxGeometry(0.15, 0.14, 0.17),
      tm.fur,
      target[0],
      target[1],
      target[2],
      0,
    );
    if (sx < 0) {
      glove.rotation.z = 0.3;
    }
    body.add(glove);
    const cuff = meshWithOutline(
      new THREE.CylinderGeometry(0.085, 0.095, 0.1, 8),
      tm.accent,
      sx > 0 ? 0.38 : -0.31,
      target[1] + (sx > 0 ? 0.0 : 0.01),
      0.0,
      0,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.rotation.z = sx > 0 ? 0 : -0.4;
    body.add(cuff);
  }

  // A simple nameplate-style shoulder patch (no text, just a readable team shape).
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), new THREE.MeshBasicMaterial({ color: team === 'blue' ? '#d8f2ff' : '#ffe4bf' }));
  badge.position.set(-0.315, 1.34, -0.12);
  badge.rotation.y = -0.45;
  badge.rotation.x = -0.2;
  body.add(badge);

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
      head.position.y = 1.54 + Math.sin(performance.now() * 0.0015 + walkPhase * 0.2) * 0.006 * (1 - rig.walkBlend);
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
      head.position.y = 1.54;
      head.rotation.z = 0;
    },
  };

  return rig;
}

