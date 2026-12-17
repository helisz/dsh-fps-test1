import * as THREE from 'three';
import { createGunKit } from './cartoonGunKit';

export interface CartoonPistol {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: { slide: THREE.Group; magazine: THREE.Group };
}

/** Chunky wasteland pistol, muzzle down -Z, local length ~0.39 units. */
export function createCartoonPistol(outlineScale = 1.045): CartoonPistol {
  const { group, mats, tex, box, cylZ, add, attach, sideDecal } = createGunKit(outlineScale);
  group.name = 'CartoonPistol';
  const PI = Math.PI;

  // -------------------------------------------------------------------------
  // Moving slide: dark block, serrations, energy cell, markings and iron sights
  // -------------------------------------------------------------------------
  const slide = new THREE.Group();
  slide.name = 'pistolSlide';
  group.add(slide);
  attach(slide, box(0.108, 0.085, 0.31), mats.metal, 0, 0.078, -0.05, { outline: 1.065 });
  attach(slide, box(0.086, 0.016, 0.29), mats.metalDark, 0, 0.127, -0.05, { outline: 1.05 });
  attach(slide, box(0.096, 0.03, 0.07), mats.metalDark, 0, 0.045, -0.19, { outline: 1.05 });
  // Front and rear cocking serrations.
  for (let i = 0; i < 4; i++) {
    const zf = -0.185 + i * 0.013;
    const zr = 0.055 + i * 0.013;
    for (const side of [-1, 1] as const) {
      attach(slide, box(0.008, 0.062, 0.007), mats.metalDark, side * 0.0565, 0.078, zf, { outline: false, noShadow: true });
      attach(slide, box(0.008, 0.062, 0.007), mats.metalDark, side * 0.0565, 0.078, zr, { outline: false, noShadow: true });
    }
  }
  // Recessed side energy cell (orange -> cyan) with metal collars.
  for (const side of [-1, 1] as const) {
    attach(slide, box(0.008, 0.052, 0.15), mats.metalDark, side * 0.0555, 0.075, -0.02, { outline: false });
    sideDecal(slide, tex.energy, 0.132, 0.042, 0.075, -0.02, 0.0585, side, 6);
    attach(slide, box(0.012, 0.055, 0.01), mats.metalLight, side * 0.0585, 0.075, 0.053, { outline: false });
    attach(slide, box(0.012, 0.055, 0.01), mats.metalLight, side * 0.0585, 0.075, -0.093, { outline: false });
    sideDecal(slide, tex.warning, 0.04, 0.04, 0.103, 0.078, 0.0585, side, 6);
  }
  // Ejection port on the right.
  attach(slide, box(0.008, 0.035, 0.08), mats.rubber, 0.055, 0.092, -0.03, { outline: false });
  // Front and rear iron sights.
  attach(slide, box(0.016, 0.028, 0.026), mats.metalDark, 0, 0.149, -0.185, { outline: 1.04 });
  attach(slide, box(0.04, 0.02, 0.018), mats.metalLight, 0, 0.14, -0.16, { outline: false, noShadow: true });
  attach(slide, box(0.052, 0.016, 0.03), mats.metalDark, 0, 0.135, 0.085, { outline: 1.04 });
  attach(slide, box(0.012, 0.024, 0.022), mats.metalDark, -0.02, 0.152, 0.085, { outline: 1.03 });
  attach(slide, box(0.012, 0.024, 0.022), mats.metalDark, 0.02, 0.152, 0.085, { outline: 1.03 });
  // Muzzle bushing and bore.
  attach(slide, cylZ(0.031, 0.04, 12), mats.metalDark, 0, 0.075, -0.215, { outline: 1.05 });
  attach(slide, cylZ(0.028, 0.048, 12), mats.rubber, 0, 0.075, -0.232, { outline: false });
  attach(slide, cylZ(0.02, 0.006, 12), mats.rubber, 0, 0.075, -0.255, { outline: false });

  // -------------------------------------------------------------------------
  // Frame: orange hazard rail, khaki lower frame, trigger guard and hammer
  // -------------------------------------------------------------------------
  add(box(0.102, 0.066, 0.25), mats.khaki, 0, 0.018, -0.02, { outline: 1.06 });
  add(box(0.108, 0.062, 0.17), mats.orange, 0, 0.008, -0.17, { outline: 1.06 });
  add(box(0.11, 0.02, 0.15), mats.orangeDark, 0, -0.03, -0.17, { outline: 1.05 });
  add(box(0.094, 0.04, 0.055), mats.metalDark, 0, 0.015, -0.245, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    sideDecal(group, tex.hazard, 0.115, 0.045, 0.012, -0.18, 0.055, side, 5);
    sideDecal(group, tex.tally, 0.055, 0.055, 0.045, -0.07, 0.052, side, 5);
  }
  // Picatinny teeth under the orange rail.
  for (let i = 0; i < 4; i++) {
    add(box(0.1, 0.012, 0.018), mats.metalDark, 0, -0.046, -0.228 + i * 0.028, { outline: false, noShadow: true });
  }
  // Trigger guard and curved trigger.
  add(box(0.026, 0.028, 0.13), mats.metalDark, 0, -0.066, 0.072, { outline: 1.05 });
  add(box(0.026, 0.062, 0.018), mats.metalDark, 0, -0.038, 0.022, { outline: 1.05 });
  add(box(0.026, 0.07, 0.018), mats.metalDark, 0, -0.034, 0.12, { outline: 1.05 });
  add(box(0.014, 0.052, 0.02), mats.metalLight, 0, -0.022, 0.062, { rx: -0.34, outline: false });
  // Hammer and rear frame block.
  add(box(0.05, 0.04, 0.04), mats.metalDark, 0, 0.095, 0.112, { outline: 1.05 });
  add(box(0.028, 0.04, 0.022), mats.metalLight, 0, 0.125, 0.122, { rx: 0.35, outline: 1.04 });

  // -------------------------------------------------------------------------
  // Bandage-wrapped grip, lanyard ring/charm and a dark rubber base
  // -------------------------------------------------------------------------
  const grip = new THREE.Group();
  grip.position.set(0, -0.075, 0.13);
  grip.rotation.x = -0.2;
  group.add(grip);
  attach(grip, box(0.095, 0.195, 0.105), mats.bandage, 0, -0.095, 0, { outline: 1.065 });
  attach(grip, box(0.102, 0.03, 0.112), mats.bandageDark, 0, -0.012, 0, { outline: false });
  attach(grip, box(0.102, 0.026, 0.112), mats.bandageDark, 0, -0.07, 0, { outline: false });
  attach(grip, box(0.102, 0.024, 0.112), mats.bandageDark, 0, -0.13, 0, { outline: false });
  attach(grip, box(0.105, 0.04, 0.115), mats.rubber, 0, -0.185, 0, { outline: 1.05 });
  attach(grip, box(0.099, 0.045, 0.11), mats.bandageDark, 0, -0.15, 0, { rz: 0.1, outline: false });
  // Lanyard ring and key-charm hanging off the left grip panel.
  const ring = attach(grip, new THREE.TorusGeometry(0.022, 0.006, 6, 12), mats.metalLight, -0.055, 0.005, 0.025, { outline: 1.04 });
  ring.rotation.y = PI / 2;
  attach(grip, box(0.012, 0.07, 0.012), mats.brassDark, -0.06, -0.045, 0.025, { rx: 0.22, outline: false });
  attach(grip, box(0.03, 0.03, 0.012), mats.brass, -0.062, -0.09, 0.018, { outline: 1.04 });

  // -------------------------------------------------------------------------
  // Extended magazine group (dark metal, base plate) for the reload
  // -------------------------------------------------------------------------
  const magazine = new THREE.Group();
  magazine.name = 'pistolMagazine';
  magazine.position.set(0, -0.075, 0.13);
  magazine.rotation.x = -0.2;
  group.add(magazine);
  attach(magazine, box(0.074, 0.12, 0.09), mats.metalDark, 0, -0.25, 0.008, { outline: 1.06 });
  attach(magazine, box(0.078, 0.016, 0.094), mats.metal, 0, -0.195, 0.008, { outline: false });
  attach(magazine, box(0.084, 0.028, 0.1), mats.rubber, 0, -0.325, 0.012, { outline: 1.05 });
  attach(magazine, box(0.08, 0.018, 0.096), mats.metalLight, 0, -0.305, 0.012, { outline: false });

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'pistolMuzzle';
  muzzlePoint.position.set(0, 0.075, -0.265);
  group.add(muzzlePoint);

  return { group, muzzlePoint, reloadParts: { slide, magazine } };
}
