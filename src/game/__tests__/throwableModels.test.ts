import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createFlashbang, createFragGrenade } from '../throwableModels.js';

function boundingHeight(obj: THREE.Object3D): number {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  return box.max.y - box.min.y;
}

describe('throwableModels (Frag Grenade & Flashbang)', () => {
  it('builds Frag Grenade within 0.13-0.18m height with pin, lever, and outlines', () => {
    const frag = createFragGrenade();
    expect(frag.group).toBeInstanceOf(THREE.Group);
    expect(frag.pin).toBeInstanceOf(THREE.Group);
    expect(frag.lever).toBeInstanceOf(THREE.Group);
    const h = boundingHeight(frag.group);
    expect(h).toBeGreaterThanOrEqual(0.13);
    expect(h).toBeLessThanOrEqual(0.18);

    let outlines = 0;
    frag.group.traverse((o) => {
      if (o.userData.isOutline) outlines++;
    });
    expect(outlines).toBeGreaterThan(5);
    frag.dispose();
  });

  it('builds Flashbang within 0.16-0.21m height with cyan glow ring, pin, and lever', () => {
    const flash = createFlashbang();
    expect(flash.group).toBeInstanceOf(THREE.Group);
    expect(flash.pin).toBeInstanceOf(THREE.Group);
    expect(flash.lever).toBeInstanceOf(THREE.Group);
    const h = boundingHeight(flash.group);
    expect(h).toBeGreaterThanOrEqual(0.16);
    expect(h).toBeLessThanOrEqual(0.21);

    let hasCyan = false;
    flash.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material && (m.material as THREE.MeshBasicMaterial).color) {
        const hex = (m.material as THREE.MeshBasicMaterial).color.getHexString();
        if (hex === '33f0ff') hasCyan = true;
      }
    });
    expect(hasCyan).toBe(true);
    flash.dispose();
  });
});
