import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import pistolUrl from '../assets/models/weapons/pistol.glb?url';
import smgUrl from '../assets/models/weapons/smg.glb?url';
import sniperUrl from '../assets/models/weapons/sniper.glb?url';
import shotgunUrl from '../assets/models/weapons/shotgun.glb?url';
import lmgUrl from '../assets/models/weapons/lmg.glb?url';
import smgCastleUrl from '../assets/models/weapons/smg_castle.glb?url';
import type { MapId, WeaponId } from './types';

export const WEAPON_GLB_IDS: WeaponId[] = ['pistol', 'smg', 'sniper', 'shotgun', 'lmg'];
const URLS: Partial<Record<WeaponId, string>> = {
  pistol: pistolUrl,
  smg: smgUrl,
  sniper: sniperUrl,
  shotgun: shotgunUrl,
  lmg: lmgUrl,
};

export interface WeaponGlbAnchors {
  rightHand: [number, number, number];
  rightBack: [number, number, number];
  leftHand: [number, number, number];
  leftBack: [number, number, number];
}

export interface WeaponGlbMeta {
  bounds: THREE.Box3;
  size: THREE.Vector3;
  muzzle: THREE.Vector3;
  anchors: WeaponGlbAnchors;
}

type WeaponGlbVariant = 'base' | 'castle';

interface WeaponGlbTemplate {
  scene: THREE.Group;
  meta: WeaponGlbMeta;
  variant: WeaponGlbVariant;
}

const CASTLE_SMG_ANCHORS: WeaponGlbAnchors = {
  // Castle SMG is exported in real metres with origin at mid-length (muzzle -Z, up +Y).
  // Right hand wraps the walnut grip; support hand sits under the wooden fore-end.
  rightHand: [0.012, -0.15, 0.19],
  rightBack: [0.21, -0.34, 0.42],
  leftHand: [-0.012, -0.082, -0.175],
  leftBack: [-0.18, -0.33, 0.14],
};

const templates = new Map<WeaponId, WeaponGlbTemplate>();
let castleSmgTemplate: WeaponGlbTemplate | null = null;
let castleSmgPromise: Promise<void> | null = null;
const loadPromises = new Map<string, Promise<void>>();
const readyCallbacks = new Set<() => void>();

function notifyModelsReady(): void {
  if (!areWeaponGlbModelsReady()) return;
  const callbacks = [...readyCallbacks];
  readyCallbacks.clear();
  for (const cb of callbacks) cb();
}

