import React, {useState} from 'react';
import {
  MINI_SKELETON_ACTION_LABELS,
  MiniSkeletonAction,
  pickNextSkeletonAction,
} from './miniSkeletonActions';

export type {MiniSkeletonAction} from './miniSkeletonActions';

export interface MiniSkeletonLoaderProps {
  /** Subtle loading caption displayed underneath the skeleton. */
  label?: string;
  /** Width of the inline SVG character in px (default 86, recommended 78–92). */
  size?: number;
  /** Optional explicit animation override (otherwise random non-repeating per mount). */
  action?: MiniSkeletonAction;
  /** Layout presentation mode. */
  layout?: 'inline' | 'section' | 'fullscreen';
  className?: string;
}

/**
 * Sculpted monochrome skull (rounded cranium, cheekbone taper, jaw with 3
 * vertical teeth lines, dark oval eye sockets, small triangular nose cutout).
 */
const SculptedSkull: React.FC<{
  splitJaw?: boolean;
  headphones?: boolean;
}> = ({splitJaw = false, headphones = false}) => (
  <g>
    {headphones && (
      <g>
        <path
          d="M 37.5 24 C 37.5 11.5, 58.5 11.5, 58.5 24"
          className="rx-ms-bone-stroke"
          strokeWidth="2.8"
        />
        <rect x="35" y="20.5" width="4.4" height="9" rx="2.2" className="rx-ms-bone" />
        <line x1="37.2" y1="22.8" x2="37.2" y2="27.2" className="rx-ms-cutout-stroke" strokeWidth="1" />
        <rect x="56.6" y="20.5" width="4.4" height="9" rx="2.2" className="rx-ms-bone" />
        <line x1="58.8" y1="22.8" x2="58.8" y2="27.2" className="rx-ms-cutout-stroke" strokeWidth="1" />
      </g>
    )}

    {/* Lower sculpted jaw */}
    <g className={splitJaw ? 'rx-ms-pop-jaw' : undefined}>
      <path
        d="M 42.6 30.8 L 53.4 30.8 L 52.4 35.6 C 52.1 36.6, 51.2 37.2, 50.1 37.2 L 45.9 37.2 C 44.8 37.2, 43.9 36.6, 43.6 35.6 Z"
        className="rx-ms-bone"
      />
      {/* 3 crisp vertical teeth lines */}
      <line x1="45.8" y1="32" x2="45.8" y2="36" className="rx-ms-cutout-stroke" strokeWidth="1" />
      <line x1="48" y1="32" x2="48" y2="36" className="rx-ms-cutout-stroke" strokeWidth="1" />
      <line x1="50.2" y1="32" x2="50.2" y2="36" className="rx-ms-cutout-stroke" strokeWidth="1" />
    </g>

    {/* Cranium with subtle cheekbone taper */}
    <path
      d="M 39 22.8 C 39 16.4, 43 13, 48 13 C 53 13, 57 16.4, 57 22.8 C 57 26.2, 55.5 28.4, 54.4 29.5 L 53.6 31.8 L 42.4 31.8 L 41.6 29.5 C 40.5 28.4, 39 26.2, 39 22.8 Z"
      className="rx-ms-bone"
    />

    {/* Surface-matched dark oval eye sockets */}
    <ellipse cx="44.3" cy="24.4" rx="2.55" ry="2.95" className="rx-ms-cutout" />
    <ellipse cx="51.7" cy="24.4" rx="2.55" ry="2.95" className="rx-ms-cutout" />

    {/* Small triangular nose cutout */}
    <path d="M 48 26.7 L 46.7 29.5 L 49.3 29.5 Z" className="rx-ms-cutout" />
  </g>
);

/**
 * Straight spine, collarbone, 3 curved horizontal ribs (Q paths), and sculpted pelvis.
 */
