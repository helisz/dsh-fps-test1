import * as THREE from 'three';
import { canvasTexture, mulberry32, standardMaterial } from '../artKit';
import { mergeGroupByMaterial } from '../meshBatch';
import { makeBox } from '../physics';
import {
  CASTLE_MAX_Z,
  CASTLE_MIN_X,
  CASTLE_RAMPS,
  ITALIAN_CASTLE_HEIGHT,
  ITALIAN_HEALTH_PADS,
  ITALIAN_HALF_X,
  ITALIAN_HALF_Z,
  ITALIAN_PIAZZA,
  ITALIAN_SOLIDS,
  ITALIAN_TEAM_SPAWNS,
  type HealthPadDef,
  type TownSolidDef,
} from './italianTownData';
import { WALL_THICKNESS } from './mapData';
import type { SurfaceKind } from './World';

export interface RaySolid {
  box: THREE.Box3;
  kind: SurfaceKind;
}

export interface HealthPadVisual {
  def: HealthPadDef;
  floatingGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  cooldownUntil: number;
}

export interface ItalianTownBuildResult {
  healthPads: HealthPadVisual[];
  fountainWater: THREE.Mesh | null;
}

export type CollisionLayer = 'BulletHitbox' | 'VisualOnly' | 'OutOfBounds';

const COLORS = {
  acid: '#E2FF00',
  magenta: '#FF2A85',
  cyan: '#00F0FF',
  orange: '#FF5A00',
  concrete: '#d9dcd9',
  concreteDim: '#aeb6ba',
  carbon: '#1c2126',
  carbonMid: '#2a3138',
  anodized: '#6d7680',
  rock: '#465159',
  moss: '#55624c',
  grass: '#5c6654',
};

function boxTextured(
  base: string,
  joint: string,
  draw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  seed = 1,
): THREE.CanvasTexture {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(seed);
      // subtle large-scale mottling (kept clean, low noise)
      for (let i = 0; i < 16; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 30 + rng() * 90;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // precast panel seams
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
      // tie holes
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
      if (draw) draw(ctx, w, h);
    },
    { repeat: [2, 2], srgb: true, anisotropy: 4 },
  );
}

function makeConcreteTexture(base = COLORS.concrete, joint = 'rgba(72,82,88,0.5)', seed = 11): THREE.CanvasTexture {
  return boxTextured(base, joint, (ctx, w, h) => {
    // faint weather drip streaks, very restrained
    const rng = mulberry32(seed + 3);
    for (let i = 0; i < 10; i++) {
      const x = rng() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(50,60,66,0.12)');
      g.addColorStop(0.6, 'rgba(50,60,66,0.04)');
      g.addColorStop(1, 'rgba(50,60,66,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + rng() * 4, h * (0.4 + rng() * 0.5));
    }
  }, seed);
}

function makeCarbonTexture(seed = 21): THREE.CanvasTexture {
  return boxTextured(COLORS.carbon, 'rgba(0,0,0,0.6)', (ctx, w, h) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      const y = rng() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (rng() - 0.5) * 4);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  }, seed);
}

function makeMetalTexture(base = COLORS.anodized, seed = 31): THREE.CanvasTexture {
  return boxTextured(base, 'rgba(18,24,28,0.55)', (ctx, w, h) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < 160; i++) {
      const y = rng() * h;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (rng() - 0.5) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,12,15,0.7)';
    for (let x = 24; x < w; x += 64) {
      for (let y = 24; y < h; y += 128) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, seed);
}

function makeGratingTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#242b31';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#5f6b74';
      ctx.lineWidth = 3;
      for (let i = 0; i <= 8; i++) {
        const p = (i / 8) * w;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 8; i++) {
        const p = (i / 8) * w + 4;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    },
    { repeat: [3, 3], srgb: true },
  );
}

function makeHazardTexture(color = COLORS.acid): THREE.CanvasTexture {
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
      // edge ticks
      ctx.fillStyle = '#14181b';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
    },
    { repeat: [2, 1], srgb: true },
  );
}

function makeMossTexture(base = '#56624f'): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(991);
      for (let i = 0; i < 520; i++) {
        const g = 55 + Math.floor(rng() * 70);
        ctx.fillStyle = `rgba(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.65)},${0.25 + rng() * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [2, 2], srgb: true },
  );
}

function makeRockTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#59646b';
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(772);
      for (let i = 0; i < 30; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 14 + rng() * 40;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(190,205,214,0.25)' : 'rgba(20,27,32,0.35)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.strokeStyle = 'rgba(18,24,28,0.45)';
      for (let i = 0; i < 10; i++) {
        ctx.lineWidth = 1 + rng() * 2;
        let x = rng() * w;
        let y = rng() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rng() - 0.5) * 70;
          y += (rng() - 0.5) * 60;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    { repeat: [3, 3], srgb: true },
  );
}

function makeStencilTexture(text: string, color: string): THREE.CanvasTexture {
  return canvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.font = `900 ${text.length > 5 ? 148 : 205}px "Arial Black", Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 6);
      // stencil bridges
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

function makeSignTexture(title: string, sub: string, accent: string): THREE.CanvasTexture {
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
      ctx.font = '900 68px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 48, h * 0.42);
      ctx.fillStyle = '#dfe8ee';
      ctx.font = '700 26px "IBM Plex Mono", "Courier New", monospace';
      ctx.fillText(sub, 50, h * 0.76);
      // hazard ticks right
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

function makeRouteTexture(color: string, label: string, kind: 'arrow' | 'hazard' | 'tech' | 'ring'): THREE.CanvasTexture {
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
        ctx.arc(w / 2, h / 2, w * 0.37, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // crosshair ticks
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.rotate((i * Math.PI) / 2);
          ctx.fillStyle = color;
          ctx.fillRect(-8, -w * 0.47, 16, w * 0.1);
          ctx.restore();
        }
        ctx.fillStyle = color;
        ctx.font = '900 46px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h * 0.24);
        ctx.font = '700 24px "Courier New", monospace';
        ctx.fillText('COMBAT ZONE // 04', w / 2, h * 0.8);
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
        ctx.fillRect(44, 50, 250, 72);
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.strokeRect(44, 50, 250, 72);
        ctx.fillStyle = color;
        ctx.font = '900 44px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 60, 88);
      } else {
        // acid route lane edges, dash center and arrows
        ctx.fillStyle = color;
        ctx.fillRect(0, 14, w, 16);
        ctx.fillRect(0, h - 30, w, 16);
        for (let x = 0; x < w; x += 90) {
          ctx.fillRect(x, h / 2 - 5, 48, 10);
        }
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
        ctx.font = '900 46px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, h * 0.42);
      }
    },
    { srgb: true, anisotropy: 4 },
  );
}

function chamferedBlockGeometry(w: number, h: number, d: number, cut = 0.28): THREE.BufferGeometry {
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

interface TownMats {
  concrete: THREE.MeshStandardMaterial;
  concreteDim: THREE.MeshStandardMaterial;
  carbon: THREE.MeshStandardMaterial;
  carbonMid: THREE.MeshStandardMaterial;
  anodized: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  grate: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  rockDark: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  hazardAcid: THREE.MeshStandardMaterial;
  hazardOrange: THREE.MeshStandardMaterial;
  paintAcid: THREE.MeshStandardMaterial;
  paintMagenta: THREE.MeshStandardMaterial;
  paintCyan: THREE.MeshStandardMaterial;
  paintOrange: THREE.MeshStandardMaterial;
  neonAcid: THREE.MeshStandardMaterial;
  neonMagenta: THREE.MeshStandardMaterial;
  neonCyan: THREE.MeshStandardMaterial;
  neonOrange: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
}

function createTownMats(track: <T extends THREE.Material>(mat: T) => T): TownMats {
  const concreteTex = makeConcreteTexture();
  const concreteDimTex = makeConcreteTexture(COLORS.concreteDim, 'rgba(58,68,74,0.55)', 17);
  const carbonTex = makeCarbonTexture();
  const carbonMidTex = makeCarbonTexture(27);
  const metalTex = makeMetalTexture();
  const metalDarkTex = makeMetalTexture('#39434b', 37);
  const grateTex = makeGratingTexture();
  const rockTex = makeRockTexture();
  const mossTex = makeMossTexture();
  const grassTex = makeMossTexture('#606a58');
  const std = (tex: THREE.Texture, color: string, roughness: number, metalness: number, env = 0.85) => {
    const mat = track(
      standardMaterial(color, {
        map: tex,
        roughness,
        metalness,
        envMapIntensity: env,
        userData: { worldRealistic: true },
      }),
    ) as THREE.MeshStandardMaterial;
    mat.userData.worldRealistic = true;
    return mat;
  };
  const neon = (color: string, intensity = 2.4): THREE.MeshStandardMaterial => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: '#0d1216',
        roughness: 0.28,
        metalness: 0.2,
        emissive: new THREE.Color(color),
        emissiveIntensity: intensity,
      }),
    );
    mat.userData.worldRealistic = true;
    return mat;
  };
  const paint = (color: string, emissive = 0.25): THREE.MeshStandardMaterial => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.08,
        emissive: new THREE.Color(color),
        emissiveIntensity: emissive,
      }),
    );
    mat.userData.worldRealistic = true;
    return mat;
  };
  const hazardMap = (color: string) => {
    const tex = makeHazardTexture(color);
    const mat = track(
      standardMaterial('#ffffff', {
        map: tex,
        roughness: 0.62,
        metalness: 0.12,
        envMapIntensity: 0.6,
      }),
    ) as THREE.MeshStandardMaterial;
    mat.userData.worldRealistic = true;
    return mat;
  };
  return {
    concrete: std(concreteTex, '#e4e5e1', 0.84, 0.04, 0.55),
    concreteDim: std(concreteDimTex, '#c2c7c8', 0.86, 0.05, 0.5),
    carbon: std(carbonTex, '#cdd1d3', 0.56, 0.38, 0.9),
    carbonMid: std(carbonMidTex, '#dfe2e4', 0.52, 0.45, 1.0),
    anodized: std(metalTex, '#d7dde2', 0.38, 0.78, 1.25),
    metalDark: std(metalDarkTex, '#dfe3e6', 0.42, 0.72, 1.1),
    grate: std(grateTex, '#eef1f2', 0.5, 0.65, 1.0),
    glass: track(
      new THREE.MeshStandardMaterial({
        color: '#0b1319',
        roughness: 0.08,
        metalness: 0.55,
        envMapIntensity: 1.7,
        emissive: new THREE.Color('#0d2b36'),
        emissiveIntensity: 0.35,
      }),
    ),
    rock: std(rockTex, '#c4ccd1', 0.9, 0.04, 0.45),
    rockDark: std(rockTex, '#8e979d', 0.94, 0.05, 0.4),
    moss: std(mossTex, '#cfd4c8', 0.95, 0.0, 0.35),
    grass: std(grassTex, '#c8cdc2', 0.95, 0.0, 0.35),
    hazardAcid: hazardMap(COLORS.acid),
    hazardOrange: hazardMap(COLORS.orange),
    paintAcid: paint(COLORS.acid, 0.35),
    paintMagenta: paint(COLORS.magenta, 0.35),
    paintCyan: paint(COLORS.cyan, 0.3),
    paintOrange: paint(COLORS.orange, 0.35),
    neonAcid: neon(COLORS.acid, 2.5),
    neonMagenta: neon(COLORS.magenta, 2.4),
    neonCyan: neon(COLORS.cyan, 2.4),
    neonOrange: neon(COLORS.orange, 2.5),
    water: track(
      new THREE.MeshStandardMaterial({
        color: '#0a2730',
        roughness: 0.12,
        metalness: 0.25,
        emissive: new THREE.Color('#00a9bb'),
        emissiveIntensity: 0.8,
        envMapIntensity: 1.4,
      }),
    ) as THREE.MeshStandardMaterial,
  };
}

