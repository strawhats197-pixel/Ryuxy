import React, {useEffect, useId, useMemo, useState} from 'react';
import {
  COLLECTOR_EMBLEMS,
  CollectorEmblemKey,
  getCollectorEmblemMeta,
} from '../services/collectorEmblems';

export interface CollectorEmblemProps {
  emblemKey: CollectorEmblemKey;
  sizePx?: number;
  className?: string;
  showAmbientGlow?: boolean;
  /** Slight crisp shadow toggle for micro inline pills & avatar badges */
  crisp?: boolean;
  /** Skip outer SVG bezel rings/spikes and clip scaled crest art inside a circular frame */
  hideBezel?: boolean;
}

/**
 * Tier-escalating architectural bezel & silhouette breakout frame rendered
 * cleanly over/around the frosted-obsidian medallion PNG with overflow-visible.
 * Escalates authentically from restrained Lv.1 Titanium coin -> riveted Knight ->
 * octagonal diamond-cornered Elite -> solar-spiked Emperor -> celestial-breakout Transcended,
 * plus hexagonal Sentinel & sovereign layered 24k Monarch.
 */
const TierBezelArchitecture: React.FC<{
  emblemKey: CollectorEmblemKey;
  compact: boolean;
}> = ({emblemKey, compact}) => {
  const uid = useId().replace(/:/g, '');
  const meta = COLLECTOR_EMBLEMS[emblemKey] ?? COLLECTOR_EMBLEMS.newbie;

  // Compact micro rendering (<=26px on small header avatars) keeps silhouettes clean & legible
  const sw = compact ? 2.4 : 1.55;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-20"
    >
      <defs>
        <linearGradient id={`rx-bz-m-${uid}`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={meta.lightHex} />
          <stop offset="48%" stopColor={meta.midHex} />
          <stop offset="100%" stopColor={meta.deepHex} />
        </linearGradient>
        <linearGradient id={`rx-bz-hi-${uid}`} x1="18" y1="10" x2="96" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="42%" stopColor={meta.lightHex} stopOpacity="0.92" />
          <stop offset="100%" stopColor={meta.midHex} stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id={`rx-bz-emp-${uid}`} x1="12" y1="10" x2="108" y2="110" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="38%" stopColor="#fb923c" />
          <stop offset="72%" stopColor="#ea580c" />
          <stop offset="100%" stopColor="#9a3412" />
        </linearGradient>
        <linearGradient id={`rx-bz-opal-${uid}`} x1="8" y1="8" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="35%" stopColor="#a5f3fc" />
          <stop offset="70%" stopColor="#f5d0fe" />
          <stop offset="100%" stopColor="#fef3c7" />
        </linearGradient>
        <linearGradient id={`rx-bz-monarch-rg-${uid}`} x1="10" y1="8" x2="110" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7f5" />
          <stop offset="28%" stopColor="#f2c9bc" />
          <stop offset="66%" stopColor="#dda698" />
          <stop offset="100%" stopColor="#a87164" />
        </linearGradient>
        <linearGradient id={`rx-bz-monarch-arc-${uid}`} x1="9" y1="60" x2="111" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.18" />
          <stop offset="20%" stopColor="#2dd4bf" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#f2c9bc" stopOpacity="1" />
          <stop offset="80%" stopColor="#2dd4bf" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {/* Lv. 1 — Newbie: Restrained single-ring brushed-titanium obsidian coin */}
      {emblemKey === 'newbie' && (
        <circle
          cx="60"
          cy="60"
          r="59"
          stroke={`url(#rx-bz-m-${uid})`}
          strokeWidth={compact ? 2.2 : 1.4}
          strokeOpacity="0.82"
        />
      )}

      {/* Lv. 25 — Wanderer: Sleek circular obsidian medallion with engraved glacial-jade compass ticks */}
      {emblemKey === 'wanderer' && (
        <g>
          <circle
            cx="60"
            cy="60"
            r="59.5"
            stroke={`url(#rx-bz-m-${uid})`}
            strokeWidth={sw}
            strokeOpacity="0.9"
          />
          {!compact &&
            [0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <path d="M60 -2.5 L62.2 2.2 L60 4.5 L57.8 2.2 Z" fill={meta.lightHex} />
              </g>
            ))}
        </g>
      )}

      {/* Lv. 50 — Awakened: Deeper beveled velvet-ruby rim + sharp angular inner flare accents */}
      {emblemKey === 'otaku' && (
        <g>
          <circle
            cx="60"
            cy="60"
            r="60"
            stroke={`url(#rx-bz-m-${uid})`}
            strokeWidth={compact ? 2.6 : 2.1}
          />
          <circle
            cx="60"
            cy="60"
            r="56.5"
            stroke={meta.lightHex}
            strokeOpacity="0.34"
            strokeWidth="0.9"
          />
          {!compact &&
            [0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <path
                  d="M60 -4 L63.5 1.8 L60 5 L56.5 1.8 Z"
                  fill={`url(#rx-bz-m-${uid})`}
                  stroke={meta.lightHex}
                  strokeWidth="0.65"
                />
              </g>
            ))}
        </g>
      )}

      {/* Lv. 75 — Knight: Sculpted double-bezel metallic frame with 4 cardinal riveted notches */}
      {emblemKey === 'knight' && (
        <g>
          <circle
            cx="60"
            cy="60"
            r="62"
            stroke={`url(#rx-bz-m-${uid})`}
            strokeWidth={compact ? 2.6 : 2.1}
          />
          <circle
            cx="60"
            cy="60"
            r="57.8"
            stroke={meta.lightHex}
            strokeWidth="1.15"
            strokeOpacity="0.58"
          />
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <path
                d="M54 -3.2 L66 -3.2 L64 4.2 L56 4.2 Z"
                fill="#0b1224"
                stroke={`url(#rx-bz-hi-${uid})`}
                strokeWidth={compact ? 1.4 : 1.15}
                strokeLinejoin="round"
              />
              {!compact && <circle cx="60" cy="0.5" r="1.65" fill={meta.lightHex} />}
            </g>
          ))}
        </g>
      )}

      {/* Lv. 100 — Elite: Sculpted octagonal/fluted royal double-bezel with 4 protruding diamond-cut corner accents */}
      {emblemKey === 'elite' && (
        <g>
          {/* Outer sculpted octagonal double-bezel */}
          <polygon
            points="60,-5.5 106.3,13.7 125.5,60 106.3,106.3 60,125.5 13.7,106.3 -5.5,60 13.7,13.7"
            fill="none"
            stroke={`url(#rx-bz-m-${uid})`}
            strokeWidth={compact ? 2.8 : 2.2}
            strokeLinejoin="round"
          />
          <polygon
            points="60,-1.5 103.5,16.5 121.5,60 103.5,103.5 60,121.5 16.5,103.5 -1.5,60 16.5,16.5"
            fill="none"
            stroke={meta.lightHex}
            strokeWidth="0.95"
            strokeOpacity="0.55"
            strokeLinejoin="round"
          />
          {/* 4 protruding diamond-cut amethyst corner accents */}
          {[45, 135, 225, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <polygon
                points="60,-10.5 65.5,-3 60,3.5 54.5,-3"
                fill={`url(#rx-bz-m-${uid})`}
                stroke={meta.lightHex}
                strokeWidth={compact ? 1.2 : 0.95}
              />
              {!compact && <polygon points="60,-7.5 62.5,-3 60,0.5 57.5,-3" fill={meta.lightHex} opacity="0.85" />}
            </g>
          ))}
        </g>
      )}

      {/* Lv. 150 — Emperor: Ornate notched imperial bezel with forged solar-flare rim spikes (ZERO crown) */}
      {emblemKey === 'emperor' && (
        <g>
          <circle
            cx="60"
            cy="60"
            r="62.2"
            stroke={`url(#rx-bz-emp-${uid})`}
            strokeWidth={compact ? 2.8 : 2.3}
          />
          <circle
            cx="60"
            cy="60"
            r="58.4"
            stroke="#fef08a"
            strokeOpacity="0.48"
            strokeWidth="1"
          />
          {/* 8 forged solar-flare rim spikes breaking past the circle */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => {
            const major = idx % 2 === 0;
            return (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <path
                  d={
                    major
                      ? 'M60 -11.5 L64.5 -0.8 L60 3.2 L55.5 -0.8 Z'
                      : 'M60 -7.5 L63 -1.2 L60 1.8 L57 -1.2 Z'
                  }
                  fill={`url(#rx-bz-emp-${uid})`}
                  stroke="#fef08a"
                  strokeWidth={major ? 0.9 : 0.65}
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Lv. 199 — Transcended: Celestial breakout silhouette (4 razor-sharp diamond-star points + subtle celestial halo arcs) */}
      {emblemKey === 'transcended' && (
        <g>
          {/* Subtle celestial halo arcs extending outside the circular frame */}
          {!compact && (
            <>
              <path
                d="M17 17 A61 61 0 0 1 103 17"
                stroke={`url(#rx-bz-opal-${uid})`}
                strokeWidth="1.25"
                strokeOpacity="0.72"
                strokeLinecap="round"
                transform="translate(0 -9)"
              />
              <path
                d="M17 103 A61 61 0 0 0 103 103"
                stroke={`url(#rx-bz-opal-${uid})`}
                strokeWidth="1.25"
                strokeOpacity="0.72"
                strokeLinecap="round"
                transform="translate(0 9)"
              />
            </>
          )}
          <circle
            cx="60"
            cy="60"
            r="61.2"
            stroke={`url(#rx-bz-opal-${uid})`}
            strokeWidth={compact ? 2.6 : 1.9}
          />
          {/* 4 razor-sharp prismatic diamond-star points breaking cleanly past the frame */}
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <path
                d="M60 -14.5 L65.5 -1.5 L60 4.5 L54.5 -1.5 Z"
                fill={`url(#rx-bz-opal-${uid})`}
                stroke="#ffffff"
                strokeWidth={compact ? 1.1 : 0.85}
                strokeLinejoin="round"
              />
              {!compact && (
                <path d="M60 -11.5 L62.2 -1.8 L60 1.8 L57.8 -1.8 Z" fill="#ffffff" opacity="0.88" />
              )}
            </g>
          ))}
          {/* Fine diagonal celestial micro-spires */}
          {!compact &&
            [45, 135, 225, 315].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <path
                  d="M60 -7.5 L62.4 -1.5 L60 1.2 L57.6 -1.5 Z"
                  fill="#a5f3fc"
                  opacity="0.9"
                />
              </g>
            ))}
        </g>
      )}

      {/* Role — Sentinel: Sculpted hexagonal-accented guardian bezel with electric-sapphire edge light */}
      {emblemKey === 'sentinel' && (
        <g>
          <polygon
            points="60,-6.5 117.6,26.8 117.6,93.2 60,126.5 2.4,93.2 2.4,26.8"
            fill="none"
            stroke={`url(#rx-bz-m-${uid})`}
            strokeWidth={compact ? 2.8 : 2.25}
            strokeLinejoin="round"
          />
          <polygon
            points="60,-2.2 113.8,28.9 113.8,91.1 60,122.2 6.2,91.1 6.2,28.9"
            fill="none"
            stroke="#e0f2fe"
            strokeOpacity="0.52"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          {/* Top & bottom aegis keystone chevrons */}
          {[0, 180].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <path
                d="M52 -2.5 L60 -9.5 L68 -2.5 L60 2 Z"
                fill={`url(#rx-bz-m-${uid})`}
                stroke="#e0f2fe"
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
            </g>
          ))}
        </g>
      )}

      {/* Role — Monarch: Layered Sovereign Crown-Ring bezel (static dual-tone rings, top/bottom halo arcs, 4 cardinal two-tone spires + 4 diagonal micro-spikes) */}
      {emblemKey === 'monarch' && (
        <g>
          {/* Outer sculpted blush rose-gold ring */}
          <circle
            cx="60"
            cy="60"
            r="61.4"
            stroke={`url(#rx-bz-monarch-rg-${uid})`}
            strokeWidth={compact ? 2.6 : 2.1}
          />
          {/* Recessed inner luminous teal-sapphire hairline ring */}
          <circle
            cx="60"
            cy="60"
            r="58.2"
            stroke="#2dd4bf"
            strokeOpacity="0.62"
            strokeWidth="0.9"
          />

          {/* Subtle static floating outer sovereign halo arcs at top & bottom */}
          {!compact && (
            <>
              <path
                d="M 9.6 17.7 A 65.8 65.8 0 0 1 110.4 17.7"
                stroke={`url(#rx-bz-monarch-arc-${uid})`}
                strokeWidth="1.15"
                strokeOpacity="0.68"
                strokeLinecap="round"
              />
              <path
                d="M 9.6 102.3 A 65.8 65.8 0 0 0 110.4 102.3"
                stroke={`url(#rx-bz-monarch-arc-${uid})`}
                strokeWidth="1.15"
                strokeOpacity="0.68"
                strokeLinecap="round"
              />
            </>
          )}

          {/* 4 Cardinal Faceted Diamond-Spires with two-tone specular facet + inlaid teal-sapphire diamond pip */}
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <path
                d="M60 -12.6 L64.5 -1.4 L60 2.0 L55.5 -1.4 Z"
                fill={`url(#rx-bz-monarch-rg-${uid})`}
                stroke="#f2c9bc"
                strokeWidth="0.7"
                strokeLinejoin="round"
              />
              <path
                d="M60 -12.4 L60 0.2 L55.8 -1.4 Z"
                fill="#fff7f5"
                fillOpacity="0.62"
              />
              <path
                d="M60 -12.2 L60 0.4"
                stroke="#fff7f5"
                strokeWidth="0.55"
                strokeLinecap="round"
              />
              <path
                d="M60 -2.2 L61.5 -0.4 L60 1.4 L58.5 -0.4 Z"
                fill="#2dd4bf"
                stroke="#ccfbf1"
                strokeWidth="0.35"
                strokeLinejoin="round"
              />
            </g>
          ))}

          {/* 4 Diagonal Sleek Micro-Spikes with subtle teal-sapphire tips */}
          {!compact &&
            [45, 135, 225, 315].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <path
                  d="M60 -9.0 L62.1 -1.1 L60 1.2 L57.9 -1.1 Z"
                  fill={`url(#rx-bz-monarch-rg-${uid})`}
                  stroke="#f2c9bc"
                  strokeWidth="0.55"
                  strokeLinejoin="round"
                />
                <path
                  d="M60 -9.0 L61.0 -5.2 L60 -4.2 L59.0 -5.2 Z"
                  fill="#2dd4bf"
                  fillOpacity="0.9"
                />
              </g>
            ))}
        </g>
      )}
    </svg>
  );
};

