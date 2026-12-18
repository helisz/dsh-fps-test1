import * as THREE from 'three';
import { addOutline, canvasTexture, toonMaterial } from './artKit';
import { autoRoundedBox, detailRadial } from './geometryKit';
import type { ZombieKind } from './zombieData';

/** Cartoon characters use a pure black inverted-hull outline. */
export const ZOMBIE_INK = '#111111';
const inkMaterial = new THREE.MeshBasicMaterial({ color: ZOMBIE_INK, side: THREE.BackSide });

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

const toonCache = new Map<string, THREE.MeshStandardMaterial>();
/** Cached standard material (artKit.toonMaterial alias) keyed by colour + options. */
export function zToon(
  color: string,
  options: THREE.MeshStandardMaterialParameters & { vibrant?: boolean } = {},
): THREE.MeshStandardMaterial {
  const key = [
    color,
    String(options.emissive ?? ''),
    String(options.emissiveIntensity ?? ''),
    String(options.opacity ?? 1),
    String(options.transparent ?? false),
    String(options.side ?? THREE.FrontSide),
    String(options.vibrant ?? false),
  ].join('|');
  let mat = toonCache.get(key);
  if (!mat) {
    mat = toonMaterial(color, options);
    toonCache.set(key, mat);
  }
  return mat;
}

const glowCache = new Map<string, THREE.MeshBasicMaterial>();
/** Self-lit cartoon material (eyes, acid, veins, pustules); unaffected by room darkness. */
export function zGlow(color: string, opacity = 1, additive = false): THREE.MeshBasicMaterial {
  const key = color + '|' + opacity + '|' + (additive ? 'a' : 'n');
  let mat = glowCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color,
      toneMapped: false,
      transparent: opacity < 1 || additive,
      opacity,
      depthWrite: !(opacity < 1 || additive),
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    glowCache.set(key, mat);
  }
  return mat;
}

/** artKit.addOutline with the zombie ink material (#111111) instead of the world outline colour. */
export function inkOutline(mesh: THREE.Mesh, scale = 1.05): THREE.Mesh {
  const outline = addOutline(mesh, scale);
  outline.material = inkMaterial;
  return outline;
}

// ---------------------------------------------------------------------------
// Canvas textures (faces + cloth decals)
// ---------------------------------------------------------------------------

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | null, stroke?: string, lw = 0): void {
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
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function stitchLine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, ticks = 4, tickLen = 8): void {
  line(ctx, x1, y1, x2, y2, color, 3.5);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i <= ticks; i++) {
    const t = i / (ticks + 1);
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    line(ctx, cx - nx * tickLen, cy - ny * tickLen, cx + nx * tickLen, cy + ny * tickLen, color, 3);
  }
}

