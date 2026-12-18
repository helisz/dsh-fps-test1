import * as THREE from 'three';
import { addOutline, canvasTexture, toonMaterial } from './artKit';

/**
 * Cartoon wasteland SMG built from primitives, matching the supplied design sheet.
 * Muzzle points down -Z; origin sits near the receiver / trigger group. Local length
 * is about 1.23 units (bot scale 0.7 -> ~0.86 m; first-person scale 0.45).
 */
export interface SmgReloadParts {
  magazine: THREE.Group;
  chargingHandle: THREE.Group;
}

export interface CartoonSmg {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  reloadParts: SmgReloadParts;
}

export interface CartoonSmgOptions {
  outlineScale?: number;
}

interface SmgTextures {
  hazard: THREE.CanvasTexture;
  pew: THREE.CanvasTexture;
  warning: THREE.CanvasTexture;
  tally: THREE.CanvasTexture;
  energy: THREE.CanvasTexture;
}

interface SmgMaterials {
  metal: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalLight: THREE.MeshStandardMaterial;
  khaki: THREE.MeshStandardMaterial;
  khakiDark: THREE.MeshStandardMaterial;
  khakiLight: THREE.MeshStandardMaterial;
  orange: THREE.MeshStandardMaterial;
  orangeDark: THREE.MeshStandardMaterial;
  bandage: THREE.MeshStandardMaterial;
  bandageDark: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  glowCyan: THREE.MeshBasicMaterial;
}

interface SmgAssets {
  mats: SmgMaterials;
  tex: SmgTextures;
}

const SMG_COLORS = {
  metal: '#3f4852',
  metalDark: '#1a1f25',
  metalLight: '#8b98a6',
  khaki: '#3b424b',
  khakiDark: '#262c33',
  khakiLight: '#596572',
  orange: '#E2FF00',
  orangeDark: '#A8BD00',
  bandage: '#444c55',
  bandageDark: '#2c333a',
  olive: '#343c45',
  rubber: '#111519',
  hazard: '#E2FF00',
} as const;

let assets: SmgAssets | null = null;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function paintHazard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  roundRect(ctx, 3, 5, w - 6, h - 10, 4);
  ctx.clip();
  ctx.fillStyle = '#E2FF00';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#0A0C0F';
  ctx.lineWidth = 16;
  for (let x = -h; x < w + h; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
    ctx.stroke();
  }
  // Chipped edges / wear.
  ctx.strokeStyle = 'rgba(36, 31, 24, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + i * 19, 9 + (i % 3) * 8);
    ctx.lineTo(18 + i * 19, 15 + (i % 3) * 8);
    ctx.stroke();
  }
  ctx.restore();
}

function paintPew(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.065);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 62px "Arial Black", "Trebuchet MS", sans-serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#28251f';
  ctx.lineWidth = 11;
  ctx.fillStyle = '#f6f0dd';
  for (const [text, y] of [['PEW', -33], ['PEW', 33]] as Array<[string, number]>) {
    ctx.strokeText(text, 0, y);
    ctx.fillText(text, 0, y);
  }
  // Slap a crooked underline under the lower word.
  ctx.strokeStyle = 'rgba(246, 240, 221, 0.86)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-46, 64);
  ctx.quadraticCurveTo(0, 72, 50, 63);
  ctx.stroke();
  ctx.restore();
}

function paintWarning(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, 10);
  ctx.lineTo(w - 10, h - 12);
  ctx.lineTo(10, h - 12);
  ctx.closePath();
  ctx.fillStyle = '#E2FF00';
  ctx.fill();
  ctx.strokeStyle = '#0A0C0F';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#0A0C0F';
  ctx.beginPath();
  ctx.arc(cx, h - 34, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 5, 32, 10, 26);
  ctx.restore();
}

