import * as THREE from 'three';
import {
  applyTierToObject,
  createBlobShadow,
  instantiateTemplates,
  mergeGroupByMaterial,
  type MergedMeshTemplate,
} from './meshBatch';
import type { ZombieKind } from './zombieData';
import { footGaitPose, smoothStep01, solveLegIK } from './botAnimation';
import { buildRealisticZombie } from './realisticZombieModels';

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

  private buildFromRealistic(kind: ZombieKind): void {
    buildRealisticZombie({
      kind,
      hipY: this.cfg.hipY,
      torso: this.torso,
      head: this.head,
      armL: this.armL,
      foreL: this.foreL,
      armR: this.armR,
      foreR: this.foreR,
      legL: this.legL,
      shinL: this.shinL,
      legR: this.legR,
      shinR: this.shinR,
      setSac: (g) => { this.sacGroup = g; },
      setAcid: (o) => { this.acidOrigin = o; },
      setCleaver: (x) => { this.cleaverSocket = x; },
    });
  }

  private buildWalker(): void {
    this.buildFromRealistic('walker');
  }

  private buildRunner(): void {
    this.buildFromRealistic('runner');
  }

  private buildSpitter(): void {
    this.buildFromRealistic('spitter');
  }

  private buildBrute(): void {
    this.buildFromRealistic('brute');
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
    this.root.removeFromParent();
  }
}

export function createZombieRig(kind: ZombieKind): ZombieRig {
  return new ProceduralZombieRig(kind);
}
