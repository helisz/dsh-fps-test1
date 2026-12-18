import * as THREE from 'three';
import { toonMaterial } from './artKit';
import { createGunKit } from './cartoonGunKit';
import type { WeaponId } from './types';
import { createRealisticSuros } from './destinyRealisticGuns';

export interface DestinyGunReloadParts {
  magazine?: THREE.Group;
  slide?: THREE.Group;
  bolt?: THREE.Group;
  loadingShell?: THREE.Group;
}

export interface DestinyGunModel {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: DestinyGunReloadParts;
}

const materialCache = new Map<string, THREE.Material>();

/** Sharp-edged box kit for the Destiny armory: no rounded/bevelled boxes. */
function createSharpKit(outlineScale: number): ReturnType<typeof createGunKit> {
  const kit = createGunKit(outlineScale);
  kit.box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  return kit;
}

function paint(color: string, metalness = 0.55, roughness = 0.42): THREE.Material {
  const key = `p:${color}:${metalness}:${roughness}`;
  const cached = materialCache.get(key);
  if (cached) return cached;
  const mat = toonMaterial(color, { metalness, roughness, envMapIntensity: 1.05 });
  materialCache.set(key, mat);
  return mat;
}

function glow(color: string, intensity = 1.35): THREE.Material {
  const key = `g:${color}:${intensity}`;
  const cached = materialCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    toneMapped: false,
  });
  materialCache.set(key, mat);
  return mat;
}

function muzzle(group: THREE.Group, x: number, y: number, z: number): THREE.Object3D {
  const m = new THREE.Object3D();
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

function makeRevolverParts(
  parent: THREE.Group,
  kit: ReturnType<typeof createGunKit>,
  style: 'lastWord' | 'hawkmoon',
): { slide: THREE.Group; magazine: THREE.Group } {
  const slide = new THREE.Group();
  slide.name = `${style}Slide`;
  parent.add(slide);
  const magazine = new THREE.Group();
  magazine.name = `${style}Magazine`;
  // Sits inside/against the grip as the lower grip panel so it never floats away from the gun.
  magazine.position.set(0, -0.095, 0.14);
  magazine.rotation.x = -0.2;
  parent.add(magazine);
  const magBody = style === 'lastWord' ? paint('#5a3420', 0.2, 0.68) : paint('#171b20', 0.4, 0.55);
  const magBase = paint('#15171b', 0.5, 0.5);
  kit.attach(magazine, kit.box(0.096, 0.1, 0.11), magBody, 0, -0.14, 0, { outline: 1.05 });
  kit.attach(magazine, kit.box(0.102, 0.022, 0.115), magBase, 0, -0.198, 0, { outline: 1.04 });
  return { slide, magazine };
}

function buildTheLastWord(outlineScale: number): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = 'TheLastWord';
  const black = paint('#1c2026', 0.78, 0.32);
  const blackSoft = paint('#101318', 0.45, 0.5);
  const gold = paint('#c9a44d', 0.82, 0.28);
  const wood = paint('#6b3f24', 0.12, 0.72);
  const hot = glow('#ffb84a', 1.25);
  const parts = makeRevolverParts(group, kit, 'lastWord');

  // Ornate under-barrel frame with gold inlays and long vented barrel.
  kit.add(kit.box(0.12, 0.09, 0.3), black, 0, 0.045, 0.02, { outline: 1.06 });
  kit.add(kit.box(0.125, 0.028, 0.34), gold, 0, 0.008, -0.09, { outline: 1.04 });
  for (let i = 0; i < 4; i++) {
    kit.add(kit.box(0.132, 0.018, 0.034), gold, 0, 0.06, 0.08 - i * 0.05, { outline: false });
  }
  kit.attach(parts.slide, kit.box(0.092, 0.078, 0.32), black, 0, 0.105, -0.08, { outline: 1.06 });
  kit.attach(parts.slide, kit.box(0.1, 0.022, 0.4), blackSoft, 0, 0.15, -0.16, { outline: 1.04 });
  kit.attach(parts.slide, kit.cylZ(0.034, 0.42, 12), black, 0, 0.073, -0.33, { outline: 1.05 });
  kit.attach(parts.slide, kit.cylZ(0.042, 0.05, 10), gold, 0, 0.073, -0.54, { outline: 1.05 });
  kit.attach(parts.slide, kit.box(0.05, 0.035, 0.24), gold, 0, 0.13, -0.34, { outline: false });
  // Engraved gold bands and a glowing muzzle accent.
  for (let i = 0; i < 4; i++) {
    kit.attach(parts.slide, kit.box(0.108, 0.064, 0.016), gold, 0, 0.105, 0.0 - i * 0.065, { outline: false });
  }
  kit.attach(parts.slide, kit.cylZ(0.05, 0.045, 10), blackSoft, 0, 0.073, -0.575, { outline: 1.04 });
  kit.attach(parts.slide, kit.cylZ(0.035, 0.012, 10), hot, 0, 0.073, -0.6, { outline: false });
  // Wooden grip with gold medallion and trigger guard.
  const grip = new THREE.Group();
  grip.position.set(0, -0.095, 0.14);
  grip.rotation.x = -0.2;
  group.add(grip);
  kit.attach(grip, kit.box(0.094, 0.22, 0.108), wood, 0, -0.07, 0, { outline: 1.06 });
  kit.attach(grip, kit.box(0.102, 0.03, 0.112), blackSoft, 0, -0.01, 0, { outline: false });
  kit.attach(grip, kit.cylX(0.028, 0.102, 10), gold, 0, -0.1, -0.016, { outline: false });
  kit.attach(grip, kit.cylX(0.014, 0.108, 10), black, 0, -0.1, -0.016, { outline: false });
  // Open trigger guard loop (negative space) + connected gold hammer block.
  kit.add(kit.box(0.03, 0.022, 0.14), black, 0, -0.072, 0.04, { outline: 1.04 });
  kit.add(kit.box(0.03, 0.085, 0.02), black, 0, -0.032, -0.015, { outline: 1.04 });
  kit.add(kit.box(0.016, 0.07, 0.02), gold, 0, -0.025, 0.03, { rx: -0.25, outline: false });
  kit.add(kit.box(0.055, 0.075, 0.07), gold, 0, 0.115, 0.14, { outline: 1.04 });
  kit.add(kit.box(0.03, 0.075, 0.04), gold, 0, 0.135, 0.155, { rx: 0.25, outline: 1.04 });
  kit.add(kit.cylZ(0.015, 0.3, 8), blackSoft, 0, -0.02, -0.18, { outline: 1.04 });
  kit.add(kit.box(0.02, 0.035, 0.06), gold, 0, -0.02, -0.02, { outline: 1.03 });
  kit.attach(parts.slide, kit.box(0.014, 0.06, 0.032), gold, 0, 0.13, -0.5, { outline: 1.03 });
  kit.attach(parts.slide, kit.box(0.04, 0.045, 0.045), blackSoft, 0, 0.158, 0.02, { outline: 1.03 });
  kit.add(kit.box(0.05, 0.045, 0.075), gold, 0, 0.073, -0.37, { outline: 1.03 });
  kit.add(kit.cylZ(0.072, 0.04, 12), gold, 0, 0.07, -0.58, { outline: false });
  return { group, muzzlePoint: muzzle(group, 0, 0.073, -0.615), reloadParts: parts };
}