const SculptedTorso: React.FC = () => (
  <g>
    {/* Straight spine */}
    <line x1="48" y1="36.5" x2="48" y2="62.5" className="rx-ms-bone-stroke" strokeWidth="3" />
    {/* Clavicle / shoulder line */}
    <path d="M 39.2 40.8 Q 48 39.4 56.8 40.8" className="rx-ms-bone-stroke" strokeWidth="2.4" />
    {/* 3 curved horizontal ribs */}
    <path d="M 40.2 45.2 Q 48 48.2 55.8 45.2" className="rx-ms-bone-stroke" strokeWidth="2.2" />
    <path d="M 41.2 50 Q 48 52.8 54.8 50" className="rx-ms-bone-stroke" strokeWidth="2.1" />
    <path d="M 42.4 54.6 Q 48 57.1 53.6 54.6" className="rx-ms-bone-stroke" strokeWidth="2" />
    {/* Sculpted hip / pelvis */}
    <path
      d="M 40.4 61.8 C 40.4 60, 44.6 59.8, 48 61.4 C 51.4 59.8, 55.6 60, 55.6 61.8 C 55.6 64.9, 53 66.8, 50.2 66.3 L 48 64.6 L 45.8 66.3 C 43 66.8, 40.4 64.9, 40.4 61.8 Z"
      className="rx-ms-bone"
    />
    <circle cx="43.5" cy="62.8" r="1.05" className="rx-ms-cutout" />
    <circle cx="52.5" cy="62.8" r="1.05" className="rx-ms-cutout" />
  </g>
);

const RunningScene: React.FC = () => (
  <g>
    {/* Tiny monochrome bone dust puffs trailing behind feet */}
    <circle cx="31" cy="91.5" r="2.2" className="rx-ms-bone rx-ms-dust-1" />
    <circle cx="27" cy="88.5" r="1.6" className="rx-ms-bone rx-ms-dust-2" />
    <circle cx="33" cy="93" r="1.4" className="rx-ms-bone rx-ms-dust-3" />

    <g className="rx-ms-run-body">
      {/* Back articulated 2-part leg */}
      <g className="rx-ms-run-leg-l">
        <circle cx="44" cy="65" r="2.1" className="rx-ms-bone" />
        <line x1="44" y1="65" x2="44" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
        <g className="rx-ms-run-shin-l">
          <circle cx="44" cy="79" r="2" className="rx-ms-bone" />
          <line x1="44" y1="79" x2="44" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.7" />
          <path d="M 43 91.5 L 48.5 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />
        </g>
      </g>

      {/* Back articulated 2-part arm */}
      <g className="rx-ms-run-arm-l">
        <circle cx="40" cy="41" r="1.9" className="rx-ms-bone" />
        <line x1="40" y1="41" x2="40" y2="51" className="rx-ms-bone-stroke" strokeWidth="2.6" />
        <g className="rx-ms-run-fore-l">
          <circle cx="40" cy="51" r="1.75" className="rx-ms-bone" />
          <line x1="40" y1="51" x2="40" y2="60" className="rx-ms-bone-stroke" strokeWidth="2.4" />
          <circle cx="40" cy="60.5" r="1.7" className="rx-ms-bone" />
        </g>
      </g>

      <SculptedTorso />

      {/* Front articulated 2-part leg */}
      <g className="rx-ms-run-leg-r">
        <circle cx="52" cy="65" r="2.1" className="rx-ms-bone" />
        <line x1="52" y1="65" x2="52" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
        <g className="rx-ms-run-shin-r">
          <circle cx="52" cy="79" r="2" className="rx-ms-bone" />
          <line x1="52" y1="79" x2="52" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.7" />
          <path d="M 51 91.5 L 56.5 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />
        </g>
      </g>

      {/* Front articulated 2-part arm */}
      <g className="rx-ms-run-arm-r">
        <circle cx="56" cy="41" r="1.9" className="rx-ms-bone" />
        <line x1="56" y1="41" x2="56" y2="51" className="rx-ms-bone-stroke" strokeWidth="2.6" />
        <g className="rx-ms-run-fore-r">
          <circle cx="56" cy="51" r="1.75" className="rx-ms-bone" />
          <line x1="56" y1="51" x2="56" y2="60" className="rx-ms-bone-stroke" strokeWidth="2.4" />
          <circle cx="56" cy="60.5" r="1.7" className="rx-ms-bone" />
        </g>
      </g>

      <SculptedSkull />
    </g>
  </g>
);

