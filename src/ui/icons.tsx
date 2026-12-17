import type { SVGProps } from 'react';
import type { KillCause, SkillId, TdmClassId, ThrowableId } from '../game/types';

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
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 12 12)`}>
          <line x1="12" y1="12" x2="12" y2="2.6" />
          <path d="M12 5.2l-2.2-1.7M12 5.2l2.2-1.7M12 9.1l-1.5-1.1M12 9.1l1.5-1.1" />
        </g>
      ))}
    </svg>
  );
}

export function BotIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9.5a2 2 0 012-2h10a2 2 0 012 2v7a2 2 0 01-2 2H7a2 2 0 01-2-2z" />
      <path d="M12 4v3.4M9.2 4.5h5.6" />
      <circle cx="9.2" cy="12.4" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="12.4" r="1.15" fill="currentColor" stroke="none" />
      <path d="M9.3 16h5.4M8 19.8l-1 2M16 19.8l1 2" />
    </svg>
  );
}

export function SkullIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path
        d="M12 2.6c-4.6 0-7.7 3.1-7.7 7.3 0 2.5 1.1 4.1 2.5 5.3v2.2c0 1.1.9 2 2 2h1v1.7h4.4V19.4h1c1.1 0 2-.9 2-2v-2.2c1.4-1.2 2.5-2.8 2.5-5.3 0-4.2-3.1-7.3-7.7-7.3z"
        fill="currentColor"
      />
      <circle cx="8.8" cy="10.3" r="1.7" fill="#0b1d35" />
      <circle cx="15.2" cy="10.3" r="1.7" fill="#0b1d35" />
      <path d="M11.25 14.1L12 16l.75-1.9z" fill="#0b1d35" />
      <path d="M10.1 19.4v1.8M13.9 19.4v1.8" stroke="#0b1d35" strokeWidth="1" />
    </svg>
  );
}

export function CrossIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M12 4v16M4 12h16" />
    </svg>
  );
}

export function HeartIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path
        d="M12 20.9S4.5 16.1 3.1 11.2C2 7.5 4.5 4.6 7.7 4.6c1.8 0 3.2.9 4.3 2.5 1.1-1.6 2.5-2.5 4.3-2.5 3.2 0 5.7 2.9 4.6 6.6C19.5 16.1 12 20.9 12 20.9z"
        fill="currentColor"
      />
      <path d="M7.1 8.4c.6-1.2 1.7-1.7 2.9-1.6" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HeadshotIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="6.4" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      <path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3" />
    </svg>
  );
}

export function CrownIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path d="M3.2 7.2l4.3 4L12 4l4.5 7.2 4.3-4-1.9 10.2H5.1z" fill="currentColor" />
      <rect x="5.6" y="19" width="12.8" height="1.9" rx="0.8" fill="currentColor" />
    </svg>
  );
}

export function DropIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path d="M12 2.8s6.2 6.6 6.2 11.2A6.2 6.2 0 0112 20.2a6.2 6.2 0 01-6.2-6.2C5.8 9.4 12 2.8 12 2.8z" fill="currentColor" />
      <path d="M9.4 13.4c.3 1.7 1.2 2.8 2.6 3.2" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function WeaponIcon({ weapon, size, ...props }: IconProps & { weapon: KillCause }) {
  const view = '0 0 96 32';
  return (
    <svg {...base(size ?? 64, view, props)}>
      {weapon === 'pistol' && (
        <g fill="currentColor">
          <rect x="22" y="9" width="46" height="8" rx="1.6" />
          <rect x="61" y="10.5" width="13" height="4" rx="1.5" />
          <path d="M25 17h17l4 11H34l-3-7-2 7h-8l4-11z" />
          <rect x="26" y="6.5" width="5" height="2.5" rx="1" />
          <rect x="59" y="6.5" width="4" height="2.5" rx="1" />
        </g>
      )}
      {weapon === 'smg' && (
        <g fill="currentColor">
          <path d="M10 13h12V9h8v4h26l4 2h14v4H60l-2 5H44v6h-7v-6h-4l-2 6h-8l3-8H10z" />
          <rect x="16" y="11" width="4" height="6" rx="1" />
          <path d="M65 19h19l4 4H67z" opacity=".7" />
          <rect x="46" y="4" width="15" height="3" rx="1.2" />
        </g>
      )}
      {weapon === 'sniper' && (
        <g fill="currentColor">
          <path d="M5 15h10v-1h12l6-3h10l3 3h5l3 2h22l8 1v3H66l-4 1H50l-4-2H35l2 5h-7l-3-6H5z" />
          <rect x="33" y="8" width="28" height="5" rx="2.5" />
          <rect x="27" y="9.5" width="5" height="3" rx="1" />
          <rect x="63" y="9.5" width="5" height="3" rx="1" />
          <rect x="15" y="12.5" width="2.2" height="5" rx="1" />
          <path d="M52 19l2 8h2l-1-8zM57 19l2 8h2l-1-8z" opacity=".8" />
          <rect x="83" y="15" width="8" height="4" rx="1.4" />
        </g>
      )}
      {weapon === 'shotgun' && (
        <g fill="currentColor">
          <path d="M5 15h12l3-3h7l2 3h34l6 2v4H64l-2 3H43l-2-3H20l-4 5H5z" />
          <rect x="34" y="18" width="24" height="5" rx="1.6" />
          <rect x="67" y="18" width="22" height="4" rx="1.5" opacity=".7" />
          <rect x="49" y="10" width="7" height="2.4" rx="1" />
        </g>
      )}
      {weapon === 'lmg' && (
        <g fill="currentColor">
          <path d="M4 15h10v-4h6v4h18l4-2h22l4 2h16l4 1v5H70l-2 2H50l-2 4H35l-1-4H4z" />
          <rect x="26" y="21" width="18" height="7" rx="1.8" />
          <path d="M74 21l6 8h3l-3-8zM84 21l6 8h2l-2-8z" opacity=".8" />
          <rect x="18" y="11" width="6" height="3" rx="1" />
          <rect x="87" y="15" width="8" height="5" rx="1.5" />
        </g>
      )}
      {weapon === 'grenade' && (
        <g fill="currentColor">
          <circle cx="48" cy="18" r="11.4" />
          <rect x="41.5" y="3.6" width="13" height="7.2" rx="2.4" />
          <path d="M54.5 7.2h6l5.5-4.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M30 18h-9M66 18h9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity=".6" />
          <circle cx="70" cy="3.4" r="2.8" />
          <path d="M41.5 14.8c-1.2 1.8-1.6 3.8-1.2 5.8" fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function TargetIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.7">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 1.8v4.4M12 17.8v4.4M1.8 12h4.4M17.8 12h4.4" strokeLinecap="round" />
    </svg>
  );
}

export function BoltIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path d="M13.4 2.3L4.6 14h5.2l-1 7.7L18.9 9.4h-5.3z" fill="currentColor" />
    </svg>
  );
}

export function FlameIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path d="M13 2.2c.5 3.2-2.8 4.7-2.8 7.6 0 1.2.7 2 1.6 2.4-.2-1.5.6-2.6 1.6-3.6.3 2.4 3.3 3.3 3.3 6.6 0 2.9-2.3 5.5-5.3 5.5-3.2 0-5.7-2.4-5.7-5.6 0-4.3 5.3-6.5 7.3-12.9z" fill="currentColor" />
    </svg>
  );
}

export function JumpIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20V5M6 11l6-6 6 6" />
      <path d="M5 21h14" />
    </svg>
  );
}

export function ReloadIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11a8 8 0 10-2.3 6.3" />
      <path d="M20 4v7h-7" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}

export function FullscreenIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}

export function GrenadeIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <circle cx="12" cy="14.2" r="6.2" fill="currentColor" />
      <rect x="9" y="5.2" width="6" height="3.6" rx="1.2" fill="currentColor" />
      <path d="M15 6.8h3.2l1.8-1.8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="20.4" cy="4.4" r="1.3" fill="currentColor" />
      <path d="M6.3 12.4c-.7 1-.9 2.1-.7 3.2" fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlashbangIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <rect x="8" y="6.4" width="8" height="13" rx="3" fill="currentColor" />
      <rect x="9.2" y="3.4" width="5.6" height="3.4" rx="1.2" fill="currentColor" />
      <path d="M15.6 8.2l3-1.8M16.4 12h3.4M15.6 15.8l3 1.8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M10.6 9.4v6.2" fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function AmmoIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <path d="M5.4 8.4h3.2v9.2H5.4zM10.4 6.4h3.2v11.2h-3.2zM15.4 8.4h3.2v9.2h-3.2z" fill="currentColor" />
      <path d="M5.4 6.6c.5-1 1.5-1.5 1.6-2.6.2 1.1 1.1 1.6 1.6 2.6zM10.4 4.2c.6-1 1.5-1.5 1.6-2.6.2 1.1 1.1 1.6 1.6 2.6zM15.4 6.6c.5-1 1.5-1.5 1.6-2.6.2 1.1 1.1 1.6 1.6 2.6z" fill="currentColor" />
      <rect x="3.4" y="17.6" width="17.2" height="3" rx="1.2" fill="currentColor" opacity=".55" />
    </svg>
  );
}

export function ClassIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.2l7 2.8v5c0 4.2-2.8 7.6-7 9-4.2-1.4-7-4.8-7-9v-5z" />
      <path d="M9.2 9.6l2.8 2.8 2.8-2.8M12 12.4v4.2" />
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
