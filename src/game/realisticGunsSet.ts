import * as THREE from 'three';
import {
  chamferBox,
  extrudeGeometry,
  getRealisticMaterials,
  loftGeometry,
  tubeGeometry,
} from './realisticKit';
import type { WeaponId } from './types';
import type { DestinyGunModel } from './destinyGunModels';
import { createRealisticSuros } from './destinyRealisticGuns';

type Mat = THREE.Material;

const cylCache = new Map<string, THREE.BufferGeometry>();
function cylGeo(rt: number, rb: number, len: number, seg: number, axis: 'x' | 'y' | 'z'): THREE.BufferGeometry {
  const key = `${rt}:${rb}:${len}:${seg}:${axis}`;
  let g = cylCache.get(key);
  if (!g) {
    const base = new THREE.CylinderGeometry(rt, rb, len, seg, 1, false);
    if (axis === 'z') base.rotateX(Math.PI / 2);
    else if (axis === 'x') base.rotateZ(Math.PI / 2);
    base.userData.shared = true;
    g = base;
    cylCache.set(key, g);
  }
  return g;
}
const latheCache = new Map<string, THREE.BufferGeometry>();
function latheZGeo(key: string, profile: ReadonlyArray<readonly [number, number]>, seg = 20): THREE.BufferGeometry {
  const ck = `${key}:${seg}`;
  let g = latheCache.get(ck);
  if (!g) {
    const rings = profile.map(([y, r]) => ({ y, rx: r, rz: r }));
    const base = loftGeometry(`gunlathe:${key}`, rings, seg).clone();
    base.rotateX(-Math.PI / 2);
    base.userData.shared = true;
    g = base;
    latheCache.set(ck, g);
  }
  return g;
}

function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
function box(parent: THREE.Object3D, w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0.01, shadow = true): THREE.Mesh {
  return add(parent, chamferBox(w, h, d, r), mat, x, y, z, rx, ry, rz, shadow);
}
function cylZ(parent: THREE.Object3D, rt: number, rb: number, len: number, seg: number, mat: Mat, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  return add(parent, cylGeo(rt, rb, len, seg, 'z'), mat, x, y, z, 0, 0, 0, shadow);
}
function cylX(parent: THREE.Object3D, rt: number, rb: number, len: number, seg: number, mat: Mat, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  return add(parent, cylGeo(rt, rb, len, seg, 'x'), mat, x, y, z, 0, 0, 0, shadow);
}
function cylY(parent: THREE.Object3D, rt: number, rb: number, len: number, seg: number, mat: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, shadow = true): THREE.Mesh {
  return add(parent, cylGeo(rt, rb, len, seg, 'y'), mat, x, y, z, rx, ry, rz, shadow);
}
function latheZ(parent: THREE.Object3D, key: string, profile: ReadonlyArray<readonly [number, number]>, mat: Mat, x: number, y: number, z: number, seg = 20, shadow = true): THREE.Mesh {
  return add(parent, latheZGeo(key, profile, seg), mat, x, y, z, 0, 0, 0, shadow);
}
function sideExtrude(parent: THREE.Object3D, key: string, build: (s: THREE.Shape) => void, depth: number, mat: Mat, x: number, y: number, z: number, ry = Math.PI / 2, rx = 0, rz = 0, bevel = 0.008, shadow = true): THREE.Mesh {
  return add(parent, extrudeGeometry(`gun:${key}`, build, depth, bevel), mat, x, y, z, rx, ry, rz, shadow);
}
function decal(parent: THREE.Object3D, mat: Mat, w: number, h: number, x: number, y: number, z: number, ry = Math.PI / 2): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.renderOrder = 3;
  parent.add(m);
}

interface Fin { color: string; rough: number; metal: number; emissive?: string; glow?: number; }
const finCache = new Map<string, THREE.MeshStandardMaterial>();
function fin(key: string, opts: Fin, base: 'metal' | 'steel' | 'dark' | 'leather' = 'metal'): THREE.MeshStandardMaterial {
  const ck = `${key}:${base}`;
  let m = finCache.get(ck);
  if (!m) {
    const m0 = getRealisticMaterials();
    const src = base === 'steel' ? m0.armorSteel : base === 'dark' ? m0.gunMetalDark : base === 'leather' ? m0.leatherBrown : m0.gunMetal;
    m = src.clone();
    m.name = key;
    m.color.set(opts.color);
    m.roughness = opts.rough;
    m.metalness = opts.metal;
    if (opts.emissive) {
      m.emissive.set(opts.emissive);
      m.emissiveIntensity = opts.glow ?? 1.5;
    }
    finCache.set(ck, m);
  }
  return m;
}
function glowMat(color: string, intensity = 2.2): THREE.MeshStandardMaterial {
  return fin(`glow:${color}:${intensity}`, { color: '#0b1016', rough: 0.22, metal: 0.3, emissive: color, glow: intensity }, 'metal');
}
function wood(key = 'wood', color = '#60391f'): THREE.MeshStandardMaterial {
  return fin(key, { color, rough: 0.66, metal: 0.03 }, 'leather');
}
function rail(parent: THREE.Object3D, x: number, y: number, zStart: number, zEnd: number, mat: Mat, baseMat: Mat, width = 0.035): void {
  box(parent, width * 1.35, 0.014, Math.abs(zEnd - zStart), baseMat, x, y, (zStart + zEnd) / 2, 0, 0, 0, 0.004);
  const count = Math.max(2, Math.floor(Math.abs(zEnd - zStart) / 0.032));
  for (let i = 0; i < count; i++) {
    const z = zStart + (zEnd - zStart) * ((i + 0.5) / count);
    box(parent, width, 0.011, 0.015, mat, x, y + 0.012, z, 0, 0, 0, 0.003, false);
  }
}
function screw(parent: THREE.Object3D, mat: Mat, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'x', r = 0.008): void {
  const len = 0.008;
  if (axis === 'x') cylX(parent, r, r, len, 6, mat, x, y, z, false);
  else if (axis === 'y') cylY(parent, r, r, len, 6, mat, x, y, z, 0, 0, 0, false);
  else cylZ(parent, r, r, len, 6, mat, x, y, z, false);
}
function muzzleAt(group: THREE.Group, x: number, y: number, z: number): THREE.Object3D {
  const m = new THREE.Object3D();
  m.position.set(x, y, z);
  group.add(m);
  return m;
}
function optic(parent: THREE.Object3D, x: number, y: number, z: number, lensMat: Mat, glow: Mat, w = 0.055, h = 0.05): void {
  const m = getRealisticMaterials();
  box(parent, w * 1.5, 0.022, 0.12, m.gunMetalDark, x, y - h * 0.55, z, 0, 0, 0, 0.006);
  for (const side of [-1, 1] as const) {
    box(parent, 0.012, h * 1.2, 0.075, m.gunMetalDark, x + side * w * 0.55, y, z, 0, 0, 0, 0.004);
  }
  box(parent, w * 1.25, 0.012, 0.075, m.gunMetalDark, x, y + h * 0.55, z, 0, 0, 0, 0.004);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.85, h * 0.95), lensMat);
  glass.position.set(x, y, z + 0.012);
  glass.renderOrder = 2;
  glass.castShadow = false;
  parent.add(glass);
  add(parent, new THREE.RingGeometry(0.004, 0.007, 14), glow, x, y, z + 0.016, 0, 0, 0, false);
}

const gunA = (): ReturnType<typeof getRealisticMaterials> => getRealisticMaterials();

// ---------------------------------------------------------------------------
// Destiny: revolvers
// ---------------------------------------------------------------------------
function makeRevolverParts(parent: THREE.Group, style: 'lastWord' | 'hawkmoon', frameMat: Mat, accent: Mat): { slide: THREE.Group; magazine: THREE.Group } {
  const slide = new THREE.Group();
  slide.name = `${style}Slide`;
  parent.add(slide);
  const magazine = new THREE.Group();
  magazine.name = `${style}Magazine`;
  magazine.position.set(0, -0.095, 0.14);
  magazine.rotation.x = -0.2;
  parent.add(magazine);
  const magMat = style === 'lastWord' ? wood('lw-wood') : gunA().polymerBlack;
  // Fluted revolver cylinder with visible chambers, mounted in the frame; grouped with slide so recoil/rack moves it subtly.
  cylZ(slide, 0.055, 0.055, 0.16, 24, frameMat, 0, 0.085, 0.08);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cylZ(slide, 0.012, 0.012, 0.165, 10, accent, Math.sin(a) * 0.032, 0.085 + Math.cos(a) * 0.032, 0.08);
  }
  for (const z of [-0.005, 0.165]) cylZ(slide, 0.06, 0.06, 0.012, 24, accent, 0, 0.085, z);
  // Grip-side reload panel / shell cassette.
  box(magazine, 0.072, 0.15, 0.09, magMat, 0, -0.1, 0, 0, 0, 0, 0.014);
  box(magazine, 0.078, 0.02, 0.096, frameMat, 0, -0.18, 0, 0, 0, 0, 0.006);
  return { slide, magazine };
}

