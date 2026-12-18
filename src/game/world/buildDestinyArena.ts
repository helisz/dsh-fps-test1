import * as THREE from 'three';
import { canvasTexture, mulberry32, standardMaterial } from '../artKit';
import { mergeGroupByMaterial } from '../meshBatch';
import { castsShadowAtTier } from '../geometryKit';
import { makeBox } from '../physics';
import type { RaySolid } from './buildItalianTown';
import {
  DESTINY_GATE,
  DESTINY_HALF,
  DESTINY_L_WALLS,
  DESTINY_PYLONS,
  DESTINY_RAISED_HEIGHT,
  DESTINY_RAISED_PLATFORMS,
} from './destinyArenaData';

export interface DestinyArenaBuildResult {
  gateBarrier: THREE.Mesh;
  gateBarrierMat: THREE.MeshBasicMaterial;
  conduitMat: THREE.MeshStandardMaterial;
  prismGroups: THREE.Group[];
  debrisGroup: THREE.Group;
  brazierLights: THREE.PointLight[];
  sky: THREE.Mesh;
  stars: THREE.Points;
}

const C = {
  acid: '#E2FF00',
  magenta: '#FF2A85',
  cyan: '#00F0FF',
  orange: '#FF5A00',
  concrete: '#d9dcda',
  carbon: '#1b2126',
  carbonMid: '#2a3239',
  anodized: '#6f7882',
  rock: '#46525a',
};

function panelTexture(base: string, joint: string, seed: number): THREE.CanvasTexture {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(seed);
      for (let i = 0; i < 16; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 28 + rng() * 90;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.strokeStyle = joint;
      ctx.lineWidth = 3;
      const cols = 4;
      const rows = 4;
      const cw = w / cols;
      const rh = h / rows;
      for (let c = 0; c <= cols; c++) {
        ctx.beginPath();
        ctx.moveTo(c * cw, 0);
        ctx.lineTo(c * cw, h);
        ctx.stroke();
      }
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * rh);
        ctx.lineTo(w, r * rh);
        ctx.stroke();
      }
      ctx.fillStyle = joint;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          for (const ox of [0.22, 0.78]) {
            for (const oy of [0.28, 0.72]) {
              ctx.beginPath();
              ctx.arc((c + ox) * cw, (r + oy) * rh, 2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    },
    { repeat: [3, 3], srgb: true, anisotropy: 4 },
  );
}

function carbonTexture(seed = 19): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#262d33';
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(seed);
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 1;
        const y = rng() * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (rng() - 0.5) * 4);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    },
    { repeat: [2, 2], srgb: true },
  );
}

function metalTexture(seed = 29): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#aab2b8';
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(seed);
      for (let i = 0; i < 140; i++) {
        const y = rng() * h;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(20,26,30,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (rng() - 0.5) * 3);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(12,18,22,0.6)';
      for (let x = 24; x < w; x += 64) for (let y = 24; y < h; y += 128) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [2, 2], srgb: true },
  );
}

function hazardTexture(color: string): THREE.CanvasTexture {
  return canvasTexture(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#14181b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = color;
      for (let i = -h; i < w + h; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, h);
        ctx.lineTo(i + 32, h);
        ctx.lineTo(i + 32 + h, 0);
        ctx.lineTo(i + h, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#14181b';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
    },
    { repeat: [2, 1], srgb: true },
  );
}

function snowTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8eff4';
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(8842);
      for (let i = 0; i < 24; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 18 + rng() * 40;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(130,154,172,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
    { repeat: [2, 2], srgb: true },
  );
}

