import * as THREE from 'three';

/**
 * Decoupled gamepad aim-assist system.
 *
 * Two-layer Call of Duty-style assistance:
 *  1. Crosshair slowdown (friction) on the right stick while sweeping over a target.
 *  2. Subtle rotational magnetism that pulls yaw/pitch toward the target only while the
 *     player is moving or lightly touching the look stick.
 *
 * It also supports a hard-lock tier used by the "Lock" option preset. Line-of-sight is
 * always required, and the system stays silent whenever the last input came from the mouse
 * (`usingGamepad: false` without `usingTouch`). Touch input uses the same friction +
 * rotational layers but only tracks while dragging, ADS-ing or firing.
 */

export type AimAssistPreset = 'low' | 'medium' | 'high' | 'lock';
export type TouchAimAssistPreset = 'off' | 'low' | 'medium' | 'high';

export interface AimAssistConfig {
  /** Master switch. */
  enabled: boolean;
  /** Global assist strength 0..1; scales every sub-parameter. */
  strength: number;
  /** Multiplier applied to strength while aiming down sights. */
  adsBonusMultiplier: number;
  /** Half-angle of the detection cone in front of the crosshair (degrees). */
  detectionAngleDeg: number;
  /** Maximum effective distance in world units (metres). */
  maxRange: number;
  /** Lowest sensitivity ratio while the crosshair is on a target (0..1). */
  slowdownFactor: number;
  /** Base rotational tracking strength (scaled by `strength`). */
  rotationalStrength: number;
  /** Height weight on the target (0 = feet, 1 = top of bounding height). 0.7 aims chest/upper torso. */
  targetHeightBias: number;
  /** Draws the detection cone and active target link. */
  debugDraw: boolean;
  /** Hard-lock tier: snap and hold the crosshair on the active target, ignoring stick input. */
  hardLock: boolean;
  /** Extra angular advantage required before switching targets (degrees), prevents jitter. */
  hysteresisDeg: number;
  /** Maximum yaw tracking rate at strength 1 (rad/s). */
  maxRotationalYawRate: number;
  /** Maximum pitch tracking rate at strength 1 (rad/s). */
  maxRotationalPitchRate: number;
  /** Proportional gain pulling the camera toward the target centre. */
  rotationalFollowGain: number;
}

export const DEFAULT_AIM_ASSIST_CONFIG: AimAssistConfig = {
  enabled: true,
  strength: 0.6,
  adsBonusMultiplier: 1.35,
  detectionAngleDeg: 8,
  maxRange: 40,
  slowdownFactor: 0.45,
  rotationalStrength: 1,
  targetHeightBias: 0.72,
  debugDraw: false,
  hardLock: false,
  hysteresisDeg: 1.5,
  maxRotationalYawRate: 0.55,
  maxRotationalPitchRate: 0.22,
  rotationalFollowGain: 12,
};

export const AIM_ASSIST_PRESETS: Record<AimAssistPreset, Partial<AimAssistConfig>> = {
  low: {
    enabled: true,
    strength: 0.35,
    detectionAngleDeg: 6,
    slowdownFactor: 0.65,
    rotationalStrength: 0.6,
    hardLock: false,
  },
  medium: {
    enabled: true,
    strength: 0.6,
    detectionAngleDeg: 8,
    slowdownFactor: 0.45,
    rotationalStrength: 1,
    hardLock: false,
  },
  high: {
    enabled: true,
    strength: 0.85,
    detectionAngleDeg: 10,
    slowdownFactor: 0.28,
    rotationalStrength: 1.4,
    hardLock: false,
  },
  lock: {
    enabled: true,
    strength: 1,
    detectionAngleDeg: 12,
    slowdownFactor: 0.1,
    rotationalStrength: 2,
    hardLock: true,
  },
};