/**
 * Luxury Frosted-Obsidian & Jewel-Metal Collector Emblem.
 * Combines the high-resolution studio-lit medallion PNG (`public/crests/*.png`)
 * with tier-escalating architectural bezels and breakout silhouettes (`overflow-visible`).
 */
export const CollectorEmblem: React.FC<CollectorEmblemProps> = ({
  emblemKey,
  sizePx = 48,
  className = '',
  showAmbientGlow = false,
  crisp = false,
  hideBezel = false,
}) => {
  const meta = getCollectorEmblemMeta(emblemKey);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [meta.imageSrc]);

  const compact = sizePx <= 28;
  const isBreakoutTier =
    emblemKey === 'elite' ||
    emblemKey === 'emperor' ||
    emblemKey === 'transcended' ||
    emblemKey === 'sentinel' ||
    emblemKey === 'monarch';

  return (
    <span
      data-collector-emblem={emblemKey}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        hideBezel ? 'rounded-full overflow-hidden' : 'overflow-visible'
      } ${className}`}
      style={{width: sizePx, height: sizePx}}
      aria-label={`${meta.title} — ${meta.materialName} Collector Emblem`}
    >
      {showAmbientGlow && !hideBezel && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-full"
          style={{
            background: `radial-gradient(circle, ${meta.glowRgba} 0%, transparent 72%)`,
          }}
        />
      )}

      {!imgFailed ? (
        <img
          src={meta.imageSrc}
          alt={`${meta.title} — ${meta.materialName} Collector Emblem`}
          draggable={false}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`relative z-10 w-full h-full rounded-full object-cover ${
            hideBezel ? 'scale-[1.08]' : ''
          }`}
          style={
            crisp || hideBezel
              ? undefined
              : {
                  filter: `drop-shadow(0 4px ${isBreakoutTier ? 14 : 10}px ${meta.glowRgba})`,
                }
          }
        />
      ) : (
        <span
          aria-hidden="true"
          className="relative z-10 w-full h-full rounded-full flex items-center justify-center font-display font-black uppercase"
          style={{
            background: `radial-gradient(circle at 35% 28%, #1a2135 0%, #090d17 64%, #05070c 100%)`,
            border: `1.5px solid ${meta.midHex}`,
            color: meta.lightHex,
            fontSize: Math.max(10, Math.round(sizePx * 0.38)),
            boxShadow: crisp ? undefined : `0 3px 10px ${meta.glowRgba}`,
          }}
        >
          {meta.title.charAt(0)}
        </span>
      )}

      {/* Steady teal-sapphire crystal sheen centered on Monarch's star gem */}
      {emblemKey === 'monarch' && !imgFailed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-10 rounded-full mix-blend-screen"
          style={{
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: '22%',
            height: '22%',
            opacity: 0.65,
            background:
              'radial-gradient(circle, rgba(204, 251, 241, 0.88) 0%, rgba(45, 212, 191, 0.56) 40%, rgba(15, 118, 110, 0.16) 72%, transparent 100%)',
          }}
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: '24%',
              height: '24%',
              background:
                'radial-gradient(circle, #ffffff 0%, #ccfbf1 48%, transparent 100%)',
            }}
          />
        </span>
      )}

      {/* Steady electric-sapphire crystal sheen centered on Sentinel's Aegis star core */}
      {emblemKey === 'sentinel' && !imgFailed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-10 rounded-full mix-blend-screen"
          style={{
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: '22%',
            height: '22%',
            opacity: 0.55,
            background:
              'radial-gradient(circle, rgba(224, 242, 254, 0.90) 0%, rgba(56, 189, 248, 0.56) 40%, rgba(2, 132, 199, 0.16) 72%, transparent 100%)',
          }}
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: '24%',
              height: '24%',
              background:
                'radial-gradient(circle, #ffffff 0%, #e0f2fe 48%, transparent 100%)',
            }}
          />
        </span>
      )}

      {/* Tier-escalating sculptural bezel & breakout silhouette */}
      {!hideBezel && <TierBezelArchitecture emblemKey={emblemKey} compact={compact} />}
    </span>
  );
};

