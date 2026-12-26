import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import exigentUrl from '../assets/models/exigentdestiny_2.glb?url';
import armorCastleUrl from '../assets/models/armor_castle.glb?url';
import type { Team } from './types';

/**
 * Imported Exigent/Destiny 2 character (CC-BY-4.0, Elite Big Speakerman / Sketchfab).
 * Retargets the ValveBiped skeleton onto the game's character proportions and
 * recolours the authored accent regions for Blue / Red teams.
 */

export interface ExigentPoseSource {
  root: THREE.Object3D;
  body: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  legL: THREE.Object3D;
  shinL: THREE.Object3D;
  footL: THREE.Object3D;
  legR: THREE.Object3D;
  shinR: THREE.Object3D;
  footR: THREE.Object3D;
  armRUpper: THREE.Object3D;
  armRFore: THREE.Object3D;
  armLUpper: THREE.Object3D;
  armLFore: THREE.Object3D;
}

export interface ExigentCharacterInstance {
  root: THREE.Group;
  applyPose(source: ExigentPoseSource): void;
  setHighlight(strength: number): void;
}

type BoneKey =
  | 'pelvis'
  | 'spine'
  | 'spine1'
  | 'spine2'
  | 'spine4'
  | 'neck'
  | 'head'
  | 'rUpper'
  | 'rFore'
  | 'rHand'
  | 'lUpper'
  | 'lFore'
  | 'lHand'
  | 'rThigh'
  | 'rCalf'
  | 'rFoot'
  | 'lThigh'
  | 'lCalf'
  | 'lFoot';

const BONE_TOKENS: Record<BoneKey, string> = {
  pelvis: 'Bip01_Pelvis_',
  spine: 'Bip01_Spine_44',
  spine1: 'Bip01_Spine1_',
  spine2: 'Bip01_Spine2_',
  spine4: 'Bip01_Spine4_',
  neck: 'Bip01_Neck1_',
  head: 'Bip01_Head1_',
  rUpper: 'Bip01_R_UpperArm_',
  rFore: 'Bip01_R_Forearm_',
  rHand: 'Bip01_R_Hand_',
  lUpper: 'Bip01_L_UpperArm_',
  lFore: 'Bip01_L_Forearm_',
  lHand: 'Bip01_L_Hand_',
  rThigh: 'Bip01_R_Thigh_',
  rCalf: 'Bip01_R_Calf_',
  rFoot: 'Bip01_R_Foot_',
  lThigh: 'Bip01_L_Thigh_',
  lCalf: 'Bip01_L_Calf_',
  lFoot: 'Bip01_L_Foot_',
  // Aliases are not in the union; keep lookup tokens only for driven bones above.
} as Record<BoneKey, string>;

const BONE_KEYS = Object.keys(BONE_TOKENS) as BoneKey[];
const SPINE_KEYS: readonly BoneKey[] = ['spine', 'spine1', 'spine2', 'spine4'];

export type CharacterVariant = 'exigent' | 'castle';
const CHARACTER_URLS: Record<CharacterVariant, string> = {
  exigent: exigentUrl,
  castle: armorCastleUrl,
};

const TEAM_HIGHLIGHT: Record<Team, string> = { blue: '#3aa8ff', red: '#ff3549' };
export const EXIGENT_HIGHLIGHT_LAYER = 4;
const TARGET_HEIGHT = 1.82;
const TARGET_HIP_Y = 0.85;
const TARGET_TORSO_PIVOT_Y = 0.87;
const TARGET_CHEST_Y = 1.36;
const TARGET_HEAD_Y = 1.6;
const PROC_FORE_ARM_LEN = 0.245;
const PROC_HIP_Y = 0.85;

interface AdaptedBone {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  torsoLocal?: THREE.Vector3;
  headLocal?: THREE.Vector3;
}

interface TemplateData {
  scene: THREE.Group;
  scale: number;
  boneNameByKey: Record<BoneKey, string>;
  restLocalByName: Map<string, THREE.Matrix4>;
  restWorldByName: Map<string, THREE.Matrix4>;
  adapted: Record<BoneKey, AdaptedBone>;
  teamMaterials: Record<Team, Map<string, THREE.Material>>;
  armLengths: { r: [number, number]; l: [number, number] };
}

const templates: Partial<Record<CharacterVariant, TemplateData>> = {};
const loadStarted: Record<CharacterVariant, boolean> = { exigent: false, castle: false };
const loadFailed: Record<CharacterVariant, boolean> = { exigent: false, castle: false };
const readyCallbacks: Record<CharacterVariant, Set<() => void>> = {
  exigent: new Set(),
  castle: new Set(),
};

