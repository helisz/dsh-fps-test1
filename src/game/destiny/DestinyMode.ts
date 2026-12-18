import * as THREE from 'three';
import type { AudioManager } from '../audio';
import type { Effects } from '../effects';
import type { HapticsManager } from '../haptics';
import type { GameStore } from '../store';
import type { AimAssistTarget } from '../../systems/AimAssistSystem';
import type {
  Combatant,
  DamageCause,
  DestinyBossHud,
  DestinyRunResult,
  DestinyStage,
  DestinyStateHud,
  Difficulty,
  NavPoint,
  TdmClassId,
  WeaponId,
} from '../types';
import { rayCharacter, type CharacterBox } from '../physics';
import type { World } from '../world/World';
import { TDM_CLASS_ORDER } from '../classes';
import { createZombieRig, type ZombieAnim, type ZombieRig } from '../zombieModels';
import { ZOMBIE_KINDS, type ZombieKindDef } from '../zombieData';
import {
  DESTINY_BOSS_SPAWN,
  DESTINY_GATE,
  DESTINY_LEVEL_SPAWN,
  DESTINY_PORTAL,
  DESTINY_SPAWN_POINTS,
} from '../world/destinyArenaData';
import {
  DESTINY_BIG_BOSS_SCALE,
  DESTINY_BIG_BOSS_DAMAGE,
  DESTINY_CARDS,
  DESTINY_DIFFICULTY,
  DESTINY_ENEMY_BULLET_MAX_ACTIVE,
  DESTINY_ENEMY_BULLET_MAX_RANGE,
  DESTINY_ZOMBIE_ATTACK_INTERVAL_MULT,
  DESTINY_ZOMBIE_SPEED_MULT,
  DESTINY_MINI_BOSS_DAMAGE,
  DESTINY_MINI_BOSS_SCALE,
  DESTINY_WAVES_PER_LEVEL,
  DESTINY_BIG_BOSS_EVERY,
  DESTINY_WEAPON_CHOICES,
  destinyBigBossHealth,
  destinyBasicEnemyComposition,
  destinyCardHud,
  destinyEnemyDamage,
  DESTINY_ENEMY_AGGRESSION,
  destinyMiniBossHealth,
  destinyModifiersFor,
  destinyEnemyBulletSpeed,
  emptyDestinyStacks,
  rollDestinyCards,
  rollDestinyGruntCount,
  type DestinyCardId,
  type DestinyCardStacks,
  type DestinyModifiers,
} from './destinyData';

export interface DestinyHost {
  readonly world: World;
  readonly effects: Effects;
  readonly audio: AudioManager;
  readonly haptics: HapticsManager;
  readonly store: GameStore;
  readonly player: Combatant;
  readonly difficulty: Difficulty;
  /** Spawns a red-side grunt bot at the given point. */
  destinySpawnGrunt(spawn: { x: number; z: number }, classId: TdmClassId, hp: number): void;
  /** Number of currently living red-side bots. */
  destinyAliveBots(): number;
  /** Disposes all remaining red-side bots. */
  destinyClearGruntBots(): void;
  /** Applies boss/zombie melee damage to the player (already difficulty-scaled). */
  destinyDamagePlayer(
    amount: number,
    source: string,
    attacker?: { x: number; z: number; id?: string; cause?: DamageCause },
  ): void;
  /** Segment ray test against the player's body for enemy projectile collision. */
  destinyRaycastPlayer(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
  ): { distance: number; point: THREE.Vector3 } | null;
  /** Pauses input / releases pointer lock for the weapon or upgrade overlay. */
  destinyReleaseControl(): void;
  /** Called when the level becomes cleared (refill player health/shield). */
  destinyOnLevelCleared(): void;
  /** Called when the player steps into the portal: host teleports player and advances level. */
  destinyEnterPortal(): void;
}

interface DestinyBossActor {
  id: number;
  kind: 'mini' | 'big';
  rig: ZombieRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scale: number;
  radius: number;
  bodyHalfWidth: number;
  bodyUpper: number;
  bodyLower: number;
  headRadius: number;
  headCenter: number;
  attackRange: number;
  attackInterval: number;
  attackWindup: number;
  attackDuration: number;
  attackAnim: ZombieAnim;
  alive: boolean;
  deathAt: number;
  removeFlag: boolean;
  attack: { t: number; hitDone: boolean } | null;
  nextAttackAt: number;
  path: NavPoint[] | null;
  pathIndex: number;
  nextPathAt: number;
  growlAt: number;
}

type DestinyQueueEntry =
  | { kind: 'bot'; classId: TdmClassId }
  | { kind: 'zombie' };

interface DestinyZombieActor {
  id: number;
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
  attackRange: number;
  attackInterval: number;
  attackWindup: number;
  attackDuration: number;
  alive: boolean;
  deathAt: number;
  removeFlag: boolean;
  attack: { t: number; hitDone: boolean } | null;
  nextAttackAt: number;
  path: NavPoint[] | null;
  pathIndex: number;
  nextPathAt: number;
  growlAt: number;
}

export interface DestinyZombieRayHit {
  zombieId: number;
  distance: number;
  point: THREE.Vector3;
  headshot: boolean;
}

export interface DestinyBossRayHit {
  bossId: number;
  distance: number;
  point: THREE.Vector3;
  headshot: boolean;
}

/** Red-orange summon beacon, matching TDM's red respawn light. */
const DESTINY_SUMMON_COLOR = '#ff8a5c';

const BOSS_NAMES = {
  mini: 'Mini Abomination',
  big: 'Starfall Colossus',
} as const;

type ProjectileVisualKind = 'smg' | 'lmg' | 'sniper';

interface DestinyEnemyProjectile {
  id: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  traveled: number;
  maxRange: number;
  damage: number;
  originX: number;
  originZ: number;
  ownerId: string;
  ownerName: string;
  whizPlayed: boolean;
  mesh: THREE.Mesh;
}

const PROJECTILE_VISUALS: Record<
  ProjectileVisualKind,
  { length: number; radius: number; color: string; opacity: number }
> = {
  smg: { length: 0.7, radius: 0.038, color: '#ff7a5a', opacity: 0.95 },
  lmg: { length: 1.05, radius: 0.058, color: '#ffad4a', opacity: 0.96 },
  sniper: { length: 1.8, radius: 0.072, color: '#fff0a8', opacity: 1 },
};