function buildTheLastWord(): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'TheLastWord';
  const gold = fin('lw-gold', { color: '#d6b25c', rough: 0.28, metal: 0.88 }, 'steel');
  const dark = fin('lw-dark', { color: '#25282c', rough: 0.4, metal: 0.6 }, 'dark');
  const woodM = wood('lw-wood', '#643b21');
  const hot = glowMat('#ffb347', 1.8);
  const parts = makeRevolverParts(group, 'lastWord', dark, gold);
  // Frame silhouette.
  sideExtrude(group, 'lw-frame', (s) => { s.moveTo(-0.03, 0.085); s.lineTo(0.16, 0.085); s.lineTo(0.19, 0.035); s.lineTo(0.08, -0.005); s.lineTo(-0.06, 0.01); s.lineTo(-0.06, 0.06); }, 0.108, dark, 0, 0.01, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.105, 0.05, 0.34, gold, 0, 0.015, -0.09, 0, 0, 0, 0.008);
  // Ventilated barrel & under-barrel housing.
  cylZ(parts.slide, 0.032, 0.036, 0.44, 22, dark, 0, 0.083, -0.33);
  for (let i = 0; i < 6; i++) {
    box(parts.slide, 0.071, 0.012, 0.025, gold, 0, 0.108, -0.17 - i * 0.052, 0, 0, 0, 0.004, false);
  }
  latheZ(parts.slide, 'lw-muzzle', [[0, 0.052], [0.03, 0.055], [0.07, 0.042], [0.085, 0.032]], gold, 0, 0.083, -0.61, 22);
  cylZ(parts.slide, 0.023, 0.023, 0.01, 16, m.rubber, 0, 0.083, -0.698, false);
  // Hammer, trigger guard, cylinder release.
  box(group, 0.04, 0.085, 0.065, gold, 0, 0.14, 0.145, 0.35, 0, 0, 0.008);
  box(group, 0.022, 0.07, 0.06, gold, 0, 0.155, 0.175, 0.65, 0, 0, 0.006);
  box(group, 0.032, 0.024, 0.145, dark, 0, -0.06, 0.04, 0, 0, 0, 0.008);
  box(group, 0.032, 0.08, 0.022, dark, 0, -0.025, -0.02, 0, 0, 0, 0.006);
  add(group, tubeGeometry('lw-trigger', [[0, -0.012, 0.03], [0, -0.048, 0.02], [0, -0.068, 0.04]], 0.007, 10, 5), gold);
  cylX(group, 0.02, 0.02, 0.126, 16, gold, 0, 0.085, 0.1);
  // Wood grip with medallion and base cap.
  sideExtrude(group, 'lw-grip', (s) => { s.moveTo(-0.065, 0.08); s.lineTo(0.03, 0.08); s.lineTo(0.05, -0.03); s.lineTo(0.02, -0.2); s.lineTo(-0.045, -0.225); s.lineTo(-0.085, -0.12); s.lineTo(-0.08, -0.01); }, 0.085, woodM, 0, -0.095, 0.14, Math.PI / 2, -0.2, 0, 0.014);
  cylX(parts.magazine, 0.03, 0.03, 0.07, 16, gold, 0, -0.05, 0.0);
  box(parts.magazine, 0.045, 0.045, 0.02, dark, 0, -0.05, 0.0, 0, 0, 0, 0.004);
  rail(parts.slide, 0, 0.15, 0.16, -0.04, dark, dark, 0.03);
  box(parts.slide, 0.02, 0.026, 0.03, gold, 0, 0.172, 0.13, 0, 0, 0, 0.003);
  box(parts.slide, 0.016, 0.035, 0.024, gold, 0, 0.162, -0.36, 0, 0, 0, 0.003);
  cylZ(parts.slide, 0.017, 0.017, 0.04, 12, hot, 0, 0.065, -0.585, false);
  decal(parts.slide, m.decalUnitMark, 0.13, 0.032, 0.038, 0.12, -0.22);
  decal(parts.slide, m.decalUnitMark, 0.13, 0.032, -0.038, 0.12, -0.22, -Math.PI / 2);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.083, -0.7), reloadParts: parts };
}

function buildHawkmoon(): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'Hawkmoon';
  const silver = fin('hk-silver', { color: '#d7dde2', rough: 0.26, metal: 0.86 }, 'steel');
  const silverDark = fin('hk-silver-dark', { color: '#737d86', rough: 0.32, metal: 0.75 }, 'steel');
  const charcoal = fin('hk-charcoal', { color: '#262a2e', rough: 0.44, metal: 0.55 }, 'dark');
  const gold = fin('hk-gold', { color: '#d9b35f', rough: 0.26, metal: 0.88 }, 'steel');
  const red = glowMat('#ff4a3a', 1.9);
  const parts = makeRevolverParts(group, 'hawkmoon', charcoal, gold);
  sideExtrude(group, 'hk-frame', (s) => { s.moveTo(-0.04, 0.075); s.lineTo(0.14, 0.08); s.lineTo(0.2, 0.035); s.lineTo(0.09, -0.012); s.lineTo(-0.06, 0.005); s.lineTo(-0.06, 0.055); }, 0.1, charcoal, 0, 0.015, 0, Math.PI / 2, 0, 0, 0.012);
  // Sleek silver upper shroud with layered feather fins.
  sideExtrude(parts.slide, 'hk-shroud', (s) => { s.moveTo(-0.16, 0.09); s.lineTo(0.22, 0.09); s.lineTo(0.26, 0.04); s.lineTo(0.2, -0.01); s.lineTo(-0.16, -0.01); }, 0.096, silver, 0, 0.03, 0, Math.PI / 2, 0, 0, 0.01);
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1] as const) {
      box(parts.slide, 0.008, 0.055 - i * 0.007, 0.085, silver, side * 0.052, 0.055, 0.06 - i * 0.065, 0, 0, side * 0.28, 0.003, false);
    }
  }
  cylZ(parts.slide, 0.031, 0.033, 0.46, 22, silverDark, 0, 0.08, -0.35);
  latheZ(parts.slide, 'hk-muzzle', [[0, 0.045], [0.035, 0.047], [0.08, 0.036], [0.095, 0.03]], silver, 0, 0.08, -0.59, 22);
  cylZ(parts.slide, 0.022, 0.022, 0.012, 14, red, 0, 0.08, -0.63, false);
  // Three-blade gold feather crest & rear sight.
  for (let i = 0; i < 3; i++) {
    box(parts.slide, 0.018, 0.075 + i * 0.03, 0.11, i === 1 ? silver : gold, 0, 0.18 + i * 0.015, 0.07 - i * 0.055, 0.18 - i * 0.1, 0, 0, 0.005);
  }
  box(parts.slide, 0.032, 0.035, 0.03, charcoal, 0, 0.155, 0.12, 0, 0, 0, 0.005);
  box(parts.slide, 0.014, 0.034, 0.025, silver, 0, 0.16, -0.37, 0, 0, 0, 0.003);
  box(group, 0.038, 0.075, 0.06, charcoal, 0, 0.125, 0.15, 0.35, 0, 0, 0.008);
  box(group, 0.03, 0.022, 0.14, charcoal, 0, -0.055, 0.045, 0, 0, 0, 0.008);
  box(group, 0.03, 0.075, 0.02, charcoal, 0, -0.02, -0.015, 0, 0, 0, 0.006);
  add(group, tubeGeometry('hk-trigger', [[0, -0.01, 0.035], [0, -0.045, 0.025], [0, -0.062, 0.045]], 0.007, 10, 5), gold);
  // Black grip with silver feather relief.
  sideExtrude(group, 'hk-grip', (s) => { s.moveTo(-0.06, 0.075); s.lineTo(0.03, 0.075); s.lineTo(0.05, -0.03); s.lineTo(0.015, -0.2); s.lineTo(-0.045, -0.225); s.lineTo(-0.085, -0.115); s.lineTo(-0.08, -0.01); }, 0.085, charcoal, 0, -0.095, 0.14, Math.PI / 2, -0.2, 0, 0.014);
  for (let i = 0; i < 3; i++) {
    box(parts.magazine, 0.01, 0.065 - i * 0.012, 0.055, silver, 0.04, -0.055 - i * 0.034, 0, 0, 0, 0.2, 0.003, false);
    box(parts.magazine, 0.01, 0.065 - i * 0.012, 0.055, silver, -0.04, -0.055 - i * 0.034, 0, 0, 0, -0.2, 0.003, false);
  }
  cylX(parts.slide, 0.044, 0.044, 0.035, 20, gold, 0, 0.08, -0.47);
  cylX(parts.slide, 0.048, 0.048, 0.032, 20, silver, 0, 0.08, -0.36);
  decal(parts.slide, m.decalWarning, 0.11, 0.028, 0.052, 0.065, -0.18);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.08, -0.62), reloadParts: parts };
}

