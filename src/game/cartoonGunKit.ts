import * as THREE from 'three';
import { addOutline, canvasTexture, toonMaterial } from './artKit';
import { autoRoundedBox, detailRadial } from './geometryKit';

/**
 * Shared toon-paint kit for the cartoon weapon set. Guns point down -Z.
 * Colours follow the supplied concept sheets (metal/khaki/orange/bandage with
 * cyan-orange energy cells and black ink outlines).
 */
export const CARTOON_COLORS = {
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
  brass: '#e0c25a',
  brassDark: '#9f8430',
  shellRed: '#FF3B30',
} as const;

export interface CartoonTextures {
  hazard: THREE.CanvasTexture;
  warning: THREE.CanvasTexture;
  tally: THREE.CanvasTexture;
  energy: THREE.CanvasTexture;
  skull: THREE.CanvasTexture;
  code: THREE.CanvasTexture;
  lens: THREE.CanvasTexture;
}

export interface CartoonMaterials {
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
  brass: THREE.MeshStandardMaterial;
  brassDark: THREE.MeshStandardMaterial;
  shellRed: THREE.MeshStandardMaterial;
  glowCyan: THREE.MeshBasicMaterial;
  glowOrange: THREE.MeshBasicMaterial;
  lensBlue: THREE.MeshBasicMaterial;
}

interface CartoonAssets {
  mats: CartoonMaterials;
  tex: CartoonTextures;
}

let assetCache: CartoonAssets | null = null;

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

