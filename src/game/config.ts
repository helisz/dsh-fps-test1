import type {
  AppPreferences,
  Difficulty,
  DifficultyDef,
  GameSettings,
  MapId,
  MatchConfig,
  ResolvedGraphicsOptions,
  ResolvedGraphicsQuality,
  ShadowQuality,
  Team,
  TdmClassId,
  TriToggle,
  WeaponDef,
  WeaponId,
  DestinyWeaponId,
} from './types';
import type { VitalsConfig } from '../systems/VitalsSystem';
import { DEFAULT_TDM_CLASS } from './classes';

export const GAME_TITLE = 'FROSTBITE';
export const GAME_SUBTITLE = 'ICE ARENA';

export interface MapMeta {
  id: MapId;
  name: string;
  tag: string;
  blurb: string;
  size: string;
  mode: 'tdm' | 'zombie' | 'destiny';
}

export const MAPS: readonly MapMeta[] = [
  {
    id: 'ice-arena',
    name: 'Ice Arena',
    tag: 'Symmetrical · 3 lanes',
    blurb: 'A frozen rink funnels every fight around its central fountain.',
    size: '60×40m',
    mode: 'tdm',
  },
  {
    id: 'shipment',
    name: 'Shipment',
    tag: 'Compact · 4-container core',
    blurb: 'A tight shipping-container arena built around a central four-container cross.',
    size: '40×40m',
    mode: 'tdm',
  },
  {
    id: 'italian-town',
    name: 'Italian Town',
    tag: 'Asymmetric · Coastal',
    blurb: 'A wide sunlit piazza connects the harbor quay to the castle ramps.',
    size: '72×48m',
    mode: 'tdm',
  },
  {
    id: 'de-castle',
    name: 'Castle Defense',
    tag: 'Asymmetric · Castle',
    blurb: 'A dry-moated stone castle links a vaulted B hall to a well courtyard and A-site ramparts.',
    size: '50×50m',
    mode: 'tdm',
  },
  {
    id: 'spooky-house',
    name: 'Spooky House',
    tag: 'Zombie survival · Solo',
    blurb: 'A dark manor hides narrow rooms, boarded windows and blind corners.',
    size: '24×18m',
    mode: 'zombie',
  },
  {
    id: 'destiny-arena',
    name: 'Starfall Sanctum',
    tag: 'Destiny · Endless waves',
    blurb: 'A floating sanctum where every third level summons Sepiks Prime.',
    size: '32×32m',
    mode: 'destiny',
  },
];

export const PLAYER_MAX_HEALTH = 100;
export const RESPAWN_TIME = 3;
/** Sniper penetration: up to 3 enemy targets with 100% / 70% / 50% damage. */
export const MAX_PENETRATION_TARGETS = 3;
export const PENETRATION_DAMAGE_MULTS = [1, 0.7, 0.5] as const;

export function penetrationDamageMult(index: number): number {
  return PENETRATION_DAMAGE_MULTS[index] ?? 0;
}

/** Applies optional weapon distance falloff (used by the shotgun). */
export function damageFalloffAt(distance: number, def: WeaponDef): number {
  const falloff = def.damageFalloff;
  if (!falloff) return 1;
  if (distance <= falloff.fullRange) return 1;
  if (distance <= falloff.falloffEnd) {
    const t = (distance - falloff.fullRange) / Math.max(0.001, falloff.falloffEnd - falloff.fullRange);
    return 1 + (falloff.midMult - 1) * t;
  }
  const t = Math.min(1, (distance - falloff.falloffEnd) / Math.max(0.001, def.range - falloff.falloffEnd));
  return falloff.midMult + (falloff.minMult - falloff.midMult) * t;
}
/** TDM spawn protection window for the player and bots (seconds). */
export const SPAWN_PROTECTION_TIME = 1.0;

/**
 * Health / shield pools and two-stage out-of-combat regeneration.
 * Tune delays and per-second rates here.
 */
export const VITALS_CONFIG: VitalsConfig = {
  tdm: { maxHealth: PLAYER_MAX_HEALTH, maxShield: 80 },
  zombie: { maxHealth: PLAYER_MAX_HEALTH, maxShield: 100 },
  regen: {
    outOfCombatDelay: 4.0,
    shieldExtraDelay: 1.5,
    healthRegenPerSecond: 20,
    shieldRegenPerSecond: 25,
    dangerHealthRatio: 0.25,
  },
};
export const MATCH_COUNTDOWN = 3;
export const TEAM_SIZE_MIN = 1;
export const TEAM_SIZE_MAX = 10;
export const DEFAULT_SCORE_LIMIT = 60;
export const DEFAULT_TIME_LIMIT = 300;

export const SCORE_LIMIT_OPTIONS = [15, 30, 45, 60, 90, 120];
export const TIME_LIMIT_OPTIONS = [180, 300, 480, 600];