// ---------------------------------------------------------------------------
// Destiny automatics / machine guns
// ---------------------------------------------------------------------------
function buildAuto(id: 'necrochasm' | 'zhalo'): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = id === 'necrochasm' ? 'Necrochasm' : 'ZhaloSupercell';
  const magazine = new THREE.Group();
  magazine.name = 'autoRifleMagazine';
  magazine.position.set(0, 0.075, -0.015);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'autoRifleBolt';
  group.add(bolt);
  const isZhalo = id === 'zhalo';
  const dark = isZhalo ? fin('zhalo-dark', { color: '#3a3e41', rough: 0.42, metal: 0.62 }, 'dark') : fin('necro-dark', { color: '#1c241d', rough: 0.48, metal: 0.5 }, 'dark');
  const mid = isZhalo ? fin('zhalo-red', { color: '#b6292b', rough: 0.4, metal: 0.35 }, 'metal') : fin('necro-olive', { color: '#59663c', rough: 0.45, metal: 0.45 }, 'metal');
  const accent = isZhalo ? fin('zhalo-steel', { color: '#aeb6ba', rough: 0.32, metal: 0.78 }, 'steel') : m.bone;
  const coil = isZhalo ? m.copper : fin('necro-bone', { color: '#a8aa84', rough: 0.5, metal: 0.2 }, 'steel');
  const glowC = glowMat(isZhalo ? '#37d8ff' : '#8dff38', isZhalo ? 2.1 : 2.2);
  const glow2 = glowMat(isZhalo ? '#d5fbff' : '#d2ffb0', 2.5);
  // Receiver silhouette.
  sideExtrude(group, `${id}-recv`, (s) => {
    s.moveTo(-0.16, 0.04); s.lineTo(-0.1, 0.11); s.lineTo(0.18, 0.105); s.lineTo(0.3, 0.065); s.lineTo(0.25, -0.015);
    s.lineTo(0.1, -0.06); s.lineTo(-0.08, -0.055); s.lineTo(-0.17, -0.005);
  }, 0.062, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  // Barrel shroud / handguard.
  sideExtrude(group, `${id}-shroud`, (s) => { s.moveTo(0.22, 0.09); s.lineTo(0.54, 0.075); s.lineTo(0.58, 0.03); s.lineTo(0.5, -0.015); s.lineTo(0.22, -0.01); }, 0.058, mid, 0, 0.01, 0, Math.PI / 2, 0, 0, 0.01);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) box(group, 0.006, 0.022, 0.036, dark, side * 0.031, 0.055, -0.3 - i * 0.052, 0, 0, 0, 0.002, false);
  }
  // Barrel, gas tube, coils and muzzle.
  latheZ(group, `${id}-barrel`, [[0, 0.024], [0.02, 0.028], [0.34, 0.022], [0.4, 0.018]], dark, 0, 0.065, -0.44, 20);
  for (let i = 0; i < 4; i++) {
    latheZ(group, `${id}-coil-${i}`, [[0, 0.035], [0.018, 0.042], [0.036, 0.035]], isZhalo ? coil : m.copper, 0, 0.065, -0.45 - i * 0.075, 18);
  }
  latheZ(group, `${id}-muzzle`, [[0, 0.035], [0.035, 0.038], [0.06, 0.03], [0.07, 0.022]], dark, 0, 0.065, isZhalo ? -0.64 : -0.59, 20);
  cylZ(group, 0.019, 0.019, 0.02, 14, glowC, 0, 0.065, isZhalo ? -0.70 : -0.65, false);
  if (!isZhalo) {
    // Hive bone spines / fangs.
    for (let i = 0; i < 6; i++) {
      const z = 0.13 - i * 0.075;
      sideExtrude(group, `necro-spine-${i}`, (s) => { s.moveTo(0, 0); s.lineTo(0.055, 0.03); s.lineTo(0.08, 0.02); s.lineTo(0.03, -0.01); }, 0.018, accent, 0, 0.13, z, Math.PI / 2, 0, 0, 0.004);
    }
    for (let i = 0; i < 4; i++) sideExtrude(group, `necro-fang-${i}`, (s) => { s.moveTo(0, 0); s.lineTo(0.06, -0.03); s.lineTo(0.085, -0.02); s.lineTo(0.03, 0.01); }, 0.018, m.bone, 0, -0.035, -0.2 - i * 0.055, Math.PI / 2, 0, 0, 0.004);
    sideExtrude(group, 'necro-horn', (s) => { s.moveTo(0, 0); s.lineTo(0.28, 0.14); s.lineTo(0.34, 0.21); s.lineTo(0.12, 0.08); }, 0.03, accent, 0, 0.12, 0.06, Math.PI / 2, 0, 0, 0.006);
  } else {
    // Zhalo: copper arc manifold + twin cable feeds + lightning rods.
    box(group, 0.075, 0.05, 0.18, coil, 0, 0.145, -0.05, 0, 0, 0, 0.012);
    for (const side of [-1, 1] as const) {
      add(group, tubeGeometry(`zhalo-cable-${side}`, [[side * 0.035, 0.07, 0.15], [side * 0.07, 0.02, 0.05], [side * 0.055, 0.04, -0.1], [side * 0.03, 0.065, -0.2]], 0.011, 16, 6), m.rubber);
      sideExtrude(group, `zhalo-prong-${side}`, (s) => { s.moveTo(0, 0); s.lineTo(0.12, 0.02); s.lineTo(0.16, 0.045); s.lineTo(0.1, 0.025); s.lineTo(0, 0.02); }, 0.015, accent, side * 0.035, 0.06, -0.65, Math.PI / 2, 0, 0, 0.004);
    }
    latheZ(group, 'zhalo-cell', [[0, 0.032], [0.04, 0.04], [0.15, 0.038], [0.17, 0.03]], accent, 0, 0.16, -0.02, 18);
  }
  // Skeleton stock.
  sideExtrude(group, `${id}-stock`, (s) => {
    s.moveTo(-0.12, 0.095); s.lineTo(-0.45, 0.1); s.lineTo(-0.48, 0.03); s.lineTo(-0.42, -0.055); s.lineTo(-0.14, -0.045);
    const hole = new THREE.Path(); hole.moveTo(-0.18, 0.06); hole.lineTo(-0.4, 0.065); hole.lineTo(-0.41, 0.02); hole.lineTo(-0.37, -0.025); hole.lineTo(-0.18, -0.02);
    s.holes.push(hole);
  }, 0.052, isZhalo ? accent : dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.01);
  box(group, 0.07, 0.15, 0.035, isZhalo ? mid : accent, 0, 0.02, 0.46, 0.05, 0, 0, 0.012);
  box(group, 0.085, 0.025, 0.19, isZhalo ? dark : m.leatherBrown, 0, 0.105, 0.33, 0.03, 0, 0, 0.01);
  if (!isZhalo) sideExtrude(group, 'necro-scythe', (s) => { s.moveTo(0, 0); s.lineTo(-0.2, 0.1); s.lineTo(-0.34, 0.24); s.lineTo(-0.12, 0.13); s.lineTo(0.04, 0.01); }, 0.025, accent, 0, 0.12, 0.12, Math.PI / 2, 0, 0, 0.006);
  // Rail / optic.
  rail(group, 0, 0.13, 0.16, -0.2, dark, dark, 0.032);
  optic(group, 0, 0.2, -0.06, isZhalo ? m.lens : glowC, glow2, 0.055, 0.055);
  // Grip, trigger guard, magazine.
  sideExtrude(group, `${id}-grip`, (s) => { s.moveTo(0.04, 0.04); s.lineTo(0.12, 0.04); s.lineTo(0.16, -0.05); s.lineTo(0.18, -0.15); s.lineTo(0.1, -0.16); s.lineTo(0.07, -0.06); }, 0.06, isZhalo ? dark : m.leatherBrown, 0, -0.01, 0.03, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.02, 0.15, dark, 0, -0.055, 0.04, 0, 0, 0, 0.006);
  box(group, 0.03, 0.075, 0.02, dark, 0, -0.02, -0.025, 0, 0, 0, 0.006);
  add(group, tubeGeometry(`${id}-trigger`, [[0, -0.02, 0.02], [0, -0.05, 0.03], [0, -0.065, 0.05]], 0.008, 10, 5), accent);
  // Thin curved magazine (realistic thickness) with dark ribs and base plate.
  sideExtrude(magazine, `${id}-mag`, (s) => { s.moveTo(-0.075, 0.08); s.lineTo(0.06, 0.055); s.lineTo(0.055, -0.04); s.lineTo(0.09, -0.22); s.lineTo(0.02, -0.245); s.lineTo(-0.06, -0.14); s.lineTo(-0.1, -0.02); }, 0.044, isZhalo ? mid : dark, 0, -0.07, 0.02, Math.PI / 2, 0, 0, 0.01);
  box(magazine, 0.05, 0.02, 0.13, dark, 0, -0.29, 0.04, -0.2, 0, 0, 0.006);
  for (let i = 0; i < 3; i++) box(magazine, 0.048, 0.01, 0.09, dark, 0, -0.09 - i * 0.055, -0.005 + i * 0.014, -0.14 - i * 0.05, 0, 0, 0.004, false);
  box(magazine, 0.046, 0.05, 0.03, isZhalo ? glowC : glowC, 0.004, -0.13, -0.055, -0.25, 0, 0, 0.004, false);
  // Charging handle / bolt.
  box(bolt, 0.03, 0.035, 0.095, accent, 0.048, 0.115, 0.03, 0, 0, 0, 0.008);
  cylX(bolt, 0.013, 0.013, 0.06, 12, dark, 0.085, 0.115, 0.0);
  box(bolt, 0.035, 0.035, 0.03, dark, 0.118, 0.115, -0.015, 0, 0, 0, 0.007);
  box(bolt, 0.02, 0.022, 0.05, isZhalo ? glow2 : glowC, 0.075, 0.115, 0.015, 0, 0, 0, 0.004, false);
  for (const side of [-1, 1] as const) {
    screw(group, m.gunMetal, side * 0.034, 0.04, 0.13, 'x', 0.012);
    screw(group, m.gunMetal, side * 0.034, 0.03, -0.05, 'x', 0.012);
  }
  decal(group, m.decalWarning, 0.15, 0.038, isZhalo ? 0.034 : 0.034, 0.04, 0.12);
  decal(group, m.decalUnitMark, 0.18, 0.045, isZhalo ? 0.034 : 0.034, 0.035, -0.12);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.065, isZhalo ? -0.71 : -0.655), reloadParts: { magazine, bolt } };
}

