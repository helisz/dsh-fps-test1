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
  WeaponId,
} from '../types';
import { rayCharacter, raySphere, type CharacterBox } from '../physics';
import type { World } from '../world/World';
import {
  DESTINY_BOSS_SPAWN,
  DESTINY_GATE,
  DESTINY_LEVEL_SPAWN,
  DESTINY_PORTAL,
  DESTINY_SPAWN_POINTS,
} from '../world/destinyArenaData';
import {
  DESTINY_CARDS,
  DESTINY_ENEMY_BULLET_MAX_ACTIVE,
  DESTINY_ENEMY_BULLET_MAX_RANGE,
  DESTINY_WAVES_PER_LEVEL,
  DESTINY_BIG_BOSS_EVERY,
  DESTINY_LOADOUT_POOL,
  DESTINY_LOADOUT_SIZE,
  destinyCardHud,
  DESTINY_ENEMY_AGGRESSION,
  destinyModifiersFor,
  destinyEnemyBulletSpeed,
  emptyDestinyStacks,
  rollDestinyCards,
  type DestinyCardId,
  type DestinyCardStacks,
  type DestinyModifiers,
} from './destinyData';
import {
  CAPTAIN_BASE,
  CAPTAIN_SCALE,
  DESTINY_ENRAGE_RATIO,
  DESTINY_SUMMON_PHASES,
  FALLEN_MINIONS,
  SEPIKS_ANCHORS,
  SEPIKS_BASE,
  SEPIKS_SCALE,
  captainHealth,
  captainShield,
  fallenEnemyDamage,
  fallenMinionHealth,
  rollDestinyFallenWave,
  rollDestinySummonWave,
  sepiksHealth,
  wantsSummonCaptain,
  type FallenMinionDef,
  type FallenMinionKind,
} from './fallenData';
import { createFallenRig, type FallenAnim, type FallenRig } from './fallenModels';

export interface DestinyHost {
  readonly world: World;
  readonly effects: Effects;
  readonly audio: AudioManager;
  readonly haptics: HapticsManager;
  readonly store: GameStore;
  readonly player: Combatant;
  readonly difficulty: Difficulty;
  /** Applies boss/zombie melee damage to the player (already difficulty-scaled). */
  destinyDamagePlayer(
    amount: number,
    source: string,
    attacker?: { x: number; z: number; id?: string; cause?: DamageCause },
  ): void;
  /** Pushes the player away from a heavy melee hit. */
  destinyKnockbackPlayer(strength: number, fromX: number, fromZ: number): void;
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
  kind: 'captain' | 'sepiks';
  rig: FallenRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  damage: number;
  scale: number;
  radius: number;
  bodyHalfWidth: number;
  bodyUpper: number;
  bodyLower: number;
  headRadius: number;
  headCenter: number;
  alive: boolean;
  deathAt: number;
  removeFlag: boolean;
  action: 'idle' | 'melee' | 'shrapnel' | 'blink' | 'orb' | 'beam' | 'teleport' | 'summon';
  actionT: number;
  actionDuration: number;
  actionHitDone: boolean;
  nextAttackAt: number;
  nextBlinkAt: number;
  nextTeleportAt: number;
  anchorIndex: number;
  pendingAnchorIndex: number;
  shieldStaggerUntil: number;
  lastDamagedAt: number;
  summonsDone: boolean[];
  enraged: boolean;
  blinkTarget: { x: number; z: number } | null;
  beamDir: THREE.Vector3 | null;
  path: NavPoint[] | null;
  pathIndex: number;
  nextPathAt: number;
  growlAt: number;
}

interface DestinyQueueEntry {
  kind: FallenMinionKind;
  summoned: boolean;
}

interface DestinyMinionActor {
  id: number;
  kind: FallenMinionKind;
  def: FallenMinionDef;
  rig: FallenRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  alive: boolean;
  deathAt: number;
  removeFlag: boolean;
  state: 'move' | 'aim' | 'burst' | 'cooldown' | 'melee' | 'throw' | 'stagger';
  stateT: number;
  stateDuration: number;
  stateHitDone: boolean;
  nextAttackAt: number;
  nextBurstAt: number;
  burstLeft: number;
  nextShotAt: number;
  orbitAngle: number;
  orbitDir: number;
  orbitRadius: number;
  staggerUntil: number;
  hasLos: boolean;
  nextLosAt: number;
  nextGrenadeAt: number;
  path: NavPoint[] | null;
  pathIndex: number;
  nextPathAt: number;
  growlAt: number;
}

export interface DestinyMinionRayHit {
  minionId: number;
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
  captain: 'Captain',
  sepiks: 'Sepiks Prime',
} as const;

type ProjectileVisualKind =
  | 'smg'
  | 'lmg'
  | 'sniper'
  | 'arc'
  | 'shank'
  | 'shrapnel'
  | 'voidOrb'
  | 'beam'
  | 'arcOrb';

interface DestinyEnemyProjectile {
  id: number;
  visual: ProjectileVisualKind;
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
  splashRadius: number;
  mesh: THREE.Mesh;
}

const PROJECTILE_VISUALS: Record<
  ProjectileVisualKind,
  { length: number; radius: number; color: string; opacity: number; orb?: boolean }
