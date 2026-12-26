import * as THREE from 'three';
import { MODEL_WEAPON_ORDER, WEAPONS } from './config';
import { createMuzzleFlash, type MuzzleFlashInstance } from './muzzleFlash.js';
import { createFlashbang, createFragGrenade, type ThrowableModel } from './throwableModels.js';
import type { MapId, ThrowableId, WeaponId, WeaponType } from './types';
import { buildGunModel, type GunParts } from './weaponModels';
import { preloadHawkmoonModel } from './hawkmoonModel';
import { onWeaponGlbModelsReady, preloadWeaponGlbModels, WEAPON_GLB_IDS } from './weaponGlbModels';
import {
  createExigentFirstPersonArms,
  preloadExigentCharacter,
  type ExigentFirstPersonArms,
} from './exigentCharacter';

export interface ViewState {
  visible: boolean;
  weaponId: WeaponId;
  /** True while the right mouse button / touch AIM button is held. */
  scoped: boolean;
  /** 0..1 aim blend supplied by the game so the HMG can take 0.8s to raise. */
  adsProgress: number;
  moveAmount: number;
  sprintAmount: number;
  grounded: boolean;
  reloading: boolean;
  reloadProgress: number;
  /** Number of individual shells being loaded (used by shotgun shell-by-shell reload). */
  reloadShells?: number;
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
  muzzleFlash: MuzzleFlashInstance;
  kick: number;
  kickYaw: number;
  pumpTimer: number;
  idleSeed: number;
  parts: GunParts;
  rest: PartRest;
  opticReticle: THREE.Object3D | null;
  opticType: 'smg' | 'lmg' | 'pistol' | null;
  /** True when this view uses the de-castle steampunk SMG variant. */
  castleSmg: boolean;
}

interface ReloadMotion {
  pose: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  /** Trajectory vector for flinging the empty magazine out of the well. */
  tossOffset: [number, number, number];
  /** Spin (radians) applied as the empty magazine tumbles away. */
  tossSpin: [number, number, number];
  /** Starting arc offset for swinging the fresh magazine into the well. */
  swingStart: [number, number, number];
  /** Flourish rotation as the fresh magazine swings in. */
  swingSpin: [number, number, number];
  /** Where the support hand goes to meet the magazine. */
  reachOffset: [number, number, number];
  /** Grab point on the magazine/pump, relative to its own origin. */
  handOnMag: [number, number, number];
  drop: [number, number];
  insert: [number, number];
  reach: [number, number];
  ret: [number, number];
  rack: [number, number, number];
  rackTravel: number;
  rackRotX: number;
  /** Upward gun jolt when the fresh magazine slams home. */
  slapImpulse: number;
}

/**
 * Hip-fire framing benchmarked against the Marathon reference screenshot:
 * weapons sit large in the lower-right, with the muzzle/upper silhouette
 * reaching roughly screen-center height while the stock runs off the corner.
 */
const BASE_POSE: Record<WeaponType, { pos: [number, number, number]; rot: [number, number, number] }> = {
  pistol: { pos: [0.247, -0.249, -0.62], rot: [0.015, 0.08, 0.03] },
  smg: { pos: [0.219, -0.275, -0.54], rot: [0.012, 0.095, 0.035] },
  autoRifle: { pos: [0.193, -0.197, -0.53], rot: [0.012, 0.09, 0.032] },
  sniper: { pos: [0.266, -0.204, -0.48], rot: [0.01, 0.08, 0.03] },
  shotgun: { pos: [0.236, -0.184, -0.56], rot: [0.012, 0.08, 0.03] },
  lmg: { pos: [0.267, -0.28, -0.58], rot: [0.015, 0.07, 0.025] },
};

/** Per-model hip framing refinements for silhouettes that differ from their type pose. */
const WEAPON_HIP_OVERRIDES: Partial<
  Record<WeaponId, { pos?: [number, number, number]; scale?: number }>
> = {
  pistol: { pos: [0.191, -0.212, -0.62], scale: 0.6877 },
  smg: { pos: [0.219, -0.275, -0.625] },
  theLastWord: { pos: [0.243, -0.215, -0.62] },
  zhaloSupercell: { pos: [0.2625, -0.2284, -0.54], scale: 0.9574 },
  necrochasm: { pos: [0.197, -0.252, -0.53] },
  sniper: { pos: [0.278, -0.24, -0.645] },
  blackSpindle: { pos: [0.265, -0.204, -0.48] },
  shotgun: { pos: [0.237, -0.195, -0.648] },
  lmg: { pos: [0.267, -0.28, -0.7] },
  thunderlord: { pos: [0.28, -0.225, -0.58], scale: 0.943 },
};

/**
 * Iron-sight poses for the weapons that use ADS rather than a full scope.
 * Z is deliberately less negative than the hip pose: aiming pulls the gun in
 * toward the body, while the sniper keeps its own scope overlay.
 */
const ADS_POSE: Partial<Record<WeaponType, { pos: [number, number, number]; rot: [number, number, number] }>> = {
  // The top of these guns/sights sits on or just below the crosshair line, never above it.
  // Y offsets scale up with the larger Marathon-benchmarked hip model scale so
  // iron sights and mounted optics still land on screen center while aiming.
  pistol: { pos: [0.0, -0.0702, -0.505], rot: [0.012, 0.0, 0.0] },
  // SMG / HMG are lowered slightly so the mounted optic glass sits at screen center.
  smg: { pos: [0.0, -0.2569, -0.465], rot: [0.015, 0.0, 0.0] },
  autoRifle: { pos: [0.0, -0.1996, -0.405], rot: [0.015, 0.0, 0.0] },
  shotgun: { pos: [0.0, -0.23, -0.485], rot: [0.02, 0.0, 0.0] },
  lmg: { pos: [0.0, -0.3173, -0.505], rot: [0.02, 0.0, 0.0] },
  sniper: { pos: [0.0, -0.1955, -0.72], rot: [0.012, 0.0, 0.0] },
};

/** ADS support-hand offsets from the hip pose: pistol wraps the magazine, SMG stays on the foregrip. */
const ADS_SUPPORT_OFFSET: Partial<Record<WeaponType, { x: number; y: number; z: number }>> = {
  pistol: { x: 0.02, y: -0.01, z: 0.05 },
  smg: { x: 0, y: 0, z: 0 },
  autoRifle: { x: 0, y: 0, z: 0 },
  shotgun: { x: 0, y: 0.01, z: 0 },
  lmg: { x: 0, y: 0, z: 0 },
};