// ---------------------------------------------------------------------------
// Destiny snipers
// ---------------------------------------------------------------------------
function buildDestinySniper(id: 'iceBreaker' | 'blackSpindle'): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = id === 'iceBreaker' ? 'IceBreaker' : 'BlackSpindle';
  const magazine = new THREE.Group();
  magazine.name = 'sniperMagazine';
  magazine.position.set(0, 0.085, 0);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'sniperBolt';
  group.add(bolt);
  const isIce = id === 'iceBreaker';
  const body = isIce ? fin('ice-white', { color: '#d7dde0', rough: 0.36, metal: 0.28 }, 'steel') : fin('spindle-dark', { color: '#20282a', rough: 0.42, metal: 0.58 }, 'dark');
  const dark = isIce ? fin('ice-dark', { color: '#3e4952', rough: 0.4, metal: 0.6 }, 'dark') : fin('spindle-mid', { color: '#4c5352', rough: 0.45, metal: 0.52 }, 'metal');
  const accent = isIce ? fin('ice-blue', { color: '#73c7e6', rough: 0.3, metal: 0.6, emissive: '#23566d', glow: 0.5 }, 'steel') : m.bone;
  const glow = glowMat(isIce ? '#6fe4ff' : '#d6b0ff', 2.0);
  const glow2 = glowMat(isIce ? '#e3fbff' : '#ffffff', 2.6);
  // Receiver profile.
  sideExtrude(group, `${id}-recv`, (s) => { s.moveTo(-0.22, 0.055); s.lineTo(0.14, 0.07); s.lineTo(0.32, 0.06); s.lineTo(0.35, 0.0); s.lineTo(0.14, -0.04); s.lineTo(-0.18, -0.04); s.lineTo(-0.25, 0.0); }, 0.072, body, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.014);
  // Thumbhole / skeleton stock.
  sideExtrude(group, `${id}-stock`, (s) => {
    s.moveTo(-0.18, 0.07); s.lineTo(-0.58, 0.085); s.lineTo(-0.64, 0.02); s.lineTo(-0.56, -0.09); s.lineTo(-0.2, -0.06);
    const hole = new THREE.Path(); hole.moveTo(-0.25, 0.035); hole.lineTo(-0.46, 0.045); hole.lineTo(-0.48, -0.01); hole.lineTo(-0.43, -0.05); hole.lineTo(-0.25, -0.035);
    s.holes.push(hole);
  }, 0.06, isIce ? dark : m.bone, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.085, 0.16, 0.035, dark, 0, 0.01, 0.62, 0.08, 0, 0, 0.012);
  box(group, 0.1, 0.035, 0.2, dark, 0, 0.11, 0.45, 0.04, 0, 0, 0.012);
  // Long barrel, fluting, brake.
  latheZ(group, `${id}-barrel`, [[0, 0.022], [0.05, 0.028], [0.52, 0.022], [0.56, 0.03], [0.62, 0.032]], dark, 0, 0.075, -0.3, 22);
  for (let i = 0; i < 4; i++) {
    latheZ(group, `${id}-fin-${i}`, [[0, 0.032], [0.015, 0.036], [0.03, 0.032]], isIce ? accent : m.bone, 0, 0.075, -0.42 - i * 0.1, 18);
  }
  latheZ(group, `${id}-brake`, [[0, 0.046], [0.05, 0.046], [0.06, 0.034]], dark, 0, 0.075, -0.83, 20);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1] as const) box(group, 0.01, 0.02, 0.022, m.rubber, side * 0.038, 0.075, -0.84 - i * 0.028, 0, 0, 0, 0.004, false);
  }
  if (isIce) {
    // Ice Breaker: white ceramic shroud, glowing cooling coils, vented top/side.
    sideExtrude(group, 'ice-shroud', (s) => { s.moveTo(0.24, 0.105); s.lineTo(0.66, 0.09); s.lineTo(0.7, 0.045); s.lineTo(0.62, 0.005); s.lineTo(0.24, 0.015); }, 0.06, body, 0, 0.01, 0, Math.PI / 2, 0, 0, 0.012);
    for (let i = 0; i < 5; i++) {
      latheZ(group, `ice-coil-${i}`, [[0, 0.034], [0.015, 0.04], [0.03, 0.034]], i % 2 === 0 ? m.copper : accent, 0, 0.075, -0.38 - i * 0.07, 18);
      for (const side of [-1, 1] as const) box(group, 0.006, 0.02, 0.045, glow, side * 0.035, 0.075, -0.38 - i * 0.07, 0, 0, 0, 0.002, false);
    }
  } else {
    // Black Spindle: Hive bone cage, rib spikes and dark cloth wrap.
    for (let i = 0; i < 5; i++) {
      sideExtrude(group, `spindle-rib-${i}`, (s) => { s.moveTo(0, 0); s.lineTo(0.05, 0.05); s.lineTo(0.06, 0.1); s.lineTo(0.02, 0.04); s.lineTo(0, 0.02); }, 0.024, m.bone, 0, 0.105, -0.12 - i * 0.095, Math.PI / 2, 0, 0, 0.005);
    }
    for (const side of [-1, 1] as const) {
      sideExtrude(group, `spindle-side-${side}`, (s) => { s.moveTo(0, 0); s.lineTo(0.32, 0.02); s.lineTo(0.42, 0.055); s.lineTo(0.28, 0.045); s.lineTo(0.02, 0.03); }, 0.022, m.bone, side * 0.045, 0.0, -0.16, Math.PI / 2, 0, side * -0.15, 0.005);
    }
    box(group, 0.075, 0.055, 0.2, m.clothDark, 0, 0.14, -0.05, 0, 0, 0, 0.02);
  }
  // Large scope with lens.
  rail(group, 0, 0.125, 0.16, -0.38, dark, dark, 0.034);
  latheZ(group, `${id}-scope`, [[-0.1, 0.028], [0.1, 0.034], [0.28, 0.034], [0.34, 0.052], [0.37, 0.052], [0.38, 0.036]], dark, 0, 0.19, 0.12, 24);
  cylZ(group, 0.03, 0.035, 0.08, 20, accent, 0, 0.19, 0.2);
  cylZ(group, 0.044, 0.044, 0.012, 20, isIce ? glow : m.gunMetalDark, 0, 0.19, -0.2);
  add(group, new THREE.CircleGeometry(0.036, 20), glow2, 0, 0.19, -0.207, 0, 0, 0, false);
  cylY(group, 0.018, 0.018, 0.05, 12, accent, 0, 0.245, 0.02);
  for (const z of [-0.08, 0.08]) box(group, 0.07, 0.065, 0.03, dark, 0, 0.135, z, 0, 0, 0, 0.008);
  // Bolt handle.
  cylX(bolt, 0.03, 0.03, 0.045, 14, dark, 0.09, 0.12, 0.1);
  box(bolt, 0.09, 0.022, 0.024, m.gunMetal, 0.09, 0.12, 0.1, 0, 0, 0, 0.006);
  box(bolt, 0.03, 0.07, 0.06, dark, 0.06, 0.1, 0.1, 0, 0, 0, 0.006);
  box(bolt, 0.035, 0.04, 0.035, accent, 0.13, 0.12, 0.1, 0, 0, 0, 0.006);
  // Grip, trigger guard, magazine.
  sideExtrude(group, `${id}-grip`, (s) => { s.moveTo(0.02, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.13, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.058, isIce ? dark : m.clothDark, 0, -0.01, 0.08, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.03, 0.02, 0.14, dark, 0, -0.05, 0.075, 0, 0, 0, 0.006);
  add(group, tubeGeometry(`${id}-trigger`, [[0, -0.015, 0.055], [0, -0.05, 0.065], [0, -0.065, 0.085]], 0.008, 10, 5), accent);
  sideExtrude(magazine, `${id}-mag`, (s) => { s.moveTo(-0.08, 0.08); s.lineTo(0.04, 0.08); s.lineTo(0.04, -0.05); s.lineTo(0.02, -0.22); s.lineTo(-0.07, -0.22); s.lineTo(-0.09, -0.05); }, 0.05, isIce ? m.gunMetalDark : m.bone, 0, -0.065, 0.04, Math.PI / 2, 0, 0, 0.01);
  box(magazine, 0.055, 0.02, 0.15, dark, 0, -0.3, 0.0, 0, 0, 0, 0.006);
  box(group, 0.014, 0.035, 0.26, accent, 0.04, 0.07, -0.3, 0, 0, 0, 0.005);
  decal(group, isIce ? m.decalWarning : m.decalUnitMark, 0.15, 0.038, 0.04, 0.035, -0.05);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.075, -0.895), reloadParts: { magazine, bolt } };
}

