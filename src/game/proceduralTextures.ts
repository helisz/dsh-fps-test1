import * as THREE from 'three';
import { bumpEnabled, mulberry32 } from './artKit';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

type PanelVariant = 'dark' | 'ivory' | 'steel' | 'crate';

const PANEL_PALETTES: Record<
  PanelVariant,
  { base: string; light: string; dark: string; accent: string; label: string; code: string }
> = {
  dark: {
    base: '#3a414a',
    light: '#4a535e',
    dark: '#252b32',
    accent: '#c86d28',
    label: 'SEC-A',
    code: '01',
  },
  ivory: {
    base: '#c8cdd2',
    light: '#d8dde1',
    dark: '#8f989f',
    accent: '#3b7ea1',
    label: 'SEC-B',
    code: '02',
  },
  steel: {
    base: '#3b4b5c',
    light: '#4c6176',
    dark: '#263441',
    accent: '#c86d28',
    label: 'SEC-C',
    code: '03',
  },
  crate: {
    base: '#46515c',
    light: '#586673',
    dark: '#2b343d',
    accent: '#c86d28',
    label: 'SUPPLY',
    code: 'C-04',
  },
};

function makeTexture(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  repeat = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (repeat) tex.repeat.set(1, 1);
  tex.userData.disposeWithWorld = true;
  tex.needsUpdate = true;
  return tex;
}

function newCanvas(size = 512): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function makeEmptyBump(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData.disposeWithWorld = true;
  return tex;
}