export const PLAYER_RADIUS = 0.38;
export const PLAYER_EYE_HEIGHT = 1.64;
export const PLAYER_WALK_SPEED = 5.2;
export const PLAYER_SPRINT_SPEED = 7.3;
export const PLAYER_GRAVITY = 20;
/** Peak jump height in metres (player and bots). */
export const PLAYER_JUMP_HEIGHT = 1.1;
export const PLAYER_JUMP_VELOCITY = Math.sqrt(2 * PLAYER_GRAVITY * PLAYER_JUMP_HEIGHT);
export const BOT_RADIUS = 0.38;
export const BOT_EYE_HEIGHT = 1.56;
export const BOT_WALK_SPEED = 4.25;
export const BOT_HEAD_CENTER_HEIGHT = 1.6;
export const BOT_HEAD_RADIUS = 0.205;
export const BOT_BODY_LOWER = 0.22;
export const BOT_BODY_UPPER = 1.4;
export const BOT_BODY_RADIUS = 0.34;

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1,
  fov: 75,
  uiScale: 1,
  volume: 0.7,
  gore: true,
  graphics: 'auto',
  autoFire: false,
  antiAlias: true,
  shadows: 'auto',
  resolutionScale: 0,
  postProcessing: 'auto',
  fpsLimit: 60,
  showFps: false,
  vibration: 0.7,
  godMode: false,
  sfxVolume: 0.9,
  uiVolume: 0.8,
  ambientVolume: 0.7,
  audioSpatial: 'hrtf',
  gamepadEnabled: false,
  gamepadSensitivity: 1,
  gamepadAdsSensitivity: 1,
  gamepadMoveDeadzone: 0.15,
  gamepadLookDeadzone: 0.15,
  aimAssistPreset: 'medium',
  touchAimAssistPreset: 'medium',
};

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mapId: 'ice-arena',
  playerClass: DEFAULT_TDM_CLASS,
  playerTeam: 'blue',
  blueSize: 5,
  redSize: 5,
  difficulty: 'normal',
  scoreLimit: DEFAULT_SCORE_LIMIT,
  timeLimit: DEFAULT_TIME_LIMIT,
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  settings: DEFAULT_SETTINGS,
  config: DEFAULT_MATCH_CONFIG,
};

