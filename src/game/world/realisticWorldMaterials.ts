import * as THREE from 'three';
import { bumpEnabled, canvasTexture, mulberry32 } from '../artKit';
import type { MapId } from '../types';

type Cat =
  | 'snow'
  | 'rock'
  | 'stone'
  | 'stoneDark'
  | 'plaster'
  | 'terracotta'
  | 'wood'
  | 'marble'
  | 'tile'
  | 'metal'
  | 'gold'
  | 'corrugated'
  | 'concrete'
  | 'cloth'
  | 'foliage'
  | 'sandstone'
  | 'wallpaper';

interface CatDef {
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  bump: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  repeat: [number, number];
  roughness: number;
  metalness: number;
  env: number;
  bumpScale: number;
  lift?: number;
  desat?: number;
}

const texCache = new Map<string, THREE.CanvasTexture>();
function tex(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, srgb: boolean, repeat: [number, number]): THREE.CanvasTexture {
  const ck = `${key}:${srgb ? 'c' : 'd'}`;
  let t = texCache.get(ck);
  if (!t) {
    const cast = ((ctx: CanvasRenderingContext2D, cw: number, ch: number) => draw(ctx, cw, ch)) as (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
    t = canvasTexture(w, h, cast, { srgb, repeat, anisotropy: 4 });
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.userData.disposeWithWorld = false;
    t.userData.keep = true;
    t.needsUpdate = true;
    texCache.set(ck, t);
  }
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, color: string, alpha: number, minR = 0.5, maxR = 2.5): void {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, minR + rng() * (maxR - minR), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function blotches(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, color: string, alpha = 0.16): void {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const rx = 8 + rng() * w * 0.2;
    const ry = 8 + rng() * h * 0.18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / Math.max(rx, ry));
    ctx.translate(-x, -y);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function cracks(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, color = 'rgba(20,20,20,0.35)', lineW = 1): void {
  const rng = mulberry32(seed);
  ctx.strokeStyle = color;
  for (let i = 0; i < count; i++) {
    let x = rng() * w;
    let y = rng() * h;
    ctx.lineWidth = lineW * (0.6 + rng() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < segs; k++) {
      x += (rng() - 0.5) * w * 0.18;
      y += (rng() - 0.5) * h * 0.18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function groutGrid(ctx: CanvasRenderingContext2D, w: number, h: number, cols: number, rows: number, stagger = false): void {
  ctx.strokeStyle = '#4d4d4d';
  ctx.lineWidth = 2;
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(w, r * rh);
    ctx.stroke();
  }
  for (let r = 0; r < rows; r++) {
    const off = stagger && r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = 0; c <= cols; c++) {
      const x = ((c * cw + off) % w + w) % w;
      ctx.beginPath();
      ctx.moveTo(x, r * rh);
      ctx.lineTo(x, (r + 1) * rh);
      ctx.stroke();
    }
  }
}

const CATS: Record<Cat, CatDef> = {
  snow: {
    draw: (c, w, h) => {
      c.fillStyle = '#c4d1dc'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 101, 26, '#9cb0c2', 0.34);
      blotches(c, w, h, 102, 18, '#dbe4ec', 0.42);
      speckle(c, w, h, 103, 500, '#8ba0b3', 0.24, 0.4, 1.6);
      speckle(c, w, h, 104, 220, '#e3ebf2', 0.5, 0.5, 1.8);
      // wind-driven drift streaks
      const rng = mulberry32(105);
      c.strokeStyle = 'rgba(225,235,242,0.22)'; c.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const y = rng() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 12, w * 0.7, y - 12, w, y + 3); c.stroke();
      }
    },
    bump: (c, w, h) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 106, 30, '#bcbcbc', 0.5);
      blotches(c, w, h, 107, 20, '#555555', 0.4);
      speckle(c, w, h, 108, 700, '#eeeeee', 0.45, 0.5, 2);
    },
    repeat: [3, 3], roughness: 0.86, metalness: 0.0, env: 0.48, bumpScale: 0.025, desat: 0.16,
  },
  rock: {
    draw: (c, w, h) => {
      c.fillStyle = '#b5b9bd'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 201, 34, '#6f7780', 0.42);
      blotches(c, w, h, 202, 26, '#d5d9dc', 0.35);
      // strata bands
      const rng = mulberry32(203);
      for (let i = 0; i < 12; i++) {
        const y0 = rng() * h;
        c.strokeStyle = rng() > 0.5 ? 'rgba(50,56,62,0.28)' : 'rgba(230,235,238,0.25)';
        c.lineWidth = 1 + rng() * 3;
        c.beginPath();
        c.moveTo(0, y0);
        for (let x = 0; x <= w; x += 16) c.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 5 + (rng() - 0.5) * 7);
        c.stroke();
      }
      cracks(c, w, h, 204, 16, 'rgba(28,32,36,0.42)', 1.4);
      speckle(c, w, h, 205, 500, '#5b636b', 0.25, 0.5, 2.4);
    },
    bump: (c, w, h) => {
      c.fillStyle = '#7e7e7e'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 206, 40, '#d0d0d0', 0.55);
      blotches(c, w, h, 207, 35, '#444444', 0.5);
      cracks(c, w, h, 208, 20, 'rgba(20,20,20,0.8)', 2);
    },
    repeat: [2.5, 2.5], roughness: 0.86, metalness: 0.04, env: 0.55, bumpScale: 0.055, desat: 0.18,
  },
  stone: {
    draw: (c, w, h) => {
      c.fillStyle = '#b9b8b2'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(301);
      const cols = 4, rows = 4;
      const cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 === 1 ? cw * 0.5 : 0;
        for (let col = -1; col <= cols; col++) {
          const v = 155 + Math.floor(rng() * 70);
          c.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
          c.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
          // subtle face shading
          const g = c.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
          g.addColorStop(0, 'rgba(255,255,255,0.12)');
          g.addColorStop(1, 'rgba(0,0,0,0.16)');
          c.fillStyle = g;
          c.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      // re-draw mortar lines cleanly
      groutGrid(c, w, h, cols, rows, true);
      // chipped nicks
      speckle(c, w, h, 302, 220, '#6f6d68', 0.35, 0.6, 2.2);
      speckle(c, w, h, 303, 160, '#e6e4dd', 0.25, 0.5, 1.8);
      cracks(c, w, h, 304, 9, 'rgba(40,38,35,0.35)', 1.1);
    },
    bump: (c, w, h) => {
      c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, w, h);
      groutGrid(c, w, h, 4, 4, true);
      blotches(c, w, h, 305, 24, '#f0f0f0', 0.35);
      blotches(c, w, h, 306, 18, '#8a8a8a', 0.3);
    },
    repeat: [2.5, 2.5], roughness: 0.85, metalness: 0.03, env: 0.55, bumpScale: 0.045, desat: 0.15,
  },
  stoneDark: {
    draw: (c, w, h) => {
      c.fillStyle = '#9c9d9c'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(311);
      const cols = 4, rows = 4;
      const cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 === 1 ? cw * 0.5 : 0;
        for (let col = -1; col <= cols; col++) {
          const v = 118 + Math.floor(rng() * 55);
          c.fillStyle = `rgb(${v},${v},${v + 3})`;
          c.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
          c.fillStyle = 'rgba(0,0,0,0.14)';
          c.fillRect(col * cw + off + 2, (r + 1) * rh - 7, cw - 4, 5);
        }
      }
      groutGrid(c, w, h, cols, rows, true);
      speckle(c, w, h, 312, 260, '#4e4e4e', 0.32, 0.5, 2.2);
      blotches(c, w, h, 313, 22, '#5c5e60', 0.3);
      cracks(c, w, h, 314, 12, 'rgba(22,22,22,0.42)', 1.3);
    },
    bump: (c, w, h) => { c.fillStyle = '#c0c0c0'; c.fillRect(0, 0, w, h); groutGrid(c, w, h, 4, 4, true); blotches(c, w, h, 315, 20, '#777777', 0.3); },
    repeat: [2.5, 2.5], roughness: 0.88, metalness: 0.04, env: 0.5, bumpScale: 0.05, desat: 0.12,
  },
  plaster: {
    draw: (c, w, h) => {
      c.fillStyle = '#c9bfae'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 401, 30, '#9d917d', 0.28);
      blotches(c, w, h, 402, 22, '#e3d9c8', 0.3);
      // vertical weather streaks
      const rng = mulberry32(403);
      for (let i = 0; i < 18; i++) {
        const x = rng() * w;
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(80,70,58,0.0)');
        g.addColorStop(0.5, 'rgba(80,70,58,0.18)');
        g.addColorStop(1, 'rgba(80,70,58,0.0)');
        c.fillStyle = g;
        c.fillRect(x, 0, 2 + rng() * 6, h);
      }
      cracks(c, w, h, 404, 8, 'rgba(60,52,42,0.32)', 1);
      // exposed aggregate / chipped patches
      speckle(c, w, h, 405, 160, '#8b8374', 0.22, 0.6, 2);
    },
    bump: (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); blotches(c, w, h, 406, 36, '#c4c4c4', 0.4); blotches(c, w, h, 407, 30, '#555', 0.35); speckle(c, w, h, 408, 600, '#ddd', 0.3, 0.4, 1.5); },
    repeat: [2, 2], roughness: 0.9, metalness: 0.0, env: 0.45, bumpScale: 0.035, desat: 0.08,
  },
  terracotta: {
    draw: (c, w, h) => {
      c.fillStyle = '#b5734d'; c.fillRect(0, 0, w, h);
      const rows = 6, cols = 4;
      const rh = h / rows, cw = w / cols;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const v = 0.82 + Math.random() * 0.2;
          const base = r % 2 === 0 ? 'rgba(185,104,62,' : 'rgba(150,82,48,';
          c.fillStyle = base + v + ')';
          c.fillRect(col * cw, r * rh, cw - 1, rh - 1);
          // curved tile highlight/shadow
          const g = c.createLinearGradient(col * cw, 0, (col + 1) * cw, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.22)');
          g.addColorStop(0.32, 'rgba(255,220,190,0.2)');
          g.addColorStop(0.7, 'rgba(255,220,190,0.08)');
          g.addColorStop(1, 'rgba(0,0,0,0.28)');
          c.fillStyle = g;
          c.fillRect(col * cw, r * rh, cw - 1, rh - 1);
          c.fillStyle = 'rgba(40,24,14,0.35)';
          c.fillRect(col * cw, (r + 1) * rh - 3, cw - 1, 3);
        }
      }
      blotches(c, w, h, 411, 16, '#4e3a2b', 0.24);
    },
    bump: (c, w, h) => {
      c.fillStyle = '#909090'; c.fillRect(0, 0, w, h);
      const rows = 6, cols = 4;
      const rh = h / rows, cw = w / cols;
      for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
        const g = c.createLinearGradient(col * cw, 0, (col + 1) * cw, 0);
        g.addColorStop(0, '#444'); g.addColorStop(0.4, '#e8e8e8'); g.addColorStop(0.7, '#bdbdbd'); g.addColorStop(1, '#3c3c3c');
        c.fillStyle = g; c.fillRect(col * cw, r * rh, cw - 1, rh - 1);
        c.fillStyle = '#333'; c.fillRect(col * cw, (r + 1) * rh - 4, cw - 1, 4);
      }
    },
    repeat: [3, 2], roughness: 0.82, metalness: 0.03, env: 0.5, bumpScale: 0.05, desat: 0.05,
  },
  wood: {
    draw: (c, w, h) => {
      c.fillStyle = '#a58a6c'; c.fillRect(0, 0, w, h);
      const planks = 4;
      const pw = h / planks;
      const rng = mulberry32(501);
      for (let p = 0; p < planks; p++) {
        const tone = 145 + Math.floor(rng() * 45);
        c.fillStyle = `rgb(${tone},${tone - 22},${Math.max(0, tone - 48)})`;
        c.fillRect(0, p * pw, w, pw - 2);
        // grain lines
        for (let i = 0; i < 16; i++) {
          const y = p * pw + 3 + rng() * (pw - 6);
          c.strokeStyle = `rgba(${50 + rng() * 40},${32 + rng() * 25},${18 + rng() * 18},${0.12 + rng() * 0.25})`;
          c.lineWidth = 0.7 + rng() * 1.3;
          c.beginPath();
          c.moveTo(0, y);
          for (let x = 0; x <= w; x += 12) c.lineTo(x, y + Math.sin(x * 0.04 + i) * 3 + (rng() - 0.5) * 3);
          c.stroke();
        }
        // plank seam
        c.fillStyle = 'rgba(25,16,10,0.55)';
        c.fillRect(0, (p + 1) * pw - 2, w, 2);
        // occasional knot
        if (rng() > 0.65) {
          const kx = rng() * w, ky = p * pw + pw * 0.5;
          const g = c.createRadialGradient(kx, ky, 1, kx, ky, 9);
          g.addColorStop(0, 'rgba(45,28,15,0.85)'); g.addColorStop(1, 'rgba(45,28,15,0)');
          c.fillStyle = g; c.beginPath(); c.ellipse(kx, ky, 12, 7, 0, 0, Math.PI * 2); c.fill();
        }
      }
    },
    bump: (c, w, h) => {
      c.fillStyle = '#a0a0a0'; c.fillRect(0, 0, w, h);
      const planks = 4, pw = h / planks;
      const rng = mulberry32(502);
      for (let p = 0; p < planks; p++) {
        for (let i = 0; i < 24; i++) {
          c.strokeStyle = `rgba(${60 + rng() * 50},${60 + rng() * 50},${60 + rng() * 50},0.4)`;
          c.lineWidth = 1;
          const y = p * pw + rng() * pw;
          c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (rng() - 0.5) * 6); c.stroke();
        }
        c.fillStyle = '#333'; c.fillRect(0, (p + 1) * pw - 3, w, 3);
      }
    },
    repeat: [2, 2], roughness: 0.78, metalness: 0.02, env: 0.55, bumpScale: 0.035, desat: 0.05,
  },
  marble: {
    draw: (c, w, h) => {
      c.fillStyle = '#d9d9d4'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 601, 16, '#c6c8ca', 0.22);
      blotches(c, w, h, 602, 12, '#f2f2ef', 0.35);
      const rng = mulberry32(603);
      for (let i = 0; i < 14; i++) {
        let x = rng() * w, y = rng() * h;
        c.strokeStyle = `rgba(${85 + rng() * 30},${88 + rng() * 30},${94 + rng() * 30},${0.08 + rng() * 0.13})`;
        c.lineWidth = 0.7 + rng() * 1.6;
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          x += (rng() - 0.5) * w * 0.3; y += (rng() - 0.5) * h * 0.3;
          c.quadraticCurveTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 40, x, y);
        }
        c.stroke();
      }
      speckle(c, w, h, 604, 120, '#8e9298', 0.12, 0.4, 1.6);
    },
    bump: (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); blotches(c, w, h, 605, 18, '#a0a0a0', 0.25); },
    repeat: [2, 2], roughness: 0.44, metalness: 0.04, env: 0.72, bumpScale: 0.012, desat: 0.16,
  },
  tile: {
    draw: (c, w, h) => {
      const cols = 4, rows = 4;
      const cw = w / cols, rh = h / rows;
      const rng = mulberry32(701);
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const v = 142 + Math.floor(rng() * 52);
          c.fillStyle = `rgb(${v},${v},${v - 2})`;
          c.fillRect(col * cw, r * rh, cw, rh);
          c.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.08})`;
          c.fillRect(col * cw + 2, r * rh + 2, cw - 4, 4);
          c.fillStyle = 'rgba(0,0,0,0.09)';
          c.fillRect(col * cw + 2, (r + 1) * rh - 7, cw - 4, 5);
        }
      }
      groutGrid(c, w, h, cols, rows, false);
      blotches(c, w, h, 702, 20, '#55585c', 0.22);
      cracks(c, w, h, 703, 6, 'rgba(30,30,30,0.3)', 1);
      speckle(c, w, h, 704, 180, '#404347', 0.25, 0.5, 2);
    },
    bump: (c, w, h) => { c.fillStyle = '#b0b0b0'; c.fillRect(0, 0, w, h); groutGrid(c, w, h, 4, 4, false); },
    repeat: [3, 3], roughness: 0.72, metalness: 0.03, env: 0.52, bumpScale: 0.04, desat: 0.18,
  },
  metal: {
    draw: (c, w, h) => {
      c.fillStyle = '#aeb2b5'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(801);
      // brushed streaks
      for (let i = 0; i < 220; i++) {
        const y = rng() * h;
        c.strokeStyle = rng() > 0.5 ? `rgba(255,255,255,${0.04 + rng() * 0.08})` : `rgba(20,24,28,${0.04 + rng() * 0.09})`;
        c.lineWidth = 0.5 + rng() * 1.4;
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (rng() - 0.5) * 3); c.stroke();
      }
      blotches(c, w, h, 802, 16, '#5b6064', 0.22);
      blotches(c, w, h, 803, 12, '#e6e8e9', 0.25);
      // rivet rows
      for (let i = 0; i < 8; i++) {
        const x = 16 + i * (w / 8);
        for (const y of [12, h - 12]) {
          c.fillStyle = 'rgba(40,44,48,0.7)'; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.arc(x - 1, y - 1, 1.4, 0, Math.PI * 2); c.fill();
        }
      }
      cracks(c, w, h, 804, 5, 'rgba(30,30,30,0.25)', 0.8);
    },
    bump: (c, w, h) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(805);
      for (let i = 0; i < 160; i++) { c.strokeStyle = `rgba(${rng() > 0.5 ? 200 : 80},${rng() > 0.5 ? 200 : 80},${rng() > 0.5 ? 200 : 80},0.35)`; c.lineWidth = 1; const y = rng() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      blotches(c, w, h, 806, 20, '#a8a8a8', 0.4);
    },
    repeat: [2, 2], roughness: 0.44, metalness: 0.78, env: 0.9, bumpScale: 0.02, desat: 0.12,
  },
  gold: {
    draw: (c, w, h) => {
      c.fillStyle = '#c9ad6d'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(811);
      for (let i = 0; i < 140; i++) {
        const y = rng() * h;
        c.strokeStyle = rng() > 0.5 ? 'rgba(255,246,205,0.18)' : 'rgba(84,60,22,0.14)';
        c.lineWidth = 0.6 + rng() * 1.5;
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (rng() - 0.5) * 2); c.stroke();
      }
      blotches(c, w, h, 812, 14, '#6f5224', 0.2);
      blotches(c, w, h, 813, 12, '#f2dfb0', 0.25);
    },
    bump: (c, w, h) => { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); speckle(c, w, h, 814, 200, '#b0b0b0', 0.4, 0.5, 2); },
    repeat: [2, 2], roughness: 0.28, metalness: 0.88, env: 1.45, bumpScale: 0.015, desat: 0.05,
  },
  corrugated: {
    draw: (c, w, h) => {
      c.fillStyle = '#b9bcc0'; c.fillRect(0, 0, w, h);
      const ribs = 16;
      for (let i = 0; i < ribs; i++) {
        const x = (i / ribs) * w;
        const rw = w / ribs;
        const g = c.createLinearGradient(x, 0, x + rw, 0);
        g.addColorStop(0, 'rgba(20,22,25,0.45)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.2)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.08)');
        g.addColorStop(1, 'rgba(15,17,20,0.5)');
        c.fillStyle = g;
        c.fillRect(x, 0, rw, h);
      }
      // rust / wear near edges and seams
      const rng = mulberry32(821);
      for (let i = 0; i < 36; i++) {
        const x = rng() * w, y = h * (0.55 + rng() * 0.45);
        const g = c.createRadialGradient(x, y, 0, x, y, 10 + rng() * 22);
        g.addColorStop(0, 'rgba(110,62,28,0.35)'); g.addColorStop(1, 'rgba(110,62,28,0)');
        c.fillStyle = g; c.fillRect(x - 34, y - 34, 68, 68);
      }
      // horizontal seams
      c.fillStyle = 'rgba(30,32,35,0.4)';
      c.fillRect(0, h * 0.32, w, 3); c.fillRect(0, h * 0.68, w, 3);
      speckle(c, w, h, 822, 130, '#3d3f42', 0.22, 0.5, 1.8);
    },
    bump: (c, w, h) => {
      const ribs = 16;
      for (let i = 0; i < ribs; i++) {
        const x = (i / ribs) * w, rw = w / ribs;
        const g = c.createLinearGradient(x, 0, x + rw, 0);
        g.addColorStop(0, '#303030'); g.addColorStop(0.5, '#e8e8e8'); g.addColorStop(1, '#303030');
        c.fillStyle = g; c.fillRect(x, 0, rw, h);
      }
    },
    repeat: [2, 1.5], roughness: 0.62, metalness: 0.42, env: 0.68, bumpScale: 0.06, desat: 0.08,
  },
  concrete: {
    draw: (c, w, h) => {
      c.fillStyle = '#b3b4b2'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 901, 30, '#7e8284', 0.3);
      blotches(c, w, h, 902, 22, '#dadbd9', 0.28);
      // expansion joints
      c.strokeStyle = 'rgba(45,47,49,0.45)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
      cracks(c, w, h, 903, 10, 'rgba(40,42,44,0.35)', 1);
      speckle(c, w, h, 904, 320, '#6e7274', 0.25, 0.5, 2);
    },
    bump: (c, w, h) => { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); blotches(c, w, h, 905, 28, '#c0c0c0', 0.4); blotches(c, w, h, 906, 24, '#555', 0.35); speckle(c, w, h, 907, 500, '#cacaca', 0.3, 0.5, 1.8); },
    repeat: [4, 4], roughness: 0.88, metalness: 0.03, env: 0.5, bumpScale: 0.035, desat: 0.12,
  },
  cloth: {
    draw: (c, w, h) => {
      c.fillStyle = '#b0aca4'; c.fillRect(0, 0, w, h);
      const step = 4;
      for (let y = 0; y < h; y += step) {
        c.fillStyle = y % (step * 2) === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
        c.fillRect(0, y, w, step / 2);
      }
      for (let x = 0; x < w; x += step) {
        c.fillStyle = x % (step * 2) === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        c.fillRect(x, 0, step / 2, h);
      }
      blotches(c, w, h, 1001, 16, '#5d5850', 0.2);
    },
    bump: (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); speckle(c, w, h, 1002, 600, '#bdbdbd', 0.4, 0.4, 1.2); },
    repeat: [3, 3], roughness: 0.94, metalness: 0.0, env: 0.45, bumpScale: 0.025, desat: 0.05,
  },
  foliage: {
    draw: (c, w, h) => {
      c.fillStyle = '#66735c'; c.fillRect(0, 0, w, h);
      const rng = mulberry32(1101);
      for (let i = 0; i < 700; i++) {
        const x = rng() * w, y = rng() * h;
        const g = 70 + Math.floor(rng() * 80);
        c.fillStyle = `rgba(${Math.floor(g * 0.65)},${g},${Math.floor(g * 0.55)},${0.3 + rng() * 0.4})`;
        c.beginPath(); c.ellipse(x, y, 2 + rng() * 4, 1 + rng() * 2.5, rng() * Math.PI, 0, Math.PI * 2); c.fill();
      }
      blotches(c, w, h, 1102, 18, '#27331f', 0.35);
    },
    bump: (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); speckle(c, w, h, 1103, 800, '#d0d0d0', 0.5, 0.5, 2.2); speckle(c, w, h, 1104, 400, '#404040', 0.4, 0.5, 2); },
    repeat: [2, 2], roughness: 0.9, metalness: 0.0, env: 0.4, bumpScale: 0.04, desat: 0.05,
  },
  sandstone: {
    draw: (c, w, h) => {
      c.fillStyle = '#c9b99e'; c.fillRect(0, 0, w, h);
      blotches(c, w, h, 1201, 24, '#9f8b6c', 0.3);
      blotches(c, w, h, 1202, 16, '#e6d9c0', 0.3);
      for (let i = 0; i < 8; i++) {
        const y = (i / 8) * h;
        c.fillStyle = 'rgba(90,72,50,0.28)'; c.fillRect(0, y, w, 2);
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, y + 2, w, 2);
      }
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        if (((i + j) % 2) === 0) { c.fillStyle = 'rgba(80,66,46,0.1)'; c.fillRect(j * (w / 8), i * (h / 8), w / 8, h / 8); }
      }
      speckle(c, w, h, 1204, 220, '#7c694e', 0.25, 0.5, 2);
    },
    bump: (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = '#333'; c.fillRect(0, (i / 8) * h, w, 3); } blotches(c, w, h, 1205, 24, '#bbb', 0.35); },
    repeat: [2.5, 2.5], roughness: 0.84, metalness: 0.03, env: 0.5, bumpScale: 0.04, desat: 0.05,
  },
  wallpaper: {
    draw: (c, w, h) => {
      c.fillStyle = '#a59c86'; c.fillRect(0, 0, w, h);
      // faded vertical stripes/damask
      for (let x = 0; x < w; x += 24) {
        c.fillStyle = 'rgba(70,74,64,0.16)'; c.fillRect(x, 0, 10, h);
        c.fillStyle = 'rgba(235,225,200,0.1)'; c.fillRect(x + 14, 0, 3, h);
      }
      blotches(c, w, h, 1301, 22, '#4a4335', 0.32);
      blotches(c, w, h, 1302, 14, '#d8cfb8', 0.2);
      // peeling patches
      const rng = mulberry32(1303);
      for (let i = 0; i < 5; i++) {
        const x = rng() * w, y = rng() * h, r = 12 + rng() * 22;
        c.fillStyle = 'rgba(90,74,52,0.5)';
        c.beginPath(); c.ellipse(x, y, r * 1.4, r, rng() * 2, 0, Math.PI * 2); c.fill();
      }
      cracks(c, w, h, 1304, 6, 'rgba(40,34,24,0.35)', 1);
    },
    bump: (c, w, h) => { c.fillStyle = '#909090'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 24) { c.fillStyle = 'rgba(200,200,200,0.25)'; c.fillRect(x, 0, 10, h); } blotches(c, w, h, 1305, 20, '#555', 0.3); },
    repeat: [2, 2], roughness: 0.9, metalness: 0.0, env: 0.4, bumpScale: 0.025, desat: 0.1,
  },
};

const worldMatCache = new Map<string, THREE.MeshStandardMaterial>();

function adjustColor(c: THREE.Color, def: CatDef): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const s = THREE.MathUtils.clamp(hsl.s * (1 - (def.desat ?? 0.1)), 0, 1);
  const l = THREE.MathUtils.clamp(hsl.l * (def.lift ?? 1), 0.03, 0.97);
  return new THREE.Color().setHSL(hsl.h, s, l);
}

function normalTex(
  key: string,
  w: number,
  h: number,
  drawBump: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat: [number, number],
  strength: number,
): THREE.CanvasTexture | null {
  const ck = `${key}:n`;
  let t = texCache.get(ck);
  if (t) return t;
  const height = tex(`${key}-hsrc`, w, h, drawBump, false, repeat);
  const srcImg = height.image as HTMLCanvasElement | undefined;
  if (!srcImg || typeof srcImg.getContext !== 'function') return null;
  const sctx = srcImg.getContext('2d');
  if (!sctx) return null;
  const srcData = sctx.getImageData(0, 0, w, h).data;
  const normalScale = Math.max(1.2, strength * 55);
  const convert = (ctx: CanvasRenderingContext2D, cw: number, ch: number) => {
    const out = ctx.createImageData(cw, ch);
    const dst = out.data;
    const hAt = (x: number, y: number): number => {
      const wx = ((x % cw) + cw) % cw;
      const wy = ((y % ch) + ch) % ch;
      return srcData[(wy * cw + wx) * 4] / 255;
    };
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        // 3x3 wrap-around Sobel filter for seamless tiling normal maps.
        const tl = hAt(x - 1, y - 1);
        const tc = hAt(x, y - 1);
        const tr = hAt(x + 1, y - 1);
        const ml = hAt(x - 1, y);
        const mr = hAt(x + 1, y);
        const bl = hAt(x - 1, y + 1);
        const bc = hAt(x, y + 1);
        const br = hAt(x + 1, y + 1);
        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * normalScale;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * normalScale;
        let nx = -dx;
        let ny = -dy;
        let nz = 1;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const idx = (y * cw + x) * 4;
        dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  };
  t = canvasTexture(w, h, convert, { srgb: false, repeat, anisotropy: 4 });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.userData.disposeWithWorld = false;
  t.userData.keep = true;
  t.needsUpdate = true;
  texCache.set(ck, t);
  return t;
}

function makeWorldMat(cat: Cat, color: THREE.Color): THREE.MeshStandardMaterial {
  const def = CATS[cat];
  const key = `${cat}:${color.getHexString()}`;
  let mat = worldMatCache.get(key);
  if (mat) return mat;
  const albedo = tex(`${cat}-albedo`, 256, 256, def.draw, true, def.repeat);
  const normal = bumpEnabled('primary')
    ? normalTex(`${cat}-bump`, 256, 256, def.bump, def.repeat, def.bumpScale)
    : null;
  const nStrength = Math.min(1.35, Math.max(0.65, def.bumpScale * 22));
  mat = new THREE.MeshStandardMaterial({
    color: adjustColor(color, def),
    map: albedo,
    roughness: def.roughness,
    metalness: def.metalness,
    envMapIntensity: def.env,
    ...(normal ? { normalMap: normal, normalScale: new THREE.Vector2(nStrength, nStrength) } : {}),
  });
  mat.name = `world-real-${cat}`;
  mat.userData.worldRealistic = true;
  worldMatCache.set(key, mat);
  return mat;
}

function targetColor(mapId: MapId, cat: Cat, src: THREE.Color): THREE.Color {
  const hex = src.getHexString();
  if (mapId === 'italian-town') {
    if (cat === 'terracotta') {
      const palette = ['#b85f3b', '#a8502f', '#c27247', '#99472b'];
      const idx = parseInt(hex.slice(0, 2), 16) % palette.length;
      return new THREE.Color(palette[idx]);
    }
    if (cat === 'plaster') {
      if (hex === 'c8cdd2' || src.getHSL({ h: 0, s: 0, l: 0 }).l > 0.62) return new THREE.Color('#d8c4a2');
      if (hex === '8f99a3') return new THREE.Color('#c9ae87');
      return new THREE.Color('#b28f67');
    }
    if (cat === 'marble') return new THREE.Color('#dccfb7');
    if (cat === 'tile') return new THREE.Color('#9d9485');
    if (cat === 'stone') return new THREE.Color('#a89d8a');
    if (cat === 'stoneDark') return new THREE.Color('#7b7162');
    if (cat === 'wood') {
      const l = src.getHSL({ h: 0, s: 0, l: 0 }).l;
      return new THREE.Color(l < 0.28 ? '#4a3220' : l < 0.42 ? '#63452b' : '#7a5635');
    }
    if (cat === 'sandstone') return new THREE.Color('#c4a87f');
    if (cat === 'cloth') return src.clone();
    if (cat === 'foliage') return new THREE.Color('#4c6047');
    if (cat === 'gold') return src.clone();
    if (cat === 'metal') return new THREE.Color('#5d646b');
  }
  if (mapId === 'destiny-arena') {
    if (cat === 'marble') return new THREE.Color('#e2ddd0');
    if (cat === 'tile') return new THREE.Color('#9aa0a3');
    if (cat === 'stone') return new THREE.Color('#c0baab');
    if (cat === 'stoneDark') return new THREE.Color('#5d6570');
    if (cat === 'sandstone') return new THREE.Color('#b9a482');
    if (cat === 'gold') return new THREE.Color('#c9a455');
    if (cat === 'foliage') return new THREE.Color('#526b4d');
  }
  if (mapId === 'spooky-house') {
    if (cat === 'wood') return new THREE.Color(src.getHSL({ h: 0, s: 0, l: 0 }).l < 0.24 ? '#2e2117' : '#4a3322');
    if (cat === 'wallpaper') return new THREE.Color('#8c8170');
    if (cat === 'cloth') return new THREE.Color('#4c2c28');
    if (cat === 'stoneDark') return new THREE.Color('#4b5157');
  }
  if (mapId === 'shipment') {
    if (cat === 'metal') return new THREE.Color('#6a747d');
    if (cat === 'concrete') return new THREE.Color('#8f969c');
  }
  return src.clone();
}

function hexColorIs(c: THREE.Color, hex: string): boolean {
  return c.getHexString() === hex;
}

function classify(mat: THREE.MeshStandardMaterial, mapId: MapId): Cat {
  const c = mat.color;
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const h = hsl.h * 360;
  const s = hsl.s;
  const l = hsl.l;
  const metalness = mat.metalness ?? 0;
  const isGold = h >= 30 && h <= 58 && s > 0.22 && (l > 0.28 || metalness > 0.5) && metalness >= 0.35;
  if (isGold && mapId !== 'spooky-house') return 'gold';
  if (metalness >= 0.52) return 'metal';
  if (mapId === 'ice-arena') {
    if (s > 0.16 && h > 80 && h < 185) return 'foliage';
    if (l > 0.69) return 'snow';
    if (l > 0.48 && s < 0.28) return h > 185 && h < 250 ? 'snow' : 'rock';
    if (h > 15 && h < 60 && s > 0.14 && l < 0.45) return 'wood';
    return 'rock';
  }
  if (mapId === 'shipment') {
    if (h > 70 && h < 175 && s > 0.2 && l > 0.2 && l < 0.65) return 'foliage';
    if (s > 0.3 && l > 0.18 && l < 0.72) return 'corrugated';
    if (l > 0.5) return 'concrete';
    return 'metal';
  }
  if (mapId === 'italian-town') {
    if (h > 75 && h < 175 && s > 0.16) return 'foliage';
    if (hexColorIs(c, 'c8cdd2') || hexColorIs(c, '8f99a3') || hexColorIs(c, '5c6874')) return 'plaster';
    if (s > 0.26 && l > 0.22 && l < 0.62 && h > 150) return 'cloth';
    if (s > 0.3 && l > 0.32 && l < 0.6 && h > 8 && h < 34) return 'cloth';
    if (hexColorIs(c, '8996a3')) return 'tile';
    if (hexColorIs(c, 'aebac5')) return 'tile';
    if (h > 4 && h < 30 && s > 0.34 && l < 0.58) return 'terracotta';
    if (h > 18 && h < 52 && s > 0.18 && l < 0.32) return 'wood';
    if (s < 0.12 && l < 0.32) return 'stoneDark';
    if (l > 0.7 && s < 0.15) return 'marble';
    if (h > 25 && h < 65 && s > 0.12 && l >= 0.45) return 'plaster';
    if (l > 0.62) return 'plaster';
    return 'stone';
  }
  if (mapId === 'spooky-house') {
    if (h > 330 || h < 20) {
      if (s > 0.25 && l > 0.18) return 'cloth';
      return 'wood';
    }
    if (h >= 20 && h < 62 && s > 0.12) return l < 0.42 ? 'wood' : 'wallpaper';
    if (s > 0.12 && l > 0.32) return 'wallpaper';
    if (l < 0.24) return 'wood';
    return 'stoneDark';
  }
  // destiny-arena
  if (h > 70 && h < 175 && s > 0.18) return 'foliage';
  if (s < 0.16 && l > 0.58) return 'marble';
  if (h > 28 && h < 55 && s > 0.16 && l > 0.38) return 'sandstone';
  if (l > 0.42) return 'tile';
  return 'stoneDark';
}

/** Replace flat/untextured map materials with textured PBR materials, preserving palette & existing custom maps. */
export function applyRealisticWorldMaterials(scene: THREE.Object3D, mapId: MapId): void {
  // DE Castle ships authored PBR textures, emissive stained glass and heraldry from Blender;
  // keep the GLB materials exactly as authored instead of recoloring flat materials.
  if (mapId === 'de-castle') return;
  const replaced = new Map<THREE.Material, THREE.Material>();
  const all: THREE.Mesh[] = [];
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) all.push(obj as THREE.Mesh);
  });
  for (const mesh of all) {
    const raw = mesh.material;
    if (!raw) continue;
    const mats = Array.isArray(raw) ? raw : [raw];
    const newMats = mats.map((m) => {
      if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m;
      const sm = m as THREE.MeshStandardMaterial;
      if (sm.transparent || sm.opacity < 0.92 || sm.depthWrite === false) return m;
      if (sm.blending !== THREE.NormalBlending) return m;
      if (sm.emissive && sm.emissive.r + sm.emissive.g + sm.emissive.b > 0.08 && (sm.emissiveIntensity ?? 0) > 0.15) return m;
      if (sm.userData.worldRealistic) return m;
      if (sm.normalMap) return m;
      if (sm.roughness !== undefined && sm.roughness < 0.17 && (sm.envMapIntensity ?? 1) > 1.05) return m;
      const hex = sm.color.getHexString();
      // Targeted palette upgrades for large authored surfaces.
      if (sm.map && mapId === 'italian-town') {
        if (hex === '3b4b5c' || hex === '2f3b48' || hex === '495b6c') {
          const out = makeWorldMat('terracotta', targetColor(mapId, 'terracotta', sm.color));
          replaced.set(m, out);
          return out;
        }
        if (hex === 'aebac5') {
          const out = makeWorldMat('tile', new THREE.Color('#9d9485'));
          replaced.set(m, out);
          return out;
        }
      }
      if (sm.map && mapId === 'destiny-arena') {
        if (hex === 'a0afbc') {
          const out = makeWorldMat('tile', new THREE.Color('#c4c0b4'));
          replaced.set(m, out);
          return out;
        }
        if (hex === '8f9eac') {
          const out = makeWorldMat('marble', new THREE.Color('#dfd8c8'));
          replaced.set(m, out);
          return out;
        }
        if (hex === '62717f') {
          const out = makeWorldMat('stoneDark', new THREE.Color('#747c85'));
          replaced.set(m, out);
          return out;
        }
      }
      if (sm.map) {
        // Keep authored texture response balanced without forcing matte surfaces shiny.
        const cached = replaced.get(m);
        if (cached) return cached;
        if (mapId === 'destiny-arena' && sm.envMapIntensity < 0.85) sm.envMapIntensity = 0.95;
        replaced.set(m, m);
        return m;
      }
      if (sm.bumpMap && !sm.map) {
        const cached = replaced.get(m);
        if (cached) return cached;
        if (mapId === 'destiny-arena' && sm.envMapIntensity < 0.85) sm.envMapIntensity = 0.95;
        replaced.set(m, m);
        return m;
      }
      const cat = classify(sm, mapId);
      const out = makeWorldMat(cat, targetColor(mapId, cat, sm.color));
      replaced.set(m, out);
      return out;
    });
    if (Array.isArray(raw)) mesh.material = newMats;
    else mesh.material = newMats[0];
  }
}
