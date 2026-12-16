import * as THREE from 'three';
import { makeCrateTexture, mulberry32, toonMaterial } from '../artKit';
import { makeBox } from '../physics';
import {
  CASTLE_MAX_Z,
  CASTLE_MIN_X,
  CASTLE_RAMPS,
  ITALIAN_CASTLE_HEIGHT,
  ITALIAN_HEALTH_PADS,
  ITALIAN_SOLIDS,
  ITALIAN_TEAM_SPAWNS,
  type HealthPadDef,
  type TownSolidDef,
} from './italianTownData';
import { ARENA_HALF_X, ARENA_HALF_Z, WALL_THICKNESS } from './mapData';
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
  ctx.fillStyle = '#d7cab3';
  ctx.fillRect(0, 0, 256, 256);

  const rng = mulberry32(4109);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const shades = ['#ded2bc', '#d3c4aa', '#cbbba0', '#e3d8c4'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  ctx.strokeStyle = 'rgba(110, 92, 70, 0.28)';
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
  tex.repeat.set(16, 11);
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
    ctx.fillStyle = 'rgba(70, 25, 10, 0.16)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/** Build a pitched gable roof prism centered on X/Z with base at y = 0. */
function makePitchedRoofGeometry(w: number, d: number, peakH: number): THREE.BufferGeometry {
  const hw = w / 2 + 0.22;
  const hd = d / 2 + 0.22;
  const alongX = w >= d;
  const verts: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    verts.push(...a, ...b, ...c);
  };
  if (alongX) {
    // Ridge runs along X axis
    const rL: [number, number, number] = [-hw, peakH, 0];
    const rR: [number, number, number] = [hw, peakH, 0];
    const cFL: [number, number, number] = [-hw, 0, hd];
    const cFR: [number, number, number] = [hw, 0, hd];
    const cBL: [number, number, number] = [-hw, 0, -hd];
    const cBR: [number, number, number] = [hw, 0, -hd];
    // Front slope (+Z)
    pushTri(cFL, cFR, rR);
    pushTri(cFL, rR, rL);
    // Back slope (-Z)
    pushTri(cBR, cBL, rL);
    pushTri(cBR, rL, rR);
    // Gable ends
    pushTri(cBL, cFL, rL);
    pushTri(cFR, cBR, rR);
  } else {
    // Ridge runs along Z axis
    const rF: [number, number, number] = [0, peakH, hd];
    const rB: [number, number, number] = [0, peakH, -hd];
    const cFL: [number, number, number] = [-hw, 0, hd];
    const cFR: [number, number, number] = [hw, 0, hd];
    const cBL: [number, number, number] = [-hw, 0, -hd];
    const cBR: [number, number, number] = [hw, 0, -hd];
    // Left slope (-X)
    pushTri(cBL, cFL, rF);
    pushTri(cBL, rF, rB);
    // Right slope (+X)
    pushTri(cFR, cBR, rB);
    pushTri(cFR, rB, rF);
    // Gable ends
    pushTri(cFL, cFR, rF);
    pushTri(cBR, cBL, rB);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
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
  makeRampGeo: (width: number, run: number, rise: number) => THREE.BufferGeometry,
): ItalianTownBuildResult {
  scene.background = new THREE.Color('#9cd3f8');
  scene.fog = new THREE.Fog(0xdbe8ef, 78, 220);

  // ---------------------------------------------------------------------------
  // 1. Warm Mediterranean afternoon lighting & sky
  // ---------------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight('#f6fbff', '#b29972', 0.86);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffefc8', 1.52);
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
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight('#8ac4ff', 0.28);
  fill.position.set(-34, 22, -24);
  scene.add(fill);

  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#3b8be0') },
        horizonColor: { value: new THREE.Color('#bce5ff') },
        lowColor: { value: new THREE.Color('#f7e8cf') },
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
  const floorMat = track(toonMaterial('#dfd2bc', { map: stoneTex }));
  const piazzaMat = track(toonMaterial('#e8dcc6'));
  const grassMat = track(toonMaterial('#6fa152', { flatShading: true }));
  const waterMat = track(toonMaterial('#3aa4ba'));
  const seaMat = track(toonMaterial('#2f8fa8'));
  const foamMat = track(toonMaterial('#a4e3ee'));
  const castleStoneMat = track(toonMaterial('#a9a69d', { flatShading: true }));
  const castleDarkMat = track(toonMaterial('#87857e', { flatShading: true }));
  const ruinStoneMat = track(toonMaterial('#9a9589', { flatShading: true }));
  const woodMat = track(toonMaterial('#8e5c34', { flatShading: true }));
  const woodDarkMat = track(toonMaterial('#664023', { flatShading: true }));
  const metalMat = track(toonMaterial('#47525e', { flatShading: true }));
  const windowMat = track(toonMaterial('#3a5066'));
  const doorMat = track(toonMaterial('#5e3b22'));
  const crateTex = makeCrateTexture();
  crateTex.userData.keep = true;
  const crateMat = track(toonMaterial('#c98e52', { map: crateTex }));

  const wallMats = [
    track(toonMaterial('#eedcc2')),
    track(toonMaterial('#e4caa4')),
    track(toonMaterial('#e8d2b4')),
  ];
  const roofMats = [
    track(toonMaterial('#d4663c', { map: makeRoofTileTexture('#d4663c', '#ab4824'), flatShading: true })),
    track(toonMaterial('#c55532', { map: makeRoofTileTexture('#c55532', '#973c20'), flatShading: true })),
    track(toonMaterial('#df7a47', { map: makeRoofTileTexture('#df7a47', '#b4582a'), flatShading: true })),
  ];
  const awningMats = [
    track(toonMaterial('#3b86d1')),
    track(toonMaterial('#d95240')),
    track(toonMaterial('#e6a944')),
  ];

  // ---------------------------------------------------------------------------
  // 3. Base town floor, sea, central piazza, north ruins grass, & castle terrace
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(62, 42), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Mediterranean sea surrounding the SW/W/S exterior
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.6;
  scene.add(sea);

  // Sandy coastal beach & rocky hillside outside N/E boundaries
  const hillBase = new THREE.Mesh(new THREE.BoxGeometry(240, 1.2, 160), track(toonMaterial('#7ea256', { flatShading: true })));
  hillBase.position.set(28, -0.62, -96);
  scene.add(hillBase);
  const eastHillBase = new THREE.Mesh(new THREE.BoxGeometry(160, 1.2, 220), track(toonMaterial('#b3956e', { flatShading: true })));
  eastHillBase.position.set(108, -0.62, 12);
  scene.add(eastHillBase);

  // Circular Central Piazza stone medallion
  const piazzaDisc = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.7, 0.04, 24), piazzaMat);
  piazzaDisc.position.set(3.0, 0.01, 0.0);
  piazzaDisc.receiveShadow = true;
  scene.add(piazzaDisc);
  const piazzaRing = new THREE.Mesh(new THREE.RingGeometry(4.5, 4.9, 24), castleStoneMat);
  piazzaRing.rotation.x = -Math.PI / 2;
  piazzaRing.position.set(3.0, 0.035, 0.0);
  scene.add(piazzaRing);

  // North Ruins grassy ground patch
  const ruinsGrass = new THREE.Mesh(new THREE.PlaneGeometry(21, 9.5), grassMat);
  ruinsGrass.rotation.x = -Math.PI / 2;
  ruinsGrass.position.set(1.5, 0.015, -15.0);
  ruinsGrass.receiveShadow = true;
  scene.add(ruinsGrass);

  // NE Castle Courtyard high-ground terrace (y = 1.6)
  const castleW = ARENA_HALF_X - CASTLE_MIN_X;
  const castleD = CASTLE_MAX_Z - -ARENA_HALF_Z;
  const castleCx = (CASTLE_MIN_X + ARENA_HALF_X) / 2;
  const castleCz = (-ARENA_HALF_Z + CASTLE_MAX_Z) / 2;
  const castleTerrace = new THREE.Mesh(
    new THREE.BoxGeometry(castleW, ITALIAN_CASTLE_HEIGHT, castleD),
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
    const geo = makeRampGeo(width, run, ITALIAN_CASTLE_HEIGHT);
    const mesh = new THREE.Mesh(geo, castleStoneMat);
    mesh.position.set(cx, ITALIAN_CASTLE_HEIGHT / 2, cz);
    if (axis === 'x+') {
      // makeRampGeo has low edge at +Z, high edge at -Z; rotateY(-PI/2) puts low at -X, high at +X.
      mesh.rotation.y = -Math.PI / 2;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Decorative stone step ribs + low side balustrades so staircases are unmistakable
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'x+' ? 0.14 : width, 0.06, axis === 'x+' ? width : 0.14),
        piazzaMat,
      );
      if (axis === 'x+') {
        rib.position.set(minX + run * t, ITALIAN_CASTLE_HEIGHT * t + 0.02, cz);
      } else {
        rib.position.set(cx, ITALIAN_CASTLE_HEIGHT * t + 0.02, maxZ - run * t);
      }
      scene.add(rib);
    }
    for (const side of [-1, 1]) {
      const curbGeo = makeRampGeo(0.24, run, ITALIAN_CASTLE_HEIGHT + 0.35);
      const curb = new THREE.Mesh(curbGeo, castleDarkMat);
      if (axis === 'x+') {
        curb.position.set(cx, (ITALIAN_CASTLE_HEIGHT + 0.35) / 2, cz + side * (width / 2 - 0.12));
        curb.rotation.y = -Math.PI / 2;
      } else {
        curb.position.set(cx + side * (width / 2 - 0.12), (ITALIAN_CASTLE_HEIGHT + 0.35) / 2, cz);
      }
      curb.castShadow = true;
      scene.add(curb);
    }
  };

  addCastleRamp(CASTLE_RAMPS.main.minX, CASTLE_RAMPS.main.maxX, CASTLE_RAMPS.main.minZ, CASTLE_RAMPS.main.maxZ, 'x+');
  addCastleRamp(CASTLE_RAMPS.north.minX, CASTLE_RAMPS.north.maxX, CASTLE_RAMPS.north.minZ, CASTLE_RAMPS.north.maxZ, 'x+');
  addCastleRamp(CASTLE_RAMPS.east.minX, CASTLE_RAMPS.east.maxX, CASTLE_RAMPS.east.minZ, CASTLE_RAMPS.east.maxZ, 'z-');

  // Subtle bright stone walkway strips highlighting the main walkable lanes
  const walkwayMat = track(toonMaterial('#ebe0cc'));
  const addWalkway = (x: number, z: number, w: number, d: number) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), walkwayMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.012, z);
    strip.receiveShadow = true;
    scene.add(strip);
  };
  addWalkway(-22.2, 2.0, 3.6, 22.0); // Port Passage
  addWalkway(-16.0, 15.2, 16.0, 4.2); // SW Harbor Quay
  addWalkway(-1.0, 17.2, 24.0, 3.0); // South Waterfront
  addWalkway(18.0, 4.5, 4.4, 15.0); // East Alley

  // ---------------------------------------------------------------------------
  // 4. Three wide stone bridges over the shallow canal
  //    Bridge roadway is completely open (>= 3.8m wide); ONLY the 0.24m side
  //    parapets (h = 0.95m half-cover) have BulletHitbox + PlayerCollider.
  // ---------------------------------------------------------------------------
  const addBridge = (x: number, z: number, w: number, d: number, railsAlong: 'x' | 'z') => {
    const deck = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), walkwayMat), 'VisualOnly');
    deck.position.set(x, 0.04, z);
    deck.receiveShadow = true;
    scene.add(deck);
    const railH = 0.95;
    if (railsAlong === 'x') {
      for (const s of [-1, 1]) {
        const rz = z + s * (d / 2 - 0.12);
        const rail = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(w, railH, 0.24), castleStoneMat), 'BulletHitbox');
        rail.position.set(x, railH / 2, rz);
        rail.castShadow = true;
        rail.receiveShadow = true;
        scene.add(rail);
        const railBox = centeredBox(x, 0, rz, w, railH, 0.24);
        interiorBoxes.push(railBox);
        raySolids.push({ box: railBox, kind: 'wall' });
      }
    } else {
      for (const s of [-1, 1]) {
        const rx = x + s * (w / 2 - 0.12);
        const rail = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.24, railH, d), castleStoneMat), 'BulletHitbox');
        rail.position.set(rx, railH / 2, z);
        rail.castShadow = true;
        rail.receiveShadow = true;
        scene.add(rail);
        const railBox = centeredBox(rx, 0, z, 0.24, railH, d);
        interiorBoxes.push(railBox);
        raySolids.push({ box: railBox, kind: 'wall' });
      }
    }
  };
  // North/Port bridge, Central Piazza bridge, South Canal bridge
  addBridge(-7.5, -11.2, 4.4, 4.0, 'x');
  addBridge(-4.2, 0.5, 5.0, 5.2, 'x');
  addBridge(13.4, 13.8, 4.4, 4.8, 'z');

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
      const pillar = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(pw, clearHeight, pd), castleStoneMat), 'BulletHitbox');
      pillar.position.set(px, baseY + clearHeight / 2, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      const pBox = centeredBox(px, baseY, pz, pw, clearHeight, pd);
      interiorBoxes.push(pBox);
      raySolids.push({ box: pBox, kind: 'wall' });
    }
    // Overhead lintel: BulletHitbox only above head clearance (>= 2.8m), NEVER in interiorBoxes!
    const totalSpan = clearWidth + pillarW * 2;
    const lw = axis === 'x' ? totalSpan : depth;
    const ld = axis === 'x' ? depth : totalSpan;
    const lintel = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(lw, lintelH, ld), castleDarkMat), 'BulletHitbox');
    lintel.position.set(cx, baseY + clearHeight + lintelH / 2, cz);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    scene.add(lintel);
    raySolids.push({ box: centeredBox(cx, baseY + clearHeight, cz, lw, lintelH, ld), kind: 'wall' });
  };
  // Castle main gatehouse lintel spanning over the main staircase (width 3.4m, clearance 3.0m above terrace)
  addHollowArch(13.0, ITALIAN_CASTLE_HEIGHT, -9.9, 3.4, 3.0, 0.75, 1.5, 1.1, 'z');
  // North Ruins ancient stone arch spanning the north flank passage (width 3.4m, clearance 2.9m)
  addHollowArch(-14.0, 0, -11.4, 3.4, 2.9, 0.7, 0.9, 0.95, 'x');

  // ---------------------------------------------------------------------------
  // 5. Solids (1:1 visual/collider alignment across BulletHitbox & PlayerCollider)
  // ---------------------------------------------------------------------------
  let fountainWater: THREE.Mesh | null = null;

  const addSolid = (def: TownSolidDef) => {
    const baseY = def.baseY ?? 0;

    if (def.kind === 'canal') {
      // Shallow wadeable Mediterranean canal: VisualOnly water + flush stone trim.
      // ZERO green PlayerCollider or red BulletHitbox blocking walking or shooting!
      const water = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w - 0.24, 0.06, def.d - 0.24), waterMat), 'VisualOnly');
      water.position.set(def.x, 0.02, def.z);
      scene.add(water);
      const trimH = 0.06;
      for (const s of [-1, 1]) {
        const cz = def.z + s * (def.d / 2 - 0.09);
        const trimX = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, trimH, 0.18), castleStoneMat), 'VisualOnly');
        trimX.position.set(def.x, trimH / 2, cz);
        trimX.receiveShadow = true;
        scene.add(trimX);

        const cx = def.x + s * (def.w / 2 - 0.09);
        const trimZ = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.18, trimH, def.d), castleStoneMat), 'VisualOnly');
        trimZ.position.set(cx, trimH / 2, def.z);
        trimZ.receiveShadow = true;
        scene.add(trimZ);
      }
      return;
    }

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
      const body = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), wallMats[v]), 'BulletHitbox');
      body.position.set(def.x, baseY + def.h / 2, def.z);
      body.castShadow = true;
      body.receiveShadow = true;
      scene.add(body);

      // Flush stone plinth trim (< 0.05m deviation from collider)
      const plinth = tagLayer(
        new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.04, 0.55, def.d + 0.04), castleStoneMat),
        'VisualOnly',
      );
      plinth.position.set(def.x, baseY + 0.275, def.z);
      plinth.receiveShadow = true;
      scene.add(plinth);

      // Terracotta pitched roof (VisualOnly)
      const peakH = Math.min(2.2, Math.min(def.w, def.d) * 0.42);
      const roof = tagLayer(new THREE.Mesh(makePitchedRoofGeometry(def.w, def.d, peakH), roofMats[v]), 'VisualOnly');
      roof.position.set(def.x, baseY + def.h, def.z);
      roof.castShadow = true;
      roof.receiveShadow = true;
      scene.add(roof);

      // Simple windows on upper floor (VisualOnly)
      const winY = baseY + def.h * 0.65;
      const winCountX = Math.max(1, Math.floor(def.w / 2.6));
      for (let i = 0; i < winCountX; i++) {
        const wx = def.x - def.w / 2 + ((i + 0.5) * def.w) / winCountX;
        for (const sz of [-1, 1]) {
          const win = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.06), windowMat), 'VisualOnly');
          win.position.set(wx, winY, def.z + sz * (def.d / 2 + 0.01));
          scene.add(win);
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
            new THREE.BoxGeometry(
              def.awning === 'n' || def.awning === 's' ? 1.15 : 0.08,
              2.15,
              def.awning === 'n' || def.awning === 's' ? 0.08 : 1.15,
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
      }

      // Church bell tower on the NE castle landmark
      if (def.bellTower) {
        const towerH = 6.2;
        const tower = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(2.6, towerH, 2.6), wallMats[0]), 'VisualOnly');
        tower.position.set(def.x - def.w * 0.28, baseY + def.h + towerH / 2 - 0.5, def.z + def.d * 0.15);
        tower.castShadow = true;
        scene.add(tower);
        const spire = tagLayer(new THREE.Mesh(new THREE.ConeGeometry(2.05, 2.4, 4), roofMats[0]), 'VisualOnly');
        spire.rotation.y = Math.PI / 4;
        spire.position.set(tower.position.x, baseY + def.h + towerH + 0.65, tower.position.z);
        spire.castShadow = true;
        scene.add(spire);
      }
      return;
    }

    if (def.kind === 'castle') {
      raySolids.push({ box, kind: 'wall' });
      const wall = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), castleStoneMat), 'BulletHitbox');
      wall.position.set(def.x, baseY + def.h / 2, def.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);
      const alongX = def.w >= def.d;
      const count = Math.max(2, Math.floor((alongX ? def.w : def.d) / 1.4));
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count - 0.5;
        const merlon = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), castleDarkMat), 'VisualOnly');
        merlon.position.set(
          def.x + (alongX ? t * (def.w - 0.7) : 0),
          baseY + def.h + 0.275,
          def.z + (alongX ? 0 : t * (def.d - 0.7)),
        );
        merlon.castShadow = true;
        scene.add(merlon);
      }
      return;
    }

    if (def.kind === 'ruin') {
      raySolids.push({ box, kind: 'wall' });
      const wall = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), ruinStoneMat), 'BulletHitbox');
      wall.position.set(def.x, baseY + def.h / 2, def.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);
      const moss = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.7, 0.14, def.d + 0.04), grassMat), 'VisualOnly');
      moss.position.set(def.x - def.w * 0.08, baseY + def.h + 0.07, def.z);
      scene.add(moss);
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
      const block = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, rubbleH, def.d), castleDarkMat), 'BulletHitbox');
      block.position.set(def.x, baseY + rubbleH / 2, def.z);
      block.castShadow = true;
      block.receiveShadow = true;
      scene.add(block);
      const midH = def.h * 0.32;
      const topCrates = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.98, midH, def.d * 0.98), crateMat), 'BulletHitbox');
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
    const crate = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), crateMat), 'BulletHitbox');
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
  const fullW = ARENA_HALF_X * 2 + t * 2;
  const fullD = ARENA_HALF_Z * 2 + t * 2;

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
  addPerimeterBarrier(0, -ARENA_HALF_Z - t / 2, fullW, t, 5.2, castleStoneMat);
  addPerimeterBarrier(ARENA_HALF_X + t / 2, 0, t, fullD, 5.2, castleStoneMat);
  // West & South continuous stone harbor breakwater seawalls (1.65m, exact visible height)
  addPerimeterBarrier(-ARENA_HALF_X - t / 2, 0, t, fullD, 1.65, castleStoneMat);
  addPerimeterBarrier(0, ARENA_HALF_Z + t / 2, fullW, t, 1.65, castleStoneMat);

  // Harbor stone bollards & wooden dock posts along West & South seawalls (VisualOnly accents)
  for (let z = -16; z <= 18; z += 5.5) {
    const post = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.05, 0.65), castleDarkMat), 'VisualOnly');
    post.position.set(-ARENA_HALF_X - t * 0.25, 1.025, z);
    post.castShadow = true;
    scene.add(post);
  }
  for (let x = -26; x <= 26; x += 6.5) {
    const post = tagLayer(new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.05, 0.65), castleDarkMat), 'VisualOnly');
    post.position.set(x, 1.025, ARENA_HALF_Z + t * 0.25);
    post.castShadow = true;
    scene.add(post);
  }

  // Round castle watchtowers on NE corners
  const towerCoords: Array<[number, number]> = [
    [13.0, -20.5],
    [29.8, -20.5],
    [29.8, -8.0],
    [-11.5, -20.5],
  ];
  for (const [tx, tz] of towerCoords) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 7.2, 10), castleStoneMat);
    tower.position.set(tx, 3.6, tz);
    tower.castShadow = true;
    scene.add(tower);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.3, 0.65, 10), castleDarkMat);
    cap.position.set(tx, 7.3, tz);
    scene.add(cap);
  }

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
  const pier1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 8.5), woodMat);
  pier1.position.set(-32.2, -0.1, 14.5);
  scene.add(pier1);
  const pier2 = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.25, 2.2), woodMat);
  pier2.position.set(-22.0, -0.1, 22.4);
  scene.add(pier2);
  addBoat(-34.6, 13.0, 0.18);
  addBoat(-33.8, 19.5, -0.45);
  addBoat(-26.5, 24.4, 1.35);
  addBoat(-17.5, 24.2, 1.72);

  // Low-poly Mediterranean cypress & rounded olive trees around ruins, castle, and hills
  const cypressMat = track(toonMaterial('#3c7838', { flatShading: true }));
  const oliveMat = track(toonMaterial('#649646', { flatShading: true }));
  const trunkMat = track(toonMaterial('#6f492b', { flatShading: true }));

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
  addTree(28.0, ITALIAN_CASTLE_HEIGHT, -10.0, false, 1.0);
  addTree(20.5, ITALIAN_CASTLE_HEIGHT, -18.8, true, 1.05);
  addTree(14.5, ITALIAN_CASTLE_HEIGHT, -18.8, false, 0.85);
  addTree(8.5, 0, -18.8, true, 1.0);
  addTree(-11.2, 0, -18.8, false, 0.9);
  addTree(-26.0, 0, -24.5, true, 1.3);
  addTree(-18.0, 0, -25.0, false, 1.35);
  addTree(0.0, 0, -25.5, true, 1.4);
  addTree(18.0, 0, -26.0, true, 1.45);
  addTree(35.0, 0, -14.0, false, 1.4);
  addTree(35.0, 0, 8.0, true, 1.35);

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
  const padBaseMat = track(toonMaterial('#eaf6ff'));
  const padGlowMat = track(
    new THREE.MeshBasicMaterial({ color: '#39e58c', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  const crossMat = track(toonMaterial('#26c973'));
  const kitMat = track(toonMaterial('#ffffff'));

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

  return { healthPads, fountainWater };
}
