import type { SVGProps } from 'react';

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

export function BackIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function SettingsIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h6M14 17h6" />
      <circle cx="14" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="12" cy="17" r="2" />
    </svg>
  );
}

export function QuestionIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.7" />
      <path d="M9.5 9.3a2.6 2.6 0 115 1.1c-.5 1.2-2.2 1.4-2.6 3" />
      <circle cx="12" cy="17.1" r=".8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function WindowIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M12 4v16M4 12h16" />
    </svg>
  );
}

export function ClockIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.7" />
      <path d="M12 7v5l3.3 2" />
    </svg>
  );
}

export function CoinIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7.2l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function FlagIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 21V3.5" />
      <path d="M7 4.5h11.5l-2.8 4.2 2.8 4.2H7V4.5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ChevronIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
