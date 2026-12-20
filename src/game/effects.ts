import * as THREE from 'three';
import { canvasTexture, makeBloodSplatTexture, makeFlareTexture } from './artKit';
import type { Team } from './types';
import type { SurfaceKind } from './world/World';

interface BloodDecal {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseScale: number;
  grow: number;
  active: boolean;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
  moving: boolean;
  from: THREE.Vector3;
  dir: THREE.Vector3;
  totalLen: number;
  streakLen: number;
  thickness: number;
}

interface FlashSlot {
  sprite: THREE.Sprite;
  life: number;
  active: boolean;
}

interface RespawnBeaconSlot {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  ringSize: number;
  heightSize: number;
  active: boolean;
}

interface ParticleArrays {
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  vz: Float64Array;
  life: Float64Array;
  maxLife: Float64Array;
  size0: Float64Array;
  size1: Float64Array;
  gravity: Float64Array;
  drag: Float64Array;
  active: Uint8Array;
}

interface BlastSmokePuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  maxScale: number;
  life: number;
  maxLife: number;
}

interface BlastEffect {
  group: THREE.Group;
  fireball: THREE.Mesh;
  fireballMat: THREE.MeshBasicMaterial;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  peakLight: number;
  smoke: BlastSmokePuff[];
  smokeMats: THREE.MeshBasicMaterial[];
  killRadius: number;
  maxRadius: number;
  elapsed: number;
  fireDuration: number;
  ringDuration: number;
  totalDuration: number;
}

const PARTICLE_CAPACITY = 560;
const DECAL_CAPACITY = 64;
const TRACER_CAPACITY = 36;
const FLASH_CAPACITY = 16;
const BEACON_CAPACITY = 12;
const BEACON_HEIGHT = 4.2;
const BEACON_BLUE = '#66c8ff';
const BEACON_RED = '#ff8a5c';

function makeBeamTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(32, 128, (ctx, w, h) => {
    // Canvas top maps to the top of the cylinder; bright at the base, fading upward.
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Feather the left/right edges so the cylinder silhouette is not hard.
    const sides = ctx.createLinearGradient(0, 0, w, 0);
    sides.addColorStop(0, 'rgba(0,0,0,1)');
    sides.addColorStop(0.28, 'rgba(0,0,0,0)');
    sides.addColorStop(0.72, 'rgba(0,0,0,0)');
    sides.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = sides;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  });
  tex.userData.keep = true;
  return tex;
}

const BLOOD_COLORS = ['#e01525', '#c8101e', '#a30b16', '#ff2a38', '#7e0a14'];
const SNOW_COLORS = ['#f8fdff', '#e2f2ff', '#c9e8ff'];
const WOOD_COLORS = ['#c1854e', '#a46638', '#79502f'];
const ICE_COLORS = ['#a8edff', '#7fd8ff', '#e5fbff'];
const ROCK_COLORS = ['#83a9cc', '#6a8fb4', '#d9efff'];
const FX_UP = new THREE.Vector3(0, 1, 0);
const FX_Z_AXIS = new THREE.Vector3(0, 0, 1);
const FX_COLOR_CACHE = new Map<string, THREE.Color>();
function fxColor(hex: string): THREE.Color {
  let c = FX_COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    FX_COLOR_CACHE.set(hex, c);
  }
  return c;
}

export class Effects {
  gore = true;
  private scene: THREE.Scene;
  private particles!: ParticleArrays;
  private particleMesh!: THREE.InstancedMesh;
  private particleDummy = new THREE.Object3D();
  private particleCursor = 0;
  private decals: BloodDecal[] = [];
  private decalMat!: THREE.MeshBasicMaterial;
  private tracers: TracerSlot[] = [];
  private flashes: FlashSlot[] = [];
  private beacons: RespawnBeaconSlot[] = [];
  private blasts: BlastEffect[] = [];
  private blastSphereGeo: THREE.BufferGeometry;
  private blastRingGeo: THREE.BufferGeometry;
  private smokeGeo: THREE.BufferGeometry;
  private flareTex: THREE.Texture;
  private bloodTex: THREE.Texture;
  private tracerGeo: THREE.BufferGeometry;
  private spriteMat: THREE.SpriteMaterial;
  private beaconRingGeo: THREE.BufferGeometry;
  private beaconBeamGeo: THREE.BufferGeometry;
  private beaconBeamTex: THREE.Texture;
  // Reusable scratch vectors to avoid per-hit/per-shot temporary allocations.
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchAxis = new THREE.Vector3();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchVecB = new THREE.Vector3();
  private readonly scratchBase = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.flareTex = makeFlareTexture();
    this.flareTex.userData.keep = true;
    this.bloodTex = makeBloodSplatTexture();
    this.bloodTex.userData.keep = true;

    this.blastSphereGeo = new THREE.IcosahedronGeometry(1, 1);
    this.blastSphereGeo.userData.shared = true;
    this.blastRingGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    this.blastRingGeo.rotateX(-Math.PI / 2);
    this.blastRingGeo.userData.shared = true;
    this.smokeGeo = new THREE.IcosahedronGeometry(1, 0);
    this.smokeGeo.userData.shared = true;

