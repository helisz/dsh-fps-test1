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

const strokeProps = {
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
};

export function BackIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M20 12H4M10 5L3 12l7 7" />
    </svg>
  );
}

export function SettingsIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M9 3h6l1 3 3 1 2 4-2 2v3l-3 2-1 3H9l-1-3-3-2v-3l-2-2 2-4 3-1z" />
      <path d="M12 9l3 3-3 3-3-3z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function QuestionIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M5 3h14v18H5zM9 8l3-2 3 2v2l-3 2v3" />
      <path d="M12 17.5v1" strokeWidth="2.2" />
    </svg>
  );
}

export function WindowIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M3 5h18v14H3zM3 9h18M7 7h1M10 7h1" />
    </svg>
  );
}

export function ClockIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M12 2l8 4v12l-8 4-8-4V6z" />
      <path d="M12 7v5l4 2" />
    </svg>
  );
}

export function CoinIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M12 2l8 5v10l-8 5-8-5V7z" />
      <path d="M12 7l5 5-5 5-5-5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CloseIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}

export function FlagIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M5 21V3h2v18z" />
      <path d="M7 4h12l-3 4 3 4H7z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function RefreshIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M20 11a8 8 0 0 0-14.5-4.3M4 13a8 8 0 0 0 14.5 4.3" />
      <path d="M5 3v4h4M19 21v-4h-4" />
    </svg>
  );
}

export function ChevronIcon({ size, ...props }: IconProps) {
  return (
    <svg {...base(size, '0 0 24 24', props)} {...strokeProps}>
      <path d="M6 8l6 8 6-8" />
    </svg>
  );
}
