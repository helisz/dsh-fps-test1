import * as THREE from 'three';
import { makeWaterNormalMap, metalMaterial, mulberry32, standardMaterial, toonMaterial } from '../artKit';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeGroupByMaterial } from '../meshBatch';
import { autoRoundedBox, castsShadowAtTier, getGeometryDetail } from '../geometryKit';
import { makeBumpMapFromTexture } from '../artKit';
import { makeBox } from '../physics';
import {
  CASTLE_MAX_Z,
  CASTLE_MIN_X,
  CASTLE_RAMPS,
  ITALIAN_CASTLE_HEIGHT,
  ITALIAN_HEALTH_PADS,
  ITALIAN_HALF_X,
  ITALIAN_HALF_Z,
  ITALIAN_PIAZZA,
  ITALIAN_SOLIDS,
  ITALIAN_TEAM_SPAWNS,
  type HealthPadDef,
  type TownSolidDef,
} from './italianTownData';
import { WALL_THICKNESS } from './mapData';
import type { SurfaceKind } from './World';

export interface RaySolid {
  box: THREE.Box3;
  kind: SurfaceKind;
}

export interface HealthPadVisual {
  def: HealthPadDef;
  floatingGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  cooldownUntil: number;
}

export interface ItalianTownBuildResult {
  healthPads: HealthPadVisual[];
  fountainWater: THREE.Mesh | null;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldDir = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 lowColor;
  varying vec3 vWorldDir;
  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;
    vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.55, h));
    col = mix(lowColor, col, smoothstep(-0.25, 0.02, h));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeStoneTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3f4a55';
  ctx.fillRect(0, 0, 256, 256);

  const rng = mulberry32(4109);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const shades = ['#46525e', '#3d4854', '#35404b', '#4d5a67'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  ctx.strokeStyle = 'rgba(12, 18, 25, 0.55)';
  ctx.lineWidth = 2;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(256, r * rh);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(19, 13);
  return tex;
}

function makeRoofTileTexture(baseHex: string, darkHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = darkHex;
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = 'rgba(8, 14, 20, 0.3)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

let unitBoxTier: string | null = null;
let unitBoxGeo: THREE.BufferGeometry | null = null;
function getUnitBox(): THREE.BufferGeometry {
  const tier = getGeometryDetail();
  if (!unitBoxGeo || unitBoxTier !== tier) {
    unitBoxTier = tier;
    unitBoxGeo = tier === 'low' ? new THREE.BoxGeometry(1, 1, 1) : autoRoundedBox(1, 1, 1, 2, 0.12);
  }
  return unitBoxGeo;
}
const UNIT_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

/** Collects static VisualOnly pieces and merges them per material to keep draw calls low. */
class GeometryBatch {
  private readonly buckets = new Map<
    THREE.Material,
    { cast: THREE.BufferGeometry[]; flat: THREE.BufferGeometry[] }
  >();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4, castShadow: boolean): void {
    const baked = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    baked.applyMatrix4(matrix);
    let bucket = this.buckets.get(material);
    if (!bucket) {
      bucket = { cast: [], flat: [] };
      this.buckets.set(material, bucket);
    }
    (castShadow ? bucket.cast : bucket.flat).push(baked);
  }

  addBox(
    material: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    castShadow = false,
  ): void {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    this.add(getUnitBox(), material, matrix, castsShadowAtTier(Math.min(sx, sy, sz), castShadow));
  }

  addCylinder(
    material: THREE.Material,
    diameter: number,
    height: number,
    x: number,
    y: number,
    z: number,
    castShadow = false,
  ): void {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion(),
      new THREE.Vector3(diameter, height, diameter),
    );
    this.add(UNIT_CYLINDER, material, matrix, castsShadowAtTier(Math.min(diameter, height), castShadow));
  }

  flush(scene: THREE.Scene): void {
    for (const [material, bucket] of this.buckets) {
      for (const castShadow of [true, false]) {
        const list = castShadow ? bucket.cast : bucket.flat;
        if (list.length === 0) continue;
        const merged = mergeGeometries(list, false);
        const pieces = merged ? [merged] : list;
        for (const geometry of pieces) {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = castShadow;
          mesh.receiveShadow = true;
          mesh.userData.collisionType = 'VisualOnly';
          scene.add(mesh);
        }
      }
    }
    this.buckets.clear();
  }
}