const ReadingScene: React.FC = () => (
  <g transform="translate(0 8)">
    {/* Crossed articulated 2-part legs */}
    <g>
      {/* Left leg folded */}
      <circle cx="43.5" cy="64.5" r="2.1" className="rx-ms-bone" />
      <line x1="43.5" y1="64.5" x2="32.5" y2="75.5" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="32.5" cy="75.5" r="2" className="rx-ms-bone" />
      <line x1="32.5" y1="75.5" x2="48.5" y2="82" className="rx-ms-bone-stroke" strokeWidth="2.7" />
      <circle cx="49" cy="82" r="1.9" className="rx-ms-bone" />

      {/* Right leg folded */}
      <circle cx="52.5" cy="64.5" r="2.1" className="rx-ms-bone" />
      <line x1="52.5" y1="64.5" x2="63.5" y2="75.5" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="63.5" cy="75.5" r="2" className="rx-ms-bone" />
      <line x1="63.5" y1="75.5" x2="47" y2="82.5" className="rx-ms-bone-stroke" strokeWidth="2.7" />
      <circle cx="46.5" cy="82.5" r="1.9" className="rx-ms-bone" />
    </g>

    <SculptedTorso />

    {/* Nodding sculpted skull */}
    <g className="rx-ms-read-head">
      <SculptedSkull />
    </g>

    {/* Articulated 2-part arms holding open manga book */}
    <g>
      <circle cx="39.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="39.5" y1="41" x2="31.5" y2="51.5" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="31.5" cy="51.5" r="1.75" className="rx-ms-bone" />
      <line x1="31.5" y1="51.5" x2="35.5" y2="58.5" className="rx-ms-bone-stroke" strokeWidth="2.3" />

      <circle cx="56.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="56.5" y1="41" x2="64.5" y2="51.5" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="64.5" cy="51.5" r="1.75" className="rx-ms-bone" />
      <line x1="64.5" y1="51.5" x2="60.5" y2="58.5" className="rx-ms-bone-stroke" strokeWidth="2.3" />
    </g>

    {/* Open monochrome manga book with smooth page-flipping leaf */}
    <g>
      <path d="M 34.5 52 L 48 54.4 L 61.5 52 L 61.5 64.5 L 48 67 L 34.5 64.5 Z" className="rx-ms-bone" />
      <line x1="48" y1="54.4" x2="48" y2="67" className="rx-ms-cutout-stroke" strokeWidth="1.2" />
      {/* Tiny panel lines on left & right pages */}
      <line x1="37" y1="56" x2="45.5" y2="57.4" className="rx-ms-cutout-stroke" strokeWidth="0.9" />
      <rect x="37" y="59" width="8.5" height="3.8" rx="0.5" className="rx-ms-cutout-stroke" strokeWidth="0.9" />
      <line x1="50.5" y1="57.4" x2="59" y2="56" className="rx-ms-cutout-stroke" strokeWidth="0.9" />
      <line x1="50.5" y1="60.6" x2="58" y2="59.4" className="rx-ms-cutout-stroke" strokeWidth="0.9" />
      {/* Flipping page leaf */}
      <path
        d="M 48 54.4 L 60.4 52.3 L 60.4 64 L 48 66.2 Z"
        className="rx-ms-bone rx-ms-read-page"
      />
      <line
        x1="48"
        y1="54.4"
        x2="48"
        y2="66.2"
        className="rx-ms-cutout-stroke"
        strokeWidth="0.9"
      />
      {/* Bone hands gripping book edges */}
      <circle cx="35" cy="58.5" r="1.9" className="rx-ms-bone" />
      <circle cx="61" cy="58.5" r="1.9" className="rx-ms-bone" />
    </g>
  </g>
);