// ---------------------------------------------------------------------------
// Destiny shotguns
// ---------------------------------------------------------------------------
function buildDestinyShotgun(id: 'fourthHorseman' | 'universalRemote'): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = id === 'fourthHorseman' ? 'TheFourthHorseman' : 'UniversalRemote';
  const pump = new THREE.Group();
  pump.name = 'shotgunPump';
  group.add(pump);
  const loadingShell = new THREE.Group();
  loadingShell.name = 'loadingShell';
  loadingShell.visible = false;
  cylZ(loadingShell, 0.017, 0.017, 0.075, 14, fin('shell-red', { color: '#9f2f28', rough: 0.5, metal: 0.1 }, 'leather'), 0, 0, 0);
  cylZ(loadingShell, 0.019, 0.019, 0.028, 14, m.copper, 0, 0, 0.05);
  group.add(loadingShell);
  const isHorse = id === 'fourthHorseman';
  const body = isHorse ? fin('horse-dark', { color: '#272b2f', rough: 0.42, metal: 0.62 }, 'dark') : fin('remote-olive', { color: '#4b5342', rough: 0.5, metal: 0.35 }, 'metal');
  const metal = isHorse ? fin('horse-steel', { color: '#8d979d', rough: 0.32, metal: 0.78 }, 'steel') : m.gunMetalDark;
  const accent = isHorse ? m.surosRed : m.leatherBrown;
  const glow = glowMat(isHorse ? '#ff6a3d' : '#d9ff4e', 1.8);
  // Receiver profile.
  sideExtrude(group, `${id}-recv`, (s) => { s.moveTo(-0.18, 0.045); s.lineTo(0.12, 0.085); s.lineTo(0.28, 0.075); s.lineTo(0.3, 0.015); s.lineTo(0.1, -0.015); s.lineTo(-0.16, -0.04); }, 0.075, body, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  // Barrel(s).
  if (isHorse) {
    // Four stacked barrels.
    for (const [dy, dz] of [[0.065, 0], [0.065, -0.045], [0.015, 0], [0.015, -0.045]] as const) {
      latheZ(group, `horse-barrel-${dy}-${dz}`, [[0, 0.024], [0.02, 0.026], [0.46, 0.023], [0.5, 0.02]], metal, dz, dy + 0.02, -0.22, 18);
    }
    for (const dy of [0.015, 0.065]) {
      for (const dz of [-0.045, 0]) cylZ(group, 0.017, 0.017, 0.01, 12, m.rubber, dz, dy + 0.02, -0.73, false);
    }
    latheZ(group, 'horse-shroud', [[0, 0.075], [0.02, 0.08], [0.22, 0.075], [0.24, 0.06]], body, 0, 0.055, -0.22, 22);
    for (let i = 0; i < 4; i++) cylZ(group, 0.081, 0.081, 0.018, 22, accent, 0, 0.055, -0.28 - i * 0.07);
    box(group, 0.085, 0.035, 0.18, glow, 0, 0.12, -0.34, 0, 0, 0, 0.006, false);
  } else {
    // Universal Remote: twin-tube military pump shotgun.
    latheZ(group, 'remote-barrel', [[0, 0.028], [0.02, 0.03], [0.55, 0.025], [0.6, 0.028]], metal, 0, 0.085, -0.25, 20);
    latheZ(group, 'remote-tube', [[0, 0.022], [0.02, 0.024], [0.46, 0.022]], body, 0, 0.02, -0.25, 18);
    latheZ(group, 'remote-muzzle', [[0, 0.038], [0.04, 0.04], [0.065, 0.032]], body, 0, 0.085, -0.78, 20);
    box(group, 0.02, 0.035, 0.03, metal, 0, 0.135, -0.78, 0, 0, 0, 0.004);
    box(group, 0.045, 0.045, 0.1, accent, 0, 0.028, -0.45, 0, 0, 0, 0.01);
  }
  // Pump / forend group.
  if (isHorse) {
    sideExtrude(pump, 'horse-forend', (s) => { s.moveTo(0.34, 0.11); s.lineTo(0.64, 0.09); s.lineTo(0.66, 0.03); s.lineTo(0.6, -0.01); s.lineTo(0.34, 0.0); }, 0.105, body, 0, 0.0, 0, Math.PI / 2, 0, 0, 0.012);
    for (let i = 0; i < 5; i++) box(pump, 0.115, 0.014, 0.02, accent, 0, -0.01, -0.4 - i * 0.045, 0, 0, 0, 0.004, false);
  } else {
    latheZ(pump, 'remote-pump', [[0, 0.045], [0.02, 0.055], [0.2, 0.055], [0.22, 0.045]], accent, 0, 0.06, -0.55, 18);
    for (let i = 0; i < 6; i++) latheZ(pump, `remote-pump-rib-${i}`, [[0, 0.057], [0.008, 0.061], [0.016, 0.057]], body, 0, 0.06, -0.46 - i * 0.032, 18);
  }
  // Stock, grip, trigger guard.
  sideExtrude(group, `${id}-stock`, (s) => {
    s.moveTo(-0.16, 0.095); s.lineTo(-0.5, 0.105); s.lineTo(-0.55, 0.02); s.lineTo(-0.48, -0.1); s.lineTo(-0.18, -0.07);
    const hole = new THREE.Path(); hole.moveTo(-0.22, 0.06); hole.lineTo(-0.42, 0.065); hole.lineTo(-0.44, 0.01); hole.lineTo(-0.4, -0.045); hole.lineTo(-0.22, -0.03);
    s.holes.push(hole);
  }, 0.055, isHorse ? metal : m.leatherBrown, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.085, 0.17, 0.035, isHorse ? body : m.rubber, 0, 0.015, 0.54, 0.08, 0, 0, 0.012);
  box(group, 0.07, 0.035, 0.16, isHorse ? accent : m.leatherBrown, 0, 0.105, 0.4, 0.05, 0, 0, 0.01);
  sideExtrude(group, `${id}-grip`, (s) => { s.moveTo(0.03, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.06, isHorse ? m.leatherBrown : body, 0, -0.02, 0.03, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.022, 0.15, body, 0, -0.065, 0.04, 0, 0, 0, 0.006);
  add(group, tubeGeometry(`${id}-trigger`, [[0, -0.02, 0.025], [0, -0.055, 0.035], [0, -0.07, 0.055]], 0.008, 10, 5), accent);
  // Shell saddle with red shells.
  for (let i = 0; i < 4; i++) {
    cylZ(group, 0.013, 0.013, 0.065, 10, accent, 0.045, 0.04, 0.11 - i * 0.04);
    cylZ(group, 0.014, 0.014, 0.008, 10, m.copper, 0.045, 0.04, 0.145 - i * 0.04);
  }
  box(group, 0.016, 0.05, 0.18, isHorse ? metal : body, 0.04, 0.04, 0.05, 0, 0, 0, 0.006);
  rail(group, 0, 0.14, 0.1, -0.08, metal, body, 0.03);
  optic(group, 0, 0.195, -0.02, isHorse ? glow : m.lens, glow, 0.05, 0.045);
  decal(group, m.decalWarning, 0.14, 0.036, 0.04, 0.035, 0.0);
  return { group, muzzlePoint: muzzleAt(group, 0, isHorse ? 0.07 : 0.1, isHorse ? -0.73 : -0.7), reloadParts: { bolt: pump, loadingShell } };
}

function buildThunderlord(): DestinyGunModel {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'Thunderlord';
  const magazine = new THREE.Group();
  magazine.name = 'autoRifleMagazine';
  magazine.position.set(0, 0.075, 0.01);
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'autoRifleBolt';
  group.add(bolt);
  const body = fin('tl-dark', { color: '#2b3035', rough: 0.42, metal: 0.62 }, 'dark');
  const steel = fin('tl-steel', { color: '#9ba7b0', rough: 0.32, metal: 0.78 }, 'steel');
  const copper = m.copper;
  const blue = glowMat('#55c9ff', 2.0);
  const white = glowMat('#e4fbff', 2.6);
  // Heavy receiver and heat shield.
  sideExtrude(group, 'tl-recv', (s) => { s.moveTo(-0.2, 0.03); s.lineTo(-0.12, 0.12); s.lineTo(0.2, 0.115); s.lineTo(0.34, 0.075); s.lineTo(0.28, -0.04); s.lineTo(0.08, -0.08); s.lineTo(-0.16, -0.055); }, 0.08, body, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.014);
  // Perforated barrel shroud with big lightning coils and flared muzzle.
  sideExtrude(group, 'tl-shroud', (s) => { s.moveTo(0.2, 0.12); s.lineTo(0.62, 0.1); s.lineTo(0.68, 0.04); s.lineTo(0.6, 0.0); s.lineTo(0.2, 0.0); }, 0.078, steel, 0, 0.01, 0, Math.PI / 2, 0, 0, 0.012);
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1] as const) {
      box(group, 0.008, 0.03, 0.042, body, side * 0.043, 0.065, -0.26 - i * 0.06, 0, 0, 0, 0.003, false);
    }
  }
  latheZ(group, 'tl-barrel', [[0, 0.03], [0.03, 0.036], [0.55, 0.03], [0.62, 0.032]], body, 0, 0.07, -0.35, 22);
  for (let i = 0; i < 5; i++) {
    latheZ(group, `tl-coil-${i}`, [[0, 0.042], [0.022, 0.052], [0.044, 0.042]], i % 2 === 0 ? copper : steel, 0, 0.07, -0.38 - i * 0.09, 20);
    for (const side of [-1, 1] as const) box(group, 0.012, 0.016, 0.038, blue, side * 0.05, 0.07, -0.38 - i * 0.09, 0, 0, 0, 0.003, false);
  }
  latheZ(group, 'tl-muzzle', [[0, 0.044], [0.04, 0.052], [0.075, 0.062], [0.09, 0.048]], body, 0, 0.07, -0.69, 22);
  cylZ(group, 0.03, 0.03, 0.02, 16, blue, 0, 0.07, -0.79, false);
  add(group, new THREE.TorusGeometry(0.062, 0.01, 8, 20), white, 0, 0.07, -0.7);
  // Skeleton/braced stock with copper trim.
  sideExtrude(group, 'tl-stock', (s) => {
    s.moveTo(-0.18, 0.1); s.lineTo(-0.55, 0.11); s.lineTo(-0.6, 0.02); s.lineTo(-0.52, -0.11); s.lineTo(-0.2, -0.07);
    const hole = new THREE.Path(); hole.moveTo(-0.24, 0.065); hole.lineTo(-0.46, 0.07); hole.lineTo(-0.49, 0.015); hole.lineTo(-0.43, -0.05); hole.lineTo(-0.24, -0.03);
    s.holes.push(hole);
  }, 0.06, body, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.09, 0.19, 0.04, copper, 0, 0.01, 0.58, 0.08, 0, 0, 0.014);
  box(group, 0.08, 0.04, 0.22, m.leatherBrown, 0, 0.115, 0.42, 0.04, 0, 0, 0.012);
  // Ammo drum / box mag (animated magazine).
  sideExtrude(magazine, 'tl-mag', (s) => { s.moveTo(-0.11, 0.08); s.lineTo(0.1, 0.08); s.lineTo(0.11, -0.08); s.lineTo(0.06, -0.24); s.lineTo(-0.08, -0.24); s.lineTo(-0.12, -0.08); }, 0.065, body, 0, -0.1, 0.03, Math.PI / 2, 0, 0, 0.012);
  box(magazine, 0.075, 0.025, 0.24, steel, 0, -0.36, 0.015, 0, 0, 0, 0.008);
  for (let i = 0; i < 4; i++) box(magazine, 0.07, 0.018, 0.035, copper, 0, -0.15 - i * 0.05, -0.01, 0, 0, 0, 0.005, false);
  // Top carry handle / feed cover + rail sight.
  box(group, 0.06, 0.04, 0.3, body, 0, 0.155, -0.03, 0, 0, 0, 0.01);
  sideExtrude(group, 'tl-handle', (s) => { s.moveTo(0, 0); s.lineTo(0.02, 0.07); s.lineTo(0.1, 0.075); s.lineTo(0.12, 0.0); }, 0.035, steel, 0, 0.17, 0.02, Math.PI / 2, 0, 0, 0.008);
  optic(group, 0, 0.235, 0.14, blue, white, 0.055, 0.05);
  // Grip, trigger guard, bolts.
  sideExtrude(group, 'tl-grip', (s) => { s.moveTo(0.03, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.062, m.leatherBrown, 0, -0.01, 0.03, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.034, 0.022, 0.15, body, 0, -0.055, 0.04, 0, 0, 0, 0.006);
  add(group, tubeGeometry('tl-trigger', [[0, -0.015, 0.03], [0, -0.052, 0.04], [0, -0.065, 0.06]], 0.008, 10, 5), copper);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) screw(group, steel, side * 0.041, 0.055, 0.14 - i * 0.09, 'x', 0.012);
    for (let i = 0; i < 4; i++) screw(group, steel, side * 0.041, 0.02, 0.12 - i * 0.09, 'x', 0.01);
  }
  // Bolt / charging handle.
  box(bolt, 0.035, 0.036, 0.1, steel, 0.055, 0.12, 0.05, 0, 0, 0, 0.008);
  cylX(bolt, 0.014, 0.014, 0.055, 12, body, 0.095, 0.12, 0.02);
  box(bolt, 0.035, 0.04, 0.04, copper, 0.125, 0.12, 0.0, 0, 0, 0, 0.008);
  box(bolt, 0.02, 0.022, 0.05, blue, 0.085, 0.12, 0.045, 0, 0, 0, 0.004, false);
  decal(group, m.decalUnitMark, 0.18, 0.045, 0.044, 0.035, -0.1);
  decal(group, m.decalWarning, 0.15, 0.038, -0.044, 0.035, -0.1, -Math.PI / 2);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.07, -0.8), reloadParts: { magazine, bolt } };
}