function projectileVisualKind(weaponId: WeaponId): ProjectileVisualKind {
  if (weaponId === 'lmg') return 'lmg';
  if (weaponId === 'sniper') return 'sniper';
  return 'smg';
}

export class DestinyMode {
  private stageValue: DestinyStage = 'weaponSelect';
  private levelValue = 1;
  private waveValue = 0;
  private clock = 0;
  private startedAt = performance.now();
  private killsValue = 0;
  private disposed = false;

  private readonly stacks: DestinyCardStacks = emptyDestinyStacks();
  private modifiersValue: DestinyModifiers = destinyModifiersFor(this.stacks);
  private cardsValue: DestinyCardId[] | null = null;
  private readonly weaponChoicesValue: WeaponId[] = [...DESTINY_WEAPON_CHOICES];

  private queue: DestinyQueueEntry[] = [];
  private nextSpawnAt = 0;
  private miniBossPending = false;
  private miniBossSpawnAt = Infinity;
  private bigBossSpawned = false;
  private waveClearAt: number | null = null;
  private nextBossId = 1;
  private bosses: DestinyBossActor[] = [];
  private nextZombieId = 1;
  private zombies: DestinyZombieActor[] = [];
  private readonly aimAssistPool = new Map<number, AimAssistTarget>();
  private readonly aimAssistBuffer: AimAssistTarget[] = [];

  private portalGroup: THREE.Group | null = null;
  private portalMats: THREE.Material[] = [];
  private portalGeos: THREE.BufferGeometry[] = [];
  private portalRing: THREE.Mesh | null = null;
  private portalBeam: THREE.Mesh | null = null;
  private portalOpenedAt = -Infinity;

  private projectiles: DestinyEnemyProjectile[] = [];
  private projectileSeq = 1;
  private readonly projectilePool: Record<ProjectileVisualKind, THREE.Mesh[]> = {
    smg: [],
    lmg: [],
    sniper: [],
  };
  private readonly projectileGeos = new Map<ProjectileVisualKind, THREE.CylinderGeometry>();
  private readonly projectileMats = new Map<ProjectileVisualKind, THREE.MeshBasicMaterial>();
  private readonly projPrev = new THREE.Vector3();
  private readonly projDir = new THREE.Vector3();
  private readonly projUp = new THREE.Vector3(0, 1, 0);
  private readonly projQuat = new THREE.Quaternion();

  constructor(
    private readonly host: DestinyHost,
    private readonly difficulty: Difficulty,
  ) {
    this.buildPortal();
    this.host.world.setDestinyGateLocked(false);
  }

  get stage(): DestinyStage {
    return this.stageValue;
  }

  get level(): number {
    return this.levelValue;
  }

  get wave(): number {
    return this.waveValue;
  }

  get kills(): number {
    return this.killsValue;
  }

  get modifiers(): DestinyModifiers {
    return this.modifiersValue;
  }

  get cardStacks(): DestinyCardStacks {
    return this.stacks;
  }

  get portalActive(): boolean {
    return this.stageValue === 'portal';
  }

  private get aliveBossCount(): number {
    let count = 0;
    for (const boss of this.bosses) if (boss.alive) count++;
    return count;
  }

  private get aliveZombieCount(): number {
    let count = 0;
    for (const zombie of this.zombies) if (zombie.alive) count++;
    return count;
  }

  private get remainingEnemies(): number {
    return (
      this.queue.length +
      (this.miniBossPending ? 1 : 0) +
      this.host.destinyAliveBots() +
      this.aliveBossCount +
      this.aliveZombieCount
    );
  }

  private get aliveEnemies(): number {
    return this.host.destinyAliveBots() + this.aliveBossCount + this.aliveZombieCount;
  }

