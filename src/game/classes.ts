import type { SkillId, TdmClassId, ThrowableId, WeaponId } from './types';

/** Slot order for a TDM class: slot 1 is the short gun, slot 2 is the main gun. */
export interface TdmClassDef {
  id: TdmClassId;
  name: string;
  shortName: string;
  tagline: string;
  blurb: string;
  guns: readonly [WeaponId, WeaponId];
  throwableId: ThrowableId;
  throwableCount: number;
  skillId: SkillId;
  skillName: string;
  skillCooldown: number;
  skillBlurb: string;
}

export const TDM_CLASS_ORDER: readonly TdmClassId[] = ['assault', 'support', 'recon'];
export const DEFAULT_TDM_CLASS: TdmClassId = 'assault';

export const TDM_CLASSES: Record<TdmClassId, TdmClassDef> = {
  assault: {
    id: 'assault',
    name: 'Assault',
    shortName: 'ASSAULT',
    tagline: 'Close the distance and stay standing',
    blurb: 'Breach with shotgun and SMG fire, then keep yourself and nearby allies in the fight.',
    guns: ['shotgun', 'smg'],
    throwableId: 'grenade',
    throwableCount: 1,
    skillId: 'adrenaline',
    skillName: 'Adrenaline',
    skillCooldown: 15,
    skillBlurb: 'Restore 75 health and refill your shield, plus 50 health and a full shield for allies within 10m.',
  },
  support: {
    id: 'support',
    name: 'Support',
    shortName: 'SUPPORT',
    tagline: 'Keep the squad supplied',
    blurb: 'Hold ground with the LMG. Refill your own ammo and grenades, and top up nearby allies.',
    guns: ['pistol', 'lmg'],
    throwableId: 'grenade',
    throwableCount: 2,
    skillId: 'ammoCache',
    skillName: 'Ammo Cache',
    skillCooldown: 15,
    skillBlurb: 'Refill all your mags, reserve rounds and grenades. Allies within 10m refill their current magazine.',
  },
  recon: {
    id: 'recon',
    name: 'Recon',
    shortName: 'RECON',
    tagline: 'See first, strike first',
    blurb: 'Pick targets with the sniper rifle, open with a flashbang, and expose enemies for the squad.',
    guns: ['pistol', 'sniper'],
    throwableId: 'flashbang',
    throwableCount: 1,
    skillId: 'mark',
    skillName: 'Mark',
    skillCooldown: 20,
    skillBlurb: 'Mark all enemies for 5s, fading over 3s. Marks show through walls and on the minimap.',
  },
};

export interface ThrowableDef {
  id: ThrowableId;
  name: string;
  shortName: string;
  blurb: string;
  fuse: number;
}

export const THROWABLE_ORDER: readonly ThrowableId[] = ['grenade', 'flashbang'];

export const THROWABLES: Record<ThrowableId, ThrowableDef> = {
  grenade: {
    id: 'grenade',
    name: 'Frag Grenade',
    shortName: 'FRAG',
    blurb: 'Explodes after 3s. Lethal within 5m, falling off to 10m; self-damage is halved.',
    fuse: 3,
  },
  flashbang: {
    id: 'flashbang',
    name: 'Flashbang',
    shortName: 'FLASH',
    blurb: 'Explodes after 3s. Blinds enemies facing it within 10m; self-blind is halved.',
    fuse: 3,
  },
};

export const THROWABLE_FUSE = 3;
export const GRENADE_KILL_RADIUS = 5;
export const GRENADE_MAX_RADIUS = 10;
export const GRENADE_BASE_DAMAGE = 100;
export const SELF_DAMAGE_MULT = 0.5;

export const FLASH_INNER_RADIUS = 5;
export const FLASH_OUTER_RADIUS = 10;
export const FLASH_INNER_WHITE = 3;
export const FLASH_INNER_FADE = 2;
export const FLASH_OUTER_WHITE = 1;
export const FLASH_OUTER_FADE = 1;
export const FLASH_SELF_MULT = 0.5;
/** Half-angle of the facing cone for a flashbang. */
export const FLASH_FACING_HALF_ANGLE = Math.PI / 3;
export const FLASH_FACING_DOT = Math.cos(FLASH_FACING_HALF_ANGLE);

export const ALLY_RADIUS = 10;
export const ADRENALINE_SELF_HEAL = 75;
export const ADRENALINE_ALLY_HEAL = 50;
export const AMMO_CACHE_ALLY_MAGAZINES = 1;
export const AMMO_CACHE_PLAYER_GRENADES = 1;

export const MARK_FULL_DURATION = 5;
export const MARK_FADE_DURATION = 3;

export function getClassDef(id: TdmClassId): TdmClassDef {
  return TDM_CLASSES[id];
}

/** Slot 1: short gun. Slot 2: main gun / spawn weapon. */
export function getClassGuns(id: TdmClassId): [WeaponId, WeaponId] {
  const guns = TDM_CLASSES[id].guns;
  return [guns[0], guns[1]];
}

export function getClassPrimary(id: TdmClassId): WeaponId {
  return TDM_CLASSES[id].guns[1];
}

export function getClassSecondary(id: TdmClassId): WeaponId {
  return TDM_CLASSES[id].guns[0];
}

/** Exact base damage for a grenade at a 3D distance from the blast, before self-halving. */
export function grenadeDamageAt(distance: number, self: boolean): number {
  if (distance > GRENADE_MAX_RADIUS) return 0;
  const base =
    distance <= GRENADE_KILL_RADIUS
      ? GRENADE_BASE_DAMAGE
      : GRENADE_BASE_DAMAGE * (GRENADE_MAX_RADIUS - distance) / (GRENADE_MAX_RADIUS - GRENADE_KILL_RADIUS);
  return Math.max(0, base) * (self ? SELF_DAMAGE_MULT : 1);
}

/** White + fade timings for a flashbang at a 3D distance; null when outside 10m. */
export function flashTimingsAt(distance: number, self: boolean): { white: number; fade: number } | null {
  if (distance > FLASH_OUTER_RADIUS) return null;
  const inner = distance <= FLASH_INNER_RADIUS;
  const white = inner ? FLASH_INNER_WHITE : FLASH_OUTER_WHITE;
  const fade = inner ? FLASH_INNER_FADE : FLASH_OUTER_FADE;
  const mult = self ? FLASH_SELF_MULT : 1;
  return { white: white * mult, fade: fade * mult };
}

/** Horizontal facing check used for bots and as a fallback for the player. */
export function withinFacingCone(
  forwardX: number,
  forwardZ: number,
  toBlastX: number,
  toBlastZ: number,
): boolean {
  const fl = Math.hypot(forwardX, forwardZ);
  const bl = Math.hypot(toBlastX, toBlastZ);
  if (fl < 1e-4 || bl < 1e-4) return true;
  const dot = (forwardX * toBlastX + forwardZ * toBlastZ) / (fl * bl);
  return dot >= FLASH_FACING_DOT;
}

export function isTdmClassId(value: unknown): value is TdmClassId {
  return value === 'assault' || value === 'support' || value === 'recon';
}
