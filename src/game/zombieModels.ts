import * as THREE from 'three';
import { standardMaterial } from './artKit';
import type { ZombieKind } from './zombieData';

export type ZombieAnim = 'walk' | 'attack' | 'throw' | 'slam' | 'vault' | 'stagger';

export interface ZombieRig {
  readonly root: THREE.Group;
  readonly dead: boolean;
  update(dt: number, speedRatio: number, anim: ZombieAnim, animProgress: number): void;
  die(): void;
  updateDeath(dt: number): void;
  dispose(): void;
}

type ZombieMats = {
  skin: THREE.MeshStandardMaterial;
  skinDark: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  toxic: THREE.MeshBasicMaterial;
  armor: THREE.MeshStandardMaterial;
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function stdMat(color: string, roughness = 0.9): THREE.MeshStandardMaterial {
  const key = color + ':' + roughness;
  let mat = matCache.get(key);
  if (!mat) {
    mat = standardMaterial(color, { roughness });
    matCache.set(key, mat);
  }
  return mat;
}
const basicCache = new Map<string, THREE.MeshBasicMaterial>();
function glowMat(color: string): THREE.MeshBasicMaterial {
  let mat = basicCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    basicCache.set(color, mat);
  }
  return mat;
}

function matsFor(kind: ZombieKind): ZombieMats {
  if (kind === 'runner') {
    return {
      skin: stdMat('#8b8b69'),
      skinDark: stdMat('#5b5d45'),
      shirt: stdMat('#3d3029'),
      pants: stdMat('#24221f'),
      boot: stdMat('#151515'),
      bone: stdMat('#b3aa8d'),
      glow: glowMat('#ffe27a'),
      toxic: glowMat('#b6ff53'),
      armor: stdMat('#34302c'),
    };
  }
  if (kind === 'spitter') {
    return {
      skin: stdMat('#6f8a5a'),
      skinDark: stdMat('#465a3b'),
      shirt: stdMat('#362c25'),
      pants: stdMat('#242720'),
      boot: stdMat('#141412'),
      bone: stdMat('#b2a98d'),
      glow: glowMat('#9bff45'),
      toxic: glowMat('#c8ff4a'),
      armor: stdMat('#2d3029'),
    };
  }
  if (kind === 'brute') {
    return {
      skin: stdMat('#5c7057'),
      skinDark: stdMat('#394838'),
      shirt: stdMat('#2c2925'),
      pants: stdMat('#221f1b'),
      boot: stdMat('#12110f'),
      bone: stdMat('#b7aa8c'),
      glow: glowMat('#ff7a42'),
      toxic: glowMat('#d2ff58'),
      armor: stdMat('#3b3b3b'),
    };
  }
  return {
    skin: stdMat('#7f956a'),
    skinDark: stdMat('#506145'),
    shirt: stdMat('#3e322b'),
    pants: stdMat('#25231f'),
    boot: stdMat('#161513'),
    bone: stdMat('#b8ad92'),
    glow: glowMat('#ffe56e'),
    toxic: glowMat('#bcff54'),
    armor: stdMat('#2c2d2f'),
  };
}

interface BuildParams {
  hipY: number;
  torsoH: number;
  neckY: number;
  shoulderW: number;
  torsoD: number;
  armLen: number;
  legW: number;
  legD: number;
  armW: number;
  headRadius: number;
  forwardLean: number;
}

const PARAMS: Record<ZombieKind, BuildParams> = {
  walker: { hipY: 0.82, torsoH: 0.64, neckY: 0.12, shoulderW: 0.58, torsoD: 0.3, armLen: 0.72, legW: 0.19, legD: 0.22, armW: 0.16, headRadius: 0.23, forwardLean: -0.2 },
  runner: { hipY: 0.78, torsoH: 0.52, neckY: 0.2, shoulderW: 0.46, torsoD: 0.24, armLen: 0.78, legW: 0.15, legD: 0.18, armW: 0.13, headRadius: 0.21, forwardLean: -0.36 },
  spitter: { hipY: 0.8, torsoH: 0.64, neckY: 0.18, shoulderW: 0.74, torsoD: 0.44, armLen: 0.64, legW: 0.22, legD: 0.24, armW: 0.17, headRadius: 0.24, forwardLean: -0.08 },
  brute: { hipY: 1.05, torsoH: 1.02, neckY: 0.31, shoulderW: 1.05, torsoD: 0.6, armLen: 1.18, legW: 0.34, legD: 0.4, armW: 0.28, headRadius: 0.34, forwardLean: -0.1 },
};