> = {
  smg: { length: 0.7, radius: 0.038, color: '#ff7a5a', opacity: 0.95 },
  lmg: { length: 1.05, radius: 0.058, color: '#ffad4a', opacity: 0.96 },
  sniper: { length: 1.8, radius: 0.072, color: '#fff0a8', opacity: 1 },
  arc: { length: 1.35, radius: 0.055, color: '#9af8ff', opacity: 1 },
  shank: { length: 0.52, radius: 0.034, color: '#6fefff', opacity: 0.96 },
  shrapnel: { length: 0.24, radius: 0.04, color: '#ffb24a', opacity: 0.96 },
  voidOrb: { length: 0.55, radius: 0.26, color: '#c480ff', opacity: 0.95, orb: true },
  beam: { length: 2.6, radius: 0.16, color: '#d9a6ff', opacity: 0.98 },
  arcOrb: { length: 0.36, radius: 0.16, color: '#7df6ff', opacity: 0.96, orb: true },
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
  private lastDt = 1 / 60;
  private startedAt = performance.now();
  private killsValue = 0;
  private disposed = false;

  private readonly stacks: DestinyCardStacks = emptyDestinyStacks();
  private modifiersValue: DestinyModifiers = destinyModifiersFor(this.stacks);
  private cardsValue: DestinyCardId[] | null = null;
  private loadoutValue: WeaponId[] = [];

  private queue: DestinyQueueEntry[] = [];
  private nextSpawnAt = 0;
  private miniBossPending = false;
  private miniBossSpawnAt = Infinity;
  private bigBossSpawned = false;
  private waveClearAt: number | null = null;
  private nextBossId = 1;
  private bosses: DestinyBossActor[] = [];
  private nextMinionId = 1;
  private minions: DestinyMinionActor[] = [];
  private readonly aimAssistPool = new Map<number, AimAssistTarget>();
  private readonly aimAssistBuffer: AimAssistTarget[] = [];

  private portalGroup: THREE.Group | null = null;
  private portalMats: THREE.Material[] = [];
  private portalGeos: THREE.BufferGeometry[] = [];
  private portalRing: THREE.Mesh | null = null;
  private portalBeam: THREE.Mesh | null = null;
  private portalOpenedAt = -Infinity;

  private projectiles: DestinyEnemyProjectile[] = [];
  private arcGrenades: Array<{
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    explodeAt: number;
    landed: boolean;
  }> = [];
  private projectileSeq = 1;
  private readonly projectilePool: Record<ProjectileVisualKind, THREE.Mesh[]> = {
    smg: [],
    lmg: [],
    sniper: [],
    arc: [],
    shank: [],
    shrapnel: [],
    voidOrb: [],
    beam: [],
    arcOrb: [],
  };
  private readonly projectileGeos = new Map<ProjectileVisualKind, THREE.BufferGeometry>();
  private readonly projectileMats = new Map<ProjectileVisualKind, THREE.MeshBasicMaterial>();
  private readonly projPrev = new THREE.Vector3();
  private readonly projDir = new THREE.Vector3();
  private readonly projUp = new THREE.Vector3(0, 1, 0);
  private readonly projQuat = new THREE.Quaternion();

  constructor(
    private readonly host: DestinyHost,
    private readonly difficulty: Difficulty,
    savedLoadout: readonly WeaponId[] = [],
  ) {
    if (this.isValidLoadout(savedLoadout)) this.loadoutValue = [...savedLoadout];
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

  get loadout(): WeaponId[] {
    return this.loadoutValue.slice();
  }

  get portalActive(): boolean {
    return this.stageValue === 'portal';
  }

  private get aliveBossCount(): number {
    let count = 0;
    for (const boss of this.bosses) if (boss.alive) count++;
    return count;
  }

  private get aliveMinionCount(): number {
    let count = 0;
    for (const minion of this.minions) if (minion.alive) count++;
    return count;
  }

  private get remainingEnemies(): number {
    return (
      this.queue.length +
      (this.miniBossPending ? 1 : 0) +
      this.aliveBossCount +
      this.aliveMinionCount
    );
  }

  private get aliveEnemies(): number {
    return this.aliveBossCount + this.aliveMinionCount;
  }

  get bossHud(): DestinyBossHud | null {
    let chosen: DestinyBossActor | null = null;
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      if (!chosen || (boss.kind === 'sepiks' && chosen.kind !== 'sepiks')) chosen = boss;
    }
    if (!chosen) return null;
    return {
      name: BOSS_NAMES[chosen.kind],
      health: Math.max(0, chosen.hp),
      maxHealth: chosen.maxHp,
      kind: chosen.kind === 'captain' ? 'mini' : 'big',
      shield: chosen.maxShield > 0 ? Math.max(0, chosen.shield) : undefined,
      maxShield: chosen.maxShield > 0 ? chosen.maxShield : undefined,
      enraged: chosen.kind === 'sepiks' ? chosen.enraged : undefined,
    };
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
      weaponChoices: this.stageValue === 'weaponSelect' ? [...DESTINY_LOADOUT_POOL] : null,
      loadout: this.loadoutValue.slice(),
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

  private isValidLoadout(ids: readonly WeaponId[]): boolean {
    if (ids.length !== DESTINY_LOADOUT_SIZE) return false;
    if (ids[0] === ids[1]) return false;
    return ids.every((id) => DESTINY_LOADOUT_POOL.includes(id));
  }

  chooseLoadout(ids: readonly WeaponId[]): boolean {
    if (this.stageValue !== 'weaponSelect') return false;
    if (!this.isValidLoadout(ids)) return false;
    this.loadoutValue = [...ids];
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

  setLoadout(ids: readonly WeaponId[]): boolean {
    if (!this.isValidLoadout(ids)) return false;
    if (this.stageValue === 'weaponSelect' || this.stageValue === 'levelClear') return false;
    this.loadoutValue = [...ids];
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
      for (const boss of this.bosses) {
        if (!boss.alive) boss.rig.updateDeath(dt);
      }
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
      this.updateMinions(dt);
      this.updateEnemyProjectiles(dt);
      this.updateArcGrenades(dt);
      this.checkWaveProgress();
    }
  }

  private beginWave(wave: number): void {
    const entries: DestinyQueueEntry[] = rollDestinyFallenWave(wave).map((kind) => ({
      kind,
      summoned: false,
    }));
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
      sub:
        wave === DESTINY_WAVES_PER_LEVEL
          ? 'Final wave — Captain inbound'
          : `${entries.length} Fallen hostiles inbound`,
      tone: wave === DESTINY_WAVES_PER_LEVEL ? 'danger' : 'warn',
      duration: 2300,
    });
  }

  private updateSpawning(): void {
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
        entry.summoned ? '#b25cff' : DESTINY_SUMMON_COLOR,
        entry.summoned ? 0.7 : 0.85,
      );
      const hp = fallenMinionHealth(entry.kind, this.levelValue, this.difficulty);
      this.spawnMinion(entry.kind, spawn, hp);
      this.nextSpawnAt = this.clock + 0.55 + Math.random() * 0.45;
    }
    if (this.miniBossPending && this.clock >= this.miniBossSpawnAt) {
      this.miniBossPending = false;
      this.spawnBoss('captain');
    }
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
  // Fallen minions: Dreg melee / Vandal ranged / Shank flying drone
  // -------------------------------------------------------------------------

  private spawnMinion(kind: FallenMinionKind, spawn: { x: number; z: number }, hp: number): void {
    const def = FALLEN_MINIONS[kind];
    const rig = createFallenRig(kind);
    const groundY = this.host.world.groundHeight(spawn.x, spawn.z);
    const y = kind === 'shank' ? groundY + def.hoverHeight : groundY;
    const yaw = Math.atan2(-(this.host.player.x - spawn.x), -(this.host.player.z - spawn.z));
    rig.root.position.set(spawn.x, y, spawn.z);
    rig.root.rotation.y = yaw;
    this.host.world.scene.add(rig.root);
    this.minions.push({
      id: this.nextMinionId++,
      kind,
      def,
      rig,
      x: spawn.x,
      y,
      z: spawn.z,
      yaw,
      hp,
      maxHp: hp,
      speed: def.speed,
      damage: def.damage,
      alive: true,
      deathAt: 0,
      removeFlag: false,
      state: 'move',
      stateT: 0,
      stateDuration: 0,
      stateHitDone: false,
      nextAttackAt: this.clock + (kind === 'dreg' ? 0.8 : 1.15) + Math.random() * 0.6,
      nextBurstAt: 0,
      burstLeft: 0,
      nextShotAt: 0,
      orbitAngle: Math.random() * Math.PI * 2,
      orbitDir: Math.random() < 0.5 ? -1 : 1,
      orbitRadius: kind === 'shank' ? 8.5 + Math.random() * 3 : 9 + Math.random() * 3,
      staggerUntil: 0,
      hasLos: false,
      nextLosAt: 0,
      nextGrenadeAt: this.clock + 2.6 + Math.random() * 1.8,
      path: null,
      pathIndex: 0,
      nextPathAt: 0,
      growlAt: this.clock + 1.2 + Math.random() * 2.0,
    });
  }

  private updateMinions(dt: number): void {
    this.lastDt = dt;
    for (const minion of this.minions) {
      if (!minion.alive) {
        minion.rig.updateDeath(dt);
        if (this.clock - minion.deathAt > 2.4) minion.removeFlag = true;
        continue;
      }
      if (this.clock >= minion.growlAt) {
        minion.growlAt = this.clock + 4.5 + Math.random() * 3.5;
        this.host.audio.fallenGrowl(minion.kind, {
          x: minion.x,
          y: minion.y + (minion.kind === 'shank' ? 0 : 1.1),
          z: minion.z,
        });
      }
      if (minion.kind === 'dreg') this.updateDreg(minion, dt);
      else if (minion.kind === 'vandal') this.updateVandal(minion, dt);
      else this.updateShank(minion, dt);
      if (minion.removeFlag) continue;
    }
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const minion = this.minions[i];
      if (!minion.removeFlag) continue;
      minion.rig.dispose();
      this.aimAssistPool.delete(-minion.id);
      this.minions.splice(i, 1);
    }
  }

  private updateDreg(minion: DestinyMinionActor, dt: number): void {
    const player = this.host.player;
    const dx = player.x - minion.x;
    const dz = player.z - minion.z;
    const dist = Math.hypot(dx, dz);
    const vertical = Math.abs(player.y - minion.y);
    minion.yaw = Math.atan2(-dx, -dz);
    if (minion.state === 'stagger') {
      minion.stateT += dt;
      this.presentMinion(minion, 'stagger', 0, Math.min(1, minion.stateT / 0.35));
      if (minion.stateT >= minion.stateDuration) minion.state = 'move';
      return;
    }
    if (minion.state === 'throw') {
      minion.stateT += dt;
      const progress = Math.min(1, minion.stateT / minion.stateDuration);
      if (!minion.stateHitDone && minion.stateT >= 0.3) {
        minion.stateHitDone = true;
        this.throwDregGrenade(minion);
        this.host.audio.fallenAttack('dreg', { x: minion.x, y: minion.y + 1.1, z: minion.z });
      }
      this.presentMinion(minion, 'attack', 0, progress);
      if (minion.stateT >= minion.stateDuration) {
        minion.state = 'move';
        minion.nextAttackAt = this.clock + 0.6;
      }
      return;
    }
    if (minion.state === 'melee') {
      minion.stateT += dt;
      const progress = Math.min(1, minion.stateT / minion.stateDuration);
      if (!minion.stateHitDone && minion.stateT >= minion.def.attackWindup) {
        minion.stateHitDone = true;
        if (player.alive && dist <= minion.def.attackRange + 0.4 && vertical < 1.3) {
          this.host.destinyDamagePlayer(
            fallenEnemyDamage(this.levelValue, this.difficulty, minion.def.damage),
            minion.def.name,
            { x: minion.x, z: minion.z, id: `destiny-minion-${minion.id}`, cause: 'melee' },
          );
        }
        this.host.audio.fallenAttack('dreg', { x: minion.x, y: minion.y + 1.1, z: minion.z });
      }
      this.presentMinion(minion, 'attack', 0, progress);
      if (minion.stateT >= minion.stateDuration) {
        minion.state = 'move';
        minion.nextAttackAt = this.clock + minion.def.attackInterval;
      }
      return;
    }
    const heightGap = player.y - minion.y;
    const unreachable = heightGap > 1.5;
    if (
      unreachable &&
      dist > 3.5 &&
      dist < 15 &&
      this.clock >= minion.nextGrenadeAt
    ) {
      minion.state = 'throw';
      minion.stateT = 0;
      minion.stateDuration = 0.62;
      minion.stateHitDone = false;
      minion.nextGrenadeAt = this.clock + 4.2 + Math.random() * 1.8;
      this.presentMinion(minion, 'attack', 0, 0);
      return;
    }
    const speedRatio = this.moveGroundMinion(minion, dt, player.x, player.z);
    if (dist <= minion.def.attackRange && vertical < 1.35 && this.clock >= minion.nextAttackAt) {
      minion.state = 'melee';
      minion.stateT = 0;
      minion.stateDuration = minion.def.attackDuration;
      minion.stateHitDone = false;
      this.presentMinion(minion, 'attack', 0, 0);
      return;
    }
    this.presentMinion(minion, speedRatio > 0.06 ? 'walk' : 'idle', speedRatio);
  }

  private updateVandal(minion: DestinyMinionActor, dt: number): void {
    const player = this.host.player;
    const dx = player.x - minion.x;
    const dz = player.z - minion.z;
    const dist = Math.hypot(dx, dz);
    const vertical = Math.abs(player.y - minion.y);
    minion.yaw = Math.atan2(-dx, -dz);
    if (this.clock >= minion.nextLosAt) {
      minion.hasLos = this.hasLineOfSightToPlayer(minion.x, minion.y + 1.55, minion.z);
      minion.nextLosAt = this.clock + 0.22;
    }
    const inRange = dist <= minion.def.attackRange && dist >= 4.2 && vertical < 2.4;
    if (minion.state === 'melee') {
      minion.stateT += dt;
      const progress = Math.min(1, minion.stateT / minion.stateDuration);
      if (!minion.stateHitDone && minion.stateT >= 0.2) {
        minion.stateHitDone = true;
        if (player.alive && dist <= 2.4 && vertical < 1.3) {
          this.host.destinyDamagePlayer(
            fallenEnemyDamage(this.levelValue, this.difficulty, minion.def.damage * 0.85),
            minion.def.name,
            { x: minion.x, z: minion.z, id: `destiny-minion-${minion.id}`, cause: 'melee' },
          );
          this.host.destinyKnockbackPlayer(4.5, minion.x, minion.z);
        }
        this.host.audio.fallenAttack('vandal', { x: minion.x, y: minion.y + 1.2, z: minion.z });
      }
      this.presentMinion(minion, 'attack', 0, progress);
      if (minion.stateT >= minion.stateDuration) {
        minion.state = 'cooldown';
        minion.stateT = 0;
        minion.stateDuration = 0.8;
        minion.nextAttackAt = this.clock + 1.9;
      }
      return;
    }
    if (minion.state === 'aim') {
      minion.stateT += dt;
      const progress = Math.min(1, minion.stateT / minion.stateDuration);
      if (Math.floor(minion.stateT / 0.14) !== Math.floor((minion.stateT - dt) / 0.14)) {
        const muzzle = this.actorPoint(minion.x, minion.y, minion.z, minion.yaw, 0.86, 1.28, 0.16);
        const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
        this.host.effects.spawnTracer(muzzle, target, '#9af8ff', 0.006, 0.12);
      }
      this.presentMinion(minion, 'aim', 0, progress);
      if (minion.stateT >= minion.stateDuration) {
        minion.state = 'burst';
        minion.stateT = 0;
        minion.stateDuration = 0.55;
        minion.burstLeft = 1 + Math.floor(Math.random() * 3);
        minion.nextShotAt = this.clock;
      }
      return;
    }
    if (minion.state === 'burst') {
      minion.stateT += dt;
      if (minion.burstLeft > 0 && this.clock >= minion.nextShotAt) {
        minion.burstLeft--;
        minion.nextShotAt = this.clock + 0.14;
        this.fireVandalBolt(minion);
      }
      this.presentMinion(minion, 'fire', 0, Math.min(1, minion.stateT / minion.stateDuration));
      if (minion.burstLeft <= 0 && this.clock >= minion.nextShotAt) {
        minion.state = 'cooldown';
        minion.stateT = 0;
        minion.stateDuration = 1.2 + Math.random() * 0.7;
        minion.nextAttackAt =
          this.clock + minion.def.attackInterval * DESTINY_ENEMY_AGGRESSION.burstPauseMult;
      }
      return;
    }
    if (minion.state === 'cooldown') {
      minion.stateT += dt;
      if (minion.stateT >= minion.stateDuration) minion.state = 'move';
      const sr = this.moveVandal(minion, dt, dist);
      this.presentMinion(minion, sr > 0.06 ? 'walk' : 'idle', sr);
      return;
    }
    if (dist <= 2.1 && vertical < 1.3 && this.clock >= minion.nextAttackAt) {
      minion.state = 'melee';
      minion.stateT = 0;
      minion.stateDuration = 0.5;
      minion.stateHitDone = false;
      this.presentMinion(minion, 'attack', 0, 0);
      return;
    }
    if (minion.hasLos && inRange && this.clock >= minion.nextAttackAt) {
      minion.state = 'aim';
      minion.stateT = 0;
      minion.stateDuration = minion.def.attackWindup * DESTINY_ENEMY_AGGRESSION.reactionMult;
      this.host.audio.fallenAim('vandal', { x: minion.x, y: minion.y + 1.4, z: minion.z });
      const muzzle = this.actorPoint(minion.x, minion.y, minion.z, minion.yaw, 0.86, 1.28, 0.16);
      const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
      this.host.effects.spawnTracer(muzzle, target, '#9af8ff', 0.006, 0.16);
      this.presentMinion(minion, 'aim', 0, 0);
      return;
    }
    const sr = this.moveVandal(minion, dt, dist);
    this.presentMinion(minion, sr > 0.06 ? 'walk' : 'idle', sr);
  }

  private moveVandal(minion: DestinyMinionActor, dt: number, dist: number): number {
    const player = this.host.player;
    minion.orbitAngle += minion.orbitDir * dt * (dist < 5.5 ? 0.75 : 0.35);
    let targetX: number;
    let targetZ: number;
    if (dist < 5.5) {
      const ax = minion.x - player.x;
      const az = minion.z - player.z;
      const al = Math.hypot(ax, az) || 1;
      targetX = minion.x + (ax / al) * 5;
      targetZ = minion.z + (az / al) * 5;
    } else {
      const radius = minion.hasLos ? minion.orbitRadius : 7.5;
      targetX = player.x + Math.cos(minion.orbitAngle) * radius;
      targetZ = player.z + Math.sin(minion.orbitAngle) * radius;
    }
    targetX = Math.max(-13.2, Math.min(13.2, targetX));
    targetZ = Math.max(-13.2, Math.min(13.2, targetZ));
    return this.moveGroundMinion(minion, dt, targetX, targetZ);
  }

  private updateShank(minion: DestinyMinionActor, dt: number): void {
    const player = this.host.player;
    const dx = player.x - minion.x;
    const dz = player.z - minion.z;
    minion.yaw = Math.atan2(-dx, -dz);
    const moveFactor = minion.state === 'burst' ? 0.45 : minion.state === 'aim' ? 0.3 : 1;
    minion.orbitAngle += minion.orbitDir * dt * 0.62 * moveFactor;
    const targetX = Math.max(-13.5, Math.min(13.5, player.x + Math.cos(minion.orbitAngle) * minion.orbitRadius));
    const targetZ = Math.max(-13.5, Math.min(13.5, player.z + Math.sin(minion.orbitAngle) * minion.orbitRadius));
    const toX = targetX - minion.x;
    const toZ = targetZ - minion.z;
    const toLen = Math.hypot(toX, toZ);
    if (toLen > 0.05) {
      const step = Math.min(toLen, minion.speed * moveFactor * dt);
      minion.x += (toX / toLen) * step;
      minion.z += (toZ / toLen) * step;
    }
    const groundY = this.host.world.groundHeight(minion.x, minion.z);
    const targetY = groundY + minion.def.hoverHeight + Math.sin(this.clock * 2.2 + minion.id) * 0.22;
    minion.y += (targetY - minion.y) * Math.min(1, dt * 2.3);
    if (minion.state === 'aim') {
      minion.stateT += dt;
      this.presentMinion(minion, 'aim', 0, Math.min(1, minion.stateT / minion.stateDuration));
      if (minion.stateT >= minion.stateDuration) {
        minion.state = 'burst';
        minion.stateT = 0;
        minion.burstLeft = 9;
        minion.nextShotAt = this.clock;
      }
      return;
    }
    if (minion.state === 'burst') {
      minion.stateT += dt;
      if (minion.burstLeft > 0 && this.clock >= minion.nextShotAt) {
        minion.burstLeft--;
        minion.nextShotAt = this.clock + 0.16;
        this.fireShankBolt(minion);
      }
      this.presentMinion(minion, 'attack', 0, Math.min(1, minion.stateT / minion.stateDuration));
      if (minion.stateT >= minion.stateDuration || minion.burstLeft <= 0) {
        minion.state = 'cooldown';
        minion.stateT = 0;
        minion.stateDuration = 0.8;
        minion.nextAttackAt =
          this.clock + minion.def.attackInterval * DESTINY_ENEMY_AGGRESSION.burstPauseMult;
      }
      return;
    }
    if (minion.state === 'cooldown') {
      minion.stateT += dt;
      if (minion.stateT >= minion.stateDuration) minion.state = 'move';
    } else if (this.clock >= minion.nextAttackAt) {
      minion.state = 'aim';
      minion.stateT = 0;
      minion.stateDuration = minion.def.attackWindup;
      minion.stateHitDone = false;
    }
    this.presentMinion(minion, 'idle', 0);
  }

  private hasLineOfSightToPlayer(x: number, y: number, z: number): boolean {
    const player = this.host.player;
    const origin = new THREE.Vector3(x, y, z);
    const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
    const dir = target.clone().sub(origin);
    const dist = dir.length();
    if (dist < 0.05) return true;
    dir.multiplyScalar(1 / dist);
    const hit = this.host.world.raycast(origin, dir, dist);
    return hit === null || hit.distance >= dist - 0.25;
  }

  private actorPoint(
    x: number,
    y: number,
    z: number,
    yaw: number,
    forward: number,
    height: number,
    side = 0,
  ): THREE.Vector3 {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return new THREE.Vector3(x + fx * forward + rx * side, y + height, z + fz * forward + rz * side);
  }

  private fireVandalBolt(minion: DestinyMinionActor): void {
    const player = this.host.player;
    const muzzle = this.actorPoint(minion.x, minion.y, minion.z, minion.yaw, 0.86, 1.28, 0.16);
    const target = new THREE.Vector3(
      player.x + (Math.random() - 0.5) * 0.45,
      player.y + 1.15 + (Math.random() - 0.5) * 0.3,
      player.z + (Math.random() - 0.5) * 0.45,
    );
    const dir = target.sub(muzzle).normalize();
    this.spawnFallenProjectile(
      'arc',
      muzzle,
      dir,
      17,
      fallenEnemyDamage(this.levelValue, this.difficulty, minion.def.damage),
      minion.def.attackRange + 8,
      minion.x,
      minion.z,
      `destiny-minion-${minion.id}`,
      minion.def.name,
    );
    this.host.effects.spawnMuzzleFlash(muzzle, 0.3);
    this.host.audio.fallenShot('vandal', { x: minion.x, y: minion.y + 1.35, z: minion.z });
  }

  private fireShankBolt(minion: DestinyMinionActor): void {
    const player = this.host.player;
    const side = (minion.burstLeft % 2 === 0 ? 1 : -1) * 0.24;
    const muzzle = this.actorPoint(minion.x, minion.y, minion.z, minion.yaw, 0.32, -0.25, side);
    const target = new THREE.Vector3(
      player.x + (Math.random() - 0.5) * 0.7,
      player.y + 1.1 + (Math.random() - 0.5) * 0.45,
      player.z + (Math.random() - 0.5) * 0.7,
    );
    const dir = target.sub(muzzle).normalize();
    this.spawnFallenProjectile(
      'shank',
      muzzle,
      dir,
      18,
      fallenEnemyDamage(this.levelValue, this.difficulty, minion.def.damage),
      minion.def.attackRange + 5,
      minion.x,
      minion.z,
      `destiny-minion-${minion.id}`,
      minion.def.name,
    );
    this.host.effects.spawnMuzzleFlash(muzzle, 0.18);
    this.host.audio.fallenShot('shank', { x: minion.x, y: minion.y, z: minion.z });
  }

  private moveGroundMinion(
    minion: DestinyMinionActor,
    dt: number,
    targetX: number,
    targetZ: number,
  ): number {
    const player = this.host.player;
    const directDist = Math.hypot(player.x - minion.x, player.z - minion.z);
    if (!minion.path || this.clock >= minion.nextPathAt) {
      minion.path = this.host.world.nav.findPath(minion.x, minion.z, targetX, targetZ);
      minion.pathIndex = 0;
      minion.nextPathAt = this.clock + 0.55 + Math.random() * 0.2;
    }
    let tx = targetX;
    let tz = targetZ;
    if (minion.path && minion.pathIndex < minion.path.length) {
      let next = minion.path[minion.pathIndex];
      while (next && Math.hypot(next.x - minion.x, next.z - minion.z) < 0.35) {
        next = minion.path[++minion.pathIndex];
      }
      if (next) {
        tx = next.x;
        tz = next.z;
      }
    }
    const dx = tx - minion.x;
    const dz = tz - minion.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01 || directDist < 0.1) return 0;
    const step = Math.min(len, minion.speed * dt);
    const ux = dx / len;
    const uz = dz / len;
    const res = this.host.world.collideMove(
      minion.x + ux * step,
      minion.z + uz * step,
      minion.def.radius,
      minion.y,
    );
    const ground = this.host.world.groundHeight(res.x, res.z, minion.y);
    let moved = 0;
    if (ground - minion.y <= 0.42) {
      moved = Math.hypot(res.x - minion.x, res.z - minion.z);
      minion.x = res.x;
      minion.z = res.z;
      minion.y = ground;
    }
    return moved / Math.max(dt * minion.speed, 0.001);
  }

  private presentMinion(
    minion: DestinyMinionActor,
    anim: FallenAnim,
    speedRatio: number,
    progress = 0,
  ): void {
    minion.rig.root.position.set(minion.x, minion.y, minion.z);
    minion.rig.root.rotation.y = minion.yaw;
    minion.rig.update(this.lastDt, speedRatio, anim, progress);
  }

  // -------------------------------------------------------------------------
  // Bosses: Captain (arc shield mini-boss) and Sepiks Prime (Servitor)
  // -------------------------------------------------------------------------

  private spawnBoss(kind: 'captain' | 'sepiks', spawn?: { x: number; z: number }): void {
    const rig = createFallenRig(kind);
    const x = spawn ? spawn.x : kind === 'captain' ? DESTINY_BOSS_SPAWN.x : SEPIKS_ANCHORS[0].x;
    const z = spawn ? spawn.z : kind === 'captain' ? DESTINY_BOSS_SPAWN.z : SEPIKS_ANCHORS[0].z;
    const groundY = this.host.world.groundHeight(x, z);
    const y = kind === 'sepiks' ? SEPIKS_ANCHORS[0].y : groundY;
    const yaw = Math.atan2(-(this.host.player.x - x), -(this.host.player.z - z));
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.host.world.scene.add(rig.root);
    this.host.effects.spawnSummonBeacon(
      x,
      kind === 'sepiks' ? Math.min(groundY, y - 1.5) : groundY,
      z,
      kind === 'sepiks' ? '#b25cff' : DESTINY_SUMMON_COLOR,
      1.4,
      1.6,
      1.2,
    );
    const isCaptain = kind === 'captain';
    const maxHp = isCaptain
      ? captainHealth(this.levelValue, this.difficulty)
      : sepiksHealth(this.levelValue, this.difficulty);
    const maxShield = isCaptain ? captainShield(this.levelValue, this.difficulty) : 0;
    const scale = isCaptain ? CAPTAIN_SCALE : SEPIKS_SCALE;
    const radius = isCaptain ? CAPTAIN_BASE.radius * scale : SEPIKS_BASE.radius * scale;
    const boss: DestinyBossActor = {
      id: this.nextBossId++,
      kind,
      rig,
      x,
      y,
      z,
      yaw,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      speed: isCaptain ? 2.35 : 0,
      damage: isCaptain ? CAPTAIN_BASE.meleeDamage : SEPIKS_BASE.beamDamage,
      scale,
      radius,
      bodyHalfWidth: isCaptain ? CAPTAIN_BASE.bodyHalfWidth * scale : radius,
      bodyUpper: isCaptain ? CAPTAIN_BASE.bodyUpper * scale : radius * 2,
      bodyLower: isCaptain ? CAPTAIN_BASE.bodyLower * scale : 0,
      headRadius: isCaptain ? CAPTAIN_BASE.headRadius * scale : 0,
      headCenter: isCaptain ? CAPTAIN_BASE.headCenter * scale : 0,
      alive: true,
      deathAt: 0,
      removeFlag: false,
      action: 'idle',
      actionT: 0,
      actionDuration: 0,
      actionHitDone: false,
      nextAttackAt: this.clock + (isCaptain ? 1.1 : 1.8) * DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult,
      nextBlinkAt: this.clock + 3.2 + Math.random() * 1.8,
      nextTeleportAt: this.clock + 4.6,
      anchorIndex: 0,
      pendingAnchorIndex: 0,
      shieldStaggerUntil: 0,
      lastDamagedAt: this.clock,
      summonsDone: [false, false, false],
      enraged: false,
      blinkTarget: null,
      beamDir: null,
      path: null,
      pathIndex: 0,
      nextPathAt: 0,
      growlAt: this.clock + 2.0 + Math.random() * 2.0,
    };
    this.bosses.push(boss);
    if (kind === 'sepiks') {
      this.host.audio.bossSlam({ x, y: y - 1, z });
      this.host.audio.servitorSpawn({ x, y, z });
      this.host.store.emit({
        type: 'banner',
        text: 'SEPIKS PRIME AWAKENS',
        sub: 'Destroy the void eye',
        tone: 'danger',
        duration: 2600,
      });
      for (let i = 0; i < 18; i++) {
        this.host.effects.spawnVoidBurst(new THREE.Vector3(x, y, z), 0.9);
      }
    }
  }

  private updateBosses(dt: number): void {
    for (const boss of this.bosses) {
      if (!boss.alive) {
        boss.rig.updateDeath(dt);
        if (boss.kind === 'sepiks' && Math.random() < dt * 12) {
          const p = new THREE.Vector3(
            boss.x + (Math.random() - 0.5) * 2.2,
            boss.y + (Math.random() - 0.5) * 2.0,
            boss.z + (Math.random() - 0.5) * 2.2,
          );
          if (Math.random() < 0.5) this.host.effects.spawnVoidBurst(p, 0.6);
          else this.host.effects.spawnArcBurst(p, 0.7);
        }
        if (this.clock - boss.deathAt > 2.7) boss.removeFlag = true;
        continue;
      }
      if (this.clock >= boss.growlAt) {
        boss.growlAt = this.clock + (boss.kind === 'captain' ? 4.5 : 4.0);
        this.host.audio.fallenGrowl(boss.kind, { x: boss.x, y: boss.y + 1.5, z: boss.z });
      }
      if (boss.kind === 'captain') this.updateCaptainBoss(boss, dt);
      else this.updateSepiksBoss(boss, dt);
    }
    for (let i = this.bosses.length - 1; i >= 0; i--) {
      const boss = this.bosses[i];
      if (!boss.removeFlag) continue;
      boss.rig.dispose();
      this.aimAssistPool.delete(boss.id);
      this.bosses.splice(i, 1);
    }
  }

  private updateCaptainBoss(boss: DestinyBossActor, dt: number): void {
    const player = this.host.player;
    const dx = player.x - boss.x;
    const dz = player.z - boss.z;
    const dist = Math.hypot(dx, dz);
    const vertical = Math.abs(player.y - boss.y);
    boss.yaw = Math.atan2(-dx, -dz);
    if (
      boss.shield < boss.maxShield &&
      this.clock >= boss.shieldStaggerUntil &&
      this.clock - boss.lastDamagedAt >= 4
    ) {
      boss.shield = Math.min(boss.maxShield, boss.shield + boss.maxShield * 0.35 * dt);
    }
    if (this.clock < boss.shieldStaggerUntil) {
      const progress = 1 - Math.max(0, boss.shieldStaggerUntil - this.clock) / 1.2;
      this.presentBoss(boss, dt, 0, 'stagger', progress);
      return;
    }
    if (boss.action === 'blink') {
      boss.actionT += dt;
      const progress = Math.min(1, boss.actionT / boss.actionDuration);
      if (!boss.actionHitDone && boss.actionT >= 0.38) {
        boss.actionHitDone = true;
        if (boss.blinkTarget) {
          boss.x = boss.blinkTarget.x;
          boss.z = boss.blinkTarget.z;
          boss.y = this.host.world.groundHeight(boss.x, boss.z);
          this.host.effects.spawnArcBurst(new THREE.Vector3(boss.x, boss.y + 1.2, boss.z), 1.2);
          this.host.audio.captainBlink({ x: boss.x, y: boss.y + 1.2, z: boss.z });
        }
      }
      this.presentBoss(boss, dt, 0, 'blink', progress);
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt = Math.max(boss.nextAttackAt, this.clock + 0.45);
      }
      return;
    }
    if (boss.action === 'shrapnel') {
      boss.actionT += dt;
      const progress = Math.min(1, boss.actionT / boss.actionDuration);
      if (!boss.actionHitDone && boss.actionT >= 0.62) {
        boss.actionHitDone = true;
        this.fireCaptainShrapnel(boss);
      }
      this.presentBoss(boss, dt, 0, 'attack', progress);
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt =
          this.clock +
          2.0 * DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult;
      }
      return;
    }
    if (boss.action === 'melee') {
      boss.actionT += dt;
      const progress = Math.min(1, boss.actionT / boss.actionDuration);
      if (!boss.actionHitDone && boss.actionT >= 0.34) {
        boss.actionHitDone = true;
        if (player.alive && dist <= 2.8 && vertical < 1.6) {
          this.host.destinyDamagePlayer(
            fallenEnemyDamage(this.levelValue, this.difficulty, CAPTAIN_BASE.meleeDamage),
            BOSS_NAMES.captain,
            {
              x: boss.x,
              z: boss.z,
              id: `destiny-boss-${boss.id}`,
              cause: 'melee',
            },
          );
          this.host.destinyKnockbackPlayer(7.5, boss.x, boss.z);
        }
        this.host.audio.bossSlam({ x: boss.x, y: boss.y + 0.5, z: boss.z });
      }
      this.presentBoss(boss, dt, 0, 'attack', progress);
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt =
          this.clock + 1.5 * DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult;
      }
      return;
    }
    // Idle decisions.
    if (
      this.clock >= boss.nextBlinkAt &&
      dist > 2.6 &&
      (boss.shield <= 0 || dist > 4.0)
    ) {
      const target = this.chooseCaptainBlinkTarget(boss);
      if (target) {
        boss.blinkTarget = target;
        boss.action = 'blink';
        boss.actionT = 0;
        boss.actionDuration = 0.5;
        boss.actionHitDone = false;
        boss.nextBlinkAt = this.clock + 4.8 + Math.random() * 2.2;
        this.presentBoss(boss, dt, 0, 'blink', 0);
        return;
      }
    }
    if (dist <= 2.4 && vertical < 1.6 && this.clock >= boss.nextAttackAt) {
      boss.action = 'melee';
      boss.actionT = 0;
      boss.actionDuration = 0.62;
      boss.actionHitDone = false;
      this.presentBoss(boss, dt, 0, 'attack', 0);
      return;
    }
    const hasLos = this.hasLineOfSightToPlayer(boss.x, boss.y + 1.4, boss.z);
    if (dist >= 2.4 && dist <= 10.5 && hasLos && this.clock >= boss.nextAttackAt) {
      boss.action = 'shrapnel';
      boss.actionT = 0;
      boss.actionDuration = 0.86;
      boss.actionHitDone = false;
      this.host.audio.fallenAim('captain', { x: boss.x, y: boss.y + 1.5, z: boss.z });
      this.presentBoss(boss, dt, 0, 'attack', 0);
      return;
    }
    // Move: advance aggressively with shield, keep some spacing without it.
    let targetX = player.x;
    let targetZ = player.z;
    if (boss.shield > 0) {
      if (dist > 5.6) {
        targetX = player.x;
        targetZ = player.z;
      } else {
        const ang = Math.atan2(boss.z - player.z, boss.x - player.x) + dt * 0.25;
        targetX = player.x + Math.cos(ang) * 6.2;
        targetZ = player.z + Math.sin(ang) * 6.2;
      }
    } else if (dist < 8) {
      const ax = boss.x - player.x;
      const az = boss.z - player.z;
      const al = Math.hypot(ax, az) || 1;
      targetX = boss.x + (ax / al) * 4;
      targetZ = boss.z + (az / al) * 4;
    }
    targetX = Math.max(-13.2, Math.min(13.2, targetX));
    targetZ = Math.max(-13.2, Math.min(13.2, targetZ));
    const sr = this.moveGroundBoss(boss, dt, targetX, targetZ);
    this.presentBoss(boss, dt, sr, sr > 0.06 ? 'walk' : 'idle', 0);
  }

  private chooseCaptainBlinkTarget(boss: DestinyBossActor): { x: number; z: number } | null {
    const player = this.host.player;
    const baseAng = Math.atan2(boss.z - player.z, boss.x - player.x);
    const offsets = [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, Math.PI];
    for (let i = 0; i < offsets.length; i++) {
      const order = Math.floor(Math.random() * offsets.length);
      const ang = baseAng + offsets[(order + i) % offsets.length] + (Math.random() - 0.5) * 0.35;
      const r = 5.8 + Math.random() * 2.2;
      const tx = Math.max(-13.2, Math.min(13.2, player.x + Math.cos(ang) * r));
      const tz = Math.max(-13.2, Math.min(13.2, player.z + Math.sin(ang) * r));
      const res = this.host.world.collideMove(tx, tz, boss.radius, boss.y);
      if (Math.hypot(res.x - tx, res.z - tz) < 0.6) {
        return { x: res.x, z: res.z };
      }
    }
    return null;
  }

  private fireCaptainShrapnel(boss: DestinyBossActor): void {
    const player = this.host.player;
    const muzzle = this.actorPoint(boss.x, boss.y, boss.z, boss.yaw, 1.0, 1.25, 0.32);
    const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
    const baseDir = target.clone().sub(muzzle).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < CAPTAIN_BASE.shrapnelPellets; i++) {
      const dir = baseDir.clone();
      const yawOff = ((i / (CAPTAIN_BASE.shrapnelPellets - 1)) - 0.5) * 0.86 + (Math.random() - 0.5) * 0.08;
      dir.applyAxisAngle(up, yawOff);
      dir.y += (Math.random() - 0.5) * 0.1;
      dir.normalize();
      this.spawnFallenProjectile(
        'shrapnel',
        muzzle,
        dir,
        22,
        fallenEnemyDamage(this.levelValue, this.difficulty, CAPTAIN_BASE.shrapnelDamage),
        26,
        boss.x,
        boss.z,
        `destiny-boss-${boss.id}`,
        BOSS_NAMES.captain,
      );
    }
    this.host.effects.spawnMuzzleFlash(muzzle, 0.42);
    this.host.audio.captainShrapnel({ x: boss.x, y: boss.y + 1.3, z: boss.z });
  }

  private updateSepiksBoss(boss: DestinyBossActor, dt: number): void {
    const player = this.host.player;
    const dx = player.x - boss.x;
    const dz = player.z - boss.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    let diff = desiredYaw - boss.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = (boss.enraged ? 1.15 : 0.85) * dt;
    boss.yaw += Math.max(-turn, Math.min(turn, diff));

    const ratio = boss.hp / Math.max(1, boss.maxHp);
    if (!boss.enraged && ratio <= DESTINY_ENRAGE_RATIO) {
      boss.enraged = true;
      boss.nextTeleportAt = Math.min(boss.nextTeleportAt, this.clock + 1.5);
      this.host.store.emit({
        type: 'banner',
        text: 'SEPIKS PRIME // ENRAGED',
        sub: 'Void output critical',
        tone: 'danger',
        duration: 2200,
      });
      this.host.audio.servitorEnrage({ x: boss.x, y: boss.y, z: boss.z });
    }

    if (boss.action === 'summon') {
      boss.actionT += dt;
      if (!boss.actionHitDone && boss.actionT >= 0.35) {
        boss.actionHitDone = true;
        this.triggerSepiksSummon(boss);
      }
      this.presentBoss(boss, dt, 0, 'summon', Math.min(1, boss.actionT / boss.actionDuration));
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt = Math.max(boss.nextAttackAt, this.clock + 0.55);
      }
      return;
    }
    if (boss.action === 'teleport') {
      boss.actionT += dt;
      const progress = Math.min(1, boss.actionT / boss.actionDuration);
      if (!boss.actionHitDone && boss.actionT >= boss.actionDuration * 0.72) {
        boss.actionHitDone = true;
        const anchor = SEPIKS_ANCHORS[boss.pendingAnchorIndex % SEPIKS_ANCHORS.length];
        boss.anchorIndex = boss.pendingAnchorIndex % SEPIKS_ANCHORS.length;
        boss.x = anchor.x;
        boss.y = anchor.y;
        boss.z = anchor.z;
        this.host.effects.spawnVoidBurst(new THREE.Vector3(boss.x, boss.y, boss.z), 1.4);
        this.host.audio.sepiksTeleport({ x: boss.x, y: boss.y, z: boss.z });
      }
      this.presentBoss(boss, dt, 0, 'charge', progress);
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt = Math.max(boss.nextAttackAt, this.clock + 0.55);
        boss.nextTeleportAt =
          this.clock + SEPIKS_BASE.teleportCooldown * (boss.enraged ? 0.62 : 1);
      }
      return;
    }
    if (boss.action === 'orb') {
      boss.actionT += dt;
      if (!boss.actionHitDone && boss.actionT >= 0.3) {
        boss.actionHitDone = true;
        this.fireSepiksOrbs(boss);
      }
      this.presentBoss(boss, dt, 0, 'attack', Math.min(1, boss.actionT / boss.actionDuration));
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt =
          this.clock +
          SEPIKS_BASE.attackInterval *
            (boss.enraged ? 0.65 : 1) *
            DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult;
      }
      return;
    }
    if (boss.action === 'beam') {
      boss.actionT += dt;
      const eye = this.sepiksEyePosition(boss);
      const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
      if (boss.actionT < SEPIKS_BASE.chargeDuration) {
        if (Math.floor(boss.actionT / 0.14) !== Math.floor((boss.actionT - dt) / 0.14)) {
          this.host.effects.spawnTracer(eye, target, '#c480ff', 0.012, 0.16);
        }
      } else if (!boss.actionHitDone) {
        boss.actionHitDone = true;
        const dir = target.sub(eye).normalize();
        boss.beamDir = dir.clone();
        this.spawnFallenProjectile(
          'beam',
          eye,
          dir,
          34,
          fallenEnemyDamage(this.levelValue, this.difficulty, SEPIKS_BASE.beamDamage),
          40,
          boss.x,
          boss.z,
          `destiny-boss-${boss.id}`,
          BOSS_NAMES.sepiks,
        );
        this.host.effects.spawnMuzzleFlash(eye, 0.55);
        this.host.audio.sepiksBeam({ x: boss.x, y: boss.y, z: boss.z });
      }
      const progress = Math.min(1, boss.actionT / SEPIKS_BASE.chargeDuration);
      this.presentBoss(boss, dt, 0, 'charge', progress);
      if (boss.actionT >= boss.actionDuration) {
        boss.action = 'idle';
        boss.nextAttackAt =
          this.clock +
          SEPIKS_BASE.attackInterval *
            (boss.enraged ? 0.65 : 1) *
            DESTINY_ENEMY_AGGRESSION.bossAttackIntervalMult;
      }
      return;
    }
    if (boss.action === 'idle') {
      for (let i = 0; i < DESTINY_SUMMON_PHASES.length; i++) {
        if (!boss.summonsDone[i] && ratio <= DESTINY_SUMMON_PHASES[i]) {
          boss.summonsDone[i] = true;
          boss.action = 'summon';
          boss.actionT = 0;
          boss.actionDuration = 0.75;
          boss.actionHitDone = false;
          this.host.audio.servitorSummon({ x: boss.x, y: boss.y, z: boss.z });
          this.presentBoss(boss, dt, 0, 'summon', 0);
          return;
        }
      }
      if (this.clock >= boss.nextTeleportAt) {
        let nextAnchor = boss.anchorIndex;
        let guard = 0;
        while (nextAnchor === boss.anchorIndex && guard++ < 8) {
          nextAnchor = Math.floor(Math.random() * SEPIKS_ANCHORS.length);
        }
        boss.pendingAnchorIndex = nextAnchor;
        boss.action = 'teleport';
        boss.actionT = 0;
        boss.actionDuration = 0.5;
        boss.actionHitDone = false;
        this.presentBoss(boss, dt, 0, 'charge', 0);
        return;
      }
      if (this.clock >= boss.nextAttackAt) {
        const beamChance = boss.enraged ? 0.55 : 0.4;
        if (Math.random() < beamChance) {
          boss.action = 'beam';
          boss.actionT = 0;
          boss.actionDuration = SEPIKS_BASE.chargeDuration + 0.4;
          boss.actionHitDone = false;
          this.host.audio.servitorCharge({ x: boss.x, y: boss.y, z: boss.z });
        } else {
          boss.action = 'orb';
          boss.actionT = 0;
          boss.actionDuration = 0.52;
          boss.actionHitDone = false;
          this.host.audio.servitorOrbCharge({ x: boss.x, y: boss.y, z: boss.z });
        }
        this.presentBoss(boss, dt, 0, 'charge', 0);
        return;
      }
    }
    this.presentBoss(boss, dt, 0, 'idle', 0);
  }

  private sepiksEyePosition(boss: DestinyBossActor): THREE.Vector3 {
    const fx = -Math.sin(boss.yaw);
    const fz = -Math.cos(boss.yaw);
    const off = SEPIKS_BASE.eyeOffset * SEPIKS_SCALE;
    return new THREE.Vector3(boss.x + fx * off, boss.y, boss.z + fz * off);
  }

  private fireSepiksOrbs(boss: DestinyBossActor): void {
    const player = this.host.player;
    const eye = this.sepiksEyePosition(boss);
    const target = new THREE.Vector3(player.x, player.y + 1.15, player.z);
    const count = boss.enraged ? 3 : 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const dir = target.clone().sub(eye).normalize();
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (count - 1) / 2) * 0.12);
      dir.y += (i - (count - 1) / 2) * 0.025;
      dir.normalize();
      this.spawnFallenProjectile(
        'voidOrb',
        eye,
        dir,
        12.5,
        fallenEnemyDamage(this.levelValue, this.difficulty, SEPIKS_BASE.orbDamage),
        40,
        boss.x,
        boss.z,
        `destiny-boss-${boss.id}`,
        BOSS_NAMES.sepiks,
        1.7,
      );
    }
    this.host.effects.spawnMuzzleFlash(eye, 0.5);
    this.host.audio.sepiksOrb({ x: boss.x, y: boss.y, z: boss.z });
  }

  private triggerSepiksSummon(boss: DestinyBossActor): void {
    const phaseIndex = boss.summonsDone.reduce((n, done) => n + (done ? 1 : 0), 0) - 1;
    const kinds = rollDestinySummonWave(this.levelValue, Math.max(0, phaseIndex));
    for (const kind of kinds) {
      this.queue.push({ kind, summoned: true });
    }
    this.nextSpawnAt = Math.min(this.nextSpawnAt, this.clock + 0.15);
    if (wantsSummonCaptain(this.levelValue, phaseIndex)) {
      const spawn = this.pickSpawnPoint();
      this.host.effects.spawnSummonBeacon(
        spawn.x,
        this.host.world.groundHeight(spawn.x, spawn.z),
        spawn.z,
        '#b25cff',
        1.1,
        1.3,
        1.1,
      );
      this.spawnBoss('captain', spawn);
    }
    this.host.effects.spawnVoidBurst(new THREE.Vector3(boss.x, boss.y, boss.z), 1.8);
    this.host.store.emit({
      type: 'banner',
      text: 'VOID SUMMON',
      sub: 'Fallen reinforcements inbound',
      tone: 'warn',
      duration: 1800,
    });
    this.host.audio.sepiksSummon({ x: boss.x, y: boss.y, z: boss.z });
  }

  private moveGroundBoss(
    boss: DestinyBossActor,
    dt: number,
    targetX: number,
    targetZ: number,
  ): number {
    if (!boss.path || this.clock >= boss.nextPathAt) {
      boss.path = this.host.world.nav.findPath(boss.x, boss.z, targetX, targetZ);
      boss.pathIndex = 0;
      boss.nextPathAt = this.clock + 0.6;
    }
    let tx = targetX;
    let tz = targetZ;
    if (boss.path && boss.pathIndex < boss.path.length) {
      const next = boss.path[boss.pathIndex];
      if (next && Math.hypot(next.x - boss.x, next.z - boss.z) < 0.7) {
        boss.pathIndex++;
      }
      if (boss.pathIndex < boss.path.length) {
        tx = boss.path[boss.pathIndex].x;
        tz = boss.path[boss.pathIndex].z;
      }
    }
    const dx = tx - boss.x;
    const dz = tz - boss.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return 0;
    const step = Math.min(len, boss.speed * dt);
    const res = this.host.world.collideMove(
      boss.x + (dx / len) * step,
      boss.z + (dz / len) * step,
      boss.radius,
      boss.y,
    );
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
    anim: FallenAnim,
    progress: number,
  ): void {
    boss.rig.root.position.set(boss.x, boss.y, boss.z);
    boss.rig.root.rotation.y = boss.yaw;
    boss.rig.setShield?.(boss.shield > 0, boss.shield / Math.max(1, boss.maxShield), dt);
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
        this.spawnBoss('sepiks');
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
    const kind = projectileVisualKind(weaponId);
    this.spawnFallenProjectile(
      kind,
      origin,
      dir,
      destinyEnemyBulletSpeed(this.difficulty),
      damage,
      maxRange,
      originX,
      originZ,
      ownerId,
      ownerName,
      0,
    );
  }

  public spawnFallenProjectile(
    kind: ProjectileVisualKind,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    maxRange: number,
    originX: number,
    originZ: number,
    ownerId: string,
    ownerName: string,
    splashRadius = 0,
  ): void {
    if (this.disposed || this.stageValue !== 'combat') return;
    if (this.projectiles.length >= DESTINY_ENEMY_BULLET_MAX_ACTIVE) return;
    const mesh = this.acquireProjectileMesh(kind);
    if (!mesh) return;
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const ux = dir.x / len;
    const uy = dir.y / len;
    const uz = dir.z / len;
    this.projDir.set(ux, uy, uz);
    this.projQuat.setFromUnitVectors(this.projUp, this.projDir);
    mesh.position.copy(origin);
    mesh.quaternion.copy(this.projQuat);
    mesh.visible = true;
    this.projectiles.push({
      id: this.projectileSeq++,
      visual: kind,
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
      splashRadius,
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
      geo = cfg.orb
        ? new THREE.SphereGeometry(cfg.radius, 10, 8)
        : new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.length, 6);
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
    this.projectilePool[p.visual].push(p.mesh);
    this.projectiles.splice(index, 1);
  }

  public clearProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.removeProjectileAt(i);
    }
    for (const g of this.arcGrenades) {
      g.mesh.visible = false;
      this.projectilePool.arcOrb.push(g.mesh);
    }
    this.arcGrenades = [];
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
        const point = playerHit?.point ?? p.mesh.position.clone();
        this.removeProjectileAt(i);
        this.impactFallenProjectile(p, point, true);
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
        this.removeProjectileAt(i);
        this.impactFallenProjectile(p, worldHit.point, false);
        if (p.splashRadius > 0) {
          const player = this.host.player;
          const dist = Math.hypot(
            player.x - worldHit.point.x,
            player.y + 1.0 - worldHit.point.y,
            player.z - worldHit.point.z,
          );
          if (player.alive && dist <= p.splashRadius) {
            const mult = Math.max(0.35, 1 - dist / Math.max(0.1, p.splashRadius));
            this.host.destinyDamagePlayer(p.damage * mult, p.ownerName, {
              x: p.originX,
              z: p.originZ,
              id: p.ownerId,
              cause: 'explosion',
            });
          }
        }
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
        if (p.splashRadius > 0) this.host.effects.spawnVoidBurst(p.mesh.position.clone(), 0.7);
        this.removeProjectileAt(i);
      }
    }
  }

  private impactFallenProjectile(p: DestinyEnemyProjectile, point: THREE.Vector3, hitPlayer: boolean): void {
    if (p.visual === 'voidOrb') {
      this.host.effects.spawnVoidBurst(point, 1.0);
      if (!hitPlayer) this.host.audio.worldImpact('stone', point);
    } else if (p.visual === 'beam') {
      this.host.effects.spawnVoidBurst(point, 1.4);
      if (!hitPlayer) this.host.audio.worldImpact('stone', point);
    } else if (p.visual === 'arc') {
      this.host.effects.spawnArcBurst(point, 0.45);
      if (!hitPlayer) this.host.audio.worldImpact('stone', point);
    } else if (p.visual === 'shank' || p.visual === 'shrapnel') {
      this.host.effects.spawnMetalBurst(point, null, false);
      if (!hitPlayer) this.host.audio.worldImpact('stone', point);
    }
  }

  private throwDregGrenade(minion: DestinyMinionActor): void {
    const player = this.host.player;
    const start = this.actorPoint(minion.x, minion.y, minion.z, minion.yaw, 0.35, 0.9, 0.2);
    const mesh = this.acquireProjectileMesh('arcOrb');
    if (!mesh) return;
    const dx = player.x - start.x;
    const dz = player.z - start.z;
    const dy = player.y + 0.25 - start.y;
    const flight = 0.9;
    const gravity = 12;
    const vx = dx / flight;
    const vz = dz / flight;
    const vy = (dy + 0.5 * gravity * flight * flight) / flight;
    mesh.position.copy(start);
    mesh.visible = true;
    this.arcGrenades.push({
      mesh,
      x: start.x,
      y: start.y,
      z: start.z,
      vx,
      vy,
      vz,
      explodeAt: this.clock + 1.5,
      landed: false,
    });
    this.host.effects.spawnArcBurst(start, 0.35);
  }

  private updateArcGrenades(dt: number): void {
    for (let i = this.arcGrenades.length - 1; i >= 0; i--) {
      const g = this.arcGrenades[i];
      if (!g) continue;
      if (!g.landed) {
        g.vy -= 12 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        const ground = this.host.world.groundHeight(g.x, g.z);
        if (g.y <= ground + 0.16) {
          g.y = ground + 0.16;
          g.landed = true;
          g.vx = 0;
          g.vy = 0;
          g.vz = 0;
        }
      }
      g.mesh.position.set(g.x, g.y, g.z);
      if (this.clock >= g.explodeAt) {
        this.arcGrenades.splice(i, 1);
        g.mesh.visible = false;
        this.projectilePool.arcOrb.push(g.mesh);
        this.explodeArcGrenade(g.x, g.y, g.z);
      }
    }
  }

  private explodeArcGrenade(x: number, y: number, z: number): void {
    const point = new THREE.Vector3(x, y, z);
    this.host.effects.spawnArcBurst(point, 1.4);
    this.host.audio.arcGrenade(point);
    const player = this.host.player;
    if (!player.alive) return;
    const dist = Math.hypot(player.x - x, player.y + 1.0 - y, player.z - z);
    if (dist <= 3.3) {
      const mult = Math.max(0.35, 1 - dist / 3.3);
      this.host.destinyDamagePlayer(
        fallenEnemyDamage(this.levelValue, this.difficulty, 18) * mult,
        'Dreg Arc Grenade',
        { x, z, id: 'destiny-dreg-grenade', cause: 'explosion' },
      );
    }
  }

  private finishLevel(): void {
    this.queue = [];
    this.clearProjectiles();
    this.clearMinions();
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
      if (boss.kind === 'sepiks') {
        const center = new THREE.Vector3(boss.x, boss.y, boss.z);
        const bodyRadius = SEPIKS_BASE.radius * SEPIKS_SCALE * 0.94;
        const eyePos = this.sepiksEyePosition(boss);
        const bodyDist = raySphere(origin, dir, center, bodyRadius, maxDistance);
        const eyeDist = raySphere(origin, dir, eyePos, SEPIKS_BASE.eyeRadius * SEPIKS_SCALE, maxDistance);
        if (eyeDist !== null && (bodyDist === null || eyeDist <= bodyDist + 0.08)) {
          hits.push({
            bossId: boss.id,
            distance: eyeDist,
            point: origin.clone().addScaledVector(dir, eyeDist),
            headshot: true,
          });
        } else if (bodyDist !== null) {
          hits.push({
            bossId: boss.id,
            distance: bodyDist,
            point: origin.clone().addScaledVector(dir, bodyDist),
            headshot: false,
          });
        }
        continue;
      }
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
  ): { kill: boolean; headshot: boolean; shieldOnly?: boolean; shieldBroken?: boolean } | null {
    const boss = this.bosses.find((b) => b.id === hit.bossId && b.alive);
    if (!boss) return null;
    const headshot = hit.headshot;
    let finalDamage = damage * (headshot ? headMultiplier : 1);
    if (boss.kind === 'sepiks' && !headshot) finalDamage *= SEPIKS_BASE.armorDamageMult;
    let shieldOnly = false;
    let shieldBroken = false;
    if (boss.kind === 'captain' && boss.shield > 0) {
      const absorbed = Math.min(boss.shield, finalDamage);
      boss.shield -= absorbed;
      finalDamage -= absorbed;
      if (finalDamage <= 0.01) shieldOnly = true;
      if (boss.shield <= 0.01) {
        boss.shield = 0;
        shieldBroken = true;
        boss.shieldStaggerUntil = this.clock + 1.2;
        boss.action = 'idle';
        boss.actionT = 0;
        boss.actionHitDone = false;
        boss.nextBlinkAt = Math.min(boss.nextBlinkAt, this.clock + 1.35);
        this.host.effects.spawnArcBurst(new THREE.Vector3(boss.x, boss.y + 1.2, boss.z), 1.6);
        this.host.audio.captainShieldBreak({ x: boss.x, y: boss.y + 1.2, z: boss.z });
      }
    }
    boss.lastDamagedAt = this.clock;
    if (boss.kind === 'sepiks') {
      this.host.effects.spawnVoidBurst(hit.point, headshot ? 0.85 : 0.55);
    } else if (shieldBroken || shieldOnly) {
      this.host.effects.spawnArcBurst(hit.point, shieldBroken ? 1.0 : 0.4);
    } else if (finalDamage > 0) {
      this.host.effects.spawnEtherBurst(hit.point, dir, false, headshot, false);
    }
    const lethal = finalDamage > 0 && boss.hp - finalDamage <= 0;
    boss.hp = Math.max(0, boss.hp - finalDamage);
    void weaponId;
    if (lethal) {
      boss.alive = false;
      boss.deathAt = this.clock;
      boss.rig.die();
      this.killsValue += 1;
      if (boss.kind === 'sepiks') {
        for (let i = 0; i < 14; i++) {
          const p = new THREE.Vector3(
            boss.x + (Math.random() - 0.5) * 2.4,
            boss.y + (Math.random() - 0.5) * 2.2,
            boss.z + (Math.random() - 0.5) * 2.4,
          );
          this.host.effects.spawnVoidBurst(p, 1.0 + Math.random() * 0.8);
        }
        this.host.effects.spawnArcBurst(new THREE.Vector3(boss.x, boss.y, boss.z), 2.4);
        this.host.store.emit({
          type: 'banner',
          text: 'SEPIKS PRIME DESTROYED',
          sub: 'The Servitor collapses into the void',
          tone: 'win',
          duration: 2300,
        });
      } else {
        this.host.effects.spawnArcBurst(new THREE.Vector3(boss.x, boss.y + 1.2, boss.z), 1.8);
        this.host.effects.spawnEtherBurst(
          new THREE.Vector3(boss.x, boss.y + 1.4, boss.z),
          dir,
          true,
          headshot,
          true,
        );
        this.host.store.emit({
          type: 'banner',
          text: 'CAPTAIN DOWN',
          sub: 'Arc shield shattered',
          tone: 'win',
          duration: 1800,
        });
      }
      this.host.audio.fallenBossDeath(boss.kind, { x: boss.x, y: boss.y + 1.2, z: boss.z });
      return { kill: true, headshot, shieldOnly: false, shieldBroken };
    }
    return { kill: false, headshot, shieldOnly, shieldBroken };
  }

  hasBossOnRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): boolean {
    const hit = this.raycastBoss(origin, dir, maxDistance);
    if (!hit) return false;
    const worldHit = this.host.world.raycast(origin, dir, maxDistance);
    return worldHit === null || hit.distance < worldHit.distance - 0.01;
  }

  // -------------------------------------------------------------------------
  // Fallen minion hit detection
  // -------------------------------------------------------------------------

  private buildMinionBox(minion: DestinyMinionActor): CharacterBox {
    if (minion.kind === 'shank') {
      return {
        id: `destiny-minion-${minion.id}`,
        feetX: minion.x,
        feetY: minion.y - 0.5,
        feetZ: minion.z,
        headshotHeight: 0,
        bodyHalfWidth: minion.def.bodyHalfWidth,
        bodyTop: 1.0,
        bodyBottom: 0,
        headRadius: 0,
        headOffsetY: 0,
      };
    }
    return {
      id: `destiny-minion-${minion.id}`,
      feetX: minion.x,
      feetY: minion.y,
      feetZ: minion.z,
      headshotHeight: 0,
      bodyHalfWidth: minion.def.bodyHalfWidth,
      bodyTop: minion.def.bodyUpper,
      bodyBottom: minion.def.bodyLower,
      headRadius: minion.def.headRadius,
      headOffsetY: minion.def.headCenter,
    };
  }

  raycastMinion(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
  ): DestinyMinionRayHit | null {
    return this.raycastMinionHits(origin, dir, maxDistance)[0] ?? null;
  }

  /** All living Fallen minion hits along a ray, nearest first. */
  raycastMinionHits(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
  ): DestinyMinionRayHit[] {
    const hits: DestinyMinionRayHit[] = [];
    for (const minion of this.minions) {
      if (!minion.alive) continue;
      const hit = rayCharacter(origin, dir, this.buildMinionBox(minion), maxDistance);
      if (!hit) continue;
      hits.push({
        minionId: minion.id,
        distance: hit.distance,
        point: hit.point,
        headshot: hit.headshot && minion.def.hasHeadshot,
      });
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  applyMinionHit(
    hit: DestinyMinionRayHit,
    damage: number,
    dir: THREE.Vector3,
    weaponId: WeaponId,
    headMultiplier: number,
  ): { kill: boolean; headshot: boolean } | null {
    const minion = this.minions.find((m) => m.id === hit.minionId && m.alive);
    if (!minion) return null;
    const headshot = hit.headshot && minion.def.hasHeadshot;
    const finalDamage = damage * (headshot ? headMultiplier : 1);
    const lethal = minion.hp - finalDamage <= 0;
    if (minion.kind === 'dreg') {
      this.host.effects.spawnEtherBurst(hit.point, dir, lethal, headshot, true);
    } else if (minion.kind === 'vandal') {
      this.host.effects.spawnEtherBurst(hit.point, dir, lethal, headshot, false);
      if (lethal || headshot) this.host.effects.spawnArcBurst(hit.point, lethal ? 0.8 : 0.45);
    } else {
      this.host.effects.spawnMetalBurst(hit.point, dir, lethal);
    }
    minion.hp = Math.max(0, minion.hp - finalDamage);
    void weaponId;
    if (lethal) {
      minion.alive = false;
      minion.deathAt = this.clock;
      minion.rig.die();
      this.killsValue += 1;
      if (minion.kind === 'shank') {
        this.host.effects.spawnMetalBurst(
          new THREE.Vector3(minion.x, minion.y, minion.z),
          null,
          true,
        );
      }
      this.host.audio.fallenDeath(minion.kind, {
        x: minion.x,
        y: minion.y + (minion.kind === 'shank' ? 0 : 1.0),
        z: minion.z,
      });
      return { kill: true, headshot };
    }
    if (minion.kind === 'dreg' && minion.state !== 'melee' && (headshot || Math.random() < 0.35)) {
      minion.state = 'stagger';
      minion.stateT = 0;
      minion.stateDuration = 0.35;
    }
    if (minion.kind === 'vandal') {
      minion.orbitDir *= -1;
      minion.orbitAngle += 0.8;
      minion.nextLosAt = 0;
    }
    return { kill: false, headshot };
  }

  getAimAssistTargets(): AimAssistTarget[] {
    const targets = this.aimAssistBuffer;
    targets.length = 0;
    for (const boss of this.bosses) {
      if (!boss.alive) continue;
      const radius =
        boss.kind === 'sepiks' ? SEPIKS_BASE.radius * SEPIKS_SCALE * 0.95 : boss.bodyHalfWidth;
      const height = boss.kind === 'sepiks' ? radius * 2 : boss.bodyUpper;
      let target = this.aimAssistPool.get(boss.id);
      if (!target) {
        target = {
          id: `destiny-boss-${boss.id}`,
          position: new THREE.Vector3(boss.x, boss.y, boss.z),
          radius,
          height,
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
    for (const minion of this.minions) {
      if (!minion.alive) continue;
      const key = -minion.id;
      const distanceToPlayer = Math.hypot(
        minion.x - this.host.player.x,
        minion.z - this.host.player.z,
      );
      const weight = distanceToPlayer <= 3.5 ? 0.75 : distanceToPlayer <= 6 ? 0.95 : 1.45;
      const isShank = minion.kind === 'shank';
      let target = this.aimAssistPool.get(key);
      if (!target) {
        target = {
          id: `destiny-minion-${minion.id}`,
          position: new THREE.Vector3(minion.x, minion.y, minion.z),
          radius: minion.def.radius,
          height: isShank ? 0.85 : minion.def.bodyUpper,
          weight,
          isAlive: true,
        };
        this.aimAssistPool.set(key, target);
      } else {
        target.position.set(minion.x, minion.y, minion.z);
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

  private clearMinions(): void {
    for (const minion of this.minions) {
      minion.rig.dispose();
      minion.rig.root.parent?.remove(minion.rig.root);
      this.aimAssistPool.delete(-minion.id);
    }
    this.minions = [];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMinions();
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
    this.host.world.setDestinyGateLocked(false);
    this.host.world.setDestinyConduitCleared(false);
  }

  /** Static reference so hosts can resolve the level spawn point without duplicating data imports. */
  static readonly nextLevelSpawn = DESTINY_LEVEL_SPAWN;
}
