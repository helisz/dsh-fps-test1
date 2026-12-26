import * as THREE from 'three';
import { NavGrid } from '../nav';
import {
  isClearOfBoxes,
  makeBox,
  rayBox,
  rayPlaneY,
  resolveCircleXZ,
} from '../physics';
import { autoRoundedBox, castsShadowAtTier, getGeometryDetail } from '../geometryKit';
import { mergeGroupByMaterial } from '../meshBatch';
import {
  bumpParams,
  makeBannerTexture,
  makeDotTexture,
  makeIceNormalMap,
  makeIceRoughnessMap,
  makeIceTexture,
  mulberry32,
  pbrMaterial,
  standardMaterial,
  toonMaterial,
} from '../artKit';
import {
  ARENA_HALF_X,
  ARENA_HALF_Z,
  JUMPABLE_COVER_STEP_TOLERANCE,
  OBSTACLES,
  PLATFORM_HALF,
  PLATFORM_HEIGHT,
  RAMP_HALF_WIDTH,
  RAMP_OUTER,
  RAMP_RUN,
  TEAM_SPAWNS,
  WALL_THICKNESS,
  clampToArena,
  groundHeightAt,
  spawnYaw as iceSpawnYaw,
  type ObstacleDef,
  type SpawnDef,
} from './mapData';
import type { ObstacleKind } from './mapData';
import { BOT_LANE_X } from '../config';
import type { BotLane, MapId, SoundSurface, Team } from '../types';
import { applyRealisticWorldMaterials } from './realisticWorldMaterials';
import {
  CASTLE_MAX_Z,
  CASTLE_MIN_X,
  CASTLE_RAMPS,
  ITALIAN_CASTLE_HEIGHT,
  ITALIAN_HALF_X,
  ITALIAN_HALF_Z,
  ITALIAN_NAV_HALF_X,
  ITALIAN_NAV_HALF_Z,
  ITALIAN_TEAM_SPAWNS,
  italianBotGoalRect,
  italianGroundHeightAt,
  italianSpawnYaw,
} from './italianTownData';
import { buildItalianTown, type CollisionLayer, type HealthPadVisual } from './buildItalianTown';
import { buildSpookyHouse } from './buildSpookyHouse';
import { buildDestinyArena } from './buildDestinyArena';
import { SPOOKY_STAIR, spookyGroundHeightAt } from './spookyHouseData';
import {
  DESTINY_GATE,
  DESTINY_RAISED_HEIGHT,
  DESTINY_RAISED_PLATFORMS,
  destinyBotGoalRect,
  destinyGroundHeightAt,
  destinyIsOnMap,
} from './destinyArenaData';
import { buildShipment } from './buildShipment';
import {
  CASTLE_HALF,
  CASTLE_MOAT_Y,
  CASTLE_NAV_CELL,
  CASTLE_NAV_HALF,
  CASTLE_TEAM_SPAWNS,
  castleBotGoalRect,
  castleClearOfTowerCircles,
  castleGroundHeightAt,
  castleNavExtraBlocked,
  castleSpawnYaw,
  resolveCastleTowerCircles,
} from './castleData';
import { CASTLE_COLLIDERS } from './castleColliders';
import { addCastleVisuals, type CastleVariant } from './buildDeCastle';
import {
  createShipmentDeckTextures,
  createShipmentPanelTextures,
} from '../proceduralTextures';
import {
  SHIPMENT_HALF_X,
  SHIPMENT_HALF_Z,
  SHIPMENT_NAV_CELL,
  SHIPMENT_NAV_HALF,
  SHIPMENT_SPAWNS,
  shipmentGroundHeightAt,
  shipmentSpawnYaw,
} from './shipmentData';

export type SurfaceKind = ObstacleKind | 'wall' | 'platform' | 'floor' | 'ramp';

export interface WorldRayHit {
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  kind: SurfaceKind;
}

interface RaySolid {
  box: THREE.Box3;
  kind: SurfaceKind;
}

interface ObstacleLayer {
  w: number;
  h: number;
  d: number;
  y0: number;
}

/**
 * Exact box layers for Ice Arena cover. Snow banks and crystal pillars are stepped
 * shapes so movement, bullet rays and the F1 boxes all agree with the visible mesh.
 */
export function iceObstacleLayers(def: ObstacleDef): ObstacleLayer[] {
  if (def.kind === 'snow') {
    const capH = Math.min(0.24, Math.max(0.18, def.h * 0.24));
    const baseH = def.h - capH;
    return [
      { w: def.w, h: baseH, d: def.d, y0: 0 },
      { w: Math.max(0.6, def.w - 0.36), h: capH, d: Math.max(0.36, def.d - 0.16), y0: baseH },
    ];
  }
  if (def.kind === 'pillar') {
    if (def.h >= 10) {
      // Super-tall pillars are uniform full-height ice columns.
      return [{ w: def.w, h: def.h, d: def.d, y0: 0 }];
    }
    const baseH = def.h * 0.28;
    const midH = def.h * 0.42;
    return [
      { w: def.w, h: baseH, d: def.d, y0: 0 },
      { w: def.w * 0.8, h: midH, d: def.d * 0.8, y0: baseH },
      { w: def.w * 0.56, h: def.h - baseH - midH, d: def.d * 0.56, y0: baseH + midH },
    ];
  }
  return [{ w: def.w, h: def.h, d: def.d, y0: 0 }];
}

interface SnowFlake {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
  drift: number;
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
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform float cloudAmount;
  uniform vec3 cloudColor;
  varying vec3 vWorldDir;

