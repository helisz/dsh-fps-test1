import * as THREE from 'three';
import type { AudioManager } from './audio';
import type { Effects } from './effects';
import type { HapticsManager } from './haptics';
import type { GameStore } from './store';
import type { AimAssistTarget } from '../systems/AimAssistSystem';
import type { Combatant, Difficulty, NavPoint, WeaponId, ZombieRunResult } from './types';
import { rayCharacter, type CharacterBox } from './physics';
import { MAX_PENETRATION_TARGETS, WEAPONS, damageFalloffAt, penetrationDamageMult } from './config';
import {
  GOO_AOE_RADIUS,
  firstGooImpact,
  gooArcHeight,
  gooImpactHitsPlayer,
  gooPositionAt,
  type GooImpact,
} from './zombieGoo';
import type { World } from './world/World';
import { SPOOKY_BOSS_SPAWN, SPOOKY_WINDOWS } from './world/spookyHouseData';
import {
  ZOMBIE_DIFFICULTY,
  ZOMBIE_KINDS,
  ZOMBIE_WAVE_SPAWN_INTERVAL,
  ZOMBIE_WAVE_END_DELAY,
  getBossHealth,
  getZombieWaveForDifficulty,
  waveClearBonus,
  type ZombieDifficultyMods,
  type ZombieKind,
  type ZombieKindDef,
} from './zombieData';
import { createZombieRig, type ZombieAnim, type ZombieRig } from './zombieModels';

export interface ZombieHost {
  readonly world: World;
  readonly effects: Effects;
  readonly audio: AudioManager;
  readonly haptics: HapticsManager;
  readonly store: GameStore;
  readonly player: Combatant;
  /** Applies damage to the player and handles death / run cleanup. */
  zombieDamagePlayer(
    amount: number,
    source: string,
    attacker?: { x: number; z: number; id?: string; cause?: 'bullet' | 'projectile' | 'melee' | 'explosion' | 'goo' },
  ): void;
  /** Releases mouse capture and enables the between-wave shop. */
  zombieReleaseControlForShop(): void;
  /** Swaps the front-door visuals once the boss smashes in. */
  zombieBreakFrontDoor(): void;
}

export interface ZombieShotResult {
  hit: boolean;
  kill: boolean;
  headshot: boolean;
  endPoint: THREE.Vector3;
}

type ZombieState = 'approach' | 'vault' | 'chase' | 'leap' | 'bossDoor' | 'dead';

interface ZombieAttack {
  t: number;
  windup: number;
  total: number;
  hitDone: boolean;
  ranged: boolean;
  anim: ZombieAnim;
}

interface ZombieActor {
  id: number;
  kind: ZombieKind;
  def: ZombieKindDef;
  rig: ZombieRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  alive: boolean;
  state: ZombieState;
  windowIndex: number | null;
  path: NavPoint[] | null;
  pathIndex: number;
  nextPathAt: number;
  pathTargetX: number;
  pathTargetZ: number;
  vaultT: number;
  vaultFromX: number;
  vaultFromZ: number;
  vaultToX: number;
  vaultToZ: number;
  leapT: number;
  leapFromX: number;
  leapFromZ: number;
  leapToX: number;
  leapToZ: number;
  nextLeapAt: number;
  attack: ZombieAttack | null;
  nextAttackAt: number;
  staggerUntil: number;
  hitSide: number;
  hitFront: number;
  growlAt: number;
  deathAt: number;
  bossPhase: 'walk' | 'break' | 'enter' | null;
  bossT: number;
  brokeDoor: boolean;
  removeFlag: boolean;
  lastYaw: number;
}

interface GooProjectile {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  target: THREE.Vector3;
  /** Apex height of the lobbed arc above the straight start -> target chord. */
  arcHeight: number;
  t: number;
  duration: number;
  damage: number;
  radius: number;
}

interface GooParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  gravity: number;
}

