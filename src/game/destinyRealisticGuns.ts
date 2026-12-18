import * as THREE from 'three';
import {
  chamferBox,
  getRealisticMaterials,
  radialSegments,
  tubeGeometry,
} from './realisticKit';

interface RealisticGunResult {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: {
    magazine?: THREE.Group;
    slide?: THREE.Group;
    bolt?: THREE.Group;
    loadingShell?: THREE.Group;
  };
}

type Opts = {
  rx?: number;
  ry?: number;
  rz?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
};

const cylCache = new Map<string, THREE.CylinderGeometry>();
function cylinder(rTop: number, rBottom: number, length: number, seg = 20): THREE.CylinderGeometry {
  const key = `${rTop}:${rBottom}:${length}:${seg}`;
  let geo = cylCache.get(key);
  if (!geo) {
    geo = new THREE.CylinderGeometry(rTop, rBottom, length, radialSegments(seg), 1, false);
    geo.userData.shared = true;
    cylCache.set(key, geo);
  }
  return geo;
}
const cylZCache = new Map<string, THREE.BufferGeometry>();
function cylZ(rTop: number, rBottom: number, length: number, seg = 20): THREE.BufferGeometry {
  const key = `${rTop}:${rBottom}:${length}:${seg}`;
  let geo = cylZCache.get(key);
  if (!geo) {
    geo = cylinder(rTop, rBottom, length, seg).clone();
    geo.rotateX(Math.PI / 2);
    geo.userData.shared = true;
    cylZCache.set(key, geo);
  }
  return geo;
}
const cylXCache = new Map<string, THREE.BufferGeometry>();
function cylX(rTop: number, rBottom: number, length: number, seg = 12): THREE.BufferGeometry {
  const key = `${rTop}:${rBottom}:${length}:${seg}`;
  let geo = cylXCache.get(key);
  if (!geo) {
    geo = cylinder(rTop, rBottom, length, seg).clone();
    geo.rotateZ(Math.PI / 2);
    geo.userData.shared = true;
    cylXCache.set(key, geo);
  }
  return geo;
}

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  o: Opts = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  mesh.castShadow = o.castShadow ?? true;
  mesh.receiveShadow = o.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function decalPlane(
  parent: THREE.Object3D,
  mat: THREE.Material,
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
  ry: number,
): void {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.renderOrder = 3;
  mesh.castShadow = false;
  parent.add(mesh);
}

