import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyTierToObject,
  createBlobShadow,
  instantiateTemplates,
  mergeGroupByMaterial,
  setLowTierRendering,
} from '../meshBatch';

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) n++;
  });
  return n;
}

describe('meshBatch optimization', () => {
  it('merges static meshes by material while preserving excluded dynamic subtrees', () => {
    const root = new THREE.Group();
    const matA = new THREE.MeshBasicMaterial({ color: '#ff0000' });
    const matB = new THREE.MeshBasicMaterial({ color: '#00ff00' });

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
      m.position.set(i * 2, 0, 0);
      root.add(m);
    }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 4), matB);
      m.position.set(0, i * 2, 0);
      root.add(m);
    }

    const dynamicGroup = new THREE.Group();
    dynamicGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), matA));
    root.add(dynamicGroup);

    const templates = mergeGroupByMaterial(root, {
      exclude: new Set([dynamicGroup]),
      markShared: true,
    });

    // 10 static meshes across 2 materials collapse into 2 merged meshes + 1 excluded dynamic mesh.
    expect(templates.length).toBe(2);
    expect(countMeshes(root)).toBe(3);
    expect(templates.every((t) => t.geometry.userData.shared === true)).toBe(true);
    expect(dynamicGroup.children.length).toBe(1);
  });

  it('instantiates cached templates sharing the same BufferGeometry and preserves outline tags', () => {
    const source = new THREE.Group();
    const bodyMat = new THREE.MeshToonMaterial({ color: '#1e88ff' });
    const outlineMat = new THREE.MeshBasicMaterial({ color: '#111111', side: THREE.BackSide });

    for (let i = 0; i < 5; i++) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), bodyMat);
      part.position.set(0, i * 0.5, 0);
      part.castShadow = true;
      const outline = new THREE.Mesh(part.geometry, outlineMat);
      outline.scale.setScalar(1.06);
      outline.userData.isOutline = true;
      part.add(outline);
      source.add(part);
    }

    const templates = mergeGroupByMaterial(source, { markShared: true });
    expect(templates.length).toBe(2);
    expect(templates.some((t) => t.isOutline && !t.castShadow)).toBe(true);
    expect(templates.some((t) => !t.isOutline && t.castShadow)).toBe(true);

    const cloneA = new THREE.Group();
    const cloneB = new THREE.Group();
    const meshesA = instantiateTemplates(cloneA, templates);
    const meshesB = instantiateTemplates(cloneB, templates);
    expect(meshesA.length).toBe(2);
    expect(meshesB.length).toBe(2);
    expect(meshesA[0].geometry).toBe(meshesB[0].geometry);
    expect(meshesA[0].geometry.userData.shared).toBe(true);
  });

  it('toggles blob shadows cleanly and keeps legacy outlines hidden across tiers', () => {
    const root = new THREE.Group();
    const blob = createBlobShadow(1.1);
    const outline = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    );
    outline.userData.isOutline = true;
    root.add(blob, outline);

    setLowTierRendering(true);
    applyTierToObject(root);
    expect(blob.visible).toBe(true);
    expect(outline.visible).toBe(false);

    setLowTierRendering(false);
    applyTierToObject(root);
    expect(blob.visible).toBe(false);
    expect(outline.visible).toBe(false);
  });
});