function buildHawkmoon(outlineScale: number): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = 'Hawkmoon';
  const silver = paint('#c9d0d6', 0.8, 0.28);
  const silverDark = paint('#7a838c', 0.78, 0.34);
  const charcoal = paint('#20242a', 0.55, 0.45);
  const black = paint('#12151a', 0.5, 0.5);
  const gold = paint('#d8b05a', 0.82, 0.26);
  const glowRed = glow('#ff4a3a', 1.2);
  const parts = makeRevolverParts(group, kit, 'hawkmoon');

  kit.add(kit.box(0.116, 0.085, 0.28), charcoal, 0, 0.04, 0.02, { outline: 1.06 });
  // Sleek silver upper shroud with feather-like layered side fins.
  kit.attach(parts.slide, kit.box(0.095, 0.078, 0.32), silver, 0, 0.108, -0.08, { outline: 1.06 });
  kit.attach(parts.slide, kit.box(0.104, 0.02, 0.36), silver, 0, 0.152, -0.14, { outline: 1.04 });
  for (let i = 0; i < 5; i++) {
    const z = 0.04 - i * 0.065;
    const w = 0.04 - i * 0.004;
    for (const side of [-1, 1]) {
      kit.attach(parts.slide, kit.box(0.008, w, 0.06), silver, side * 0.057, 0.105, z, { ry: 0.35 * side, rz: 0.18 * side, outline: false });
    }
  }
  kit.attach(parts.slide, kit.cylZ(0.032, 0.45, 12), silverDark, 0, 0.075, -0.34, { outline: 1.05 });
  kit.attach(parts.slide, kit.cylZ(0.038, 0.055, 10), silver, 0, 0.075, -0.565, { outline: 1.05 });
  kit.attach(parts.slide, kit.cylZ(0.028, 0.022, 10), glowRed, 0, 0.075, -0.598, { outline: false });
  // Connected three-blade gold feather crest and rear sight.
  kit.attach(parts.slide, kit.box(0.02, 0.085, 0.1), gold, 0, 0.2, 0.055, { outline: 1.04 });
  kit.attach(parts.slide, kit.box(0.02, 0.075, 0.14), gold, 0, 0.195, -0.035, { rx: 0.18, outline: 1.04 });
  kit.attach(parts.slide, kit.box(0.02, 0.06, 0.11), silver, 0, 0.185, 0.125, { rx: -0.3, outline: 1.04 });
  kit.attach(parts.slide, kit.box(0.032, 0.04, 0.04), charcoal, 0, 0.17, 0.075, { outline: 1.03 });
  // Black grip with silver feather relief.
  const grip = new THREE.Group();
  grip.position.set(0, -0.095, 0.14);
  grip.rotation.x = -0.2;
  group.add(grip);
  kit.attach(grip, kit.box(0.094, 0.225, 0.108), black, 0, -0.07, 0, { outline: 1.06 });
  kit.attach(grip, kit.box(0.102, 0.024, 0.112), silverDark, 0, -0.012, 0, { outline: false });
  for (let i = 0; i < 3; i++) {
    kit.attach(grip, kit.box(0.01, 0.07 - i * 0.012, 0.06), silver, 0.052, -0.06 - i * 0.035, -0.01, { rz: 0.2, outline: false });
    kit.attach(grip, kit.box(0.01, 0.07 - i * 0.012, 0.06), silver, -0.052, -0.06 - i * 0.035, -0.01, { rz: -0.2, outline: false });
  }
  // Open trigger guard loop and connected hammer base.
  kit.add(kit.box(0.03, 0.022, 0.14), charcoal, 0, -0.07, 0.04, { outline: 1.04 });
  kit.add(kit.box(0.03, 0.085, 0.02), charcoal, 0, -0.03, -0.015, { outline: 1.04 });
  kit.add(kit.box(0.055, 0.065, 0.06), charcoal, 0, 0.1, 0.14, { outline: 1.04 });
  kit.add(kit.box(0.03, 0.075, 0.04), gold, 0, 0.118, 0.152, { rx: 0.25, outline: 1.04 });
  kit.attach(parts.slide, kit.box(0.016, 0.06, 0.03), silver, 0, 0.13, -0.5, { outline: 1.03 });
  kit.attach(parts.slide, kit.cylZ(0.044, 0.024, 10), silver, 0, 0.075, -0.36, { outline: false });
  kit.attach(parts.slide, kit.cylZ(0.047, 0.026, 10), gold, 0, 0.075, -0.47, { outline: false });
  kit.add(kit.cylZ(0.014, 0.27, 8), charcoal, 0, -0.01, -0.18, { outline: 1.03 });
  return { group, muzzlePoint: muzzle(group, 0, 0.075, -0.61), reloadParts: parts };
}