function addNoise(ctx: CanvasRenderingContext2D, seed: number, alpha: number, count: number): void {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const size = 1 + rng() * 3;
    const v = Math.floor(170 + rng() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * (0.35 + rng() * 0.65)})`;
    ctx.fillRect(x, y, size, size);
  }
}

function drawBolt(ctx: CanvasRenderingContext2D, x: number, y: number, r = 4): void {
  ctx.fillStyle = 'rgba(10,14,19,0.55)';
  ctx.beginPath();
  ctx.arc(x + 1, y + 1.5, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,166,182,0.7)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(24,30,37,0.8)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

function drawDeckMap(ctx: CanvasRenderingContext2D, brightness = 1): void {
  const rng = mulberry32(9001);
  const lift = (value: number) => Math.min(255, Math.round(value * brightness));
  ctx.fillStyle = `rgb(${lift(37)},${lift(45)},${lift(54)})`;
  ctx.fillRect(0, 0, 512, 512);
  const cells = 4;
  const size = 512 / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * size;
      const y = row * size;
      const shade = (rng() - 0.5) * 10;
      const c = (47 + shade) * brightness;
      const grad = ctx.createLinearGradient(x, y, x + size, y + size);
      grad.addColorStop(0, `rgb(${Math.min(255, Math.round(c + 8 * brightness))},${Math.min(255, Math.round(c + 15 * brightness))},${Math.min(255, Math.round(c + 23 * brightness))})`);
      grad.addColorStop(1, `rgb(${Math.min(255, Math.round(c - 4 * brightness))},${Math.min(255, Math.round(c + 3 * brightness))},${Math.min(255, Math.round(c + 9 * brightness))})`);
      ctx.fillStyle = grad;
      const bevel = 7;
      ctx.beginPath();
      ctx.moveTo(x + bevel, y + 3);
      ctx.lineTo(x + size - bevel, y + 3);
      ctx.lineTo(x + size - 3, y + bevel);
      ctx.lineTo(x + size - 3, y + size - bevel);
      ctx.lineTo(x + size - bevel, y + size - 3);
      ctx.lineTo(x + bevel, y + size - 3);
      ctx.lineTo(x + 3, y + size - bevel);
      ctx.lineTo(x + 3, y + bevel);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(13,18,24,0.9)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,172,192,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + bevel + 2, y + 5);
      ctx.lineTo(x + size - bevel - 2, y + 5);
      ctx.stroke();
      // Subtle diagonal grip grooves
      ctx.strokeStyle = 'rgba(16,22,29,0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const gx = x + 34 + i * 18;
        ctx.beginPath();
        ctx.moveTo(gx, y + size - 30);
        ctx.lineTo(gx + 30, y + size - 60);
        ctx.stroke();
      }
      // Bolts around each plate
      for (const [bx, by] of [
        [15, 15],
        [size - 15, 15],
        [15, size - 15],
        [size - 15, size - 15],
      ]) {
        drawBolt(ctx, x + bx, y + by, 3.4);
      }
    }
  }
  addNoise(ctx, 88, 0.08, 1800);
  addNoise(ctx, 89, 0.12, 450);
}

function drawDeckRoughness(ctx: CanvasRenderingContext2D): void {
  const rng = mulberry32(9010);
  ctx.fillStyle = 'rgb(146,146,146)';
  ctx.fillRect(0, 0, 512, 512);
  const cells = 4;
  const size = 512 / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * size;
      const y = row * size;
      ctx.fillStyle = `rgb(${128 + Math.floor(rng() * 28)},${128 + Math.floor(rng() * 28)},${128 + Math.floor(rng() * 28)})`;
      ctx.fillRect(x + 7, y + 7, size - 14, size - 14);
      // Seams and chamfered edges are smoother.
      ctx.strokeStyle = 'rgb(78,78,78)';
      ctx.lineWidth = 8;
      ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
      ctx.strokeStyle = 'rgb(96,96,96)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 12, y + 12, size - 24, size - 24);
      for (const [bx, by] of [
        [15, 15],
        [size - 15, 15],
        [15, size - 15],
        [size - 15, size - 15],
      ]) {
        ctx.fillStyle = 'rgb(84,84,84)';
        ctx.beginPath();
        ctx.arc(x + bx, y + by, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Worn polished streaks
  for (let i = 0; i < 28; i++) {
    ctx.strokeStyle = `rgba(80,80,80,${0.2 + rng() * 0.3})`;
    ctx.lineWidth = 1 + rng() * 3;
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 70, y + (rng() - 0.5) * 20);
    ctx.stroke();
  }
}

function drawPanelMap(ctx: CanvasRenderingContext2D, variant: PanelVariant): void {
  const pal = PANEL_PALETTES[variant];
  const rng = mulberry32(1200 + variant.length * 71);
  ctx.fillStyle = pal.dark;
  ctx.fillRect(0, 0, 512, 512);
  // Armor panels
  const panels: Array<[number, number, number, number]> = [
    [10, 10, 244, 150],
    [258, 10, 244, 150],
    [10, 164, 152, 338],
    [166, 164, 336, 214],
    [166, 382, 336, 120],
  ];
  for (const [x, y, w, h] of panels) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.5, pal.base);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.strokeStyle = 'rgba(10,14,19,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    drawBolt(ctx, x + 12, y + 12, 3);
    drawBolt(ctx, x + w - 12, y + 12, 3);
    drawBolt(ctx, x + 12, y + h - 12, 3);
    drawBolt(ctx, x + w - 12, y + h - 12, 3);
    // Panel scratches / wear
    ctx.strokeStyle = 'rgba(15,20,26,0.28)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const sx = x + 20 + rng() * (w - 40);
      const sy = y + 20 + rng() * (h - 40);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rng() - 0.5) * 40, sy + (rng() - 0.5) * 14);
      ctx.stroke();
    }
  }
  // Cooling louver vents in the middle-right panel
  const vx = 190;
  const vy = 188;
  const vw = 278;
  const vh = 158;
  ctx.fillStyle = 'rgba(14,19,25,0.78)';
  ctx.fillRect(vx, vy, vw, vh);
  ctx.strokeStyle = 'rgba(130,148,164,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(vx, vy, vw, vh);
  for (let i = 0; i < 9; i++) {
    const ly = vy + 12 + i * 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(5,9,14,0.88)' : 'rgba(20,28,37,0.7)';
    ctx.fillRect(vx + 14, ly, vw - 28, 8);
    ctx.fillStyle = 'rgba(150,170,188,0.16)';
    ctx.fillRect(vx + 14, ly + 8, vw - 28, 1.5);
  }
  // Warning stripe band with low-saturation accent
  const sx = 12;
  const sy = 398;
  const sw = 140;
  const sh = 38;
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();
  ctx.fillStyle = 'rgba(20,26,33,0.85)';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = pal.accent;
  for (let i = -sh; i < sw + sh; i += 28) {
    ctx.beginPath();
    ctx.moveTo(sx + i, sy + sh);
    ctx.lineTo(sx + i + 14, sy + sh);
    ctx.lineTo(sx + i + 14 + sh, sy);
    ctx.lineTo(sx + i + sh, sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Industrial stencil labels
  ctx.fillStyle = pal.accent;
  ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(pal.code, 386, 72);
  ctx.fillStyle = variant === 'ivory' ? '#2c3640' : 'rgba(235,241,246,0.85)';
  ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(pal.label, 370, 46);
  ctx.fillStyle = 'rgba(15,21,28,0.55)';
  ctx.fillRect(24, 322, 76, 42);
  ctx.fillStyle = variant === 'ivory' ? '#2c3640' : 'rgba(210,222,232,0.8)';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(pal.code, 40, 350);
  // Sparse dark grime / chips
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(10,15,21,${0.12 + rng() * 0.22})`;
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.fillRect(x, y, 2 + rng() * 10, 1 + rng() * 2);
  }
  if (variant === 'crate') {
    // Reinforced diagonal crate braces.
    ctx.strokeStyle = 'rgba(18,24,31,0.75)';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 496);
    ctx.strokeStyle = 'rgba(145,162,178,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(15, 15, 482, 482);
    ctx.strokeStyle = 'rgba(18,24,31,0.5)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(20, 20);
    ctx.lineTo(492, 492);
    ctx.moveTo(492, 20);
    ctx.lineTo(20, 492);
    ctx.stroke();
  }
  addNoise(ctx, 707 + variant.length, 0.06, 1400);
}

