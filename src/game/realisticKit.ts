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
  clothCape: THREE.MeshStandardMaterial;
  clothRagged: THREE.MeshStandardMaterial;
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
  // TDM bots
  botBlueAccent: THREE.MeshStandardMaterial;
  botBlueDark: THREE.MeshStandardMaterial;
  botVisorGlow: THREE.MeshStandardMaterial;
  botVisorCore: THREE.MeshStandardMaterial;
  botTan: THREE.MeshStandardMaterial;
  botTanDark: THREE.MeshStandardMaterial;
  botRedCloth: THREE.MeshStandardMaterial;
  botRedClothDark: THREE.MeshStandardMaterial;
  botPoncho: THREE.MeshStandardMaterial;
  botSkin: THREE.MeshStandardMaterial;
  botHair: THREE.MeshStandardMaterial;
  botScarf: THREE.MeshStandardMaterial;
  // Zombies
  zombieSkin: THREE.MeshStandardMaterial;
  zombieSkinDark: THREE.MeshStandardMaterial;
  zombieMeat: THREE.MeshStandardMaterial;
  zombieBone: THREE.MeshStandardMaterial;
  zombieCloth: THREE.MeshStandardMaterial;
  zombieClothDark: THREE.MeshStandardMaterial;
  zombiePants: THREE.MeshStandardMaterial;
  zombiePantsDark: THREE.MeshStandardMaterial;
  zombieBoot: THREE.MeshStandardMaterial;
  zombieBootDark: THREE.MeshStandardMaterial;
  zombieSole: THREE.MeshStandardMaterial;
  zombieRope: THREE.MeshStandardMaterial;
  zombieGlow: THREE.MeshStandardMaterial;
  zombieGlowHot: THREE.MeshStandardMaterial;
  zombieGlowSoft: THREE.MeshStandardMaterial;
  zombieSac: THREE.MeshStandardMaterial;
  zombieTank: THREE.MeshStandardMaterial;
  zombieShorts: THREE.MeshStandardMaterial;
  zombieSneaker: THREE.MeshStandardMaterial;
  zombieSneakerDark: THREE.MeshStandardMaterial;
  zombieEyeRed: THREE.MeshStandardMaterial;
  zombieEyePale: THREE.MeshStandardMaterial;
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
    clothCape: new THREE.MeshStandardMaterial({
      color: '#9a3d36',
      map: clothMap,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
      envMapIntensity: 0.8,
      ...bump('secondary', clothBump, 0.024),
    }),
    clothRagged: new THREE.MeshStandardMaterial({
      color: '#6a644e',
      map: clothMap,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
      envMapIntensity: 0.75,
      ...bump('secondary', clothBump, 0.024),
    }),
    leatherBrown: new THREE.MeshStandardMaterial({
      color: '#987350',
      map: leatherMap,
      roughness: 0.78,
      metalness: 0.03,
      envMapIntensity: 0.6,
      ...bump('secondary', clothBump, 0.015),
    }),
    fur: new THREE.MeshStandardMaterial({
      color: '#938775',
      map: clothMap,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.45,
      ...bump('secondary', clothBump, 0.045),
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
    // ---- TDM bot materials ----
    botBlueAccent: new THREE.MeshStandardMaterial({
      color: '#1c98aa', map: metalAlbedo, roughness: 0.42, metalness: 0.32,
      emissive: new THREE.Color('#0c5560'), emissiveIntensity: 0.35, envMapIntensity: 1.2,
      ...bump('secondary', metalBump, 0.008),
    }),
    botBlueDark: metalStandard('#155462', 0.48, 0.36),
    botVisorGlow: new THREE.MeshStandardMaterial({
      color: '#04181e', roughness: 0.16, metalness: 0.35,
      emissive: new THREE.Color('#31e6ff'), emissiveIntensity: 2.1, envMapIntensity: 1.8,
    }),
    botVisorCore: new THREE.MeshStandardMaterial({
      color: '#dffcff', roughness: 0.12, metalness: 0.1,
      emissive: new THREE.Color('#d7fbff'), emissiveIntensity: 2.8,
    }),
    botTan: clothStandard('#b09a74'),
    botTanDark: clothStandard('#6d5d45'),
    botRedCloth: clothStandard('#a33a36'),
    botRedClothDark: clothStandard('#712826'),
    botPoncho: new THREE.MeshStandardMaterial({
      color: '#a59273', map: clothMap, roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide,
      envMapIntensity: 0.8, ...bump('secondary', clothBump, 0.025),
    }),
    botSkin: new THREE.MeshStandardMaterial({
      color: '#b37d58', map: leatherMap, roughness: 0.68, metalness: 0.0,
      envMapIntensity: 0.4, ...bump('secondary', leatherMap, 0.012),
    }),
    botHair: new THREE.MeshStandardMaterial({
      color: '#241b16', map: clothMap, roughness: 0.82, metalness: 0.02,
      envMapIntensity: 0.4, ...bump('secondary', clothBump, 0.01),
    }),
    botScarf: clothStandard('#3d3d38'),
    // ---- Zombie materials ----
    zombieSkin: new THREE.MeshStandardMaterial({
      color: '#7f8b77', map: leatherMap, roughness: 0.74, metalness: 0.0,
      envMapIntensity: 0.35, ...bump('secondary', leatherMap, 0.014),
    }),
    zombieSkinDark: new THREE.MeshStandardMaterial({
      color: '#515d4b', map: leatherMap, roughness: 0.78, metalness: 0.0,
      envMapIntensity: 0.3, ...bump('secondary', leatherMap, 0.014),
    }),
    zombieMeat: new THREE.MeshStandardMaterial({
      color: '#531f1f', map: leatherMap, roughness: 0.66, metalness: 0.0,
      envMapIntensity: 0.35, ...bump('secondary', leatherMap, 0.014),
    }),
    zombieBone: new THREE.MeshStandardMaterial({
      color: '#d7caa8', map: leatherMap, roughness: 0.66, metalness: 0.04,
      envMapIntensity: 0.4, ...bump('secondary', leatherMap, 0.012),
    }),
    zombieCloth: new THREE.MeshStandardMaterial({
      color: '#5c594e', map: clothMap, roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide,
      envMapIntensity: 0.75, ...bump('secondary', clothBump, 0.025),
    }),
    zombieClothDark: new THREE.MeshStandardMaterial({
      color: '#403e35', map: clothMap, roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide,
      envMapIntensity: 0.7, ...bump('secondary', clothBump, 0.025),
    }),
    zombiePants: clothStandard('#44423b'),
    zombiePantsDark: clothStandard('#2c2a26'),
    zombieBoot: new THREE.MeshStandardMaterial({
      color: '#5b4634', map: leatherMap, roughness: 0.74, metalness: 0.02,
      envMapIntensity: 0.6, ...bump('secondary', clothBump, 0.015),
    }),
    zombieBootDark: new THREE.MeshStandardMaterial({
      color: '#382b20', map: leatherMap, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.55,
    }),
    zombieSole: new THREE.MeshStandardMaterial({ color: '#1f1b17', roughness: 0.92, metalness: 0.02 }),
    zombieRope: clothStandard('#a07d4c'),
    zombieGlow: new THREE.MeshStandardMaterial({
      color: '#3f4714', roughness: 0.36, metalness: 0.05,
      emissive: new THREE.Color('#c9ff32'), emissiveIntensity: 1.35, envMapIntensity: 0.9,
    }),
    zombieGlowHot: new THREE.MeshStandardMaterial({
      color: '#d7e98a', roughness: 0.3, metalness: 0.02,
      emissive: new THREE.Color('#f2ffb4'), emissiveIntensity: 1.9, envMapIntensity: 0.8,
    }),
    zombieGlowSoft: new THREE.MeshStandardMaterial({
      color: '#a8cf38', roughness: 0.4, metalness: 0.0, transparent: true, opacity: 0.35,
      emissive: new THREE.Color('#c6ff56'), emissiveIntensity: 1.1, depthWrite: false,
    }),
    zombieSac: new THREE.MeshStandardMaterial({
      color: '#4d6026', map: leatherMap, roughness: 0.52, metalness: 0.02,
      emissive: new THREE.Color('#8fae2c'), emissiveIntensity: 0.55, envMapIntensity: 0.75,
      ...bump('secondary', leatherMap, 0.02),
    }),
    zombieTank: clothStandard('#8a2c44'),
    zombieShorts: clothStandard('#303033'),
    zombieSneaker: new THREE.MeshStandardMaterial({
      color: '#6d6458', map: leatherMap, roughness: 0.76, metalness: 0.03, envMapIntensity: 0.6,
    }),
    zombieSneakerDark: new THREE.MeshStandardMaterial({
      color: '#403a33', map: leatherMap, roughness: 0.8, metalness: 0.03, envMapIntensity: 0.55,
    }),
    zombieEyeRed: new THREE.MeshStandardMaterial({
      color: '#3b0c12', roughness: 0.25, metalness: 0.05,
      emissive: new THREE.Color('#ff4278'), emissiveIntensity: 1.45, envMapIntensity: 0.8,
    }),
    zombieEyePale: new THREE.MeshStandardMaterial({
      color: '#b8b08c', roughness: 0.35, metalness: 0.0,
      emissive: new THREE.Color('#fff2bf'), emissiveIntensity: 0.95, envMapIntensity: 0.6,
    }),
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

// ---------------------------------------------------------------------------
// Organic / curved procedural geometry helpers
// ---------------------------------------------------------------------------

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  /** Superellipse exponent: 2 = ellipse, >2 = boxier profile. */
  power?: number;
}

/** Surface of lofted elliptical/superelliptical rings around the Y axis. */
export function loftGeometry(
  key: string,
  rings: ReadonlyArray<LoftRing>,
  radialSegments = 18,
): THREE.BufferGeometry {
  const cacheKey = `loft:${key}:${radialSegments}`;
  let cached = geoCache.get(cacheKey);
  if (cached) return cached;
  const seg = radialSegments;
  const ringCount = rings.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const p = ring.power ?? 2;
    const cx = ring.x ?? 0;
    const cz = ring.z ?? 0;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const ex = Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
      const ez = Math.sign(s) * Math.pow(Math.abs(s), 2 / p);
      positions.push(cx + ex * ring.rx, ring.y, cz + ez * ring.rz);
      uvs.push(i / seg, r / Math.max(1, ringCount - 1));
    }
  }
  const stride = seg + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * stride + i;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // Caps (fan around center point).
  const bottom = rings[0];
  const top = rings[ringCount - 1];
  const bottomCenter = positions.length / 3;
  positions.push(bottom.x ?? 0, bottom.y, bottom.z ?? 0);
  uvs.push(0.5, 0);
  const topCenter = positions.length / 3;
  positions.push(top.x ?? 0, top.y, top.z ?? 0);
  uvs.push(0.5, 1);
  for (let i = 0; i < seg; i++) {
    indices.push(bottomCenter, i, i + 1);
    const a = (ringCount - 1) * stride + i;
    indices.push(topCenter, a + 1, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(cacheKey, geo);
  return geo;
}

/** Variable-radius swept tube (horns, organic cables, fingers, tails). */
export function sweepGeometry(
  key: string,
  points: ReadonlyArray<readonly [number, number, number]>,
  radii: ReadonlyArray<number> | ((t: number) => number),
  tubularSegments = 20,
  radialSegments = 8,
): THREE.BufferGeometry {
  const cacheKey = `sweep:${key}:${tubularSegments}:${radialSegments}`;
  let cached = geoCache.get(cacheKey);
  if (cached) return cached;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];
    const baseR = typeof radii === 'function' ? radii(t) : sampleRadii(radii, t);
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      positions.push(
        center.x + (normal.x * c + binormal.x * s) * baseR,
        center.y + (normal.y * c + binormal.y * s) * baseR,
        center.z + (normal.z * c + binormal.z * s) * baseR,
      );
      uvs.push(j / radialSegments, t);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // Close ends with small fans.
  const startCenter = positions.length / 3;
  const p0 = curve.getPointAt(0);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0.5, 0);
  const endCenter = positions.length / 3;
  const p1 = curve.getPointAt(1);
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(startCenter, j + 1, j);
    const a = tubularSegments * stride + j;
    indices.push(endCenter, a, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(cacheKey, geo);
  return geo;
}