function buildAutoRifle(
  outlineScale: number,
  style: 'suros' | 'necro',
): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = style === 'suros' ? 'SurosRegime' : 'Necrochasm';
  const magazine = new THREE.Group();
  magazine.name = 'autoRifleMagazine';
  magazine.position.set(0, 0.075, -0.015);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'autoRifleBolt';
  group.add(bolt);
  let white: THREE.Material, red: THREE.Material, dark: THREE.Material, accent: THREE.Material, glowMat: THREE.Material;
  if (style === 'suros') {
    white = paint('#e4e6e6', 0.4, 0.38);
    red = paint('#c8232b', 0.45, 0.36);
    dark = paint('#1c2229', 0.72, 0.36);
    accent = paint('#7e858b', 0.78, 0.3);
    glowMat = glow('#ff5a42', 1.25);
  } else {
    white = paint('#242a23', 0.25, 0.65);
    red = paint('#3e5733', 0.25, 0.55);
    dark = paint('#111714', 0.35, 0.68);
    accent = paint('#79854a', 0.35, 0.5);
    glowMat = glow('#8dff38', 1.5);
  }
  // Main receiver and angular skeleton stock (open gap is part of the silhouette).
  kit.add(kit.box(0.14, 0.13, 0.4), style === 'suros' ? white : dark, 0, 0.06, 0.0, { outline: 1.06 });
  kit.add(kit.box(0.12, 0.07, 0.24), style === 'suros' ? dark : white, 0, 0.145, -0.03, { outline: 1.05 });
  if (style === 'suros') {
    // Red-and-white SUROS: crisp triangular skeleton stock.
    kit.add(kit.box(0.085, 0.036, 0.3), white, 0, 0.115, 0.31, { rx: 0.08, outline: 1.05 });
    kit.add(kit.box(0.072, 0.034, 0.3), dark, 0, -0.005, 0.31, { rx: 0.14, outline: 1.05 });
    kit.add(kit.box(0.07, 0.16, 0.05), dark, 0, 0.05, 0.45, { rx: 0.08, outline: 1.05 });
    kit.add(kit.box(0.074, 0.035, 0.06), red, 0, 0.05, 0.465, { rx: 0.08, outline: 1.04 });
    kit.add(kit.box(0.07, 0.026, 0.18), red, 0, 0.106, 0.28, { rx: 0.08, outline: false });
  } else {
    // Necrochasm: clean Hive skeleton stock with open gap and hooked bone butt.
    kit.add(kit.box(0.085, 0.04, 0.28), dark, 0, 0.115, 0.3, { rx: 0.08, outline: 1.05 });
    kit.add(kit.box(0.075, 0.038, 0.26), accent, 0, -0.005, 0.3, { rx: 0.14, outline: 1.05 });
    kit.add(kit.box(0.08, 0.155, 0.045), dark, 0, 0.055, 0.46, { rx: 0.1, outline: 1.04 });
    kit.add(kit.coneZ(0.05, 0.2, 4), accent, 0, 0.165, 0.47, { rx: 1.95, outline: 1.05 });
  }
  // Angular top rail / optic housing (all pieces overlap the receiver) and flared handguard wedge.
  kit.add(kit.box(0.08, 0.055, 0.22), style === 'suros' ? red : accent, 0, 0.165, -0.1, { outline: 1.04 });
  kit.add(kit.box(0.055, 0.04, 0.3), dark, 0, 0.195, -0.08, { outline: 1.04 });
  kit.add(kit.box(0.045, 0.055, 0.035), dark, 0, 0.22, -0.2, { outline: 1.03 });
  kit.add(kit.box(0.06, 0.045, 0.035), dark, 0, 0.21, 0.08, { outline: 1.03 });
  kit.add(kit.coneZ(0.07, 0.18, 4), style === 'suros' ? red : accent, 0, 0.105, -0.46, { rx: -0.15, outline: 1.04 });
  // Barrel and handguard.
  kit.add(kit.cylZ(0.036, 0.4, 12), dark, 0, 0.07, -0.37, { outline: 1.05 });
  kit.add(kit.box(0.11, 0.1, 0.3), style === 'suros' ? white : dark, 0, 0.055, -0.3, { outline: 1.05 });
  kit.add(kit.box(0.118, 0.024, 0.26), style === 'suros' ? red : accent, 0, 0.108, -0.29, { outline: false });
  kit.add(kit.cylZ(0.05, 0.07, 12), dark, 0, 0.07, -0.58, { outline: 1.05 });
  kit.add(kit.cylZ(0.02, 0.03, 8), glowMat, 0, 0.07, -0.615, { outline: false });
  // Magazine, grip, trigger guard.
  kit.attach(magazine, kit.box(0.084, 0.25, 0.12), style === 'suros' ? red : dark, 0, -0.17, -0.01, { rx: -0.18, outline: 1.05 });
  kit.attach(magazine, kit.box(0.092, 0.026, 0.13), style === 'suros' ? dark : accent, 0, -0.305, 0.005, { rx: -0.18, outline: 1.04 });
  kit.add(kit.box(0.07, 0.16, 0.085), dark, 0, -0.09, 0.16, { rx: -0.22, outline: 1.04 });
  kit.add(kit.box(0.028, 0.06, 0.13), dark, 0, -0.02, 0.065, { outline: 1.03 });
  kit.attach(bolt, kit.box(0.035, 0.035, 0.07), accent, 0.078, 0.115, 0.04, { outline: 1.03 });
  if (style === 'necro') {
    // Clean Hive saw-tooth spine + lower fangs rooted in receiver/handguard.
    for (let i = 0; i < 5; i++) {
      const z = -0.46 + i * 0.095;
      kit.add(kit.coneZ(0.034, 0.13, 4), accent, 0, 0.185, z, { rx: Math.PI / 2, outline: 1.04 });
    }
    for (let i = 0; i < 4; i++) {
      const z = -0.42 + i * 0.1;
      kit.add(kit.coneZ(0.032, 0.12, 4), dark, 0, -0.01, z, { rx: -Math.PI / 2, outline: 1.04 });
    }
    // Backward-swept Hive scythe horn rooted in the receiver and stock.
    kit.add(kit.coneZ(0.058, 0.3, 4), accent, 0, 0.2, 0.12, { rx: 2.0, outline: 1.05 });
    kit.add(kit.coneZ(0.034, 0.2, 4), accent, 0, 0.17, 0.28, { rx: 1.85, outline: 1.04 });
  }
  return { group, muzzlePoint: muzzle(group, 0, 0.07, -0.635), reloadParts: { magazine, bolt } };
}