/** Per-weapon ADS overrides for models whose sight line differs from the procedural type pose. */
const WEAPON_ADS_POSES: Partial<Record<WeaponId, { pos: [number, number, number]; rot: [number, number, number] }>> = {
  // Per-model sight-line compensation for the larger hip scales above.
  // New imported pistol + top-mounted holo: sight line sits ~0.15 above the grip centre at scale 0.688.
  pistol: { pos: [0.0, -0.15, -0.505], rot: [0.012, 0.0, 0.0] },
  // New imported SMG/HMG GLBs: optic lens sits at a different local height.
  smg: { pos: [0.0, -0.2039, -0.55], rot: [0.015, 0.0, 0.0] },
  lmg: { pos: [0.0, -0.1793, -0.625], rot: [0.02, 0.0, 0.0] },
  shotgun: { pos: [0.0, -0.23, -0.575], rot: [0.02, 0.0, 0.0] },
  // Imported Hawkmoon GLB: leveled iron sights stay aligned with the crosshair.
  hawkmoon: { pos: [0.0, -0.1044, -0.505], rot: [0.012, 0.0, 0.0] },
  zhaloSupercell: { pos: [0.0, -0.3066, -0.465], rot: [0.015, 0.0, 0.0] },
  thunderlord: { pos: [0.0, -0.3174, -0.505], rot: [0.02, 0.0, 0.0] },
};

const WEAPON_ADS_SUPPORT_OFFSETS: Partial<Record<WeaponId, { x: number; y: number; z: number }>> = {
  hawkmoon: { x: 0.025, y: -0.02, z: 0.045 },
};

/**
 * Exaggerated cartoon-arcade reload choreography:
 * tilt/lift the gun, fling the old magazine spinning out of frame, swing a fresh
 * magazine in on a wide arc and slap it home, rack the slide/bolt, then snap back.
 */
const RELOAD_MOTION: Record<WeaponType, ReloadMotion> = {
  pistol: {
    // Cant outward/right slightly and slide the real grip magazine cleanly out and back in.
    pose: { x: 0.0, y: 0.08, z: 0.04, rx: 0.1, ry: -0.24, rz: -0.42 },
    tossOffset: [0, -0.26, 0.06],
    tossSpin: [0, 0, 0],
    swingStart: [0, -0.24, 0.06],
    swingSpin: [0, 0, 0],
    reachOffset: [0.04, -0.03, 0.06],
    // Magazine origin sits at the new box-mag center (~[0, -0.157, 0.182]); grab just above it.
    handOnMag: [0.0, 0.01, 0.0],
    drop: [0.1, 0.34],
    insert: [0.38, 0.6],
    reach: [0.05, 0.16],
    ret: [0.65, 0.84],
    rack: [0.65, 0.74, 0.85],
    rackTravel: 0.095,
    rackRotX: 0,
    slapImpulse: 0.048,
  },
  smg: {
    // Slight tilt to show the magwell while the curved magazine pulls straight down and back in.
    pose: { x: -0.04, y: 0.12, z: 0.06, rx: 0.18, ry: -0.22, rz: -0.42 },
    tossOffset: [0, -0.3, 0.04],
    tossSpin: [0, 0, 0],
    swingStart: [0, -0.28, 0.04],
    swingSpin: [0, 0, 0],
    reachOffset: [-0.02, -0.16, 0.08],
    handOnMag: [-0.02, -0.16, -0.105],
    drop: [0.12, 0.36],
    insert: [0.4, 0.62],
    reach: [0.06, 0.18],
    ret: [0.66, 0.84],
    rack: [0.68, 0.76, 0.87],
    rackTravel: 0.085,
    rackRotX: 0,
    slapImpulse: 0.058,
  },
  autoRifle: {
    // Cant to the right (ejection side) during the reload, not the old left tilt.
    pose: { x: -0.06, y: 0.12, z: 0.08, rx: 0.2, ry: -0.34, rz: -0.82 },
    tossOffset: [-0.38, -0.62, -0.35],
    tossSpin: [-4.5, 1.8, 3.8],
    swingStart: [-0.46, -0.48, -0.12],
    swingSpin: [-1.1, 0.7, -1.5],
    reachOffset: [-0.02, -0.18, 0.14],
    handOnMag: [0, -0.2, -0.09],
    drop: [0.12, 0.36],
    insert: [0.4, 0.62],
    reach: [0.06, 0.18],
    ret: [0.66, 0.84],
    rack: [0.68, 0.76, 0.87],
    rackTravel: 0.085,
    rackRotX: 0,
    slapImpulse: 0.058,
  },
  sniper: {
    // Cleanly pull the box magazine straight down out of the well and seat the fresh one back up.
    pose: { x: -0.02, y: 0.14, z: 0.08, rx: 0.26, ry: -0.16, rz: -0.28 },
    tossOffset: [0, -0.28, 0.03],
    tossSpin: [0, 0, 0],
    swingStart: [0, -0.26, 0.03],
    swingSpin: [0, 0, 0],
    reachOffset: [-0.02, -0.12, 0.1],
    handOnMag: [-0.02, -0.14, -0.2],
    drop: [0.12, 0.34],
    insert: [0.38, 0.6],
    reach: [0.05, 0.16],
    ret: [0.64, 0.84],
    rack: [0.64, 0.74, 0.86],
    rackTravel: 0.12,
    rackRotX: 0.85,
    slapImpulse: 0.064,
  },
  shotgun: {
    // Roll 90 degrees to the right so the loading port faces the player for shell-by-shell loading.
    pose: { x: -0.05, y: 0.11, z: 0.06, rx: 0.14, ry: -0.18, rz: -Math.PI / 2 },
    tossOffset: [-0.38, -0.62, -0.35],
    tossSpin: [-4.5, 1.8, 3.8],
    swingStart: [-0.46, -0.48, -0.12],
    swingSpin: [-1.1, 0.7, -1.5],
    reachOffset: [-0.02, -0.1, 0.1],
    handOnMag: [0, 0.015, -0.48],
    drop: [0.12, 0.36],
    insert: [0.4, 0.62],
    reach: [0.06, 0.18],
    ret: [0.66, 0.84],
    rack: [0.82, 0.9, 0.98],
    rackTravel: 0.12,
    rackRotX: 0,
    slapImpulse: 0.036,
  },
  lmg: {
    // No sideways cant: only the muzzle lifts 30 degrees, and the box mag drops
    // straight down / rises from below into the well.
    pose: { x: 0, y: 0.28, z: 0.05, rx: Math.PI / 6, ry: 0, rz: 0 },
    tossOffset: [0, -0.3, 0.04],
    tossSpin: [0, 0, 0],
    swingStart: [0, -0.26, 0.04],
    swingSpin: [0, 0, 0],
    reachOffset: [-0.03, -0.16, 0.08],
    handOnMag: [-0.06, -0.02, 0.01],
    drop: [0.1, 0.34],
    insert: [0.42, 0.66],
    reach: [0.05, 0.17],
    ret: [0.67, 0.86],
    rack: [0.72, 0.8, 0.9],
    rackTravel: 0.1,
    rackRotX: 0,
    slapImpulse: 0.07,
  },
};