/** Weapons that exist in the game; Zombie Survival unlocks two extra ones. */
export const ALL_WEAPON_ORDER: WeaponId[] = ['pistol', 'smg', 'sniper', 'shotgun', 'lmg'];
/** Destiny-exclusive ten-gun armory pool in display order. */
export const DESTINY_WEAPON_ORDER: DestinyWeaponId[] = [
  'theLastWord',
  'hawkmoon',
  'surosRegime',
  'necrochasm',
  'iceBreaker',
  'blackSpindle',
  'fourthHorseman',
  'universalRemote',
  'thunderlord',
  'zhaloSupercell',
];
/** Every model that the first-person viewmodel should build. */
export const MODEL_WEAPON_ORDER: WeaponId[] = [...ALL_WEAPON_ORDER, ...DESTINY_WEAPON_ORDER];
/** Player-accessible weapon pool for Zombie Survival, in shop display order (starting P-9 first, then Rustbore 12, Rattler SMG, M250 Butcher). */
export const ZOMBIE_WEAPON_ORDER: WeaponId[] = ['pistol', 'shotgun', 'smg', 'lmg'];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    weaponType: 'pistol',
    name: 'P-9 Sidearm',
    shortName: 'P-9',
    blurb: 'Semi-auto. Crisp, accurate, always there when the mag runs dry.',
    mode: 'semi',
    damage: 30,
    headMult: 2,
    magSize: 12,
    reserveMags: 4,
    fireInterval: 0.175,
    reloadTime: 1.25,
    range: 90,
    spreadStanding: 0.0032,
    spreadMoving: 0.007,
    spreadJumping: 0.018,
    bloomPerShot: 0.0055,
    maxBloom: 0.018,
    bloomRecovery: 0.022,
    scopedSpread: 0.0018,
    scopedMovingSpread: 0.004,
    scopeFov: 62,
    scopeSens: 0.66,
    scopedMoveMult: 0.9,
    recoilPitch: 0.0105,
    recoilYaw: 0.004,
    recoilRecovery: 11,
    crosshairMinPx: 4,
    botAimErrorDeg: 1.35,
    botRangeMin: 5,
    botRangeMax: 24,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.42,
    botPauseMax: 0.78,
    botFireIntervalMult: 1.55,
  },
  smg: {
    id: 'smg',
    weaponType: 'smg',
    name: 'Rattler SMG',
    shortName: 'RATTLER',
    blurb: 'Full-auto. A noisy blizzard of lead for close and mid range.',
    mode: 'auto',
    damage: 18,
    headMult: 1.5,
    magSize: 30,
    reserveMags: 3,
    fireInterval: 0.085,
    reloadTime: 1.7,
    range: 75,
    spreadStanding: 0.0065,
    spreadMoving: 0.011,
    spreadJumping: 0.025,
    bloomPerShot: 0.0032,
    maxBloom: 0.024,
    bloomRecovery: 0.028,
    scopedSpread: 0.0038,
    scopedMovingSpread: 0.0065,
    scopeFov: 48,
    scopeSens: 0.6,
    scopedMoveMult: 0.87,
    recoilPitch: 0.0062,
    recoilYaw: 0.0035,
    recoilRecovery: 10,
    crosshairMinPx: 5,
    botAimErrorDeg: 1.8,
    botRangeMin: 3,
    botRangeMax: 18,
    botBurstMin: 4,
    botBurstMax: 7,
    botPauseMin: 0.34,
    botPauseMax: 0.68,
    botFireIntervalMult: 1.15,
  },
  sniper: {
    id: 'sniper',
    weaponType: 'sniper',
    name: 'Longshot 90',
    shortName: 'LONGSHOT',
    blurb: 'Bolt-action. Right-click to scope. One shot, one snow angel.',
    mode: 'bolt',
    damage: 190,
    headMult: 1.8,
    limbMult: 0.55,
    magSize: 5,
    reserveMags: 2,
    fireInterval: 1.08,
    reloadTime: 2.35,
    range: 170,
    spreadStanding: 0.028,
    spreadMoving: 0.04,
    spreadJumping: 0.07,
    bloomPerShot: 0,
    maxBloom: 0,
    bloomRecovery: 0,
    scopedSpread: 0.0003,
    scopedMovingSpread: 0.0125,
    scopeFov: 26,
    scopeSens: 0.32,
    scopedMoveMult: 0.56,
    recoilPitch: 0.055,
    recoilYaw: 0.012,
    recoilRecovery: 7,
    crosshairMinPx: 3,
    botAimErrorDeg: 0.95,
    botRangeMin: 10,
    botRangeMax: 70,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.9,
    botPauseMax: 1.5,
    botFireIntervalMult: 1.65,
  },
  shotgun: {
    id: 'shotgun',
    weaponType: 'shotgun',
    name: 'Rustbore 12',
    shortName: 'RUSTBORE',
    blurb: 'Pump-action. Eight pellets of close-range problem solving.',
    mode: 'semi',
    damage: 30,
    headMult: 1.5,
    magSize: 6,
    reserveMags: 4,
    fireInterval: 0.66,
    reloadTime: 2.35,
    range: 40,
    spreadStanding: 0.030,
    spreadMoving: 0.042,
    spreadJumping: 0.056,
    bloomPerShot: 0.006,
    maxBloom: 0.018,
    bloomRecovery: 0.03,
    scopedSpread: 0.020,
    scopedMovingSpread: 0.032,
    scopeFov: 86,
    scopeSens: 0.9,
    scopedMoveMult: 0.85,
    recoilPitch: 0.034,
    recoilYaw: 0.015,
    recoilRecovery: 7,
    crosshairMinPx: 14,
    pellets: 8,
    pelletSpreadMult: 1,
    damageFalloff: { fullRange: 10, falloffEnd: 26, midMult: 0.62, minMult: 0.38 },
    moveSpeedMult: 1,
    botAimErrorDeg: 2.6,
    botRangeMin: 2,
    botRangeMax: 10,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.8,
    botPauseMax: 1.2,
    botFireIntervalMult: 1.6,
  },
  lmg: {
    id: 'lmg',
    weaponType: 'lmg',
    name: 'M250 Butcher',
    shortName: 'BUTCHER',
    blurb: 'Belt-fed. Tear a hallway apart and ask questions later.',
    mode: 'auto',
    damage: 24,
    headMult: 1.6,
    magSize: 80,
    reserveMags: 2,
    fireInterval: 0.075,
    reloadTime: 3.3,
    range: 95,
    spreadStanding: 0.016,
    spreadMoving: 0.028,
    spreadJumping: 0.05,
    bloomPerShot: 0.0025,
    maxBloom: 0.03,
    bloomRecovery: 0.022,
    scopedSpread: 0.0045,
    scopedMovingSpread: 0.0075,
    scopeFov: 64,
    scopeSens: 0.72,
    scopedMoveMult: 0.78,
    recoilPitch: 0.0052,
    recoilYaw: 0.0042,
    recoilRecovery: 9,
    crosshairMinPx: 5,
    moveSpeedMult: 0.9,
    botAimErrorDeg: 2,
    botRangeMin: 4,
    botRangeMax: 24,
    botBurstMin: 5,
    botBurstMax: 9,
    botPauseMin: 0.4,
    botPauseMax: 0.7,
    botFireIntervalMult: 1.2,
  },

  // --- Destiny armory: ten named weapons ---------------------------------
  theLastWord: {
    id: 'theLastWord',
    weaponType: 'pistol',
    destinyOnly: true,
    name: 'The Last Word',
    shortName: 'LAST WORD',
    blurb: 'A fast-firing hand cannon built for close-range fanning.',
    mode: 'semi',
    damage: 32,
    headMult: 1.6,
    magSize: 8,
    reserveMags: 3,
    fireInterval: 0.145,
    reloadTime: 1.15,
    range: 70,
    spreadStanding: 0.0045,
    spreadMoving: 0.0085,
    spreadJumping: 0.02,
    bloomPerShot: 0.006,
    maxBloom: 0.02,
    bloomRecovery: 0.03,
    scopedSpread: 0.003,
    scopedMovingSpread: 0.006,
    scopeFov: 76,
    scopeSens: 0.86,
    scopedMoveMult: 0.92,
    recoilPitch: 0.011,
    recoilYaw: 0.005,
    recoilRecovery: 12,
    crosshairMinPx: 4,
    moveSpeedMult: 1.02,
    botAimErrorDeg: 1.35,
    botRangeMin: 5,
    botRangeMax: 22,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.34,
    botPauseMax: 0.6,
    botFireIntervalMult: 1.45,
  },
  hawkmoon: {
    id: 'hawkmoon',
    weaponType: 'pistol',
    destinyOnly: true,
    name: 'Hawkmoon',
    shortName: 'HAWKMOON',
    blurb: 'A slow, surgical hand cannon with a long accurate barrel.',
    mode: 'semi',
    damage: 52,
    headMult: 1.9,
    magSize: 8,
    reserveMags: 3,
    fireInterval: 0.31,
    reloadTime: 1.45,
    range: 115,
    spreadStanding: 0.0018,
    spreadMoving: 0.0045,
    spreadJumping: 0.015,
    bloomPerShot: 0.008,
    maxBloom: 0.022,
    bloomRecovery: 0.035,
    scopedSpread: 0.0012,
    scopedMovingSpread: 0.0035,
    scopeFov: 72,
    scopeSens: 0.82,
    scopedMoveMult: 0.9,
    recoilPitch: 0.017,
    recoilYaw: 0.006,
    recoilRecovery: 10,
    crosshairMinPx: 4,
    moveSpeedMult: 0.97,
    botAimErrorDeg: 1.1,
    botRangeMin: 6,
    botRangeMax: 30,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.55,
    botPauseMax: 0.9,
    botFireIntervalMult: 1.7,
  },
  surosRegime: {
    id: 'surosRegime',
    weaponType: 'autoRifle',
    destinyOnly: true,
    name: 'SUROS Regime',
    shortName: 'SUROS',
    blurb: 'A steady, accurate auto rifle with a clean red-and-white frame.',
    mode: 'auto',
    damage: 24,
    headMult: 1.5,
    magSize: 32,
    reserveMags: 3,
    fireInterval: 0.121,
    reloadTime: 2.05,
    range: 72,
    spreadStanding: 0.0068,
    spreadMoving: 0.0115,
    spreadJumping: 0.025,
    bloomPerShot: 0.0025,
    maxBloom: 0.02,
    bloomRecovery: 0.028,
    scopedSpread: 0.0038,
    scopedMovingSpread: 0.0068,
    scopeFov: 62,
    scopeSens: 0.73,
    scopedMoveMult: 0.86,
    recoilPitch: 0.0068,
    recoilYaw: 0.0035,
    recoilRecovery: 10,
    crosshairMinPx: 5,
    moveSpeedMult: 0.94,
    botAimErrorDeg: 1.7,
    botRangeMin: 4,
    botRangeMax: 22,
    botBurstMin: 4,
    botBurstMax: 6,
    botPauseMin: 0.4,
    botPauseMax: 0.7,
    botFireIntervalMult: 1.25,
  },
  necrochasm: {
    id: 'necrochasm',
    weaponType: 'autoRifle',
    destinyOnly: true,
    name: 'Necrochasm',
    shortName: 'NECRO',
    blurb: 'A fast, aggressive Hive rifle with a humming green core.',
    mode: 'auto',
    damage: 24,
    headMult: 1.6,
    magSize: 28,
    reserveMags: 3,
    fireInterval: 0.121,
    reloadTime: 1.85,
    range: 60,
    spreadStanding: 0.009,
    spreadMoving: 0.014,
    spreadJumping: 0.03,
    bloomPerShot: 0.003,
    maxBloom: 0.024,
    bloomRecovery: 0.026,
    scopedSpread: 0.0045,
    scopedMovingSpread: 0.0078,
    scopeFov: 62,
    scopeSens: 0.73,
    scopedMoveMult: 0.88,
    recoilPitch: 0.0082,
    recoilYaw: 0.0045,
    recoilRecovery: 9,
    crosshairMinPx: 5,
    moveSpeedMult: 0.95,
    botAimErrorDeg: 1.9,
    botRangeMin: 3,
    botRangeMax: 18,
    botBurstMin: 4,
    botBurstMax: 7,
    botPauseMin: 0.32,
    botPauseMax: 0.6,
    botFireIntervalMult: 1.15,
  },
  iceBreaker: {
    id: 'iceBreaker',
    weaponType: 'sniper',
    destinyOnly: true,
    name: 'Ice Breaker',
    shortName: 'ICE BREAKER',
    blurb: 'A heavy solar sniper with a long glowing coil and deliberate cycle.',
    mode: 'bolt',
    damage: 190,
    headMult: 1.8,
    limbMult: 0.55,
    magSize: 4,
    reserveMags: 2,
    fireInterval: 1.32,
    reloadTime: 2.8,
    range: 185,
    spreadStanding: 0.03,
    spreadMoving: 0.044,
    spreadJumping: 0.075,
    bloomPerShot: 0,
    maxBloom: 0,
    bloomRecovery: 0,
    scopedSpread: 0.00025,
    scopedMovingSpread: 0.014,
    scopeFov: 26,
    scopeSens: 0.3,
    scopedMoveMult: 0.5,
    recoilPitch: 0.065,
    recoilYaw: 0.014,
    recoilRecovery: 6,
    crosshairMinPx: 3,
    moveSpeedMult: 0.94,
    botAimErrorDeg: 0.95,
    botRangeMin: 10,
    botRangeMax: 72,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 1.1,
    botPauseMax: 1.7,
    botFireIntervalMult: 1.75,
  },
  blackSpindle: {
    id: 'blackSpindle',
    weaponType: 'sniper',
    destinyOnly: true,
    name: 'Black Spindle',
    shortName: 'SPINDLE',
    blurb: 'A dark Hive sniper with a steady cycle and a sharp green scope.',
    mode: 'bolt',
    damage: 190,
    headMult: 1.85,
    limbMult: 0.55,
    magSize: 6,
    reserveMags: 2,
    fireInterval: 1.02,
    reloadTime: 2.05,
    range: 175,
    spreadStanding: 0.026,
    spreadMoving: 0.038,
    spreadJumping: 0.068,
    bloomPerShot: 0,
    maxBloom: 0,
    bloomRecovery: 0,
    scopedSpread: 0.0003,
    scopedMovingSpread: 0.012,
    scopeFov: 26,
    scopeSens: 0.32,
    scopedMoveMult: 0.57,
    recoilPitch: 0.052,
    recoilYaw: 0.011,
    recoilRecovery: 7.2,
    crosshairMinPx: 3,
    moveSpeedMult: 0.98,
    botAimErrorDeg: 0.95,
    botRangeMin: 10,
    botRangeMax: 68,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.85,
    botPauseMax: 1.4,
    botFireIntervalMult: 1.6,
  },
  fourthHorseman: {
    id: 'fourthHorseman',
    weaponType: 'shotgun',
    destinyOnly: true,
    name: 'The Fourth Horseman',
    shortName: '4TH HORSEMAN',
    blurb: 'A fast-cycling quad-barrel shotgun built to empty close rooms.',
    mode: 'semi',
    damage: 24,
    headMult: 1.5,
    magSize: 4,
    reserveMags: 4,
    fireInterval: 0.42,
    reloadTime: 2.6,
    range: 28,
    spreadStanding: 0.045,
    spreadMoving: 0.058,
    spreadJumping: 0.075,
    bloomPerShot: 0.008,
    maxBloom: 0.022,
    bloomRecovery: 0.035,
    scopedSpread: 0.03,
    scopedMovingSpread: 0.044,
    scopeFov: 86,
    scopeSens: 0.9,
    scopedMoveMult: 0.86,
    recoilPitch: 0.045,
    recoilYaw: 0.018,
    recoilRecovery: 8,
    crosshairMinPx: 16,
    pellets: 8,
    pelletSpreadMult: 1.12,
    damageFalloff: { fullRange: 7, falloffEnd: 16, midMult: 0.5, minMult: 0.25 },
    moveSpeedMult: 1,
    botAimErrorDeg: 2.6,
    botRangeMin: 2,
    botRangeMax: 9,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.55,
    botPauseMax: 0.9,
    botFireIntervalMult: 1.5,
  },
  universalRemote: {
    id: 'universalRemote',
    weaponType: 'shotgun',
    destinyOnly: true,
    name: 'Universal Remote',
    shortName: 'UNIVERSAL',
    blurb: 'A tactical scoped shotgun with tight spread and longer reach.',
    mode: 'semi',
    damage: 30,
    headMult: 1.5,
    magSize: 6,
    reserveMags: 4,
    fireInterval: 0.85,
    reloadTime: 2.4,
    range: 46,
    spreadStanding: 0.022,
    spreadMoving: 0.032,
    spreadJumping: 0.048,
    bloomPerShot: 0.005,
    maxBloom: 0.016,
    bloomRecovery: 0.03,
    scopedSpread: 0.014,
    scopedMovingSpread: 0.024,
    scopeFov: 82,
    scopeSens: 0.88,
    scopedMoveMult: 0.88,
    recoilPitch: 0.03,
    recoilYaw: 0.012,
    recoilRecovery: 7.5,
    crosshairMinPx: 12,
    pellets: 8,
    pelletSpreadMult: 0.85,
    damageFalloff: { fullRange: 14, falloffEnd: 32, midMult: 0.68, minMult: 0.4 },
    moveSpeedMult: 0.98,
    botAimErrorDeg: 2.2,
    botRangeMin: 3,
    botRangeMax: 12,
    botBurstMin: 1,
    botBurstMax: 1,
    botPauseMin: 0.8,
    botPauseMax: 1.2,
    botFireIntervalMult: 1.7,
  },
  thunderlord: {
    id: 'thunderlord',
    weaponType: 'lmg',
    destinyOnly: true,
    name: 'Thunderlord',
    shortName: 'THUNDERLORD',
    blurb: 'A heavy arc machine gun with glowing coils and a steady stream of fire.',
    mode: 'auto',
    damage: 26,
    headMult: 1.65,
    magSize: 72,
    reserveMags: 2,
    fireInterval: 0.08,
    reloadTime: 3.1,
    range: 100,
    spreadStanding: 0.013,
    spreadMoving: 0.024,
    spreadJumping: 0.046,
    bloomPerShot: 0.0022,
    maxBloom: 0.026,
    bloomRecovery: 0.024,
    scopedSpread: 0.004,
    scopedMovingSpread: 0.0068,
    scopeFov: 62,
    scopeSens: 0.7,
    scopedMoveMult: 0.76,
    recoilPitch: 0.007,
    recoilYaw: 0.0045,
    recoilRecovery: 8.5,
    crosshairMinPx: 5,
    moveSpeedMult: 0.84,
    botAimErrorDeg: 2,
    botRangeMin: 4,
    botRangeMax: 24,
    botBurstMin: 5,
    botBurstMax: 9,
    botPauseMin: 0.4,
    botPauseMax: 0.7,
    botFireIntervalMult: 1.2,
  },
  zhaloSupercell: {
    id: 'zhaloSupercell',
    weaponType: 'smg',
    destinyOnly: true,
    name: 'Zhalo Supercell',
    shortName: 'ZHALO',
    blurb: 'A coil-wrapped arc SMG with a bright blue current and tight spray.',
    mode: 'auto',
    damage: 18,
    headMult: 1.5,
    magSize: 32,
    reserveMags: 3,
    fireInterval: 0.085,
    reloadTime: 1.65,
    range: 68,
    spreadStanding: 0.006,
    spreadMoving: 0.01,
    spreadJumping: 0.024,
    bloomPerShot: 0.003,
    maxBloom: 0.022,
    bloomRecovery: 0.028,
    scopedSpread: 0.0035,
    scopedMovingSpread: 0.006,
    scopeFov: 60,
    scopeSens: 0.74,
    scopedMoveMult: 0.88,
    recoilPitch: 0.006,
    recoilYaw: 0.0035,
    recoilRecovery: 10,
    crosshairMinPx: 5,
    moveSpeedMult: 0.98,
    botAimErrorDeg: 1.8,
    botRangeMin: 3,
    botRangeMax: 18,
    botBurstMin: 4,
    botBurstMax: 7,
    botPauseMin: 0.34,
    botPauseMax: 0.68,
    botFireIntervalMult: 1.15,
  },
};

