import * as THREE from 'three';
import {
  bumpParams,
  metalMaterial,
  standardMaterial,
} from '../artKit';
import {
  createIndustrialWallTextures,
  createShipmentDeckTextures,
  createShipmentPanelTextures,
} from '../proceduralTextures';
import { makeBox } from '../physics';
import { autoRoundedBox, castsShadowAtTier } from '../geometryKit';
import { mergeGroupByMaterial } from '../meshBatch';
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
  const minDim = Math.min(w, h, d);
  const geo = minDim >= 0.12 ? autoRoundedBox(w, h, d, 2, 0.22) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castsShadowAtTier(minDim, castShadow);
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
  scene.background = new THREE.Color('#758899');
  scene.fog = new THREE.FogExp2(0x758899, 0.0085);

  // -------------------------------------------------------------------------
  // Materials
  // -------------------------------------------------------------------------
  const deckSet = createShipmentDeckTextures(1.55);
  deckSet.map.repeat.set(6, 6);
  deckSet.roughnessMap.repeat.set(6, 6);
  deckSet.bumpMap.repeat.set(6, 6);
  const panelDarkSet = createShipmentPanelTextures('dark');
  const panelIvorySet = createShipmentPanelTextures('ivory');
  const panelSteelSet = createShipmentPanelTextures('steel');
  const cratePanelSet = createShipmentPanelTextures('crate');
  const wallSet = createIndustrialWallTextures();
  wallSet.map.repeat.set(3, 1.35);
  wallSet.roughnessMap.repeat.set(3, 1.35);
  wallSet.bumpMap.repeat.set(3, 1.35);

  const panelMat = (set: { map: THREE.Texture; roughnessMap: THREE.Texture; bumpMap: THREE.Texture }) =>
    track(
      standardMaterial('#ffffff', {
        map: set.map,
        roughnessMap: set.roughnessMap,
        ...bumpParams('primary', set.bumpMap, 0.03),
        roughness: 0.85,
        metalness: 0.25,
        envMapIntensity: 0.85,
      }),
    );
  const darkPanelMat = panelMat(panelDarkSet);
  const ivoryPanelMat = panelMat(panelIvorySet);
  const steelPanelMat = panelMat(panelSteelSet);

  const containerMats: Record<
    ShipmentSkin,
    { closed: THREE.Material; open: THREE.Material; dark: THREE.Material }
  > = {
    blue: { closed: steelPanelMat, open: steelPanelMat, dark: darkPanelMat },
    red: { closed: ivoryPanelMat, open: ivoryPanelMat, dark: darkPanelMat },
  };
  const trimMat = track(
    standardMaterial('#22252a', {
      roughness: 0.55,
      metalness: 0.35,
    }),
  );
  const crateTrimMat = track(
    standardMaterial('#2b343d', {
      roughness: 0.65,
      metalness: 0.3,
    }),
  );
  const floorMat = track(
    standardMaterial('#ffffff', {
      map: deckSet.map,
      roughnessMap: deckSet.roughnessMap,
      ...bumpParams('primary', deckSet.bumpMap, 0.035),
      roughness: 0.78,
      metalness: 0.35,
      envMapIntensity: 0.9,
    }),
  );
  const hullMat = track(
    standardMaterial('#ffffff', {
      map: wallSet.map,
      roughnessMap: wallSet.roughnessMap,
      ...bumpParams('secondary', wallSet.bumpMap, 0.03),
      roughness: 0.8,
      metalness: 0.35,
      envMapIntensity: 0.9,
    }),
  );
  const hullTrimMat = track(
    standardMaterial('#2b3a47', {
      roughness: 0.6,
      metalness: 0.35,
    }),
  );
  const crateMat = track(
    standardMaterial('#ffffff', {
      map: cratePanelSet.map,
      roughnessMap: cratePanelSet.roughnessMap,
      ...bumpParams('primary', cratePanelSet.bumpMap, 0.03),
      roughness: 0.85,
      metalness: 0.25,
      envMapIntensity: 0.85,
    }),
  );
  const barrelMat = track(
    metalMaterial('#3f4a55', {
      roughness: 0.55,
      metalness: 0.55,
    }),
  );
  const plankMat = track(
    standardMaterial('#3e4a56', {
      roughness: 0.8,
      metalness: 0.3,
    }),
  );
  const snowPileMat = track(
    standardMaterial('#eef8ff', {
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const bluePadMat = track(
    standardMaterial('#3b8ea8', {
      roughness: 0.8,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      emissive: new THREE.Color('#2f6f86'),
      emissiveIntensity: 0.35,
    }),
  );
  const redPadMat = track(
    standardMaterial('#c86d28', {
      roughness: 0.8,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      emissive: new THREE.Color('#8c4b1c'),
      emissiveIntensity: 0.35,
    }),
  );
  // Emissive accent strips (no PointLights): cyan for guidance, amber for hazards.
  const cyanStripMat = track(
    new THREE.MeshBasicMaterial({ color: '#5ee7ff', toneMapped: false }),
  );
  const amberStripMat = track(
    new THREE.MeshBasicMaterial({ color: '#ff9f38', toneMapped: false }),
  );
  const facadeLampMat = track(
    standardMaterial('#2b2118', {
      roughness: 0.42,
      metalness: 0.35,
      emissive: new THREE.Color('#ffd6a3'),
      emissiveIntensity: 1.45,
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
    addBox(scene, hullTrimMat, sx + 0.14, 0.22, sz + 0.14, x, 0.11, z, false);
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
  // Thin cyan guidance strips along the inner hull (emissive only, no real lights).
  for (const side of [-1, 1]) {
    for (const along of [-7.5, 0, 7.5]) {
      addBox(scene, cyanStripMat, 0.05, 0.14, 5.6, side * (SHIPMENT_HALF_X - 0.09), 3.15, along, false);
      addBox(scene, cyanStripMat, 5.6, 0.14, 0.05, along, 3.15, side * (SHIPMENT_HALF_Z - 0.09), false);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(scene, amberStripMat, 0.07, 0.12, 1.3, sx * (SHIPMENT_HALF_X - 0.08), 1.05, sz * (SHIPMENT_HALF_Z - 1.3), false);
    }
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
      addBox(group, cyanStripMat, 0.05, 0.09, Math.min(2.2, d * 0.45), sx * (w / 2 + 0.035), h * 0.86, 0, false);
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
      if (layer === extra) {
        for (const sx of [-1, 1]) {
          addBox(group, cyanStripMat, 0.05, 0.09, Math.min(2.2, def.d * 0.45), sx * (def.w / 2 + 0.035), y + def.h * 0.86, 0, false);
        }
      }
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
    for (const sz of [-1, 1]) {
      addBox(group, cyanStripMat, def.w * 0.7, 0.06, 0.06, 0, def.h - 0.05, sz * (def.d / 2 - 0.28), false);
    }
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
    addBox(group, mats.dark, def.w - 0.12, def.h - 0.18, openDepth, 0, def.h / 2, def.d / 2 - openDepth / 2);
    // Framed metal closure panel with slats so the solid half reads as an
    // industrial door instead of a floating black slab.
    const faceZ = def.d / 2 + 0.015;
    for (const sx of [-1, 1]) {
      addBox(group, trimMat, 0.14, def.h, 0.14, sx * (def.w / 2 - 0.07), def.h / 2, faceZ);
    }
    addBox(group, trimMat, def.w, 0.16, 0.14, 0, def.h - 0.08, faceZ);
    addBox(group, trimMat, def.w, 0.16, 0.14, 0, 0.08, faceZ);
    addBox(group, trimMat, 0.08, def.h * 0.8, 0.08, 0, def.h / 2, faceZ + 0.03);
    for (let i = 0; i < 5; i++) {
      addBox(group, mats.open, def.w * 0.74, 0.09, 0.07, 0, def.h * (0.24 + i * 0.13), faceZ + 0.025, false);
    }
    for (const sx of [-1, 1]) {
      addBox(group, trimMat, 0.07, 0.24, 0.06, sx * 0.12, def.h * 0.48, faceZ + 0.06, false);
    }
    // Divider seam between roofed and open halves
    addBox(group, trimMat, def.w, 0.06, 0.08, 0, def.h + 0.01, -def.d / 2 + roofDepth);
    addBox(group, cyanStripMat, def.w * 0.55, 0.06, 0.06, 0, def.h - 0.05, -def.d / 2 + roofDepth + 0.18, false);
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

  // Small warm-white wall lamps on both outward-facing facades of each central 1/4 stack.
  // 4 towers x 2 outer faces = 8 subtle, shadowless point lights.
  const facadeLampSpots: Array<{ x: number; z: number; nx: number; nz: number }> = [
    // NW tower: west + north faces
    { x: -8.65, z: -5.0, nx: -1, nz: 0 },
    { x: -5.0, z: -7.6, nx: 0, nz: -1 },
    // NE tower: north + east faces (east lamp shifted south to clear the annex)
    { x: 5.9, z: -7.5, nx: 0, nz: -1 },
    { x: 9.4, z: -3.75, nx: 1, nz: 0 },
    // SW tower: west + south faces
    { x: -8.9, z: 4.5, nx: -1, nz: 0 },
    { x: -5.2, z: 7.15, nx: 0, nz: 1 },
    // SE tower: east + south faces
    { x: 9.55, z: 4.8, nx: 1, nz: 0 },
    { x: 5.9, z: 7.5, nx: 0, nz: 1 },
  ];
  for (const spot of facadeLampSpots) {
    const alongX = spot.nx === 0;
    const plateW = alongX ? 0.54 : 0.16;
    const plateD = alongX ? 0.16 : 0.54;
    const plateX = spot.x + spot.nx * 0.08;
    const plateZ = spot.z + spot.nz * 0.08;
    // Dark housing bracket mounted on the container facade.
    addBox(scene, trimMat, plateW, 0.36, plateD, plateX, 3.55, plateZ, false);
    // Warm-white glowing lens on the outer face.
    const lensW = alongX ? 0.32 : 0.06;
    const lensD = alongX ? 0.06 : 0.32;
    addBox(
      scene,
      facadeLampMat,
      lensW,
      0.18,
      lensD,
      plateX + spot.nx * 0.1,
      3.55,
      plateZ + spot.nz * 0.1,
      false,
    );
    // Small steel hood above the lens.
    addBox(
      scene,
      trimMat,
      alongX ? 0.4 : 0.12,
      0.05,
      alongX ? 0.12 : 0.4,
      plateX + spot.nx * 0.09,
      3.77,
      plateZ + spot.nz * 0.09,
      false,
    );
    const light = new THREE.PointLight('#ffd9b0', 6.0, 9.0, 2);
    light.position.set(
      spot.x + spot.nx * 0.62,
      3.3,
      spot.z + spot.nz * 0.62,
    );
    scene.add(light);
  }

  // Small dark annex attached to the east side of the NE half-open container.
  {
    const annex = new THREE.Group();
    annex.position.set(SHIPMENT_NE_ANNEX.x, 0, SHIPMENT_NE_ANNEX.z);
    annex.rotation.y = -SHIPMENT_NE_ANNEX.rotDeg * DEG;
    addBox(annex, containerMats.red.dark, SHIPMENT_NE_ANNEX.w, SHIPMENT_NE_ANNEX.h, SHIPMENT_NE_ANNEX.d, 0, SHIPMENT_NE_ANNEX.h / 2, 0);
    addBox(annex, trimMat, SHIPMENT_NE_ANNEX.w + 0.08, 0.08, 0.1, 0, SHIPMENT_NE_ANNEX.h + 0.01, SHIPMENT_NE_ANNEX.d / 2 - 0.02);
    addBox(annex, trimMat, SHIPMENT_NE_ANNEX.w + 0.08, 0.08, 0.1, 0, SHIPMENT_NE_ANNEX.h + 0.01, -SHIPMENT_NE_ANNEX.d / 2 + 0.02);
    addBox(annex, amberStripMat, 0.07, 0.08, SHIPMENT_NE_ANNEX.d * 0.55, SHIPMENT_NE_ANNEX.w / 2 + 0.03, SHIPMENT_NE_ANNEX.h * 0.82, 0, false);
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
    addBox(group, amberStripMat, def.w * 0.55, 0.05, 0.06, 0, def.h + 0.01, def.d / 2 - 0.03, false);
    scene.add(group);
  }

  const addBarrel = (x: number, z: number, r: number, h: number) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), barrelMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const bandGeo = new THREE.TorusGeometry(r + 0.015, 0.035, 8, 20);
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
      addBox(group, amberStripMat, d.w * 0.5, 0.045, 0.05, 0, d.h + 0.008, d.d / 2 - 0.025, false);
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

  // Batch all static Shipment geometry by material to keep draw calls low.
  mergeGroupByMaterial(scene);
}