function paintTally(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.strokeStyle = '#f2ecd9';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.translate(8, 18);
  for (const gx of [4, 54]) {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + i * 8, 8 + (i % 2) * 3);
      ctx.lineTo(gx + i * 8 - 1, 46 + (i % 2) * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(gx - 7, 38);
    ctx.lineTo(gx + 31, 16);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(242, 236, 217, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(8 + i * 20, 62 + i * 3);
    ctx.lineTo(22 + i * 20, 68 + i * 3);
    ctx.stroke();
  }
  ctx.restore();
}

function paintEnergy(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  roundRect(ctx, 4, 9, w - 8, h - 18, 18);
  ctx.fillStyle = '#1c1a19';
  ctx.fill();
  ctx.strokeStyle = '#0f0e0d';
  ctx.lineWidth = 3;
  ctx.stroke();
  const g = ctx.createLinearGradient(16, 0, w - 16, 0);
  g.addColorStop(0, '#E2FF00');
  g.addColorStop(0.26, '#F2FF73');
  g.addColorStop(0.48, '#FFFFFF');
  g.addColorStop(0.64, '#59F6FF');
  g.addColorStop(1, '#00F0FF');
  roundRect(ctx, 14, 15, w - 28, h - 30, 15);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#393632';
  roundRect(ctx, 8, 14, 12, h - 28, 5);
  ctx.fill();
  roundRect(ctx, w - 20, 14, 12, h - 28, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(28, 21);
  ctx.lineTo(w - 30, 21);
  ctx.stroke();
  ctx.restore();
}

function getAssets(): SmgAssets {
  if (assets) return assets;
  const tex: SmgTextures = {
    hazard: canvasTexture(256, 120, paintHazard),
    pew: canvasTexture(256, 160, paintPew),
    warning: canvasTexture(96, 96, paintWarning),
    tally: canvasTexture(128, 128, paintTally),
    energy: canvasTexture(256, 72, paintEnergy),
  };
  const mats: SmgMaterials = {
    metal: toonMaterial(SMG_COLORS.metal, { roughness: 0.28, metalness: 0.78, envMapIntensity: 1.05 }),
    metalDark: toonMaterial(SMG_COLORS.metalDark, { roughness: 0.3, metalness: 0.78, envMapIntensity: 1.0 }),
    metalLight: toonMaterial(SMG_COLORS.metalLight, { roughness: 0.26, metalness: 0.78, envMapIntensity: 1.1 }),
    khaki: toonMaterial(SMG_COLORS.khaki, { roughness: 0.82, metalness: 0.05 }),
    khakiDark: toonMaterial(SMG_COLORS.khakiDark, { roughness: 0.84, metalness: 0.05 }),
    khakiLight: toonMaterial(SMG_COLORS.khakiLight, { roughness: 0.8, metalness: 0.05 }),
    orange: toonMaterial(SMG_COLORS.orange, { roughness: 0.55, metalness: 0.12, vibrant: true }),
    orangeDark: toonMaterial(SMG_COLORS.orangeDark, { roughness: 0.6, metalness: 0.12, vibrant: true }),
    bandage: toonMaterial(SMG_COLORS.bandage, { roughness: 0.86, metalness: 0.02 }),
    bandageDark: toonMaterial(SMG_COLORS.bandageDark, { roughness: 0.88, metalness: 0.02 }),
    olive: toonMaterial(SMG_COLORS.olive, { roughness: 0.84, metalness: 0.05 }),
    rubber: toonMaterial(SMG_COLORS.rubber, { roughness: 0.88, metalness: 0.03 }),
    hazard: toonMaterial(SMG_COLORS.hazard, { roughness: 0.55, metalness: 0.12, vibrant: true }),
    glowCyan: new THREE.MeshBasicMaterial({ color: new THREE.Color('#00F0FF').multiplyScalar(1.35), toneMapped: false }),
  };
  assets = { mats, tex };
  return assets;
}

const decalMats = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();

function decalMaterial(tex: THREE.Texture): THREE.MeshBasicMaterial {
  let mat = decalMats.get(tex);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    decalMats.set(tex, mat);
  }
  return mat;
}

export function createCartoonSMG(options: CartoonSmgOptions = {}): CartoonSmg {
  const { mats, tex } = getAssets();
  const outlineScale = options.outlineScale ?? 1.045;
  const group = new THREE.Group();
  group.name = 'CartoonSMG';
  const PI = Math.PI;

  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cylZ = (r: number, len: number, seg = 12, rTop = r) => {
    const g = new THREE.CylinderGeometry(rTop, r, len, seg);
    g.rotateX(PI / 2);
    return g;
  };
  const cylX = (r: number, len: number, seg = 10) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.rotateZ(PI / 2);
    return g;
  };

  type PartOpts = { rx?: number; ry?: number; rz?: number; outline?: number | boolean; noShadow?: boolean };
  const attach = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: PartOpts = {},
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    if (!opts.noShadow) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    if (opts.outline !== false) {
      const scale = typeof opts.outline === 'number' ? opts.outline : outlineScale;
      addOutline(mesh, scale);
    }
    parent.add(mesh);
    return mesh;
  };
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, opts: PartOpts = {}) =>
    attach(group, geo, mat, x, y, z, opts);
  const decal = (
    parent: THREE.Object3D,
    map: THREE.Texture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    renderOrder = 4,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), decalMaterial(map));
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    return mesh;
  };
  const sideDecal = (
    parent: THREE.Object3D,
    map: THREE.Texture,
    w: number,
    h: number,
    y: number,
    z: number,
    halfWidth: number,
    side: -1 | 1,
    renderOrder = 4,
  ) => decal(parent, map, w, h, side * halfWidth, y, z, side < 0 ? -PI / 2 : PI / 2, renderOrder);

  // -------------------------------------------------------------------------
  // Muzzle brake, barrel and front sight ring
  // -------------------------------------------------------------------------
  // Barrel runs from inside the handguard to the brake.
  add(cylZ(0.025, 0.19, 12), mats.metalDark, 0, 0.095, -0.59, { outline: 1.055 });
  add(cylZ(0.018, 0.035, 10), mats.rubber, 0, 0.095, -0.69, { outline: false });
  // Chunky muzzle brake with flanged rings and cut slots.
  add(cylZ(0.039, 0.095, 12), mats.metal, 0, 0.095, -0.735, { outline: 1.06 });
  add(cylZ(0.046, 0.016, 12), mats.metalDark, 0, 0.095, -0.695, { outline: 1.05 });
  add(cylZ(0.047, 0.018, 12), mats.metalLight, 0, 0.095, -0.75, { outline: 1.05 });
  add(cylZ(0.044, 0.014, 12), mats.metalDark, 0, 0.095, -0.79, { outline: 1.05 });
  add(cylZ(0.027, 0.008, 12), mats.rubber, 0, 0.095, -0.797, { outline: false });
  for (const z of [-0.715, -0.735, -0.755, -0.775]) {
    add(box(0.074, 0.012, 0.012), mats.rubber, 0, 0.129, z, { outline: false, noShadow: true });
    add(box(0.074, 0.012, 0.012), mats.rubber, 0, 0.061, z, { outline: false, noShadow: true });
  }
  // Front sight ring above the barrel, plus its post and base.
  add(box(0.032, 0.028, 0.04), mats.metalDark, 0, 0.165, -0.63, { outline: false });
  const sightRing = add(new THREE.TorusGeometry(0.037, 0.008, 6, 16), mats.metalDark, 0, 0.205, -0.63, {
    outline: 1.05,
  });
  sightRing.rotation.y = PI / 2;
  add(box(0.008, 0.062, 0.011), mats.metalLight, 0, 0.2, -0.63, { outline: false });

  // -------------------------------------------------------------------------
  // Orange handguard: layered shell, vent block, cooling slots, hazard decals
  // -------------------------------------------------------------------------
  add(box(0.155, 0.115, 0.33), mats.orange, 0, 0.105, -0.37, { outline: 1.06 });
  add(box(0.166, 0.032, 0.3), mats.orangeDark, 0, 0.158, -0.365, { outline: 1.06 });
  add(box(0.17, 0.042, 0.29), mats.orangeDark, 0, 0.034, -0.365, { outline: 1.06 });
  add(box(0.12, 0.032, 0.3), mats.metalDark, 0, 0.176, -0.37, { outline: false });
  // Ribbed dark vent block at the front.
  add(box(0.18, 0.088, 0.105), mats.metalDark, 0, 0.09, -0.49, { outline: 1.06 });
  for (let i = 0; i < 4; i++) {
    add(box(0.187, 0.052, 0.012), mats.metal, 0, 0.09, -0.528 + i * 0.025, { outline: false, noShadow: true });
  }
  add(box(0.19, 0.018, 0.09), mats.orange, 0, 0.14, -0.485, { outline: false });
  // Side cooling slots in the orange shell.
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) {
      add(box(0.012, 0.04, 0.03), mats.rubber, side * 0.083, 0.082, -0.335 - i * 0.035, {
        outline: false,
        noShadow: true,
      });
    }
    sideDecal(group, tex.hazard, 0.135, 0.066, 0.118, -0.27, 0.081, side);
  }
  // Small top rail on the handguard rear.
  add(box(0.062, 0.02, 0.12), mats.metalDark, 0, 0.196, -0.25, { outline: false });

  // -------------------------------------------------------------------------
  // Angled foregrip with bandage wrap and a chunky mount
  // -------------------------------------------------------------------------
  const foregrip = new THREE.Group();
  foregrip.position.set(0, -0.105, -0.38);
  foregrip.rotation.x = -0.6;
  group.add(foregrip);
  attach(foregrip, box(0.085, 0.21, 0.08), mats.olive, 0, 0, 0, { outline: 1.06 });
  attach(foregrip, box(0.092, 0.045, 0.087), mats.bandage, 0, -0.012, 0, { outline: 1.05 });
  attach(foregrip, box(0.094, 0.018, 0.089), mats.bandageDark, 0, -0.04, 0, { outline: false });
  attach(foregrip, box(0.09, 0.048, 0.085), mats.rubber, 0, -0.086, 0, { outline: 1.05 });
  attach(foregrip, box(0.068, 0.075, 0.13), mats.metalDark, 0, 0.088, 0.025, { outline: 1.05 });
  attach(foregrip, box(0.03, 0.03, 0.13), mats.metal, 0, 0.088, -0.065, { outline: false });

  // -------------------------------------------------------------------------
  // Upper / lower receiver, trigger group, energy cell, markings
  // -------------------------------------------------------------------------
  add(box(0.145, 0.125, 0.33), mats.metal, 0, 0.115, -0.03, { outline: 1.06 });
  add(box(0.15, 0.034, 0.22), mats.metalDark, 0, 0.178, -0.035, { outline: 1.05 });
  add(box(0.135, 0.095, 0.32), mats.khaki, 0, 0.035, -0.03, { outline: 1.06 });
  add(box(0.145, 0.045, 0.27), mats.khakiDark, 0, 0.0, -0.035, { outline: 1.05 });
  for (const side of [-1, 1] as const) {
    // Recessed dark side plate for the glowing cell.
    add(box(0.012, 0.082, 0.235), mats.metalDark, side * 0.074, 0.122, -0.125, { outline: false });
    sideDecal(group, tex.energy, 0.215, 0.058, 0.124, -0.125, 0.081, side, 5);
    add(box(0.012, 0.022, 0.01), mats.metalLight, side * 0.081, 0.147, -0.248, { outline: false });
    add(box(0.012, 0.022, 0.01), mats.metalLight, side * 0.081, 0.147, -0.002, { outline: false });
    // Tan side plate with markings.
    add(box(0.01, 0.072, 0.245), mats.khakiLight, side * 0.071, 0.058, -0.035, { outline: false });
    sideDecal(group, tex.pew, 0.13, 0.081, 0.048, -0.035, 0.077, side, 5);
    sideDecal(group, tex.warning, 0.046, 0.046, 0.15, 0.1, 0.077, side, 5);
    // Selector switch and pins.
    add(box(0.014, 0.018, 0.055), mats.metalDark, side * 0.08, 0.072, 0.065, { rx: -0.22, outline: false });
    add(cylX(0.015, 0.02, 8), mats.metalLight, side * 0.082, 0.072, 0.09, { outline: false });
    add(cylX(0.012, 0.014, 8), mats.metalDark, side * 0.076, 0.096, -0.16, { outline: false });
    // Charging-handle track on the right side only.
    if (side > 0) {
      add(box(0.008, 0.028, 0.15), mats.rubber, 0.073, 0.136, -0.09, { outline: false });
    }
  }
  // Ejection port hint on the right.
  add(box(0.01, 0.045, 0.075), mats.rubber, 0.074, 0.095, -0.14, { outline: false });
  // Mag well.
  add(box(0.118, 0.088, 0.14), mats.metalDark, 0, -0.045, -0.075, { outline: 1.055 });
  add(box(0.124, 0.024, 0.15), mats.metal, 0, -0.089, -0.075, { outline: 1.05 });
  // Trigger guard loop.
  add(box(0.03, 0.075, 0.02), mats.metalDark, 0, -0.064, 0.02, { outline: 1.05 });
  add(box(0.03, 0.018, 0.1), mats.metalDark, 0, -0.1, 0.062, { outline: 1.05 });
  add(box(0.03, 0.085, 0.02), mats.metalDark, 0, -0.057, 0.106, { outline: 1.05 });
  add(box(0.014, 0.05, 0.022), mats.metalLight, 0, -0.048, 0.044, { rx: -0.28, outline: false });

  // -------------------------------------------------------------------------
  // Top Picatinny rail and toothed array
  // -------------------------------------------------------------------------
  add(box(0.056, 0.018, 0.64), mats.metalDark, 0, 0.202, -0.17, { outline: 1.04 });
  for (let z = -0.485; z <= 0.145; z += 0.042) {
    add(box(0.062, 0.02, 0.026), mats.metalLight, 0, 0.217, z, { outline: false, noShadow: true });
  }

  // -------------------------------------------------------------------------
  // Exposed top rail with low-profile rear iron sights (no optic)
  // -------------------------------------------------------------------------
  add(box(0.062, 0.018, 0.062), mats.metalDark, 0, 0.224, 0.088, { outline: 1.05 });
  add(box(0.014, 0.034, 0.026), mats.metalDark, -0.024, 0.247, 0.088, { outline: 1.04 });
  add(box(0.014, 0.034, 0.026), mats.metalDark, 0.024, 0.247, 0.088, { outline: 1.04 });
  add(box(0.03, 0.012, 0.022), mats.metal, 0, 0.238, 0.088, { outline: false });
  add(box(0.05, 0.02, 0.036), mats.metalDark, 0, 0.228, 0.142, { outline: 1.04 });
  add(box(0.022, 0.018, 0.02), mats.metalLight, 0, 0.236, 0.142, { outline: false });

  // -------------------------------------------------------------------------
  // Grip, wrapped in bandage, plus its dark base and straps
  // -------------------------------------------------------------------------
  const grip = new THREE.Group();
  grip.position.set(0, -0.14, 0.105);
  grip.rotation.x = -0.24;
  group.add(grip);
  attach(grip, box(0.1, 0.21, 0.105), mats.bandage, 0, 0, 0, { outline: 1.06 });
  attach(grip, box(0.106, 0.03, 0.111), mats.bandageDark, 0, 0.072, 0, { outline: false });
  attach(grip, box(0.108, 0.032, 0.112), mats.bandageDark, 0, 0.012, 0, { outline: false });
  attach(grip, box(0.107, 0.028, 0.112), mats.rubber, 0, -0.045, 0, { outline: false });
  attach(grip, box(0.104, 0.052, 0.11), mats.rubber, 0, -0.09, 0, { outline: 1.05 });
  attach(grip, box(0.11, 0.016, 0.114), mats.bandageDark, 0, 0.042, 0, { rz: 0.12, outline: false });
  attach(grip, box(0.11, 0.014, 0.114), mats.bandage, 0, -0.018, 0, { rz: -0.1, outline: false });

  // -------------------------------------------------------------------------
  // Curved magazine with bandage band, tally marks and base plate
  // -------------------------------------------------------------------------
  const magazine = new THREE.Group();
  magazine.name = 'smgMagazine';
  group.add(magazine);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, -0.145 - i * 0.072, -0.07 - i * 0.02);
    seg.rotation.x = 0.16 + i * 0.1;
    magazine.add(seg);
    attach(seg, box(0.082, 0.088, 0.14), mats.metalDark, 0, 0, 0, { outline: 1.06 });
    attach(seg, box(0.086, 0.011, 0.145), mats.metal, 0, 0.034, 0, { outline: false });
    if (i === 1) {
      attach(seg, box(0.092, 0.04, 0.15), mats.bandage, 0, -0.004, 0, { outline: 1.05 });
      attach(seg, box(0.094, 0.012, 0.152), mats.bandageDark, 0, -0.018, 0, { outline: false });
      attach(seg, box(0.094, 0.01, 0.152), mats.bandage, 0, 0.012, 0, { outline: false });
    }
    if (i === 2) {
      sideDecal(seg, tex.tally, 0.082, 0.082, 0.002, 0, 0.043, -1, 6);
      sideDecal(seg, tex.tally, 0.082, 0.082, 0.002, 0, 0.043, 1, 6);
    }
    if (i === 3) {
      attach(seg, box(0.096, 0.028, 0.16), mats.rubber, 0, -0.045, 0, { outline: 1.05 });
      attach(seg, box(0.09, 0.012, 0.15), mats.metalLight, 0, -0.028, 0, { outline: false });
    }
  }

  // -------------------------------------------------------------------------
  // Skeleton folding stock: extruded triangular frame, hinge, butt pad, tape
  // -------------------------------------------------------------------------
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.21, -0.01);
  stockShape.lineTo(0.36, -0.01);
  stockShape.lineTo(0.44, 0.03);
  stockShape.lineTo(0.44, 0.12);
  stockShape.lineTo(0.4, 0.16);
  stockShape.lineTo(0.28, 0.16);
  stockShape.lineTo(0.16, 0.14);
  stockShape.lineTo(0.14, 0.02);
  stockShape.closePath();
  const stockHole = new THREE.Path();
  stockHole.moveTo(0.22, 0.04);
  stockHole.lineTo(0.28, 0.12);
  stockHole.lineTo(0.39, 0.12);
  stockHole.lineTo(0.4, 0.06);
  stockHole.lineTo(0.31, 0.035);
  stockHole.closePath();
  stockShape.holes.push(stockHole);
  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 4,
  });
  stockGeo.translate(0, 0, -0.0375);
  stockGeo.rotateY(-PI / 2);
  add(stockGeo, mats.khaki, 0, 0, 0, { outline: 1.065 });
  // Butt pad, hinge block, pivot pin and a taped cheek pad.
  add(box(0.084, 0.17, 0.032), mats.rubber, 0, 0.075, 0.447, { outline: 1.06 });
  add(box(0.088, 0.03, 0.04), mats.khakiDark, 0, 0.155, 0.43, { outline: 1.04 });
  add(box(0.085, 0.078, 0.065), mats.khakiDark, 0, 0.082, 0.155, { outline: 1.05 });
  add(cylX(0.03, 0.105, 10), mats.metalDark, 0, 0.082, 0.16, { outline: 1.05 });
  add(cylX(0.014, 0.12, 8), mats.metalLight, 0, 0.082, 0.16, { outline: false });
  add(box(0.082, 0.04, 0.065), mats.bandage, 0, 0.16, 0.28, { outline: 1.05 });
  add(box(0.086, 0.014, 0.068), mats.bandageDark, 0, 0.16, 0.28, { outline: false });
  add(box(0.086, 0.014, 0.068), mats.bandageDark, 0, 0.16, 0.3, { outline: false });
  add(cylX(0.017, 0.085, 8), mats.metalLight, 0, 0.068, 0.395, { outline: false });

  // -------------------------------------------------------------------------
  // Charging handle (moves during reload and recoil)
  // -------------------------------------------------------------------------
  const chargingHandle = new THREE.Group();
  chargingHandle.name = 'smgChargingHandle';
  group.add(chargingHandle);
  attach(chargingHandle, box(0.018, 0.03, 0.09), mats.metalLight, 0.079, 0.136, -0.08, { outline: 1.05 });
  attach(chargingHandle, box(0.036, 0.048, 0.032), mats.metalDark, 0.092, 0.136, -0.026, { outline: 1.05 });
  attach(chargingHandle, box(0.012, 0.02, 0.018), mats.glowCyan, 0.108, 0.136, -0.026, { outline: false, noShadow: true });

  // Muzzle anchor for tracers / flash.
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'smgMuzzle';
  muzzlePoint.position.set(0, 0.095, -0.805);
  group.add(muzzlePoint);

  return {
    group,
    muzzlePoint,
    reloadParts: { magazine, chargingHandle },
  };
}
