import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MergedMeshTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  isOutline: boolean;
}

export interface MergeOptions {
  /** Subtrees rooted at any object in this set are left untouched. */
  exclude?: Set<THREE.Object3D>;
  /** Force castShadow=false on all merged meshes (useful for small props/guns). */
  disableCastShadow?: boolean;
  /** Force receiveShadow=false on all merged meshes. */
  disableReceiveShadow?: boolean;
  /** Mark merged BufferGeometries with userData.shared = true so per-instance dispose skips them. */
  markShared?: boolean;
  /** Do not dispose original unmerged geometries (e.g. if already cached externally). */
  keepSourceGeometries?: boolean;
}

interface Bucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  isOutline: boolean;
  geos: THREE.BufferGeometry[];
  hasUv: boolean;
  hasColor: boolean;
}

const _invRoot = new THREE.Matrix4();
const _relMatrix = new THREE.Matrix4();

function isExcluded(obj: THREE.Object3D, root: THREE.Object3D, exclude?: Set<THREE.Object3D>): boolean {
  if (!exclude || exclude.size === 0) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== root) {
    if (exclude.has(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

function flipTriangleWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const count = pos.count;
  const attrs = Object.values(geo.attributes);
  for (let i = 0; i + 2 < count; i += 3) {
    for (const attr of attrs) {
      const itemSize = attr.itemSize;
      for (let k = 0; k < itemSize; k++) {
        const a = attr.array[(i + 1) * itemSize + k];
        attr.array[(i + 1) * itemSize + k] = attr.array[(i + 2) * itemSize + k];
        attr.array[(i + 2) * itemSize + k] = a;
      }
    }
  }
  const norm = geo.getAttribute('normal');
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      norm.setXYZ(i, -norm.getX(i), -norm.getY(i), -norm.getZ(i));
    }
  }
}

function normalizeForMerge(
  source: THREE.BufferGeometry,
  relMatrix: THREE.Matrix4,
): THREE.BufferGeometry | null {
  const posAttr = source.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  const geo = source.index ? source.toNonIndexed() : source.clone();
  geo.applyMatrix4(relMatrix);

  if (relMatrix.determinant() < 0) {
    flipTriangleWinding(geo);
  }

  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  // Strip attributes that are not position/normal/uv/color to prevent merge mismatches.
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') {
      geo.deleteAttribute(name);
    }
  }
  return geo;
}

/**
 * Merges all static Mesh descendants of `root` (except subtrees in `opts.exclude`)
 * into one Mesh per unique (material, shadow flags, renderOrder).
 * Returns the created MergedMeshTemplate list so callers can cache and reuse them.
 */
export function mergeGroupByMaterial(
  root: THREE.Object3D,
  opts: MergeOptions = {},
): MergedMeshTemplate[] {
  root.updateMatrixWorld(true);
  _invRoot.copy(root.matrixWorld).invert();

  const buckets = new Map<string, Bucket>();
  const toRemove: THREE.Mesh[] = [];
  const sourceGeos = new Set<THREE.BufferGeometry>();

  const collect = (node: THREE.Object3D) => {
    if (node !== root && opts.exclude?.has(node)) return;
    // Iterate over a shallow copy because we don't mutate during collect
    for (const child of node.children) {
      if (opts.exclude?.has(child)) continue;
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        // Skip multi-material meshes or instanced/skinned meshes
        if (
          Array.isArray(mesh.material) ||
          (mesh as THREE.InstancedMesh).isInstancedMesh ||
          (mesh as THREE.SkinnedMesh).isSkinnedMesh
        ) {
          continue;
        }
        const mat = mesh.material as THREE.Material;
        _relMatrix.multiplyMatrices(_invRoot, mesh.matrixWorld);
        const geo = normalizeForMerge(mesh.geometry, _relMatrix);
        if (!geo) continue;

        const isOutline = Boolean(mesh.userData.isOutline || mat.side === THREE.BackSide);
        const castShadow = isOutline || opts.disableCastShadow ? false : mesh.castShadow;
        const receiveShadow = isOutline || opts.disableReceiveShadow ? false : mesh.receiveShadow;
        const renderOrder = mesh.renderOrder;
        const key = `${mat.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}|${renderOrder}|${isOutline ? 1 : 0}`;

        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow,
            receiveShadow,
            renderOrder,
            isOutline,
            geos: [],
            hasUv: false,
            hasColor: false,
          };
          buckets.set(key, bucket);
        }
        if (geo.getAttribute('uv')) bucket.hasUv = true;
        if (geo.getAttribute('color')) bucket.hasColor = true;
        bucket.geos.push(geo);

        toRemove.push(mesh);
        if (!opts.keepSourceGeometries && !mesh.geometry.userData?.shared) {
          sourceGeos.add(mesh.geometry);
        }
      }
      collect(child);
    }
  };

  collect(root);

  if (toRemove.length === 0) return [];

  // Remove merged source meshes
  for (const m of toRemove) {
    m.parent?.remove(m);
  }

  // Prune now-empty intermediate static groups (never touch root or excluded nodes)
  const pruneEmpty = (node: THREE.Object3D) => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      if (isExcluded(child, root, opts.exclude)) continue;
      if (child.type === 'Group' || child.type === 'Object3D') {
        pruneEmpty(child);
        if (child.children.length === 0 && Object.keys(child.userData).length === 0) {
          node.remove(child);
        }
      }
    }
  };
  pruneEmpty(root);

  for (const g of sourceGeos) {
    g.dispose();
  }

  const templates: MergedMeshTemplate[] = [];
  for (const bucket of buckets.values()) {
    // Harmonize optional attributes (uv / color) across all geometries in the bucket
    for (const g of bucket.geos) {
      const count = g.getAttribute('position').count;
      if (bucket.hasUv && !g.getAttribute('uv')) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      } else if (!bucket.hasUv && g.getAttribute('uv')) {
        g.deleteAttribute('uv');
      }
      if (bucket.hasColor && !g.getAttribute('color')) {
        const arr = new Float32Array(count * 3);
        arr.fill(1);
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      } else if (!bucket.hasColor && g.getAttribute('color')) {
        g.deleteAttribute('color');
      }
    }

    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;

    if (opts.markShared) {
      merged.userData.shared = true;
    }

    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    if (bucket.isOutline) mesh.userData.isOutline = true;
    root.add(mesh);

    templates.push({
      geometry: merged,
      material: bucket.material,
      castShadow: bucket.castShadow,
      receiveShadow: bucket.receiveShadow,
      renderOrder: bucket.renderOrder,
      isOutline: bucket.isOutline,
    });
  }

  return templates;
}

