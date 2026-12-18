import * as THREE from 'three';
import { createGunKit } from './cartoonGunKit';

export interface CartoonShotgun {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: { pump: THREE.Group; shells: THREE.Group; loadingShell: THREE.Group };
}

/** Chunky pump shotgun, muzzle down -Z, local length ~1.27 units. */
export function createCartoonShotgun(outlineScale = 1.045): CartoonShotgun {
  const { group, mats, tex, box, cylZ, cylX, cylY, add, attach, sideDecal } = createGunKit(outlineScale);
  group.name = 'CartoonShotgun';
  const PI = Math.PI;

  // -------------------------------------------------------------------------
  // Twin tubes: main barrel, under-barrel magazine tube, muzzle brake and sight
  // -------------------------------------------------------------------------
  add(cylZ(0.035, 0.3, 12), mats.metalDark, 0, 0.105, -0.64, { outline: 1.05 });
  add(cylZ(0.026, 0.05, 12), mats.rubber, 0, 0.105, -0.78, { outline: false });
  // Boxy slotted brake.
  add(cylZ(0.047, 0.1, 12), mats.metal, 0, 0.105, -0.81, { outline: 1.06 });
  for (const z of [-0.77, -0.81, -0.85]) {
    add(cylZ(0.052, 0.016, 12), mats.metalDark, 0, 0.105, z, { outline: 1.05 });
  }
  for (const z of [-0.78, -0.81, -0.84]) {
    add(box(0.08, 0.012, 0.018), mats.rubber, 0, 0.15, z, { outline: false, noShadow: true });
    add(box(0.08, 0.012, 0.018), mats.rubber, 0, 0.06, z, { outline: false, noShadow: true });
  }
  // Under-barrel tube, front cap and band.
  add(cylZ(0.027, 0.32, 12), mats.metalDark, 0, 0.045, -0.58, { outline: 1.05 });
  add(cylZ(0.034, 0.055, 12), mats.metal, 0, 0.045, -0.73, { outline: 1.05 });
  add(cylZ(0.016, 0.012, 10), mats.rubber, 0, 0.045, -0.762, { outline: false });
  add(cylZ(0.035, 0.022, 12), mats.metalLight, 0, 0.045, -0.685, { outline: 1.04 });
  add(cylZ(0.034, 0.022, 12), mats.metalLight, 0, 0.045, -0.47, { outline: 1.04 });
  // Front sight blade on a small ramp.
  add(box(0.03, 0.03, 0.05), mats.metalDark, 0, 0.165, -0.73, { outline: 1.04 });
  add(box(0.012, 0.05, 0.018), mats.metalLight, 0, 0.195, -0.73, { outline: 1.04 });

  // -------------------------------------------------------------------------
  // Sliding orange pump forend with ribs and hazard stripes
  // -------------------------------------------------------------------------
  const pump = new THREE.Group();
  pump.name = 'shotgunPump';
  group.add(pump);
  attach(pump, box(0.145, 0.125, 0.24), mats.orange, 0, 0.025, -0.48, { outline: 1.065 });
  attach(pump, box(0.15, 0.028, 0.22), mats.orangeDark, 0, -0.035, -0.48, { outline: 1.05 });
  attach(pump, box(0.12, 0.028, 0.22), mats.orangeDark, 0, 0.098, -0.48, { outline: 1.05 });
  for (let i = 0; i < 6; i++) {
    const z = -0.575 + i * 0.038;
    for (const side of [-1, 1] as const) {
      attach(pump, box(0.012, 0.072, 0.018), mats.orangeDark, side * 0.073, 0.022, z, { outline: false, noShadow: true });
    }
  }
  for (const side of [-1, 1] as const) {
    sideDecal(pump, tex.hazard, 0.12, 0.046, 0.062, -0.48, 0.074, side, 5);
    sideDecal(pump, tex.warning, 0.036, 0.036, 0.012, -0.395, 0.074, side, 6);
  }

  // -------------------------------------------------------------------------
  // Receiver: khaki body, dark upper, energy cell, skull, ejection port
  // -------------------------------------------------------------------------
  add(box(0.145, 0.14, 0.36), mats.khaki, 0, 0.075, -0.02, { outline: 1.065 });
  add(box(0.132, 0.062, 0.34), mats.metalDark, 0, 0.15, -0.02, { outline: 1.055 });
  add(box(0.14, 0.035, 0.22), mats.khakiDark, 0, 0.005, -0.02, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    add(box(0.01, 0.058, 0.2), mats.metalDark, side * 0.072, 0.15, -0.12, { outline: false });
    sideDecal(group, tex.energy, 0.16, 0.048, 0.15, -0.12, 0.078, side, 6);
    add(box(0.012, 0.014, 0.01), mats.metalLight, side * 0.078, 0.165, -0.208, { outline: false });
    add(box(0.012, 0.014, 0.01), mats.metalLight, side * 0.078, 0.165, -0.032, { outline: false });
  }
  sideDecal(group, tex.skull, 0.075, 0.075, 0.072, 0.005, 0.074, -1, 6);
  sideDecal(group, tex.warning, 0.04, 0.04, 0.09, 0.11, 0.074, -1, 6);
  // Right-side ejection port and loading gate.
  add(box(0.012, 0.045, 0.1), mats.rubber, 0.073, 0.115, -0.02, { outline: false });
  add(box(0.012, 0.028, 0.065), mats.metalLight, 0.074, 0.055, -0.02, { outline: false });

  // Side saddle with four vertical red shells (brass bases down) on the left.
  const shells = new THREE.Group();
  shells.name = 'shotgunShells';
  group.add(shells);
  attach(shells, box(0.016, 0.085, 0.2), mats.rubber, -0.086, 0.075, 0.13, { outline: 1.04 });
  for (let i = 0; i < 4; i++) {
    const z = 0.06 + i * 0.047;
    attach(shells, cylY(0.014, 0.074, 10), mats.shellRed, -0.1, 0.095, z, { outline: 1.03 });
    attach(shells, cylY(0.0155, 0.022, 10), mats.brass, -0.1, 0.052, z, { outline: 1.03 });
    attach(shells, cylY(0.012, 0.008, 10), mats.brassDark, -0.1, 0.135, z, { outline: false });
  }
  attach(shells, box(0.012, 0.02, 0.2), mats.metalDark, -0.1, 0.15, 0.13, { outline: false });
  attach(shells, box(0.012, 0.02, 0.2), mats.metalDark, -0.1, 0.035, 0.13, { outline: false });

  // -------------------------------------------------------------------------
  // Top rail with low-profile rear iron sights (no optic)
  // -------------------------------------------------------------------------
  add(box(0.056, 0.018, 0.42), mats.metalDark, 0, 0.195, -0.1, { outline: 1.04 });
  for (let z = -0.3; z <= 0.08; z += 0.042) {
    add(box(0.062, 0.02, 0.026), mats.metalLight, 0, 0.21, z, { outline: false, noShadow: true });
  }
  add(box(0.062, 0.018, 0.066), mats.metalDark, 0, 0.226, 0.04, { outline: 1.04 });
  add(box(0.014, 0.034, 0.026), mats.metalDark, -0.024, 0.249, 0.04, { outline: 1.03 });
  add(box(0.014, 0.034, 0.026), mats.metalDark, 0.024, 0.249, 0.04, { outline: 1.03 });
  add(box(0.03, 0.012, 0.022), mats.metal, 0, 0.239, 0.04, { outline: false });

  // -------------------------------------------------------------------------
  // Trigger group and bandage-wrapped grip
  // -------------------------------------------------------------------------
  add(box(0.03, 0.07, 0.018), mats.metalDark, 0, -0.045, 0.025, { outline: 1.05 });
  add(box(0.03, 0.018, 0.11), mats.metalDark, 0, -0.088, 0.07, { outline: 1.05 });
  add(box(0.03, 0.08, 0.018), mats.metalDark, 0, -0.04, 0.118, { outline: 1.05 });
  add(box(0.015, 0.05, 0.022), mats.metalLight, 0, -0.035, 0.06, { rx: -0.28, outline: false });
  const grip = new THREE.Group();
  grip.position.set(0, -0.075, 0.13);
  grip.rotation.x = -0.22;
  group.add(grip);
  attach(grip, box(0.1, 0.2, 0.11), mats.bandage, 0, -0.095, 0, { outline: 1.06 });
  attach(grip, box(0.107, 0.03, 0.117), mats.bandageDark, 0, 0.01, 0, { outline: false });
  attach(grip, box(0.107, 0.028, 0.117), mats.bandageDark, 0, -0.06, 0, { outline: false });
  attach(grip, box(0.106, 0.024, 0.116), mats.bandageDark, 0, -0.12, 0, { outline: false });
  attach(grip, box(0.104, 0.045, 0.114), mats.rubber, 0, -0.185, 0, { outline: 1.05 });
  attach(grip, box(0.102, 0.04, 0.112), mats.bandageDark, 0, -0.15, 0, { rz: 0.12, outline: false });

  // -------------------------------------------------------------------------
  // Khaki shoulder stock with a cut-out, rubber butt pad and tape wraps
  // -------------------------------------------------------------------------
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.22, -0.015);
  stockShape.lineTo(0.37, -0.015);
  stockShape.lineTo(0.43, 0.03);
  stockShape.lineTo(0.43, 0.14);
  stockShape.lineTo(0.39, 0.18);
  stockShape.lineTo(0.26, 0.175);
  stockShape.lineTo(0.16, 0.14);
  stockShape.lineTo(0.15, 0.03);
  stockShape.closePath();
  const stockHole = new THREE.Path();
  stockHole.moveTo(0.235, 0.055);
  stockHole.lineTo(0.285, 0.12);
  stockHole.lineTo(0.385, 0.12);
  stockHole.lineTo(0.395, 0.065);
  stockHole.lineTo(0.3, 0.04);
  stockHole.closePath();
  stockShape.holes.push(stockHole);
  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 4,
  });
  stockGeo.translate(0, 0, -0.04);
  stockGeo.rotateY(-PI / 2);
  add(stockGeo, mats.khaki, 0, 0, 0, { outline: 1.065 });
  add(box(0.09, 0.18, 0.035), mats.rubber, 0, 0.085, 0.445, { outline: 1.06 });
  add(box(0.095, 0.035, 0.04), mats.khakiDark, 0, 0.165, 0.42, { outline: 1.04 });
  add(box(0.085, 0.022, 0.055), mats.khakiDark, 0, 0.195, 0.28, { outline: 1.04 });
  add(box(0.09, 0.03, 0.065), mats.bandage, 0, 0.188, 0.3, { outline: 1.05 });
  add(box(0.093, 0.01, 0.068), mats.bandageDark, 0, 0.188, 0.3, { outline: false });
  add(cylX(0.022, 0.1, 10), mats.metalDark, 0, 0.075, 0.17, { outline: 1.05 });
  add(cylX(0.011, 0.115, 8), mats.metalLight, 0, 0.075, 0.17, { outline: false });

  // Dedicated red 12-gauge shell used during shell-by-shell reload animation (hidden at rest).
  const loadingShell = new THREE.Group();
  loadingShell.name = 'shotgunLoadingShell';
  loadingShell.visible = false;
  attach(loadingShell, cylZ(0.017, 0.082, 10), mats.shellRed, 0, 0, -0.01, { outline: 1.08, noShadow: true });
  attach(loadingShell, cylZ(0.0185, 0.025, 10), mats.brass, 0, 0, 0.036, { outline: 1.08, noShadow: true });
  attach(loadingShell, cylZ(0.014, 0.01, 10), mats.brassDark, 0, 0, -0.052, { outline: false, noShadow: true });
  group.add(loadingShell);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'shotgunMuzzle';
  muzzlePoint.position.set(0, 0.105, -0.87);
  group.add(muzzlePoint);

  return { group, muzzlePoint, reloadParts: { pump, shells, loadingShell } };
}