function sampleRadii(radii: ReadonlyArray<number>, t: number): number {
  if (radii.length === 0) return 0.02;
  if (radii.length === 1) return radii[0];
  const idx = Math.min(radii.length - 2, Math.floor(t * (radii.length - 1)));
  const f = t * (radii.length - 1) - idx;
  return radii[idx] * (1 - f) + radii[idx + 1] * f;
}

/**
 * Curved closed armor plate in the local XY plane bulging toward -Z.
 * Gives beveled/rounded organic armor instead of flat box slabs.
 */
export function curvedPlateGeometry(
  key: string,
  width: number,
  height: number,
  bulge: number,
  thickness: number,
  uSeg = 10,
  vSeg = 8,
  taper = 0.86,
): THREE.BufferGeometry {
  const cacheKey = `plate:${key}:${width}:${height}:${bulge}:${thickness}:${uSeg}:${vSeg}:${taper}`;
  let cached = geoCache.get(cacheKey);
  if (cached) return cached;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const grid = (front: boolean) => {
    const base = positions.length / 3;
    for (let j = 0; j <= vSeg; j++) {
      const v = j / vSeg;
      const y = (v - 0.5) * height;
      const yNorm = (v - 0.5) * 2;
      const widthAt = width * (1 - Math.abs(yNorm) * (1 - taper));
      for (let i = 0; i <= uSeg; i++) {
        const u = i / uSeg;
        const x = (u - 0.5) * widthAt;
        const xNorm = (u - 0.5) * 2;
        const dome = Math.cos(xNorm * Math.PI * 0.5) * Math.cos(yNorm * Math.PI * 0.5);
        const zFront = -Math.max(0.08, dome) * bulge;
        const z = zFront + (front ? -thickness * 0.5 : thickness * 0.5);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    return base;
  };
  const frontBase = grid(true);
  const backBase = grid(false);
  const stride = uSeg + 1;
  for (let j = 0; j < vSeg; j++) {
    for (let i = 0; i < uSeg; i++) {
      const a = frontBase + j * stride + i;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      const af = backBase + j * stride + i;
      const bf = af + stride;
      indices.push(af, bf, af + 1, af + 1, bf, bf + 1);
    }
  }
  // Edge walls around perimeter.
  const edge = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };
  for (let i = 0; i < uSeg; i++) {
    const f0 = frontBase + i;
    const f1 = f0 + 1;
    const b0 = backBase + i;
    const b1 = b0 + 1;
    edge(f1, f0, b0, b1);
    const topF0 = frontBase + vSeg * stride + i;
    const topF1 = topF0 + 1;
    const topB0 = backBase + vSeg * stride + i;
    const topB1 = topB0 + 1;
    edge(topF0, topF1, topB1, topB0);
  }
  for (let j = 0; j < vSeg; j++) {
    const f0 = frontBase + j * stride;
    const f1 = f0 + stride;
    const b0 = backBase + j * stride;
    const b1 = b0 + stride;
    edge(f0, f1, b1, b0);
    const rf0 = frontBase + j * stride + uSeg;
    const rf1 = rf0 + stride;
    const rb0 = backBase + j * stride + uSeg;
    const rb1 = rb0 + stride;
    edge(rf1, rf0, rb0, rb1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(cacheKey, geo);
  return geo;
}

/** Smooth displaced sphere with spherical UVs for organic skull/muscle forms. */
export function sculptSphereGeometry(
  key: string,
  radius: number,
  detail = 3,
  scale: readonly [number, number, number] = [1, 1, 1],
  deform?: (x: number, y: number, z: number) => [number, number, number],
): THREE.BufferGeometry {
  const cacheKey = `sculpt:${key}:${radius}:${detail}:${scale.join(',')}`;
  let cached = geoCache.get(cacheKey);
  if (cached) return cached;
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * scale[0];
    let y = pos.getY(i) * scale[1];
    let z = pos.getZ(i) * scale[2];
    if (deform) [x, y, z] = deform(x, y, z);
    pos.setXYZ(i, x, y, z);
    const len = Math.hypot(x, y, z) || 1;
    uvs[i * 2] = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = Math.asin(Math.max(-1, Math.min(1, y / len))) / Math.PI + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(cacheKey, geo);
  return geo;
}

/** Soft rounded pouch/canister block with generous smooth bevels. */
export function pillowGeometry(w: number, h: number, d: number, r = 0.03): THREE.BufferGeometry {
  return roundedBoxGeometry(w, h, d, Math.min(r, Math.min(w, h, d) * 0.42), 2);
}

/** Draped cloth sheet with folds and a ragged bottom edge, hanging from Y=0 downward. */
export function clothSheetGeometry(
  key: string,
  topWidth: number,
  bottomWidth: number,
  height: number,
  segX = 14,
  segY = 14,
  foldAmp = 0.055,
  folds = 3,
  jag = 0.1,
): THREE.BufferGeometry {
  const cacheKey = `cloth:${key}:${topWidth}:${bottomWidth}:${height}:${segX}:${segY}:${foldAmp}:${folds}:${jag}`;
  let cached = geoCache.get(cacheKey);
  if (cached) return cached;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= segY; j++) {
    const v = j / segY;
    const width = topWidth * (1 - v) + bottomWidth * v;
    for (let i = 0; i <= segX; i++) {
      const u = i / segX;
      const xNorm = u - 0.5;
      const x = xNorm * width;
      const fold =
        Math.sin(xNorm * Math.PI * 2 * folds + v * 2.2) * foldAmp * (0.25 + v * 0.85) +
        Math.sin(xNorm * Math.PI * 5 + v * 1.1) * foldAmp * 0.35 * v;
      const edgeJag = Math.sin(u * Math.PI * 7 + 1.3) * 0.035 + Math.sin(u * Math.PI * 13) * 0.02;
      // Slight backward sweep as cloth falls.
      const sweepZ = v * 0.08 + v * v * 0.06;
      let y = -v * height;
      if (j === segY) y += edgeJag + Math.abs(xNorm) * (jag * 0.55);
      positions.push(x, y, fold + sweepZ);
      uvs.push(u, v);
    }
  }
  const stride = segX + 1;
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * stride + i;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(cacheKey, geo);
  return geo;
}
