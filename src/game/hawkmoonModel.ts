import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import hawkmoonUrl from '../assets/models/hawkmoon.glb?url';
import type { DestinyGunModel } from './destinyGunModels';

type PieceCategory = 'body' | 'magazine' | 'hammer';

interface PieceTemplate {
  category: PieceCategory;
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  name: string;
}

interface HawkmoonTemplate {
  pieces: PieceTemplate[];
  magazineCenter: THREE.Vector3;
  hammerCenter: THREE.Vector3;
  muzzle: THREE.Vector3;
}

let template: HawkmoonTemplate | null = null;
let loadStarted = false;
const readyCallbacks = new Set<() => void>();

/**
 * Converts Sketchfab's glTF materials to the game's compact PBR set.
 * The emissive/transmission "emmisive" material is simplified to a glowing
 * standard material instead of a heavy transmission pass.
 */
function convertMaterial(src: THREE.Material, cache: Map<THREE.Material, THREE.Material>): THREE.Material {
  const cached = cache.get(src);
  if (cached) return cached;
  const standard = src as THREE.MeshStandardMaterial;
  let result: THREE.Material;
  if (src.name === 'emmisive') {
    const emissiveMap = standard.emissiveMap ?? standard.map ?? null;
    result = new THREE.MeshStandardMaterial({
      name: 'hawkmoon_emissive',
      color: new THREE.Color('#0b0e11'),
      map: standard.map ?? null,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap,
      emissiveIntensity: 2.6,
      roughness: 0.28,
      metalness: 0.25,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.0,
    });
  } else {
    result = new THREE.MeshStandardMaterial({
      name: src.name || 'hawkmoon_material',
      color: standard.color ? standard.color.clone() : new THREE.Color('#ffffff'),
      map: standard.map ?? null,
      normalMap: standard.normalMap ?? null,
      normalScale: standard.normalScale ? standard.normalScale.clone() : new THREE.Vector2(1, 1),
      roughnessMap: standard.roughnessMap ?? null,
      metalnessMap: standard.metalnessMap ?? null,
      aoMap: standard.aoMap ?? null,
      aoMapIntensity: standard.aoMapIntensity ?? 1,
      roughness: standard.roughness ?? 1,
      metalness: standard.metalness ?? 1,
      envMapIntensity: 1.55,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: standard.map ?? null,
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide,
    });
  }
  cache.set(src, result);
  return result;
}

function stripAttributes(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
  }
  geo.morphAttributes = {};
  return geo;
}