/** Touch-screen presets: friction first, soft rotational tracking second, never hard-lock. */
export const TOUCH_AIM_ASSIST_PRESETS: Record<TouchAimAssistPreset, Partial<AimAssistConfig>> = {
  off: { enabled: false, hardLock: false },
  low: {
    enabled: true,
    strength: 0.35,
    detectionAngleDeg: 6,
    slowdownFactor: 0.65,
    rotationalStrength: 0.6,
    hardLock: false,
  },
  medium: {
    enabled: true,
    strength: 0.55,
    detectionAngleDeg: 7.5,
    slowdownFactor: 0.5,
    rotationalStrength: 0.85,
    hardLock: false,
  },
  high: {
    enabled: true,
    strength: 0.78,
    detectionAngleDeg: 9.5,
    slowdownFactor: 0.35,
    rotationalStrength: 1.1,
    hardLock: false,
  },
};

export function aimAssistConfigForPreset(
  preset: AimAssistPreset,
  overrides: Partial<AimAssistConfig> = {},
): AimAssistConfig {
  return {
    ...DEFAULT_AIM_ASSIST_CONFIG,
    ...AIM_ASSIST_PRESETS[preset],
    ...overrides,
  };
}

export function touchAimAssistConfigForPreset(preset: TouchAimAssistPreset): AimAssistConfig {
  return {
    ...DEFAULT_AIM_ASSIST_CONFIG,
    ...TOUCH_AIM_ASSIST_PRESETS[preset],
  };
}

export interface AimAssistTarget {
  id?: string;
  /** Feet / base position in world space. */
  position: THREE.Vector3;
  /** Optional explicit world-space bounds; centre height uses `targetHeightBias`. */
  boundingBox?: THREE.Box3;
  /** Horizontal half-width (world units). */
  radius?: number;
  /** Full body height (world units) when `boundingBox` is absent. */
  height?: number;
  /** Lower values make the target more attractive relative to others (default 1). */
  weight?: number;
  isAlive?: boolean;
  object3D?: THREE.Object3D;
}

/** Accepts explicit `AimAssistTarget` descriptors or raw Three.js objects. */
export type AimAssistTargetLike = AimAssistTarget | THREE.Object3D;

/** Returns the hit distance along the ray, or null/undefined when nothing blocks it. */
export type AimAssistObstacleTester = (
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  maxDistance: number,
) => number | null | undefined;

/** Either a list of obstacle objects for Three.js `Raycaster` or a custom line-of-sight tester. */
export type AimAssistObstacles = readonly THREE.Object3D[] | AimAssistObstacleTester;

export interface AimAssistInput {
  /** Left stick, right positive. */
  moveX: number;
  /** Left stick, forward positive. */
  moveY: number;
  /** Right stick, right positive. */
  lookX: number;
  /** Right stick, up positive. */
  lookY: number;
  /** True while aiming down sights. */
  ads: boolean;
  /** False once the player has moved the mouse; defaults to true. */
  usingGamepad?: boolean;
  /** True for touch drag look input (still allowed when usingGamepad is false). */
  usingTouch?: boolean;
  /** True while the player is actively dragging the look zone / firing / ADS on touch. */
  touchLookActive?: boolean;
  firing?: boolean;
}

export interface AimAssistResult {
  /** Multiplier for the right-stick look delta. 0 while hard-locked. */
  lookSensitivityMultiplier: number;
  /** Yaw offset to add to the camera (radians, same convention as game yaw). */
  yawDelta: number;
  /** Pitch offset to add to the camera (radians). */
  pitchDelta: number;
  /** Currently assisted target, or null. */
  activeTarget: AimAssistTarget | null;
}

interface Candidate {
  target: AimAssistTarget;
  id: string;
  center: THREE.Vector3;
  dir: THREE.Vector3;
  distance: number;
  angle: number;
  bodyAngle: number;
  score: number;
  blocked: boolean;
  wrapper: AimAssistTarget | null;
}