/** Convert a weapon's spare magazine capacity into an exact reserve bullet count. */
export function reserveAmmoFor(id: WeaponId): number {
  const def = WEAPONS[id];
  return def.reserveMags * def.magSize;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    blurb: 'Slow to react, sprays wide, predictable movement, gives you room to breathe.',
    reactionMin: 0.85,
    reactionMax: 1.35,
    aimErrorMult: 3.2,
    sightRange: 34,
    sniperSightRange: 48,
    burstLenMult: 0.6,
    burstPauseMult: 1.55,
    moveSpeedMult: 0.82,
    thinkMin: 0.24,
    thinkMax: 0.36,
    turnRate: 6.5,
    strafeSwitchMin: 1.2,
    strafeSwitchMax: 2.1,
    strafeSpeedMult: 0.72,
    erraticStrength: 0,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    blurb: 'Squads push their lanes, trade shots, and punish standing still.',
    reactionMin: 0.42,
    reactionMax: 0.68,
    aimErrorMult: 1.25,
    sightRange: 50,
    sniperSightRange: 72,
    burstLenMult: 1,
    burstPauseMult: 1,
    moveSpeedMult: 0.97,
    thinkMin: 0.14,
    thinkMax: 0.22,
    turnRate: 10.5,
    strafeSwitchMin: 0.55,
    strafeSwitchMax: 1.05,
    strafeSpeedMult: 1,
    erraticStrength: 0.35,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    blurb: 'Snap reactions, lethal timing, and unpredictable evasive movement.',
    reactionMin: 0.14,
    reactionMax: 0.28,
    aimErrorMult: 0.38,
    sightRange: 68,
    sniperSightRange: 105,
    burstLenMult: 1.45,
    burstPauseMult: 0.55,
    moveSpeedMult: 1.08,
    thinkMin: 0.07,
    thinkMax: 0.12,
    turnRate: 16.5,
    strafeSwitchMin: 0.18,
    strafeSwitchMax: 0.42,
    strafeSpeedMult: 1.32,
    erraticStrength: 1,
  },
};

