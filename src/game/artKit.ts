import * as THREE from 'three';
import { getGeometryDetail } from './geometryKit';

export const PALETTE = {
  ink: '#0b1b31',
  inkSoft: '#183458',
  snow: '#edf8ff',
  snowShade: '#c6e2f7',
  snowDeep: '#9cc6e8',
  ice: '#7fd8ff',
  iceDeep: '#2f94d2',
  iceLight: '#cbf4ff',
  water: '#2f7fb5',
  wood: '#c77f3f',
  woodDark: '#6d4022',
  woodLight: '#e7a860',
  skin: '#f0c59f',
  skinShadow: '#d99c77',
  pine: '#1d7568',
  pineLight: '#2ca085',
  rock: '#7aa4ca',
  rockDark: '#456b94',
  blue: '#54a7ff',
  blueDark: '#1c4a9c',
  red: '#ff7357',
  redDark: '#a53229',
  gold: '#ffc84a',
  blood: '#c81624',
  bloodDark: '#7c0b16',
};

/** UI-aligned high-contrast accent palette shared by weapons and characters. */
export const UI_ACCENTS = {
  acid: '#E2FF00',
  acidDim: '#A8BD00',
  cyan: '#00F0FF',
  cyanDim: '#00A8C4',
  magenta: '#FF2A85',
  red: '#FF3B30',
  titanium: '#D7DDE2',
  carbon: '#0A0C0F',
} as const;

export type BumpPriority = 'primary' | 'secondary';

/** Low disables bump maps entirely; Balanced keeps only primary hero surfaces. */
export function bumpEnabled(priority: BumpPriority = 'primary'): boolean {
  const tier = getGeometryDetail();
  if (tier === 'low') return false;
  if (tier === 'balanced') return priority === 'primary';
  return true;
}

export function bumpParams(
  priority: BumpPriority,
  bumpMap: THREE.Texture,
  bumpScale: number,
): { bumpMap?: THREE.Texture; bumpScale?: number } {
  return bumpEnabled(priority) ? { bumpMap, bumpScale } : {};
}

type ToonOptions = THREE.MeshStandardMaterialParameters & {
  flatShading?: boolean;
  /** Skip the legacy cold desaturation grade (use for team/weapon feature colors). */
  vibrant?: boolean;
};

/** Cold, low-saturation industrial palette grade shared by legacy "toon" surfaces. */
function coldGradeColor(input: THREE.ColorRepresentation): THREE.Color {
  const color = new THREE.Color(input);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(hsl.h, hsl.s * 0.48, Math.min(1, hsl.l * 0.88));
  color.lerp(new THREE.Color('#8da9c4'), 0.08);
  return color;
}

/**
 * Legacy alias kept for compatibility. The visual style is now clean PBR
 * (MeshStandardMaterial) instead of cel shading, with cold industrial grading.
 */
export function toonMaterial(
  color: THREE.ColorRepresentation,
  options: ToonOptions = {},
): THREE.MeshStandardMaterial {
  const { flatShading: _flatShading, vibrant, ...rest } = options;
  return new THREE.MeshStandardMaterial({
    color: vibrant ? new THREE.Color(color) : coldGradeColor(color),
    roughness: 0.82,
    metalness: 0.05,
    ...rest,
  });
}

type PbrOptions = THREE.MeshPhysicalMaterialParameters;

/** Glossy dielectric surfaces (ice, water, glass) that react to scene.environment. */
export function pbrMaterial(color: THREE.ColorRepresentation, options: PbrOptions = {}): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.35,
    metalness: 0,
    ...options,
  });
}

/** Non-clearcoat PBR for large surfaces; keeps reflections without the extra physical lobe. */
export function standardMaterial(
  color: THREE.ColorRepresentation,
  options: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0,
    ...options,
  });
}

/** Metals for gun bodies and town hardware. */
export function metalMaterial(
  color: THREE.ColorRepresentation,
  options: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.85,
    ...options,
  });
}