function buildSniper(
  outlineScale: number,
  style: 'ice' | 'spindle',
): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = style === 'ice' ? 'IceBreaker' : 'BlackSpindle';
  const magazine = new THREE.Group();
  magazine.name = 'sniperMagazine';
  magazine.position.set(0, 0.085, 0.0);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'sniperBolt';
  group.add(bolt);
  let body: THREE.Material, dark: THREE.Material, trim: THREE.Material, glowMat: THREE.Material, woodOrBone: THREE.Material;
  if (style === 'ice') {
    body = paint('#d9d5c7', 0.38, 0.42);
    dark = paint('#2c3238', 0.72, 0.36);
    trim = paint('#d07b36', 0.55, 0.38);
    glowMat = glow('#ff7a2e', 1.35);
    woodOrBone = paint('#3d4248', 0.6, 0.45);
  } else {
    body = paint('#1d2621', 0.35, 0.6);
    dark = paint('#0e1412', 0.35, 0.7);
    trim = paint('#5c6e45', 0.35, 0.52);
    glowMat = glow('#7dff4a', 1.35);
    woodOrBone = paint('#4c5740', 0.35, 0.55);
  }
  // Long stock, receiver, long barrel and tall angular butt pad.
  kit.add(kit.box(0.1, 0.11, 0.42), body, 0, 0.06, 0.02, { outline: 1.06 });
  kit.add(kit.box(0.075, 0.09, 0.34), style === 'ice' ? dark : body, 0, 0.055, 0.36, { outline: 1.05 });
  kit.add(kit.box(0.082, 0.16, 0.075), dark, 0, 0.055, 0.545, { rx: 0.1, outline: 1.05 });
  kit.add(kit.box(0.085, 0.032, 0.2), trim, 0, 0.135, 0.4, { rx: 0.05, outline: false });
  kit.add(kit.cylZ(0.03, 0.68, 12), dark, 0, 0.075, -0.44, { outline: 1.05 });
  kit.add(kit.box(0.1, 0.1, 0.42), body, 0, 0.06, -0.24, { outline: 1.05 });
  kit.add(kit.box(0.105, 0.075, 0.11), dark, 0, 0.075, -0.78, { outline: 1.05 });
  kit.add(kit.cylZ(0.022, 0.035, 8), glowMat, 0, 0.075, -0.845, { outline: false });
  // Sci-fi scope with tinted objective.
  kit.add(kit.box(0.06, 0.04, 0.28), dark, 0, 0.165, -0.02, { outline: 1.04 });
  kit.add(kit.cylZ(0.04, 0.34, 12), dark, 0, 0.215, -0.02, { outline: 1.05 });
  kit.add(kit.cylZ(0.048, 0.06, 12), body, 0, 0.215, -0.2, { outline: 1.05 });
  kit.add(kit.cylZ(0.04, 0.012, 12), glowMat, 0, 0.215, -0.235, { outline: false });
  kit.add(kit.cylZ(0.043, 0.055, 12), dark, 0, 0.215, 0.16, { outline: 1.04 });
  kit.add(kit.box(0.055, 0.055, 0.035), dark, 0, 0.12, 0.1, { outline: 1.03 });
  // Side coil / energy channel.
  if (style === 'ice') {
    // Big ribbed thermal coil barrel + folded bipod legs make the Ice Breaker silhouette unmistakable.
    for (let i = 0; i < 7; i++) {
      const big = i % 2 === 0;
      kit.add(kit.cylZ(big ? 0.07 : 0.058, big ? 0.032 : 0.026, 10), big ? trim : glowMat, 0, 0.075, -0.46 - i * 0.045, { outline: 1.05 });
    }
    kit.add(kit.box(0.032, 0.045, 0.3), trim, 0.06, 0.075, -0.38, { outline: 1.03 });
    kit.add(kit.box(0.032, 0.045, 0.3), trim, -0.06, 0.075, -0.38, { outline: 1.03 });
    kit.add(kit.box(0.02, 0.09, 0.22), trim, 0, 0.07, 0.42, { outline: false });
    for (const side of [-1, 1]) {
      kit.add(kit.box(0.024, 0.26, 0.032), dark, side * 0.05, -0.08, -0.55, { rx: 0.38, outline: 1.04 });
      kit.add(kit.box(0.05, 0.026, 0.075), trim, side * 0.05, -0.2, -0.6, { outline: 1.04 });
    }
    kit.add(kit.box(0.06, 0.045, 0.22), trim, 0, -0.005, -0.43, { outline: 1.04 });
  } else {
    // Clean Hive spine teeth rooted in handguard, a big dorsal scythe and green rune lights.
    for (let i = 0; i < 4; i++) {
      const z = -0.5 + i * 0.11;
      kit.add(kit.coneZ(0.04, 0.18, 4), trim, 0, 0.185, z, { rx: Math.PI / 2, outline: 1.04 });
      kit.add(kit.coneZ(0.032, 0.14, 4), trim, 0, -0.015, z + 0.04, { rx: -Math.PI / 2, outline: 1.04 });
    }
    for (let i = 0; i < 4; i++) {
      kit.add(kit.box(0.03, 0.028, 0.06), glowMat, 0.052, 0.11, 0.06 - i * 0.085, { ry: 0.2, outline: false });
      kit.add(kit.box(0.03, 0.028, 0.06), glowMat, -0.052, 0.11, 0.06 - i * 0.085, { ry: -0.2, outline: false });
    }
    kit.add(kit.box(0.08, 0.02, 0.25), trim, 0, 0.14, -0.15, { outline: 1.03 });
    // Backward-swept scythe blade rooted in receiver, spear muzzle and hooked butt horn.
    kit.add(kit.coneZ(0.065, 0.34, 4), trim, 0, 0.22, 0.06, { rx: 1.9, outline: 1.05 });
    kit.add(kit.coneZ(0.032, 0.26, 4), trim, 0, 0.075, -0.94, { outline: 1.04 });
    kit.add(kit.coneZ(0.045, 0.22, 4), trim, 0, 0.13, 0.55, { ry: Math.PI, outline: 1.04 });
    kit.add(kit.box(0.085, 0.04, 0.26), trim, 0, -0.015, 0.34, { rx: 0.12, outline: 1.04 });
  }
  // Box magazine seated into the receiver, grip and bolt handle.
  kit.add(kit.box(0.1, 0.045, 0.14), style === 'ice' ? trim : woodOrBone, 0, 0.005, 0.0, { outline: 1.04 });
  kit.attach(magazine, kit.box(0.075, 0.2, 0.12), dark, 0, -0.15, 0.0, { rx: -0.08, outline: 1.05 });
  kit.attach(magazine, kit.box(0.085, 0.022, 0.13), trim, 0, -0.258, 0.0, { rx: -0.08, outline: 1.04 });
  kit.add(kit.box(0.065, 0.16, 0.08), woodOrBone, 0, -0.085, 0.15, { rx: -0.25, outline: 1.04 });
  kit.add(kit.box(0.025, 0.06, 0.13), dark, 0, -0.02, 0.07, { outline: 1.03 });
  kit.attach(bolt, kit.cylX(0.018, 0.2, 8), trim, 0.11, 0.085, 0.09, { outline: 1.03 });
  kit.attach(bolt, kit.cylX(0.028, 0.05, 8), dark, 0.2, 0.085, 0.09, { outline: 1.03 });
  return { group, muzzlePoint: muzzle(group, 0, 0.075, -0.86), reloadParts: { magazine, bolt } };
}