function drawPanelRoughness(ctx: CanvasRenderingContext2D, variant: PanelVariant): void {
  const rng = mulberry32(3200 + variant.length * 19);
  ctx.fillStyle = 'rgb(218,218,218)';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 180 + Math.floor(rng() * 55);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, 12 + rng() * 60, 4 + rng() * 18);
  }
  const panels: Array<[number, number, number, number]> = [
    [10, 10, 244, 150],
    [258, 10, 244, 150],
    [10, 164, 152, 338],
    [166, 164, 336, 214],
    [166, 382, 336, 120],
  ];
  for (const [x, y, w, h] of panels) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgb(225,225,225)');
    g.addColorStop(0.5, 'rgb(208,208,208)');
    g.addColorStop(1, 'rgb(190,190,190)');
    ctx.fillStyle = g;
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
    ctx.strokeStyle = 'rgb(145,145,145)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
  }
  // Vents and seams slightly glossier/rougher contrast
  ctx.fillStyle = 'rgb(150,150,150)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(204, 200 + i * 16, 250, 8);
  }
  ctx.fillStyle = 'rgb(130,130,130)';
  ctx.fillRect(0, 380, 512, 124);
  ctx.fillStyle = 'rgb(200,200,200)';
  ctx.fillRect(0, 390, 512, 104);
}

function drawWallMap(ctx: CanvasRenderingContext2D): void {
  const rng = mulberry32(5521);
  ctx.fillStyle = '#1d2731';
  ctx.fillRect(0, 0, 512, 512);
  const panels = 8;
  const pw = 512 / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    const shade = (rng() - 0.5) * 8;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, `rgb(${Math.round(42 + shade)},${Math.round(53 + shade)},${Math.round(65 + shade)})`);
    g.addColorStop(0.5, `rgb(${Math.round(56 + shade)},${Math.round(68 + shade)},${Math.round(81 + shade)})`);
    g.addColorStop(1, `rgb(${Math.round(36 + shade)},${Math.round(46 + shade)},${Math.round(57 + shade)})`);
    ctx.fillStyle = g;
    ctx.fillRect(x + 2, 0, pw - 4, 512);
    ctx.strokeStyle = 'rgba(9,13,18,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140,160,178,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 4, 0);
    ctx.lineTo(x + 4, 512);
    ctx.stroke();
    // Horizontal armor bands
    ctx.fillStyle = 'rgba(143,160,176,0.11)';
    ctx.fillRect(x + 4, 118, pw - 8, 11);
    ctx.fillRect(x + 4, 354, pw - 8, 9);
    drawBolt(ctx, x + pw / 2, 50, 3);
    drawBolt(ctx, x + pw / 2, 300, 3);
  }
  // Bottom hazard kick strip (low-sat amber)
  const y = 438;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, 512, 64);
  ctx.clip();
  ctx.fillStyle = '#202932';
  ctx.fillRect(0, y, 512, 64);
  ctx.fillStyle = '#8f5a2a';
  for (let x = -64; x < 512 + 64; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, y + 64);
    ctx.lineTo(x + 20, y + 64);
    ctx.lineTo(x + 52, y);
    ctx.lineTo(x + 32, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(8,12,17,0.8)';
  ctx.fillRect(0, y - 5, 512, 5);
  ctx.fillStyle = 'rgba(185,202,218,0.7)';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('A-07 // OUTPOST', 18, 84);
  addNoise(ctx, 44, 0.06, 1200);
}