/**
 * de-castle only: the steampunk SMG (smg_castle.glb) is exported in real metres with
 * midpoint origin and iron sights (no holo optic). These overrides only apply when the
 * castle variant actually built; every other map keeps the original SMG poses/assets.
 */
const CASTLE_SMG_HIP = {
  pos: [0.19, -0.095, -0.52] as [number, number, number],
  rot: [0.02, 0.26, 0.04] as [number, number, number],
  scale: 1.2,
};
const CASTLE_SMG_ADS = {
  pos: [0.0, -0.105, -0.71] as [number, number, number],
  rot: [0.008, 0.0, 0.0] as [number, number, number],
};
const CASTLE_SMG_RELOAD_MOTION: ReloadMotion = {
  ...RELOAD_MOTION.smg,
  // Drum magazine hangs below the receiver: drop it straight down with less forward drift,
  // and grab the drum from its lower side.
  pose: { x: -0.04, y: 0.12, z: 0.06, rx: 0.18, ry: -0.22, rz: -0.42 },
  tossOffset: [0, -0.34, 0.02],
  swingStart: [0, -0.32, 0.02],
  handOnMag: [-0.03, -0.085, -0.015],
};

/** Per-weapon arm/hand scale multiplier for the first-person Exigent arms. */
const FP_ARM_SCALE_MULT: Partial<Record<WeaponId, number>> = {
  pistol: 1.12,
  smg: 1.08,
  shotgun: 1.08,
  sniper: 1.15,
  lmg: 1.15,
};

/** Per-weapon wrist roll compensation for the retargeted first-person Exigent arms. */
const FP_HAND_ROLLS: Partial<Record<WeaponId, { left?: number; right?: number }>> = {
  shotgun: { left: Math.PI * 0.5 },
};

const KICK_STRENGTH: Record<WeaponType, number> = { pistol: 0.78, smg: 0.4, autoRifle: 0.62, sniper: 1.35, shotgun: 1.5, lmg: 0.85 };
const VM_SCALE: Record<WeaponType, number> = { pistol: 0.414, smg: 0.8021, autoRifle: 0.8021, sniper: 0.989, shotgun: 0.8556, lmg: 0.943 };
/** Target screen-pixel sizes for the 3D optic reticles (length for HMG/pistol holo, diameter for SMG). */
const OPTIC_PIXEL_TARGET: Record<'smg' | 'lmg' | 'pistol', { targetPx: number; baseLocal: number }> = {
  smg: { targetPx: 5, baseLocal: 0.0032 },
  lmg: { targetPx: 12, baseLocal: 0.021 * 0.65 },
  // Reuses the HMG holo cross geometry scaled by the 0.34 optic wrap.
  pistol: { targetPx: 12, baseLocal: 0.021 * 0.34 },
};

function weaponTypeOf(id: WeaponId): WeaponType {
  return WEAPONS[id]?.weaponType ?? (id as WeaponType);
}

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