const DEG2RAD = Math.PI / 180;
const LOS_MARGIN = 0.25;
const MOVE_TRIGGER_THRESHOLD = 0.15;
const LIGHT_LOOK_MIN = 0.04;
const LIGHT_LOOK_MAX = 0.85;
const RESIST_LOOK_MIN = 0.55;
const RESIST_LOOK_SPAN = 0.3;
const DEBUG_SEGMENTS = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function neutralResult(): AimAssistResult {
  return { lookSensitivityMultiplier: 1, yawDelta: 0, pitchDelta: 0, activeTarget: null };
}

export class AimAssistSystem {
  private config: AimAssistConfig;
  private currentTargetId: string | null = null;
  private activeTarget: AimAssistTarget | null = null;

  private debugScene: THREE.Scene | null = null;
  private debugLine: THREE.LineSegments | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly candidatePool: Candidate[] = [];
  private readonly origin = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(config: Partial<AimAssistConfig> = {}, options?: { scene?: THREE.Scene | null }) {
    this.config = { ...DEFAULT_AIM_ASSIST_CONFIG, ...config };
    if (options?.scene) this.debugScene = options.scene;
  }

  setConfig(config: Partial<AimAssistConfig>): void {
    this.config = { ...DEFAULT_AIM_ASSIST_CONFIG, ...config };
    if (!this.config.debugDraw && this.debugLine) this.debugLine.visible = false;
  }

  getConfig(): AimAssistConfig {
    return { ...this.config };
  }

  setDebugScene(scene: THREE.Scene | null): void {
    if (this.debugScene === scene) return;
    this.removeDebugLine();
    this.debugScene = scene;
  }

  /** Clears target stickiness (pause, menu, respawn, settings change). */
  reset(): void {
    this.currentTargetId = null;
    this.activeTarget = null;
    if (this.debugLine) this.debugLine.visible = false;
  }

  dispose(): void {
    this.removeDebugLine();
    this.debugScene = null;
  }

  private removeDebugLine(): void {
    if (!this.debugLine) return;
    this.debugScene?.remove(this.debugLine);
    this.debugLine.geometry.dispose();
    const material = this.debugLine.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material.dispose();
    this.debugLine = null;
  }