const PopcornScene: React.FC = () => (
  <g>
    {/* Standing articulated 2-part legs */}
    <g>
      <circle cx="43.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="43.5" y1="65" x2="43" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="43" cy="79" r="2" className="rx-ms-bone" />
      <line x1="43" y1="79" x2="42.5" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 38.5 92.2 L 44.5 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />

      <circle cx="52.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="52.5" y1="65" x2="53" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="53" cy="79" r="2" className="rx-ms-bone" />
      <line x1="53" y1="79" x2="53.5" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 51.5 92.2 L 57.5 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />
    </g>

    <SculptedTorso />

    {/* Left relaxed 2-part arm */}
    <g>
      <circle cx="39.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="39.5" y1="41" x2="34" y2="52" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="34" cy="52" r="1.75" className="rx-ms-bone" />
      <line x1="34" y1="52" x2="36" y2="63" className="rx-ms-bone-stroke" strokeWidth="2.3" />
      <circle cx="36" cy="63.5" r="1.8" className="rx-ms-bone" />
    </g>

    {/* Right articulated 2-part arm holding striped popcorn bucket */}
    <g>
      <circle cx="56.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="56.5" y1="41" x2="64" y2="51" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <g className="rx-ms-pop-fore-r">
        <circle cx="64" cy="51" r="1.75" className="rx-ms-bone" />
        <line x1="64" y1="51" x2="69" y2="56" className="rx-ms-bone-stroke" strokeWidth="2.3" />
        {/* Monochrome striped popcorn bucket */}
        <circle cx="66" cy="54.2" r="2.1" className="rx-ms-bone" />
        <circle cx="69.5" cy="53.4" r="2.2" className="rx-ms-bone" />
        <circle cx="72.8" cy="54.5" r="2" className="rx-ms-bone" />
        <path d="M 63 55.2 L 75.5 55.2 L 73.6 67.5 L 64.9 67.5 Z" className="rx-ms-bone" />
        {/* Crisp vertical stripes */}
        <line x1="67" y1="56.2" x2="67.8" y2="66.6" className="rx-ms-cutout-stroke" strokeWidth="1.5" />
        <line x1="71.5" y1="56.2" x2="70.7" y2="66.6" className="rx-ms-cutout-stroke" strokeWidth="1.5" />
        {/* Bone hand holding bucket */}
        <circle cx="63.5" cy="61.5" r="1.9" className="rx-ms-bone" />
      </g>
    </g>

    {/* Articulated chomping jaw skull */}
    <SculptedSkull splitJaw />

    {/* Monochrome popcorn kernels arcing cleanly into mouth */}
    <circle cx="67" cy="52" r="2" className="rx-ms-bone rx-ms-pop-kernel-1" />
    <circle cx="66.2" cy="52.6" r="1.8" className="rx-ms-bone rx-ms-pop-kernel-2" />
  </g>
);

const VibingScene: React.FC = () => (
  <g>
    {/* Tiny monochrome floating music notes */}
    <text x="68" y="28" fontSize="11" fontWeight="700" className="rx-ms-bone rx-ms-note-1">
      ♪
    </text>
    <text x="20" y="33" fontSize="11" fontWeight="700" className="rx-ms-bone rx-ms-note-2">
      ♫
    </text>

    {/* Grounded articulated 2-part legs */}
    <g>
      <circle cx="43.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="43.5" y1="65" x2="41.5" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="41.5" cy="79" r="2" className="rx-ms-bone" />
      <line x1="41.5" y1="79" x2="42.5" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 38 92.2 L 44.5 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />

      <circle cx="52.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="52.5" y1="65" x2="54.5" y2="79" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="54.5" cy="79" r="2" className="rx-ms-bone" />
      <line x1="54.5" y1="79" x2="53.5" y2="91.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 51.5 92.2 L 58 92.2" className="rx-ms-bone-stroke" strokeWidth="2.8" />
    </g>

    <g className="rx-ms-vibe-body">
      <SculptedTorso />

      {/* Grooving articulated 2-part arms */}
      <circle cx="39.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="39.5" y1="41" x2="31" y2="48.5" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="31" cy="48.5" r="1.75" className="rx-ms-bone" />
      <line x1="31" y1="48.5" x2="33" y2="39" className="rx-ms-bone-stroke" strokeWidth="2.3" />
      <circle cx="33" cy="38.5" r="1.8" className="rx-ms-bone" />

      <circle cx="56.5" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="56.5" y1="41" x2="65" y2="48.5" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="65" cy="48.5" r="1.75" className="rx-ms-bone" />
      <line x1="65" y1="48.5" x2="63" y2="39" className="rx-ms-bone-stroke" strokeWidth="2.3" />
      <circle cx="63" cy="38.5" r="1.8" className="rx-ms-bone" />

      {/* Head-bobbing sculpted skull wearing minimal monochrome headphones */}
      <g className="rx-ms-vibe-head">
        <SculptedSkull headphones />
      </g>
    </g>
  </g>
);

