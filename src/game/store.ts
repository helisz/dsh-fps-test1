import {
  ALL_WEAPON_ORDER,
  DEFAULT_MATCH_CONFIG,
  DEFAULT_SETTINGS,
  VITALS_CONFIG,
  WEAPONS,
  reserveAmmoFor,
} from './config';
import { DEFAULT_TDM_CLASS, TDM_CLASSES, getClassPrimary } from './classes';
import type { GameEvent, GameSnapshot, WeaponId, WeaponSlotHud } from './types';

export function buildWeaponSlots(
  mags: Record<string, number>,
  reserveAmmo: Record<string, number>,
  active: string,
  order: readonly WeaponId[] = TDM_CLASSES[DEFAULT_TDM_CLASS].guns,
): WeaponSlotHud[] {
  return order.map((id) => ({
    id,
    name: WEAPONS[id].name,
    shortName: WEAPONS[id].shortName,
    mag: mags[id] ?? WEAPONS[id].magSize,
    reserveAmmo: reserveAmmo[id] ?? reserveAmmoFor(id),
    active: id === active,
  }));
}

export function createInitialSnapshot(): GameSnapshot {
  const classId = DEFAULT_MATCH_CONFIG.playerClass;
  const classDef = TDM_CLASSES[classId];
  const primary = getClassPrimary(classId);
  const mags = Object.fromEntries(ALL_WEAPON_ORDER.map((id) => [id, WEAPONS[id].magSize])) as Record<
    WeaponId,
    number
  >;
  const reserves = Object.fromEntries(ALL_WEAPON_ORDER.map((id) => [id, reserveAmmoFor(id)])) as Record<
    WeaponId,
    number
  >;
  return {
    phase: 'menu',
    mapId: DEFAULT_MATCH_CONFIG.mapId,
    viewYaw: 0,
    pauseReason: '',
    blueScore: 0,
    redScore: 0,
    scoreLimit: DEFAULT_MATCH_CONFIG.scoreLimit,
    timeLeft: DEFAULT_MATCH_CONFIG.timeLimit,
    countdown: 0,
    teamBlueSize: DEFAULT_MATCH_CONFIG.blueSize,
    teamRedSize: DEFAULT_MATCH_CONFIG.redSize,
    player: {
      health: VITALS_CONFIG.tdm.maxHealth,
      maxHealth: VITALS_CONFIG.tdm.maxHealth,
      shield: VITALS_CONFIG.tdm.maxShield,
      maxShield: VITALS_CONFIG.tdm.maxShield,
      danger: false,
      alive: true,
      respawnIn: 0,
      killerName: '',
      killerWeapon: null,
      killerHeadshot: false,
      weaponId: primary,
      ammo: mags[primary],
      magSize: WEAPONS[primary].magSize,
      reserveAmmo: reserves[primary],
      reloading: false,
      reloadProgress: 0,
      adsProgress: 0,
      scoped: false,
      spreadPx: 8,
      switching: false,
      classId,
      pendingClassId: classId,
      throwableId: classDef.throwableId,
      throwableCount: classDef.throwableCount,
      throwableMax: classDef.throwableCount,
      skillId: classDef.skillId,
      skillCooldown: 0,
      skillCooldownTotal: classDef.skillCooldown,
    },
    weapons: buildWeaponSlots(mags, reserves, primary),
    flash: null,
    radar: [],
    feed: [],
    scoreRows: [],
    result: null,
    debugColliders: false,
    fps: 0,
  };
}

type SnapshotListener = () => void;
type EventListener = (event: GameEvent) => void;

export class GameStore {
  private snapshot: GameSnapshot = createInitialSnapshot();
  private snapshotListeners = new Set<SnapshotListener>();
  private eventListeners = new Set<EventListener>();
  private pendingEvents: GameEvent[] = [];

  getSnapshot = (): GameSnapshot => this.snapshot;

  subscribe = (listener: SnapshotListener): (() => void) => {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  };

  setSnapshot = (snapshot: GameSnapshot): void => {
    this.snapshot = snapshot;
    for (const listener of this.snapshotListeners) listener();
  };

  subscribeEvents = (listener: EventListener): (() => void) => {
    this.eventListeners.add(listener);
    // A match-start banner may fire before the HUD has mounted. Replay any buffered events.
    if (this.pendingEvents.length > 0) {
      const queued = this.pendingEvents;
      this.pendingEvents = [];
      for (const event of queued) listener(event);
    }
    return () => {
      this.eventListeners.delete(listener);
    };
  };

  emit = (event: GameEvent): void => {
    if (this.eventListeners.size === 0) {
      this.pendingEvents.push(event);
      if (this.pendingEvents.length > 12) this.pendingEvents.shift();
      return;
    }
    for (const listener of this.eventListeners) listener(event);
  };

  clearPendingEvents = (): void => {
    this.pendingEvents = [];
  };
}

export function snapshotSummary(snapshot: GameSnapshot): {
  blue: number;
  red: number;
  bots: number;
} {
  return {
    blue: snapshot.teamBlueSize,
    red: snapshot.teamRedSize,
    bots: Math.max(0, snapshot.teamBlueSize + snapshot.teamRedSize - 1),
  };
}

export { DEFAULT_SETTINGS };