export interface CollectorEmblemAssemblyStageProps {
  emblemKey: CollectorEmblemKey;
  sizePx?: number;
  /** Incrementing playKey cleanly remounts & replays the 3-beat forging sequence */
  playKey?: number;
  reducedMotion?: boolean;
  className?: string;
}

const CONVERGENCE_THREADS = [
  {angleDeg: 0, delay: '0ms', length: 34},
  {angleDeg: 45, delay: '18ms', length: 28},
  {angleDeg: 90, delay: '8ms', length: 34},
  {angleDeg: 135, delay: '26ms', length: 28},
  {angleDeg: 180, delay: '12ms', length: 34},
  {angleDeg: 225, delay: '32ms', length: 28},
  {angleDeg: 270, delay: '16ms', length: 34},
  {angleDeg: 315, delay: '22ms', length: 28},
] as const;

const AMBIENT_PARTICLE_SEEDS = [
  {left: '16%', top: '78%', dx: '-6px', dy: '-38px', size: 6, delay: '780ms', dur: '3.2s'},
  {left: '84%', top: '74%', dx: '7px', dy: '-42px', size: 5, delay: '1120ms', dur: '3.6s'},
  {left: '26%', top: '22%', dx: '-8px', dy: '-26px', size: 7, delay: '920ms', dur: '4.0s'},
  {left: '76%', top: '24%', dx: '8px', dy: '-28px', size: 6, delay: '1480ms', dur: '3.5s'},
  {left: '50%', top: '86%', dx: '3px', dy: '-48px', size: 5.5, delay: '1320ms', dur: '3.8s'},
  {left: '12%', top: '48%', dx: '-10px', dy: '-30px', size: 6.5, delay: '1680ms', dur: '4.2s'},
] as const;

