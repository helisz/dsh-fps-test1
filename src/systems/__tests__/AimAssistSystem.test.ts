import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  AIM_ASSIST_PRESETS,
  AimAssistSystem,
  DEFAULT_AIM_ASSIST_CONFIG,
  TOUCH_AIM_ASSIST_PRESETS,
  aimAssistConfigForPreset,
  touchAimAssistConfigForPreset,
  type AimAssistTarget,
} from '../AimAssistSystem';

function makeCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 500);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** Target whose chest (height 1.8 * bias 0.72 = 1.296) sits at camera eye height. */
function makeTarget(id: string, x: number, z: number): AimAssistTarget {
  return {
    id,
    position: new THREE.Vector3(x, 1.6 - 1.8 * DEFAULT_AIM_ASSIST_CONFIG.targetHeightBias, z),
    radius: 0.4,
    height: 1.8,
    isAlive: true,
  };
}

const IDLE = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, ads: false };

describe('AimAssistSystem', () => {
  it('selects a target inside the cone and slows the crosshair near its centre', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem();
    const target = makeTarget('a', 0, -10);
    const result = assist.update(1 / 60, IDLE, camera, [target]);
    expect(result.activeTarget?.id).toBe('a');
    expect(result.lookSensitivityMultiplier).toBeLessThan(1);
    expect(result.lookSensitivityMultiplier).toBeGreaterThan(0.4);
    expect(result.yawDelta).toBe(0);
    expect(result.pitchDelta).toBe(0);
  });

  it('ignores targets outside the cone, beyond range, behind the camera or dead', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem({ detectionAngleDeg: 5, maxRange: 20 });
    const wide = makeTarget('wide', 10 * Math.tan(0.5), -10); // ~28.6° off axis
    const far = makeTarget('far', 0, -40);
    const behind = makeTarget('behind', 0, 10);
    const dead = { ...makeTarget('dead', 0, -10), isAlive: false };
    expect(assist.update(1 / 60, IDLE, camera, [wide, far, behind, dead]).activeTarget).toBeNull();
  });

  it('rejects occluded targets via a raycast tester and Three.js obstacle meshes', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem();
    const target = makeTarget('a', 0, -10);

    const blocked = assist.update(1 / 60, IDLE, camera, [target], () => 5);
    expect(blocked.activeTarget).toBeNull();
    const clear = assist.update(1 / 60, IDLE, camera, [target], () => null);
    expect(clear.activeTarget?.id).toBe('a');

    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.5), new THREE.MeshBasicMaterial());
    wall.position.set(0, 1.6, -5);
    wall.updateMatrixWorld(true);
    expect(assist.update(1 / 60, IDLE, camera, [target], [wall]).activeTarget).toBeNull();
  });

  it('adds rotational tracking only while moving or lightly touching the look stick', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem();
    const target = makeTarget('a', 1, -10); // off-centre to the right

    const idle = assist.update(1 / 60, IDLE, camera, [target]);
    expect(idle.activeTarget?.id).toBe('a');
    expect(idle.yawDelta).toBe(0);

    const moving = assist.update(1 / 60, { ...IDLE, moveX: 0.8 }, camera, [target]);
    expect(moving.yawDelta).toBeLessThan(0); // yaw decreases (turns right) toward the target
    expect(Math.abs(moving.pitchDelta)).toBeLessThan(Math.abs(moving.yawDelta));

    const lightLook = assist.update(1 / 60, { ...IDLE, lookX: 0.2 }, camera, [target]);
    expect(lightLook.yawDelta).toBeLessThan(0);
  });

  it('lets the player break rotational pull by pushing the right stick hard away', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem();
    const target = makeTarget('a', 2, -10); // target to the right -> yaw error negative
    const away = assist.update(1 / 60, { ...IDLE, lookX: 1, lookY: 0 }, camera, [target]);
    expect(away.yawDelta).toBe(0);
  });

  it('scales slowdown and rotational strength with strength and ADS bonus', () => {
    const camera = makeCamera();
    const target = makeTarget('a', 1, -10);
    const hip = new AimAssistSystem({ strength: 0.6 }).update(
      1 / 60,
      { ...IDLE, moveX: 0.8 },
      camera,
      [target],
    );
    const ads = new AimAssistSystem({ strength: 0.6 }).update(
      1 / 60,
      { ...IDLE, moveX: 0.8, ads: true },
      camera,
      [target],
    );
    expect(ads.lookSensitivityMultiplier).toBeLessThan(hip.lookSensitivityMultiplier);
    expect(Math.abs(ads.yawDelta)).toBeGreaterThan(Math.abs(hip.yawDelta));

    const off = new AimAssistSystem({ strength: 0 }).update(
      1 / 60,
      { ...IDLE, moveX: 0.8, ads: true },
      camera,
      [target],
    );
    expect(off.lookSensitivityMultiplier).toBe(1);
    expect(off.yawDelta).toBe(0);
  });

  it('keeps the current target until another is meaningfully closer (hysteresis)', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem({ hysteresisDeg: 1.5 });
    const targetA = makeTarget('a', 10 * Math.tan((3 * Math.PI) / 180), -10);
    const targetB = makeTarget('b', 0, -10);

    expect(assist.update(1 / 60, IDLE, camera, [targetA]).activeTarget?.id).toBe('a');
    // B is closer by 3° (> 1.5°), so the system switches.
    expect(assist.update(1 / 60, IDLE, camera, [targetA, targetB]).activeTarget?.id).toBe('b');
  });

  it('stays silent when the mouse took over and supports raw Object3D targets', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem();
    const obj = new THREE.Object3D();
    obj.position.set(0, 1.6 - 1.8 * DEFAULT_AIM_ASSIST_CONFIG.targetHeightBias, -10);
    obj.userData = { aimAssistHeight: 1.8, aimAssistRadius: 0.4, isAlive: true };
    obj.updateMatrixWorld(true);

    expect(assist.update(1 / 60, { ...IDLE, usingGamepad: false }, camera, [obj]).activeTarget).toBeNull();
    const result = assist.update(1 / 60, IDLE, camera, [obj]);
    expect(result.activeTarget?.object3D).toBe(obj);
  });

  it('hard-locks the crosshair onto the target regardless of stick input', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem(aimAssistConfigForPreset('lock'));
    const target = makeTarget('a', 10 * Math.tan((5 * Math.PI) / 180), -10);
    const result = assist.update(1 / 60, { ...IDLE, lookX: -1 }, camera, [target]);
    expect(result.activeTarget?.id).toBe('a');
    expect(result.lookSensitivityMultiplier).toBe(0);

    camera.rotation.y += result.yawDelta;
    camera.rotation.x += result.pitchDelta;
    camera.updateMatrixWorld(true);
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const centre = new THREE.Vector3(10 * Math.tan((5 * Math.PI) / 180), 1.6, -10);
    const toTarget = centre.sub(camera.position).normalize();
    expect(forward.dot(toTarget)).toBeGreaterThan(0.9999);
  });

  it('supports touch input: friction always, soft tracking only while dragging, ADS or firing', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem(touchAimAssistConfigForPreset('medium'));
    const target = makeTarget('a', 1, -10);
    const touchIdle = { ...IDLE, usingGamepad: false, usingTouch: true };

    const idle = assist.update(1 / 60, touchIdle, camera, [target]);
    expect(idle.activeTarget?.id).toBe('a');
    expect(idle.lookSensitivityMultiplier).toBeLessThan(1);
    expect(idle.yawDelta).toBe(0);

    const dragging = assist.update(1 / 60, { ...touchIdle, touchLookActive: true }, camera, [target]);
    expect(dragging.yawDelta).toBeLessThan(0);
    const ads = assist.update(1 / 60, { ...touchIdle, ads: true }, camera, [target]);
    expect(ads.yawDelta).toBeLessThan(0);
    const firing = assist.update(1 / 60, { ...touchIdle, firing: true }, camera, [target]);
    expect(firing.yawDelta).toBeLessThan(0);
    // Left-stick movement alone must not drag a touch player's crosshair.
    const moving = assist.update(1 / 60, { ...touchIdle, moveX: 0.8 }, camera, [target]);
    expect(moving.yawDelta).toBe(0);
  });

  it('prefers lower-weight targets and exposes touch presets without hard lock', () => {
    const camera = makeCamera();
    const assist = new AimAssistSystem(touchAimAssistConfigForPreset('medium'));
    const nearCentre = { ...makeTarget('bot', 0.3, -10), weight: 1.5 };
    const safer = { ...makeTarget('zombie', 0.6, -10), weight: 0.6 };
    expect(assist.update(1 / 60, IDLE, camera, [nearCentre, safer]).activeTarget?.id).toBe('zombie');

    expect(touchAimAssistConfigForPreset('off').enabled).toBe(false);
    expect(touchAimAssistConfigForPreset('low').hardLock).toBe(false);
    expect(touchAimAssistConfigForPreset('medium').hardLock).toBe(false);
    expect(touchAimAssistConfigForPreset('high').hardLock).toBe(false);
    expect(TOUCH_AIM_ASSIST_PRESETS.low.strength).toBeLessThan(
      TOUCH_AIM_ASSIST_PRESETS.medium.strength!,
    );
    expect(TOUCH_AIM_ASSIST_PRESETS.medium.strength).toBeLessThan(
      TOUCH_AIM_ASSIST_PRESETS.high.strength!,
    );
  });

  it('exposes low/medium/high/lock presets with medium as the default tuning', () => {
    expect(DEFAULT_AIM_ASSIST_CONFIG.strength).toBe(AIM_ASSIST_PRESETS.medium.strength);
    expect(DEFAULT_AIM_ASSIST_CONFIG.hardLock).toBe(false);
    expect(aimAssistConfigForPreset('lock').hardLock).toBe(true);
    expect(aimAssistConfigForPreset('low').strength).toBeLessThan(
      aimAssistConfigForPreset('medium').strength,
    );
    expect(aimAssistConfigForPreset('medium').strength).toBeLessThan(
      aimAssistConfigForPreset('high').strength,
    );
    expect(aimAssistConfigForPreset('medium').adsBonusMultiplier).toBe(1.35);
  });
});