function buildShotgun(
  outlineScale: number,
  style: 'horseman' | 'remote',
): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = style === 'horseman' ? 'FourthHorseman' : 'UniversalRemote';
  const pump = new THREE.Group();
  pump.name = 'shotgunPump';
  group.add(pump);
  const loadingShell = new THREE.Group();
  loadingShell.name = 'loadingShell';
  loadingShell.visible = false;
  kit.attach(loadingShell, kit.cylZ(0.017, 0.075, 8), paint('#d34231', 0.3, 0.45), 0, 0, 0, { outline: 1.03 });
  kit.attach(loadingShell, kit.cylZ(0.019, 0.028, 8), paint('#c9a44d', 0.75, 0.3), 0, 0, 0.05, { outline: 1.03 });
  group.add(loadingShell);
  let body: THREE.Material, dark: THREE.Material, trim: THREE.Material, stockMat: THREE.Material, pumpMat: THREE.Material, glowMat: THREE.Material;
  if (style === 'horseman') {
    body = paint('#4d5054', 0.72, 0.34);
    dark = paint('#1d2126', 0.7, 0.38);
    trim = paint('#b9924c', 0.82, 0.28);
    stockMat = paint('#6f4326', 0.12, 0.75);
    pumpMat = paint('#3d2c1f', 0.15, 0.72);
    glowMat = glow('#ffaa4a', 1.2);
  } else {
    body = paint('#4a5445', 0.35, 0.58);
    dark = paint('#252c28', 0.55, 0.46);
    trim = paint('#727e69', 0.55, 0.4);
    stockMat = paint('#303830', 0.3, 0.58);
    pumpMat = paint('#5e4d3a', 0.3, 0.55);
    glowMat = glow('#7dff75', 1.2);
  }
  // Receiver and trigger group.
  kit.add(kit.box(0.12, 0.12, 0.3), body, 0, 0.055, 0.02, { outline: 1.06 });
  if (style === 'horseman') {
    // Four visibly separated stacked barrels, gold receiver collar, ornate angular stock and hammer.
    for (let i = 0; i < 4; i++) {
      const y = 0.018 + i * 0.048;
      kit.add(kit.cylZ(0.019, 0.62, 10), body, -0.04 + (i % 2) * 0.08, y, -0.45, { outline: 1.05 });
    }
    kit.add(kit.box(0.14, 0.205, 0.22), trim, 0, 0.075, -0.2, { outline: 1.05 });
    kit.add(kit.box(0.148, 0.028, 0.05), trim, 0, 0.075, -0.31, { outline: 1.04 });
    kit.add(kit.box(0.11, 0.035, 0.24), trim, 0, 0.185, -0.13, { outline: 1.04 });
    kit.add(kit.coneZ(0.06, 0.15, 4), trim, 0, 0.16, 0.02, { rx: -0.4, outline: 1.04 });
    // Curved wood stock built from a comb, pistol grip and butt so the underside breathes.
    kit.add(kit.box(0.05, 0.115, 0.13), stockMat, 0, -0.005, 0.24, { rx: -0.25, outline: 1.05 });
    kit.add(kit.box(0.055, 0.045, 0.28), stockMat, 0, 0.085, 0.38, { rx: 0.24, outline: 1.05 });
    kit.add(kit.box(0.045, 0.12, 0.27), stockMat, 0, -0.015, 0.39, { rx: 0.34, outline: 1.05 });
    kit.add(kit.box(0.055, 0.19, 0.05), stockMat, 0, -0.025, 0.52, { rx: 0.22, outline: 1.05 });
    kit.add(kit.box(0.06, 0.028, 0.17), trim, 0, 0.078, 0.39, { rx: 0.24, outline: false });
    kit.add(kit.box(0.036, 0.09, 0.045), trim, 0, 0.13, 0.15, { rx: 0.22, outline: 1.04 });
    kit.add(kit.box(0.036, 0.04, 0.09), trim, 0, 0.218, 0.02, { outline: 1.03 });
    kit.attach(pump, kit.box(0.125, 0.19, 0.17), pumpMat, 0, 0.09, -0.34, { outline: 1.05 });
    kit.attach(pump, kit.box(0.135, 0.03, 0.03), dark, 0, 0.09, -0.37, { outline: false });
    kit.attach(pump, kit.box(0.135, 0.03, 0.03), dark, 0, 0.09, -0.29, { outline: false });
    kit.add(kit.cylZ(0.018, 0.025, 8), glowMat, 0, 0.012, -0.73, { outline: false });
  } else {
    // Tactical scoped shotgun: long barrel + under-barrel tube, strap wraps, drum attached to receiver, skeleton stock.
    kit.add(kit.cylZ(0.034, 0.54, 12), body, 0, 0.115, -0.38, { outline: 1.05 });
    kit.add(kit.cylZ(0.027, 0.44, 12), dark, 0, 0.038, -0.33, { outline: 1.05 });
    kit.add(kit.box(0.125, 0.075, 0.28), body, 0, 0.078, -0.26, { outline: 1.05 });
    kit.add(kit.box(0.135, 0.022, 0.22), trim, 0, 0.12, -0.25, { outline: false });
    for (let i = 0; i < 3; i++) {
      kit.add(kit.box(0.13, 0.165, 0.028), pumpMat, 0, 0.068, -0.14 - i * 0.13, { rz: 0.16, outline: false });
    }
    // Skeletonized tactical stock.
    kit.add(kit.box(0.065, 0.04, 0.38), stockMat, 0, 0.105, 0.32, { outline: 1.05 });
    kit.add(kit.box(0.06, 0.036, 0.37), stockMat, 0, -0.018, 0.32, { rx: 0.1, outline: 1.05 });
    kit.add(kit.box(0.07, 0.165, 0.06), dark, 0, 0.04, 0.5, { rx: 0.08, outline: 1.05 });
    kit.add(kit.box(0.075, 0.026, 0.28), trim, 0, 0.112, 0.32, { outline: false });
    kit.add(kit.box(0.04, 0.03, 0.1), dark, 0, -0.02, 0.31, { rx: 0.55, outline: 1.03 });
    kit.add(kit.box(0.09, 0.1, 0.1), stockMat, 0, 0.06, 0.15, { outline: 1.05 });
    // Scope and top rail.
    kit.add(kit.box(0.055, 0.035, 0.27), dark, 0, 0.168, -0.04, { outline: 1.04 });
    kit.add(kit.cylZ(0.036, 0.28, 12), dark, 0, 0.205, -0.04, { outline: 1.05 });
    kit.add(kit.cylZ(0.044, 0.06, 12), trim, 0, 0.205, -0.19, { outline: 1.05 });
    kit.add(kit.cylZ(0.034, 0.012, 12), glowMat, 0, 0.205, -0.225, { outline: false });
    // Drum seated flush under the receiver (static part so shell reload still animates the pump).
    kit.add(kit.box(0.125, 0.045, 0.16), dark, 0, -0.015, 0.015, { outline: 1.04 });
    kit.add(kit.cylX(0.085, 0.115, 10), dark, 0, -0.075, 0.02, { outline: 1.05 });
    kit.add(kit.cylX(0.05, 0.12, 10), trim, 0, -0.075, 0.02, { outline: false });
    // Side shell holder bumps on the receiver.
    for (let i = 0; i < 3; i++) {
      kit.add(kit.cylZ(0.018, 0.095, 8), pumpMat, 0.066, 0.115, 0.06 - i * 0.07, { outline: 1.04 });
    }
    kit.attach(pump, kit.box(0.12, 0.13, 0.22), pumpMat, 0, 0.048, -0.37, { outline: 1.05 });
    kit.attach(pump, kit.box(0.13, 0.022, 0.04), dark, 0, 0.06, -0.37, { outline: false });
    kit.add(kit.cylZ(0.022, 0.036, 8), glowMat, 0, 0.115, -0.665, { outline: false });
  }
  kit.add(kit.box(0.065, 0.15, 0.08), stockMat, 0, -0.075, 0.14, { rx: -0.24, outline: 1.04 });
  kit.add(kit.box(0.026, 0.06, 0.13), dark, 0, -0.015, 0.065, { outline: 1.03 });
  return { group, muzzlePoint: muzzle(group, 0, style === 'horseman' ? 0.07 : 0.1, style === 'horseman' ? -0.73 : -0.66), reloadParts: { bolt: pump, loadingShell } };
}