function drawWallRoughness(ctx: CanvasRenderingContext2D): void {
  const rng = mulberry32(5522);
  ctx.fillStyle = 'rgb(206,206,206)';
  ctx.fillRect(0, 0, 512, 512);
  const panels = 8;
  const pw = 512 / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    const v = 185 + Math.floor(rng() * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x + 4, 0, pw - 8, 512);
    ctx.strokeStyle = 'rgb(132,132,132)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgb(165,165,165)';
  ctx.fillRect(0, 430, 512, 82);
  ctx.strokeStyle = 'rgb(125,125,125)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 438);
  ctx.lineTo(512, 438);
  ctx.stroke();
}

function drawDeckBump(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgb(122,122,122)';
  ctx.fillRect(0, 0, 512, 512);
  const cells = 4;
  const size = 512 / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * size;
      const y = row * size;
      // Recessed plate seams + raised centre + bevelled edge.
      ctx.fillStyle = 'rgb(20,20,20)';
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
      ctx.fillStyle = 'rgb(158,158,158)';
      ctx.fillRect(x + 10, y + 10, size - 20, size - 20);
      ctx.fillStyle = 'rgb(190,190,190)';
      ctx.fillRect(x + 16, y + 16, size - 32, size - 32);
      ctx.strokeStyle = 'rgb(48,48,48)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + size * 0.34, y + size * 0.34, size * 0.32, size * 0.32);
      // Grip grooves
      ctx.strokeStyle = 'rgb(40,40,40)';
      ctx.lineWidth = 5;
      for (let i = 0; i < 5; i++) {
        const gx = x + 34 + i * 18;
        ctx.beginPath();
        ctx.moveTo(gx, y + size - 30);
        ctx.lineTo(gx + 30, y + size - 60);
        ctx.stroke();
      }
      // Raised bolts
      for (const [bx, by] of [
        [15, 15],
        [size - 15, 15],
        [15, size - 15],
        [size - 15, size - 15],
      ]) {
        ctx.fillStyle = 'rgb(232,232,232)';
        ctx.beginPath();
        ctx.arc(x + bx, y + by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgb(30,30,30)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
  addNoise(ctx, 891, 0.12, 1300);
}

function drawPanelBump(ctx: CanvasRenderingContext2D, variant: PanelVariant): void {
  ctx.fillStyle = 'rgb(68,68,68)';
  ctx.fillRect(0, 0, 512, 512);
  const panels: Array<[number, number, number, number]> = [
    [10, 10, 244, 150],
    [258, 10, 244, 150],
    [10, 164, 152, 338],
    [166, 164, 336, 214],
    [166, 382, 336, 120],
  ];
  for (const [x, y, w, h] of panels) {
    ctx.fillStyle = 'rgb(20,20,20)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = 'rgb(142,142,142)';
    ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
    ctx.fillStyle = 'rgb(176,176,176)';
    ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
    for (const [bx, by] of [
      [x + 12, y + 12],
      [x + w - 12, y + 12],
      [x + 12, y + h - 12],
      [x + w - 12, y + h - 12],
    ]) {
      ctx.fillStyle = 'rgb(240,240,240)';
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgb(24,24,24)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgb(52,52,52)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
  }
  // Recessed louver vents
  ctx.fillStyle = 'rgb(24,24,24)';
  ctx.fillRect(190, 188, 278, 158);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = 'rgb(214,214,214)';
    ctx.fillRect(204, 200 + i * 16, 250, 6);
    ctx.fillStyle = 'rgb(30,30,30)';
    ctx.fillRect(204, 206 + i * 16, 250, 5);
  }
  // Slightly etched hazard band
  ctx.fillStyle = variant === 'ivory' ? 'rgb(104,104,104)' : 'rgb(92,92,92)';
  ctx.fillRect(12, 398, 140, 38);
  ctx.strokeStyle = 'rgb(54,54,54)';
  ctx.lineWidth = 4;
  for (let i = -50; i < 180; i += 28) {
    ctx.beginPath();
    ctx.moveTo(12 + i, 436);
    ctx.lineTo(12 + i + 38, 398);
    ctx.stroke();
  }
  addNoise(ctx, 717 + variant.length, 0.1, 1200);
}

function drawWallBump(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgb(118,118,118)';
  ctx.fillRect(0, 0, 512, 512);
  const panels = 8;
  const pw = 512 / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    ctx.fillStyle = 'rgb(28,28,28)';
    ctx.fillRect(x, 0, 6, 512);
    ctx.fillStyle = 'rgb(168,168,168)';
    ctx.fillRect(x + 8, 8, pw - 16, 496);
    ctx.strokeStyle = 'rgb(54,54,54)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 14, 22, pw - 28, 420);
    for (const by of [44, 250, 420]) {
      ctx.fillStyle = 'rgb(226,226,226)';
      ctx.beginPath();
      ctx.arc(x + pw * 0.5, by, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Recessed floor beam
  ctx.fillStyle = 'rgb(34,34,34)';
  ctx.fillRect(0, 430, 512, 82);
  ctx.fillStyle = 'rgb(146,146,146)';
  ctx.fillRect(0, 446, 512, 30);
  ctx.fillStyle = 'rgb(90,90,90)';
  ctx.fillRect(0, 478, 512, 8);
  addNoise(ctx, 559, 0.1, 900);
}

export function createShipmentDeckTextures(brightness = 1): PbrTextureSet {
  const mapCanvas = newCanvas();
  drawDeckMap(mapCanvas.ctx, brightness);
  const roughCanvas = newCanvas();
  drawDeckRoughness(roughCanvas.ctx);
  const bumpOn = bumpEnabled('primary');
  const bumpCanvas = newCanvas(256);
  if (bumpOn) {
    bumpCanvas.ctx.save();
    bumpCanvas.ctx.scale(0.5, 0.5);
    drawDeckBump(bumpCanvas.ctx);
    bumpCanvas.ctx.restore();
  }
  return {
    map: makeTexture(mapCanvas.canvas, true),
    roughnessMap: makeTexture(roughCanvas.canvas, false),
    bumpMap: bumpOn ? makeTexture(bumpCanvas.canvas, false) : makeEmptyBump(),
  };
}

export function createShipmentPanelTextures(variant: PanelVariant): PbrTextureSet {
  const mapCanvas = newCanvas();
  drawPanelMap(mapCanvas.ctx, variant);
  const roughCanvas = newCanvas();
  drawPanelRoughness(roughCanvas.ctx, variant);
  const bumpOn = bumpEnabled('primary');
  const bumpCanvas = newCanvas(256);
  if (bumpOn) {
    bumpCanvas.ctx.save();
    bumpCanvas.ctx.scale(0.5, 0.5);
    drawPanelBump(bumpCanvas.ctx, variant);
    bumpCanvas.ctx.restore();
  }
  return {
    map: makeTexture(mapCanvas.canvas, true),
    roughnessMap: makeTexture(roughCanvas.canvas, false),
    bumpMap: bumpOn ? makeTexture(bumpCanvas.canvas, false) : makeEmptyBump(),
  };
}

export function createIndustrialWallTextures(): PbrTextureSet {
  const mapCanvas = newCanvas();
  drawWallMap(mapCanvas.ctx);
  const roughCanvas = newCanvas();
  drawWallRoughness(roughCanvas.ctx);
  const bumpOn = bumpEnabled('secondary');
  const bumpCanvas = newCanvas(256);
  if (bumpOn) {
    bumpCanvas.ctx.save();
    bumpCanvas.ctx.scale(0.5, 0.5);
    drawWallBump(bumpCanvas.ctx);
    bumpCanvas.ctx.restore();
  }
  return {
    map: makeTexture(mapCanvas.canvas, true),
    roughnessMap: makeTexture(roughCanvas.canvas, false),
    bumpMap: bumpOn ? makeTexture(bumpCanvas.canvas, false) : makeEmptyBump(),
  };
}