// FP arm targets (gun-local canonical space) calibrated against the normalized models.
const ANCHORS: Record<WeaponId, WeaponGlbAnchors> = {
  pistol: {
    // New imported pistol (split slide + magazine): hands sit on opposite sides of the taller grip
    // so the two hand meshes no longer stack inside the same point.
    rightHand: [0.035, -0.11, 0.2],
    rightBack: [0.22, -0.32, 0.38],
    leftHand: [-0.04, -0.13, 0.14],
    leftBack: [-0.19, -0.31, 0.28],
  },
  smg: {
    // Imported smg3: pistol grip aligned to z=0.24, support hand on its forward vertical grip.
    rightHand: [0.02, -0.03, 0.24],
    rightBack: [0.21, -0.32, 0.44],
    leftHand: [-0.015, -0.08, -0.37],
    leftBack: [-0.18, -0.33, 0.12],
  },
  sniper: {
    // New imported sniper: grip sits near center (z ~0.04), support hand under the forward mag well.
    rightHand: [0.02, -0.15, 0.05],
    rightBack: [0.22, -0.3, 0.34],
    leftHand: [-0.025, -0.18, -0.42],
    leftBack: [-0.2, -0.3, 0.12],
  },
  shotgun: {
    rightHand: [0.01, -0.1, 0.253],
    rightBack: [0.22, -0.32, 0.473],
    leftHand: [-0.005, 0.03, -0.357],
    leftBack: [-0.2, -0.28, 0.243],
  },
  lmg: {
    // New imported HMG: pistol grip aligned to the old z ~0.377 hold, left hand under the receiver.
    rightHand: [0.01, -0.125, 0.377],
    rightBack: [0.23, -0.33, 0.567],
    leftHand: [-0.005, -0.075, -0.155],
    leftBack: [-0.2, -0.3, 0.257],
  },
  // Destiny fallback anchors (not used by GLB path).
  theLastWord: { rightHand: [0.01, -0.08, 0.12], rightBack: [0.2, -0.29, 0.32], leftHand: [-0.04, -0.07, 0.09], leftBack: [-0.17, -0.3, 0.27] },
  hawkmoon: { rightHand: [0.01, -0.08, 0.12], rightBack: [0.2, -0.29, 0.32], leftHand: [-0.04, -0.07, 0.09], leftBack: [-0.17, -0.3, 0.27] },
  surosRegime: { rightHand: [0.01, -0.1, 0.11], rightBack: [0.21, -0.32, 0.34], leftHand: [-0.015, -0.105, -0.385], leftBack: [-0.18, -0.33, 0.16] },
  necrochasm: { rightHand: [0.01, -0.1, 0.11], rightBack: [0.21, -0.32, 0.34], leftHand: [-0.015, -0.105, -0.385], leftBack: [-0.18, -0.33, 0.16] },
  iceBreaker: { rightHand: [0.01, -0.1, 0.17], rightBack: [0.22, -0.3, 0.35], leftHand: [-0.015, 0.02, -0.34], leftBack: [-0.2, -0.3, 0.1] },
  blackSpindle: { rightHand: [0.01, -0.1, 0.17], rightBack: [0.22, -0.3, 0.35], leftHand: [-0.015, 0.02, -0.34], leftBack: [-0.2, -0.3, 0.1] },
  fourthHorseman: { rightHand: [0.01, -0.1, 0.13], rightBack: [0.22, -0.32, 0.35], leftHand: [-0.005, 0.03, -0.48], leftBack: [-0.2, -0.28, 0.12] },
  universalRemote: { rightHand: [0.01, -0.1, 0.13], rightBack: [0.22, -0.32, 0.35], leftHand: [-0.005, 0.03, -0.48], leftBack: [-0.2, -0.28, 0.12] },
  thunderlord: { rightHand: [0.02, -0.11, 0.2], rightBack: [0.23, -0.33, 0.39], leftHand: [-0.005, -0.02, -0.32], leftBack: [-0.2, -0.3, 0.08] },
  zhaloSupercell: { rightHand: [0.01, -0.1, 0.11], rightBack: [0.21, -0.32, 0.34], leftHand: [-0.015, -0.105, -0.385], leftBack: [-0.18, -0.33, 0.16] },
};

function prepareTemplate(
  weapon: WeaponId,
  scene: THREE.Group,
  opts: { variant?: WeaponGlbVariant; anchors?: WeaponGlbAnchors } = {},
): WeaponGlbTemplate {
  scene.updateMatrixWorld(true);
  const variant = opts.variant ?? 'base';
  const isCastle = variant === 'castle';
  const darken = isCastle
    ? 1.0
    : weapon === 'smg' ? 1.0 : weapon === 'pistol' ? 0.8 : weapon === 'shotgun' ? 1.0 : weapon === 'sniper' ? 1.05 : 0.8;
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat || !mat.isMeshStandardMaterial) continue;
      if (isCastle) {
        // Baked PBR atlas already contains authored patina / roughness / normal detail.
        mat.envMapIntensity = 1.0;
        mat.metalness = Math.min(1.0, mat.metalness ?? 1.0);
        mat.roughness = Math.min(1.0, Math.max(0.5, mat.roughness ?? 1.0));
        if (mat.normalMap) mat.normalScale.set(1.0, 1.0);
      } else {
        mat.envMapIntensity = 1.1;
        mat.metalness = Math.min(0.9, mat.metalness ?? 0.5);
        mat.roughness = Math.min(0.86, Math.max(0.24, mat.roughness ?? 0.5));
        if (mat.normalMap) {
          mat.normalScale.set(1.4, 1.4);
        }
      }
      // Weapon GLBs load asynchronously after initial smoothSceneTextures(), so
      // enforce crisp anisotropic filtering directly on every texture slot.
      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
        if (!tex) continue;
        tex.anisotropy = 8;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.needsUpdate = true;
      }
      mat.color.multiplyScalar(darken);
    }
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  });
  const bounds = new THREE.Box3().setFromObject(scene);
  const size = bounds.getSize(new THREE.Vector3());
  const meta: WeaponGlbMeta = {
    bounds,
    size,
    muzzle: new THREE.Vector3(0, bounds.min.y + size.y * 0.55, bounds.min.z),
    anchors: opts.anchors ?? ANCHORS[weapon],
  };
  // Muzzle = centroid of the frontmost vertices (barrel tip rather than bbox corner).
  let sumX = 0, sumY = 0, sumZ = 0, count = 0;
  const frontZ = bounds.min.z + Math.max(0.01, size.z * 0.06);
  const v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.z <= frontZ) {
        sumX += v.x; sumY += v.y; sumZ += v.z; count++;
      }
    }
  });
  if (count > 0) meta.muzzle.set(sumX / count, sumY / count, sumZ / count);
  return { scene, meta, variant };
}

