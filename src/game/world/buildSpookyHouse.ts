import * as THREE from 'three';
import { canvasTexture, makeBumpMapFromTexture, mulberry32, standardMaterial } from '../artKit';
import { mergeGroupByMaterial } from '../meshBatch';
import { autoRoundedBox, castsShadowAtTier } from '../geometryKit';
import { makeBox } from '../physics';
import type { RaySolid } from './buildItalianTown';
import type { SurfaceKind } from './World';
import { SPOOKY_STAIR, SPOOKY_WINDOWS, spookyGroundHeightAt } from './spookyHouseData';

type Mat = THREE.Material;

export interface FrontDoorVisuals {
  intact: THREE.Group;
  broken: THREE.Group;
}

export interface SpookyHouseBuildResult {
  frontDoor: FrontDoorVisuals;
}

interface WallOpening {
  center: number;
  width: number;
  bottom: number;
  top: number;
}

const OUTER_THICKNESS = 0.4;
const INNER_THICKNESS = 0.3;
const OUTER_HEIGHT = 5.0;
const ROOM_HEIGHT = 3.2;
const HALL_HEIGHT = 4.8;

export function buildSpookyHouse(
  scene: THREE.Scene,
  interiorBoxes: THREE.Box3[],
  raySolids: RaySolid[],
  boundaryBoxes: THREE.Box3[],
  track: <T extends THREE.Material>(mat: T) => T,
  makeRampGeo: (width: number, run: number, rise: number) => THREE.BufferGeometry,
): SpookyHouseBuildResult {
  scene.background = new THREE.Color('#182433');
  scene.fog = new THREE.FogExp2(0x586d82, 0.014);

  const rng = mulberry32(0x51c0ffee);

  // ---------------------------------------------------------------------------
  // Procedural era-appropriate textures and materials
  // ---------------------------------------------------------------------------
  const floorTex = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#252e37';
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row++) {
        const y = row * 64;
        const off = row % 2 === 0 ? 0 : 42;
        for (let col = -1; col < 5; col++) {
          const x = col * 128 + off + rng() * 18;
          ctx.fillStyle = col % 2 === 0 ? '#33404c' : '#29343f';
          ctx.fillRect(x, y, 118, 58);
          ctx.strokeStyle = '#121920';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, 118, 58);
          for (let g = 0; g < 4; g++) {
            ctx.strokeStyle = 'rgba(10,16,22,0.45)';
            ctx.beginPath();
            ctx.moveTo(x + 8, y + 10 + g * 12 + rng() * 5);
            ctx.lineTo(x + 110, y + 9 + g * 12 + rng() * 5);
            ctx.stroke();
          }
        }
      }
    },
    { repeat: [6, 4] },
  );

  const wallpaperTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3c4956';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = '#323f4b';
      ctx.fillRect(x, 0, 14, h);
      ctx.fillStyle = '#4b5a68';
      ctx.fillRect(x + 20, 0, 2, h);
    }
    for (let y = 24; y < h; y += 56) {
      for (let x = 24; x < w; x += 64) {
        ctx.fillStyle = 'rgba(14,20,28,0.5)';
        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x + 8, y);
        ctx.lineTo(x, y + 10);
        ctx.lineTo(x - 8, y);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(10,16,22,0.24)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 20, 1 + rng() * 3);
    }
  });

  const stoneTex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#333c46';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 10; row++) {
      const y = row * 52;
      const off = row % 2 === 0 ? 0 : -44;
      for (let col = 0; col < 6; col++) {
        const x = col * 96 + off + rng() * 10;
        ctx.fillStyle = ['#414b56', '#363f49', '#4a5561', '#2f3841'][Math.floor(rng() * 4)];
        ctx.fillRect(x + 2, y + 2, 88 + rng() * 12, 44);
        ctx.strokeStyle = '#1b222a';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 1, y + 1, 90 + rng() * 12, 46);
      }
    }
  });

  const dirtTex = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#1c242d';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = ['#28323c', '#1d252e', '#303b46', '#151c24'][Math.floor(rng() * 4)];
        ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 12, 1 + rng() * 3);
      }
      for (let i = 0; i < 140; i++) {
        ctx.strokeStyle = 'rgba(92,112,128,0.4)';
        ctx.lineWidth = 1;
        const x = rng() * w;
        const y = rng() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * 16, y - 4 - rng() * 10);
        ctx.stroke();
      }
    },
    { repeat: [8, 7] },
  );

  const rugTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a3948';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6f8597';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = '#16202a';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.strokeStyle = 'rgba(126,150,170,0.65)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, 30 + i * 24, 16 + i * 13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const wallMat = track(standardMaterial('#ffffff', { map: wallpaperTex, bumpMap: makeBumpMapFromTexture(wallpaperTex, 1.45, 1, 'secondary') ?? undefined, bumpScale: 0.022, roughness: 0.95 }));
  const outerMat = track(standardMaterial('#ffffff', { map: stoneTex, bumpMap: makeBumpMapFromTexture(stoneTex, 1.5, 1, 'secondary') ?? undefined, bumpScale: 0.03, roughness: 0.98 }));
  const floorMat = track(standardMaterial('#ffffff', { map: floorTex, bumpMap: makeBumpMapFromTexture(floorTex, 1.5, 1, 'primary') ?? undefined, bumpScale: 0.028, roughness: 0.86 }));
  const dirtMat = track(standardMaterial('#ffffff', { map: dirtTex, bumpMap: makeBumpMapFromTexture(dirtTex, 1.3, 1, 'secondary') ?? undefined, bumpScale: 0.024, roughness: 1 }));
  const edgeMat = track(standardMaterial('#1a222b', { roughness: 0.8, metalness: 0.25 }));
  const trimMat = track(standardMaterial('#202a34', { roughness: 0.72, metalness: 0.3 }));
  const woodMat = track(standardMaterial('#3d4a57', { roughness: 0.8, metalness: 0.12 }));
  const darkWoodMat = track(standardMaterial('#25303a', { roughness: 0.86, metalness: 0.1 }));
  const ceilingMat = track(standardMaterial('#26313b', { roughness: 0.95, metalness: 0.08 }));
  const roofMat = track(standardMaterial('#101820', { roughness: 0.9, metalness: 0.15 }));
  const rugMat = track(standardMaterial('#ffffff', { map: rugTex, roughness: 0.98 }));
  const clothMat = track(standardMaterial('#33404c', { roughness: 0.95 }));
  const darkClothMat = track(standardMaterial('#1c252e', { roughness: 0.96 }));
  const stoneMat = track(standardMaterial('#ffffff', { map: stoneTex, bumpMap: makeBumpMapFromTexture(stoneTex, 1.5, 1, 'secondary') ?? undefined, bumpScale: 0.03, roughness: 0.96 }));
  const ironMat = track(standardMaterial('#23262b', { roughness: 0.55, metalness: 0.55 }));
  const graveMat = track(standardMaterial('#6b7783', { roughness: 0.95 }));
  const boneMat = track(standardMaterial('#aeb8bf', { roughness: 0.85 }));
  const barkMat = track(standardMaterial('#26313a', { roughness: 1 }));
  const flameMat = track(new THREE.MeshBasicMaterial({ color: '#ffae52', toneMapped: false }));
  const emberMat = track(new THREE.MeshBasicMaterial({ color: '#ff6a2a', toneMapped: false }));
  const moonMat = track(new THREE.MeshBasicMaterial({ color: '#bcd0f1', toneMapped: false, fog: false }));
  const pictureMat = track(standardMaterial('#1c252e', { roughness: 0.8, metalness: 0.15 }));

  // ---------------------------------------------------------------------------
  // Lighting: cold moon through the windows plus 2 broad warm practical lights
  // (capped at 2 PointLights so mobile/desktop fragment shaders stay fast).
  // ---------------------------------------------------------------------------
  scene.add(new THREE.AmbientLight('#9fb6cc', 0.42));
  scene.add(new THREE.HemisphereLight('#8da9c4', '#46545f', 0.82));

  const moon = new THREE.DirectionalLight('#fff2dc', 2.7);
  moon.position.set(-18, 26, -20);
  moon.target.position.set(0, 0.5, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -24;
  moon.shadow.camera.right = 24;
  moon.shadow.camera.top = 24;
  moon.shadow.camera.bottom = -24;
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 70;
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.02;
  scene.add(moon, moon.target);

  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 14), moonMat);
  moonDisc.position.set(-24, 21, -42);
  scene.add(moonDisc);

  const fireLight = new THREE.PointLight('#ff9f38', 34, 20, 1.6);
  fireLight.position.set(-8.5, 1.8, 1.2);
  scene.add(fireLight);

  const hallLight = new THREE.PointLight('#7cc4ef', 26, 26, 1.5);
  hallLight.position.set(2.5, 3.6, 0.8);
  scene.add(hallLight);

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: Mat | Mat[],
    x: number,
    y: number,
    z: number,
    opts: { cast?: boolean; receive?: boolean; rx?: number; ry?: number; rz?: number } = {},
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    scene.add(mesh);
    return mesh;
  };

  const boxMesh = (
    cx: number,
    bottomY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: Mat | Mat[],
    opts: { cast?: boolean; receive?: boolean; rx?: number; ry?: number; rz?: number } = {},
  ): THREE.Mesh =>
    addMesh(autoRoundedBox(w, h, d, 2, 0.2), mat, cx, bottomY + h / 2, cz, {
      ...opts,
      cast: castsShadowAtTier(Math.min(w, h, d), opts.cast ?? true),
    });

  const addCollider = (
    cx: number,
    bottomY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    move: boolean,
    ray: boolean,
    kind: SurfaceKind = 'wall',
  ): THREE.Box3 => {
    const b = makeBox(cx - w / 2, cx + w / 2, bottomY, bottomY + h, cz - d / 2, cz + d / 2);
    if (move) interiorBoxes.push(b);
    if (ray) raySolids.push({ box: b.clone(), kind });
    return b;
  };

  /** Solid visual + matching movement and bullet collider. */
  const solid = (
    cx: number,
    bottomY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: Mat | Mat[],
    kind: SurfaceKind = 'crate',
    opts: { cast?: boolean; receive?: boolean } = {},
  ): THREE.Mesh => {
    const mesh = boxMesh(cx, bottomY, cz, w, h, d, mat, opts);
    addCollider(cx, bottomY, cz, w, h, d, true, true, kind);
    return mesh;
  };

  const rug = (cx: number, cz: number, w: number, d: number, ry = 0): void => {
    addMesh(new THREE.BoxGeometry(w, 0.02, d), rugMat, cx, 0.018, cz, { cast: false, ry });
  };

  const candle = (x: number, baseY: number, z: number, h = 0.16): void => {
    addMesh(new THREE.CylinderGeometry(0.025, 0.03, h, 12), boneMat, x, baseY + h / 2, z, { cast: false });
    addMesh(new THREE.ConeGeometry(0.026, 0.09, 10), flameMat, x, baseY + h + 0.045, z, { cast: false, receive: false });
  };

  const painting = (x: number, y: number, z: number, w: number, h: number, ry = 0): void => {
    addMesh(new THREE.BoxGeometry(w, h, 0.05), pictureMat, x, y, z, { cast: false, ry });
    addMesh(new THREE.BoxGeometry(w + 0.14, 0.08, 0.09), trimMat, x, y + h / 2, z, { cast: false, ry });
    addMesh(new THREE.BoxGeometry(w + 0.14, 0.08, 0.09), trimMat, x, y - h / 2, z, { cast: false, ry });
  };

  const chair = (cx: number, cz: number, ry: number, baseY = 0): void => {
    const seat = { w: 0.46, h: 0.46, d: 0.46 };
    boxMesh(cx, baseY, cz, seat.w, 0.12, seat.d, darkWoodMat, { ry });
    addCollider(cx, baseY, cz, seat.w, 0.46, seat.d, true, true, 'crate');
    for (const sx of [-0.18, 0.18]) {
      for (const sz of [-0.18, 0.18]) {
        boxMesh(cx + sx, baseY + 0.12, cz + sz, 0.06, 0.34, 0.06, darkWoodMat, { cast: false });
      }
    }
    boxMesh(cx, baseY + 0.46, cz - 0.2, seat.w, 0.56, 0.08, darkWoodMat, { ry });
    addCollider(cx, baseY + 0.46, cz - 0.2, seat.w, 0.56, 0.08, true, true, 'crate');
  };

  const sofa = (cx: number, cz: number, w: number, d: number, mat: Mat = clothMat): void => {
    solid(cx, 0, cz, w, 0.42, d, mat);
    solid(cx, 0.42, cz - d / 2 + 0.1, w, 0.48, 0.2, mat);
    solid(cx - w / 2 + 0.12, 0.42, cz, 0.24, 0.32, d, mat);
    solid(cx + w / 2 - 0.12, 0.42, cz, 0.24, 0.32, d, mat);
  };

  const table = (cx: number, cz: number, w: number, d: number, topY: number, cloth: Mat | null = null): void => {
    if (cloth) {
      boxMesh(cx, 0, cz, w, topY, d, cloth);
      addCollider(cx, 0, cz, w, topY, d, true, true, 'crate');
    } else {
      const top = 0.12;
      boxMesh(cx, topY - top, cz, w, top, d, woodMat);
      addCollider(cx, topY - top, cz, w, top, d, true, true, 'crate');
      for (const sx of [-w / 2 + 0.12, w / 2 - 0.12]) {
        for (const sz of [-d / 2 + 0.12, d / 2 - 0.12]) {
          boxMesh(cx + sx, 0, cz + sz, 0.1, topY - top, 0.1, woodMat, { cast: false });
        }
      }
    }
    boxMesh(cx, topY, cz, w + 0.06, 0.06, d + 0.06, woodMat);
  };

  const shelf = (cx: number, cz: number, w: number, d: number, h: number, mat: Mat = darkWoodMat): void => {
    solid(cx, 0, cz, w, h, d, mat);
    const shelves = Math.max(2, Math.floor(h / 0.45));
    for (let i = 1; i < shelves; i++) {
      boxMesh(cx, 0.18 + i * 0.42, cz + d / 2 + 0.012, w * 0.92, 0.035, 0.03, woodMat, { cast: false });
    }
  };

  const crate = (cx: number, cz: number, size: number, h = size, mat: Mat = woodMat): void => {
    solid(cx, 0, cz, size, h, size, mat, 'crate');
    boxMesh(cx, h - 0.06, cz, size + 0.03, 0.05, size + 0.03, trimMat, { cast: false });
    boxMesh(cx, 0.04, cz, size + 0.03, 0.05, size + 0.03, trimMat, { cast: false });
  };

  const barrel = (cx: number, cz: number, h = 0.95): void => {
    addMesh(new THREE.CylinderGeometry(0.34, 0.38, h, 10), woodMat, cx, h / 2, cz);
    addCollider(cx, 0, cz, 0.72, h, 0.72, true, true, 'crate');
    addMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10), ironMat, cx, h * 0.25, cz, { cast: false });
    addMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10), ironMat, cx, h * 0.75, cz, { cast: false });
  };

  const chandelier = (x: number, ceilingY: number, z: number, drop: number): void => {
    const y = ceilingY - drop;
    boxMesh(x, y, z, 0.06, drop, 0.06, ironMat, { cast: false });
    addMesh(new THREE.TorusGeometry(0.42, 0.035, 6, 16), ironMat, x, y, z, { rx: Math.PI / 2, cast: false });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      candle(x + Math.cos(a) * 0.42, y + 0.03, z + Math.sin(a) * 0.42, 0.14);
    }
  };

  const deadTree = (x: number, z: number, scale = 1): void => {
    addMesh(new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, 3.4 * scale, 7), barkMat, x, 1.7 * scale, z);
    const branches = [
      { x: 0.55, y: 2.4, z: 0.1, rx: 0.5, rz: -0.9, len: 1.7 },
      { x: -0.5, y: 2.6, z: 0.2, rx: 0.4, rz: 1.0, len: 1.9 },
      { x: 0.1, y: 2.9, z: -0.4, rx: -0.7, rz: 0.2, len: 1.5 },
      { x: -0.2, y: 3.1, z: 0.45, rx: 0.8, rz: 0.3, len: 1.3 },
    ];
    for (const b of branches) {
      addMesh(
        new THREE.CylinderGeometry(0.05 * scale, 0.11 * scale, b.len * scale, 6),
        barkMat,
        x + b.x * scale,
        b.y * scale,
        z + b.z * scale,
        { rx: b.rx, rz: b.rz },
      );
    }
  };

  const tombstone = (x: number, z: number, ry: number): void => {
    addMesh(new THREE.BoxGeometry(0.62, 0.16, 0.34), graveMat, x, 0.08, z, { ry });
    addMesh(new THREE.BoxGeometry(0.52, 0.8, 0.16), graveMat, x, 0.56, z, { ry });
    const top = addMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10, 1, false, 0, Math.PI), graveMat, x, 0.98, z, { ry });
    top.rotation.z = Math.PI / 2;
    top.rotation.x = Math.PI / 2;
    addMesh(new THREE.BoxGeometry(0.3, 0.08, 0.18), graveMat, x, 0.56, z, { cast: false, ry });
    addMesh(new THREE.BoxGeometry(0.1, 0.24, 0.18), graveMat, x, 0.6, z, { cast: false, ry });
    if (rng() > 0.5) {
      addMesh(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 8), dirtMat, x + 0.15, 0.02, z + 0.5, { cast: false });
    }
  };

  // ---------------------------------------------------------------------------
  // Floors, exterior yard, and boundary walls
  // ---------------------------------------------------------------------------
  boxMesh(0, -0.13, 0, 24.8, 0.13, 18.8, floorMat, { cast: false });
  boxMesh(0, -0.1, 0, 40, 0.08, 37, dirtMat, { cast: false });

  const boundaryWall = (cx: number, cz: number, w: number, d: number, h: number): void => {
    boxMesh(cx, 0, cz, w, h, d, stoneMat);
    boxMesh(cx, h, cz, w + 0.12, 0.16, d + 0.12, graveMat);
    const b = makeBox(cx - w / 2, cx + w / 2, 0, h + 0.16, cz - d / 2, cz + d / 2);
    boundaryBoxes.push(b);
    raySolids.push({ box: b.clone(), kind: 'wall' });
  };
  boundaryWall(0, -16.2, 34.4, 0.5, 1.9);
  boundaryWall(0, 16.2, 34.4, 0.5, 1.9);
  boundaryWall(-17.2, 0, 0.5, 32.4, 1.9);
  boundaryWall(17.2, 0, 0.5, 32.4, 1.9);

  // ---------------------------------------------------------------------------
  // House shell
  // ---------------------------------------------------------------------------
  const materialArray = (inside: 'px' | 'nx' | 'pz' | 'nz'): Mat[] => {
    const mats: Mat[] = [edgeMat, edgeMat, edgeMat, edgeMat, edgeMat, edgeMat];
    const index = inside === 'px' ? 0 : inside === 'nx' ? 1 : inside === 'pz' ? 4 : 5;
    const opposite = inside === 'px' ? 1 : inside === 'nx' ? 0 : inside === 'pz' ? 5 : 4;
    mats[index] = wallMat;
    mats[opposite] = outerMat;
    return mats;
  };

  const northMats = materialArray('pz');
  const southMats = materialArray('nz');
  const westMats = materialArray('px');
  const eastMats = materialArray('nx');

  const buildWall = (
    axis: 'x' | 'z',
    fixed: number,
    start: number,
    end: number,
    height: number,
    thickness: number,
    openings: WallOpening[],
    materials: Mat | Mat[],
    move = true,
    ray = true,
  ): void => {
    const sorted = openings.slice().sort((a, b) => a.center - b.center);
    const addSection = (a: number, b: number, y0: number, y1: number, allowMove: boolean, allowRay: boolean): void => {
      if (b - a < 0.001 || y1 - y0 < 0.001) return;
      const len = b - a;
      const h = y1 - y0;
      const cx = axis === 'x' ? (a + b) / 2 : fixed;
      const cz = axis === 'x' ? fixed : (a + b) / 2;
      const w = axis === 'x' ? len : thickness;
      const d = axis === 'x' ? thickness : len;
      boxMesh(cx, y0, cz, w, h, d, materials);
      addCollider(cx, y0, cz, w, h, d, allowMove, allowRay, 'wall');
    };
    let cursor = start;
    for (const o of sorted) {
      const a = o.center - o.width / 2;
      const b = o.center + o.width / 2;
      addSection(cursor, a, 0, height, move, ray);
      if (o.bottom > 0.001) addSection(a, b, 0, o.bottom, move, ray);
      if (o.top < height - 0.001) addSection(a, b, o.top, height, false, ray);
      cursor = b;
    }
    addSection(cursor, end, 0, height, move, ray);
  };

  const windowOpenings = (wall: 'north' | 'south' | 'east' | 'west'): WallOpening[] =>
    SPOOKY_WINDOWS.filter((w) => w.wall === wall).map((w) => ({
      center: wall === 'north' || wall === 'south' ? w.x : w.z,
      width: 1.2,
      bottom: 0.9,
      top: 2.55,
    }));

  // Outer walls: inner face x=+-12, z=+-9, wall center 0.2 further out.
  buildWall('x', -9.2, -12.2, 12.2, OUTER_HEIGHT, OUTER_THICKNESS, windowOpenings('north'), northMats);
  buildWall(
    'x',
    9.2,
    -12.2,
    12.2,
    OUTER_HEIGHT,
    OUTER_THICKNESS,
    [...windowOpenings('south'), { center: 0, width: 2.0, bottom: 0, top: 2.95 }],
    southMats,
  );
  buildWall('z', -12.2, -9.2, 9.2, OUTER_HEIGHT, OUTER_THICKNESS, windowOpenings('west'), westMats);
  buildWall('z', 12.2, -9.2, 9.2, OUTER_HEIGHT, OUTER_THICKNESS, windowOpenings('east'), eastMats);

  const hallDoorOpenings: WallOpening[] = [
    { center: -6, width: 2.4, bottom: 0, top: 2.45 },
    { center: 0, width: 2.4, bottom: 0, top: 2.45 },
    { center: 6, width: 2.4, bottom: 0, top: 2.45 },
  ];
  buildWall('z', -4, -9, 9, OUTER_HEIGHT, INNER_THICKNESS, hallDoorOpenings, wallMat);
  buildWall('z', 4, -9, 9, OUTER_HEIGHT, INNER_THICKNESS, hallDoorOpenings, wallMat);

  const sideDoorOpenings: WallOpening[] = [{ center: -8, width: 2.0, bottom: 0, top: 2.35 }];
  buildWall('x', -3, -12, -4, ROOM_HEIGHT, INNER_THICKNESS, sideDoorOpenings, wallMat);
  buildWall('x', 3, -12, -4, ROOM_HEIGHT, INNER_THICKNESS, sideDoorOpenings, wallMat);
  const eastDoorOpenings: WallOpening[] = [{ center: 8, width: 2.0, bottom: 0, top: 2.35 }];
  buildWall('x', -3, 4, 12, ROOM_HEIGHT, INNER_THICKNESS, eastDoorOpenings, wallMat);
  buildWall('x', 3, 4, 12, ROOM_HEIGHT, INNER_THICKNESS, eastDoorOpenings, wallMat);

  // Low bevelled skirting boards along the hall walls (split around doorways).
  for (const wallZ of [-4, 4]) {
    for (const faceSide of [-1, 1]) {
      const trimZ = wallZ + faceSide * 0.13;
      for (const [x0, x1] of [
        [-9, -7.2],
        [-4.8, -1.2],
        [1.2, 4.8],
        [7.2, 9],
      ]) {
        boxMesh((x0 + x1) / 2, 0, trimZ, x1 - x0, 0.14, 0.07, trimMat, { cast: false });
      }
    }
  }

  // Ceilings.
  boxMesh(0, HALL_HEIGHT, 0, 8, 0.2, 18, ceilingMat, { cast: false });
  addCollider(0, HALL_HEIGHT, 0, 8, 0.2, 18, false, true, 'wall');
  boxMesh(-8, ROOM_HEIGHT, 0, 8, 0.2, 18, ceilingMat, { cast: false });
  addCollider(-8, ROOM_HEIGHT, 0, 8, 0.2, 18, false, true, 'wall');
  boxMesh(8, ROOM_HEIGHT, 0, 8, 0.2, 18, ceilingMat, { cast: false });
  addCollider(8, ROOM_HEIGHT, 0, 8, 0.2, 18, false, true, 'wall');

  // Ceiling beams.
  for (const z of [-7, -4, -1, 2, 5, 8]) {
    boxMesh(0, HALL_HEIGHT - 0.2, z, 7.8, 0.18, 0.22, darkWoodMat, { cast: false });
  }
  for (const z of [-7, -4, -1, 2, 5, 8]) {
    for (const x of [-8, 8]) {
      boxMesh(x, ROOM_HEIGHT - 0.2, z, 7.8, 0.18, 0.22, darkWoodMat, { cast: false });
    }
  }

  // Flat roof, parapet, and chimney.
  boxMesh(0, OUTER_HEIGHT, 0, 25.2, 0.34, 19.6, roofMat);
  boxMesh(0, OUTER_HEIGHT + 0.34, -9.66, 25.2, 0.35, 0.28, graveMat);
  boxMesh(0, OUTER_HEIGHT + 0.34, 9.66, 25.2, 0.35, 0.28, graveMat);
  boxMesh(-12.46, OUTER_HEIGHT + 0.34, 0, 0.28, 0.35, 19.6, graveMat);
  boxMesh(12.46, OUTER_HEIGHT + 0.34, 0, 0.28, 0.35, 19.6, graveMat);
  solid(8.6, OUTER_HEIGHT + 0.2, -3.4, 1.1, 2.0, 1.1, stoneMat, 'wall');
  boxMesh(8.6, OUTER_HEIGHT + 2.2, -3.4, 1.35, 0.18, 1.35, graveMat);

  // ---------------------------------------------------------------------------
  // Windows: trim and torn curtains (visual only; sills and lintels are colliders).
  // ---------------------------------------------------------------------------
  for (const win of SPOOKY_WINDOWS) {
    const horizontal = win.wall === 'north' || win.wall === 'south';
    let fx = win.x;
    let fz = win.z;
    let inwardX = 0;
    let inwardZ = 0;
    if (win.wall === 'north') {
      fz = -8.95;
      inwardZ = 1;
    } else if (win.wall === 'south') {
      fz = 8.95;
      inwardZ = -1;
    } else if (win.wall === 'west') {
      fx = -11.95;
      inwardX = 1;
    } else {
      fx = 11.95;
      inwardX = -1;
    }
    if (horizontal) {
      for (const dx of [-0.66, 0.66]) {
        boxMesh(win.x + dx, 0.8, fz, 0.12, 1.86, 0.1, trimMat, { cast: false });
      }
      boxMesh(win.x, 2.55, fz, 1.44, 0.12, 0.1, trimMat, { cast: false });
      boxMesh(win.x, 0.78, fz, 1.44, 0.12, 0.1, trimMat, { cast: false });
      // Ragged curtains flanking the opening.
      for (const dx of [-0.48, 0.48]) {
        boxMesh(win.x + dx, 0.92 + (dx > 0 ? 0.28 : 0.1), fz + inwardZ * 0.05, 0.24, 1.52 - (dx > 0 ? 0.28 : 0.1), 0.035, darkClothMat, { cast: false });
      }
    } else {
      for (const dz of [-0.66, 0.66]) {
        boxMesh(fx, 0.8, win.z + dz, 0.1, 1.86, 0.12, trimMat, { cast: false });
      }
      boxMesh(fx, 2.55, win.z, 0.1, 0.12, 1.44, trimMat, { cast: false });
      boxMesh(fx, 0.78, win.z, 0.1, 0.12, 1.44, trimMat, { cast: false });
      for (const dz of [-0.48, 0.48]) {
        boxMesh(fx + inwardX * 0.05, 0.92 + (dz > 0 ? 0.26 : 0.1), win.z + dz, 0.035, 1.52 - (dz > 0 ? 0.26 : 0.1), 0.24, darkClothMat, { cast: false });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Front door: intact boards and a broken barricade. The doorway always blocks movement.
  // ---------------------------------------------------------------------------
  const doorBox = makeBox(-1.02, 1.02, 0, 2.98, 8.93, 9.18);
  interiorBoxes.push(doorBox);
  raySolids.push({ box: doorBox.clone(), kind: 'wall' });

  const intact = new THREE.Group();
  const broken = new THREE.Group();
  intact.position.set(0, 0, 9.05);
  broken.position.set(0, 0, 9.02);
  scene.add(intact, broken);

  const addDoorPart = (group: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat, rx = 0, ry = 0, rz = 0): void => {
    const m = new THREE.Mesh(autoRoundedBox(w, h, d, 2, 0.16), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = castsShadowAtTier(Math.min(w, h, d), true);
    m.receiveShadow = true;
    group.add(m);
  };
  addDoorPart(intact, 0.95, 2.84, 0.1, -0.48, 1.42, 0, woodMat);
  addDoorPart(intact, 0.95, 2.84, 0.1, 0.48, 1.42, 0, woodMat);
  for (let i = 0; i < 6; i++) {
    addDoorPart(intact, 1.98, 0.15, 0.06, 0, 0.34 + i * 0.46, 0.08, trimMat);
  }
  addDoorPart(intact, 2.08, 0.2, 0.14, 0, 2.88, 0.02, trimMat);
  addDoorPart(intact, 2.08, 0.2, 0.14, 0, 0.06, 0.02, trimMat);
  addDoorPart(intact, 0.13, 0.13, 0.1, 0.18, 1.15, 0.09, ironMat);

  // Broken debris pile that visibly fills the doorway after the boss breaks in.
  addDoorPart(broken, 2.0, 0.16, 0.18, 0, 2.86, 0, darkWoodMat);
  for (let i = 0; i < 10; i++) {
    addDoorPart(
      broken,
      0.28 + (i % 3) * 0.2,
      2.05 + (i % 3) * 0.38,
      0.11,
      -0.9 + (i % 4) * 0.6,
      0.95 + (i % 4) * 0.34,
      0.04 + (i % 2) * 0.12,
      i % 2 === 0 ? woodMat : darkWoodMat,
      (i % 3 === 0 ? 1 : -1) * 0.16,
      0.12 * (i - 4),
      (i % 4 - 1.5) * 0.35,
    );
  }
  addDoorPart(broken, 2.06, 0.32, 0.32, 0, 0.16, 0.1, graveMat);
  broken.visible = false;

  // Thick bevelled door surround, plinth blocks and threshold.
  for (const sx of [-1, 1]) {
    boxMesh(sx * 1.09, 0, 8.96, 0.24, 3.04, 0.3, trimMat, { cast: false });
    boxMesh(sx * 1.09, 0, 8.96, 0.32, 0.26, 0.38, ironMat, { cast: false });
    boxMesh(sx * 1.09, 2.84, 8.96, 0.3, 0.22, 0.34, trimMat, { cast: false });
  }
  boxMesh(0, 3.02, 8.96, 2.52, 0.24, 0.32, trimMat, { cast: false });
  boxMesh(0, 0, 8.82, 2.2, 0.09, 0.38, ironMat, { cast: false });

  // ---------------------------------------------------------------------------
  // Main staircase up and down (ramp collision, visual steps, small landing flush to north wall)
  // ---------------------------------------------------------------------------
  const stairW = SPOOKY_STAIR.maxX - SPOOKY_STAIR.minX;
  const stairRun = SPOOKY_STAIR.rampMaxZ - SPOOKY_STAIR.rampMinZ;
  const rampCenterZ = (SPOOKY_STAIR.rampMinZ + SPOOKY_STAIR.rampMaxZ) / 2;
  const stairRise = SPOOKY_STAIR.topY;
  const rampGeo = makeRampGeo(stairW, stairRun, stairRise);
  addMesh(rampGeo, darkWoodMat, 0, stairRise / 2, rampCenterZ);
  const landingMinZ = SPOOKY_STAIR.landingMinZ;
  const landingMaxZ = SPOOKY_STAIR.landingMaxZ;
  const landingCenterZ = (landingMinZ + landingMaxZ) / 2;
  boxMesh(0, stairRise - 0.14, landingCenterZ, stairW, 0.14, landingMaxZ - landingMinZ, darkWoodMat);
  // Stair treads sitting just above the sloped ramp surface.
  const treadSlope = stairRise / stairRun;
  const treadAngle = Math.atan(treadSlope);
  const treadNormalY = 1 / Math.sqrt(1 + treadSlope * treadSlope);
  const treadNormalZ = treadSlope * treadNormalY;
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8;
    const zLocal = stairRun / 2 - t * stairRun;
    const offset = 0.035 / 2 + 0.003;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW - 0.12, 0.035, 0.1), woodMat);
    tread.rotation.x = treadAngle;
    tread.position.set(
      0,
      stairRise / 2 - treadSlope * zLocal + treadNormalY * offset,
      rampCenterZ + zLocal + treadNormalZ * offset,
    );
    tread.receiveShadow = true;
    scene.add(tread);
  }
  // Side panels for stairs and landing (extended flush to north wall at landingMinZ).
  for (const x of [-2.32, 2.32]) {
    solid(x, 0, rampCenterZ, 0.14, 2.6, stairRun, darkWoodMat, 'wall');
    solid(x, 0, landingCenterZ, 0.14, stairRise + 1.1, landingMaxZ - landingMinZ, darkWoodMat, 'wall');
    boxMesh(x, 2.65, rampCenterZ, 0.22, 0.12, stairRun, trimMat, { cast: false });
    boxMesh(x, stairRise + 1.16, landingCenterZ, 0.22, 0.12, landingMaxZ - landingMinZ, trimMat, { cast: false });
  }
  // Newel posts at the foot of the stairs.
  for (const x of [-2.32, 2.32]) {
    solid(x, 0, SPOOKY_STAIR.rampMaxZ, 0.22, 1.35, 0.22, darkWoodMat, 'crate');
    boxMesh(x, 1.35, SPOOKY_STAIR.rampMaxZ, 0.3, 0.12, 0.3, trimMat, { cast: false });
  }

  // ---------------------------------------------------------------------------
  // Room dressing
  // ---------------------------------------------------------------------------
  // Hall: runner, side furniture, chandelier.
  rug(0, 2.0, 2.7, 9.0);
  solid(3.56, 0, 2.9, 0.55, 1.05, 1.2, darkWoodMat, 'crate');
  solid(-3.56, 0, -2.8, 0.55, 0.9, 1.0, darkWoodMat, 'crate');
  candle(-3.56, 0.95, -3.0);
  candle(-3.56, 0.95, -2.6);
  chandelier(0, HALL_HEIGHT, -1.0, 1.15);
  // Hanging stair lantern.
  addMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6), ironMat, 0, 3.9, -5.3, { cast: false });
  addMesh(new THREE.BoxGeometry(0.28, 0.38, 0.28), emberMat, 0, 3.55, -5.3, { cast: false, receive: false });

  // Dining room (NW).
  rug(-8, -5.6, 4.2, 3.0);
  table(-8, -5.6, 2.8, 1.25, 0.78, clothMat);
  chair(-9.55, -5.6, 0);
  chair(-6.45, -5.6, 0);
  solid(-11.5, 0, -5.5, 0.65, 1.05, 2.0, darkWoodMat, 'crate');
  candle(-8.7, 0.84, -5.6, 0.22);
  candle(-7.3, 0.84, -5.6, 0.22);
  candle(-8.0, 0.84, -5.6, 0.28);
  chandelier(-8, ROOM_HEIGHT, -5.6, 1.05);
  painting(-5.4, 1.9, -8.92, 1.0, 0.8);
  boxMesh(-8.9, 0.9, -5.4, 0.32, 0.04, 0.32, boneMat, { cast: false });
  boxMesh(-7.1, 0.9, -5.9, 0.3, 0.05, 0.3, boneMat, { cast: false });

  // Fireplace room (W middle).
  rug(-8.1, 0.8, 4.2, 2.8);
  // Fireplace body.
  solid(-11.55, 0, 1.6, 0.9, 1.45, 2.0, stoneMat, 'crate');
  boxMesh(-11.1, 0.15, 1.6, 0.06, 0.8, 1.1, emberMat, { cast: false, receive: false });
  boxMesh(-11.43, 0.12, 1.6, 0.7, 1.0, 0.98, pictureMat, { cast: false });
  boxMesh(-10.95, 0.78, 1.6, 0.35, 0.18, 2.3, woodMat);
  boxMesh(-11.5, 1.45, 1.6, 1.2, 0.4, 2.3, stoneMat);
  addMesh(new THREE.ConeGeometry(0.16, 0.52, 5), flameMat, -11.05, 0.48, 1.35, { cast: false, receive: false });
  addMesh(new THREE.ConeGeometry(0.12, 0.38, 5), emberMat, -11.02, 0.35, 1.85, { cast: false, receive: false });
  painting(-11.92, 2.15, 1.6, 1.5, 1.0, Math.PI / 2);
  sofa(-6.25, 0.8, 1.0, 2.0, clothMat);
  candle(-10.95, 1.0, 0.95, 0.18);
  candle(-10.95, 1.0, 2.25, 0.18);

  // Round table room (SW).
  rug(-7.2, 5.1, 4.0, 2.9);
  table(-7.2, 4.8, 1.7, 1.7, 0.78, clothMat);
  chair(-7.2, 5.86, 0);
  chair(-5.63, 4.8, 0);
  solid(-11.45, 0, 7.5, 0.7, 1.1, 1.2, darkWoodMat, 'crate');
  candle(-7.2, 0.85, 4.8, 0.26);
  // Weapon rack on the north wall of the room.
  const rackSW = [-10.35, 0, 3.55, 1.5, 1.35, 0.42] as const;
  solid(rackSW[0], rackSW[1], rackSW[2], rackSW[3], rackSW[4], rackSW[5], darkWoodMat, 'crate');
  for (let i = 0; i < 3; i++) {
    boxMesh(rackSW[0] - 0.45 + i * 0.45, 0.35, 3.82, 0.12, 0.88, 0.06, ironMat, { cast: false });
    boxMesh(rackSW[0] - 0.45 + i * 0.45, 0.48, 3.86, 0.3, 0.1, 0.05, woodMat, { cast: false });
  }
  painting(-8.6, 1.95, 8.92, 1.2, 0.85);

  // Study (NE).
  rug(8, -5.7, 4.0, 3.0);
  solid(10.7, 0, -5.2, 0.95, 0.8, 2.0, darkWoodMat, 'crate');
  boxMesh(10.7, 0.8, -5.2, 1.0, 0.07, 2.06, woodMat);
  chair(9.95, -5.2, 0);
  shelf(10.9, -3.42, 1.4, 0.4, 2.0);
  chair(6.3, -4.4, 0);
  candle(10.35, 0.87, -6.0, 0.24);
  candle(10.35, 0.87, -4.4, 0.24);
  painting(8, 1.9, -8.92, 1.1, 0.8);
  // Weapon rack on the north wall.
  const rackNE = [5.25, 0, -8.72, 1.5, 1.35, 0.42] as const;
  solid(rackNE[0], rackNE[1], rackNE[2], rackNE[3], rackNE[4], rackNE[5], darkWoodMat, 'crate');
  for (let i = 0; i < 3; i++) {
    boxMesh(5.25 - 0.45 + i * 0.45, 0.35, -8.48, 0.12, 0.88, 0.06, ironMat, { cast: false });
    boxMesh(5.25 - 0.45 + i * 0.45, 0.48, -8.44, 0.3, 0.1, 0.05, woodMat, { cast: false });
  }

  // Defensive zone (E middle).
  rug(8, -0.4, 4.2, 3.0);
  solid(6.8, 0, 1.1, 2.0, 0.75, 0.8, darkWoodMat, 'crate');
  boxMesh(6.8, 0.75, 1.1, 2.06, 0.08, 0.86, woodMat);
  chair(6.4, 1.8, 0);
  crate(11.25, 2.2, 0.9);
  crate(5.1, 2.3, 0.8, 0.8);
  painting(8, 1.85, 2.92, 1.1, 0.8);
  candle(5.1, 0.9, 2.3, 0.18);

  // Supply room (SE).
  rug(8, 5.8, 3.2, 2.6);
  shelf(11.45, 3.85, 0.65, 1.3, 2.15);
  shelf(5.0, 8.38, 1.6, 0.34, 2.1);
  crate(5.25, 4.1, 0.9);
  crate(6.25, 4.25, 0.72, 0.72, clothMat);
  crate(5.1, 3.55, 0.65, 0.65);
  // Ammo and medical props on the shelves/crates.
  boxMesh(11.1, 1.55, 3.85, 0.45, 0.3, 0.5, darkClothMat, { cast: false });
  boxMesh(11.1, 1.05, 4.35, 0.45, 0.3, 0.5, clothMat, { cast: false });
  boxMesh(5.25, 0.93, 4.1, 0.55, 0.2, 0.45, emberMat, { cast: false, receive: false });
  boxMesh(5.0, 1.8, 8.15, 0.9, 0.22, 0.18, clothMat, { cast: false });
  boxMesh(5.0, 1.4, 8.15, 0.9, 0.22, 0.18, darkClothMat, { cast: false });
  // Small glowing medkit cross.
  addMesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), flameMat, 8.0, 1.35, 8.75, { cast: false, receive: false });
  addMesh(new THREE.BoxGeometry(0.14, 0.42, 0.06), flameMat, 8.0, 1.35, 8.75, { cast: false, receive: false });

  // Landing storage.
  boxMesh(2.2, 2.05, -8.0, 0.7, 0.85, 0.45, darkWoodMat);
  candle(2.2, 2.9, -8.0, 0.2);

  // ---------------------------------------------------------------------------
  // Front porch and exterior dressing
  // ---------------------------------------------------------------------------
  boxMesh(0, -0.04, 10.9, 5.2, 0.12, 3.2, woodMat);
  boxMesh(0, -0.14, 12.55, 5.0, 0.12, 0.6, woodMat);
  boxMesh(0, -0.24, 13.1, 4.4, 0.12, 0.6, woodMat);
  for (const x of [-2.35, 2.35]) {
    boxMesh(x, 0.05, 12.2, 0.2, 2.75, 0.2, darkWoodMat);
    boxMesh(x, 2.72, 12.2, 0.34, 0.18, 0.34, trimMat);
  }
  boxMesh(0, 2.8, 10.9, 5.6, 0.16, 3.4, roofMat);
  boxMesh(0, 2.96, 10.9, 5.7, 0.14, 3.5, graveMat);

  // Tombstones in the graveyard.
  const stones: Array<[number, number, number]> = [
    [-13.5, -12.6, 0.1],
    [-10.0, -13.4, -0.2],
    [-5.6, -12.8, 0.15],
    [1.8, -13.6, -0.1],
    [10.6, -12.6, 0.2],
    [14.4, -9.6, -0.15],
    [14.5, -5.3, 0.1],
    [-14.8, -6.0, 0.25],
    [-14.9, 3.3, -0.2],
    [-15.2, 9.6, 0.1],
    [12.6, 10.6, -0.15],
    [5.6, 13.5, 0.2],
    [-4.8, 13.2, 0.05],
    [14.4, 3.6, 0.1],
  ];
  for (const [x, z, ry] of stones) tombstone(x, z, ry);

  // Stones flanking each window so the grave-filled yard reads from inside the rooms.
  const windowStones: Array<[number, number, number]> = [
    [-7.2, -12.9, 0.1],
    [-9.0, -12.3, -0.15],
    [8.8, -13.0, -0.1],
    [7.0, -12.2, 0.2],
    [-7.0, 13.0, 0.1],
    [-9.0, 12.4, -0.1],
    [8.8, 12.9, -0.1],
    [7.0, 12.3, 0.15],
    [-13.7, -0.3, 0.2],
    [-13.4, -2.2, -0.2],
    [-13.7, 6.7, -0.15],
    [-13.5, 4.7, 0.2],
    [13.7, -0.4, -0.2],
    [13.4, -2.3, 0.15],
    [13.7, 6.8, 0.2],
    [13.5, 4.8, -0.2],
  ];
  for (const [x, z, ry] of windowStones) tombstone(x, z, ry);

  // Dead trees around the yard. All outside the house.
  deadTree(-15.1, 14.2, 1.0);
  deadTree(14.8, -13.8, 0.9);
  deadTree(-15.6, -10.6, 1.1);
  deadTree(14.9, 13.6, 1.05);
  deadTree(-4.8, -14.6, 0.85);

  // A few loose exterior props so the yard reads as abandoned.
  barrel(15.5, 7.5, 0.95);
  crate(15.4, 9.2, 0.8, 0.8);
  boxMesh(-15.6, 0, 1.7, 1.2, 1.0, 0.8, darkWoodMat);

  // Fog will hide the yard edge; keep stars/moon subtle.
  const starsGeo = new THREE.BufferGeometry();
  const starPositions: number[] = [];
  for (let i = 0; i < 160; i++) {
    const a = rng() * Math.PI * 2;
    const y = 8 + rng() * 40;
    const r = 40 + rng() * 20;
    starPositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starsMat = track(new THREE.PointsMaterial({ color: '#cdd8f4', size: 0.32, sizeAttenuation: true, transparent: true, opacity: 0.65, depthWrite: false, fog: false }));
  const stars = new THREE.Points(starsGeo, starsMat);
  scene.add(stars);

  // Statically batch all non-moving architecture, furniture, and yard props by material.
  mergeGroupByMaterial(scene, { exclude: new Set<THREE.Object3D>([intact, broken]) });

  // Mention spookyGroundHeightAt is the canonical movement height.
  void spookyGroundHeightAt;

  return { frontDoor: { intact, broken } };
}
