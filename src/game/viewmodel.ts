import * as THREE from 'three';
import { makeFlareTexture } from './artKit';
import { WEAPON_ORDER, WEAPONS } from './config';
import type { WeaponId } from './types';
import { buildGunModel, type GunParts } from './weaponModels';

export interface ViewState {
  visible: boolean;
  weaponId: WeaponId;
  /** True while the right mouse button / touch AIM button is held. */
  scoped: boolean;
  moveAmount: number;
  sprintAmount: number;
  grounded: boolean;
  reloading: boolean;
  reloadProgress: number;
  switchLower: number;
  bobPhase: number;
  lookDeltaX: number;
  lookDeltaY: number;
  elapsed: number;
}

interface RestTransform {
  position: THREE.Vector3;
  rotation: THREE.Euler;
}

interface PartRest {
  magazine?: RestTransform;
  magazineSpare?: RestTransform;
  slide?: RestTransform;
  bolt?: RestTransform;
  leftArm?: THREE.Vector3;
}

interface WeaponView {
  group: THREE.Group;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  flash: THREE.Sprite;
  flashTime: number;
  kick: number;
  kickYaw: number;
  idleSeed: number;
  parts: GunParts;
  rest: PartRest;
}

interface ReloadMotion {
  pose: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  /** How far the magazine travels when it leaves the mag well. */
  dropOffset: [number, number, number];
  /** Where the support hand goes to meet the magazine. */
  reachOffset: [number, number, number];
  drop: [number, number];
  insert: [number, number];
  reach: [number, number];
  ret: [number, number];
  rack: [number, number, number];
  rackTravel: number;
  rackRotX: number;
}

const BASE_POSE: Record<WeaponId, { pos: [number, number, number]; rot: [number, number, number] }> = {
  pistol: { pos: [0.25, -0.245, -0.62], rot: [0.015, 0.08, 0.03] },
  smg: { pos: [0.26, -0.255, -0.6], rot: [0.012, 0.095, 0.035] },
  sniper: { pos: [0.27, -0.26, -0.54], rot: [0.01, 0.08, 0.03] },
};

/** Iron-sight poses for the two weapons that use ADS rather than a full scope. */
const ADS_POSE: Partial<Record<WeaponId, { pos: [number, number, number]; rot: [number, number, number] }>> = {
  pistol: { pos: [0.0, -0.085, -0.74], rot: [0.012, 0.0, 0.0] },
  smg: { pos: [0.0, -0.13, -0.82], rot: [0.012, 0.0, 0.0] },
};

/**
 * CS2-flavoured reload choreography, expressed as fractions of the reload time:
 * tilt the gun, drop the old magazine, bring in a spare, seat it, rack the
 * slide/charging handle/bolt, then settle back into the firing pose.
 */
const RELOAD_MOTION: Record<WeaponId, ReloadMotion> = {
  pistol: {
    pose: { x: -0.1, y: 0.085, z: 0.045, rx: 0.04, ry: 0.17, rz: 0.42 },
    dropOffset: [0, -0.17, 0.02],
    reachOffset: [0.055, -0.025, 0.085],
    drop: [0.12, 0.32],
    insert: [0.38, 0.58],
    reach: [0.06, 0.16],
    ret: [0.64, 0.82],
    rack: [0.64, 0.72, 0.82],
    rackTravel: 0.058,
    rackRotX: 0,
  },
  smg: {
    pose: { x: -0.11, y: 0.105, z: 0.05, rx: 0.03, ry: 0.2, rz: 0.48 },
    dropOffset: [0, -0.26, 0.03],
    reachOffset: [0, -0.15, 0.13],
    drop: [0.14, 0.34],
    insert: [0.4, 0.6],
    reach: [0.08, 0.2],
    ret: [0.64, 0.82],
    rack: [0.66, 0.74, 0.84],
    rackTravel: 0.05,
    rackRotX: 0,
  },
  sniper: {
    pose: { x: -0.1, y: 0.1, z: 0.06, rx: 0.03, ry: 0.16, rz: 0.4 },
    dropOffset: [0, -0.2, 0.02],
    reachOffset: [0.02, -0.08, 0.28],
    drop: [0.1, 0.3],
    insert: [0.36, 0.56],
    reach: [0.05, 0.16],
    ret: [0.62, 0.82],
    rack: [0.62, 0.7, 0.82],
    rackTravel: 0.075,
    rackRotX: 0.3,
  },
};

