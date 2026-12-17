import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeRampGeometry } from '../world/World';

function faceNormals(geo: THREE.BufferGeometry): THREE.Vector3[] {
  const pos = geo.getAttribute('position');
  const index = geo.getIndex();
  if (!index) throw new Error('expected indexed ramp geometry');
  const out: THREE.Vector3[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i));
    b.fromBufferAttribute(pos, index.getX(i + 1));
    c.fromBufferAttribute(pos, index.getX(i + 2));
    b.sub(a);
    c.sub(a);
    out.push(b.clone().cross(c).normalize());
  }
  return out;
}

describe('makeRampGeometry', () => {
  it('winds every face outward so front-side materials render from outside', () => {
    const geo = makeRampGeometry(4, 6, 2, true);
    const normals = faceNormals(geo);

    // Top face (first two triangles) points up and toward the low (+Z) edge.
    expect(normals[0].y).toBeGreaterThan(0);
    expect(normals[0].z).toBeGreaterThan(0);
    expect(normals[1].y).toBeGreaterThan(0);
    expect(normals[1].z).toBeGreaterThan(0);
    // Left / right sides point outward on X.
    expect(normals[2].x).toBeLessThan(0);
    expect(normals[3].x).toBeGreaterThan(0);
    // High cap points toward -Z.
    expect(normals[4].z).toBeLessThan(0);
    expect(normals[5].z).toBeLessThan(0);
    // No face should be culled from above / normal pointing downward.
    for (const n of normals) expect(n.y).toBeGreaterThan(-1e-5);
  });

  it('has UVs, omits the bottom face and supports an omitted flush high cap', () => {
    const full = makeRampGeometry(4, 6, 2, true);
    expect(full.getAttribute('uv')).toBeDefined();
    expect(full.getAttribute('uv').count).toBe(full.getAttribute('position').count);
    // 6 triangles: 2 top + 1 left + 1 right + 2 high cap (no bottom face).
    expect(full.getIndex()!.count).toBe(18);

    const open = makeRampGeometry(4, 6, 2, false);
    expect(open.getAttribute('uv').count).toBe(open.getAttribute('position').count);
    // 4 triangles: 2 top + 1 left + 1 right.
    expect(open.getIndex()!.count).toBe(12);
    const normals = faceNormals(open);
    for (const n of normals) expect(n.y).toBeGreaterThan(-1e-5);
  });
});