function tooth(ctx: Ctx, x: number, y: number, w: number, h: number, down: boolean, fill = '#e7dcb8'): void {
  ctx.beginPath();
  if (down) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w * 0.84, y + h);
    ctx.lineTo(x + w * 0.2, y + h);
  } else {
    ctx.moveTo(x + w * 0.18, y);
    ctx.lineTo(x + w * 0.82, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function splatter(ctx: Ctx, x: number, y: number, r: number, color: string, seed = 1): void {
  ell(ctx, x, y, r, r * 0.78, color, 0.3);
  ell(ctx, x - r * 0.8, y + r * 0.35, r * 0.36, r * 0.3, color, 0);
  ell(ctx, x + r * 0.75, y - r * 0.3, r * 0.28, r * 0.24, color, 0);
  ell(ctx, x + r * 0.2, y + r * 0.9, r * 0.24, r * 0.4, color, 0.1);
  if (seed % 2 === 0) ell(ctx, x - r * 0.45, y - r * 0.75, r * 0.2, r * 0.16, color, 0);
}

const TEX_SIZE = 256;

function makeFaceTexture(kind: ZombieKind): THREE.CanvasTexture {
  return canvasTexture(TEX_SIZE, TEX_SIZE, (ctx) => {
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    if (kind === 'walker') {
      // Bruised, hollow cheeks and forehead.
      ell(ctx, 72, 142, 24, 30, 'rgba(62,76,50,0.42)');
      ell(ctx, 186, 138, 24, 28, 'rgba(62,76,50,0.42)');
      ell(ctx, 128, 52, 66, 26, 'rgba(78,92,62,0.35)');
      // Deep mismatched sockets.
      ell(ctx, 88, 106, 31, 27, 'rgba(16,20,12,0.86)');
      ell(ctx, 168, 101, 32, 28, 'rgba(16,20,12,0.86)');
      // Brows.
      line(ctx, 58, 82, 106, 71, '#2c2820', 8);
      line(ctx, 148, 69, 198, 79, '#2c2820', 8);
      // Forehead stitches + bruise.
      ell(ctx, 150, 44, 12, 10, 'rgba(120,38,36,0.5)');
      stitchLine(ctx, 122, 38, 174, 51, '#33251f', 4, 8);
      // Nose.
      ell(ctx, 119, 138, 5, 7, 'rgba(18,22,14,0.85)', -0.2);
      ell(ctx, 137, 138, 5, 7, 'rgba(18,22,14,0.85)', 0.2);
      line(ctx, 128, 120, 128, 142, 'rgba(40,48,32,0.5)', 3);
      // Open mouth with jagged teeth.
      ell(ctx, 128, 181, 40, 25, '#1c0d10');
      ell(ctx, 128, 167, 31, 10, 'rgba(60,20,22,0.8)');
      for (let i = 0; i < 5; i++) tooth(ctx, 96 + i * 13, 160, 11, 13 + (i % 2) * 3, true, i === 3 ? '#c9bc99' : '#e8ddb8');
      for (let i = 0; i < 4; i++) tooth(ctx, 101 + i * 13, 195, 11, 9 + (i % 2) * 2, false, '#d9cdaa');
      ell(ctx, 127, 191, 16, 8, '#7b2a2c');
      line(ctx, 155, 190, 160, 206, '#7b2a2c', 4);
      // Cheek creases, rot patches and a small green blister on the jaw.
      line(ctx, 66, 126, 78, 146, 'rgba(40,48,32,0.65)', 3);
      line(ctx, 188, 124, 176, 146, 'rgba(40,48,32,0.65)', 3);
      ell(ctx, 96, 214, 14, 9, 'rgba(52,66,42,0.6)');
      ell(ctx, 164, 218, 12, 8, 'rgba(52,66,42,0.6)');
      ell(ctx, 172, 152, 7, 6, '#a8e24c');
      ell(ctx, 81, 60, 9, 5, 'rgba(138,44,40,0.5)');
    } else if (kind === 'runner') {
      // Gaunt face, drawn cheeks, angry brows.
      ell(ctx, 72, 140, 20, 32, 'rgba(58,72,50,0.42)');
      ell(ctx, 184, 138, 20, 30, 'rgba(58,72,50,0.42)');
      ell(ctx, 128, 48, 62, 24, 'rgba(74,88,58,0.35)');
      ell(ctx, 90, 102, 35, 33, 'rgba(14,16,10,0.9)');
      ell(ctx, 166, 100, 35, 33, 'rgba(14,16,10,0.9)');
      line(ctx, 54, 78, 108, 88, '#26221c', 9);
      line(ctx, 148, 88, 202, 76, '#26221c', 9);
      line(ctx, 112, 36, 150, 44, 'rgba(60,46,38,0.6)', 3);
      stitchLine(ctx, 134, 34, 168, 50, '#2d2520', 3, 7);
      // Nose.
      ell(ctx, 119, 136, 5, 7, 'rgba(16,18,12,0.85)', -0.2);
      ell(ctx, 137, 136, 5, 7, 'rgba(16,18,12,0.85)', 0.2);
      // Huge roaring mouth.
      ell(ctx, 128, 184, 39, 34, '#180a0c');
      ell(ctx, 128, 166, 30, 12, 'rgba(74,22,20,0.85)');
      for (let i = 0; i < 5; i++) {
        tooth(ctx, 98 + i * 12, 155, 10, 18 + (i % 2) * 4, true, i === 0 || i === 4 ? '#e9ddb8' : '#d9cdaa');
      }
      for (let i = 0; i < 4; i++) {
        tooth(ctx, 102 + i * 12, 200, 10, 15 + (i % 2) * 4, false, i === 2 ? '#c9ba98' : '#e8ddb8');
      }
      ell(ctx, 128, 190, 15, 10, '#a1352f');
      line(ctx, 158, 188, 163, 214, '#7c2a2a', 4);
      // Temple veins/scratches.
      line(ctx, 62, 86, 78, 110, '#ffb04a', 4);
      line(ctx, 194, 84, 178, 108, '#ffb04a', 4);
      ell(ctx, 86, 214, 13, 8, 'rgba(54,68,44,0.6)');
      ell(ctx, 170, 216, 12, 8, 'rgba(54,68,44,0.6)');
    } else if (kind === 'spitter') {
      // Pale, bloated face with acid burns and heavy sockets.
      ell(ctx, 70, 148, 24, 28, 'rgba(72,86,60,0.35)');
      ell(ctx, 186, 146, 24, 28, 'rgba(72,86,60,0.35)');
      ell(ctx, 92, 106, 32, 28, 'rgba(18,22,14,0.86)');
      ell(ctx, 164, 104, 32, 28, 'rgba(18,22,14,0.86)');
      line(ctx, 58, 84, 108, 76, '#433e2c', 7);
      line(ctx, 148, 76, 198, 84, '#433e2c', 7);
      ell(ctx, 119, 140, 5, 7, 'rgba(16,20,12,0.85)', -0.2);
      ell(ctx, 137, 140, 5, 7, 'rgba(16,20,12,0.85)', 0.2);
      // Open drooling mouth.
      ell(ctx, 128, 182, 31, 27, '#1b0e10');
      ell(ctx, 128, 166, 24, 9, 'rgba(64,26,22,0.85)');
      for (let i = 0; i < 4; i++) tooth(ctx, 103 + i * 13, 158, 10, 12, true, '#d8cdaa');
      for (let i = 0; i < 3; i++) tooth(ctx, 109 + i * 13, 196, 10, 9, false, '#c9bd9a');
      ell(ctx, 126, 192, 14, 7, '#5f5a32');
      // Green drool + acid burns on chin and cheek.
      line(ctx, 136, 200, 140, 232, '#9cff4a', 7);
      ell(ctx, 138, 236, 7, 9, '#9cff4a');
      line(ctx, 108, 206, 102, 226, '#7cff3b', 4);
      ell(ctx, 100, 230, 5, 6, '#b6ff72');
      ell(ctx, 170, 150, 9, 7, 'rgba(124,255,60,0.65)');
      ell(ctx, 86, 58, 10, 6, 'rgba(124,255,60,0.5)');
      ell(ctx, 148, 46, 9, 6, 'rgba(124,255,60,0.55)');
      line(ctx, 52, 134, 64, 150, 'rgba(50,60,38,0.6)', 3);
      line(ctx, 200, 132, 190, 150, 'rgba(50,60,38,0.6)', 3);
    } else {
      // Brute: brutal scarred skull, heavy brow band, deep sockets, fanged maw.
      ell(ctx, 66, 150, 26, 30, 'rgba(50,62,38,0.45)');
      ell(ctx, 190, 150, 26, 30, 'rgba(50,62,38,0.45)');
      // Heavy brow shadow.
      rrect(ctx, 46, 66, 164, 30, 12, 'rgba(26,30,20,0.72)');
      ell(ctx, 88, 108, 34, 30, 'rgba(10,10,8,0.92)');
      ell(ctx, 168, 108, 34, 30, 'rgba(10,10,8,0.92)');
      line(ctx, 50, 70, 108, 88, '#2a231b', 11);
      line(ctx, 148, 88, 206, 70, '#2a231b', 11);
      // Forehead stitches / scars across the skull.
      stitchLine(ctx, 74, 36, 148, 48, '#33251f', 5, 9);
      stitchLine(ctx, 146, 44, 196, 32, '#33251f', 3, 8);
      ell(ctx, 118, 34, 10, 7, 'rgba(120,38,36,0.55)');
      // Nose: broad and broken.
      ell(ctx, 116, 142, 7, 10, 'rgba(12,14,8,0.88)', -0.2);
      ell(ctx, 140, 142, 7, 10, 'rgba(12,14,8,0.88)', 0.2);
      line(ctx, 128, 118, 126, 146, 'rgba(30,36,22,0.7)', 4);
      // Wide fanged maw.
      ell(ctx, 128, 186, 48, 30, '#170a0b');
      ell(ctx, 128, 166, 35, 11, 'rgba(72,18,18,0.9)');
      for (let i = 0; i < 6; i++) tooth(ctx, 86 + i * 14, 158, 12, 14 + (i % 2) * 4, true, '#e3d6ae');
      for (let i = 0; i < 5; i++) tooth(ctx, 92 + i * 14, 198, 12, 12 + (i % 2) * 3, false, '#d5c8a1');
      ell(ctx, 128, 194, 20, 9, '#7b2a2c');
      line(ctx, 160, 198, 170, 220, '#7b2a2c', 5);
      // Scarred jaw, blood and cheek cracks.
      stitchLine(ctx, 88, 216, 122, 226, '#33251f', 3, 7);
      ell(ctx, 178, 212, 14, 10, 'rgba(110,30,28,0.6)');
      line(ctx, 52, 128, 68, 148, 'rgba(34,42,26,0.8)', 4);
      line(ctx, 204, 126, 188, 148, 'rgba(34,42,26,0.8)', 4);
    }
  });
}

function makeClothTexture(part: 'walker-front' | 'walker-back' | 'runner-front' | 'runner-back' | 'spitter-apron' | 'brute-apron'): THREE.CanvasTexture {
  const h = part.endsWith('apron') ? 512 : TEX_SIZE;
  return canvasTexture(TEX_SIZE, h, (ctx) => {
    ctx.clearRect(0, 0, TEX_SIZE, h);
    if (part === 'walker-front') {
      // Buttons, placket, pockets, tear edges and grime over the toon shirt.
      line(ctx, 132, 18, 132, 238, 'rgba(42,36,28,0.85)', 5);
      for (let i = 0; i < 4; i++) ell(ctx, 132, 42 + i * 54, 6, 6, '#cfc19a');
      rrect(ctx, 52, 112, 46, 54, 5, null, 'rgba(42,36,28,0.85)', 4);
      rrect(ctx, 158, 112, 46, 54, 5, null, 'rgba(42,36,28,0.85)', 4);
      rrect(ctx, 52, 112, 46, 14, 4, 'rgba(52,44,34,0.9)', 'rgba(32,27,21,0.9)', 3);
      rrect(ctx, 158, 112, 46, 14, 4, 'rgba(52,44,34,0.9)', 'rgba(32,27,21,0.9)', 3);
      // Ragged chest opening (3D skin + ribs sit behind this).
      ctx.beginPath();
      ctx.moveTo(84, 92);
      ctx.lineTo(106, 82);
      ctx.lineTo(113, 108);
      ctx.lineTo(134, 100);
      ctx.lineTo(140, 136);
      ctx.lineTo(120, 172);
      ctx.lineTo(102, 156);
      ctx.lineTo(88, 164);
      ctx.lineTo(78, 128);
      ctx.closePath();
      ctx.fillStyle = 'rgba(34,28,22,0.92)';
      ctx.fill();
      line(ctx, 84, 92, 78, 128, '#a9a083', 4);
      line(ctx, 78, 128, 88, 164, '#a9a083', 4);
      line(ctx, 88, 164, 102, 156, '#a9a083', 4);
      // Torn right shoulder (character right = viewer left).
      ctx.beginPath();
      ctx.moveTo(16, 34);
      ctx.lineTo(48, 20);
      ctx.lineTo(66, 42);
      ctx.lineTo(44, 58);
      ctx.lineTo(56, 80);
      ctx.lineTo(26, 74);
      ctx.closePath();
      ctx.fillStyle = 'rgba(34,28,22,0.9)';
      ctx.fill();
      // Grime, blood and hanging thread strokes.
      splatter(ctx, 190, 196, 20, 'rgba(110,40,32,0.55)', 2);
      splatter(ctx, 70, 208, 14, 'rgba(70,62,40,0.6)', 1);
      ell(ctx, 184, 64, 16, 10, 'rgba(70,62,40,0.55)', 0.4);
      line(ctx, 40, 228, 58, 246, 'rgba(70,62,50,0.8)', 5);
      line(ctx, 170, 232, 160, 250, 'rgba(70,62,50,0.8)', 5);
      line(ctx, 108, 176, 116, 198, 'rgba(42,36,28,0.7)', 3);
    } else if (part === 'walker-back') {
      // Large back tear with stitched patch, shoulder tear and stains.
      ctx.beginPath();
      ctx.moveTo(142, 58);
      ctx.lineTo(196, 46);
      ctx.lineTo(214, 86);
      ctx.lineTo(196, 112);
      ctx.lineTo(208, 148);
      ctx.lineTo(168, 166);
      ctx.lineTo(144, 136);
      ctx.lineTo(152, 104);
      ctx.closePath();
      ctx.fillStyle = 'rgba(30,26,20,0.9)';
      ctx.fill();
      line(ctx, 142, 58, 152, 104, '#b1a88a', 4);
      line(ctx, 152, 104, 144, 136, '#b1a88a', 4);
      line(ctx, 144, 136, 168, 166, '#b1a88a', 4);
      rrect(ctx, 54, 100, 52, 52, 4, 'rgba(86,74,54,0.9)', '#2a231c', 5);
      stitchLine(ctx, 60, 104, 100, 104, '#1f1a15', 4, 6);
      stitchLine(ctx, 60, 148, 100, 148, '#1f1a15', 4, 6);
      stitchLine(ctx, 60, 104, 60, 148, '#1f1a15', 3, 6);
      splatter(ctx, 188, 200, 18, 'rgba(108,38,30,0.55)', 4);
      splatter(ctx, 80, 208, 16, 'rgba(66,60,40,0.65)', 2);
      ell(ctx, 120, 196, 24, 14, 'rgba(58,52,36,0.55)', -0.2);
      line(ctx, 44, 40, 62, 26, 'rgba(42,34,26,0.85)', 5);
      line(ctx, 176, 226, 190, 246, 'rgba(70,62,50,0.8)', 5);
    } else if (part === 'runner-front') {
      // Faded '27' sports top, torn lower side, stains.
      ctx.save();
      ctx.font = '900 112px Arial Black, Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(238,228,208,0.86)';
      ctx.fillText('27', 128, 118);
      ctx.restore();
      // Distress over the number.
      line(ctx, 86, 84, 172, 92, 'rgba(201,74,56,0.85)', 7);
      line(ctx, 96, 146, 164, 140, 'rgba(201,74,56,0.8)', 5);
      line(ctx, 112, 68, 118, 160, 'rgba(201,74,56,0.7)', 4);
      // Torn left abdomen (character left = viewer right).
      ctx.beginPath();
      ctx.moveTo(164, 156);
      ctx.lineTo(214, 148);
      ctx.lineTo(226, 182);
      ctx.lineTo(206, 204);
      ctx.lineTo(214, 236);
      ctx.lineTo(172, 244);
      ctx.lineTo(160, 214);
      ctx.closePath();
      ctx.fillStyle = 'rgba(28,22,18,0.92)';
      ctx.fill();
      line(ctx, 164, 156, 160, 214, '#e7d9c2', 4);
      line(ctx, 160, 214, 172, 244, '#e7d9c2', 4);
      // Neckline/side seams and grime.
      line(ctx, 46, 18, 70, 108, 'rgba(48,18,14,0.8)', 5);
      line(ctx, 210, 18, 186, 108, 'rgba(48,18,14,0.8)', 5);
      line(ctx, 52, 214, 62, 244, 'rgba(48,18,14,0.8)', 4);
      line(ctx, 194, 54, 208, 96, 'rgba(48,18,14,0.8)', 4);
      splatter(ctx, 72, 196, 15, 'rgba(90,30,26,0.55)', 3);
      splatter(ctx, 150, 226, 12, 'rgba(90,30,26,0.5)', 1);
      line(ctx, 74, 40, 92, 52, 'rgba(70,20,16,0.7)', 4);
    } else if (part === 'runner-back') {
      // Back tear with exposed ribs painted as dark rim, plus stains and seams.
      ctx.beginPath();
      ctx.moveTo(84, 58);
      ctx.lineTo(146, 48);
      ctx.lineTo(168, 84);
      ctx.lineTo(150, 118);
      ctx.lineTo(160, 158);
      ctx.lineTo(112, 170);
      ctx.lineTo(84, 138);
      ctx.lineTo(96, 102);
      ctx.closePath();
      ctx.fillStyle = 'rgba(28,22,18,0.92)';
      ctx.fill();
      line(ctx, 84, 58, 96, 102, '#e7d9c2', 4);
      line(ctx, 96, 102, 84, 138, '#e7d9c2', 4);
      line(ctx, 84, 138, 112, 170, '#e7d9c2', 4);
      line(ctx, 112, 170, 160, 158, '#e7d9c2', 4);
      line(ctx, 48, 22, 74, 110, 'rgba(48,18,14,0.8)', 5);
      line(ctx, 208, 22, 182, 110, 'rgba(48,18,14,0.8)', 5);
      splatter(ctx, 188, 196, 16, 'rgba(90,30,26,0.55)', 2);
      splatter(ctx, 70, 204, 14, 'rgba(60,22,18,0.5)', 4);
      line(ctx, 176, 58, 194, 94, 'rgba(70,20,16,0.75)', 4);
    } else if (part === 'spitter-apron') {
      // Opaque dirty-yellow apron: stains, seams, acid blotches and drips.
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c4b45c');
      g.addColorStop(0.55, '#b4a24b');
      g.addColorStop(1, '#8c7c36');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, TEX_SIZE, h);
      // Edge dirt + folds.
      for (let i = 0; i < 7; i++) {
        line(ctx, 18 + i * 34, 30, 24 + i * 34, h - 24, 'rgba(92,78,34,0.35)', 8);
      }
      line(ctx, 12, 12, 12, h - 12, 'rgba(70,58,24,0.55)', 10);
      line(ctx, TEX_SIZE - 12, 12, TEX_SIZE - 12, h - 12, 'rgba(70,58,24,0.55)', 10);
      // Stitched patch + pocket seam.
      rrect(ctx, 56, 250, 62, 70, 5, 'rgba(132,112,46,0.9)', '#5c4c20', 5);
      stitchLine(ctx, 62, 256, 112, 256, '#2f2712', 4, 7);
      stitchLine(ctx, 62, 314, 112, 314, '#2f2712', 4, 7);
      rrect(ctx, 146, 274, 64, 64, 5, null, 'rgba(92,78,34,0.9)', 5);
      // Green acid stains and drips, larger toward the bottom hem.
      splatter(ctx, 96, 150, 34, 'rgba(124,255,59,0.85)', 2);
      splatter(ctx, 172, 196, 26, 'rgba(124,255,59,0.8)', 1);
      splatter(ctx, 70, 344, 30, 'rgba(124,255,59,0.8)', 2);
      splatter(ctx, 168, 386, 38, 'rgba(106,222,42,0.85)', 2);
      ell(ctx, 96, 178, 10, 12, 'rgba(190,255,120,0.9)');
      line(ctx, 100, 170, 104, 240, 'rgba(124,255,59,0.85)', 12);
      line(ctx, 174, 214, 180, 300, 'rgba(124,255,59,0.8)', 10);
      line(ctx, 172, 404, 178, 470, 'rgba(124,255,59,0.85)', 14);
      line(ctx, 72, 364, 70, 438, 'rgba(124,255,59,0.8)', 12);
      ell(ctx, 176, 480, 12, 14, 'rgba(124,255,59,0.9)');
      ell(ctx, 72, 452, 9, 12, 'rgba(124,255,59,0.9)');
      // Dirt / blood-brown spatter.
      splatter(ctx, 206, 342, 18, 'rgba(80,66,28,0.6)', 3);
      splatter(ctx, 44, 196, 16, 'rgba(80,66,28,0.55)', 1);
      ell(ctx, 128, 60, 40, 18, 'rgba(70,58,24,0.35)', 0.1);
    } else {
      // Brute apron: heavy beige canvas, dark blood, stitches and tears.
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c8b58f');
      g.addColorStop(0.6, '#b8a37a');
      g.addColorStop(1, '#95825c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, TEX_SIZE, h);
      for (let i = 0; i < 6; i++) line(ctx, 24 + i * 42, 20, 30 + i * 42, h - 20, 'rgba(94,78,52,0.32)', 10);
      line(ctx, 14, 14, 14, h - 14, 'rgba(70,56,36,0.6)', 12);
      line(ctx, TEX_SIZE - 14, 14, TEX_SIZE - 14, h - 14, 'rgba(70,56,36,0.6)', 12);
      // Big blood smears and drips.
      splatter(ctx, 132, 128, 58, 'rgba(104,24,22,0.88)', 2);
      splatter(ctx, 86, 228, 40, 'rgba(120,30,26,0.82)', 1);
      splatter(ctx, 182, 300, 46, 'rgba(96,22,20,0.85)', 2);
      splatter(ctx, 112, 412, 50, 'rgba(110,26,24,0.86)', 2);
      line(ctx, 132, 160, 140, 262, 'rgba(96,22,20,0.85)', 16);
      line(ctx, 184, 330, 190, 438, 'rgba(88,20,18,0.82)', 14);
      line(ctx, 96, 258, 92, 344, 'rgba(104,24,22,0.8)', 12);
      ell(ctx, 128, 164, 22, 12, 'rgba(160,44,36,0.6)');
      // Stitched gashes / patch.
      stitchLine(ctx, 58, 306, 116, 322, '#2f2418', 5, 10);
      rrect(ctx, 146, 62, 66, 56, 5, null, 'rgba(84,66,42,0.9)', 5);
      stitchLine(ctx, 152, 68, 206, 68, '#2f2418', 4, 7);
      stitchLine(ctx, 152, 112, 206, 112, '#2f2418', 4, 7);
      // Scorch/dirt.
      splatter(ctx, 60, 96, 22, 'rgba(66,52,32,0.6)', 3);
      splatter(ctx, 200, 444, 24, 'rgba(60,46,28,0.65)', 1);
      ell(ctx, 128, 480, 44, 18, 'rgba(60,46,28,0.45)', 0.1);
    }
  });
}

const faceTexCache = new Map<ZombieKind, THREE.CanvasTexture>();
const faceMatCache = new Map<ZombieKind, THREE.MeshBasicMaterial>();
const clothTexCache = new Map<string, THREE.CanvasTexture>();
const clothMatCache = new Map<string, THREE.MeshStandardMaterial>();

/** Transparent face overlay drawn over the toon head sphere (sockets, brows, mouth, teeth). */
export function faceMaterial(kind: ZombieKind): THREE.MeshBasicMaterial {
  let mat = faceMatCache.get(kind);
  if (!mat) {
    let tex = faceTexCache.get(kind);
    if (!tex) {
      tex = makeFaceTexture(kind);
      faceTexCache.set(kind, tex);
    }
    mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    faceMatCache.set(kind, mat);
  }
  return mat;
}

/** Transparent MeshToonMaterial decal (shirt/tank details) or opaque textured apron/canvas. */
export function clothMaterial(part: 'walker-front' | 'walker-back' | 'runner-front' | 'runner-back' | 'spitter-apron' | 'brute-apron'): THREE.MeshStandardMaterial {
  let mat = clothMatCache.get(part);
  if (!mat) {
    let tex = clothTexCache.get(part);
    if (!tex) {
      tex = makeClothTexture(part);
      clothTexCache.set(part, tex);
    }
    const opaque = part.endsWith('apron');
    mat = toonMaterial('#ffffff', {
      map: tex,
      transparent: !opaque,
      side: opaque ? THREE.FrontSide : THREE.DoubleSide,
      depthWrite: opaque,
      polygonOffset: !opaque,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    clothMatCache.set(part, mat);
  }
  return mat;
}

// ---------------------------------------------------------------------------
// Geometry builder (per-rig geometry cache + disposal)
// ---------------------------------------------------------------------------

export interface MeshOpts {
  outline?: number;
  shadow?: boolean;
}

export class RigBuilder {
  readonly geometries = new Set<THREE.BufferGeometry>();
  private cache = new Map<string, THREE.BufferGeometry>();

  geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
    let g = this.cache.get(key);
    if (!g) {
      g = make();
      this.cache.set(key, g);
      this.geometries.add(g);
    }
    return g as T;
  }

  mesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
  ): THREE.Mesh {
    this.geometries.add(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = opts.shadow ?? true;
    mesh.receiveShadow = false;
    parent.add(mesh);
    const outline = opts.outline ?? 0;
    if (outline > 0) inkOutline(mesh, outline);
    return mesh;
  }

  group(parent: THREE.Object3D, x = 0, y = 0, z = 0, name = ''): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (name) g.name = name;
    parent.add(g);
    return g;
  }

  sphere(
    parent: THREE.Object3D,
    r: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    opts: MeshOpts = {},
    ws = 12,
    hs = 9,
  ): THREE.Mesh {
    const wSeg = detailRadial(Math.max(ws, 16), 10);
    const hSeg = detailRadial(Math.max(hs, 12), 8);
    const geo = this.geo('sph:' + r + ':' + wSeg + ':' + hSeg, () => new THREE.SphereGeometry(r, wSeg, hSeg));
    const mesh = this.mesh(parent, geo, mat, x, y, z, 0, 0, 0, opts);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  }

  box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
  ): THREE.Mesh {
    const geo = this.geo('box:' + w + ':' + h + ':' + d, () => autoRoundedBox(w, h, d, 2, 0.24, 'character'));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  cyl(
    parent: THREE.Object3D,
    rTop: number,
    rBottom: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
    seg = 8,
  ): THREE.Mesh {
    const segs = detailRadial(Math.max(seg, 14), 8);
    const geo = this.geo('cyl:' + rTop + ':' + rBottom + ':' + h + ':' + segs, () => new THREE.CylinderGeometry(rTop, rBottom, h, segs));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  cone(
    parent: THREE.Object3D,
    r: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
    seg = 6,
  ): THREE.Mesh {
    const segs = detailRadial(Math.max(seg, 8), 6);
    const geo = this.geo('cone:' + r + ':' + h + ':' + segs, () => new THREE.ConeGeometry(r, h, segs));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  torus(
    parent: THREE.Object3D,
    R: number,
    tube: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
    radialSeg = 6,
    tubularSeg = 10,
  ): THREE.Mesh {
    const geo = this.geo('tor:' + R + ':' + tube + ':' + radialSeg + ':' + tubularSeg, () => new THREE.TorusGeometry(R, tube, radialSeg, tubularSeg));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  capsule(
    parent: THREE.Object3D,
    r: number,
    len: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
    seg = 8,
  ): THREE.Mesh {
    const segs = detailRadial(Math.max(seg, 12), 8);
    const geo = this.geo('cap:' + r + ':' + len + ':' + segs, () => new THREE.CapsuleGeometry(r, len, 4, segs));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  /** Capsule spanning from a to b (parent-local coordinates). */
  capsuleBetween(
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    r: number,
    mat: THREE.Material,
    opts: MeshOpts = {},
    seg = 7,
  ): THREE.Mesh {
    const dir = b.clone().sub(a);
    const len = Math.max(0.01, dir.length());
    const segs = detailRadial(Math.max(seg, 10), 7);
    const geo = this.geo('capb:' + r + ':' + len.toFixed(3) + ':' + segs, () => new THREE.CapsuleGeometry(r, len, 4, segs));
    const mesh = this.mesh(parent, geo, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0, opts);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  plane(parent: THREE.Object3D, w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const geo = this.geo('plane:' + w + ':' + h, () => new THREE.PlaneGeometry(w, h));
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, { shadow: false });
  }

  /** Extruded 2D shape with UVs normalized over [x0,x1] x [y0,y1] (for textured aprons). */
  shape(
    parent: THREE.Object3D,
    key: string,
    shape: THREE.Shape,
    depth: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    uvBox?: [number, number, number, number],
    opts: MeshOpts = {},
  ): THREE.Mesh {
    const geo = this.geo('shape:' + key, () => {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 4 });
      g.translate(0, 0, -depth / 2);
      if (uvBox) {
        const pos = g.getAttribute('position');
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        const [x0, x1, y0, y1] = uvBox;
        for (let i = 0; i < pos.count; i++) {
          uv.setXY(i, (pos.getX(i) - x0) / Math.max(1e-5, x1 - x0), (pos.getY(i) - y0) / Math.max(1e-5, y1 - y0));
        }
        uv.needsUpdate = true;
      }
      return g;
    });
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  tube(
    parent: THREE.Object3D,
    key: string,
    points: Array<[number, number, number]>,
    radius: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    opts: MeshOpts = {},
    tubularSeg = 18,
  ): THREE.Mesh {
    const geo = this.geo('tube:' + key + ':' + radius, () => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      return new THREE.TubeGeometry(curve, tubularSeg, radius, 5, false);
    });
    return this.mesh(parent, geo, mat, x, y, z, rx, ry, rz, opts);
  }

  dispose(): void {
    for (const g of this.geometries) {
      if (!g.userData?.shared) g.dispose();
    }
    this.geometries.clear();
    this.cache.clear();
  }
}

// ---------------------------------------------------------------------------
// Shared detail helpers
// ---------------------------------------------------------------------------

export interface PustuleSpot {
  x: number;
  y: number;
  z: number;
  r: number;
  color?: string;
}

/** Bright self-lit blisters; a few big ones pulse in the rig update via the returned meshes. */
export function addPustules(
  builder: RigBuilder,
  parent: THREE.Object3D,
  spots: PustuleSpot[],
  base = '#c9ff4a',
  highlight = '#f2ffb0',
): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const s of spots) {
    const mesh = builder.sphere(parent, s.r, zGlow(s.color ?? base), s.x, s.y, s.z, 1, 1, 1, { shadow: false }, 8, 6);
    builder.sphere(
      parent,
      Math.max(0.012, s.r * 0.34),
      zGlow(highlight),
      s.x - s.r * 0.28,
      s.y + s.r * 0.32,
      s.z - s.r * 0.45,
      1,
      1,
      1,
      { shadow: false },
      6,
      4,
    );
    out.push(mesh);
  }
  return out;
}

export interface ChainOpts {
  linkRadius?: number;
  tube?: number;
  count?: number;
  color?: string;
  shadow?: boolean;
}

/** Alternating torus links along a Catmull-Rom path in parent-local coordinates. */
export function addChain(
  builder: RigBuilder,
  parent: THREE.Object3D,
  points: Array<[number, number, number]>,
  opts: ChainOpts = {},
): void {
  const linkR = opts.linkRadius ?? 0.052;
  const tube = opts.tube ?? 0.018;
  const count = opts.count ?? 10;
  const mat = zToon(opts.color ?? '#47494d');
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.15);
  const geo = builder.geo('chain:' + linkR + ':' + tube, () => new THREE.TorusGeometry(linkR, tube, 5, 9));
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const link = builder.mesh(parent, geo, mat, p.x, p.y, p.z, 0, 0, 0, { shadow: opts.shadow ?? false });
    const align = new THREE.Quaternion().setFromUnitVectors(yAxis, tan);
    const roll = new THREE.Quaternion().setFromAxisAngle(tan, i % 2 === 0 ? 0 : Math.PI / 2);
    link.quaternion.copy(roll).multiply(align);
  }
}

