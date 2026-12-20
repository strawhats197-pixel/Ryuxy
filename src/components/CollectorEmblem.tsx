import React, {useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {RotateCcw} from 'lucide-react';
import {
  COLLECTOR_EMBLEMS,
  CollectorEmblemKey,
  getCollectorEmblemMeta,
} from '../services/collectorEmblems';
import {HAPTIC_INCREMENT_MS, triggerHaptic} from '../services/haptics';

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
          <stop offset="0%" stopColor="#be123c" stopOpacity="0.18" />
          <stop offset="20%" stopColor="#e11d48" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#f2c9bc" stopOpacity="1" />
          <stop offset="80%" stopColor="#e11d48" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#be123c" stopOpacity="0.18" />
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
          {/* Recessed inner luminous blood-ruby hairline ring */}
          <circle
            cx="60"
            cy="60"
            r="58.2"
            stroke="#e11d48"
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

          {/* 4 Cardinal Faceted Diamond-Spires with two-tone specular facet + inlaid blood-ruby diamond pip */}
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
                fill="#e11d48"
                stroke="#ffe4e6"
                strokeWidth="0.35"
                strokeLinejoin="round"
              />
            </g>
          ))}

          {/* 4 Diagonal Sleek Micro-Spikes with subtle crimson-ruby tips */}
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
                  fill="#fb7185"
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

      {/* Steady blood-ruby crystal sheen centered on Monarch's star gem */}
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
              'radial-gradient(circle, rgba(255, 228, 230, 0.88) 0%, rgba(225, 29, 72, 0.56) 40%, rgba(190, 18, 60, 0.16) 72%, transparent 100%)',
          }}
        >
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: '24%',
              height: '24%',
              background:
                'radial-gradient(circle, #ffffff 0%, #ffe4e6 48%, transparent 100%)',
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
  /** Incrementing playKey cleanly remounts & replays the 3D Forge Assembly sequence */
  playKey?: number;
  reducedMotion?: boolean;
  /** Show a compact inline Replay button inside the stage (off when parent modal provides one) */
  showReplayButton?: boolean;
  className?: string;
}