export function buildItalianTown(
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
): ItalianTownBuildResult {
  // -------------------------------------------------------------------------
  // 1. Golden-hour afternoon daylight + restrained neon accent pools
  // -------------------------------------------------------------------------
  scene.background = new THREE.Color('#b9b5aa');
  scene.fog = new THREE.FogExp2(0xb9b5aa, 0.0062);

  scene.add(new THREE.AmbientLight('#c2d0dc', 0.36));
  const hemi = new THREE.HemisphereLight('#dceaf5', '#4e4840', 0.92);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffebd0', 2.35);
  sun.position.set(32, 26, 22);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -42;
  cam.right = 42;
  cam.top = 40;
  cam.bottom = -40;
  cam.near = 1;
  cam.far = 130;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight('#6c92b4', 0.18);
  fill.position.set(-34, 20, -26);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#c8dceb', 0.16);
  rim.position.set(-20, 14, 32);
  scene.add(rim);

  // Neon signal lights placed around the site for readable color pools without washout.
  const neonLight = (color: string, x: number, y: number, z: number, intensity: number, dist: number) => {
    const light = new THREE.PointLight(new THREE.Color(color), intensity, dist, 2);
    light.position.set(x, y, z);
    scene.add(light);
  };
  neonLight(COLORS.acid, -17.5, 4.2, 18.2, 7.0, 16);
  neonLight(COLORS.cyan, 3.6, 3.0, 0, 6.0, 15);
  neonLight(COLORS.magenta, 21.0, 3.2, 5.2, 6.0, 14);
  neonLight(COLORS.orange, 28.0, 4.0, 18.0, 4.5, 13);

  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#3a5a78') },
        horizonColor: { value: new THREE.Color('#b9b5aa') },
        lowColor: { value: new THREE.Color('#9ea0a2') },
        sunDir: { value: new THREE.Vector3(32, 26, 22).normalize() },
        sunColor: { value: new THREE.Color('#ffdfa8') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldDir = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 lowColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.58, h));
          col = mix(lowColor, col, smoothstep(-0.22, 0.02, h));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          float wideGlow = pow(sunDot, 7.0) * 0.18;
          float tightGlow = pow(sunDot, 96.0) * 0.25;
          float horizonMask = smoothstep(-0.1, 0.12, h);
          col += sunColor * (wideGlow + tightGlow) * horizonMask;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 12), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);

  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255, 240, 210, 0.55)');
      grad.addColorStop(0.28, 'rgba(255, 218, 168, 0.24)');
      grad.addColorStop(0.65, 'rgba(255, 200, 145, 0.06)');
      grad.addColorStop(1, 'rgba(255, 200, 145, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(c);
      glowTex.colorSpace = THREE.SRGBColorSpace;
      glowTex.userData.disposeWithWorld = true;
      const glowMat = track(
        new THREE.SpriteMaterial({
          map: glowTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          fog: false,
          opacity: 0.72,
        }),
      );
      const glow = new THREE.Sprite(glowMat);
      const sunDir = new THREE.Vector3(32, 26, 22).normalize();
      glow.position.copy(sunDir).multiplyScalar(280);
      glow.scale.set(160, 160, 1);
      glow.renderOrder = -99;
      glow.frustumCulled = false;
      glow.userData.collisionType = 'VisualOnly';
      scene.add(glow);
    }
  }

  const m = createTownMats(track);

  const tagLayer = <T extends THREE.Object3D>(obj: T, layer: 'BulletHitbox' | 'VisualOnly' | 'OutOfBounds'): T => {
    obj.userData.collisionType = layer;
    return obj;
  };
  const centeredBox = (cx: number, baseY: number, cz: number, w: number, h: number, d: number): THREE.Box3 =>
    makeBox(cx - w / 2, cx + w / 2, baseY, baseY + h, cz - d / 2, cz + d / 2);

  const addMesh = <T extends THREE.BufferGeometry>(
    geo: T,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    layer: 'BulletHitbox' | 'VisualOnly' | 'OutOfBounds' = 'VisualOnly',
    rx = 0,
    ry = 0,
    rz = 0,
    shadow = true,
  ): THREE.Mesh => {
    const mesh = tagLayer(new THREE.Mesh(geo, mat), layer);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  const bBlock = (
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    layer: 'BulletHitbox' | 'VisualOnly' | 'OutOfBounds' = 'VisualOnly',
    rotY = 0,
    chamfer = 0.06,
    rx = 0,
    rz = 0,
  ): THREE.Mesh => {
    const geo = chamfer === 0 ? new THREE.BoxGeometry(w, h, d) : chamferedBlockGeometry(w, h, d, Math.min(chamfer, w * 0.2, d * 0.2));
    return addMesh(geo, mat, x, y, z, layer, rx, rotY, rz);
  };
  const bBox = (
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    layer: 'BulletHitbox' | 'VisualOnly' | 'OutOfBounds' = 'VisualOnly',
    rx = 0,
    ry = 0,
    rz = 0,
    shadow = true,
  ): THREE.Mesh => addMesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, layer, rx, ry, rz, shadow);

  // Sign & stencil material caches
  const signCache = new Map<string, THREE.MeshBasicMaterial>();
  const getSignMat = (title: string, sub: string, accent: string): THREE.MeshBasicMaterial => {
    const key = `${title}|${sub}|${accent}`;
    let mat = signCache.get(key);
    if (!mat) {
      const tex = makeSignTexture(title, sub, accent);
      mat = track(
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: true }),
      ) as THREE.MeshBasicMaterial;
      mat.userData.worldRealistic = true;
      signCache.set(key, mat);
    }
    return mat;
  };
  const stencilCache = new Map<string, THREE.MeshBasicMaterial>();
  const getStencilMat = (text: string, color: string): THREE.MeshBasicMaterial => {
    const key = `${text}|${color}`;
    let mat = stencilCache.get(key);
    if (!mat) {
      const tex = makeStencilTexture(text, color);
      mat = track(
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      ) as THREE.MeshBasicMaterial;
      mat.userData.worldRealistic = true;
      stencilCache.set(key, mat);
    }
    return mat;
  };
  const groundCache = new Map<string, THREE.MeshStandardMaterial>();
  const getGroundMat = (color: string, label: string, kind: 'arrow' | 'hazard' | 'tech' | 'ring'): THREE.MeshStandardMaterial => {
    const key = `${color}|${label}|${kind}`;
    let mat = groundCache.get(key);
    if (!mat) {
      const tex = makeRouteTexture(color, label, kind);
      mat = track(
        new THREE.MeshStandardMaterial({
          map: tex,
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
      mat.userData.worldRealistic = true;
      groundCache.set(key, mat);
    }
    return mat;
  };
  const addFloorDecal = (
    color: string,
    label: string,
    kind: 'arrow' | 'hazard' | 'tech' | 'ring',
    w: number,
    d: number,
    x: number,
    z: number,
    y = 0.018,
    rotY = 0,
  ): void => {
    const mat = getGroundMat(color, label, kind);
    const mesh = tagLayer(new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat), 'VisualOnly');
    mesh.rotation.set(-Math.PI / 2, 0, rotY);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
  };
  const addWallSign = (title: string, sub: string, accent: string, w: number, h: number, x: number, y: number, z: number, face: 'n' | 's' | 'e' | 'w'): void => {
    const mat = getSignMat(title, sub, accent);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const off = 0.025;
    if (face === 's') { mesh.position.set(x, y, z + off); mesh.rotation.y = 0; }
    else if (face === 'n') { mesh.position.set(x, y, z - off); mesh.rotation.y = Math.PI; }
    else if (face === 'e') { mesh.position.set(x + off, y, z); mesh.rotation.y = Math.PI / 2; }
    else { mesh.position.set(x - off, y, z); mesh.rotation.y = -Math.PI / 2; }
    mesh.renderOrder = 3;
    scene.add(mesh);
  };
  const addStencil = (text: string, color: string, w: number, h: number, x: number, y: number, z: number, face: 'n' | 's' | 'e' | 'w'): void => {
    const mat = getStencilMat(text, color);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const off = 0.03;
    if (face === 's') { mesh.position.set(x, y, z + off); mesh.rotation.y = 0; }
    else if (face === 'n') { mesh.position.set(x, y, z - off); mesh.rotation.y = Math.PI; }
    else if (face === 'e') { mesh.position.set(x + off, y, z); mesh.rotation.y = Math.PI / 2; }
    else { mesh.position.set(x - off, y, z); mesh.rotation.y = -Math.PI / 2; }
    mesh.renderOrder = 3;
    scene.add(mesh);
  };

  // -------------------------------------------------------------------------
  // 2. Terrain, prefabricated concrete slab plaza, energy beacon basin, ramps
  // -------------------------------------------------------------------------
  const snowGroundTex = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#dfe7ec';
      ctx.fillRect(0, 0, w, h);
      const srng = mulberry32(3141);
      for (let i = 0; i < 26; i++) {
        const x = srng() * w;
        const y = srng() * h;
        const r = 30 + srng() * 90;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, srng() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(130,152,168,0.24)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = srng() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(120,142,158,0.28)';
        ctx.beginPath();
        ctx.arc(srng() * w, srng() * h, 0.6 + srng() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(145,166,182,0.24)';
      for (let i = 0; i < 10; i++) {
        ctx.lineWidth = 2 + srng() * 4;
        const y = srng() * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + 18, w * 0.7, y - 16, w, y + 6);
        ctx.stroke();
      }
    },
    { repeat: [10, 10], srgb: true, anisotropy: 4 },
  );
  snowGroundTex.wrapS = THREE.RepeatWrapping;
  snowGroundTex.wrapT = THREE.RepeatWrapping;
  const outerTerrainMat = track(
    standardMaterial('#dce5eb', { map: snowGroundTex, roughness: 0.94, metalness: 0.02, envMapIntensity: 0.45 }),
  ) as THREE.MeshStandardMaterial;
  outerTerrainMat.userData.worldRealistic = true;
  const outerPlane = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), outerTerrainMat);
  outerPlane.rotation.x = -Math.PI / 2;
  outerPlane.position.y = -0.32;
  outerPlane.receiveShadow = true;
  scene.add(outerPlane);

  // Site slab: clean precast concrete floor with expansion joints.
  const slabTex = makeConcreteTexture('#c3c9ca', 'rgba(60,72,80,0.55)', 53);
  const slabMat = track(
    standardMaterial('#b9c1c3', {
      map: slabTex,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.75,
    }),
  ) as THREE.MeshStandardMaterial;
  slabMat.userData.worldRealistic = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ITALIAN_HALF_X * 2 + 4, ITALIAN_HALF_Z * 2 + 4), slabMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Dark carbon apron beyond site slab (visual transition to alien terrain).
  const apron = new THREE.Mesh(new THREE.RingGeometry(0.1, 1, 4), m.carbon);
  apron.visible = false;
  scene.add(apron);

  // Central plaza: graphic concrete + carbon target ring inlay.
  const piazzaDisc = addMesh(
    new THREE.CylinderGeometry(ITALIAN_PIAZZA.radius + 0.2, ITALIAN_PIAZZA.radius + 0.28, 0.045, 48),
    m.carbonMid,
    ITALIAN_PIAZZA.x,
    0.012,
    ITALIAN_PIAZZA.z,
  );
  piazzaDisc.receiveShadow = true;
  addFloorDecal(COLORS.magenta, 'HOT ZONE', 'ring', 14.4, 14.4, ITALIAN_PIAZZA.x, ITALIAN_PIAZZA.z, 0.045);
  addFloorDecal(COLORS.cyan, 'C-04', 'tech', 4.0, 4.0, ITALIAN_PIAZZA.x, ITALIAN_PIAZZA.z, 0.048);

  // North ruins / castle courtyard low-saturation alien moss patches.
  const ruinsPatch = new THREE.Mesh(new THREE.PlaneGeometry(25.2, 11.4), m.moss);
  ruinsPatch.rotation.x = -Math.PI / 2;
  ruinsPatch.position.set(1.8, 0.012, -18.0);
  ruinsPatch.receiveShadow = true;
  scene.add(ruinsPatch);

  // NE elevated command terrace (y = 1.6) — retains collider footprint & height exactly.
  const castleW = ITALIAN_HALF_X - CASTLE_MIN_X;
  const castleD = CASTLE_MAX_Z + ITALIAN_HALF_Z;
  const castleCx = (CASTLE_MIN_X + ITALIAN_HALF_X) / 2;
  const castleCz = (-ITALIAN_HALF_Z + CASTLE_MAX_Z) / 2;
  const terrace = addMesh(
    chamferedBlockGeometry(castleW, ITALIAN_CASTLE_HEIGHT, castleD, 0.32),
    m.carbonMid,
    castleCx,
    ITALIAN_CASTLE_HEIGHT / 2,
    castleCz,
    'BulletHitbox',
  );
  terrace.receiveShadow = true;
  // white concrete deck plate flush at y=1.6 (visual cap)
  addMesh(new THREE.BoxGeometry(castleW - 0.5, 0.04, castleD - 0.5), m.concrete, castleCx, ITALIAN_CASTLE_HEIGHT - 0.02, castleCz);
  const terraceMoss = new THREE.Mesh(new THREE.PlaneGeometry(castleW - 1.6, castleD - 1.6), m.moss);
  terraceMoss.rotation.x = -Math.PI / 2;
  terraceMoss.position.set(castleCx, ITALIAN_CASTLE_HEIGHT + 0.022, castleCz);
  terraceMoss.receiveShadow = true;
  scene.add(terraceMoss);
  // Hazard edge strips around terrace lip.
  bBox(m.hazardAcid, 0.28, 0.05, castleD - 0.3, CASTLE_MIN_X + 0.14, ITALIAN_CASTLE_HEIGHT + 0.03, castleCz);
  bBox(m.hazardOrange, castleW - 0.3, 0.05, 0.28, castleCx, ITALIAN_CASTLE_HEIGHT + 0.03, CASTLE_MAX_Z - 0.14);

  // Concrete ramps with hazard edge lines (same visible slope as gameplay ground height).
  const addCastleRamp = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    axis: 'x+' | 'z-',
    accent: THREE.MeshStandardMaterial,
  ) => {
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const width = axis === 'x+' ? spanZ : spanX;
    const run = axis === 'x+' ? spanX : spanZ;
    const geo = makeRampGeo(width, run, ITALIAN_CASTLE_HEIGHT, false);
    const mesh = tagLayer(new THREE.Mesh(geo, m.concreteDim), 'VisualOnly');
    mesh.position.set(cx, ITALIAN_CASTLE_HEIGHT / 2, cz);
    if (axis === 'x+') mesh.rotation.y = -Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const slope = ITALIAN_CASTLE_HEIGHT / run;
    const slopeAngle = Math.atan(slope);
    const normalY = 1 / Math.sqrt(1 + slope * slope);
    const normalZ = slope * normalY;
    const stripes = 7;
    for (let i = 0; i < stripes; i++) {
      const t = (i + 0.5) / stripes;
      const zLocal = run / 2 - t * run;
      const off = 0.035 / 2 + 0.012;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.28, 0.02, 0.11),
        i % 2 === 0 ? m.carbon : m.metalDark,
      );
      strip.rotation.x = slopeAngle;
      strip.position.set(0, -slope * zLocal + normalY * off, zLocal + normalZ * off);
      strip.receiveShadow = true;
      mesh.add(strip);
      // glowing edge markers
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.14), accent);
      dot.rotation.x = slopeAngle;
      dot.position.set(width / 2 - 0.18, -slope * zLocal + normalY * (off + 0.01), zLocal + normalZ * (off + 0.01));
      mesh.add(dot);
      const dot2 = dot.clone();
      dot2.position.x = -width / 2 + 0.18;
      mesh.add(dot2);
    }
    for (const side of [-1, 1] as const) {
      const curbGeo = makeRampGeo(0.26, run, ITALIAN_CASTLE_HEIGHT + 0.32, false);
      const curb = new THREE.Mesh(curbGeo, m.carbon);
      if (axis === 'x+') {
        curb.position.set(cx, (ITALIAN_CASTLE_HEIGHT + 0.32) / 2, cz + side * (width / 2 - 0.13));
        curb.rotation.y = -Math.PI / 2;
      } else {
        curb.position.set(cx + side * (width / 2 - 0.13), (ITALIAN_CASTLE_HEIGHT + 0.32) / 2, cz);
      }
      curb.castShadow = true;
      scene.add(curb);
      // hazard stripe cap along ramp curb
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'x+' ? run : 0.22, 0.04, axis === 'x+' ? 0.22 : run),
        side > 0 ? m.hazardAcid : m.metalDark,
      );
      stripe.position.set(
        curb.position.x + (axis === 'z-' ? side * (width / 2 - 0.13) : 0),
        0.22,
        curb.position.z + (axis === 'x+' ? side * (width / 2 - 0.13) : 0),
      );
      if (axis === 'x+') stripe.rotation.z = -slopeAngle;
      else stripe.rotation.x = slopeAngle;
      stripe.position.y = ITALIAN_CASTLE_HEIGHT / 2 + 0.16;
      scene.add(stripe);
    }
  };
  addCastleRamp(CASTLE_RAMPS.main.minX, CASTLE_RAMPS.main.maxX, CASTLE_RAMPS.main.minZ, CASTLE_RAMPS.main.maxZ, 'x+', m.neonAcid);
  addCastleRamp(CASTLE_RAMPS.north.minX, CASTLE_RAMPS.north.maxX, CASTLE_RAMPS.north.minZ, CASTLE_RAMPS.north.maxZ, 'x+', m.neonCyan);
  addCastleRamp(CASTLE_RAMPS.east.minX, CASTLE_RAMPS.east.maxX, CASTLE_RAMPS.east.minZ, CASTLE_RAMPS.east.maxZ, 'z-', m.neonOrange);

  // Ground routing graphics: acid yellow evacuation lane, magenta hot zone, cyan tech routes, orange hazard.
  // SW Harbor blue spawn / evacuation spine
  addFloorDecal(COLORS.acid, 'A-01 EVAC', 'arrow', 4.0, 15.0, -17.6, 14.4, 0.02);
  addFloorDecal(COLORS.acid, 'EVAC', 'arrow', 4.0, 18.5, -24.6, 10.5, 0.02);
  addFloorDecal(COLORS.acid, 'A-02', 'tech', 4.4, 4.4, -22.0, 20.0, 0.02);
  addFloorDecal(COLORS.magenta, 'DANGER', 'hazard', 4.2, 6.0, 9.8, 15.0, 0.021);
  addFloorDecal(COLORS.cyan, 'LAB 03', 'tech', 4.4, 4.4, 20.8, 5.4, 0.02);
  addFloorDecal(COLORS.magenta, 'HOT ZONE', 'hazard', 4.4, 9.0, 21.6, 5.4, 0.022, 0);
  addFloorDecal(COLORS.cyan, 'C-04', 'arrow', 4.0, 14.0, 13.2, -4.2, 0.02);
  addFloorDecal(COLORS.orange, 'CAUTION', 'hazard', 4.6, 12.0, 29.0, 18.4, 0.02);
  addFloorDecal(COLORS.acid, 'EXTRACTION', 'arrow', 4.2, 20.0, -1.0, 20.8, 0.02);
  addFloorDecal(COLORS.cyan, 'SECTOR 04', 'tech', 6.0, 6.0, 19.8, -17.2, 0.022, 0);
  addFloorDecal(COLORS.acid, 'EVAC', 'arrow', 3.6, 7.0, -13.2, 16.2, 0.021, 0);
  addFloorDecal(COLORS.acid, 'A-01', 'tech', 3.8, 3.8, -15.6, 20.8, 0.021, 0);
  addFloorDecal(COLORS.cyan, 'TECH', 'tech', 3.6, 3.6, -4.4, 11.0, 0.021, 0);
  addFloorDecal(COLORS.magenta, 'HOT', 'hazard', 3.8, 4.6, 6.4, 7.6, 0.021, 0);
  addFloorDecal(COLORS.orange, 'CAUTION', 'hazard', 3.8, 4.2, 15.6, 10.0, 0.021, 0);

  // -------------------------------------------------------------------------
  // 3. Hollow modular portal arches (same collision as original)
  // -------------------------------------------------------------------------
  const addHollowArch = (
    cx: number,
    baseY: number,
    cz: number,
    clearWidth: number,
    clearHeight: number,
    pillarW: number,
    depth: number,
    lintelH: number,
    axis: 'x' | 'z',
    accent: THREE.MeshStandardMaterial,
  ) => {
    const offset = clearWidth / 2 + pillarW / 2;
    for (const s of [-1, 1] as const) {
      const px = axis === 'x' ? cx + s * offset : cx;
      const pz = axis === 'x' ? cz : cz + s * offset;
      const pw = axis === 'x' ? pillarW : depth;
      const pd = axis === 'x' ? depth : pillarW;
      const pillar = bBlock(m.concrete, pw, clearHeight, pd, px, baseY + clearHeight / 2, pz, 'BulletHitbox', 0, 0.1);
      pillar.receiveShadow = true;
      // carbon base / top collars + neon edge strip facing passage
      bBox(m.carbon, pw + 0.1, 0.32, pd + 0.1, px, baseY + 0.16, pz);
      bBox(m.carbon, pw + 0.16, 0.2, pd + 0.16, px, baseY + clearHeight - 0.1, pz);
      bBox(m.hazardAcid, pw + 0.14, 0.1, pd + 0.14, px, baseY + 0.42, pz);
      const nx = axis === 'x' ? (s > 0 ? -1 : 1) : 0;
      const nz = axis === 'z' ? (s > 0 ? -1 : 1) : 0;
      bBox(accent, 0.045, clearHeight * 0.62, 0.045, px + nx * (pw / 2 + 0.035), baseY + clearHeight * 0.55, pz + nz * (pd / 2 + 0.035));
      const pBox = centeredBox(px, baseY, pz, pw, clearHeight, pd);
      interiorBoxes.push(pBox);
      raySolids.push({ box: pBox, kind: 'wall' });
    }
    const totalSpan = clearWidth + pillarW * 2;
    const lw = axis === 'x' ? totalSpan : depth;
    const ld = axis === 'x' ? depth : totalSpan;
    const lintel = bBlock(m.carbonMid, lw, lintelH, ld, cx, baseY + clearHeight + lintelH / 2, cz, 'BulletHitbox', 0, 0.12);
    lintel.receiveShadow = true;
    // white top beam + accent line
    bBox(m.concrete, lw + 0.3, 0.16, ld + 0.3, cx, baseY + clearHeight + lintelH + 0.06, cz);
    bBox(accent, axis === 'x' ? lw - 0.5 : 0.06, 0.07, axis === 'x' ? 0.06 : ld - 0.5, cx, baseY + clearHeight + 0.08, cz);
    raySolids.push({ box: centeredBox(cx, baseY + clearHeight, cz, lw, lintelH, ld), kind: 'wall' });
  };
  addHollowArch(15.6, ITALIAN_CASTLE_HEIGHT, -11.88, 4.08, 3.0, 0.9, 1.8, 1.1, 'z', m.neonAcid);
  addHollowArch(-16.8, 0, -13.68, 4.08, 2.9, 0.84, 1.08, 0.95, 'x', m.neonCyan);

  // -------------------------------------------------------------------------
  // 4. Solids — neo-brutalist modules, 1:1 collider alignment
  // -------------------------------------------------------------------------
  let fountainWater: THREE.Mesh | null = null;
  let houseIndex = 0;

  const addSolid = (def: TownSolidDef) => {
    const baseY = def.baseY ?? 0;

    if (def.kind === 'barrel') {
      const offsets = [
        [-def.w * 0.24, -def.d * 0.2],
        [def.w * 0.24, def.d * 0.18],
        [0, -def.d * 0.14],
      ];
      for (const [ox, oz] of offsets) {
        const r = 0.34;
        const bx = def.x + ox;
        const bz = def.z + oz;
        const barrel = addMesh(new THREE.CylinderGeometry(r, r, def.h, 16), m.carbonMid, bx, baseY + def.h / 2, bz, 'BulletHitbox');
        barrel.receiveShadow = true;
        const bBoxCol = centeredBox(bx, baseY, bz, r * 1.9, def.h, r * 1.9);
        interiorBoxes.push(bBoxCol);
        raySolids.push({ box: bBoxCol, kind: 'crate' });
        // rim bands + hazard stripe
        for (const by of [0.14, def.h - 0.12]) {
          addMesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.06, 16), m.anodized, bx, baseY + by, bz);
        }
        addMesh(new THREE.CylinderGeometry(r + 0.025, r + 0.025, 0.16, 16), m.hazardAcid, bx, baseY + def.h * 0.55, bz);
      }
      return;
    }

    const box = centeredBox(def.x, baseY, def.z, def.w, def.h, def.d);
    interiorBoxes.push(box);

    if (def.kind === 'house') {
      raySolids.push({ box, kind: 'wall' });
      const idx = houseIndex++;
      const v = (def.variant ?? 0) % 3;
      const bodyMat = v === 0 ? m.concrete : v === 1 ? m.carbon : m.concreteDim;
      const bandMat = v === 0 ? m.carbon : v === 1 ? m.concrete : m.carbonMid;
      const accent = v === 0 ? m.neonAcid : v === 1 ? m.neonCyan : m.neonMagenta;
      const paintAccent = v === 0 ? m.paintAcid : v === 1 ? m.paintCyan : m.paintMagenta;
      const cut = Math.min(0.34, Math.min(def.w, def.d) * 0.14);

      // Main chamfered modular mass — exact footprint & height for 1:1 collision.
      const body = bBlock(bodyMat, def.w, def.h, def.d, def.x, baseY + def.h / 2, def.z, 'BulletHitbox', 0, cut);
      body.receiveShadow = true;

      // Carbon plinth + contrasting color belt.
      bBox(bandMat, def.w + 0.045, 0.46, def.d + 0.045, def.x, baseY + 0.23, def.z);
      bBox(paintAccent, def.w + 0.055, 0.14, def.d + 0.055, def.x, baseY + def.h * 0.72, def.z);
      // Roof parapet + dark roof slab (visual only above collider).
      bBox(m.carbon, def.w - 0.34, 0.16, def.d - 0.34, def.x, baseY + def.h + 0.02, def.z);
      const paraH = 0.4;
      bBox(bodyMat, def.w + 0.04, paraH, 0.26, def.x, baseY + def.h + paraH / 2, def.z - def.d / 2 + 0.13);
      bBox(bodyMat, def.w + 0.04, paraH, 0.26, def.x, baseY + def.h + paraH / 2, def.z + def.d / 2 - 0.13);
      bBox(bodyMat, 0.26, paraH, def.d - 0.2, def.x - def.w / 2 + 0.13, baseY + def.h + paraH / 2, def.z);
      bBox(bodyMat, 0.26, paraH, def.d - 0.2, def.x + def.w / 2 - 0.13, baseY + def.h + paraH / 2, def.z);

      // Rooftop mechanical / ventilation units + beacon.
      const roofY = baseY + def.h + 0.02;
      const hvacX = def.x + (idx % 2 === 0 ? -def.w * 0.18 : def.w * 0.18);
      const hvacZ = def.z + (v === 1 ? def.d * 0.12 : -def.d * 0.14);
      bBlock(m.anodized, Math.min(1.6, def.w * 0.32), 0.7, Math.min(1.2, def.d * 0.28), hvacX, roofY + 0.35, hvacZ, 'VisualOnly', 0, 0.08);
      bBox(m.carbon, Math.min(1.3, def.w * 0.26), 0.06, Math.min(0.9, def.d * 0.22), hvacX, roofY + 0.73, hvacZ);
      for (let i = 0; i < 3; i++) bBox(m.carbon, 0.88, 0.045, 0.06, hvacX, roofY + 0.2 + i * 0.14, hvacZ + (def.d > 0 ? 0.59 : 0.59));
      // small roof antenna / mast
      if (def.w > 4.2 && !def.bellTower) {
        bBox(m.carbon, 0.09, 2.2, 0.09, def.x - def.w * 0.28, roofY + 1.1, def.z - def.d * 0.24);
        addMesh(new THREE.SphereGeometry(0.13, 10, 8), accent, def.x - def.w * 0.28, roofY + 2.25, def.z - def.d * 0.24, 'VisualOnly', 0, 0, 0, false);
        bBox(m.hazardOrange, 0.16, 0.16, 0.16, def.x - def.w * 0.28, roofY + 0.35, def.z - def.d * 0.24);
      }

      // Exposed steel truss / outrigger frame on one facade + roof catwalk grating.
      const trussSide = (idx % 2 === 0 ? -1 : 1) as 1 | -1;
      const tx = def.x + trussSide * (def.w / 2 + 0.05);
      for (const dz of [-def.d * 0.3, def.d * 0.3]) {
        bBox(m.anodized, 0.1, def.h + 0.5, 0.12, tx, baseY + (def.h + 0.5) / 2, def.z + dz);
      }
      for (let i = 0; i < 2; i++) {
        const y0 = baseY + def.h * (0.25 + i * 0.45);
        bBox(m.anodized, 0.09, 0.11, def.d * 0.6, tx, y0, def.z);
        bBox(m.anodized, 0.08, 0.1, Math.hypot(def.h * 0.45, def.d * 0.6) * 0.78, tx, y0 + def.h * 0.21, def.z, 'VisualOnly', 0.76 * (i === 0 ? 1 : -1), 0, 0);
      }
      // Catwalk strip on roof side (grate + railing posts).
      const catX = def.x + trussSide * (def.w * 0.5 - 0.42);
      bBox(m.grate, 0.72, 0.05, def.d - 0.9, catX, roofY + 0.16, def.z);
      bBox(m.anodized, 0.06, 0.84, 0.06, catX + trussSide * 0.3, roofY + 0.58, def.z - def.d * 0.36);
      bBox(m.anodized, 0.06, 0.84, 0.06, catX + trussSide * 0.3, roofY + 0.58, def.z + def.d * 0.36);
      bBox(m.anodized, 0.05, 0.05, def.d - 0.7, catX + trussSide * 0.3, roofY + 1.0, def.z);

      // Heavy industrial pipes with brackets along another corner.
      const pipeX = def.x - trussSide * (def.w / 2 - 0.38);
      for (let i = 0; i < 2; i++) {
        const off = i * 0.3 - 0.15;
        const pipe = addMesh(new THREE.CylinderGeometry(0.065, 0.065, def.h - 0.4, 12), i === 0 ? m.anodized : m.metalDark, pipeX + off, baseY + def.h / 2 + 0.1, def.z + def.d / 2 + 0.045);
        pipe.castShadow = true;
        // elbow to roof
        bBox(m.anodized, 0.15, 0.15, 0.07, pipeX + off, baseY + 0.55, def.z + def.d / 2 + 0.035);
      }
      for (let i = 0; i < 3; i++) {
        bBox(m.carbon, 0.54, 0.09, 0.07, pipeX, baseY + 1.2 + i * 1.55, def.z + def.d / 2 + 0.035);
      }
      // Horizontal roof-edge pipe.
      addMesh(new THREE.CylinderGeometry(0.08, 0.08, def.d + 0.1, 12), m.metalDark, def.x - trussSide * (def.w / 2 - 0.35), baseY + def.h + 0.24, def.z, 'VisualOnly', Math.PI / 2, 0, 0);

      // Ribbon windows / glowing slit panels on facades.
      const faces: Array<'n' | 's' | 'e' | 'w'> = ['n', 's', 'e', 'w'];
      for (const face of faces) {
        const alongX = face === 'n' || face === 's';
        const faceLen = alongX ? def.w : def.d;
        const count = Math.max(1, Math.floor(faceLen / 3.1));
        for (let i = 0; i < count; i++) {
          if ((i + idx + (face === 'n' ? 1 : face === 'e' ? 2 : 0)) % 3 === 0) continue; // keep walls graphic & sparse
          const along = (alongX ? def.x : def.z) - faceLen / 2 + ((i + 0.5) * faceLen) / count;
          const y = baseY + def.h * 0.56;
          const sign = face === 's' || face === 'e' ? 1 : -1;
          const nx = alongX ? 0 : sign;
          const nz = alongX ? sign : 0;
          const ww = Math.min(1.65, faceLen / count - 0.55);
          const wh = 0.56;
          const fx = alongX ? along : def.x + nx * (def.w / 2 + 0.02);
          const fz = alongX ? def.z + nz * (def.d / 2 + 0.02) : along;
          // dark steel frame
          bBox(m.anodized, alongX ? ww + 0.12 : 0.08, wh + 0.12, alongX ? 0.08 : ww + 0.12, fx, y, fz);
          // glass pane
          bBox(m.glass, alongX ? ww : 0.07, wh, alongX ? 0.07 : ww, alongX ? along : fx + nx * 0.03, y, alongX ? fz + nz * 0.03 : along);
          // LED indicator line on some panes
          if ((i + idx) % 2 === 0) {
            bBox((i + idx) % 4 === 0 ? m.neonCyan : m.neonAcid, alongX ? ww * 0.72 : 0.04, 0.045, alongX ? 0.04 : ww * 0.72, alongX ? along : fx + nx * 0.075, y + wh * 0.3, alongX ? fz + nz * 0.075 : along, 'VisualOnly', 0, 0, 0, false);
          }
        }
      }

      // Industrial airlock door + graphic canopy on the awning-facing facade.
      if (def.awning) {
        const face = def.awning;
        const alongX = face === 'n' || face === 's';
        const sign = face === 's' || face === 'e' ? 1 : -1;
        const doorW = 1.28;
        const doorH = 2.2;
        const fx = alongX ? def.x : def.x + sign * (def.w / 2 + 0.035);
        const fz = alongX ? def.z + sign * (def.d / 2 + 0.035) : def.z;
        // dark carbon door slab
        bBox(m.carbon, alongX ? doorW : 0.09, doorH, alongX ? 0.09 : doorW, fx, baseY + doorH / 2, fz, 'VisualOnly');
        // white/steel door leaves seams
        bBox(m.anodized, alongX ? 0.06 : 0.11, doorH - 0.14, alongX ? 0.11 : 0.06, fx, baseY + doorH / 2, fz, 'VisualOnly');
        // glowing airlock frame (neon accent)
        const nOff = 0.055;
        for (const s of [-1, 1] as const) {
          bBox(accent, alongX ? 0.065 : 0.12, doorH + 0.16, alongX ? 0.12 : 0.065, alongX ? fx + s * (doorW / 2 + 0.05) : fx + sign * nOff, baseY + doorH / 2, alongX ? fz + sign * nOff : fz + s * (doorW / 2 + 0.05), 'VisualOnly', 0, 0, 0, false);
        }
        bBox(accent, alongX ? doorW + 0.16 : 0.12, 0.065, alongX ? 0.12 : doorW + 0.16, alongX ? fx : fx + sign * nOff, baseY + doorH + 0.06, alongX ? fz + sign * nOff : fz, 'VisualOnly', 0, 0, 0, false);
        // steel canopy over door
        const canY = baseY + doorH + 0.95;
        const cw = alongX ? 2.3 : 1.15;
        bBox(m.grate, cw, 0.07, 0.78, alongX ? fx : fx + sign * 0.38, canY, alongX ? fz + sign * 0.38 : fz);
        bBox(m.carbon, alongX ? 2.0 : 0.06, 0.07, alongX ? 0.06 : 2.0, alongX ? fx : fx + sign * 0.03, canY - 0.01, alongX ? fz + sign * 0.03 : fz);
        // threshold hazard mat
        const matMesh = tagLayer(new THREE.Mesh(new THREE.PlaneGeometry(alongX ? 1.9 : 0.7, alongX ? 0.7 : 1.9), m.hazardOrange), 'VisualOnly');
        matMesh.rotation.x = -Math.PI / 2;
        matMesh.position.set(alongX ? fx : fx + sign * 0.6, baseY + 0.022, alongX ? fz + sign * 0.6 : fz);
        scene.add(matMesh);
        // door label sign
        addWallSign(`LAB ${String((idx % 9) + 1).padStart(2, '0')}`, 'AUTHORIZED PERSONNEL', v === 1 ? COLORS.cyan : v === 2 ? COLORS.magenta : COLORS.acid, 1.2, 0.38, alongX ? fx : fx + sign * 0.05, baseY + doorH + 0.25, alongX ? fz + sign * 0.05 : fz, face);
      }

      // Giant stencil number / sector callout + hazard base stripe on street-facing sides.
      const num = String(((idx % 12) + 1)).padStart(2, '0');
      const sFace: 'n' | 's' | 'e' | 'w' = def.awning && (def.awning === 's' || def.awning === 'n') ? (def.awning === 's' ? 's' : 'n') : idx % 2 === 0 ? 's' : 'e';
      if (sFace === 's' || sFace === 'n') {
        const sg = sFace === 's' ? 1 : -1;
        addStencil(num, v === 1 ? COLORS.cyan : v === 2 ? COLORS.magenta : COLORS.acid, 1.8, 0.9, def.x + (idx % 2 === 0 ? def.w * 0.2 : -def.w * 0.2), baseY + def.h * 0.38, def.z + sg * (def.d / 2 + 0.03), sFace);
        bBox(v === 1 ? m.hazardOrange : m.hazardAcid, def.w * 0.44, 0.26, 0.04, def.x - def.w * 0.22, baseY + 0.62, def.z + sg * (def.d / 2 + 0.035));
      } else {
        const sg = sFace === 'e' ? 1 : -1;
        addStencil(num, v === 1 ? COLORS.cyan : v === 2 ? COLORS.magenta : COLORS.acid, 1.8, 0.9, def.x + sg * (def.w / 2 + 0.03), baseY + def.h * 0.38, def.z + (idx % 2 === 0 ? def.d * 0.2 : -def.d * 0.2), sFace);
        bBox(v === 1 ? m.hazardOrange : m.hazardAcid, 0.04, 0.26, def.d * 0.44, def.x + sg * (def.w / 2 + 0.035), baseY + 0.62, def.z - def.d * 0.22);
      }

      // Bell tower landmark → brutalist comms / command tower.
      if (def.bellTower) {
        const towerH = 6.4;
        const towerX = def.x - def.w * 0.26;
        const towerZ = def.z + def.d * 0.12;
        const towerBottom = baseY + def.h;
        const towerTop = towerBottom + towerH;
        bBlock(m.carbonMid, 2.6, towerH, 2.6, towerX, towerBottom + towerH / 2, towerZ, 'VisualOnly', 0, 0.28);
        bBox(m.concrete, 2.9, 0.32, 2.9, towerX, towerTop + 0.16, towerZ);
        bBox(m.anodized, 2.2, 0.55, 2.2, towerX, towerTop + 0.6, towerZ);
        // cyan corner LED strips
        for (const sx of [-1, 1] as const) {
          for (const sz of [-1, 1] as const) {
            bBox(m.neonCyan, 0.06, towerH * 0.72, 0.06, towerX + sx * 1.34, towerBottom + towerH * 0.48, towerZ + sz * 1.34, 'VisualOnly', 0, 0, 0, false);
          }
        }
        // louver slats
        for (let i = 0; i < 4; i++) {
          bBox(m.carbon, 1.6, 0.16, 0.05, towerX, towerBottom + 1.2 + i * 0.42, towerZ - 1.32);
          bBox(m.carbon, 1.6, 0.16, 0.05, towerX, towerBottom + 1.2 + i * 0.42, towerZ + 1.32);
        }
        addWallSign('SECTOR 04', 'RESEARCH CAMPUS // LOCKDOWN', COLORS.cyan, 2.1, 0.66, towerX, towerBottom + towerH * 0.72, towerZ - 1.34, 'n');
        // antenna mast + acid beacon
        bBox(m.anodized, 0.14, 3.2, 0.14, towerX, towerTop + 2.4, towerZ);
        addMesh(new THREE.SphereGeometry(0.2, 12, 10), m.neonAcid, towerX, towerTop + 4.1, towerZ, 'VisualOnly', 0, 0, 0, false);
        bBox(m.anodized, 1.2, 0.08, 0.08, towerX, towerTop + 3.3, towerZ);
      }
      return;
    }

    if (def.kind === 'castle') {
      raySolids.push({ box, kind: 'wall' });
      const wall = bBlock(m.concrete, def.w, def.h, def.d, def.x, baseY + def.h / 2, def.z, 'BulletHitbox', 0, 0.2);
      wall.receiveShadow = true;
      const topY = baseY + def.h;
      // carbon cap + angular parapet blocks + cyan/red signal band
      bBox(m.carbon, def.w + 0.12, 0.24, def.d + 0.12, def.x, topY - 0.16, def.z);
      bBox(m.neonCyan, def.w + 0.14, 0.055, def.d + 0.14, def.x, topY - 0.36, def.z, 'VisualOnly', 0, 0, 0, false);
      const countX = Math.max(1, Math.round(def.w / 1.8));
      const countZ = Math.max(1, Math.round(def.d / 1.8));
      for (const sz of [-1, 1] as const) {
        for (let i = 0; i < countX; i += 2) {
          const mx = def.x - def.w / 2 + ((i + 0.5) * def.w) / countX;
          bBlock(m.concreteDim, Math.min(0.95, def.w / countX - 0.12), 0.5, 0.42, mx, topY + 0.25, def.z + sz * (def.d / 2 - 0.21), 'VisualOnly', 0, 0.1);
          if ((i + (sz > 0 ? 1 : 0)) % 4 === 0) {
            bBox(m.neonOrange, 0.12, 0.08, 0.46, mx, topY + 0.53, def.z + sz * (def.d / 2 - 0.21), 'VisualOnly', 0, 0, 0, false);
          }
        }
      }
      for (const sx of [-1, 1] as const) {
        for (let i = 0; i < countZ; i += 2) {
          const mz = def.z - def.d / 2 + ((i + 0.5) * def.d) / countZ;
          bBlock(m.concreteDim, 0.42, 0.5, Math.min(0.95, def.d / countZ - 0.12), def.x + sx * (def.w / 2 - 0.21), topY + 0.25, mz, 'VisualOnly', 0, 0.1);
        }
      }
      // dark recessed wall slots + hazard base band + steel buttresses
      const slitCountX = Math.max(1, Math.floor(def.w / 3.4));
      for (let i = 0; i < slitCountX; i++) {
        const mx = def.x - def.w / 2 + ((i + 0.5) * def.w) / slitCountX;
        for (const sz of [-1, 1] as const) {
          bBox(m.carbon, 0.9, 0.28, 0.05, mx, topY - def.h * 0.42, def.z + sz * (def.d / 2 + 0.02));
          if (i === 0) bBox(m.neonCyan, 0.55, 0.06, 0.06, mx, topY - def.h * 0.42, def.z + sz * (def.d / 2 + 0.05), 'VisualOnly', 0, 0, 0, false);
        }
      }
      bBox(m.hazardOrange, def.w + 0.06, 0.2, def.d + 0.06, def.x, baseY + 0.2, def.z);
      return;
    }

    if (def.kind === 'ruin') {
      raySolids.push({ box, kind: 'wall' });
      // Fractured cold alien basalt block with stepped slabs, exposed rebar and moss.
      const wall = bBlock(m.rockDark, def.w, def.h, def.d, def.x, baseY + def.h / 2, def.z, 'BulletHitbox', 0, 0.22);
      wall.receiveShadow = true;
      const moss = addMesh(new THREE.BoxGeometry(def.w * 0.72, 0.13, def.d + 0.05), m.moss, def.x - def.w * 0.05, baseY + def.h + 0.065, def.z);
      moss.receiveShadow = true;
      // stepped rock/concrete fragments
      bBlock(m.rock, def.w * 0.34, 0.36, def.d * 0.6, def.x + def.w * 0.24, baseY + def.h + 0.18, def.z + def.d * 0.12, 'VisualOnly', 0.28, 0.12, 0, 0.18);
      bBlock(m.rockDark, def.w * 0.2, 0.28, def.d * 0.44, def.x - def.w * 0.26, baseY + def.h + 0.14, def.z - def.d * 0.14, 'VisualOnly', -0.35, 0.1, 0, 0.12);
      // exposed rebar rods
      for (let i = 0; i < 4; i++) {
        const rx = def.x - def.w * 0.32 + i * (def.w * 0.18);
        addMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72 + (i % 2) * 0.22, 6), m.metalDark, rx, baseY + def.h + 0.32, def.z - def.d * 0.15, 'VisualOnly', 0.35 + i * 0.12, 0, i * 0.22 - 0.3);
      }
      return;
    }

    if (def.kind === 'fountain') {
      raySolids.push({ box, kind: 'wall' });
      raySolids.push({ box: centeredBox(def.x, def.h, def.z, 0.7, 1.05, 0.7), kind: 'wall' });
      // 1:1 half-cover basin (octagonal, exactly h=0.92m), energy pool and holographic beacon.
      const basin = addMesh(new THREE.CylinderGeometry(1.52, 1.6, def.h, 8), m.carbonMid, def.x, def.h / 2, def.z, 'BulletHitbox');
      basin.receiveShadow = true;
      // white concrete rim + hazard ticks
      const rim = addMesh(new THREE.TorusGeometry(1.5, 0.12, 6, 8), m.concrete, def.x, def.h - 0.02, def.z, 'VisualOnly', Math.PI / 2, Math.PI / 8, 0);
      rim.castShadow = true;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        bBox(i % 2 === 0 ? m.neonCyan : m.neonMagenta, 0.28, 0.06, 0.1, def.x + Math.sin(a) * 1.48, def.h + 0.06, def.z + Math.cos(a) * 1.48, 'VisualOnly', 0, a, 0, false);
      }
      const water = addMesh(new THREE.CylinderGeometry(1.32, 1.32, 0.09, 24), m.water, def.x, 0.79, def.z, 'VisualOnly');
      water.receiveShadow = false;
      fountainWater = water;

      // central emitter pylon (matches the extra 0.7x0.7x1.05 collider)
      addMesh(new THREE.CylinderGeometry(0.28, 0.38, 1.05, 8), m.carbon, def.x, def.h + 0.525, def.z, 'BulletHitbox');
      bBox(m.concrete, 0.62, 0.16, 0.62, def.x, def.h + 1.03, def.z, 'VisualOnly', 0, 0, 0, false);
      addMesh(new THREE.CylinderGeometry(0.1, 0.14, 0.55, 10), m.anodized, def.x, def.h + 1.35, def.z);
      addMesh(new THREE.TorusGeometry(0.42, 0.035, 6, 24), m.neonCyan, def.x, def.h + 0.48, def.z, 'VisualOnly', Math.PI / 2, 0, 0, false);
      addMesh(new THREE.TorusGeometry(0.3, 0.028, 6, 20), m.neonAcid, def.x, def.h + 0.52, def.z, 'VisualOnly', Math.PI / 2, 0, 0.4, false);
      // holographic diamond head
      const holo = addMesh(new THREE.OctahedronGeometry(0.32, 0), m.neonCyan, def.x, def.h + 1.95, def.z, 'VisualOnly', 0, 0.3, 0, false);
      holo.scale.set(1, 1.3, 1);
      const holo2 = addMesh(new THREE.OctahedronGeometry(0.2, 0), m.neonAcid, def.x, def.h + 1.95, def.z, 'VisualOnly', 0, -0.4, 0, false);
      holo2.scale.set(1, 1.2, 1);
      return;
    }

    if (def.kind === 'barricade') {
      raySolids.push({ box, kind: 'wall' });
      const baseH = def.h * 0.55;
      const base = bBlock(m.concreteDim, def.w, baseH, def.d, def.x, baseY + baseH / 2, def.z, 'BulletHitbox', 0, 0.16);
      base.receiveShadow = true;
      // carbon steel reinforcement plates
      bBox(m.carbon, def.w + 0.06, 0.26, def.d + 0.06, def.x, baseY + baseH - 0.14, def.z);
      bBox(m.hazardOrange, def.w + 0.08, 0.16, def.d + 0.08, def.x, baseY + baseH * 0.45, def.z);
      const upperH = def.h - baseH;
      const upper = bBlock(m.carbonMid, def.w * 0.9, upperH, def.d * 0.78, def.x, baseY + baseH + upperH / 2, def.z, 'BulletHitbox', 0, 0.12);
      upper.receiveShadow = true;
      for (let i = 0; i < 3; i++) {
        bBox(m.anodized, def.w * 0.82, 0.12, 0.05, def.x, baseY + baseH + 0.16 + i * (upperH * 0.28), def.z - def.d * 0.4);
      }
      bBox(m.neonOrange, def.w * 0.82, 0.06, 0.06, def.x, baseY + baseH + upperH - 0.08, def.z - def.d * 0.41, 'VisualOnly', 0, 0, 0, false);
      addStencil('X', COLORS.orange, 0.7, 0.7, def.x, baseY + def.h * 0.78, def.z - def.d * 0.4, 'n');
      return;
    }

    // Default: industrial deployable cover crate (half-cover, exact footprint).
    raySolids.push({ box, kind: 'crate' });
    const crateMat = houseIndex % 3 === 0 ? m.carbonMid : m.concreteDim;
    const accent = houseIndex % 3 === 0 ? m.neonCyan : houseIndex % 3 === 1 ? m.neonAcid : m.neonMagenta;
    houseIndex++;
    const crate = bBlock(crateMat, def.w, def.h, def.d, def.x, baseY + def.h / 2, def.z, 'BulletHitbox', 0, 0.12);
    crate.receiveShadow = true;
    // dark frame bands, hazard base, neon accent
    bBox(m.carbon, def.w + 0.035, 0.12, def.d + 0.035, def.x, baseY + 0.1, def.z);
    bBox(m.carbon, def.w + 0.035, 0.14, def.d + 0.035, def.x, baseY + def.h - 0.08, def.z);
    bBox(accent, def.w * 0.56, 0.055, def.d * 0.62, def.x, baseY + def.h + 0.025, def.z, 'VisualOnly', 0, 0, 0, false);
    addStencil('C-04', COLORS.acid, Math.min(1.1, def.w * 0.65), Math.min(0.42, def.h * 0.42), def.x, baseY + def.h * 0.5, def.z + def.d / 2 + 0.03, 's');
    bBox(m.hazardOrange, def.w * 0.5, 0.16, 0.04, def.x - def.w * 0.2, baseY + 0.28, def.z - def.d / 2 - 0.03);
  };

  for (const solid of ITALIAN_SOLIDS) addSolid(solid);

  // -------------------------------------------------------------------------
  // 5. Perimeter concrete barrier, brutalist signal pylons, alien terrain edges
  // -------------------------------------------------------------------------
  const t = WALL_THICKNESS;
  const fullW = ITALIAN_HALF_X * 2 + t * 2;
  const fullD = ITALIAN_HALF_Z * 2 + t * 2;
  const addPerimeterBarrier = (x: number, z: number, w: number, d: number, h: number, mat: THREE.Material) => {
    const mmat = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), 'OutOfBounds');
    mmat.position.set(x, h / 2, z);
    mmat.castShadow = true;
    mmat.receiveShadow = true;
    scene.add(mmat);
    const bBoxCol = centeredBox(x, 0, z, w, h, d);
    boundaryBoxes.push(bBoxCol);
    raySolids.push({ box: bBoxCol, kind: 'wall' });
  };
  // North & East tall clean precast walls + carbon caps + cyan safety band
  addPerimeterBarrier(0, -ITALIAN_HALF_Z - t / 2, fullW, t, 5.2, m.concrete);
  addPerimeterBarrier(ITALIAN_HALF_X + t / 2, 0, t, fullD, 5.2, m.concrete);
  // West & South 1.65m low carbon/concrete seawall barriers
  addPerimeterBarrier(-ITALIAN_HALF_X - t / 2, 0, t, fullD, 1.65, m.carbonMid);
  addPerimeterBarrier(0, ITALIAN_HALF_Z + t / 2, fullW, t, 1.65, m.carbonMid);

  // wall caps & hazard stripes on top (visual only)
  bBox(m.carbon, fullW, 0.24, t + 0.14, 0, 5.14, -ITALIAN_HALF_Z - t / 2);
  bBox(m.neonCyan, fullW - 0.8, 0.06, 0.1, 0, 4.72, -ITALIAN_HALF_Z - 0.1, 'VisualOnly', 0, 0, 0, false);
  bBox(m.carbon, t + 0.14, 0.24, fullD, ITALIAN_HALF_X + t / 2, 5.14, 0);
  bBox(m.neonCyan, 0.1, 0.06, fullD - 0.8, ITALIAN_HALF_X - 0.1, 4.72, 0, 'VisualOnly', 0, 0, 0, false);
  bBox(m.carbon, t + 0.12, 0.18, fullD, -ITALIAN_HALF_X - t / 2, 1.62, 0);
  bBox(m.hazardAcid, 0.1, 0.11, fullD - 1, -ITALIAN_HALF_X + 0.01, 1.44, 0);
  bBox(m.carbon, fullW, 0.18, t + 0.12, 0, 1.62, ITALIAN_HALF_Z + t / 2);
  bBox(m.hazardAcid, fullW - 1, 0.11, 0.1, 0, 1.44, ITALIAN_HALF_Z - 0.01);

  // Signage on interior of perimeter walls
  addWallSign('SECTOR 04', 'MARATHON FIELD TEST // EAST WALL', COLORS.cyan, 5.4, 1.65, ITALIAN_HALF_X - 0.03, 3.25, 8.4, 'w');
  addWallSign('CAUTION', 'LIVE TEST ZONE // AUTHORIZED UNITS ONLY', COLORS.orange, 4.8, 1.45, -ITALIAN_HALF_X + 0.03, 3.0, -2.2, 'e');
  addStencil('07', COLORS.acid, 3.2, 1.6, 6.0, 3.1, -ITALIAN_HALF_Z + 0.06, 's');
  addStencil('09', COLORS.magenta, 3.2, 1.6, 31.0, 3.1, ITALIAN_HALF_Z - 0.06, 'n');

  // Concrete buttresses / truss fins along the north wall (visual rhythm).
  for (let x = -30; x <= 30; x += 10) {
    bBox(m.carbonMid, 0.72, 5.2, 0.08, x, 2.6, -ITALIAN_HALF_Z + 0.04);
    bBox(m.anodized, 0.8, 0.16, 0.1, x, 5.18, -ITALIAN_HALF_Z + 0.05);
  }
  for (let z = -18; z <= 18; z += 9) {
    bBox(m.carbonMid, 0.08, 5.2, 0.72, ITALIAN_HALF_X - 0.04, 2.6, z);
    bBox(m.anodized, 0.1, 0.16, 0.8, ITALIAN_HALF_X - 0.05, 5.18, z);
  }

  // Corner signal pylons (replacing Mediterranean watchtowers) — visual only outside play bounds.
  const towerCoords: Array<[number, number]> = [
    [15.6, -26.4],
    [38.6, -26.4],
    [38.6, -9.6],
    [-13.8, -26.4],
  ];
  towerCoords.forEach(([tx, tz], index) => {
    const accent = index % 2 === 0 ? m.neonAcid : m.neonCyan;
    bBlock(m.concrete, 3.4, 8.2, 3.4, tx, 4.1, tz, 'VisualOnly', 0, 0.32);
    bBox(m.carbon, 3.8, 0.5, 3.8, tx, 8.3, tz);
    bBlock(m.carbonMid, 2.4, 2.4, 2.4, tx, 9.7, tz, 'VisualOnly', 0, 0.25);
    bBox(accent, 2.5, 0.12, 2.5, tx, 8.62, tz, 'VisualOnly', 0, 0, 0, false);
    bBox(m.anodized, 0.16, 4.2, 0.16, tx, 12.1, tz);
    addMesh(new THREE.SphereGeometry(0.22, 10, 8), accent, tx, 14.3, tz, 'VisualOnly', 0, 0, 0, false);
    addStencil(index % 2 === 0 ? '01' : '02', index % 2 === 0 ? COLORS.acid : COLORS.cyan, 1.5, 0.8, tx, 5.8, tz + 1.73, 's');
  });

  // Distant brutalist megastructure silhouettes in fog.
  const farMat = track(
    new THREE.MeshStandardMaterial({
      color: '#aebac4',
      roughness: 0.95,
      metalness: 0.05,
      envMapIntensity: 0.3,
    }),
  ) as THREE.MeshStandardMaterial;
  farMat.userData.worldRealistic = true;
  const farBlocks: Array<[number, number, number, number]> = [
    [-62, -54, 16, 42], [-28, -68, 22, 55], [18, -72, 14, 38], [58, -58, 18, 48],
    [72, -12, 16, 34], [68, 26, 20, 44], [30, 58, 24, 36], [-20, 62, 16, 30], [-66, 30, 18, 38], [-74, -10, 12, 28],
  ];
  farBlocks.forEach(([fx, fz, fw, fh], i) => {
    bBlock(farMat, fw, fh, fw * 0.8, fx, fh / 2 - 2, fz, 'VisualOnly', (i % 3) * 0.22, fw * 0.2);
    if (i % 2 === 0) {
      bBox(m.carbonMid, fw * 0.45, fh * 0.35, fw * 0.42, fx + fw * 0.2, fh * 0.82 - 2, fz);
    }
  });

  // Snow-capped alpine range surrounding the research campus (cold alien peaks in the fog).
  const snowCapTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#edf3f7';
      ctx.fillRect(0, 0, w, h);
      const srng = mulberry32(2718);
      for (let i = 0; i < 18; i++) {
        const x = srng() * w;
        const y = srng() * h;
        const r = 16 + srng() * 38;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, srng() > 0.5 ? 'rgba(170,193,211,0.32)' : 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
    { repeat: [2, 2], srgb: true },
  );
  snowCapTex.wrapS = THREE.RepeatWrapping;
  snowCapTex.wrapT = THREE.RepeatWrapping;
  const mountainRockMat = track(
    standardMaterial('#8c99a5', { map: makeRockTexture(), roughness: 0.95, metalness: 0.02, envMapIntensity: 0.35 }),
  ) as THREE.MeshStandardMaterial;
  mountainRockMat.userData.worldRealistic = true;
  const snowCapMat = track(
    standardMaterial('#f0f5f8', {
      map: snowCapTex,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.55,
      emissive: new THREE.Color('#5d7388'),
      emissiveIntensity: 0.12,
    }),
  ) as THREE.MeshStandardMaterial;
  snowCapMat.userData.worldRealistic = true;
  const addSnowMountain = (mx: number, mz: number, radius: number, height: number, seed: number) => {
    const local = mulberry32(seed);
    const group = new THREE.Group();
    group.position.set(mx, -1.4, mz);
    group.rotation.y = local() * Math.PI * 2;
    const addPeak = (ox: number, oz: number, r: number, h: number, snow = true) => {
      const sides = 6 + Math.floor(local() * 3);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(r, h, sides, 3), mountainRockMat);
      rock.position.set(ox, h / 2, oz);
      rock.scale.z = 0.78 + local() * 0.3;
      rock.castShadow = false;
      rock.receiveShadow = false;
      group.add(rock);
      if (snow) {
        const capH = h * (0.34 + local() * 0.1);
        const capR = r * (capH / h) * 1.08 + 0.5;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(capR, capH, sides, 2), snowCapMat);
        cap.position.set(ox, h - capH / 2 + 0.25, oz);
        cap.scale.z = rock.scale.z;
        cap.castShadow = false;
        cap.receiveShadow = false;
        group.add(cap);
      }
    };
    addPeak(0, 0, radius, height, true);
    addPeak(radius * 0.55, radius * 0.22, radius * 0.56, height * 0.62, true);
    addPeak(-radius * 0.48, -radius * 0.18, radius * 0.48, height * 0.54, true);
    scene.add(group);
  };
  const mountainSpecs: Array<[number, number, number, number]> = [
    [-58, -52, 20, 27], [-24, -62, 25, 36], [12, -58, 21, 31], [44, -50, 18, 24],
    [62, -22, 20, 30], [60, 12, 18, 26], [56, 40, 20, 29], [26, 56, 19, 27],
    [-8, 62, 24, 34], [-40, 54, 19, 26], [-62, 26, 18, 25], [-64, -14, 21, 31],
    [-82, -38, 28, 41], [78, -42, 26, 39], [76, 34, 25, 36], [-10, 84, 30, 43],
  ];
  mountainSpecs.forEach(([mx, mz, radius, height], i) => addSnowMountain(mx, mz, radius, height, 700 + i * 17));

  // Jagged cold alien rock formations + moss shelves outside the walls.
  const rng = mulberry32(9042);
  const rockPositions: Array<[number, number, number, number]> = [
    [-44, 16, 6.5, 5.8], [-46, -14, 8, 8.5], [-24, -33, 7, 6.4], [4, -36, 9, 9.2],
    [28, -36, 6, 5.4], [48, -22, 7.5, 7.2], [49, 6, 6, 5.2], [30, 34, 8, 6.8],
    [-4, 36, 7, 5.6], [-28, 34, 6, 4.8], [-46, 4, 5.5, 4.6], [14, 38, 5.5, 4.4],
  ];
  rockPositions.forEach(([rx, rz, rw, rh], i) => {
    const rock = bBlock(i % 3 === 0 ? m.rock : m.rockDark, rw, rh, rw * (0.72 + (i % 4) * 0.08), rx, rh / 2 - 0.4, rz, 'VisualOnly', rng() * 1.4, rw * 0.22, (rng() - 0.5) * 0.18, (rng() - 0.5) * 0.16);
    rock.castShadow = false;
    const cap = bBlock(i % 2 === 0 ? snowCapMat : m.moss, rw * 0.58, 0.22, rw * 0.44, rx + (rng() - 0.5) * 1.2, rh * 0.94 - 0.4, rz + (rng() - 0.5) * 1.2, 'VisualOnly', rng() * 1.2, 0.14);
    cap.castShadow = false;
  });

  // Low mist sheets for atmospheric perspective near edge lanes.
  const mistTex = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(220,235,245,0.5)');
    g.addColorStop(0.6, 'rgba(220,235,245,0.18)');
    g.addColorStop(1, 'rgba(220,235,245,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { srgb: true });
  const mistMat = track(
    new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
  ) as THREE.MeshBasicMaterial;
  mistMat.userData.worldRealistic = true;
  const mistSpots: Array<[number, number, number, number, number]> = [
    [-27, 1.2, -20, 16, 3.2], [29, 1.4, -19, 15, 3], [-8, 1.0, 21.8, 17, 2.6], [24, 1.2, 18, 14, 2.8],
  ];
  for (const [mx, my, mz, mw, mh] of mistSpots) {
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), mistMat);
    mist.position.set(mx, my, mz);
    mist.rotation.y = Math.atan2(-mx, -mz);
    mist.renderOrder = 4;
    scene.add(mist);
  }

  // Subtle spawn pad rings: acid/cyan for Blue, magenta/orange for Red.
  const bluePadMat = track(
    new THREE.MeshBasicMaterial({ color: COLORS.acid, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  ) as THREE.MeshBasicMaterial;
  bluePadMat.userData.worldRealistic = true;
  const redPadMat = track(
    new THREE.MeshBasicMaterial({ color: COLORS.magenta, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  ) as THREE.MeshBasicMaterial;
  redPadMat.userData.worldRealistic = true;
  for (const s of ITALIAN_TEAM_SPAWNS.blue) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 20), bluePadMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, 0.026, s.z);
    scene.add(ring);
  }
  for (const s of ITALIAN_TEAM_SPAWNS.red) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 20), redPadMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, ITALIAN_CASTLE_HEIGHT + 0.045, s.z);
    scene.add(ring);
  }

  // -------------------------------------------------------------------------
  // 6. Interactive health pickup pad (same runtime contract)
  // -------------------------------------------------------------------------
  const healthPads: HealthPadVisual[] = [];
  const padBaseMat = track(
    new THREE.MeshStandardMaterial({ color: '#222a30', roughness: 0.42, metalness: 0.6, envMapIntensity: 1.1 }),
  ) as THREE.MeshStandardMaterial;
  padBaseMat.userData.worldRealistic = true;
  const padGlowMat = track(
    new THREE.MeshBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  ) as THREE.MeshBasicMaterial;
  padGlowMat.userData.worldRealistic = true;
  const crossMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0a2a31',
      roughness: 0.25,
      metalness: 0.25,
      emissive: new THREE.Color(COLORS.cyan),
      emissiveIntensity: 2.0,
    }),
  ) as THREE.MeshStandardMaterial;
  crossMat.userData.worldRealistic = true;
  const kitMat = track(
    new THREE.MeshStandardMaterial({ color: '#dfe4e6', roughness: 0.45, metalness: 0.15, map: makeConcreteTexture('#dfe3e2', 'rgba(70,82,88,0.35)', 61) }),
  ) as THREE.MeshStandardMaterial;
  kitMat.userData.worldRealistic = true;

  for (const def of ITALIAN_HEALTH_PADS) {
    const base = addMesh(new THREE.CylinderGeometry(0.88, 0.98, 0.14, 6), padBaseMat, def.x, 0.07, def.z);
    base.receiveShadow = true;
    bBox(m.concrete, 1.26, 0.12, 0.34, def.x, 0.06, def.z, 'VisualOnly', 0, Math.PI / 4, 0);
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.84, 24), padGlowMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(def.x, 0.15, def.z);
    scene.add(ringMesh);

    const floatingGroup = new THREE.Group();
    floatingGroup.position.set(def.x, 0.88, def.z);
    const boxMesh = new THREE.Mesh(chamferedBlockGeometry(0.58, 0.42, 0.3, 0.05), kitMat);
    boxMesh.castShadow = true;
    floatingGroup.add(boxMesh);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.32), m.carbon);
    band.position.y = 0.12;
    floatingGroup.add(band);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.31), crossMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.31), crossMat);
    floatingGroup.add(crossH, crossV);
    scene.add(floatingGroup);
    healthPads.push({ def, floatingGroup, ringMesh, cooldownUntil: 0 });
  }

  // Mark all materials created here so the generic map material pass keeps their authored PBR look.
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) mat.userData.worldRealistic = true;
  });

  const dynamicExclude = new Set<THREE.Object3D>();
  if (fountainWater) dynamicExclude.add(fountainWater);
  for (const hp of healthPads) {
    dynamicExclude.add(hp.floatingGroup);
    dynamicExclude.add(hp.ringMesh);
  }
  mergeGroupByMaterial(scene, { exclude: dynamicExclude });

  return { healthPads, fountainWater };
}
