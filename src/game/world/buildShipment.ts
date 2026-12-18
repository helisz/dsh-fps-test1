import * as THREE from 'three';
import {
  canvasTexture,
  makeCrateTexture,
  metalMaterial,
  mulberry32,
  standardMaterial,
} from '../artKit';
import { makeBox } from '../physics';
import type { RaySolid } from './buildItalianTown';
import {
  SHIPMENT_BARRELS,
  SHIPMENT_CONTAINERS,
  SHIPMENT_CRATES,
  SHIPMENT_DEBRIS,
  SHIPMENT_DECK_HALF,
  SHIPMENT_HALF_X,
  SHIPMENT_HALF_Z,
  SHIPMENT_NE_ANNEX,
  SHIPMENT_ROOF_THICKNESS,
  SHIPMENT_WALL_HEIGHT,
  SHIPMENT_WALL_THICKNESS,
  shipmentCollisionBoxes,
  shipmentContainerTotalHeight,
  type ShipmentContainerDef,
  type ShipmentSkin,
} from './shipmentData';

const DEG = Math.PI / 180;

function makeContainerTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#c6d2db';
      ctx.fillRect(0, 0, w, h);
      const ribs = 24;
      for (let i = 0; i < ribs; i++) {
        const x = (i / ribs) * w;
        const sx = w / ribs;
        ctx.fillStyle = i % 2 === 0 ? '#eef5f9' : '#9eacb8';
        ctx.fillRect(x + 1, 0, sx - 2, h);
        ctx.fillStyle = 'rgba(20,42,60,0.22)';
        ctx.fillRect(x, 0, 1.5, h);
      }
      ctx.fillStyle = 'rgba(20,42,60,0.25)';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
      const rng = mulberry32(9127);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(rng() * w, rng() * h, 10 + rng() * 30, 2 + rng() * 4);
      }
    },
    { srgb: true },
  );
}

function makeDeckTexture(): THREE.CanvasTexture {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = mulberry32(7741);
      ctx.fillStyle = '#6c8799';
      ctx.fillRect(0, 0, w, h);
      const plates = 8;
      const cell = w / plates;
      for (let y = 0; y < plates; y++) {
        for (let x = 0; x < plates; x++) {
          const shade = 0.88 + rng() * 0.18;
          ctx.fillStyle = `rgba(${Math.round(108 * shade)}, ${Math.round(136 * shade)}, ${Math.round(156 * shade)}, 1)`;
          ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
          ctx.strokeStyle = 'rgba(20,36,50,0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
          ctx.fillStyle = 'rgba(18,35,50,0.45)';
          for (const [dx, dy] of [
            [8, 8],
            [cell - 10, 8],
            [8, cell - 10],
            [cell - 10, cell - 10],
          ]) {
            ctx.beginPath();
            ctx.arc(x * cell + dx, y * cell + dy, 2, 0, Math.PI * 2);
            ctx.fill();
          }
          if (rng() < 0.55) {
            ctx.fillStyle = 'rgba(235,247,255,0.55)';
            ctx.beginPath();
            ctx.ellipse(
              x * cell + cell * (0.25 + rng() * 0.5),
              y * cell + cell * (0.25 + rng() * 0.5),
              cell * (0.12 + rng() * 0.22),
              cell * (0.06 + rng() * 0.12),
              rng() * Math.PI,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        }
      }
      // Faint lane lines running along the deck.
      ctx.strokeStyle = 'rgba(255,214,107,0.18)';
      ctx.lineWidth = 5;
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    },
    { repeat: [4, 4] },
  );
}