const VAULT_TIME = 0.95;
const BOSS_BREAK_TIME = 1.15;
const DEATH_LINGER = 2.1;

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function angleToFace(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}
function shuffle<T>(input: T[]): T[] {
  const arr = input.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class ZombieMode {
  private readonly mods: ZombieDifficultyMods;
  private startedAt = performance.now();
  private clock = 0;
  private waveValue = 1;
  private stageValue: 'combat' | 'intermission' = 'combat';
  private queue: ZombieKind[] = [];
  private nextSpawnAt = 1.8;
  /** Clock time when the last living zombie fell; null until the wave is cleared. */
  private waveClearAt: number | null = null;
  private actors: ZombieActor[] = [];
  private readonly aimAssistPool = new Map<number, AimAssistTarget>();
  private readonly aimAssistBuffer: AimAssistTarget[] = [];
  private projectiles: GooProjectile[] = [];
  private particles: GooParticle[] = [];
  private nextActorId = 1;
  private pointsValue = 0;
  private pointsEarnedValue = 0;
  private killsValue = 0;
  private headshotsValue = 0;
  private lastBonusValue = 0;
  private disposed = false;
  private readonly gooGeo = new THREE.SphereGeometry(0.17, 8, 6);
  private readonly gooMat = new THREE.MeshBasicMaterial({ color: '#bdf84f', toneMapped: false });
  private readonly splatGeo = new THREE.SphereGeometry(0.07, 6, 4);
  private readonly splatMat = new THREE.MeshBasicMaterial({ color: '#a8d640', toneMapped: false, transparent: true, opacity: 0.85 });

  constructor(
    private readonly host: ZombieHost,
    private readonly difficulty: Difficulty,
  ) {
    this.mods = ZOMBIE_DIFFICULTY[difficulty];
    this.beginWave(1);
  }

  /** Begin run timing when the deploy countdown releases the player. */
  public startRunClock(): void {
    this.startedAt = performance.now();
  }

  get wave(): number {
    return this.waveValue;
  }
  get stage(): 'combat' | 'intermission' {
    return this.stageValue;
  }
  get points(): number {
    return this.pointsValue;
  }
  get kills(): number {
    return this.killsValue;
  }
  get headshots(): number {
    return this.headshotsValue;
  }
  get lastWaveBonus(): number {
    return this.lastBonusValue;
  }
  get alarmActive(): boolean {
    return this.stageValue === 'combat' && this.queue.length > 0;
  }

  get aliveCount(): number {
    let n = 0;
    for (const a of this.actors) if (a.alive) n++;
    return n;
  }

  /** Living zombies exposed to the gamepad aim assist system (including the boss). */
  getAimAssistTargets(): AimAssistTarget[] {
    const targets = this.aimAssistBuffer;
    targets.length = 0;
    if (this.stageValue !== 'combat') return targets;
    for (const actor of this.actors) {
      if (!actor.alive) continue;
      let target = this.aimAssistPool.get(actor.id);
      if (!target) {
        target = {
          id: `zombie-${actor.id}`,
          position: new THREE.Vector3(actor.x, actor.y, actor.z),
          radius: actor.def.radius,
          height: actor.def.bodyHeight,
          isAlive: true,
        };
        this.aimAssistPool.set(actor.id, target);
      } else {
        target.position.set(actor.x, actor.y, actor.z);
        target.isAlive = true;
      }
      targets.push(target);
    }
    return targets;
  }
  get remaining(): number {
    return this.queue.length + this.aliveCount;
  }
  get bossHud(): { name: string; health: number; maxHealth: number } | null {
    let boss: ZombieActor | null = null;
    for (const a of this.actors) {
      if (a.alive && a.kind === 'brute') {
        if (!boss || a.hp / a.maxHp > boss.hp / boss.maxHp) boss = a;
      }
    }
    if (!boss) return null;
    return { name: boss.def.name, health: Math.max(0, boss.hp), maxHealth: boss.maxHp };
  }

  canShop(): boolean {
    return this.stageValue === 'intermission' && this.host.player.alive;
  }

  spendPoints(amount: number): boolean {
    if (amount < 0 || this.pointsValue < amount) return false;
    this.pointsValue -= amount;
    return true;
  }

  getRunResult(): ZombieRunResult {
    return {
      wave: this.waveValue,
      kills: this.killsValue,
      headshots: this.headshotsValue,
      points: this.pointsEarnedValue,
      durationSeconds: (performance.now() - this.startedAt) / 1000,
    };
  }

  startNextWave(): void {
    if (this.stageValue !== 'intermission') return;
    this.lastBonusValue = 0;
    this.waveValue += 1;
    this.beginWave(this.waveValue);
  }

  // ---------------------------------------------------------------------------
  // Wave management
  // ---------------------------------------------------------------------------
  private beginWave(wave: number): void {
    // Clean out any lingering corpses so the new wave starts clear.
    for (const a of this.actors) a.rig.dispose();
    this.actors = [];
    this.clearProjectiles();
    this.stageValue = 'combat';
    const counts = getZombieWaveForDifficulty(wave, this.difficulty);
    const list: ZombieKind[] = [];
    for (let i = 0; i < counts.walkers; i++) list.push('walker');
    for (let i = 0; i < counts.runners; i++) list.push('runner');
    for (let i = 0; i < counts.spitters; i++) list.push('spitter');
    const mixed = shuffle(list);
    for (let i = 0; i < counts.brutes; i++) {
      const at = Math.max(0, Math.min(mixed.length, Math.floor(mixed.length * 0.55) + i * 2));
      mixed.splice(at, 0, 'brute');
    }
    this.queue = mixed;
    this.waveClearAt = null;
    this.nextSpawnAt = this.clock + 1.7;
    const parts: string[] = [];
    if (counts.walkers) parts.push(counts.walkers + ' WALKERS');
    if (counts.runners) parts.push(counts.runners + ' RUNNERS');
    if (counts.spitters) parts.push(counts.spitters + ' SPITTERS');
    if (counts.brutes) parts.push(counts.brutes + ' BRUTE');
    this.host.store.emit({
      type: 'banner',
      text: 'WAVE ' + wave,
      sub: parts.join(' · '),
      tone: counts.brutes ? 'danger' : 'warn',
      duration: 2500,
    });
    this.host.audio.waveStart();
  }

  private maybeEndWave(): void {
    if (this.stageValue !== 'combat') return;
    if (this.queue.length > 0 || this.aliveCount > 0) {
      this.waveClearAt = null;
      return;
    }
    // Let the final kill settle for two seconds before WAVE X COMPLETE / the shop.
    if (this.waveClearAt === null) {
      this.waveClearAt = this.clock;
      return;
    }
    if (this.clock - this.waveClearAt < ZOMBIE_WAVE_END_DELAY) return;
    this.waveClearAt = null;
    this.stageValue = 'intermission';
    this.lastBonusValue = waveClearBonus(this.waveValue);
    this.pointsValue += this.lastBonusValue;
    this.pointsEarnedValue += this.lastBonusValue;
    this.clearProjectiles();
    this.host.store.emit({
      type: 'banner',
      text: 'WAVE CLEARED',
      sub: '+' + this.lastBonusValue + ' POINTS · SPEND THEM',
      tone: 'win',
      duration: 2600,
    });
    this.host.audio.waveClear();
    this.host.zombieReleaseControlForShop();
  }

  // ---------------------------------------------------------------------------
  // Spawning
  // ---------------------------------------------------------------------------
  private crowdAtWindow(index: number): number {
    let n = 0;
    for (const a of this.actors) {
      if (a.alive && a.windowIndex === index && (a.state === 'approach' || a.state === 'vault')) n++;
    }
    return n;
  }

  private pickWindow(): number {
    for (let attempt = 0; attempt < 6; attempt++) {
      const idx = Math.floor(Math.random() * SPOOKY_WINDOWS.length);
      if (this.crowdAtWindow(idx) < 2) return idx;
    }
    return Math.floor(Math.random() * SPOOKY_WINDOWS.length);
  }

  private spawnPointForWindow(index: number): { x: number; z: number } {
    const w = SPOOKY_WINDOWS[index];
    const dx = w.outside.x - w.inside.x;
    const dz = w.outside.z - w.inside.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const px = -nz;
    const pz = nx;
    const lateral = (Math.random() * 2 - 1) * 2.1;
    const depth = 1.8 + Math.random() * 2.6;
    return {
      x: clamp(w.outside.x + nx * depth + px * lateral, -16.2, 16.2),
      z: clamp(w.outside.z + nz * depth + pz * lateral, -15.2, 15.2),
    };
  }

  private spawnZombie(kind: ZombieKind): void {
    const def = ZOMBIE_KINDS[kind];
    const isBoss = kind === 'brute';
    const maxHp = isBoss ? getBossHealth(this.waveValue) * this.mods.hpMult : def.hp * this.mods.hpMult;
    const rig = createZombieRig(kind);
    this.host.world.scene.add(rig.root);
    let x = 0;
    let z = 0;
    let yaw = 0;
    let windowIndex: number | null = null;
    let state: ZombieState = 'approach';
    let bossPhase: ZombieActor['bossPhase'] = null;
    if (isBoss) {
      x = SPOOKY_BOSS_SPAWN.x;
      z = SPOOKY_BOSS_SPAWN.z;
      yaw = angleToFace(x, z, 0, 10.1);
      state = 'bossDoor';
      bossPhase = 'walk';
    } else {
      windowIndex = this.pickWindow();
      const spawn = this.spawnPointForWindow(windowIndex);
      x = spawn.x;
      z = spawn.z;
      const w = SPOOKY_WINDOWS[windowIndex];
      yaw = angleToFace(x, z, w.outside.x, w.outside.z);
    }
    const actor: ZombieActor = {
      id: this.nextActorId++,
      kind,
      def,
      rig,
      x,
      y: 0,
      z,
      yaw,
      hp: Math.round(maxHp),
      maxHp: Math.round(maxHp),
      speed: def.speed * this.mods.speedMult,
      damage: def.damage * this.mods.damageMult,
      alive: true,
      state,
      windowIndex,
      path: null,
      pathIndex: 0,
      nextPathAt: 0,
      pathTargetX: 0,
      pathTargetZ: 0,
      vaultT: 0,
      vaultFromX: x,
      vaultFromZ: z,
      vaultToX: x,
      vaultToZ: z,
      leapT: 0,
      leapFromX: x,
      leapFromZ: z,
      leapToX: x,
      leapToZ: z,
      nextLeapAt: this.clock + 2.5 + Math.random() * 2.5,
      attack: null,
      nextAttackAt: 0.8,
      staggerUntil: 0,
      hitSide: 0,
      hitFront: 0,
      growlAt: this.clock + 1.2 + Math.random() * 4.5,
      deathAt: 0,
      bossPhase,
      bossT: 0,
      brokeDoor: false,
      removeFlag: false,
      lastYaw: yaw,
    };
    this.actors.push(actor);
    this.host.audio.zombieGrowl(kind, { x, y: 1.2, z });
  }

  // ---------------------------------------------------------------------------
  // Main update
  // ---------------------------------------------------------------------------
  update(dt: number): void {
    if (this.disposed) return;
    this.clock += dt;
    const player = this.host.player;

    if (this.stageValue === 'combat' && this.queue.length > 0 && player.alive) {
      let guard = 0;
      while (this.queue.length > 0 && this.clock >= this.nextSpawnAt && guard < 6) {
        guard++;
        const nextKind = this.queue[0];
        const active = this.aliveCount;
        if (nextKind !== 'brute' && active >= this.mods.activeCap) break;
        this.queue.shift();
        this.spawnZombie(nextKind);
        this.nextSpawnAt = this.clock + ZOMBIE_WAVE_SPAWN_INTERVAL * (0.75 + Math.random() * 0.55);
        if (nextKind === 'brute') break;
      }
    }

    for (const a of this.actors) {
      if (!a.alive) {
        a.rig.updateDeath(dt);
        if (this.clock - a.deathAt > DEATH_LINGER) a.removeFlag = true;
        continue;
      }
      this.updateActor(a, dt);
      if (!this.host.player.alive) break;
    }
    this.applySeparation();
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      if (a.removeFlag) {
        a.rig.dispose();
        this.actors.splice(i, 1);
      }
    }

    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.maybeEndWave();
  }

  private updateActor(a: ZombieActor, dt: number): void {
    const now = this.clock;
    const player = this.host.player;

    if (now >= a.growlAt && a.state !== 'vault') {
      a.growlAt = now + 4 + Math.random() * 7;
      this.host.audio.zombieGrowl(a.kind, { x: a.x, y: a.y + 1.2, z: a.z });
    }

    if (a.state === 'approach') {
      const w = SPOOKY_WINDOWS[a.windowIndex ?? 0];
      const target = w.outside;
      const dx = target.x - a.x;
      const dz = target.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.42) {
        a.state = 'vault';
        a.vaultT = 0;
        a.vaultFromX = a.x;
        a.vaultFromZ = a.z;
        a.vaultToX = w.inside.x;
        a.vaultToZ = w.inside.z;
        a.yaw = angleToFace(a.x, a.z, a.vaultToX, a.vaultToZ);
        this.present(a, dt, 0, 'vault', 0);
        return;
      }
      const step = Math.min(dist, a.speed * dt);
      a.x += (dx / dist) * step;
      a.z += (dz / dist) * step;
      a.yaw = angleToFace(a.x, a.z, target.x, target.z);
      a.path = null;
      this.present(a, dt, 1, 'walk', a.speed / a.def.speed);
      return;
    }

    if (a.state === 'vault') {
      a.vaultT += dt;
      const t = clamp(a.vaultT / VAULT_TIME, 0, 1);
      a.x = lerp(a.vaultFromX, a.vaultToX, t);
      a.z = lerp(a.vaultFromZ, a.vaultToZ, t);
      a.y = Math.sin(t * Math.PI) * 1.16;
      a.yaw = angleToFace(a.x, a.z, a.vaultToX, a.vaultToZ);
      if (t >= 1) {
        a.state = 'chase';
        a.y = 0;
        a.path = null;
        a.nextPathAt = now;
      }
      this.present(a, dt, 0, 'vault', t);
      return;
    }

    if (a.state === 'leap') {
      const LEAP_TIME = 0.46;
      a.leapT += dt;
      const t = clamp(a.leapT / LEAP_TIME, 0, 1);
      const nx = lerp(a.leapFromX, a.leapToX, t);
      const nz = lerp(a.leapFromZ, a.leapToZ, t);
      const res = this.host.world.collideMove(nx, nz, a.def.radius);
      a.x = res.x;
      a.z = res.z;
      const g = this.host.world.groundHeight(a.x, a.z);
      a.y = g + Math.sin(t * Math.PI) * 0.72;
      a.yaw = angleToFace(a.x, a.z, a.leapToX, a.leapToZ);
      if (t >= 1) {
        a.state = 'chase';
        a.y = g;
        a.path = null;
        a.nextPathAt = now;
      }
      this.present(a, dt, 1, 'leap', t);
      return;
    }

    if (a.state === 'bossDoor') {
      this.updateBossDoor(a, dt);
      return;
    }

    // ---- chase ----
    if (now < a.staggerUntil && a.kind !== 'brute') {
      a.rig.root.position.set(a.x, a.y, a.z);
      a.rig.root.rotation.y = a.yaw;
      a.rig.root.rotation.x = 0;
      a.rig.update(
        dt,
        0,
        'stagger',
        clamp((now - (a.staggerUntil - 0.22)) / 0.22, 0, 1),
        a.hitSide,
        a.hitFront,
      );
      return;
    }

    if (a.attack) {
      this.updateAttack(a, dt);
      return;
    }

    const dxp = player.x - a.x;
    const dzp = player.z - a.z;
    const dist = Math.hypot(dxp, dzp);
    const vertical = Math.abs(player.y - a.y);
    a.yaw = angleToFace(a.x, a.z, player.x, player.z);

    if (a.kind === 'spitter') {
      if (now >= a.nextAttackAt && dist <= 16 && dist > 1.6 && player.alive) {
        this.startAttack(a);
        return;
      }
      if (dist < 4.2) {
        // Back away while keeping a line to the player.
        const nx = dist > 0.01 ? a.x - (dxp / dist) * a.speed * 0.75 * dt : a.x;
        const nz = dist > 0.01 ? a.z - (dzp / dist) * a.speed * 0.75 * dt : a.z;
        const res = this.host.world.collideMove(nx, nz, a.def.radius);
        a.x = res.x;
        a.z = res.z;
        a.y = this.host.world.groundHeight(a.x, a.z);
        this.present(a, dt, 0.75, 'walk', 0);
      } else if (dist > 11.5) {
        const moved = this.followPath(a, dt, a.speed);
        this.present(a, dt, clamp(moved / Math.max(0.001, dt * a.def.speed), 0, 1.3), 'walk', 0);
      } else {
        this.present(a, dt, 0, 'walk', 0);
      }
      return;
    }

    // Runner close-range aggressive pounce leap when unobstructed on flat ground
    if (
      a.kind === 'runner' &&
      player.alive &&
      now >= a.nextLeapAt &&
      dist >= 2.4 &&
      dist <= 4.4 &&
      vertical < 0.5 &&
      !this.host.world.lineBlocked(
        new THREE.Vector3(a.x, a.y + 1.0, a.z),
        new THREE.Vector3(player.x, player.y + 1.0, player.z),
      )
    ) {
      const leapDist = Math.min(dist - 0.85, 2.35);
      const ux = dxp / dist;
      const uz = dzp / dist;
      a.state = 'leap';
      a.leapT = 0;
      a.leapFromX = a.x;
      a.leapFromZ = a.z;
      a.leapToX = a.x + ux * leapDist;
      a.leapToZ = a.z + uz * leapDist;
      a.nextLeapAt = now + 4.8 + Math.random() * 2.6;
      this.present(a, dt, 1, 'leap', 0);
      return;
    }

    const inReach = dist <= a.def.attackRange + 0.1 && vertical < 1.25;
    if (inReach) {
      if (now >= a.nextAttackAt) {
        this.startAttack(a);
      } else {
        this.present(a, dt, 0, 'walk', 0);
      }
      return;
    }
    const moved = this.followPath(a, dt, a.speed);
    this.present(a, dt, clamp(moved / Math.max(0.001, dt * a.def.speed), 0, 1.3), 'walk', 0);
  }

  private updateBossDoor(a: ZombieActor, dt: number): void {
    const now = this.clock;
    if (a.bossPhase === 'walk') {
      const targetZ = 10.15;
      if (a.z > targetZ + 0.1) {
        const step = Math.min(a.z - targetZ, a.speed * dt);
        a.z -= step;
        a.x += (0 - a.x) * Math.min(1, dt * 3);
        a.yaw = Math.PI;
        this.present(a, dt, 1, 'walk', 1);
      } else {
        a.bossPhase = 'break';
        a.bossT = 0;
      }
      return;
    }
    if (a.bossPhase === 'break') {
      a.bossT += dt;
      if (!a.brokeDoor && a.bossT >= 0.45) {
        a.brokeDoor = true;
        this.host.zombieBreakFrontDoor();
        this.host.audio.bossDoorBreak({ x: a.x, y: 1.2, z: 9.2 });
      }
      const p = (a.bossT / BOSS_BREAK_TIME) % 1;
      this.present(a, dt, 0, 'slam', p);
      if (a.bossT >= BOSS_BREAK_TIME) {
        a.bossPhase = 'enter';
        a.bossT = 0;
      }
      return;
    }
    if (a.bossPhase === 'enter') {
      const targetZ = 8.1;
      if (a.z > targetZ) {
        a.z -= Math.min(a.z - targetZ, a.speed * 0.85 * dt);
        a.x += (0 - a.x) * Math.min(1, dt * 2);
        this.present(a, dt, 1, 'walk', 0.8);
      } else {
        a.bossPhase = null;
        a.state = 'chase';
        a.path = null;
        a.nextPathAt = now;
        a.yaw = angleToFace(a.x, a.z, this.host.player.x, this.host.player.z);
      }
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Pathing and movement
  // ---------------------------------------------------------------------------
  private repath(a: ZombieActor, now: number): void {
    const player = this.host.player;
    const path = this.host.world.nav.findPath(a.x, a.z, player.x, player.z);
    a.path = path;
    a.pathIndex = 0;
    a.nextPathAt = now + 0.6 + Math.random() * 0.4;
    a.pathTargetX = player.x;
    a.pathTargetZ = player.z;
  }

  private followPath(a: ZombieActor, dt: number, speed: number): number {
    const now = this.clock;
    const player = this.host.player;
    if (
      !a.path ||
      a.pathIndex >= a.path.length ||
      now >= a.nextPathAt ||
      Math.hypot(player.x - a.pathTargetX, player.z - a.pathTargetZ) > 1.7
    ) {
      this.repath(a, now);
    }
    if (!a.path || a.path.length === 0) {
      // Fallback: push straight at the player (still blocked by walls/furniture).
      return this.moveActorBy(a, player.x, player.z, speed, dt);
    }
    let target = a.path[a.pathIndex];
    while (target && Math.hypot(target.x - a.x, target.z - a.z) < 0.32) {
      a.pathIndex++;
      target = a.path[a.pathIndex];
    }
    if (!target) return 0;
    return this.moveActorBy(a, target.x, target.z, speed, dt);
  }

  private moveActorBy(a: ZombieActor, tx: number, tz: number, speed: number, dt: number): number {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return 0;
    const step = Math.min(dist, speed * dt);
    const res = this.host.world.collideMove(a.x + (dx / dist) * step, a.z + (dz / dist) * step, a.def.radius);
    const moved = Math.hypot(res.x - a.x, res.z - a.z);
    a.x = res.x;
    a.z = res.z;
    a.y = this.host.world.groundHeight(a.x, a.z);
    if (moved < speed * dt * 0.2) a.nextPathAt = Math.min(a.nextPathAt, this.clock + 0.12);
    return moved;
  }

  private applySeparation(): void {
    const live = this.actors.filter((a) => a.alive && a.state === 'chase');
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = (a.def.radius + b.def.radius) * 0.92;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.001 || dist >= min) continue;
        const push = (min - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        const aMass = a.kind === 'brute' ? 0.25 : 1;
        const bMass = b.kind === 'brute' ? 0.25 : 1;
        const total = aMass + bMass;
        const aPush = push * 2 * (bMass / total);
        const bPush = push * 2 * (aMass / total);
        const ar = this.host.world.collideMove(a.x - nx * aPush, a.z - nz * aPush, a.def.radius);
        const br = this.host.world.collideMove(b.x + nx * bPush, b.z + nz * bPush, b.def.radius);
        a.x = ar.x;
        a.z = ar.z;
        a.y = this.host.world.groundHeight(a.x, a.z);
        b.x = br.x;
        b.z = br.z;
        b.y = this.host.world.groundHeight(b.x, b.z);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Attacks and projectiles
  // ---------------------------------------------------------------------------
  private startAttack(a: ZombieActor): void {
    const isRanged = !!a.def.ranged;
    const windup = isRanged ? a.def.windup : a.kind === 'brute' ? 0.8 : a.def.windup;
    const total = isRanged ? 1.3 : a.kind === 'brute' ? 1.7 : a.kind === 'runner' ? 0.46 : 0.66;
    a.attack = {
      t: 0,
      windup,
      total,
      hitDone: false,
      ranged: isRanged,
      anim: isRanged ? 'throw' : a.kind === 'brute' ? 'slam' : 'attack',
    };
    a.nextAttackAt = this.clock + a.def.attackInterval;
    this.host.audio.zombieAttack({ x: a.x, y: a.y + 1.2, z: a.z });
    if (a.kind === 'brute') this.host.audio.bossSlam({ x: a.x, y: a.y + 1.2, z: a.z });
  }

  private updateAttack(a: ZombieActor, dt: number): void {
    const attack = a.attack;
    if (!attack) return;
    const player = this.host.player;
    attack.t += dt;
    a.yaw = angleToFace(a.x, a.z, player.x, player.z);
    const p = clamp(attack.t / attack.total, 0, 1);
    if (!attack.hitDone && attack.t >= attack.windup) {
      attack.hitDone = true;
      if (attack.ranged) {
        this.throwGoo(a);
      } else {
        const dist = Math.hypot(player.x - a.x, player.z - a.z);
        const vertical = Math.abs(player.y - a.y);
        const reach = a.def.attackRange + (a.kind === 'brute' ? 0.38 : 0.14);
        if (player.alive && dist <= reach && vertical < (a.kind === 'brute' ? 1.5 : 1.25)) {
          this.host.zombieDamagePlayer(a.damage, a.def.name, {
            x: a.x,
            z: a.z,
            id: `zombie-${a.id}`,
            cause: 'melee',
          });
        }
      }
    }
    if (attack.t >= attack.total) {
      a.attack = null;
    }
    this.present(a, dt, 0, attack.anim, p);
  }

  private throwGoo(a: ZombieActor): void {
    const player = this.host.player;
    const start = new THREE.Vector3(a.x, a.y + a.def.eyeHeight * 0.82, a.z);
    const hitGroundY = this.host.world.groundHeight(player.x, player.z);
    const target = new THREE.Vector3(player.x, hitGroundY + 0.12, player.z);
    const mesh = new THREE.Mesh(this.gooGeo, this.gooMat);
    mesh.position.copy(start);
    mesh.castShadow = false;
    this.host.world.scene.add(mesh);
    const distance = start.distanceTo(target);
    const duration = clamp(0.65 + distance * 0.035, 0.7, 1.55);
    const arcHeight = gooArcHeight(start, target);
    this.projectiles.push({ mesh, start, target, arcHeight, t: 0, duration, damage: a.damage, radius: GOO_AOE_RADIUS });
    this.host.audio.zombieThrow({ x: a.x, y: a.y + 1.2, z: a.z });
  }

  private updateProjectiles(dt: number): void {
    const player = this.host.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const prevT = clamp(p.t / p.duration, 0, 1);
      p.t += dt;
      const t = clamp(p.t / p.duration, 0, 1);
      const from = gooPositionAt(p.start, p.target, p.arcHeight, prevT);
      const to = gooPositionAt(p.start, p.target, p.arcHeight, t);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;

      // The goo is a physical projectile: the first wall/obstacle it touches stops it.
      // Raycast the whole traveled segment so fast goo cannot tunnel through thin cover.
      let impact: GooImpact | null = firstGooImpact(this.host.world, from, to);
      if (!impact && t >= 1) impact = { point: p.target.clone(), normal: null };
      if (impact) {
        // Splash only when the impact is in range, on the player's floor, and has line of
        // sight. A wall between the impact and the player blocks the damage entirely.
        const hit = gooImpactHitsPlayer(impact, player, this.host.world, p.radius);
        if (hit) {
          this.host.zombieDamagePlayer(p.damage, 'Spitter', {
            x: p.start.x,
            z: p.start.z,
            id: 'spitter-goo',
            cause: 'goo',
          });
        }
        this.spawnGooSplash(impact.point, hit);
        this.host.audio.gooSplat({ x: impact.point.x, y: impact.point.y, z: impact.point.z });
        this.host.world.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      p.mesh.position.copy(to);
    }
  }

  private spawnGooSplash(target: THREE.Vector3, strong: boolean): void {
    const count = strong ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.splatGeo, this.splatMat);
      mesh.position.set(target.x + (Math.random() - 0.5) * 0.5, target.y + 0.2 + Math.random() * 0.3, target.z + (Math.random() - 0.5) * 0.5);
      mesh.castShadow = false;
      this.host.world.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.6 + Math.random() * 3.4,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0.45 + Math.random() * 0.3,
        gravity: 12,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 2.2));
      if (p.life <= 0) {
        this.host.world.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) this.host.world.scene.remove(p.mesh);
    this.projectiles = [];
    for (const p of this.particles) this.host.world.scene.remove(p.mesh);
    this.particles = [];
  }

  // ---------------------------------------------------------------------------
  // Rendering glue
  // ---------------------------------------------------------------------------
  private present(a: ZombieActor, dt: number, speedRatio: number, anim: ZombieAnim, progress: number): void {
    a.rig.root.position.set(a.x, a.y, a.z);
    a.rig.root.rotation.y = a.yaw;
    if (a.state === 'vault') {
      a.rig.root.rotation.x = -Math.sin(clamp(progress, 0, 1) * Math.PI) * 0.8;
    } else {
      a.rig.root.rotation.x = 0;
    }
    a.rig.update(dt, speedRatio, anim, progress);
  }

  // ---------------------------------------------------------------------------
  // Player shots
  // ---------------------------------------------------------------------------
  private buildBox(a: ZombieActor): CharacterBox {
    return {
      id: String(a.id),
      feetX: a.x,
      feetY: a.y,
      feetZ: a.z,
      headshotHeight: 0,
      bodyHalfWidth: a.def.radius,
      bodyTop: a.def.bodyUpper,
      bodyBottom: a.def.bodyLower,
      headRadius: a.def.headRadius,
      headOffsetY: a.def.headCenter,
    };
  }

  /** Returns true when a ray from the crosshair hits a living zombie (including Boss) with no wall/furniture in front. */
  hasEnemyOnRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): boolean {
    if (this.stage !== 'combat') return false;
    let nearestDist = Infinity;
    for (const a of this.actors) {
      if (!a.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildBox(a), maxDistance);
      if (hit && hit.distance < nearestDist) {
        nearestDist = hit.distance;
      }
    }
    if (!Number.isFinite(nearestDist)) return false;
    const worldHit = this.host.world.raycast(origin, dir, maxDistance);
    return worldHit === null || nearestDist < worldHit.distance - 0.01;
  }

  resolvePlayerShot(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
    baseDamage: number,
    headMult: number,
    weaponId: WeaponId,
  ): ZombieShotResult {
    const hits: Array<{ actor: ZombieActor; hit: ReturnType<typeof rayCharacter> & object }> = [];
    for (const a of this.actors) {
      if (!a.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildBox(a), maxDistance);
      if (!hit) continue;
      hits.push({ actor: a, hit });
    }
    hits.sort((a, b) => a.hit.distance - b.hit.distance);
    const worldHit = this.host.world.raycast(origin, dir, maxDistance);
    const maxTargets = weaponId === 'sniper' ? MAX_PENETRATION_TARGETS : 1;
    const valid = hits
      .filter(({ hit }) => worldHit === null || hit.distance < worldHit.distance - 0.01)
      .slice(0, maxTargets);
    if (valid.length > 0) {
      let anyKill = false;
      let anyHeadshot = false;
      let lastPoint = valid[valid.length - 1].hit.point;
      const gore = this.host.effects.gore;
      const weaponDef = WEAPONS[weaponId];
      for (let i = 0; i < valid.length; i++) {
        const { actor, hit } = valid[i];
        const headshot = hit.headshot;
        anyHeadshot = anyHeadshot || headshot;
        lastPoint = hit.point;
        const damage =
          baseDamage *
          (headshot ? headMult : 1) *
          damageFalloffAt(hit.distance, weaponDef) *
          penetrationDamageMult(i);
        this.host.effects.spawnBloodBurst(hit.point, dir, actor.hp - damage <= 0, headshot, gore);
        if (actor.hp - damage <= 0) {
          actor.hp = 0;
          this.killActor(actor, headshot, damage, dir);
          anyKill = true;
          continue;
        }
        actor.hp -= damage;
        if (actor.kind !== 'brute') {
          const len = Math.hypot(dir.x, dir.z) || 1;
          const sx = -dir.x / len;
          const sz = -dir.z / len;
          const rx = Math.cos(actor.yaw);
          const rz = -Math.sin(actor.yaw);
          const fx = -Math.sin(actor.yaw);
          const fz = -Math.cos(actor.yaw);
          actor.hitSide = clamp(sx * rx + sz * rz, -1, 1);
          actor.hitFront = clamp(sx * fx + sz * fz, -1, 1);
          actor.staggerUntil = Math.max(actor.staggerUntil, this.clock + (headshot ? 0.28 : 0.16));
        }
        if (gore && Math.random() < (headshot ? 0.4 : 0.16)) {
          const sx = actor.x + (Math.random() - 0.5) * 0.8;
          const sz = actor.z + (Math.random() - 0.5) * 0.8;
          this.host.effects.spawnBloodPool(sx, this.host.world.groundHeight(sx, sz), sz, 0.42 + Math.random() * 0.4, true);
        }
        this.host.audio.hitmarker(headshot ? 'headshot' : 'hit');
        this.host.haptics.hit(headshot, false);
        this.host.store.emit({ type: 'hitmarker', kill: false, headshot });
      }
      if (weaponId === 'sniper' && worldHit) {
        this.host.effects.spawnWorldImpact(worldHit.kind, worldHit.point, worldHit.normal, gore);
        this.host.audio.worldImpact(
          this.host.world.surfaceAt(worldHit.point.x, worldHit.point.z),
          worldHit.point,
        );
      }
      const endPoint = weaponId === 'sniper' && worldHit ? worldHit.point : lastPoint;
      return { hit: true, kill: anyKill, headshot: anyHeadshot, endPoint };
    }
    if (worldHit) {
      this.host.effects.spawnWorldImpact(worldHit.kind, worldHit.point, worldHit.normal, this.host.effects.gore);
      this.host.audio.worldImpact(
        this.host.world.surfaceAt(worldHit.point.x, worldHit.point.z),
        worldHit.point,
      );
      return { hit: false, kill: false, headshot: false, endPoint: worldHit.point };
    }
    return {
      hit: false,
      kill: false,
      headshot: false,
      endPoint: origin.clone().addScaledVector(dir, maxDistance),
    };
  }

  private killActor(a: ZombieActor, headshot: boolean, damage: number, dir: THREE.Vector3): void {
    void damage;
    a.alive = false;
    a.state = 'dead';
    a.attack = null;
    a.deathAt = this.clock;
    a.rig.die();
    this.host.audio.zombieDeath({ x: a.x, y: a.y + 1.0, z: a.z });
    this.host.audio.hitmarker('kill');
    this.host.haptics.hit(headshot, true);
    this.host.store.emit({ type: 'hitmarker', kill: true, headshot });
    const points = a.def.points;
    this.pointsValue += points;
    this.pointsEarnedValue += points;
    this.killsValue++;
    if (headshot) this.headshotsValue++;
    const label = a.kind === 'brute' ? 'BRUTE DOWN' : headshot ? 'HEADSHOT' : 'KILL';
    this.host.store.emit({
      type: 'kill-popup',
      text: label + ' +' + points,
      headshot,
      kill: true,
      streak: 1,
    });
    if (this.host.effects.gore) {
      this.host.effects.spawnBloodPool(
        a.x,
        this.host.world.groundHeight(a.x, a.z),
        a.z,
        (headshot ? 2.0 : 1.55) + Math.random() * 0.35,
        true,
      );
    }
    void dir;
    // Dead actors keep animating for a moment; wave completion is checked later.
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearProjectiles();
    for (const a of this.actors) a.rig.dispose();
    this.actors = [];
    this.gooGeo.dispose();
    this.gooMat.dispose();
    this.splatGeo.dispose();
    this.splatMat.dispose();
  }
}