function findBone(scene: THREE.Object3D, token: string): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  scene.traverse((obj) => {
    if (!found && (obj as THREE.Bone).isBone && obj.name.includes(token)) {
      found = obj as THREE.Bone;
    }
  });
  return found;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  source: THREE.Texture | null,
  colorSpace: THREE.ColorSpace,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = source ? source.flipY : false;
  texture.wrapS = source ? source.wrapS : THREE.ClampToEdgeWrapping;
  texture.wrapT = source ? source.wrapT : THREE.ClampToEdgeWrapping;
  texture.colorSpace = colorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawSourceToCanvas(source: THREE.Texture, size?: number): HTMLCanvasElement | null {
  const image = source.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
  if (!image) return null;
  const width = size ?? (image.width as number) ?? 1024;
  const height = size ?? (image.height as number) ?? width;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

/** Detects authored trim pixels, plus neutral armour plates for team-colour tinting. */
function accentInfo(
  r: number,
  g: number,
  b: number,
): { accent: boolean; plate: number; luma: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const delta = max - min;
  const saturation = max > 0 ? delta / max : 0;
  let accent = false;
  if (max >= 64 && delta >= 1 && saturation >= 0.3 && max / 255 >= 0.22) {
    let hue: number;
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
    accent = (hue >= 20 && hue <= 78) || (hue > 78 && hue <= 190);
  }
  // Neutral mid/light armour plates: shoulder pads, bracers, chest plates, greaves.
  const plate = !accent && max >= 46 && saturation <= 0.46
    ? Math.max(0, Math.min(1, (max - 46) / 140))
    : 0;
  return { accent, plate, luma };
}

function recolourAccentMap(source: THREE.Texture, team: Team, matName: string): THREE.CanvasTexture | null {
  const canvas = drawSourceToCanvas(source);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  const [tr, tg, tb] = hexToRgb(TEAM_HIGHLIGHT[team]);
  const plateAllow = /^(hands|neck)/i.test(matName) ? 0.4 : 1;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r0 = data[i];
    const g0 = data[i + 1];
    const b0 = data[i + 2];
    const info = accentInfo(r0, g0, b0);
    let r = r0;
    let g = g0;
    let b = b0;
    if (info.accent) {
      const brightness = Math.max(0.34, Math.min(1.16, 0.3 + info.luma * 1.32));
      r = tr * brightness;
      g = tg * brightness;
      b = tb * brightness;
    } else if (info.plate > 0) {
      // Blend broad armour plates toward team colour while retaining shading detail.
      const mix = Math.min(0.34, info.plate * 0.42 * plateAllow);
      const plateBrightness = Math.max(0.4, Math.min(1.0, 0.36 + info.luma * 1.02));
      r = r * (1 - mix) + tr * plateBrightness * mix;
      g = g * (1 - mix) + tg * plateBrightness * mix;
      b = b * (1 - mix) + tb * plateBrightness * mix;
    }
    // Gentle global armour lift so black carbon still reads in shadowed maps.
    data[i] = Math.min(255, Math.round(r * 1.14 + 6));
    data[i + 1] = Math.min(255, Math.round(g * 1.14 + 6));
    data[i + 2] = Math.min(255, Math.round(b * 1.14 + 6));
  }
  ctx.putImageData(img, 0, 0);
  return makeCanvasTexture(canvas, source, THREE.SRGBColorSpace);
}