  get bossHud(): DestinyBossHud | null {
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      return {
        name: BOSS_NAMES[boss.kind],
        health: Math.max(0, boss.hp),
        maxHealth: boss.maxHp,
        kind: boss.kind,
      };
    }
    return null;
  }

  getStateHud(): DestinyStateHud {
    let upgradeCount = 0;
    for (const id of Object.keys(this.stacks) as DestinyCardId[]) upgradeCount += this.stacks[id];
    return {
      stage: this.stageValue,
      level: this.levelValue,
      wave: this.waveValue,
      totalWaves: DESTINY_WAVES_PER_LEVEL,
      remaining: this.remainingEnemies,
      alive: this.aliveEnemies,
      kills: this.killsValue,
      boss: this.bossHud,
      weaponChoices: this.stageValue === 'weaponSelect' ? this.weaponChoicesValue.slice() : null,
      cards:
        this.stageValue === 'levelClear' && this.cardsValue
          ? this.cardsValue.map((id) => destinyCardHud(id, this.stacks))
          : null,
      portalActive: this.stageValue === 'portal',
      upgradeCount,
    };
  }

  getRunResult(headshots: number): DestinyRunResult {
    return {
      level: this.levelValue,
      wave: this.waveValue,
      kills: this.killsValue,
      headshots,
      durationSeconds: (performance.now() - this.startedAt) / 1000,
    };
  }

  // -------------------------------------------------------------------------
  // Flow
  // -------------------------------------------------------------------------

  chooseWeapon(id: WeaponId): boolean {
    if (this.stageValue !== 'weaponSelect') return false;
    if (!this.weaponChoicesValue.includes(id)) return false;
    this.stageValue = 'approach';
    this.waveValue = 1;
    this.clock = 0;
    this.host.store.emit({
      type: 'banner',
      text: 'ENTER THE SANCTUM',
      sub: 'Step through the golden gate',
      tone: 'info',
      duration: 2400,
    });
    return true;
  }

  chooseCard(id: DestinyCardId): boolean {
    if (this.stageValue !== 'levelClear' || !this.cardsValue) return false;
    if (!this.cardsValue.includes(id)) return false;
    const def = DESTINY_CARDS[id];
    if (this.stacks[id] >= def.maxStacks) return false;
    this.stacks[id] += 1;
    this.modifiersValue = destinyModifiersFor(this.stacks);
    this.cardsValue = null;
    this.stageValue = 'portal';
    this.openPortal();
    this.host.world.setDestinyConduitCleared(true);
    this.host.store.emit({
      type: 'banner',
      text: 'PORTAL OPEN',
      sub: 'Step into the light at the center',
      tone: 'info',
      duration: 2400,
    });
    this.host.audio.uiConfirm();
    return true;
  }

  /** Called by the host after the portal teleports the player into the arena. */
  advanceToNextLevel(): void {
    this.clearBosses();
    this.clearProjectiles();
    this.queue = [];
    this.miniBossPending = false;
    this.bigBossSpawned = false;
    this.waveClearAt = null;
    this.cardsValue = null;
    this.closePortal();
    this.levelValue += 1;
    this.waveValue = 0;
    this.stageValue = 'combat';
    this.host.world.setDestinyGateLocked(true);
    this.host.world.setDestinyConduitCleared(false);
    this.host.store.emit({
      type: 'banner',
      text: `LEVEL ${this.levelValue}`,
      sub:
        this.levelValue % DESTINY_BIG_BOSS_EVERY === 0
          ? 'The Colossus stirs at the end of this level'
          : 'Clear three waves',
      tone: 'warn',
      duration: 2400,
    });
    this.beginWave(1);
  }

  notifyEnemyKilled(): void {
    this.killsValue += 1;
  }

  update(dt: number): void {
    if (this.disposed) return;
    this.clock += dt;
    this.animatePortal(dt);

    if (this.stageValue === 'weaponSelect' || this.stageValue === 'levelClear') {
      this.updateBossDeathAnimations(dt);
      return;
    }

    if (this.stageValue === 'approach') {
      const player = this.host.player;
      const gate = DESTINY_GATE;
      if (
        player.alive &&
        player.z <= gate.triggerZ &&
        player.x >= gate.minX - 0.6 &&
        player.x <= gate.maxX + 0.6
      ) {
        this.stageValue = 'combat';
        this.host.world.setDestinyGateLocked(true);
        this.host.world.setDestinyConduitCleared(false);
        this.host.store.emit({
          type: 'banner',
          text: `LEVEL ${this.levelValue}`,
          sub: 'The gate seals behind you',
          tone: 'warn',
          duration: 2200,
        });
        this.beginWave(1);
      }
      return;
    }

    if (this.stageValue === 'portal') {
      const player = this.host.player;
      if (!player.alive || this.remainingEnemies > 0) {
        return;
      }
      const dist = Math.hypot(player.x - DESTINY_PORTAL.x, player.z - DESTINY_PORTAL.z);
      if (dist <= DESTINY_PORTAL.radius && this.clock - this.portalOpenedAt >= 0.4) {
        this.host.destinyEnterPortal();
      }
      return;
    }

    if (this.stageValue === 'combat') {
      this.updateSpawning();
      this.updateBosses(dt);
      this.updateZombies(dt);
      this.updateEnemyProjectiles(dt);
      this.checkWaveProgress();
    }
  }

  private beginWave(wave: number): void {
    const count = rollDestinyGruntCount();
    const { zombies, bots } = destinyBasicEnemyComposition(count);
    const entries: DestinyQueueEntry[] = [];
    for (let i = 0; i < bots; i++) {
      entries.push({
        kind: 'bot',
        classId: TDM_CLASS_ORDER[Math.floor(Math.random() * TDM_CLASS_ORDER.length)],
      });
    }
    for (let i = 0; i < zombies; i++) {
      entries.push({ kind: 'zombie' });
    }
    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    this.queue = entries;
    this.waveValue = wave;
    this.waveClearAt = null;
    this.miniBossPending = wave === DESTINY_WAVES_PER_LEVEL;
    this.miniBossSpawnAt = this.clock + 1.7;
    this.nextSpawnAt = this.clock + (wave === 1 ? 0.9 : 0.45);
    this.host.audio.waveStart();
    this.host.store.emit({
      type: 'banner',
      text: `LEVEL ${this.levelValue} · WAVE ${wave}/${DESTINY_WAVES_PER_LEVEL}`,
      sub: wave === DESTINY_WAVES_PER_LEVEL ? 'Final wave — mini boss incoming' : `${count} hostiles inbound`,
      tone: wave === DESTINY_WAVES_PER_LEVEL ? 'danger' : 'warn',
      duration: 2300,
    });
  }

  private updateSpawning(): void {
    const player = this.host.player;
    let guard = 0;
    while (this.queue.length > 0 && this.clock >= this.nextSpawnAt && guard < 4) {
      guard++;
      const entry = this.queue.shift()!;
      const spawn = this.pickSpawnPoint();
      const spawnGroundY = this.host.world.groundHeight(spawn.x, spawn.z);
      this.host.effects.spawnSummonBeacon(
        spawn.x,
        spawnGroundY,
        spawn.z,
        DESTINY_SUMMON_COLOR,
        0.85,
      );
      const hp = Math.round(
        100 * (1 + 0.2 * (this.levelValue - 1)) * DESTINY_DIFFICULTY[this.difficulty].enemyHpMult,
      );
      if (entry.kind === 'zombie') this.spawnBasicZombie(spawn, hp);
      else this.host.destinySpawnGrunt(spawn, entry.classId, hp);
      this.nextSpawnAt = this.clock + 0.55 + Math.random() * 0.45;
    }
    if (this.miniBossPending && this.clock >= this.miniBossSpawnAt) {
      this.miniBossPending = false;
      this.spawnBoss('mini');
    }
    void player;
  }

  private pickSpawnPoint(): { x: number; z: number } {
    const player = this.host.player;
    const points = DESTINY_SPAWN_POINTS.filter(
      (p) => Math.hypot(p.x - player.x, p.z - player.z) > 5.5,
    );
    const pool = points.length > 0 ? points : DESTINY_SPAWN_POINTS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return { x: chosen.x, z: chosen.z };
  }

  // -------------------------------------------------------------------------
  // Basic melee zombies (walker): 60% of each wave's basic enemies
  // -------------------------------------------------------------------------

  private spawnBasicZombie(spawn: { x: number; z: number }, hp: number): void {
    const def = ZOMBIE_KINDS.walker;
    const rig = createZombieRig('walker');
    const y = this.host.world.groundHeight(spawn.x, spawn.z);
    const yaw = Math.atan2(-(this.host.player.x - spawn.x), -(this.host.player.z - spawn.z));
    rig.root.position.set(spawn.x, y, spawn.z);
    rig.root.rotation.y = yaw;
    this.host.world.scene.add(rig.root);
    this.zombies.push({
      id: this.nextZombieId++,
      def,
      rig,
      x: spawn.x,
      y,
      z: spawn.z,
      yaw,
      hp,
      maxHp: hp,
      speed: def.speed * DESTINY_ZOMBIE_SPEED_MULT,
      damage: destinyEnemyDamage(this.levelValue, this.difficulty, def.damage),
      attackRange: def.attackRange,
      attackInterval: def.attackInterval * DESTINY_ZOMBIE_ATTACK_INTERVAL_MULT,
      attackWindup: def.windup,
      attackDuration: 0.66,
      alive: true,
      deathAt: 0,
      removeFlag: false,
      attack: null,
      nextAttackAt: this.clock + 1.0 + Math.random() * 0.7,
      path: null,
      pathIndex: 0,
      nextPathAt: 0,
      growlAt: this.clock + 1.2 + Math.random() * 1.6,
    });
  }

  private updateZombies(dt: number): void {
    const player = this.host.player;
    for (const zombie of this.zombies) {
      if (!zombie.alive) {
        zombie.rig.updateDeath(dt);
        if (this.clock - zombie.deathAt > 2.4) zombie.removeFlag = true;
        continue;
      }
      if (this.clock >= zombie.growlAt) {
        zombie.growlAt = this.clock + 3.6 + Math.random() * 2.8;
        this.host.audio.zombieGrowl('walker', { x: zombie.x, y: zombie.y + 1.1, z: zombie.z });
      }

      const dx = player.x - zombie.x;
      const dz = player.z - zombie.z;
      const dist = Math.hypot(dx, dz);
      const vertical = Math.abs(player.y - zombie.y);
      zombie.yaw = Math.atan2(-dx, -dz);

      if (zombie.attack) {
        const attack = zombie.attack;
        attack.t += dt;
        const progress = Math.min(1, attack.t / zombie.attackDuration);
        if (!attack.hitDone && attack.t >= zombie.attackWindup) {
          attack.hitDone = true;
          if (player.alive && dist <= zombie.attackRange + 0.18 && vertical < 1.25) {
            this.host.destinyDamagePlayer(zombie.damage, zombie.def.name, {
              x: zombie.x,
              z: zombie.z,
              id: `destiny-zombie-${zombie.id}`,
              cause: 'melee',
            });
          }
          this.host.audio.zombieAttack({ x: zombie.x, y: zombie.y + 1.1, z: zombie.z });
        }
        if (attack.t >= zombie.attackDuration) {
          zombie.attack = null;
          zombie.nextAttackAt = this.clock + zombie.attackInterval;
        }
        this.presentZombie(zombie, dt, 0, 'attack', progress);
        continue;
      }

      if (
        player.alive &&
        dist <= zombie.attackRange + 0.1 &&
        vertical < 1.25 &&
        this.clock >= zombie.nextAttackAt
      ) {
        zombie.attack = { t: 0, hitDone: false };
        this.presentZombie(zombie, dt, 0, 'attack', 0);
        continue;
      }

      const speedRatio = this.moveZombie(zombie, dt);
      this.presentZombie(zombie, dt, speedRatio, 'walk', 0);
      if (!player.alive) break;
    }

    this.separateZombies();
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const zombie = this.zombies[i];
      if (!zombie.removeFlag) continue;
      zombie.rig.dispose();
      zombie.rig.root.parent?.remove(zombie.rig.root);
      this.aimAssistPool.delete(-zombie.id);
      this.zombies.splice(i, 1);
    }
  }

  private separateZombies(): void {
    for (let i = 0; i < this.zombies.length; i++) {
      const a = this.zombies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.zombies.length; j++) {
        const b = this.zombies[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = (a.def.radius + b.def.radius) * 0.92;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.001 || dist >= min) continue;
        const push = (min - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        const ar = this.host.world.collideMove(a.x - nx * push, a.z - nz * push, a.def.radius, a.y);
        const br = this.host.world.collideMove(b.x + nx * push, b.z + nz * push, b.def.radius, b.y);
        a.x = ar.x;
        a.z = ar.z;
        a.y = this.host.world.groundHeight(a.x, a.z, a.y);
        b.x = br.x;
        b.z = br.z;
        b.y = this.host.world.groundHeight(b.x, b.z, b.y);
      }
    }
  }

  private moveZombie(zombie: DestinyZombieActor, dt: number): number {
    const player = this.host.player;
    const directDist = Math.hypot(player.x - zombie.x, player.z - zombie.z);
    if (!zombie.path || this.clock >= zombie.nextPathAt) {
      zombie.path = this.host.world.nav.findPath(zombie.x, zombie.z, player.x, player.z);
      zombie.pathIndex = 0;
      zombie.nextPathAt = this.clock + 0.55 + Math.random() * 0.2;
    }
    let targetX = player.x;
    let targetZ = player.z;
    if (zombie.path && zombie.pathIndex < zombie.path.length) {
      let next = zombie.path[zombie.pathIndex];
      while (next && Math.hypot(next.x - zombie.x, next.z - zombie.z) < 0.35) {
        zombie.pathIndex++;
        next = zombie.path[zombie.pathIndex];
      }
      if (next) {
        targetX = next.x;
        targetZ = next.z;
      }
    }
    const dx = targetX - zombie.x;
    const dz = targetZ - zombie.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01 || directDist < zombie.attackRange * 0.72) return 0;
    const step = Math.min(len, zombie.speed * dt);
    const ux = dx / len;
    const uz = dz / len;
    const res = this.host.world.collideMove(
      zombie.x + ux * step,
      zombie.z + uz * step,
      zombie.def.radius,
      zombie.y,
    );
    const ground = this.host.world.groundHeight(res.x, res.z, zombie.y);
    let moved = 0;
    if (ground - zombie.y <= 0.42) {
      moved = Math.hypot(res.x - zombie.x, res.z - zombie.z);
      zombie.x = res.x;
      zombie.z = res.z;
      zombie.y = ground;
    }
    return moved / Math.max(dt * zombie.speed, 0.001);
  }

  private presentZombie(
    zombie: DestinyZombieActor,
    dt: number,
    speedRatio: number,
    anim: ZombieAnim,
    progress: number,
  ): void {
    zombie.rig.root.position.set(zombie.x, zombie.y, zombie.z);
    zombie.rig.root.rotation.y = zombie.yaw;
    zombie.rig.update(dt, speedRatio, anim, progress);
  }

  private spawnBoss(kind: 'mini' | 'big'): void {
    const isMini = kind === 'mini';
    const sourceKind = isMini ? 'walker' : 'brute';
    const def = ZOMBIE_KINDS[sourceKind];
    const scale = isMini ? DESTINY_MINI_BOSS_SCALE : DESTINY_BIG_BOSS_SCALE;
    const rig = createZombieRig(sourceKind);
    rig.root.scale.setScalar(scale);
    const x = DESTINY_BOSS_SPAWN.x;
    const z = DESTINY_BOSS_SPAWN.z;
    const y = this.host.world.groundHeight(x, z);
    rig.root.position.set(x, y, z);
    this.host.world.scene.add(rig.root);
    this.host.effects.spawnSummonBeacon(x, y, z, DESTINY_SUMMON_COLOR, 1.7, 1.6, 1.2);
    const maxHp = isMini
      ? destinyMiniBossHealth(this.levelValue, this.difficulty)
      : destinyBigBossHealth(this.levelValue, this.difficulty);
    const radius = isMini ? def.radius * scale : 1.25;
    const boss: DestinyBossActor = {
      id: this.nextBossId++,
      kind,
      rig,
      x,
      y,
      z,
      yaw: Math.atan2(-(this.host.player.x - x), -(this.host.player.z - z)),
      hp: maxHp,
      maxHp,
      speed: isMini ? 1.75 : 1.35,
      damage: isMini ? DESTINY_MINI_BOSS_DAMAGE : DESTINY_BIG_BOSS_DAMAGE,
      scale,
      radius,
      bodyHalfWidth: isMini ? def.radius * scale : def.radius * scale * 0.72,
      bodyUpper: def.bodyUpper * scale,
      bodyLower: def.bodyLower * scale,
      headRadius: def.headRadius * scale,
      headCenter: def.headCenter * scale,
      attackRange: isMini ? 2.25 : 3.1,
      attackInterval: isMini ? 1.55 : 2.6,
      attackWindup: isMini ? 0.42 : 0.75,
      attackDuration: isMini ? 0.85 : 1.25,
      attackAnim: isMini ? 'attack' : 'slam',
      alive: true,
      deathAt: 0,
      removeFlag: false,
      attack: null,
      nextAttackAt: this.clock + 1.0 * DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult,
      path: null,
      pathIndex: 0,
      nextPathAt: 0,
      growlAt: this.clock + 1.5,
    };
    this.bosses.push(boss);
    this.host.audio.bossSlam({ x, y: y + 1.5, z });
    this.host.store.emit({
      type: 'banner',
      text: isMini ? 'MINI BOSS' : 'STARFALL COLOSSUS',
      sub: isMini ? 'A giant rises from the array' : 'The level guardian awakens',
      tone: 'danger',
      duration: 2800,
    });
  }

  private updateBosses(dt: number): void {
    const player = this.host.player;
    for (const boss of this.bosses) {
      if (!boss.alive) {
        boss.rig.updateDeath(dt);
        if (this.clock - boss.deathAt > 2.4) boss.removeFlag = true;
        continue;
      }
      if (this.clock >= boss.growlAt) {
        boss.growlAt = this.clock + (boss.kind === 'mini' ? 4.5 : 3.8);
        this.host.audio.zombieGrowl(boss.kind === 'mini' ? 'runner' : 'brute', {
          x: boss.x,
          y: boss.y + 1.5 * boss.scale * 0.5,
          z: boss.z,
        });
      }
      const dx = player.x - boss.x;
      const dz = player.z - boss.z;
      const dist = Math.hypot(dx, dz);
      const vertical = Math.abs(player.y - boss.y);
      boss.yaw = Math.atan2(-dx, -dz);

      if (boss.attack) {
        const attack = boss.attack;
        attack.t += dt;
        const progress = Math.min(1, attack.t / boss.attackDuration);
        if (!attack.hitDone && attack.t >= boss.attackWindup) {
          attack.hitDone = true;
          if (player.alive && dist <= boss.attackRange + 0.45 && vertical < 1.5) {
            const raw = destinyEnemyDamage(this.levelValue, this.difficulty, boss.damage);
            this.host.destinyDamagePlayer(raw, BOSS_NAMES[boss.kind], {
              x: boss.x,
              z: boss.z,
              id: `destiny-boss-${boss.id}`,
              cause: 'melee',
            });
          }
          if (boss.kind === 'big') {
            this.host.audio.bossSlam({ x: boss.x, y: boss.y + 0.5, z: boss.z });
          } else {
            this.host.audio.zombieAttack({ x: boss.x, y: boss.y + 1.4, z: boss.z });
          }
        }
        if (attack.t >= boss.attackDuration) {
          boss.attack = null;
          boss.nextAttackAt = this.clock + boss.attackInterval * DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult;
        }
        this.presentBoss(boss, dt, 0, boss.attackAnim, progress);
        continue;
      }

      if (
        player.alive &&
        dist <= boss.attackRange + 0.1 &&
        vertical < 1.5 &&
        this.clock >= boss.nextAttackAt
      ) {
        boss.attack = { t: 0, hitDone: false };
        this.presentBoss(boss, dt, 0, boss.attackAnim, 0);
        continue;
      }

      const speedRatio = this.moveBoss(boss, dt);
      this.presentBoss(boss, dt, speedRatio, 'walk', 0);
      if (!player.alive) break;
    }

    for (let i = this.bosses.length - 1; i >= 0; i--) {
      const boss = this.bosses[i];
      if (!boss.removeFlag) continue;
      boss.rig.dispose();
      boss.rig.root.parent?.remove(boss.rig.root);
      this.aimAssistPool.delete(boss.id);
      this.bosses.splice(i, 1);
    }
  }

  private updateBossDeathAnimations(dt: number): void {
    for (const boss of this.bosses) {
      if (!boss.alive) boss.rig.updateDeath(dt);
    }
  }

  private moveBoss(boss: DestinyBossActor, dt: number): number {
    const player = this.host.player;
    const directDist = Math.hypot(player.x - boss.x, player.z - boss.z);
    if (!boss.path || this.clock >= boss.nextPathAt) {
      boss.path = this.host.world.nav.findPath(boss.x, boss.z, player.x, player.z);
      boss.pathIndex = 0;
      boss.nextPathAt = this.clock + 0.65;
    }
    let targetX = player.x;
    let targetZ = player.z;
    if (boss.path && boss.pathIndex < boss.path.length) {
      const next = boss.path[boss.pathIndex];
      if (Math.hypot(next.x - boss.x, next.z - boss.z) < 0.7) {
        boss.pathIndex++;
      }
      if (boss.pathIndex < boss.path.length) {
        targetX = boss.path[boss.pathIndex].x;
        targetZ = boss.path[boss.pathIndex].z;
      }
    }
    const dx = targetX - boss.x;
    const dz = targetZ - boss.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01 || directDist < boss.attackRange * 0.72) return 0;
    const step = Math.min(len, boss.speed * dt);
    const ux = dx / len;
    const uz = dz / len;
    const res = this.host.world.collideMove(boss.x + ux * step, boss.z + uz * step, boss.radius, boss.y);
    const ground = this.host.world.groundHeight(res.x, res.z, boss.y);
    let moved = 0;
    if (ground - boss.y <= 0.42) {
      moved = Math.hypot(res.x - boss.x, res.z - boss.z);
      boss.x = res.x;
      boss.z = res.z;
      boss.y = ground;
    }
    return moved / Math.max(dt * boss.speed, 0.001);
  }

  private presentBoss(
    boss: DestinyBossActor,
    dt: number,
    speedRatio: number,
    anim: ZombieAnim,
    progress: number,
  ): void {
    boss.rig.root.position.set(boss.x, boss.y, boss.z);
    boss.rig.root.rotation.y = boss.yaw;
    boss.rig.update(dt, speedRatio, anim, progress);
  }

  private checkWaveProgress(): void {
    const allClear = this.remainingEnemies === 0;
    if (!allClear) {
      this.waveClearAt = null;
      return;
    }
    if (this.waveClearAt === null) {
      this.waveClearAt = this.clock;
      return;
    }
    if (this.clock - this.waveClearAt < 0.95) return;
    this.waveClearAt = null;
    if (this.waveValue >= DESTINY_WAVES_PER_LEVEL) {
      if (
        this.levelValue % DESTINY_BIG_BOSS_EVERY === 0 &&
        !this.bigBossSpawned
      ) {
        this.bigBossSpawned = true;
        this.spawnBoss('big');
        return;
      }
      this.finishLevel();
      return;
    }
    this.beginWave(this.waveValue + 1);
  }

  // -------------------------------------------------------------------------
  // Enemy projectiles (20 m/s base speed, visible ballistic bullets)
  // -------------------------------------------------------------------------

  public spawnEnemyProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    weaponId: WeaponId,
    damage: number,
    maxRange: number,
    originX: number,
    originZ: number,
    ownerId: string,
    ownerName: string,
  ): void {
    if (this.disposed || this.stageValue !== 'combat') return;
    if (this.projectiles.length >= DESTINY_ENEMY_BULLET_MAX_ACTIVE) return;
    const kind = projectileVisualKind(weaponId);
    const mesh = this.acquireProjectileMesh(kind);
    if (!mesh) return;
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const ux = dir.x / len;
    const uy = dir.y / len;
    const uz = dir.z / len;
    const speed = destinyEnemyBulletSpeed(this.difficulty);
    this.projDir.set(ux, uy, uz);
    this.projQuat.setFromUnitVectors(this.projUp, this.projDir);
    mesh.position.copy(origin);
    mesh.quaternion.copy(this.projQuat);
    mesh.visible = true;
    this.projectiles.push({
      id: this.projectileSeq++,
      weaponId,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: ux * speed,
      vy: uy * speed,
      vz: uz * speed,
      speed,
      traveled: 0,
      maxRange: Math.min(DESTINY_ENEMY_BULLET_MAX_RANGE, Math.max(4, maxRange)),
      damage,
      originX,
      originZ,
      ownerId,
      ownerName,
      whizPlayed: false,
      mesh,
    });
  }

  private acquireProjectileMesh(kind: ProjectileVisualKind): THREE.Mesh | null {
    const pooled = this.projectilePool[kind].pop();
    if (pooled) {
      pooled.visible = true;
      return pooled;
    }
    let geo = this.projectileGeos.get(kind);
    if (!geo) {
      const cfg = PROJECTILE_VISUALS[kind];
      geo = new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.length, 6);
      geo.userData.shared = true;
      this.projectileGeos.set(kind, geo);
    }
    let mat = this.projectileMats.get(kind);
    if (!mat) {
      const cfg = PROJECTILE_VISUALS[kind];
      mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: cfg.opacity,
        toneMapped: false,
        depthWrite: false,
      });
      this.projectileMats.set(kind, mat);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.host.world.scene.add(mesh);
    return mesh;
  }

  private removeProjectileAt(index: number): void {
    const p = this.projectiles[index];
    if (!p) return;
    p.mesh.visible = false;
    this.projectilePool[projectileVisualKind(p.weaponId)].push(p.mesh);
    this.projectiles.splice(index, 1);
  }

  public clearProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.removeProjectileAt(i);
    }
  }

  private updateEnemyProjectiles(dt: number): void {
    if (this.projectiles.length === 0) return;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p) continue;
      const step = p.speed * dt;
      if (step <= 0) continue;
      this.projPrev.set(p.x, p.y, p.z);
      this.projDir.set(p.vx, p.vy, p.vz).normalize();
      const worldHit = this.host.world.raycast(this.projPrev, this.projDir, step);
      const playerHit = this.host.destinyRaycastPlayer(this.projPrev, this.projDir, step);
      const worldDist = worldHit ? worldHit.distance : Infinity;
      const playerDist = playerHit ? playerHit.distance : Infinity;
      if (playerDist < worldDist - 0.01) {
        this.removeProjectileAt(i);
        this.host.destinyDamagePlayer(p.damage, p.ownerName, {
          x: p.originX,
          z: p.originZ,
          id: p.ownerId,
          cause: 'projectile',
        });
        if (!this.host.player.alive) break;
        continue;
      }
      if (worldHit) {
        this.host.effects.spawnWorldImpact(
          worldHit.kind,
          worldHit.point,
          worldHit.normal,
          this.host.effects.gore,
        );
        this.host.audio.worldImpact('stone', worldHit.point);
        this.removeProjectileAt(i);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.traveled += step;
      p.mesh.position.set(p.x, p.y, p.z);
      if (!p.whizPlayed) {
        const player = this.host.player;
        const d = Math.hypot(p.x - player.x, p.y - (player.y + 1.2), p.z - player.z);
        if (d < 2.4) {
          p.whizPlayed = true;
          this.host.audio.whiz({ x: p.x, y: p.y, z: p.z });
        }
      }
      if (
        p.traveled >= p.maxRange ||
        p.y < -3 ||
        Math.abs(p.x) > 19 ||
        Math.abs(p.z) > 21
      ) {
        this.removeProjectileAt(i);
      }
    }
  }

  private finishLevel(): void {
    this.queue = [];
    this.clearProjectiles();
    this.host.destinyClearGruntBots();
    this.clearZombies();
    this.clearBosses();
    this.host.world.setDestinyGateLocked(false);
    this.host.world.setDestinyConduitCleared(true);
    this.host.destinyOnLevelCleared();
    const cards = rollDestinyCards(this.stacks);
    if (cards.length === 0) {
      this.stageValue = 'portal';
      this.openPortal();
      this.host.store.emit({
        type: 'banner',
        text: 'PORTAL OPEN',
        sub: 'All upgrades mastered — step into the light',
        tone: 'info',
        duration: 2400,
      });
      this.host.audio.uiConfirm();
      return;
    }
    this.cardsValue = cards;
    this.stageValue = 'levelClear';
    this.host.destinyReleaseControl();
    this.host.audio.waveClear();
    this.host.store.emit({
      type: 'banner',
      text: `LEVEL ${this.levelValue} CLEARED`,
      sub: 'Choose one upgrade',
      tone: 'win',
      duration: 2600,
    });
  }

  // -------------------------------------------------------------------------
  // Boss hit detection
  // -------------------------------------------------------------------------

  private buildBossBox(boss: DestinyBossActor): CharacterBox {
    return {
      id: `destiny-boss-${boss.id}`,
      feetX: boss.x,
      feetY: boss.y,
      feetZ: boss.z,
      headshotHeight: 0,
      bodyHalfWidth: boss.bodyHalfWidth,
      bodyTop: boss.bodyUpper,
      bodyBottom: boss.bodyLower,
      headRadius: boss.headRadius,
      headOffsetY: boss.headCenter,
    };
  }

  /** Ray test against living Destiny bosses without applying damage. */
  raycastBoss(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): DestinyBossRayHit | null {
    return this.raycastBossHits(origin, dir, maxDistance)[0] ?? null;
  }

  /** All living boss hits along a ray, nearest first. */
  raycastBossHits(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): DestinyBossRayHit[] {
    const hits: DestinyBossRayHit[] = [];
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildBossBox(boss), maxDistance);
      if (!hit) continue;
      hits.push({
        bossId: boss.id,
        distance: hit.distance,
        point: hit.point,
        headshot: hit.headshot,
      });
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  applyBossHit(
    hit: DestinyBossRayHit,
    damage: number,
    dir: THREE.Vector3,
    weaponId: WeaponId,
    headMultiplier: number,
  ): { kill: boolean; headshot: boolean } | null {
    const boss = this.bosses.find((b) => b.id === hit.bossId && b.alive);
    if (!boss) return null;
    const headshot = hit.headshot;
    const finalDamage = damage * (headshot ? headMultiplier : 1);
    const lethal = boss.hp - finalDamage <= 0;
    const gore = this.host.effects.gore;
    this.host.effects.spawnBloodBurst(hit.point, dir, lethal, headshot, gore);
    boss.hp = Math.max(0, boss.hp - finalDamage);
    void weaponId;
    if (lethal) {
      boss.alive = false;
      boss.deathAt = this.clock;
      boss.rig.die();
      this.killsValue += 1;
      this.host.audio.zombieDeath({
        x: boss.x,
        y: boss.y + boss.bodyUpper * 0.5,
        z: boss.z,
      });
      return { kill: true, headshot };
    }
    return { kill: false, headshot };
  }

  hasBossOnRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): boolean {
    const hit = this.raycastBoss(origin, dir, maxDistance);
    if (!hit) return false;
    const worldHit = this.host.world.raycast(origin, dir, maxDistance);
    return worldHit === null || hit.distance < worldHit.distance - 0.01;
  }

  // -------------------------------------------------------------------------
  // Basic zombie hit detection
  // -------------------------------------------------------------------------

  private buildZombieBox(zombie: DestinyZombieActor): CharacterBox {
    return {
      id: `destiny-zombie-${zombie.id}`,
      feetX: zombie.x,
      feetY: zombie.y,
      feetZ: zombie.z,
      headshotHeight: 0,
      bodyHalfWidth: zombie.def.radius,
      bodyTop: zombie.def.bodyUpper,
      bodyBottom: zombie.def.bodyLower,
      headRadius: zombie.def.headRadius,
      headOffsetY: zombie.def.headCenter,
    };
  }

  raycastZombie(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
  ): DestinyZombieRayHit | null {
    return this.raycastZombieHits(origin, dir, maxDistance)[0] ?? null;
  }

  /** All living Destiny zombie hits along a ray, nearest first. */
  raycastZombieHits(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
  ): DestinyZombieRayHit[] {
    const hits: DestinyZombieRayHit[] = [];
    for (const zombie of this.zombies) {
      if (!zombie.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildZombieBox(zombie), maxDistance);
      if (!hit) continue;
      hits.push({
        zombieId: zombie.id,
        distance: hit.distance,
        point: hit.point,
        headshot: hit.headshot,
      });
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  applyZombieHit(
    hit: DestinyZombieRayHit,
    damage: number,
    dir: THREE.Vector3,
    weaponId: WeaponId,
    headMultiplier: number,
  ): { kill: boolean; headshot: boolean } | null {
    const zombie = this.zombies.find((z) => z.id === hit.zombieId && z.alive);
    if (!zombie) return null;
    const headshot = hit.headshot;
    const finalDamage = damage * (headshot ? headMultiplier : 1);
    const lethal = zombie.hp - finalDamage <= 0;
    const gore = this.host.effects.gore;
    this.host.effects.spawnBloodBurst(hit.point, dir, lethal, headshot, gore);
    zombie.hp = Math.max(0, zombie.hp - finalDamage);
    void weaponId;
    if (lethal) {
      zombie.alive = false;
      zombie.deathAt = this.clock;
      zombie.rig.die();
      this.killsValue += 1;
      this.host.audio.zombieDeath({
        x: zombie.x,
        y: zombie.y + zombie.def.bodyUpper * 0.5,
        z: zombie.z,
      });
      if (gore) {
        const groundY = this.host.world.groundHeight(zombie.x, zombie.z);
        this.host.effects.spawnBloodPool(zombie.x, groundY, zombie.z, 0.95 + Math.random() * 0.25, true);
      }
      return { kill: true, headshot };
    }
    return { kill: false, headshot };
  }

  getAimAssistTargets(): AimAssistTarget[] {
    const targets = this.aimAssistBuffer;
    targets.length = 0;
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      let target = this.aimAssistPool.get(boss.id);
      if (!target) {
        target = {
          id: `destiny-boss-${boss.id}`,
          position: new THREE.Vector3(boss.x, boss.y, boss.z),
          radius: boss.bodyHalfWidth,
          height: boss.bodyUpper,
          isAlive: true,
        };
        this.aimAssistPool.set(boss.id, target);
      } else {
        target.position.set(boss.x, boss.y, boss.z);
        target.weight = 1;
        target.isAlive = true;
      }
      targets.push(target);
    }
    for (const zombie of this.zombies) {
      if (!zombie.alive) continue;
      const key = -zombie.id;
      const distanceToPlayer = Math.hypot(
        zombie.x - this.host.player.x,
        zombie.z - this.host.player.z,
      );
      const weight = distanceToPlayer <= 3.5 ? 0.75 : distanceToPlayer <= 6 ? 0.95 : 1.45;
      let target = this.aimAssistPool.get(key);
      if (!target) {
        target = {
          id: `destiny-zombie-${zombie.id}`,
          position: new THREE.Vector3(zombie.x, zombie.y, zombie.z),
          radius: zombie.def.radius,
          height: zombie.def.bodyHeight,
          weight,
          isAlive: true,
        };
        this.aimAssistPool.set(key, target);
      } else {
        target.position.set(zombie.x, zombie.y, zombie.z);
        target.weight = weight;
        target.isAlive = true;
      }
      targets.push(target);
    }
    return targets;
  }

  // -------------------------------------------------------------------------
  // Portal visual
  // -------------------------------------------------------------------------

  private buildPortal(): void {
    const group = new THREE.Group();
    group.position.set(DESTINY_PORTAL.x, 0.12, DESTINY_PORTAL.z);
    group.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#7dfbe1',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#66f6d0',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const ringGeo = new THREE.TorusGeometry(1.12, 0.09, 8, 40);
    const innerGeo = new THREE.TorusGeometry(0.74, 0.05, 8, 32);
    const beamGeo = new THREE.CylinderGeometry(0.85, 1.05, 3.4, 24, 1, true);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(innerGeo, ringMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.y = 0.04;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 1.7;
    group.add(ring, inner, beam);
    this.host.world.scene.add(group);
    this.portalGroup = group;
    this.portalRing = ring;
    this.portalBeam = beam;
    this.portalMats = [ringMat, beamMat];
    this.portalGeos = [ringGeo, innerGeo, beamGeo];
  }

  private openPortal(): void {
    if (!this.portalGroup) return;
    this.portalOpenedAt = this.clock;
    this.portalGroup.visible = true;
  }

  private closePortal(): void {
    if (!this.portalGroup) return;
    this.portalGroup.visible = false;
  }

  private animatePortal(dt: number): void {
    if (!this.portalGroup || !this.portalGroup.visible) return;
    this.portalGroup.rotation.y += dt * 0.9;
    const pulse = 1 + Math.sin(this.clock * 4.2) * 0.06;
    if (this.portalRing) this.portalRing.scale.setScalar(pulse);
    if (this.portalBeam) {
      (this.portalBeam.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(this.clock * 3.1) * 0.06;
    }
  }

  private clearBosses(): void {
    for (const boss of this.bosses) {
      boss.rig.dispose();
      boss.rig.root.parent?.remove(boss.rig.root);
    }
    this.bosses = [];
    this.aimAssistPool.clear();
    this.aimAssistBuffer.length = 0;
  }

  private clearZombies(): void {
    for (const zombie of this.zombies) {
      zombie.rig.dispose();
      zombie.rig.root.parent?.remove(zombie.rig.root);
      this.aimAssistPool.delete(-zombie.id);
    }
    this.zombies = [];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearZombies();
    this.clearBosses();
    this.clearProjectiles();
    for (const kind of Object.keys(this.projectilePool) as ProjectileVisualKind[]) {
      for (const mesh of this.projectilePool[kind]) {
        mesh.parent?.remove(mesh);
      }
      this.projectilePool[kind].length = 0;
    }
    for (const geo of this.projectileGeos.values()) geo.dispose();
    for (const mat of this.projectileMats.values()) mat.dispose();
    this.projectileGeos.clear();
    this.projectileMats.clear();
    if (this.portalGroup) {
      this.portalGroup.parent?.remove(this.portalGroup);
    }
    for (const geo of this.portalGeos) geo.dispose();
    for (const mat of this.portalMats) mat.dispose();
    this.portalGroup = null;
    this.portalRing = null;
    this.portalBeam = null;
    this.portalGeos = [];
    this.portalMats = [];
    this.host.destinyClearGruntBots();
    this.host.world.setDestinyGateLocked(false);
    this.host.world.setDestinyConduitCleared(false);
  }

  /** Static reference so hosts can resolve the level spawn point without duplicating data imports. */
  static readonly nextLevelSpawn = DESTINY_LEVEL_SPAWN;
}