// ---------------------------------------------------------------------------
// Classic 5 weapons
// ---------------------------------------------------------------------------
export function createRealisticPistol(): { group: THREE.Group; muzzlePoint: THREE.Object3D; reloadParts: { slide: THREE.Group; magazine: THREE.Group } } {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'RealisticPistol';
  const slide = new THREE.Group();
  slide.name = 'pistolSlide';
  group.add(slide);
  const magazine = new THREE.Group();
  magazine.name = 'pistolMagazine';
  magazine.position.set(0, -0.075, 0.13);
  magazine.rotation.x = -0.2;
  group.add(magazine);
  const steel = fin('pistol-steel', { color: '#7f8a93', rough: 0.34, metal: 0.75 }, 'steel');
  const dark = fin('pistol-dark', { color: '#2b3035', rough: 0.42, metal: 0.6 }, 'dark');
  const accent = fin('pistol-orange', { color: '#c1782d', rough: 0.42, metal: 0.35 }, 'metal');
  const khaki = fin('pistol-khaki', { color: '#8e8367', rough: 0.5, metal: 0.3 }, 'metal');
  const cyan = glowMat('#3fe7ff', 1.9);
  // Slide silhouette + serrations, ejection port, sights.
  sideExtrude(slide, 'pistol-slide', (s) => { s.moveTo(-0.18, 0.105); s.lineTo(0.16, 0.105); s.lineTo(0.19, 0.07); s.lineTo(0.17, 0.02); s.lineTo(-0.18, 0.02); }, 0.094, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(slide, 0.086, 0.012, 0.28, steel, 0, 0.128, -0.01, 0, 0, 0, 0.004);
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1] as const) {
      box(slide, 0.006, 0.062, 0.008, m.rubber, side * 0.05, 0.075, 0.04 + i * 0.017, 0, 0, 0, 0.002, false);
      box(slide, 0.006, 0.062, 0.008, m.rubber, side * 0.05, 0.075, -0.17 + i * 0.017, 0, 0, 0, 0.002, false);
    }
  }
  cylZ(slide, 0.031, 0.033, 0.055, 18, dark, 0, 0.075, -0.2);
  cylZ(slide, 0.025, 0.025, 0.018, 16, steel, 0, 0.075, -0.23);
  cylZ(slide, 0.018, 0.018, 0.008, 14, m.rubber, 0, 0.075, -0.24, false);
  box(slide, 0.02, 0.024, 0.026, dark, 0, 0.152, -0.165, 0, 0, 0, 0.004);
  box(slide, 0.05, 0.018, 0.03, dark, 0, 0.14, 0.105, 0, 0, 0, 0.004);
  box(slide, 0.01, 0.022, 0.018, steel, -0.018, 0.158, 0.105, 0, 0, 0, 0.003);
  box(slide, 0.01, 0.022, 0.018, steel, 0.018, 0.158, 0.105, 0, 0, 0, 0.003);
  // Side energy cell & warning decal.
  for (const side of [-1, 1] as const) {
    box(slide, 0.008, 0.026, 0.11, cyan, side * 0.051, 0.085, -0.04, 0, 0, 0, 0.004, false);
    box(slide, 0.008, 0.04, 0.012, steel, side * 0.053, 0.085, 0.015, 0, 0, 0, 0.004);
  }
  // Frame, rail, trigger guard.
  sideExtrude(group, 'pistol-frame', (s) => { s.moveTo(-0.15, 0.04); s.lineTo(0.16, 0.04); s.lineTo(0.17, 0.005); s.lineTo(0.09, -0.02); s.lineTo(-0.1, -0.015); }, 0.098, khaki, 0, 0.0, 0, Math.PI / 2, 0, 0, 0.01);
  box(group, 0.1, 0.03, 0.19, accent, 0, -0.012, -0.13, 0, 0, 0, 0.008);
  for (let i = 0; i < 4; i++) box(group, 0.09, 0.01, 0.018, dark, 0, -0.032, -0.2 + i * 0.03, 0, 0, 0, 0.003, false);
  box(group, 0.026, 0.022, 0.13, dark, 0, -0.06, 0.06, 0, 0, 0, 0.006);
  box(group, 0.028, 0.075, 0.02, dark, 0, -0.025, 0.0, 0, 0, 0, 0.006);
  add(group, tubeGeometry('pistol-trigger', [[0, -0.01, 0.045], [0, -0.045, 0.035], [0, -0.06, 0.055]], 0.008, 10, 5), steel);
  box(group, 0.05, 0.035, 0.04, dark, 0, 0.09, 0.12, 0, 0, 0, 0.006);
  box(group, 0.03, 0.035, 0.022, steel, 0, 0.12, 0.13, 0.35, 0, 0, 0.006);
  // Bandage-wrapped grip + mag.
  sideExtrude(group, 'pistol-grip', (s) => { s.moveTo(-0.06, 0.08); s.lineTo(0.03, 0.08); s.lineTo(0.055, -0.03); s.lineTo(0.02, -0.21); s.lineTo(-0.05, -0.225); s.lineTo(-0.09, -0.12); s.lineTo(-0.08, -0.01); }, 0.088, m.leatherBrown, 0, -0.075, 0.13, Math.PI / 2, 0, 0, 0.014);
  for (let i = 0; i < 4; i++) box(group, 0.095, 0.018, 0.015, fin('pistol-bandage', { color: '#c9b88f', rough: 0.9, metal: 0.0 }, 'leather'), 0, -0.02 - i * 0.05, 0.145 + i * 0.008, 0.03, 0, 0, 0.004);
  box(magazine, 0.038, 0.15, 0.085, dark, 0, -0.3, 0.008, 0, 0, 0, 0.008);
  box(magazine, 0.044, 0.025, 0.095, steel, 0, -0.375, 0.012, 0, 0, 0, 0.006);
  box(magazine, 0.036, 0.012, 0.09, accent, 0, -0.24, 0.005, 0, 0, 0, 0.004);
  for (const side of [-1, 1] as const) screw(group, steel, side * 0.052, 0.02, 0.02, 'x', 0.01);
  decal(slide, m.decalWarning, 0.085, 0.022, 0.048, 0.065, 0.065);
  decal(slide, m.decalWarning, 0.085, 0.022, -0.048, 0.065, 0.065, -Math.PI / 2);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.075, -0.265), reloadParts: { slide, magazine } };
}

export function createRealisticSMG(): { group: THREE.Group; muzzlePoint: THREE.Object3D; reloadParts: { magazine: THREE.Group; chargingHandle: THREE.Group } } {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'RealisticSMG';
  const magazine = new THREE.Group();
  magazine.name = 'smgMagazine';
  group.add(magazine);
  const chargingHandle = new THREE.Group();
  chargingHandle.name = 'smgChargingHandle';
  group.add(chargingHandle);
  const dark = fin('smg-dark', { color: '#252c35', rough: 0.42, metal: 0.62 }, 'dark');
  const steel = fin('smg-steel', { color: '#95a1a9', rough: 0.34, metal: 0.72 }, 'steel');
  const orange = fin('smg-orange', { color: '#b92e25', rough: 0.42, metal: 0.2 }, 'metal');
  const khaki = fin('smg-tan', { color: '#8a7f63', rough: 0.52, metal: 0.25 }, 'metal');
  const cyan = glowMat('#42e8ff', 1.9);
  // Receiver.
  sideExtrude(group, 'smg-recv', (s) => { s.moveTo(-0.2, 0.04); s.lineTo(-0.12, 0.125); s.lineTo(0.22, 0.12); s.lineTo(0.42, 0.085); s.lineTo(0.44, 0.02); s.lineTo(0.3, -0.03); s.lineTo(-0.18, -0.04); }, 0.072, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  // Orange handguard / shroud.
  sideExtrude(group, 'smg-shroud', (s) => { s.moveTo(0.28, 0.135); s.lineTo(0.66, 0.105); s.lineTo(0.71, 0.05); s.lineTo(0.65, 0.005); s.lineTo(0.28, 0.015); }, 0.068, orange, 0, 0.0, 0, Math.PI / 2, 0, 0, 0.012);
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1] as const) box(group, 0.008, 0.032, 0.045, dark, side * 0.038, 0.07, -0.32 - i * 0.06, 0, 0, 0, 0.003, false);
  }
  // Barrel, gas block, muzzle brake.
  latheZ(group, 'smg-barrel', [[0, 0.024], [0.02, 0.03], [0.38, 0.024], [0.42, 0.03], [0.46, 0.032]], dark, 0, 0.085, -0.36, 20);
  box(group, 0.07, 0.08, 0.08, dark, 0, 0.08, -0.36, 0, 0, 0, 0.01);
  cylZ(group, 0.034, 0.034, 0.06, 20, steel, 0, 0.085, -0.78);
  box(group, 0.012, 0.02, 0.045, cyan, 0, 0.11, -0.7, 0, 0, 0, 0.003, false);
  // Skeleton stock.
  sideExtrude(group, 'smg-stock', (s) => {
    s.moveTo(-0.18, 0.085); s.lineTo(-0.5, 0.095); s.lineTo(-0.55, 0.025); s.lineTo(-0.48, -0.06); s.lineTo(-0.18, -0.04);
    const hole = new THREE.Path(); hole.moveTo(-0.24, 0.06); hole.lineTo(-0.43, 0.065); hole.lineTo(-0.46, 0.015); hole.lineTo(-0.4, -0.025); hole.lineTo(-0.24, -0.015);
    s.holes.push(hole);
  }, 0.052, steel, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.075, 0.16, 0.035, dark, 0, 0.015, 0.53, 0.08, 0, 0, 0.012);
  box(group, 0.075, 0.03, 0.16, m.leatherBrown, 0, 0.105, 0.39, 0.04, 0, 0, 0.01);
  // Grip, trigger, guard.
  sideExtrude(group, 'smg-grip', (s) => { s.moveTo(0.02, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.06, khaki, 0, -0.015, 0.08, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.02, 0.15, dark, 0, -0.06, 0.08, 0, 0, 0, 0.006);
  add(group, tubeGeometry('smg-trigger', [[0, -0.015, 0.06], [0, -0.052, 0.07], [0, -0.065, 0.09]], 0.008, 10, 5), steel);
  // Curved magazine.
  for (let i = 0; i < 4; i++) {
    sideExtrude(magazine, `smg-mag-${i}`, (s) => { s.moveTo(-0.045, 0.05); s.lineTo(0.045, 0.05); s.lineTo(0.045, -0.05); s.lineTo(-0.045, -0.05); }, 0.07, dark, 0, -0.13 - i * 0.075, 0.02 - i * 0.02, Math.PI / 2, 0.15 + i * 0.09, 0, 0.008);
    box(magazine, 0.076, 0.01, 0.075, steel, 0, -0.09 - i * 0.075, 0.018 - i * 0.02, 0.15 + i * 0.09, 0, 0, 0.003, false);
    if (i === 1) {
      box(magazine, 0.082, 0.042, 0.078, fin('smg-tape', { color: '#b6a77f', rough: 0.9, metal: 0.0 }, 'leather'), 0, -0.205, 0.005, 0.25, 0, 0, 0.005);
    }
  }
  box(magazine, 0.08, 0.022, 0.12, m.rubber, 0, -0.43, -0.075, 0.34, 0, 0, 0.006);
  // Energy cell + wired glow.
  latheZ(group, 'smg-cell', [[0, 0.03], [0.03, 0.037], [0.16, 0.037], [0.18, 0.03]], steel, 0, 0.13, -0.03, 18);
  box(group, 0.07, 0.018, 0.12, cyan, 0, 0.17, -0.02, 0, 0, 0, 0.004, false);
  // Top rail / optic base (viewmodel attaches holo lens at y .32, z -.02).
  rail(group, 0, 0.185, 0.18, -0.28, dark, dark, 0.032);
  box(group, 0.038, 0.06, 0.055, dark, 0, 0.245, -0.02, 0, 0, 0, 0.008);
  box(group, 0.06, 0.018, 0.075, steel, 0, 0.275, -0.02, 0, 0, 0, 0.005);
  for (const side of [-1, 1] as const) {
    box(group, 0.012, 0.09, 0.022, dark, side * 0.045, 0.295, -0.02, 0, 0, 0, 0.004);
    screw(group, steel, side * 0.04, 0.05, 0.14, 'x', 0.011);
    screw(group, steel, side * 0.04, 0.04, -0.06, 'x', 0.011);
  }
  // Charging handle on right.
  box(chargingHandle, 0.025, 0.032, 0.09, steel, 0.06, 0.14, 0.02, 0, 0, 0, 0.007);
  cylX(chargingHandle, 0.012, 0.012, 0.055, 12, dark, 0.095, 0.14, 0.02);
  box(chargingHandle, 0.032, 0.04, 0.03, dark, 0.125, 0.14, 0.0, 0, 0, 0, 0.006);
  box(chargingHandle, 0.016, 0.016, 0.02, cyan, 0.127, 0.14, 0.018, 0, 0, 0, 0.004, false);
  decal(group, m.decalWarning, 0.13, 0.036, 0.037, 0.045, 0.15);
  decal(group, m.decalUnitMark, 0.15, 0.038, -0.037, 0.045, 0.15, -Math.PI / 2);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.085, -0.815), reloadParts: { magazine, chargingHandle } };
}

