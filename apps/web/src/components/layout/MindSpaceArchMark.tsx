import { useId } from 'react';
import { cn } from '../../lib/utils';

interface MindSpaceArchMarkProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

const ARCH_PATH =
  'M 413.5,614 C 413.5,497.6 509,403.5 626.75,403.5 C 744.5,403.5 840,497.6 840,614 V 727 C 840,771.3 813.8,800.75 773,800.75 H 751 C 711.5,800.75 686.5,772.7 686.5,735.5 V 631 C 686.5,598 659.75,571.25 626.75,571.25 C 593.75,571.25 567,598 567,631 V 735.5 C 567,772.7 542,800.75 502.5,800.75 H 480.5 C 439.7,800.75 413.5,771.3 413.5,727 Z M 447.5,727 C 447.5,751 460.8,766 482.5,766 H 502 C 522.6,766 532.75,752.9 532.75,733.5 V 631 C 532.75,579.1 574.85,536.75 626.75,536.75 C 678.65,536.75 720.75,579.1 720.75,631 V 733.5 C 720.75,752.9 730.9,766 751.5,766 H 771 C 792.7,766 806,751 806,727 V 614 C 806,516.8 725.75,438 626.75,438 C 527.75,438 447.5,516.8 447.5,614 Z';

export function MindSpaceArchMark({
  size = 44,
  animated = false,
  className,
}: MindSpaceArchMarkProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `ms-arch-clip-${safeId}`;
  const glowId = `ms-arch-glow-${safeId}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="366.75 342.125 520 520"
      aria-hidden="true"
      className={cn('shrink-0 overflow-visible', className)}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={ARCH_PATH} />
        </clipPath>
        <radialGradient id={glowId} cx="50%" cy="62%" r="52%">
          <stop offset="0%" stopColor="var(--zine-marigold, #f2a900)" stopOpacity="0.42" />
          <stop offset="55%" stopColor="var(--zine-cinnabar, #e33529)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--zine-cinnabar, #e33529)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {animated && (
        <ellipse
          cx="626.75"
          cy="628"
          rx="200"
          ry="210"
          fill={`url(#${glowId})`}
          className="zine-portal-glow"
        />
      )}

      {/* Main arch fill */}
      <path
        d={ARCH_PATH}
        fill="var(--zine-ink, #1c1b1a)"
        className={animated ? 'zine-arch-fill' : undefined}
      />

      {/* Warm apex & inner portal highlight matching the official mark */}
      <g clipPath={`url(#${clipId})`} className={animated ? 'zine-arch-fill' : undefined}>
        <path d="M 458,400 L 626.75,153 L 796,400 L 718,502 H 533 Z" fill="#ff8658" />
        <path d="M 529,530 H 724.5 V 735.5 H 529 Z" fill="#ff8658" />
      </g>

      {/* Animated stroke draw pass on startup */}
      {animated && (
        <path
          d={ARCH_PATH}
          pathLength={1800}
          fill="none"
          stroke="var(--zine-cinnabar, #e33529)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="zine-arch-outline"
        />
      )}
    </svg>
  );
}