export const TEAM_COLORS: Record<
  Team,
  { main: number; light: number; dark: number; css: string; soft: string }
> = {
  blue: { main: 0x3d8bff, light: 0xa9dcff, dark: 0x1c4a9c, css: '#54a7ff', soft: '#a9dcff' },
  red: { main: 0xff5a3c, light: 0xffc07a, dark: 0xa53229, css: '#ff7357', soft: '#ffc07a' },
};

export const BOT_NAME_POOL = [
  'Frosty',
  'Flurry',
  'Sleet',
  'Glacier',
  'Icicle',
  'Yeti',
  'Tundra',
  'Polar',
  'Snowball',
  'Blizzard',
  'Rime',
  'Boreal',
  'Chill',
  'Powder',
  'Drift',
  'Hail',
  'Slush',
  'Shiver',
  'Floe',
  'Crystal',
  'Jingle',
  'Cocoa',
  'Puffin',
  'Penguin',
  'Walrus',
  'Mittens',
  'Snowcone',
  'Frostbite',
  'Avalanche',
  'Squall',
  'Iceberg',
  'Nippy',
  'Shovel',
  'Thermos',
  'Toboggan',
  'Sled',
];

export const BOT_LANE_X: Record<'west' | 'mid' | 'east', [number, number]> = {
  west: [-29, -10.5],
  mid: [-7.5, 7.5],
  east: [10.5, 29],
};

