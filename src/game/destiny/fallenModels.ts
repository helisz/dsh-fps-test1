import * as THREE from 'three';
import { RigBuilder } from '../zombieCharacterKit';
import { createBlobShadow, instantiateTemplates, mergeGroupByMaterial, type MergedMeshTemplate } from '../meshBatch';
import { CAPTAIN_SCALE, SEPIKS_SCALE, type FallenKind } from './fallenData';
import {
  buildCaptainRealistic,
  buildDregRealistic,
  buildSepiksRealistic,
  buildShankRealistic,
  buildVandalRealistic,
} from './realisticFallenModels';

const GLOW = {
  arc: new THREE.MeshBasicMaterial({ color: '#34e4ff', toneMapped: false }),
  void: new THREE.MeshBasicMaterial({ color: '#8f55ff', toneMapped: false, transparent: true, opacity: 0.62 }),
  voidHot: new THREE.MeshBasicMaterial({ color: '#dcb8ff', toneMapped: false }),
};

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

function buildMeshes(kind: FallenKind, b: RigBuilder, groups: Record<string, THREE.Group>): void {
  if (kind === 'dreg') buildDregRealistic(b, groups);
  else if (kind === 'vandal') buildVandalRealistic(b, groups);
  else if (kind === 'captain') buildCaptainRealistic(b, groups);
  else if (kind === 'shank') buildShankRealistic(b, groups);
  else buildSepiksRealistic(b, groups);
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
      this.eyeMesh.scale.setScalar(0.082);
      this.eyeMesh.position.set(0, 0.02, -0.535);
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
        const s = 0.082 + Math.sin(this.elapsed * 5.2) * 0.016;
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
