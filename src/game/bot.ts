import * as THREE from 'three';
import type { Game } from './Game';
import {
  BOT_EYE_HEIGHT,
  BOT_RADIUS,
  BOT_WALK_SPEED,
  DIFFICULTIES,
  PLAYER_GRAVITY,
  PLAYER_JUMP_HEIGHT,
  PLAYER_JUMP_VELOCITY,
  RESPAWN_TIME,
  SPAWN_PROTECTION_TIME,
  VITALS_CONFIG,
  WEAPONS,
} from './config';
import { angleDelta } from './physics';
import { DESTINY_ENEMY_AGGRESSION } from './destiny/destinyData';
import { VitalsSystem } from '../systems/VitalsSystem';
import { TDM_CLASSES, getClassPrimary } from './classes';
import type {
  BotLane,
  Combatant,
  DifficultyDef,
  NavPoint,
  SkillId,
  Team,
  TdmClassId,
  ThrowableId,
  WeaponDef,
  WeaponId,
} from './types';
import type { BotAnimEvent, BotRig } from './characterModel';
import type { CharacterVariant } from './exigentCharacter';
import { createBotRig } from './characterModel';

type BotMode = 'advance' | 'investigate' | 'chase' | 'strafe' | 'hold';

interface AdvanceGoal {
  x: number;
  z: number;
}

const LAST_SEEN_MEMORY = 2.7;
// Scratch vectors reused by per-tick bot vision checks (avoids per-frame GC churn).
const _botEyeScratch = new THREE.Vector3();
const _botChestScratch = new THREE.Vector3();
const _botHeadScratch = new THREE.Vector3();
/** Bots pick their one class action a few seconds after spawning (never immediately). */
const BOT_ACTION_DELAY_MIN = 2.5;
const BOT_ACTION_DELAY_MAX = 6.5;

export class Bot implements Combatant {
  readonly game: Game;
  readonly id: string;
  readonly name: string;
  readonly team: Team;
  readonly isPlayer = false;
  readonly destinyEnemy: boolean;
  weaponId: WeaponId;
  def: WeaponDef;
  classId: TdmClassId;
  throwableId: ThrowableId;
  skillId: SkillId;
  readonly lane: BotLane;
  readonly characterVariant: CharacterVariant;
  rig: BotRig;
  readonly vitals: VitalsSystem;
  private homeX: number;
  private homeZ: number;

  x: number;
  y = 0;
  z: number;
  yaw: number;
  get health(): number {
    return this.vitals.health;
  }

  get shield(): number {
    return this.vitals.shield;
  }

  get maxHealth(): number {
    return this.vitals.maxHealth;
  }

  get maxShield(): number {
    return this.vitals.maxShield;
  }

  alive = true;
  private holoHighlight = 0;
  respawnAt = 0;
  /** TDM spawn protection: hits are absorbed without damage while `game.time < protectedUntil`. */
  protectedUntil = 0;

  // Class abilities.
  throwableCount: number;
  skillReadyAt = 0;
  /** Flashbang blind window; no targeting or firing while now < blindUntil. */
  blindUntil = 0;
  private classActionKind: 'throwable' | 'skill' | null = null;
  private classActionAt = 0;

  // Weapon state.
  mag: number;
  reloading = false;
  reloadStart = 0;
  reloadUntil = 0;
  private nextShotAt = 0;
  private reactionUntil = 0;
  private burstRemaining = 0;
  private burstPauseUntil = 0;
  /** Sustained-fire suppression (0..1): builds on consecutive hits and degrades bot accuracy. */
  private suppression = 0;
  private suppressionHoldUntil = 0;
  private recentHitCount = 0;
  private lastHitAt = -999;

  // Target state.
  private targetActor: Combatant | null = null;
  targetId: string | null = null;
  private targetVisible = false;
  private lastSeenTime = -999;
  private lastSeenX = 0;
  private lastSeenZ = 0;
  private nextThinkAt = 0;

  // Navigation & jump state.
  private mode: BotMode = 'advance';
  private path: NavPoint[] | null = null;
  private pathIndex = 0;
  private advanceGoal: AdvanceGoal | null = null;
  private arrivedAtGoal = false;
  private holdUntil = 0;
  private nextPathRefreshAt = 0;
  private strafeDir = 1;
  private strafeDepthDir = 0;
  private strafeUntil = 0;
  private strafePauseUntil = 0;
  private zigzagPhase: number;
  private speedRatio = 0;
  private velY = 0;
  private airborne = false;
  private nextJumpAt = 0;
  private nextObstacleJumpAt = 0;
  private jumpWindupKind: 'obstacle' | 'tactical' | null = null;
  private jumpWindupAt = 0;
  private rigAccum = 0;
  private stuckTime = 0;
  private scanSeed: number;

  constructor(
    game: Game,
    id: string,
    name: string,
    team: Team,
    weaponId: WeaponId,
    lane: BotLane,
    spawn: { x: number; z: number },
    yaw: number,
    classId: TdmClassId,
    destinyEnemy = false,
  ) {
    this.game = game;
    this.id = id;
    this.name = name;
    this.team = team;
    this.weaponId = weaponId;
    this.def = WEAPONS[weaponId];
    this.classId = classId;
    this.destinyEnemy = destinyEnemy;
    // de-castle uses the knight armor character; every other mode keeps the standard Exigent model.
    this.characterVariant = !destinyEnemy && game.world.mapId === 'de-castle' ? 'castle' : 'exigent';
    const classDef = TDM_CLASSES[classId];
    this.throwableId = classDef.throwableId;
    this.throwableCount = destinyEnemy ? 0 : classDef.throwableCount;
    this.skillId = classDef.skillId;
    this.lane = lane;
    this.mag = this.def.magSize;
    this.x = spawn.x;
    this.z = spawn.z;
    this.vitals = new VitalsSystem(VITALS_CONFIG.tdm, VITALS_CONFIG.regen);
    this.homeX = spawn.x;
    this.homeZ = spawn.z;
    this.y = game.world.groundHeight(spawn.x, spawn.z);
    this.yaw = yaw;
    this.scanSeed = Math.random() * 10;
    this.zigzagPhase = Math.random() * Math.PI * 2;
    this.rig = createBotRig(team, weaponId, !destinyEnemy, this.characterVariant);
    this.bindRigEvents();
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    game.world.scene.add(this.rig.root);
    this.nextThinkAt = game.time + 0.05 + Math.random() * 0.12;
    this.protectedUntil = game.time + SPAWN_PROTECTION_TIME;
    if (!destinyEnemy) this.scheduleClassAction(game.time);
  }