export const PREVIEW_CAMERA_START = { x: 15.5, y: 8.6, z: 17.5 };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function resolveGraphicsOptions(
  settings: GameSettings,
  touchMode: boolean,
): ResolvedGraphicsOptions {
  const tier: ResolvedGraphicsQuality =
    settings.graphics === 'auto' ? (touchMode ? 'low' : 'balanced') : settings.graphics;

  const defaultShadows = tier === 'high' ? 'high' : tier === 'balanced' ? 'low' : 'off';
  const defaultScale = tier === 'high' ? 1.25 : tier === 'balanced' ? 1.0 : 0.85;
  const defaultPostProcessing = tier === 'high';

  return {
    tier,
    antiAlias: settings.antiAlias,
    shadows: settings.shadows === 'auto' ? defaultShadows : settings.shadows,
    resolutionScale: settings.resolutionScale > 0 ? clamp(settings.resolutionScale, 0.5, 1.5) : defaultScale,
    postProcessing:
      settings.postProcessing === 'auto' ? defaultPostProcessing : settings.postProcessing === 'on',
    showFps: settings.showFps,
  };
}

export function sanitizeSettings(input: Partial<GameSettings> | null | undefined): GameSettings {
  const raw = input ?? {};
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const shadows: ShadowQuality =
    raw.shadows === 'off' || raw.shadows === 'low' || raw.shadows === 'high' || raw.shadows === 'auto'
      ? raw.shadows
      : DEFAULT_SETTINGS.shadows;
  const tri = (v: unknown, fallback: TriToggle): TriToggle =>
    v === 'on' || v === 'off' || v === 'auto' ? v : fallback;
  const rawScale = num(raw.resolutionScale, DEFAULT_SETTINGS.resolutionScale);
  const resolutionScale =
    rawScale <= 0 ? 0 : Math.round(clamp(rawScale, 0.5, 1.5) * 20) / 20;
  const step05 = (v: unknown, fallback: number, min: number, max: number) =>
    Math.round(clamp(num(v, fallback), min, max) * 20) / 20;
  const step001 = (v: unknown, fallback: number, min: number, max: number) =>
    Math.round(clamp(num(v, fallback), min, max) * 100) / 100;
  const aimAssistPreset =
    raw.aimAssistPreset === 'low' ||
    raw.aimAssistPreset === 'high' ||
    raw.aimAssistPreset === 'lock' ||
    raw.aimAssistPreset === 'medium'
      ? raw.aimAssistPreset
      : DEFAULT_SETTINGS.aimAssistPreset;
  const touchAimAssistPreset =
    raw.touchAimAssistPreset === 'off' ||
    raw.touchAimAssistPreset === 'low' ||
    raw.touchAimAssistPreset === 'high' ||
    raw.touchAimAssistPreset === 'medium'
      ? raw.touchAimAssistPreset
      : DEFAULT_SETTINGS.touchAimAssistPreset;
  return {
    sensitivity: clamp(num(raw.sensitivity, DEFAULT_SETTINGS.sensitivity), 0.2, 3),
    fov: clamp(Math.round(num(raw.fov, DEFAULT_SETTINGS.fov) / 5) * 5, 60, 120),
    uiScale: Math.round(clamp(num(raw.uiScale, DEFAULT_SETTINGS.uiScale), 0.5, 2) * 20) / 20,
    volume: clamp(num(raw.volume, DEFAULT_SETTINGS.volume), 0, 1),
    gore: typeof raw.gore === 'boolean' ? raw.gore : DEFAULT_SETTINGS.gore,
    graphics:
      raw.graphics === 'high' || raw.graphics === 'balanced' || raw.graphics === 'low'
        ? raw.graphics
        : DEFAULT_SETTINGS.graphics,
    autoFire: typeof raw.autoFire === 'boolean' ? raw.autoFire : DEFAULT_SETTINGS.autoFire,
    antiAlias: typeof raw.antiAlias === 'boolean' ? raw.antiAlias : DEFAULT_SETTINGS.antiAlias,
    shadows,
    resolutionScale,
    postProcessing: tri(raw.postProcessing, DEFAULT_SETTINGS.postProcessing),
    fpsLimit:
      raw.fpsLimit === 0 || raw.fpsLimit === 60 || raw.fpsLimit === 90 || raw.fpsLimit === 120
        ? raw.fpsLimit
        : DEFAULT_SETTINGS.fpsLimit,
    showFps: typeof raw.showFps === 'boolean' ? raw.showFps : DEFAULT_SETTINGS.showFps,
    vibration: Math.round(clamp(num(raw.vibration, DEFAULT_SETTINGS.vibration), 0, 1) * 20) / 20,
    godMode: typeof raw.godMode === 'boolean' ? raw.godMode : DEFAULT_SETTINGS.godMode,
    sfxVolume: Math.round(clamp(num(raw.sfxVolume, DEFAULT_SETTINGS.sfxVolume), 0, 1) * 20) / 20,
    uiVolume: Math.round(clamp(num(raw.uiVolume, DEFAULT_SETTINGS.uiVolume), 0, 1) * 20) / 20,
    ambientVolume:
      Math.round(clamp(num(raw.ambientVolume, DEFAULT_SETTINGS.ambientVolume), 0, 1) * 20) / 20,
    audioSpatial:
      raw.audioSpatial === 'equalpower' || raw.audioSpatial === 'hrtf'
        ? raw.audioSpatial
        : DEFAULT_SETTINGS.audioSpatial,
    gamepadEnabled:
      typeof raw.gamepadEnabled === 'boolean' ? raw.gamepadEnabled : DEFAULT_SETTINGS.gamepadEnabled,
    gamepadSensitivity: step05(raw.gamepadSensitivity, DEFAULT_SETTINGS.gamepadSensitivity, 0.2, 3),
    gamepadAdsSensitivity: step05(raw.gamepadAdsSensitivity, DEFAULT_SETTINGS.gamepadAdsSensitivity, 0.2, 2),
    gamepadMoveDeadzone: step001(raw.gamepadMoveDeadzone, DEFAULT_SETTINGS.gamepadMoveDeadzone, 0, 0.35),
    gamepadLookDeadzone: step001(raw.gamepadLookDeadzone, DEFAULT_SETTINGS.gamepadLookDeadzone, 0, 0.35),
    aimAssistPreset,
    touchAimAssistPreset,
  };
}

