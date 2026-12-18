import type { CSSProperties, SVGProps } from 'react';
import type { KillCause, SkillId, TdmClassId, ThrowableId } from '../game/types';
import { MODEL_WEAPON_ORDER } from '../game/config';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base(size: number | undefined, viewBox: string, props: SVGProps<SVGSVGElement>) {
  return {
    width: size ?? 24,
    height: size ?? 24,
    viewBox,
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true,
    focusable: false as const,
    ...props,
  };
}

export function SnowflakeIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M12 1.8v20.4M2.2 7l19.6 10M21.8 7L2.2 17" />
      <path d="M12 4.4L9.4 2.6V6.2L12 4.4L14.6 2.6V6.2M12 19.6l-2.6 1.8v-3.6l2.6 1.8 2.6 1.8v-3.6" />
      <path d="M5.9 5.6l2.6 1.5-1.6 2.6M18.1 5.6l-1 4.1 2.6-1.5M5.9 18.4l2.6-1.5-1.6-2.6M18.1 18.4l-1-4.1 2.6 1.5" />
      <path d="M10.6 10.6h2.8v2.8h-2.8z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function BotIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M5 8h14v9H5zM7 5h10v3H7zM9 20h6v2H9z" />
      <path d="M8 11h3v2H8zM13 11h3v2h-3z" fill="currentColor" stroke="none" />
      <path d="M9 15h6M2 10v5M22 10v5" />
    </svg>
  );
}

export function SkullIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d="M12 2L4 5v7l2 3v4h3v3h6v-3h3v-4l2-3V5l-8-3zm-4.5 6h3v3h-3v-3zm5.5 0h3v3h-3v-3zM10 14h4v3h-4v-3z" />
      <path d="M7 10.5h2.5M14.5 10.5H17M4.5 5L7 6.2M19.5 5L17 6.2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function CrossIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2.4" strokeLinecap="square">
      <path d="M12 3.5v17M3.5 12h17" />
    </svg>
  );
}

export function HeartIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter">
      <path d="M12 21L3 12l4-6h4l1 3 1-3h4l4 6z" />
      <path d="M4.5 12h4l1.5-3 2.5 7 2-4h5" fill="none" strokeLinecap="square" />
    </svg>
  );
}

export function HeadshotIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M8 3h8v3h3v8h-3v4H8v-4H5V6h3z" />
      <path d="M9 9h2v2H9zM13 9h2v2h-2z" fill="currentColor" stroke="none" />
      <path d="M12 0v3M12 21v3M0 12h3M21 12h3" strokeWidth="1.3" />
    </svg>
  );
}

export function CrownIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M2 6l5 5 5-7 5 7 5-5-2 12H4z" />
      <path d="M5 20h14v2H5z" />
      <path d="M4 8l4 4M20 8l-4 4" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export function DropIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M12 2l6 9-2 8-4 3-4-3-2-8z" />
      <path d="M9 12h6M10 16h4" stroke="currentColor" strokeWidth="1.2" opacity=".55" />
    </svg>
  );
}