  private bindRigEvents(): void {
    this.rig.onEvent = (event) => this.handleAnimEvent(event);
  }

  private rigHasExigentVisual(): boolean {
    return !!this.rig.root.getObjectByProperty('isSkinnedMesh', true);
  }

  /** Smoothly enable/disable the holosight edge highlight on this bot. */
  updateHoloHighlight(active: boolean, strength: number, dt: number): void {
    const target = active ? Math.max(0, Math.min(1, strength)) : 0;
    const rate = target > this.holoHighlight ? 16 : 10;
    this.holoHighlight += (target - this.holoHighlight) * (1 - Math.exp(-rate * dt));
    if (!active && this.holoHighlight < 0.004) this.holoHighlight = 0;
    this.rig.setHoloHighlight(this.holoHighlight);
  }

  clearHoloHighlight(): void {
    this.holoHighlight = 0;
    this.rig.setHoloHighlight(0);
  }

  /** Swap a procedural fallback rig for the Exigent GLB once it finishes loading. */
  refreshExigentVisual(): void {
    if (this.destinyEnemy || this.rigHasExigentVisual()) return;
    this.rig.root.parent?.remove(this.rig.root);
    this.rig = createBotRig(this.team, this.weaponId, true, this.characterVariant);
    this.bindRigEvents();
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.game.world.scene.add(this.rig.root);
    this.rig.setHoloHighlight(this.holoHighlight);
  }

  private handleAnimEvent(event: BotAnimEvent): void {
    if (!this.alive) return;
    if (event === 'footstep') {
      this.game.audio.footstep(
        false,
        this.game.world.surfaceAt(this.x, this.z, this.y),
        { x: this.x, y: this.y + 0.1, z: this.z },
        0.9,
      );
      return;
    }
    const kind =
      event === 'reloadOut'
        ? 'magOut'
        : event === 'reloadIn'
          ? 'magIn'
          : event === 'reloadRack'
            ? 'rack'
            : event;
    this.game.audio.botMech(kind, this.weaponId, {
      x: this.x,
      y: this.y + 1.0,
      z: this.z,
    });
  }

  /** Destiny mode: red-side grunts have level-scaled health, no shield and no regeneration. */
  configureDestinyHealth(maxHealth: number): void {
    this.vitals.configure(
      { maxHealth: Math.max(1, Math.round(maxHealth)), maxShield: 0 },
      {
        outOfCombatDelay: 999,
        shieldExtraDelay: 999,
        healthRegenPerSecond: 0,
        shieldRegenPerSecond: 0,
        dangerHealthRatio: 0.25,
      },
    );
    this.protectedUntil = 0;
    this.mag = this.def.magSize;
    this.reloading = false;
  }

  /** Enemy bots scale with the selected match difficulty; allied bots stay balanced at Normal. */
  get difficultyDef(): DifficultyDef {
    return this.team !== this.game.player.team ? this.game.difficultyDef : DIFFICULTIES.normal;
  }

  get isSniper(): boolean {
    return this.weaponId === 'sniper';
  }

  /** Movement aggression uses the selected match difficulty for the opposing team. */
  private get aggression(): number {
    return this.team !== this.game.player.team
      ? this.game.difficultyDef.erraticStrength
      : DIFFICULTIES.normal.erraticStrength;
  }