/** Instantiates a cached list of MergedMeshTemplates into `parent` with zero geometry allocation. */
export function instantiateTemplates(
  parent: THREE.Object3D,
  templates: readonly MergedMeshTemplate[],
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  for (const tpl of templates) {
    const mesh = new THREE.Mesh(tpl.geometry, tpl.material);
    mesh.castShadow = tpl.castShadow;
    mesh.receiveShadow = tpl.receiveShadow;
    mesh.renderOrder = tpl.renderOrder;
    if (tpl.isOutline) mesh.userData.isOutline = true;
    parent.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

// ---------------------------------------------------------------------------
// Cheap grounded blob shadow for mobile / low graphics tier (replaces real-time shadow map)
// ---------------------------------------------------------------------------
let blobGeo: THREE.PlaneGeometry | null = null;
let blobMat: THREE.MeshBasicMaterial | null = null;

function getBlobShadowAssets(): { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } {
  if (!blobGeo) {
    blobGeo = new THREE.PlaneGeometry(1, 1);
    blobGeo.rotateX(-Math.PI / 2);
    blobGeo.userData.shared = true;
  }
  if (!blobMat) {
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
        g.addColorStop(0, 'rgba(8,12,20,0.48)');
        g.addColorStop(0.55, 'rgba(8,12,20,0.24)');
        g.addColorStop(1, 'rgba(8,12,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      tex = new THREE.CanvasTexture(canvas);
      tex.userData.keep = true;
      tex.userData.shared = true;
    }
    blobMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: '#000000',
      transparent: true,
      opacity: tex ? 1 : 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  return { geo: blobGeo, mat: blobMat };
}

/** Creates a cheap grounded contact shadow disc (tagged with userData.isBlobShadow). */
export function createBlobShadow(diameter = 1.05): THREE.Mesh {
  const { geo, mat } = getBlobShadowAssets();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(diameter, 1, diameter);
  mesh.position.y = 0.025;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.isBlobShadow = true;
  mesh.visible = currentBlobShadows;
  return mesh;
}

let currentBlobShadows = false;
let currentShowOutlines = true;

export function setRenderFlags(opts: { blobShadows: boolean; showOutlines: boolean }): void {
  currentBlobShadows = opts.blobShadows;
  currentShowOutlines = opts.showOutlines;
}

export function setLowTierRendering(low: boolean): void {
  setRenderFlags({ blobShadows: low, showOutlines: !low });
}

/** Syncs blob-shadow and outline visibility on an object subtree for the active graphics settings. */
export function applyTierToObject(
  root: THREE.Object3D,
  opts: { blobShadows?: boolean; showOutlines?: boolean } = {},
): void {
  const blobShadows = opts.blobShadows ?? currentBlobShadows;
  const showOutlines = opts.showOutlines ?? currentShowOutlines;
  root.traverse((obj) => {
    if (obj.userData.isBlobShadow) {
      obj.visible = blobShadows;
    } else if (obj.userData.isOutline) {
      obj.visible = showOutlines;
    }
  });
}
