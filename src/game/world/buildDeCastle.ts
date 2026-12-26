import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Two texture-budget variants of the DE_CASTLE GLB (same geometry/layout, different texture res + foliage LOD). */
export type CastleVariant = 'mobile' | 'desktop';

const CASTLE_URLS: Record<CastleVariant, string> = {
  mobile: 'maps/de_castle_mobile.glb',
  desktop: 'maps/de_castle.glb',
};

const gltfCache = new Map<CastleVariant, Promise<GLTF>>();
const loadedGltf = new Map<CastleVariant, GLTF>();

/** Mobile browsers / low & balanced tiers use the 5MB / 86k-triangle mobile GLB. */
export function castleVariantFor(
  tier: 'high' | 'balanced' | 'low',
  touchMode: boolean,
): CastleVariant {
  return touchMode || tier === 'low' ? 'mobile' : 'desktop';
}

/**
 * Preload the castle GLB into memory (deduped). Called from Game.prepareMap behind the
 * loading curtain before the synchronous World constructor instantiates the map.
 */
export function preloadCastleGltf(variant: CastleVariant): Promise<GLTF> {
  const cached = gltfCache.get(variant);
  if (cached) return cached;
  const url = `${import.meta.env.BASE_URL}${CASTLE_URLS[variant]}`;
  const promise = new GLTFLoader()
    .loadAsync(url)
    .then((gltf) => {
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.geometry) mesh.geometry.userData.shared = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const sm = mat as THREE.MeshStandardMaterial;
          if (sm && sm.isMeshStandardMaterial) {
            // Keep the authored PBR look; the castle is exempt from the palette override pass.
            sm.userData.authoredCastle = true;
            sm.envMapIntensity = Math.max(sm.envMapIntensity ?? 1, 1.0);
            // Many castle props are double-sided; only front faces need to enter the shadow pass.
            sm.shadowSide = THREE.FrontSide;
            sm.needsUpdate = true;
          }
        }
      });
      loadedGltf.set(variant, gltf);
      return gltf;
    });
  promise.catch(() => {
    gltfCache.delete(variant);
  });
  gltfCache.set(variant, promise);
  return promise;
}

export function getLoadedCastleGltf(variant: CastleVariant): GLTF | null {
  return loadedGltf.get(variant) ?? null;
}

/** True once the GLB for that variant is in memory. */
export function isCastleGltfLoaded(variant: CastleVariant): boolean {
  return loadedGltf.has(variant);
}

/**
 * Clone the cached GLB scene into the World scene. Returns false if the GLB has not been
 * preloaded yet (the World still gets colliders/nav/lights so headless tests keep working).
 */
export function addCastleVisuals(scene: THREE.Scene, variant: CastleVariant): boolean {
  const gltf = getLoadedCastleGltf(variant);
  if (!gltf) return false;
  const root = gltf.scene.clone(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    // de-castle enables real shadows even on touch Low (castle-only budget), so the map
    // geometry must cast; emissive flames/windows and water are skipped to save shadow fill.
    mesh.castShadow = !/(flame|forge_glow|rose_window|stained_glass|water_dark)/.test(mesh.name);
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    // Debug wireframes / minimap data come from the generated collider layer, not the GLB meshes.
    mesh.userData.collisionType = 'VisualOnly';
  });
  scene.add(root);
  return true;
}
