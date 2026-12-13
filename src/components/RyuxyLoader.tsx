import React from 'react';

export type RyuxyLoaderVariant = 'fullscreen' | 'section' | 'compact';

export interface RyuxyLoaderProps {
  variant?: RyuxyLoaderVariant;
  caption?: string;
  className?: string;
}

const DEFAULT_CAPTIONS: Record<RyuxyLoaderVariant, string> = {
  fullscreen: 'Syncing your vault…',
  section: 'Loading…',
  compact: 'Scanning archives…',
};

export const RyuxyLoader: React.FC<RyuxyLoaderProps> = ({
  variant = 'section',
  caption,
  className = '',
}) => {
  const resolvedCaption = caption ?? DEFAULT_CAPTIONS[variant];

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2.5 text-slate-400 select-none ${className}`}
      >
        <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0">
          <svg
            viewBox="0 0 40 40"
            width="20"
            height="20"
            className="absolute inset-0 w-full h-full rx-loader-arc-cw"
            aria-hidden="true"
          >
            <circle
              cx="20"
              cy="20"
              r="16.5"
              fill="none"
              stroke="#f43f5e"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="34 70"
            />
          </svg>
          <svg
            viewBox="0 0 40 40"
            width="20"
            height="20"
            className="absolute inset-0 w-full h-full rx-loader-arc-ccw"
            aria-hidden="true"
          >
            <circle
              cx="20"
              cy="20"
              r="11.5"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="24 48"
            />
          </svg>
          <svg
            viewBox="0 0 16 16"
            width="9"
            height="9"
            className="relative rx-loader-core"
            aria-hidden="true"
          >
            <path
              d="M8 1.2L9.75 6.25L14.8 8L9.75 9.75L8 14.8L6.25 9.75L1.2 8L6.25 6.25Z"
              fill="#f8fafc"
            />
          </svg>
        </span>
        {resolvedCaption && (
          <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-slate-400">
            {resolvedCaption}
          </span>
        )}
      </div>
    );
  }

  const isFullscreen = variant === 'fullscreen';
  const size = isFullscreen ? 68 : 48;

  return (
    <div
      role="status"
      aria-live="polite"
      className={
        isFullscreen
          ? `fixed inset-0 z-[180] flex flex-col items-center justify-center gap-4 bg-[var(--rx-bg,#07090f)] text-[var(--rx-text,#f8fafc)] px-6 select-none ${className}`
          : `w-full min-h-[220px] flex flex-col items-center justify-center gap-3.5 py-12 px-4 text-[var(--rx-text,#f8fafc)] select-none ${className}`
      }
    >
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{width: size, height: size}}
      >
        {/* Subtle static obsidian medallion core */}
        <div
          className="absolute inset-1 rounded-full bg-[#0a0d16] border border-white/[0.06]"
          aria-hidden="true"
        />

        {/* Outer crimson orbital arc (clockwise) */}
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className="absolute inset-0 w-full h-full rx-loader-arc-cw"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="28.5"
            fill="none"
            stroke="#f43f5e"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <circle
            cx="32"
            cy="32"
            r="28.5"
            fill="none"
            stroke="#f43f5e"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="58 122"
          />
        </svg>

        {/* Inner cyan orbital arc (counter-clockwise) */}
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className="absolute inset-0 w-full h-full rx-loader-arc-ccw"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="20.5"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <circle
            cx="32"
            cy="32"
            r="20.5"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="42 88"
          />
        </svg>

        {/* Crisp 4-point diamond spark core with breathing pulse */}
        <svg
          viewBox="0 0 24 24"
          width={isFullscreen ? 20 : 15}
          height={isFullscreen ? 20 : 15}
          className="relative rx-loader-core"
          aria-hidden="true"
        >
          <path
            d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z"
            fill="#f8fafc"
          />
          <circle cx="12" cy="12" r="2.2" fill="#f43f5e" />
        </svg>
      </div>

      {resolvedCaption && (
        <p
          className={
            isFullscreen
              ? 'text-xs font-medium tracking-[0.2em] uppercase text-slate-400 text-center'
              : 'text-[11px] font-medium tracking-[0.16em] uppercase text-slate-400 text-center'
          }
        >
          {resolvedCaption}
        </p>
      )}
    </div>
  );
};