type LivingAmbientMode =
  | 'minimal'
  | 'aura_breath'
  | 'amethyst_glints'
  | 'solar_embers'
  | 'prismatic_stars'
  | 'sapphire_glints'
  | 'royal_sparks';

function getLivingAmbientMode(key: CollectorEmblemKey): LivingAmbientMode {
  switch (key) {
    case 'newbie':
    case 'wanderer':
      return 'minimal';
    case 'otaku':
    case 'knight':
      return 'aura_breath';
    case 'elite':
      return 'amethyst_glints';
    case 'emperor':
      return 'solar_embers';
    case 'transcended':
      return 'prismatic_stars';
    case 'sentinel':
      return 'sapphire_glints';
    case 'monarch':
      return 'royal_sparks';
  }
}

/**
 * Game-Grade 3-Beat Forging Reveal Sequence for all 9 Collector Emblems.
 * Strictly GPU-composited (transform + opacity) and prefers-reduced-motion compliant:
 *   Beat 1 — Energy Convergence (0–320ms): fine tier-colored light threads/motes pull inward to a tight core ignition flash
 *   Beat 2 — Forge Lock-In (320–720ms): 3D perspective spring settle (scale(1.16) rotateX(16deg) -> scale(1) rotateX(0deg))
 *            + sharp diagonal metallic sheen sweep + one razor-thin shockwave ring
 *   Beat 3 — Living Idle State (720ms+): periodic diagonal metallic glint (~4.5s) + tier-scaled ambient particles
 */