export function preloadWeaponGlbModels(): Promise<void> {
  const pending: Promise<void>[] = [];
  const start = (key: string, url: string, target: Map<WeaponId, WeaponGlbTemplate>, id: WeaponId) => {
    let p = loadPromises.get(key);
    if (!p) {
      p = new GLTFLoader()
        .loadAsync(url)
        .then((gltf) => {
          target.set(id, prepareTemplate(id, gltf.scene as THREE.Group, { variant: 'base' }));
          notifyModelsReady();
        })
        .catch((err) => {
          console.warn(`Weapon GLB failed to load (${key}); keeping fallback.`, err);
        });
      loadPromises.set(key, p);
    }
    pending.push(p);
  };
  for (const id of WEAPON_GLB_IDS) {
    if (!templates.has(id)) start(`${id}:base`, URLS[id]!, templates, id);
  }
  return Promise.all(pending).then(() => undefined);
}

export function areWeaponGlbModelsReady(): boolean {
  return WEAPON_GLB_IDS.every((id) => templates.has(id));
}

export function onWeaponGlbModelsReady(cb: () => void): void {
  if (areWeaponGlbModelsReady()) {
    cb();
    return;
  }
  readyCallbacks.add(cb);
}

/**
 * Lazy-load the Castl Defense SMG variant (steampunk SMG). Only loaded when the
 * de-castle map is prepared so all other maps keep the original SMG asset untouched.
 */
export function preloadCastleSmgModel(): Promise<void> {
  if (castleSmgTemplate) return Promise.resolve();
  if (!castleSmgPromise) {
    castleSmgPromise = new GLTFLoader()
      .loadAsync(smgCastleUrl)
      .then((gltf) => {
        castleSmgTemplate = prepareTemplate('smg', gltf.scene as THREE.Group, {
          variant: 'castle',
          anchors: CASTLE_SMG_ANCHORS,
        });
        notifyModelsReady();
      })
      .catch((err) => {
        console.warn('Castle SMG GLB failed to load; keeping standard SMG.', err);
        castleSmgPromise = null;
      });
  }
  return castleSmgPromise;
}

export function isCastleSmgModelReady(): boolean {
  return castleSmgTemplate !== null;
}

/** Compile the shared weapon GLB materials during loading. */
export async function warmupWeaponGlbModels(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
): Promise<void> {
  const scenes: THREE.Group[] = [];
  for (const tpl of templates.values()) scenes.push(tpl.scene);
  if (castleSmgTemplate) scenes.push(castleSmgTemplate.scene);
  for (const scene of scenes) {
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Best-effort; material compiles lazily on first render.
      }
    }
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
  }
}

export function getWeaponGlbMeta(weapon: WeaponId): WeaponGlbMeta | null {
  return templates.get(weapon)?.meta ?? null;
}

/** Clone one preloaded normalized weapon model (shares geometry/textures with the template). */
export function createWeaponGlbModel(
  weapon: WeaponId,
  mapId?: MapId,
): { scene: THREE.Group; meta: WeaponGlbMeta; variant: WeaponGlbVariant } | null {
  const tpl = weapon === 'smg' && mapId === 'de-castle' && castleSmgTemplate ? castleSmgTemplate : templates.get(weapon);
  if (!tpl) return null;
  return { scene: tpl.scene.clone(true) as THREE.Group, meta: tpl.meta, variant: tpl.variant };
}