class ProceduralZombieRig implements ZombieRig {
  readonly root = new THREE.Group();
  dead = false;
  private readonly kind: ZombieKind;
  private readonly params: BuildParams;
  private readonly mats: ZombieMats;
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private sac: THREE.Mesh | null = null;
  private readonly glowParts: THREE.Mesh[] = [];
  private walkPhase = Math.random() * Math.PI * 2;
  private deathT = 0;
  private elapsed = 0;
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(kind: ZombieKind) {
    // Yaw-then-pitch order makes vault/death pitches follow the zombie's facing.
    this.root.rotation.order = 'YXZ';
    this.kind = kind;
    this.params = PARAMS[kind];
    this.mats = matsFor(kind);
    this.build();
  }

  private mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    parent.add(mesh);
    this.geometries.push(geo);
    return mesh;
  }

  private build(): void {
    const p = this.params;
    const mats = this.mats;
    const kind = this.kind;

    // Legs.
    for (const side of [-1, 1]) {
      const leg = side < 0 ? this.legL : this.legR;
      leg.position.set(side * (p.shoulderW * 0.22), p.hipY, 0.02);
      this.root.add(leg);
      this.mesh(leg, new THREE.BoxGeometry(p.legW, p.hipY * 0.92, p.legD), mats.pants, 0, -p.hipY * 0.46, 0);
      this.mesh(leg, new THREE.BoxGeometry(p.legW * 1.06, 0.21, p.legD * 1.35), mats.boot, 0, -p.hipY + 0.1, -p.legD * 0.18);
      if (kind === 'runner') {
        // Exposed shin bone on runners.
        this.mesh(leg, new THREE.BoxGeometry(p.legW * 0.4, p.hipY * 0.38, p.legD * 0.35), mats.bone, 0, -p.hipY * 0.62, -p.legD * 0.51);
      }
      if (kind === 'walker') {
        this.mesh(leg, new THREE.BoxGeometry(p.legW * 1.02, 0.12, p.legD * 1.1), mats.skinDark, 0, -p.hipY * 0.75, -p.legD * 0.46);
      }
    }

    this.root.add(this.torso);
    this.torso.position.y = p.hipY;
    // Torso.
    this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW, p.torsoH, p.torsoD), mats.shirt, 0, p.torsoH / 2, 0);
    // Ragged torn hem and collar.
    this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.92, 0.14, p.torsoD * 1.05), mats.shirt, 0, 0.07, 0, 0.03);
    this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.56, 0.12, p.torsoD * 0.9), mats.skinDark, 0, p.torsoH - 0.02, -0.006);
    if (kind === 'spitter') {
      // Bloated belly and toxic sac on the back.
      this.mesh(this.torso, new THREE.SphereGeometry(p.shoulderW * 0.46, 12, 8), mats.skin, 0, p.torsoH * 0.34, -p.torsoD * 0.28);
      const sac = this.mesh(this.torso, new THREE.SphereGeometry(p.shoulderW * 0.34, 10, 8), mats.toxic, 0, p.torsoH * 0.74, p.torsoD * 0.62);
      sac.scale.set(1, 0.85, 0.75);
      this.sac = sac;
      this.mesh(this.torso, new THREE.BoxGeometry(0.1, 0.48, 0.06), mats.toxic, 0.3, p.torsoH * 0.5, p.torsoD * 0.58, 0, 0, 0.28);
    } else if (kind === 'runner') {
      // Protruding ribs.
      for (let i = 0; i < 4; i++) {
        this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.68, 0.045, 0.04), mats.bone, 0, p.torsoH * 0.36 + i * 0.085, -p.torsoD * 0.53);
      }
      this.mesh(this.torso, new THREE.SphereGeometry(0.18, 8, 6), mats.skinDark, 0, p.torsoH * 0.25, 0.02);
    } else if (kind === 'brute') {
      // Shoulder armor, belly plate and belt.
      this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.5, p.torsoH * 0.36, p.torsoD * 0.4), mats.skin, 0, p.torsoH * 0.36, -p.torsoD * 0.52);
      this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 1.05, 0.16, p.torsoD * 1.02), mats.armor, 0, 0.22, 0);
      this.mesh(this.torso, new THREE.BoxGeometry(0.28, 0.3, p.torsoD * 1.05), mats.armor, 0, 0.22, 0);
      this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.5, 0.4, p.torsoD * 0.65), mats.shirt, 0, p.torsoH * 0.86, 0.04);
      for (const side of [-1, 1]) {
        this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.36, 0.18, p.torsoD * 1.1), mats.armor, side * p.shoulderW * 0.41, p.torsoH - 0.07, 0, 0, 0, side * -0.25);
      }
    } else if (kind === 'walker') {
      // A torn stripe of shirt hanging loose.
      this.mesh(this.torso, new THREE.BoxGeometry(p.shoulderW * 0.2, 0.38, 0.045), mats.shirt, p.shoulderW * 0.22, 0.18, -p.torsoD * 0.56, 0, 0, 0.18);
    }

    // Head.
    this.torso.add(this.head);
    this.head.position.y = p.torsoH + p.neckY * 0.35;
    const headShape =
      kind === 'brute'
        ? new THREE.BoxGeometry(p.headRadius * 1.75, p.headRadius * 1.55, p.headRadius * 1.7)
        : new THREE.SphereGeometry(p.headRadius, 10, 8);
    this.mesh(this.head, headShape, mats.skin, 0, p.neckY * 0.7, 0);
    if (kind === 'brute') {
      // Heavy brow plate, jaw, and broken horn stubs.
      this.mesh(this.head, new THREE.BoxGeometry(p.headRadius * 1.95, 0.15, p.headRadius * 1.2), mats.armor, 0, p.neckY * 0.7 + p.headRadius * 0.6, -p.headRadius * 0.35);
      this.mesh(this.head, new THREE.BoxGeometry(p.headRadius * 1.1, p.headRadius * 0.4, p.headRadius * 0.9), mats.skinDark, 0, p.neckY * 0.7 - p.headRadius * 0.65, -p.headRadius * 0.75);
      this.mesh(this.head, new THREE.ConeGeometry(0.09, 0.32, 6), mats.bone, -p.headRadius * 0.72, p.neckY * 0.7 + p.headRadius * 0.92, 0.03, 0, 0, -0.4);
      this.mesh(this.head, new THREE.ConeGeometry(0.07, 0.22, 6), mats.bone, p.headRadius * 0.72, p.neckY * 0.7 + p.headRadius * 0.86, 0.03, 0, 0, 0.5);
    } else if (kind === 'spitter') {
      this.mesh(this.head, new THREE.BoxGeometry(p.headRadius * 1.2, p.headRadius * 0.42, p.headRadius * 0.9), mats.skinDark, 0, p.neckY * 0.7 - p.headRadius * 0.62, -p.headRadius * 0.62);
      this.mesh(this.head, new THREE.BoxGeometry(p.headRadius * 0.9, 0.06, 0.1), mats.toxic, 0, p.neckY * 0.7 - p.headRadius * 0.45, -p.headRadius * 0.83);
    } else {
      this.mesh(this.head, new THREE.BoxGeometry(p.headRadius * 0.92, p.headRadius * 0.42, p.headRadius * 0.62), mats.skinDark, 0, p.neckY * 0.7 - p.headRadius * 0.65, -p.headRadius * 0.62);
      if (kind === 'runner') {
        this.mesh(this.head, new THREE.ConeGeometry(0.045, 0.2, 5), mats.bone, p.headRadius * 0.55, p.neckY * 0.7 + p.headRadius * 0.75, 0, 0, 0, 0.5);
      }
    }
    // Eye glow.
    const eyeY = p.neckY * 0.7 + p.headRadius * (kind === 'brute' ? 0.2 : 0.14);
    const eyeZ = -p.headRadius * (kind === 'brute' ? 0.93 : 0.86);
    for (const side of [-1, 1]) {
      const eye = this.mesh(this.head, new THREE.SphereGeometry(kind === 'brute' ? 0.055 : 0.032, 6, 5), mats.glow, side * p.headRadius * 0.38, eyeY, eyeZ);
      this.glowParts.push(eye);
    }

    // Arms.
    for (const side of [-1, 1]) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * (p.shoulderW * 0.55), p.torsoH - 0.12, 0);
      this.torso.add(arm);
      const upper = p.armLen * 0.48;
      this.mesh(arm, new THREE.BoxGeometry(p.armW, upper, p.armW * 1.05), mats.skin, 0, -upper / 2, 0);
      this.mesh(arm, new THREE.BoxGeometry(p.armW * 0.9, p.armLen * 0.43, p.armW * 0.95), mats.skinDark, 0, -upper - p.armLen * 0.2, -0.01);
      this.mesh(arm, new THREE.BoxGeometry(p.armW * 1.1, p.armLen * 0.16, p.armW * 1.15), mats.skin, 0, -p.armLen + 0.045, -0.025);
      if (kind !== 'runner') {
        this.mesh(arm, new THREE.BoxGeometry(p.armW * 1.16, 0.09, p.armW * 1.2), mats.pants, 0, -upper * 0.4, 0);
      }
      // Claw fingers.
      for (let f = -1; f <= 1; f++) {
        this.mesh(arm, new THREE.BoxGeometry(0.026, 0.12, 0.03), mats.bone, f * p.armW * 0.28, -p.armLen - 0.02, -0.04);
      }
      arm.rotation.x = 0.65;
      arm.rotation.z = side * 0.06;
    }

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).castShadow = true;
    });
    this.torso.rotation.x = p.forwardLean;
  }

  update(dt: number, speedRatio: number, anim: ZombieAnim, animProgress: number): void {
    if (this.dead) return;
    this.elapsed += dt;
    const p = this.params;
    const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
    const sr = clamp(speedRatio, 0, 1.35);
    const p01 = clamp(animProgress, 0, 1);
    this.walkPhase += dt * (3.6 + 6.4 * sr);

    const swing = Math.sin(this.walkPhase) * (0.32 + 0.55 * sr);
    const swingOther = -swing;
    this.legL.rotation.x = swing * 0.85;
    this.legR.rotation.x = swingOther * 0.85;
    this.legL.position.y = p.hipY + Math.max(0, Math.sin(this.walkPhase)) * 0.035 * sr;
    this.legR.position.y = p.hipY + Math.max(0, -Math.sin(this.walkPhase)) * 0.035 * sr;

    let lean = p.forwardLean;
    let armLx = 0.68 + (Math.sin(this.walkPhase + Math.PI) * 0.42) * sr;
    let armRx = 0.68 + (Math.sin(this.walkPhase) * 0.42) * sr;
    let armLz = -0.08;
    let armRz = 0.08;
    let legLStatic: number | null = null;
    let legRStatic: number | null = null;
    let twist = 0;

    if (anim === 'attack') {
      const reach = Math.sin(p01 * Math.PI);
      lean = p.forwardLean - 0.18 * reach;
      armLx = 0.85 + reach * 1.2;
      armRx = 0.85 + reach * 1.2;
      armLz = -0.2;
      armRz = 0.2;
    } else if (anim === 'throw') {
      const windup = p01 < 0.5 ? p01 / 0.5 : 1;
      const release = p01 < 0.5 ? 0 : (p01 - 0.5) / 0.5;
      lean = p.forwardLean + 0.15 * windup - 0.24 * release;
      twist = -0.5 * windup + 0.75 * release;
      armRx = -0.7 - 1.0 * windup + 1.8 * release;
      armLx = 0.5;
      armRz = 0.25 + 0.2 * release;
    } else if (anim === 'slam') {
      if (p01 < 0.5) {
        const t = p01 / 0.5;
        lean = p.forwardLean - 0.08 * t;
        armLx = 0.7 + 2.4 * t;
        armRx = 0.7 + 2.4 * t;
        armLz = -0.3;
        armRz = 0.3;
      } else {
        const t = (p01 - 0.5) / 0.5;
        lean = p.forwardLean - 0.5 * Math.sin(t * Math.PI);
        armLx = 3.1 - 3.5 * t;
        armRx = 3.1 - 3.5 * t;
        armLz = -0.32;
        armRz = 0.32;
      }
    } else if (anim === 'vault') {
      lean = p.forwardLean - 0.38;
      armLx = 1.7;
      armRx = 1.7;
      armLz = -0.16;
      armRz = 0.16;
      legLStatic = 0.75;
      legRStatic = 0.4;
    } else if (anim === 'stagger') {
      const k = Math.sin(p01 * Math.PI);
      lean = p.forwardLean + 0.35 * k;
      armLx = 0.9 + 0.4 * k;
      armRx = 0.7 + 0.5 * k;
      armLz = -0.45;
      armRz = 0.45;
    }

    if (legLStatic !== null) {
      this.legL.rotation.x = legLStatic;
      this.legR.rotation.x = legRStatic ?? legLStatic;
    }
    this.torso.rotation.x = lean;
    this.torso.rotation.y = twist;
    this.armL.rotation.x = armLx;
    this.armR.rotation.x = armRx;
    this.armL.rotation.z = armLz;
    this.armR.rotation.z = armRz;
    this.head.rotation.x = -p.forwardLean * 0.65;
    if (this.sac) {
      const pulse = 1 + Math.sin(this.elapsed * 4.2) * 0.07;
      this.sac.scale.set(pulse, 0.85 * pulse, 0.75 * pulse);
    }
    for (const eye of this.glowParts) {
      eye.scale.setScalar(1 + Math.sin(this.elapsed * 7 + eye.position.x * 15) * 0.18);
    }
  }

  die(): void {
    this.dead = true;
    this.deathT = 0;
  }

  updateDeath(dt: number): void {
    if (!this.dead) return;
    this.deathT = Math.min(1, this.deathT + dt * 1.6);
    const e = 1 - Math.pow(1 - this.deathT, 3);
    this.root.rotation.x = e * 1.38;
    this.torso.rotation.x = this.params.forwardLean * (1 - e) - e * 0.25;
    this.armL.rotation.x = 0.6 - e * 0.4;
    this.armR.rotation.x = 0.6 - e * 0.4;
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    this.geometries.length = 0;
    this.root.removeFromParent();
  }
}

export function createZombieRig(kind: ZombieKind): ZombieRig {
  return new ProceduralZombieRig(kind);
}