export const CollectorEmblemAssemblyStage: React.FC<CollectorEmblemAssemblyStageProps> = ({
  emblemKey,
  sizePx = 128,
  playKey = 0,
  reducedMotion = false,
  className = '',
}) => {
  const meta = COLLECTOR_EMBLEMS[emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
  const ambientMode = getLivingAmbientMode(emblemKey);

  const systemReducedMotion = useMemo(() => {
    if (reducedMotion) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [reducedMotion]);

  const stageSize = Math.round(sizePx * 1.56);
  const startRadiusPx = Math.round(sizePx * 0.72);

  const particleCount =
    ambientMode === 'minimal' || ambientMode === 'aura_breath'
      ? 0
      : ambientMode === 'amethyst_glints' || ambientMode === 'sapphire_glints'
      ? 4
      : 6;

  return (
    <div
      key={`${emblemKey}-${playKey}`}
      data-emblem-assembly={emblemKey}
      className={`relative flex items-center justify-center select-none overflow-visible ${className}`}
      style={{width: stageSize, height: stageSize}}
    >
      {/* Tier-scaled Ambient Halo Glow (living breath on Awakened+ tiers) */}
      <div
        aria-hidden="true"
        className={`absolute inset-1 rounded-full pointer-events-none ${
          systemReducedMotion
            ? 'opacity-50'
            : ambientMode === 'minimal'
            ? 'opacity-35'
            : 'rx-forge-aura-breath'
        }`}
        style={{
          background:
            emblemKey === 'transcended'
              ? 'radial-gradient(circle, rgba(254,243,199,0.34) 0%, rgba(165,243,252,0.26) 36%, rgba(245,208,254,0.18) 58%, transparent 74%)'
              : `radial-gradient(circle, ${meta.glowRgba} 0%, transparent 72%)`,
        }}
      />

      {/* Beat 1 (0–320ms): Fine tier-colored light threads & motes converging inward */}
      {!systemReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
        >
          {CONVERGENCE_THREADS.map((thread, idx) => {
            const color = idx % 2 === 0 ? meta.lightHex : meta.midHex;
            return (
              <span
                key={idx}
                className="absolute left-1/2 top-1/2"
                style={{
                  transform: `translate(-50%, -50%) rotate(${thread.angleDeg}deg)`,
                }}
              >
                <span
                  className="rx-forge-thread block rounded-full"
                  style={
                    {
                      width: thread.length,
                      height: 1.75,
                      background: `linear-gradient(90deg, transparent 0%, ${color} 68%, #ffffff 100%)`,
                      boxShadow: `0 0 8px ${meta.glowRgba}`,
                      animationDelay: thread.delay,
                      '--rx-forge-r': `${startRadiusPx}px`,
                    } as React.CSSProperties
                  }
                />
              </span>
            );
          })}

          {/* Tight Core Ignition Flash at end of Beat 1 (~270–350ms) */}
          <span
            className="rx-forge-ignition absolute rounded-full"
            style={{
              width: Math.round(sizePx * 0.72),
              height: Math.round(sizePx * 0.72),
              background: `radial-gradient(circle, #ffffff 0%, ${meta.lightHex} 34%, ${meta.midHex}88 64%, transparent 78%)`,
            }}
          />
        </div>
      )}

      {/* Beat 2 (320–720ms): Single razor-thin expanding shockwave ring */}
      {!systemReducedMotion && (
        <div
          aria-hidden="true"
          className="rx-forge-shockwave absolute rounded-full pointer-events-none"
          style={{
            width: sizePx,
            height: sizePx,
            border: `1.25px solid ${meta.lightHex}`,
            boxShadow: `0 0 14px ${meta.glowRgba}`,
          }}
        />
      )}

      {/* Beat 3 (720ms+): Tier-scaled living ambient particles */}
      {!systemReducedMotion && particleCount > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {AMBIENT_PARTICLE_SEEDS.slice(0, particleCount).map((p, idx) => {
            const color =
              emblemKey === 'emperor'
                ? idx % 2 === 0
                  ? '#fef08a'
                  : '#fb923c'
                : emblemKey === 'monarch'
                ? idx % 3 === 0
                  ? '#f2c9bc'
                  : idx % 3 === 1
                  ? '#dda698'
                  : '#2dd4bf'
                : emblemKey === 'transcended'
                ? idx % 3 === 0
                  ? '#fef3c7'
                  : idx % 3 === 1
                  ? '#a5f3fc'
                  : '#f5d0fe'
                : idx % 2 === 0
                ? meta.lightHex
                : meta.midHex;

            const isRisingEmber =
              ambientMode === 'solar_embers' || ambientMode === 'royal_sparks';
            const isStar =
              ambientMode === 'prismatic_stars' ||
              ambientMode === 'amethyst_glints' ||
              ambientMode === 'sapphire_glints';

            return (
              <span
                key={idx}
                className={`absolute ${
                  isRisingEmber ? 'rx-forge-ambient-ember' : 'rx-forge-ambient-star'
                }`}
                style={
                  {
                    left: p.left,
                    top: p.top,
                    width: isStar ? p.size + 4 : p.size,
                    height: isStar ? p.size + 4 : p.size,
                    animationDelay: p.delay,
                    animationDuration: p.dur,
                    '--rx-amb-x': p.dx,
                    '--rx-amb-y': p.dy,
                  } as React.CSSProperties
                }
              >
                {isStar ? (
                  <svg viewBox="0 0 16 16" fill="none" className="w-full h-full">
                    <path
                      d="M8 1 L9.4 6.6 L15 8 L9.4 9.4 L8 15 L6.6 9.4 L1 8 L6.6 6.6 Z"
                      fill={color}
                    />
                  </svg>
                ) : (
                  <span
                    className="block w-full h-full rounded-full"
                    style={{
                      backgroundColor: color,
                      boxShadow: `0 0 8px ${color}`,
                    }}
                  />
                )}
              </span>
            );
          })}
        </div>
      )}

      {/* Beat 2 Forge Lock-In + Beat 3 Living Emblem Assembly (overflow-visible for breakout silhouettes!) */}
      <div
        className={`relative z-10 overflow-visible ${
          systemReducedMotion ? '' : 'rx-forge-lockin'
        }`}
        style={{width: sizePx, height: sizePx}}
      >
        <CollectorEmblem emblemKey={emblemKey} sizePx={sizePx} />

        {/* Sharp diagonal metallic sheen sweep (Beat 2) + periodic 4.5s glint (Beat 3), clipped cleanly to face */}
        {!systemReducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-30"
          >
            <div
              className="rx-forge-sheen absolute -inset-8"
              style={{
                background: `linear-gradient(90deg, transparent 22%, ${meta.lightHex}66 44%, rgba(255,255,255,0.88) 50%, ${meta.midHex}48 56%, transparent 78%)`,
              }}
            />
            <div
              className="rx-forge-idle-glint absolute -inset-8"
              style={{
                background: `linear-gradient(90deg, transparent 30%, ${meta.lightHex}44 46%, rgba(255,255,255,0.52) 50%, transparent 70%)`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default CollectorEmblem;