export function createRealisticSuros(): RealisticGunResult {
  const m = getRealisticMaterials();
  const group = new THREE.Group();
  group.name = 'SurosRegimeRealistic';

  const magazine = new THREE.Group();
  magazine.name = 'autoRifleMagazine';
  magazine.position.set(0, 0.072, -0.012);
  group.add(magazine);

  const bolt = new THREE.Group();
  bolt.name = 'autoRifleBolt';
  group.add(bolt);

  // ---- Upper receiver: white ceramic shell with layered red accents ----
  add(group, chamferBox(0.116, 0.086, 0.36, 0.012), m.ceramicWhite, 0, 0.118, -0.015);
  add(group, chamferBox(0.104, 0.034, 0.31, 0.009), m.ceramicWhite, 0, 0.17, -0.03);
  add(group, chamferBox(0.106, 0.024, 0.22, 0.007), m.surosRed, 0, 0.131, 0.02, { rx: 0 });
  // Side armor cheeks / red racing panel.
  for (const side of [-1, 1] as const) {
    add(group, chamferBox(0.012, 0.06, 0.22, 0.006), m.ceramicWhite, side * 0.064, 0.12, -0.015);
    add(group, chamferBox(0.008, 0.034, 0.13, 0.004), m.surosRed, side * 0.0715, 0.132, 0.04);
    add(group, chamferBox(0.007, 0.016, 0.1, 0.003), m.gunMetalDark, side * 0.071, 0.096, -0.055);
    // Panel seams.
    add(group, chamferBox(0.004, 0.045, 0.006, 0.002), m.gunMetalDark, side * 0.071, 0.12, -0.075);
    add(group, chamferBox(0.004, 0.045, 0.005, 0.002), m.gunMetalDark, side * 0.071, 0.12, 0.1);
    // Hex bolts along receiver.
    for (const z of [-0.15, -0.075, 0.1, 0.155]) {
      add(group, cylX(0.008, 0.008, 0.008, 6), m.gunMetal, side * 0.068, 0.085, z);
      add(group, cylX(0.007, 0.007, 0.007, 6), m.gunMetal, side * 0.068, 0.15, z + 0.025);
    }
  }
  // Ejection port & bolt carrier on the right side.
  add(group, chamferBox(0.008, 0.032, 0.095, 0.004), m.gunMetalDark, 0.066, 0.128, -0.055);
  add(group, chamferBox(0.006, 0.022, 0.075, 0.003), m.gunMetal, 0.071, 0.128, -0.055);
  add(group, chamferBox(0.008, 0.016, 0.05, 0.003), m.surosRed, 0.066, 0.084, -0.07);
  // Rear upper flat and hinge.
  add(group, chamferBox(0.085, 0.036, 0.07, 0.007), m.gunMetalDark, 0, 0.115, 0.19);

  // ---- Lower receiver, magwell, trigger group ----
  add(group, chamferBox(0.102, 0.072, 0.28, 0.01), m.gunMetalDark, 0, 0.055, 0.035);
  add(group, chamferBox(0.115, 0.09, 0.13, 0.01), m.gunMetal, 0, 0.022, -0.012);
  add(group, chamferBox(0.106, 0.026, 0.16, 0.006), m.gunMetalDark, 0, 0.004, 0.045, { rx: 0.08 });
  // Magwell lip + mag release paddle.
  add(group, chamferBox(0.118, 0.018, 0.135, 0.005), m.gunMetalDark, 0, -0.022, -0.012);
  add(group, chamferBox(0.016, 0.036, 0.028, 0.004), m.gunMetal, 0.064, 0.008, -0.045, { rx: 0.06 });
  // Selector lever.
  add(group, cylX(0.011, 0.011, 0.008, 8), m.gunMetal, 0.064, 0.055, 0.105);
  add(group, chamferBox(0.014, 0.012, 0.05, 0.003), m.surosRed, 0.072, 0.059, 0.085, { rx: 0.2 });

  // Open trigger guard.
  add(group, chamferBox(0.022, 0.018, 0.145, 0.005), m.gunMetalDark, 0, -0.062, 0.045);
  add(group, chamferBox(0.022, 0.075, 0.018, 0.004), m.gunMetalDark, 0, -0.026, -0.025);
  add(group, chamferBox(0.014, 0.05, 0.018, 0.003), m.gunMetal, 0, -0.026, 0.033, { rx: -0.28 });
  // Grip: textured polymer with palm swell, front strap and base cap.
  add(group, chamferBox(0.074, 0.155, 0.09, 0.012), m.polymerBlack, 0, -0.09, 0.15, { rx: -0.27 });
  add(group, chamferBox(0.08, 0.06, 0.092, 0.008), m.polymerBlack, 0, -0.06, 0.14, { rx: -0.27 });
  for (let i = 0; i < 4; i++) {
    add(group, chamferBox(0.006, 0.022, 0.058, 0.002), m.rubber, 0.038, -0.105 - i * 0.022, 0.155 + i * 0.006, { rx: -0.27 });
    add(group, chamferBox(0.006, 0.022, 0.058, 0.002), m.rubber, -0.038, -0.105 - i * 0.022, 0.155 + i * 0.006, { rx: -0.27 });
  }
  add(group, chamferBox(0.08, 0.016, 0.096, 0.005), m.gunMetal, 0, -0.177, 0.176, { rx: -0.27 });

  // ---- Stock: skeletonized SUROS stock with rubber buttpad ----
  add(group, chamferBox(0.062, 0.09, 0.055, 0.008), m.gunMetalDark, 0, 0.105, 0.22);
  // Top cheek strut and lower strut.
  add(group, chamferBox(0.075, 0.04, 0.31, 0.01), m.ceramicWhite, 0, 0.14, 0.34, { rx: 0.05 });
  add(group, chamferBox(0.06, 0.032, 0.3, 0.008), m.gunMetalDark, 0, 0.03, 0.34, { rx: 0.13 });
  add(group, chamferBox(0.064, 0.024, 0.24, 0.006), m.surosRed, 0, 0.086, 0.34, { rx: 0.085 });
  // Diagonal brace.
  add(group, chamferBox(0.036, 0.022, 0.22, 0.006), m.ceramicWhite, 0, 0.086, 0.3, { rx: 0.42 });
  // Buttstock and rubber pad.
  add(group, chamferBox(0.086, 0.175, 0.055, 0.012), m.ceramicWhite, 0, 0.082, 0.485, { rx: 0.07 });
  add(group, chamferBox(0.092, 0.185, 0.026, 0.008), m.rubber, 0, 0.082, 0.52, { rx: 0.07 });
  add(group, chamferBox(0.078, 0.028, 0.17, 0.006), m.rubber, 0, 0.18, 0.34, { rx: 0.04 });
  add(group, chamferBox(0.045, 0.024, 0.02, 0.003), m.gunMetal, 0, 0.12, 0.515);
  // QD sling point + stock latch.
  add(group, cylX(0.014, 0.014, 0.008, 10), m.gunMetal, 0.048, 0.075, 0.46);
  add(group, chamferBox(0.02, 0.035, 0.045, 0.004), m.gunMetal, 0.04, 0.15, 0.235, { rx: 0.12 });

  // ---- Handguard, vents and barrel assembly ----
  add(group, chamferBox(0.07, 0.05, 0.32, 0.008), m.gunMetalDark, 0, 0.052, -0.29);
  add(group, chamferBox(0.085, 0.022, 0.3, 0.005), m.gunMetalDark, 0, 0.158, -0.29);
  for (const side of [-1, 1] as const) {
    add(group, chamferBox(0.018, 0.095, 0.29, 0.008), m.ceramicWhite, side * 0.06, 0.112, -0.285);
    add(group, chamferBox(0.006, 0.032, 0.14, 0.004), m.surosRed, side * 0.071, 0.128, -0.26);
    // Cooling vent slots.
    for (let i = 0; i < 4; i++) {
      add(group, chamferBox(0.005, 0.018, 0.036, 0.002), m.gunMetalDark, side * 0.0715, 0.096, -0.19 - i * 0.06);
    }
    // Side accessory rail teeth.
    for (let i = 0; i < 4; i++) {
      add(group, chamferBox(0.01, 0.012, 0.02, 0.002), m.gunMetal, side * 0.075, 0.112, -0.36 - i * 0.035);
    }
  }
  // Bottom rail + angled hand stop.
  add(group, chamferBox(0.045, 0.018, 0.27, 0.004), m.gunMetalDark, 0, 0.011, -0.29);
  for (let i = 0; i < 8; i++) {
    add(group, chamferBox(0.036, 0.01, 0.015, 0.002), m.gunMetal, 0, -0.001, -0.39 + i * 0.032);
  }
  add(group, chamferBox(0.05, 0.075, 0.065, 0.012), m.polymerBlack, 0, -0.035, -0.31, { rx: 0.32 });
  // Gas block, barrel, muzzle brake.
  add(group, chamferBox(0.078, 0.085, 0.085, 0.008), m.gunMetalDark, 0, 0.075, -0.3);
  add(group, cylZ(0.021, 0.023, 0.36, 22), m.gunMetal, 0, 0.074, -0.45);
  add(group, cylZ(0.011, 0.011, 0.2, 14), m.gunMetal, 0, 0.111, -0.4);
  // Barrel flutes.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    add(group, cylZ(0.004, 0.004, 0.19, 8), m.gunMetalDark, Math.cos(a) * 0.022, 0.074 + Math.sin(a) * 0.022, -0.455);
  }
  // Muzzle brake with three ported chambers.
  add(group, cylZ(0.034, 0.034, 0.03, 18), m.gunMetalDark, 0, 0.074, -0.62);
  add(group, cylZ(0.029, 0.029, 0.03, 18), m.gunMetal, 0, 0.074, -0.585);
  add(group, cylZ(0.036, 0.036, 0.012, 18), m.surosRed, 0, 0.074, -0.64);
  for (const side of [-1, 1] as const) {
    add(group, chamferBox(0.012, 0.016, 0.026, 0.003), m.gunMetalDark, side * 0.03, 0.074, -0.604);
  }
  add(group, cylZ(0.017, 0.017, 0.012, 16), m.rubber, 0, 0.074, -0.648, { castShadow: false });

  // ---- Top rail, iron sights and compact reflex optic ----
  for (let i = 0; i < 13; i++) {
    add(group, chamferBox(0.052, 0.012, 0.016, 0.003), m.gunMetalDark, 0, 0.193, -0.3 + i * 0.031);
  }
  // Rear and front folding BUIS.
  add(group, chamferBox(0.055, 0.025, 0.045, 0.006), m.gunMetalDark, 0, 0.208, 0.11);
  add(group, chamferBox(0.02, 0.036, 0.02, 0.003), m.gunMetalDark, 0, 0.235, 0.12);
  add(group, chamferBox(0.04, 0.025, 0.03, 0.005), m.gunMetalDark, 0, 0.207, -0.4);
  add(group, chamferBox(0.016, 0.05, 0.016, 0.003), m.gunMetalDark, 0, 0.24, -0.405);
  // Reflex optic housing.
  add(group, chamferBox(0.064, 0.024, 0.13, 0.008), m.gunMetalDark, 0, 0.203, -0.045);
  add(group, chamferBox(0.052, 0.018, 0.085, 0.006), m.gunMetal, 0, 0.224, -0.035);
  for (const side of [-1, 1] as const) {
    add(group, chamferBox(0.012, 0.066, 0.08, 0.006), m.gunMetalDark, side * 0.033, 0.252, -0.03);
    add(group, cylX(0.01, 0.01, 0.018, 10), m.gunMetal, side * 0.038, 0.225, -0.05);
  }
  add(group, chamferBox(0.078, 0.012, 0.08, 0.004), m.gunMetalDark, 0, 0.286, -0.03);
  // Optic window glass + glowing reticle.
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0a1b28',
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.52,
    emissive: new THREE.Color('#3cd6ff'),
    emissiveIntensity: 0.25,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), glassMat);
  glass.position.set(0, 0.252, -0.005);
  glass.castShadow = false;
  glass.renderOrder = 2;
  group.add(glass);
  add(group, new THREE.RingGeometry(0.005, 0.008, 16), m.glowArc, 0, 0.252, -0.002, { castShadow: false });
  add(group, chamferBox(0.008, 0.008, 0.002, 0.001), m.glowArc, 0, 0.252, -0.002, { castShadow: false });

  // ---- Charging handle assembly (animated bolt group) ----
  add(bolt, chamferBox(0.024, 0.03, 0.1, 0.006), m.gunMetalDark, 0.058, 0.138, -0.01);
  add(bolt, cylX(0.012, 0.012, 0.075, 12), m.gunMetal, 0.09, 0.138, -0.045);
  add(bolt, chamferBox(0.028, 0.03, 0.032, 0.007), m.gunMetalDark, 0.122, 0.138, -0.045);
  add(bolt, chamferBox(0.016, 0.02, 0.07, 0.004), m.surosRed, 0.07, 0.12, 0.005);

  // ---- Magazine (animated magazine group; top seated inside magwell) ----
  // Real AR-style magazine proportions: thin along X (thickness), deeper along Z (front-to-back).
  add(magazine, chamferBox(0.046, 0.14, 0.102, 0.006), m.surosRed, 0, -0.085, -0.005, { rx: -0.12 });
  add(magazine, chamferBox(0.044, 0.115, 0.1, 0.006), m.surosRed, 0, -0.188, 0.027, { rx: -0.3 });
  add(magazine, chamferBox(0.053, 0.022, 0.108, 0.005), m.gunMetalDark, 0, -0.252, 0.052, { rx: -0.3 });
  // Mag ribs and inspection window.
  for (let i = 0; i < 3; i++) {
    add(magazine, chamferBox(0.05, 0.012, 0.09, 0.003), m.gunMetalDark, 0, -0.055 - i * 0.045, 0.004 + i * 0.006, { rx: -0.12 - i * 0.05 });
  }
  add(magazine, chamferBox(0.008, 0.1, 0.052, 0.003), m.gunMetalDark, 0.022, -0.115, 0.012, { rx: -0.2 });
  add(magazine, chamferBox(0.004, 0.074, 0.03, 0.002), m.gunMetal, 0.026, -0.12, 0.014, { rx: -0.2 });
  // Small brass cartridge hint in window.
  add(magazine, chamferBox(0.004, 0.014, 0.024, 0.002), m.copper, 0.028, -0.105, 0.014, { rx: -0.2 });
  // Decorative magwell collar / bolts on receiver.
  add(group, chamferBox(0.112, 0.02, 0.02, 0.004), m.gunMetal, 0, -0.005, 0.04);

  // ---- Decals ----
  decalPlane(group, m.decalSuros, 0.135, 0.034, 0.0725, 0.138, 0.05, Math.PI / 2);
  decalPlane(group, m.decalSuros, 0.135, 0.034, -0.0725, 0.138, 0.05, -Math.PI / 2);
  decalPlane(group, m.decalWarning, 0.075, 0.019, 0.08, 0.085, 0.42, Math.PI / 2);
  decalPlane(group, m.decalWarning, 0.075, 0.019, -0.08, 0.085, 0.42, -Math.PI / 2);

  // ---- Sling loop + small cable detail ----
  add(group, new THREE.TorusGeometry(0.016, 0.004, 6, 12), m.gunMetal, 0.07, 0.17, 0.18, { rx: Math.PI / 2 });
  add(
    group,
    tubeGeometry(
      'suros-cable',
      [
        [0.052, 0.08, 0.1],
        [0.075, 0.035, 0.02],
        [0.07, 0.04, -0.08],
        [0.06, 0.1, -0.16],
      ],
      0.0045,
      14,
      5,
    ),
    m.rubber,
    0,
    0,
    0,
    { castShadow: false },
  );

  // Front and rear sling studs.
  add(group, cylX(0.012, 0.012, 0.012, 8), m.gunMetal, 0.062, 0.05, -0.43);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.074, -0.66);
  group.add(muzzlePoint);

  return { group, muzzlePoint, reloadParts: { magazine, bolt } };
}