    this.tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    this.tracerGeo.rotateX(Math.PI / 2); // align the cylinder's long axis to +Z
    this.beaconRingGeo = new THREE.RingGeometry(0.58, 0.86, 32);
    this.beaconRingGeo.rotateX(-Math.PI / 2);
    this.beaconRingGeo.userData.shared = true;
    this.beaconBeamGeo = new THREE.CylinderGeometry(0.36, 0.62, 1, 16, 1, true);
    this.beaconBeamGeo.translate(0, 0.5, 0); // base at ground level
    this.beaconBeamGeo.userData.shared = true;
    this.beaconBeamTex = makeBeamTexture();
    this.spriteMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: '#ffe6a8',
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    this.buildParticles();
    this.buildDecals();
    this.buildTracers();
    this.buildFlashes();
    this.buildRespawnBeacons();
  }

  private buildParticles(): void {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, PARTICLE_CAPACITY);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.castShadow = false;
    this.particleMesh.renderOrder = 5;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = fxColor('#ffffff');
    for (let i = 0; i < PARTICLE_CAPACITY; i++) {
      this.particleMesh.setMatrixAt(i, zero);
      this.particleMesh.setColorAt(i, white);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    const n = PARTICLE_CAPACITY;
    this.particles = {
      x: new Float64Array(n),
      y: new Float64Array(n),
      z: new Float64Array(n),
      vx: new Float64Array(n),
      vy: new Float64Array(n),
      vz: new Float64Array(n),
      life: new Float64Array(n),
      maxLife: new Float64Array(n),
      size0: new Float64Array(n),
      size1: new Float64Array(n),
      gravity: new Float64Array(n),
      drag: new Float64Array(n),
      active: new Uint8Array(n),
    };
  }

  private buildDecals(): void {
    this.decalMat = new THREE.MeshBasicMaterial({
      map: this.bloodTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < DECAL_CAPACITY; i++) {
      const mesh = new THREE.Mesh(geo, this.decalMat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.decals.push({ mesh, life: 0, maxLife: 1, baseScale: 1, grow: 0, active: false });
    }
  }

  private buildTracers(): void {
    for (let i = 0; i < TRACER_CAPACITY; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe2a1',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.tracers.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.08,
        active: false,
        moving: false,
        from: new THREE.Vector3(),
        dir: new THREE.Vector3(0, 0, -1),
        totalLen: 0,
        streakLen: 0,
        thickness: 0.012,
      });
    }
  }

  private buildFlashes(): void {
    for (let i = 0; i < FLASH_CAPACITY; i++) {
      const sprite = new THREE.Sprite(this.spriteMat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.flashes.push({ sprite, life: 0, active: false });
    }
  }

  /** Pooled spawn beacon: ground ring + pulsing vertical light beam. */
  private buildRespawnBeacons(): void {
    for (let i = 0; i < BEACON_CAPACITY; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const ringMat = new THREE.MeshBasicMaterial({
        color: BEACON_BLUE,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(this.beaconRingGeo, ringMat);
      ring.renderOrder = 4;
      group.add(ring);

      const beamMat = new THREE.MeshBasicMaterial({
        color: BEACON_BLUE,
        map: this.beaconBeamTex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const beam = new THREE.Mesh(this.beaconBeamGeo, beamMat);
      beam.renderOrder = 4;
      group.add(beam);

      this.scene.add(group);
      this.beacons.push({
        group,
        ring,
        ringMat,
        beam,
        beamMat,
        life: 0,
        maxLife: 1,
        ringSize: 1,
        heightSize: 1,
        active: false,
      });
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size0: number,
    color: THREE.Color,
    gravity = 9.5,
    drag = 0.6,
  ): void {
    const p = this.particles;
    let slot = -1;
    for (let k = 0; k < 20; k++) {
      const idx = (this.particleCursor + k) % PARTICLE_CAPACITY;
      if (!p.active[idx]) {
        slot = idx;
        this.particleCursor = (idx + 1) % PARTICLE_CAPACITY;
        break;
      }
    }
    if (slot < 0) {
      slot = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_CAPACITY;
    }
    p.active[slot] = 1;
    p.x[slot] = x;
    p.y[slot] = y;
    p.z[slot] = z;
    p.vx[slot] = vx;
    p.vy[slot] = vy;
    p.vz[slot] = vz;
    p.life[slot] = life;
    p.maxLife[slot] = life;
    p.size0[slot] = size0;
    p.size1[slot] = size0 * 0.2;
    p.gravity[slot] = gravity;
    p.drag[slot] = drag;
    this.particleMesh.setColorAt(slot, color);
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private randomDir(axis: THREE.Vector3, spread: number, upBias: number): THREE.Vector3 {
    // Note: callers must consume the returned vector before calling randomDir again.
    const out = this.scratchDir;
    out.copy(axis).normalize();
    out.x += (Math.random() - 0.5) * spread;
    out.y += (Math.random() - 0.5) * spread + upBias;
    out.z += (Math.random() - 0.5) * spread;
    return out.normalize();
  }

  spawnBloodBurst(point: THREE.Vector3, direction: THREE.Vector3, lethal: boolean, headshot: boolean, gore: boolean): void {
    if (!gore) {
      this.spawnDust(point, 5, '#eaf5ff');
      return;
    }

    // Directional high-contrast blood jet streaks (reads clearly at mid & long range)
    const jetCount = lethal ? (headshot ? 7 : 5) : headshot ? 5 : 3;
    for (let i = 0; i < jetCount; i++) {
      // Mix exit-wound spray (along bullet dir) and entry-wound splashback
      const sprayBase = i === 0 ? this.scratchAxis.copy(direction).negate() : direction;
      const jetDir = this.randomDir(sprayBase, 0.85, 0.3);
      const jetLen = (lethal ? 0.72 : headshot ? 0.56 : 0.42) + Math.random() * 0.45;
      const end = this.scratchVecA.copy(point).addScaledVector(jetDir, jetLen);
      this.spawnTracer(
        point,
        end,
        i % 2 === 0 ? '#e01525' : '#9c0a16',
        lethal ? 0.022 : 0.016,
        lethal ? 0.16 : 0.12,
      );
    }

    const chunks = lethal ? (headshot ? 8 : 5) : headshot ? 3 : 1;
    const drops = lethal ? (headshot ? 42 : 30) : headshot ? 24 : 16;
    for (let i = 0; i < drops; i++) {
      const dir = this.randomDir(direction, lethal ? 1.55 : 1.25, lethal ? 0.65 : 0.42);
      const speed = (lethal ? 2.8 : 1.9) + Math.random() * (lethal ? 5.8 : 3.4);
      const c = fxColor(BLOOD_COLORS[Math.floor(Math.random() * BLOOD_COLORS.length)]);
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.14,
        point.y + (Math.random() - 0.5) * 0.18,
        point.z + (Math.random() - 0.5) * 0.14,
        dir.x * speed + direction.x * 2.4,
        dir.y * speed + 1.45,
        dir.z * speed + direction.z * 2.4,
        0.38 + Math.random() * 0.55,
        0.042 + Math.random() * 0.052,
        c,
        11.0,
        0.75,
      );
    }
    for (let i = 0; i < chunks; i++) {
      const dir = this.randomDir(direction, 1.25, 0.85);
      const speed = 3.2 + Math.random() * 3.6;
      const c = fxColor(i % 2 === 0 ? '#6e0a12' : '#c81020');
      this.spawnParticle(
        point.x,
        point.y + 0.05,
        point.z,
        dir.x * speed,
        dir.y * speed + 2.2,
        dir.z * speed,
        0.55 + Math.random() * 0.35,
        0.072 + Math.random() * 0.048,
        c,
        12.5,
        0.45,
      );
    }
    // Vivid crimson mist puff right at impact so every hit registers immediately
    const mistCount = lethal ? 10 : headshot ? 8 : 4;
    const mist = fxColor('#df1828');
    for (let i = 0; i < mistCount; i++) {
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.1,
        point.y + (Math.random() - 0.5) * 0.1,
        point.z + (Math.random() - 0.5) * 0.1,
        (Math.random() - 0.5) * 2.2,
        0.4 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.2,
        0.24 + Math.random() * 0.24,
        0.065 + Math.random() * 0.055,
        mist,
        2.2,
        2.0,
      );
    }
  }

  /** Blue-white Fallen ether burst used instead of blood in Destiny mode. */
  spawnEtherBurst(
    point: THREE.Vector3,
    direction: THREE.Vector3,
    lethal: boolean,
    headshot: boolean,
    heavy: boolean,
  ): void {
    const baseDirection = direction ?? FX_UP;
    const colors = ['#8ff6ff', '#d8fbff', '#00f0ff'];
    const trails = lethal ? (headshot ? 6 : 4) : headshot ? 4 : 2;
    for (let i = 0; i < trails; i++) {
      const dir = this.randomDir(baseDirection, 0.9, 0.3);
      const len = (lethal ? 0.55 : 0.34) + Math.random() * 0.32;
      this.spawnTracer(
        point,
        this.scratchVecB.copy(point).addScaledVector(dir, len),
        i % 2 === 0 ? '#8ff6ff' : '#e8fdff',
        heavy ? 0.018 : 0.012,
        lethal ? 0.2 : 0.12,
      );
    }
    const count = lethal ? (headshot ? 26 : 16) : headshot ? 12 : 7;
    for (let i = 0; i < count; i++) {
      const dir = this.randomDir(baseDirection, 1.15, 0.35);
      const speed = (lethal ? 1.8 : 1.2) + Math.random() * (lethal ? 3.2 : 1.9);
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.12,
        point.y + (Math.random() - 0.5) * 0.16,
        point.z + (Math.random() - 0.5) * 0.12,
        dir.x * speed,
        dir.y * speed + 0.8,
        dir.z * speed,
        0.35 + Math.random() * 0.4,
        0.025 + Math.random() * 0.035,
        fxColor(colors[i % colors.length]),
        2.2,
        1.1,
      );
    }
  }

  /** Arc/electrical burst for shield breaks, Captain blink and Vandal impacts. */
  spawnArcBurst(point: THREE.Vector3, scale = 1): void {
    const rays = Math.max(4, Math.round(7 * scale));
    for (let i = 0; i < rays; i++) {
      const dir = this.randomDir(FX_UP, 1.7, -0.2);
      this.spawnTracer(
        point,
        this.scratchVecB.copy(point).addScaledVector(dir, (0.35 + Math.random() * 0.5) * scale),
        i % 2 === 0 ? '#5feeff' : '#e2fdff',
        0.014 * scale,
        0.14 + Math.random() * 0.12,
      );
    }
    const count = Math.round(10 * scale);
    for (let i = 0; i < count; i++) {
      const dir = this.randomDir(FX_UP, 1.6, 0.25);
      const speed = 1.4 + Math.random() * 2.6;
      this.spawnParticle(
        point.x,
        point.y,
        point.z,
        dir.x * speed,
        dir.y * speed + 0.4,
        dir.z * speed,
        0.22 + Math.random() * 0.25,
        0.025 + Math.random() * 0.035,
        fxColor(i % 2 === 0 ? '#4fe9ff' : '#d6fbff'),
        2.5,
        1,
      );
    }
  }

  /**
   * Bright metal spark burst for Destiny enemy hits/deaths. Replaces blood with
   * hot orange/white sparks, short streak jets, tumbling metal shards and a little smoke.
   */
  spawnEnemySparkBurst(
    point: THREE.Vector3,
    direction: THREE.Vector3 | null,
    lethal: boolean,
    headshot: boolean,
    heavy = false,
  ): void {
    const baseDir =
      direction && direction.lengthSq() > 1e-6
        ? this.scratchBase.copy(direction).normalize()
        : FX_UP;
    const scale = heavy ? 1.35 : 1;
    // Bright directional spark jets (readable at mid/long range)
    const jets = Math.max(2, Math.round((lethal ? (headshot ? 6 : 4) : headshot ? 3 : 2) * scale));
    for (let i = 0; i < jets; i++) {
      const backward = i === 0 && !lethal;
      const sprayDir = this.randomDir(backward ? this.scratchAxis.copy(baseDir).negate() : baseDir, lethal ? 1.0 : 0.8, 0.32);
      const len = ((lethal ? 0.7 : 0.42) + Math.random() * (lethal ? 0.6 : 0.32)) * scale;
      this.spawnTracer(
        point,
        this.scratchVecB.copy(point).addScaledVector(sprayDir, len),
        i % 3 === 0 ? '#fff6c8' : i % 3 === 1 ? '#ffd15a' : '#ff8a24',
        (lethal ? 0.022 : 0.015) * Math.min(1.4, scale),
        lethal ? 0.17 : 0.11,
      );
    }
    // Hot sparks
    const sparkCount = Math.max(
      6,
      Math.round((lethal ? (headshot ? 26 : 20) : headshot ? 14 : 9) * scale),
    );
    const palette = ['#fff6c8', '#ffe28a', '#ffc247', '#ff9630', '#ff6a18'];
    for (let i = 0; i < sparkCount; i++) {
      const dir = this.randomDir(baseDir, lethal ? 1.5 : 1.15, lethal ? 0.42 : 0.28);
      const speed = (2.2 + Math.random() * 4.8) * (heavy ? 1.2 : 1);
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.16,
        point.y + (Math.random() - 0.5) * 0.16,
        point.z + (Math.random() - 0.5) * 0.16,
        dir.x * speed + baseDir.x * 1.4,
        dir.y * speed + 1.15,
        dir.z * speed + baseDir.z * 1.4,
        0.16 + Math.random() * (lethal ? 0.38 : 0.24),
        0.018 + Math.random() * 0.03,
        fxColor(palette[i % palette.length]),
        9.5,
        0.7,
      );
    }
    // Small metal shards / fragments tumbling out
    const shards = Math.round((lethal ? (headshot ? 5 : 4) : 2) * scale);
    for (let i = 0; i < shards; i++) {
      const dir = this.randomDir(baseDir, 1.35, 0.55);
      const speed = 2.6 + Math.random() * 3.8;
      this.spawnParticle(
        point.x,
        point.y + 0.03,
        point.z,
        dir.x * speed,
        dir.y * speed + 1.8,
        dir.z * speed,
        0.42 + Math.random() * 0.34,
        0.045 + Math.random() * 0.035,
        fxColor(i % 2 === 0 ? '#6f7882' : '#2b3238'),
        12.0,
        0.5,
      );
    }
    // A short dark smoke puff on lethal / heavy bursts only (no red mist)
    if (lethal || heavy) {
      const smokeCount = lethal ? 4 : 2;
      for (let i = 0; i < smokeCount; i++) {
        const dir = this.randomDir(FX_UP, 0.9, 0.45);
        this.spawnParticle(
          point.x + (Math.random() - 0.5) * 0.14,
          point.y + (Math.random() - 0.5) * 0.1,
          point.z + (Math.random() - 0.5) * 0.14,
          dir.x * 0.5,
          dir.y * (0.7 + Math.random() * 0.9),
          dir.z * 0.5,
          0.35 + Math.random() * 0.3,
          0.065 + Math.random() * 0.06,
          fxColor(i % 2 === 0 ? '#30353b' : '#4a5057'),
          0.8,
          1.6,
        );
      }
    }
    if (lethal) this.spawnMuzzleFlash(point, heavy ? 0.55 : 0.38);
  }

  /** Sparks, metal fragments and dark smoke for Shank / technology deaths. */
  spawnMetalBurst(point: THREE.Vector3, direction: THREE.Vector3 | null, lethal: boolean): void {
    const baseDir = direction ?? FX_UP;
    const sparks = lethal ? 16 : 6;
    for (let i = 0; i < sparks; i++) {
      const dir = this.randomDir(baseDir, 1.5, 0.3);
      const speed = 2 + Math.random() * 4.2;
      this.spawnParticle(
        point.x,
        point.y,
        point.z,
        dir.x * speed,
        dir.y * speed + 1.2,
        dir.z * speed,
        0.25 + Math.random() * 0.35,
        0.02 + Math.random() * 0.035,
        fxColor(i % 3 === 0 ? '#fff0a8' : i % 3 === 1 ? '#ffb24a' : '#ff7a3c'),
        8.5,
        0.8,
      );
    }
    const smoke = lethal ? 10 : 3;
    for (let i = 0; i < smoke; i++) {
      const dir = this.randomDir(FX_UP, 1.0, 0.5);
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.2,
        point.y + (Math.random() - 0.5) * 0.15,
        point.z + (Math.random() - 0.5) * 0.2,
        dir.x * 0.6,
        dir.y * (0.8 + Math.random() * 1.2),
        dir.z * 0.6,
        0.45 + Math.random() * 0.45,
        0.07 + Math.random() * 0.08,
        fxColor(i % 2 === 0 ? '#30343a' : '#555b63'),
        0.7,
        1.4,
      );
    }
    if (lethal) {
      this.spawnMuzzleFlash(point, 0.65);
    }
  }

  /** Purple void burst for Sepiks Prime, void orbs and teleports. */
  spawnVoidBurst(point: THREE.Vector3, scale = 1): void {
    const rays = Math.max(3, Math.round(5 * scale));
    for (let i = 0; i < rays; i++) {
      const dir = this.randomDir(FX_UP, 1.8, 0.1);
      this.spawnTracer(
        point,
        this.scratchVecB.copy(point).addScaledVector(dir, (0.35 + Math.random() * 0.55) * scale),
        i % 2 === 0 ? '#c480ff' : '#f0d5ff',
        0.02 * scale,
        0.16 + Math.random() * 0.16,
      );
    }
    const count = Math.max(6, Math.round(12 * scale));
    for (let i = 0; i < count; i++) {
      const dir = this.randomDir(FX_UP, 1.4, 0.25);
      const speed = (1.2 + Math.random() * 2.8) * scale;
      this.spawnParticle(
        point.x + (Math.random() - 0.5) * 0.25 * scale,
        point.y + (Math.random() - 0.5) * 0.25 * scale,
        point.z + (Math.random() - 0.5) * 0.25 * scale,
        dir.x * speed,
        dir.y * speed + 0.4,
        dir.z * speed,
        0.35 + Math.random() * 0.35,
        0.03 + Math.random() * 0.05,
        fxColor(i % 2 === 0 ? '#a45cff' : '#deb8ff'),
        1.8,
        1.1,
      );
    }
    if (scale >= 1.2) this.spawnMuzzleFlash(point, Math.min(1.1, 0.45 * scale));
  }

  /**
   * Cel-shaded Frag Grenade explosion whose visual radii match gameplay blast radii:
   * - Core fireball expands to `killRadius` (5m)
   * - Ground shockwave ring expands to `maxRadius` (10m)
   * - Billowing cartoon smoke clouds + hot shrapnel sparks + transient PointLight
   */
  spawnGrenadeExplosion(center: THREE.Vector3, killRadius = 5, maxRadius = 10): void {
    const group = new THREE.Group();
    group.position.copy(center);
    this.scene.add(group);

    const fireballMat = new THREE.MeshBasicMaterial({
      color: '#ff5511',
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
      depthWrite: false,
    });
    const fireball = new THREE.Mesh(this.blastSphereGeo, fireballMat);
    fireball.scale.setScalar(0.3);
    group.add(fireball);

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#fff6b8',
      transparent: true,
      opacity: 0.98,
      toneMapped: false,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.blastSphereGeo, coreMat);
    core.scale.setScalar(0.2);
    group.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff9a3c',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.position.y = 0.08;
    ring.scale.setScalar(0.4);
    group.add(ring);

    const light = new THREE.PointLight('#ff7a22', 28, maxRadius * 1.8, 1.8);
    light.position.y = 0.8;
    group.add(light);

    const smokeColors = ['#262b33', '#3b424d', '#544e48', '#2f353f'];
    const smokeMats = smokeColors.map(
      (hex) =>
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        }),
    );
    const smoke: BlastSmokePuff[] = [];
    const puffCount = 16;
    for (let i = 0; i < puffCount; i++) {
      const mat = smokeMats[i % smokeMats.length];
      const puff = new THREE.Mesh(this.smokeGeo, mat);
      const angle = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const ringTier = i < 10 ? 1 : 0.45;
      const horizSpeed = (2.6 + Math.random() * 2.8) * ringTier;
      const upSpeed = (i < 10 ? 1.4 : 3.2) + Math.random() * 1.8;
      puff.position.set(Math.cos(angle) * 0.4, 0.35 + Math.random() * 0.4, Math.sin(angle) * 0.4);
      puff.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const baseScale = 0.55 + Math.random() * 0.45;
      puff.scale.setScalar(baseScale);
      group.add(puff);
      const maxLife = 1.25 + Math.random() * 0.65;
      smoke.push({
        mesh: puff,
        vx: Math.cos(angle) * horizSpeed,
        vy: upSpeed,
        vz: Math.sin(angle) * horizSpeed,
        baseScale,
        maxScale: baseScale * (2.3 + Math.random() * 0.9),
        life: maxLife,
        maxLife,
      });
    }

    // Fiery shrapnel & dark debris burst
    const sparkPalette = ['#fff2a6', '#ff8c24', '#ff4411', '#22262c'];
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const elev = 0.15 + Math.random() * 0.95;
      const spd = 6.5 + Math.random() * 11.5;
      const c = fxColor(sparkPalette[i % sparkPalette.length]);
      this.spawnParticle(
        center.x + (Math.random() - 0.5) * 0.5,
        center.y + 0.25 + Math.random() * 0.35,
        center.z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 2.5,
        Math.sin(a) * Math.cos(elev) * spd,
        0.45 + Math.random() * 0.5,
        0.07 + Math.random() * 0.08,
        c,
        13.5,
        0.9,
      );
    }

    this.blasts.push({
      group,
      fireball,
      fireballMat,
      core,
      coreMat,
      ring,
      ringMat,
      light,
      peakLight: 28,
      smoke,
      smokeMats,
      killRadius,
      maxRadius,
      elapsed: 0,
      fireDuration: 0.48,
      ringDuration: 0.42,
      totalDuration: 1.95,
    });
  }

  /** Crisp cyan-white 3D flashbang detonation burst matching the flashbang's #33F0FF energy ring. */
  spawnFlashbangBurst(center: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.copy(center);
    this.scene.add(group);

    const fireballMat = new THREE.MeshBasicMaterial({
      color: '#33f0ff',
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
      depthWrite: false,
    });
    const fireball = new THREE.Mesh(this.blastSphereGeo, fireballMat);
    fireball.scale.setScalar(0.25);
    group.add(fireball);

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 1,
      toneMapped: false,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.blastSphereGeo, coreMat);
    core.scale.setScalar(0.2);
    group.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#7ef7ff',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.position.y = 0.08;
    ring.scale.setScalar(0.35);
    group.add(ring);

    const light = new THREE.PointLight('#bdf9ff', 24, 15, 1.8);
    light.position.y = 0.5;
    group.add(light);

    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * 1.1;
      const spd = 4.5 + Math.random() * 6.5;
      const c = fxColor(i % 2 === 0 ? '#ffffff' : '#33f0ff');
      this.spawnParticle(
        center.x,
        center.y + 0.15,
        center.z,
        Math.cos(a) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 1.4,
        Math.sin(a) * Math.cos(elev) * spd,
        0.22 + Math.random() * 0.22,
        0.055 + Math.random() * 0.045,
        c,
        4.0,
        2.2,
      );
    }

    this.blasts.push({
      group,
      fireball,
      fireballMat,
      core,
      coreMat,
      ring,
      ringMat,
      light,
      peakLight: 24,
      smoke: [],
      smokeMats: [],
      killRadius: 2.4,
      maxRadius: 6.5,
      elapsed: 0,
      fireDuration: 0.26,
      ringDuration: 0.3,
      totalDuration: 0.34,
    });
  }

  spawnDust(point: THREE.Vector3, count: number, color = '#eef8ff', normal?: THREE.Vector3): void {
    const n = normal ?? FX_UP;
    const cached = fxColor(color);
    for (let i = 0; i < count; i++) {
      const dir = this.randomDir(n, 1.2, 0.25);
      const speed = 0.6 + Math.random() * 1.8;
      this.spawnParticle(
        point.x,
        point.y,
        point.z,
        dir.x * speed,
        dir.y * speed + 0.4,
        dir.z * speed,
        0.3 + Math.random() * 0.4,
        0.025 + Math.random() * 0.035,
        cached,
        4.5,
        1.2,
      );
    }
  }

  spawnWorldImpact(kind: SurfaceKind, point: THREE.Vector3, normal: THREE.Vector3, gore: boolean): void {
    let colors: string[] = SNOW_COLORS;
    if (kind === 'crate') colors = WOOD_COLORS;
    else if (kind === 'ice' || kind === 'pillar' || kind === 'platform' || kind === 'ramp') colors = ICE_COLORS;
    else if (kind === 'wall') colors = ROCK_COLORS;
    else if (kind === 'snow' || kind === 'floor') colors = SNOW_COLORS;
    const count = kind === 'floor' || kind === 'snow' ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const dir = this.randomDir(normal, 1.3, 0.5);
      const speed = 0.5 + Math.random() * 2;
      const color = fxColor(colors[Math.floor(Math.random() * colors.length)]);
      this.spawnParticle(
        point.x + normal.x * 0.03,
        point.y + normal.y * 0.03,
        point.z + normal.z * 0.03,
        dir.x * speed,
        dir.y * speed + 0.4,
        dir.z * speed,
        0.25 + Math.random() * 0.35,
        0.025 + Math.random() * 0.04,
        color,
        7,
        1.0,
      );
    }
    // A short-lived puff for readability.
    void gore;
  }

  spawnBloodPool(x: number, floorY: number, z: number, scale: number, gore: boolean, wallNormal?: THREE.Vector3): void {
    if (!gore) return;
    const slot = this.decals.find((d) => !d.active) ?? this.decals.reduce((a, b) => (a.life < b.life ? a : b));
    slot.active = true;
    slot.mesh.visible = true;
    slot.life = 28;
    slot.maxLife = 28;
    slot.baseScale = scale;
    slot.grow = 0.6;
    const n = wallNormal ? this.scratchAxis.copy(wallNormal).normalize() : FX_UP;
    const pos = this.scratchVecA.set(x, floorY + (wallNormal ? 0 : 0.018), z);
    slot.mesh.position.copy(pos).addScaledVector(n, wallNormal ? 0.02 : 0.0);
    slot.mesh.quaternion.setFromUnitVectors(FX_Z_AXIS, n);
    slot.mesh.rotateZ(Math.random() * Math.PI * 2);
    slot.mesh.scale.setScalar(scale * 0.25);
    slot.mesh.renderOrder = 3;
  }

  spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color = '#ffe2a1', thickness = 0.012, life = 0.075): void {
    const dir = this.scratchVecA.copy(to).sub(from);
    const len = dir.length();
    if (len < 0.15) return;
    let slot: TracerSlot | undefined;
    for (const t of this.tracers) {
      if (!t.active) {
        slot = t;
        break;
      }
    }
    if (!slot) return;
    slot.active = true;
    slot.moving = false;
    slot.life = life;
    slot.maxLife = life;
    slot.thickness = thickness;
    slot.mesh.visible = true;
    slot.mesh.position.copy(from).addScaledVector(dir, 0.5);
    slot.mesh.quaternion.setFromUnitVectors(FX_Z_AXIS, dir.normalize());
    slot.mesh.scale.set(thickness, thickness, len);
    slot.mat.color.set(color);
    slot.mat.opacity = 0.9;
  }

  /** High-velocity flying bullet streak that visibly zips from muzzle to impact point. */
  spawnBulletStreak(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color = '#fff0b3',
    thickness = 0.018,
    speed = 165,
    streakLen = 4.2,
  ): void {
    const delta = this.scratchVecA.copy(to).sub(from);
    const len = delta.length();
    if (len < 0.25) return;
    let slot: TracerSlot | undefined;
    for (const t of this.tracers) {
      if (!t.active) {
        slot = t;
        break;
      }
    }
    if (!slot) return;
    const dir = delta.multiplyScalar(1 / len);
    const flight = Math.max(0.045, Math.min(0.16, len / speed));
    slot.active = true;
    slot.moving = true;
    slot.life = flight;
    slot.maxLife = flight;
    slot.from.copy(from);
    slot.dir.copy(dir);
    slot.totalLen = len;
    slot.streakLen = Math.min(streakLen, len * 0.65);
    slot.thickness = thickness;
    slot.mesh.visible = true;
    slot.mesh.quaternion.setFromUnitVectors(FX_Z_AXIS, dir);
    slot.mesh.position.copy(from).addScaledVector(dir, slot.streakLen * 0.5);
    slot.mesh.scale.set(thickness, thickness, slot.streakLen);
    slot.mat.color.set(color);
    slot.mat.opacity = 0.98;
  }

  /** Muzzle sparks + ejected brass shell casing for tactile firing feedback. */
  spawnMuzzleSparks(
    muzzle: THREE.Vector3,
    forward: THREE.Vector3,
    right: THREE.Vector3,
    up: THREE.Vector3,
    heavy = false,
  ): void {
    const sparkCount = heavy ? 5 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const dir = this.randomDir(forward, heavy ? 0.55 : 0.42, 0.08);
      const speed = (heavy ? 6.5 : 4.6) + Math.random() * 3.8;
      this.spawnParticle(
        muzzle.x,
        muzzle.y,
        muzzle.z,
        dir.x * speed,
        dir.y * speed,
        dir.z * speed,
        0.07 + Math.random() * 0.07,
        heavy ? 0.022 : 0.014,
        fxColor(i % 2 === 0 ? '#fff4c2' : '#ffaa44'),
        3.5,
        2.5,
      );
    }

    // Eject a spinning brass casing to the right of the chamber.
    const ejectOrigin = this.scratchVecB
      .copy(muzzle)
      .addScaledVector(forward, -0.45)
      .addScaledVector(right, 0.08)
      .addScaledVector(up, 0.02);
    const sideSpeed = (heavy ? 2.5 : 2.0) + Math.random() * 0.8;
    const upSpeed = (heavy ? 1.8 : 1.35) + Math.random() * 0.55;
    const fwdSpeed = 0.35 + (Math.random() - 0.5) * 0.45;
    this.spawnParticle(
      ejectOrigin.x,
      ejectOrigin.y,
      ejectOrigin.z,
      right.x * sideSpeed + up.x * upSpeed + forward.x * fwdSpeed,
      right.y * sideSpeed + up.y * upSpeed + forward.y * fwdSpeed,
      right.z * sideSpeed + up.z * upSpeed + forward.z * fwdSpeed,
      0.48 + Math.random() * 0.16,
      heavy ? 0.02 : 0.014,
      fxColor('#e8be5a'),
      11.5,
      0.35,
    );
  }

  spawnMuzzleFlash(position: THREE.Vector3, scale = 0.35): void {
    const slot = this.flashes.find((f) => !f.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0.055;
    slot.sprite.visible = true;
    slot.sprite.position.copy(position);
    slot.sprite.scale.setScalar(scale);
    slot.sprite.material.rotation = Math.random() * Math.PI * 2;
  }

  /** Pooled TDM bot respawn beacon: team-coloured ground ring + bouncing light beam. */
  spawnRespawnBeacon(x: number, y: number, z: number, team: Team, duration = 1.0): void {
    const color = team === 'blue' ? BEACON_BLUE : BEACON_RED;
    this.spawnBeacon(x, y, z, color, duration, 1, 1);
  }

  /** Pooled Destiny monster summon beacon: custom-coloured ring + beam, optional boss scale. */
  spawnSummonBeacon(
    x: number,
    y: number,
    z: number,
    color: string,
    duration = 0.85,
    ringSize = 1,
    heightSize = 1,
  ): void {
    this.spawnBeacon(x, y, z, color, duration, ringSize, heightSize);
  }

  private spawnBeacon(
    x: number,
    y: number,
    z: number,
    color: string,
    duration: number,
    ringSize: number,
    heightSize: number,
  ): void {
    let slot: RespawnBeaconSlot | null = null;
    for (const beacon of this.beacons) {
      if (!beacon.active) {
        slot = beacon;
        break;
      }
    }
    if (!slot) {
      // Every slot is busy: recycle whichever has the least life left.
      let shortest = Infinity;
      for (const beacon of this.beacons) {
        if (beacon.life < shortest) {
          shortest = beacon.life;
          slot = beacon;
        }
      }
    }
    if (!slot) return;
    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.ringSize = ringSize;
    slot.heightSize = heightSize;
    slot.group.visible = true;
    slot.group.position.set(x, y + 0.03, z);
    slot.ringMat.color.set(color);
    slot.beamMat.color.set(color);
    slot.ringMat.opacity = 0;
    slot.beamMat.opacity = 0;
    slot.ring.scale.setScalar(ringSize);
    slot.beam.scale.set(ringSize, BEACON_HEIGHT * heightSize, ringSize);
  }

  setGore(enabled: boolean): void {
    this.gore = enabled;
    if (!enabled) {
      for (const d of this.decals) {
        d.active = false;
        d.mesh.visible = false;
        d.life = 0;
      }
    }
  }

  clear(): void {
    const p = this.particles;
    p.active.fill(0);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < PARTICLE_CAPACITY; i++) this.particleMesh.setMatrixAt(i, zero);
    this.particleMesh.instanceMatrix.needsUpdate = true;
    for (const d of this.decals) {
      d.active = false;
      d.mesh.visible = false;
      d.life = 0;
    }
    for (const t of this.tracers) {
      t.active = false;
      t.life = 0;
      t.mesh.visible = false;
    }
    for (const f of this.flashes) {
      f.active = false;
      f.sprite.visible = false;
    }
    for (const beacon of this.beacons) {
      beacon.active = false;
      beacon.life = 0;
      beacon.group.visible = false;
    }
    for (const b of this.blasts) this.disposeBlast(b);
    this.blasts = [];
  }

  private disposeBlast(b: BlastEffect): void {
    this.scene.remove(b.group);
    b.fireballMat.dispose();
    b.coreMat.dispose();
    b.ringMat.dispose();
    for (const m of b.smokeMats) m.dispose();
  }

  update(dt: number): void {
    const dummy = this.particleDummy;
    const p = this.particles;
    for (let i = 0; i < PARTICLE_CAPACITY; i++) {
      if (!p.active[i]) continue;
      p.life[i] -= dt;
      if (p.life[i] <= 0) {
        p.active[i] = 0;
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const drag = Math.exp(-p.drag[i] * dt);
      p.vx[i] *= drag;
      p.vz[i] *= drag;
      p.vy[i] -= p.gravity[i] * dt;
      p.x[i] += p.vx[i] * dt;
      p.y[i] += p.vy[i] * dt;
      p.z[i] += p.vz[i] * dt;
      if (p.y[i] < 0.025) {
        p.y[i] = 0.025;
        p.vy[i] *= -0.32;
        p.vx[i] *= 0.6;
        p.vz[i] *= 0.6;
        if (Math.abs(p.vy[i]) < 0.3) p.vy[i] = 0;
      }
      const t = p.life[i] / p.maxLife[i];
      const size = p.size0[i] * (0.42 + 0.58 * t);
      dummy.position.set(p.x[i], p.y[i], p.z[i]);
      dummy.rotation.set(p.life[i] * 3.1, p.life[i] * 2.3, p.life[i] * 1.7);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    for (const d of this.decals) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      const appear = 1 - Math.min(1, (d.maxLife - d.life) / 0.35);
      const fadeOut = Math.min(1, d.life / 1.4);
      const s = d.baseScale * Math.min(1, 0.25 + 0.75 * appear) * Math.min(1, fadeOut);
      d.mesh.scale.set(s, s, s);
    }

    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
        continue;
      }
      if (t.moving) {
        const progress = 1 - t.life / t.maxLife;
        const head = Math.min(t.totalLen, progress * (t.totalLen + t.streakLen));
        const tail = Math.max(0, head - t.streakLen);
        const segLen = Math.max(0.05, head - tail);
        const mid = (head + tail) * 0.5;
        t.mesh.position.copy(t.from).addScaledVector(t.dir, mid);
        t.mesh.scale.set(t.thickness, t.thickness, segLen);
        t.mat.opacity = 0.96 * Math.min(1, (t.life / t.maxLife) * 2.2);
      } else {
        t.mat.opacity = 0.88 * (t.life / t.maxLife);
      }
    }

    for (const f of this.flashes) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.sprite.visible = false;
      }
    }

    for (const beacon of this.beacons) {
      if (!beacon.active) continue;
      beacon.life -= dt;
      if (beacon.life <= 0) {
        beacon.active = false;
        beacon.group.visible = false;
        continue;
      }
      const age = beacon.maxLife - beacon.life;
      const alpha = Math.min(1, age / 0.08) * Math.min(1, beacon.life / 0.22);
      const pulse = 0.5 + 0.5 * Math.sin(age * 16);
      const bounce = 0.5 + 0.5 * Math.abs(Math.sin(age * 9.5));
      const ringScale =
        beacon.ringSize * (1 + 0.18 * (1 - beacon.life / beacon.maxLife) + 0.08 * pulse);
      beacon.ring.scale.setScalar(ringScale);
      beacon.ringMat.opacity = alpha * (0.55 + 0.35 * pulse);
      beacon.beam.scale.set(
        beacon.ringSize * (0.9 + 0.1 * pulse),
        BEACON_HEIGHT * beacon.heightSize * (0.72 + 0.38 * bounce),
        beacon.ringSize * (0.9 + 0.1 * pulse),
      );
      beacon.beamMat.opacity = alpha * (0.38 + 0.32 * bounce);
    }

    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.elapsed += dt;
      if (b.elapsed >= b.totalDuration) {
        this.disposeBlast(b);
        this.blasts.splice(i, 1);
        continue;
      }

      // Fireball expands rapidly to killRadius (5m for frag) then fades
      const fireP = Math.min(1, b.elapsed / b.fireDuration);
      if (fireP < 1) {
        const expand = 1 - Math.pow(1 - Math.min(1, fireP / 0.42), 3);
        const r = 0.35 + (b.killRadius - 0.35) * expand;
        b.fireball.scale.setScalar(r);
        b.core.scale.setScalar(r * 0.62 * (1 - fireP * 0.35));
        b.fireballMat.opacity = 0.92 * (1 - fireP * fireP);
        b.coreMat.opacity = Math.max(0, 1 - fireP * 1.4);
        b.light.intensity = b.peakLight * (1 - fireP);
      } else {
        b.fireball.visible = false;
        b.core.visible = false;
        b.light.intensity = 0;
      }

      // Ground shockwave ring expands out to maxRadius (10m for frag)
      const ringP = Math.min(1, b.elapsed / b.ringDuration);
      if (ringP < 1) {
        const ease = 1 - Math.pow(1 - ringP, 2.2);
        const ringR = 0.4 + (b.maxRadius - 0.4) * ease;
        b.ring.scale.setScalar(ringR);
        b.ringMat.opacity = 0.9 * (1 - ringP);
      } else {
        b.ring.visible = false;
      }

      // Billowing cartoon smoke clouds
      if (b.smoke.length > 0) {
        const smokeDrag = Math.exp(-1.9 * dt);
        for (const s of b.smoke) {
          s.life -= dt;
          if (s.life <= 0) {
            s.mesh.visible = false;
            continue;
          }
          s.vx *= smokeDrag;
          s.vz *= smokeDrag;
          s.vy = s.vy * Math.exp(-1.2 * dt) + 0.35 * dt;
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.mesh.position.z += s.vz * dt;
          s.mesh.rotation.y += dt * 0.9;
          const lifeP = 1 - s.life / s.maxLife;
          const grow = Math.min(1, lifeP / 0.32);
          const shrink = lifeP > 0.68 ? 1 - (lifeP - 0.68) / 0.32 : 1;
          const sc = (s.baseScale + (s.maxScale - s.baseScale) * grow) * Math.max(0.01, shrink);
          s.mesh.scale.setScalar(sc);
        }
        const smokeFade = Math.max(0, 1 - Math.max(0, (b.elapsed - 0.95) / 1.0));
        for (const m of b.smokeMats) m.opacity = 0.86 * smokeFade;
      }
    }
  }
}