function buildTemplate(gltfScene: THREE.Object3D): HawkmoonTemplate {
  gltfScene.updateMatrixWorld(true);
  // Sketchfab adds a decorative viewer tilt on Sketchfab_model. Strip that off so
  // the FBX root frame is perfectly level: +X muzzle-to-grip, +Y thickness, +Z up.
  const sketchfabRoot = gltfScene.getObjectByName('Sketchfab_model');
  const removeViewerTilt = sketchfabRoot
    ? new THREE.Matrix4().copy(sketchfabRoot.matrixWorld).invert()
    : new THREE.Matrix4();
  // Remap FBX axes to the game's gun convention (barrel -Z, top +Y) and scale/place
  // the grip where the first-person hands hold it.
  const orient = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
  );
  const normalize = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.034, -0.112),
    new THREE.Quaternion().setFromRotationMatrix(orient),
    new THREE.Vector3(0.54, 0.54, 0.54),
  );
  const materialCache = new Map<THREE.Material, THREE.Material>();
  const buckets = new Map<string, { category: PieceCategory; material: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const categoryBoxes: Record<PieceCategory, THREE.Box3> = {
    body: new THREE.Box3(),
    magazine: new THREE.Box3(),
    hammer: new THREE.Box3(),
  };
  const allBox = new THREE.Box3();

  gltfScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const sourceMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!sourceMat) return;
    const material = convertMaterial(sourceMat, materialCache);
    const meshName = mesh.name || '';
    const category: PieceCategory = meshName.includes('magazine')
      ? 'magazine'
      : meshName.includes('hammer')
        ? 'hammer'
        : 'body';
    const geo = stripAttributes(mesh.geometry.clone());
    const matrix = normalize.clone().multiply(removeViewerTilt).multiply(mesh.matrixWorld);
    geo.applyMatrix4(matrix);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      categoryBoxes[category].union(geo.boundingBox);
      allBox.union(geo.boundingBox);
    }
    const key = `${category}:${material.uuid}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { category, material, geos: [] };
      buckets.set(key, bucket);
    }
    bucket.geos.push(geo);
  });

  const sizeOf = (b: THREE.Box3) => (b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3()));
  const magazineCenter = sizeOf(categoryBoxes.magazine);
  const hammerCenter = sizeOf(categoryBoxes.hammer);
  const pieces: PieceTemplate[] = [];

  for (const bucket of buckets.values()) {
    const center =
      bucket.category === 'magazine'
        ? magazineCenter
        : bucket.category === 'hammer'
          ? hammerCenter
          : null;
    if (center) {
      for (const g of bucket.geos) g.translate(-center.x, -center.y, -center.z);
    }
    const indexed = bucket.geos.filter((g) => g.index !== null);
    const source = indexed.length === bucket.geos.length && indexed.length > 1
      ? mergeGeometries(bucket.geos, false)
      : null;
    const finalGeos = source ? [source] : bucket.geos;
    for (const g of bucket.geos) {
      if (source && g !== source) g.dispose();
    }
    for (const g of finalGeos) {
      g.userData.shared = true;
      g.computeBoundingSphere();
      pieces.push({
        category: bucket.category,
        material: bucket.material,
        geometry: g,
        name: `hawkmoon_${bucket.category}_${pieces.length}`,
      });
    }
  }

  const muzzle = new THREE.Vector3(
    0,
    0.17,
    (allBox.isEmpty() ? -0.68 : allBox.min.z) + 0.004,
  );

  return { pieces, magazineCenter, hammerCenter, muzzle };
}

function instantiateTemplate(tpl: HawkmoonTemplate): DestinyGunModel {
  const group = new THREE.Group();
  group.name = 'Hawkmoon';
  const body = new THREE.Group();
  body.name = 'hawkmoonBody';
  group.add(body);

  const magazine = new THREE.Group();
  magazine.name = 'hawkmoonMagazine';
  magazine.position.copy(tpl.magazineCenter);
  group.add(magazine);

  const slide = new THREE.Group();
  slide.name = 'hawkmoonSlide';
  slide.position.copy(tpl.hammerCenter);
  group.add(slide);

  for (const piece of tpl.pieces) {
    const mesh = new THREE.Mesh(piece.geometry, piece.material);
    mesh.name = piece.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (piece.category === 'magazine') magazine.add(mesh);
    else if (piece.category === 'hammer') slide.add(mesh);
    else body.add(mesh);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'hawkmoonMuzzle';
  muzzlePoint.position.copy(tpl.muzzle);
  group.add(muzzlePoint);

  return {
    group,
    muzzlePoint,
    reloadParts: { magazine, slide },
  };
}

/** Returns an instantiated Hawkmoon GLB model once preloaded; null until then. */
export function createHawkmoonGlbModel(): DestinyGunModel | null {
  return template ? instantiateTemplate(template) : null;
}

/**
 * Loads the optimized HAWKMOON GLB in the background. ViewModel calls this at
 * startup and rebuilds once ready so the real model replaces the procedural
 * fallback without blocking initial game boot.
 */
export function preloadHawkmoonModel(onReady?: () => void): void {
  if (onReady) {
    if (template) {
      onReady();
      return;
    }
    readyCallbacks.add(onReady);
  }
  if (template || loadStarted) return;
  loadStarted = true;
  const loader = new GLTFLoader();
  loader.load(
    hawkmoonUrl,
    (gltf) => {
      try {
        template = buildTemplate(gltf.scene);
      } catch (err) {
        console.warn('Hawkmoon GLB processing failed; keeping procedural fallback.', err);
        readyCallbacks.clear();
        return;
      }
      const callbacks = [...readyCallbacks];
      readyCallbacks.clear();
      for (const cb of callbacks) cb();
    },
    undefined,
    (err) => {
      console.warn('Hawkmoon GLB failed to load; keeping procedural fallback.', err);
      readyCallbacks.clear();
    },
  );
}