function stencilTexture(text: string, color: string): THREE.CanvasTexture {
  return canvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.font = `900 ${text.length > 6 ? 132 : 200}px "Arial Black", Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 6);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(0, h * 0.35, w, 10);
      ctx.fillRect(0, h * 0.66, w, 10);
      ctx.fillRect(w * 0.32, 0, 8, h);
      ctx.fillRect(w * 0.68, 0, 8, h);
      ctx.globalCompositeOperation = 'source-over';
    },
    { srgb: true, anisotropy: 4 },
  );
}

function signTexture(title: string, sub: string, accent: string): THREE.CanvasTexture {
  return canvasTexture(
    512,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#101417';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = accent;
      ctx.fillRect(18, 18, 12, h - 36);
      ctx.fillStyle = accent;
      ctx.font = '900 66px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 48, h * 0.42);
      ctx.fillStyle = '#dfe8ee';
      ctx.font = '700 25px "IBM Plex Mono", "Courier New", monospace';
      ctx.fillText(sub, 50, h * 0.76);
      ctx.fillStyle = accent;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(w - 54 - i * 22, h / 2);
        ctx.rotate(-0.5);
        ctx.fillRect(-4, -30, 8, 60);
        ctx.restore();
      }
    },
    { srgb: true, anisotropy: 4 },
  );
}

function routeTexture(color: string, label: string, kind: 'arrow' | 'hazard' | 'tech' | 'ring'): THREE.CanvasTexture {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'ring') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.setLineDash([26, 20]);
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.font = '900 48px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h * 0.25);
        ctx.font = '700 24px "Courier New", monospace';
        ctx.fillText('SANCTUM // C-04', w / 2, h * 0.8);
      } else if (kind === 'hazard') {
        ctx.fillStyle = '#121619';
        ctx.fillRect(0, h * 0.25, w, h * 0.5);
        ctx.fillStyle = color;
        for (let i = -160; i < w + 160; i += 110) {
          ctx.beginPath();
          ctx.moveTo(i, h * 0.75);
          ctx.lineTo(i + 48, h * 0.75);
          ctx.lineTo(i + 48 + h * 0.5, h * 0.25);
          ctx.lineTo(i + h * 0.5, h * 0.25);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = color;
        ctx.font = '900 44px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h * 0.16);
      } else if (kind === 'tech') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 6;
        for (let i = 0; i <= 8; i++) {
          const p = (i / 8) * w;
          ctx.globalAlpha = i % 2 === 0 ? 0.95 : 0.45;
          ctx.beginPath();
          ctx.moveTo(p, 0);
          ctx.lineTo(p, h);
          ctx.moveTo(0, p);
          ctx.lineTo(w, p);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = 12;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = '#101619';
        ctx.fillRect(44, 50, 270, 72);
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.strokeRect(44, 50, 270, 72);
        ctx.fillStyle = color;
        ctx.font = '900 44px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 60, 88);
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(0, 14, w, 16);
        ctx.fillRect(0, h - 30, w, 16);
        for (let x = 0; x < w; x += 90) ctx.fillRect(x, h / 2 - 5, 48, 10);
        for (let i = 0; i < 2; i++) {
          const x = w * 0.5;
          const y = i === 0 ? h * 0.25 : h * 0.75;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(i === 0 ? -Math.PI / 2 : Math.PI / 2);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, -44);
          ctx.lineTo(34, 10);
          ctx.lineTo(12, 10);
          ctx.lineTo(12, 42);
          ctx.lineTo(-12, 42);
          ctx.lineTo(-12, 10);
          ctx.lineTo(-34, 10);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = color;
        ctx.font = '900 44px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h * 0.42);
      }
    },
    { srgb: true, anisotropy: 4 },
  );
}

function chamferedBlockGeometry(w: number, h: number, d: number, cut = 0.24): THREE.BufferGeometry {
  const c = Math.min(cut, w * 0.2, d * 0.2);
  const hw = w / 2;
  const hd = d / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -h / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeDaySkyTexture(): THREE.CanvasTexture {
  return canvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#6887a6');
      sky.addColorStop(0.32, '#8aa5be');
      sky.addColorStop(0.5, '#b6c9d8');
      sky.addColorStop(0.65, '#d3dee6');
      sky.addColorStop(0.8, '#c3d0da');
      sky.addColorStop(1, '#a9bac7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      // pale cold sun halo behind haze
      const sx = w * 0.68;
      const sy = h * 0.24;
      const sun = ctx.createRadialGradient(sx, sy, 2, sx, sy, 110);
      sun.addColorStop(0, 'rgba(245,250,255,0.75)');
      sun.addColorStop(0.2, 'rgba(235,244,252,0.25)');
      sun.addColorStop(1, 'rgba(235,244,252,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      // thin wind-driven cloud bands
      const rng = mulberry32(0x5a17c1);
      for (let i = 0; i < 26; i++) {
        const cx = rng() * w;
        const cy = h * (0.28 + rng() * 0.36);
        const rw = 60 + rng() * 140;
        const rh = 5 + rng() * 11;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw);
        g.addColorStop(0, `rgba(240,246,250,${0.12 + rng() * 0.16})`);
        g.addColorStop(1, 'rgba(240,246,250,0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, rh / rw);
        ctx.translate(-cx, -cy);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rw, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    { srgb: true },
  );
}

export function buildDestinyArena(
  scene: THREE.Scene,
  interiorBoxes: THREE.Box3[],
  raySolids: RaySolid[],
  boundaryBoxes: THREE.Box3[],
  track: <T extends THREE.Material>(mat: T) => T,
  makeRampGeo: (
    width: number,
    run: number,
    rise: number,
    capHigh?: boolean,
  ) => THREE.BufferGeometry,
): DestinyArenaBuildResult {
  type SurfaceKindLocal = 'wall' | 'pillar' | 'platform' | 'floor' | 'ramp';

  scene.background = new THREE.Color('#aabccb');
  scene.fog = new THREE.FogExp2(0xb2c4d1, 0.0048);

  // ---------------------------------------------------------------------------
  // Materials — cold Marathon concrete / carbon / anodized metal + neon accents
  // ---------------------------------------------------------------------------
  const mat = (
    tex: THREE.Texture | null,
    color: string,
    roughness: number,
    metalness: number,
    env = 0.85,
    extra: THREE.MeshStandardMaterialParameters = {},
  ): THREE.MeshStandardMaterial => {
    const m = track(
      standardMaterial(color, {
        map: tex ?? undefined,
        roughness,
        metalness,
        envMapIntensity: env,
        ...extra,
      }),
    ) as THREE.MeshStandardMaterial;
    m.userData.worldRealistic = true;
    return m;
  };
  const concreteTex = panelTexture(C.concrete, 'rgba(72,84,90,0.5)', 311);
  const concreteDimTex = panelTexture('#bcc4c7', 'rgba(58,68,74,0.55)', 317);
  const carbonTex = carbonTexture();
  const carbonMidTex = carbonTexture(33);
  const metalTex = metalTexture();
  const snowTex = snowTexture();
  const rockTex = panelTexture('#7f8a92', 'rgba(30,38,44,0.4)', 331);

  const concrete = mat(concreteTex, '#e3e5e1', 0.84, 0.04, 0.55);
  const concreteDim = mat(concreteDimTex, '#c5cbcc', 0.86, 0.05, 0.5);
  const carbon = mat(carbonTex, '#cfd4d8', 0.56, 0.4, 0.9);
  const carbonMid = mat(carbonMidTex, '#dfe3e6', 0.52, 0.46, 1.0);
  const anodized = mat(metalTex, '#d8dee3', 0.38, 0.78, 1.25);
  const metalDark = mat(metalTex, '#9aa4ac', 0.42, 0.72, 1.1);
  const rockMat = mat(rockTex, '#8e99a2', 0.94, 0.04, 0.35);
  const snowMat = mat(snowTex, '#eef4f8', 0.86, 0.0, 0.55, {
    emissive: new THREE.Color('#5d7388'),
    emissiveIntensity: 0.1,
  });
  const glass = track(
    new THREE.MeshStandardMaterial({
      color: '#0a1319',
      roughness: 0.08,
      metalness: 0.55,
      envMapIntensity: 1.7,
      emissive: new THREE.Color('#0c2b36'),
      emissiveIntensity: 0.35,
    }),
  ) as THREE.MeshStandardMaterial;
  glass.userData.worldRealistic = true;
  const neon = (color: string, intensity = 2.4): THREE.MeshStandardMaterial => {
    const m = track(
      new THREE.MeshStandardMaterial({
        color: '#0d1216',
        roughness: 0.28,
        metalness: 0.2,
        emissive: new THREE.Color(color),
        emissiveIntensity: intensity,
      }),
    ) as THREE.MeshStandardMaterial;
    m.userData.worldRealistic = true;
    return m;
  };
  const paint = (color: string, emissive = 0.3): THREE.MeshStandardMaterial => {
    const m = track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.08,
        emissive: new THREE.Color(color),
        emissiveIntensity: emissive,
      }),
    ) as THREE.MeshStandardMaterial;
    m.userData.worldRealistic = true;
    return m;
  };
  const hazard = (color: string): THREE.MeshStandardMaterial => {
    const m = track(
      standardMaterial('#ffffff', { map: hazardTexture(color), roughness: 0.62, metalness: 0.12, envMapIntensity: 0.6 }),
    ) as THREE.MeshStandardMaterial;
    m.userData.worldRealistic = true;
    return m;
  };
  const hot = (color: string, emissive: string, intensity = 1.8): THREE.MeshStandardMaterial => {
    const m = track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.28,
        metalness: 0.3,
        emissive: new THREE.Color(emissive),
        emissiveIntensity: intensity,
        envMapIntensity: 1.0,
      }),
    ) as THREE.MeshStandardMaterial;
    m.userData.worldRealistic = true;
    return m;
  };
  const neonAcid = neon(C.acid, 2.5);
  const neonMagenta = neon(C.magenta, 2.4);
  const neonCyan = neon(C.cyan, 2.4);
  const neonOrange = neon(C.orange, 2.5);
  const paintAcid = paint(C.acid, 0.32);
  const paintMagenta = paint(C.magenta, 0.32);
  const paintCyan = paint(C.cyan, 0.3);
  const hazardAcid = hazard(C.acid);
  const hazardOrange = hazard(C.orange);

  const conduitMat = track(
    new THREE.MeshStandardMaterial({
      color: '#3b2c17',
      roughness: 0.36,
      metalness: 0.45,
      emissive: new THREE.Color('#ffae28'),
      emissiveIntensity: 1.7,
      envMapIntensity: 0.9,
    }),
  ) as THREE.MeshStandardMaterial;
  conduitMat.userData.destinyConduit = true;
  conduitMat.userData.worldRealistic = true;

  const prismMat = hot('#1c2a0c', C.acid, 2.2);
  const barrierTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,240,255,0.16)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 4;
      for (let i = 0; i <= 8; i++) {
        const p = (i / 8) * w;
        ctx.globalAlpha = i % 2 === 0 ? 0.85 : 0.35;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, w - 12, h - 12);
    },
    { repeat: [2, 2], srgb: true },
  );
  const barrierMat = track(
    new THREE.MeshBasicMaterial({
      map: barrierTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  ) as THREE.MeshBasicMaterial;
  barrierMat.userData.worldRealistic = true;
  const flameMat = hot('#401a05', C.orange, 2.6);
  const exitDoorMat = track(
    new THREE.MeshBasicMaterial({
      map: canvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#151a1e';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = C.magenta;
          ctx.lineWidth = 8;
          ctx.strokeRect(8, 8, w - 16, h - 16);
          ctx.fillStyle = C.magenta;
          ctx.font = '900 44px "Arial Black", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('SEALED', w / 2, h * 0.46);
          ctx.fillStyle = C.cyan;
          ctx.font = '700 24px "Courier New", monospace';
          ctx.fillText('LOCKDOWN // 04', w / 2, h * 0.62);
          ctx.fillStyle = C.acid;
          for (let i = 0; i < 5; i++) ctx.fillRect(20, 24 + i * 44, 20, 8);
        },
        { srgb: true },
      ),
      transparent: false,
      toneMapped: true,
    }),
  ) as THREE.MeshBasicMaterial;
  exitDoorMat.userData.worldRealistic = true;

  // ---------------------------------------------------------------------------
  // Lighting: cold daylight, sharp shadows, neon wayfinding points
  // ---------------------------------------------------------------------------
  scene.add(new THREE.AmbientLight('#bdcddb', 0.44));
  scene.add(new THREE.HemisphereLight('#dce9f4', '#35414a', 0.88));
  const starlight = new THREE.DirectionalLight('#f0f6ff', 2.45);
  starlight.position.set(24, 44, 20);
  starlight.target.position.set(0, 0, 0);
  starlight.castShadow = true;
  starlight.shadow.mapSize.set(2048, 2048);
  const shadowCam = starlight.shadow.camera;
  shadowCam.left = -23;
  shadowCam.right = 23;
  shadowCam.top = 23;
  shadowCam.bottom = -23;
  shadowCam.near = 1;
  shadowCam.far = 90;
  starlight.shadow.bias = -0.0005;
  starlight.shadow.normalBias = 0.02;
  scene.add(starlight, starlight.target);
  const fill = new THREE.DirectionalLight('#6f9dc4', 0.3);
  fill.position.set(-18, 14, -20);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#9fe2ff', 0.24);
  rim.position.set(-16, 18, 18);
  scene.add(rim);

  const neonLight = (color: string, x: number, y: number, z: number, intensity: number, dist: number) => {
    const light = new THREE.PointLight(new THREE.Color(color), intensity, dist, 2);
    light.position.set(x, y, z);
    scene.add(light);
  };
  neonLight(C.acid, -12, 3.2, 17.4, 16, 16);
  neonLight(C.cyan, 0, 3.0, 0, 16, 18);
  neonLight(C.magenta, 11.5, 3.0, -11.5, 14, 16);
  neonLight(C.orange, 12.2, 3.4, 14.2, 10, 13);

  // ---------------------------------------------------------------------------
  // Sky dome, stars, floating concrete/metal debris
  // ---------------------------------------------------------------------------
  const skyTexture = makeDaySkyTexture();
  skyTexture.userData.disposeWithWorld = true;
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      color: new THREE.Color('#c7d6e2'),
    }),
  ) as THREE.MeshBasicMaterial;
  skyMat.userData.worldRealistic = true;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 16), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);

  const starPositions: number[] = [];
  const srng = mulberry32(0x57a45);
  for (let i = 0; i < 300; i++) {
    const theta = srng() * Math.PI * 2;
    const phi = Math.acos(1 - srng() * 1.5);
    const r = 90 + srng() * 110;
    starPositions.push(Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r + 18, Math.sin(phi) * Math.sin(theta) * r);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starMat = track(
    new THREE.PointsMaterial({
      color: '#e6f1ff',
      size: 0.75,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      fog: false,
    }),
  ) as THREE.PointsMaterial;
  starMat.userData.worldRealistic = true;
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  scene.add(stars);

  const debrisGroup = new THREE.Group();
  debrisGroup.name = 'DestinyFloatingRubble';
  const debrisData: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; spin: number }> = [];
  const drng = mulberry32(0xdeb715);
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + drng() * 0.35;
    const radius = 19.5 + drng() * 10.5;
    const sx = 0.55 + drng() * 1.6;
    const sy = 0.35 + drng() * 1.5;
    const sz = 0.5 + drng() * 1.5;
    const geo = i % 3 === 0
      ? chamferedBlockGeometry(sx, sy, sz, Math.min(sx, sz) * 0.22)
      : i % 3 === 1
        ? new THREE.BoxGeometry(sx * 1.8, sy * 0.28, sz * 0.42)
        : new THREE.DodecahedronGeometry(0.6 + drng() * 1.1, 0);
    const material = i % 4 === 0 ? concreteDim : i % 4 === 1 ? carbonMid : i % 4 === 2 ? anodized : rockMat;
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(Math.cos(angle) * radius, -5.5 + drng() * 15, Math.sin(angle) * radius);
    mesh.rotation.set(drng() * 3, drng() * 3, drng() * 3);
    mesh.castShadow = false;
    debrisGroup.add(mesh);
    debrisData.push({ mesh, baseY: mesh.position.y, phase: drng() * 10, spin: 0.05 + drng() * 0.15 });
  }
  debrisGroup.userData.debris = debrisData;
  scene.add(debrisGroup);

  // ---------------------------------------------------------------------------
  // Distant Marathon megastructure horizon + snow peaks
  // ---------------------------------------------------------------------------
  const sanctuary = new THREE.Group();
  sanctuary.name = 'DestinyDistantSanctuary';
  scene.add(sanctuary);
  const farConcrete = mat(panelTexture('#d3d8d8', 'rgba(80,94,104,0.35)', 411), '#dfe4e4', 0.9, 0.04, 0.35);
  const farCarbon = mat(carbonMidTex, '#a9b2b9', 0.62, 0.35, 0.5);
  const farNeonCyan = hot('#0c2228', C.cyan, 1.7);
  const farNeonMagenta = hot('#2a0c18', C.magenta, 1.6);
  const farNeonAcid = hot('#23280a', C.acid, 1.5);

  const farBox = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(chamferedBlockGeometry(w, h, d, Math.min(w, d) * 0.1), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, ry, rz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    sanctuary.add(mesh);
    return mesh;
  };
  const farRing = (material: THREE.Material, radius: number, tube: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 36), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = false;
    sanctuary.add(mesh);
    return mesh;
  };
  const farPeak = (x: number, z: number, radius: number, height: number, seed: number) => {
    const rng = mulberry32(seed);
    const sides = 6 + Math.floor(rng() * 3);
    const base = new THREE.Mesh(new THREE.ConeGeometry(radius, height, sides, 2), rockMat);
    base.position.set(x, height / 2 - 18, z);
    base.rotation.y = rng() * Math.PI;
    base.castShadow = false;
    sanctuary.add(base);
    const capH = height * 0.38;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.44, capH, sides, 1), snowMat);
    cap.position.set(x, height - capH / 2 - 18, z);
    cap.rotation.y = base.rotation.y;
    cap.castShadow = false;
    sanctuary.add(cap);
  };

  // Colossal central sanctum monolith (north).
  const templeZ = -118;
  farBox(farConcrete, 82, 14, 40, 0, -6, templeZ);
  farBox(farCarbon, 70, 16, 34, 0, 10, templeZ);
  farBox(farConcrete, 54, 18, 28, 0, 26, templeZ);
  farBox(farCarbon, 40, 16, 20, 0, 42, templeZ);
  farBox(farConcrete, 26, 20, 14, 0, 60, templeZ);
  farBox(farCarbon, 14, 34, 12, 0, 87, templeZ);
  farRing(farNeonCyan, 30, 1.2, 0, 70, templeZ + 4);
  farRing(farNeonAcid, 22, 0.5, 0, 70, templeZ + 4.8);
  farRing(farNeonMagenta, 16, 0.7, 0, 98, templeZ, Math.PI / 2);
  // vertical signal strips on the monolith
  farBox(farNeonCyan, 1.8, 38, 0.7, 0, 56, templeZ + 14.2);
  farBox(farNeonAcid, 0.8, 16, 0.7, -18, 30, templeZ + 14.2);
  farBox(farNeonMagenta, 0.8, 16, 0.7, 18, 30, templeZ + 14.2);

  // Flanking brutalist towers / gate pylons.
  for (const side of [-1, 1] as const) {
    farBox(farConcrete, 26, 40, 26, side * 62, 6, -112);
    farBox(farCarbon, 18, 20, 18, side * 62, 36, -112);
    farBox(farConcrete, 10, 18, 10, side * 62, 55, -112);
    farBox(side < 0 ? farNeonCyan : farNeonMagenta, 1.2, 26, 0.8, side * 62, 20, -98.8);
    farBox(farCarbon, 30, 5, 8, side * 35, 40, -112);
    farBox(farNeonAcid, 28, 0.5, 8.4, side * 35, 43, -112);
    // Shoulder monoliths closer in.
    farBox(farConcrete, 12, 34, 12, side * 34, -2, -86);
    farBox(farCarbon, 8, 12, 8, side * 34, 21, -86);
    farBox(side < 0 ? farNeonAcid : farNeonCyan, 0.8, 22, 0.7, side * 34, 4, -79.8);
  }

  // Outer horizon megastructure slabs / antenna towers.
  const farTowers: Array<[number, number, number, number]> = [
    [-118, -38, 30, 58], [118, -32, 32, 62], [-90, -92, 22, 44], [94, -86, 24, 48],
    [-112, 48, 26, 46], [114, 56, 28, 50], [-82, 98, 20, 38], [86, 104, 22, 42],
    [0, 118, 34, 46], [-46, 108, 18, 32], [48, 110, 20, 34],
  ];
  farTowers.forEach(([x, z, w, h], i) => {
    const baseY = -16;
    farBox(i % 2 === 0 ? farConcrete : farCarbon, w, h * 0.58, w * 0.82, x, baseY + h * 0.29, z);
    farBox(i % 2 === 0 ? farCarbon : farConcrete, w * 0.68, h * 0.28, w * 0.64, x, baseY + h * 0.72, z);
    farBox(farCarbon, w * 0.36, h * 0.2, w * 0.38, x, baseY + h * 0.95, z);
    const stripMat = i % 3 === 0 ? farNeonCyan : i % 3 === 1 ? farNeonMagenta : farNeonAcid;
    farBox(stripMat, Math.max(1.2, w * 0.07), h * 0.32, 0.8, x, baseY + h * 0.48, z + w * 0.43);
    farBox(farNeonAcid, 1.0, 22, 1.0, x, baseY + h + 11, z);
  });

  // Colossal southern gate frames behind the bridge.
  for (const side of [-1, 1] as const) {
    farBox(farConcrete, 20, 48, 20, side * 56, 10, 116);
    farBox(farCarbon, 14, 14, 14, side * 56, 40, 116);
    farBox(farNeonMagenta, 1.2, 28, 0.8, side * 56, 20, 105.8);
  }
  farBox(farCarbon, 116, 6, 10, 0, 40, 116);
  farBox(farNeonCyan, 78, 0.8, 10.4, 0, 43.4, 116);
  farRing(farNeonMagenta, 24, 1.0, 0, 58, 116);

  // Snow-capped alpine ring around the floating campus (cold atmosphere).
  const peaks: Array<[number, number, number, number]> = [
    [-95, -55, 28, 46], [-45, -95, 32, 52], [20, -105, 26, 44], [86, -80, 30, 48],
    [112, -14, 26, 42], [100, 52, 28, 46], [52, 108, 26, 40], [-16, 118, 30, 46],
    [-76, 92, 26, 42], [-112, 32, 28, 44], [-122, -18, 24, 36],
  ];
  peaks.forEach(([x, z, r, h], i) => farPeak(x, z, r, h, 900 + i * 13));

  // ---------------------------------------------------------------------------
  // Helpers: graphics/decals, geometry, collision registration
  // ---------------------------------------------------------------------------
  const signCache = new Map<string, THREE.MeshBasicMaterial>();
  const getSignMat = (title: string, sub: string, accent: string): THREE.MeshBasicMaterial => {
    const key = `${title}|${sub}|${accent}`;
    let m0 = signCache.get(key);
    if (!m0) {
      m0 = track(
        new THREE.MeshBasicMaterial({ map: signTexture(title, sub, accent), transparent: true, toneMapped: true }),
      ) as THREE.MeshBasicMaterial;
      m0.userData.worldRealistic = true;
      signCache.set(key, m0);
    }
    return m0;
  };
  const stencilCache = new Map<string, THREE.MeshBasicMaterial>();
  const getStencilMat = (text: string, color: string): THREE.MeshBasicMaterial => {
    const key = `${text}|${color}`;
    let m0 = stencilCache.get(key);
    if (!m0) {
      m0 = track(
        new THREE.MeshBasicMaterial({
          map: stencilTexture(text, color),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      ) as THREE.MeshBasicMaterial;
      m0.userData.worldRealistic = true;
      stencilCache.set(key, m0);
    }
    return m0;
  };
  const groundCache = new Map<string, THREE.MeshStandardMaterial>();
  const getGroundMat = (color: string, label: string, kind: 'arrow' | 'hazard' | 'tech' | 'ring'): THREE.MeshStandardMaterial => {
    const key = `${color}|${label}|${kind}`;
    let m0 = groundCache.get(key);
    if (!m0) {
      m0 = track(
        new THREE.MeshStandardMaterial({
          map: routeTexture(color, label, kind),
          transparent: true,
          roughness: 0.6,
          metalness: 0.08,
          emissive: new THREE.Color(color),
          emissiveIntensity: 0.28,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      ) as THREE.MeshStandardMaterial;
      m0.userData.worldRealistic = true;
      groundCache.set(key, m0);
    }
    return m0;
  };
  const addFloorDecal = (
    color: string,
    label: string,
    kind: 'arrow' | 'hazard' | 'tech' | 'ring',
    w: number,
    d: number,
    x: number,
    z: number,
    y = 0.022,
    rotY = 0,
  ): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), getGroundMat(color, label, kind));
    mesh.rotation.set(-Math.PI / 2, 0, rotY);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
  };
  const addWallSign = (title: string, sub: string, accent: string, w: number, h: number, x: number, y: number, z: number, face: 'n' | 's' | 'e' | 'w'): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), getSignMat(title, sub, accent));
    if (face === 's') { mesh.position.set(x, y, z + 0.025); mesh.rotation.y = 0; }
    else if (face === 'n') { mesh.position.set(x, y, z - 0.025); mesh.rotation.y = Math.PI; }
    else if (face === 'e') { mesh.position.set(x + 0.025, y, z); mesh.rotation.y = Math.PI / 2; }
    else { mesh.position.set(x - 0.025, y, z); mesh.rotation.y = -Math.PI / 2; }
    mesh.renderOrder = 3;
    scene.add(mesh);
  };
  const addStencil = (text: string, color: string, w: number, h: number, x: number, y: number, z: number, face: 'n' | 's' | 'e' | 'w'): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), getStencilMat(text, color));
    if (face === 's') { mesh.position.set(x, y, z + 0.03); mesh.rotation.y = 0; }
    else if (face === 'n') { mesh.position.set(x, y, z - 0.03); mesh.rotation.y = Math.PI; }
    else if (face === 'e') { mesh.position.set(x + 0.03, y, z); mesh.rotation.y = Math.PI / 2; }
    else { mesh.position.set(x - 0.03, y, z); mesh.rotation.y = -Math.PI / 2; }
    mesh.renderOrder = 3;
    scene.add(mesh);
  };

  const addMesh = (
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    shadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  const block = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, cut = 0.08): THREE.Mesh =>
    addMesh(chamferedBlockGeometry(w, h, d, Math.min(cut, w * 0.2, d * 0.2)), material, x, y, z, 0, ry, 0, true);
  const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, shadow = true): THREE.Mesh =>
    addMesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, rx, ry, rz, shadow);

  const addBoxCollider = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    kind: SurfaceKindLocal,
    opts: { ray?: boolean; boundary?: boolean; fullHeight?: boolean } = {},
  ) => {
    const minX = cx - sx / 2;
    const maxX = cx + sx / 2;
    const minZ = cz - sz / 2;
    const maxZ = cz + sz / 2;
    const boxCol = makeBox(minX, maxX, cy - sy / 2, cy + sy / 2, minZ, maxZ);
    interiorBoxes.push(boxCol);
    if (opts.boundary) {
      boundaryBoxes.push(
        opts.fullHeight ? makeBox(minX, maxX, 0, 4.5, minZ, maxZ) : boxCol.clone(),
      );
    }
    if (opts.ray !== false) {
      raySolids.push({ box: opts.fullHeight ? makeBox(minX, maxX, 0, sy, minZ, maxZ) : boxCol, kind });
    }
    return boxCol;
  };

  const addWallMesh = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    material: THREE.Material,
    collider = true,
    kind: SurfaceKindLocal = 'wall',
    shape: 'chamfer' | 'box' = 'chamfer',
  ) => {
    const mesh = shape === 'box'
      ? addMesh(new THREE.BoxGeometry(sx, sy, sz), material, cx, cy, cz)
      : block(material, sx, sy, sz, cx, cy, cz, 0, Math.min(0.12, Math.min(sx, sz) * 0.22));
    mesh.castShadow = castsShadowAtTier(Math.min(sx, sy, sz), true);
    mesh.receiveShadow = true;
    if (collider) addBoxCollider(cx, cy, cz, sx, sy, sz, kind);
    return mesh;
  };

  // ---------------------------------------------------------------------------
  // Main floating platform, entrance bridge, truss underbelly
  // ---------------------------------------------------------------------------
  const deck = block(concrete, DESTINY_HALF * 2, 0.26, DESTINY_HALF * 2, 0, -0.13, 0, 0, 0.22);
  deck.receiveShadow = true;
  // Carbon perimeter inlay on deck surface.
  for (const side of [-1, 1] as const) {
    box(carbon, DESTINY_HALF * 2 - 0.9, 0.035, 0.62, 0, 0.017, side * (DESTINY_HALF - 0.48), 0, 0, 0, false);
    box(carbon, 0.62, 0.035, DESTINY_HALF * 2 - 0.9, side * (DESTINY_HALF - 0.48), 0.017, 0, 0, 0, 0, false);
  }
  // Underbelly: carbon core, structural steel trusses and hanging conduit clusters.
  block(carbonMid, DESTINY_HALF * 2 - 1.8, 2.0, DESTINY_HALF * 2 - 1.8, 0, -1.26, 0, 0, 0.28);
  block(carbon, DESTINY_HALF * 2 - 5.4, 1.3, DESTINY_HALF * 2 - 5.4, 0, -2.9, 0, 0.2, 0.3);
  for (const side of [-1, 1] as const) {
    box(anodized, DESTINY_HALF * 2 - 2.4, 0.32, 0.38, 0, -1.7, side * (DESTINY_HALF - 1.5));
    box(metalDark, 0.38, 0.38, DESTINY_HALF * 2 - 2.4, side * (DESTINY_HALF - 1.5), -1.7, 0);
    for (let i = -12; i <= 12; i += 6) {
      box(carbon, 0.32, 0.32, 0.32, i, -2.2, side * (DESTINY_HALF - 2.1));
      box(carbon, 0.32, 0.32, 0.32, side * (DESTINY_HALF - 2.1), -2.2, i);
    }
  }
  // Exposed diagonal braces under rim.
  for (let x = -12; x <= 12; x += 6) {
    for (const side of [-1, 1] as const) {
      box(anodized, 0.16, 0.16, 4.6, x, -1.0, side * (DESTINY_HALF - 2.6), 0.62, 0, 0);
    }
  }
  // Hanging heavy pipes and cable bundles beneath the deck corners.
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const px = sx * 12.5;
      const pz = sz * 11.6;
      addMesh(new THREE.CylinderGeometry(0.34, 0.34, 3.4, 12), metalDark, px, -3.1, pz);
      addMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.22, 12), anodized, px, -1.65, pz);
      box(hazardOrange, 0.92, 0.14, 0.92, px, -2.5, pz);
    }
  }

  const bridge = DESTINY_GATE.bridge;
  const bridgeWidth = bridge.maxX - bridge.minX;
  const bridgeDepth = bridge.maxZ - bridge.minZ;
  const bridgeCx = (bridge.minX + bridge.maxX) / 2;
  const bridgeCz = (bridge.minZ + bridge.maxZ) / 2;
  const bridgeMesh = block(concreteDim, bridgeWidth, 0.32, bridgeDepth, bridgeCx, -0.16, bridgeCz, 0, 0.12);
  bridgeMesh.receiveShadow = true;
  // Bridge carbon edge strips + center guide.
  for (const sx of [-1, 1] as const) {
    box(carbon, 0.42, 0.04, bridgeDepth - 0.2, bridgeCx + sx * (bridgeWidth / 2 - 0.38), 0.018, bridgeCz, 0, 0, 0, false);
  }
  box(hazardAcid, bridgeWidth - 1.3, 0.035, 0.42, bridgeCx, 0.02, bridgeCz - 0.1, 0, 0, 0, false);
  block(carbonMid, bridgeWidth - 0.5, 1.35, bridgeDepth - 0.6, bridgeCx, -1.0, bridgeCz, 0, 0.18);
  for (const sx of [-1, 1] as const) {
    box(anodized, 0.2, 0.2, bridgeDepth, bridgeCx + sx * (bridgeWidth / 2 - 0.7), -1.5, bridgeCz);
  }

  // ---------------------------------------------------------------------------
  // Perimeter parapets (collision identical to spec, crisp brutalist modules)
  // ---------------------------------------------------------------------------
  const parng = mulberry32(0xde57a17);
  const addParapetRun = (x1: number, z1: number, x2: number, z2: number) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const segments = Math.max(1, Math.round(length / 2));
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const cx = x1 + (x2 - x1) * ((t0 + t1) / 2);
      const cz = z1 + (z2 - z1) * ((t0 + t1) / 2);
      const segLen = length / segments;
      const h = 0.72 + parng() * 0.5;
      const sx = alongX ? segLen : 0.55;
      const sz = alongX ? 0.55 : segLen;
      const meshMat = i % 4 === 0 ? carbon : i % 4 === 1 ? concreteDim : concrete;
      const mesh = block(meshMat, sx - 0.04, h, sz - 0.04, cx, h / 2, cz, 0, Math.min(0.09, segLen * 0.06));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // carbon coping + accent strip flush on top
      box(carbon, alongX ? segLen - 0.08 : 0.62, 0.16, alongX ? 0.62 : segLen - 0.08, cx, h + 0.08, cz);
      if (i % 3 === 0) {
        box(i % 6 === 0 ? neonCyan : paintAcid, alongX ? segLen * 0.45 : 0.62, 0.055, alongX ? 0.62 : segLen * 0.45, alongX ? cx - segLen * 0.2 : cx, h - 0.16, alongX ? cz : cz - segLen * 0.2, 0, 0, 0, false);
      }
      if (i % 5 === 0) {
        box(hazardOrange, alongX ? segLen * 0.6 : 0.58, 0.14, alongX ? 0.58 : segLen * 0.6, cx, 0.2, cz);
      }
      const boxCol = makeBox(cx - sx / 2, cx + sx / 2, 0, 4.2, cz - sz / 2, cz + sz / 2);
      interiorBoxes.push(boxCol);
      boundaryBoxes.push(boxCol);
      raySolids.push({
        box: makeBox(cx - sx / 2, cx + sx / 2, 0, h, cz - sz / 2, cz + sz / 2),
        kind: 'wall',
      });
    }
  };
  const H = DESTINY_HALF;
  addParapetRun(-H, H, DESTINY_GATE.minX - 0.35, H);
  addParapetRun(DESTINY_GATE.maxX + 0.35, H, H, H);
  addParapetRun(-H, -H, H, -H);
  addParapetRun(-H, -H, -H, H);
  addParapetRun(H, -H, H, H);

  // Bridge railings + back stop (colliders full height 4m as specified).
  for (const side of [bridge.minX, bridge.maxX]) {
    const rail = block(concreteDim, 0.28, 0.96, bridgeDepth, side, 0.48, bridgeCz, 0, 0.08);
    rail.castShadow = true;
    box(carbon, 0.34, 0.16, bridgeDepth, side, 1.02, bridgeCz);
    const innerSide = side < bridgeCx ? 1 : -1;
    box(neonMagenta, 0.05, 0.07, bridgeDepth - 0.5, side + innerSide * 0.15, 0.86, bridgeCz, 0, 0, 0, false);
    // hazard base strip on deck side
    box(hazardOrange, 0.05, 0.17, bridgeDepth - 0.4, side + innerSide * 0.15, 0.12, bridgeCz);
    addBoxCollider(side, 2.0, bridgeCz, 0.28, 4.0, bridgeDepth, 'wall', { boundary: true, fullHeight: true });
  }
  block(concreteDim, bridgeWidth, 1.16, 0.35, bridgeCx, 0.58, bridge.maxZ + 0.15, 0, 0.08);
  box(carbon, bridgeWidth, 0.2, 0.42, bridgeCx, 1.2, bridge.maxZ + 0.15);
  addStencil('A-01', C.acid, 2.4, 0.95, bridgeCx, 0.66, bridge.maxZ + 0.33, 's');
  addBoxCollider(bridgeCx, 2.0, bridge.maxZ + 0.15, bridgeWidth, 4.0, 0.35, 'wall', {
    boundary: true,
    fullHeight: true,
  });

  // Decorative sentinel pylons outside bridge rails (no overlap with walkable deck).
  for (const side of [bridge.minX - 0.85, bridge.maxX + 0.85]) {
    block(concrete, 0.75, 2.6, 0.75, side, 1.3, bridge.maxZ - 0.5, 0, 0.12);
    box(carbon, 0.85, 0.22, 0.85, side, 2.66, bridge.maxZ - 0.5);
    box(side < bridgeCx ? neonCyan : neonMagenta, 0.82, 0.07, 0.82, side, 2.2, bridge.maxZ - 0.5, 0, 0, 0, false);
  }

  // ---------------------------------------------------------------------------
  // Gate arch, brazier beacons, energy barrier, sealed exit blast door
  // ---------------------------------------------------------------------------
  const brazierLights: THREE.PointLight[] = [];
  const addBrazier = (x: number, y: number, z: number, scale = 1, withLight = true) => {
    // Marathon industrial signal beacon (replaces fantasy brazier bowl).
    const base = block(carbon, 0.46 * scale, 0.26 * scale, 0.46 * scale, x, y, z, 0, 0.08);
    base.castShadow = true;
    addMesh(new THREE.CylinderGeometry(0.17 * scale, 0.23 * scale, 0.46 * scale, 8), anodized, x, y + 0.35 * scale, z);
    addMesh(new THREE.CylinderGeometry(0.19 * scale, 0.15 * scale, 0.28 * scale, 8), flameMat, x, y + 0.72 * scale, z, 0, 0, 0, false);
    addMesh(new THREE.TorusGeometry(0.22 * scale, 0.035 * scale, 5, 14), neonOrange, x, y + 0.58 * scale, z, Math.PI / 2, 0, 0, false);
    if (withLight) {
      const light = new THREE.PointLight('#ff9a3c', 4.5, 9, 2);
      light.position.set(x, y + 0.7 * scale, z);
      scene.add(light);
      brazierLights.push(light);
    }
  };

  const gateZ = DESTINY_GATE.z;
  for (const x of [DESTINY_GATE.minX - 0.45, DESTINY_GATE.maxX + 0.45]) {
    const pillar = addWallMesh(x, 2.1, gateZ + 0.2, 0.9, 4.2, 0.95, concreteDim, true, 'wall');
    pillar.receiveShadow = true;
    addWallMesh(x, 0.22, gateZ + 0.2, 1.14, 0.44, 1.18, carbon, false, 'wall', 'box');
    addWallMesh(x, 4.25, gateZ + 0.2, 1.15, 0.35, 1.15, carbon, false, 'wall', 'box');
    // vertical neon edge strips on gate pillars
    box(neonAcid, 0.07, 3.4, 0.08, x + (x < -12 ? 0.49 : -0.49), 2.25, gateZ + 0.68, 0, 0, 0, false);
    box(hazardOrange, 0.94, 0.34, 0.99, x, 1.05, gateZ + 0.2);
    addBrazier(x, 4.7, gateZ + 0.2, 0.95, true);
  }
  addWallMesh((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 4.45, gateZ + 0.2, 6.2, 0.55, 1.0, carbon, false, 'wall', 'box');
  addWallMesh((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 4.82, gateZ + 0.2, 4.4, 0.3, 1.15, concrete, false, 'wall', 'box');
  box(neonCyan, 4.8, 0.07, 0.08, -12, 4.86, gateZ + 0.79, 0, 0, 0, false);
  addWallSign('SANCTUM GATE', 'ENTRY 01 // AUTHORIZED UNITS', C.acid, 3.7, 1.15, -12, 4.46, gateZ + 0.72, 's');

  const gateBarrier = new THREE.Mesh(
    new THREE.PlaneGeometry(DESTINY_GATE.maxX - DESTINY_GATE.minX - 0.2, 3.6),
    barrierMat,
  );
  gateBarrier.position.set((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 1.9, gateZ - 0.05);
  gateBarrier.visible = false;
  gateBarrier.renderOrder = 4;
  scene.add(gateBarrier);

  // Sealed exit blast door (south-east corner).
  const exitX = 12.2;
  for (const x of [exitX - 1.45, exitX + 1.45]) {
    addWallMesh(x, 1.75, gateZ - 0.42, 0.62, 3.5, 0.7, carbonMid, true, 'wall', 'chamfer');
    addWallMesh(x, 0.16, gateZ - 0.42, 0.78, 0.32, 0.86, concrete, false, 'wall', 'box');
    addWallMesh(x, 3.42, gateZ - 0.42, 0.74, 0.26, 0.82, concrete, false, 'wall', 'box');
    box(neonMagenta, 0.06, 2.9, 0.08, x + (x < exitX ? 0.33 : -0.33), 1.8, gateZ - 0.07, 0, 0, 0, false);
  }
  addWallMesh(exitX, 3.7, gateZ - 0.42, 4.1, 0.55, 0.85, concrete, false, 'wall', 'box');
  addWallMesh(exitX, 3.94, gateZ - 0.42, 0.72, 0.42, 0.95, carbon, false, 'wall', 'box');
  addWallMesh(exitX, 1.65, gateZ - 0.13, 2.42, 3.3, 0.16, carbon, false, 'wall', 'box');
  const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.15), exitDoorMat);
  exitDoor.position.set(exitX, 1.65, gateZ - 0.04);
  scene.add(exitDoor);
  addWallSign('LOCKDOWN', 'EXIT SEALED // C-04', C.magenta, 2.5, 0.78, exitX, 3.72, gateZ + 0.03, 's');

  // ---------------------------------------------------------------------------
  // Central sanctum pad, neon rings and conduit array
  // ---------------------------------------------------------------------------
  addMesh(new THREE.CylinderGeometry(5.5, 5.6, 0.08, 24), carbonMid, 0, 0.04, 0);
  box(concrete, 9.8, 0.04, 0.42, 0, 0.02, 0, 0, 0, 0, false);
  box(concrete, 0.42, 0.04, 9.8, 0, 0.02, 0, 0, 0, 0, false);
  addFloorDecal(C.magenta, 'C-04', 'ring', 13.2, 13.2, 0, 0, 0.085);
  addFloorDecal(C.cyan, 'SANCTUM', 'tech', 4.0, 4.0, 0, 0, 0.09);
  addMesh(new THREE.TorusGeometry(5.1, 0.08, 6, 36), neonCyan, 0, 0.11, 0, Math.PI / 2, 0, 0, false);
  addMesh(new THREE.TorusGeometry(3.9, 0.05, 6, 30), neonMagenta, 0, 0.12, 0, Math.PI / 2, 0, 0, false);
  addMesh(new THREE.TorusGeometry(2.7, 0.07, 6, 28), conduitMat, 0, 0.115, 0, Math.PI / 2, 0, 0, false);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(i % 2 === 0 ? neonCyan : paintAcid, 0.22, 0.05, 1.3, Math.cos(a) * 4.55, 0.095, Math.sin(a) * 4.55, 0, -a, 0, false);
  }

  for (const dir of [
    { x: 1, z: 0, len: 9 },
    { x: -1, z: 0, len: 9 },
    { x: 0, z: 1, len: 9 },
    { x: 0, z: -1, len: 9 },
  ]) {
    const conduit = box(
      conduitMat,
      dir.x !== 0 ? dir.len : 0.5,
      0.045,
      dir.z !== 0 ? dir.len : 0.5,
      (dir.x * dir.len) / 2,
      0.1,
      (dir.z * dir.len) / 2,
      0,
      0,
      0,
      false,
    );
    conduit.receiveShadow = false;
    // dark carbon housing channel beneath/around each conduit
    box(carbon, dir.x !== 0 ? dir.len : 0.78, 0.028, dir.z !== 0 ? dir.len : 0.78, (dir.x * dir.len) / 2, 0.075, (dir.z * dir.len) / 2, 0, 0, 0, false);
  }

  // ---------------------------------------------------------------------------
  // Energy prism pylons (4 cardinal points)
  // ---------------------------------------------------------------------------
  const prismGroups: THREE.Group[] = [];
  for (const pylon of DESTINY_PYLONS) {
    const base = addWallMesh(pylon.x, 0.36, pylon.z, 1.3, 0.72, 1.3, concreteDim, true, 'pillar');
    base.receiveShadow = true;
    box(carbon, 1.42, 0.14, 1.42, pylon.x, 0.74, pylon.z);
    box(hazardAcid, 1.34, 0.12, 1.34, pylon.x, 0.28, pylon.z);
    box(conduitMat, 1.2, 0.06, 1.2, pylon.x, 0.8, pylon.z, 0, 0, 0, false);
    addMesh(new THREE.TorusGeometry(0.58, 0.055, 6, 20), neonCyan, pylon.x, 1.02, pylon.z, Math.PI / 2, 0, 0, false);
    const group = new THREE.Group();
    group.position.set(pylon.x, 1.5, pylon.z);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), prismMat);
    crystal.scale.set(0.85, 1.7, 0.85);
    crystal.castShadow = true;
    group.add(crystal);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), neonCyan);
    inner.scale.set(0.8, 1.5, 0.8);
    group.add(inner);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 5, 20), neonMagenta);
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    scene.add(group);
    prismGroups.push(group);
  }

  // ---------------------------------------------------------------------------
  // Four L-shaped low cover walls (exact colliders)
  // ---------------------------------------------------------------------------
  const L_HEIGHT = 1.15;
  for (const wall of DESTINY_L_WALLS) {
    const horizontal = block(concreteDim, 3.2, L_HEIGHT, 0.55, wall.x, L_HEIGHT / 2, wall.z, 0, 0.1);
    horizontal.castShadow = true;
    horizontal.receiveShadow = true;
    box(carbon, 3.24, 0.14, 0.59, wall.x, L_HEIGHT - 0.07, wall.z);
    box(wall.sx < 0 ? neonCyan : neonMagenta, 3.0, 0.06, 0.59, wall.x, 0.42, wall.z, 0, 0, 0, false);
    box(hazardOrange, 3.24, 0.16, 0.59, wall.x, 0.12, wall.z);
    addBoxCollider(wall.x, L_HEIGHT / 2, wall.z, 3.2, L_HEIGHT, 0.55, 'wall');

    const vx = wall.x + wall.sx * 1.325;
    const vz = wall.z + wall.sz * 1.0;
    const vertical = block(concreteDim, 0.55, L_HEIGHT, 2.55, vx, L_HEIGHT / 2, vz, 0, 0.1);
    vertical.castShadow = true;
    vertical.receiveShadow = true;
    box(carbon, 0.59, 0.14, 2.59, vx, L_HEIGHT - 0.07, vz);
    box(wall.sz < 0 ? paintCyan : paintMagenta, 0.59, 0.06, 2.3, vx, 0.42, vz, 0, 0, 0, false);
    box(hazardOrange, 0.59, 0.16, 2.59, vx, 0.12, vz);
    addBoxCollider(vx, L_HEIGHT / 2, vz, 0.55, L_HEIGHT, 2.55, 'wall');

    // clean chamfered cap block within footprint (visual only, above wall)
    block(carbon, 0.74, 0.16, 0.74, vx, L_HEIGHT + 0.08, vz, 0.2, 0.1);
    addStencil(wall.x < 0 ? 'C-04' : '04', wall.sx < 0 ? C.cyan : C.magenta, 1.5, 0.46, vx + (vx > 0 ? -0.285 : 0.285), 0.8, vz, vx > 0 ? 'w' : 'e');
  }

  // ---------------------------------------------------------------------------
  // Scattered broken brutalist columns (exact colliders)
  // ---------------------------------------------------------------------------
  const pillarSpots: Array<[number, number, number]> = [
    [-13.4, 11.2, 2.7],
    [13.4, 11.2, 3.1],
    [-12.9, -1.7, 2.4],
    [12.9, -1.7, 2.8],
    [-4.6, 13.4, 2.2],
    [4.6, 13.4, 2.5],
  ];
  pillarSpots.forEach(([x, z, h], idx) => {
    const shaft = addMesh(new THREE.CylinderGeometry(0.5, 0.62, h, 8), idx % 2 === 0 ? concreteDim : concrete, x, h / 2, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    box(carbon, 1.14, 0.2, 1.14, x, 0.1, z);
    box(hazardOrange, 1.12, 0.15, 1.12, x, 0.36, z);
    box(idx % 2 === 0 ? neonCyan : neonMagenta, 1.08, 0.06, 1.08, x, h * 0.78, z, 0, 0, 0, false);
    box(carbon, 1.08, 0.16, 1.08, x, h - 0.08, z);
    // chamfered cap slightly rotated but kept within 1.15 collider footprint
    block(carbonMid, 0.95, 0.24, 0.86, x, h + 0.18, z, idx * 0.35, 0.1);
    box(anodized, 0.08, 0.5, 0.08, x + 0.22, h + 0.48, z - 0.12);
    addBoxCollider(x, h / 2, z, 1.15, h, 1.15, 'pillar');
  });

  // ---------------------------------------------------------------------------
  // Raised platforms with concrete ramps and neon edge lighting
  // ---------------------------------------------------------------------------
  DESTINY_RAISED_PLATFORMS.forEach((platform, pIdx) => {
    const width = platform.maxX - platform.minX;
    const depth = platform.maxZ - platform.minZ;
    const cx = (platform.minX + platform.maxX) / 2;
    const cz = (platform.minZ + platform.maxZ) / 2;
    const accent = pIdx === 0 ? neonCyan : neonMagenta;
    const slab = block(concreteDim, width, DESTINY_RAISED_HEIGHT, depth, cx, DESTINY_RAISED_HEIGHT / 2, cz, 0, 0.22);
    slab.castShadow = true;
    slab.receiveShadow = true;
    // carbon perimeter frame and top trim (visual only, flush)
    box(carbon, width, 0.2, 0.4, cx, DESTINY_RAISED_HEIGHT - 0.1, platform.minZ + 0.22);
    box(carbon, width, 0.2, 0.4, cx, DESTINY_RAISED_HEIGHT - 0.1, platform.maxZ - 0.22);
    box(accent, width - 0.5, 0.055, 0.12, cx, DESTINY_RAISED_HEIGHT + 0.03, platform.maxZ - 0.38, 0, 0, 0, false);
    box(accent, 0.12, 0.055, depth - 0.5, pIdx === 0 ? platform.maxX - 0.38 : platform.minX + 0.38, DESTINY_RAISED_HEIGHT + 0.03, cz, 0, 0, 0, false);
    box(hazardAcid, width - 0.6, 0.16, 0.36, cx, 0.2, platform.minZ + 0.2);
    box(hazardOrange, width - 0.6, 0.16, 0.36, cx, 0.2, platform.maxZ - 0.2);
    // under-deck steel supports visible from the arena floor
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        box(anodized, 0.22, DESTINY_RAISED_HEIGHT - 0.1, 0.22, cx + sx * (width / 2 - 0.5), (DESTINY_RAISED_HEIGHT - 0.1) / 2, cz + sz * (depth / 2 - 0.5));
      }
    }
    // conduit strip on platform face
    box(conduitMat, width * 0.55, 0.16, 0.08, cx, 0.5, platform.maxZ + 0.03, 0, 0, 0, false);
    addFloorDecal(accent === neonCyan ? C.cyan : C.magenta, pIdx === 0 ? 'LEFT' : 'RIGHT', 'tech', 2.6, 2.6, cx, cz, DESTINY_RAISED_HEIGHT + 0.028);

    raySolids.push({
      box: makeBox(platform.minX, platform.maxX, 0, DESTINY_RAISED_HEIGHT, platform.minZ, platform.maxZ),
      kind: 'platform',
    });

    const ramp = platform.ramp;
    const rampW = ramp.maxX - ramp.minX;
    const rampRun = ramp.maxZ - ramp.minZ;
    const rampCx = (ramp.minX + ramp.maxX) / 2;
    const rampCz = (ramp.minZ + ramp.maxZ) / 2;
    const rampGeo = makeRampGeo(rampW, rampRun, DESTINY_RAISED_HEIGHT, false);
    const rampMesh = addMesh(rampGeo, concreteDim, rampCx, DESTINY_RAISED_HEIGHT / 2, rampCz);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    const slope = DESTINY_RAISED_HEIGHT / rampRun;
    const slopeAngle = Math.atan(slope);
    const normalY = 1 / Math.sqrt(1 + slope * slope);
    const normalZ = slope * normalY;
    const steps = 9;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const zLocal = rampRun / 2 - t * rampRun;
      const offset = 0.04 / 2 + 0.004;
      const strip = addMesh(
        new THREE.BoxGeometry(rampW - 0.22, 0.028, 0.12),
        i % 2 === 0 ? carbon : anodized,
        0,
        -slope * zLocal + normalY * offset,
        zLocal + normalZ * offset,
        slopeAngle,
        0,
        0,
      );
      strip.receiveShadow = true;
      rampMesh.add(strip);
    }
    for (const sx of [-1, 1] as const) {
      // flush neon line strips following the ramp slope (parented to the ramp mesh)
      const strip = addMesh(new THREE.BoxGeometry(0.09, 0.035, rampRun - 0.4), accent, 0, 0, 0, slopeAngle, 0, 0, false);
      strip.position.set(sx * (rampW / 2 - 0.22), normalY * 0.06, normalZ * 0.06);
      rampMesh.add(strip);
    }
  });

  // Two signal beacons on the upper-right platform (emissive only).
  addBrazier(9.2, DESTINY_RAISED_HEIGHT + 0.12, -14.2, 1.0, false);
  addBrazier(13.8, DESTINY_RAISED_HEIGHT + 0.12, -14.2, 1.0, false);

  // North arch on the upper-left platform (exact colliders).
  const northArchX = -11.5;
  const northArchZ = -14.1;
  for (const x of [northArchX - 1.55, northArchX + 1.55]) {
    addWallMesh(x, DESTINY_RAISED_HEIGHT + 1.55, northArchZ, 0.55, 3.1, 0.55, carbonMid, true, 'pillar');
    addWallMesh(x, DESTINY_RAISED_HEIGHT + 3.15, northArchZ, 0.75, 0.24, 0.75, concrete, false, 'wall', 'box');
    box(neonCyan, 0.08, 2.6, 0.08, x + (x < northArchX ? 0.32 : -0.32), DESTINY_RAISED_HEIGHT + 1.55, northArchZ + 0.31, 0, 0, 0, false);
  }
  addWallMesh(northArchX, DESTINY_RAISED_HEIGHT + 3.35, northArchZ, 4.1, 0.5, 0.68, carbon, false, 'wall', 'box');
  box(neonAcid, 3.6, 0.06, 0.05, northArchX, DESTINY_RAISED_HEIGHT + 3.38, northArchZ - 0.37, 0, 0, 0, false);
  addWallSign('SECTOR 04', 'NORTH ARCH // C-04', C.cyan, 2.6, 0.82, northArchX, DESTINY_RAISED_HEIGHT + 3.35, northArchZ + 0.37, 's');

  // ---------------------------------------------------------------------------
  // Ground wayfinding / stencils / perimeter graphics
  // ---------------------------------------------------------------------------
  addFloorDecal(C.acid, 'A-01 EVAC', 'arrow', 3.4, 8.6, -12, 10.6, 0.026);
  addFloorDecal(C.acid, 'EVAC', 'arrow', 2.6, 6.0, -8.6, 2.6, 0.026);
  addFloorDecal(C.cyan, 'LAB 04', 'tech', 3.4, 3.4, 10.8, 10.4, 0.026);
  addFloorDecal(C.magenta, 'HOT ZONE', 'hazard', 4.8, 3.4, 8.4, 11.4, 0.026);
  addFloorDecal(C.cyan, 'C-04', 'tech', 3.2, 3.2, -11.8, -4.8, 0.026);
  addFloorDecal(C.orange, 'CAUTION', 'hazard', 3.4, 3.4, 11.6, -4.6, 0.026);
  addFloorDecal(C.magenta, 'DANGER', 'hazard', 3.8, 3.0, 0, 13.2, 0.026);
  addFloorDecal(C.acid, 'SANCTUM', 'arrow', 3.4, 5.0, 0, -12.6, 0.026);
  // Large signs mounted on actual solid surfaces: raised platform front / side faces.
  addWallSign('SECTOR 04', 'SANCTUM TEST RANGE // LOCKDOWN', C.acid, 4.8, 1.25, -8.0 + 0.026, 1.02, -11.5, 'e');
  addWallSign('SANCTUM LAB', 'C-04 // HIGH-RISK TEST CELL', C.cyan, 4.8, 1.25, 8.0 - 0.026, 1.02, -11.5, 'w');
  addWallSign('CAUTION', 'LIVE TEST ZONE // KEEP CLEAR', C.orange, 4.4, 0.95, -11.5, 1.02, -8.0 + 0.026, 's');
  addWallSign('EVAC', 'ROUTE A-01', C.acid, 4.4, 0.95, 11.5, 1.02, -8.0 + 0.026, 's');

  // Outer edge catwalks/trusses (outside playable footprint, visual only)
  for (const side of [-1, 1] as const) {
    for (let i = -12; i <= 12; i += 6) {
      box(anodized, 0.2, 0.2, 0.2, i, 0.1, side * (H + 0.55));
      box(metalDark, 0.16, 0.16, 1.2, i, 0.5, side * (H + 0.35), 0.3, 0, 0);
    }
    box(carbon, DESTINY_HALF * 2 + 0.6, 0.14, 0.7, 0, 0.06, side * (H + 0.78));
    box(neonCyan, DESTINY_HALF * 2 - 1, 0.05, 0.09, 0, 0.15, side * (H + 0.78), 0, 0, 0, false);
  }

  // ---------------------------------------------------------------------------
  // Batch static architecture, preserve dynamic handles & authored materials
  // ---------------------------------------------------------------------------
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mm of mats) mm.userData.worldRealistic = true;
  });

  const dynamicSet = new Set<THREE.Object3D>([
    sky,
    stars,
    debrisGroup,
    gateBarrier,
    exitDoor,
    ...prismGroups,
  ]);
  mergeGroupByMaterial(scene, { exclude: dynamicSet });

  return {
    gateBarrier,
    gateBarrierMat: barrierMat,
    conduitMat,
    prismGroups,
    debrisGroup,
    brazierLights,
    sky,
    stars,
  };
}