function buildEmissiveMask(source: THREE.Texture): THREE.CanvasTexture | null {
  const canvas = drawSourceToCanvas(source, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const info = accentInfo(data[i], data[i + 1], data[i + 2]);
    const v = info.accent
      ? Math.round(Math.min(1, 0.45 + info.luma * 0.8) * 255)
      : Math.round(Math.min(1, info.plate * 0.12) * 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return makeCanvasTexture(canvas, source, THREE.SRGBColorSpace);
}

/** Fresnel team-coloured rim glow so dark armour stays readable in shadowed maps. */
function applyTeamRim(
  mat: THREE.MeshStandardMaterial,
  team: Team,
  color: THREE.Color,
  strength = 0.42,
): void {
  const rimUniform = { value: color.clone() };
  const strengthUniform = { value: strength };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniform;
    shader.uniforms.uRimStrength = strengthUniform;
    shader.fragmentShader =
      'uniform vec3 uRimColor;\nuniform float uRimStrength;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float exigentNdv = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
         float exigentRim = pow(1.0 - exigentNdv, 2.3);
         totalEmissiveRadiance += uRimColor * exigentRim * uRimStrength;`,
      );
  };
  mat.customProgramCacheKey = () => `exigent-team-rim-${team}`;
}

function convertMaterials(root: THREE.Object3D): Record<Team, Map<string, THREE.Material>> {
  const teamMaterials: Record<Team, Map<string, THREE.Material>> = {
    blue: new Map(),
    red: new Map(),
  };
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    const sourceMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (!sourceMat) return;
    const matName = sourceMat.name || `mat_${teamMaterials.blue.size}`;
    mesh.userData.exigentMatName = matName;
    if (seen.has(sourceMat)) return;
    seen.add(sourceMat);
    const baseMap = sourceMat.map ?? null;
    const mask = baseMap ? buildEmissiveMask(baseMap) : null;
    const normalMap = sourceMat.normalMap ?? null;
    for (const team of ['blue', 'red'] as const) {
      const recoloured = baseMap ? recolourAccentMap(baseMap, team, matName) : null;
      const color = new THREE.Color(TEAM_HIGHLIGHT[team]);
      const mat = new THREE.MeshStandardMaterial({
        name: `${matName}_${team}`,
        map: recoloured,
        normalMap,
        normalScale: sourceMat.normalScale ? sourceMat.normalScale.clone() : new THREE.Vector2(1, 1),
        roughness: 0.62,
        metalness: 0.36,
        envMapIntensity: 1.12,
        emissive: color,
        emissiveMap: mask,
        emissiveIntensity: 1.65,
        side: THREE.FrontSide,
      });
      applyTeamRim(mat, team, color);
      teamMaterials[team].set(matName, mat);
    }
  });
  return teamMaterials;
}

/** Hue-rotate the authored blue cloth (tabard / cape / plume) to crimson for the Red team. */
function recolourArmorMap(source: THREE.Texture, team: Team): THREE.CanvasTexture | null {
  if (team === 'blue') return null;
  const canvas = drawSourceToCanvas(source);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta < 1e-5) continue;
    let hue: number;
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
    const sat = max > 0 ? delta / max : 0;
    if (hue >= 185 && hue <= 278 && sat > 0.18 && max > 0.07) {
      const newHue = (((hue - 225) * 0.35 + 350) % 360 + 360) % 360;
      const newSat = Math.min(1, sat * 1.08);
      const newVal = Math.min(1, max * 1.12 + 0.02);
      const c = newVal * newSat;
      const h6 = newHue / 60;
      const x = c * (1 - Math.abs((h6 % 2) - 1));
      const m = newVal - c;
      let rr = 0;
      let gg = 0;
      let bb = 0;
      if (h6 < 1) { rr = c; gg = x; }
      else if (h6 < 2) { rr = x; gg = c; }
      else if (h6 < 3) { gg = c; bb = x; }
      else if (h6 < 4) { gg = x; bb = c; }
      else if (h6 < 5) { rr = x; bb = c; }
      else { rr = c; bb = x; }
      data[i] = Math.round(Math.min(1, rr + m) * 255);
      data[i + 1] = Math.round(Math.min(1, gg + m) * 255);
      data[i + 2] = Math.round(Math.min(1, bb + m) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return makeCanvasTexture(canvas, source, THREE.SRGBColorSpace);
}

/** Materials for the de-castle knight armor: baked PBR atlas + team cloth recolour + subtle rim. */
function convertArmorMaterials(root: THREE.Object3D): Record<Team, Map<string, THREE.Material>> {
  const teamMaterials: Record<Team, Map<string, THREE.Material>> = {
    blue: new Map(),
    red: new Map(),
  };
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh && !(obj as THREE.Mesh).isMesh) return;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    const sourceMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    if (!sourceMat) return;
    const matName = sourceMat.name || 'armor_knight';
    mesh.userData.exigentMatName = matName;
    if (seen.has(sourceMat)) return;
    seen.add(sourceMat);
    const baseMap = sourceMat.map ?? null;
    const redMap = baseMap ? recolourArmorMap(baseMap, 'red') : null;
    for (const team of ['blue', 'red'] as const) {
      const color = new THREE.Color(TEAM_HIGHLIGHT[team]);
      const mat = new THREE.MeshStandardMaterial({
        name: `${matName}_${team}`,
        map: team === 'blue' ? baseMap : redMap ?? baseMap,
        normalMap: sourceMat.normalMap ?? null,
        normalScale: new THREE.Vector2(1, 1),
        roughnessMap: sourceMat.roughnessMap ?? null,
        metalnessMap: sourceMat.metalnessMap ?? null,
        roughness: 0.85,
        metalness: 0.55,
        envMapIntensity: 1.05,
        side: THREE.FrontSide,
      });
      mat.emissive.set('#000000');
      mat.emissiveIntensity = 0;
      applyTeamRim(mat, team, color, 0.2);
      teamMaterials[team].set(matName, mat);
    }
  });
  return teamMaterials;
}

function buildTemplate(gltfScene: THREE.Group, variant: CharacterVariant = 'exigent'): TemplateData {
  gltfScene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(gltfScene);
  const minY = Number.isFinite(bounds.min.y) ? bounds.min.y : 0;
  const sourceHeight = Math.max(0.1, bounds.max.y - minY);
  const scale = TARGET_HEIGHT / sourceHeight;

  const boneNameByKey = {} as Record<BoneKey, string>;
  const boneObjects = {} as Record<BoneKey, THREE.Bone>;
  for (const key of BONE_KEYS) {
    const bone = findBone(gltfScene, BONE_TOKENS[key]);
    if (!bone) throw new Error(`Exigent character missing bone ${BONE_TOKENS[key]}`);
    boneNameByKey[key] = bone.name;
    boneObjects[key] = bone;
  }

  const restLocalByName = new Map<string, THREE.Matrix4>();
  const restWorldByName = new Map<string, THREE.Matrix4>();
  gltfScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      restLocalByName.set(obj.name, obj.matrix.clone());
      restWorldByName.set(obj.name, obj.matrixWorld.clone());
    }
  });

  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const rawPos = (key: BoneKey) =>
    new THREE.Vector3().setFromMatrixPosition(boneObjects[key].matrixWorld);
  const scaled = (pos: THREE.Vector3) =>
    new THREE.Vector3(-pos.x * scale, (pos.y - minY) * scale, -pos.z * scale);
  const pelvisRaw = scaled(rawPos('pelvis'));
  const chestRaw = scaled(rawPos('spine4'));
  const headRaw = scaled(rawPos('head'));
  const rawHip = pelvisRaw.y;
  const rawChest = chestRaw.y;
  const rawHead = headRaw.y;
  const mapHeight = (y: number): number => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [rawHip, TARGET_HIP_Y],
      [rawChest, TARGET_CHEST_Y],
      [rawHead, TARGET_HEAD_Y],
      [TARGET_HEIGHT, TARGET_HEIGHT],
    ];
    if (y <= 0) return y;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      if (y <= x1 || i === pts.length - 1) {
        if (x1 - x0 < 1e-5) return y1;
        const t = Math.min(1, Math.max(0, (y - x0) / (x1 - x0)));
        return y0 + (y1 - y0) * t;
      }
    }
    return y;
  };

  const adapted = {} as Record<BoneKey, AdaptedBone>;
  const torsoRestPivot = new THREE.Vector3(0, TARGET_TORSO_PIVOT_Y, 0);
  const headRestPivot = new THREE.Vector3(0, TARGET_HEAD_Y, 0);
  for (const key of BONE_KEYS) {
    const source = boneObjects[key];
    const sPos = scaled(new THREE.Vector3().setFromMatrixPosition(source.matrixWorld));
    const pos = new THREE.Vector3(sPos.x, mapHeight(sPos.y), sPos.z);
    const sourceQuat = new THREE.Quaternion();
    source.matrixWorld.decompose(new THREE.Vector3(), sourceQuat, new THREE.Vector3());
    const quat = flip.clone().multiply(sourceQuat);
    const entry: AdaptedBone = { pos, quat };
    if (SPINE_KEYS.includes(key)) {
      entry.torsoLocal = pos.clone().sub(torsoRestPivot);
    }
    if (key === 'neck' || key === 'head') {
      entry.headLocal = pos.clone().sub(headRestPivot);
    }
    adapted[key] = entry;
  }
  const dist = (a: BoneKey, b: BoneKey) => adapted[a].pos.distanceTo(adapted[b].pos);
  const armLengths = {
    r: [dist('rUpper', 'rFore'), dist('rFore', 'rHand')] as [number, number],
    l: [dist('lUpper', 'lFore'), dist('lFore', 'lHand')] as [number, number],
  };

  const teamMaterials = variant === 'castle' ? convertArmorMaterials(gltfScene) : convertMaterials(gltfScene);

  return {
    scene: gltfScene,
    scale,
    boneNameByKey,
    restLocalByName,
    restWorldByName,
    adapted,
    teamMaterials,
    armLengths,
  };
}

function preloadCharacterVariant(variant: CharacterVariant, onReady?: () => void): void {
  if (onReady) {
    if (templates[variant]) {
      onReady();
      return;
    }
    if (!loadFailed[variant]) readyCallbacks[variant].add(onReady);
  }
  if (loadStarted[variant] || loadFailed[variant] || typeof window === 'undefined' || !document.createElement) return;
  loadStarted[variant] = true;
  const loader = new GLTFLoader();
  const flush = () => {
    const callbacks = [...readyCallbacks[variant]];
    readyCallbacks[variant].clear();
    for (const cb of callbacks) cb();
  };
  loader.load(
    CHARACTER_URLS[variant],
    (gltf) => {
      try {
        templates[variant] = buildTemplate(gltf.scene, variant);
        flush();
      } catch (error) {
        console.error(`Failed to prepare ${variant} character model`, error);
        loadFailed[variant] = true;
        flush();
      }
    },
    undefined,
    (error) => {
      console.error(`Failed to load ${variant} character model`, error);
      loadFailed[variant] = true;
      flush();
    },
  );
}

export function preloadExigentCharacter(onReady?: () => void): void {
  preloadCharacterVariant('exigent', onReady);
}

/** Lazy-load the de-castle knight armor character (never fetched by other maps). */
export function preloadCastleCharacter(): Promise<void> {
  return new Promise((resolve) => preloadCharacterVariant('castle', () => resolve()));
}

export function isExigentCharacterReady(): boolean {
  return !!templates.exigent;
}

export function isCastleCharacterReady(): boolean {
  return !!templates.castle;
}

export function createExigentCharacter(
  team: Team,
  variant: CharacterVariant = 'exigent',
): ExigentCharacterInstance | null {
  const tpl = templates[variant];
  if (!tpl) return null;
  const root = cloneSkeleton(tpl.scene) as THREE.Group;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);

  const materials = tpl.teamMaterials[team];
  const sourceMeshes: THREE.SkinnedMesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const currentMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
    const matName = (mesh.userData.exigentMatName as string | undefined) ?? currentMat?.name;
    if (matName && materials.has(matName)) mesh.material = materials.get(matName)!;
    if (variant === 'castle' && mesh.name.toLowerCase().includes('fp_arms')) {
      // First-person arms are exported as a second skinned mesh sharing the skeleton;
      // full-body bots only draw the complete armor mesh.
      mesh.visible = false;
      return;
    }
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    sourceMeshes.push(mesh);
  });

  const highlightMeshes = sourceMeshes;

  let skeleton: THREE.Skeleton | null = null;
  root.traverse((obj) => {
    if (!skeleton && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      skeleton = (obj as THREE.SkinnedMesh).skeleton;
    }
  });
  const bones: THREE.Bone[] = skeleton ? [...(skeleton as THREE.Skeleton).bones] : [];
  const restLocal = bones.map((bone) => tpl.restLocalByName.get(bone.name) ?? bone.matrix.clone());
  const restWorldFallback = bones.map(
    (bone) => tpl.restWorldByName.get(bone.name) ?? new THREE.Matrix4(),
  );
  const scaleVec = new THREE.Vector3(tpl.scale, tpl.scale, tpl.scale);
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpPos2 = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpQuat2 = new THREE.Quaternion();
  const tmpQuat3 = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpDir2 = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();
  const tmpBend = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();
  const tmpHand = new THREE.Vector3();
  const tmpShoulder = new THREE.Vector3();

  // Pre-allocated root-local pose matrices for the groups in characterModel.
  const mBody = new THREE.Matrix4();
  const mTorso = new THREE.Matrix4();
  const mHead = new THREE.Matrix4();
  const mLegL = new THREE.Matrix4();
  const mShinL = new THREE.Matrix4();
  const mFootL = new THREE.Matrix4();
  const mLegR = new THREE.Matrix4();
  const mShinR = new THREE.Matrix4();
  const mFootR = new THREE.Matrix4();
  const mArmRU = new THREE.Matrix4();
  const mArmRF = new THREE.Matrix4();
  const mArmLU = new THREE.Matrix4();
  const mArmLF = new THREE.Matrix4();

  const boneIndexByBone = new Map<THREE.Bone, number>();
  const parentIndex: number[] = [];
  bones.forEach((bone, index) => boneIndexByBone.set(bone, index));
  for (const bone of bones) {
    const parent = bone.parent as THREE.Bone | null;
    const index = parent ? boneIndexByBone.get(parent) : undefined;
    parentIndex.push(index ?? -1);
  }
  const desiredWorld = bones.map(() => new THREE.Matrix4());
  const targetMats = new Map<string, THREE.Matrix4>();
  for (const key of BONE_KEYS) targetMats.set(tpl.boneNameByKey[key], new THREE.Matrix4());

  const setTarget = (key: BoneKey, pos: THREE.Vector3, quat: THREE.Quaternion) => {
    targetMats.get(tpl.boneNameByKey[key])!.compose(pos, quat, scaleVec);
  };
  const poseDelta = (key: BoneKey, pos: THREE.Vector3, deltaQuat: THREE.Quaternion) => {
    tmpQuat2.copy(deltaQuat).multiply(tpl.adapted[key].quat);
    setTarget(key, pos, tmpQuat2);
  };

  const restArmDir = {
    r: {
      upper: tpl.adapted.rFore.pos.clone().sub(tpl.adapted.rUpper.pos).normalize(),
      fore: tpl.adapted.rHand.pos.clone().sub(tpl.adapted.rFore.pos).normalize(),
    },
    l: {
      upper: tpl.adapted.lFore.pos.clone().sub(tpl.adapted.lUpper.pos).normalize(),
      fore: tpl.adapted.lHand.pos.clone().sub(tpl.adapted.lFore.pos).normalize(),
    },
  };

  const solveArm = (
    side: 'r' | 'l',
    shoulder: THREE.Vector3,
    handTarget: THREE.Vector3,
    poleDir: THREE.Vector3,
  ) => {
    tmpShoulder.copy(shoulder);
    const lengths = tpl.armLengths[side];
    const l1 = lengths[0];
    const l2 = lengths[1];
    tmpVec.subVectors(handTarget, tmpShoulder);
    const rawDist = tmpVec.length();
    const maxReach = l1 + l2 - 0.004;
    const dist = Math.max(0.05, Math.min(maxReach, rawDist));
    if (rawDist > 1e-5) tmpDir.copy(tmpVec).multiplyScalar(1 / rawDist);
    else tmpDir.set(0, -1, 0);
    const minDist = Math.abs(l1 - l2) + 0.01;
    const reach = Math.max(minDist, dist);
    const cosA = Math.max(
      -1,
      Math.min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)),
    );
    const along = l1 * cosA;
    const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    tmpBend.copy(poleDir).addScaledVector(tmpDir, -poleDir.dot(tmpDir));
    if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0.2);
    tmpBend.normalize();
    tmpElbow.copy(tmpShoulder).addScaledVector(tmpDir, along).addScaledVector(tmpBend, perp);
    tmpHand.copy(tmpShoulder).addScaledVector(tmpDir, reach);
    tmpDir2.subVectors(tmpElbow, tmpShoulder).normalize();
    tmpVec2.subVectors(tmpHand, tmpElbow).normalize();

    const upperKey: BoneKey = side === 'r' ? 'rUpper' : 'lUpper';
    const foreKey: BoneKey = side === 'r' ? 'rFore' : 'lFore';
    const handKey: BoneKey = side === 'r' ? 'rHand' : 'lHand';
    tmpQuat.setFromUnitVectors(restArmDir[side].upper, tmpDir2);
    tmpQuat3.copy(tmpQuat).multiply(tpl.adapted[upperKey].quat);
    setTarget(upperKey, tmpShoulder, tmpQuat3);
    tmpQuat.setFromUnitVectors(restArmDir[side].fore, tmpVec2);
    tmpQuat3.copy(tmpQuat).multiply(tpl.adapted[foreKey].quat);
    setTarget(foreKey, tmpElbow, tmpQuat3);
    tmpQuat3.copy(tmpQuat).multiply(tpl.adapted[handKey].quat);
    setTarget(handKey, tmpHand, tmpQuat3);
  };

  const applyPose = (src: ExigentPoseSource): void => {
    // Compose root-local transforms directly from the pose proxy groups.
    src.body.updateMatrix();
    src.torso.updateMatrix();
    src.head.updateMatrix();
    src.legL.updateMatrix();
    src.shinL.updateMatrix();
    src.footL.updateMatrix();
    src.legR.updateMatrix();
    src.shinR.updateMatrix();
    src.footR.updateMatrix();
    src.armRUpper.updateMatrix();
    src.armRFore.updateMatrix();
    src.armLUpper.updateMatrix();
    src.armLFore.updateMatrix();

    mBody.copy(src.body.matrix);
    mTorso.multiplyMatrices(mBody, src.torso.matrix);
    mHead.multiplyMatrices(mTorso, src.head.matrix);
    mLegL.multiplyMatrices(mBody, src.legL.matrix);
    mShinL.multiplyMatrices(mLegL, src.shinL.matrix);
    mFootL.multiplyMatrices(mShinL, src.footL.matrix);
    mLegR.multiplyMatrices(mBody, src.legR.matrix);
    mShinR.multiplyMatrices(mLegR, src.shinR.matrix);
    mFootR.multiplyMatrices(mShinR, src.footR.matrix);
    mArmRU.multiplyMatrices(mTorso, src.armRUpper.matrix);
    mArmRF.multiplyMatrices(mTorso, src.armRFore.matrix);
    mArmLU.multiplyMatrices(mTorso, src.armLUpper.matrix);
    mArmLF.multiplyMatrices(mTorso, src.armLFore.matrix);

    // Pelvis follows the procedural body plus the target hip height.
    mBody.decompose(tmpPos, tmpQuat, tmpScale);
    tmpPos2.set(0, PROC_HIP_Y, 0).applyMatrix4(mBody);
    poseDelta('pelvis', tmpPos2, tmpQuat);

    // Spine chain + neck + head follow torso/head pivots.
    mTorso.decompose(tmpPos, tmpQuat, tmpScale);
    for (const key of SPINE_KEYS) {
      tmpPos2.copy(tpl.adapted[key].torsoLocal!).applyMatrix4(mTorso);
      poseDelta(key, tmpPos2, tmpQuat);
    }
    mHead.decompose(tmpPos, tmpQuat2, tmpScale);
    tmpPos2.copy(tpl.adapted.neck.headLocal!).applyMatrix4(mHead);
    poseDelta('neck', tmpPos2, tmpQuat2);
    tmpPos2.copy(tpl.adapted.head.headLocal!).applyMatrix4(mHead);
    poseDelta('head', tmpPos2, tmpQuat2);

    // Legs follow the procedural IK leg pivots and rotations.
    const legPart = (key: BoneKey, mat: THREE.Matrix4) => {
      mat.decompose(tmpPos, tmpQuat, tmpScale);
      poseDelta(key, tmpPos, tmpQuat);
    };
    legPart('lThigh', mLegL);
    legPart('lCalf', mShinL);
    legPart('lFoot', mFootL);
    legPart('rThigh', mLegR);
    legPart('rCalf', mShinR);
    legPart('rFoot', mFootR);

    // Arms: IK from adapted model shoulders onto the procedural hand targets.
    mTorso.decompose(tmpPos, tmpQuat, tmpScale);
    const shoulder = (key: BoneKey, out: THREE.Vector3) => {
      out.copy(tpl.adapted[key].pos);
      out.y -= TARGET_TORSO_PIVOT_Y;
      return out.applyMatrix4(mTorso);
    };
    shoulder('rUpper', tmpVec);
    tmpPos2.set(0, -PROC_FORE_ARM_LEN, 0).applyMatrix4(mArmRF);
    tmpVec2.set(0.75, -0.55, 0.35).applyQuaternion(tmpQuat).normalize();
    solveArm('r', tmpVec, tmpPos2, tmpVec2);

    shoulder('lUpper', tmpVec);
    tmpPos2.set(0, -PROC_FORE_ARM_LEN, 0).applyMatrix4(mArmLF);
    tmpVec2.set(-0.75, -0.55, 0.35).applyQuaternion(tmpQuat).normalize();
    solveArm('l', tmpVec, tmpPos2, tmpVec2);

    // Apply targets to the cloned ValveBiped skeleton in hierarchy order.
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i];
      const target = targetMats.get(bone.name);
      const pIdx = parentIndex[i];
      const parentWorld = pIdx >= 0 ? desiredWorld[pIdx] : null;
      if (target) {
        if (parentWorld) {
          tmpMat.copy(parentWorld).invert().multiply(target);
          tmpMat.decompose(bone.position, bone.quaternion, bone.scale);
        } else {
          // Driven root bone (e.g. armor rig's Pelvis is a direct child of the armature
          // node instead of a root-joint bone). Apply the target against its local parent
          // chain, otherwise the whole skeleton stays at raw bind pose (half-size/backwards).
          tmpMat.identity();
          const chain: THREE.Object3D[] = [];
          let parentObj: THREE.Object3D | null = bone.parent;
          while (parentObj && parentObj !== root) {
            chain.push(parentObj);
            parentObj = parentObj.parent;
          }
          for (let c = chain.length - 1; c >= 0; c--) {
            chain[c].updateMatrix();
            tmpMat.multiply(chain[c].matrix);
          }
          tmpMat.invert().multiply(target);
          tmpMat.decompose(bone.position, bone.quaternion, bone.scale);
        }
        desiredWorld[i].copy(target);
      } else if (parentWorld) {
        desiredWorld[i].multiplyMatrices(parentWorld, restLocal[i]);
      } else {
        desiredWorld[i].copy(restWorldFallback[i]);
      }
    }
  };

  return {
    root,
    applyPose,
    setHighlight(strength: number) {
      const enabled = strength > 0.01;
      for (const mesh of highlightMeshes) {
        if (enabled) mesh.layers.enable(EXIGENT_HIGHLIGHT_LAYER);
        else mesh.layers.disable(EXIGENT_HIGHLIGHT_LAYER);
      }
    },
  };
}


// ---------------------------------------------------------------------------
// First-person arms variant (arms + hands meshes only, viewmodel-space IK)
// ---------------------------------------------------------------------------

export interface ExigentFirstPersonPose {
  leftHand: THREE.Vector3;
  leftShoulder: THREE.Vector3;
  rightHand: THREE.Vector3;
  rightShoulder: THREE.Vector3;
  leftHandRoll?: number;
  rightHandRoll?: number;
  /** Per-weapon multiplier on the retargeted arm/hand scale (e.g. larger pistols). */
  armScaleMult?: number;
}

export interface ExigentFirstPersonArms {
  root: THREE.Group;
  setVisible(visible: boolean): void;
  applyPose(pose: ExigentFirstPersonPose): void;
  dispose(): void;
}

const FP_ARM_TOKEN_KEYS = ['rUpper', 'rFore', 'rHand', 'lUpper', 'lFore', 'lHand'] as const;
type FpArmKey = (typeof FP_ARM_TOKEN_KEYS)[number];

export function createExigentFirstPersonArms(
  team: Team,
  variant: CharacterVariant = 'exigent',
): ExigentFirstPersonArms | null {
  const tpl = templates[variant];
  if (!tpl) return null;
  const isCastle = variant === 'castle';
  const root = cloneSkeleton(tpl.scene) as THREE.Group;
  const materials = tpl.teamMaterials[team];

  const visibleMeshes: THREE.SkinnedMesh[] = [];
  const armMaterialClones: THREE.MeshStandardMaterial[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const currentMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
    const matName = (mesh.userData.exigentMatName as string | undefined) ?? currentMat?.name ?? '';
    const meshName = mesh.name.toLowerCase();
    const keep = isCastle
      ? meshName.includes('fp_arms') || meshName.includes('armor_fp')
      : matName === 'arms' || matName === 'hands';
    mesh.visible = keep;
    if (!keep) return;
    if (materials.has(matName)) {
      const baseMat = materials.get(matName) as THREE.MeshStandardMaterial;
      const fpMat = baseMat.clone() as THREE.MeshStandardMaterial;
      fpMat.onBeforeCompile = baseMat.onBeforeCompile;
      fpMat.customProgramCacheKey = baseMat.customProgramCacheKey;
      fpMat.envMapIntensity = 0.34;
      if (isCastle) {
        fpMat.emissiveIntensity = 0;
        fpMat.color.multiplyScalar(0.68);
      } else {
        fpMat.roughness = 0.82;
        fpMat.metalness = 0.2;
        fpMat.emissiveIntensity = 0.75;
        fpMat.color.multiplyScalar(0.38);
      }
      armMaterialClones.push(fpMat);
      mesh.material = fpMat;
    }
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    visibleMeshes.push(mesh);
  });

  const boneByName = new Map<string, THREE.Bone>();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) boneByName.set(obj.name, obj as THREE.Bone);
  });
  const boneFor = (key: FpArmKey) => boneByName.get(tpl.boneNameByKey[key])!;
  const rUpper = boneFor('rUpper');
  const rFore = boneFor('rFore');
  const rHand = boneFor('rHand');
  const lUpper = boneFor('lUpper');
  const lFore = boneFor('lFore');
  const lHand = boneFor('lHand');
  if (!rUpper || !rFore || !rHand || !lUpper || !lFore || !lHand) return null;

  const findParentBone = (bone: THREE.Bone, token: string): THREE.Bone | null => {
    let found: THREE.Bone | null = null;
    root.traverse((obj) => {
      if (!found && (obj as THREE.Bone).isBone && obj.name.includes(token)) found = obj as THREE.Bone;
    });
    void bone;
    return found;
  };
  const rClav = findParentBone(rUpper, 'Bip01_R_Clavicle_');
  const lClav = findParentBone(lUpper, 'Bip01_L_Clavicle_');

  const rawPos = (name: string) => {
    const mat = tpl.restWorldByName.get(name);
    return mat ? new THREE.Vector3().setFromMatrixPosition(mat) : new THREE.Vector3();
  };
  const rawQuat = (name: string, out: THREE.Quaternion) => {
    const mat = tpl.restWorldByName.get(name) ?? new THREE.Matrix4();
    mat.decompose(new THREE.Vector3(), out, new THREE.Vector3());
    return out;
  };
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const restQuatView = {} as Record<FpArmKey, THREE.Quaternion>;
  const restDirView = {} as Record<FpArmKey, THREE.Vector3>;
  // Limb axis in each bone's LOCAL rest space, derived from the actual child bone
  // position. Exigent's ValveBiped rigs happen to use local +X along the arm; our
  // Blender-exported armor rig uses a different bone roll, so hard-coding +X would
  // twist the knight gauntlets. Deriving it works for both skeletons.
  const rawRestQuat = {} as Record<FpArmKey, THREE.Quaternion>;
  for (const key of FP_ARM_TOKEN_KEYS) {
    rawRestQuat[key] = rawQuat(tpl.boneNameByKey[key], new THREE.Quaternion());
    const q = rawRestQuat[key].clone();
    q.premultiply(flip);
    restQuatView[key] = q;
  }
  const limbLocalAxis = (key: FpArmKey, childKey: FpArmKey): THREE.Vector3 => {
    const from = rawPos(tpl.boneNameByKey[key]);
    const to = rawPos(tpl.boneNameByKey[childKey]);
    const worldDir = to.sub(from);
    if (worldDir.lengthSq() < 1e-10) return new THREE.Vector3(1, 0, 0);
    worldDir.normalize();
    return worldDir.applyQuaternion(rawRestQuat[key].clone().invert()).normalize();
  };
  restDirView.rUpper = limbLocalAxis('rUpper', 'rFore').applyQuaternion(restQuatView.rUpper).normalize();
  restDirView.rFore = limbLocalAxis('rFore', 'rHand').applyQuaternion(restQuatView.rFore).normalize();
  restDirView.lUpper = limbLocalAxis('lUpper', 'lFore').applyQuaternion(restQuatView.lUpper).normalize();
  restDirView.lFore = limbLocalAxis('lFore', 'lHand').applyQuaternion(restQuatView.lFore).normalize();
  restDirView.rHand = new THREE.Vector3(1, 0, 0).applyQuaternion(restQuatView.rHand).normalize();
  restDirView.lHand = new THREE.Vector3(1, 0, 0).applyQuaternion(restQuatView.lHand).normalize();
  const rawUpperR = rawPos(tpl.boneNameByKey.rUpper);
  const rawForeR = rawPos(tpl.boneNameByKey.rFore);
  const rawHandR = rawPos(tpl.boneNameByKey.rHand);
  const rawUpperL = rawPos(tpl.boneNameByKey.lUpper);
  const rawForeL = rawPos(tpl.boneNameByKey.lFore);
  const rawHandL = rawPos(tpl.boneNameByKey.lHand);
  const sourceArm = {
    r: {
      upper: rawForeR.clone().sub(rawUpperR).length(),
      fore: rawHandR.clone().sub(rawForeR).length(),
      restUpperDir: rawForeR.clone().sub(rawUpperR).normalize(),
      restForeDir: rawHandR.clone().sub(rawForeR).normalize(),
    },
    l: {
      upper: rawForeL.clone().sub(rawUpperL).length(),
      fore: rawHandL.clone().sub(rawForeL).length(),
      restUpperDir: rawForeL.clone().sub(rawUpperL).normalize(),
      restForeDir: rawHandL.clone().sub(rawForeL).normalize(),
    },
  };
  const maxSourceLen = Math.max(
    sourceArm.r.upper + sourceArm.r.fore,
    sourceArm.l.upper + sourceArm.l.fore,
  );
  const rawMid = rawUpperR.clone().add(rawUpperL).multiplyScalar(0.5);

  const tmpG = new THREE.Matrix4();
  const tmpRootPos = new THREE.Vector3();
  const tmpRootQuat = new THREE.Quaternion();
  const tmpRootScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();
  const tmpInv = new THREE.Matrix4();
  const tmpParent = new THREE.Matrix4();
  const tmpMat2 = new THREE.Matrix4();
  const tmpScaleVec = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpPos2 = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpDir2 = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpBend = new THREE.Vector3();
  const tmpElbow = new THREE.Vector3();
  const tmpHand = new THREE.Vector3();
  const tmpShoulder = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpQuat2 = new THREE.Quaternion();
  const tmpQuat3 = new THREE.Quaternion();
  const tmpQuat4 = new THREE.Quaternion();
  const tmpQuat5 = new THREE.Quaternion();

  const targetUpper = new THREE.Matrix4();
  const targetFore = new THREE.Matrix4();
  const targetHand = new THREE.Matrix4();

  const applyArmChain = (
    side: 'r' | 'l',
    shoulder: THREE.Vector3,
    handTarget: THREE.Vector3,
    pole: THREE.Vector3,
    scale: number,
    upperBone: THREE.Bone,
    foreBone: THREE.Bone,
    handBone: THREE.Bone,
    clav: THREE.Bone | null,
    handRoll = 0,
  ) => {
    const lengths = sourceArm[side];
    const l1 = lengths.upper * scale;
    const l2 = lengths.fore * scale;
    tmpShoulder.copy(shoulder);
    tmpVec.subVectors(handTarget, tmpShoulder);
    const rawDist = tmpVec.length();
    const maxReach = l1 + l2 - 0.002;
    const minDist = Math.abs(l1 - l2) + 0.01;
    const dist = Math.max(minDist, Math.min(maxReach, rawDist));
    if (rawDist > 1e-5) tmpDir.copy(tmpVec).multiplyScalar(1 / rawDist);
    else tmpDir.set(0, -1, 0);
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
    const along = l1 * cosA;
    const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    tmpBend.copy(pole).addScaledVector(tmpDir, -pole.dot(tmpDir));
    if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0.2);
    tmpBend.normalize();
    tmpElbow.copy(tmpShoulder).addScaledVector(tmpDir, along).addScaledVector(tmpBend, perp);
    tmpHand.copy(tmpShoulder).addScaledVector(tmpDir, dist);
    tmpDir2.subVectors(tmpElbow, tmpShoulder).normalize();
    tmpVec.set(0, 0, 0);
    tmpVec.subVectors(tmpHand, tmpElbow).normalize();

    const upperKey = side === 'r' ? 'rUpper' : 'lUpper';
    const foreKey = side === 'r' ? 'rFore' : 'lFore';
    const handKey = side === 'r' ? 'rHand' : 'lHand';

    tmpQuat.setFromUnitVectors(restDirView[upperKey], tmpDir2);
    tmpQuat2.copy(tmpQuat).multiply(restQuatView[upperKey]);
    if (handRoll !== 0) {
      tmpQuat5.setFromAxisAngle(tmpDir2, handRoll);
      tmpQuat2.premultiply(tmpQuat5);
    }
    targetUpper.compose(tmpShoulder, tmpQuat2, tmpScaleVec.setScalar(scale));

    tmpQuat.setFromUnitVectors(restDirView[foreKey], tmpVec);
    tmpQuat3.copy(tmpQuat).multiply(restQuatView[foreKey]);
    if (handRoll !== 0) {
      // Roll the whole forearm + hand around the forearm axis so the bracer/hand
      // align naturally with the weapon instead of showing its twisted edge.
      tmpQuat5.setFromAxisAngle(tmpVec, handRoll);
      tmpQuat3.premultiply(tmpQuat5);
    }
    targetFore.compose(tmpElbow, tmpQuat3, tmpScaleVec.setScalar(scale));

    tmpQuat4.copy(tmpQuat).multiply(restQuatView[handKey]);
    if (handRoll !== 0) {
      tmpQuat4.premultiply(tmpQuat5);
    }
    targetHand.compose(tmpHand, tmpQuat4, tmpScaleVec.setScalar(scale));

    // Upper arm local is relative to the G-transformed clavicle rest.
    const clavWorld = clav ? tpl.restWorldByName.get(clav.name) : null;
    if (clavWorld) tmpParent.multiplyMatrices(tmpG, clavWorld);
    else tmpParent.copy(tmpG);
    tmpMat.copy(tmpParent).invert().multiply(targetUpper);
    tmpMat.decompose(upperBone.position, upperBone.quaternion, upperBone.scale);

    tmpInv.copy(targetUpper).invert();
    tmpMat.copy(tmpInv).multiply(targetFore);
    tmpMat.decompose(foreBone.position, foreBone.quaternion, foreBone.scale);

    tmpInv.copy(targetFore).invert();
    tmpMat.copy(tmpInv).multiply(targetHand);
    tmpMat.decompose(handBone.position, handBone.quaternion, handBone.scale);
    void tmpPos;
    void tmpPos2;
    void tmpMat2;
    void tmpRootPos;
    void tmpRootQuat;
    void tmpRootScale;
  };

  const adjRightShoulder = new THREE.Vector3();
  const adjLeftShoulder = new THREE.Vector3();
  const adjustShoulder = (
    hand: THREE.Vector3,
    shoulder: THREE.Vector3,
    maxArm: number,
    out: THREE.Vector3,
  ) => {
    tmpVec.subVectors(shoulder, hand);
    const dist = tmpVec.length();
    const limit = maxArm * 0.94;
    if (dist > limit && dist > 1e-4) {
      out.copy(hand).addScaledVector(tmpVec, limit / dist);
    } else {
      out.copy(shoulder);
    }
  };
  const fpRightPole = new THREE.Vector3(0.85, -0.75, 0.1);
  const fpLeftPole = new THREE.Vector3(-0.85, -0.75, 0.1);
  let lastVisible = true;
  const api: ExigentFirstPersonArms = {
    root,
    setVisible(visible: boolean) {
      root.visible = visible;
      lastVisible = visible;
    },
    applyPose(pose: ExigentFirstPersonPose) {
      if (!lastVisible && !root.visible) return;
      const distR = pose.rightHand.distanceTo(pose.rightShoulder);
      // Size arms from the trigger-hand distance so reload/throw poses never inflate them.
      const baseScale = Math.max(
        0.36,
        Math.min(0.66, (Math.max(0.06, distR) * 1.08) / Math.max(0.05, maxSourceLen)),
      );
      const scale = Math.max(0.36, Math.min(0.82, baseScale * (pose.armScaleMult ?? 1)));
      const maxArm = maxSourceLen * scale;
      adjustShoulder(pose.rightHand, pose.rightShoulder, maxArm, adjRightShoulder);
      adjustShoulder(pose.leftHand, pose.leftShoulder, maxArm, adjLeftShoulder);
      tmpScaleVec.setScalar(scale);
      // Global base maps raw source rest space around the mid-shoulder point.
      tmpDir.set(0, 0, 0).copy(adjRightShoulder).add(adjLeftShoulder).multiplyScalar(0.5);
      tmpPos.copy(rawMid).applyQuaternion(flip).multiplyScalar(scale);
      tmpG.compose(
        tmpVec.copy(tmpDir).sub(tmpPos),
        flip,
        tmpScaleVec,
      );
      tmpG.decompose(root.position, root.quaternion, root.scale);
      root.updateMatrix();

      const rightPole = fpRightPole;
      const leftPole = fpLeftPole;
      applyArmChain(
        'r',
        adjRightShoulder,
        pose.rightHand,
        rightPole,
        scale,
        rUpper,
        rFore,
        rHand,
        rClav,
        pose.rightHandRoll ?? 0,
      );
      applyArmChain(
        'l',
        adjLeftShoulder,
        pose.leftHand,
        leftPole,
        scale,
        lUpper,
        lFore,
        lHand,
        lClav,
        pose.leftHandRoll ?? 0,
      );
    },
    dispose() {
      root.parent?.remove(root);
      visibleMeshes.length = 0;
      for (const mat of armMaterialClones) mat.dispose();
      armMaterialClones.length = 0;
    },
  };
  root.visible = true;
  return api;
}

/** Pre-compile Exigent materials/textures while still in the menu so matches do not hitch. */
export function warmupExigentRenderer(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
  variant: CharacterVariant = 'exigent',
): void {
  if (!templates[variant]) return;
  const scene = new THREE.Scene();
  const blue = createExigentCharacter('blue', variant);
  const red = createExigentCharacter('red', variant);
  if (!blue) return;
  scene.add(blue.root);
  if (red) scene.add(red.root);
  try {
    renderer.compile(scene, camera);
    const seen = new Set<THREE.Texture>();
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const value of Object.values(mat)) {
          const tex = value as THREE.Texture | null;
          if (!tex || !tex.isTexture || !tex.image || seen.has(tex)) continue;
          seen.add(tex);
          renderer.initTexture(tex);
        }
      }
    });
  } catch {
    // Warm-up is best-effort; normal rendering compiles lazily if needed.
  }
}
