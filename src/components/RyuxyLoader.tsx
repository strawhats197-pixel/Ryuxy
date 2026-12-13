import React, {useEffect, useId, useState} from 'react';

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

const EYE_WIDTH: Record<RyuxyLoaderVariant, number> = {
  fullscreen: 120,
  section: 92,
  compact: 44,
};

const ANTI_FLICKER_DELAY_MS = 150;

const SNAPPY_EYE_CSS = `
@keyframes rx-snappy-aura {
  0%, 100% {
    transform: scale(0.96);
    opacity: 0.68;
  }
  48% {
    transform: scale(1.05);
    opacity: 0.96;
  }
}

@keyframes rx-snappy-iris-pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 0.94;
  }
  48% {
    transform: scale(1.045);
    opacity: 1;
  }
}

@keyframes rx-snappy-pupil-focus {
  0%, 100% {
    transform: scale(1, 1);
  }
  48% {
    transform: scale(0.84, 1.06);
  }
}

@keyframes rx-snappy-glint-sweep {
  0% {
    transform: rotate(-22deg) translateX(-44px) scaleX(0.42) scaleY(0.72);
    opacity: 0;
  }
  20% {
    transform: rotate(-22deg) translateX(-18px) scaleX(0.94) scaleY(1.06);
    opacity: 0.96;
  }
  48% {
    transform: rotate(-22deg) translateX(2px) scaleX(1.12) scaleY(1.02);
    opacity: 1;
  }
  78%, 100% {
    transform: rotate(-22deg) translateX(44px) scaleX(0.4) scaleY(0.6);
    opacity: 0;
  }
}

@keyframes rx-snappy-spark {
  0%, 24% {
    transform: scale(0.2);
    opacity: 0;
  }
  48% {
    transform: scale(1.12);
    opacity: 1;
  }
  78%, 100% {
    transform: scale(0.15);
    opacity: 0;
  }
}

.rx-snappy-aura {
  transform-box: view-box;
  transform-origin: 64px 38px;
  will-change: transform, opacity;
  animation: rx-snappy-aura 0.85s ease-in-out infinite;
}

.rx-snappy-iris {
  transform-box: view-box;
  transform-origin: 64px 37.5px;
  will-change: transform, opacity;
  animation: rx-snappy-iris-pulse 0.85s ease-in-out infinite;
}

.rx-snappy-pupil {
  transform-box: view-box;
  transform-origin: 64px 37.5px;
  will-change: transform;
  animation: rx-snappy-pupil-focus 0.85s ease-in-out infinite;
}

.rx-snappy-glint {
  transform-box: view-box;
  transform-origin: 64px 38px;
  will-change: transform, opacity;
  animation: rx-snappy-glint-sweep 0.85s ease-in-out infinite;
}

.rx-snappy-spark {
  transform-box: view-box;
  will-change: transform, opacity;
  animation: rx-snappy-spark 0.85s ease-in-out infinite;
}

[data-data-saver="true"] .rx-snappy-aura,
[data-data-saver="true"] .rx-snappy-iris,
[data-data-saver="true"] .rx-snappy-pupil,
[data-data-saver="true"] .rx-snappy-glint,
[data-data-saver="true"] .rx-snappy-spark {
  animation-duration: 1.7s;
}

@media (prefers-reduced-motion: reduce) {
  .rx-snappy-glint,
  .rx-snappy-spark {
    animation: none !important;
    opacity: 0 !important;
  }
  .rx-snappy-aura,
  .rx-snappy-iris,
  .rx-snappy-pupil {
    animation: none !important;
    transform: none !important;
    opacity: 1 !important;
  }
}
`;

interface AwakeningEyeSvgProps {
  width: number;
  isCompact?: boolean;
}