const KICK_STRENGTH: Record<WeaponId, number> = { pistol: 0.62, smg: 0.3, sniper: 1.15 };
const FLASH_SIZE: Record<WeaponId, number> = { pistol: 0.52, smg: 0.58, sniper: 0.78 };
const VM_SCALE: Record<WeaponId, number> = { pistol: 0.46, smg: 0.45, sniper: 0.4 };

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smooth(progress: number, start: number, end: number): number {
  const t = clamp01((progress - start) / Math.max(0.0001, end - start));
  return t * t * (3 - 2 * t);
}

function storeRest(object: THREE.Object3D | undefined): RestTransform | undefined {
  if (!object) return undefined;
  return {
    position: object.position.clone(),
    rotation: object.rotation.clone(),
  };
}

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  private weapons = new Map<WeaponId, WeaponView>();
  private active: WeaponId = 'pistol';
  private swayX = 0;
  private swayY = 0;
  private elapsed = 0;
  private adsBlend = 0;

  constructor() {
    this.scene.add(new THREE.HemisphereLight('#f4fbff', '#6f8fb8', 1.55));
    const key = new THREE.DirectionalLight('#fff5df', 2.45);
    key.position.set(1.2, 2.4, 1.8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#7dc7ff', 0.9);
    rim.position.set(-1.4, 0.4, -1.2);
    this.scene.add(rim);
    this.camera.position.set(0, 0, 0);

    const flare = makeFlareTexture();
    flare.userData.keep = true;

    for (const id of WEAPON_ORDER) {
      const group = buildGunModel(id, { firstPerson: true, team: 'blue' });
      const pose = BASE_POSE[id];
      group.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      group.rotation.set(pose.rot[0], pose.rot[1], pose.rot[2]);
      group.scale.setScalar(VM_SCALE[id]);
      group.visible = false;

      const muzzle = group.userData.muzzle as THREE.Object3D | undefined;
      const flashMat = new THREE.SpriteMaterial({
        map: flare,
        color: '#fff2c2',
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        toneMapped: false,
      });
      const flash = new THREE.Sprite(flashMat);
      flash.scale.setScalar(FLASH_SIZE[id]);
      flash.position.copy(muzzle ? muzzle.position : new THREE.Vector3(0, 0.06, -0.4));
      flash.visible = false;
      flash.renderOrder = 20;
      group.add(flash);

      const parts = (group.userData.parts ?? {}) as GunParts;
      const rest: PartRest = {
        magazine: storeRest(parts.magazine),
        magazineSpare: storeRest(parts.magazineSpare),
        slide: storeRest(parts.slide),
        bolt: storeRest(parts.bolt),
        leftArm: parts.leftArm ? parts.leftArm.position.clone() : undefined,
      };

      this.scene.add(group);
      this.weapons.set(id, {
        group,
        basePos: new THREE.Vector3(...pose.pos),
        baseRot: new THREE.Euler(...pose.rot),
        flash,
        flashTime: 0,
        kick: 0,
        kickYaw: 0,
        idleSeed: Math.random() * 10,
        parts,
        rest,
      });
    }

    this.weapons.get(this.active)!.group.visible = false;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setActive(id: WeaponId): void {
    this.active = id;
  }

  fire(id: WeaponId, strength = 1): void {
    const w = this.weapons.get(id);
    if (!w) return;
    w.kick = Math.min(1.35, w.kick + KICK_STRENGTH[id] * strength);
    w.kickYaw = (Math.random() - 0.5) * 0.5;
    w.flashTime = WEAPONS[id].mode === 'bolt' ? 0.075 : 0.045;
    w.flash.material.rotation = Math.random() * Math.PI * 2;
    w.flash.scale.setScalar(FLASH_SIZE[id] * (0.8 + Math.random() * 0.45));
  }

  reset(): void {
    for (const w of this.weapons.values()) {
      w.kick = 0;
      w.kickYaw = 0;
      w.flashTime = 0;
      w.flash.visible = false;
    }
    this.swayX = 0;
    this.swayY = 0;
    this.adsBlend = 0;
  }

  private resetParts(w: WeaponView): void {
    if (w.parts.magazine && w.rest.magazine) {
      w.parts.magazine.visible = true;
      w.parts.magazine.position.copy(w.rest.magazine.position);
      w.parts.magazine.rotation.copy(w.rest.magazine.rotation);
    }
    if (w.parts.magazineSpare && w.rest.magazineSpare) {
      w.parts.magazineSpare.visible = false;
      w.parts.magazineSpare.position.copy(w.rest.magazineSpare.position);
      w.parts.magazineSpare.rotation.copy(w.rest.magazineSpare.rotation);
    }
    if (w.parts.slide && w.rest.slide) {
      w.parts.slide.position.copy(w.rest.slide.position);
      w.parts.slide.rotation.copy(w.rest.slide.rotation);
    }
    if (w.parts.bolt && w.rest.bolt) {
      w.parts.bolt.position.copy(w.rest.bolt.position);
      w.parts.bolt.rotation.copy(w.rest.bolt.rotation);
    }
    if (w.parts.leftArm && w.rest.leftArm) {
      w.parts.leftArm.position.copy(w.rest.leftArm);
    }
  }

  /** CS2-style per-weapon reload: magazine out/in, hand follow-through, slide/bolt rack. */
  private applyReloadChoreography(id: WeaponId, w: WeaponView, progress: number): void {
    const motion = RELOAD_MOTION[id];
    const p = clamp01(progress);

    const dropT = smooth(p, motion.drop[0], motion.drop[1]);
    const insertT = smooth(p, motion.insert[0], motion.insert[1]);
    const reachT = smooth(p, motion.reach[0], motion.reach[1]);
    const returnT = smooth(p, motion.ret[0], motion.ret[1]);
    const rack = smooth(p, motion.rack[0], motion.rack[1]) - smooth(p, motion.rack[1], motion.rack[2]);

    const drop = new THREE.Vector3(...motion.dropOffset);
    const reach = new THREE.Vector3(...motion.reachOffset);

    // Magazine: the loaded magazine drops out, then the hidden spare travels up.
    if (w.parts.magazine && w.rest.magazine && w.parts.magazineSpare && w.rest.magazineSpare) {
      const loaded = w.parts.magazine;
      const spare = w.parts.magazineSpare;
      if (p < motion.drop[1] - 0.001) {
        loaded.visible = true;
        spare.visible = false;
        loaded.position.copy(w.rest.magazine.position).addScaledVector(drop, dropT);
      } else if (p < motion.insert[0]) {
        loaded.visible = false;
        spare.visible = false;
      } else {
        loaded.visible = false;
        spare.visible = true;
        spare.position.copy(w.rest.magazineSpare.position).addScaledVector(drop, 1 - insertT);
        spare.rotation.copy(w.rest.magazineSpare.rotation);
      }
    }

    // Support hand follows the magazine out and back in, then returns to the handguard.
    if (w.parts.leftArm && w.rest.leftArm) {
      const offset = reach
        .clone()
        .multiplyScalar(reachT * (1 - returnT))
        .addScaledVector(drop, Math.max(0, dropT - insertT));
      w.parts.leftArm.position.copy(w.rest.leftArm).add(offset);
    }

    // Rack the slide (pistol), charging handle (SMG) or bolt handle (sniper).
    const rackObject = id === 'pistol' ? w.parts.slide : w.parts.bolt;
    const rackRest = id === 'pistol' ? w.rest.slide : w.rest.bolt;
    if (rackObject && rackRest) {
      rackObject.position.copy(rackRest.position);
      rackObject.position.z += rack * motion.rackTravel;
      if (id === 'sniper') {
        rackObject.rotation.copy(rackRest.rotation);
        rackObject.rotation.x += rack * motion.rackRotX;
      }
    }
  }

  update(dt: number, state: ViewState): void {
    this.elapsed += dt;
    this.active = state.weaponId;

    const adsTarget = state.visible && state.scoped && state.weaponId !== 'sniper' ? 1 : 0;
    this.adsBlend += (adsTarget - this.adsBlend) * (1 - Math.exp(-26 * dt));
    const ads = this.adsBlend;

    const swayTargetX = THREE.MathUtils.clamp(state.lookDeltaX * 4.5, -1.2, 1.2);
    const swayTargetY = THREE.MathUtils.clamp(state.lookDeltaY * 4.5, -1.2, 1.2);
    const swayLambda = 10;
    this.swayX += (swayTargetX - this.swayX) * (1 - Math.exp(-swayLambda * dt));
    this.swayY += (swayTargetY - this.swayY) * (1 - Math.exp(-swayLambda * dt));

    for (const id of WEAPON_ORDER) {
      const w = this.weapons.get(id)!;
      const sniperScoped = state.scoped && id === 'sniper';
      const isActive = state.visible && id === state.weaponId && !sniperScoped;
      w.group.visible = isActive;

      if (w.flashTime > 0) {
        w.flashTime -= dt;
        w.flash.visible = isActive && w.flashTime > 0;
      } else {
        w.flash.visible = false;
      }
      if (w.flash.visible) {
        w.flash.material.rotation += dt * 9;
      }

      w.kick *= Math.exp(-WEAPONS[id].recoilRecovery * 1.25 * dt);
      w.kickYaw *= Math.exp(-14 * dt);

      if (!isActive) {
        w.group.position.copy(w.basePos);
        w.group.rotation.copy(w.baseRot);
        this.resetParts(w);
        continue;
      }

      this.resetParts(w);

      const bobStrength =
        state.moveAmount *
        (state.grounded ? 1 : 0.35) *
        (1 - 0.55 * state.sprintAmount) *
        (1 - 0.7 * (state.scoped ? 1 : 0));
      const idle = Math.sin(this.elapsed * 1.55 + w.idleSeed);
      const idle2 = Math.sin(this.elapsed * 0.8 + w.idleSeed * 0.7);

      const adsPose = ADS_POSE[id];
      const baseX = adsPose ? THREE.MathUtils.lerp(w.basePos.x, adsPose.pos[0], ads) : w.basePos.x;
      const baseY = adsPose ? THREE.MathUtils.lerp(w.basePos.y, adsPose.pos[1], ads) : w.basePos.y;
      const baseZ = adsPose ? THREE.MathUtils.lerp(w.basePos.z, adsPose.pos[2], ads) : w.basePos.z;
      const baseRx = adsPose ? THREE.MathUtils.lerp(w.baseRot.x, adsPose.rot[0], ads) : w.baseRot.x;
      const baseRy = adsPose ? THREE.MathUtils.lerp(w.baseRot.y, adsPose.rot[1], ads) : w.baseRot.y;
      const baseRz = adsPose ? THREE.MathUtils.lerp(w.baseRot.z, adsPose.rot[2], ads) : w.baseRot.z;

      let x = baseX;
      let y = baseY;
      let z = baseZ;
      let rx = baseRx;
      let ry = baseRy;
      let rz = baseRz;

      // While aiming, tuck the support arm out of the sightline; keep the grip hand.
      if (w.parts.leftArm) {
        w.parts.leftArm.position.x -= 0.24 * ads;
        w.parts.leftArm.position.y -= 0.05 * ads;
        w.parts.leftArm.position.z += 0.12 * ads;
      }

      // Idle breathing, damped while aiming down sights.
      const idleScale = 1 - 0.65 * ads;
      x += idle2 * 0.0022 * idleScale;
      y += idle * 0.0045 * idleScale;

      // Walk bob.
      const bobCos = Math.cos(state.bobPhase);
      const bobSin = Math.abs(Math.sin(state.bobPhase));
      x += bobCos * 0.014 * bobStrength;
      y += bobSin * 0.012 * bobStrength;

      // Lowered sprint pose.
      if (state.sprintAmount > 0.001) {
        const s = state.sprintAmount;
        y -= 0.085 * s;
        x -= 0.025 * s;
        rx -= 0.16 * s;
        ry += 0.46 * s;
        rz += 0.22 * s;
      }

      // Weapon-specific reload choreography.
      if (state.reloading) {
        const p = clamp01(state.reloadProgress);
        const motion = RELOAD_MOTION[id];
        const inT = smooth(p, 0, 0.12);
        const outT = smooth(p, 0.82, 1);
        const poseT = inT * (1 - outT);
        x += motion.pose.x * poseT;
        y += motion.pose.y * poseT;
        z += motion.pose.z * poseT;
        rx += motion.pose.rx * poseT;
        ry += motion.pose.ry * poseT;
        rz += motion.pose.rz * poseT;
        this.applyReloadChoreography(id, w, p);
      }

      // Weapon swap lowers the old gun / lifts the new one.
      y -= 0.26 * state.switchLower;
      rx -= 0.56 * state.switchLower;

      // Recoil.
      z += w.kick * 0.045;
      y += w.kick * 0.012;
      rx += w.kick * 0.075;
      ry += w.kickYaw * 0.035;
      rz += w.kickYaw * 0.018;

      // Mouse-look sway (subtle, keeps the gun feeling attached to the hands).
      const swayScale = (1 - 0.65 * state.sprintAmount) * (1 - 0.65 * ads);
      x -= this.swayX * 0.006 * swayScale;
      y += this.swayY * 0.0045 * swayScale;
      ry += this.swayX * 0.028 * swayScale;
      rx -= this.swayY * 0.022 * swayScale;

      w.group.position.set(x, y, z);
      w.group.rotation.set(rx, ry, rz);
    }
  }

  dispose(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
  }
}