const SkullTossScene: React.FC = () => (
  <g transform="translate(0 4)">
    {/* Steady articulated 2-part legs */}
    <g>
      <circle cx="43.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="43.5" y1="65" x2="42.5" y2="78" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="42.5" cy="78" r="2" className="rx-ms-bone" />
      <line x1="42.5" y1="78" x2="42" y2="88.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 38 89 L 44 89" className="rx-ms-bone-stroke" strokeWidth="2.8" />

      <circle cx="52.5" cy="65" r="2.1" className="rx-ms-bone" />
      <line x1="52.5" y1="65" x2="53.5" y2="78" className="rx-ms-bone-stroke" strokeWidth="3" />
      <circle cx="53.5" cy="78" r="2" className="rx-ms-bone" />
      <line x1="53.5" y1="78" x2="54" y2="88.5" className="rx-ms-bone-stroke" strokeWidth="2.8" />
      <path d="M 52 89 L 58 89" className="rx-ms-bone-stroke" strokeWidth="2.8" />
    </g>

    <SculptedTorso />

    {/* Both articulated 2-part bone arms tossing & catching */}
    <g className="rx-ms-toss-arm-l">
      <circle cx="39" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="39" y1="41" x2="31" y2="51" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="31" cy="51" r="1.75" className="rx-ms-bone" />
      <line x1="31" y1="51" x2="33" y2="61" className="rx-ms-bone-stroke" strokeWidth="2.3" />
      <circle cx="33" cy="61.5" r="1.8" className="rx-ms-bone" />
    </g>

    <g className="rx-ms-toss-arm-r">
      <circle cx="57" cy="41" r="1.9" className="rx-ms-bone" />
      <line x1="57" y1="41" x2="65" y2="51" className="rx-ms-bone-stroke" strokeWidth="2.5" />
      <circle cx="65" cy="51" r="1.75" className="rx-ms-bone" />
      <line x1="65" y1="51" x2="63" y2="61" className="rx-ms-bone-stroke" strokeWidth="2.3" />
      <circle cx="63" cy="61.5" r="1.8" className="rx-ms-bone" />
    </g>

    {/* Skull tossing upward in a smooth 360° spin (centered so y=2..40 stays inside 0..102) */}
    <g className="rx-ms-toss-skull">
      <g transform="translate(0 4.5)">
        <SculptedSkull />
      </g>
    </g>
  </g>
);

export const MiniSkeletonLoader: React.FC<MiniSkeletonLoaderProps> = ({
  label = 'Loading...',
  size = 86,
  action,
  layout = 'section',
  className = '',
}) => {
  const [pickedAction] = useState<MiniSkeletonAction>(() =>
    pickNextSkeletonAction(action),
  );
  const activeAction = action ?? pickedAction;
  const resolvedSize = Math.max(56, Math.min(128, Math.round(size)));
  const resolvedHeight = Math.round((resolvedSize * 102) / 96);

  const core = (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="mini-skeleton-loader"
      data-action={activeAction}
      className={`rx-ms-root inline-flex flex-col items-center justify-center gap-2 select-none ${
        layout === 'section' ? 'w-full py-8 px-4' : ''
      } ${className}`}
    >
      <svg
        width={resolvedSize}
        height={resolvedHeight}
        viewBox="0 0 96 102"
        fill="none"
        role="img"
        aria-label={MINI_SKELETON_ACTION_LABELS[activeAction]}
        className="overflow-hidden shrink-0"
      >
        {/* Flat monochrome elliptical ground shadow */}
        <ellipse
          cx="48"
          cy="95"
          rx="16"
          ry="2.6"
          className={`rx-ms-shadow ${activeAction === 'running' ? 'rx-ms-shadow-run' : ''}`}
        />

        {activeAction === 'running' && <RunningScene />}
        {activeAction === 'reading' && <ReadingScene />}
        {activeAction === 'popcorn' && <PopcornScene />}
        {activeAction === 'vibing' && <VibingScene />}
        {activeAction === 'juggle' && <SkullTossScene />}
      </svg>

      {label ? (
        <span className="rx-ms-caption text-[11.5px] font-medium tracking-wide text-center leading-tight">
          {label}
        </span>
      ) : null}
    </div>
  );

  if (layout === 'fullscreen') {
    return (
      <div className="fixed inset-0 z-[180] flex items-center justify-center rx-ms-fullscreen-bg p-6">
        {core}
      </div>
    );
  }

  return core;
};