export function createRealisticShotgun(): { group: THREE.Group; muzzlePoint: THREE.Object3D; reloadParts: { pump: THREE.Group; shells: THREE.Group; loadingShell: THREE.Group } } {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'RealisticShotgun';
  const pump = new THREE.Group();
  pump.name = 'shotgunPump';
  group.add(pump);
  const shells = new THREE.Group();
  shells.name = 'shotgunShells';
  group.add(shells);
  const loadingShell = new THREE.Group();
  loadingShell.name = 'shotgunLoadingShell';
  loadingShell.visible = false;
  cylZ(loadingShell, 0.017, 0.017, 0.082, 14, fin('sg-shell', { color: '#9d2e25', rough: 0.5, metal: 0.1 }, 'leather'), 0, 0, -0.01, false);
  cylZ(loadingShell, 0.019, 0.019, 0.025, 14, m.copper, 0, 0, 0.036, false);
  group.add(loadingShell);
  const dark = fin('sg-dark', { color: '#2a3034', rough: 0.42, metal: 0.6 }, 'dark');
  const steel = fin('sg-steel', { color: '#929ca3', rough: 0.34, metal: 0.74 }, 'steel');
  const orange = fin('sg-orange', { color: '#b55522', rough: 0.5, metal: 0.2 }, 'metal');
  const khaki = fin('sg-khaki', { color: '#7f765f', rough: 0.62, metal: 0.12 }, 'leather');
  // Receiver.
  sideExtrude(group, 'sg-recv', (s) => { s.moveTo(-0.22, 0.04); s.lineTo(-0.12, 0.125); s.lineTo(0.18, 0.115); s.lineTo(0.32, 0.08); s.lineTo(0.34, 0.02); s.lineTo(0.12, -0.025); s.lineTo(-0.2, -0.04); }, 0.075, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  // Twin tubes.
  latheZ(group, 'sg-barrel', [[0, 0.028], [0.02, 0.03], [0.52, 0.025], [0.58, 0.03]], steel, 0, 0.1, -0.28, 20);
  latheZ(group, 'sg-tube', [[0, 0.022], [0.02, 0.024], [0.48, 0.022]], dark, 0, 0.035, -0.28, 18);
  latheZ(group, 'sg-muzzle', [[0, 0.036], [0.04, 0.038], [0.07, 0.03]], dark, 0, 0.1, -0.8, 20);
  box(group, 0.018, 0.03, 0.028, steel, 0, 0.145, -0.79, 0, 0, 0, 0.004);
  box(group, 0.05, 0.05, 0.08, orange, 0, 0.035, -0.42, 0, 0, 0, 0.01);
  // Pump forend (animated).
  sideExtrude(pump, 'sg-pump', (s) => { s.moveTo(0.36, 0.105); s.lineTo(0.64, 0.095); s.lineTo(0.68, 0.045); s.lineTo(0.62, 0.005); s.lineTo(0.36, 0.015); }, 0.115, orange, 0, 0.0, 0, Math.PI / 2, 0, 0, 0.012);
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1] as const) {
      box(pump, 0.012, 0.07, 0.018, dark, side * 0.058, 0.06, -0.42 - i * 0.036, 0, 0, 0, 0.003, false);
    }
  }
  box(pump, 0.12, 0.022, 0.24, dark, 0, 0.105, -0.5, 0, 0, 0, 0.008);
  // Reflex sight mount + glass frame (realistic open reflex).
  rail(group, 0, 0.145, 0.16, -0.16, dark, dark, 0.03);
  const opticG = new THREE.Group();
  opticG.position.set(0, 0.19, -0.02);
  group.add(opticG);
  box(opticG, 0.06, 0.02, 0.11, dark, 0, 0, 0, 0, 0, 0, 0.006);
  for (const side of [-1, 1] as const) box(opticG, 0.012, 0.055, 0.065, dark, side * 0.031, 0.03, 0, 0, 0, 0, 0.004);
  box(opticG, 0.072, 0.012, 0.07, dark, 0, 0.06, 0, 0, 0, 0, 0.004);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.048, 0.046), m.lens);
  glass.position.set(0, 0.03, 0.015);
  glass.renderOrder = 2;
  opticG.add(glass);
  add(opticG, new THREE.RingGeometry(0.004, 0.007, 14), glowMat('#ff6a3d', 1.8), 0, 0.03, 0.018, 0, 0, 0, false);
  // Stock, grip, trigger.
  sideExtrude(group, 'sg-stock', (s) => {
    s.moveTo(-0.2, 0.095); s.lineTo(-0.56, 0.105); s.lineTo(-0.6, 0.02); s.lineTo(-0.52, -0.1); s.lineTo(-0.22, -0.07);
    const hole = new THREE.Path(); hole.moveTo(-0.27, 0.06); hole.lineTo(-0.46, 0.065); hole.lineTo(-0.49, 0.01); hole.lineTo(-0.44, -0.04); hole.lineTo(-0.26, -0.03);
    s.holes.push(hole);
  }, 0.058, khaki, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.085, 0.17, 0.035, m.rubber, 0, 0.015, 0.6, 0.08, 0, 0, 0.012);
  box(group, 0.075, 0.03, 0.18, dark, 0, 0.105, 0.42, 0.04, 0, 0, 0.01);
  sideExtrude(group, 'sg-grip', (s) => { s.moveTo(0.02, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.06, khaki, 0, -0.015, 0.06, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.022, 0.15, dark, 0, -0.06, 0.06, 0, 0, 0, 0.006);
  add(group, tubeGeometry('sg-trigger', [[0, -0.015, 0.04], [0, -0.052, 0.05], [0, -0.065, 0.07]], 0.008, 10, 5), orange);
  // Shell saddle (4 shells on left side).
  for (let i = 0; i < 4; i++) {
    cylZ(shells, 0.016, 0.016, 0.068, 12, fin('sg-shell2', { color: '#a13228', rough: 0.5, metal: 0.1 }, 'leather'), -0.058, 0.08, -0.06 - i * 0.042);
    cylZ(shells, 0.017, 0.017, 0.012, 12, m.copper, -0.058, 0.08, -0.022 - i * 0.042);
  }
  box(group, 0.018, 0.07, 0.2, dark, -0.05, 0.07, -0.12, 0, 0, 0, 0.006);
  for (const side of [-1, 1] as const) {
    screw(group, steel, side * 0.04, 0.04, 0.15, 'x', 0.011);
    screw(group, steel, side * 0.04, 0.04, 0.05, 'x', 0.011);
  }
  decal(group, m.decalWarning, 0.14, 0.036, 0.04, 0.035, 0.12);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.1, -0.885), reloadParts: { pump, shells, loadingShell } };
}

export function createRealisticSniper(): { group: THREE.Group; muzzlePoint: THREE.Object3D; reloadParts: { magazine: THREE.Group; bolt: THREE.Group; scopeLens: THREE.Object3D } } {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'RealisticSniper';
  const magazine = new THREE.Group();
  magazine.name = 'sniperMagazine';
  group.add(magazine);
  const bolt = new THREE.Group();
  bolt.name = 'sniperBolt';
  group.add(bolt);
  const dark = fin('sniper-dark', { color: '#282e34', rough: 0.4, metal: 0.62 }, 'dark');
  const steel = fin('sniper-steel', { color: '#93a0a8', rough: 0.32, metal: 0.76 }, 'steel');
  const khaki = fin('sniper-khaki', { color: '#7e735b', rough: 0.55, metal: 0.2 }, 'metal');
  const cyan = glowMat('#49d7ff', 1.9);
  // Receiver.
  sideExtrude(group, 'sn-recv', (s) => { s.moveTo(-0.24, 0.04); s.lineTo(-0.16, 0.12); s.lineTo(0.16, 0.115); s.lineTo(0.34, 0.085); s.lineTo(0.4, 0.03); s.lineTo(0.3, -0.03); s.lineTo(-0.2, -0.045); }, 0.08, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.014);
  // Long heavy barrel + fluting + big muzzle brake.
  latheZ(group, 'sn-barrel', [[0, 0.025], [0.04, 0.032], [0.62, 0.026], [0.68, 0.036], [0.84, 0.036], [0.86, 0.028]], steel, 0, 0.085, -0.32, 22);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1] as const) box(group, 0.014, 0.028, 0.12, dark, side * 0.03, 0.085, -0.48 - i * 0.11, 0, 0, 0, 0.004);
  }
  latheZ(group, 'sn-brake', [[0, 0.05], [0.05, 0.052], [0.09, 0.04]], dark, 0, 0.085, -1.0, 20);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1] as const) box(group, 0.01, 0.022, 0.025, m.rubber, side * 0.045, 0.085, -1.02 - i * 0.03, 0, 0, 0, 0.004, false);
  }
  // Stock with cheek rest and skeleton cutout.
  sideExtrude(group, 'sn-stock', (s) => {
    s.moveTo(-0.22, 0.085); s.lineTo(-0.64, 0.095); s.lineTo(-0.7, 0.02); s.lineTo(-0.62, -0.11); s.lineTo(-0.24, -0.07);
    const hole = new THREE.Path(); hole.moveTo(-0.29, 0.05); hole.lineTo(-0.52, 0.06); hole.lineTo(-0.55, 0.01); hole.lineTo(-0.5, -0.045); hole.lineTo(-0.3, -0.03);
    s.holes.push(hole);
  }, 0.06, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.09, 0.19, 0.04, m.rubber, 0, 0.01, 0.7, 0.08, 0, 0, 0.012);
  box(group, 0.085, 0.04, 0.24, khaki, 0, 0.115, 0.5, 0.04, 0, 0, 0.012);
  // Big scope with lens and sunshade.
  rail(group, 0, 0.14, 0.2, -0.26, dark, dark, 0.034);
  latheZ(group, 'sn-scope', [[-0.14, 0.032], [0.06, 0.038], [0.3, 0.038], [0.36, 0.056], [0.42, 0.056], [0.44, 0.04]], dark, 0, 0.22, 0.14, 24);
  cylZ(group, 0.056, 0.056, 0.03, 22, steel, 0, 0.22, -0.3);
  cylY(group, 0.022, 0.022, 0.06, 14, khaki, 0, 0.29, 0.04);
  cylX(group, 0.02, 0.02, 0.06, 14, khaki, 0.05, 0.22, 0.04);
  for (const z of [-0.08, 0.1]) box(group, 0.075, 0.07, 0.03, dark, 0, 0.155, z, 0, 0, 0, 0.008);
  const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.041, 20), m.lens);
  scopeLens.position.set(0, 0.22, -0.303);
  scopeLens.rotation.y = Math.PI;
  group.add(scopeLens);
  // Bolt handle on right.
  box(bolt, 0.075, 0.024, 0.026, steel, 0.09, 0.125, 0.08, 0, 0, 0, 0.006);
  cylX(bolt, 0.03, 0.03, 0.04, 14, dark, 0.155, 0.125, 0.08);
  box(bolt, 0.03, 0.055, 0.04, dark, 0.07, 0.11, 0.08, 0, 0, 0, 0.006);
  // Box magazine (animated) with band and base.
  sideExtrude(magazine, 'sn-mag', (s) => { s.moveTo(-0.075, 0.08); s.lineTo(0.04, 0.08); s.lineTo(0.04, -0.06); s.lineTo(0.02, -0.22); s.lineTo(-0.07, -0.22); s.lineTo(-0.085, -0.06); }, 0.055, dark, 0, -0.065, -0.02, Math.PI / 2, 0, 0, 0.01);
  box(magazine, 0.06, 0.02, 0.16, m.rubber, 0, -0.3, -0.01, 0, 0, 0, 0.006);
  box(magazine, 0.06, 0.035, 0.09, fin('sn-band', { color: '#b4a37e', rough: 0.9, metal: 0 }, 'leather'), 0, -0.17, -0.02, 0, 0, 0, 0.008);
  // Grip, trigger guard, accents.
  sideExtrude(group, 'sn-grip', (s) => { s.moveTo(0.02, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.06, dark, 0, -0.02, 0.1, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.022, 0.15, dark, 0, -0.065, 0.1, 0, 0, 0, 0.006);
  add(group, tubeGeometry('sn-trigger', [[0, -0.015, 0.08], [0, -0.052, 0.09], [0, -0.065, 0.11]], 0.008, 10, 5), steel);
  box(group, 0.01, 0.03, 0.18, cyan, 0.043, 0.055, -0.1, 0, 0, 0, 0.004, false);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) screw(group, steel, side * 0.042, 0.04, 0.16 - i * 0.09, 'x', 0.012);
  }
  decal(group, m.decalUnitMark, 0.16, 0.04, 0.043, 0.04, 0.05);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.085, -1.04), reloadParts: { magazine, bolt, scopeLens } };
}

