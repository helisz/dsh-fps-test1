import * as THREE from 'three';
import {
  applyTierToObject,
  createBlobShadow,
  instantiateTemplates,
  mergeGroupByMaterial,
  type MergedMeshTemplate,
} from './meshBatch';
import {
  RigBuilder,
  addChain,
  addCleaver,
  addHook,
  addPustules,
  clothMaterial,
  faceMaterial,
  zGlow,
  zToon,
} from './zombieCharacterKit';
import type { ZombieKind } from './zombieData';
import { footGaitPose, smoothStep01, solveLegIK } from './botAnimation';

interface ZombieBoneTemplates {
  torso: MergedMeshTemplate[];
  head: MergedMeshTemplate[];
  armL: MergedMeshTemplate[];
  foreL: MergedMeshTemplate[];
  armR: MergedMeshTemplate[];
  foreR: MergedMeshTemplate[];
  legL: MergedMeshTemplate[];
  shinL: MergedMeshTemplate[];
  legR: MergedMeshTemplate[];
  shinR: MergedMeshTemplate[];
  sac: MergedMeshTemplate[] | null;
  headPos: THREE.Vector3;
  headScale: number;
  armLPos: THREE.Vector3;
  foreLPos: THREE.Vector3;
  armRPos: THREE.Vector3;
  foreRPos: THREE.Vector3;
  legLPos: THREE.Vector3;
  shinLPos: THREE.Vector3;
  legRPos: THREE.Vector3;
  shinRPos: THREE.Vector3;
  sacPos: THREE.Vector3 | null;
  sacScale: number;
  acidOriginPos: THREE.Vector3 | null;
  cleaverSocketPos: THREE.Vector3 | null;
  cleaverSocketRot: THREE.Euler | null;
}

const zombieBoneCache = new Map<ZombieKind, ZombieBoneTemplates>();

export type ZombieAnim = 'walk' | 'attack' | 'throw' | 'slam' | 'vault' | 'stagger' | 'leap';

export interface ZombieRig {
  readonly root: THREE.Group;
  readonly dead: boolean;
  /** Spitter only: empty Object3D in front of the drooling mouth (projectile origin). */
  readonly acidOrigin?: THREE.Object3D;
  /** Brute only: socket where the hip cleaver hangs. */
  readonly cleaverSocket?: THREE.Object3D;
  update(
    dt: number,
    speedRatio: number,
    anim: ZombieAnim,
    animProgress: number,
    hitSide?: number,
    hitFront?: number,
  ): void;
  die(): void;
  updateDeath(dt: number): void;
  dispose(): void;
}

interface AnimCfg {
  hipY: number;
  thighLen: number;
  nominalSpeed: number;
  forwardLean: number;
  armSpread: number;
  armRestX: number;
  bob: number;
  legSwing: number;
  armSwing: number;
  kneeBend: number;
  walkRate: number;
  elbow: number;
}

const CFG: Record<ZombieKind, AnimCfg> = {
  walker: { hipY: 0.84, thighLen: 0.39, nominalSpeed: 1.92, forwardLean: -0.22, armSpread: 0.16, armRestX: 1.05, bob: 0.028, legSwing: 0.95, armSwing: 0.44, kneeBend: 0.68, walkRate: 3.8, elbow: -0.34 },
  runner: { hipY: 0.82, thighLen: 0.38, nominalSpeed: 3.36, forwardLean: -0.36, armSpread: 0.18, armRestX: 0.65, bob: 0.044, legSwing: 1.12, armSwing: 0.72, kneeBend: 0.98, walkRate: 5.6, elbow: -0.48 },
  spitter: { hipY: 0.86, thighLen: 0.4, nominalSpeed: 1.6, forwardLean: -0.2, armSpread: 0.24, armRestX: 0.72, bob: 0.024, legSwing: 0.86, armSwing: 0.38, kneeBend: 0.56, walkRate: 3.4, elbow: -0.36 },
  brute: { hipY: 1.14, thighLen: 0.54, nominalSpeed: 1.6, forwardLean: -0.14, armSpread: 0.28, armRestX: 0.48, bob: 0.055, legSwing: 0.8, armSwing: 0.36, kneeBend: 0.52, walkRate: 2.6, elbow: -0.28 },
};

class ProceduralZombieRig implements ZombieRig {
  readonly root = new THREE.Group();
  dead = false;
  acidOrigin?: THREE.Object3D;
  cleaverSocket?: THREE.Object3D;

  private readonly kind: ZombieKind;
  private readonly cfg: AnimCfg;
  private readonly b = new RigBuilder();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly foreL = new THREE.Group();
  private readonly foreR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly shinL = new THREE.Group();
  private readonly shinR = new THREE.Group();
  private sacGroup: THREE.Group | null = null;
  private readonly eyeMeshes: THREE.Mesh[] = [];
  private readonly pulseParts: THREE.Mesh[] = [];
  private walkPhase = Math.random() * Math.PI * 2;
  private deathT = 0;
  private elapsed = 0;
  private readonly gaitTempo = 0.9 + Math.random() * 0.2;
  private readonly deathSide = Math.random() * 2 - 1;
  private readonly deathFall = Math.random() < 0.72 ? 1 : -1;

  constructor(kind: ZombieKind) {
    // Yaw-then-pitch order keeps vault/death pitches following the zombie's facing.
    this.root.rotation.order = 'YXZ';
    this.kind = kind;
    this.cfg = CFG[kind];
    this.root.add(createBlobShadow(kind === 'brute' ? 1.75 : 1.05));
    this.root.add(this.legL, this.legR, this.torso);
    this.torso.add(this.head, this.armL, this.armR);
    this.armL.add(this.foreL);
    this.armR.add(this.foreR);
    this.legL.add(this.shinL);
    this.legR.add(this.shinR);

    const cached = zombieBoneCache.get(kind);
    if (cached) {
      this.head.position.copy(cached.headPos);
      this.head.scale.setScalar(cached.headScale);
      this.armL.position.copy(cached.armLPos);
      this.foreL.position.copy(cached.foreLPos);
      this.armR.position.copy(cached.armRPos);
      this.foreR.position.copy(cached.foreRPos);
      this.legL.position.copy(cached.legLPos);
      this.shinL.position.copy(cached.shinLPos);
      this.legR.position.copy(cached.legRPos);
      this.shinR.position.copy(cached.shinRPos);

      instantiateTemplates(this.torso, cached.torso);
      instantiateTemplates(this.head, cached.head);
      instantiateTemplates(this.armL, cached.armL);
      instantiateTemplates(this.foreL, cached.foreL);
      instantiateTemplates(this.armR, cached.armR);
      instantiateTemplates(this.foreR, cached.foreR);
      instantiateTemplates(this.legL, cached.legL);
      instantiateTemplates(this.shinL, cached.shinL);
      instantiateTemplates(this.legR, cached.legR);
      instantiateTemplates(this.shinR, cached.shinR);

      if (cached.sac && cached.sacPos) {
        const sac = new THREE.Group();
        sac.position.copy(cached.sacPos);
        sac.scale.setScalar(cached.sacScale);
        this.torso.add(sac);
        instantiateTemplates(sac, cached.sac);
        this.sacGroup = sac;
      }
      if (cached.acidOriginPos) {
        const origin = new THREE.Object3D();
        origin.position.copy(cached.acidOriginPos);
        this.head.add(origin);
        this.acidOrigin = origin;
      }
      if (cached.cleaverSocketPos && cached.cleaverSocketRot) {
        const socket = new THREE.Object3D();
        socket.position.copy(cached.cleaverSocketPos);
        socket.rotation.copy(cached.cleaverSocketRot);
        this.torso.add(socket);
        this.cleaverSocket = socket;
      }
      this.applyRestPose();
      return;
    }

    let headScale = 0.8;
    switch (kind) {
      case 'walker':
        this.buildWalker();
        headScale = 0.8;
        this.head.scale.setScalar(headScale);
        break;
      case 'runner':
        this.buildRunner();
        headScale = 0.82;
        this.head.scale.setScalar(headScale);
        break;
      case 'spitter':
        this.buildSpitter();
        headScale = 0.82;
        this.head.scale.setScalar(headScale);
        if (this.sacGroup) this.sacGroup.scale.setScalar(1.1);
        break;
      default:
        this.buildBrute();
        headScale = 0.86;
        this.head.scale.setScalar(headScale);
        break;
    }

    // Bake each articulated bone's static meshes into 1 mesh per material and cache per ZombieKind.
    // Eye & pustule meshes are merged into head/torso to avoid ~15 extra draw calls per zombie;
    // the Spitter's throat sac stays its own group so the spit inflation animation remains intact.
    this.eyeMeshes.length = 0;
    this.pulseParts.length = 0;

    const torsoEx = new Set<THREE.Object3D>([this.head, this.armL, this.armR]);
    if (this.sacGroup) torsoEx.add(this.sacGroup);
    if (this.cleaverSocket) torsoEx.add(this.cleaverSocket);
    const headEx = this.acidOrigin ? new Set<THREE.Object3D>([this.acidOrigin]) : undefined;

    const torsoT = mergeGroupByMaterial(this.torso, { exclude: torsoEx, markShared: true });
    const headT = mergeGroupByMaterial(this.head, { exclude: headEx, markShared: true });
    const armLT = mergeGroupByMaterial(this.armL, { exclude: new Set([this.foreL]), markShared: true });
    const foreLT = mergeGroupByMaterial(this.foreL, { markShared: true });
    const armRT = mergeGroupByMaterial(this.armR, { exclude: new Set([this.foreR]), markShared: true });
    const foreRT = mergeGroupByMaterial(this.foreR, { markShared: true });
    const legLT = mergeGroupByMaterial(this.legL, { exclude: new Set([this.shinL]), markShared: true });
    const shinLT = mergeGroupByMaterial(this.shinL, { markShared: true });
    const legRT = mergeGroupByMaterial(this.legR, { exclude: new Set([this.shinR]), markShared: true });
    const shinRT = mergeGroupByMaterial(this.shinR, { markShared: true });
    const sacT = this.sacGroup ? mergeGroupByMaterial(this.sacGroup, { disableCastShadow: true, markShared: true }) : null;

    // Temporary unmerged geometries were disposed by mergeGroupByMaterial; clear RigBuilder tracking.
    this.b.dispose();

    zombieBoneCache.set(kind, {
      torso: torsoT,
      head: headT,
      armL: armLT,
      foreL: foreLT,
      armR: armRT,
      foreR: foreRT,
      legL: legLT,
      shinL: shinLT,
      legR: legRT,
      shinR: shinRT,
      sac: sacT,
      headPos: this.head.position.clone(),
      headScale,
      armLPos: this.armL.position.clone(),
      foreLPos: this.foreL.position.clone(),
      armRPos: this.armR.position.clone(),
      foreRPos: this.foreR.position.clone(),
      legLPos: this.legL.position.clone(),
      shinLPos: this.shinL.position.clone(),
      legRPos: this.legR.position.clone(),
      shinRPos: this.shinR.position.clone(),
      sacPos: this.sacGroup ? this.sacGroup.position.clone() : null,
      sacScale: this.sacGroup ? this.sacGroup.scale.x : 1,
      acidOriginPos: this.acidOrigin ? this.acidOrigin.position.clone() : null,
      cleaverSocketPos: this.cleaverSocket ? this.cleaverSocket.position.clone() : null,
      cleaverSocketRot: this.cleaverSocket ? this.cleaverSocket.rotation.clone() : null,
    });

    this.applyRestPose();
  }

  // -------------------------------------------------------------------------
  // Shared helpers
  // -------------------------------------------------------------------------

  private applyRestPose(): void {
    const c = this.cfg;
    this.torso.position.set(0, c.hipY, 0);
    this.torso.rotation.set(c.forwardLean, 0, 0);
    this.armL.rotation.set(c.armRestX, 0, -c.armSpread);
    this.armR.rotation.set(c.armRestX, 0, c.armSpread);
    this.foreL.rotation.x = c.elbow;
    this.foreR.rotation.x = c.elbow;
    this.head.rotation.set(-c.forwardLean * 0.65, 0, 0);
    applyTierToObject(this.root);
  }

  private addFace(kind: ZombieKind, w: number, h: number, z: number, y: number): THREE.Mesh {
    const plane = this.b.plane(this.head, w, h, faceMaterial(kind), 0, y, z);
    plane.renderOrder = 3;
    plane.castShadow = false;
    return plane;
  }

  private addEye(x: number, y: number, z: number, r: number, sclera: string, pupil: string, pupilShift = 0): void {
    const eye = this.b.sphere(this.head, r, zGlow(sclera), x, y, z, 1, 0.96, 0.88, { shadow: false }, 10, 8);
    this.eyeMeshes.push(eye);
    this.b.sphere(this.head, r * 0.36, zGlow(pupil), x + pupilShift, y - r * 0.04, z - r * 0.84, 1, 1, 0.55, { shadow: false }, 6, 5);
  }