const AwakeningEyeSvg: React.FC<AwakeningEyeSvgProps> = ({width, isCompact = false}) => {
  const uid = useId().replace(/:/g, '');
  const height = Math.round((width * 76) / 128);
  const clipId = `rx-eye-clip-${uid}`;
  const crimsonAuraId = `rx-eye-aura-g-${uid}`;
  const scleraGradId = `rx-eye-sclera-g-${uid}`;
  const irisGradId = `rx-eye-iris-g-${uid}`;
  const cyanSlashId = `rx-eye-slash-g-${uid}`;

  return (
    <>
      <style>{SNAPPY_EYE_CSS}</style>
      <svg
        viewBox="0 0 128 76"
        width={width}
        height={height}
        fill="none"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M21 41 L36 22 L66 15.5 L94 21.5 L107 33.5 L96 47.5 L68 55.5 L35 51 Z" />
          </clipPath>

          {/* Soft ambient crimson bloom (pure radial gradient, zero filter/blur) */}
          <radialGradient id={crimsonAuraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.44" />
            <stop offset="48%" stopColor="#9f1239" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#06080f" stopOpacity="0" />
          </radialGradient>

          {/* Stylized dark anime sclera */}
          <linearGradient id={scleraGradId} x1="20" y1="16" x2="106" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0c101b" />
            <stop offset="52%" stopColor="#141a2b" />
            <stop offset="100%" stopColor="#080b13" />
          </linearGradient>

          {/* Faceted crimson-ruby iris gradient */}
          <radialGradient id={irisGradId} cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="32%" stopColor="#f43f5e" />
            <stop offset="72%" stopColor="#9f1239" />
            <stop offset="100%" stopColor="#4c0519" />
          </radialGradient>

          {/* Electric cyan diagonal glint gradient */}
          <linearGradient id={cyanSlashId} x1="8" y1="38" x2="120" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="22%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#f0f9ff" stopOpacity="1" />
            <stop offset="78%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Ambient crimson radial halo */}
        <ellipse
          cx="64"
          cy="38"
          rx="58"
          ry="32"
          fill={`url(#${crimsonAuraId})`}
          className="rx-snappy-aura"
        />

        {/* Stylized 2D geometric crimson Ryuxy eye (already open from frame 0) */}
        <g>
          {/* Dark angular sclera */}
          <path
            d="M21 41 L36 22 L66 15.5 L94 21.5 L107 33.5 L96 47.5 L68 55.5 L35 51 Z"
            fill={`url(#${scleraGradId})`}
          />

          {/* Iris, pupil, and iris-contained highlights */}
          <g clipPath={`url(#${clipId})`}>
            <g className="rx-snappy-iris">
              <circle cx="64" cy="37.5" r="22.5" fill="#f43f5e" fillOpacity="0.22" />
              <circle
                cx="64"
                cy="37.5"
                r="19.5"
                fill={`url(#${irisGradId})`}
                stroke="#4c0519"
                strokeWidth={isCompact ? 1.8 : 1.3}
              />

              {!isCompact && (
                <g opacity="0.72">
                  <polygon points="64,19 69,28 64,33 59,28" fill="#fda4af" fillOpacity="0.55" />
                  <polygon points="64,56 69,47 64,42 59,47" fill="#be123c" fillOpacity="0.75" />
                  <polygon points="46,37.5 55,33 58,37.5 55,42" fill="#fb7185" fillOpacity="0.48" />
                  <polygon points="82,37.5 73,33 70,37.5 73,42" fill="#fb7185" fillOpacity="0.48" />
                </g>
              )}

              <circle
                cx="64"
                cy="37.5"
                r="13.5"
                stroke="#fda4af"
                strokeOpacity="0.45"
                strokeWidth={isCompact ? 1.1 : 0.85}
              />
            </g>

            {/* Dark vertical slit pupil */}
            <g className="rx-snappy-pupil">
              <path
                d="M64 23.2 L67.8 37.5 L64 51.8 L60.2 37.5 Z"
                fill="#05070e"
                stroke="#fda4af"
                strokeOpacity="0.45"
                strokeWidth="0.65"
              />
            </g>

            {/* Crisp anime catchlight diamonds */}
            <polygon points="56.5,27 58.6,30.2 56.5,33.4 54.4,30.2" fill="#fff1f2" fillOpacity="0.94" />
            {!isCompact && (
              <polygon points="71.5,41 72.9,43 71.5,45 70.1,43" fill="#ffe4e6" fillOpacity="0.78" />
            )}
          </g>

          {/* Subtle crimson inner lash rim */}
          <path
            d="M21 41 L36 22 L66 15.5 L94 21.5 L107 33.5"
            stroke="#f43f5e"
            strokeOpacity="0.68"
            strokeWidth={isCompact ? 1.5 : 1.15}
            strokeLinejoin="miter"
          />
        </g>

        {/* Upper angular crimson-edged obsidian eyelash wing */}
        <g>
          <path
            d="M15 41.5 L34 19.5 L66.5 11.5 L98 18 L117 26.5 L108.5 34.5 L94 22 L66 16 L36 22.5 L20.5 41.5 Z"
            fill="#06080f"
            stroke="#f43f5e"
            strokeWidth={isCompact ? 1.5 : 1.1}
            strokeLinejoin="miter"
          />
          <path
            d="M34 19.5 L66.5 11.5 L98 18 L115 26"
            stroke="#fda4af"
            strokeOpacity="0.6"
            strokeWidth={isCompact ? 0.9 : 0.75}
          />
        </g>

        {/* Lower angular obsidian-and-crimson lash underline */}
        <path
          d="M24 44.5 L36.5 52.5 L68 57.5 L97.5 48.5 L105 40.5 L96 47.2 L68 55 L35.5 50.5 Z"
          fill="#06080f"
          stroke="#f43f5e"
          strokeOpacity="0.85"
          strokeWidth={isCompact ? 1.35 : 0.95}
          strokeLinejoin="miter"
        />

        {/* Crisp electric-cyan diagonal glint sweep across the ruby iris */}
        <g className="rx-snappy-glint">
          <path
            d="M8 38 L64 33 L120 38 L64 43 Z"
            fill="#38bdf8"
            fillOpacity="0.26"
          />
          <path
            d="M12 38 L64 35.4 L116 38 L64 40.6 Z"
            fill={`url(#${cyanSlashId})`}
          />
          <path
            d="M22 38 L64 36.8 L106 38 L64 39.2 Z"
            fill="#f0f9ff"
          />
        </g>

        {/* Crisp electric-cyan diamond glints synced to sweep peak */}
        <g style={{transformOrigin: '38px 47px'}} className="rx-snappy-spark">
          <path d="M38 42.5 L39.2 45.8 L42.5 47 L39.2 48.2 L38 51.5 L36.8 48.2 L33.5 47 L36.8 45.8 Z" fill="#f0f9ff" />
          <circle cx="38" cy="47" r="1.3" fill="#38bdf8" />
        </g>
        <g style={{transformOrigin: '91px 27px'}} className="rx-snappy-spark">
          <path d="M91 22 L92.3 25.7 L96 27 L92.3 28.3 L91 32 L89.7 28.3 L86 27 L89.7 25.7 Z" fill="#f0f9ff" />
          <circle cx="91" cy="27" r="1.4" fill="#38bdf8" />
        </g>
      </svg>
    </>
  );
};

export const RyuxyLoader: React.FC<RyuxyLoaderProps> = ({
  variant = 'section',
  caption,
  className = '',
}) => {
  const resolvedCaption = caption ?? DEFAULT_CAPTIONS[variant];
  const needsDelay = variant === 'fullscreen' || variant === 'section';
  const [visible, setVisible] = useState<boolean>(() => !needsDelay);

  useEffect(() => {
    if (!needsDelay) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, ANTI_FLICKER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [needsDelay]);

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2.5 text-slate-400 select-none ${className}`}
      >
        <AwakeningEyeSvg width={EYE_WIDTH.compact} isCompact />
        {resolvedCaption && (
          <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-slate-400">
            {resolvedCaption}
          </span>
        )}
      </div>
    );
  }

  if (!visible) {
    return null;
  }

  const isFullscreen = variant === 'fullscreen';

  return (
    <div
      role="status"
      aria-live="polite"
      className={
        isFullscreen
          ? `fixed inset-0 z-[180] flex flex-col items-center justify-center gap-5 bg-[#06080f] text-[var(--rx-text,#f8fafc)] px-6 select-none ${className}`
          : `w-full min-h-[220px] flex flex-col items-center justify-center gap-4 py-12 px-4 text-[var(--rx-text,#f8fafc)] select-none ${className}`
      }
    >
      <AwakeningEyeSvg width={EYE_WIDTH[variant]} />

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
