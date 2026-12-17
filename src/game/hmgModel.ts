import * as THREE from 'three';
import { createGunKit } from './cartoonGunKit';

export interface CartoonHmg {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: { ammoBox: THREE.Group; chargingHandle: THREE.Group };
}

/** Heavy wasteland machine gun, muzzle down -Z, local length ~1.46 units. */
export function createCartoonHmg(outlineScale = 1.045): CartoonHmg {
  const { group, mats, tex, box, cylZ, cylX, cylY, coneZ, add, attach, sideDecal } = createGunKit(outlineScale);
  group.name = 'CartoonHMG';
  const PI = Math.PI;

  // -------------------------------------------------------------------------
  // Long heavy barrel, perforated dark/orange shroud, brake and front sight
  // -------------------------------------------------------------------------
  add(cylZ(0.036, 0.5, 12), mats.metalDark, 0, 0.11, -0.72, { outline: 1.05 });
  // Dark perforated shroud section.
  add(cylZ(0.066, 0.3, 14), mats.metal, 0, 0.11, -0.74, { outline: 1.06 });
  for (const side of [-1, 1] as const) {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 5; i++) {
        const z = -0.83 + i * 0.05;
        const y = 0.11 + (row === 0 ? 0.028 : -0.028);
        attach(group, cylX(0.013, 0.014, 8), mats.rubber, side * 0.064, y, z, { outline: false, noShadow: true });
      }
    }
  }
  // Orange perforated heat shield.
  add(cylZ(0.078, 0.16, 14), mats.orange, 0, 0.11, -0.52, { outline: 1.06 });
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      attach(group, cylX(0.013, 0.014, 8), mats.rubber, side * 0.076, 0.11, -0.565 + i * 0.045, { outline: false, noShadow: true });
    }
  }
  add(cylZ(0.072, 0.03, 14), mats.orangeDark, 0, 0.11, -0.445, { outline: 1.05 });
  add(cylZ(0.072, 0.03, 14), mats.metalDark, 0, 0.11, -0.60, { outline: 1.05 });
  // Big boxy muzzle brake with three ports.
  add(box(0.115, 0.115, 0.16), mats.metal, 0, 0.11, -0.94, { outline: 1.06 });
  for (const z of [-1.0, -0.94, -0.88]) {
    add(box(0.122, 0.12, 0.024), mats.metalDark, 0, 0.11, z, { outline: 1.04 });
    add(box(0.08, 0.016, 0.018), mats.rubber, 0, 0.17, z, { outline: false, noShadow: true });
    add(box(0.08, 0.016, 0.018), mats.rubber, 0, 0.05, z, { outline: false, noShadow: true });
  }
  add(cylZ(0.036, 0.014, 12), mats.rubber, 0, 0.11, -1.014, { outline: false });
  // Front sight and folded bipod.
  add(box(0.03, 0.05, 0.05), mats.metalDark, 0, 0.2, -0.84, { outline: 1.04 });
  add(box(0.012, 0.045, 0.018), mats.metalLight, 0, 0.245, -0.84, { outline: false });
  add(box(0.02, 0.02, 0.3), mats.metalDark, -0.08, 0.03, -0.74, { rz: 0.16, outline: 1.04 });
  add(box(0.02, 0.02, 0.3), mats.metalDark, 0.08, 0.03, -0.74, { rz: -0.16, outline: 1.04 });
  add(box(0.22, 0.03, 0.04), mats.metalDark, 0, 0.03, -0.62, { outline: 1.04 });

  // -------------------------------------------------------------------------
  // Under-barrel handguard, hazard stripes and feed tray lip
  // -------------------------------------------------------------------------
  add(box(0.17, 0.1, 0.26), mats.khaki, 0, 0.015, -0.3, { outline: 1.06 });
  add(box(0.18, 0.035, 0.24), mats.orangeDark, 0, -0.035, -0.3, { outline: 1.05 });
  add(box(0.185, 0.024, 0.26), mats.metalDark, 0, 0.068, -0.3, { outline: 1.05 });
  for (let i = 0; i < 4; i++) {
    add(box(0.012, 0.065, 0.03), mats.khakiDark, 0.091, 0.0, -0.37 + i * 0.05, { outline: false, noShadow: true });
    add(box(0.012, 0.065, 0.03), mats.khakiDark, -0.091, 0.0, -0.37 + i * 0.05, { outline: false, noShadow: true });
  }
  add(box(0.19, 0.02, 0.08), mats.metalDark, 0, 0.0, -0.15, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    sideDecal(group, tex.hazard, 0.13, 0.06, 0.045, -0.31, 0.092, side, 5);
  }

  // -------------------------------------------------------------------------
  // Carry handle arched over the receiver
  // -------------------------------------------------------------------------
  add(box(0.1, 0.05, 0.07), mats.metalDark, 0, 0.235, -0.3, { outline: 1.05 });
  add(box(0.1, 0.05, 0.07), mats.metalDark, 0, 0.235, 0.08, { outline: 1.05 });
  add(box(0.07, 0.2, 0.06), mats.khakiDark, 0, 0.33, -0.3, { rx: -0.16, outline: 1.06 });
  add(box(0.07, 0.2, 0.06), mats.khakiDark, 0, 0.33, 0.08, { rx: 0.16, outline: 1.06 });
  add(box(0.095, 0.075, 0.42), mats.khaki, 0, 0.435, -0.11, { outline: 1.065 });
  for (let i = 0; i < 5; i++) {
    add(box(0.098, 0.02, 0.05), mats.bandageDark, 0, 0.46, -0.29 + i * 0.09, { outline: false });
  }
  add(box(0.06, 0.025, 0.36), mats.metalDark, 0, 0.478, -0.11, { outline: 1.04 });

  // -------------------------------------------------------------------------
  // Wide two-tone receiver, energy cell, 05 markings, wires and rail
  // -------------------------------------------------------------------------
  add(box(0.18, 0.19, 0.44), mats.metal, 0, 0.095, -0.04, { outline: 1.065 });
  add(box(0.165, 0.1, 0.4), mats.khaki, 0, 0.155, -0.04, { outline: 1.06 });
  add(box(0.175, 0.05, 0.34), mats.khakiDark, 0, 0.03, -0.04, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    add(box(0.012, 0.062, 0.22), mats.metalDark, side * 0.092, 0.12, 0.0, { outline: false });
    sideDecal(group, tex.energy, 0.19, 0.05, 0.12, 0.0, 0.099, side, 6);
    add(box(0.014, 0.016, 0.01), mats.metalLight, side * 0.099, 0.14, -0.098, { outline: false });
    add(box(0.014, 0.016, 0.01), mats.metalLight, side * 0.099, 0.14, 0.098, { outline: false });
    sideDecal(group, tex.code, 0.07, 0.07, 0.15, 0.17, 0.1, side, 6);
    sideDecal(group, tex.code, 0.06, 0.06, 0.085, -0.02, 0.1, side, 6);
    sideDecal(group, tex.warning, 0.042, 0.042, 0.16, 0.08, 0.1, side, 6);
  }
  // Exposed wire looping from the receiver up to the carry handle.
  add(box(0.014, 0.014, 0.24), mats.rubber, 0.075, 0.2, 0.12, { rx: 0.28, outline: false });
  add(box(0.014, 0.12, 0.014), mats.rubber, 0.075, 0.27, 0.03, { rx: -0.2, outline: false });
  add(cylX(0.016, 0.03, 8), mats.brassDark, 0.082, 0.2, 0.1, { outline: false });
  add(box(0.065, 0.02, 0.42), mats.metalDark, 0, 0.21, -0.02, { outline: 1.04 });
  for (let z = -0.2; z <= 0.16; z += 0.042) {
    add(box(0.07, 0.02, 0.026), mats.metalLight, 0, 0.225, z, { outline: false, noShadow: true });
  }
  // Rear notch sights.
  add(box(0.06, 0.02, 0.06), mats.metalDark, 0, 0.245, 0.135, { outline: 1.04 });
  add(box(0.014, 0.032, 0.025), mats.metalDark, -0.024, 0.27, 0.135, { outline: 1.03 });
  add(box(0.014, 0.032, 0.025), mats.metalDark, 0.024, 0.27, 0.135, { outline: 1.03 });

  // -------------------------------------------------------------------------
  // Trigger group and bandage-wrapped grip
  // -------------------------------------------------------------------------
  add(box(0.03, 0.075, 0.02), mats.metalDark, 0, -0.035, 0.07, { outline: 1.05 });
  add(box(0.03, 0.02, 0.12), mats.metalDark, 0, -0.085, 0.12, { outline: 1.05 });
  add(box(0.03, 0.085, 0.02), mats.metalDark, 0, -0.035, 0.17, { outline: 1.05 });
  add(box(0.016, 0.055, 0.024), mats.metalLight, 0, -0.025, 0.105, { rx: -0.28, outline: false });
  const grip = new THREE.Group();
  grip.position.set(0, -0.075, 0.19);
  grip.rotation.x = -0.22;
  group.add(grip);
  attach(grip, box(0.105, 0.21, 0.115), mats.bandage, 0, -0.1, 0, { outline: 1.06 });
  attach(grip, box(0.112, 0.032, 0.122), mats.bandageDark, 0, 0.0, 0, { outline: false });
  attach(grip, box(0.112, 0.03, 0.122), mats.bandageDark, 0, -0.065, 0, { outline: false });
  attach(grip, box(0.11, 0.026, 0.12), mats.bandageDark, 0, -0.13, 0, { outline: false });
  attach(grip, box(0.11, 0.048, 0.12), mats.rubber, 0, -0.195, 0, { outline: 1.05 });

  // -------------------------------------------------------------------------
  // Heavy skeleton stock with tape wraps, rubber butt and skull mark
  // -------------------------------------------------------------------------
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.24, -0.03);
  stockShape.lineTo(0.39, -0.03);
  stockShape.lineTo(0.45, 0.025);
  stockShape.lineTo(0.45, 0.15);
  stockShape.lineTo(0.41, 0.19);
  stockShape.lineTo(0.29, 0.19);
  stockShape.lineTo(0.18, 0.16);
  stockShape.lineTo(0.17, 0.03);
  stockShape.closePath();
  const stockHole = new THREE.Path();
  stockHole.moveTo(0.26, 0.05);
  stockHole.lineTo(0.31, 0.135);
  stockHole.lineTo(0.405, 0.135);
  stockHole.lineTo(0.415, 0.07);
  stockHole.lineTo(0.32, 0.035);
  stockHole.closePath();
  stockShape.holes.push(stockHole);
  const stockGeo = new THREE.ExtrudeGeometry(stockShape, { depth: 0.1, bevelEnabled: false, curveSegments: 1 });
  stockGeo.translate(0, 0, -0.05);
  stockGeo.rotateY(-PI / 2);
  add(stockGeo, mats.khaki, 0, 0, 0, { outline: 1.065 });
  add(box(0.105, 0.19, 0.04), mats.rubber, 0, 0.09, 0.472, { outline: 1.06 });
  add(box(0.11, 0.045, 0.05), mats.khakiDark, 0, 0.18, 0.44, { outline: 1.04 });
  add(box(0.104, 0.05, 0.09), mats.bandage, 0, 0.2, 0.34, { outline: 1.05 });
  add(box(0.108, 0.016, 0.094), mats.bandageDark, 0, 0.2, 0.34, { outline: false });
  add(box(0.1, 0.045, 0.09), mats.bandage, 0, 0.06, 0.4, { outline: 1.05 });
  add(box(0.104, 0.015, 0.094), mats.bandageDark, 0, 0.06, 0.4, { outline: false });
  add(cylX(0.026, 0.115, 10), mats.metalDark, 0, 0.08, 0.2, { outline: 1.05 });
  add(cylX(0.013, 0.13, 8), mats.metalLight, 0, 0.08, 0.2, { outline: false });

  // -------------------------------------------------------------------------
  // Hanging khaki ammo box (reload group), feed lips and exposed brass belt
  // -------------------------------------------------------------------------
  const ammoBox = new THREE.Group();
  ammoBox.name = 'hmgAmmoBox';
  group.add(ammoBox);
  attach(ammoBox, box(0.22, 0.27, 0.26), mats.khaki, 0, -0.22, -0.02, { outline: 1.065 });
  attach(ammoBox, box(0.23, 0.045, 0.27), mats.khakiDark, 0, -0.085, -0.02, { outline: 1.05 });
  attach(ammoBox, box(0.2, 0.07, 0.24), mats.khakiDark, 0, -0.35, -0.02, { outline: 1.05 });
  attach(ammoBox, box(0.08, 0.16, 0.035), mats.metalDark, -0.12, -0.22, -0.02, { outline: 1.04 });
  attach(ammoBox, box(0.08, 0.16, 0.035), mats.metalDark, 0.12, -0.22, -0.02, { outline: 1.04 });
  attach(ammoBox, box(0.05, 0.07, 0.035), mats.metalLight, -0.12, -0.24, -0.05, { outline: 1.04 });
  attach(ammoBox, box(0.06, 0.24, 0.028), mats.bandage, 0.03, -0.22, -0.155, { outline: 1.04 });
  attach(ammoBox, box(0.06, 0.24, 0.012), mats.bandageDark, 0.03, -0.22, -0.172, { outline: false });
  attach(ammoBox, box(0.16, 0.05, 0.1), mats.khakiDark, 0, -0.07, 0.02, { outline: 1.04 });

  const belt = new THREE.Group();
  belt.name = 'hmgBelt';
  group.add(belt);
  for (let i = 0; i < 7; i++) {
    const z = 0.16 - i * 0.026;
    const y = -0.03 + (i > 3 ? (i - 3) * 0.035 : 0) + i * 0.005;
    const x = -0.1 - i * 0.003;
    attach(belt, cylY(0.013, 0.06, 8), mats.brass, x, y, z, { outline: 1.03 });
    attach(belt, cylY(0.014, 0.016, 8), mats.brassDark, x, y - 0.03, z, { outline: false });
    attach(belt, coneZ(0.013, 0.034, 8), mats.brass, x, y + 0.045, z, { rx: PI / 2, outline: 1.03 });
    attach(belt, box(0.03, 0.012, 0.014), mats.metalDark, x, y - 0.012, z, { outline: false });
  }
  add(box(0.07, 0.03, 0.08), mats.metalDark, -0.095, 0.17, 0.115, { outline: 1.04 });

  // Charging handle on the right side.
  const chargingHandle = new THREE.Group();
  chargingHandle.name = 'hmgChargingHandle';
  group.add(chargingHandle);
  attach(chargingHandle, box(0.02, 0.032, 0.1), mats.metalLight, 0.095, 0.13, 0.06, { outline: 1.05 });
  attach(chargingHandle, box(0.04, 0.05, 0.036), mats.metalDark, 0.11, 0.13, 0.115, { outline: 1.05 });
  attach(chargingHandle, box(0.014, 0.022, 0.02), mats.glowCyan, 0.125, 0.13, 0.115, { outline: false, noShadow: true });

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'hmgMuzzle';
  muzzlePoint.position.set(0, 0.11, -1.04);
  group.add(muzzlePoint);

  return { group, muzzlePoint, reloadParts: { ammoBox, chargingHandle } };
}