  /** Toothy clawed hand; parent is the hand group (wrist at origin, fingers pointing -Y). */
  private addClawHand(
    parent: THREE.Group,
    side: number,
    opts: { palm: number; skin: THREE.Material; claw: THREE.Material; fingerR: number; fingerLen: number; acid?: THREE.Material },
  ): void {
    const { palm, skin, claw, fingerR, fingerLen } = opts;
    this.b.sphere(parent, palm, skin, 0, -palm * 0.35, 0, 1.05, 0.92, 0.78, { outline: 1.09 });
    for (let i = 0; i < 3; i++) {
      const fx = (i - 1) * palm * 0.62;
      const base = new THREE.Vector3(fx, -palm * 0.72, -palm * 0.12);
      const mid = new THREE.Vector3(fx + (i - 1) * 0.014, -palm * 0.72 - fingerLen * 0.55, -palm * 0.42);
      const tip = new THREE.Vector3(fx + (i - 1) * 0.024, -palm * 0.72 - fingerLen, -palm * 0.34);
      this.b.capsuleBetween(parent, base, mid, fingerR, skin, { shadow: false });
      this.b.capsuleBetween(parent, mid, tip, fingerR * 0.84, skin, { shadow: false });
      this.b.cone(parent, fingerR * 1.05, fingerR * 3.2, claw, tip.x, tip.y - fingerR * 1.7, tip.z, Math.PI, 0, 0, { shadow: false });
      if (opts.acid) {
        this.b.sphere(parent, fingerR * 0.9, opts.acid, tip.x, tip.y - fingerR * 3.6, tip.z, 1, 1.2, 1, { shadow: false }, 6, 5);
      }
    }
    const thumbBase = new THREE.Vector3(-side * palm * 0.82, -palm * 0.25, -palm * 0.18);
    const thumbTip = new THREE.Vector3(-side * palm * 1.12, -palm * 0.68, -palm * 0.48);
    this.b.capsuleBetween(parent, thumbBase, thumbTip, fingerR * 0.9, skin, { shadow: false });
    this.b.cone(parent, fingerR * 0.9, fingerR * 2.8, claw, thumbTip.x, thumbTip.y - fingerR * 1.5, thumbTip.z, Math.PI, 0, 0, { shadow: false });
  }

