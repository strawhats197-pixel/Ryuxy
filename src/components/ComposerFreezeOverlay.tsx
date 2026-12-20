import React from 'react';

interface ComposerFreezeOverlayProps {
  active: boolean;
  /** 0.18 (thawed/typing) to 1.0 (fully frozen idle) */
  freezeLevel: number;
  /** True when user is focused or recently typed in the box */
  isThawed: boolean;
}

/**
 * Stitch-style crystalline freezing frost overlay clipped directly inside the
 * "Ask Raphael anything..." typing box. Strictly pointer-events: none so typing,
 * Screenshot, Mic, and Ask Raphael stay 100% responsive.
 *
 * Features:
 * - Translucent icy-blue frozen glass tint + bright frosted-ice top rim glow
 * - Procedural branching ice-crystal frost veins & cracked-ice lines creeping inward
 * - Interactive thaw near the text center when focused/typing, keeping the rim crisp
 */
export const ComposerFreezeOverlay: React.FC<ComposerFreezeOverlayProps> = ({
  active,
  freezeLevel,
  isThawed,
}) => {
  if (!active) return null;

  const clampedFreeze = Math.max(0.12, Math.min(1, freezeLevel));
  // Primary outer veins always show lightly on the rim; inner veins creep deeper as freezeLevel climbs
  const primaryDraw = Math.max(0.28, Math.min(1, clampedFreeze * 1.15));
  const secondaryDraw = Math.max(0, Math.min(1, (clampedFreeze - 0.16) / 0.68));
  const innerOpacity = isThawed ? 0.22 : 0.35 + clampedFreeze * 0.58;
  const centerThawOpacity = isThawed ? 0.16 : 0.5 + clampedFreeze * 0.5;

  return (
    <div
      aria-hidden="true"
      data-freeze-level={clampedFreeze.toFixed(2)}
      data-thawed={isThawed ? 'true' : 'false'}
      className="pointer-events-none select-none absolute inset-0 z-0 rounded-2xl overflow-hidden"
    >
      {/* Translucent icy-blue frozen glass tint (lighter in center when thawed for crisp text) */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          opacity: isThawed ? 0.62 : 0.94,
          background: [
            'linear-gradient(180deg, rgba(56, 189, 248, 0.16) 0%, rgba(14, 42, 66, 0.38) 54%, rgba(9, 24, 40, 0.46) 100%)',
            'radial-gradient(ellipse 64% 62% at 50% 42%, rgba(9, 14, 24, 0.45) 0%, transparent 72%)',
            'radial-gradient(circle at 0% 0%, rgba(186, 230, 253, 0.24) 0%, transparent 46%)',
            'radial-gradient(circle at 100% 0%, rgba(186, 230, 253, 0.22) 0%, transparent 44%)',
            'radial-gradient(circle at 0% 100%, rgba(56, 189, 248, 0.12) 0%, transparent 38%)',
            'radial-gradient(circle at 100% 100%, rgba(56, 189, 248, 0.12) 0%, transparent 38%)',
          ].join(','),
        }}
      />

      {/* Bright frosted-ice top border rim glow + subtle side hairline frost */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(186, 230, 253, 0.85) 0%, rgba(232, 247, 255, 0.92) 22%, rgba(186, 230, 253, 0.68) 50%, rgba(232, 247, 255, 0.9) 78%, rgba(186, 230, 253, 0.82) 100%)',
          boxShadow: '0 0 10px rgba(186, 230, 253, 0.55), 0 1px 16px rgba(56, 189, 248, 0.35)',
          opacity: isThawed ? 0.72 : 0.95,
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-8 transition-opacity duration-700"
        style={{
          background:
            'linear-gradient(180deg, rgba(186, 230, 253, 0.18) 0%, rgba(56, 189, 248, 0.05) 55%, transparent 100%)',
          opacity: isThawed ? 0.45 : 0.9,
        }}
      />

      {/* Delicate animated crystalline frost veins & cracked-ice SVG creeping from top edge & corners */}
      <svg
        viewBox="0 0 420 140"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full transition-opacity duration-700"
        fill="none"
      >
        <defs>
          <radialGradient id="rx-composer-thaw-mask" cx="42%" cy="42%" r="58%">
            <stop offset="0%" stopColor="white" stopOpacity={isThawed ? '0.12' : '0.28'} />
            <stop offset="52%" stopColor="white" stopOpacity={isThawed ? '0.45' : '0.82'} />
            <stop offset="100%" stopColor="white" stopOpacity="1" />
          </radialGradient>
          <mask id="rx-frost-vein-mask">
            <rect x="0" y="0" width="420" height="140" fill="url(#rx-composer-thaw-mask)" />
          </mask>
        </defs>

        <g mask="url(#rx-frost-vein-mask)" strokeLinecap="round" strokeLinejoin="round">
          {/* Top-left crystalline crack cluster (kept tight to corner so 'Ask Raphael...' stays crisp) */}
          <g stroke="#E8F7FF" style={{opacity: Math.min(1, 0.36 + primaryDraw * 0.44)}}>
            <path
              d="M0 8 L16 14 L28 9 L42 16 L54 12"
              pathLength="1"
              strokeWidth="0.95"
              strokeOpacity="0.56"
              strokeDasharray="1"
              strokeDashoffset={1 - primaryDraw}
            />
            <path
              d="M10 0 L18 14 L12 36 L20 56"
              pathLength="1"
              strokeWidth="0.9"
              strokeOpacity="0.48"
              strokeDasharray="1"
              strokeDashoffset={1 - primaryDraw}
            />
            <path
              d="M0 34 L12 46 L8 68 L22 92"
              pathLength="1"
              strokeWidth="0.82"
              strokeOpacity="0.42"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          {/* Secondary dendritic ice veins creeping inward from top-left */}
          <g stroke="#BAE6FD" style={{opacity: innerOpacity * 0.85}}>
            <path
              d="M16 14 L22 24 M28 9 L34 3 M42 16 L40 24 M12 36 L4 44"
              pathLength="1"
              strokeWidth="0.68"
              strokeOpacity="0.42"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
            <path
              d="M46 0 L60 12 L84 9 L102 18"
              pathLength="1"
              strokeWidth="0.68"
              strokeOpacity="0.38"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          {/* Top-right crystalline crack cluster */}
          <g stroke="#E8F7FF" style={{opacity: Math.min(1, 0.45 + primaryDraw * 0.5)}}>
            <path
              d="M420 12 L392 26 L374 18 L356 36 L338 30"
              pathLength="1"
              strokeWidth="1.05"
              strokeOpacity="0.62"
              strokeDasharray="1"
              strokeDashoffset={1 - primaryDraw}
            />
            <path
              d="M402 0 L388 24 L398 48 L382 68"
              pathLength="1"
              strokeWidth="0.95"
              strokeOpacity="0.54"
              strokeDasharray="1"
              strokeDashoffset={1 - primaryDraw}
            />
            <path
              d="M420 40 L402 56 L408 80 L394 102"
              pathLength="1"
              strokeWidth="0.85"
              strokeOpacity="0.42"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          <g stroke="#BAE6FD" style={{opacity: innerOpacity}}>
            <path
              d="M392 26 L380 42 M374 18 L366 6 M356 36 L362 54 L344 62 M398 48 L412 60"
              pathLength="1"
              strokeWidth="0.72"
              strokeOpacity="0.48"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
            <path
              d="M360 0 L342 16 L318 12 L302 24"
              pathLength="1"
              strokeWidth="0.7"
              strokeOpacity="0.4"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          {/* Top-edge hanging icicle-like micro-cracks (faint near center text zone) */}
          <g stroke="#BAE6FD" style={{opacity: centerThawOpacity}}>
            <path
              d="M128 0 L136 15 L126 26 M192 0 L198 12 L190 22 M254 0 L248 14 L258 24 M304 0 L296 14 L308 26"
              pathLength="1"
              strokeWidth="0.72"
              strokeOpacity="0.42"
              strokeDasharray="1"
              strokeDashoffset={1 - primaryDraw}
            />
            <path
              d="M160 0 L156 10 M224 0 L228 11 M278 0 L274 10"
              pathLength="1"
              strokeWidth="0.6"
              strokeOpacity="0.34"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          {/* Subtle bottom corner frost facets */}
          <g stroke="#7DD3FC" style={{opacity: innerOpacity * 0.8}}>
            <path
              d="M0 124 L18 114 L28 128 L44 122 M0 132 L14 138"
              pathLength="1"
              strokeWidth="0.78"
              strokeOpacity="0.44"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
            <path
              d="M420 124 L402 114 L392 128 L376 122 M420 132 L406 138"
              pathLength="1"
              strokeWidth="0.78"
              strokeOpacity="0.44"
              strokeDasharray="1"
              strokeDashoffset={1 - secondaryDraw}
            />
          </g>

          {/* Tiny crisp crystalline glints along top frost edge */}
          <g fill="#E8F7FF" style={{opacity: Math.min(1, 0.35 + primaryDraw * 0.55)}}>
            <circle cx="28" cy="22" r="1.2" fillOpacity="0.65" />
            <circle cx="58" cy="34" r="0.9" fillOpacity="0.48" />
            <circle cx="388" cy="24" r="1.2" fillOpacity="0.65" />
            <circle cx="356" cy="36" r="0.9" fillOpacity="0.48" />
            <circle cx="136" cy="15" r="0.8" fillOpacity="0.42" />
            <circle cx="248" cy="14" r="0.8" fillOpacity="0.42" />
          </g>
        </g>
      </svg>

      {/* Subtle crystalline edge border around whole box */}
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-700"
        style={{
          border: '1px solid rgba(186, 230, 253, 0.32)',
          boxShadow: 'inset 0 0 22px rgba(56, 189, 248, 0.08)',
          opacity: isThawed ? 0.55 : 0.95,
        }}
      />
    </div>
  );
};