/** Convert a tiling height field into a tangent-space normal texture. */
function heightToNormalTexture(heights: Float32Array, size: number, strength: number): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (y * size + x) * 4;
      out[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Normal map for the frozen surfaces: faceted ice with hairline cracks and frost freckles. */
export function makeIceNormalMap(): THREE.DataTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7d7d7d';
  ctx.fillRect(0, 0, size, size);
  const rng = mulberry32(5150);
  for (let i = 0; i < 44; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 26 + rng() * 70;
    const shade = rng() > 0.5 ? 255 : 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
    ctx.beginPath();
    ctx.moveTo(-s * 0.6, -s * 0.12);
    ctx.lineTo(s * 0.12, -s * 0.5);
    ctx.lineTo(s * 0.6, 0.05 * s);
    ctx.lineTo(s * 0.08, s * 0.48);
    ctx.lineTo(-s * 0.42, s * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 30; i++) {
    let x = rng() * size;
    let y = rng() * size;
    ctx.strokeStyle = `rgba(24,24,24,${0.45 + rng() * 0.35})`;
    ctx.lineWidth = 0.7 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segments = 3 + Math.floor(rng() * 4);
    for (let s = 0; s < segments; s++) {
      const nx = x + (rng() - 0.5) * 78;
      const ny = y + (rng() - 0.5) * 78;
      ctx.lineTo(nx, ny);
      if (rng() > 0.55) {
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + (rng() - 0.5) * 40, ny + (rng() - 0.5) * 40);
        ctx.moveTo(nx, ny);
      }
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.4})`;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 0.6 + rng() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < heights.length; i++) heights[i] = pixels[i * 4] / 255;
  return heightToNormalTexture(heights, size, 2.8);
}

/** Roughness variation for ice: cracks and frost patches are less glossy than clear ice. */
export function makeIceRoughnessMap(): THREE.CanvasTexture {
  const rng = mulberry32(8181);
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#adadad';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 52; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const s = 24 + rng() * 90;
        const gray = Math.round(110 + rng() * 105);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rng() * Math.PI);
        ctx.fillStyle = `rgba(${gray},${gray},${gray},0.2)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, s, s * (0.35 + rng() * 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (let i = 0; i < 30; i++) {
        let x = rng() * w;
        let y = rng() * h;
        ctx.strokeStyle = `rgba(246,246,246,${0.25 + rng() * 0.35})`;
        ctx.lineWidth = 0.8 + rng() * 1.3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 4; s++) {
          x += (rng() - 0.5) * 70;
          y += (rng() - 0.5) * 70;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.18 + rng() * 0.25})`;
        ctx.beginPath();
        ctx.arc(rng() * w, rng() * h, 0.7 + rng() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { srgb: false, repeat: [1, 1], anisotropy: 4 },
  );
}

/** Tiling ripple normal map for the Mediterranean sea, canal, and fountain. */
export function makeWaterNormalMap(repeat = 1): THREE.DataTexture {
  const size = 128;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      heights[y * size + x] =
        0.5 +
        0.24 * Math.sin(u * 3 + Math.sin(v * 2) * 1.2) +
        0.17 * Math.sin(v * 5 + Math.cos(u * 2)) +
        0.1 * Math.sin(u * 7 + v * 3);
    }
  }
  const tex = heightToNormalTexture(heights, size, 1.6);
  tex.repeat.set(repeat, repeat);
  return tex;
}

/** Duplicate/expand geometry so computeVertexNormals() gives crisp, faceted faces. */
export function faceted(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.computeVertexNormals();
  return g;
}

const noOutline = new THREE.Mesh();
noOutline.name = 'outline-disabled';

export function getOutlineMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0x22252a, side: THREE.BackSide });
}

/** Outlines are disabled in the clean sci-fi visual style; returns an unattached dummy. */
export function addOutline(_mesh: THREE.Mesh, _scale = 1.045): THREE.Mesh {
  return noOutline;
}

/** Normalizes one texture to smooth linear filtering with mipmaps and capped anisotropy. */
export function smoothTexture<T extends THREE.Texture>(tex: T, maxAnisotropy = 4): T {
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(4, Math.max(1, maxAnisotropy || 4));
  tex.needsUpdate = true;
  return tex;
}

/** Smooths every texture referenced by materials in a scene subtree. */
export function smoothSceneTextures(root: THREE.Object3D, maxAnisotropy = 4): void {
  const seen = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      for (const key of Object.keys(mat)) {
        const value = (mat as unknown as Record<string, unknown>)[key];
        const tex = value as THREE.Texture | null;
        if (tex && (tex as THREE.Texture).isTexture && !seen.has(tex)) {
          seen.add(tex);
          smoothTexture(tex, maxAnisotropy);
        }
      }
    }
  });
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { repeat?: [number, number]; anisotropy?: number; srgb?: boolean } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  if (options.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = options.anisotropy ?? 4;
  if (options.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeat[0], options.repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Derives a grayscale bump map from an existing procedural CanvasTexture.
 * Dark seams/crevices become recessed, bright plates/bolts become raised.
 */
export function makeBumpMapFromTexture(
  source: THREE.Texture,
  contrast = 1.35,
  strength = 1,
  priority: BumpPriority = 'secondary',
): THREE.CanvasTexture | null {
  if (!bumpEnabled(priority)) return null;
  const image = source.image as HTMLCanvasElement | undefined;
  if (!image || typeof image.getContext !== 'function') return null;
  const w = Math.min(256, image.width);
  const h = Math.min(256, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    const v = Math.max(0, Math.min(255, Math.round((luma - 128) * contrast * strength + 128)));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(pixels, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = source.wrapS;
  tex.wrapT = source.wrapT;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.repeat.copy(source.repeat);
  tex.userData.disposeWithWorld = true;
  tex.needsUpdate = true;
  return tex;
}

export function makeSnowTexture(): THREE.CanvasTexture {
  const rng = mulberry32(1337);
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#eff9ff');
      g.addColorStop(0.55, '#d4ebfb');
      g.addColorStop(1, '#c3e0f5');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 260; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 10 + rng() * 34;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        const white = rng() > 0.45;
        grad.addColorStop(0, white ? 'rgba(255,255,255,0.32)' : 'rgba(168,212,245,0.22)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.8)' : 'rgba(161,207,239,0.55)';
        const x = rng() * w;
        const y = rng() * h;
        const s = 0.6 + rng() * 1.8;
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.fill();
      }

      // A few soft blue wind streaks.
      for (let i = 0; i < 16; i++) {
        const y = rng() * h;
        const x = rng() * w;
        ctx.strokeStyle = 'rgba(154,203,238,0.26)';
        ctx.lineWidth = 2 + rng() * 4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + 40, y - 8, x + 80, y + 9, x + 140, y + 2);
        ctx.stroke();
      }
    },
    { repeat: [14, 10], anisotropy: 8 },
  );
}

export function makeIceTexture(): THREE.CanvasTexture {
  const rng = mulberry32(4242);
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c8f2ff');
      g.addColorStop(0.45, '#8ad9fa');
      g.addColorStop(1, '#4faae4');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 42; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const s = 50 + rng() * 110;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rng() * Math.PI);
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(44,126,188,0.16)';
        ctx.beginPath();
        ctx.moveTo(-s * 0.6, -s * 0.15);
        ctx.lineTo(s * 0.15, -s * 0.5);
        ctx.lineTo(s * 0.6, 0);
        ctx.lineTo(s * 0.1, s * 0.48);
        ctx.lineTo(-s * 0.42, s * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < 28; i++) {
        let x = rng() * w;
        let y = rng() * h;
        ctx.strokeStyle = `rgba(255,255,255,${0.22 + rng() * 0.32})`;
        ctx.lineWidth = 1 + rng() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const segs = 3 + Math.floor(rng() * 4);
        for (let s = 0; s < segs; s++) {
          const nx = x + (rng() - 0.5) * 110;
          const ny = y + (rng() - 0.5) * 110;
          ctx.lineTo(nx, ny);
          if (rng() > 0.5) {
            ctx.moveTo(nx, ny);
            ctx.lineTo(nx + (rng() - 0.5) * 55, ny + (rng() - 0.5) * 55);
            ctx.moveTo(nx, ny);
          }
          x = nx;
          y = ny;
        }
        ctx.stroke();
      }

      for (let i = 0; i < 100; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.5})`;
        ctx.beginPath();
        ctx.arc(rng() * w, rng() * h, rng() * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [1, 1], anisotropy: 8 },
  );
}