function hideProceduralArmMeshes(arm: THREE.Group | undefined): void {
  if (!arm) return;
  arm.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) obj.visible = false;
  });
}

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  private weapons = new Map<WeaponId, WeaponView>();
  private active: WeaponId = 'pistol';
  private mapId: MapId = 'ice-arena';
  private team: 'blue' | 'red' = 'blue';
  private onScopeFlash: ((info: { color: string; duration: number }) => void) | null = null;
  private throwProps: Record<ThrowableId, { model: ThrowableModel; pinRest: THREE.Vector3; leverRest: THREE.Euler }>;
  private throwAnim: { kind: ThrowableId; t: number; duration: number } | null = null;
  private swayX = 0;
  private swayY = 0;
  private elapsed = 0;
  private viewHeight = 900;
  private readonly tmpOpticPos = new THREE.Vector3();
  private readonly tmpOpticScale = new THREE.Vector3();
  private firstPersonArms: ExigentFirstPersonArms | null = null;
  private assetsRebuiltHandler: (() => void) | null = null;
  private readonly fpLeftHand = new THREE.Vector3();
  private readonly fpLeftShoulder = new THREE.Vector3();
  private readonly fpRightHand = new THREE.Vector3();
  private readonly fpRightShoulder = new THREE.Vector3();
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  constructor(initialTeam: 'blue' | 'red' = 'blue') {
    this.team = initialTeam;
    this.scene.add(new THREE.AmbientLight('#b5cae0', 0.34));
    this.hemiLight = new THREE.HemisphereLight('#bfd6ec', '#475664', 0.82);
    this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight('#fff4e2', 2.15);
    this.keyLight.position.set(1.2, 2.4, 1.8);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.DirectionalLight('#a8ecff', 0.78);
    this.rimLight.position.set(-1.4, 0.4, -1.2);
    this.scene.add(this.rimLight);
    this.camera.position.set(0, 0, 0);

    const frag = createFragGrenade();
    frag.group.scale.setScalar(1.18);
    frag.group.visible = false;
    this.scene.add(frag.group);

    const flash = createFlashbang();
    flash.group.scale.setScalar(1.12);
    flash.group.visible = false;
    this.scene.add(flash.group);

    this.throwProps = {
      grenade: {
        model: frag,
        pinRest: frag.pin.position.clone(),
        leverRest: frag.lever.rotation.clone(),
      },
      flashbang: {
        model: flash,
        pinRest: flash.pin.position.clone(),
        leverRest: flash.lever.rotation.clone(),
      },
    };

    this.rebuildWeapons(initialTeam);
    preloadHawkmoonModel(() => {
      if (this.weapons.has('hawkmoon')) this.rebuildWeapon('hawkmoon');
    });
    preloadExigentCharacter(() => {
      this.syncFirstPersonArms();
    });
    preloadWeaponGlbModels();
    onWeaponGlbModelsReady(() => {
      for (const id of WEAPON_GLB_IDS) {
        if (this.weapons.has(id)) this.rebuildWeapon(id);
      }
    });
  }

  setAssetsRebuiltHandler(handler: (() => void) | null): void {
    this.assetsRebuiltHandler = handler;
  }

  private uploadTextures(renderer: THREE.WebGLRenderer): void {
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const value of Object.values(mat)) {
          const tex = value as THREE.Texture | null;
          if (!tex || !tex.isTexture || !tex.image || seen.has(tex)) continue;
          seen.add(tex);
          renderer.initTexture(tex);
        }
      }
    });
  }

  /** Best-effort shader/texture warm-up while the player is still in menus. */
  prewarm(renderer: THREE.WebGLRenderer): void {
    try {
      renderer.compile(this.scene, this.camera);
      this.uploadTextures(renderer);
    } catch {
      // Warm-up is best-effort only.
    }
  }

  /** Async version used while the in-match loading curtain is visible. */
  async prewarmAsync(renderer: THREE.WebGLRenderer): Promise<void> {
    try {
      await renderer.compileAsync(this.scene, this.camera);
    } catch {
      try {
        renderer.compile(this.scene, this.camera);
      } catch {
        // Warm-up is best-effort only.
      }
    }
    try {
      this.uploadTextures(renderer);
    } catch {
      // Textures upload lazily if initTexture is unavailable.
    }
  }

  setScopeFlashHandler(handler: ((info: { color: string; duration: number }) => void) | null): void {
    this.onScopeFlash = handler;
  }

  triggerThrow(kind: ThrowableId, duration = 0.42): void {
    this.throwAnim = { kind, t: 0, duration };
  }

  private clearWeapons(): void {
    for (const w of this.weapons.values()) this.disposeWeaponView(w);
    this.weapons.clear();
  }

  private createWeaponView(id: WeaponId, team: 'blue' | 'red'): WeaponView {
    const type = weaponTypeOf(id);
    const group = buildGunModel(id, { firstPerson: true, team, mapId: this.mapId });
    const castleSmg = group.userData.glbVariant === 'castle';
    const pose = BASE_POSE[type];
    const hip = WEAPON_HIP_OVERRIDES[id];
    const hipPos = castleSmg ? CASTLE_SMG_HIP.pos : hip?.pos ?? pose.pos;
    const hipRot = castleSmg ? CASTLE_SMG_HIP.rot : pose.rot;
    const hipScale = castleSmg ? CASTLE_SMG_HIP.scale : hip?.scale ?? VM_SCALE[type];
    group.position.set(hipPos[0], hipPos[1], hipPos[2]);
    group.rotation.set(hipRot[0], hipRot[1], hipRot[2]);
    group.scale.setScalar(hipScale);
    group.visible = false;

    const muzzleLocal = new THREE.Vector3();
    const muzzle = group.userData.muzzle as THREE.Object3D | undefined;
    if (muzzle) {
      group.updateMatrixWorld(true);
      muzzle.getWorldPosition(muzzleLocal);
      group.worldToLocal(muzzleLocal);
    } else {
      muzzleLocal.set(0, 0.06, -0.4);
    }

    const muzzleFlash = createMuzzleFlash(type === 'autoRifle' ? 'smg' : type, {
      withLight: true,
      renderOrder: 20,
      onScopeFlash: (info) => this.onScopeFlash?.(info),
    });
    muzzleFlash.group.position.copy(muzzleLocal);
    group.add(muzzleFlash.group);

    const parts = (group.userData.parts ?? {}) as GunParts;
    const rest: PartRest = {
      magazine: storeRest(parts.magazine),
      magazineSpare: storeRest(parts.magazineSpare),
      slide: storeRest(parts.slide),
      bolt: storeRest(parts.bolt),
      leftArm: parts.leftArm ? parts.leftArm.position.clone() : undefined,
    };

    this.scene.add(group);
    const opticReticle = (group.userData.opticReticle as THREE.Object3D | undefined) ?? null;
    return {
      group,
      basePos: new THREE.Vector3(...hipPos),
      baseRot: new THREE.Euler(...hipRot),
      muzzleFlash,
      kick: 0,
      kickYaw: 0,
      pumpTimer: 0,
      idleSeed: Math.random() * 10,
      parts,
      rest,
      opticReticle,
      opticType: castleSmg
        ? null
        : id === 'smg' || id === 'lmg' || id === 'pistol'
          ? (id as 'smg' | 'lmg' | 'pistol')
          : null,
      castleSmg,
    };
  }

  private disposeWeaponView(view: WeaponView): void {
    view.muzzleFlash.dispose();
    this.scene.remove(view.group);
    view.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    });
  }

  private rebuildWeapons(team: 'blue' | 'red'): void {
    this.clearWeapons();
    for (const id of MODEL_WEAPON_ORDER) {
      this.weapons.set(id, this.createWeaponView(id, team));
    }
    const activeView = this.weapons.get(this.active);
    if (activeView) activeView.group.visible = false;
    this.syncFirstPersonArms(team);
  }

  /** Rebuild only one weapon (used when its optional GLB asset finishes loading). */
  private rebuildWeapon(id: WeaponId): void {
    const old = this.weapons.get(id);
    if (old) {
      this.disposeWeaponView(old);
      this.weapons.delete(id);
    }
    const view = this.createWeaponView(id, this.team);
    this.weapons.set(id, view);
    if (this.firstPersonArms) {
      hideProceduralArmMeshes(view.parts.leftArm);
      hideProceduralArmMeshes(view.parts.rightArm);
    }
    this.assetsRebuiltHandler?.();
  }

  /** Attach or refresh only the Exigent first-person arms without rebuilding all guns. */
  private syncFirstPersonArms(team: 'blue' | 'red' = this.team): void {
    if (this.firstPersonArms) {
      this.firstPersonArms.dispose();
      this.firstPersonArms = null;
    }
    const variant = this.mapId === 'de-castle' ? 'castle' : 'exigent';
    const firstPersonArms =
      createExigentFirstPersonArms(team, variant) ??
      (variant !== 'exigent' ? createExigentFirstPersonArms(team, 'exigent') : null);
    if (!firstPersonArms) return;
    this.firstPersonArms = firstPersonArms;
    this.scene.add(firstPersonArms.root);
    for (const w of this.weapons.values()) {
      hideProceduralArmMeshes(w.parts.leftArm);
      hideProceduralArmMeshes(w.parts.rightArm);
    }
    this.assetsRebuiltHandler?.();
  }

  /** Switch first-person arm/glove visuals between Blue (TDM Spec-Ops) and Red (Zombie Desert Ranger). */
  setTeam(team: 'blue' | 'red'): void {
    if (this.team === team && this.weapons.size > 0) return;
    this.team = team;
    this.rebuildWeapons(team);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setViewHeight(height: number): void {
    this.viewHeight = Math.max(1, height);
  }

  /** Shift first-person key/rim/hemi color temperature to blend guns naturally with the active map. */
  setEnvironmentTone(mapId: MapId): void {
    const mapChanged = this.mapId !== mapId;
    this.mapId = mapId;
    if (mapId === 'ice-arena') {
      this.hemiLight.color.set('#b8d6f0');
      this.hemiLight.groundColor.set('#4c5d6e');
      this.keyLight.color.set('#fff2dc');
      this.keyLight.intensity = 2.25;
      this.rimLight.color.set('#9ce0ff');
      this.rimLight.intensity = 0.84;
    } else if (mapId === 'shipment') {
      this.hemiLight.color.set('#bcced9');
      this.hemiLight.groundColor.set('#4d5863');
      this.keyLight.color.set('#fff0dc');
      this.keyLight.intensity = 2.1;
      this.rimLight.color.set('#9cc6e0');
      this.rimLight.intensity = 0.75;
    } else if (mapId === 'italian-town') {
      this.hemiLight.color.set('#d8e8f5');
      this.hemiLight.groundColor.set('#584f44');
      this.keyLight.color.set('#ffe8c6');
      this.keyLight.intensity = 2.3;
      this.rimLight.color.set('#cde6f5');
      this.rimLight.intensity = 0.72;
    } else if (mapId === 'de-castle') {
      this.hemiLight.color.set('#d6e4f0');
      this.hemiLight.groundColor.set('#5a5346');
      this.keyLight.color.set('#ffe9c8');
      this.keyLight.intensity = 2.35;
      this.rimLight.color.set('#bcd8ec');
      this.rimLight.intensity = 0.72;
    } else {
      this.hemiLight.color.set('#bfd6ec');
      this.hemiLight.groundColor.set('#475664');
      this.keyLight.color.set('#fff4e2');
      this.keyLight.intensity = 2.15;
      this.rimLight.color.set('#a8ecff');
      this.rimLight.intensity = 0.78;
    }
    if (mapChanged) {
      this.syncFirstPersonArms(this.team);
      if (this.weapons.has('smg')) this.rebuildWeapon('smg');
    }
  }

  /** Keep 3D optic reticles at fixed screen-pixel sizes at any resolution/distance while following the gun model. */
  private fitOpticReticle(w: WeaponView): void {
    if (!w.opticReticle || !w.opticType) return;
    w.group.updateMatrixWorld(true);
    w.opticReticle.getWorldPosition(this.tmpOpticPos);
    const depth = Math.max(0.05, -this.tmpOpticPos.z);
    w.group.getWorldScale(this.tmpOpticScale);
    const groupScale = Math.max(0.01, this.tmpOpticScale.x);
    const cfg = OPTIC_PIXEL_TARGET[w.opticType];
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const pixelsPerWorld = this.viewHeight / (2 * depth * tanHalfFov);
    const scale = cfg.targetPx / Math.max(0.0001, pixelsPerWorld * cfg.baseLocal * groupScale);
    w.opticReticle.scale.setScalar(THREE.MathUtils.clamp(scale, 0.001, 50));
  }

  setActive(id: WeaponId): void {
    this.active = id;
  }

  fire(id: WeaponId, strength = 1, isADS = false): void {
    const w = this.weapons.get(id);
    if (!w) return;
    w.kick = Math.min(1.35, w.kick + KICK_STRENGTH[weaponTypeOf(id)] * strength);
    w.kickYaw = (Math.random() - 0.5) * 0.5;
    if (weaponTypeOf(id) === 'shotgun') {
      w.pumpTimer = 0.56;
    }
    w.muzzleFlash.trigger(isADS);
  }

  reset(): void {
    for (const w of this.weapons.values()) {
      w.kick = 0;
      w.kickYaw = 0;
      w.pumpTimer = 0;
      w.muzzleFlash.update(10);
    }
    this.throwAnim = null;
    this.throwProps.grenade.model.group.visible = false;
    this.throwProps.flashbang.model.group.visible = false;
    this.swayX = 0;
    this.swayY = 0;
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
    if (w.parts.loadingShell) {
      w.parts.loadingShell.visible = false;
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

  /** Exaggerated per-weapon reload: shotgun loads individual shells rolled 90° right then racks pump; mag guns toss & slap. */
  private applyReloadChoreography(
    id: WeaponId,
    w: WeaponView,
    progress: number,
    reloadShells = 1,
  ): { slap: number; rack: number } {
    const type = weaponTypeOf(id);
    const motion = w.castleSmg ? CASTLE_SMG_RELOAD_MOTION : RELOAD_MOTION[type];
    const p = clamp01(progress);

    if (type === 'shotgun') {
      const shellsStart = 0.14;
      const shellsEnd = 0.78;
      const count = Math.max(1, Math.round(reloadShells));
      const rack = smooth(p, motion.rack[0], motion.rack[1]) - smooth(p, motion.rack[1], motion.rack[2]);
      let slap = 0;

      // Support hand + red 12-gauge shell choreography
      if (w.parts.leftArm && w.rest.leftArm) {
        const handPos =
          (w.parts.leftArm.userData.handPos as THREE.Vector3 | undefined) ?? new THREE.Vector3(-0.005, 0.03, -0.48);
        const pouchPt = new THREE.Vector3(-0.24, -0.24, 0.08);
        const portEntry = new THREE.Vector3(-0.015, -0.055, 0.0);
        const portChamber = new THREE.Vector3(-0.005, 0.015, -0.05);
        const pumpPt = handPos.clone();
        pumpPt.z += rack * motion.rackTravel;

        let handTarget = pumpPt;
        if (p < shellsStart) {
          const t = smooth(p, 0.02, shellsStart);
          handTarget = handPos.clone().lerp(pouchPt, t);
          if (w.parts.loadingShell) w.parts.loadingShell.visible = false;
        } else if (p < shellsEnd) {
          const raw = ((p - shellsStart) / (shellsEnd - shellsStart)) * count;
          const local = raw - Math.floor(raw);
          if (local < 0.45) {
            const t = smooth(local, 0, 0.45);
            handTarget = pouchPt.clone().lerp(portEntry, t);
            if (w.parts.loadingShell) {
              w.parts.loadingShell.visible = true;
              w.parts.loadingShell.position.copy(handTarget).add(new THREE.Vector3(0.01, 0.02, -0.03));
              w.parts.loadingShell.rotation.set(0.35 * (1 - t), 0.25 * (1 - t), 0);
            }
          } else if (local < 0.78) {
            const t = smooth(local, 0.45, 0.78);
            handTarget = portEntry.clone().lerp(portChamber, t);
            slap = Math.sin(t * Math.PI) * motion.slapImpulse;
            if (w.parts.loadingShell) {
              w.parts.loadingShell.visible = t < 0.78;
              w.parts.loadingShell.position.copy(handTarget).add(new THREE.Vector3(0.005, 0.012, -0.02));
              w.parts.loadingShell.rotation.set(0, 0, 0);
            }
          } else {
            const t = smooth(local, 0.78, 1);
            const isLast = Math.floor(raw) >= count - 1;
            handTarget = portChamber.clone().lerp(isLast ? pumpPt : pouchPt, t);
            if (w.parts.loadingShell) w.parts.loadingShell.visible = false;
          }
        } else {
          const t = smooth(p, shellsEnd, 0.83);
          handTarget = portChamber.clone().lerp(pumpPt, t);
          if (w.parts.loadingShell) w.parts.loadingShell.visible = false;
        }

        w.parts.leftArm.position.copy(w.rest.leftArm).add(handTarget.sub(handPos));
      }

      if (w.parts.bolt && w.rest.bolt) {
        w.parts.bolt.position.copy(w.rest.bolt.position);
        w.parts.bolt.position.z += rack * motion.rackTravel;
      }

      return { slap, rack };
    }

    const dropRaw = clamp01((p - motion.drop[0]) / Math.max(0.0001, motion.drop[1] - motion.drop[0]));
    const dropT = dropRaw * dropRaw; // accelerating toss
    const insertT = smooth(p, motion.insert[0], motion.insert[1]);
    const reachT = smooth(p, motion.reach[0], motion.reach[1]);
    const returnT = smooth(p, motion.ret[0], motion.ret[1]);
    const rack = smooth(p, motion.rack[0], motion.rack[1]) - smooth(p, motion.rack[1], motion.rack[2]);

    const toss = new THREE.Vector3(...motion.tossOffset);
    const swing = new THREE.Vector3(...motion.swingStart);
    const reach = new THREE.Vector3(...motion.reachOffset);

    // Magazine: old magazine gets tossed spinning out, then fresh magazine swings in on a wide arc.
    if (w.parts.magazine && w.rest.magazine && w.parts.magazineSpare && w.rest.magazineSpare) {
      const loaded = w.parts.magazine;
      const spare = w.parts.magazineSpare;
      const straightPull =
        type === 'lmg' || type === 'pistol' || type === 'smg' || type === 'sniper';
      if (p < motion.drop[1] - 0.001) {
        loaded.visible = true;
        spare.visible = false;
        loaded.position.copy(w.rest.magazine.position).addScaledVector(toss, dropT);
        // Legacy auto-rifle gets a playful upward toss pop; straight-pull mags slide cleanly down.
        if (!straightPull) {
          loaded.position.y += Math.sin(dropRaw * Math.PI) * 0.085;
        }
        loaded.rotation.set(
          w.rest.magazine.rotation.x + motion.tossSpin[0] * dropRaw,
          w.rest.magazine.rotation.y + motion.tossSpin[1] * dropRaw,
          w.rest.magazine.rotation.z + motion.tossSpin[2] * dropRaw,
        );
      } else if (p < motion.insert[0]) {
        loaded.visible = false;
        spare.visible = false;
      } else {
        loaded.visible = false;
        spare.visible = true;
        const remain = 1 - insertT;
        // Straight-pull magazines slide cleanly up into the well without clipping sideways.
        const arcOut = straightPull ? 0 : Math.sin(insertT * Math.PI) * 0.14;
        spare.position.copy(w.rest.magazineSpare.position).addScaledVector(swing, remain);
        spare.position.x -= arcOut;
        spare.rotation.set(
          w.rest.magazineSpare.rotation.x + motion.swingSpin[0] * remain,
          w.rest.magazineSpare.rotation.y + motion.swingSpin[1] * remain,
          w.rest.magazineSpare.rotation.z + motion.swingSpin[2] * remain,
        );
      }
    }

    // Support hand: stay glued to the actual magazine (or pump) so the glove and
    // mag never separate during the drop/swing/insert, then ease back to the foregrip.
    if (w.parts.leftArm && w.rest.leftArm) {
      const handPos =
        (w.parts.leftArm.userData.handPos as THREE.Vector3 | undefined) ?? new THREE.Vector3(0, 0, 0);
      const grab = new THREE.Vector3(...motion.handOnMag);
      let target: THREE.Vector3 | null = null;
      if (w.parts.magazine && w.rest.magazine && w.parts.magazine.visible) {
        // Old magazine being pulled out and tossed: follow the same point on the rotating mag.
        target = grab.clone().applyEuler(w.parts.magazine.rotation).add(w.parts.magazine.position);
      } else if (w.parts.magazineSpare && w.rest.magazineSpare && w.parts.magazineSpare.visible) {
        // Fresh magazine swinging back into the well.
        target = grab.clone().applyEuler(w.parts.magazineSpare.rotation).add(w.parts.magazineSpare.position);
      } else if (w.rest.magazineSpare) {
        // Between drop and insert: meet the fresh magazine at its rotated swing start.
        const startRot = new THREE.Euler(
          w.rest.magazineSpare.rotation.x + motion.swingSpin[0],
          w.rest.magazineSpare.rotation.y + motion.swingSpin[1],
          w.rest.magazineSpare.rotation.z + motion.swingSpin[2],
        );
        target = grab
          .clone()
          .applyEuler(startRot)
          .add(w.rest.magazineSpare.position)
          .add(new THREE.Vector3(...motion.swingStart));
      }

      if (target) {
        const bind = reachT * (1 - returnT);
        const handTarget = handPos.clone().lerp(target, bind);
        w.parts.leftArm.position.copy(w.rest.leftArm).add(handTarget.sub(handPos));
      } else {
        // Fallback for any gun without a modelled magazine or pump.
        const handTrack = p < motion.insert[0]
          ? toss.clone().multiplyScalar(dropT * 0.45)
          : swing.clone().multiplyScalar((1 - insertT) * 0.85);
        const offset = reach
          .clone()
          .multiplyScalar(reachT * (1 - returnT))
          .add(handTrack.multiplyScalar(1 - returnT));
        w.parts.leftArm.position.copy(w.rest.leftArm).add(offset);
      }
    }

    // Rack the slide (pistol), charging handle (SMG) or bolt handle (sniper).
    const rackObject = type === 'pistol' ? w.parts.slide : w.parts.bolt;
    const rackRest = type === 'pistol' ? w.rest.slide : w.rest.bolt;
    if (rackObject && rackRest) {
      rackObject.position.copy(rackRest.position);
      rackObject.position.z += rack * motion.rackTravel;
      if (type === 'sniper') {
        rackObject.rotation.copy(rackRest.rotation);
        rackObject.rotation.x += rack * motion.rackRotX;
      }
    }

    // Crisp upward jolt right as the fresh magazine seats.
    const slapWindow = clamp01((p - (motion.insert[1] - 0.03)) / 0.1);
    const slap = slapWindow > 0 && slapWindow < 1 ? Math.sin(slapWindow * Math.PI) * motion.slapImpulse : 0;
    return { slap, rack };
  }

  private updateFirstPersonArms(state: ViewState, activeType: WeaponType): void {
    const arms = this.firstPersonArms;
    if (!arms) return;
    const sniperScoped = state.scoped && activeType === 'sniper';
    const activeView = this.weapons.get(state.weaponId);
    const parts = activeView?.parts;
    const show =
      !!activeView &&
      state.visible &&
      !sniperScoped &&
      !!parts?.leftArm &&
      !!parts?.rightArm;
    if (!show || !activeView || !parts?.leftArm || !parts?.rightArm) {
      arms.setVisible(false);
      return;
    }
    const rHandLocal = parts.rightArm.userData.handPos as THREE.Vector3 | undefined;
    const rBackLocal = parts.rightArm.userData.backPos as THREE.Vector3 | undefined;
    const lHandLocal = parts.leftArm.userData.handPos as THREE.Vector3 | undefined;
    const lBackLocal = parts.leftArm.userData.backPos as THREE.Vector3 | undefined;
    if (!rHandLocal || !rBackLocal || !lHandLocal || !lBackLocal) {
      arms.setVisible(false);
      return;
    }
    activeView.group.updateMatrixWorld(true);
    this.fpRightHand.copy(rHandLocal).applyMatrix4(parts.rightArm.matrixWorld);
    this.fpRightShoulder.copy(rBackLocal).applyMatrix4(parts.rightArm.matrixWorld);
    this.fpLeftHand.copy(lHandLocal).applyMatrix4(parts.leftArm.matrixWorld);
    this.fpLeftShoulder.copy(lBackLocal).applyMatrix4(parts.leftArm.matrixWorld);
    arms.setVisible(true);
    const rolls = FP_HAND_ROLLS[state.weaponId];
    arms.applyPose({
      leftHand: this.fpLeftHand,
      leftShoulder: this.fpLeftShoulder,
      rightHand: this.fpRightHand,
      rightShoulder: this.fpRightShoulder,
      leftHandRoll: rolls?.left ?? 0,
      rightHandRoll: rolls?.right ?? 0,
      armScaleMult: FP_ARM_SCALE_MULT[state.weaponId] ?? 1,
    });
  }

  update(dt: number, state: ViewState): void {
    this.elapsed += dt;
    this.active = state.weaponId;

    const activeType = weaponTypeOf(state.weaponId);
    const ads = clamp01(state.adsProgress);

    const safeDt = Math.max(dt, 1 / 144);
    const swayTargetX = THREE.MathUtils.clamp((state.lookDeltaX / safeDt) * 0.24, -1.25, 1.25);
    const swayTargetY = THREE.MathUtils.clamp((state.lookDeltaY / safeDt) * 0.24, -1.25, 1.25);
    const swayLambda = 8.5;
    this.swayX += (swayTargetX - this.swayX) * (1 - Math.exp(-swayLambda * dt));
    this.swayY += (swayTargetY - this.swayY) * (1 - Math.exp(-swayLambda * dt));

    for (const id of MODEL_WEAPON_ORDER) {
      const w = this.weapons.get(id)!;
      const type = weaponTypeOf(id);
      const sniperScoped = state.scoped && type === 'sniper';
      const isActive = state.visible && id === state.weaponId && !sniperScoped;
      w.group.visible = isActive;

      w.muzzleFlash.update(dt);

      w.kick *= Math.exp(-WEAPONS[id].recoilRecovery * 1.25 * dt);
      w.kickYaw *= Math.exp(-14 * dt);

      if (!isActive) {
        w.group.position.copy(w.basePos);
        w.group.rotation.copy(w.baseRot);
        this.resetParts(w);
        continue;
      }

      this.resetParts(w);

      const walkBob =
        state.moveAmount *
        (state.grounded ? 1 : 0.35) *
        (1 - 0.5 * state.sprintAmount) *
        (1 - 0.75 * ads);
      const sprintBob =
        state.moveAmount *
        (state.grounded ? 1 : 0.25) *
        state.sprintAmount *
        (1 - ads);
      const idle = Math.sin(this.elapsed * 1.55 + w.idleSeed);
      const idle2 = Math.sin(this.elapsed * 0.8 + w.idleSeed * 0.7);

      const adsPose = w.castleSmg ? CASTLE_SMG_ADS : WEAPON_ADS_POSES[id] ?? ADS_POSE[type];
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

      // While aiming, move the support hand onto the magazine (pistol) or foregrip (SMG).
      const supportAds = WEAPON_ADS_SUPPORT_OFFSETS[id] ?? ADS_SUPPORT_OFFSET[type];
      if (w.parts.leftArm && supportAds) {
        w.parts.leftArm.position.x += supportAds.x * ads;
        w.parts.leftArm.position.y += supportAds.y * ads;
        w.parts.leftArm.position.z += supportAds.z * ads;
      }

      // Idle breathing, damped while aiming down sights.
      const idleScale = 1 - 0.65 * ads;
      x += idle2 * 0.0022 * idleScale;
      y += idle * 0.0045 * idleScale;

      // Walk & exaggerated sprint figure-8 weapon bob.
      const bobCos = Math.cos(state.bobPhase);
      const bobSin = Math.abs(Math.sin(state.bobPhase));
      const bobDouble = Math.sin(state.bobPhase * 2);
      x += bobCos * (0.015 * walkBob + 0.052 * sprintBob);
      y += bobSin * (0.013 * walkBob + 0.044 * sprintBob);
      z += bobDouble * 0.024 * sprintBob;
      rx += bobDouble * 0.072 * sprintBob;
      ry += bobCos * 0.085 * sprintBob;
      rz += bobCos * 0.145 * sprintBob;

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
        w.pumpTimer = 0;
        const p = clamp01(state.reloadProgress);
        const motion = w.castleSmg ? CASTLE_SMG_RELOAD_MOTION : RELOAD_MOTION[type];
        const inT = smooth(p, 0, 0.14);
        // Shotgun rotates back upright at 0.78..0.86 so the final pump rack happens upright!
        const outT = type === 'shotgun' ? smooth(p, 0.77, 0.86) : smooth(p, 0.84, 1);
        const poseT = inT * (1 - outT);
        x += motion.pose.x * poseT;
        y += motion.pose.y * poseT;
        z += motion.pose.z * poseT;
        rx += motion.pose.rx * poseT;
        ry += motion.pose.ry * poseT;
        rz += motion.pose.rz * poseT;
        const { slap, rack } = this.applyReloadChoreography(id, w, p, state.reloadShells ?? 1);
        y += slap;
        rx += slap * 1.4 - rack * 0.08;
        z += rack * 0.03;
      } else if (type === 'shotgun' && w.pumpTimer > 0) {
        // Per-shot shotgun pump-action cycle: left hand racks the orange forend back and forward.
        w.pumpTimer = Math.max(0, w.pumpTimer - dt);
        const elapsedShot = 0.56 - w.pumpTimer;
        const pump = smooth(elapsedShot, 0.11, 0.25) - smooth(elapsedShot, 0.27, 0.46);
        const travel = pump * 0.125;
        if (w.parts.bolt && w.rest.bolt) {
          w.parts.bolt.position.z = w.rest.bolt.position.z + travel;
        }
        if (w.parts.leftArm && w.rest.leftArm) {
          w.parts.leftArm.position.z += travel;
        }
        y += pump * 0.016;
        rx += pump * 0.052;
        z += pump * 0.022;
      } else if (w.kick > 0.004) {
        // Firing mechanical blowback: pistol slide and SMG/LMG charging handle snap back on every shot.
        if (type === 'pistol' && w.parts.slide && w.rest.slide) {
          w.parts.slide.position.z = w.rest.slide.position.z + Math.min(0.11, w.kick * 0.095);
        } else if ((type === 'smg' || type === 'autoRifle' || type === 'lmg') && w.parts.bolt && w.rest.bolt) {
          w.parts.bolt.position.z = w.rest.bolt.position.z + Math.min(0.08, w.kick * 0.085);
        }
      }

      // Weapon swap & throwable animation lower the gun temporarily.
      const throwDip = this.throwAnim ? Math.sin(clamp01(this.throwAnim.t / this.throwAnim.duration) * Math.PI) : 0;
      const lower = Math.max(state.switchLower, throwDip * 1.15);
      y -= 0.26 * lower;
      rx -= 0.56 * lower;

      // Recoil.
      z += w.kick * 0.056;
      y += w.kick * 0.015;
      rx += w.kick * 0.092;
      ry += w.kickYaw * 0.04;
      rz += w.kickYaw * 0.022;

      // Look-inertia sway: weapon lags naturally behind camera turns/pitch for tactile weight (+30%).
      const swayScale = (1 - 0.35 * state.sprintAmount) * (1 - 0.72 * ads);
      x += this.swayX * 0.0416 * swayScale;
      y -= this.swayY * 0.0338 * swayScale;
      z += Math.abs(this.swayX) * 0.0104 * swayScale;
      ry -= this.swayX * 0.0936 * swayScale;
      rz -= this.swayX * 0.0806 * swayScale;
      rx -= this.swayY * 0.0845 * swayScale;

      w.group.position.set(x, y, z);
      w.group.rotation.set(rx, ry, rz);
      this.fitOpticReticle(w);
    }
    this.updateFirstPersonArms(state, activeType);

    // ---- First-person throwable pull-pin + whip-throw animation ----
    this.throwProps.grenade.model.group.visible = false;
    this.throwProps.flashbang.model.group.visible = false;
    if (this.throwAnim) {
      this.throwAnim.t += dt;
      const p = this.throwAnim.t / this.throwAnim.duration;
      if (p >= 1 || !state.visible) {
        this.throwAnim = null;
      } else if (p < 0.54) {
        const entry = this.throwProps[this.throwAnim.kind];
        const g = entry.model.group;
        g.visible = true;
        entry.model.pin.visible = true;
        entry.model.pin.position.copy(entry.pinRest);
        entry.model.lever.rotation.copy(entry.leverRest);

        if (p < 0.24) {
          // 0..0.24: Raise into view & yank pull-ring pin out to the left
          const t = smooth(p, 0, 0.24);
          g.position.set(
            THREE.MathUtils.lerp(0.28, 0.13, t),
            THREE.MathUtils.lerp(-0.34, -0.1, t),
            THREE.MathUtils.lerp(-0.24, -0.34, t),
          );
          g.rotation.set(0.25 * (1 - t) - 0.12 * t, -0.45 * t, 0.28 * t);
          const pull = smooth(p, 0.08, 0.23);
          entry.model.pin.position.set(
            entry.pinRest.x - 0.085 * pull,
            entry.pinRest.y + 0.015 * pull,
            entry.pinRest.z + 0.02 * pull,
          );
        } else if (p < 0.36) {
          // 0.24..0.36: Pin gone; wind up back to the right shoulder
          const t = smooth(p, 0.24, 0.36);
          entry.model.pin.visible = false;
          g.position.set(
            THREE.MathUtils.lerp(0.13, 0.27, t),
            THREE.MathUtils.lerp(-0.1, 0.05, t),
            THREE.MathUtils.lerp(-0.34, -0.2, t),
          );
          g.rotation.set(
            THREE.MathUtils.lerp(-0.12, 0.45, t),
            THREE.MathUtils.lerp(-0.45, -0.15, t),
            THREE.MathUtils.lerp(0.28, -0.35, t),
          );
        } else {
          // 0.36..0.54: Whip forward & release (~0.45 = 0.19s); spoon lever springs off
          const t = smooth(p, 0.36, 0.54);
          entry.model.pin.visible = false;
          g.position.set(
            THREE.MathUtils.lerp(0.27, 0.04, t),
            THREE.MathUtils.lerp(0.05, -0.04, t),
            THREE.MathUtils.lerp(-0.2, -0.66, t),
          );
          g.rotation.set(
            THREE.MathUtils.lerp(0.45, -1.6, t),
            THREE.MathUtils.lerp(-0.15, 0.25, t),
            THREE.MathUtils.lerp(-0.35, 0.4, t),
          );
          entry.model.lever.rotation.z = entry.leverRest.z + t * 1.1;
        }
      }
    }
  }

  dispose(): void {
    this.firstPersonArms?.dispose();
    this.firstPersonArms = null;
    this.clearWeapons();
    this.throwProps.grenade.model.dispose();
    this.throwProps.flashbang.model.dispose();
  }
}