const AMBIENT_PARTICLE_SEEDS = [
  {left: '16%', top: '78%', dx: '-6px', dy: '-38px', size: 6, delay: '880ms', dur: '3.2s'},
  {left: '84%', top: '74%', dx: '7px', dy: '-42px', size: 5, delay: '1220ms', dur: '3.6s'},
  {left: '26%', top: '22%', dx: '-8px', dy: '-26px', size: 7, delay: '1020ms', dur: '4.0s'},
  {left: '76%', top: '24%', dx: '8px', dy: '-28px', size: 6, delay: '1580ms', dur: '3.5s'},
  {left: '50%', top: '86%', dx: '3px', dy: '-48px', size: 5.5, delay: '1420ms', dur: '3.8s'},
  {left: '12%', top: '48%', dx: '-10px', dy: '-30px', size: 6.5, delay: '1780ms', dur: '4.2s'},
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
 * 3-Stage 3D Forge Assembly & Interactive Physical Medal for all 9 Collector Emblems.
 * Strictly GPU-composited (transform + opacity) and prefers-reduced-motion compliant:
 *   (a) Blueprint Laser Etch (0–0.3s): deep obsidian radial stage dims in + wireframe stroke-dashoffset draw-in
 *   (b) Staggered 3D Mechanical Assembly + Impact Lock (0.3–0.8s): outer bezel rotates into place,
 *       lateral crest/wings slide in symmetrically and slam-lock with brief 2px recoil + 12ms haptic thud,
 *       center medallion core drops along Z-depth with single tier-colored shockwave flash
 *   (c) Interactive Multi-Layer 3D Physical Medal (post-assembly): pointer/touch drag tilts in true 3D
 *       perspective with distinct translateZ layers + live specular metallic sheen tracking drag angle
 */
export const CollectorEmblemAssemblyStage: React.FC<CollectorEmblemAssemblyStageProps> = ({
  emblemKey,
  sizePx = 128,
  playKey = 0,
  reducedMotion = false,
  showReplayButton = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const meta = COLLECTOR_EMBLEMS[emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
  const ambientMode = getLivingAmbientMode(emblemKey);
  const [localReplayKey, setLocalReplayKey] = useState(0);

  const combinedPlayKey = `${emblemKey}-${playKey}-${localReplayKey}`;

  const systemReducedMotion = useMemo(() => {
    if (reducedMotion) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [reducedMotion]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  // Subtle 12ms Android haptic thud synced to the mechanical slam-lock (~610ms)
  useEffect(() => {
    if (systemReducedMotion) return;
    const timer = window.setTimeout(() => {
      triggerHaptic(HAPTIC_INCREMENT_MS, true);
    }, 610);
    return () => window.clearTimeout(timer);
  }, [combinedPlayKey, systemReducedMotion]);

  const applyTiltFromPointer = useCallback((clientX: number, clientY: number) => {
    const el = stageRef.current;
    const tiltEl = tiltRef.current;
    if (!el || !tiltEl) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));

    const rotateY = nx * 24;
    const rotateX = -ny * 22;

    tiltEl.style.transition = 'none';
    tiltEl.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;

    if (sheenRef.current) {
      const sheenX = 50 + nx * 38;
      const sheenY = 50 + ny * 38;
      sheenRef.current.style.transition = 'opacity 140ms ease';
      sheenRef.current.style.opacity = '0.92';
      sheenRef.current.style.background = `radial-gradient(circle at ${sheenX.toFixed(1)}% ${sheenY.toFixed(1)}%, rgba(255,255,255,0.62) 0%, ${meta.lightHex}55 24%, ${meta.midHex}1c 48%, transparent 72%)`;
    }
  }, [meta.lightHex, meta.midHex]);

  const resetTilt = useCallback(() => {
    draggingRef.current = false;
    const tiltEl = tiltRef.current;
    if (tiltEl) {
      tiltEl.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      tiltEl.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.transition = 'opacity 320ms ease';
      sheenRef.current.style.opacity = '0';
    }
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (systemReducedMotion) return;
      draggingRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture
      }
      applyTiltFromPointer(e.clientX, e.clientY);
    },
    [applyTiltFromPointer, systemReducedMotion]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (systemReducedMotion) return;
      if (!draggingRef.current && e.pointerType !== 'mouse') return;
      applyTiltFromPointer(e.clientX, e.clientY);
    },
    [applyTiltFromPointer, systemReducedMotion]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      resetTilt();
    },
    [resetTilt]
  );

  const stageSize = Math.round(sizePx * 1.56);
  const particleCount =
    ambientMode === 'minimal' || ambientMode === 'aura_breath'
      ? 0
      : ambientMode === 'amethyst_glints' || ambientMode === 'sapphire_glints'
      ? 4
      : 6;

  // Tier blueprint silhouette polygon path
  const isHexTier = emblemKey === 'sentinel';
  const isOctTier = emblemKey === 'elite';

  return (
    <div className={`relative flex flex-col items-center gap-2.5 overflow-visible ${className}`}>
      <div
        ref={stageRef}
        key={combinedPlayKey}
        data-emblem-assembly={emblemKey}
        data-emblem-interactive="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={resetTilt}
        className={`relative flex items-center justify-center select-none overflow-visible ${
          systemReducedMotion ? '' : 'cursor-grab active:cursor-grabbing touch-none'
        }`}
        style={{
          width: stageSize,
          height: stageSize,
          perspective: '720px',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {/* Recoil wrapper: brief 2px impact recoil when lateral wings + core slam-lock (~610ms) */}
        <div
          className={`relative w-full h-full flex items-center justify-center overflow-visible ${
            systemReducedMotion ? '' : 'rx-forge-recoil'
          }`}
          style={{transformStyle: 'preserve-3d'}}
        >
          {/* True 3D Interactive Tilt Group */}
          <div
            ref={tiltRef}
            className="relative w-full h-full flex items-center justify-center overflow-visible"
            style={{
              transformStyle: 'preserve-3d',
              transform: 'rotateX(0deg) rotateY(0deg)',
            }}
          >
            {/* Stage (a) Layer 0: Deep obsidian radial stage backing dimming in at translateZ(-16px) */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 rounded-full pointer-events-none ${
                systemReducedMotion ? 'opacity-95' : 'rx-forge-stage-dim'
              }`}
              style={{
                transform: 'translateZ(-16px)',
                background: `radial-gradient(circle at 50% 42%, rgba(16,20,32,0.92) 0%, rgba(7,9,15,0.96) 56%, rgba(4,6,11,0.0) 76%)`,
              }}
            />

            {/* Tier-scaled Ambient Halo Glow (living breath on Awakened+ tiers) */}
            <div
              aria-hidden="true"
              className={`absolute inset-2 rounded-full pointer-events-none ${
                systemReducedMotion
                  ? 'opacity-50'
                  : ambientMode === 'minimal'
                  ? 'opacity-35'
                  : 'rx-forge-aura-breath'
              }`}
              style={{
                transform: 'translateZ(-12px)',
                background:
                  emblemKey === 'transcended'
                    ? 'radial-gradient(circle, rgba(254,243,199,0.34) 0%, rgba(165,243,252,0.26) 36%, rgba(245,208,254,0.18) 58%, transparent 74%)'
                    : `radial-gradient(circle, ${meta.glowRgba} 0%, transparent 72%)`,
              }}
            />

            {/* Stage (a) Blueprint Laser Etch (0–0.3s): crisp wireframe ring & silhouette trace */}
            {!systemReducedMotion && (
              <svg
                viewBox="0 0 160 160"
                fill="none"
                aria-hidden="true"
                className="rx-forge-bp-fade pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                style={{transform: 'translateZ(4px)'}}
              >
                <defs>
                  <linearGradient id={`rx-bp-grad-${uid}`} x1="16" y1="16" x2="144" y2="144" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor={meta.lightHex} stopOpacity="0.95" />
                    <stop offset="50%" stopColor="#ffffff" stopOpacity="0.9" />
                    <stop offset="100%" stopColor={meta.midHex} stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                {/* Cardinal laser crosshairs */}
                <line x1="80" y1="4" x2="80" y2="156" stroke={meta.lightHex} strokeOpacity="0.3" strokeWidth="0.8" strokeDasharray="3 5" />
                <line x1="4" y1="80" x2="156" y2="80" stroke={meta.lightHex} strokeOpacity="0.3" strokeWidth="0.8" strokeDasharray="3 5" />
                {/* Outer drawn wireframe ring */}
                <circle
                  cx="80"
                  cy="80"
                  r="64"
                  stroke={`url(#rx-bp-grad-${uid})`}
                  strokeWidth="1.2"
                  className="rx-forge-bp-draw"
                  style={{'--rx-bp-len': 405} as React.CSSProperties}
                />
                {/* Inner blueprint geometry matching tier silhouette */}
                {isHexTier ? (
                  <polygon
                    points="80,22 130,51 130,109 80,138 30,109 30,51"
                    stroke={meta.lightHex}
                    strokeWidth="1.1"
                    className="rx-forge-bp-draw"
                    style={{'--rx-bp-len': 360, animationDelay: '40ms'} as React.CSSProperties}
                  />
                ) : isOctTier ? (
                  <polygon
                    points="80,20 122,38 140,80 122,122 80,140 38,122 20,80 38,38"
                    stroke={meta.lightHex}
                    strokeWidth="1.1"
                    className="rx-forge-bp-draw"
                    style={{'--rx-bp-len': 375, animationDelay: '40ms'} as React.CSSProperties}
                  />
                ) : (
                  <circle
                    cx="80"
                    cy="80"
                    r="50"
                    stroke={meta.lightHex}
                    strokeWidth="1"
                    strokeDasharray="18 8"
                    className="rx-forge-bp-draw"
                    style={{'--rx-bp-len': 316, animationDelay: '45ms'} as React.CSSProperties}
                  />
                )}
                {/* Center laser reticle */}
                <circle
                  cx="80"
                  cy="80"
                  r="14"
                  stroke="#ffffff"
                  strokeOpacity="0.7"
                  strokeWidth="0.9"
                  className="rx-forge-bp-draw"
                  style={{'--rx-bp-len': 90, animationDelay: '80ms'} as React.CSSProperties}
                />
              </svg>
            )}

            {/* Stage (b) Single tier-colored shockwave flash on mechanical lock-in (~600ms) */}
            {!systemReducedMotion && (
              <div
                aria-hidden="true"
                className="rx-forge-impact-ring absolute rounded-full pointer-events-none"
                style={{
                  width: sizePx,
                  height: sizePx,
                  border: `1.5px solid ${meta.lightHex}`,
                  boxShadow: `0 0 18px ${meta.glowRgba}`,
                  transform: 'translateZ(16px)',
                }}
              />
            )}

            {/* Stage (b) Symmetrical Lateral Crest / Wing Clasps sliding in at translateZ(8px) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute flex items-center justify-center overflow-visible"
              style={{width: sizePx, height: sizePx, transformStyle: 'preserve-3d'}}
            >
              {/* Left sculpted wing clasp */}
              <svg
                viewBox="0 0 36 80"
                fill="none"
                className={`absolute -left-3.5 top-1/2 -translate-y-1/2 w-[30%] h-[68%] overflow-visible ${
                  systemReducedMotion ? 'opacity-70' : 'rx-forge-wing-left'
                }`}
                style={{transform: 'translate3d(0, 0, 8px)'}}
              >
                <defs>
                  <linearGradient id={`rx-wg-l-${uid}`} x1="0" y1="10" x2="36" y2="70" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor={meta.lightHex} />
                    <stop offset="55%" stopColor={meta.midHex} />
                    <stop offset="100%" stopColor={meta.deepHex} />
                  </linearGradient>
                </defs>
                <path
                  d="M28 12 C14 20, 7 31, 6 40 C7 49, 14 60, 28 68 L23 61 C15 54, 12 46, 12 40 C12 34, 15 26, 23 19 Z"
                  fill={`url(#rx-wg-l-${uid})`}
                  stroke={meta.lightHex}
                  strokeOpacity="0.65"
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
                <path d="M19 25 L2 40 L19 55 L14 40 Z" fill={meta.lightHex} fillOpacity="0.26" />
              </svg>

              {/* Right sculpted wing clasp */}
              <svg
                viewBox="0 0 36 80"
                fill="none"
                className={`absolute -right-3.5 top-1/2 -translate-y-1/2 w-[30%] h-[68%] overflow-visible ${
                  systemReducedMotion ? 'opacity-70' : 'rx-forge-wing-right'
                }`}
                style={{transform: 'translate3d(0, 0, 8px)'}}
              >
                <defs>
                  <linearGradient id={`rx-wg-r-${uid}`} x1="36" y1="10" x2="0" y2="70" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor={meta.lightHex} />
                    <stop offset="55%" stopColor={meta.midHex} />
                    <stop offset="100%" stopColor={meta.deepHex} />
                  </linearGradient>
                </defs>
                <path
                  d="M8 12 C22 20, 29 31, 30 40 C29 49, 22 60, 8 68 L13 61 C21 54, 24 46, 24 40 C24 34, 21 26, 13 19 Z"
                  fill={`url(#rx-wg-r-${uid})`}
                  stroke={meta.lightHex}
                  strokeOpacity="0.65"
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
                <path d="M17 25 L34 40 L17 55 L22 40 Z" fill={meta.lightHex} fillOpacity="0.26" />
              </svg>
            </div>

            {/* Stage (b) Center Medallion Core dropping along Z-depth to translateZ(18px) */}
            <div
              className={`relative flex items-center justify-center ${
                systemReducedMotion ? '' : 'rx-forge-core-drop'
              }`}
              style={{
                width: sizePx,
                height: sizePx,
                transform: 'translate3d(0, 0, 18px)',
                transformStyle: 'preserve-3d',
              }}
            >
              <CollectorEmblem emblemKey={emblemKey} sizePx={sizePx} hideBezel crisp={false} />

              {/* Specular metallic sheen clipped cleanly to medallion face (tracks drag angle) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-30"
              >
                <div
                  ref={sheenRef}
                  className="absolute inset-0 opacity-0 mix-blend-screen"
                />
                {!systemReducedMotion && (
                  <>
                    <div
                      className="rx-forge-sheen absolute -inset-8"
                      style={{
                        background: `linear-gradient(90deg, transparent 22%, ${meta.lightHex}66 44%, rgba(255,255,255,0.88) 50%, ${meta.midHex}48 56%, transparent 78%)`,
                        animationDelay: '640ms',
                      }}
                    />
                    <div
                      className="rx-forge-idle-glint absolute -inset-8"
                      style={{
                        background: `linear-gradient(90deg, transparent 30%, ${meta.lightHex}44 46%, rgba(255,255,255,0.52) 50%, transparent 70%)`,
                      }}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Stage (b) Outer Architectural Bezel Ring rotating into place at translateZ(26px) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute overflow-visible ${
                systemReducedMotion ? '' : 'rx-forge-ring-lock'
              }`}
              style={{
                width: sizePx,
                height: sizePx,
                transform: 'translate3d(0, 0, 26px)',
              }}
            >
              <TierBezelArchitecture emblemKey={emblemKey} compact={sizePx <= 28} />
            </div>

            {/* Stage (c) Living ambient particles (drifting gently behind/around bezel plane) */}
            {!systemReducedMotion && particleCount > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-visible"
                style={{transform: 'translateZ(30px)'}}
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
                        : '#e11d48'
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
          </div>
        </div>
      </div>

      {showReplayButton && (
        <button
          type="button"
          onClick={() => setLocalReplayKey((k) => k + 1)}
          aria-label="Replay emblem assembly"
          className="min-h-[30px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Replay</span>
        </button>
      )}
    </div>
  );
};

export default CollectorEmblem;