function buildZhalo(outlineScale: number): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = 'ZhaloSupercell';
  const steel = paint('#46545a', 0.68, 0.4);
  const dark = paint('#1d262a', 0.7, 0.38);
  const copper = paint('#b66b32', 0.78, 0.3);
  const rust = paint('#6e4b31', 0.25, 0.62);
  const blue = glow('#59d8ff', 1.45);
  const magazine = new THREE.Group();
  magazine.name = 'zhaloMagazine';
  magazine.position.set(0, 0.075, -0.015);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'zhaloBolt';
  group.add(bolt);
  // Boxy old-world receiver, coil barrel, blue arc tube.
  kit.add(kit.box(0.14, 0.14, 0.36), steel, 0, 0.065, 0.02, { outline: 1.06 });
  kit.add(kit.box(0.11, 0.06, 0.26), dark, 0, 0.15, -0.04, { outline: 1.05 });
  kit.add(kit.box(0.1, 0.1, 0.24), rust, 0, 0.045, 0.28, { outline: 1.05 });
  kit.add(kit.box(0.07, 0.14, 0.055), dark, 0, 0.045, 0.46, { rx: 0.08, outline: 1.05 });
  kit.add(kit.box(0.058, 0.04, 0.18), copper, 0, 0.115, 0.36, { rx: 0.06, outline: 1.04 });
  kit.add(kit.coneZ(0.04, 0.13, 4), copper, 0, 0.13, 0.1, { rx: -0.75, outline: 1.04 });
  kit.add(kit.box(0.09, 0.028, 0.22), copper, 0, 0.09, 0.3, { outline: false });
  kit.add(kit.cylZ(0.036, 0.38, 12), dark, 0, 0.07, -0.36, { outline: 1.05 });
  kit.add(kit.box(0.11, 0.105, 0.3), steel, 0, 0.055, -0.29, { outline: 1.05 });
  kit.add(kit.box(0.118, 0.025, 0.25), copper, 0, 0.11, -0.28, { outline: false });
  // Oversized exposed copper coil rings, the signature Zhalo Supercell silhouette feature.
  for (let i = 0; i < 7; i++) {
    const z = -0.3 - i * 0.052;
    kit.add(kit.cylZ(0.078, 0.034, 10), copper, 0, 0.07, z, { outline: 1.05 });
    if (i % 2 === 0) kit.add(kit.cylZ(0.086, 0.014, 10), copper, 0, 0.07, z, { outline: 1.04 });
    kit.add(kit.cylZ(0.062, 0.028, 10), blue, 0, 0.07, z - 0.026, { outline: false });
  }
  kit.add(kit.cylZ(0.05, 0.075, 12), dark, 0, 0.07, -0.67, { outline: 1.05 });
  kit.add(kit.cylZ(0.02, 0.03, 8), blue, 0, 0.07, -0.715, { outline: false });
  // Open arc prongs at the muzzle and an angular rear sight/rail.
  for (const side of [-1, 1]) {
    kit.add(kit.box(0.022, 0.055, 0.11), copper, side * 0.045, 0.13, -0.68, { rx: -0.22, outline: 1.04 });
  }
  kit.add(kit.box(0.07, 0.03, 0.16), copper, 0, 0.12, 0.29, { rx: 0.05, outline: 1.04 });
  // Side arc-conductor tube + loose cables.
  kit.add(kit.cylZ(0.025, 0.38, 10), copper, 0.075, 0.015, -0.27, { outline: 1.04 });
  kit.add(kit.cylZ(0.025, 0.38, 10), copper, -0.075, 0.015, -0.27, { outline: 1.04 });
  kit.add(kit.cylZ(0.018, 0.3, 8), blue, 0.075, -0.03, -0.27, { outline: false });
  for (let i = 0; i < 3; i++) {
    kit.add(kit.box(0.018, 0.11, 0.018), rust, 0.075, 0.005, 0.1 - i * 0.14, { rz: 0.3, outline: false });
  }
  kit.attach(magazine, kit.box(0.082, 0.25, 0.115), dark, 0, -0.17, -0.01, { rx: -0.16, outline: 1.05 });
  kit.attach(magazine, kit.box(0.09, 0.022, 0.12), copper, 0, -0.303, 0.0, { rx: -0.16, outline: 1.04 });
  kit.add(kit.box(0.07, 0.15, 0.085), rust, 0, -0.085, 0.16, { rx: -0.22, outline: 1.04 });
  kit.add(kit.box(0.028, 0.06, 0.13), dark, 0, -0.02, 0.065, { outline: 1.03 });
  kit.add(kit.box(0.05, 0.035, 0.22), copper, 0, 0.185, -0.05, { outline: 1.04 });
  kit.add(kit.box(0.04, 0.05, 0.035), dark, 0, 0.2, -0.15, { outline: 1.03 });
  kit.add(kit.box(0.05, 0.05, 0.035), dark, 0, 0.2, 0.06, { outline: 1.03 });
  kit.attach(bolt, kit.box(0.032, 0.032, 0.07), copper, 0.078, 0.12, 0.04, { outline: 1.03 });
  return { group, muzzlePoint: muzzle(group, 0, 0.07, -0.69), reloadParts: { magazine, bolt } };
}