function addBox(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildShipment(
  scene: THREE.Scene,
  interiorBoxes: THREE.Box3[],
  raySolids: RaySolid[],
  boundaryBoxes: THREE.Box3[],
  track: <T extends THREE.Material>(mat: T) => T,
): void {
  scene.background = new THREE.Color(0x4a6b8a);
  scene.fog = new THREE.FogExp2(0x4a6b8a, 0.015);

  // -------------------------------------------------------------------------
  // Materials
  // -------------------------------------------------------------------------
  const containerTex = makeContainerTexture();
  containerTex.userData.keep = true;
  const deckTex = makeDeckTexture();
  deckTex.userData.keep = true;
  const crateTex = makeCrateTexture();
  crateTex.userData.keep = true;

  const containerMats: Record<
    ShipmentSkin,
    { closed: THREE.Material; open: THREE.Material; dark: THREE.Material }
  > = {
    blue: {
      closed: track(
        standardMaterial('#2f93c4', {
          map: containerTex,
          roughness: 0.88,
          metalness: 0,
        }),
      ),
      open: track(
        standardMaterial('#356c8a', {
          map: containerTex,
          roughness: 0.9,
          metalness: 0,
        }),
      ),
      dark: track(
        standardMaterial('#27465b', {
          map: containerTex,
          roughness: 0.92,
          metalness: 0,
        }),
      ),
    },
    red: {
      closed: track(
        standardMaterial('#c0463e', {
          map: containerTex,
          roughness: 0.88,
          metalness: 0,
        }),
      ),
      open: track(
        standardMaterial('#9a4d44', {
          map: containerTex,
          roughness: 0.9,
          metalness: 0,
        }),
      ),
      dark: track(
        standardMaterial('#5c302d', {
          map: containerTex,
          roughness: 0.92,
          metalness: 0,
        }),
      ),
    },
  };
  const trimMat = track(
    standardMaterial('#22252a', {
      roughness: 0.55,
      metalness: 0.35,
    }),
  );
  const crateTrimMat = track(
    standardMaterial('#33251a', {
      roughness: 0.9,
      metalness: 0,
    }),
  );
  const floorMat = track(
    standardMaterial('#7b98aa', {
      map: deckTex,
      roughness: 0.4,
      metalness: 0.5,
      envMapIntensity: 1.1,
    }),
  );
  const hullMat = track(
    standardMaterial('#2c4d66', {
      roughness: 0.86,
      metalness: 0.16,
    }),
  );
  const hullTrimMat = track(
    standardMaterial('#425a6d', {
      roughness: 0.65,
      metalness: 0.25,
    }),
  );
  const crateMat = track(
    standardMaterial('#ffffff', {
      map: crateTex,
      roughness: 0.9,
      metalness: 0,
    }),
  );
  const barrelMat = track(
    metalMaterial('#7d5a3e', {
      roughness: 0.55,
      metalness: 0.35,
    }),
  );
  const plankMat = track(
    standardMaterial('#a98257', {
      roughness: 0.9,
      metalness: 0,
    }),
  );
  const snowPileMat = track(
    standardMaterial('#eef8ff', {
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const bluePadMat = track(
    standardMaterial('#4aa6ff', {
      roughness: 0.8,
      metalness: 0.05,
      transparent: true,
      opacity: 0.28,
      emissive: new THREE.Color('#2c7ed8'),
      emissiveIntensity: 0.35,
    }),
  );
  const redPadMat = track(
    standardMaterial('#ff8a66', {
      roughness: 0.8,
      metalness: 0.05,
      transparent: true,
      opacity: 0.26,
      emissive: new THREE.Color('#d65a3a'),
      emissiveIntensity: 0.35,
    }),
  );

  // -------------------------------------------------------------------------
  // Deck floor & hull walls
  // -------------------------------------------------------------------------
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SHIPMENT_DECK_HALF * 2, SHIPMENT_DECK_HALF * 2),
    floorMat,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallH = SHIPMENT_WALL_HEIGHT;
  const t = SHIPMENT_WALL_THICKNESS;
  const addHull = (x: number, z: number, sx: number, sz: number) => {
    addBox(scene, hullMat, sx, wallH, sz, x, wallH / 2, z, false);
    addBox(scene, hullTrimMat, sx + 0.12, 0.22, sz + 0.12, x, wallH + 0.08, z, false);
    addBox(scene, hullTrimMat, sx + 0.06, 0.18, sz + 0.06, x, wallH * 0.52, z, false);
    const box = makeBox(x - sx / 2, x + sx / 2, 0, wallH, z - sz / 2, z + sz / 2);
    boundaryBoxes.push(box);
    raySolids.push({ box, kind: 'wall' });
  };
  const longNS = 2 * (SHIPMENT_HALF_Z + t);
  const longEW = 2 * (SHIPMENT_HALF_X + t);
  for (const side of [-1, 1]) {
    addHull(side * (SHIPMENT_HALF_X + t / 2), 0, t, longNS);
    addHull(0, side * (SHIPMENT_HALF_Z + t / 2), longEW, t);
  }

  // Spawn deck pads (visual only; beacons and team colors make spawns readable).
  const addPad = (x: number, z: number, mat: THREE.Material) => {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), mat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.025, z);
    pad.receiveShadow = false;
    scene.add(pad);
  };
  addPad(-16.5, 16.6, bluePadMat);
  addPad(7.8, -16.2, redPadMat);

  // -------------------------------------------------------------------------
  // Container helpers
  // -------------------------------------------------------------------------
  const addClosedBody = (group: THREE.Group, w: number, h: number, d: number, mat: THREE.Material) => {
    addBox(group, mat, w, h, d, 0, h / 2, 0);
    // Top rim
    addBox(group, trimMat, w + 0.1, 0.12, 0.14, 0, h + 0.02, d / 2 - 0.02);
    addBox(group, trimMat, w + 0.1, 0.12, 0.14, 0, h + 0.02, -d / 2 + 0.02);
    addBox(group, trimMat, 0.14, 0.12, d + 0.1, w / 2 - 0.02, h + 0.02, 0);
    addBox(group, trimMat, 0.14, 0.12, d + 0.1, -w / 2 + 0.02, h + 0.02, 0);
    // Vertical corner posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, trimMat, 0.16, h, 0.16, sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05));
      }
    }
    // End door seams
    for (const sx of [-1, 1]) {
      addBox(group, trimMat, 0.06, h * 0.72, 0.08, sx * (w / 2 + 0.03), h * 0.46, 0);
    }
  };

  const addTopTrim = (group: THREE.Group, w: number, d: number, topY: number) => {
    addBox(group, trimMat, w + 0.1, 0.12, 0.14, 0, topY, d / 2 - 0.02);
    addBox(group, trimMat, w + 0.1, 0.12, 0.14, 0, topY, -d / 2 + 0.02);
    addBox(group, trimMat, 0.14, 0.12, d + 0.1, w / 2 - 0.02, topY, 0);
    addBox(group, trimMat, 0.14, 0.12, d + 0.1, -w / 2 + 0.02, topY, 0);
  };

  /** Stack 3 extra layers on central containers, randomly choosing red/blue skins. */
  const addStackLayers = (group: THREE.Group, def: ShipmentContainerDef) => {
    const extra = def.stackLayers ?? 0;
    if (extra <= 0) return;
    let lastSkin: ShipmentSkin = def.skin;
    let runLength = 1;
    for (let layer = 1; layer <= extra; layer++) {
      let skin: ShipmentSkin = Math.random() < 0.5 ? 'blue' : 'red';
      // Random but avoid a monotonous 3-in-a-row streak.
      if (skin === lastSkin && runLength >= 2) skin = skin === 'blue' ? 'red' : 'blue';
      if (skin === lastSkin) runLength++;
      else {
        lastSkin = skin;
        runLength = 1;
      }
      const y = def.h * layer;
      addBox(group, containerMats[skin].closed, def.w, def.h, def.d, 0, y + def.h / 2, 0);
    }
  };

  const buildClosed = (def: ShipmentContainerDef) => {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    group.rotation.y = -def.rotDeg * DEG;
    addClosedBody(group, def.w, def.h, def.d, containerMats[def.skin].closed);
    if ((def.stackLayers ?? 0) > 0) {
      addStackLayers(group, def);
      addTopTrim(group, def.w, def.d, shipmentContainerTotalHeight(def) + 0.02);
    }
    scene.add(group);
  };

  const buildOpen = (def: ShipmentContainerDef) => {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    group.rotation.y = -def.rotDeg * DEG;
    const mats = containerMats[def.skin];
    const wallT = 0.16;
    // Floor slab
    addBox(group, mats.dark, def.w - 0.12, 0.12, def.d - 0.16, 0, 0.07, 0, false);
    // Long side walls (open ends remain walkable)
    for (const sz of [-1, 1]) {
      addBox(group, mats.open, def.w, def.h, wallT, 0, def.h / 2, sz * (def.d / 2 - wallT / 2));
    }
    // Roof cover (walk-through is preserved via the open ends)
    addBox(
      group,
      mats.closed,
      def.w,
      SHIPMENT_ROOF_THICKNESS,
      def.d,
      0,
      def.h + SHIPMENT_ROOF_THICKNESS / 2,
      0,
    );
    addTopTrim(group, def.w, def.d, def.h + SHIPMENT_ROOF_THICKNESS + 0.02);
    // Corner posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(
          group,
          trimMat,
          0.16,
          def.h + SHIPMENT_ROOF_THICKNESS,
          0.16,
          sx * (def.w / 2 - 0.05),
          (def.h + SHIPMENT_ROOF_THICKNESS) / 2,
          sz * (def.d / 2 - 0.05),
        );
      }
    }
    scene.add(group);
  };

  const buildHalfOpen = (def: ShipmentContainerDef) => {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    group.rotation.y = -def.rotDeg * DEG;
    const mats = containerMats[def.skin];
    // North half roofed (closed), south half dark/open-looking. Collision stays solid.
    const roofDepth = def.d * 0.44;
    const openDepth = def.d - roofDepth;
    addBox(group, mats.closed, def.w, def.h, roofDepth, 0, def.h / 2, -def.d / 2 + roofDepth / 2);
    addBox(group, mats.dark, def.w, def.h, openDepth, 0, def.h / 2, def.d / 2 - openDepth / 2);
    // Divider seam between roofed and open halves
    addBox(group, trimMat, def.w, 0.06, 0.08, 0, def.h + 0.01, -def.d / 2 + roofDepth);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, trimMat, 0.16, def.h, 0.16, sx * (def.w / 2 - 0.05), def.h / 2, sz * (def.d / 2 - 0.05));
      }
    }
    if ((def.stackLayers ?? 0) > 0) {
      // The first stacked layer sits at y = h and acts as the roof over the open half.
      addStackLayers(group, def);
      addTopTrim(group, def.w, def.d, shipmentContainerTotalHeight(def) + 0.02);
    } else {
      addBox(
        group,
        mats.closed,
        def.w,
        SHIPMENT_ROOF_THICKNESS,
        def.d,
        0,
        def.h + SHIPMENT_ROOF_THICKNESS / 2,
        0,
      );
      addTopTrim(group, def.w, def.d, def.h + SHIPMENT_ROOF_THICKNESS + 0.02);
    }
    scene.add(group);
  };

  for (const def of SHIPMENT_CONTAINERS) {
    if (def.kind === 'closed') buildClosed(def);
    else if (def.kind === 'open') buildOpen(def);
    else buildHalfOpen(def);
  }

  // Small dark annex attached to the east side of the NE half-open container.
  {
    const annex = new THREE.Group();
    annex.position.set(SHIPMENT_NE_ANNEX.x, 0, SHIPMENT_NE_ANNEX.z);
    annex.rotation.y = -SHIPMENT_NE_ANNEX.rotDeg * DEG;
    addBox(annex, containerMats.red.dark, SHIPMENT_NE_ANNEX.w, SHIPMENT_NE_ANNEX.h, SHIPMENT_NE_ANNEX.d, 0, SHIPMENT_NE_ANNEX.h / 2, 0);
    addBox(annex, trimMat, SHIPMENT_NE_ANNEX.w + 0.08, 0.08, 0.1, 0, SHIPMENT_NE_ANNEX.h + 0.01, SHIPMENT_NE_ANNEX.d / 2 - 0.02);
    addBox(annex, trimMat, SHIPMENT_NE_ANNEX.w + 0.08, 0.08, 0.1, 0, SHIPMENT_NE_ANNEX.h + 0.01, -SHIPMENT_NE_ANNEX.d / 2 + 0.02);
    scene.add(annex);
  }

  // -------------------------------------------------------------------------
  // Crates & barrels
  // -------------------------------------------------------------------------
  for (const def of SHIPMENT_CRATES) {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    group.rotation.y = -def.rotDeg * DEG;
    addBox(group, crateMat, def.w, def.h, def.d, 0, def.h / 2, 0);
    addBox(group, crateTrimMat, def.w + 0.06, 0.06, def.d + 0.06, 0, def.h + 0.02, 0);
    scene.add(group);
  }

  const addBarrel = (x: number, z: number, r: number, h: number) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), barrelMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const bandGeo = new THREE.TorusGeometry(r + 0.015, 0.035, 6, 16);
    for (const y of [h * 0.28, h * 0.72]) {
      const band = new THREE.Mesh(bandGeo, trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      group.add(band);
    }
    scene.add(group);
  };

  for (const def of SHIPMENT_BARRELS) {
    addBarrel(def.x, def.z, def.r, def.h);
  }

  // -------------------------------------------------------------------------
  // Corner clutter (small crates, barrels, planks and snow piles)
  // -------------------------------------------------------------------------
  for (const d of SHIPMENT_DEBRIS) {
    if (d.kind === 'crate') {
      const group = new THREE.Group();
      group.position.set(d.x, 0, d.z);
      group.rotation.y = -d.rotDeg * DEG;
      addBox(group, crateMat, d.w, d.h, d.d, 0, d.h / 2, 0);
      addBox(group, crateTrimMat, d.w + 0.04, 0.04, d.d + 0.04, 0, d.h + 0.012, 0);
      scene.add(group);
    } else if (d.kind === 'barrel') {
      addBarrel(d.x, d.z, d.r ?? d.w / 2, d.h);
    } else if (d.kind === 'plank') {
      const group = new THREE.Group();
      group.position.set(d.x, 0, d.z);
      group.rotation.y = -d.rotDeg * DEG;
      addBox(group, plankMat, d.w, d.h, d.d, 0, d.h / 2, 0, false);
      scene.add(group);
    } else {
      const group = new THREE.Group();
      group.position.set(d.x, 0, d.z);
      const geo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      const mesh = new THREE.Mesh(geo, snowPileMat);
      const r = d.r ?? d.w / 2;
      mesh.scale.set(r, d.h, r * 0.86);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      scene.add(group);
    }
  }

  // -------------------------------------------------------------------------
  // Collision boxes (shared with nav / minimap / bullets)
  // -------------------------------------------------------------------------
  for (const c of shipmentCollisionBoxes()) {
    const box = makeBox(c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ);
    if (c.kind === 'roof') {
      // Roofs block bullets from above but must never block walking inside open containers.
      raySolids.push({ box, kind: 'ice' });
      continue;
    }
    interiorBoxes.push(box);
    raySolids.push({
      box,
      kind: c.kind === 'container' || c.kind === 'annex' ? 'ice' : 'crate',
    });
  }
}