  /** Simple short-sleeve + arm with forearm group; returns the hand group. */
  private addArm(
    arm: THREE.Group,
    fore: THREE.Group,
    side: number,
    opts: {
      skin: THREE.Material;
      skinDark: THREE.Material;
      sleeve?: THREE.Material;
      upperLen: number;
      foreLen: number;
      upperR: number;
      foreR: number;
      sleeveLen?: number;
      bandage?: THREE.Material;
      handOpts: { palm: number; claw: THREE.Material; fingerR: number; fingerLen: number; acid?: THREE.Material };
    },
  ): THREE.Group {
    const b = this.b;
    if (opts.sleeve) {
      b.capsule(arm, opts.upperR * 1.3, opts.sleeveLen ?? 0.1, opts.sleeve, 0, -0.05, 0, 0, 0, 0, { outline: 1.08 });
      b.box(arm, opts.upperR * 2.5, 0.05, opts.upperR * 1.6, opts.sleeve, 0, -(opts.sleeveLen ?? 0.1) - 0.09, -opts.upperR * 0.35, 0.2, 0, 0, { shadow: false });
    }
    b.capsuleBetween(arm, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -opts.upperLen, 0), opts.upperR, opts.skin, { outline: 1.07 });
    fore.position.set(0, -opts.upperLen, 0);
    b.capsuleBetween(fore, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -opts.foreLen, 0), opts.foreR, opts.skin, { outline: 1.07 });
    if (opts.bandage) {
      for (let i = 0; i < 3; i++) {
        const y = -opts.foreLen * (0.28 + i * 0.25);
        const band = b.cyl(fore, opts.foreR * 1.22, opts.foreR * 1.16, opts.foreLen * 0.2, opts.bandage, 0, y, 0, 0, 0, 0, { shadow: false }, 8);
        band.rotation.z = 0.08 * (i % 2 === 0 ? 1 : -1);
      }
      b.box(fore, opts.foreR * 0.8, opts.foreLen * 0.26, 0.018, opts.bandage, -side * opts.foreR * 1.1, -opts.foreLen * 0.8, -opts.foreR * 0.5, 0.2, 0, side * 0.25, { shadow: false });
    }
    const hand = b.group(fore, 0, -opts.foreLen, 0);
    this.addClawHand(hand, side, { palm: opts.handOpts.palm, skin: opts.skin, claw: opts.handOpts.claw, fingerR: opts.handOpts.fingerR, fingerLen: opts.handOpts.fingerLen, acid: opts.handOpts.acid });
    return hand;
  }

  private addRopeKnot(parent: THREE.Object3D, y: number, z: number, rope: THREE.Material, size = 1): void {
    const b = this.b;
    b.sphere(parent, 0.05 * size, rope, 0, y, z, 1.1, 0.95, 0.9, { outline: 1.08 }, 8, 6);
    b.torus(parent, 0.045 * size, 0.018 * size, rope, -0.005, y - 0.015, z - 0.006, 0.5, 0, 0.7, { shadow: false });
    b.capsule(parent, 0.02 * size, 0.11 * size, rope, -0.055 * size, y - 0.09 * size, z - 0.01, 0.15, 0, 0.28, { shadow: false });
    b.capsule(parent, 0.018 * size, 0.14 * size, rope, 0.045 * size, y - 0.1 * size, z - 0.012, 0.1, 0, -0.26, { shadow: false });
  }

  // -------------------------------------------------------------------------
  // WALKER (~1.84 tall, head centre 1.58, feet y=0)
  // -------------------------------------------------------------------------

  private buildWalker(): void {
    const b = this.b;
    const c = this.cfg;
    const skin = zToon('#8FA382');
    const skinDark = zToon('#6C7D60');
    const hair = zToon('#3B3026');
    const hairDark = zToon('#2B231C');
    const shirt = zToon('#71695A');
    const shirtDark = zToon('#4C463B');
    const pants = zToon('#45413A');
    const pantsDark = zToon('#2E2B26');
    const boot = zToon('#5E4A38');
    const bootDark = zToon('#3B2E22');
    const sole = zToon('#231D17');
    const rope = zToon('#B58B4E');
    const bandage = zToon('#D6C7A2');
    const bone = zToon('#D9CFAF');
    const tooth = zToon('#E8DDBA');
    const clothFront = clothMaterial('walker-front');
    const clothBack = clothMaterial('walker-back');

    // ---- Legs / torn work pants / worn high boots (5-head) ----
    const thighLen = 0.39;
    const shinLen = 0.31;
    const shinWorld = c.hipY - thighLen;
    const floor = -shinWorld;
    for (const side of [-1, 1] as const) {
      const leg = side < 0 ? this.legL : this.legR;
      const shin = side < 0 ? this.shinL : this.shinR;
      leg.position.set(side * 0.145, c.hipY, 0.01);
      b.capsuleBetween(leg, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -thighLen, 0), 0.098, pants, { outline: 1.07 });
      // Knee hole exposing a scraped knee.
      b.sphere(leg, 0.075, skinDark, side * 0.01, -thighLen + 0.01, -0.078, 1.05, 1.0, 0.5, { shadow: false });
      b.box(leg, 0.13, 0.055, 0.05, pantsDark, side * 0.01, -thighLen + 0.075, -0.09, 0.25, 0, side * 0.12, { shadow: false });
      b.box(leg, 0.1, 0.06, 0.045, pantsDark, side * 0.02, -thighLen - 0.06, -0.088, -0.3, 0, side * -0.18, { shadow: false });
      shin.position.set(0, -thighLen, 0);
      b.capsuleBetween(shin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -shinLen, 0), 0.086, pants, { outline: 1.07 });
      // Boot shaft, cuff, foot, sole.
      b.capsule(shin, 0.1, 0.08, boot, 0, floor + 0.2, 0.005, 0, 0, 0, { outline: 1.08 });
      b.torus(shin, 0.103, 0.026, bootDark, 0, floor + 0.31, 0.005, Math.PI / 2, 0, 0, { shadow: false });
      b.box(shin, 0.17, 0.13, 0.27, boot, 0, floor + 0.065, -0.06, 0, 0, 0, { outline: 1.07 });
      b.box(shin, 0.19, 0.035, 0.3, sole, 0, floor + 0.0175, -0.07, 0, 0, 0, { shadow: true });
      for (let i = 0; i < 3; i++) {
        b.box(shin, 0.12, 0.016, 0.02, zToon('#C9B98F'), 0, floor + 0.17 + i * 0.045, -0.155 - i * 0.008, 0, 0, 0, { shadow: false });
      }
      if (side < 0) {
        // Left boot toe ripped open: exposed toes and a torn leather rim.
        b.sphere(shin, 0.082, bootDark, 0.0, floor + 0.075, -0.19, 0.95, 0.7, 0.6, { shadow: false });
        for (let i = 0; i < 3; i++) {
          b.sphere(shin, 0.034, i === 1 ? skinDark : skin, (i - 1) * 0.052, floor + 0.062, -0.225, 1.0, 0.95, 1.1, { shadow: false }, 7, 6);
        }
        b.torus(shin, 0.07, 0.022, boot, 0, floor + 0.085, -0.185, 0.25, 0, 0, { shadow: false });
      } else {
        b.sphere(shin, 0.075, boot, 0, floor + 0.065, -0.195, 1.0, 0.8, 0.7, { shadow: false });
      }
    }

    // ---- Torso: torn grey-brown shirt, exposed ribs, rope belt ----
    const ty = (worldY: number): number => worldY - c.hipY;
    b.sphere(this.torso, 1, shirt, 0, ty(1.0), 0.005, 0.3, 0.32, 0.205, { outline: 1.06 });
    // Pelvis / hips.
    b.sphere(this.torso, 1, pants, 0, ty(0.79), 0.01, 0.25, 0.15, 0.18, { outline: 1.06 });
    // Shirt hem tatters.
    for (let i = 0; i < 6; i++) {
      const x = -0.21 + i * 0.084;
      b.box(this.torso, 0.07, 0.11 + (i % 2) * 0.04, 0.035, shirtDark, x, ty(0.71), i % 2 === 0 ? -0.17 : 0.17, 0.08, 0, (i - 2.5) * 0.12, { shadow: false });
    }
    // Rope belt.
    const belt = b.torus(this.torso, 0.255, 0.03, rope, 0, ty(0.885), 0.0, Math.PI / 2, 0, 0, { outline: 1.06 }, 7, 14);
    belt.scale.set(1, 0.78, 1);
    this.addRopeKnot(this.torso, ty(0.88), -0.2, rope, 1);

    // Torn chest opening with ribs (front).
    b.sphere(this.torso, 1, skinDark, -0.01, ty(0.98), -0.19, 0.135, 0.2, 0.04, { shadow: false });
    for (let i = 0; i < 4; i++) {
      const yy = ty(0.89 + i * 0.062);
      b.capsuleBetween(this.torso, new THREE.Vector3(-0.085, yy, -0.222), new THREE.Vector3(0.062, yy + 0.008, -0.216), 0.015, bone, { shadow: false });
    }
    for (const [x, y, r] of [
      [-0.14, 1.09, 0.22],
      [-0.15, 0.92, -0.24],
      [0.105, 1.11, 0.2],
      [0.115, 0.9, -0.2],
    ] as const) {
      b.box(this.torso, 0.05, 0.13, 0.028, i0(x) ? shirt : shirtDark, x, ty(y), -0.212, 0.12, 0, r, { shadow: false });
    }
    // Shirt decal: buttons, pockets, tears and grime.
    b.plane(this.torso, 0.4, 0.47, clothFront, 0, ty(1.0), -0.209);
    // Shoulder tear on character's right (+X), exposing skin.
    b.sphere(this.torso, 0.07, skinDark, 0.3, ty(1.29), -0.03, 0.9, 0.9, 0.8, { shadow: false });
    b.box(this.torso, 0.09, 0.055, 0.09, shirtDark, 0.32, ty(1.34), -0.045, 0, 0, -0.5, { shadow: false });

    // Back: stitched patch + big tear with ribs.
    b.sphere(this.torso, 1, skinDark, -0.06, ty(1.0), 0.19, 0.12, 0.19, 0.04, { shadow: false });
    for (let i = 0; i < 3; i++) {
      const yy = ty(0.92 + i * 0.07);
      b.capsuleBetween(this.torso, new THREE.Vector3(-0.14, yy, 0.215), new THREE.Vector3(0.03, yy + 0.01, 0.21), 0.014, bone, { shadow: false });
    }
    b.box(this.torso, 0.13, 0.14, 0.03, shirtDark, 0.15, ty(0.98), 0.202, 0, 0, 0.14, { shadow: false });
    for (let i = 0; i < 3; i++) {
      b.box(this.torso, 0.1, 0.012, 0.02, zToon('#2A241D'), 0.15, ty(0.93 + i * 0.05), 0.218, 0, 0, 0.14, { shadow: false });
    }
    for (const [x, y, rz] of [
      [-0.19, 1.05, 0.3],
      [0.08, 0.9, -0.25],
      [0.06, 1.12, 0.28],
    ] as const) {
      b.box(this.torso, 0.06, 0.1, 0.025, shirtDark, x, ty(y), 0.198, 0, 0, rz, { shadow: false });
    }
    b.plane(this.torso, 0.4, 0.47, clothBack, 0, ty(1.0), 0.208, 0, Math.PI, 0);

    // Glowing green pustules: left shoulder/back cluster (+ drip).
    const spots = addPustules(
      b,
      this.torso,
      [
        { x: -0.29, y: ty(1.32), z: 0.0, r: 0.055 },
        { x: -0.24, y: ty(1.27), z: 0.09, r: 0.042 },
        { x: -0.15, y: ty(1.12), z: 0.19, r: 0.07 },
        { x: -0.05, y: ty(1.21), z: 0.205, r: 0.038 },
        { x: -0.2, y: ty(1.22), z: -0.1, r: 0.034 },
      ],
      '#E2FF00',
      '#F7FFC2',
    );
    this.pulseParts.push(...spots);
    this.b.cone(this.torso, 0.03, 0.12, zGlow('#E2FF00'), -0.15, ty(1.02), 0.2, Math.PI, 0, 0, { shadow: false });
    this.b.torus(this.torso, 0.04, 0.016, zGlow('#F2FF80'), -0.29, ty(1.325), 0.0, Math.PI / 2, 0, 0, { shadow: false });

    // ---- Arms (A-pose; left forearm bandaged) ----
    this.armL.position.set(-0.305, ty(1.29), 0.0);
    this.armR.position.set(0.305, ty(1.29), 0.0);
    this.addArm(this.armL, this.foreL, -1, {
      skin,
      skinDark,
      sleeve: shirt,
      upperLen: 0.26,
      foreLen: 0.26,
      upperR: 0.078,
      foreR: 0.068,
      sleeveLen: 0.1,
      bandage,
      handOpts: { palm: 0.072, claw: bone, fingerR: 0.023, fingerLen: 0.075 },
    });
    this.addArm(this.armR, this.foreR, 1, {
      skin,
      skinDark,
      sleeve: shirt,
      upperLen: 0.26,
      foreLen: 0.26,
      upperR: 0.078,
      foreR: 0.068,
      sleeveLen: 0.1,
      handOpts: { palm: 0.072, claw: bone, fingerR: 0.023, fingerLen: 0.075 },
    });
    // Ragged sleeve tear on the right shoulder.
    b.box(this.armR, 0.075, 0.07, 0.06, shirtDark, 0.03, -0.04, -0.07, 0.2, 0, 0.3, { shadow: false });

    // ---- Head: sickly grey-green, mismatched eyes, stitched brow, brown mop ----
    this.head.position.set(0, ty(1.61), -0.025);
    b.sphere(this.head, 0.245, skin, 0, 0, 0, 1.0, 1.04, 0.93, { outline: 1.065 });
    this.addFace('walker', 0.36, 0.38, -0.2205, -0.007);
    // Ears.
    for (const side of [-1, 1] as const) {
      b.sphere(this.head, 0.07, skinDark, side * 0.245, -0.005, 0.015, 0.5, 1.0, 0.78, { outline: 1.1 }, 8, 6);
    }
    // Mismatched eyes: character right (+X) milky and small; left (-X) wide and pale yellow.
    this.addEye(0.056, 0.022, -0.205, 0.043, '#E9E3CF', '#5C5A4A', 0.002);
    this.addEye(-0.056, 0.023, -0.205, 0.055, '#FFF2C8', '#2B2822', 0.003);
    // A slightly drooping heavy lid over the milky eye.
    b.sphere(this.head, 0.045, skinDark, 0.058, 0.068, -0.215, 1.05, 0.42, 0.5, { shadow: false }, 8, 5);
    // 3D teeth around the painted open mouth.
    for (let i = 0; i < 4; i++) {
      const x = -0.048 + i * 0.031;
      b.box(this.head, 0.021, 0.026 + (i % 2) * 0.007, 0.016, tooth, x, -0.062 - (i % 2) * 0.004, -0.236, 0.08, 0, (i - 1.5) * 0.08, { shadow: false });
    }
    for (let i = 0; i < 3; i++) {
      b.box(this.head, 0.02, 0.02, 0.014, tooth, -0.03 + i * 0.03, -0.112 + (i % 2) * 0.004, -0.233, -0.08, 0, 0, { shadow: false });
    }
    // Messy dark-brown hair cap + tufts + forehead strands.
    b.sphere(this.head, 0.255, hair, 0, 0.14, 0.025, 1.02, 0.72, 0.98, { outline: 1.07 });
    b.sphere(this.head, 0.235, hairDark, 0, 0.06, 0.1, 1.0, 0.85, 0.85, { outline: 1.06 });
    const tufts: Array<[number, number, number, number, number, number]> = [
      [-0.14, 0.24, -0.04, 0.16, -0.25, -0.35],
      [-0.05, 0.27, 0.02, 0.19, -0.1, -0.12],
      [0.06, 0.27, -0.02, 0.18, -0.2, 0.18],
      [0.15, 0.23, 0.0, 0.15, -0.15, 0.55],
      [-0.2, 0.17, 0.06, 0.13, 0.1, -0.8],
      [0.2, 0.16, 0.06, 0.13, 0.1, 0.85],
      [0.02, 0.2, 0.16, 0.16, 0.55, 0.05],
      [-0.1, 0.16, 0.17, 0.14, 0.7, -0.35],
      [0.14, 0.14, 0.16, 0.13, 0.65, 0.4],
      [-0.19, 0.21, -0.11, 0.12, -0.7, -0.55],
    ];
    for (const [x, y, z, h, rx, rz] of tufts) {
      b.cone(this.head, 0.052, h, (Math.abs(x) > 0.1 ? hairDark : hair), x, y, z, rx, 0, rz, { shadow: false }, 5);
    }
    // Forehead strands over the stitched brow.
    b.cone(this.head, 0.03, 0.13, hairDark, -0.08, 0.16, -0.18, -1.1, 0, -0.3, { shadow: false }, 5);
    b.cone(this.head, 0.026, 0.11, hairDark, 0.03, 0.17, -0.19, -1.15, 0, 0.2, { shadow: false }, 5);
    // Neck.
    b.cyl(this.torso, 0.085, 0.1, 0.1, skinDark, 0, ty(1.33), 0.01, 0, 0, 0, { shadow: false }, 8);
  }

  // -------------------------------------------------------------------------
  // RUNNER (~1.73 tall, head centre 1.50, thin, leaning forward)
  // -------------------------------------------------------------------------

  private buildRunner(): void {
    const b = this.b;
    const c = this.cfg;
    const skin = zToon('#93A486');
    const skinDark = zToon('#6C7D5F');
    const hair = zToon('#2C2520');
    const hairDark = zToon('#1F1A16');
    const tank = zToon('#FF2A85', { vibrant: true });
    const tankDark = zToon('#FF3B30', { vibrant: true });
    const shorts = zToon('#2E2D2F');
    const shortsDark = zToon('#1F1E20');
    const bandage = zToon('#D9CBA4');
    const sneaker = zToon('#6E655A');
    const sneakerDark = zToon('#443E37');
    const sole = zToon('#2A2521');
    const bone = zToon('#DCD2B4');
    const tooth = zToon('#E8DDBA');
    const orange = zGlow('#E2FF00');
    const orangeHot = zGlow('#F6FF9A');
    const clothFront = clothMaterial('runner-front');
    const clothBack = clothMaterial('runner-back');

    // ---- Thin, bony legs: shorts, bare thighs, shin wraps, sneakers ----
    const thighLen = 0.38;
    const shinLen = 0.3;
    const shinWorld = c.hipY - thighLen;
    const floor = -shinWorld;
    for (const side of [-1, 1] as const) {
      const leg = side < 0 ? this.legL : this.legR;
      const shin = side < 0 ? this.shinL : this.shinR;
      leg.position.set(side * 0.095, c.hipY, 0.01);
      // Ragged short leg.
      b.cyl(leg, 0.088, 0.082, 0.14, shorts, 0, -0.06, 0, 0, 0, 0, { outline: 1.08 }, 8);
      b.box(leg, 0.07, 0.06, 0.04, shortsDark, side * 0.05, -0.14, 0.04, 0.2, 0, side * 0.3, { shadow: false });
      b.capsuleBetween(leg, new THREE.Vector3(0, -0.08, 0), new THREE.Vector3(0, -thighLen, 0), 0.057, skin, { outline: 1.07 });
      // Bony knee knob.
      b.sphere(leg, 0.062, skinDark, 0, -thighLen, -0.02, 1.05, 1.05, 0.95, { shadow: false });
      shin.position.set(0, -thighLen, 0);
      b.capsuleBetween(shin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -shinLen, 0), 0.05, skin, { outline: 1.07 });
      // Shin bandage wraps.
      for (let i = 0; i < 3; i++) {
        b.cyl(shin, 0.058, 0.055, 0.055, bandage, 0, floor + 0.28 - i * 0.06, 0, 0, 0, 0.06 * (i % 2 === 0 ? 1 : -1), { shadow: false }, 8);
      }
      b.box(shin, 0.03, 0.12, 0.018, bandage, side * 0.07, floor + 0.25, -0.03, 0.15, 0, side * 0.3, { shadow: false });
      // Worn grey-brown sneakers + sole.
      b.box(shin, 0.14, 0.085, 0.25, sneaker, 0, floor + 0.055, -0.06, 0, 0, 0, { outline: 1.08 });
      b.box(shin, 0.155, 0.032, 0.27, sole, 0, floor + 0.016, -0.065, 0, 0, 0, { shadow: true });
      b.sphere(shin, 0.065, sneakerDark, 0, floor + 0.06, 0.055, 0.95, 0.85, 0.7, { shadow: false });
      for (let i = 0; i < 3; i++) {
        b.box(shin, 0.09, 0.014, 0.018, zToon('#C9B98F'), 0, floor + 0.1, -0.14 + i * 0.04, 0.25, 0, 0, { shadow: false });
      }
      if (side < 0) {
        // Left sneaker toe ripped open, toes showing.
        b.sphere(shin, 0.07, sneakerDark, 0, floor + 0.055, -0.185, 0.9, 0.65, 0.55, { shadow: false });
        for (let i = 0; i < 3; i++) {
          b.sphere(shin, 0.029, i === 1 ? skinDark : skin, (i - 1) * 0.044, floor + 0.045, -0.215, 1, 0.95, 1.1, { shadow: false }, 7, 6);
          b.sphere(shin, 0.022, bandage, (i - 1) * 0.044, floor + 0.055, -0.205, 1.1, 1, 0.8, { shadow: false }, 6, 5);
        }
      } else {
        b.sphere(shin, 0.06, sneaker, 0, floor + 0.055, -0.185, 1.0, 0.7, 0.8, { shadow: false });
      }
    }

    // ---- Torso: narrow, red/orange '27' tank, torn left abdomen/back with ribs ----
    const ty = (worldY: number): number => worldY - c.hipY;
    b.sphere(this.torso, 1, tank, 0, ty(0.99), 0.0, 0.205, 0.275, 0.148, { outline: 1.06 });
    b.sphere(this.torso, 1, shorts, 0, ty(0.77), 0.01, 0.19, 0.12, 0.145, { outline: 1.06 });
    // Torn tank hem strips.
    for (let i = 0; i < 5; i++) {
      const x = -0.14 + i * 0.07;
      b.box(this.torso, 0.055, 0.075 + (i % 2) * 0.03, 0.025, tankDark, x, ty(0.735), i % 2 === 0 ? -0.125 : 0.125, 0.08, 0, (i - 2) * 0.16, { shadow: false });
    }
    // Tank front/back decals ('27', torn edges, stains).
    b.plane(this.torso, 0.31, 0.42, clothFront, 0, ty(1.0), -0.151);
    b.plane(this.torso, 0.31, 0.42, clothBack, 0, ty(1.0), 0.151, 0, Math.PI, 0);
    // Exposed left abdomen with pale ribs (front; character left = -X).
    b.sphere(this.torso, 1, skinDark, -0.07, ty(0.87), -0.132, 0.095, 0.12, 0.035, { shadow: false });
    for (let i = 0; i < 3; i++) {
      const yy = ty(0.82 + i * 0.05);
      b.capsuleBetween(this.torso, new THREE.Vector3(-0.135, yy, -0.163), new THREE.Vector3(-0.01, yy + 0.008, -0.158), 0.012, bone, { shadow: false });
    }
    for (const [x, y, rz] of [
      [-0.17, 0.95, 0.35],
      [-0.02, 0.79, -0.3],
    ] as const) {
      b.box(this.torso, 0.045, 0.09, 0.022, tankDark, x, ty(y), -0.148, 0.1, 0, rz, { shadow: false });
    }
    // Torn back with ribs (character left = -X).
    b.sphere(this.torso, 1, skinDark, -0.05, ty(1.0), 0.132, 0.09, 0.14, 0.035, { shadow: false });
    for (let i = 0; i < 3; i++) {
      const yy = ty(0.92 + i * 0.06);
      b.capsuleBetween(this.torso, new THREE.Vector3(-0.11, yy, 0.162), new THREE.Vector3(0.01, yy + 0.01, 0.157), 0.012, bone, { shadow: false });
    }
    for (const [x, y, rz] of [
      [-0.14, 1.09, 0.35],
      [0.04, 0.86, -0.3],
    ] as const) {
      b.box(this.torso, 0.045, 0.085, 0.022, tankDark, x, ty(y), 0.148, 0.1, 0, rz, { shadow: false });
    }
    // Shoulder straps + neckline skin.
    for (const side of [-1, 1] as const) {
      b.capsuleBetween(this.torso, new THREE.Vector3(side * 0.12, ty(1.23), -0.075), new THREE.Vector3(side * 0.17, ty(1.26), 0.015), 0.04, tank, { outline: 1.08 });
    }
    b.sphere(this.torso, 1, skinDark, 0, ty(1.235), -0.02, 0.09, 0.06, 0.075, { shadow: false });
    // Orange veins on neck.
    b.capsuleBetween(this.torso, new THREE.Vector3(-0.075, ty(1.18), -0.09), new THREE.Vector3(-0.095, ty(1.3), -0.05), 0.009, orange, { shadow: false });
    b.capsuleBetween(this.torso, new THREE.Vector3(0.08, ty(1.19), -0.085), new THREE.Vector3(0.09, ty(1.31), -0.04), 0.008, orangeHot, { shadow: false });
    b.capsuleBetween(this.torso, new THREE.Vector3(-0.03, ty(1.2), -0.1), new THREE.Vector3(0.02, ty(1.07), -0.125), 0.008, orange, { shadow: false });
    // Small orange shoulder pustules.
    const spots = addPustules(
      b,
      this.torso,
      [
        { x: 0.255, y: ty(1.27), z: -0.03, r: 0.032 },
        { x: -0.25, y: ty(1.25), z: 0.02, r: 0.03 },
      ],
      '#E2FF00',
      '#F6FF9A',
    );
    this.pulseParts.push(...spots);

    // ---- Thin arms with glowing orange veins + bandages ----
    this.armL.position.set(-0.245, ty(1.22), 0.0);
    this.armR.position.set(0.245, ty(1.22), 0.0);
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      const fore = side < 0 ? this.foreL : this.foreR;
      b.sphere(arm, 0.068, skin, 0, 0.005, 0, 1, 0.95, 0.95, { outline: 1.08 }, 8, 6);
      b.capsuleBetween(arm, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.28, 0), 0.05, skin, { outline: 1.07 });
      b.capsuleBetween(arm, new THREE.Vector3(side * 0.03, -0.05, -0.04), new THREE.Vector3(side * 0.02, -0.24, -0.03), 0.007, side < 0 ? orange : orangeHot, { shadow: false });
      b.capsuleBetween(arm, new THREE.Vector3(side * -0.02, -0.1, 0.035), new THREE.Vector3(side * -0.01, -0.23, 0.03), 0.006, orange, { shadow: false });
      fore.position.set(0, -0.28, 0);
      b.capsuleBetween(fore, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.28, 0), 0.043, skin, { outline: 1.07 });
      b.capsuleBetween(fore, new THREE.Vector3(side * 0.02, -0.04, -0.03), new THREE.Vector3(side * 0.01, -0.22, -0.025), 0.006, orangeHot, { shadow: false });
      for (let i = 0; i < 3; i++) {
        b.cyl(fore, 0.05, 0.047, 0.048, bandage, 0, -0.07 - i * 0.058, 0, 0, 0, 0.06 * (i % 2 === 0 ? 1 : -1), { shadow: false }, 8);
      }
      b.box(fore, 0.026, 0.1, 0.016, bandage, -side * 0.055, -0.15, -0.03, 0.15, 0, side * 0.3, { shadow: false });
      const hand = b.group(fore, 0, -0.28, 0);
      this.addClawHand(hand, side, { palm: 0.056, skin, claw: bone, fingerR: 0.019, fingerLen: 0.07 });
    }
    // Ragged tank shoulder on the left.
    b.box(this.torso, 0.07, 0.05, 0.08, tankDark, -0.23, ty(1.29), -0.02, 0.15, 0, -0.45, { shadow: false });

    // ---- Head: thin grey-green, dark spiky hair, huge red manic eyes, roaring mouth ----
    this.head.position.set(0, ty(1.54), -0.03);
    b.sphere(this.head, 0.22, skin, 0, 0, 0, 0.94, 1.03, 0.92, { outline: 1.065 });
    this.addFace('runner', 0.32, 0.345, -0.198, -0.006);
    for (const side of [-1, 1] as const) {
      b.sphere(this.head, 0.06, skinDark, side * 0.215, -0.01, 0.015, 0.48, 1.0, 0.75, { outline: 1.1 }, 8, 6);
    }
    // Big glowing red eyes with tiny black pupils.
    this.addEye(0.05, 0.024, -0.184, 0.045, '#FF3B30', '#260A08', 0.001);
    this.addEye(-0.05, 0.024, -0.184, 0.045, '#FF3B30', '#260A08', 0.001);
    // 3D fangs for the roaring mouth.
    for (let i = 0; i < 4; i++) {
      const x = -0.038 + i * 0.025;
      b.cone(this.head, 0.011, 0.036 + (i === 0 || i === 3 ? 0.008 : 0), tooth, x, -0.087 + (i % 2) * 0.003, -0.213, Math.PI, 0, 0, { shadow: false }, 5);
    }
    for (let i = 0; i < 3; i++) {
      b.cone(this.head, 0.011, 0.032 + (i === 1 ? 0.008 : 0), tooth, -0.027 + i * 0.027, -0.112 - (i === 1 ? 0.004 : 0), -0.212, 0, 0, 0, { shadow: false }, 5);
    }
    // Spiky dark hair: cap + radish spikes.
    b.sphere(this.head, 0.225, hair, 0, 0.125, 0.025, 0.99, 0.82, 0.99, { outline: 1.07 });
    b.sphere(this.head, 0.205, hairDark, 0, 0.04, 0.085, 0.98, 0.9, 0.82, { outline: 1.06 });
    const spikes: Array<[number, number, number, number, number, number]> = [
      [-0.13, 0.2, -0.02, 0.2, -0.3, -0.45],
      [-0.04, 0.24, 0.02, 0.24, -0.1, -0.15],
      [0.07, 0.23, -0.01, 0.22, -0.2, 0.2],
      [0.15, 0.18, 0.02, 0.19, -0.15, 0.6],
      [-0.19, 0.14, 0.05, 0.17, 0.1, -0.85],
      [0.2, 0.12, 0.06, 0.16, 0.15, 0.9],
      [-0.07, 0.17, 0.15, 0.19, 0.55, -0.2],
      [0.08, 0.16, 0.16, 0.18, 0.55, 0.3],
      [-0.17, 0.11, 0.14, 0.15, 0.75, -0.55],
      [0.16, 0.1, 0.13, 0.14, 0.75, 0.6],
    ];
    for (const [x, y, z, h, rx, rz] of spikes) {
      b.cone(this.head, 0.05, h, Math.abs(x) > 0.1 ? hairDark : hair, x, y, z, rx, 0, rz, { outline: 1.1 }, 5);
    }
    // Forehead spikes over the brow.
    b.cone(this.head, 0.032, 0.12, hairDark, -0.07, 0.15, -0.165, -1.15, 0, -0.3, { shadow: false }, 5);
    b.cone(this.head, 0.028, 0.11, hairDark, 0.025, 0.16, -0.17, -1.2, 0, 0.25, { shadow: false }, 5);
    b.cyl(this.torso, 0.06, 0.07, 0.09, skinDark, 0, ty(1.24), 0.0, 0, 0, 0, { shadow: false }, 8);
  }

  // -------------------------------------------------------------------------
  // SPITTER (~1.9 tall, head centre 1.62, hunched, glowing acid sac)
  // -------------------------------------------------------------------------

  private buildSpitter(): void {
    const b = this.b;
    const c = this.cfg;
    const skin = zToon('#A9B392');
    const skinDark = zToon('#7E8A68');
    const hair = zToon('#463F33');
    const pants = zToon('#3D4036');
    const pantsDark = zToon('#282A23');
    const boot = zToon('#5C4A38');
    const bootDark = zToon('#3A2D20');
    const sole = zToon('#221C16');
    const bone = zToon('#D9CFAF');
    const tooth = zToon('#E4D9B3');
    const acid = zGlow('#C9FF2E');
    const acidBright = zGlow('#E8FF9E');
    const acidDeep = zGlow('#A8D900');
    const acidSoft = zGlow('#D4FF66', 0.26, true);
    const apronMat = clothMaterial('spitter-apron');
    const strapMat = zToon('#9E8C46');

    // ---- Legs / dark torn pants / worn boots ----
    const thighLen = 0.4;
    const shinLen = 0.32;
    const shinWorld = c.hipY - thighLen;
    const floor = -shinWorld;
    for (const side of [-1, 1] as const) {
      const leg = side < 0 ? this.legL : this.legR;
      const shin = side < 0 ? this.shinL : this.shinR;
      leg.position.set(side * 0.16, c.hipY, 0.01);
      b.capsuleBetween(leg, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -thighLen, 0), 0.1, pants, { outline: 1.07 });
      b.sphere(leg, 0.08, skinDark, side * 0.012, -thighLen + 0.01, -0.082, 1.05, 1.0, 0.5, { shadow: false });
      b.box(leg, 0.14, 0.06, 0.05, pantsDark, side * 0.012, -thighLen + 0.08, -0.092, 0.25, 0, side * 0.12, { shadow: false });
      b.box(leg, 0.11, 0.065, 0.045, pantsDark, side * 0.02, -thighLen - 0.065, -0.09, -0.3, 0, side * -0.2, { shadow: false });
      shin.position.set(0, -thighLen, 0);
      b.capsuleBetween(shin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -shinLen, 0), 0.088, pants, { outline: 1.07 });
      b.capsule(shin, 0.1, 0.09, boot, 0, floor + 0.21, 0.005, 0, 0, 0, { outline: 1.08 });
      b.torus(shin, 0.105, 0.026, bootDark, 0, floor + 0.335, 0.005, Math.PI / 2, 0, 0, { shadow: false });
      b.box(shin, 0.18, 0.14, 0.28, boot, 0, floor + 0.07, -0.06, 0, 0, 0, { outline: 1.07 });
      b.box(shin, 0.195, 0.035, 0.31, sole, 0, floor + 0.0175, -0.07, 0, 0, 0, { shadow: true });
      for (let i = 0; i < 3; i++) {
        b.box(shin, 0.13, 0.016, 0.02, zToon('#C2B184'), 0, floor + 0.18 + i * 0.045, -0.16 - i * 0.008, 0, 0, 0, { shadow: false });
      }
      b.sphere(shin, 0.078, boot, 0, floor + 0.07, -0.2, 1.0, 0.8, 0.7, { shadow: false });
    }

    // ---- Hunched torso, dirty-yellow apron with back bow, acid sac ----
    const ty = (worldY: number): number => worldY - c.hipY;
    b.sphere(this.torso, 1, skin, 0, ty(1.06), 0.005, 0.3, 0.32, 0.21, { outline: 1.06 });
    b.sphere(this.torso, 1, skinDark, 0, ty(0.86), 0.02, 0.29, 0.2, 0.21, { outline: 1.06 });
    b.sphere(this.torso, 1, pants, 0, ty(0.8), 0.01, 0.26, 0.15, 0.19, { outline: 1.06 });

    // Apron panel with jagged hem (textured, extruded).
    const apron = new THREE.Shape();
    apron.moveTo(-0.21, 0.48);
    apron.lineTo(0.21, 0.48);
    apron.lineTo(0.255, 0.22);
    apron.lineTo(0.24, -0.08);
    apron.lineTo(0.31, -0.3);
    apron.lineTo(0.27, -0.44);
    apron.lineTo(0.2, -0.37);
    apron.lineTo(0.13, -0.46);
    apron.lineTo(0.06, -0.38);
    apron.lineTo(0.0, -0.47);
    apron.lineTo(-0.07, -0.38);
    apron.lineTo(-0.14, -0.46);
    apron.lineTo(-0.21, -0.37);
    apron.lineTo(-0.29, -0.43);
    apron.lineTo(-0.3, -0.3);
    apron.lineTo(-0.25, -0.1);
    apron.lineTo(-0.255, 0.22);
    apron.closePath();
    b.shape(this.torso, 'spitter-apron', apron, 0.035, apronMat, 0, 0, -0.243, 0, 0, 0, [-0.33, 0.33, -0.48, 0.49], { outline: 1.045 });
    // Apron neck straps (front over shoulders + back cross) and waist tie.
    for (const side of [-1, 1] as const) {
      b.capsuleBetween(this.torso, new THREE.Vector3(side * 0.13, ty(1.27), -0.255), new THREE.Vector3(side * 0.16, ty(1.35), -0.1), 0.022, strapMat, { outline: 1.1 });
      b.capsuleBetween(this.torso, new THREE.Vector3(side * 0.16, ty(1.35), -0.1), new THREE.Vector3(side * 0.11, ty(1.3), 0.16), 0.022, strapMat, { outline: 1.1 });
    }
    const waistTie = b.torus(this.torso, 0.29, 0.02, strapMat, 0, ty(0.92), 0.01, Math.PI / 2, 0, 0, { shadow: false }, 6, 12);
    waistTie.scale.set(1, 0.76, 1);
    // Back bow/knot (apron ties at the back).
    b.sphere(this.torso, 0.045, strapMat, 0, ty(0.94), 0.215, 1.2, 0.9, 0.7, { outline: 1.09 }, 8, 6);
    for (const side of [-1, 1] as const) {
      b.torus(this.torso, 0.055, 0.017, strapMat, side * 0.075, ty(0.95), 0.22, 0.2, side * 0.4, side * 0.5, { shadow: false });
      b.capsule(this.torso, 0.018, 0.13, strapMat, side * 0.05, ty(0.86), 0.225, 0.12, 0, side * 0.32, { shadow: false });
    }

    // ---- Acid sac: the ranged-threat focal point (glowing green cluster + drips) ----
    this.sacGroup = b.group(this.torso, 0, ty(1.19), -0.255);
    const sac = this.sacGroup;
    const sacSpheres: Array<[number, number, number, number, number, number, number]> = [
      // x, y, z, r, sx, sy, sz
      [0.0, 0.19, 0.0, 0.12, 1.0, 0.95, 0.9],
      [0.0, 0.06, -0.03, 0.175, 1.0, 1.0, 0.92],
      [-0.155, 0.07, 0.005, 0.135, 1.0, 0.95, 0.9],
      [0.16, 0.09, 0.0, 0.14, 1.0, 0.95, 0.9],
      [0.03, -0.085, -0.01, 0.15, 1.0, 0.9, 0.9],
      [-0.09, -0.03, 0.02, 0.1, 1.0, 1.0, 0.9],
      [0.18, 0.0, -0.02, 0.085, 1.0, 1.0, 0.9],
      [0.0, 0.3, 0.015, 0.085, 1.0, 0.95, 0.9],
    ];
    for (let i = 0; i < sacSpheres.length; i++) {
      const [x, y, z, r, sx, sy, sz] = sacSpheres[i];
      const mat = i % 3 === 0 ? acidBright : i % 3 === 1 ? acid : acidDeep;
      b.sphere(sac, r, mat, x, y, z, sx, sy, sz, i < 5 ? { outline: 1.05 } : { shadow: false }, 12, 9);
    }
    // Bright inner cores + soft additive halos.
    b.sphere(sac, 0.075, acidBright, -0.02, 0.11, -0.135, 1, 1.2, 0.55, { shadow: false }, 8, 6);
    b.sphere(sac, 0.055, acidBright, 0.11, 0.02, -0.12, 1, 1.2, 0.5, { shadow: false }, 8, 6);
    b.sphere(sac, 0.27, acidSoft, 0.0, 0.06, -0.02, 1.05, 1.0, 0.95, { shadow: false }, 12, 9);
    b.sphere(sac, 0.2, acidSoft, 0.0, 0.25, 0.0, 1, 0.9, 0.9, { shadow: false }, 10, 8);
    // Hanging acid drips (cones) and droplets.
    const drips: Array<[number, number, number, number, number]> = [
      [-0.13, -0.17, 0.02, 0.035, 0.16],
      [0.06, -0.2, 0.0, 0.042, 0.24],
      [0.17, -0.13, -0.01, 0.028, 0.13],
      [-0.03, -0.24, 0.015, 0.032, 0.2],
      [-0.21, -0.05, 0.0, 0.024, 0.11],
    ];
    for (const [x, y, z, r, h] of drips) {
      b.cone(sac, r, h, zGlow('#C9FF2E'), x, y - h / 2, z, Math.PI, 0, 0, { shadow: false }, 6);
      b.sphere(sac, r * 0.9, acidBright, x, y - h - r * 0.3, z, 1, 1.2, 1, { shadow: false }, 6, 5);
    }

    // Acid blobs / drips on the apron front (3D over the texture).
    const apronBlobs = addPustules(
      b,
      this.torso,
      [
        { x: -0.1, y: ty(1.07), z: -0.283, r: 0.05 },
        { x: 0.12, y: ty(0.95), z: -0.285, r: 0.058 },
        { x: 0.0, y: ty(0.78), z: -0.285, r: 0.042 },
        { x: -0.18, y: ty(0.8), z: -0.26, r: 0.034 },
      ],
      '#C9FF2E',
      '#D6FFA0',
    );
    this.pulseParts.push(...apronBlobs);
    b.cone(this.torso, 0.03, 0.14, acid, 0.12, ty(0.83), -0.29, Math.PI, 0, 0, { shadow: false }, 6);
    b.cone(this.torso, 0.024, 0.1, acid, -0.1, ty(0.98), -0.29, Math.PI, 0, 0, { shadow: false }, 6);

    // Shoulder / back pustules.
    const spots = addPustules(
      b,
      this.torso,
      [
        { x: -0.32, y: ty(1.34), z: -0.02, r: 0.052 },
        { x: 0.34, y: ty(1.32), z: -0.03, r: 0.05 },
        { x: -0.3, y: ty(1.35), z: 0.1, r: 0.04 },
        { x: 0.25, y: ty(1.29), z: 0.14, r: 0.046 },
        { x: 0.0, y: ty(1.09), z: 0.21, r: 0.06 },
        { x: -0.11, y: ty(1.21), z: 0.2, r: 0.05 },
        { x: 0.14, y: ty(1.18), z: 0.2, r: 0.04 },
      ],
      '#E2FF00',
      '#F7FFC2',
    );
    this.pulseParts.push(...spots);
    b.cone(this.torso, 0.028, 0.12, acid, 0.0, ty(0.97), 0.215, Math.PI, 0, 0, { shadow: false }, 6);
    b.cone(this.torso, 0.026, 0.14, acid, -0.11, ty(1.1), 0.205, Math.PI, 0, 0, { shadow: false }, 6);

    // ---- Bare arms, long claws with glowing green fingertips ----
    this.armL.position.set(-0.335, ty(1.31), 0.0);
    this.armR.position.set(0.335, ty(1.31), 0.0);
    this.addArm(this.armL, this.foreL, -1, {
      skin,
      skinDark,
      upperLen: 0.25,
      foreLen: 0.25,
      upperR: 0.082,
      foreR: 0.07,
      handOpts: { palm: 0.075, claw: bone, fingerR: 0.024, fingerLen: 0.085, acid },
    });
    this.addArm(this.armR, this.foreR, 1, {
      skin,
      skinDark,
      upperLen: 0.25,
      foreLen: 0.25,
      upperR: 0.082,
      foreR: 0.07,
      handOpts: { palm: 0.075, claw: bone, fingerR: 0.024, fingerLen: 0.085, acid },
    });

    // ---- Head: pale, near-bald, glowing yellow-green eyes, drooling maw ----
    this.head.position.set(0, ty(1.64), -0.035);
    b.sphere(this.head, 0.24, skin, 0, 0, 0, 1.0, 1.04, 0.93, { outline: 1.065 });
    this.addFace('spitter', 0.35, 0.37, -0.216, -0.007);
    for (const side of [-1, 1] as const) {
      b.sphere(this.head, 0.068, skinDark, side * 0.24, -0.005, 0.015, 0.5, 1.0, 0.76, { outline: 1.1 }, 8, 6);
    }
    this.addEye(0.055, 0.024, -0.2, 0.047, '#E2FF00', '#1E2A12', 0.002);
    this.addEye(-0.055, 0.024, -0.2, 0.047, '#E2FF00', '#1E2A12', 0.002);
    // Drooling mouth: 3D teeth + acid drool strand.
    for (let i = 0; i < 4; i++) {
      b.box(this.head, 0.019, 0.024, 0.014, tooth, -0.04 + i * 0.027, -0.083 - (i % 2) * 0.004, -0.232, 0.08, 0, (i - 1.5) * 0.08, { shadow: false });
    }
    for (let i = 0; i < 3; i++) {
      b.box(this.head, 0.018, 0.018, 0.013, tooth, -0.025 + i * 0.026, -0.112 + (i % 2) * 0.003, -0.23, -0.08, 0, 0, { shadow: false });
    }
    b.capsuleBetween(this.head, new THREE.Vector3(0.055, -0.1, -0.23), new THREE.Vector3(0.075, -0.24, -0.16), 0.014, acidBright, { shadow: false });
    b.sphere(this.head, 0.026, acid, 0.078, -0.27, -0.15, 1, 1.3, 1, { shadow: false }, 7, 6);
    b.capsuleBetween(this.head, new THREE.Vector3(-0.04, -0.11, -0.23), new THREE.Vector3(-0.055, -0.2, -0.18), 0.01, acid, { shadow: false });
    // Few scraggly hairs on the bald crown/back.
    const hairs: Array<[number, number, number, number, number, number]> = [
      [-0.07, 0.23, 0.0, 0.14, -0.35, -0.4],
      [0.02, 0.245, 0.02, 0.16, -0.1, 0.1],
      [0.1, 0.22, 0.02, 0.13, -0.2, 0.5],
      [-0.14, 0.19, 0.06, 0.11, 0.05, -0.8],
      [0.15, 0.18, 0.07, 0.12, 0.1, 0.85],
      [0.0, 0.2, 0.17, 0.12, 0.55, 0.05],
      [-0.09, 0.15, 0.18, 0.1, 0.7, -0.4],
    ];
    for (const [x, y, z, h, rx, rz] of hairs) {
      b.cone(this.head, 0.014, h, hair, x, y, z, rx, 0, rz, { shadow: false }, 4);
    }
    // Acid burns on the scalp.
    b.sphere(this.head, 0.035, acid, 0.1, 0.16, -0.09, 1.2, 0.6, 1, { shadow: false }, 6, 5);
    b.sphere(this.head, 0.028, acid, -0.12, 0.12, -0.06, 1.1, 0.6, 1, { shadow: false }, 6, 5);
    // Empty projectile origin just in front of the mouth.
    this.acidOrigin = new THREE.Object3D();
    this.acidOrigin.position.set(0, -0.13, -0.34);
    this.head.add(this.acidOrigin);
    // Neck.
    b.cyl(this.torso, 0.085, 0.1, 0.1, skinDark, 0, ty(1.37), -0.01, 0, 0, 0, { shadow: false }, 8);
  }

  // -------------------------------------------------------------------------
  // BUTCHER / BRUTE (~2.92 tall, head centre 2.50, huge inverted-triangle boss)
  // -------------------------------------------------------------------------

  private buildBrute(): void {
    const b = this.b;
    const c = this.cfg;
    const skin = zToon('#8C9B70');
    const skinDark = zToon('#66744E');
    const pants = zToon('#3A3632');
    const pantsDark = zToon('#262320');
    const boot = zToon('#4B3828');
    const bootDark = zToon('#302419');
    const sole = zToon('#1F1A15');
    const leather = zToon('#6E5338');
    const leatherDark = zToon('#4A3726');
    const metal = zToon('#7C8282');
    const metalLight = zToon('#A7ADAB');
    const rope = zToon('#B08A52');
    const tooth = zToon('#E6D9B4');
    const chainColor = '#4A4C50';
    const apronMat = clothMaterial('brute-apron');

    // ---- Huge legs, dark torn pants, heavy steel-toe boots ----
    const thighLen = 0.54;
    const shinLen = 0.4;
    const shinWorld = c.hipY - thighLen;
    const floor = -shinWorld;
    for (const side of [-1, 1] as const) {
      const leg = side < 0 ? this.legL : this.legR;
      const shin = side < 0 ? this.shinL : this.shinR;
      leg.position.set(side * 0.3, c.hipY, 0.02);
      b.capsuleBetween(leg, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -thighLen, 0), 0.19, pants, { outline: 1.06 });
      // Torn knee with exposed skin.
      b.sphere(leg, 0.115, skinDark, side * 0.015, -thighLen + 0.02, -0.15, 1.1, 1.0, 0.55, { shadow: false });
      b.box(leg, 0.2, 0.07, 0.07, pantsDark, side * 0.015, -thighLen + 0.12, -0.17, 0.25, 0, side * 0.12, { shadow: false });
      b.box(leg, 0.16, 0.075, 0.06, pantsDark, side * 0.03, -thighLen - 0.1, -0.165, -0.3, 0, side * -0.2, { shadow: false });
      shin.position.set(0, -thighLen, 0);
      b.capsuleBetween(shin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -shinLen, 0), 0.17, pants, { outline: 1.06 });
      // Boot shaft + cuff + massive foot + thick sole + steel toe.
      b.capsule(shin, 0.21, 0.1, boot, 0, floor + 0.34, 0.01, 0, 0, 0, { outline: 1.06 });
      b.torus(shin, 0.215, 0.036, bootDark, 0, floor + 0.47, 0.01, Math.PI / 2, 0, 0, { shadow: false });
      b.box(shin, 0.34, 0.15, 0.46, boot, 0, floor + 0.075, -0.08, 0, 0, 0, { outline: 1.06 });
      b.box(shin, 0.36, 0.045, 0.5, sole, 0, floor + 0.0225, -0.09, 0, 0, 0, { shadow: true });
      // Steel toe cap.
      b.sphere(shin, 0.12, metal, 0, floor + 0.08, -0.29, 1.25, 0.72, 0.62, { outline: 1.07 }, 10, 7);
      b.box(shin, 0.3, 0.06, 0.1, metalLight, 0, floor + 0.11, -0.31, 0.2, 0, 0, { shadow: false });
      // Boot straps.
      for (let i = 0; i < 2; i++) {
        b.box(shin, 0.34, 0.035, 0.05, leatherDark, 0, floor + 0.15 + i * 0.09, -0.25 - i * 0.02, 0, 0, 0, { shadow: false });
        b.box(shin, 0.05, 0.065, 0.06, metal, side * 0.01, floor + 0.15 + i * 0.09, -0.27 - i * 0.02, 0, 0, 0, { shadow: false });
      }
    }

    // ---- Massive torso: inverted triangle, huge shoulders/traps, heavy belly ----
    const ty = (worldY: number): number => worldY - c.hipY;
    b.sphere(this.torso, 1, pants, 0, ty(1.13), 0.02, 0.44, 0.33, 0.35, { outline: 1.06 });
    b.sphere(this.torso, 1, skin, 0, ty(1.43), 0.0, 0.49, 0.4, 0.37, { outline: 1.055 });
    b.sphere(this.torso, 1, skin, 0, ty(1.76), 0.0, 0.53, 0.46, 0.37, { outline: 1.055 });
    // Lats / back mass.
    for (const side of [-1, 1] as const) {
      b.sphere(this.torso, 1, skin, side * 0.42, ty(1.74), 0.2, 0.26, 0.34, 0.27, { outline: 1.055 });
      b.sphere(this.torso, 1, skinDark, side * 0.44, ty(1.52), 0.13, 0.24, 0.3, 0.26, { outline: 1.055 });
      // Pecs.
      b.sphere(this.torso, 1, skin, side * 0.22, ty(1.93), -0.29, 0.25, 0.2, 0.17, { outline: 1.055 });
      // Traps.
      b.sphere(this.torso, 1, skin, side * 0.3, ty(2.33), 0.07, 0.29, 0.25, 0.33, { outline: 1.05 });
      // Huge deltoids.
      b.sphere(this.torso, 0.315, skin, side * 0.64, ty(2.06), 0.0, 1.0, 0.96, 1.0, { outline: 1.05 });
    }
    // Upper-back hump / neck mass, rising just past the crown (total ~2.9-2.94).
    b.sphere(this.torso, 1, skin, 0, ty(2.63), 0.26, 0.38, 0.23, 0.3, { outline: 1.05 });
    b.sphere(this.torso, 1, skinDark, 0, ty(2.51), 0.19, 0.3, 0.22, 0.28, { outline: 1.05 });
    b.sphere(this.torso, 1, skin, 0, ty(2.5), 0.02, 0.32, 0.24, 0.3, { outline: 1.05 });
    // Neck.
    b.capsuleBetween(this.torso, new THREE.Vector3(0, ty(2.32), 0.02), new THREE.Vector3(0, ty(2.47), -0.06), 0.2, skinDark, { outline: 1.06 });

    // Body scars and stitching.
    for (const [x, y, z] of [
      [-0.34, 2.12, -0.28],
      [0.3, 2.24, -0.27],
      [0.42, 1.9, -0.31],
    ] as const) {
      b.capsuleBetween(this.torso, new THREE.Vector3(x - 0.07, ty(y), z), new THREE.Vector3(x + 0.07, ty(y + 0.04), z), 0.014, zToon('#3B3328'), { shadow: false });
      b.capsuleBetween(this.torso, new THREE.Vector3(x - 0.07, ty(y), z), new THREE.Vector3(x + 0.07, ty(y + 0.04), z), 0.014, zToon('#3B3328'), { shadow: false });
    }

    // ---- Bloodied canvas apron, neck straps, buckles, chest meat hook ----
    const apron = new THREE.Shape();
    apron.moveTo(-0.34, 1.02);
    apron.lineTo(0.34, 1.02);
    apron.lineTo(0.4, 0.62);
    apron.lineTo(0.37, 0.2);
    apron.lineTo(0.46, -0.14);
    apron.lineTo(0.44, -0.46);
    apron.lineTo(0.34, -0.36);
    apron.lineTo(0.25, -0.5);
    apron.lineTo(0.14, -0.4);
    apron.lineTo(0.03, -0.52);
    apron.lineTo(-0.08, -0.4);
    apron.lineTo(-0.19, -0.5);
    apron.lineTo(-0.3, -0.36);
    apron.lineTo(-0.42, -0.46);
    apron.lineTo(-0.44, -0.16);
    apron.lineTo(-0.36, 0.2);
    apron.lineTo(-0.4, 0.62);
    apron.closePath();
    b.shape(this.torso, 'brute-apron', apron, 0.045, apronMat, 0, 0, -0.405, 0, 0, 0, [-0.48, 0.48, -0.52, 1.03], { outline: 1.035 });
    // Apron neck straps over the traps to the back; buckles.
    for (const side of [-1, 1] as const) {
      b.capsuleBetween(this.torso, new THREE.Vector3(side * 0.21, ty(2.04), -0.41), new THREE.Vector3(side * 0.31, ty(2.2), -0.14), 0.034, leather, { outline: 1.08 });
      b.capsuleBetween(this.torso, new THREE.Vector3(side * 0.31, ty(2.2), -0.14), new THREE.Vector3(side * 0.3, ty(2.08), 0.3), 0.034, leather, { outline: 1.08 });
      b.box(this.torso, 0.075, 0.075, 0.035, metal, side * 0.22, ty(2.0), -0.435, 0.05, 0, side * 0.12, { outline: 1.08 });
    }
    // Center harness bar + chest meat hook hanging from it.
    b.capsuleBetween(this.torso, new THREE.Vector3(-0.22, ty(1.98), -0.43), new THREE.Vector3(0.22, ty(1.98), -0.43), 0.03, leatherDark, { outline: 1.08 });
    addChain(b, this.torso, [
      [0.09, ty(1.97), -0.455],
      [0.09, ty(1.88), -0.47],
      [0.1, ty(1.8), -0.46],
    ], { linkRadius: 0.035, tube: 0.012, count: 3, color: chainColor });
    addHook(b, this.torso, 0.1, ty(1.81), -0.465, 0.9, 0.1, 0.25, 0.1, '#8A8F90');

    // ---- Rope belt + waist chain + pouches ----
    const belt = b.torus(this.torso, 0.47, 0.044, rope, 0, ty(1.33), 0.0, Math.PI / 2, 0, 0, { outline: 1.05 }, 7, 14);
    belt.scale.set(1, 0.79, 1);
    this.addRopeKnot(this.torso, ty(1.32), -0.39, rope, 1.5);
    addChain(b, this.torso, [
      [0.44, ty(1.33), -0.13],
      [0.3, ty(1.29), -0.36],
      [0.02, ty(1.27), -0.4],
      [-0.28, ty(1.29), -0.37],
      [-0.45, ty(1.33), -0.14],
    ], { linkRadius: 0.042, tube: 0.014, count: 8, color: chainColor, shadow: true });

    // ---- Heavy iron chains: chest diagonal, back X, left arm ----
    addChain(b, this.torso, [
      [0.42, ty(2.14), -0.35],
      [0.32, ty(2.04), -0.45],
      [0.12, ty(1.86), -0.475],
      [-0.14, ty(1.66), -0.475],
      [-0.36, ty(1.47), -0.44],
      [-0.45, ty(1.38), -0.36],
    ], { linkRadius: 0.05, tube: 0.017, count: 11, color: chainColor, shadow: true });
    addChain(b, this.torso, [
      [0.42, ty(2.16), 0.32],
      [0.2, ty(1.98), 0.44],
      [0.0, ty(1.78), 0.47],
      [-0.24, ty(1.56), 0.43],
      [-0.45, ty(1.38), 0.34],
    ], { linkRadius: 0.048, tube: 0.016, count: 9, color: chainColor, shadow: true });
    addChain(b, this.torso, [
      [-0.42, ty(2.16), 0.32],
      [-0.2, ty(1.98), 0.44],
      [0.0, ty(1.78), 0.47],
      [0.24, ty(1.56), 0.43],
      [0.45, ty(1.38), 0.34],
    ], { linkRadius: 0.048, tube: 0.016, count: 9, color: chainColor, shadow: true });

    // ---- Glowing yellow-green back/shoulder pustules (some on the hump) ----
    const spots = addPustules(
      b,
      this.torso,
      [
        { x: 0.36, y: ty(2.18), z: 0.26, r: 0.075 },
        { x: -0.35, y: ty(2.19), z: 0.25, r: 0.07 },
        { x: 0.0, y: ty(2.67), z: 0.42, r: 0.065 },
        { x: 0.22, y: ty(2.42), z: 0.4, r: 0.06 },
        { x: -0.2, y: ty(2.45), z: 0.39, r: 0.055 },
        { x: 0.26, y: ty(1.94), z: 0.4, r: 0.05 },
        { x: -0.3, y: ty(1.9), z: 0.38, r: 0.045 },
        { x: 0.5, y: ty(2.18), z: 0.08, r: 0.05 },
        { x: -0.5, y: ty(2.15), z: 0.1, r: 0.048 },
      ],
      '#E2FF00',
      '#F7FFC2',
    );
    this.pulseParts.push(...spots);
    b.sphere(this.torso, 0.07, zGlow('#D4FF66', 0.24, true), 0.36, ty(2.18), 0.27, 1.4, 1.4, 1.4, { shadow: false }, 10, 8);
    b.sphere(this.torso, 0.065, zGlow('#D4FF66', 0.24, true), 0.0, ty(2.67), 0.44, 1.4, 1.4, 1.4, { shadow: false }, 10, 8);

    // ---- Huge arms, spiked bracers, fists, left-arm chain ----
    this.armL.position.set(-0.64, ty(2.05), 0.0);
    this.armR.position.set(0.64, ty(2.05), 0.0);
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      const fore = side < 0 ? this.foreL : this.foreR;
      // Upper arm (bicep/tricep mass).
      b.capsuleBetween(arm, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.44, 0), 0.185, skin, { outline: 1.06 });
      b.sphere(arm, 0.2, skin, side * 0.02, -0.2, -0.08, 0.9, 1.15, 0.85, { outline: 1.06 });
      fore.position.set(0, -0.44, 0);
      // Forearm (massive).
      b.capsuleBetween(fore, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.42, 0), 0.17, skin, { outline: 1.06 });
      b.sphere(fore, 0.185, skin, 0, -0.16, -0.03, 0.95, 1.2, 0.95, { outline: 1.06 });
      // Spiked leather/metal bracer.
      b.cyl(fore, 0.195, 0.2, 0.17, leather, 0, -0.27, 0, 0, 0, 0, { outline: 1.07 }, 10);
      b.cyl(fore, 0.205, 0.205, 0.055, metal, 0, -0.22, 0, 0, 0, 0, { outline: 1.07 }, 10);
      b.cyl(fore, 0.203, 0.203, 0.05, metal, 0, -0.32, 0, 0, 0, 0, { outline: 1.07 }, 10);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        const sx = Math.sin(a) * 0.2;
        const sz = Math.cos(a) * 0.2;
        b.cone(fore, 0.04, 0.14, metalLight, sx * 1.1, -0.27, sz * 1.1, Math.PI / 2, a, 0, { outline: 1.1 }, 5);
      }
      // Big fist: palm, knuckles, fingers, thumb.
      const hand = b.group(fore, 0, -0.44, 0);
      b.sphere(hand, 0.2, skin, 0, -0.09, 0, 1.05, 0.98, 1.0, { outline: 1.06 }, 12, 9);
      for (let i = 0; i < 4; i++) {
        const fx = -0.13 + i * 0.087;
        b.sphere(hand, 0.068, skinDark, fx, -0.12, -0.15, 1.0, 0.95, 1.0, { shadow: false }, 7, 6);
        b.capsuleBetween(hand, new THREE.Vector3(fx, -0.2, -0.11), new THREE.Vector3(fx, -0.28, -0.2), 0.055, skin, { shadow: false });
      }
      b.capsuleBetween(hand, new THREE.Vector3(-side * 0.18, -0.08, -0.06), new THREE.Vector3(-side * 0.25, -0.2, -0.16), 0.058, skin, { shadow: false });
      b.sphere(hand, 0.08, skin, -side * 0.1, -0.05, -0.19, 1, 0.9, 0.9, { shadow: false }, 7, 6);
      // Scar/stitch on the right shoulder.
      if (side > 0) {
        b.capsuleBetween(arm, new THREE.Vector3(0.02, -0.12, -0.17), new THREE.Vector3(0.12, -0.28, -0.16), 0.014, zToon('#3B3328'), { shadow: false });
        b.capsuleBetween(arm, new THREE.Vector3(0.07, -0.16, -0.175), new THREE.Vector3(0.08, -0.24, -0.17), 0.014, zToon('#3B3328'), { shadow: false });
      }
    }
    // Chain wrapped around the character's left arm (-X).
    addChain(b, this.armL, [
      [-0.19, -0.12, 0.08],
      [-0.22, -0.22, 0.02],
      [-0.2, -0.34, -0.07],
      [-0.12, -0.44, -0.08],
    ], { linkRadius: 0.045, tube: 0.015, count: 5, color: chainColor, shadow: true });
    addChain(b, this.foreL, [
      [-0.17, -0.05, 0.1],
      [-0.2, -0.14, 0.02],
      [-0.18, -0.22, -0.08],
    ], { linkRadius: 0.04, tube: 0.014, count: 3, color: chainColor, shadow: true });

    // ---- Cleaver on right hip (+X), hook on left hip (-X) ----
    this.cleaverSocket = new THREE.Object3D();
    this.cleaverSocket.position.set(0.53, ty(1.33), -0.2);
    this.torso.add(this.cleaverSocket);
    addChain(b, this.torso, [
      [0.42, ty(1.33), -0.21],
      [0.49, ty(1.24), -0.22],
      [0.53, ty(1.2), -0.21],
    ], { linkRadius: 0.035, tube: 0.012, count: 3, color: chainColor });
    addCleaver(b, this.torso, 0.53, ty(1.19), -0.205, 0.9, 0, 0.16, -0.14);
    // Cleaver leather strap.
    b.capsuleBetween(this.torso, new THREE.Vector3(0.43, ty(1.33), -0.2), new THREE.Vector3(0.51, ty(1.46), -0.16), 0.028, leatherDark, { shadow: false });
    // Hook at left hip with chain.
    addChain(b, this.torso, [
      [-0.42, ty(1.33), -0.2],
      [-0.48, ty(1.27), -0.18],
      [-0.52, ty(1.2), -0.16],
    ], { linkRadius: 0.035, tube: 0.012, count: 3, color: chainColor });
    addHook(b, this.torso, -0.53, ty(1.19), -0.15, 0.95, 0.05, -0.35, -0.15, '#8A8F90');

    // ---- Head: small scarred skull, heavy brow, crimson eyes, fanged maw ----
    this.head.position.set(0, ty(2.52), -0.07);
    b.sphere(this.head, 0.33, skin, 0, 0, 0, 1.02, 1.02, 0.95, { outline: 1.06 });
    this.addFace('brute', 0.5, 0.53, -0.297, -0.012);
    // Heavy brow ridge, cheekbones, and a jutting jaw.
    b.capsuleBetween(this.head, new THREE.Vector3(-0.25, 0.125, -0.29), new THREE.Vector3(0.25, 0.125, -0.29), 0.072, skinDark, { outline: 1.08 });
    b.sphere(this.head, 0.09, skinDark, 0.2, -0.09, -0.25, 1.0, 0.75, 0.8, { outline: 1.09 }, 8, 6);
    b.sphere(this.head, 0.09, skinDark, -0.2, -0.09, -0.25, 1.0, 0.75, 0.8, { outline: 1.09 }, 8, 6);
    b.capsuleBetween(this.head, new THREE.Vector3(-0.25, -0.085, -0.29), new THREE.Vector3(0.25, -0.085, -0.29), 0.058, skin, { shadow: false });
    b.box(this.head, 0.38, 0.17, 0.2, skinDark, 0, -0.27, -0.18, 0.18, 0, 0, { outline: 1.07 });
    b.capsuleBetween(this.head, new THREE.Vector3(-0.14, -0.36, -0.25), new THREE.Vector3(0.14, -0.36, -0.25), 0.075, skin, { outline: 1.08 });
    // Ears (small, half hidden).
    for (const side of [-1, 1] as const) {
      b.sphere(this.head, 0.085, skinDark, side * 0.325, 0.0, 0.01, 0.45, 1.0, 0.8, { outline: 1.1 }, 8, 6);
    }
    // Deep sockets + glowing crimson eyes.
    b.sphere(this.head, 0.09, zToon('#1B1A14'), 0.086, 0.04, -0.295, 1.15, 0.8, 0.35, { shadow: false }, 8, 6);
    b.sphere(this.head, 0.09, zToon('#1B1A14'), -0.086, 0.04, -0.295, 1.15, 0.8, 0.35, { shadow: false }, 8, 6);
    this.addEye(0.086, 0.042, -0.3, 0.05, '#FF2A85', '#2A0606', 0.001);
    this.addEye(-0.086, 0.042, -0.3, 0.05, '#FF2A85', '#2A0606', 0.001);
    b.sphere(this.head, 0.02, zGlow('#FF3B30'), 0.092, 0.052, -0.342, 1, 1, 0.5, { shadow: false }, 6, 5);
    b.sphere(this.head, 0.02, zGlow('#FF3B30'), -0.08, 0.052, -0.342, 1, 1, 0.5, { shadow: false }, 6, 5);
    // Fangs: upper canines + lower tusks + jagged rows.
    for (const side of [-1, 1] as const) {
      b.cone(this.head, 0.028, 0.1, tooth, side * 0.13, -0.135, -0.325, Math.PI, 0, side * 0.1, { shadow: false }, 5);
      b.cone(this.head, 0.034, 0.13, tooth, side * 0.115, -0.195, -0.32, 0, 0, side * -0.12, { shadow: false }, 5);
    }
    for (let i = 0; i < 4; i++) {
      b.cone(this.head, 0.016, 0.05, tooth, -0.075 + i * 0.05, -0.115 - (i % 2) * 0.006, -0.331, Math.PI, 0, 0, { shadow: false }, 5);
    }
    for (let i = 0; i < 3; i++) {
      b.cone(this.head, 0.016, 0.045, tooth, -0.045 + i * 0.045, -0.215 + (i % 2) * 0.004, -0.329, 0, 0, 0, { shadow: false }, 5);
    }
    // Skull scars/stitches (3D).
    b.capsuleBetween(this.head, new THREE.Vector3(-0.16, 0.26, -0.17), new THREE.Vector3(0.02, 0.3, -0.1), 0.014, zToon('#4A3C2C'), { shadow: false });
    for (let i = 0; i < 3; i++) {
      b.capsuleBetween(this.head, new THREE.Vector3(-0.13 + i * 0.05, 0.245 + i * 0.012, -0.17 + i * 0.025), new THREE.Vector3(-0.11 + i * 0.05, 0.295 + i * 0.012, -0.15 + i * 0.025), 0.011, zToon('#4A3C2C'), { shadow: false });
    }
    b.capsuleBetween(this.head, new THREE.Vector3(0.14, 0.18, -0.25), new THREE.Vector3(0.24, 0.22, -0.19), 0.012, zToon('#4A3C2C'), { shadow: false });
    // A few stray bristles on the crown.
    for (const [x, y, z, h, rz] of [
      [-0.04, 0.34, 0.02, 0.09, -0.2],
      [0.06, 0.345, 0.03, 0.1, 0.25],
      [0.0, 0.34, 0.12, 0.09, 0.05],
    ] as const) {
      b.cone(this.head, 0.013, h, zToon('#3D3A2E'), x, y, z, 0.1, 0, rz, { shadow: false }, 4);
    }
  }

  // -------------------------------------------------------------------------
  // Animation: species-specific walk / leap / attack / throw / slam / vault / stagger
  // -------------------------------------------------------------------------

  update(
    dt: number,
    speedRatio: number,
    anim: ZombieAnim,
    animProgress: number,
    hitSide = 0,
    hitFront = 0,
  ): void {
    if (this.dead) return;
    this.elapsed += dt;
    const c = this.cfg;
    const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
    const sr = clamp(speedRatio, 0, 1.35);
    const p01 = clamp(animProgress, 0, 1);
    const moving = sr > 0.06;
    // Speed-matched cadence: one stride cycle advances exactly with ground distance.
    const cycleTravel = c.hipY * 0.62;
    const cycleMeters = cycleTravel / 0.58;
    const gaitRate = moving ? (Math.PI * 2 * sr * c.nominalSpeed) / cycleMeters : 1.15;
    this.walkPhase += dt * gaitRate * this.gaitTempo;

    // Per-species gait personality
    const isWalker = this.kind === 'walker';
    const isRunner = this.kind === 'runner';
    const isSpitter = this.kind === 'spitter';
    const isBrute = this.kind === 'brute';

    const limpBias = isWalker ? 0.22 : 0;
    const gaitPhase = this.walkPhase;
    const cosGait = Math.cos(gaitPhase);
    const sinGait = Math.sin(gaitPhase);
    const gaitAmp = (moving ? 0.25 + 0.62 * sr : 0.04) * (isRunner ? 1.12 : 1);
    const useFootIK = anim === 'walk';
    const moveCrouch = useFootIK && moving ? 0.045 + 0.025 * sr : 0;
    const hipEff = c.hipY - moveCrouch;
    const strideAmount = moving ? Math.min(1, 0.35 + 0.65 * sr) : 0;
    const poseL = footGaitPose(gaitPhase, 0.58, cycleTravel, 0.12);
    const poseR = footGaitPose(gaitPhase + Math.PI, 0.58, cycleTravel, 0.12);
    const legLen2 = c.hipY - c.thighLen;
    const ikL = solveLegIK(
      hipEff,
      poseL.lift * strideAmount,
      poseL.z * strideAmount * (isWalker ? 1 + limpBias * 0.3 : 1),
      c.thighLen,
      legLen2,
    );
    const ikR = solveLegIK(
      hipEff,
      poseR.lift * strideAmount,
      poseR.z * strideAmount * (1 - limpBias * 0.15),
      c.thighLen,
      legLen2,
    );
    // Walk cycles use foot-lock leg IK; special attacks keep authored leg poses.
    const legacyLiftL = Math.max(0, -sinGait) * (moving ? 0.35 + 0.65 * sr : 0.05);
    const legacyLiftR = Math.max(0, sinGait) * (moving ? 0.35 + 0.65 * sr : 0.05);
    let legLx = useFootIK ? ikL.hip : cosGait * gaitAmp * c.legSwing * (1 + limpBias);
    let legRx = useFootIK ? ikR.hip : -cosGait * gaitAmp * c.legSwing * (1 - limpBias * 0.45);
    let kneeL = useFootIK ? ikL.knee : -(0.06 + legacyLiftL * c.kneeBend);
    let kneeR = useFootIK ? ikR.knee : -(0.06 + legacyLiftR * c.kneeBend);
    let legLStatic: number | null = null;
    let legRStatic: number | null = null;

    let lean = c.forwardLean - (isRunner && moving ? 0.12 * sr : 0);
    let twist = sinGait * (isBrute ? 0.16 : isRunner ? 0.14 : 0.1) * sr;
    let armLx = c.armRestX + sinGait * -1 * c.armSwing * sr + (isWalker ? 0.18 : 0);
    let armRx = c.armRestX + sinGait * c.armSwing * sr - (isWalker ? 0.08 : 0);
    let armLz = -c.armSpread;
    let armRz = c.armSpread;
    // Idle creepy head twitch when standing still
    const idleTwitch = !moving ? Math.sin(this.elapsed * 2.1) * 0.08 + Math.sin(this.elapsed * 5.7) * 0.03 : 0;
    let headX = -c.forwardLean * 0.65 + (isRunner && moving ? 0.12 : 0);
    let headY = idleTwitch;
    let headZ = sinGait * (isWalker ? 0.14 : 0.05) * sr + idleTwitch * 0.9;
    let torsoZ = sinGait * (isBrute ? 0.1 : isWalker ? 0.09 : 0.045) * sr;
    let hipDip = 0;
    let torsoShiftX = 0;

    if (anim === 'leap') {
      // Aggressive mid-air pounce: body dives forward, both claws outstretched, legs tucked behind
      const arc = Math.sin(p01 * Math.PI);
      lean = c.forwardLean - 0.55 * arc;
      twist = 0;
      armLx = 1.65 + 0.35 * arc;
      armRx = 1.65 + 0.35 * arc;
      armLz = -0.14;
      armRz = 0.14;
      legLStatic = -0.72 * arc;
      legRStatic = -0.45 * arc;
      kneeL = -0.95 * arc;
      kneeR = -0.75 * arc;
      headX = 0.36 * arc;
      headZ = 0;
      torsoZ = 0;
    } else if (anim === 'attack') {
      // Asymmetric savage claw slash (windup -> cross-body swipe -> follow-through)
      const wind = p01 < 0.32 ? p01 / 0.32 : 1;
      const slash = p01 < 0.32 ? 0 : Math.sin(((p01 - 0.32) / 0.68) * Math.PI);
      lean = c.forwardLean + 0.12 * wind - 0.34 * slash;
      twist = -0.35 * wind + 0.68 * slash;
      armRx = c.armRestX + 0.95 * wind + 0.65 * slash;
      armLx = c.armRestX + 0.35 + 1.05 * slash;
      armLz = -c.armSpread * 0.6;
      armRz = c.armSpread * 0.5 + 0.25 * slash;
      headX = -c.forwardLean * 0.65 - 0.16 * slash;
      headZ = 0.1 * slash;
      torsoZ = 0;
      kneeL = kneeR = -0.18;
    } else if (anim === 'throw') {
      // Spitter rears head & chest back, inflates acid sac, then snaps forward to spit
      const windup = p01 < 0.5 ? p01 / 0.5 : 1;
      const release = p01 < 0.5 ? 0 : (p01 - 0.5) / 0.5;
      lean = c.forwardLean + 0.32 * windup - 0.44 * release;
      twist = -0.38 * windup + 0.58 * release;
      armRx = c.armRestX - 0.65 * windup + 1.65 * release;
      armLx = c.armRestX - 0.35 * windup + 0.95 * release;
      armLz = -c.armSpread - 0.35 * windup;
      armRz = c.armSpread + 0.35 * windup;
      headX = 0.42 * windup - 0.55 * release;
      kneeL = kneeR = -0.22;
      hipDip = -0.05 * windup;
    } else if (anim === 'slam') {
      // Butcher Boss roar-windup (both giant fists raised high) -> ground-shattering two-hand smash
      if (p01 < 0.48) {
        const t = p01 / 0.48;
        lean = c.forwardLean + 0.22 * t;
        armLx = c.armRestX + 2.45 * t;
        armRx = c.armRestX + 2.45 * t;
        armLz = -0.22 - 0.25 * t;
        armRz = 0.22 + 0.25 * t;
        headX = 0.48 * t;
        headZ = Math.sin(t * Math.PI * 4) * 0.08;
        kneeL = kneeR = -0.24 * t;
        hipDip = -0.06 * t;
      } else {
        const t = (p01 - 0.48) / 0.52;
        const hit = Math.sin(t * Math.PI);
        lean = c.forwardLean - 0.58 * hit;
        armLx = c.armRestX + 2.45 - 3.25 * t;
        armRx = c.armRestX + 2.45 - 3.25 * t;
        armLz = -0.22;
        armRz = 0.22;
        headX = -0.35 * hit;
        kneeL = kneeR = -0.35 * hit;
        hipDip = -0.14 * hit;
      }
      torsoZ = 0;
    } else if (anim === 'vault') {
      // Vault over window sill + landing crouch near end of progress
      const land = p01 > 0.78 ? Math.sin(((p01 - 0.78) / 0.22) * Math.PI) : 0;
      lean = c.forwardLean - 0.42 * (1 - land);
      armLx = c.armRestX + 1.25 * (1 - land * 0.5);
      armRx = c.armRestX + 1.25 * (1 - land * 0.5);
      armLz = -0.18;
      armRz = 0.18;
      legLStatic = 0.78 * (1 - land) + 0.35 * land;
      legRStatic = 0.44 * (1 - land) + 0.35 * land;
      kneeL = -0.92;
      kneeR = -0.68;
      headX = 0.24;
      hipDip = -0.14 * land;
      torsoZ = 0;
    } else if (anim === 'stagger') {
      // Snappy directional upper-body knockback flinch
      const k = Math.sin(p01 * Math.PI);
      const side = Math.max(-1, Math.min(1, hitSide));
      const front = hitFront === 0 ? 0.8 : Math.max(-1, Math.min(1, hitFront));
      lean = c.forwardLean + 0.48 * k * front;
      twist = 0.22 * k * side + 0.1 * k * front;
      armLx = c.armRestX - 0.25 + 0.55 * k;
      armRx = c.armRestX - 0.1 + 0.65 * k;
      armLz = -c.armSpread - 0.32 * k;
      armRz = c.armSpread + 0.32 * k;
      headX = 0.44 * k * front;
      headZ = side * 0.3 * k + 0.1 * k * front;
      torsoZ = side * 0.16 * k + 0.08 * k * front;
      torsoShiftX = side * 0.06 * k;
      kneeL = kneeR = -0.24 * k;
    }

    if (legLStatic !== null) {
      legLx = legLStatic;
      legRx = legRStatic ?? legLStatic;
    }
    const strideBob = moving && anim === 'walk' ? Math.abs(cosGait) * c.bob * sr : 0;
    this.torso.position.x =
      moving && anim === 'walk'
        ? -sinGait * (isBrute ? 0.045 : 0.03) * sr * (isWalker ? 1.25 : 1)
        : torsoShiftX;
    this.torso.position.y = c.hipY - moveCrouch + strideBob + hipDip;
    this.torso.rotation.set(lean, twist, torsoZ);
    this.head.rotation.set(headX, headY, headZ);
    this.armL.rotation.set(armLx, 0, armLz);
    this.armR.rotation.set(armRx, 0, armRz);
    const activeArmBend = anim === 'attack' || anim === 'slam' || anim === 'leap' ? -0.32 : -0.1 * sr;
    this.foreL.rotation.x = c.elbow + activeArmBend;
    this.foreR.rotation.x = c.elbow + (anim === 'throw' ? -0.34 : activeArmBend);
    this.legL.rotation.x = legLx;
    this.legR.rotation.x = legRx;
    this.legL.position.y =
      c.hipY - moveCrouch + hipDip + (moving && !useFootIK ? legacyLiftL * c.bob * 1.1 : 0);
    this.legR.position.y =
      c.hipY - moveCrouch + hipDip + (moving && !useFootIK ? legacyLiftR * c.bob * 1.1 : 0);
    this.shinL.rotation.x = kneeL;
    this.shinR.rotation.x = kneeR;

    // Living details: pulsing sac/pustules and blinking eye glow.
    for (const part of this.pulseParts) {
      const s = 1 + Math.sin(this.elapsed * 4.2 + part.position.x * 17 + part.position.y * 9) * 0.12;
      part.scale.setScalar(s);
    }
    if (this.sacGroup) {
      const baseSac = isSpitter ? 1.1 : 1;
      const pulse = baseSac * (1 + Math.sin(this.elapsed * 3.8) * 0.055 + (anim === 'throw' ? Math.sin(p01 * Math.PI) * 0.14 : 0));
      this.sacGroup.scale.setScalar(pulse);
      if (anim === 'throw') {
        const release = p01 < 0.5 ? 0 : (p01 - 0.5) / 0.5;
        this.sacGroup.position.z = -0.255 - 0.035 * release;
      } else {
        this.sacGroup.position.z = -0.255;
      }
    }
    for (let i = 0; i < this.eyeMeshes.length; i++) {
      const e = this.eyeMeshes[i];
      const s = 1 + Math.sin(this.elapsed * 6.4 + i * 1.7) * 0.055;
      e.scale.set(s, s * 0.96, s * 0.88);
    }
  }

  die(): void {
    this.dead = true;
    this.deathT = 0;
  }

  updateDeath(dt: number): void {
    if (!this.dead) return;
    this.deathT = Math.min(1, this.deathT + dt * 1.75);
    const raw = this.deathT;
    const c = this.cfg;
    const dir = this.deathFall;
    const side = this.deathSide;
    const buckle = smoothStep01(raw / 0.32);
    const fall = smoothStep01((raw - 0.12) / 0.6);
    const settle = smoothStep01((raw - 0.66) / 0.34);
    const bounce =
      Math.sin(Math.min(1, Math.max(0, (raw - 0.6) / 0.4)) * Math.PI) * (1 - settle);
    const splay = smoothStep01((raw - 0.1) / 0.5);
    // 1) Knees give way under the hit. 2) Body topples with a side twist and bounce.
    // 3) Limbs splay and settle on the ground.
    this.root.rotation.x = dir * 1.36 * fall;
    this.root.rotation.z = side * 0.38 * fall + Math.sin(raw * Math.PI) * 0.08 * dir;
    this.root.position.y = bounce * 0.035;
    const hipDrop = 0.3 * buckle * (1 - fall) + 0.04 * fall;
    this.torso.position.set(side * 0.08 * fall, c.hipY - hipDrop, 0);
    this.torso.rotation.set(
      c.forwardLean * (1 - fall) - 0.32 * buckle + 0.26 * fall,
      -side * 0.18 * fall,
      side * 0.24 * fall + 0.07 * dir * fall,
    );
    this.head.rotation.set(
      -c.forwardLean * 0.65 * (1 - fall) - 0.25 * buckle + 0.3 * fall,
      -side * 0.22 * fall,
      side * 0.32 * fall + 0.06 * dir * fall,
    );
    this.armL.rotation.set(
      0.62 - 0.5 * splay + 0.2 * side * splay,
      0,
      -c.armSpread - 0.35 * splay - 0.18 * side * splay,
    );
    this.armR.rotation.set(
      0.62 - 0.35 * splay - 0.2 * side * splay,
      0,
      c.armSpread + 0.45 * splay - 0.14 * side * splay,
    );
    this.foreL.rotation.x = c.elbow * (1 - 0.6 * fall) + 0.25 * splay;
    this.foreR.rotation.x = c.elbow * (1 - 0.6 * fall) - 0.2 * splay;
    this.legL.rotation.set(
      0.24 * buckle + 0.36 * fall * dir + 0.16 * side * fall,
      -side * 0.08 * fall,
      -0.06 * splay - 0.08 * side * splay,
    );
    this.legR.rotation.set(
      0.16 * buckle + 0.24 * fall * dir - 0.14 * side * fall,
      -side * 0.06 * fall,
      0.06 * splay - 0.08 * side * splay,
    );
    this.shinL.rotation.x = -(0.08 * buckle + 0.78 * fall * (1 + 0.22 * side));
    this.shinR.rotation.x = -(0.07 * buckle + 0.56 * fall * (1 - 0.22 * side));
    this.legL.position.y = c.hipY - hipDrop * 0.55;
    this.legR.position.y = c.hipY - hipDrop * 0.45;
    if (this.sacGroup) this.sacGroup.scale.setScalar(Math.max(0.35, 1 - 0.08 * fall - 0.25 * settle));
  }

  dispose(): void {
    this.b.dispose();
    this.root.removeFromParent();
  }
}

/** Small helper kept local: truthiness of the first coordinate for torn-flap colour variation. */
function i0(n: number): boolean {
  return n > 0;
}

export function createZombieRig(kind: ZombieKind): ZombieRig {
  return new ProceduralZombieRig(kind);
}
