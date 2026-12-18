import * as THREE from 'three';
import { createGunKit } from './cartoonGunKit';

export interface CartoonSniper {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: { magazine: THREE.Group; bolt: THREE.Group; scopeLens: THREE.Object3D };
}

/** Long anti-materiel sniper, muzzle down -Z, local length ~1.42 units. */
export function createCartoonSniper(outlineScale = 1.045): CartoonSniper {
  const { group, mats, tex, box, cylZ, cylX, cylY, add, attach, sideDecal } = createGunKit(outlineScale);
  group.name = 'CartoonSniper';
  const PI = Math.PI;

  // -------------------------------------------------------------------------
  // Fluted heavy barrel, three-chamber brake and front sight
  // -------------------------------------------------------------------------
  add(cylZ(0.031, 0.42, 12), mats.metalDark, 0, 0.105, -0.68, { outline: 1.055 });
  for (let i = 0; i < 4; i++) {
    const a = -0.7 + i * 0.46;
    add(box(0.012, 0.012, 0.34), mats.rubber, Math.sin(a) * 0.031, 0.105 + Math.cos(a) * 0.031, -0.68, {
      outline: false,
      noShadow: true,
    });
  }
  add(cylZ(0.034, 0.055, 12), mats.metal, 0, 0.105, -0.5, { outline: 1.05 });
  add(box(0.1, 0.095, 0.14), mats.metal, 0, 0.105, -0.94, { outline: 1.06 });
  for (const z of [-1.0, -0.945, -0.89]) {
    add(box(0.106, 0.1, 0.022), mats.metalDark, 0, 0.105, z, { outline: 1.04 });
    add(box(0.072, 0.012, 0.016), mats.rubber, 0, 0.16, z, { outline: false, noShadow: true });
    add(box(0.072, 0.012, 0.016), mats.rubber, 0, 0.05, z, { outline: false, noShadow: true });
  }
  add(cylZ(0.034, 0.012, 12), mats.rubber, 0, 0.105, -1.012, { outline: false });
  add(box(0.026, 0.06, 0.04), mats.metalDark, 0, 0.17, -0.86, { outline: 1.04 });
  add(box(0.01, 0.04, 0.02), mats.metalLight, 0, 0.2, -0.86, { outline: false });
  // Folded bipod legs under the barrel.
  add(box(0.018, 0.016, 0.26), mats.metalDark, -0.055, 0.045, -0.58, { rz: 0.18, outline: 1.04 });
  add(box(0.018, 0.016, 0.26), mats.metalDark, 0.055, 0.045, -0.58, { rz: -0.18, outline: 1.04 });

  // -------------------------------------------------------------------------
  // Orange handguard with hazard stripes, vent block and angled foregrip
  // -------------------------------------------------------------------------
  add(box(0.155, 0.13, 0.34), mats.orange, 0, 0.09, -0.27, { outline: 1.06 });
  add(box(0.166, 0.03, 0.31), mats.orangeDark, 0, 0.158, -0.27, { outline: 1.05 });
  add(box(0.17, 0.042, 0.3), mats.orangeDark, 0, 0.018, -0.27, { outline: 1.05 });
  add(box(0.18, 0.085, 0.1), mats.metalDark, 0, 0.085, -0.4, { outline: 1.06 });
  for (let i = 0; i < 4; i++) {
    add(box(0.187, 0.05, 0.011), mats.metalLight, 0, 0.085, -0.435 + i * 0.023, { outline: false, noShadow: true });
  }
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      add(box(0.012, 0.038, 0.03), mats.rubber, side * 0.083, 0.085, -0.26 - i * 0.04, { outline: false, noShadow: true });
    }
    sideDecal(group, tex.hazard, 0.13, 0.064, 0.105, -0.155, 0.081, side, 5);
  }
  // Angled foregrip with tape.
  const fg = new THREE.Group();
  fg.position.set(0, -0.105, -0.32);
  fg.rotation.x = -0.55;
  group.add(fg);
  attach(fg, box(0.08, 0.2, 0.085), mats.olive, 0, 0, 0, { outline: 1.06 });
  attach(fg, box(0.088, 0.04, 0.092), mats.bandage, 0, -0.015, 0, { outline: 1.05 });
  attach(fg, box(0.09, 0.016, 0.094), mats.bandageDark, 0, -0.04, 0, { outline: false });
  attach(fg, box(0.086, 0.045, 0.09), mats.rubber, 0, -0.085, 0, { outline: 1.05 });
  attach(fg, box(0.06, 0.08, 0.12), mats.metalDark, 0, 0.085, 0.02, { outline: false });

  // -------------------------------------------------------------------------
  // Receiver, energy cell, warning decals, bolt and rail
  // -------------------------------------------------------------------------
  add(box(0.145, 0.12, 0.36), mats.metal, 0, 0.12, 0.0, { outline: 1.06 });
  add(box(0.135, 0.1, 0.34), mats.khaki, 0, 0.035, 0.0, { outline: 1.06 });
  add(box(0.148, 0.032, 0.3), mats.metalDark, 0, 0.018, 0.0, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    add(box(0.01, 0.058, 0.21), mats.metalDark, side * 0.074, 0.125, 0.02, { outline: false });
    sideDecal(group, tex.energy, 0.18, 0.048, 0.128, 0.02, 0.08, side, 6);
    add(box(0.012, 0.014, 0.01), mats.metalLight, side * 0.08, 0.145, -0.075, { outline: false });
    add(box(0.012, 0.014, 0.01), mats.metalLight, side * 0.08, 0.145, 0.115, { outline: false });
    sideDecal(group, tex.warning, 0.044, 0.044, 0.125, 0.14, 0.08, side, 6);
  }
  sideDecal(group, tex.tally, 0.065, 0.065, 0.058, -0.03, 0.076, -1, 6);
  // Bolt track on the right and the moving bolt handle.
  add(box(0.012, 0.034, 0.18), mats.rubber, 0.073, 0.145, 0.04, { outline: false });
  const bolt = new THREE.Group();
  bolt.name = 'sniperBolt';
  group.add(bolt);
  attach(bolt, box(0.1, 0.024, 0.024), mats.metalLight, 0.11, 0.145, 0.05, { outline: 1.05 });
  attach(bolt, cylX(0.026, 0.03, 10), mats.metalDark, 0.165, 0.145, 0.05, { outline: 1.05 });
  attach(bolt, box(0.022, 0.05, 0.03), mats.metalDark, 0.075, 0.145, 0.05, { outline: 1.04 });
  add(box(0.065, 0.02, 0.66), mats.metalDark, 0, 0.2, -0.16, { outline: 1.04 });
  for (let z = -0.45; z <= 0.15; z += 0.042) {
    add(box(0.07, 0.02, 0.026), mats.metalLight, 0, 0.215, z, { outline: false, noShadow: true });
  }

  // -------------------------------------------------------------------------
  // Large khaki scope: objective bell with cyan lens, tube, eyepiece, turrets
  // -------------------------------------------------------------------------
  add(box(0.14, 0.06, 0.2), mats.metalDark, 0, 0.24, -0.02, { outline: 1.05 });
  add(box(0.1, 0.05, 0.07), mats.khakiDark, 0, 0.285, -0.13, { outline: 1.04 });
  add(box(0.1, 0.05, 0.07), mats.khakiDark, 0, 0.285, 0.08, { outline: 1.04 });
  add(cylZ(0.058, 0.3, 14), mats.khaki, 0, 0.35, 0.0, { outline: 1.06 });
  add(cylZ(0.078, 0.14, 16), mats.khaki, 0, 0.35, -0.19, { outline: 1.06 });
  add(cylZ(0.086, 0.03, 16), mats.khakiDark, 0, 0.35, -0.265, { outline: 1.05 });
  add(cylZ(0.064, 0.1, 14), mats.khaki, 0, 0.35, 0.19, { outline: 1.06 });
  add(cylZ(0.07, 0.03, 14), mats.metalDark, 0, 0.35, 0.245, { outline: 1.05 });
  add(cylZ(0.055, 0.012, 14), mats.rubber, 0, 0.35, 0.262, { outline: false });
  for (const z of [-0.09, 0.1]) {
    add(cylZ(0.075, 0.035, 14), mats.khakiDark, 0, 0.35, z, { outline: 1.05 });
  }
  // Turrets.
  add(cylY(0.03, 0.055, 12), mats.metalDark, 0, 0.425, 0.0, { outline: 1.04 });
  add(cylY(0.016, 0.018, 10), mats.metalLight, 0, 0.458, 0.0, { outline: false });
  add(cylX(0.028, 0.05, 12), mats.metalDark, 0.075, 0.35, 0.0, { outline: 1.04 });
  add(cylX(0.014, 0.018, 10), mats.metalLight, 0.103, 0.35, 0.0, { outline: false });
  // Objective lens facing the muzzle.
  const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.069, 18), mats.lensBlue);
  scopeLens.position.set(0, 0.35, -0.283);
  scopeLens.rotation.y = PI;
  group.add(scopeLens);
  const ring = add(new THREE.TorusGeometry(0.072, 0.008, 6, 18), mats.metalDark, 0, 0.35, -0.28, { outline: 1.04 });
  ring.rotation.y = 0;
  add(box(0.014, 0.012, 0.16), mats.rubber, 0.06, 0.29, 0.02, { rx: 0.3, outline: false });

  // -------------------------------------------------------------------------
  // Trigger group and bandaged grip
  // -------------------------------------------------------------------------
  add(box(0.03, 0.07, 0.018), mats.metalDark, 0, -0.03, 0.05, { outline: 1.05 });
  add(box(0.03, 0.018, 0.11), mats.metalDark, 0, -0.075, 0.095, { outline: 1.05 });
  add(box(0.03, 0.08, 0.018), mats.metalDark, 0, -0.03, 0.145, { outline: 1.05 });
  add(box(0.015, 0.052, 0.022), mats.metalLight, 0, -0.02, 0.085, { rx: -0.28, outline: false });
  const grip = new THREE.Group();
  grip.position.set(0, -0.07, 0.16);
  grip.rotation.x = -0.22;
  group.add(grip);
  attach(grip, box(0.1, 0.21, 0.11), mats.bandage, 0, -0.1, 0, { outline: 1.06 });
  attach(grip, box(0.107, 0.03, 0.117), mats.bandageDark, 0, 0.0, 0, { outline: false });
  attach(grip, box(0.107, 0.028, 0.117), mats.bandageDark, 0, -0.065, 0, { outline: false });
  attach(grip, box(0.105, 0.025, 0.115), mats.bandageDark, 0, -0.13, 0, { outline: false });
  attach(grip, box(0.104, 0.045, 0.114), mats.rubber, 0, -0.195, 0, { outline: 1.05 });

  // -------------------------------------------------------------------------
  // Thumbhole stock with bandage wraps, rubber butt and a skull mark
  // -------------------------------------------------------------------------
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.23, -0.025);
  stockShape.lineTo(0.38, -0.025);
  stockShape.lineTo(0.44, 0.03);
  stockShape.lineTo(0.44, 0.14);
  stockShape.lineTo(0.4, 0.18);
  stockShape.lineTo(0.28, 0.18);
  stockShape.lineTo(0.17, 0.15);
  stockShape.lineTo(0.16, 0.03);
  stockShape.closePath();
  const stockHole = new THREE.Path();
  stockHole.moveTo(0.245, 0.055);
  stockHole.lineTo(0.295, 0.13);
  stockHole.lineTo(0.395, 0.13);
  stockHole.lineTo(0.405, 0.07);
  stockHole.lineTo(0.31, 0.04);
  stockHole.closePath();
  stockShape.holes.push(stockHole);
  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 4,
  });
  stockGeo.translate(0, 0, -0.0425);
  stockGeo.rotateY(-PI / 2);
  add(stockGeo, mats.khaki, 0, 0, 0, { outline: 1.065 });
  add(box(0.095, 0.18, 0.036), mats.rubber, 0, 0.085, 0.458, { outline: 1.06 });
  add(box(0.1, 0.04, 0.045), mats.khakiDark, 0, 0.17, 0.43, { outline: 1.04 });
  add(box(0.094, 0.04, 0.07), mats.bandage, 0, 0.19, 0.32, { outline: 1.05 });
  add(box(0.098, 0.014, 0.074), mats.bandageDark, 0, 0.19, 0.32, { outline: false });
  add(box(0.092, 0.04, 0.07), mats.bandage, 0, 0.06, 0.38, { outline: 1.05 });
  add(box(0.096, 0.014, 0.074), mats.bandageDark, 0, 0.06, 0.38, { outline: false });
  sideDecal(group, tex.skull, 0.082, 0.082, 0.075, 0.42, 0.043, -1, 6);
  sideDecal(group, tex.tally, 0.06, 0.06, 0.1, 0.34, 0.043, 1, 6);
  add(cylX(0.024, 0.1, 10), mats.metalDark, 0, 0.075, 0.19, { outline: 1.05 });
  add(cylX(0.012, 0.115, 8), mats.metalLight, 0, 0.075, 0.19, { outline: false });

  // -------------------------------------------------------------------------
  // Wide straight box magazine with bandage and tally marks
  // -------------------------------------------------------------------------
  const magazine = new THREE.Group();
  magazine.name = 'sniperMagazine';
  group.add(magazine);
  attach(magazine, box(0.095, 0.2, 0.145), mats.metalDark, 0, -0.115, -0.07, { outline: 1.065 });
  attach(magazine, box(0.1, 0.024, 0.15), mats.metal, 0, -0.02, -0.07, { outline: 1.05 });
  attach(magazine, box(0.092, 0.04, 0.14), mats.bandage, 0, -0.18, -0.07, { rx: 0.1, outline: 1.04 });
  attach(magazine, box(0.094, 0.012, 0.142), mats.bandageDark, 0, -0.2, -0.07, { rx: 0.1, outline: false });
  attach(magazine, box(0.105, 0.03, 0.16), mats.rubber, 0, -0.225, -0.07, { outline: 1.05 });
  sideDecal(magazine, tex.tally, 0.08, 0.08, -0.08, -0.09, 0.049, -1, 6);
  sideDecal(magazine, tex.tally, 0.08, 0.08, -0.08, -0.09, 0.049, 1, 6);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'sniperMuzzle';
  muzzlePoint.position.set(0, 0.105, -1.02);
  group.add(muzzlePoint);

  return { group, muzzlePoint, reloadParts: { magazine, bolt, scopeLens } };
}