function paintSkull(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = '#f1ead7';
  ctx.strokeStyle = '#28251f';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(0, -10, 31, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, -18, 8, 36, 26, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#26231e';
  ctx.beginPath();
  ctx.ellipse(-13, -9, 8, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(13, -9, 8, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(-6, 11);
  ctx.lineTo(6, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#26231e';
  ctx.lineWidth = 3;
  for (const x of [-10, -3, 4, 11]) {
    ctx.beginPath();
    ctx.moveTo(x, 23);
    ctx.lineTo(x, 31);
    ctx.stroke();
  }
  ctx.restore();
}

function paintCode(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = '#f2ecd9';
  ctx.strokeStyle = '#26231e';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.font = '900 64px "Arial Black", "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('05', 0, 2);
  ctx.fillText('05', 0, 2);
  ctx.strokeStyle = 'rgba(242, 236, 217, 0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-38, -6);
  ctx.lineTo(-64, -6);
  ctx.moveTo(38, -6);
  ctx.lineTo(62, -6);
  ctx.stroke();
  ctx.restore();
}

function paintLens(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  roundRect(ctx, 5, 5, w - 10, h - 10, 12);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(94, 18, 20, 0.86)');
  g.addColorStop(0.5, 'rgba(42, 8, 11, 0.9)');
  g.addColorStop(1, 'rgba(88, 16, 18, 0.82)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 104, 84, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 62, 52, 0.28)';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff4a3f';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff0e8';
  ctx.beginPath();
  ctx.arc(w / 2 - 2, h / 2 - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function getAssets(): CartoonAssets {
  if (assetCache) return assetCache;
  const tex: CartoonTextures = {
    hazard: canvasTexture(256, 120, paintHazard),
    warning: canvasTexture(96, 96, paintWarning),
    tally: canvasTexture(128, 128, paintTally),
    energy: canvasTexture(256, 72, paintEnergy),
    skull: canvasTexture(128, 128, paintSkull),
    code: canvasTexture(128, 128, paintCode),
    lens: canvasTexture(128, 128, paintLens),
  };
  const mats: CartoonMaterials = {
    metal: toonMaterial(CARTOON_COLORS.metal, { roughness: 0.28, metalness: 0.78, envMapIntensity: 1.05 }),
    metalDark: toonMaterial(CARTOON_COLORS.metalDark, { roughness: 0.3, metalness: 0.78, envMapIntensity: 1.0 }),
    metalLight: toonMaterial(CARTOON_COLORS.metalLight, { roughness: 0.26, metalness: 0.78, envMapIntensity: 1.1 }),
    khaki: toonMaterial(CARTOON_COLORS.khaki, { roughness: 0.82, metalness: 0.05 }),
    khakiDark: toonMaterial(CARTOON_COLORS.khakiDark, { roughness: 0.84, metalness: 0.05 }),
    khakiLight: toonMaterial(CARTOON_COLORS.khakiLight, { roughness: 0.8, metalness: 0.05 }),
    orange: toonMaterial(CARTOON_COLORS.orange, { roughness: 0.55, metalness: 0.12, vibrant: true }),
    orangeDark: toonMaterial(CARTOON_COLORS.orangeDark, { roughness: 0.6, metalness: 0.12, vibrant: true }),
    bandage: toonMaterial(CARTOON_COLORS.bandage, { roughness: 0.86, metalness: 0.02 }),
    bandageDark: toonMaterial(CARTOON_COLORS.bandageDark, { roughness: 0.88, metalness: 0.02 }),
    olive: toonMaterial(CARTOON_COLORS.olive, { roughness: 0.84, metalness: 0.05 }),
    rubber: toonMaterial(CARTOON_COLORS.rubber, { roughness: 0.88, metalness: 0.03 }),
    hazard: toonMaterial(CARTOON_COLORS.hazard, { roughness: 0.55, metalness: 0.12, vibrant: true }),
    brass: toonMaterial(CARTOON_COLORS.brass, { roughness: 0.3, metalness: 0.78, envMapIntensity: 1.05 }),
    brassDark: toonMaterial(CARTOON_COLORS.brassDark, { roughness: 0.34, metalness: 0.78, envMapIntensity: 1.0 }),
    shellRed: toonMaterial(CARTOON_COLORS.shellRed, { roughness: 0.5, metalness: 0.15, vibrant: true }),
    glowCyan: new THREE.MeshBasicMaterial({ color: new THREE.Color('#00F0FF').multiplyScalar(1.35), toneMapped: false }),
    glowOrange: new THREE.MeshBasicMaterial({ color: new THREE.Color('#E2FF00').multiplyScalar(1.25), toneMapped: false }),
    lensBlue: new THREE.MeshBasicMaterial({ color: new THREE.Color('#00F0FF').multiplyScalar(1.25), toneMapped: false }),
  };
  assetCache = { mats, tex };
  return assetCache;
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

export interface GunKit {
  group: THREE.Group;
  mats: CartoonMaterials;
  tex: CartoonTextures;
  box: (w: number, h: number, d: number) => THREE.BufferGeometry;
  cylZ: (r: number, len: number, seg?: number, rTop?: number) => THREE.CylinderGeometry;
  cylX: (r: number, len: number, seg?: number, rTop?: number) => THREE.CylinderGeometry;
  cylY: (r: number, len: number, seg?: number, rTop?: number) => THREE.CylinderGeometry;
  coneZ: (r: number, len: number, seg?: number) => THREE.ConeGeometry;
  add: (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: { rx?: number; ry?: number; rz?: number; outline?: number | boolean; noShadow?: boolean },
  ) => THREE.Mesh;
  attach: (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: { rx?: number; ry?: number; rz?: number; outline?: number | boolean; noShadow?: boolean },
  ) => THREE.Mesh;
  decal: (parent: THREE.Object3D, map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry?: number, order?: number) => THREE.Mesh;
  sideDecal: (parent: THREE.Object3D, map: THREE.Texture, w: number, h: number, y: number, z: number, halfWidth: number, side: -1 | 1, order?: number) => THREE.Mesh;
}

export function createGunKit(outlineScale = 1.045): GunKit {
  const { mats, tex } = getAssets();
  const group = new THREE.Group();
  const PI = Math.PI;
  const box = (w: number, h: number, d: number) => autoRoundedBox(w, h, d, 2, 0.26, 'hero');
  const cylZ = (r: number, len: number, seg = 12, rTop = r) => {
    const g = new THREE.CylinderGeometry(rTop, r, len, detailRadial(Math.max(seg, 16), 10));
    g.rotateX(PI / 2);
    return g;
  };
  const cylX = (r: number, len: number, seg = 10, rTop = r) => {
    const g = new THREE.CylinderGeometry(rTop, r, len, detailRadial(Math.max(seg, 16), 10));
    g.rotateZ(PI / 2);
    return g;
  };
  const cylY = (r: number, len: number, seg = 10, rTop = r) =>
    new THREE.CylinderGeometry(rTop, r, len, detailRadial(Math.max(seg, 16), 10));
  const coneZ = (r: number, len: number, seg = 8) => {
    const g = new THREE.ConeGeometry(r, len, Math.max(seg, 10));
    g.rotateX(-PI / 2);
    return g;
  };
  const attach: GunKit['attach'] = (parent, geo, mat, x, y, z, opts = {}) => {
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
      addOutline(mesh, typeof opts.outline === 'number' ? opts.outline : outlineScale);
    }
    parent.add(mesh);
    return mesh;
  };
  const add: GunKit['add'] = (geo, mat, x, y, z, opts = {}) => attach(group, geo, mat, x, y, z, opts);
  const decal: GunKit['decal'] = (parent, map, w, h, x, y, z, ry = 0, order = 4) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), decalMaterial(map));
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  };
  const sideDecal: GunKit['sideDecal'] = (parent, map, w, h, y, z, halfWidth, side, order = 4) =>
    decal(parent, map, w, h, side * halfWidth, y, z, side < 0 ? -PI / 2 : PI / 2, order);
  return { group, mats, tex, box, cylZ, cylX, cylY, coneZ, add, attach, decal, sideDecal };
}