function buildThunderlord(outlineScale: number): DestinyGunModel {
  const kit = createSharpKit(outlineScale);
  const { group } = kit;
  group.name = 'Thunderlord';
  const steel = paint('#36434d', 0.72, 0.38);
  const dark = paint('#192127', 0.72, 0.4);
  const blue = paint('#2a5068', 0.65, 0.4);
  const trim = paint('#6f808b', 0.75, 0.32);
  const glowMat = glow('#53d7ff', 1.5);
  const magazine = new THREE.Group();
  magazine.name = 'thunderlordAmmoBox';
  magazine.position.set(0, 0.075, 0.01);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'thunderlordBolt';
  group.add(bolt);
  // Heavy receiver and stock.
  kit.add(kit.box(0.16, 0.15, 0.42), steel, 0, 0.07, 0.0, { outline: 1.06 });
  kit.add(kit.box(0.12, 0.09, 0.24), dark, 0, 0.16, -0.02, { outline: 1.05 });
  kit.add(kit.box(0.1, 0.12, 0.28), blue, 0, 0.055, 0.33, { outline: 1.05 });
  kit.add(kit.box(0.085, 0.16, 0.06), dark, 0, 0.03, 0.49, { rx: 0.12, outline: 1.05 });
  kit.add(kit.box(0.075, 0.045, 0.24), steel, 0, 0.135, 0.34, { rx: 0.04, outline: 1.04 });
  kit.add(kit.box(0.085, 0.035, 0.2), blue, 0, 0.09, 0.33, { outline: false });
  kit.add(kit.coneZ(0.05, 0.16, 4), trim, 0, 0.15, 0.16, { rx: -0.65, outline: 1.04 });
  // Heavy barrel shroud with three chunky glowing arc-coil drums visible in profile.
  kit.add(kit.cylZ(0.052, 0.58, 12), dark, 0, 0.07, -0.49, { outline: 1.05 });
  kit.add(kit.box(0.15, 0.13, 0.34), steel, 0, 0.06, -0.27, { outline: 1.05 });
  for (let i = 0; i < 3; i++) {
    const z = -0.44 - i * 0.11;
    kit.add(kit.cylZ(0.098, 0.07, 12), trim, 0, 0.07, z, { outline: 1.05 });
    kit.add(kit.cylZ(0.104, 0.028, 12), glowMat, 0, 0.07, z, { outline: false });
    kit.add(kit.cylZ(0.082, 0.058, 10), blue, 0, 0.07, z - 0.072, { outline: 1.04 });
  }
  kit.add(kit.box(0.15, 0.055, 0.12), dark, 0, 0.07, -0.69, { outline: 1.05 });
  kit.add(kit.box(0.17, 0.02, 0.08), trim, 0, 0.12, -0.71, { outline: 1.04 });
  kit.add(kit.box(0.17, 0.02, 0.08), trim, 0, 0.02, -0.71, { outline: 1.04 });
  kit.add(kit.cylZ(0.022, 0.035, 8), glowMat, 0, 0.07, -0.745, { outline: false });
  // Carry handle, top rail, iron sights.
  kit.add(kit.box(0.04, 0.04, 0.24), dark, 0, 0.245, -0.04, { outline: 1.04 });
  kit.add(kit.box(0.03, 0.06, 0.03), dark, 0, 0.205, -0.16, { outline: 1.03 });
  kit.add(kit.box(0.03, 0.06, 0.03), dark, 0, 0.205, 0.08, { outline: 1.03 });
  kit.add(kit.box(0.06, 0.028, 0.26), trim, 0, 0.175, -0.1, { outline: 1.03 });
  // Box magazine + ammo belt.
  kit.attach(magazine, kit.box(0.115, 0.26, 0.2), dark, 0, -0.17, 0.0, { outline: 1.05 });
  kit.attach(magazine, kit.box(0.124, 0.03, 0.21), trim, 0, -0.312, 0.0, { outline: 1.04 });
  kit.attach(magazine, kit.box(0.13, 0.03, 0.18), trim, 0, -0.02, 0.0, { outline: 1.04 });
  for (let i = 0; i < 4; i++) {
    kit.attach(magazine, kit.box(0.035, 0.055, 0.03), paint('#c9a44d', 0.75, 0.3), -0.045 + i * 0.03, -0.065, -0.11, { outline: 1.02 });
  }
  kit.add(kit.box(0.075, 0.17, 0.09), blue, 0, -0.09, 0.17, { rx: -0.22, outline: 1.04 });
  kit.add(kit.box(0.03, 0.065, 0.14), dark, 0, -0.02, 0.07, { outline: 1.03 });
  kit.attach(bolt, kit.box(0.04, 0.04, 0.08), trim, 0.09, 0.13, 0.06, { outline: 1.03 });
  return { group, muzzlePoint: muzzle(group, 0, 0.07, -0.735), reloadParts: { magazine, bolt } };
}

export function createDestinyGunModel(id: WeaponId, outlineScale = 1.05): DestinyGunModel | null {
  switch (id) {
    case 'theLastWord':
      return buildTheLastWord(outlineScale);
    case 'hawkmoon':
      return buildHawkmoon(outlineScale);
    case 'surosRegime':
      return createRealisticSuros();
    case 'necrochasm':
      return buildAutoRifle(outlineScale, 'necro');
    case 'iceBreaker':
      return buildSniper(outlineScale, 'ice');
    case 'blackSpindle':
      return buildSniper(outlineScale, 'spindle');
    case 'fourthHorseman':
      return buildShotgun(outlineScale, 'horseman');
    case 'universalRemote':
      return buildShotgun(outlineScale, 'remote');
    case 'zhaloSupercell':
      return buildZhalo(outlineScale);
    case 'thunderlord':
      return buildThunderlord(outlineScale);
    default:
      return null;
  }
}