export function createRealisticHmg(): { group: THREE.Group; muzzlePoint: THREE.Object3D; reloadParts: { ammoBox: THREE.Group; chargingHandle: THREE.Group } } {
  const m = gunA();
  const group = new THREE.Group();
  group.name = 'RealisticHmg';
  const ammoBox = new THREE.Group();
  ammoBox.name = 'hmgAmmoBox';
  group.add(ammoBox);
  const chargingHandle = new THREE.Group();
  chargingHandle.name = 'hmgChargingHandle';
  group.add(chargingHandle);
  const dark = fin('hmg-dark', { color: '#282e32', rough: 0.42, metal: 0.62 }, 'dark');
  const steel = fin('hmg-steel', { color: '#96a1a8', rough: 0.34, metal: 0.75 }, 'steel');
  const khaki = fin('hmg-khaki', { color: '#807556', rough: 0.64, metal: 0.1 }, 'leather');
  const cyan = glowMat('#46dcff', 1.9);
  // Receiver + heavy barrel shroud with vents.
  sideExtrude(group, 'hmg-recv', (s) => { s.moveTo(-0.26, 0.03); s.lineTo(-0.16, 0.135); s.lineTo(0.18, 0.13); s.lineTo(0.36, 0.09); s.lineTo(0.4, 0.01); s.lineTo(0.2, -0.06); s.lineTo(-0.2, -0.055); }, 0.085, dark, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.014);
  sideExtrude(group, 'hmg-shroud', (s) => { s.moveTo(0.22, 0.13); s.lineTo(0.68, 0.105); s.lineTo(0.74, 0.04); s.lineTo(0.66, 0.0); s.lineTo(0.22, 0.005); }, 0.08, steel, 0, 0.015, 0, Math.PI / 2, 0, 0, 0.012);
  for (let i = 0; i < 7; i++) {
    for (const side of [-1, 1] as const) {
      box(group, 0.008, 0.032, 0.045, dark, side * 0.043, 0.075, -0.28 - i * 0.055, 0, 0, 0, 0.003, false);
    }
  }
  latheZ(group, 'hmg-barrel', [[0, 0.034], [0.03, 0.04], [0.58, 0.032], [0.66, 0.036]], dark, 0, 0.075, -0.4, 22);
  latheZ(group, 'hmg-brake', [[0, 0.05], [0.04, 0.055], [0.085, 0.07], [0.1, 0.052]], dark, 0, 0.075, -0.92, 22);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1] as const) box(group, 0.012, 0.022, 0.025, m.rubber, side * 0.062, 0.075, -0.96 - i * 0.026, 0, 0, 0, 0.004, false);
  }
  // Stock, grip, trigger.
  sideExtrude(group, 'hmg-stock', (s) => {
    s.moveTo(-0.24, 0.1); s.lineTo(-0.6, 0.11); s.lineTo(-0.66, 0.02); s.lineTo(-0.58, -0.11); s.lineTo(-0.26, -0.07);
    const hole = new THREE.Path(); hole.moveTo(-0.32, 0.06); hole.lineTo(-0.5, 0.065); hole.lineTo(-0.53, 0.015); hole.lineTo(-0.48, -0.045); hole.lineTo(-0.32, -0.03);
    s.holes.push(hole);
  }, 0.062, khaki, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.09, 0.18, 0.04, m.rubber, 0, 0.01, 0.68, 0.08, 0, 0, 0.012);
  sideExtrude(group, 'hmg-grip', (s) => { s.moveTo(0.03, 0.03); s.lineTo(0.1, 0.03); s.lineTo(0.14, -0.06); s.lineTo(0.17, -0.17); s.lineTo(0.09, -0.18); s.lineTo(0.06, -0.07); }, 0.062, khaki, 0, -0.02, 0.08, Math.PI / 2, 0, 0, 0.012);
  box(group, 0.032, 0.022, 0.15, dark, 0, -0.065, 0.09, 0, 0, 0, 0.006);
  add(group, tubeGeometry('hmg-trigger', [[0, -0.015, 0.07], [0, -0.052, 0.08], [0, -0.065, 0.1]], 0.008, 10, 5), steel);
  // Top carry handle / heat shield / optic support rail (viewmodel optic at y .335, z -.08).
  box(group, 0.07, 0.04, 0.38, dark, 0, 0.175, -0.1, 0, 0, 0, 0.01);
  sideExtrude(group, 'hmg-handle', (s) => { s.moveTo(0, 0); s.lineTo(0.02, 0.08); s.lineTo(0.12, 0.085); s.lineTo(0.14, 0.0); }, 0.04, steel, 0, 0.195, 0.02, Math.PI / 2, 0, 0, 0.008);
  rail(group, 0, 0.2, 0.12, -0.28, dark, dark, 0.034);
  // Ammo box (reload group) with belt feed and bandage.
  sideExtrude(ammoBox, 'hmg-box', (s) => { s.moveTo(-0.12, 0.1); s.lineTo(0.12, 0.1); s.lineTo(0.13, -0.12); s.lineTo(0.06, -0.17); s.lineTo(-0.08, -0.17); s.lineTo(-0.13, -0.08); }, 0.2, khaki, 0, -0.14, -0.02, Math.PI / 2, 0, 0, 0.014);
  box(ammoBox, 0.205, 0.05, 0.27, dark, 0, -0.14, -0.02, 0, 0, 0, 0.01);
  box(ammoBox, 0.21, 0.035, 0.28, dark, 0, -0.315, -0.02, 0, 0, 0, 0.01);
  for (const side of [-1, 1] as const) box(ammoBox, 0.018, 0.14, 0.06, dark, side * 0.115, -0.23, -0.02, 0, 0, 0, 0.005);
  box(ammoBox, 0.07, 0.04, 0.14, steel, 0, -0.13, -0.02, 0, 0, 0, 0.008);
  box(ammoBox, 0.09, 0.04, 0.03, fin('hmg-belt', { color: '#b9a275', rough: 0.72, metal: 0.15 }, 'leather'), 0.0, -0.24, -0.155, 0, 0, 0, 0.006);
  for (let i = 0; i < 5; i++) {
    cylZ(group, 0.014, 0.014, 0.05, 10, m.copper, -0.05 + i * 0.025, 0.01, -0.02 - i * 0.02, false);
  }
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) screw(group, steel, side * 0.045, 0.05, 0.16 - i * 0.09, 'x', 0.012);
  }
  // Charging handle on right.
  box(chargingHandle, 0.03, 0.036, 0.1, steel, 0.06, 0.13, 0.12, 0, 0, 0, 0.008);
  cylX(chargingHandle, 0.014, 0.014, 0.06, 12, dark, 0.1, 0.13, 0.08);
  box(chargingHandle, 0.036, 0.045, 0.035, dark, 0.135, 0.13, 0.065, 0, 0, 0, 0.007);
  box(chargingHandle, 0.018, 0.018, 0.024, cyan, 0.132, 0.13, 0.088, 0, 0, 0, 0.004, false);
  box(group, 0.01, 0.035, 0.24, cyan, 0.046, 0.05, -0.18, 0, 0, 0, 0.004, false);
  decal(group, m.decalUnitMark, 0.18, 0.045, 0.046, 0.035, 0.05);
  return { group, muzzlePoint: muzzleAt(group, 0, 0.075, -1.055), reloadParts: { ammoBox, chargingHandle } };
}

export function createRealisticDestinyGun(id: WeaponId): DestinyGunModel | null {
  if (id === 'surosRegime') return createRealisticSuros();
  if (id === 'theLastWord') return buildTheLastWord();
  if (id === 'hawkmoon') return buildHawkmoon();
  if (id === 'necrochasm') return buildAuto('necrochasm');
  if (id === 'zhaloSupercell') return buildAuto('zhalo');
  if (id === 'iceBreaker') return buildDestinySniper('iceBreaker');
  if (id === 'blackSpindle') return buildDestinySniper('blackSpindle');
  if (id === 'fourthHorseman') return buildDestinyShotgun('fourthHorseman');
  if (id === 'universalRemote') return buildDestinyShotgun('universalRemote');
  if (id === 'thunderlord') return buildThunderlord();
  return null;
}