/** Roof slab with tiled UVs scaled to the real roof size. */
function makeRoofSlabGeometry(
  length: number,
  slopeLen: number,
  thickness: number,
  uScale: number,
  vScale: number,
): THREE.BufferGeometry {
  const geo = autoRoundedBox(length, thickness, slopeLen, 2, 0.2);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Closed triangular prism: a plaster gable wall with the ridge running along local X. */
function makeGablePrismGeometry(span: number, length: number, peakH: number): THREE.BufferGeometry {
  const hw = length / 2;
  const hs = span / 2;
  const a: [number, number, number] = [-hw, 0, hs];
  const b: [number, number, number] = [-hw, 0, -hs];
  const c: [number, number, number] = [-hw, peakH, 0];
  const d: [number, number, number] = [hw, 0, hs];
  const e: [number, number, number] = [hw, 0, -hs];
  const f: [number, number, number] = [hw, peakH, 0];
  const verts: number[] = [];
  const uvs: number[] = [];
  const tri = (p1: [number, number, number], p2: [number, number, number], p3: [number, number, number]) => {
    verts.push(...p1, ...p2, ...p3);
    for (const p of [p1, p2, p3]) uvs.push((p[0] + hw) / (2 * hw), p[1] / Math.max(peakH, 0.001));
  };
  tri(a, c, b);
  tri(d, e, f);
  tri(a, d, f);
  tri(a, f, c);
  tri(b, c, f);
  tri(b, f, e);
  tri(a, b, e);
  tri(a, e, d);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.computeVertexNormals();
  return geo;
}

export type CollisionLayer = 'VisualOnly' | 'BulletHitbox' | 'PlayerCollider' | 'OutOfBounds';

function tagLayer<T extends THREE.Object3D>(obj: T, layer: CollisionLayer): T {
  obj.userData.collisionType = layer;
  return obj;
}

/** Build an axis-aligned Box3 from center (cx, cz), base elevation baseY, and full dimensions (w, h, d). */
function centeredBox(cx: number, baseY: number, cz: number, w: number, h: number, d: number): THREE.Box3 {
  return makeBox(cx - w / 2, cx + w / 2, baseY, baseY + h, cz - d / 2, cz + d / 2);
}

export function buildItalianTown(
  scene: THREE.Scene,
  interiorBoxes: THREE.Box3[],
  raySolids: RaySolid[],
  boundaryBoxes: THREE.Box3[],
  track: <T extends THREE.Material>(mat: T) => T,
  makeRampGeo: (
    width: number,
    run: number,
    rise: number,
    capHigh?: boolean,
  ) => THREE.BufferGeometry,
): ItalianTownBuildResult {
  scene.background = new THREE.Color('#9fbfd9');
  scene.fog = new THREE.FogExp2(0xafc6d7, 0.007);

  // ---------------------------------------------------------------------------
  // 1. Warm Mediterranean afternoon lighting & sky
  // ---------------------------------------------------------------------------
  scene.add(new THREE.AmbientLight('#c4d5e4', 0.5));
  const hemi = new THREE.HemisphereLight('#b8d2e8', '#75685a', 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff0d2', 3.05);
  sun.position.set(34, 48, 26);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -40;
  cam.right = 40;
  cam.top = 38;
  cam.bottom = -38;
  cam.near = 1;
  cam.far = 120;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight('#5e88b0', 0.32);
  fill.position.set(-34, 22, -24);
  scene.add(fill);

  const rim = new THREE.DirectionalLight('#4f9fc8', 0.34);
  rim.position.set(-30, 18, -28);
  scene.add(rim);

  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#3c72aa') },
        horizonColor: { value: new THREE.Color('#b8d1e2') },
        lowColor: { value: new THREE.Color('#a9c1d2') },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    }),
  );
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 12), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---------------------------------------------------------------------------
  // 2. Shared cartoon low-poly materials
  // ---------------------------------------------------------------------------
  const stoneTex = makeStoneTileTexture();
  const stoneBump = makeBumpMapFromTexture(stoneTex, 1.55, 1, 'primary');
  const stoneBumpTiled = makeBumpMapFromTexture(stoneTex, 1.4, 1, 'secondary');
  stoneBumpTiled?.repeat.set(2, 2);
  const floorMat = track(standardMaterial('#aebac5', {
    map: stoneTex,
    bumpMap: stoneBump ?? undefined,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.18,
  }));
  const piazzaMat = track(standardMaterial('#8996a3', { roughness: 0.72, metalness: 0.2 }));
  const grassMat = track(standardMaterial('#485a52', { roughness: 0.9, metalness: 0.02 }));
  const waterMat = track(
    standardMaterial('#2f5d6b', {
      normalMap: makeWaterNormalMap(2),
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.07,
      envMapIntensity: 1.25,
    }),
  );
  const seaMat = track(
    standardMaterial('#1f3e4e', {
      normalMap: makeWaterNormalMap(36),
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.1,
      envMapIntensity: 1.2,
    }),
  );
  const foamMat = track(standardMaterial('#9fc0cc', { roughness: 0.6, metalness: 0.1 }));
  const castleStoneMat = track(standardMaterial('#5b6672', { bumpMap: stoneBumpTiled ?? undefined, bumpScale: 0.03, roughness: 0.86, metalness: 0.12 }));
  const castleDarkMat = track(standardMaterial('#414c57', { bumpMap: stoneBumpTiled ?? undefined, bumpScale: 0.03, roughness: 0.9, metalness: 0.12 }));
  const ruinStoneMat = track(standardMaterial('#505b66', { bumpMap: stoneBumpTiled ?? undefined, bumpScale: 0.032, roughness: 0.9, metalness: 0.1 }));
  const woodMat = track(standardMaterial('#46525e', { roughness: 0.86, metalness: 0.1 }));
  const woodDarkMat = track(standardMaterial('#2f3943', { roughness: 0.9, metalness: 0.08 }));
  const metalMat = track(
    metalMaterial('#47525e', {
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 1.1,
    }),
  );
  const windowMat = track(
    standardMaterial('#3a5066', {
      roughness: 0.08,
      metalness: 0.1,
      envMapIntensity: 1.3,
    }),
  );
  const doorMat = track(standardMaterial('#2c3640', { roughness: 0.7, metalness: 0.35 }));
  const crateMat = track(standardMaterial('#4b5866', { roughness: 0.85, metalness: 0.25 }));

  const wallMats = [
    track(standardMaterial('#c8cdd2', { roughness: 0.82, metalness: 0.12 })),
    track(standardMaterial('#8f99a3', { roughness: 0.85, metalness: 0.16 })),
    track(standardMaterial('#5c6874', { roughness: 0.86, metalness: 0.18 })),
  ];
  const roofMats = ([
    ['#3b4b5c', '#263441', 0.72],
    ['#2f3b48', '#1e2833', 0.76],
    ['#495b6c', '#30404f', 0.7],
  ] as Array<[string, string, number]>).map(([base, dark, rough]) => {
    const map = makeRoofTileTexture(base, dark);
    return track(
      standardMaterial(base, {
        map,
        bumpMap: makeBumpMapFromTexture(map, 1.6, 1, 'secondary') ?? undefined,
        bumpScale: 0.028,
        roughness: Number(rough),
        metalness: 0.3,
      }),
    );
  });
  const awningMats = [
    track(toonMaterial('#3b7ea1')),
    track(toonMaterial('#c86d28')),
    track(toonMaterial('#667785')),
  ];
  const stoneTrimMat = track(standardMaterial('#8d99a5', { roughness: 0.8, metalness: 0.15 }));
  const shutterMats = [
    track(toonMaterial('#2f4a52', { flatShading: false })),
    track(toonMaterial('#3b4b5c', { flatShading: false })),
    track(toonMaterial('#5a4a3c', { flatShading: false })),
  ];
  const belfryDarkMat = track(toonMaterial('#111922'));
  const goldMat = track(
    metalMaterial('#a88a55', { roughness: 0.34, metalness: 0.8, envMapIntensity: 1.1 }),
  );
  const details = new GeometryBatch();

  // ---------------------------------------------------------------------------
  // 3. Base town floor, sea, central piazza, north ruins grass, & castle terrace
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ITALIAN_HALF_X * 2 + 2, ITALIAN_HALF_Z * 2 + 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Mediterranean sea surrounding the SW/W/S exterior
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.6;
  scene.add(sea);

  // Sandy coastal beach & rocky hillside outside N/E boundaries
  const hillBase = new THREE.Mesh(new THREE.BoxGeometry(280, 1.2, 180), track(standardMaterial('#3d4a4f', { flatShading: false, roughness: 0.92 })));
  hillBase.position.set(34, -0.62, -115);
  scene.add(hillBase);
  const eastHillBase = new THREE.Mesh(new THREE.BoxGeometry(190, 1.2, 260), track(standardMaterial('#47505a', { flatShading: false, roughness: 0.92 })));
  eastHillBase.position.set(128, -0.62, 14);
  scene.add(eastHillBase);

  // Circular Central Piazza stone medallion
  const piazzaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(ITALIAN_PIAZZA.radius, ITALIAN_PIAZZA.radius + 0.12, 0.04, 24),
    piazzaMat,
  );
  piazzaDisc.position.set(ITALIAN_PIAZZA.x, 0.01, ITALIAN_PIAZZA.z);
  piazzaDisc.receiveShadow = true;
  scene.add(piazzaDisc);
  const piazzaRing = new THREE.Mesh(new THREE.RingGeometry(5.4, 5.88, 24), castleStoneMat);
  piazzaRing.rotation.x = -Math.PI / 2;
  piazzaRing.position.set(ITALIAN_PIAZZA.x, 0.035, ITALIAN_PIAZZA.z);
  scene.add(piazzaRing);

  // North Ruins grassy ground patch
  const ruinsGrass = new THREE.Mesh(new THREE.PlaneGeometry(25.2, 11.4), grassMat);
  ruinsGrass.rotation.x = -Math.PI / 2;
  ruinsGrass.position.set(1.8, 0.015, -18.0);
  ruinsGrass.receiveShadow = true;
  scene.add(ruinsGrass);

  // NE Castle Courtyard high-ground terrace (y = 1.6)
  const castleW = ITALIAN_HALF_X - CASTLE_MIN_X;
  const castleD = CASTLE_MAX_Z - -ITALIAN_HALF_Z;
  const castleCx = (CASTLE_MIN_X + ITALIAN_HALF_X) / 2;
  const castleCz = (-ITALIAN_HALF_Z + CASTLE_MAX_Z) / 2;
  const castleTerrace = new THREE.Mesh(
    autoRoundedBox(castleW, ITALIAN_CASTLE_HEIGHT, castleD, 2, 0.1),
    castleStoneMat,
  );
  castleTerrace.position.set(castleCx, ITALIAN_CASTLE_HEIGHT / 2, castleCz);
  castleTerrace.castShadow = true;
  castleTerrace.receiveShadow = true;
  scene.add(castleTerrace);

  const castleGrass = new THREE.Mesh(new THREE.PlaneGeometry(castleW - 1.2, castleD - 1.2), grassMat);
  castleGrass.rotation.x = -Math.PI / 2;
  castleGrass.position.set(castleCx, ITALIAN_CASTLE_HEIGHT + 0.015, castleCz);
  castleGrass.receiveShadow = true;
  scene.add(castleGrass);

  // 3 Stone Staircases / Ramps leading up to the NE Castle Courtyard
  const addCastleRamp = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    axis: 'x+' | 'z-',
  ) => {
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const width = axis === 'x+' ? spanZ : spanX;
    const run = axis === 'x+' ? spanX : spanZ;
    // Flush against the castle retaining wall: omit the high cap to avoid coplanar z-fighting.
    const geo = makeRampGeo(width, run, ITALIAN_CASTLE_HEIGHT, false);
    const mesh = new THREE.Mesh(geo, castleStoneMat);
    mesh.position.set(cx, ITALIAN_CASTLE_HEIGHT / 2, cz);
    if (axis === 'x+') {
      // makeRampGeo has low edge at +Z, high edge at -Z; rotateY(-PI/2) puts low at -X, high at +X.
      mesh.rotation.y = -Math.PI / 2;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Decorative sloped stone step strips sitting just above the ramp surface (no z-fighting).
    const slope = ITALIAN_CASTLE_HEIGHT / run;
    const slopeAngle = Math.atan(slope);
    const normalY = 1 / Math.sqrt(1 + slope * slope);
    const normalZ = slope * normalY;
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const zLocal = run / 2 - t * run;
      const offset = 0.035 / 2 + 0.004;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.035, 0.12), piazzaMat);
      strip.rotation.x = slopeAngle;
      strip.position.set(
        0,
        -slope * zLocal + normalY * offset,
        zLocal + normalZ * offset,
      );
      strip.receiveShadow = true;
      mesh.add(strip);
    }
    for (const side of [-1, 1]) {
      // Omit the high cap (flush with terrace) and inset 1cm from the ramp side so the
      // curb faces are never coplanar with the ramp's side faces.
      const curbGeo = makeRampGeo(0.24, run, ITALIAN_CASTLE_HEIGHT + 0.35, false);
      const curb = new THREE.Mesh(curbGeo, castleDarkMat);
      if (axis === 'x+') {
        curb.position.set(cx, (ITALIAN_CASTLE_HEIGHT + 0.35) / 2, cz + side * (width / 2 - 0.13));
        curb.rotation.y = -Math.PI / 2;
      } else {
        curb.position.set(cx + side * (width / 2 - 0.13), (ITALIAN_CASTLE_HEIGHT + 0.35) / 2, cz);
      }
      curb.castShadow = true;
      scene.add(curb);
    }
  };

  addCastleRamp(CASTLE_RAMPS.main.minX, CASTLE_RAMPS.main.maxX, CASTLE_RAMPS.main.minZ, CASTLE_RAMPS.main.maxZ, 'x+');
  addCastleRamp(CASTLE_RAMPS.north.minX, CASTLE_RAMPS.north.maxX, CASTLE_RAMPS.north.minZ, CASTLE_RAMPS.north.maxZ, 'x+');
  addCastleRamp(CASTLE_RAMPS.east.minX, CASTLE_RAMPS.east.maxX, CASTLE_RAMPS.east.minZ, CASTLE_RAMPS.east.maxZ, 'z-');

  // Subtle bright stone walkway strips highlighting the main walkable lanes
  const walkwayMat = track(standardMaterial('#7b8792', { roughness: 0.76, metalness: 0.2 }));
  const addWalkway = (x: number, z: number, w: number, d: number) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), walkwayMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.012, z);
    strip.receiveShadow = true;
    scene.add(strip);
  };
  addWalkway(-26.64, 2.4, 4.32, 26.4); // Port Passage
  addWalkway(-19.2, 18.24, 19.2, 5.04); // SW Harbor Quay
  addWalkway(-1.2, 20.64, 28.8, 3.6); // South Waterfront
  addWalkway(21.6, 5.4, 5.28, 18.0); // East Alley

  // ---------------------------------------------------------------------------
  // 4. Hollow Stone Archways
  // ---------------------------------------------------------------------------
  // Hollow Stone Archways (clearance >= 2.8m height, >= 3.2m width — NEVER blocked by an oversized AABB)
  const addHollowArch = (
    cx: number,
    baseY: number,
    cz: number,
    clearWidth: number,
    clearHeight: number,
    pillarW: number,
    depth: number,
    lintelH: number,
    axis: 'x' | 'z',
  ) => {
    const offset = clearWidth / 2 + pillarW / 2;
    for (const s of [-1, 1]) {
      const px = axis === 'x' ? cx + s * offset : cx;
      const pz = axis === 'x' ? cz : cz + s * offset;
      const pw = axis === 'x' ? pillarW : depth;
      const pd = axis === 'x' ? depth : pillarW;
      const pillar = tagLayer(new THREE.Mesh(autoRoundedBox(pw, clearHeight, pd, 2, 0.1), castleStoneMat), 'BulletHitbox');
      pillar.position.set(px, baseY + clearHeight / 2, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      details.addBox(stoneTrimMat, pw + 0.16, 0.24, pd + 0.16, px, baseY + 0.12, pz);
      details.addBox(stoneTrimMat, pw + 0.12, 0.18, pd + 0.12, px, baseY + clearHeight - 0.09, pz);
      const pBox = centeredBox(px, baseY, pz, pw, clearHeight, pd);
      interiorBoxes.push(pBox);
      raySolids.push({ box: pBox, kind: 'wall' });
    }
    // Overhead lintel: BulletHitbox only above head clearance (>= 2.8m), NEVER in interiorBoxes!
    const totalSpan = clearWidth + pillarW * 2;
    const lw = axis === 'x' ? totalSpan : depth;
    const ld = axis === 'x' ? depth : totalSpan;
    const lintel = tagLayer(new THREE.Mesh(autoRoundedBox(lw, lintelH, ld, 2, 0.1), castleDarkMat), 'BulletHitbox');
    lintel.position.set(cx, baseY + clearHeight + lintelH / 2, cz);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    scene.add(lintel);
    details.addBox(
      stoneTrimMat,
      axis === 'x' ? 0.44 : depth + 0.1,
      lintelH + 0.12,
      axis === 'x' ? depth + 0.1 : 0.44,
      cx,
      baseY + clearHeight + lintelH / 2,
      cz,
    );
    raySolids.push({ box: centeredBox(cx, baseY + clearHeight, cz, lw, lintelH, ld), kind: 'wall' });
  };
  // Castle main gatehouse lintel spanning over the main staircase (width 4.08m, clearance 3.0m above terrace)
  addHollowArch(15.6, ITALIAN_CASTLE_HEIGHT, -11.88, 4.08, 3.0, 0.9, 1.8, 1.1, 'z');
  // North Ruins ancient stone arch spanning the north flank passage (width 4.08m, clearance 2.9m)
  addHollowArch(-16.8, 0, -13.68, 4.08, 2.9, 0.84, 1.08, 0.95, 'x');

  // ---------------------------------------------------------------------------
  // 5. Solids (1:1 visual/collider alignment across BulletHitbox & PlayerCollider)
  // ---------------------------------------------------------------------------
  let fountainWater: THREE.Mesh | null = null;

  const addSolid = (def: TownSolidDef) => {
    const baseY = def.baseY ?? 0;

    if (def.kind === 'barrel') {
      // Tight per-barrel 1:1 colliders (NO oversized group AABB in either layer!)
      const offsets = [
        [-def.w * 0.24, -def.d * 0.2],
        [def.w * 0.24, def.d * 0.18],
        [0, -def.d * 0.14],
      ];
      for (const [ox, oz] of offsets) {
        const r = 0.34;
        const bx = def.x + ox;
        const bz = def.z + oz;
        const barrel = tagLayer(
          new THREE.Mesh(new THREE.CylinderGeometry(r, r, def.h, 10), woodMat),
          'BulletHitbox',
        );
        barrel.position.set(bx, baseY + def.h / 2, bz);
        barrel.castShadow = true;
        barrel.receiveShadow = true;
        scene.add(barrel);
        const bBox = centeredBox(bx, baseY, bz, r * 1.9, def.h, r * 1.9);
        interiorBoxes.push(bBox);
        raySolids.push({ box: bBox, kind: 'crate' });
        for (const bandY of [0.22, def.h - 0.22]) {
          const band = tagLayer(
            new THREE.Mesh(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.07, 10), metalMat),
            'VisualOnly',
          );
          band.position.set(bx, baseY + bandY, bz);
          scene.add(band);
        }
      }
      return;
    }

    const box = centeredBox(def.x, baseY, def.z, def.w, def.h, def.d);
    interiorBoxes.push(box);

    if (def.kind === 'house') {
      raySolids.push({ box, kind: 'wall' });
      const v = (def.variant ?? 0) % wallMats.length;
      const body = tagLayer(new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.08), wallMats[v]), 'BulletHitbox');
      body.position.set(def.x, baseY + def.h / 2, def.z);
      body.castShadow = true;
      body.receiveShadow = true;
      scene.add(body);

      // Flush stone plinth trim (< 0.05m deviation from collider)
      const plinth = tagLayer(
        new THREE.Mesh(autoRoundedBox(def.w + 0.04, 0.55, def.d + 0.04, 2, 0.12), castleStoneMat),
        'VisualOnly',
      );
      plinth.position.set(def.x, baseY + 0.275, def.z);
      plinth.receiveShadow = true;
      scene.add(plinth);

      // Cornice band and stone corner quoins.
      details.addBox(stoneTrimMat, def.w + 0.12, 0.16, def.d + 0.12, def.x, baseY + def.h - 0.08, def.z);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          details.addBox(
            stoneTrimMat,
            0.16,
            def.h - 0.2,
            0.16,
            def.x + sx * (def.w / 2),
            baseY + (def.h - 0.2) / 2,
            def.z + sz * (def.d / 2),
          );
        }
      }

      // Thick tiled roof slabs with real UVs, plaster gables, ridge cap, eaves, and a chimney.
      const alongX = def.w >= def.d;
      const ridgeLength = alongX ? def.w : def.d;
      const span = alongX ? def.d : def.w;
      const peakH = Math.min(2.2, span * 0.42);
      const pitch = Math.atan2(peakH, span / 2);
      const eave = 0.42;
      const gableOverhang = 0.3;
      const outHalf = span / 2 + eave;
      const ridgeY = outHalf * Math.tan(pitch);
      const slopeLen = outHalf / Math.cos(pitch);
      const roofLen = ridgeLength + gableOverhang * 2;
      const houseToWorld = new THREE.Matrix4()
        .makeTranslation(def.x, baseY + def.h, def.z)
        .multiply(new THREE.Matrix4().makeRotationY(alongX ? 0 : Math.PI / 2));
      const addRoofGeometry = (
        geometry: THREE.BufferGeometry,
        material: THREE.Material,
        local: THREE.Matrix4,
        castShadow = true,
      ) => {
        details.add(geometry, material, new THREE.Matrix4().multiplyMatrices(houseToWorld, local), castShadow);
      };
      const addRoofBox = (
        material: THREE.Material,
        sx: number,
        sy: number,
        sz: number,
        x: number,
        y: number,
        z: number,
        rx = 0,
        castShadow = false,
      ) => {
        const local = new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)),
          new THREE.Vector3(sx, sy, sz),
        );
        addRoofGeometry(getUnitBox(), material, local, castShadow);
      };

      const slopeGeometry = makeRoofSlabGeometry(roofLen, slopeLen, 0.16, roofLen / 2.8, slopeLen / 2.4);
      for (const side of [1, -1]) {
        const local = new THREE.Matrix4().compose(
          new THREE.Vector3(0, ridgeY / 2, (side * outHalf) / 2),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(side * pitch, 0, 0)),
          new THREE.Vector3(1, 1, 1),
        );
        addRoofGeometry(slopeGeometry, roofMats[v], local, true);
      }

      addRoofGeometry(makeGablePrismGeometry(span, ridgeLength, ridgeY), wallMats[v], new THREE.Matrix4(), true);

      const ridgeLocal = new THREE.Matrix4().compose(
        new THREE.Vector3(0, ridgeY + 0.05, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
        new THREE.Vector3(0.26, roofLen + 0.12, 0.26),
      );
      addRoofGeometry(UNIT_CYLINDER, roofMats[v], ridgeLocal, false);

      for (const side of [1, -1]) {
        addRoofBox(woodDarkMat, roofLen, 0.15, 0.12, 0, 0.02, side * (outHalf + 0.02), 0, false);
      }

      if (!def.bellTower) {
        const chimneyX = (v === 1 ? -1 : 1) * ridgeLength * 0.23;
        const chimneyZ = -span * 0.16;
        const surfaceY = ridgeY * (1 - Math.abs(chimneyZ) / outHalf);
        const chimneyBottom = surfaceY - 0.3;
        const chimneyTop = ridgeY + 0.95;
        const chimneyH = chimneyTop - chimneyBottom;
        addRoofBox(
          wallMats[(v + 1) % wallMats.length],
          0.62,
          chimneyH,
          0.52,
          chimneyX,
          (chimneyBottom + chimneyTop) / 2,
          chimneyZ,
          0,
          true,
        );
        addRoofBox(castleDarkMat, 0.8, 0.14, 0.68, chimneyX, chimneyTop + 0.07, chimneyZ, 0, true);
        for (const offset of [-0.15, 0.15]) {
          const potLocal = new THREE.Matrix4().compose(
            new THREE.Vector3(chimneyX + offset, chimneyTop + 0.34, chimneyZ),
            new THREE.Quaternion(),
            new THREE.Vector3(0.24, 0.4, 0.24),
          );
          addRoofGeometry(UNIT_CYLINDER, roofMats[v], potLocal, true);
        }
      }

      // Windows with stone frames, sills, and shutters on all four facades.
      const winY = baseY + def.h * 0.62;
      const addWindow = (face: 'n' | 's' | 'e' | 'w', along: number, y: number, shutter: THREE.Material) => {
        if (face === 'n' || face === 's') {
          const sign = face === 's' ? 1 : -1;
          const z = def.z + sign * (def.d / 2 + 0.02);
          details.addBox(windowMat, 0.68, 0.92, 0.08, along, y, z);
          details.addBox(stoneTrimMat, 0.92, 0.09, 0.14, along, y + 0.505, z + sign * 0.02);
          details.addBox(stoneTrimMat, 0.98, 0.08, 0.2, along, y - 0.5, z + sign * 0.04);
          details.addBox(stoneTrimMat, 0.07, 1.02, 0.12, along - 0.375, y, z + sign * 0.02);
          details.addBox(stoneTrimMat, 0.07, 1.02, 0.12, along + 0.375, y, z + sign * 0.02);
          details.addBox(shutter, 0.34, 0.94, 0.05, along - 0.55, y, z + sign * 0.04);
          details.addBox(shutter, 0.34, 0.94, 0.05, along + 0.55, y, z + sign * 0.04);
        } else {
          const sign = face === 'e' ? 1 : -1;
          const x = def.x + sign * (def.w / 2 + 0.02);
          details.addBox(windowMat, 0.08, 0.92, 0.68, x, y, along);
          details.addBox(stoneTrimMat, 0.14, 0.09, 0.92, x + sign * 0.02, y + 0.505, along);
          details.addBox(stoneTrimMat, 0.2, 0.08, 0.98, x + sign * 0.04, y - 0.5, along);
          details.addBox(stoneTrimMat, 0.12, 1.02, 0.07, x + sign * 0.02, y, along - 0.375);
          details.addBox(stoneTrimMat, 0.12, 1.02, 0.07, x + sign * 0.02, y, along + 0.375);
          details.addBox(shutter, 0.05, 0.94, 0.34, x + sign * 0.04, y, along - 0.55);
          details.addBox(shutter, 0.05, 0.94, 0.34, x + sign * 0.04, y, along + 0.55);
        }
      };

      const winCountX = Math.max(1, Math.floor(def.w / 2.8));
      for (let i = 0; i < winCountX; i++) {
        const wx = def.x - def.w / 2 + ((i + 0.5) * def.w) / winCountX;
        addWindow('n', wx, winY, shutterMats[(v + i) % shutterMats.length]);
        addWindow('s', wx, winY, shutterMats[(v + i + 1) % shutterMats.length]);
      }
      const winCountZ = Math.max(1, Math.floor(def.d / 2.8));
      for (let i = 0; i < winCountZ; i++) {
        const wz = def.z - def.d / 2 + ((i + 0.5) * def.d) / winCountZ;
        addWindow('w', wz, winY, shutterMats[(v + i + 2) % shutterMats.length]);
        addWindow('e', wz, winY, shutterMats[(v + i + 1) % shutterMats.length]);
      }

      // Stone door frame and stoop on the awning facade.
      if (def.awning === 'n' || def.awning === 's') {
        const sign = def.awning === 's' ? 1 : -1;
        const dz = def.z + sign * (def.d / 2 + 0.04);
        details.addBox(stoneTrimMat, 1.54, 0.14, 0.22, def.x, baseY + 2.29, dz);
        details.addBox(stoneTrimMat, 0.16, 2.2, 0.18, def.x - 0.67, baseY + 1.14, dz);
        details.addBox(stoneTrimMat, 0.16, 2.2, 0.18, def.x + 0.67, baseY + 1.14, dz);
        details.addBox(stoneTrimMat, 1.74, 0.12, 0.55, def.x, baseY + 0.06, def.z + sign * (def.d / 2 + 0.25));
      } else if (def.awning === 'e' || def.awning === 'w') {
        const sign = def.awning === 'e' ? 1 : -1;
        const dx = def.x + sign * (def.w / 2 + 0.04);
        details.addBox(stoneTrimMat, 0.22, 0.14, 1.54, dx, baseY + 2.29, def.z);
        details.addBox(stoneTrimMat, 0.18, 2.2, 0.16, dx, baseY + 1.14, def.z - 0.67);
        details.addBox(stoneTrimMat, 0.18, 2.2, 0.16, dx, baseY + 1.14, def.z + 0.67);
        details.addBox(stoneTrimMat, 0.55, 0.12, 1.74, def.x + sign * (def.w / 2 + 0.25), baseY + 0.06, def.z);
      }

      // A shallow stone balcony with iron rails on two thirds of the houses.
      if (def.h >= 5.4 && v !== 1) {
        let side: 'n' | 's' | 'e' | 'w' = v === 2 ? 'e' : 's';
        if (def.awning === side) side = side === 's' ? 'n' : 'w';
        const balconyY = baseY + def.h * 0.43;
        if (side === 's' || side === 'n') {
          const sign = side === 's' ? 1 : -1;
          const edge = def.z + sign * (def.d / 2);
          details.addBox(stoneTrimMat, 2.0, 0.12, 0.72, def.x, balconyY, edge + sign * 0.36, 0, 0, 0, true);
          details.addBox(metalMat, 2.0, 0.07, 0.07, def.x, balconyY + 0.93, edge + sign * 0.69);
          for (let i = -2; i <= 2; i++) {
            details.addBox(metalMat, 0.055, 0.86, 0.055, def.x + i * 0.46, balconyY + 0.5, edge + sign * 0.69);
          }
          for (const bracketX of [-0.72, 0.72]) {
            details.addBox(stoneTrimMat, 0.14, 0.34, 0.5, def.x + bracketX, balconyY - 0.22, edge + sign * 0.16);
          }
        } else {
          const sign = side === 'e' ? 1 : -1;
          const edge = def.x + sign * (def.w / 2);
          details.addBox(stoneTrimMat, 0.72, 0.12, 2.0, edge + sign * 0.36, balconyY, def.z, 0, 0, 0, true);
          details.addBox(metalMat, 0.07, 0.07, 2.0, edge + sign * 0.69, balconyY + 0.93, def.z);
          for (let i = -2; i <= 2; i++) {
            details.addBox(metalMat, 0.055, 0.86, 0.055, edge + sign * 0.69, balconyY + 0.5, def.z + i * 0.46);
          }
          for (const bracketZ of [-0.72, 0.72]) {
            details.addBox(stoneTrimMat, 0.5, 0.34, 0.14, edge + sign * 0.16, balconyY - 0.22, def.z + bracketZ);
          }
        }
      }

      // Colorful cloth shop awning + doorway (strictly VisualOnly — bullets pass through cloth awnings!)
      if (def.awning) {
        const awMat = awningMats[v];
        const awY = baseY + 2.55;
        const awDepth = 1.05;
        const awLen = (def.awning === 'n' || def.awning === 's' ? def.w : def.d) * 0.62;
        const aw = tagLayer(
          new THREE.Mesh(
            new THREE.BoxGeometry(
              def.awning === 'n' || def.awning === 's' ? awLen : awDepth,
              0.14,
              def.awning === 'n' || def.awning === 's' ? awDepth : awLen,
            ),
            awMat,
          ),
          'VisualOnly',
        );
        const door = tagLayer(
          new THREE.Mesh(
            autoRoundedBox(
              def.awning === 'n' || def.awning === 's' ? 1.15 : 0.08,
              2.15,
              def.awning === 'n' || def.awning === 's' ? 0.08 : 1.15,
              2,
              0.16,
            ),
            doorMat,
          ),
          'VisualOnly',
        );
        if (def.awning === 's') {
          aw.position.set(def.x, awY, def.z + def.d / 2 + awDepth / 2);
          aw.rotation.x = 0.26;
          door.position.set(def.x, baseY + 1.08, def.z + def.d / 2 + 0.02);
        } else if (def.awning === 'n') {
          aw.position.set(def.x, awY, def.z - def.d / 2 - awDepth / 2);
          aw.rotation.x = -0.26;
          door.position.set(def.x, baseY + 1.08, def.z - def.d / 2 - 0.02);
        } else if (def.awning === 'e') {
          aw.position.set(def.x + def.w / 2 + awDepth / 2, awY, def.z);
          aw.rotation.z = -0.26;
          door.position.set(def.x + def.w / 2 + 0.02, baseY + 1.08, def.z);
        } else {
          aw.position.set(def.x - def.w / 2 - awDepth / 2, awY, def.z);
          aw.rotation.z = 0.26;
          door.position.set(def.x - def.w / 2 - 0.02, baseY + 1.08, def.z);
        }
        aw.castShadow = true;
        scene.add(aw, door);
        const alongX = def.awning === 'n' || def.awning === 's';
        if (alongX) {
          const nz = door.position.z > def.z ? 1 : -1;
          for (const s of [-1, 1]) {
            details.addBox(stoneTrimMat, 0.16, 2.46, 0.2, door.position.x + s * 0.67, baseY + 1.2, door.position.z + nz * 0.03);
          }
          details.addBox(stoneTrimMat, 1.52, 0.2, 0.2, door.position.x, baseY + 2.42, door.position.z + nz * 0.03);
          details.addBox(stoneTrimMat, 1.56, 0.14, 0.42, door.position.x, baseY + 0.07, door.position.z + nz * 0.1);
        } else {
          const nx = door.position.x > def.x ? 1 : -1;
          for (const s of [-1, 1]) {
            details.addBox(stoneTrimMat, 0.2, 2.46, 0.16, door.position.x + nx * 0.03, baseY + 1.2, door.position.z + s * 0.67);
          }
          details.addBox(stoneTrimMat, 0.2, 0.2, 1.52, door.position.x + nx * 0.03, baseY + 2.42, door.position.z);
          details.addBox(stoneTrimMat, 0.42, 0.14, 1.56, door.position.x + nx * 0.1, baseY + 0.07, door.position.z);
        }
      }

      // Church bell tower on the NE castle landmark
      if (def.bellTower) {
        const towerH = 6.2;
        const towerX = def.x - def.w * 0.28;
        const towerZ = def.z + def.d * 0.15;
        const towerBottom = baseY + def.h - 0.5;
        const towerTop = towerBottom + towerH;
        const tower = tagLayer(new THREE.Mesh(autoRoundedBox(2.6, towerH, 2.6, 2, 0.1), wallMats[0]), 'VisualOnly');
        tower.position.set(towerX, towerBottom + towerH / 2, towerZ);
        tower.castShadow = true;
        scene.add(tower);
        details.addBox(castleStoneMat, 2.86, 0.18, 2.86, towerX, towerTop - 0.3, towerZ, 0, 0, 0, true);
        details.addBox(castleStoneMat, 2.8, 0.14, 2.8, towerX, towerTop - 2.25, towerZ);
        for (const s of [-1, 1]) {
          for (const lane of [-0.52, 0.52]) {
            details.addBox(belfryDarkMat, 0.5, 1.35, 0.07, towerX + lane, towerTop - 1.25, towerZ + s * 1.31);
            details.addBox(belfryDarkMat, 0.07, 1.35, 0.5, towerX + s * 1.31, towerTop - 1.25, towerZ + lane);
          }
        }
        details.addBox(castleStoneMat, 3.35, 0.2, 3.35, towerX, towerTop + 0.02, towerZ, 0, 0, 0, true);
        const spire = new THREE.ConeGeometry(2.08, 2.45, 4);
        const spireMatrix = new THREE.Matrix4().compose(
          new THREE.Vector3(towerX, towerTop + 1.34, towerZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)),
          new THREE.Vector3(1, 1, 1),
        );
        details.add(spire, roofMats[0], spireMatrix, true);
        const finialY = towerTop + 2.58;
        details.addBox(goldMat, 0.08, 0.62, 0.08, towerX, finialY + 0.31, towerZ, 0, 0, 0, true);
        details.addBox(goldMat, 0.32, 0.08, 0.08, towerX, finialY + 0.36, towerZ, 0, 0, 0, true);
        details.addBox(goldMat, 0.08, 0.08, 0.32, towerX, finialY + 0.36, towerZ, 0, 0, 0, true);
      }
      return;
    }

    if (def.kind === 'castle') {
      raySolids.push({ box, kind: 'wall' });
      const wall = tagLayer(new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.09), castleStoneMat), 'BulletHitbox');
      wall.position.set(def.x, baseY + def.h / 2, def.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);
      const topY = baseY + def.h;
      details.addBox(castleDarkMat, def.w + 0.1, 0.18, def.d + 0.1, def.x, topY - 0.2, def.z);
      const countX = Math.max(2, Math.round(def.w / 1.5));
      const countZ = Math.max(2, Math.round(def.d / 1.5));
      for (const sz of [-1, 1]) {
        for (let i = 0; i < countX; i++) {
          const mx = def.x - def.w / 2 + ((i + 0.5) * def.w) / countX;
          details.addBox(castleStoneMat, 0.72, 0.58, 0.46, mx, topY + 0.29, def.z + sz * (def.d / 2 - 0.23), 0, 0, 0, true);
        }
      }
      for (const sx of [-1, 1]) {
        for (let i = 0; i < countZ; i++) {
          const mz = def.z - def.d / 2 + ((i + 0.5) * def.d) / countZ;
          details.addBox(castleStoneMat, 0.46, 0.58, 0.72, def.x + sx * (def.w / 2 - 0.23), topY + 0.29, mz, 0, 0, 0, true);
        }
      }
      const slitCountX = Math.max(1, Math.floor(def.w / 3));
      for (let i = 0; i < slitCountX; i++) {
        const mx = def.x - def.w / 2 + ((i + 0.5) * def.w) / slitCountX;
        for (const sz of [-1, 1]) {
          details.addBox(belfryDarkMat, 0.22, Math.min(1.15, def.h * 0.28), 0.06, mx, topY - def.h * 0.35, def.z + sz * (def.d / 2 + 0.01));
        }
      }
      const slitCountZ = Math.max(1, Math.floor(def.d / 3));
      for (let i = 0; i < slitCountZ; i++) {
        const mz = def.z - def.d / 2 + ((i + 0.5) * def.d) / slitCountZ;
        for (const sx of [-1, 1]) {
          details.addBox(belfryDarkMat, 0.06, Math.min(1.15, def.h * 0.28), 0.22, def.x + sx * (def.w / 2 + 0.01), topY - def.h * 0.35, mz);
        }
      }
      return;
    }

    if (def.kind === 'ruin') {
      raySolids.push({ box, kind: 'wall' });
      const wall = tagLayer(new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.1), ruinStoneMat), 'BulletHitbox');
      wall.position.set(def.x, baseY + def.h / 2, def.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);
      const moss = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.7, 0.14, def.d + 0.04), grassMat), 'VisualOnly');
      moss.position.set(def.x - def.w * 0.08, baseY + def.h + 0.07, def.z);
      scene.add(moss);
      details.addBox(ruinStoneMat, 0.85, 0.38, 0.65, def.x + def.w * 0.22, baseY + def.h + 0.19, def.z + def.d * 0.16, 0.08, 0.3, 0.08, true);
      details.addBox(ruinStoneMat, 0.55, 0.26, 0.48, def.x - def.w * 0.24, baseY + def.h + 0.13, def.z - def.d * 0.18, -0.06, 0.5, 0.03, true);
      return;
    }

    if (def.kind === 'fountain') {
      // 1:1 basin half-cover (h = 0.92m) + narrow center stone pillar; water & jet are VisualOnly.
      raySolids.push({ box, kind: 'wall' });
      raySolids.push({ box: centeredBox(def.x, def.h, def.z, 0.7, 1.05, 0.7), kind: 'wall' });

      const basin = tagLayer(
        new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.56, def.h, 8), castleStoneMat),
        'BulletHitbox',
      );
      basin.position.set(def.x, def.h / 2, def.z);
      basin.castShadow = true;
      basin.receiveShadow = true;
      scene.add(basin);

      const water = tagLayer(new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.1, 8), waterMat), 'VisualOnly');
      water.position.set(def.x, def.h - 0.08, def.z);
      scene.add(water);
      fountainWater = water;

      const pillar = tagLayer(
        new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.05, 8), castleStoneMat),
        'BulletHitbox',
      );
      pillar.position.set(def.x, def.h + 0.525, def.z);
      pillar.castShadow = true;
      scene.add(pillar);

      const topBowl = tagLayer(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.32, 0.3, 8), piazzaMat), 'VisualOnly');
      topBowl.position.set(def.x, def.h + 1.08, def.z);
      topBowl.castShadow = true;
      scene.add(topBowl);

      const jet = tagLayer(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 6), foamMat), 'VisualOnly');
      jet.position.set(def.x, def.h + 1.44, def.z);
      scene.add(jet);
      return;
    }

    if (def.kind === 'barricade') {
      // Solid road-end barrier (>= 2.5m tall): stone rubble base + stacked crates + timber/iron gate
      raySolids.push({ box, kind: 'wall' });
      const rubbleH = def.h * 0.48;
      const block = tagLayer(new THREE.Mesh(autoRoundedBox(def.w, rubbleH, def.d, 2, 0.12), castleDarkMat), 'BulletHitbox');
      block.position.set(def.x, baseY + rubbleH / 2, def.z);
      block.castShadow = true;
      block.receiveShadow = true;
      scene.add(block);
      const midH = def.h * 0.32;
      const topCrates = tagLayer(new THREE.Mesh(autoRoundedBox(def.w * 0.98, midH, def.d * 0.98, 2, 0.1), crateMat), 'BulletHitbox');
      topCrates.position.set(def.x, baseY + rubbleH + midH / 2, def.z);
      topCrates.castShadow = true;
      topCrates.receiveShadow = true;
      scene.add(topCrates);
      const topH = def.h - rubbleH - midH;
      const gateBeam = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, topH, def.d), metalMat), 'BulletHitbox');
      gateBeam.position.set(def.x, baseY + rubbleH + midH + topH / 2, def.z);
      gateBeam.castShadow = true;
      scene.add(gateBeam);
      return;
    }

    // Default: wooden supply crate (strict half-cover 0.95m ~ 1.0m, 1:1 visual/collider)
    raySolids.push({ box, kind: 'crate' });
    const crate = tagLayer(new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.12), crateMat), 'BulletHitbox');
    crate.position.set(def.x, baseY + def.h / 2, def.z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    scene.add(crate);
  };

  for (const solid of ITALIAN_SOLIDS) {
    addSolid(solid);
  }

  // ---------------------------------------------------------------------------
  // 6. Natural physical perimeter walls (ZERO invisible walls; OutOfBounds layer)
  //    Inland (N/E): >= 3.5m fortress walls (5.2m). Coastal (W/S): 1.65m breakwater seawall.
  // ---------------------------------------------------------------------------
  const t = WALL_THICKNESS;
  const fullW = ITALIAN_HALF_X * 2 + t * 2;
  const fullD = ITALIAN_HALF_Z * 2 + t * 2;

  const addPerimeterBarrier = (x: number, z: number, w: number, d: number, h: number, mat: THREE.Material) => {
    const m = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), 'OutOfBounds');
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    const bBox = centeredBox(x, 0, z, w, h, d);
    boundaryBoxes.push(bBox);
    raySolids.push({ box: bBox, kind: 'wall' });
  };

  // North & East tall fortress walls (5.2m >= 3.5m)
  addPerimeterBarrier(0, -ITALIAN_HALF_Z - t / 2, fullW, t, 5.2, castleStoneMat);
  addPerimeterBarrier(ITALIAN_HALF_X + t / 2, 0, t, fullD, 5.2, castleStoneMat);
  // West & South continuous stone harbor breakwater seawalls (1.65m, exact visible height)
  addPerimeterBarrier(-ITALIAN_HALF_X - t / 2, 0, t, fullD, 1.65, castleStoneMat);
  addPerimeterBarrier(0, ITALIAN_HALF_Z + t / 2, fullW, t, 1.65, castleStoneMat);

  // Harbor stone bollards & wooden dock posts along West & South seawalls (VisualOnly accents)
  for (let z = -19.2; z <= 21.6; z += 6.6) {
    details.addBox(castleDarkMat, 0.65, 2.05, 0.65, -ITALIAN_HALF_X - t * 0.25, 1.025, z, 0, 0, 0, true);
  }
  for (let x = -31.2; x <= 31.2; x += 7.8) {
    details.addBox(castleDarkMat, 0.65, 2.05, 0.65, x, 1.025, ITALIAN_HALF_Z + t * 0.25, 0, 0, 0, true);
  }

  // Round castle watchtowers on NE corners
  const towerCoords: Array<[number, number]> = [
    [15.6, -24.6],
    [35.76, -24.6],
    [35.76, -9.6],
    [-13.8, -24.6],
  ];
  towerCoords.forEach(([tx, tz], index) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 7.2, 10), castleStoneMat);
    tower.position.set(tx, 3.6, tz);
    tower.castShadow = true;
    scene.add(tower);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.3, 0.65, 10), castleDarkMat);
    cap.position.set(tx, 7.3, tz);
    scene.add(cap);
    details.addCylinder(castleDarkMat, 5.1, 0.18, tx, 7.66, tz, true);
    const roofCone = new THREE.ConeGeometry(2.55, 1.65, 10);
    details.add(roofCone, roofMats[index % roofMats.length], new THREE.Matrix4().makeTranslation(tx, 8.55, tz), true);
    details.add(new THREE.SphereGeometry(0.16, 8, 6), goldMat, new THREE.Matrix4().makeTranslation(tx, 9.48, tz), true);
  });

  // SW Harbor wooden piers & moored wooden boats outside the seawall
  const addBoat = (x: number, z: number, rotY: number) => {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 3.1), woodMat);
    hull.position.y = -0.35;
    hull.castShadow = true;
    boat.add(hull);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.35), woodDarkMat);
    seat.position.set(0, -0.18, 0);
    boat.add(seat);
    boat.position.set(x, 0, z);
    boat.rotation.y = rotY;
    scene.add(boat);
  };
  const pier1 = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.25, 10.2), woodMat);
  pier1.position.set(-38.64, -0.1, 17.4);
  scene.add(pier1);
  const pier2 = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.25, 2.64), woodMat);
  pier2.position.set(-26.4, -0.1, 26.88);
  scene.add(pier2);
  addBoat(-41.52, 15.6, 0.18);
  addBoat(-40.56, 23.4, -0.45);
  addBoat(-31.8, 29.28, 1.35);
  addBoat(-21.0, 29.04, 1.72);

  // Low-poly Mediterranean cypress & rounded olive trees around ruins, castle, and hills
  const cypressMat = track(toonMaterial('#2f514b', { flatShading: false }));
  const oliveMat = track(toonMaterial('#446158', { flatShading: false }));
  const trunkMat = track(toonMaterial('#3a4652', { flatShading: false }));

  const addTree = (x: number, y: number, z: number, cypress: boolean, scale = 1) => {
    const trunk = tagLayer(
      new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.22 * scale, 1.4 * scale, 6), trunkMat),
      'VisualOnly',
    );
    trunk.position.set(x, y + 0.7 * scale, z);
    trunk.castShadow = true;
    scene.add(trunk);
    if (cypress) {
      const foliage = tagLayer(
        new THREE.Mesh(new THREE.ConeGeometry(0.75 * scale, 4.4 * scale, 7), cypressMat),
        'VisualOnly',
      );
      foliage.position.set(x, y + 3.0 * scale, z);
      foliage.castShadow = true;
      scene.add(foliage);
    } else {
      const foliage = tagLayer(
        new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 * scale, 0), oliveMat),
        'VisualOnly',
      );
      foliage.position.set(x, y + 2.0 * scale, z);
      foliage.castShadow = true;
      scene.add(foliage);
    }
  };

  // Scenic trees inside castle/ruins corners (outside main lanes) & outside perimeter
  addTree(33.6, ITALIAN_CASTLE_HEIGHT, -12.0, false, 1.0);
  addTree(24.6, ITALIAN_CASTLE_HEIGHT, -22.56, true, 1.05);
  addTree(17.0, ITALIAN_CASTLE_HEIGHT, -22.8, false, 0.85);
  addTree(10.2, 0, -22.56, true, 1.0);
  addTree(-13.44, 0, -22.56, false, 0.9);
  addTree(-31.2, 0, -29.4, true, 1.3);
  addTree(-21.6, 0, -30.0, false, 1.35);
  addTree(0.0, 0, -30.6, true, 1.4);
  addTree(21.6, 0, -31.2, true, 1.45);
  addTree(42.0, 0, -16.8, false, 1.4);
  addTree(42.0, 0, 9.6, true, 1.35);

  // Subtle team spawn pad rings (Blue at SW Harbor, Red at NE Castle)
  const bluePadMat = track(
    new THREE.MeshBasicMaterial({ color: '#54a7ff', transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
  );
  const redPadMat = track(
    new THREE.MeshBasicMaterial({ color: '#ff7357', transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
  );
  for (const s of ITALIAN_TEAM_SPAWNS.blue) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 16), bluePadMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, 0.025, s.z);
    scene.add(ring);
  }
  for (const s of ITALIAN_TEAM_SPAWNS.red) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 16), redPadMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, ITALIAN_CASTLE_HEIGHT + 0.025, s.z);
    scene.add(ring);
  }

  // ---------------------------------------------------------------------------
  // 7. Interactive Health Pickup Pad (+)
  // ---------------------------------------------------------------------------
  const healthPads: HealthPadVisual[] = [];
  const padBaseMat = track(standardMaterial('#b9c8d4', { roughness: 0.6, metalness: 0.3 }));
  const padGlowMat = track(
    new THREE.MeshBasicMaterial({ color: '#39e58c', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  const crossMat = track(standardMaterial('#35b98a', { roughness: 0.6, metalness: 0.2 }));
  const kitMat = track(standardMaterial('#dbe5ec', { roughness: 0.6, metalness: 0.2 }));

  for (const def of ITALIAN_HEALTH_PADS) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.12, 16), padBaseMat);
    base.position.set(def.x, 0.06, def.z);
    base.receiveShadow = true;
    scene.add(base);

    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.82, 20), padGlowMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(def.x, 0.135, def.z);
    scene.add(ringMesh);

    const floatingGroup = new THREE.Group();
    floatingGroup.position.set(def.x, 0.85, def.z);
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.28), kitMat);
    boxMesh.castShadow = true;
    floatingGroup.add(boxMesh);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.32), crossMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.32), crossMat);
    floatingGroup.add(crossH, crossV);
    scene.add(floatingGroup);

    healthPads.push({ def, floatingGroup, ringMesh, cooldownUntil: 0 });
  }

  details.flush(scene);

  const dynamicExclude = new Set<THREE.Object3D>();
  if (fountainWater) dynamicExclude.add(fountainWater);
  for (const hp of healthPads) {
    dynamicExclude.add(hp.floatingGroup);
    dynamicExclude.add(hp.ringMesh);
  }
  mergeGroupByMaterial(scene, { exclude: dynamicExclude });

  return { healthPads, fountainWater };
}