  dispose(): void {
    this.rig.root.parent?.remove(this.rig.root);
    // Shared materials and cached merged geometries stay alive for the next match.
    this.rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    });
  }

  /** Swap class and weapon model while keeping the same bot entity. */
  private applyClass(classId: TdmClassId): void {
    const classDef = TDM_CLASSES[classId];
    const weaponId = getClassPrimary(classId);
    if (this.classId === classId && this.weaponId === weaponId) return;
    this.classId = classId;
    this.throwableId = classDef.throwableId;
    this.skillId = classDef.skillId;
    this.weaponId = weaponId;
    this.def = WEAPONS[weaponId];
    this.rig.root.parent?.remove(this.rig.root);
    this.rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    });
    this.rig = createBotRig(this.team, weaponId, !this.destinyEnemy, this.characterVariant);
    this.bindRigEvents();
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.game.world.scene.add(this.rig.root);
    this.rig.setHoloHighlight(this.holoHighlight);
  }

  /** Called by the game on respawn; a new random class is chosen by Game. */
  respawn(spawn: { x: number; z: number }, yaw: number, classId: TdmClassId = this.classId): void {
    this.x = spawn.x;
    this.z = spawn.z;
    this.homeX = spawn.x;
    this.homeZ = spawn.z;
    this.y = this.game.world.groundHeight(spawn.x, spawn.z);
    this.yaw = yaw;
    this.applyClass(classId);
    this.vitals.resetFull();
    this.alive = true;
    if (!this.destinyEnemy && !this.rigHasExigentVisual()) this.refreshExigentVisual();
    this.respawnAt = 0;
    this.protectedUntil = this.game.time + SPAWN_PROTECTION_TIME;
    this.throwableCount = TDM_CLASSES[this.classId].throwableCount;
    this.skillReadyAt = this.game.time;
    this.blindUntil = 0;
    this.classActionKind = null;
    this.classActionAt = 0;
    this.mag = this.def.magSize;
    this.reloading = false;
    this.reloadStart = 0;
    this.reloadUntil = 0;
    this.nextShotAt = this.game.time + 0.35;
    this.reactionUntil = 0;
    this.burstRemaining = 0;
    this.burstPauseUntil = 0;
    this.targetActor = null;
    this.targetId = null;
    this.targetVisible = false;
    this.lastSeenTime = -999;
    this.path = null;
    this.pathIndex = 0;
    this.advanceGoal = null;
    this.arrivedAtGoal = false;
    this.holdUntil = 0;
    this.mode = 'advance';
    this.nextThinkAt = this.game.time + 0.12 + Math.random() * 0.15;
    this.stuckTime = 0;
    this.speedRatio = 0;
    this.velY = 0;
    this.airborne = false;
    this.nextJumpAt = this.game.time + 2.5 + Math.random() * 3.0;
    this.nextObstacleJumpAt = 0;
    this.jumpWindupKind = null;
    this.jumpWindupAt = 0;
    this.rigAccum = 0;
    this.nextPathRefreshAt = 0;
    this.suppression = 0;
    this.suppressionHoldUntil = 0;
    this.recentHitCount = 0;
    this.lastHitAt = -999;
    this.rig.reset();
    this.rig.root.visible = true;
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.scheduleClassAction(this.game.time);
  }

  /** Spread multiplier applied in fireBotShot: rises sharply when taking consecutive hits. */
  getSuppressionPenalty(): number {
    return 1 + this.suppression * 1.9;
  }

  private recordSuppression(headshot: boolean, strength = 1): void {
    const now = this.game.time;
    if (now - this.lastHitAt < 1.35) {
      this.recentHitCount = Math.min(6, this.recentHitCount + 1);
    } else {
      this.recentHitCount = 1;
    }
    this.lastHitAt = now;
    const baseGain = (headshot ? 0.42 : 0.22) * Math.max(0.7, Math.min(1.5, strength));
    const comboGain = Math.max(0, this.recentHitCount - 1) * 0.11;
    this.suppression = Math.min(1, this.suppression + baseGain + comboGain);
    this.suppressionHoldUntil = Math.max(this.suppressionHoldUntil, now + 0.7);
    // Brief aim disruption on consecutive hits so sustained fire suppresses return shots.
    if (this.recentHitCount >= 2 || headshot) {
      this.nextShotAt = Math.max(this.nextShotAt, now + (headshot ? 0.14 : 0.07));
    }
  }

  /** Plays a direction-aware hit flinch when struck by non-lethal damage. */
  flinch(headshot = false, fromDirection?: { x: number; z: number }, strength = 1): void {
    if (!this.alive) return;
    this.recordSuppression(headshot, strength);
    let side = 0;
    let front = 1;
    if (fromDirection) {
      const len = Math.hypot(fromDirection.x, fromDirection.z) || 1;
      // Source direction points from the victim back toward the shooter.
      const sx = -fromDirection.x / len;
      const sz = -fromDirection.z / len;
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      side = Math.max(-1, Math.min(1, sx * rightX + sz * rightZ));
      front = Math.max(-1, Math.min(1, sx * forwardX + sz * forwardZ));
    }
    this.rig.triggerFlinch(headshot, side, front, strength);
  }

  /** Direction-aware shield hit reaction: white flash + shoulder shock + braces. */
  shieldHit(fromDirection?: { x: number; z: number }): void {
    if (!this.alive) return;
    this.recordSuppression(false, 0.85);
    let side = 0;
    let front = 1;
    if (fromDirection) {
      const len = Math.hypot(fromDirection.x, fromDirection.z) || 1;
      const sx = -fromDirection.x / len;
      const sz = -fromDirection.z / len;
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      side = Math.max(-1, Math.min(1, sx * rightX + sz * rightZ));
      front = Math.max(-1, Math.min(1, sx * forwardX + sz * forwardZ));
    }
    this.rig.triggerShieldHit(side, front);
  }

  /** Brief full-body white flash when a protected spawn absorbs a hit. */
  flashProtected(): void {
    if (!this.alive) return;
    this.rig.triggerShieldFlash();
  }

  /** Called by the game once health reaches zero. */
  die(fromDirection?: { x: number; z: number }): void {
    this.alive = false;
    this.respawnAt = this.game.time + (this.destinyEnemy ? 2.6 : RESPAWN_TIME);
    this.targetVisible = false;
    this.burstRemaining = 0;
    this.blindUntil = 0;
    this.suppression = 0;
    this.suppressionHoldUntil = 0;
    this.recentHitCount = 0;
    this.classActionKind = null;
    this.classActionAt = 0;
    this.jumpWindupKind = null;
    this.jumpWindupAt = 0;
    let sign = Math.random() > 0.5 ? 1 : -1;
    let side = (Math.random() * 2 - 1) * 0.5;
    let front = 0;
    if (fromDirection) {
      const len = Math.hypot(fromDirection.x, fromDirection.z) || 1;
      const dx = fromDirection.x / len;
      const dz = fromDirection.z / len;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      // Fall away from the shot using the local forward vector.
      const dot = fx * dx + fz * dz;
      sign = dot >= 0 ? -1 : 1;
      // Source side/front in local space for a directional collapse.
      side = Math.max(-1, Math.min(1, -(dx * rx + dz * rz)));
      front = Math.max(-1, Math.min(1, -(dx * fx + dz * fz)));
    }
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.rig.startDeath(sign, side, front);
  }

  get eyePosition(): THREE.Vector3 {
    return new THREE.Vector3(this.x, this.y + BOT_EYE_HEIGHT, this.z);
  }

  getAimChest(): THREE.Vector3 {
    return new THREE.Vector3(this.x, this.y + 1.06, this.z);
  }

  getHeadPosition(): THREE.Vector3 {
    return new THREE.Vector3(this.x, this.y + 1.6, this.z);
  }

  getMuzzlePosition(): THREE.Vector3 {
    const muzzle = this.rig.gun.userData.muzzle as THREE.Object3D | undefined;
    if (muzzle) {
      muzzle.updateWorldMatrix(true, false);
      const v = new THREE.Vector3();
      muzzle.getWorldPosition(v);
      return v;
    }
    return new THREE.Vector3(this.x, this.y + 1.1, this.z);
  }

  private canSee(target: Combatant): boolean {
    if (!target.alive) return false;
    // Give the human a beat to read the HUD before the bots start trading shots.
    if (this.game.time < this.game.botAggroAt) return false;
    const diff = this.difficultyDef;
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const dist = Math.hypot(dx, dz);
    const sight = Math.min(this.isSniper ? diff.sniperSightRange : diff.sightRange, this.def.range + 4);
    if (dist > sight) return false;
    if (dist < 0.65) return true;
    _botEyeScratch.set(this.x, this.y + BOT_EYE_HEIGHT, this.z);
    _botChestScratch.set(target.x, target.y + 1.12, target.z);
    if (this.game.world.lineBlocked(_botEyeScratch, _botChestScratch)) return false;
    // Also allow spotting someone whose head is peeking over a low crate.
    _botHeadScratch.set(target.x, target.y + 1.58, target.z);
    return !this.game.world.lineBlocked(_botEyeScratch, _botHeadScratch);
  }

  private chooseTarget(now: number): void {
    const current = this.targetActor;
    let chosen: Combatant | null = null;

    if (current && current.alive) {
      if (this.canSee(current)) {
        chosen = current;
      } else if (this.targetVisible) {
        // The target just slipped behind cover: remember where it was.
        this.lastSeenTime = now;
        this.lastSeenX = current.x;
        this.lastSeenZ = current.z;
      }
    }

    if (!chosen) {
      let bestVisible: Combatant | null = null;
      let bestScore = Infinity;
      // Iterate player + bots directly instead of allocating a filtered array every think.
      const bots = this.game.bots;
      for (let i = -1; i < bots.length; i++) {
        const enemy: Combatant = i < 0 ? this.game.player : bots[i];
        if (!enemy || !enemy.alive || enemy.team === this.team || enemy.id === this.id) continue;
        if (!this.canSee(enemy)) continue;
        const d = Math.hypot(enemy.x - this.x, enemy.z - this.z);
        if (d < bestScore) {
          bestScore = d;
          bestVisible = enemy;
        }
      }
      if (bestVisible) {
        chosen = bestVisible;
      }
    }

    const previousId = this.targetId;
    const wasVisible = this.targetVisible;

    if (chosen) {
      if (chosen.id !== previousId) {
        this.targetId = chosen.id;
        this.reactionUntil = now + (this.isSniper ? 0.1 : 0) + this.randomReaction();
        this.burstRemaining = 0;
        this.burstPauseUntil = now + 0.2;
      } else if (!wasVisible) {
        // Reacquired the same target after losing it: not a full new reaction.
        this.reactionUntil = Math.max(this.reactionUntil, now + this.randomReaction() * 0.55);
        this.burstRemaining = 0;
      }
      this.targetActor = chosen;
      this.targetVisible = true;
      this.lastSeenTime = now;
      this.lastSeenX = chosen.x;
      this.lastSeenZ = chosen.z;
    } else {
      this.targetActor = current && current.alive ? current : null;
      this.targetVisible = false;
      if (current && !current.alive) {
        this.targetId = null;
        this.targetActor = null;
        this.lastSeenTime = -999;
      }
      if (current && now - this.lastSeenTime > LAST_SEEN_MEMORY) {
        // Forgotten; free to pick someone else next think.
        this.targetId = null;
        this.targetActor = null;
      }
    }
  }

  private randomReaction(): number {
    const diff = this.difficultyDef;
    const base = diff.reactionMin + Math.random() * (diff.reactionMax - diff.reactionMin);
    return base * (this.destinyEnemy ? DESTINY_ENEMY_AGGRESSION.reactionMult : 1);
  }

  private nextAdvanceHold(now: number): number {
    const aggression = this.aggression;
    const base = this.isSniper ? 0.9 + Math.random() * 1.1 : 0.28 + Math.random() * 0.55;
    return now + base * (1 - 0.4 * aggression);
  }

  private pickAdvanceGoal(now: number): void {
    const nav = this.game.world.nav;
    const { minX, maxX, minZ: z1, maxZ: z2 } = this.game.world.pickBotGoalRect(
      this.team,
      this.lane,
      this.isSniper,
    );
    const cur = this.advanceGoal;
    const aggression = this.aggression;
    let best: { x: number; z: number } | null = null;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 8; attempt++) {
      const p = nav.randomPointInRect(minX, maxX, z1, z2);
      if (!p) continue;
      if (cur && Math.hypot(p.x - cur.x, p.z - cur.z) < 3) continue;
      if (Math.hypot(p.x - this.x, p.z - this.z) < 2) continue;
      const depth = Math.hypot(p.x - this.homeX, p.z - this.homeZ);
      const novelty = cur ? Math.hypot(p.x - cur.x, p.z - cur.z) : 0;
      const score = depth + novelty * (0.2 + 0.4 * aggression) + Math.random() * (2.2 - 1.4 * aggression);
      if (score > bestScore) {
        best = p;
        bestScore = score;
      }
    }
    if (best) {
      this.advanceGoal = { x: best.x, z: best.z };
      this.planPathTo(best.x, best.z, now);
      return;
    }
    const fallback = nav.randomPointInRect(-27, 27, -17, 17);
    if (fallback) {
      this.advanceGoal = { x: fallback.x, z: fallback.z };
      this.planPathTo(fallback.x, fallback.z, now);
    } else {
      this.advanceGoal = { x: this.x, z: this.z };
      this.path = null;
    }
  }

  private planPathTo(x: number, z: number, now: number): void {
    this.path = this.game.world.nav.findPath(this.x, this.z, x, z);
    this.pathIndex = 0;
    this.nextPathRefreshAt = now + 0.65;
    this.stuckTime = 0;
  }

  private startReload(now: number): void {
    if (this.reloading) return;
    this.reloading = true;
    this.reloadUntil = now + this.def.reloadTime;
    this.burstRemaining = 0;
  }

  private think(now: number): void {
    this.chooseTarget(now);

    if (!this.reloading && this.mag <= 0) {
      this.startReload(now);
    }

    const target = this.targetActor;
    if (this.targetVisible && target) {
      const dist = Math.hypot(target.x - this.x, target.z - this.z);
      const chaseThreshold = this.def.botRangeMax + (this.isSniper ? 6 : 2);
      if (dist > chaseThreshold) {
        this.mode = 'chase';
        this.arrivedAtGoal = false;
        this.advanceGoal = null;
        if (!this.path || now >= this.nextPathRefreshAt) {
          this.planPathTo(target.x, target.z, now);
        }
      } else if (this.isSniper) {
        this.mode = 'hold';
        this.path = null;
        this.advanceGoal = null;
        const diff = this.difficultyDef;
        if (diff.erraticStrength > 0.5 && now >= this.strafeUntil) {
          this.strafeDir = Math.random() > 0.5 ? 1 : -1;
          this.strafeUntil = now + diff.strafeSwitchMin + Math.random() * (diff.strafeSwitchMax - diff.strafeSwitchMin);
        }
      } else {
        const wasStrafe = this.mode === 'strafe';
        this.mode = 'strafe';
        this.path = null;
        this.advanceGoal = null;
        const diff = this.difficultyDef;
        const aggression = this.aggression;
        if (!wasStrafe) {
          // Start an engagement by closing distance instead of settling in place.
          this.strafeDepthDir = 1;
          this.strafeUntil = 0;
        }
        if (now >= this.strafeUntil) {
          // On higher difficulties, flip direction aggressively and push diagonally toward the target.
          const flipChance = 0.5 + diff.erraticStrength * 0.38;
          this.strafeDir = Math.random() < flipChance ? -this.strafeDir : this.strafeDir;
          const forwardChance = 0.45 + 0.35 * aggression;
          const backChance = 0.12 * (1 - aggression);
          const roll = Math.random();
          this.strafeDepthDir = roll < forwardChance ? 1 : roll < forwardChance + backChance ? -1 : 0;
          if (Math.random() < 0.28 * diff.erraticStrength) {
            this.strafePauseUntil = now + 0.08 + Math.random() * 0.12;
          }
          this.strafeUntil = now + diff.strafeSwitchMin + Math.random() * (diff.strafeSwitchMax - diff.strafeSwitchMin);
        }
      }
      return;
    }

    // No visible target.
    this.burstRemaining = 0;
    if (this.mode === 'strafe' || this.mode === 'hold' || this.mode === 'chase') {
      this.mode = 'advance';
      this.path = null;
      this.advanceGoal = null;
      this.arrivedAtGoal = false;
    }

    if (
      this.targetId &&
      this.lastSeenTime > now - LAST_SEEN_MEMORY &&
      (Math.abs(this.lastSeenX - this.x) > 0.8 || Math.abs(this.lastSeenZ - this.z) > 0.8)
    ) {
      this.mode = 'investigate';
      const movedGoal =
        !this.advanceGoal ||
        Math.hypot(this.advanceGoal.x - this.lastSeenX, this.advanceGoal.z - this.lastSeenZ) > 1.0;
      this.arrivedAtGoal = false;
      if (!this.path || movedGoal || now >= this.nextPathRefreshAt) {
        this.advanceGoal = { x: this.lastSeenX, z: this.lastSeenZ };
        this.planPathTo(this.lastSeenX, this.lastSeenZ, now);
      }
      return;
    }

    if (this.mode === 'investigate' && this.arrivedAtGoal) {
      this.holdUntil = Math.min(this.holdUntil, now);
    }

    if (this.mode !== 'advance') {
      this.mode = 'advance';
      this.path = null;
      this.advanceGoal = null;
      this.arrivedAtGoal = false;
    }

    if (!this.advanceGoal || (this.arrivedAtGoal && now >= this.holdUntil)) {
      this.arrivedAtGoal = false;
      this.pickAdvanceGoal(now);
    } else if (!this.path && !this.arrivedAtGoal) {
      // Retry a failed plan.
      this.planPathTo(this.advanceGoal.x, this.advanceGoal.z, now);
    }
  }

  private faceYaw(targetYaw: number, dt: number, rate = 10.5): void {
    const diff = angleDelta(this.yaw, targetYaw);
    const maxStep = rate * dt;
    this.yaw += Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
  }

  private yawToFace(tx: number, tz: number): number {
    return Math.atan2(-(tx - this.x), -(tz - this.z));
  }

  /** Move toward a destination cell while respecting cover and step limits. */
  private moveToward(tx: number, tz: number, speed: number, dt: number): { moved: number; arrived: boolean } {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return { moved: 0, arrived: true };
    const step = Math.min(dist, speed * dt);
    const ux = dx / dist;
    const uz = dz / dist;
    const nx = this.x + ux * step;
    const nz = this.z + uz * step;
    const world = this.game.world;
    const resolved = world.collideMove(nx, nz, BOT_RADIUS, this.y);
    let targetX = resolved.x;
    let targetZ = resolved.z;
    let g = world.groundHeight(targetX, targetZ, this.y);
    if (g - this.y > 0.36) {
      // Can't climb here (for example a plateau edge). Try sliding on one axis.
      const rx = world.collideMove(this.x + ux * step, this.z, BOT_RADIUS, this.y);
      const rz = world.collideMove(this.x, this.z + uz * step, BOT_RADIUS, this.y);
      const gx = world.groundHeight(rx.x, this.z, this.y);
      const gz = world.groundHeight(this.x, rz.z, this.y);
      if (gx - this.y <= 0.36 && Math.hypot(rx.x - this.x, 0) > 0.002) {
        targetX = rx.x;
        targetZ = this.z;
      } else if (gz - this.y <= 0.36) {
        targetX = this.x;
        targetZ = rz.z;
      } else {
        this.maybeJumpLowCover(ux, uz, 0, step);
        return { moved: 0, arrived: false };
      }
      g = world.groundHeight(targetX, targetZ, this.y);
      if (g - this.y > 0.36) {
        this.maybeJumpLowCover(ux, uz, 0, step);
        return { moved: 0, arrived: false };
      }
    }
    const moved = Math.hypot(targetX - this.x, targetZ - this.z);
    this.x = targetX;
    this.z = targetZ;
    if (!this.airborne && g <= this.y + 0.36 && this.y - g > 0.32) {
      // Stepping off a ledge: fall smoothly under gravity instead of teleporting down.
      this.airborne = true;
      this.velY = Math.min(0, this.velY);
    } else if (!this.airborne) {
      this.y = g;
    } else if (this.y < g) {
      this.y = g;
    }
    this.maybeJumpLowCover(ux, uz, moved, step);
    return { moved, arrived: dist <= step + 0.001 };
  }

  /** Hop onto/over low cover when forward movement is blocked by a jumpable obstacle. */
  private maybeJumpLowCover(ux: number, uz: number, moved: number, step: number): void {
    if (this.airborne || this.game.time < this.nextObstacleJumpAt || this.jumpWindupKind) return;
    if (moved >= step * 0.5) return;
    const probe = BOT_RADIUS + 0.22;
    const top = this.game.world.coverTopAt(
      this.x + ux * probe,
      this.z + uz * probe,
      this.y,
      PLAYER_JUMP_HEIGHT,
    );
    if (top === null) return;
    this.jumpWindupKind = 'obstacle';
    this.jumpWindupAt = this.game.time + 0.13;
    this.rig.triggerJumpWindup();
    this.nextObstacleJumpAt = this.game.time + 1.03;
    this.nextJumpAt = Math.max(this.nextJumpAt, this.game.time + 0.73);
  }

  /** Executes a queued jump after its brief crouch anticipation finishes. */
  private launchPendingJump(now: number): void {
    const kind = this.jumpWindupKind;
    this.jumpWindupKind = null;
    if (!kind || this.airborne || !this.alive) return;
    this.airborne = true;
    this.velY = PLAYER_JUMP_VELOCITY;
    this.game.audio.jump({ x: this.x, y: this.y + 0.1, z: this.z });
    if (kind === 'obstacle') {
      this.nextObstacleJumpAt = Math.max(this.nextObstacleJumpAt, now + 0.9);
      this.nextJumpAt = Math.max(this.nextJumpAt, now + 0.6);
    }
  }

  private followPath(now: number, dt: number, speed: number): { moved: number; arrived: boolean } {
    if (!this.path || this.pathIndex >= this.path.length) {
      this.arrivedAtGoal = true;
      if (this.mode === 'advance') {
        this.holdUntil = Math.max(this.holdUntil, this.nextAdvanceHold(now));
      }
      return { moved: 0, arrived: true };
    }
    let totalMoved = 0;
    let target = this.path[this.pathIndex];
    let remainingStep = speed * dt;
    let guard = 0;
    while (guard++ < 3) {
      const d = Math.hypot(target.x - this.x, target.z - this.z);
      if (d < 0.28) {
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) {
          this.arrivedAtGoal = true;
          if (this.mode === 'advance') {
            this.holdUntil = Math.max(this.holdUntil, this.nextAdvanceHold(now));
          }
          return { moved: totalMoved, arrived: true };
        }
        target = this.path[this.pathIndex];
        continue;
      }
      const res = this.moveToward(target.x, target.z, remainingStep / Math.max(dt, 1e-4), dt);
      totalMoved += res.moved;
      if (res.moved < 0.001) break;
      if (res.arrived) {
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) {
          this.arrivedAtGoal = true;
          if (this.mode === 'advance') {
            this.holdUntil = Math.max(this.holdUntil, this.nextAdvanceHold(now));
          }
          return { moved: totalMoved, arrived: true };
        }
        target = this.path[this.pathIndex];
      }
      remainingStep = 0;
      break;
    }
    return { moved: totalMoved, arrived: false };
  }

  private updateFiring(now: number): void {
    if (now < this.blindUntil) return;
    const target = this.targetActor;
    if (!this.targetVisible || !target || !target.alive) return;
    if (this.reloading || this.mag <= 0) return;
    if (now < this.reactionUntil) return;
    if (this.mode === 'advance' || this.mode === 'investigate') return;

    const facing = angleDelta(this.yaw, this.yawToFace(target.x, target.z));
    if (Math.abs(facing) > (this.isSniper ? 0.06 : 0.16)) return;

    const mode = this.def.mode;
    if (mode === 'auto') {
      if (this.burstRemaining <= 0) {
        if (now < this.burstPauseUntil) return;
        const diff = this.difficultyDef;
        const len = this.def.botBurstMin + Math.random() * (this.def.botBurstMax - this.def.botBurstMin);
        const lenMult = diff.burstLenMult * (this.destinyEnemy ? DESTINY_ENEMY_AGGRESSION.burstLengthMult : 1);
        this.burstRemaining = Math.max(1, Math.round(len * lenMult));
      }
      if (now < this.nextShotAt) return;
      this.fireOne(now, target);
      this.burstRemaining--;
      const interval = this.def.fireInterval * this.def.botFireIntervalMult;
      this.nextShotAt = now + interval;
      if (this.burstRemaining <= 0) {
        const diff = this.difficultyDef;
        const pauseMult = diff.burstPauseMult * (this.destinyEnemy ? DESTINY_ENEMY_AGGRESSION.burstPauseMult : 1);
        this.burstPauseUntil =
          now + (this.def.botPauseMin + Math.random() * (this.def.botPauseMax - this.def.botPauseMin)) * pauseMult;
      }
    } else {
      if (now < this.nextShotAt) return;
      this.fireOne(now, target);
      const diff = this.difficultyDef;
      const pauseMult = diff.burstPauseMult * (this.destinyEnemy ? DESTINY_ENEMY_AGGRESSION.burstPauseMult : 1);
      const pause = (this.def.botPauseMin + Math.random() * (this.def.botPauseMax - this.def.botPauseMin)) * pauseMult;
      this.nextShotAt = now + Math.max(pause, this.def.fireInterval * this.def.botFireIntervalMult);
    }
  }

  private fireOne(now: number, target: Combatant): void {
    this.mag -= 1;
    this.rig.triggerFire();
    this.game.fireBotShot(this, target);
    if (this.mag <= 0) {
      // Reload on the next update, after this shot has resolved.
      this.reloading = true;
      this.reloadStart = now;
      this.reloadUntil = now + this.def.reloadTime;
      this.burstRemaining = 0;
    }
  }

  /** Pick the one random class action this life will attempt, after a short delay. */
  private scheduleClassAction(baseTime: number): void {
    this.classActionKind = this.throwableCount > 0 && Math.random() < 0.5 ? 'throwable' : 'skill';
    this.classActionAt = baseTime + BOT_ACTION_DELAY_MIN + Math.random() * (BOT_ACTION_DELAY_MAX - BOT_ACTION_DELAY_MIN);
  }

  update(dt: number): void {
    const now = this.game.time;
    if (!this.alive) {
      this.speedRatio = 0;
      const pdx = this.x - this.game.player.x;
      const pdz = this.z - this.game.player.z;
      const far = pdx * pdx + pdz * pdz > 34 * 34;
      this.rigAccum += dt;
      if (!far || this.rigAccum >= 1 / 30 - 1e-4) {
        this.rig.updateDeath(Math.min(0.1, this.rigAccum));
        this.rigAccum = 0;
      }
      return;
    }
    this.vitals.update(dt);
    if (this.suppression > 0 && now > this.suppressionHoldUntil) {
      this.suppression = Math.max(0, this.suppression - dt * 0.52);
    }
    if (this.recentHitCount > 0 && now - this.lastHitAt > 1.5) {
      this.recentHitCount = 0;
    }
    const prevYaw = this.yaw;

    if (!this.destinyEnemy && this.classActionKind && now >= this.classActionAt) {
      if (now < this.blindUntil) {
        this.classActionAt = Math.max(this.classActionAt, this.blindUntil + 0.5);
      } else {
        const kind = this.classActionKind;
        this.classActionKind = null;
        this.classActionAt = 0;
        const ok = kind === 'throwable' ? this.game.botThrowThrowable(this) : this.game.botUseSkill(this);
        if (ok) {
          if (kind === 'throwable') this.rig.triggerThrow();
          else this.rig.triggerSkill(this.skillId);
        }
        if (!ok && this.alive) this.scheduleClassAction(now + 1.2);
      }
    }

    const blinded = now < this.blindUntil;
    if (blinded) {
      this.targetActor = null;
      this.targetId = null;
      this.targetVisible = false;
      this.burstRemaining = 0;
    }

    if (this.reloading && now >= this.reloadUntil) {
      this.mag = this.def.magSize;
      this.reloading = false;
    }

    const diff = this.difficultyDef;
    if (now >= this.nextThinkAt) {
      if (!blinded) this.think(now);
      this.nextThinkAt = now + diff.thinkMin + Math.random() * (diff.thinkMax - diff.thinkMin);
    }
    if (this.jumpWindupKind && now >= this.jumpWindupAt) {
      this.launchPendingJump(now);
    }

    let speed = BOT_WALK_SPEED * diff.moveSpeedMult;
    if (this.reloading) speed *= 0.9;
    if (this.isSniper) speed *= 0.9;
    let desiredYaw: number | null = null;
    let moved = 0;
    const prevX = this.x;
    const prevZ = this.z;
    const target = this.targetActor;

    if (this.mode === 'strafe' && this.targetVisible && target) {
      // Strafe perpendicular to the target (with erratic diagonal/stutter-step dodging on higher difficulty).
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const px = -uz * this.strafeDir;
      const pz = ux * this.strafeDir;

      if (now < this.strafePauseUntil) {
        // Sudden micro-stop (counter-strafe) to throw off player tracking before snapping another burst.
        moved = 0;
        desiredYaw = this.yawToFace(target.x, target.z);
      } else {
        const aggression = this.aggression;
        const forwardWeight = 0.45 + 0.35 * aggression;
        const backWeight = 0.25 + 0.1 * aggression;
        const depthWeight =
          this.strafeDepthDir > 0 ? forwardWeight : this.strafeDepthDir < 0 ? -backWeight : 0;
        const jitter = diff.erraticStrength > 0.2 ? 0.85 + 0.3 * Math.sin(now * 9.5 + this.zigzagPhase) : 1;
        let mx = px + ux * depthWeight;
        let mz = pz + uz * depthWeight;
        const mLen = Math.hypot(mx, mz) || 1;
        mx /= mLen;
        mz /= mLen;
        const baseStrafe = this.weaponId === 'smg' ? 0.62 : 0.48;
        const strafeSpeed = speed * baseStrafe * diff.strafeSpeedMult * jitter;
        const res = this.moveToward(this.x + mx * 2.5, this.z + mz * 2.5, strafeSpeed, dt);
        moved = res.moved;
        desiredYaw = this.yawToFace(target.x, target.z);
        if (res.moved < 0.002) {
          this.strafeDir *= -1;
          this.strafeDepthDir *= -1;
          this.strafeUntil = now + Math.max(0.18, diff.strafeSwitchMin);
        }
      }
    } else if (this.mode === 'hold' && this.targetVisible && target && diff.erraticStrength > 0.5 && now < this.nextShotAt - 0.16) {
      // Hard snipers peek-strafe between shots, then stop cleanly right before pulling the trigger.
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const len = Math.hypot(dx, dz) || 1;
      const px = -(dz / len) * this.strafeDir;
      const pz = (dx / len) * this.strafeDir;
      const res = this.moveToward(this.x + px * 2.0, this.z + pz * 2.0, speed * 0.55 * diff.strafeSpeedMult, dt);
      moved = res.moved;
      desiredYaw = this.yawToFace(target.x, target.z);
      if (res.moved < 0.002) this.strafeDir *= -1;
    } else if (this.mode === 'hold' || this.mode === 'strafe') {
      desiredYaw = target ? this.yawToFace(target.x, target.z) : this.team === 'blue' ? 0 : Math.PI;
    } else if (this.path && this.path.length > 0 && !this.arrivedAtGoal) {
      const res = this.followPath(now, dt, speed);
      moved = res.moved;
      // On higher difficulties, weave laterally (zigzag) while chasing or advancing so bots are harder to line up.
      if (diff.erraticStrength > 0.3 && (this.mode === 'chase' || this.mode === 'advance') && moved > 0.001) {
        const wave = Math.sin(now * (4.2 + diff.erraticStrength * 3.4) + this.zigzagPhase);
        const sideX = Math.cos(this.yaw) * wave;
        const sideZ = -Math.sin(this.yaw) * wave;
        const weave = this.moveToward(this.x + sideX * 1.2, this.z + sideZ * 1.2, speed * 0.34 * diff.erraticStrength, dt);
        moved += weave.moved;
      }
      this.speedRatio = moved / Math.max(dt, 1e-4) / BOT_WALK_SPEED;
      if (this.path && this.pathIndex < this.path.length) {
        const nxt = this.path[this.pathIndex];
        desiredYaw = this.yawToFace(nxt.x, nxt.z);
      } else if (this.path && this.path.length > 0) {
        const last = this.path[this.pathIndex - 1] ?? this.path[this.path.length - 1];
        desiredYaw = this.yawToFace(last.x, last.z);
      }
      if (moved < 0.25 * speed * dt) {
        this.stuckTime += dt;
        if (this.stuckTime > 0.7) {
          this.stuckTime = 0;
          // Re-plan; if we're in a weird state, drop the goal.
          if (this.advanceGoal) this.planPathTo(this.advanceGoal.x, this.advanceGoal.z, now);
          else this.path = null;
          if (Math.random() < 0.35) {
            this.strafeDir *= -1;
            const nudge = this.moveToward(this.x + this.strafeDir * 0.8, this.z, 1.5, dt);
            moved = Math.max(moved, nudge.moved);
          }
        }
      } else {
        this.stuckTime = 0;
      }
    } else {
      // Standing at a goal or scanning for targets.
      this.speedRatio = 0;
      if (target && this.targetVisible) {
        desiredYaw = this.yawToFace(target.x, target.z);
      } else if (this.mode === 'investigate' || this.mode === 'advance') {
        const teamYaw = this.team === 'blue' ? 0 : Math.PI;
        desiredYaw = teamYaw + Math.sin(now * 0.7 + this.scanSeed) * 0.5;
      }
    }

    // Tactical combat hops: Easy rarely jumps, Normal hops occasionally, Hard is agile during strafe/chase.
    if (
      !this.airborne &&
      !this.jumpWindupKind &&
      !this.isSniper &&
      !blinded &&
      moved > 0.005 &&
      this.targetVisible &&
      (this.mode === 'strafe' || this.mode === 'chase') &&
      now >= this.nextJumpAt
    ) {
      const hopChance = diff.erraticStrength > 0.7 ? 0.52 : diff.erraticStrength > 0.2 ? 0.24 : 0.06;
      const baseCd = diff.erraticStrength > 0.7 ? 2.5 : diff.erraticStrength > 0.2 ? 4.8 : 9.5;
      if (Math.random() < hopChance) {
        this.jumpWindupKind = 'tactical';
        this.jumpWindupAt = now + 0.13;
        this.rig.triggerJumpWindup();
      }
      this.nextJumpAt = now + baseCd + Math.random() * 2.2;
    }

    // Vertical gravity & landing touchdown
    if (this.airborne) {
      this.velY -= PLAYER_GRAVITY * dt;
      this.y += this.velY * dt;
      const groundY = this.game.world.groundHeight(this.x, this.z, this.y);
      if (this.y <= groundY) {
        const impact = this.velY;
        this.y = groundY;
        this.velY = 0;
        this.airborne = false;
        this.rig.triggerLand(Math.min(1, Math.max(0.15, Math.abs(impact) / 8)));
        this.game.audio.land(Math.min(1, Math.abs(impact) / 8), {
          x: this.x,
          y: this.y + 0.05,
          z: this.z,
        });
      }
    }

    if (this.targetVisible && target && (this.mode === 'strafe' || this.mode === 'hold' || this.mode === 'chase')) {
      desiredYaw = this.yawToFace(target.x, target.z);
    }
    if (desiredYaw !== null) {
      this.faceYaw(desiredYaw, dt, this.isSniper ? diff.turnRate * 0.8 : diff.turnRate);
    }

    this.updateFiring(now);

    if (!this.targetVisible) {
      this.burstRemaining = 0;
    }

    this.speedRatio = moved > 0 ? Math.min(1, moved / Math.max(dt, 1e-4) / BOT_WALK_SPEED) : 0;

    // Local movement decomposition drives speed-matched gait, strafe gait and turns.
    const dispX = this.x - prevX;
    const dispZ = this.z - prevZ;
    const dtSafe = Math.max(dt, 1e-4);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const latSpeed = (dispX * rightX + dispZ * rightZ) / dtSafe;
    const fwdSpeed = (dispX * forwardX + dispZ * forwardZ) / dtSafe;
    const groundSpeed = Math.hypot(latSpeed, fwdSpeed);
    const strafeRatio = Math.max(-1, Math.min(1, latSpeed / BOT_WALK_SPEED));
    const forwardRatio = Math.max(-1.15, Math.min(1.15, fwdSpeed / BOT_WALK_SPEED));
    const yawDelta = Math.atan2(Math.sin(this.yaw - prevYaw), Math.cos(this.yaw - prevYaw));
    const turnRate = dt > 1e-4 ? yawDelta / dt : 0;
    let aimYaw = 0;
    if (this.targetVisible && target && target.alive) {
      const targetYaw = this.yawToFace(target.x, target.z);
      aimYaw = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
    }

    // Elevation pitch toward visible target
    let aimPitch = 0;
    if (this.targetVisible && target && target.alive) {
      const horiz = Math.max(0.5, Math.hypot(target.x - this.x, target.z - this.z));
      aimPitch = Math.atan2((target.y + 1.15) - (this.y + 1.25), horiz);
    }

    const reloadProgress = this.reloading
      ? Math.max(0, Math.min(1, (now - this.reloadStart) / Math.max(0.1, this.reloadUntil - this.reloadStart)))
      : 0;

    // Rig animation LOD: distant BOTs animate at ~30 Hz while physics/AI keep full rate.
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.rigAccum += dt;
    const pdx = this.x - this.game.player.x;
    const pdz = this.z - this.game.player.z;
    const farFromPlayer = pdx * pdx + pdz * pdz > 30 * 30;
    if (farFromPlayer && this.rigAccum < 1 / 30 - 1e-4) return;
    const rigDt = Math.min(0.1, farFromPlayer ? this.rigAccum : dt);
    this.rigAccum = 0;

    // Sample ground under each foot + ahead/behind for slope-aligned foot lock.
    const world = this.game.world;
    const sampleGround = (ox: number, oz: number) => {
      const h = world.groundHeight(this.x + ox, this.z + oz, this.y) - this.y;
      return Math.max(-0.45, Math.min(0.45, h));
    };
    const groundLeft = this.airborne ? 0 : sampleGround(-rightX * 0.18, -rightZ * 0.18);
    const groundRight = this.airborne ? 0 : sampleGround(rightX * 0.18, rightZ * 0.18);
    const groundFront = this.airborne ? 0 : sampleGround(forwardX * 0.3, forwardZ * 0.3);
    const groundBack = this.airborne ? 0 : sampleGround(-forwardX * 0.3, -forwardZ * 0.3);

    this.rig.update(rigDt, {
      speedRatio: this.speedRatio,
      speed: groundSpeed,
      forwardRatio,
      strafeRatio,
      airborne: this.airborne,
      velY: this.velY,
      aiming: this.targetVisible && !!target,
      aimPitch,
      aimYaw,
      turnRate,
      reloading: this.reloading,
      reloadProgress,
      blinded: now < this.blindUntil,
      classId: this.classId,
      healthRatio: this.vitals.health / Math.max(1, this.vitals.maxHealth),
      groundLeft,
      groundRight,
      groundFront,
      groundBack,
    });
  }
}