  /**
   * Runs the two-layer aim assist for one frame.
   *
   * @param dt Frame delta in seconds.
   * @param input Gamepad stick/trigger state for this frame.
   * @param camera The active view camera (must be oriented in `YXZ` yaw/pitch convention).
   * @param targets Living enemies (bots, zombies, or generic `Object3D`s).
   * @param obstacles World blockers for line-of-sight (object list or raycast callback).
   */
  update(
    dt: number,
    input: AimAssistInput,
    camera: THREE.Camera,
    targets: ReadonlyArray<AimAssistTargetLike>,
    obstacles?: AimAssistObstacles,
  ): AimAssistResult {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    const config = this.config;

    const isTouch = input.usingTouch === true;
    if (
      !config.enabled ||
      (input.usingGamepad === false && !isTouch) ||
      clamp(config.strength, 0, 1) <= 0
    ) {
      this.reset();
      return neutralResult();
    }

    const detectionRad = Math.max(0, config.detectionAngleDeg) * DEG2RAD;
    if (detectionRad <= 0 || config.maxRange <= 0 || targets.length === 0) {
      this.currentTargetId = null;
      this.activeTarget = null;
      this.updateDebug(null, detectionRad);
      return neutralResult();
    }

    camera.getWorldPosition(this.origin);
    camera.getWorldDirection(this.forward);

    const bias = clamp(config.targetHeightBias, 0, 1);
    const pool = this.candidatePool;
    let candidateCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const raw = targets[i];
      let id: string;
      let sourceTarget: AimAssistTarget | null = null;
      let sourceObject: THREE.Object3D | null = null;
      let feetX = 0;
      let feetY = 0;
      let feetZ = 0;
      let centerX: number;
      let centerY: number;
      let centerZ: number;
      let height = 1.8;
      let radius: number;
      let weight = 1;

      if ((raw as THREE.Object3D).isObject3D) {
        const obj = raw as THREE.Object3D;
        if (obj.visible === false) continue;
        const data = obj.userData ?? {};
        if (data.isAlive === false) continue;
        obj.getWorldPosition(this.tmpPos);
        height = typeof data.aimAssistHeight === 'number' ? data.aimAssistHeight : 1.8;
        radius = typeof data.aimAssistRadius === 'number' ? data.aimAssistRadius : 0.4;
        id = typeof data.aimAssistId === 'string' ? data.aimAssistId : obj.uuid;
        feetX = this.tmpPos.x;
        feetY = this.tmpPos.y;
        feetZ = this.tmpPos.z;
        centerX = feetX;
        centerY = feetY + height * bias;
        centerZ = feetZ;
        sourceObject = obj;
      } else {
        const t = raw as AimAssistTarget;
        if (t.isAlive === false) continue;
        height = t.height ?? 1.8;
        if (t.boundingBox) {
          const box = t.boundingBox;
          centerX = (box.min.x + box.max.x) * 0.5;
          centerY = box.min.y + (box.max.y - box.min.y) * bias;
          centerZ = (box.min.z + box.max.z) * 0.5;
          radius =
            t.radius ??
            Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.5;
        } else {
          centerX = t.position.x;
          centerY = t.position.y + height * bias;
          centerZ = t.position.z;
          radius = t.radius ?? 0.4;
        }
        weight = clamp(t.weight ?? 1, 0.2, 3);
        id = t.id ?? t.object3D?.uuid ?? `target-${i}`;
        sourceTarget = t;
      }

      radius = Math.max(0.05, radius);
      const dx = centerX - this.origin.x;
      const dy = centerY - this.origin.y;
      const dz = centerZ - this.origin.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance < 0.05 || distance > config.maxRange) continue;

      const dirX = dx / distance;
      const dirY = dy / distance;
      const dirZ = dz / distance;
      const dot = this.forward.x * dirX + this.forward.y * dirY + this.forward.z * dirZ;
      if (dot <= 0) continue;

      const angle = Math.acos(clamp(dot, -1, 1));
      const bodyAngle = Math.atan2(radius, Math.max(distance, 0.1));
      const effectiveCone = detectionRad + bodyAngle;
      if (angle > effectiveCone) continue;

      let candidate = pool[candidateCount];
      if (!candidate) {
        candidate = {
          target: { position: new THREE.Vector3() },
          id: '',
          center: new THREE.Vector3(),
          dir: new THREE.Vector3(),
          distance: 0,
          angle: 0,
          bodyAngle: 0,
          score: 0,
          blocked: false,
          wrapper: null,
        };
        pool.push(candidate);
      }
      candidateCount++;

      if (sourceObject) {
        if (!candidate.wrapper) {
          candidate.wrapper = {
            position: new THREE.Vector3(),
            radius,
            height,
            isAlive: true,
          };
        }
        const wrapper = candidate.wrapper;
        wrapper.id = id;
        wrapper.object3D = sourceObject;
        wrapper.position.set(feetX, feetY, feetZ);
        wrapper.radius = radius;
        wrapper.height = height;
        candidate.target = wrapper;
      } else {
        candidate.target = sourceTarget!;
      }