  float skyHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = skyHash(i);
    float b = skyHash(i + vec2(1.0, 0.0));
    float c = skyHash(i + vec2(0.0, 1.0));
    float d = skyHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float skyFbm(vec2 p) {
    float v = 0.56 * skyNoise(p);
    p = p * 2.03 + vec2(7.1, 3.3);
    v += 0.29 * skyNoise(p);
    p = p * 2.11 + vec2(2.7, 5.1);
    v += 0.15 * skyNoise(p);
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;
    vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.58, h));
    col = mix(lowColor, col, smoothstep(-0.22, 0.02, h));
    if (cloudAmount > 0.001) {
      vec2 cuv = dir.xz / (max(h, 0.0) + 0.32);
      float c1 = skyFbm(cuv * 1.15 + vec2(1.7, 4.2));
      float c2 = skyFbm(cuv * 2.65 + vec2(8.3, 1.1));
      float cloud = smoothstep(0.5, 0.8, c1 * 0.78 + c2 * 0.22);
      float band = smoothstep(0.02, 0.24, h) * (1.0 - smoothstep(0.58, 0.92, h));
      float sunSide = smoothstep(-0.25, 0.75, dot(dir, normalize(sunDir)));
      vec3 cloudLit = mix(cloudColor * 0.68, cloudColor, sunSide);
      col = mix(col, cloudLit, cloud * band * cloudAmount * 0.72);
    }
    // Soft Destiny-style atmospheric sun scattering (wide haze + gentle core halo).
    float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
    float wideGlow = pow(sunDot, 7.0) * 0.16;
    float tightGlow = pow(sunDot, 96.0) * 0.24;
    float horizonMask = smoothstep(-0.1, 0.12, h);
    col += sunColor * (wideGlow + tightGlow) * horizonMask;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class World {
  readonly mapId: MapId;
  /** True for the lightweight placeholder used while the menu is visible. */
  readonly isPlaceholder: boolean;
  /** Ice Arena and Spooky House expose low cover tops as jumpable/standable surfaces. */
  private readonly jumpableCover: boolean;
  readonly scene = new THREE.Scene();
  readonly interiorBoxes: THREE.Box3[] = [];
  readonly boundaryBoxes: THREE.Box3[] = [];
  readonly nav: NavGrid;
  readonly raySolids: RaySolid[] = [];
  readonly materials: THREE.Material[] = [];
  private readonly surfaceBoxes: Array<{ box: THREE.Box3; surface: SoundSurface }> = [];
  readonly spawns: Record<Team, SpawnDef[]>;
  private snowPoints: THREE.Points | null = null;
  private snowFlakes: SnowFlake[] = [];
  private snowPositions: Float32Array | null = null;
  private healthPads: HealthPadVisual[] = [];
  private fountainWater: THREE.Mesh | null = null;
  private spookyDoorIntact: THREE.Group | null = null;
  private spookyDoorBroken: THREE.Group | null = null;
  private destinyDebris: THREE.Group | null = null;
  private destinyPrisms: THREE.Group[] = [];
  private destinyLights: THREE.PointLight[] = [];
  private destinyGateBarrier: THREE.Mesh | null = null;
  private debugGroup: THREE.Group | null = null;
  private elapsed = 0;
  private castleFlicker: Array<{
    light: THREE.PointLight;
    base: number;
    speed: number;
    phase: number;
    sprite: THREE.Sprite;
    spriteBase: number;
  }> = [];
  private castleWindowGlows: Array<{ sprite: THREE.Sprite; base: number; phase: number }> = [];
  private castleDust: {
    points: THREE.Points;
    positions: Float32Array;
    base: Float32Array;
    phase: Float32Array;
  } | null = null;

  constructor(mapId: MapId = 'ice-arena', placeholder = false, castleVariant: CastleVariant = 'desktop') {
    this.mapId = mapId;
    this.isPlaceholder = placeholder;
    this.jumpableCover = mapId !== 'italian-town' && mapId !== 'shipment';
    if (placeholder) {
      this.spawns = { blue: [], red: [] };
      this.nav = new NavGrid({ blockers: [] });
      return;
    }
    if (mapId === 'italian-town') {
      this.spawns = ITALIAN_TEAM_SPAWNS;
      const built = buildItalianTown(
        this.scene,
        this.interiorBoxes,
        this.raySolids,
        this.boundaryBoxes,
        (mat) => this.track(mat),
        makeRampGeometry,
      );
      this.healthPads = built.healthPads;
      this.fountainWater = built.fountainWater;
      this.nav = new NavGrid({
        blockers: this.interiorBoxes,
        groundHeight: italianGroundHeightAt,
        bounds: {
          xMin: -ITALIAN_NAV_HALF_X,
          zMin: -ITALIAN_NAV_HALF_Z,
          xMax: ITALIAN_NAV_HALF_X,
          zMax: ITALIAN_NAV_HALF_Z,
        },
      });
    } else if (mapId === 'spooky-house') {
      this.spawns = { blue: [{ x: 0, z: 7.2 }], red: [] };
      const built = buildSpookyHouse(
        this.scene,
        this.interiorBoxes,
        this.raySolids,
        this.boundaryBoxes,
        (mat) => this.track(mat),
        makeRampGeometry,
      );
      this.spookyDoorIntact = built.frontDoor.intact;
      this.spookyDoorBroken = built.frontDoor.broken;
      this.nav = new NavGrid({
        blockers: this.interiorBoxes,
        groundHeight: spookyGroundHeightAt,
      });
    } else if (mapId === 'destiny-arena') {
      this.spawns = { blue: [{ x: DESTINY_GATE.spawn.x, z: DESTINY_GATE.spawn.z }], red: [] };
      const built = buildDestinyArena(
        this.scene,
        this.interiorBoxes,
        this.raySolids,
        this.boundaryBoxes,
        (mat) => this.track(mat),
        makeRampGeometry,
      );
      this.destinyGateBarrier = built.gateBarrier;
      this.destinyPrisms = built.prismGroups;
      this.destinyDebris = built.debrisGroup;
      this.destinyLights = built.brazierLights;
      this.nav = new NavGrid({
        blockers: this.interiorBoxes,
        groundHeight: destinyGroundHeightAt,
        extraBlocked: (x, z) => !destinyIsOnMap(x, z),
      });
    } else if (mapId === 'de-castle') {
      this.spawns = CASTLE_TEAM_SPAWNS;
      this.scene.background = new THREE.Color('#93acc4');
      this.scene.fog = new THREE.FogExp2(0xb4bfc4, 0.0044);
      this.setupCastleLights();
      this.buildSky();
      this.buildCastleColliders();
      this.buildCastleBoundary();
      addCastleVisuals(this.scene, castleVariant);
      this.nav = new NavGrid({
        // NavGrid checks XZ blockers without Y: only keep ground-level solids so overhead
        // merlons/parapets never seal off gate passages for bots.
        blockers: this.interiorBoxes.filter((box) => box.min.y < 2.0),
        groundHeight: castleGroundHeightAt,
        extraBlocked: castleNavExtraBlocked,
        bounds: {
          xMin: -CASTLE_NAV_HALF,
          zMin: -CASTLE_NAV_HALF,
          xMax: CASTLE_NAV_HALF,
          zMax: CASTLE_NAV_HALF,
          cell: CASTLE_NAV_CELL,
        },
      });
    } else if (mapId === 'shipment') {
      this.spawns = SHIPMENT_SPAWNS;
      this.setupLights();
      this.buildSky();
      buildShipment(
        this.scene,
        this.interiorBoxes,
        this.raySolids,
        this.boundaryBoxes,
        (mat) => this.track(mat),
      );
      this.buildContactShadows();
      this.nav = new NavGrid({
        blockers: this.interiorBoxes,
        groundHeight: shipmentGroundHeightAt,
        bounds: {
          xMin: -SHIPMENT_NAV_HALF,
          zMin: -SHIPMENT_NAV_HALF,
          xMax: SHIPMENT_NAV_HALF,
          zMax: SHIPMENT_NAV_HALF,
          cell: SHIPMENT_NAV_CELL,
        },
      });
    } else {
      this.spawns = TEAM_SPAWNS;
      this.scene.background = new THREE.Color('#7f96aa');
      this.scene.fog = new THREE.FogExp2(0x7f96aa, 0.0092);

      this.setupLights();
      this.buildSky();
      this.buildFloor();
      this.buildWalls();
      this.buildPlatform();
      this.buildObstacles();
      this.buildBanners();
      this.buildSpawnPads();
      this.buildScenery();
      this.buildSnow();
      this.buildContactShadows();
      this.tagRemainingIceMeshes();
      this.optimizeIceShadows();
      mergeGroupByMaterial(this.scene);
      const blockers = this.interiorBoxes;
      this.nav = new NavGrid({ blockers });
    }
    applyRealisticWorldMaterials(this.scene, this.mapId);
  }

  dispose(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    });
    const disposedTextures = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const key of Object.keys(mat)) {
          const tex = (mat as unknown as Record<string, unknown>)[key] as THREE.Texture | null;
          if (
            tex &&
            tex.isTexture &&
            tex.userData?.disposeWithWorld &&
            !disposedTextures.has(tex)
          ) {
            disposedTextures.add(tex);
            tex.dispose();
          }
        }
      }
    });
    for (const mat of this.materials) mat.dispose();
  }

  private track<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private tagLayer<T extends THREE.Object3D>(obj: T, layer: CollisionLayer): T {
    obj.userData.collisionType = layer;
    return obj;
  }

  /** Unlabelled scenery in the Ice Arena is decorative: bullets and walking ignore it. */
  private tagRemainingIceMeshes(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !mesh.userData.collisionType) mesh.userData.collisionType = 'VisualOnly';
    });
  }

  /** Ice Arena is unmerged at build time: drop shadow casting for small trims before batching. */
  private optimizeIceShadows(): void {
    if (getGeometryDetail() === 'high') return;
    const size = new THREE.Vector3();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.castShadow || !mesh.geometry) return;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      if (!box) return;
      box.getSize(size);
      size.multiply(mesh.scale);
      const minDim = Math.min(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z));
      if (!castsShadowAtTier(minDim, true)) mesh.castShadow = false;
    });
  }

  /**
   * Warm late-afternoon daylight rig for DE Castle: golden key light + cool sky fill,
   * tighter soft-shadow frustum, flickering torches/forge with additive halos, window
   * glow and drifting sunlit dust. Only used by de-castle; other maps keep their own rig.
   */
  private setupCastleLights(): void {
    const ambient = new THREE.AmbientLight('#8ea6bd', 0.24);
    this.scene.add(ambient);
    const hemi = new THREE.HemisphereLight('#b9d5ef', '#6e5b45', 0.68);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffd3a0', 2.78);
    sun.position.set(-13, 22, 20);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    // Playable castle footprint is 50m; keep the shadow frustum tight for crisp texels.
    cam.left = -27;
    cam.right = 27;
    cam.top = 27;
    cam.bottom = -27;
    cam.near = 1;
    cam.far = 110;
    // Changing OrthographicCamera bounds does not refresh the projection matrix by itself;
    // without this the shadow map stays at the default 10m box around the origin.
    cam.updateProjectionMatrix();
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.028;
    this.scene.add(sun, sun.target);

    const fill = new THREE.DirectionalLight('#7ea6d8', 0.46);
    fill.position.set(26, 15, -20);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight('#ffc28f', 0.28);
    rim.position.set(16, 11, -24);
    this.scene.add(rim);

    // Warm torch/forge pools with flicker + additive glow halos (no shadow cost).
    const makeGlowTexture = (inner: string, mid: string): THREE.CanvasTexture | null => {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.32, mid);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 96, 96);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.userData.disposeWithWorld = true;
      return tex;
    };
    const torchGlowTex = makeGlowTexture('rgba(255, 214, 156, 0.9)', 'rgba(255, 138, 62, 0.42)');
    const torchGlowMat = torchGlowTex
      ? this.track(
          new THREE.SpriteMaterial({
            map: torchGlowTex,
            color: '#ffd7a6',
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.52,
            depthWrite: false,
            fog: false,
          }),
        )
      : null;

    const pointSpecs: Array<[number, number, number, number, number, string, number, number]> = [
      // x, y, z, intensity, range, color, halo scale, flicker speed
      [-9.45, 2.95, 5.6, 9.5, 14, '#ffa352', 2.5, 7.1], // B hall torches
      [-9.45, 2.95, 11.8, 9.5, 14, '#ffa352', 2.5, 8.3],
      [23.85, 2.1, 7.75, 13.5, 17, '#ff7228', 4.2, 5.7], // Blacksmith forge
      [0.5, 3.15, -8.85, 8.5, 12.5, '#ffa859', 2.3, 9.4], // Well / middle arch
      [1.9, 3.45, 17.55, 7.5, 12, '#ffad5e', 2.2, 8.8], // South gatehouse torches
    ];
    let idx = 0;
    for (const [x, y, z, intensity, distance, color, haloScale, speed] of pointSpecs) {
      const light = new THREE.PointLight(color, intensity, distance, 2);
      light.position.set(x, y, z);
      light.castShadow = false;
      this.scene.add(light);
      if (!torchGlowMat) continue;
      const sprite = new THREE.Sprite(torchGlowMat);
      sprite.position.set(x, y, z);
      sprite.scale.set(haloScale, haloScale, 1);
      sprite.renderOrder = 3;
      sprite.frustumCulled = false;
      sprite.userData.collisionType = 'VisualOnly';
      this.scene.add(sprite);
      this.castleFlicker.push({
        light,
        base: intensity,
        speed,
        phase: idx * 1.7 + 0.4,
        sprite,
        spriteBase: haloScale,
      });
      idx++;
    }

    // Extra torch flame halos (single additive Points draw call) for the remaining wall sconces.
    if (torchGlowMat) {
      const extraFlames: Array<[number, number, number, number]> = [
        [-9.32, 3.15, 5.6, 0.55],
        [-9.32, 3.15, 11.8, 0.55],
        [0.8, 3.3, 17.75, 0.5],
        [3.2, 3.3, 17.75, 0.5],
        [18.0, 3.15, 1.9, 0.45],
        [18.0, 3.15, 0.1, 0.45],
        [14.88, 2.8, -1.1, 0.45],
        [14.88, 2.8, 1.3, 0.45],
        [-1.15, 3.65, -17.41, 0.5],
        [7.6, 3.65, -17.41, 0.5],
        [-3.6, 3.1, -7.46, 0.45],
        [4.6, 3.1, -7.46, 0.45],
        [-1.5, 3.3, 12.76, 0.45],
        [5.1, 3.3, 12.76, 0.45],
        [-17.75, 3.25, -12.6, 0.5],
      ];
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(extraFlames.length * 3);
      const col = new Float32Array(extraFlames.length * 3);
      extraFlames.forEach(([x, y, z, s], i) => {
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        col[i * 3] = s; col[i * 3 + 1] = s; col[i * 3 + 2] = s;
      });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const haloMat = this.track(
        new THREE.PointsMaterial({
          map: torchGlowTex,
          color: '#ffc48a',
          size: 0.62,
          sizeAttenuation: true,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          fog: false,
        }),
      );
      const halos = new THREE.Points(geo, haloMat);
      halos.frustumCulled = false;
      halos.renderOrder = 3;
      halos.userData.collisionType = 'VisualOnly';
      this.scene.add(halos);
    }

    // Soft window glow (rose & stained glass) to fake bloom on tiers without post-processing.
    const windowGlowTex = makeGlowTexture('rgba(255, 236, 204, 0.85)', 'rgba(255, 190, 120, 0.34)');
    if (windowGlowTex) {
      const windowMat = this.track(
        new THREE.SpriteMaterial({
          map: windowGlowTex,
          color: '#ffe0b4',
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          fog: false,
        }),
      );
      const lowDetail = getGeometryDetail() === 'low';
      const windows: Array<[number, number, number, number]> = [
        [-12.75, 5.15, 0.62, 3.4], // Rose window (north hall)
        [-8.85, 5.05, 10.6, 3.0], // Rose window (east chapel)
        ...(lowDetail
          ? []
          : ([
              [-16.78, 2.35, 6.0, 3.0], // West stained-glass lancets
              [-16.78, 2.35, 10.0, 3.0],
              [-16.78, 2.35, 14.5, 3.0],
            ] as Array<[number, number, number, number]>)),
      ];
      let wIdx = 0;
      for (const [x, y, z, scale] of windows) {
        const sprite = new THREE.Sprite(windowMat);
        sprite.position.set(x, y, z);
        sprite.scale.set(scale, scale, 1);
        sprite.renderOrder = 2;
        sprite.frustumCulled = false;
        sprite.userData.collisionType = 'VisualOnly';
        this.scene.add(sprite);
        this.castleWindowGlows.push({ sprite, base: scale, phase: wIdx * 1.3 + 0.2 });
        wIdx++;
      }
    }

    // Drifting dust motes in the sunlit courtyard (one cheap additive Points draw call).
    if (typeof document !== 'undefined' && getGeometryDetail() !== 'low') {
      const c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      const dctx = c.getContext('2d');
      if (dctx) {
        const dg = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        dg.addColorStop(0, 'rgba(255, 240, 214, 0.9)');
        dg.addColorStop(0.5, 'rgba(255, 224, 180, 0.28)');
        dg.addColorStop(1, 'rgba(255, 224, 180, 0)');
        dctx.fillStyle = dg;
        dctx.fillRect(0, 0, 32, 32);
        const dustTex = new THREE.CanvasTexture(c);
        dustTex.colorSpace = THREE.SRGBColorSpace;
        dustTex.userData.disposeWithWorld = true;
        const COUNT = 160;
        const positions = new Float32Array(COUNT * 3);
        const base = new Float32Array(COUNT * 3);
        const phase = new Float32Array(COUNT);
        let seed = 0x1234567;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < COUNT; i++) {
          const x = (rand() * 2 - 1) * 17;
          const z = (rand() * 2 - 1) * 16;
          const y = 0.5 + rand() * 4.2;
          base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
          positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
          phase[i] = rand() * Math.PI * 2;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = this.track(
          new THREE.PointsMaterial({
            map: dustTex,
            color: '#ffe9c8',
            size: 0.085,
            sizeAttenuation: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            fog: false,
          }),
        );
        const points = new THREE.Points(geo, mat);
        points.frustumCulled = false;
        points.renderOrder = 4;
        points.userData.collisionType = 'VisualOnly';
        this.scene.add(points);
        this.castleDust = { points, positions, base, phase };
      }
    }
  }

  /** Build interior/ray colliders from the generated Blender collision layer. */
  private buildCastleColliders(): void {
    for (const c of CASTLE_COLLIDERS) {
      const box = makeBox(c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ);
      if (c.mode === 'solid') this.interiorBoxes.push(box);
      this.raySolids.push({ box, kind: c.kind });
    }
  }

  /** Invisible perimeter backstops outside the playable clamp (debug + bullet ray limit). */
  private buildCastleBoundary(): void {
    const h = 25;
    const t = 0.6;
    const boxes = [
      makeBox(-h, -h + t, 0, 9, -h, h),
      makeBox(h - t, h, 0, 9, -h, h),
      makeBox(-h, h, 0, 9, -h, -h + t),
      makeBox(-h, h, 0, 9, h - t, h),
    ];
    for (const box of boxes) {
      this.boundaryBoxes.push(box);
      this.raySolids.push({ box, kind: 'wall' });
    }
  }

  private setupLights(): void {
    const isShipment = this.mapId === 'shipment';
    // Bright airy daylight fill so shadows stay readable on both desktop and mobile Low tier.
    const ambient = new THREE.AmbientLight('#b0c6dc', isShipment ? 0.44 : 0.36);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight('#c0d6eb', isShipment ? '#4c5b69' : '#4b5b6b', isShipment ? 1.05 : 0.9);
    this.scene.add(hemi);

    // Lower ~30 degree warm-white key light for clear Destiny 2 daylight sculpting.
    const sun = new THREE.DirectionalLight(isShipment ? '#fff0dc' : '#fff2dc', isShipment ? 2.15 : 2.25);
    sun.position.set(26, isShipment ? 24 : 22, 28);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    const extent = isShipment ? 32 : 38;
    cam.left = -extent;
    cam.right = extent;
    cam.top = isShipment ? 32 : 38;
    cam.bottom = isShipment ? -32 : -38;
    cam.near = 1;
    cam.far = isShipment ? 90 : 120;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);

    const fill = new THREE.DirectionalLight('#7ea6c9', isShipment ? 0.28 : 0.24);
    fill.position.set(-30, 18, -26);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight('#72b2d4', isShipment ? 0.26 : 0.24);
    rim.position.set(-28, 20, -30);
    this.scene.add(rim);
  }

  /** Compensates the missing IBL on low-tier / untextured environments with extra ambient + hemisphere fill. */
  setLowTierLighting(low: boolean): void {
    const isCastle = this.mapId === 'de-castle';
    this.scene.traverse((obj) => {
      const ambient = obj as THREE.AmbientLight;
      const hemi = obj as THREE.HemisphereLight;
      const dir = obj as THREE.DirectionalLight;
      if (ambient.isAmbientLight) {
        if (ambient.userData.baseIntensity === undefined) {
          ambient.userData.baseIntensity = ambient.intensity;
        }
        ambient.intensity = ambient.userData.baseIntensity * (low ? (isCastle ? 1.25 : 1.65) : 1);
      } else if (hemi.isHemisphereLight) {
        if (hemi.userData.baseIntensity === undefined) {
          hemi.userData.baseIntensity = hemi.intensity;
        }
        hemi.intensity = hemi.userData.baseIntensity * (low ? (isCastle ? 1.2 : 1.5) : 1);
      } else if (dir.isDirectionalLight && !dir.castShadow) {
        if (dir.userData.baseIntensity === undefined) {
          dir.userData.baseIntensity = dir.intensity;
        }
        dir.intensity = low ? dir.userData.baseIntensity * (isCastle ? 0.55 : 0) : dir.userData.baseIntensity;
      }
    });
  }

  setShadowMapSize(size: number): void {
    this.scene.traverse((obj) => {
      const light = obj as THREE.DirectionalLight;
      if (!light.isDirectionalLight || !light.castShadow) return;
      if (light.shadow.mapSize.x === size && light.shadow.mapSize.y === size) return;
      light.shadow.mapSize.set(size, size);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    });
  }

  private buildSky(): void {
    const isShipment = this.mapId === 'shipment';
    const isCastle = this.mapId === 'de-castle';
    const sunDir = (isCastle ? new THREE.Vector3(-13, 22, 20) : new THREE.Vector3(26, isShipment ? 24 : 22, 28)).normalize();
    const geo = new THREE.SphereGeometry(320, 24, 12);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(isCastle ? '#22517f' : isShipment ? '#2a3b4e' : '#1e334a') },
        horizonColor: { value: new THREE.Color(isCastle ? '#c8c0b2' : isShipment ? '#758899' : '#7f96aa') },
        lowColor: { value: new THREE.Color(isCastle ? '#8d989e' : isShipment ? '#647686' : '#6c8296') },
        sunDir: { value: sunDir },
        sunColor: { value: new THREE.Color(isCastle ? '#ffcc95' : isShipment ? '#ffe8cf' : '#ffecd2') },
        cloudAmount: { value: isCastle ? 0.66 : 0 },
        cloudColor: { value: new THREE.Color(isCastle ? '#f3e7d6' : '#ffffff') },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -100;
    sky.frustumCulled = false;
    this.scene.add(sky);
    this.materials.push(mat);

    // Zero-cost atmospheric sun halo sprite for soft Destiny 2 backlighting.
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, isCastle ? 'rgba(255, 228, 186, 0.62)' : isShipment ? 'rgba(255, 238, 212, 0.42)' : 'rgba(255, 242, 218, 0.5)');
        grad.addColorStop(0.3, isCastle ? 'rgba(255, 208, 162, 0.26)' : 'rgba(220, 232, 245, 0.18)');
        grad.addColorStop(0.68, isCastle ? 'rgba(255, 190, 140, 0.07)' : 'rgba(195, 214, 232, 0.05)');
        grad.addColorStop(1, 'rgba(195, 214, 232, 0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        const glowTex = new THREE.CanvasTexture(c);
        glowTex.colorSpace = THREE.SRGBColorSpace;
        glowTex.userData.disposeWithWorld = true;
        const glowMat = this.track(
          new THREE.SpriteMaterial({
            map: glowTex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            fog: false,
            opacity: isShipment ? 0.58 : isCastle ? 0.82 : 0.68,
          }),
        );
        const glow = new THREE.Sprite(glowMat);
        glow.position.copy(sunDir).multiplyScalar(280);
        glow.scale.set(isCastle ? 195 : 150, isCastle ? 195 : 150, 1);
        glow.renderOrder = -99;
        glow.frustumCulled = false;
        glow.userData.collisionType = 'VisualOnly';
        this.scene.add(glow);
      }
    }
  }

  /** Grounded contact-shadow AO decals under cover boxes (1 draw call, visible even on Low tier). */
  private buildContactShadows(): void {
    if (typeof document === 'undefined' || this.interiorBoxes.length === 0) return;
    const grounded: Array<{ x: number; z: number; sx: number; sz: number }> = [];
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    for (const box of this.interiorBoxes) {
      if (box.min.y > 0.18) continue;
      box.getSize(size);
      if (size.x < 0.4 || size.z < 0.4 || size.x > 26 || size.z > 26 || size.y < 0.35) continue;
      box.getCenter(center);
      grounded.push({ x: center.x, z: center.z, sx: size.x + 1.05, sz: size.z + 1.05 });
    }
    if (grounded.length === 0) return;

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(10, 16, 24, 0.52)');
    grad.addColorStop(0.55, 'rgba(10, 16, 24, 0.28)');
    grad.addColorStop(1, 'rgba(10, 16, 24, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const aoTex = new THREE.CanvasTexture(c);
    aoTex.userData.disposeWithWorld = true;

    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = this.track(
      new THREE.MeshBasicMaterial({
        map: aoTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const mesh = new THREE.InstancedMesh(geo, mat, grounded.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grounded.length; i++) {
      const g = grounded[i];
      dummy.position.set(g.x, 0.025, g.z);
      dummy.scale.set(g.sx, 1, g.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    mesh.renderOrder = 1;
    mesh.userData.collisionType = 'VisualOnly';
    this.scene.add(mesh);
  }

  private buildFloor(): void {
    const deckSet = createShipmentDeckTextures();
    deckSet.map.repeat.set(8, 6);
    deckSet.roughnessMap.repeat.set(8, 6);
    deckSet.bumpMap.repeat.set(8, 6);
    const floorMat = this.track(
      standardMaterial('#b7c6d3', {
        map: deckSet.map,
        roughnessMap: deckSet.roughnessMap,
        ...bumpParams('primary', deckSet.bumpMap, 0.035),
        roughness: 0.7,
        metalness: 0.6,
        envMapIntensity: 1.05,
      }),
    );
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 44), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Icy approaches into the central "cross".
    const icePathTex = makeIceTexture();
    icePathTex.userData.keep = true;
    icePathTex.repeat.set(1, 3.2);
    icePathTex.wrapS = THREE.RepeatWrapping;
    icePathTex.wrapT = THREE.RepeatWrapping;
    const icePathMat = this.track(
      new THREE.MeshBasicMaterial({
        map: icePathTex,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    for (const s of [1, -1]) {
      const pathMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 11.2), icePathMat);
      pathMesh.rotation.x = -Math.PI / 2;
      pathMesh.position.set(0, 0.012, s * 14.2);
      pathMesh.receiveShadow = false;
      this.scene.add(pathMesh);
    }

    const haloMat = this.track(
      new THREE.MeshBasicMaterial({
        color: '#8fe4ff',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const halo = new THREE.Mesh(new THREE.RingGeometry(5.4, 5.55, 72), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.02;
    this.scene.add(halo);

    // Dark base under everything so no seam ever shows through.
    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      this.track(toonMaterial('#b6dcf5')),
    );
    under.rotation.x = -Math.PI / 2;
    under.position.y = -0.06;
    this.scene.add(under);
  }

  private buildWalls(): void {
    const rng = mulberry32(2025);
    const rockMats = ['#3b4b5c', '#465a6d', '#2f3d4c', '#405263'].map((c) =>
      this.track(toonMaterial(c, { flatShading: false })),
    );
    const capMat = this.track(toonMaterial('#9eb0c0', { flatShading: false }));
    const thinSnowMat = this.track(toonMaterial('#6d8294', { flatShading: false }));

    const addSegment = (
      x: number,
      z: number,
      sx: number,
      sz: number,
      h: number,
      withCrystal = false,
    ) => {
      const mat = rockMats[Math.floor(rng() * rockMats.length)];
      const rock = new THREE.Mesh(autoRoundedBox(sx, h, sz, 2, 0.14), mat);
      rock.position.set(x, h / 2, z);
      rock.castShadow = false;
      rock.receiveShadow = true;
      this.scene.add(rock);
      this.tagLayer(rock, 'OutOfBounds');
      const box = makeBox(x - sx / 2, x + sx / 2, 0, h, z - sz / 2, z + sz / 2);
      this.boundaryBoxes.push(box);
      this.raySolids.push({ box, kind: 'wall' });

      const cap = new THREE.Mesh(
        autoRoundedBox(sx * 1.015 + 0.08, 0.34, sz * 1.015 + 0.08, 2, 0.18),
        rng() > 0.35 ? capMat : thinSnowMat,
      );
      cap.position.set(x + (rng() - 0.5) * 0.1, h + 0.13, z + (rng() - 0.5) * 0.08);
      cap.rotation.y = (rng() - 0.5) * 0.03;
      this.scene.add(cap);

      // Low bevelled skirting beam at the wall/floor junction.
      const sideWall = Math.abs(x) > ARENA_HALF_X;
      const trim =
        sideWall
          ? new THREE.Mesh(autoRoundedBox(0.2, 0.26, sz * 0.94, 2, 0.18), capMat)
          : new THREE.Mesh(autoRoundedBox(sx * 0.94, 0.26, 0.2, 2, 0.18), capMat);
      if (sideWall) {
        trim.position.set(x - Math.sign(x) * (WALL_THICKNESS / 2 + 0.03), 0.13, z);
      } else {
        trim.position.set(x, 0.13, z - Math.sign(z) * (WALL_THICKNESS / 2 + 0.03));
      }
      trim.receiveShadow = true;
      this.scene.add(trim);

      if (withCrystal) {
        const crystal = new THREE.Mesh(
          new THREE.ConeGeometry(0.85 + rng() * 0.35, 2.6 + rng() * 1.2, 5),
          this.track(
            pbrMaterial('#a4deef', {
              flatShading: false,
              transparent: true,
              opacity: 0.9,
              roughness: 0.12,
              clearcoat: 0.8,
              clearcoatRoughness: 0.08,
              emissive: new THREE.Color('#6fd3f5'),
              emissiveIntensity: 0.85,
              envMapIntensity: 0.95,
            }),
          ),
        );
        crystal.position.set(x + (rng() - 0.5) * 1.2, h + 1.2, z + (rng() - 0.5) * 0.7);
        crystal.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
        this.scene.add(crystal);
      }
    };

    // East and west cliff walls.
    const segLenNS = 44.8 / 12;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const z = -22.4 + segLenNS * (i + 0.5);
        const h = 6.3 + rng() * 1.1;
        addSegment(side * (ARENA_HALF_X + WALL_THICKNESS / 2), z, WALL_THICKNESS, segLenNS + 0.04, h, i % 4 === 1);
      }
    }

    // North and south cliff walls.
    const segLenEW = 64.8 / 16;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const x = -32.4 + segLenEW * (i + 0.5);
        const h = 6.35 + rng() * 1.05;
        addSegment(x, side * (ARENA_HALF_Z + WALL_THICKNESS / 2), segLenEW + 0.04, WALL_THICKNESS, h, i % 5 === 2);
      }
    }

    // Chunky corner bastions.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const h = 8.6;
        const rock = new THREE.Mesh(
          autoRoundedBox(4.4, h, 4.4, 2, 0.12),
          rockMats[Math.floor(rng() * rockMats.length)],
        );
        rock.position.set(sx * 31.8, h / 2, sz * 22.2);
        this.scene.add(rock);
        this.tagLayer(rock, 'OutOfBounds');
        const box = makeBox(sx * 31.8 - 2.2, sx * 31.8 + 2.2, 0, h, sz * 22.2 - 2.2, sz * 22.2 + 2.2);
        this.boundaryBoxes.push(box);
        this.raySolids.push({ box, kind: 'wall' });
        const cap = new THREE.Mesh(autoRoundedBox(4.6, 0.5, 4.6, 2, 0.2), capMat);
        cap.position.set(sx * 31.8, h + 0.2, sz * 22.2);
        this.scene.add(cap);
        const crystal = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 3.6, 5),
          this.track(
            pbrMaterial('#96d8ea', {
              flatShading: false,
              transparent: true,
              opacity: 0.9,
              roughness: 0.12,
              clearcoat: 0.8,
              clearcoatRoughness: 0.08,
              emissive: new THREE.Color('#6fd3f5'),
              emissiveIntensity: 0.8,
              envMapIntensity: 0.95,
            }),
          ),
        );
        crystal.position.set(sx * 30.6, h + 1.7, sz * 21.0);
        crystal.rotation.y = rng() * Math.PI;
        this.scene.add(crystal);
      }
    }
  }

  private buildPlatform(): void {
    const iceTex = makeIceTexture();
    iceTex.userData.keep = true;
    const iceNormal = makeIceNormalMap();
    const iceRoughness = makeIceRoughnessMap();
    const topIceMat = this.track(
      standardMaterial('#c8e2ed', {
        map: iceTex,
        normalMap: iceNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: iceRoughness,
        roughness: 0.4,
        emissive: new THREE.Color('#0a3c57'),
        emissiveIntensity: 0.03,
        envMapIntensity: 0.78,
      }),
    );
    const sideIceMat = this.track(
      standardMaterial('#4f9fc9', {
        normalMap: iceNormal,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughness: 0.32,
        emissive: new THREE.Color('#0b3c59'),
        emissiveIntensity: 0.03,
        envMapIntensity: 0.8,
      }),
    );
    const trimMat = this.track(
      standardMaterial('#a9d8e8', {
        roughness: 0.32,
        emissive: new THREE.Color('#2f8fb4'),
        emissiveIntensity: 0.8,
        envMapIntensity: 0.75,
      }),
    );
    const trimGlow = this.track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#7fd6ee').multiplyScalar(1.15),
        transparent: true,
        opacity: 0.55,
      }),
    );

    const base = new THREE.Mesh(autoRoundedBox(8, PLATFORM_HEIGHT, 8, 2, 0.1), sideIceMat);
    base.position.y = PLATFORM_HEIGHT / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    this.tagLayer(base, 'BulletHitbox');
    this.scene.add(base);

    const top = new THREE.Mesh(new THREE.PlaneGeometry(PLATFORM_HALF * 2, PLATFORM_HALF * 2), topIceMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = PLATFORM_HEIGHT + 0.006;
    top.receiveShadow = true;
    this.scene.add(top);

    // Raised rim around the frozen top.
    for (const s of [1, -1]) {
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.1, 0.22), trimMat);
      r1.position.set(0, PLATFORM_HEIGHT + 0.04, s * 3.95);
      this.scene.add(r1);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 8.2), trimMat);
      r2.position.set(s * 3.95, PLATFORM_HEIGHT + 0.04, 0);
      this.scene.add(r2);
    }

    // Glowing seams on the sides.
    for (const s of [1, -1]) {
      const g1 = new THREE.Mesh(new THREE.PlaneGeometry(8.04, 0.08), trimGlow);
      g1.position.set(0, PLATFORM_HEIGHT - 0.11, s * 4.01);
      g1.rotation.y = s > 0 ? 0 : Math.PI;
      this.scene.add(g1);
      const g2 = new THREE.Mesh(new THREE.PlaneGeometry(8.04, 0.08), trimGlow);
      g2.position.set(s * 4.01, PLATFORM_HEIGHT - 0.11, 0);
      g2.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(g2);
    }

    // Ramp wedge (south), then rotated for the north side.
    const southRamp = new THREE.Group();
    const slope = Math.atan2(PLATFORM_HEIGHT, RAMP_RUN);
    const slopeLen = Math.hypot(RAMP_RUN, PLATFORM_HEIGHT);
    const rampMat = sideIceMat;
    const wedge = makeRampGeometry(RAMP_HALF_WIDTH * 2, RAMP_RUN, PLATFORM_HEIGHT, false);
    const wedgeMesh = new THREE.Mesh(wedge, rampMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    this.tagLayer(wedgeMesh, 'BulletHitbox');
    southRamp.add(wedgeMesh);

    const rampTopMat = this.track(
      toonMaterial('#b9f0ff', {
        emissive: new THREE.Color('#124f6e'),
        emissiveIntensity: 0.18,
        flatShading: false,
      }),
    );
    const rampTop = new THREE.Mesh(new THREE.PlaneGeometry(RAMP_HALF_WIDTH * 2, slopeLen), rampTopMat);
    rampTop.rotation.x = slope - Math.PI / 2;
    rampTop.position.y = PLATFORM_HEIGHT / 2 + 0.012;
    rampTop.receiveShadow = true;
    southRamp.add(rampTop);

    // Snowy tread strips make the ramp readable from a distance.
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HALF_WIDTH * 1.86, 0.035, 0.16), trimMat);
      strip.position.set(0, PLATFORM_HEIGHT * t + 0.035, RAMP_RUN * (0.5 - t));
      strip.rotation.x = slope;
      southRamp.add(strip);
    }

    southRamp.position.set(0, 0, PLATFORM_HALF + RAMP_RUN / 2);
    this.scene.add(southRamp);

    const northRamp = southRamp.clone(false);
    northRamp.rotation.y = Math.PI;
    northRamp.position.set(0, 0, -(PLATFORM_HALF + RAMP_RUN / 2));
    this.scene.add(northRamp);

    // Central emblem: a glowing snowflake-ish star under a ring of ice.
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: '#9bd9ec',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = PLATFORM_HEIGHT + 0.02;
    this.scene.add(ring);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 1.2), ringMat);
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = (i / 6) * Math.PI * 2;
      spoke.position.set(
        Math.sin((i / 6) * Math.PI * 2) * 0.55,
        PLATFORM_HEIGHT + 0.02,
        Math.cos((i / 6) * Math.PI * 2) * 0.55,
      );
      this.scene.add(spoke);
    }

    // Platform is a ray blocker (sides) and ground surface.
    const platformBox = makeBox(-PLATFORM_HALF, PLATFORM_HALF, 0, PLATFORM_HEIGHT, -PLATFORM_HALF, PLATFORM_HALF);
    this.raySolids.push({ box: platformBox, kind: 'platform' });
  }

  private buildObstacles(): void {
    const crateSet = createShipmentPanelTextures('crate');
    const crateMat = this.track(
      standardMaterial('#ffffff', {
        map: crateSet.map,
        roughnessMap: crateSet.roughnessMap,
        ...bumpParams('primary', crateSet.bumpMap, 0.032),
        roughness: 0.85,
        metalness: 0.25,
        envMapIntensity: 0.85,
      }),
    );
    const snowMat = this.track(toonMaterial('#c6d5e2'));
    const snowDim = this.track(toonMaterial('#92a6b8'));
    const iceTex = makeIceTexture();
    iceTex.userData.keep = true;
    const iceNormal = makeIceNormalMap();
    const iceMat = this.track(
      standardMaterial('#b9dbe8', {
        map: iceTex,
        normalMap: iceNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.3,
        emissive: new THREE.Color('#0b3a57'),
        emissiveIntensity: 0.03,
        envMapIntensity: 0.8,
      }),
    );
    const crystalMat = this.track(
      pbrMaterial('#7dd1ef', {
        flatShading: false,
        transparent: true,
        opacity: 0.92,
        roughness: 0.12,
        clearcoat: 0.8,
        clearcoatRoughness: 0.08,
        emissive: new THREE.Color('#6fd3f5'),
        emissiveIntensity: 0.85,
        envMapIntensity: 0.95,
      }),
    );

    for (const def of OBSTACLES) {
      this.buildObstacle(def, { crateMat, snowMat, snowDim, iceMat, crystalMat });
      const surface: SoundSurface =
        def.kind === 'snow' ? 'snow' : def.kind === 'crate' ? 'wood' : 'ice';
      for (const layer of iceObstacleLayers(def)) {
        const box = makeBox(
          def.x - layer.w / 2,
          def.x + layer.w / 2,
          layer.y0,
          layer.y0 + layer.h,
          def.z - layer.d / 2,
          def.z + layer.d / 2,
        );
        this.interiorBoxes.push(box);
        this.surfaceBoxes.push({ box, surface });
        this.raySolids.push({ box, kind: def.kind });
      }
    }
  }

  private buildObstacle(
    def: ObstacleDef,
    mats: {
      crateMat: THREE.Material;
      snowMat: THREE.Material;
      snowDim: THREE.Material;
      iceMat: THREE.Material;
      crystalMat: THREE.Material;
    },
  ): void {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);

    if (def.kind === 'crate') {
      const body = new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.14), mats.crateMat);
      body.position.y = def.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this.tagLayer(body, 'BulletHitbox');
      g.add(body);

      const cap = new THREE.Mesh(
        autoRoundedBox(def.w * 1.035, 0.13, def.d * 1.035, 2, 0.2),
        mats.snowMat,
      );
      cap.position.y = def.h - 0.015;
      g.add(cap);

      // A small snow drift curling over one top edge.
      const drift = new THREE.Mesh(new THREE.SphereGeometry(def.w * 0.22, 8, 5), mats.snowDim);
      drift.scale.set(1.5, 0.28, 1);
      drift.position.set(def.w * 0.24, def.h + 0.05, def.d * 0.38);
      g.add(drift);
    } else if (def.kind === 'ice') {
      const body = new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.1), mats.iceMat);
      body.position.y = def.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this.tagLayer(body, 'BulletHitbox');
      g.add(body);
      const cap = new THREE.Mesh(autoRoundedBox(def.w * 1.06, 0.12, def.d * 1.02, 2, 0.2), mats.snowMat);
      cap.position.y = def.h - 0.02;
      g.add(cap);

      // A jagged ice crown.
      for (let k = 0; k < 3; k++) {
        const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5 + k * 0.12, 5), mats.crystalMat);
        crystal.position.set(def.w * 0.4, def.h + 0.14 + k * 0.04, (k - 1) * def.d * 0.28);
        crystal.rotation.z = (k - 1) * 0.18;
        g.add(crystal);
      }
    } else if (def.kind === 'snow') {
      const layers = iceObstacleLayers(def);
      layers.forEach((layer, index) => {
        const block = new THREE.Mesh(
          autoRoundedBox(layer.w, layer.h, layer.d, 2, 0.14),
          index === layers.length - 1 ? mats.snowDim : mats.snowMat,
        );
        block.position.set(0, layer.y0 + layer.h / 2, 0);
        block.castShadow = true;
        block.receiveShadow = true;
        this.tagLayer(block, 'BulletHitbox');
        g.add(block);
      });

      // Ice bricks pressed into the snow give the bank a colder, hand-built look.
      const baseH = layers[0].h;
      for (let k = 0; k < 3; k++) {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(def.w * 0.17, 0.27, 0.05),
          mats.crystalMat,
        );
        block.position.set(
          -def.w * 0.28 + k * def.w * 0.28,
          baseH * 0.44 + (k % 2) * 0.16,
          def.d * 0.48,
        );
        g.add(block);
      }
    } else if (def.h >= 10) {
      // Super-tall ice columns: uniform width top-to-bottom, same ice material as the center bastion.
      const body = new THREE.Mesh(autoRoundedBox(def.w, def.h, def.d, 2, 0.09), mats.iceMat);
      body.position.y = def.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this.tagLayer(body, 'BulletHitbox');
      g.add(body);
    } else {
      // Stepped crystal pillar: three exact hitboxes match the three visible blocks.
      for (const layer of iceObstacleLayers(def)) {
        const crystal = new THREE.Mesh(
          autoRoundedBox(layer.w, layer.h, layer.d, 2, 0.12),
          mats.crystalMat,
        );
        crystal.position.set(0, layer.y0 + layer.h / 2, 0);
        crystal.castShadow = true;
        crystal.receiveShadow = true;
        this.tagLayer(crystal, 'BulletHitbox');
        g.add(crystal);
      }

      const base = new THREE.Mesh(new THREE.SphereGeometry(def.w * 0.48, 10, 6), mats.snowMat);
      base.scale.y = 0.34;
      base.position.y = 0.12;
      base.receiveShadow = true;
      g.add(base);
    }

    this.scene.add(g);
  }

  private buildBanners(): void {
    const blueTex = makeBannerTexture('#2769c8', '#0b2d6b', 'BLUE', '#a9dcff');
    const redTex = makeBannerTexture('#e85335', '#7e1d1c', 'RED', '#ffd089');
    blueTex.userData.keep = true;
    redTex.userData.keep = true;
    const blueMat = this.track(new THREE.MeshBasicMaterial({ map: blueTex, side: THREE.DoubleSide, toneMapped: false }));
    const redMat = this.track(new THREE.MeshBasicMaterial({ map: redTex, side: THREE.DoubleSide, toneMapped: false }));

    const addBanner = (
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rotY: number,
      w: number,
      h: number,
    ) => {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      banner.position.set(x, y, z);
      banner.rotation.y = rotY;
      this.scene.add(banner);
    };

    // Back walls: team banners face into the arena.
    addBanner(blueMat, 0, 4.7, ARENA_HALF_Z - 0.06, Math.PI, 7.2, 3.6);
    addBanner(redMat, 0, 4.7, -ARENA_HALF_Z + 0.06, 0, 7.2, 3.6);

    // Side walls near each team's spawn.
    addBanner(blueMat, ARENA_HALF_X - 0.06, 4.45, 12.6, -Math.PI / 2, 5.6, 2.8);
    addBanner(blueMat, -ARENA_HALF_X + 0.06, 4.45, 12.6, Math.PI / 2, 5.6, 2.8);
    addBanner(redMat, ARENA_HALF_X - 0.06, 4.45, -12.6, -Math.PI / 2, 5.6, 2.8);
    addBanner(redMat, -ARENA_HALF_X + 0.06, 4.45, -12.6, Math.PI / 2, 5.6, 2.8);
  }

  private buildSpawnPads(): void {
    const blueMat = this.track(
      new THREE.MeshBasicMaterial({
        color: '#5db4ff',
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const redMat = this.track(
      new THREE.MeshBasicMaterial({
        color: '#ff7a5c',
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    for (const team of ['blue', 'red'] as const) {
      const mat = team === 'blue' ? blueMat : redMat;
      for (const s of TEAM_SPAWNS[team]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.55, 22), mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(s.x, 0.022, s.z);
        this.scene.add(ring);
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 14), mat);
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(s.x, 0.023, s.z);
        this.scene.add(dot);
      }
    }
  }

  private buildScenery(): void {
    const rng = mulberry32(77);

    // Distant low-poly mountain ring.
    const mountainMat = this.track(toonMaterial('#40546a', { flatShading: false }));
    const peakMat = this.track(toonMaterial('#9eb3c6', { flatShading: false }));
    for (let i = 0; i < 11; i++) {
      const angle = (i / 11) * Math.PI * 2 + 0.3;
      const dist = 112 + rng() * 38;
      const h = 34 + rng() * 34;
      const r = 26 + rng() * 16;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const mountain = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5 + Math.floor(rng() * 2)), mountainMat);
      mountain.position.set(x, h / 2 - 5, z);
      mountain.rotation.y = rng() * Math.PI;
      this.scene.add(mountain);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r * 0.52, h * 0.48, 5), peakMat);
      peak.position.set(x, h - 5 - h * 0.24 + 0.6, z);
      peak.rotation.y = mountain.rotation.y;
      this.scene.add(peak);
    }

    // Pine forest behind the cliffs, built with instancing.
    const treePositions: Array<{ x: number; z: number; scale: number; rot: number }> = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        treePositions.push({
          x: -48 + i * 8.6 + (rng() - 0.5) * 2.4,
          z: side * (26.4 + rng() * 6.5),
          scale: 0.75 + rng() * 0.55,
          rot: rng() * Math.PI,
        });
      }
      for (let i = 0; i < 8; i++) {
        treePositions.push({
          x: side * (37.5 + rng() * 5.5),
          z: -31 + i * 8.8 + (rng() - 0.5) * 2.5,
          scale: 0.8 + rng() * 0.6,
          rot: rng() * Math.PI,
        });
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 2.2, 6);
    const trunkMat = this.track(toonMaterial('#3a4652', { flatShading: false }));
    const tierGeo = [
      new THREE.ConeGeometry(2.35, 3.8, 8),
      new THREE.ConeGeometry(1.85, 3.4, 8),
      new THREE.ConeGeometry(1.35, 3.1, 8),
    ];
    const tierHeights = [3.35, 5.4, 7.25];
    const tierMatA = this.track(toonMaterial('#2f554f', { flatShading: false }));
    const tierMatB = this.track(toonMaterial('#3f6a62', { flatShading: false }));
    const tierMats = [tierMatA, tierMatB, tierMatA];

    const dummy = new THREE.Object3D();
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    for (let i = 0; i < treePositions.length; i++) {
      const p = treePositions[i];
      dummy.position.set(p.x, 0.95, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks);

    tierGeo.forEach((geo, tier) => {
      const inst = new THREE.InstancedMesh(geo, tierMats[tier], treePositions.length);
      for (let i = 0; i < treePositions.length; i++) {
        const p = treePositions[i];
        dummy.position.set(p.x, tierHeights[tier] * p.scale, p.z);
        dummy.rotation.set(0, p.rot + tier * 0.6, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    });

    // A handful of snowcaps / snowmen just inside the corners for charm (non-colliding, out of the lanes).
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const snowPile = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 10, 6),
          this.track(toonMaterial('#c7d6e2')),
        );
        snowPile.scale.set(1.6, 0.38, 1.15);
        snowPile.position.set(sx * 28.7, 0.15, sz * 18.8);
        snowPile.receiveShadow = true;
        this.scene.add(snowPile);
      }
    }
  }

  private buildSnow(): void {
    const count = 700;
    const rng = mulberry32(8181);
    this.snowPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const f: SnowFlake = {
        angle: rng() * Math.PI * 2,
        radius: 2.6 + rng() * 15.5,
        y: rng() * 14,
        speed: 0.55 + rng() * 1.05,
        phase: rng() * Math.PI * 2,
        drift: 0.25 + rng() * 0.5,
      };
      this.snowFlakes.push(f);
      this.snowPositions[i * 3] = Math.cos(f.angle) * f.radius;
      this.snowPositions[i * 3 + 1] = f.y;
      this.snowPositions[i * 3 + 2] = Math.sin(f.angle) * f.radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const dot = makeDotTexture();
    dot.userData.keep = true;
    const mat = new THREE.PointsMaterial({
      map: dot,
      size: 0.07,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: true,
      color: '#f7fdff',
      alphaTest: 0.01,
    });
    mat.userData.keep = true;
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.renderOrder = 10;
    this.scene.add(this.snowPoints);
  }

  update(dt: number, cameraX: number, cameraZ: number, matchTime = 0): void {
    this.elapsed += dt;
    const t = this.elapsed;

    if (this.snowPoints && this.snowPositions) {
      this.snowPoints.position.set(cameraX, 0, cameraZ);
      for (let i = 0; i < this.snowFlakes.length; i++) {
        const f = this.snowFlakes[i];
        f.y -= f.speed * dt;
        if (f.y < 0) f.y += 14;
        const drift = Math.sin(t * 0.7 + f.phase) * f.drift;
        const drift2 = Math.cos(t * 0.45 + f.phase * 1.7) * f.drift * 0.6;
        this.snowPositions[i * 3] = Math.cos(f.angle) * f.radius + drift;
        this.snowPositions[i * 3 + 1] = f.y;
        this.snowPositions[i * 3 + 2] = Math.sin(f.angle) * f.radius + drift2;
      }
      (this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.fountainWater) {
      this.fountainWater.position.y = 0.78 + Math.sin(t * 3.2) * 0.025;
    }

    for (const pad of this.healthPads) {
      const ready = matchTime >= pad.cooldownUntil;
      pad.floatingGroup.visible = ready;
      pad.ringMesh.visible = ready;
      if (ready) {
        pad.floatingGroup.position.y = 0.86 + Math.sin(t * 2.8) * 0.1;
        pad.floatingGroup.rotation.y = t * 1.7;
      }
    }

    if (this.destinyPrisms.length > 0) {
      for (let i = 0; i < this.destinyPrisms.length; i++) {
        const prism = this.destinyPrisms[i];
        prism.position.y = 1.5 + Math.sin(t * 2.1 + i * 1.4) * 0.14;
        prism.rotation.y = t * 1.35 + i * 0.7;
      }
    }
    if (this.destinyDebris) {
      const data = this.destinyDebris.userData.debris as
        | Array<{ mesh: THREE.Mesh; baseY: number; phase: number; spin: number }>
        | undefined;
      if (data) {
        for (const item of data) {
          item.mesh.position.y = item.baseY + Math.sin(t * 0.35 + item.phase) * 0.55;
          item.mesh.rotation.y += dt * item.spin;
          item.mesh.rotation.x += dt * item.spin * 0.35;
        }
      }
    }
    if (this.destinyLights.length > 0) {
      for (let i = 0; i < this.destinyLights.length; i++) {
        const light = this.destinyLights[i];
        light.intensity = 3.8 + Math.sin(t * 8.5 + i * 2.1) * 0.7 + Math.sin(t * 13.2 + i) * 0.35;
      }
    }

    if (this.castleFlicker.length > 0) {
      for (let i = 0; i < this.castleFlicker.length; i++) {
        const f = this.castleFlicker[i];
        const flick =
          0.88 +
          0.08 * Math.sin(t * f.speed + f.phase) +
          0.05 * Math.sin(t * f.speed * 2.37 + f.phase * 1.9);
        f.light.intensity = f.base * flick;
        const s = f.spriteBase * (0.9 + 0.14 * flick);
        f.sprite.scale.set(s, s, 1);
      }
    }
    if (this.castleWindowGlows.length > 0) {
      for (let i = 0; i < this.castleWindowGlows.length; i++) {
        const w = this.castleWindowGlows[i];
        const s = w.base * (0.96 + 0.06 * Math.sin(t * 1.3 + w.phase));
        w.sprite.scale.set(s, s, 1);
      }
    }
    if (this.castleDust) {
      const { points, positions, base, phase } = this.castleDust;
      const count = phase.length;
      for (let i = 0; i < count; i++) {
        const p = phase[i];
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        positions[i * 3] = bx + Math.sin(t * 0.24 + p) * 0.55 + Math.sin(t * 0.11 + p * 1.7) * 0.35;
        positions[i * 3 + 1] = by + Math.sin(t * 0.18 + p * 1.3) * 0.35;
        positions[i * 3 + 2] = bz + Math.cos(t * 0.2 + p * 0.8) * 0.55;
      }
      (points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  resetPickups(): void {
    for (const pad of this.healthPads) {
      pad.cooldownUntil = 0;
      pad.floatingGroup.visible = true;
      pad.ringMesh.visible = true;
    }
  }

  /** Clears map-specific transient state when a cached world is reused for a new match. */
  resetForMatch(): void {
    this.resetPickups();
    this.setDestinyGateLocked(false);
    this.setDestinyConduitCleared(false);
    if (this.spookyDoorIntact) this.spookyDoorIntact.visible = true;
    if (this.spookyDoorBroken) this.spookyDoorBroken.visible = false;
  }

  /** Toggles the golden energy barrier across the Destiny entrance gate. */
  setDestinyGateLocked(locked: boolean): void {
    if (!this.destinyGateBarrier) return;
    this.destinyGateBarrier.visible = locked;
  }

  /** Switches the golden conduit / prism emissive look between combat and cleared states. */
  setDestinyConduitCleared(cleared: boolean): void {
    const color = cleared ? '#65f6d2' : '#ffca55';
    const emissive = cleared ? '#2ee6b5' : '#ffae28';
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!mat || !mat.emissive) return;
      if (mat.userData?.destinyConduit) {
        mat.color.set(color);
        mat.emissive.set(emissive);
      }
    });
  }

  /** If a ready health pad is within pickup range, consume it and return healed HP. */
  tryCollectHealth(x: number, z: number, matchTime: number): number {
    for (const pad of this.healthPads) {
      if (matchTime < pad.cooldownUntil) continue;
      if (Math.hypot(x - pad.def.x, z - pad.def.z) <= 1.35) {
        pad.cooldownUntil = matchTime + pad.def.cooldown;
        pad.floatingGroup.visible = false;
        pad.ringMesh.visible = false;
        return pad.def.healAmount;
      }
    }
    return 0;
  }

  spawnYaw(team: Team): number {
    if (this.mapId === 'shipment') return shipmentSpawnYaw(team);
    if (this.mapId === 'italian-town') return italianSpawnYaw(team);
    if (this.mapId === 'de-castle') return castleSpawnYaw(team);
    if (this.mapId === 'spooky-house') return 0;
    if (this.mapId === 'destiny-arena') return 0;
    return iceSpawnYaw(team);
  }

  /**
   * Yaw from a specific spawn pad toward the enemy team's spawn-pad centroid,
   * using the game's forward convention `(-sin(yaw), -cos(yaw))`.
   */
  spawnFacingYaw(team: Team, spawn: { x: number; z: number }): number {
    if (this.mapId === 'de-castle') {
      // Look along the spawn terrace toward the team's bridge corridor instead of staring
      // into the nearby shadowed corner tower / enemy-spawn centroid.
      const target = team === 'blue' ? { x: -22.2, z: -12.8 } : { x: 21.7, z: 2.0 };
      const dx = target.x - spawn.x;
      const dz = target.z - spawn.z;
      if (Math.hypot(dx, dz) > 0.1) return Math.atan2(-dx, -dz);
    }
    const enemySpawns = this.spawns[team === 'blue' ? 'red' : 'blue'];
    if (!enemySpawns || enemySpawns.length === 0) return this.spawnYaw(team);
    let sx = 0;
    let sz = 0;
    for (const pad of enemySpawns) {
      sx += pad.x;
      sz += pad.z;
    }
    const dx = sx / enemySpawns.length - spawn.x;
    const dz = sz / enemySpawns.length - spawn.z;
    if (Math.hypot(dx, dz) < 1e-4) return this.spawnYaw(team);
    return Math.atan2(-dx, -dz);
  }

  pickBotGoalRect(
    team: Team,
    lane: BotLane,
    isSniper: boolean,
  ): { minX: number; maxX: number; minZ: number; maxZ: number } {
    if (this.mapId === 'shipment') {
      const base =
        lane === 'west'
          ? { minX: -19.0, maxX: -10.2, minZ: -16.2, maxZ: 0.6 }
          : lane === 'east'
            ? { minX: 10.2, maxX: 19.0, minZ: -8.6, maxZ: 11.0 }
            : { minX: -7.5, maxX: 7.5, minZ: -14.0, maxZ: 2.0 };
      if (team === 'blue') return base;
      return {
        minX: -base.maxX,
        maxX: -base.minX,
        minZ: -base.maxZ,
        maxZ: -base.minZ,
      };
    }
    if (this.mapId === 'italian-town') {
      return italianBotGoalRect(team, lane, isSniper);
    }
    if (this.mapId === 'de-castle') {
      return castleBotGoalRect(team, lane, isSniper);
    }
    if (this.mapId === 'destiny-arena') {
      return destinyBotGoalRect(team, lane, isSniper);
    }
    const teamSign = team === 'blue' ? 1 : -1;
    const [minX, maxX] = BOT_LANE_X[lane];
    let z1: number;
    let z2: number;
    if (isSniper) {
      z1 = teamSign * 2.5;
      z2 = teamSign * 16;
    } else {
      z1 = teamSign * -17;
      z2 = teamSign * 0.5;
    }
    if (z1 > z2) [z1, z2] = [z2, z1];
    return { minX, maxX, minZ: z1, maxZ: z2 };
  }

  /**
   * Walkable surface height. When `feetY` is supplied on a map with jumpable cover,
   * low obstacle tops within vaulting reach are also valid surfaces.
   */
  groundHeight(x: number, z: number, feetY?: number): number {
    let best =
      this.mapId === 'shipment'
        ? 0
        : this.mapId === 'italian-town'
        ? italianGroundHeightAt(x, z)
        : this.mapId === 'spooky-house'
          ? spookyGroundHeightAt(x, z)
          : this.mapId === 'destiny-arena'
            ? destinyGroundHeightAt(x, z)
            : this.mapId === 'de-castle'
              ? castleGroundHeightAt(x, z)
              : groundHeightAt(x, z);
    if (!this.jumpableCover || feetY === undefined) return best;
    const limit = feetY + JUMPABLE_COVER_STEP_TOLERANCE + 0.001;
    const eps = 0.001;
    for (const box of this.interiorBoxes) {
      if (
        x < box.min.x - eps ||
        x > box.max.x + eps ||
        z < box.min.z - eps ||
        z > box.max.z + eps
      ) {
        continue;
      }
      const top = box.max.y;
      if (top > best && top <= limit) best = top;
    }
    return best;
  }

  /** Resolve a walking body against cover and arena bounds. */
  collideMove(
    x: number,
    z: number,
    radius: number,
    feetY?: number,
  ): { x: number; z: number; moved: boolean } {
    const collisionY =
      this.jumpableCover && feetY !== undefined
        ? feetY + JUMPABLE_COVER_STEP_TOLERANCE + 0.001
        : undefined;
    const boxResolved = resolveCircleXZ({ x, z }, radius, this.interiorBoxes, collisionY);
    const resolved =
      this.mapId === 'de-castle'
        ? resolveCastleTowerCircles(boxResolved.x, boxResolved.z, radius, feetY ?? 0)
        : boxResolved;
    const circlePushed = resolved.x !== boxResolved.x || resolved.z !== boxResolved.z;
    const clamped =
      this.mapId === 'shipment'
        ? {
            x: Math.max(-SHIPMENT_HALF_X + radius, Math.min(SHIPMENT_HALF_X - radius, resolved.x)),
            z: Math.max(-SHIPMENT_HALF_Z + radius, Math.min(SHIPMENT_HALF_Z - radius, resolved.z)),
          }
        : this.mapId === 'italian-town'
          ? {
              x: Math.max(-ITALIAN_HALF_X + radius, Math.min(ITALIAN_HALF_X - radius, resolved.x)),
              z: Math.max(-ITALIAN_HALF_Z + radius, Math.min(ITALIAN_HALF_Z - radius, resolved.z)),
            }
        : this.mapId === 'de-castle'
          ? {
              x: Math.max(-CASTLE_HALF + radius, Math.min(CASTLE_HALF - radius, resolved.x)),
              z: Math.max(-CASTLE_HALF + radius, Math.min(CASTLE_HALF - radius, resolved.z)),
            }
        : clampToArena(resolved.x, resolved.z, radius);
    const moved = Math.hypot(clamped.x - x, clamped.z - z) > 1e-5;
    return { x: clamped.x, z: clamped.z, moved: moved || boxResolved.collided || circlePushed };
  }

  /**
   * Highest obstacle top at (x,z) that is above `feetY` but low enough for a jump
   * (`maxRise`). Used by bot AI to decide when to hop onto/over low cover.
   */
  coverTopAt(x: number, z: number, feetY: number, maxRise: number): number | null {
    if (!this.jumpableCover) return null;
    let best: number | null = null;
    for (const box of this.interiorBoxes) {
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
      const rise = box.max.y - feetY;
      if (rise > 0.05 && rise <= maxRise && (best === null || box.max.y > best)) {
        best = box.max.y;
      }
    }
    return best;
  }

  /** Footstep/impact material under a point (uses the highest reachable cover top). */
  surfaceAt(x: number, z: number, feetY?: number): SoundSurface {
    let surface: SoundSurface =
      this.mapId === 'spooky-house'
        ? 'wood'
        : this.mapId === 'italian-town' ||
            this.mapId === 'destiny-arena' ||
            this.mapId === 'shipment' ||
            this.mapId === 'de-castle'
          ? 'stone'
          : 'ice';
    if (feetY === undefined || this.surfaceBoxes.length === 0) return surface;
    const limit = feetY + JUMPABLE_COVER_STEP_TOLERANCE + 0.001;
    let best = -Infinity;
    for (const entry of this.surfaceBoxes) {
      const box = entry.box;
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
      if (box.max.y <= limit && box.max.y > best) {
        best = box.max.y;
        surface = entry.surface;
      }
    }
    return surface;
  }

  isPointClear(x: number, z: number, clearance = 0.46): boolean {
    const limX =
      this.mapId === 'shipment'
        ? SHIPMENT_HALF_X - clearance
        : this.mapId === 'italian-town'
          ? ITALIAN_HALF_X - clearance
          : this.mapId === 'de-castle'
            ? CASTLE_HALF - clearance
            : 29.62;
    const limZ =
      this.mapId === 'shipment'
        ? SHIPMENT_HALF_Z - clearance
        : this.mapId === 'italian-town'
          ? ITALIAN_HALF_Z - clearance
          : this.mapId === 'de-castle'
            ? CASTLE_HALF - clearance
            : 19.2;
    if (Math.abs(x) > limX || Math.abs(z) > limZ) return false;
    if (!isClearOfBoxes(x, z, clearance, this.interiorBoxes)) return false;
    if (this.mapId === 'de-castle') return castleClearOfTowerCircles(x, z, clearance);
    return true;
  }

  raycast(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance = 220): WorldRayHit | null {
    let best: WorldRayHit | null = null;

    const consider = (hit: { distance: number; point: THREE.Vector3; normal: THREE.Vector3 } | null, kind: SurfaceKind) => {
      if (!hit || hit.distance > maxDistance) return;
      if (!best || hit.distance < best.distance) {
        best = { distance: hit.distance, point: hit.point, normal: hit.normal, kind };
      }
    };

    for (const solid of this.raySolids) {
      consider(rayBox(origin, direction, solid.box, maxDistance), solid.kind);
    }

    // Floor.
    const floorHit = rayPlaneY(origin, direction, 0, maxDistance);
    const floorInBounds =
      floorHit &&
      (this.mapId === 'destiny-arena'
        ? destinyIsOnMap(floorHit.point.x, floorHit.point.z)
        : this.mapId === 'shipment'
          ? Math.abs(floorHit.point.x) <= SHIPMENT_HALF_X + 0.2 &&
            Math.abs(floorHit.point.z) <= SHIPMENT_HALF_Z + 0.2
          : this.mapId === 'italian-town'
            ? Math.abs(floorHit.point.x) <= ITALIAN_HALF_X + 0.2 &&
              Math.abs(floorHit.point.z) <= ITALIAN_HALF_Z + 0.2
          : this.mapId === 'de-castle'
            ? Math.abs(floorHit.point.x) <= CASTLE_HALF + 0.2 &&
              Math.abs(floorHit.point.z) <= CASTLE_HALF + 0.2 &&
              castleGroundHeightAt(floorHit.point.x, floorHit.point.z) > -0.05
          : Math.abs(floorHit.point.x) <= ARENA_HALF_X + 0.2 &&
            Math.abs(floorHit.point.z) <= ARENA_HALF_Z + 0.2);
    if (floorHit && floorInBounds) {
      consider(floorHit, 'floor');
    }

    if (this.mapId === 'shipment') return best;

    if (this.mapId === 'de-castle') {
      // Dry moat floor sits below the y=0 ground plane; ramps/stairs are visual-only surfaces.
      const moatHit = rayPlaneY(origin, direction, CASTLE_MOAT_Y, maxDistance);
      if (
        moatHit &&
        Math.abs(moatHit.point.x) <= CASTLE_HALF + 0.2 &&
        Math.abs(moatHit.point.z) <= CASTLE_HALF + 0.2 &&
        castleGroundHeightAt(moatHit.point.x, moatHit.point.z) <= -1.5
      ) {
        consider(moatHit, 'floor');
      }
      return best;
    }

    if (this.mapId === 'spooky-house') {
      const stair = SPOOKY_STAIR;
      const landing = rayPlaneY(origin, direction, stair.topY, maxDistance);
      if (
        landing &&
        landing.point.x >= stair.minX - 0.02 &&
        landing.point.x <= stair.maxX + 0.02 &&
        landing.point.z >= stair.landingMinZ &&
        landing.point.z <= stair.landingMaxZ
      ) {
        consider(landing, 'platform');
      }
      const run = stair.rampMaxZ - stair.rampMinZ;
      const slope = stair.topY / run;
      const n = new THREE.Vector3(0, 1, slope);
      const denom = n.dot(direction);
      if (Math.abs(denom) > 1e-6) {
        const c = (stair.topY / run) * stair.rampMaxZ;
        const t = (c - n.dot(origin)) / denom;
        if (t >= 0 && t <= maxDistance) {
          const point = origin.clone().addScaledVector(direction, t);
          if (
            point.x >= stair.minX &&
            point.x <= stair.maxX &&
            point.z >= stair.rampMinZ &&
            point.z <= stair.rampMaxZ
          ) {
            consider({ distance: t, point, normal: n.clone().normalize() }, 'ramp');
          }
        }
      }
      return best;
    }

    if (this.mapId === 'italian-town') {
      // NE Castle terrace top & stone retaining wall (minX, maxX, minY, maxY, minZ, maxZ).
      const castleBox = makeBox(
        CASTLE_MIN_X,
        ITALIAN_HALF_X,
        0,
        ITALIAN_CASTLE_HEIGHT,
        -ITALIAN_HALF_Z,
        CASTLE_MAX_Z,
      );
      consider(rayBox(origin, direction, castleBox, maxDistance), 'platform');

      // Three stone staircase ramp surfaces.
      const { main, north, east } = CASTLE_RAMPS;
      for (const r of [main, north]) {
        const run = r.maxX - r.minX;
        const slope = ITALIAN_CASTLE_HEIGHT / run;
        const n = new THREE.Vector3(-slope, 1, 0);
        const denom = n.dot(direction);
        if (Math.abs(denom) < 1e-6) continue;
        const t = (-slope * r.minX - n.dot(origin)) / denom;
        if (t < 0 || t > maxDistance) continue;
        const point = origin.clone().addScaledVector(direction, t);
        if (point.x >= r.minX - 0.01 && point.x <= r.maxX + 0.01 && point.z >= r.minZ && point.z <= r.maxZ) {
          consider({ distance: t, point, normal: n.clone().normalize() }, 'ramp');
        }
      }
      {
        const run = east.maxZ - east.minZ;
        const slope = ITALIAN_CASTLE_HEIGHT / run;
        const n = new THREE.Vector3(0, 1, slope);
        const denom = n.dot(direction);
        if (Math.abs(denom) >= 1e-6) {
          const t = (slope * east.maxZ - n.dot(origin)) / denom;
          if (t >= 0 && t <= maxDistance) {
            const point = origin.clone().addScaledVector(direction, t);
            if (point.x >= east.minX && point.x <= east.maxX && point.z >= east.minZ - 0.01 && point.z <= east.maxZ + 0.01) {
              consider({ distance: t, point, normal: n.clone().normalize() }, 'ramp');
            }
          }
        }
      }
      return best;
    }

    if (this.mapId === 'destiny-arena') {
      for (const platform of DESTINY_RAISED_PLATFORMS) {
        const topHit = rayPlaneY(origin, direction, DESTINY_RAISED_HEIGHT, maxDistance);
        if (
          topHit &&
          topHit.point.x >= platform.minX - 0.01 &&
          topHit.point.x <= platform.maxX + 0.01 &&
          topHit.point.z >= platform.minZ - 0.01 &&
          topHit.point.z <= platform.maxZ + 0.01
        ) {
          consider(topHit, 'platform');
        }
        const ramp = platform.ramp;
        const run = ramp.maxZ - ramp.minZ;
        const slope = DESTINY_RAISED_HEIGHT / run;
        const n = new THREE.Vector3(0, 1, slope);
        const denom = n.dot(direction);
        if (Math.abs(denom) > 1e-6) {
          const t = (slope * ramp.maxZ - n.dot(origin)) / denom;
          if (t >= 0 && t <= maxDistance) {
            const point = origin.clone().addScaledVector(direction, t);
            if (
              point.x >= ramp.minX - 0.01 &&
              point.x <= ramp.maxX + 0.01 &&
              point.z >= ramp.minZ &&
              point.z <= ramp.maxZ + 0.01
            ) {
              consider({ distance: t, point, normal: n.clone().normalize() }, 'ramp');
            }
          }
        }
      }
      return best;
    }

    // Ice Arena plateau surface.
    const topHit = rayPlaneY(origin, direction, PLATFORM_HEIGHT, maxDistance);
    if (topHit && Math.abs(topHit.point.x) <= PLATFORM_HALF && Math.abs(topHit.point.z) <= PLATFORM_HALF) {
      consider(topHit, 'platform');
    }

    // Ice Arena ramp top planes.
    const constC = PLATFORM_HEIGHT + PLATFORM_HALF / RAMP_RUN;
    for (const s of [1, -1]) {
      const n = new THREE.Vector3(0, 1, s / RAMP_RUN);
      const denom = n.dot(direction);
      if (Math.abs(denom) < 1e-6) continue;
      const t = (constC - n.dot(origin)) / denom;
      if (t < 0 || t > maxDistance) continue;
      const point = origin.clone().addScaledVector(direction, t);
      const zs = point.z * s;
      if (zs >= PLATFORM_HALF - 0.001 && zs <= RAMP_OUTER + 0.001 && Math.abs(point.x) <= RAMP_HALF_WIDTH) {
        consider({ distance: t, point, normal: n.clone().normalize() }, 'ramp');
      }
    }

    return best;
  }

  private readonly tmpLineDir = new THREE.Vector3();

  lineBlocked(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dir = this.tmpLineDir.subVectors(to, from);
    const len = dir.length();
    if (len < 1e-5) return false;
    dir.multiplyScalar(1 / len);
    const hit = this.raycast(from, dir, len);
    return !!hit && hit.distance < len - 0.05;
  }

  /**
   * F1 Wireframe Collider Debugger:
   * - Red (#FF2A2A): BulletHitbox (raySolids excluding perimeter boundaries)
   * - Green (#00E676): PlayerCollider (interiorBoxes + walkable ramp slopes)
   * - Yellow translucent (#FFD600): OutOfBounds perimeter barriers
   */
  /** The boss smashes the boarded front entrance; debris keeps the doorway blocked. */
  breakFrontDoor(): void {
    if (this.spookyDoorIntact) this.spookyDoorIntact.visible = false;
    if (this.spookyDoorBroken) this.spookyDoorBroken.visible = true;
  }

  setDebugWireframes(enabled: boolean): void {
    if (!enabled) {
      if (this.debugGroup) this.debugGroup.visible = false;
      return;
    }
    if (!this.debugGroup) {
      const group = new THREE.Group();
      group.name = 'ColliderDebugWireframes';

      const redMat = this.track(new THREE.LineBasicMaterial({ color: '#ff2a2a' }));
      const greenMat = this.track(new THREE.LineBasicMaterial({ color: '#00e676' }));
      const yellowLineMat = this.track(new THREE.LineBasicMaterial({ color: '#ffd600' }));
      const yellowFillMat = this.track(
        new THREE.MeshBasicMaterial({
          color: '#ffd600',
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );

      const boundarySet = new Set<THREE.Box3>(this.boundaryBoxes);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();

      const addBoxEdges = (box: THREE.Box3, mat: THREE.LineBasicMaterial, expand: number) => {
        box.getSize(size);
        box.getCenter(center);
        if (size.x <= 0 || size.y <= 0 || size.z <= 0) return;
        const geo = new THREE.BoxGeometry(size.x + expand, size.y + expand, size.z + expand);
        const edges = new THREE.EdgesGeometry(geo);
        geo.dispose();
        const line = new THREE.LineSegments(edges, mat);
        line.position.copy(center);
        group.add(line);
      };

      // 1. Red: BulletHitbox
      for (const solid of this.raySolids) {
        if (boundarySet.has(solid.box)) continue;
        addBoxEdges(solid.box, redMat, 0.006);
      }

      // 2. Green: PlayerCollider (interiorBoxes + ramp slope wireframes)
      for (const box of this.interiorBoxes) {
        addBoxEdges(box, greenMat, 0.024);
      }
      if (this.mapId === 'ice-arena') {
        const rampGeo = makeRampGeometry(RAMP_HALF_WIDTH * 2, RAMP_RUN, PLATFORM_HEIGHT);
        const edges = new THREE.EdgesGeometry(rampGeo);
        rampGeo.dispose();
        for (const s of [1, -1]) {
          const line = new THREE.LineSegments(edges, greenMat);
          line.position.set(0, PLATFORM_HEIGHT / 2 + 0.015, s * (PLATFORM_HALF + RAMP_RUN / 2));
          if (s < 0) line.rotation.y = Math.PI;
          group.add(line);
        }
      }
      if (this.mapId === 'italian-town') {
        const ramps: Array<{ r: { minX: number; maxX: number; minZ: number; maxZ: number }; axis: 'x+' | 'z-' }> = [
          { r: CASTLE_RAMPS.main, axis: 'x+' },
          { r: CASTLE_RAMPS.north, axis: 'x+' },
          { r: CASTLE_RAMPS.east, axis: 'z-' },
        ];
        for (const { r, axis } of ramps) {
          const spanX = r.maxX - r.minX;
          const spanZ = r.maxZ - r.minZ;
          const width = axis === 'x+' ? spanZ : spanX;
          const run = axis === 'x+' ? spanX : spanZ;
          const rampGeo = makeRampGeometry(width, run, ITALIAN_CASTLE_HEIGHT);
          const edges = new THREE.EdgesGeometry(rampGeo);
          rampGeo.dispose();
          const line = new THREE.LineSegments(edges, greenMat);
          line.position.set((r.minX + r.maxX) / 2, ITALIAN_CASTLE_HEIGHT / 2 + 0.015, (r.minZ + r.maxZ) / 2);
          if (axis === 'x+') line.rotation.y = -Math.PI / 2;
          group.add(line);
        }
      }
      if (this.mapId === 'spooky-house') {
        const stair = SPOOKY_STAIR;
        const rampGeo = makeRampGeometry(stair.maxX - stair.minX, stair.rampMaxZ - stair.rampMinZ, stair.topY);
        const edges = new THREE.EdgesGeometry(rampGeo);
        rampGeo.dispose();
        const line = new THREE.LineSegments(edges, greenMat);
        line.position.set(0, stair.topY / 2 + 0.015, (stair.rampMinZ + stair.rampMaxZ) / 2);
        group.add(line);
        addBoxEdges(makeBox(stair.minX, stair.maxX, stair.topY - 0.14, stair.topY, stair.landingMinZ, stair.landingMaxZ), greenMat, 0.012);
      }

      // 3. Yellow translucent: OutOfBounds boundaries
      for (const box of this.boundaryBoxes) {
        box.getSize(size);
        box.getCenter(center);
        if (size.x <= 0 || size.y <= 0 || size.z <= 0) continue;
        const fill = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), yellowFillMat);
        fill.position.copy(center);
        group.add(fill);
        addBoxEdges(box, yellowLineMat, 0.012);
      }

      this.debugGroup = group;
      this.scene.add(group);
    }
    this.debugGroup.visible = true;
  }
}