/** J-shaped metal hook built from a tube; origin is the eye/ring at the top. */
export function addHook(
  builder: RigBuilder,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale = 1,
  rx = 0,
  ry = 0,
  rz = 0,
  color = '#6f7477',
): THREE.Group {
  const g = builder.group(parent, x, y, z);
  g.rotation.set(rx, ry, rz);
  const mat = zToon(color);
  const s = scale;
  builder.torus(g, 0.055 * s, 0.017 * s, mat, 0, 0, 0, 0, 0, 0, { shadow: true });
  builder.tube(
    g,
    'hook',
    [
      [0, -0.04 * s, 0],
      [0, -0.16 * s, 0],
      [0.02 * s, -0.3 * s, 0],
      [0.11 * s, -0.38 * s, 0],
      [0.22 * s, -0.33 * s, 0],
      [0.25 * s, -0.2 * s, 0],
      [0.19 * s, -0.12 * s, 0],
    ],
    0.03 * s,
    mat,
  );
  return g;
}

/** Heavy butcher cleaver: wide bloodied blade + wrapped handle + hanging ring. Origin is the ring. */
export function addCleaver(
  builder: RigBuilder,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Group {
  const g = builder.group(parent, x, y, z);
  g.rotation.set(rx, ry, rz);
  const s = scale;
  const steel = zToon('#a9aeac');
  const steelDark = zToon('#7c8282');
  const leather = zToon('#6a4a2c');
  const blood = zToon('#7e1f1c');

  // Hanging ring + handle (above the blade).
  builder.torus(g, 0.06 * s, 0.018 * s, zToon('#47494d'), 0, 0.46 * s, 0, 0, 0, 0, { shadow: true });
  builder.cyl(g, 0.036 * s, 0.042 * s, 0.22 * s, leather, 0, 0.32 * s, 0, 0, 0, 0, { outline: 1.06 }, 7);
  builder.box(g, 0.13 * s, 0.045 * s, 0.055 * s, steelDark, 0, 0.21 * s, 0, 0, 0, 0, { outline: 1.06 });
  builder.torus(g, 0.042 * s, 0.012 * s, zToon('#c9b38a'), 0, 0.36 * s, 0, Math.PI / 2, 0, 0, { shadow: false });
  builder.torus(g, 0.042 * s, 0.012 * s, zToon('#c9b38a'), 0, 0.29 * s, 0, Math.PI / 2, 0, 0, { shadow: false });

  // Wide blade with an angled tip and a notch near the handle.
  const shape = new THREE.Shape();
  shape.moveTo(-0.21 * s, 0.2 * s);
  shape.lineTo(0.19 * s, 0.2 * s);
  shape.lineTo(0.27 * s, 0.13 * s);
  shape.lineTo(0.27 * s, -0.12 * s);
  shape.lineTo(0.14 * s, -0.22 * s);
  shape.lineTo(-0.2 * s, -0.22 * s);
  shape.lineTo(-0.24 * s, -0.08 * s);
  shape.lineTo(-0.24 * s, 0.12 * s);
  shape.closePath();
  builder.shape(g, 'cleaver-blade', shape, 0.05 * s, steel, 0, 0, 0, 0, 0, 0, undefined, { outline: 1.055 });
  // Edge bevel highlight.
  builder.box(g, 0.03 * s, 0.38 * s, 0.058 * s, steelDark, 0.205 * s, -0.01 * s, 0, 0, 0, -0.02, { shadow: false });
  // Blood smears on both faces of the blade.
  for (const zf of [-0.031 * s, 0.031 * s]) {
    builder.sphere(g, 0.095 * s, blood, -0.04 * s, 0.02 * s, zf, 1.2, 0.9, 0.08, { shadow: false }, 8, 6);
    builder.sphere(g, 0.055 * s, blood, 0.11 * s, -0.09 * s, zf, 0.9, 1.3, 0.08, { shadow: false }, 8, 6);
    builder.sphere(g, 0.028 * s, blood, 0.16 * s, 0.11 * s, zf, 1, 1, 0.1, { shadow: false }, 6, 5);
  }
  return g;
}