export function WeaponIcon({ weapon, size, ...props }: IconProps & { weapon: KillCause }) {
  const view = '0 0 96 32';
  if ((MODEL_WEAPON_ORDER as readonly string[]).includes(weapon)) {
    const { className, style } = props as { className?: string; style?: CSSProperties };
    const width = size ?? 64;
    return (
      <img
        className={className}
        src={`${import.meta.env.BASE_URL}guns/${weapon}.png`}
        alt=""
        draggable={false}
        style={{ width, height: Math.round(width * 0.5), objectFit: 'contain', ...style }}
      />
    );
  }
  return (
    <svg {...base(size ?? 64, view, props)} fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      {weapon === 'pistol' && (
        <path d="M24 8h38v7H48l-3 4H35l-4 11H19l4-11h-7v-7h8zm8 3h4v2h-4z" />
      )}
      {weapon === 'smg' && (
        <path d="M10 12h16V8h10v4h30l8 3v5H60l-3 4H42v8h-9v-8h-4l-3 8H16l4-11H10zm34-7h22v3H44zM67 19h19l4 4H67z" />
      )}
      {weapon === 'sniper' && (
        <path d="M4 15h18l4-4h12l2 4h8l4-1h34l8 2v4H68l-4 2H50l-4-2H36l2 7h-8l-3-7H4zm25-8h30l4 3v4H29zm-8 2h5v4h-5zm43 0h8v3h-8zM66 23l2 7h3l-2-7z" />
      )}
      {weapon === 'shotgun' && (
        <path d="M4 15h14l3-4h9l2 4h34l4 2v4H66l-3 4H41l-2-4H22l-4 8H4zm32 5h30l7 2v4H69l-2-2H36zm6-13h12v3H42z" />
      )}
      {weapon === 'lmg' && (
        <path d="M3 16h12v-5h8v5h18l5-3h22l5 3h12l6 2v5H73l-2 3H51l-3 6H33l-2-11H3zm22 6h20l2 8H28zm54-1l5 9h4l-3-9zm-68-8h7v4h-7z" />
      )}
      {weapon === 'grenade' && (
        <path d="M48 7l10 6v10L48 29 38 23V13zm-5-4h10v6H43zm11 3h6l5-4v4l-4 3zM28 17h8v3h-8zm32 0h8v3h-8z" />
      )}
    </svg>
  );
}

export function TargetIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.6" strokeLinecap="square">
      <path d="M12 2l4 4v12l-4 4-4-4V6zm-8 4h4v12H4zm12 0h4v12h-4z" />
      <path d="M12 7v10M7 12h10" />
    </svg>
  );
}

export function BoltIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M14 2L4 14h6l-1 8 11-13h-6l2-7z" />
    </svg>
  );
}

export function FlameIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M13 2l1 5 3-2 1 5 3 4-2 6-4 3H9l-4-3-1-6 3-5 1 3 3-5z" />
      <path d="M12 13l2 3-2 3-2-3z" fill="currentColor" opacity=".4" />
    </svg>
  );
}

export function JumpIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M12 20V5M5 12l7-8 7 8M4 21h16" />
    </svg>
  );
}

export function ReloadIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M20 6v6h-6" />
      <path d="M19 12a7 7 0 10-2 5" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}

export function FullscreenIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.9" strokeLinecap="square">
      <path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" />
    </svg>
  );
}

export function GrenadeIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M12 7l6 4v7l-6 4-6-4v-7zm-3-3h6v3H9zm6 1h3l3-2v3l-3 2zM4 13h3v3H4zm16 0h3v3h-3z" />
      <path d="M9 11l3 2 3-2v4l-3 2-3-2z" opacity=".45" />
    </svg>
  );
}

export function FlashbangIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter">
      <path d="M9 6h6v3l2 2v9H7v-9l2-2zM10 3h4v3h-4z" />
      <path d="M17 7l3-2M17 12h4M17 17l3 2M4 12h2" strokeLinecap="square" />
    </svg>
  );
}

export function AmmoIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} fill="currentColor">
      <path d="M5 8l1-4 2 4v10H5zm6-2l1-4 2 4v12h-3zm6 2l1-4 2 4v10h-3zM3 19h18v2H3z" />
    </svg>
  );
}

export function ClassIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter">
      <path d="M12 2l8 3v7l-8 10-8-10V5z" />
      <path d="M9 9l3 3 3-3M12 12v5" strokeLinecap="square" />
    </svg>
  );
}

/** Skill glyph used by the class cards, HUD slot 4 and the mobile skill button. */
export function SkillIcon({ skill, ...props }: IconProps & { skill: SkillId }) {
  if (skill === 'adrenaline') return <HeartIcon {...props} />;
  if (skill === 'ammoCache') return <AmmoIcon {...props} />;
  return <TargetIcon {...props} />;
}

export function ThrowableIcon({ throwable, ...props }: IconProps & { throwable: ThrowableId }) {
  return throwable === 'grenade' ? <GrenadeIcon {...props} /> : <FlashbangIcon {...props} />;
}

export function ClassGlyph({ classId, ...props }: IconProps & { classId: TdmClassId }) {
  if (classId === 'assault') return <FlameIcon {...props} />;
  if (classId === 'support') return <AmmoIcon {...props} />;
  return <TargetIcon {...props} />;
}