      candidate.id = id;
      candidate.center.set(centerX, centerY, centerZ);
      candidate.dir.set(dirX, dirY, dirZ);
      candidate.distance = distance;
      candidate.angle = angle;
      candidate.bodyAngle = bodyAngle;
      candidate.score =
        (angle / Math.max(effectiveCone, 1e-4) + 0.15 * (distance / config.maxRange)) * weight;
      candidate.blocked = false;
    }

    if (candidateCount === 0) {
      this.currentTargetId = null;
      this.activeTarget = null;
      this.updateDebug(null, detectionRad);
      return neutralResult();
    }

    // Pick the best target, test line-of-sight only for candidates we would actually use,
    // and keep the current target until another is meaningfully closer (hysteresis).
    const hysteresisRad = Math.max(0, config.hysteresisDeg) * DEG2RAD;
    let chosen: Candidate | null = null;
    for (;;) {
      let best: Candidate | null = null;
      let current: Candidate | null = null;
      for (let i = 0; i < candidateCount; i++) {
        const candidate = pool[i];
        if (candidate.blocked) continue;
        if (!best || candidate.score < best.score) best = candidate;
        if (candidate.id === this.currentTargetId) current = candidate;
      }
      if (!best) break;

      let pick = best;
      if (current && best.id !== current.id) {
        if (current.angle - best.angle <= hysteresisRad) pick = current;
      } else if (current) {
        pick = current;
      }

      if (
        obstacles &&
        pick.distance > LOS_MARGIN + 0.05 &&
        this.isBlocked(this.origin, pick.dir, pick.distance - LOS_MARGIN, obstacles)
      ) {
        pick.blocked = true;
        continue;
      }
      chosen = pick;
      break;
    }

    if (!chosen) {
      this.currentTargetId = null;
      this.activeTarget = null;
      this.updateDebug(null, detectionRad);
      return neutralResult();
    }

    this.currentTargetId = chosen.id;
    this.activeTarget = chosen.target;

    const strength = clamp(config.strength, 0, 1);
    const adsBonus = input.ads ? Math.max(0, config.adsBonusMultiplier) : 1;
    const effectiveStrength = clamp(strength * adsBonus, 0, 1);

    const yaw = Math.atan2(-this.forward.x, -this.forward.z);
    const pitch = Math.asin(clamp(this.forward.y, -1, 1));
    const desiredYaw = Math.atan2(-chosen.dir.x, -chosen.dir.z);
    const desiredPitch = Math.asin(clamp(chosen.dir.y, -1, 1));
    const yawError = wrapAngle(desiredYaw - yaw);
    const pitchError = desiredPitch - pitch;

    if (config.hardLock && effectiveStrength > 0) {
      // Full lock: ignore player look input and pin the crosshair to the target centre.
      this.updateDebug(chosen, detectionRad);
      return {
        lookSensitivityMultiplier: 0,
        yawDelta: yawError,
        pitchDelta: pitchError,
        activeTarget: this.activeTarget,
      };
    }

    // Layer 1: crosshair slowdown, smoothly reaching the minimum over the body.
    const inner = chosen.bodyAngle * 0.7;
    const outer = detectionRad + chosen.bodyAngle;
    const proximity = clamp(1 - (chosen.angle - inner) / Math.max(outer - inner, 1e-4), 0, 1);
    const minSensitivity = 1 - (1 - clamp(config.slowdownFactor, 0.05, 1)) * effectiveStrength;
    const lookSensitivityMultiplier = 1 + (minSensitivity - 1) * proximity;

    // Layer 2: rotational magnetism only while moving or lightly touching the look stick.
    const moveMag = Math.hypot(input.moveX, input.moveY);
    const lookMag = Math.hypot(input.lookX, input.lookY);
    const moving = moveMag > MOVE_TRIGGER_THRESHOLD;
    const lightLook = lookMag > LIGHT_LOOK_MIN && lookMag <= LIGHT_LOOK_MAX;
    const touchRotational =
      isTouch && (input.touchLookActive === true || input.ads || input.firing === true);

    let yawDelta = 0;
    let pitchDelta = 0;
    if (isTouch ? touchRotational : moving || lightLook) {
      let resistance = 1;
      // Pushing the right stick hard away from the target breaks the rotational pull.
      if (lookMag > RESIST_LOOK_MIN && input.lookX * yawError > 0) {
        resistance = clamp(1 - (lookMag - RESIST_LOOK_MIN) / RESIST_LOOK_SPAN, 0, 1);
      }
      const power = clamp(config.rotationalStrength, 0, 4) * effectiveStrength * resistance;
      if (power > 0) {
        const maxYawRate = Math.max(0, config.maxRotationalYawRate) * power;
        const maxPitchRate = Math.max(0, config.maxRotationalPitchRate) * power;
        const yawRate = clamp(yawError * config.rotationalFollowGain, -maxYawRate, maxYawRate);
        const pitchRate = clamp(pitchError * config.rotationalFollowGain, -maxPitchRate, maxPitchRate);
        yawDelta = yawRate * step;
        pitchDelta = pitchRate * step;
      }
    }

    this.updateDebug(chosen, detectionRad);
    return {
      lookSensitivityMultiplier,
      yawDelta,
      pitchDelta,
      activeTarget: this.activeTarget,
    };
  }

  private isBlocked(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number,
    obstacles: AimAssistObstacles,
  ): boolean {
    if (typeof obstacles === 'function') {
      const hit = obstacles(origin, direction, maxDistance);
      return typeof hit === 'number' && Number.isFinite(hit) && hit >= 0 && hit <= maxDistance;
    }
    if (obstacles.length === 0) return false;
    this.raycaster.set(origin, direction);
    this.raycaster.near = 0;
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(obstacles as THREE.Object3D[], true);
    return hits.length > 0 && hits[0].distance <= maxDistance;
  }

  private updateDebug(chosen: Candidate | null, detectionRad: number): void {
    if (!this.config.debugDraw) {
      if (this.debugLine) this.debugLine.visible = false;
      return;
    }
    if (!this.debugScene) return;

    if (!this.debugLine) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(DEBUG_SEGMENTS * 2 * 3), 3),
      );
      const material = new THREE.LineBasicMaterial({
        color: 0x66ffcc,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
        depthWrite: false,
      });
      this.debugLine = new THREE.LineSegments(geometry, material);
      this.debugLine.frustumCulled = false;
      this.debugLine.renderOrder = 999;
      this.debugScene.add(this.debugLine);
    }
    const line = this.debugLine;
    line.visible = true;
    const attribute = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    let cursor = 0;

    const yaw = Math.atan2(-this.forward.x, -this.forward.z);
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.up.crossVectors(this.right, this.forward);
    if (this.up.lengthSq() < 1e-6) this.up.set(0, 1, 0);
    else this.up.normalize();

    const cos = Math.cos(detectionRad);
    const sin = Math.sin(detectionRad);
    const range = Math.min(this.config.maxRange, 80);
    const start = this.tmpVec.copy(this.origin).addScaledVector(this.forward, 0.4);
    const writeRay = (rx: number, ry: number) => {
      array[cursor++] = start.x;
      array[cursor++] = start.y;
      array[cursor++] = start.z;
      const ex = this.forward.x * cos + (this.right.x * rx + this.up.x * ry) * sin;
      const ey = this.forward.y * cos + (this.right.y * rx + this.up.y * ry) * sin;
      const ez = this.forward.z * cos + (this.right.z * rx + this.up.z * ry) * sin;
      array[cursor++] = start.x + ex * range;
      array[cursor++] = start.y + ey * range;
      array[cursor++] = start.z + ez * range;
    };
    writeRay(-1, 0);
    writeRay(1, 0);
    writeRay(0, -1);
    writeRay(0, 1);

    if (chosen) {
      array[cursor++] = this.origin.x;
      array[cursor++] = this.origin.y;
      array[cursor++] = this.origin.z;
      array[cursor++] = chosen.center.x;
      array[cursor++] = chosen.center.y;
      array[cursor++] = chosen.center.z;
    } else {
      array[cursor++] = 0;
      array[cursor++] = 0;
      array[cursor++] = 0;
      array[cursor++] = 0;
      array[cursor++] = 0;
      array[cursor++] = 0;
    }
    // Fill the remaining unused segment with a degenerate point.
    while (cursor < array.length) array[cursor++] = 0;
    attribute.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }
}