/**
 * Triangular prism ramp: low edge at +Z, high edge at -Z.
 * Faces are wound outward (front-side materials are visible from outside), carry UVs,
 * omit the ground-level bottom face to avoid coplanar flicker with the floor, and can
 * omit the high cap when the ramp is flush against a platform wall.
 */
export function makeRampGeometry(
  width: number,
  run: number,
  rise: number,
  capHigh = true,
): THREE.BufferGeometry {
  const hw = width / 2;
  const hz = run / 2;
  const hh = rise / 2;
  // Low edge at z=+run/2 => local y=-hh, high edge z=-run/2 => y=+hh.
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const addQuad = (verts: number[][], faceUvs: number[][]) => {
    const base = positions.length / 3;
    for (let i = 0; i < 4; i++) {
      positions.push(verts[i][0], verts[i][1], verts[i][2]);
      uvs.push(faceUvs[i][0], faceUvs[i][1]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const addTri = (verts: number[][], faceUvs: number[][]) => {
    const base = positions.length / 3;
    for (let i = 0; i < 3; i++) {
      positions.push(verts[i][0], verts[i][1], verts[i][2]);
      uvs.push(faceUvs[i][0], faceUvs[i][1]);
    }
    indices.push(base, base + 1, base + 2);
  };

  // Top sloped face: high edge at -Z, low edge at +Z.
  addQuad(
    [
      [-hw, hh, -hz],
      [-hw, -hh, hz],
      [hw, -hh, hz],
      [hw, hh, -hz],
    ],
    [
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  );
  // Left side (x = -hw, outward -X).
  addTri(
    [
      [-hw, -hh, -hz],
      [-hw, -hh, hz],
      [-hw, hh, -hz],
    ],
    [
      [0, 0],
      [1, 0],
      [0, 1],
    ],
  );
  // Right side (x = +hw, outward +X).
  addTri(
    [
      [hw, -hh, -hz],
      [hw, hh, -hz],
      [hw, -hh, hz],
    ],
    [
      [0, 0],
      [0, 1],
      [1, 0],
    ],
  );
  if (capHigh) {
    // High vertical face (z = -hz, outward -Z).
    addQuad(
      [
        [-hw, -hh, -hz],
        [-hw, hh, -hz],
        [hw, hh, -hz],
        [hw, -hh, -hz],
      ],
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ],
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