export function sanitizeConfig(input: Partial<MatchConfig> | null | undefined): MatchConfig {
  const raw = input ?? {};
  const mapId: MapId =
    raw.mapId === 'shipment' ||
    raw.mapId === 'italian-town' ||
    raw.mapId === 'de-castle' ||
    raw.mapId === 'spooky-house' ||
    raw.mapId === 'destiny-arena'
      ? raw.mapId
      : 'ice-arena';
  const clampTeam = (v: unknown, fallback: number) =>
    Math.round(clamp(typeof v === 'number' && Number.isFinite(v) ? v : fallback, TEAM_SIZE_MIN, TEAM_SIZE_MAX));
  const difficulty: Difficulty =
    raw.difficulty === 'easy' || raw.difficulty === 'hard' || raw.difficulty === 'normal'
      ? raw.difficulty
      : DEFAULT_MATCH_CONFIG.difficulty;
  const playerClass: TdmClassId =
    raw.playerClass === 'assault' || raw.playerClass === 'support' || raw.playerClass === 'recon'
      ? raw.playerClass
      : DEFAULT_MATCH_CONFIG.playerClass;
  const playerTeam: Team = raw.playerTeam === 'red' ? 'red' : DEFAULT_MATCH_CONFIG.playerTeam;
  const scoreLimit =
    typeof raw.scoreLimit === 'number' && Number.isFinite(raw.scoreLimit)
      ? Math.round(clamp(raw.scoreLimit, 10, 120))
      : DEFAULT_MATCH_CONFIG.scoreLimit;
  const timeLimit =
    typeof raw.timeLimit === 'number' && Number.isFinite(raw.timeLimit)
      ? Math.round(clamp(raw.timeLimit, 60, 1200))
      : DEFAULT_MATCH_CONFIG.timeLimit;
  return {
    mapId,
    playerClass,
    playerTeam,
    blueSize: clampTeam(raw.blueSize, DEFAULT_MATCH_CONFIG.blueSize),
    redSize: clampTeam(raw.redSize, DEFAULT_MATCH_CONFIG.redSize),
    difficulty,
    scoreLimit,
    timeLimit,
  };
}

/** Converts total team sizes (player included) into bot counts for the selected side. */
export function tdmTeamBotCounts(
  blueSize: number,
  redSize: number,
  playerTeam: Team,
): { blue: number; red: number } {
  return {
    blue: Math.max(0, Math.round(blueSize) - (playerTeam === 'blue' ? 1 : 0)),
    red: Math.max(0, Math.round(redSize) - (playerTeam === 'red' ? 1 : 0)),
  };
}

export function sanitizePreferences(input: unknown): AppPreferences {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<AppPreferences>;
  return {
    settings: sanitizeSettings(raw.settings),
    config: sanitizeConfig(raw.config),
  };
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function accuracyPercent(hits: number, shots: number): number {
  if (shots <= 0) return 0;
  return Math.round((hits / shots) * 100);
}

export function botWeaponLabel(id: WeaponId | null): string {
  if (!id) return '—';
  return WEAPONS[id].shortName;
}
