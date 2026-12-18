import * as THREE from 'three';
import { bumpEnabled, canvasTexture, mulberry32 } from './artKit';
import { detailRadial, roundedBoxGeometry } from './geometryKit';

/**
 * Shared semi-realistic PBR kit for the Destiny visual upgrade.
 * Uses procedural Canvas textures so no large external texture files are required.
 */

type Rng = () => number;

function paintMetalAlbedo(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  ctx.fillStyle = '#f3f3f3';
  ctx.fillRect(0, 0, w, h);
  // Soft grime clouds.
  for (let i = 0; i < 60; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 18 + rng() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rng() < 0.55;
    g.addColorStop(0, dark ? 'rgba(40,44,48,0.13)' : 'rgba(255,255,255,0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine scratches and worn edges.
  for (let i = 0; i < 110; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 8 + rng() * 70;
    const a = rng() * Math.PI;
    ctx.strokeStyle = rng() < 0.62 ? `rgba(28,32,36,${0.1 + rng() * 0.22})` : `rgba(255,255,255,${0.12 + rng() * 0.25})`;
    ctx.lineWidth = 0.7 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  // Paint chips / pitting.
  for (let i = 0; i < 130; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.7 + rng() * 2.4;
    ctx.fillStyle = `rgba(24,26,28,${0.12 + rng() * 0.32})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintMetalRoughness(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 12 + rng() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const val = Math.round(150 + rng() * 90);
    g.addColorStop(0, `rgba(${val},${val},${val},0.35)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 80; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 6 + rng() * 38;
    const a = rng() * Math.PI;
    ctx.strokeStyle = `rgba(255,255,255,${0.1 + rng() * 0.2})`;
    ctx.lineWidth = 0.8 + rng();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

function paintMetalBump(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  ctx.fillStyle = '#b9b9b9';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 2 + rng() * 18;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 70; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 8 + rng() * 44;
    const a = rng() * Math.PI;
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.6 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

function paintWeave(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, base: string): void {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const step = 8;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const odd = ((x / step + y / step) | 0) % 2 === 1;
      ctx.fillStyle = odd ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, y, step, step * 0.55);
      ctx.fillStyle = odd ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)';
      ctx.fillRect(x, y + step * 0.55, step, step * 0.45);
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 0.7 + rng();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 20, y + (rng() - 0.5) * 20);
    ctx.stroke();
  }
}

function paintLeather(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  ctx.fillStyle = '#ececec';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 1 + rng() * 4;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(30,20,12,0.14)' : 'rgba(255,240,220,0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 40; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.strokeStyle = 'rgba(20,14,10,0.16)';
    ctx.lineWidth = 0.8 + rng();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 30, x + (rng() - 0.5) * 80, y + (rng() - 0.5) * 60);
    ctx.stroke();
  }
}

export interface RealisticMaterialSet {
  gunMetal: THREE.MeshStandardMaterial;
  gunMetalDark: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  surosRed: THREE.MeshStandardMaterial;
  polymerBlack: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  armorSteel: THREE.MeshStandardMaterial;
  armorDark: THREE.MeshStandardMaterial;
  clothOlive: THREE.MeshStandardMaterial;
  clothMaroon: THREE.MeshStandardMaterial;
  clothDark: THREE.MeshStandardMaterial;
  leatherBrown: THREE.MeshStandardMaterial;
  fur: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  sepiksPurple: THREE.MeshStandardMaterial;
  sepiksDark: THREE.MeshStandardMaterial;
  sepiksCoreGlow: THREE.MeshStandardMaterial;
  lens: THREE.MeshStandardMaterial;
  glowArc: THREE.MeshStandardMaterial;
  glowArcSoft: THREE.MeshStandardMaterial;
  glowVoid: THREE.MeshStandardMaterial;
  glowVoidSoft: THREE.MeshStandardMaterial;
  decalSuros: THREE.MeshBasicMaterial;
  decalWarning: THREE.MeshBasicMaterial;
  decalEliksni: THREE.MeshBasicMaterial;
  decalUnitMark: THREE.MeshBasicMaterial;
}

let materialSet: RealisticMaterialSet | null = null;

function makeTextDecal(
  lines: Array<{ text: string; x: number; y: number; font: string; color: string; align?: CanvasTextAlign }>,
  opts: { width?: number; height?: number; border?: string; bg?: string } = {},
): THREE.MeshBasicMaterial {
  const width = opts.width ?? 512;
  const height = opts.height ?? 128;
  const tex = canvasTexture(width, height, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (opts.bg) {
      ctx.fillStyle = opts.bg;
      ctx.fillRect(0, 0, w, h);
    }
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.textAlign = line.align ?? 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line.text, line.x, line.y);
    }
    // Subtle print wear.
    const rng = mulberry32(0x5a17);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(10,12,14,${0.12 + rng() * 0.24})`;
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 4, 1 + rng() * 2);
    }
  }, { anisotropy: 4 });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return mat;
}

export function getRealisticMaterials(): RealisticMaterialSet {
  if (materialSet) return materialSet;
  const rng = mulberry32(0x0f1717);
  const metalAlbedo = canvasTexture(512, 512, (ctx, w, h) => paintMetalAlbedo(ctx, w, h, rng), { repeat: [1, 1] });
  const metalRough = canvasTexture(256, 256, (ctx, w, h) => paintMetalRoughness(ctx, w, h, rng), {
    repeat: [2, 2],
    srgb: false,
  });
  const metalBump = canvasTexture(256, 256, (ctx, w, h) => paintMetalBump(ctx, w, h, rng), {
    repeat: [2, 2],
    srgb: false,
  });
  const clothMap = canvasTexture(256, 256, (ctx, w, h) => paintWeave(ctx, w, h, rng, '#d8d8d8'), {
    repeat: [3, 3],
    srgb: false,
  });
  const clothBump = canvasTexture(256, 256, (ctx, w, h) => paintWeave(ctx, w, h, rng, '#b0b0b0'), {
    repeat: [3, 3],
    srgb: false,
  });
  const leatherMap = canvasTexture(256, 256, (ctx, w, h) => paintLeather(ctx, w, h, rng), {
    repeat: [2, 2],
  });
  const bump = (priority: 'primary' | 'secondary', map: THREE.Texture, scale: number) =>
    bumpEnabled(priority) ? { bumpMap: map, bumpScale: scale } : {};
  const metalStandard = (
    color: string,
    roughness: number,
    metalness: number,
    map: THREE.Texture = metalAlbedo,
    priority: 'primary' | 'secondary' = 'primary',
  ) =>
    new THREE.MeshStandardMaterial({
      color,
      map,
      roughness,
      metalness,
      roughnessMap: metalRough,
      envMapIntensity: 1.35,
      ...bump(priority, metalBump, 0.012),
    });
  const clothStandard = (color: string, roughness = 0.93) =>
    new THREE.MeshStandardMaterial({
      color,
      map: clothMap,
      roughness,
      metalness: 0.02,
      envMapIntensity: 0.85,
      ...bump('secondary', clothBump, 0.02),
    });

  materialSet = {
    gunMetal: metalStandard('#9aa6b0', 0.42, 0.52),
    gunMetalDark: metalStandard('#57636e', 0.48, 0.45),
    ceramicWhite: metalStandard('#f5f4ee', 0.42, 0.08, metalAlbedo),
    surosRed: metalStandard('#d2343b', 0.4, 0.16, metalAlbedo),
    polymerBlack: new THREE.MeshStandardMaterial({
      color: '#38434b',
      map: metalAlbedo,
      roughness: 0.74,
      metalness: 0.03,
      envMapIntensity: 0.8,
      ...bump('secondary', metalBump, 0.008),
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: '#252b30',
      roughness: 0.93,
      metalness: 0.02,
      envMapIntensity: 0.5,
    }),
    armorSteel: metalStandard('#bdc8d0', 0.46, 0.34),
    armorDark: metalStandard('#6d7a85', 0.5, 0.3),
    clothOlive: clothStandard('#84866c'),
    clothMaroon: clothStandard('#9a3d36'),
    clothDark: clothStandard('#4f5b62'),
    leatherBrown: new THREE.MeshStandardMaterial({
      color: '#987350',
      map: leatherMap,
      roughness: 0.78,
      metalness: 0.03,
      envMapIntensity: 0.6,
      ...bump('secondary', clothBump, 0.015),
    }),
    fur: new THREE.MeshStandardMaterial({
      color: '#e3dccd',
      map: clothMap,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.45,
      ...bump('secondary', clothBump, 0.025),
    }),
    bone: metalStandard('#ded3bb', 0.64, 0.05, leatherMap, 'secondary'),
    copper: metalStandard('#b47a50', 0.38, 0.68, metalAlbedo),
    sepiksPurple: metalStandard('#9373c9', 0.42, 0.4, metalAlbedo),
    sepiksDark: metalStandard('#4d5a65', 0.46, 0.42, metalAlbedo),
    sepiksCoreGlow: new THREE.MeshStandardMaterial({
      color: '#1e1332',
      map: metalAlbedo,
      roughness: 0.52,
      metalness: 0.35,
      emissive: new THREE.Color('#6e3cc7'),
      emissiveIntensity: 0.85,
      envMapIntensity: 1.1,
    }),
    lens: new THREE.MeshStandardMaterial({
      color: '#06121b',
      roughness: 0.08,
      metalness: 0.35,
      emissive: new THREE.Color('#5fe9ff'),
      emissiveIntensity: 0.5,
      envMapIntensity: 1.8,
    }),
    glowArc: new THREE.MeshStandardMaterial({
      color: '#062026',
      emissive: new THREE.Color('#46edff'),
      emissiveIntensity: 2.8,
      roughness: 0.35,
      metalness: 0.1,
      toneMapped: false,
    }),
    glowArcSoft: new THREE.MeshStandardMaterial({
      color: '#0b2d33',
      emissive: new THREE.Color('#9bf8ff'),
      emissiveIntensity: 1.8,
      roughness: 0.4,
      metalness: 0.1,
      toneMapped: false,
    }),
    glowVoid: new THREE.MeshStandardMaterial({
      color: '#1e0b2e',
      emissive: new THREE.Color('#c079ff'),
      emissiveIntensity: 2.8,
      roughness: 0.3,
      metalness: 0.1,
      toneMapped: false,
    }),
    glowVoidSoft: new THREE.MeshStandardMaterial({
      color: '#22113a',
      emissive: new THREE.Color('#e6c4ff'),
      emissiveIntensity: 2.0,
      roughness: 0.35,
      metalness: 0.1,
      toneMapped: false,
    }),
    decalSuros: makeTextDecal(
      [
        { text: 'SUROS', x: 150, y: 58, font: '900 52px "Arial Black", sans-serif', color: '#a61f26' },
        { text: 'REGIME // 7G-04', x: 400, y: 96, font: '700 20px monospace', color: '#59636d' },
      ],
      { width: 512, height: 128 },
    ),
    decalWarning: makeTextDecal(
      [
        { text: 'CAUTION', x: 256, y: 42, font: '900 44px "Arial Black", sans-serif', color: '#d9b44a' },
        { text: 'HIGH VOLTAGE ARC CELL', x: 256, y: 88, font: '700 21px monospace', color: '#c9c2ae' },
      ],
      { width: 512, height: 128, bg: 'rgba(18,20,22,0.78)', border: '#d9b44a' },
    ),
    decalEliksni: makeTextDecal(
      [
        { text: 'HOUSE OF DEVILS', x: 256, y: 44, font: '900 34px "Arial Black", sans-serif', color: '#d3c8ae' },
        { text: 'ELIKSNI  //  WOLF-BANE', x: 256, y: 88, font: '700 20px monospace', color: '#9bb8c2' },
      ],
      { width: 512, height: 128 },
    ),
    decalUnitMark: makeTextDecal(
      [
        { text: 'C-04', x: 160, y: 64, font: '900 58px "Arial Black", sans-serif', color: '#cfc8b5' },
        { text: 'SERVITOR PRIME', x: 388, y: 80, font: '700 21px monospace', color: '#b9a8e0' },
      ],
      { width: 512, height: 128 },
    ),
  };
  return materialSet;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const geoCache = new Map<string, THREE.BufferGeometry>();

/** Small single-segment chamfer box: crisp edges with enough bevel to catch light. */
export function chamferBox(w: number, h: number, d: number, r = 0.012): THREE.BufferGeometry {
  const key = `cb:${w.toFixed(4)}:${h.toFixed(4)}:${d.toFixed(4)}:${r.toFixed(4)}`;
  let geo = geoCache.get(key);
  if (!geo) {
    geo = roundedBoxGeometry(w, h, d, r, 1);
    geo.userData.shared = true;
    geoCache.set(key, geo);
  }
  return geo;
}

export function tubeGeometry(
  key: string,
  points: ReadonlyArray<readonly [number, number, number]>,
  radius: number,
  tubularSegments = 18,
  radialSegments = 6,
): THREE.TubeGeometry {
  const cacheKey = `tube:${key}:${radius}:${tubularSegments}:${radialSegments}`;
  let geo = geoCache.get(cacheKey) as THREE.TubeGeometry | undefined;
  if (!geo) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    geo = new THREE.TubeGeometry(curve, tubularSegments, radius, detailRadial(radialSegments, 4), false);
    geo.userData.shared = true;
    geoCache.set(cacheKey, geo);
  }
  return geo;
}

export function extrudeGeometry(
  key: string,
  buildShape: (shape: THREE.Shape) => void,
  depth: number,
  bevel = 0.008,
): THREE.ExtrudeGeometry {
  const cacheKey = `ext:${key}:${depth}:${bevel}`;
  let geo = geoCache.get(cacheKey) as THREE.ExtrudeGeometry | undefined;
  if (!geo) {
    const shape = new THREE.Shape();
    buildShape(shape);
    geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      steps: 1,
      curveSegments: 6,
    });
    geo.translate(0, 0, -depth / 2);
    geo.userData.shared = true;
    geoCache.set(cacheKey, geo);
  }
  return geo;
}

export function radialSegments(desired: number): number {
  return detailRadial(Math.max(desired, 12), 8);
}