export function makeCrateTexture(): THREE.CanvasTexture {
  const rng = mulberry32(9001);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c7813f';
    ctx.fillRect(0, 0, w, h);

    const cols = 4;
    const planks = 5;
    const pw = w / cols;
    const ph = h / planks;
    for (let c = 0; c < cols; c++) {
      for (let p = 0; p < planks; p++) {
        const shade = 0.86 + rng() * 0.24;
        ctx.fillStyle = `rgb(${Math.round(192 * shade)}, ${Math.round(124 * shade)}, ${Math.round(62 * shade)})`;
        ctx.fillRect(c * pw + 2, p * ph + 2, pw - 4, ph - 4);
        for (let k = 0; k < 7; k++) {
          ctx.strokeStyle = `rgba(94,52,20,${0.08 + rng() * 0.14})`;
          ctx.lineWidth = 1 + rng() * 1.6;
          const yy = p * ph + 8 + rng() * (ph - 16);
          ctx.beginPath();
          ctx.moveTo(c * pw + 6, yy);
          ctx.bezierCurveTo(c * pw + pw * 0.35, yy + (rng() - 0.5) * 8, c * pw + pw * 0.65, yy + (rng() - 0.5) * 8, c * pw + pw - 6, yy);
          ctx.stroke();
        }
      }
    }

    // Dark frame.
    ctx.strokeStyle = '#5d351c';
    ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, w - 26, h - 26);
    ctx.strokeStyle = 'rgba(255,205,138,0.28)';
    ctx.lineWidth = 6;
    ctx.strokeRect(30, 30, w - 60, h - 60);

    // Diagonal braces.
    ctx.strokeStyle = '#7a4a27';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(48, 48);
    ctx.lineTo(w - 48, h - 48);
    ctx.moveTo(w - 48, 48);
    ctx.lineTo(48, h - 48);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,208,145,0.3)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(54, 42);
    ctx.lineTo(w - 54, 42);
    ctx.moveTo(54, h - 42);
    ctx.lineTo(w - 54, h - 42);
    ctx.stroke();

    // Rivets in the corners.
    for (const x of [34, w - 34]) {
      for (const y of [34, h - 34]) {
        ctx.fillStyle = '#3b2a1c';
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,220,168,0.75)';
        ctx.beginPath();
        ctx.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

export function makeBloodSplatTexture(): THREE.CanvasTexture {
  const rng = mulberry32(666);
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);

      const blob = (x: number, y: number, r: number, alpha = 1) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(214,24,36,${alpha})`);
        g.addColorStop(0.72, `rgba(178,14,26,${alpha * 0.92})`);
        g.addColorStop(1, 'rgba(112,6,15,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };

      for (let i = 0; i < 14; i++) {
        const a = rng() * Math.PI * 2;
        const d = 30 + rng() * 135;
        blob(Math.cos(a) * d, Math.sin(a) * d, 18 + rng() * 46, 0.75 + rng() * 0.25);
      }
      blob(0, 0, 110, 0.95);

      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2;
        const inner = 80 + rng() * 90;
        const outer = inner + 20 + rng() * 80;
        ctx.strokeStyle = `rgba(162,10,22,${0.6 + rng() * 0.35})`;
        ctx.lineWidth = 2 + rng() * 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
        blob(Math.cos(a) * outer, Math.sin(a) * outer, 5 + rng() * 14, 0.9);
      }
    },
    { srgb: true },
  );
}

export function makeDotTexture(): THREE.CanvasTexture {
  return canvasTexture(
    64,
    64,
    (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    },
    { srgb: true },
  );
}

export function makeFlareTexture(): THREE.CanvasTexture {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.22, 'rgba(255,241,184,1)');
      g.addColorStop(0.45, 'rgba(255,188,76,0.85)');
      g.addColorStop(1, 'rgba(255,150,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 === 0 ? w * 0.47 : w * 0.19;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, 18);
      g2.addColorStop(0, 'rgba(255,255,255,1)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
    },
    { srgb: true },
  );
}

export function makeBannerTexture(primary: string, dark: string, label: string, accent: string): THREE.CanvasTexture {
  return canvasTexture(
    768,
    384,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, primary);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 12; i++) {
        ctx.fillRect(0, i * 40 + 8, w, 12);
      }

      ctx.strokeStyle = accent;
      ctx.lineWidth = 16;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 5;
      ctx.strokeRect(36, 36, w - 72, h - 72);

      // Snowflake emblems.
      const flake = (cx: number, cy: number, r: number, color: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = color;
        ctx.lineWidth = r * 0.14;
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -r);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.58);
          ctx.lineTo(r * 0.26, -r * 0.8);
          ctx.moveTo(0, -r * 0.58);
          ctx.lineTo(-r * 0.26, -r * 0.8);
          ctx.stroke();
        }
        ctx.restore();
      };
      flake(112, h / 2, 62, accent);
      flake(w - 112, h / 2, 62, accent);

      ctx.font = '900 128px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(3,15,35,0.55)';
      ctx.fillText(label, w / 2 + 6, h / 2 + 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, w / 2, h / 2 + 4);
    },
    { srgb: true },
  );
}

export function makeSoftCircleTexture(): THREE.CanvasTexture {
  return canvasTexture(
    128,
    128,
    (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    },
    { srgb: true },
  );
}

/** Dispose all geometries and materials reachable from a root. Textures are left to callers if shared. */
export function disposeObject(root: THREE.Object3D): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (seen.has(m)) continue;
      seen.add(m);
      const anyMat = m as THREE.Material & { map?: THREE.Texture | null };
      if (anyMat.map && !anyMat.map.userData?.shared) {
        // Only dispose textures created per-object (not the shared kit textures).
        if (!anyMat.map.userData?.keep) anyMat.map.dispose();
      }
      m.dispose();
    }
  });
}
