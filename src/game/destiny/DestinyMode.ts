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
import { ZOMBIE_KINDS } from '../zombieData';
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
  DESTINY_MINI_BOSS_DAMAGE,
  DESTINY_MINI_BOSS_SCALE,
  DESTINY_WAVES_PER_LEVEL,
  DESTINY_BIG_BOSS_EVERY,
  DESTINY_WEAPON_CHOICES,
  destinyBigBossHealth,
  destinyCardHud,
  destinyEnemyDamage,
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

export interface DestinyBossRayHit {
  bossId: number;
  distance: number;
  point: THREE.Vector3;
  headshot: boolean;
}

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

  private queue: TdmClassId[] = [];
  private nextSpawnAt = 0;
  private miniBossPending = false;
  private miniBossSpawnAt = Infinity;
  private bigBossSpawned = false;
  private waveClearAt: number | null = null;
  private nextBossId = 1;
  private bosses: DestinyBossActor[] = [];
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

  private get remainingEnemies(): number {
    return (
      this.queue.length +
      (this.miniBossPending ? 1 : 0) +
      this.host.destinyAliveBots() +
      this.aliveBossCount
    );
  }

  private get aliveEnemies(): number {
    return this.host.destinyAliveBots() + this.aliveBossCount;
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
      if (
        !player.alive ||
        this.queue.length > 0 ||
        this.host.destinyAliveBots() > 0 ||
        this.aliveBossCount > 0
      ) {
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
      this.updateEnemyProjectiles(dt);
      this.checkWaveProgress();
    }
  }

  private beginWave(wave: number): void {
    const count = rollDestinyGruntCount();
    this.queue = [];
    for (let i = 0; i < count; i++) {
      this.queue.push(TDM_CLASS_ORDER[Math.floor(Math.random() * TDM_CLASS_ORDER.length)]);
    }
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
      const classId = this.queue.shift()!;
      const spawn = this.pickSpawnPoint();
      const hp = Math.round(
        100 * (1 + 0.2 * (this.levelValue - 1)) * DESTINY_DIFFICULTY[this.difficulty].enemyHpMult,
      );
      this.host.destinySpawnGrunt(spawn, classId, hp);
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
      nextAttackAt: this.clock + 1.0,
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
          boss.nextAttackAt = this.clock + boss.attackInterval;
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
    const allClear =
      this.queue.length === 0 &&
      !this.miniBossPending &&
      this.host.destinyAliveBots() === 0 &&
      this.aliveBossCount === 0;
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
    let best: DestinyBossRayHit | null = null;
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildBossBox(boss), maxDistance);
      if (!hit) continue;
      if (!best || hit.distance < best.distance) {
        best = {
          bossId: boss.id,
          distance: hit.distance,
          point: hit.point,
          headshot: hit.headshot,
        };
      }
    }
    return best;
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

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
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
