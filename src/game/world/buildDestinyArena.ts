import * as THREE from 'three';
import { canvasTexture, mulberry32, standardMaterial } from '../artKit';
import { mergeGroupByMaterial } from '../meshBatch';
import { autoRoundedBox, castsShadowAtTier } from '../geometryKit';
import { makeBumpMapFromTexture } from '../artKit';
import { makeBox } from '../physics';
import type { RaySolid } from './buildItalianTown';
import {
  DESTINY_GATE,
  DESTINY_HALF,
  DESTINY_L_WALLS,
  DESTINY_PYLONS,
  DESTINY_RAISED_HEIGHT,
  DESTINY_RAISED_PLATFORMS,
} from './destinyArenaData';

export interface DestinyArenaBuildResult {
  gateBarrier: THREE.Mesh;
  gateBarrierMat: THREE.MeshBasicMaterial;
  conduitMat: THREE.MeshStandardMaterial;
  prismGroups: THREE.Group[];
  debrisGroup: THREE.Group;
  brazierLights: THREE.PointLight[];
  sky: THREE.Mesh;
  stars: THREE.Points;
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 topColor;
uniform vec3 midColor;
uniform vec3 bottomColor;
void main() {
  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(bottomColor, midColor, smoothstep(0.05, 0.52, h));
  c = mix(c, topColor, smoothstep(0.5, 0.95, h));
  float band = 0.035 * sin(vDir.x * 7.0 + vDir.z * 5.0) * smoothstep(0.2, 0.7, h);
  gl_FragColor = vec4(c + band * vec3(0.35, 0.5, 0.65), 1.0);
}
`;

export function buildDestinyArena(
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
): DestinyArenaBuildResult {
  scene.background = new THREE.Color('#586d82');
  scene.fog = new THREE.FogExp2(0x586d82, 0.014);

  const rng = mulberry32(0xde57a17);

  // ---------------------------------------------------------------------------
  // Voxel stone textures & materials
  // ---------------------------------------------------------------------------
  const stoneTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = '#414c57';
      ctx.fillRect(0, 0, w, h);
      const tiles = 8;
      const cell = w / tiles;
      const palette = ['#5a6774', '#4c5865', '#667481', '#44505c', '#52606d', '#6f7d8a'];
      for (let row = 0; row < tiles; row++) {
        for (let col = 0; col < tiles; col++) {
          const x = col * cell;
          const y = row * cell;
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
          ctx.fillStyle = 'rgba(12,18,25,0.55)';
          ctx.fillRect(x, y, cell, 2);
          ctx.fillRect(x, y, 2, cell);
          ctx.fillStyle = 'rgba(190,214,232,0.22)';
          ctx.fillRect(x + 3, y + 3, cell - 6, 2);
          if (rng() < 0.35) {
            ctx.fillStyle = 'rgba(15,22,30,0.4)';
            ctx.fillRect(x + 8 + rng() * 10, y + 8 + rng() * 12, 2, 6 + rng() * 10);
          }
          if (rng() < 0.12) {
            ctx.fillStyle = 'rgba(78,116,128,0.45)';
            ctx.fillRect(x + 6 + rng() * 14, y + 6 + rng() * 14, 5, 4);
          }
        }
      }
    },
    { repeat: [4, 4] },
  );

  const wallTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = '#2d3945';
      ctx.fillRect(0, 0, w, h);
      const rows = 6;
      const rowH = h / rows;
      for (let row = 0; row < rows; row++) {
        const y = row * rowH;
        const offset = row % 2 === 0 ? 0 : -30;
        for (let col = 0; col < 5; col++) {
          const x = col * 64 + offset + rng() * 6;
          ctx.fillStyle = ['#556575', '#485765', '#617282', '#3f4d5b'][Math.floor(rng() * 4)];
          ctx.fillRect(x + 2, y + 2, 58, rowH - 4);
          ctx.fillStyle = 'rgba(12,18,25,0.6)';
          ctx.fillRect(x, y, 60, 2);
          ctx.fillRect(x, y, 2, rowH);
        }
      }
    },
    { repeat: [2, 1] },
  );

  const rockMat = track(standardMaterial('#38434e', { roughness: 0.95 }));
  const stoneBump = makeBumpMapFromTexture(stoneTex, 1.5, 1, 'primary');
  const wallBump = makeBumpMapFromTexture(wallTex, 1.55, 1, 'secondary');
  const stoneMat = track(standardMaterial('#92a0ad', { map: stoneTex, bumpMap: stoneBump ?? undefined, bumpScale: 0.03, roughness: 0.8, metalness: 0.22 }));
  const wallMat = track(standardMaterial('#7f8d9a', { map: wallTex, bumpMap: wallBump ?? undefined, bumpScale: 0.03, roughness: 0.82, metalness: 0.2 }));
  const darkStoneMat = track(standardMaterial('#4d5a67', { map: wallTex, bumpMap: wallBump ?? undefined, bumpScale: 0.03, roughness: 0.86, metalness: 0.22 }));
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: '#aab7c4',
      emissive: new THREE.Color('#4fe3ff'),
      emissiveIntensity: 0.75,
      roughness: 0.32,
      metalness: 0.45,
    }),
  );
  const conduitMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5ee7ff',
      emissive: new THREE.Color('#3fc7e0'),
      emissiveIntensity: 1.2,
      roughness: 0.35,
      metalness: 0.35,
    }),
  );
  const prismMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8fe9ff',
      emissive: new THREE.Color('#4fe3ff'),
      emissiveIntensity: 1.5,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.95,
    }),
  );
  conduitMat.userData.destinyConduit = true;
  prismMat.userData.destinyConduit = true;
  const flameMat = track(new THREE.MeshBasicMaterial({ color: '#ff9f38', toneMapped: false }));
  const barrierMat = track(
    new THREE.MeshBasicMaterial({
      color: '#ff9f38',
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const runeMat = track(
    new THREE.MeshBasicMaterial({ color: '#5ff3d0', toneMapped: false, transparent: true, opacity: 0.75 }),
  );

  // ---------------------------------------------------------------------------
  // Lighting
  // ---------------------------------------------------------------------------
  scene.add(new THREE.AmbientLight('#9fb6cc', 0.5));
  scene.add(new THREE.HemisphereLight('#8da9c4', '#46545f', 0.95));
  const starlight = new THREE.DirectionalLight('#fff2dc', 2.7);
  starlight.position.set(16, 32, -14);
  starlight.target.position.set(0, 0, 0);
  starlight.castShadow = true;
  starlight.shadow.mapSize.set(2048, 2048);
  const cam = starlight.shadow.camera;
  cam.left = -22;
  cam.right = 22;
  cam.top = 22;
  cam.bottom = -22;
  cam.near = 1;
  cam.far = 80;
  starlight.shadow.bias = -0.0005;
  starlight.shadow.normalBias = 0.02;
  scene.add(starlight, starlight.target);
  const warmFill = new THREE.DirectionalLight('#5e88b0', 0.38);
  warmFill.position.set(-14, 12, 18);
  scene.add(warmFill);

  const brazierLights: THREE.PointLight[] = [];
  const addBrazier = (x: number, y: number, z: number, scale = 1, withLight = true) => {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42 * scale, 0.28 * scale, 0.34 * scale, 6),
      darkStoneMat,
    );
    bowl.position.set(x, y, z);
    bowl.castShadow = true;
    scene.add(bowl);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26 * scale, 0.72 * scale, 5),
      flameMat,
    );
    flame.position.set(x, y + 0.48 * scale, z);
    scene.add(flame);
    if (withLight) {
      const light = new THREE.PointLight('#ff9a3c', 4.5, 9, 2);
      light.position.set(x, y + 0.7 * scale, z);
      scene.add(light);
      brazierLights.push(light);
    }
  };

  // ---------------------------------------------------------------------------
  // Nebula sky, stars & floating rubble
  // ---------------------------------------------------------------------------
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#182433') },
        midColor: { value: new THREE.Color('#2b3d4f') },
        bottomColor: { value: new THREE.Color('#586d82') },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    }),
  );
  const sky = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 12), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);

  const starPositions: number[] = [];
  for (let i = 0; i < 520; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(1 - rng() * 1.5);
    const r = 90 + rng() * 110;
    starPositions.push(
      Math.sin(phi) * Math.cos(theta) * r,
      Math.cos(phi) * r + 18,
      Math.sin(phi) * Math.sin(theta) * r,
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starMat = track(
    new THREE.PointsMaterial({
      color: '#e6dcff',
      size: 0.9,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
    }),
  );
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  scene.add(stars);

  const debrisGroup = new THREE.Group();
  debrisGroup.name = 'DestinyFloatingRubble';
  const debrisData: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; spin: number }> = [];
  for (let i = 0; i < 22; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 19 + rng() * 11;
    const size = 0.5 + rng() * 1.5;
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(size, 0),
      rng() < 0.45 ? rockMat : darkStoneMat,
    );
    mesh.position.set(Math.cos(angle) * radius, -5 + rng() * 15, Math.sin(angle) * radius);
    mesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    debrisGroup.add(mesh);
    debrisData.push({ mesh, baseY: mesh.position.y, phase: rng() * 10, spin: 0.05 + rng() * 0.16 });
  }
  debrisGroup.userData.debris = debrisData;
  scene.add(debrisGroup);

  // ---------------------------------------------------------------------------
  // Main floating platform, bridge, cliff underside
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(
    autoRoundedBox(DESTINY_HALF * 2, 0.24, DESTINY_HALF * 2, 2, 0.16),
    stoneMat,
  );
  floor.position.set(0, -0.12, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  const base = new THREE.Mesh(
    autoRoundedBox(DESTINY_HALF * 2 - 1.2, 1.8, DESTINY_HALF * 2 - 1.2, 2, 0.1),
    rockMat,
  );
  base.position.set(0, -1.1, 0);
  scene.add(base);

  // Jagged underside chunks.
  for (let i = 0; i < 16; i++) {
    const x = (rng() - 0.5) * 27;
    const z = (rng() - 0.5) * 27;
    const w = 1.2 + rng() * 2.2;
    const h = 1.4 + rng() * 3.4;
    const chunk = new THREE.Mesh(autoRoundedBox(w, h, w * (0.7 + rng() * 0.7), 2, 0.16), rockMat);
    chunk.position.set(x, -2.2 - h / 2, z);
    chunk.rotation.y = rng() * 1.5;
    scene.add(chunk);
  }

  const bridge = DESTINY_GATE.bridge;
  const bridgeWidth = bridge.maxX - bridge.minX;
  const bridgeDepth = bridge.maxZ - bridge.minZ;
  const bridgeCx = (bridge.minX + bridge.maxX) / 2;
  const bridgeCz = (bridge.minZ + bridge.maxZ) / 2;
  const bridgeMesh = new THREE.Mesh(
    autoRoundedBox(bridgeWidth, 0.32, bridgeDepth, 2, 0.14),
    stoneMat,
  );
  bridgeMesh.position.set(bridgeCx, -0.16, bridgeCz);
  bridgeMesh.receiveShadow = true;
  scene.add(bridgeMesh);
  const bridgeUnder = new THREE.Mesh(
    autoRoundedBox(bridgeWidth - 0.5, 1.3, bridgeDepth - 0.6, 2, 0.12),
    rockMat,
  );
  bridgeUnder.position.set(bridgeCx, -1.0, bridgeCz);
  scene.add(bridgeUnder);

  // Helpers for collision boxes.
  const addBoxCollider = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    kind: SurfaceKindLocal,
    opts: { ray?: boolean; boundary?: boolean; fullHeight?: boolean } = {},
  ) => {
    const minX = cx - sx / 2;
    const maxX = cx + sx / 2;
    const minZ = cz - sz / 2;
    const maxZ = cz + sz / 2;
    const box = makeBox(minX, maxX, cy - sy / 2, cy + sy / 2, minZ, maxZ);
    interiorBoxes.push(box);
    if (opts.boundary) {
      boundaryBoxes.push(
        opts.fullHeight
          ? makeBox(minX, maxX, 0, 4.5, minZ, maxZ)
          : box.clone(),
      );
    }
    if (opts.ray !== false) {
      raySolids.push({ box: opts.fullHeight ? makeBox(minX, maxX, 0, sy, minZ, maxZ) : box, kind });
    }
    return box;
  };

  const addWallMesh = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    collider = true,
    kind: SurfaceKindLocal = 'wall',
  ) => {
    const mesh = new THREE.Mesh(autoRoundedBox(sx, sy, sz, 2, 0.12), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = castsShadowAtTier(Math.min(sx, sy, sz), true);
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (collider) addBoxCollider(cx, cy, cz, sx, sy, sz, kind);
    return mesh;
  };

  // ---------------------------------------------------------------------------
  // Broken perimeter parapet + invisible fall barriers (except the gate opening)
  // ---------------------------------------------------------------------------
  const addParapetRun = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const segments = Math.max(1, Math.round(length / 2));
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const cx = x1 + (x2 - x1) * ((t0 + t1) / 2);
      const cz = z1 + (z2 - z1) * ((t0 + t1) / 2);
      const segLen = length / segments;
      const h = 0.7 + rng() * 0.55;
      const sx = alongX ? segLen : 0.55;
      const sz = alongX ? 0.55 : segLen;
      const mesh = new THREE.Mesh(autoRoundedBox(sx, h, sz, 2, 0.12), i % 5 === 0 ? darkStoneMat : wallMat);
      mesh.position.set(cx, h / 2, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (rng() < 0.4) {
        const cap = new THREE.Mesh(
          autoRoundedBox(alongX ? segLen * 0.5 : 0.62, 0.28, alongX ? 0.62 : segLen * 0.5, 2, 0.16),
          darkStoneMat,
        );
        cap.position.set(
          cx + (rng() - 0.5) * (alongX ? segLen * 0.25 : 0),
          h + 0.12,
          cz + (rng() - 0.5) * (alongX ? 0 : segLen * 0.25),
        );
        scene.add(cap);
      }
      // Full-height player/nav barrier; bullets only stop at the actual parapet height.
      const box = makeBox(
        cx - sx / 2,
        cx + sx / 2,
        0,
        4.2,
        cz - sz / 2,
        cz + sz / 2,
      );
      interiorBoxes.push(box);
      boundaryBoxes.push(box);
      raySolids.push({
        box: makeBox(cx - sx / 2, cx + sx / 2, 0, h, cz - sz / 2, cz + sz / 2),
        kind: 'wall',
      });
    }
  };

  const H = DESTINY_HALF;
  // South edge (z = +H), leaving the entrance gate opening at x [-14,-10].
  addParapetRun(-H, H, DESTINY_GATE.minX - 0.35, H);
  addParapetRun(DESTINY_GATE.maxX + 0.35, H, H, H);
  // North, west, east edges.
  addParapetRun(-H, -H, H, -H);
  addParapetRun(-H, -H, -H, H);
  addParapetRun(H, -H, H, H);

  // Bridge railings + back stop.
  for (const side of [bridge.minX, bridge.maxX]) {
    const rail = new THREE.Mesh(autoRoundedBox(0.28, 0.85, bridgeDepth, 2, 0.16), wallMat);
    rail.position.set(side, 0.425, bridgeCz);
    rail.castShadow = true;
    scene.add(rail);
    addBoxCollider(side, 2.0, bridgeCz, 0.28, 4.0, bridgeDepth, 'wall', { boundary: true, fullHeight: true });
  }
  const bridgeStop = new THREE.Mesh(autoRoundedBox(bridgeWidth, 1.2, 0.35, 2, 0.14), wallMat);
  bridgeStop.position.set(bridgeCx, 0.6, bridge.maxZ + 0.15);
  scene.add(bridgeStop);
  addBoxCollider(bridgeCx, 2.0, bridge.maxZ + 0.15, bridgeWidth, 4.0, 0.35, 'wall', {
    boundary: true,
    fullHeight: true,
  });

  // ---------------------------------------------------------------------------
  // Entrance gate arch, braziers, temporary energy barrier & sealed exit arch
  // ---------------------------------------------------------------------------
  const gateZ = DESTINY_GATE.z;
  for (const x of [DESTINY_GATE.minX - 0.45, DESTINY_GATE.maxX + 0.45]) {
    addWallMesh(x, 2.1, gateZ + 0.2, 0.9, 4.2, 0.95, wallMat, true, 'wall');
    addWallMesh(x, 0.22, gateZ + 0.2, 1.14, 0.44, 1.18, darkStoneMat, false);
    addWallMesh(x, 4.25, gateZ + 0.2, 1.15, 0.35, 1.15, darkStoneMat, false);
    addBrazier(x, 4.7, gateZ + 0.2, 0.95, true);
  }
  addWallMesh((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 4.45, gateZ + 0.2, 6.2, 0.55, 1.0, darkStoneMat, false);
  addWallMesh((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 4.82, gateZ + 0.2, 4.4, 0.3, 1.15, wallMat, false);

  const gateBarrier = new THREE.Mesh(
    new THREE.PlaneGeometry(DESTINY_GATE.maxX - DESTINY_GATE.minX - 0.2, 3.6),
    barrierMat,
  );
  gateBarrier.position.set((DESTINY_GATE.minX + DESTINY_GATE.maxX) / 2, 1.9, gateZ - 0.05);
  gateBarrier.visible = false;
  gateBarrier.renderOrder = 4;
  scene.add(gateBarrier);

  // Decorative sealed exit arch (bottom-right / south-east corner).
  const exitX = 12.2;
  for (const x of [exitX - 1.45, exitX + 1.45]) {
    addWallMesh(x, 1.75, gateZ - 0.42, 0.62, 3.5, 0.7, darkStoneMat, true, 'wall');
    addWallMesh(x, 0.16, gateZ - 0.42, 0.78, 0.32, 0.86, wallMat, false);
    addWallMesh(x, 3.42, gateZ - 0.42, 0.74, 0.26, 0.82, wallMat, false);
  }
  addWallMesh(exitX, 3.7, gateZ - 0.42, 4.1, 0.55, 0.85, wallMat, false);
  addWallMesh(exitX, 3.94, gateZ - 0.42, 0.72, 0.42, 0.95, darkStoneMat, false);
  addWallMesh(exitX, 1.65, gateZ - 0.13, 2.42, 3.3, 0.16, darkStoneMat, false);
  const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.15), runeMat);
  exitDoor.position.set(exitX, 1.65, gateZ - 0.08);
  scene.add(exitDoor);

  // ---------------------------------------------------------------------------
  // Central octagonal light array + cross conduits
  // ---------------------------------------------------------------------------
  const octagon = new THREE.Mesh(
    new THREE.CylinderGeometry(5.4, 5.4, 0.08, 16),
    darkStoneMat,
  );
  octagon.position.set(0, 0.04, 0);
  octagon.receiveShadow = true;
  scene.add(octagon);
  const innerOct = new THREE.Mesh(
    new THREE.CylinderGeometry(2.7, 2.7, 0.1, 16),
    goldMat,
  );
  innerOct.position.set(0, 0.006, 0);
  innerOct.scale.set(1, 0.02, 1);
  innerOct.receiveShadow = true;
  scene.add(innerOct);

  const ring = new THREE.Mesh(new THREE.RingGeometry(4.55, 5.15, 8), goldMat);
  ring.rotation.x = -Math.PI / 2;
  ring.rotation.z = Math.PI / 8;
  ring.position.y = 0.09;
  scene.add(ring);

  for (const angle of [0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 10.4), goldMat);
    spoke.rotation.y = angle;
    spoke.position.set(0, 0.085, 0);
    scene.add(spoke);
  }

  for (const dir of [
    { x: 1, z: 0, len: 9 },
    { x: -1, z: 0, len: 9 },
    { x: 0, z: 1, len: 9 },
    { x: 0, z: -1, len: 9 },
  ]) {
    const conduit = new THREE.Mesh(
      new THREE.BoxGeometry(dir.x !== 0 ? dir.len : 0.5, 0.045, dir.z !== 0 ? dir.len : 0.5),
      conduitMat,
    );
    conduit.position.set((dir.x * dir.len) / 2, 0.1, (dir.z * dir.len) / 2);
    scene.add(conduit);
  }

  // ---------------------------------------------------------------------------
  // Energy prism pylons (4 cardinal points)
  // ---------------------------------------------------------------------------
  const prismGroups: THREE.Group[] = [];
  for (const pylon of DESTINY_PYLONS) {
    addWallMesh(pylon.x, 0.36, pylon.z, 1.3, 0.72, 1.3, wallMat, true, 'pillar');
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.42), goldMat);
    trim.position.set(pylon.x, 0.74, pylon.z);
    scene.add(trim);
    const group = new THREE.Group();
    group.position.set(pylon.x, 1.5, pylon.z);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), prismMat);
    crystal.scale.set(0.85, 1.7, 0.85);
    crystal.castShadow = true;
    group.add(crystal);
    scene.add(group);
    prismGroups.push(group);
  }

  // ---------------------------------------------------------------------------
  // Four L-shaped broken low walls
  // ---------------------------------------------------------------------------
  const L_HEIGHT = 1.15;
  for (const wall of DESTINY_L_WALLS) {
    const horizontal = new THREE.Mesh(
      autoRoundedBox(3.2, L_HEIGHT, 0.55, 2, 0.1),
      wallMat,
    );
    horizontal.position.set(wall.x, L_HEIGHT / 2, wall.z);
    horizontal.castShadow = true;
    horizontal.receiveShadow = true;
    scene.add(horizontal);
    addBoxCollider(wall.x, L_HEIGHT / 2, wall.z, 3.2, L_HEIGHT, 0.55, 'wall');

    const vx = wall.x + wall.sx * 1.325;
    const vz = wall.z + wall.sz * 1.0;
    const vertical = new THREE.Mesh(
      autoRoundedBox(0.55, L_HEIGHT, 2.55, 2, 0.1),
      wallMat,
    );
    vertical.position.set(vx, L_HEIGHT / 2, vz);
    vertical.castShadow = true;
    vertical.receiveShadow = true;
    scene.add(vertical);
    addBoxCollider(vx, L_HEIGHT / 2, vz, 0.55, L_HEIGHT, 2.55, 'wall');

    // Broken cap stones.
    const cap = new THREE.Mesh(autoRoundedBox(0.9, 0.22, 0.72, 2, 0.14), darkStoneMat);
    cap.position.set(vx, L_HEIGHT + 0.08, vz - wall.sz * 0.4);
    cap.rotation.y = rng() * 0.4;
    scene.add(cap);
  }

  // ---------------------------------------------------------------------------
  // Scattered broken pillars
  // ---------------------------------------------------------------------------
  const pillarSpots: Array<[number, number, number]> = [
    [-13.4, 11.2, 2.7],
    [13.4, 11.2, 3.1],
    [-12.9, -1.7, 2.4],
    [12.9, -1.7, 2.8],
    [-4.6, 13.4, 2.2],
    [4.6, 13.4, 2.5],
  ];
  for (const [x, z, h] of pillarSpots) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, h, 16), wallMat);
    shaft.position.set(x, h / 2, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    scene.add(shaft);
    const brokenCap = new THREE.Mesh(autoRoundedBox(0.95, 0.28, 0.85, 2, 0.14), darkStoneMat);
    brokenCap.position.set(x + 0.12, h + 0.08, z - 0.08);
    brokenCap.rotation.set(0.18, rng() * 1.2, 0.22);
    scene.add(brokenCap);
    addBoxCollider(x, h / 2, z, 1.15, h, 1.15, 'pillar');
  }

  // ---------------------------------------------------------------------------
  // Upper-left / upper-right raised platforms with broad stairs
  // ---------------------------------------------------------------------------
  for (const platform of DESTINY_RAISED_PLATFORMS) {
    const width = platform.maxX - platform.minX;
    const depth = platform.maxZ - platform.minZ;
    const cx = (platform.minX + platform.maxX) / 2;
    const cz = (platform.minZ + platform.maxZ) / 2;
    const slab = new THREE.Mesh(
      autoRoundedBox(width, DESTINY_RAISED_HEIGHT, depth, 2, 0.1),
      stoneMat,
    );
    slab.position.set(cx, DESTINY_RAISED_HEIGHT / 2, cz);
    slab.castShadow = true;
    slab.receiveShadow = true;
    scene.add(slab);
    raySolids.push({
      box: makeBox(
        platform.minX,
        platform.maxX,
        0,
        DESTINY_RAISED_HEIGHT,
        platform.minZ,
        platform.maxZ,
      ),
      kind: 'platform',
    });
    const rim = new THREE.Mesh(
      autoRoundedBox(width + 0.28, 0.24, depth + 0.28, 2, 0.14),
      darkStoneMat,
    );
    rim.position.set(cx, DESTINY_RAISED_HEIGHT + 0.02, cz);
    scene.add(rim);

    const ramp = platform.ramp;
    const rampW = ramp.maxX - ramp.minX;
    const rampRun = ramp.maxZ - ramp.minZ;
    const rampCx = (ramp.minX + ramp.maxX) / 2;
    const rampCz = (ramp.minZ + ramp.maxZ) / 2;
    // Omit the high cap: it is flush with the platform slab's front wall.
    const rampGeo = makeRampGeo(rampW, rampRun, DESTINY_RAISED_HEIGHT, false);
    const rampMesh = new THREE.Mesh(rampGeo, darkStoneMat);
    rampMesh.position.set(rampCx, DESTINY_RAISED_HEIGHT / 2, rampCz);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    scene.add(rampMesh);

    // Sloped gold step strips sit slightly above the ramp surface to avoid intersections.
    const slope = DESTINY_RAISED_HEIGHT / rampRun;
    const slopeAngle = Math.atan(slope);
    const normalY = 1 / Math.sqrt(1 + slope * slope);
    const normalZ = slope * normalY;
    const steps = 9;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const zLocal = rampRun / 2 - t * rampRun;
      const offset = 0.04 / 2 + 0.004;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(rampW - 0.12, 0.04, 0.12), goldMat);
      strip.rotation.x = slopeAngle;
      strip.position.set(
        0,
        -slope * zLocal + normalY * offset,
        zLocal + normalZ * offset,
      );
      strip.receiveShadow = true;
      rampMesh.add(strip);
    }
  }

  // Two braziers on the upper-right platform.
  // Emissive flames only (no PointLights) to keep mobile PBR shading cheap.
  addBrazier(9.2, DESTINY_RAISED_HEIGHT + 0.12, -14.2, 1.0, false);
  addBrazier(13.8, DESTINY_RAISED_HEIGHT + 0.12, -14.2, 1.0, false);

  // Decorative north arch on the upper-left platform (backup gate from the map spec).
  const northArchX = -11.5;
  const northArchZ = -14.1;
  for (const x of [northArchX - 1.55, northArchX + 1.55]) {
    addWallMesh(
      x,
      DESTINY_RAISED_HEIGHT + 1.55,
      northArchZ,
      0.55,
      3.1,
      0.55,
      darkStoneMat,
      true,
      'pillar',
    );
    addWallMesh(
      x,
      DESTINY_RAISED_HEIGHT + 3.15,
      northArchZ,
      0.75,
      0.24,
      0.75,
      goldMat,
      false,
    );
  }
  addWallMesh(
    northArchX,
    DESTINY_RAISED_HEIGHT + 3.35,
    northArchZ,
    4.1,
    0.5,
    0.68,
    darkStoneMat,
    false,
  );
  const northRune = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.7), runeMat);
  northRune.position.set(northArchX, DESTINY_RAISED_HEIGHT + 1.45, northArchZ - 0.05);
  scene.add(northRune);

  // Statues flanking the gate bridge back stop.
  for (const x of [bridgeCx - 2.0, bridgeCx + 2.0]) {
    addWallMesh(x, 1.4, bridge.maxZ - 0.5, 0.8, 2.8, 0.8, darkStoneMat, false);
    addWallMesh(x, 2.95, bridge.maxZ - 0.5, 1.05, 0.3, 1.05, goldMat, false);
  }

  // Statically batch architecture by material.
  const dynamicSet = new Set<THREE.Object3D>([
    sky,
    stars,
    debrisGroup,
    gateBarrier,
    exitDoor,
    ...prismGroups,
  ]);
  mergeGroupByMaterial(scene, { exclude: dynamicSet });

  return {
    gateBarrier,
    gateBarrierMat: barrierMat,
    conduitMat,
    prismGroups,
    debrisGroup,
    brazierLights,
    sky,
    stars,
  };
}

type SurfaceKindLocal = 'wall' | 'pillar' | 'platform' | 'floor' | 'ramp';
