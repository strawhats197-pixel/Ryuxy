import React from 'react';
import {SEASONAL_RANK_TIERS} from '../services/appMeta';

export interface AstralRankBadgeProps {
  rank: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'badge' | 'icon';
  className?: string;
}

const RANK_COLOR_FALLBACKS: Record<string, string> = {
  spark: '#94A3B8',
  ember: '#FB923C',
  flame: '#F97316',
  nova: '#E11D48',
  eclipse: '#8B5CF6',
  celestial: '#38BDF8',
  transcendent: '#FACC15',
  awakened: '#FB923C',
  vanguard: '#F97316',
  sovereign: '#38BDF8',
  monarch: '#FACC15',
};

function resolveRankColor(rank: string, color?: string): string {
  if (color) return color;
  const matched = SEASONAL_RANK_TIERS.find(
    (t) => t.name.toLowerCase() === rank.trim().toLowerCase()
  );
  if (matched) return matched.color;
  return RANK_COLOR_FALLBACKS[rank.trim().toLowerCase()] ?? '#94A3B8';
}

function RankGlyph({rank, color, className}: {rank: string; color: string; className: string}) {
  const key = rank.trim().toLowerCase();

  // Spark: crisp 4-point astral star with micro satellite glint
  if (key === 'spark') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.5L14.3 9.7L21.5 12L14.3 14.3L12 21.5L9.7 14.3L2.5 12L9.7 9.7L12 2.5Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="18.5" cy="5.5" r="1.2" fill={color} />
      </svg>
    );
  }

  // Ember / Awakened: rising inner flame wisp
  if (key === 'ember' || key === 'awakened') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12.6 2.8C13.2 6.2 16.8 8.3 17.5 12.2C18.1 15.8 15.6 19.6 12 20.5C8.4 19.6 6.2 16.2 6.8 12.6C7.2 10.3 8.8 8.6 9.9 7.2C10.2 9.2 11.4 10.1 12.1 10.3C11.4 7.7 11.9 5.2 12.6 2.8Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 13.2C13.1 14.2 13.7 15.3 13.4 16.6C13.1 17.5 12.5 18 12 18.2C11.4 18 10.8 17.4 10.6 16.5C10.4 15.4 11 14.2 12 13.2Z"
          fill={color}
        />
      </svg>
    );
  }

  // Flame / Vanguard: cresting twin-flare shield aura
  if (key === 'flame' || key === 'vanguard') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.5L19 5.6V11.2C19 16 16 19.7 12 21.4C8 19.7 5 16 5 11.2V5.6L12 2.5Z"
          fill={color}
          fillOpacity="0.22"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12.2 7.2C12.8 9.2 15 10.6 15 13C15 14.8 13.7 16.3 12 16.8C10.3 16.3 9 14.8 9 13C9 11.4 10 10.2 10.8 9.3C11 10.4 11.6 11 12 11.2C11.7 9.7 11.9 8.4 12.2 7.2Z"
          fill={color}
        />
      </svg>
    );
  }

  // Nova: radiant 8-point starburst flare
  if (key === 'nova') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2L13.9 8.1L19.5 4.5L15.9 10.1L22 12L15.9 13.9L19.5 19.5L13.9 15.9L12 22L10.1 15.9L4.5 19.5L8.1 13.9L2 12L8.1 10.1L4.5 4.5L10.1 8.1L12 2Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.65"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="2.2" fill={color} />
      </svg>
    );
  }

  // Eclipse: crescent ring & orbital corona
  if (key === 'eclipse') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke={color} strokeOpacity="0.45" strokeWidth="1.4" />
        <path
          d="M14.8 4.4A7.8 7.8 0 1 0 19.6 14.8A6.3 6.3 0 0 1 14.8 4.4Z"
          fill={color}
          fillOpacity="0.32"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="17.4" cy="6.6" r="1.4" fill={color} />
      </svg>
    );
  }

  // Celestial / Sovereign: astral diamond constellation emblem
  if (key === 'celestial' || key === 'sovereign') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.4L19.6 12L12 21.6L4.4 12L12 2.4Z"
          fill={color}
          fillOpacity="0.22"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12 6.8L13.6 10.4L17.2 12L13.6 13.6L12 17.2L10.4 13.6L6.8 12L10.4 10.4L12 6.8Z"
          fill={color}
        />
      </svg>
    );
  }

  // Transcendent / Monarch: sovereign astral crown
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 17.5L5.2 7.5L9.5 11.4L12 5L14.5 11.4L18.8 7.5L20.5 17.5H3.5Z"
        fill={color}
        fillOpacity="0.3"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M5 20H19" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="3.6" r="1.15" fill={color} />
    </svg>
  );
}

export function getAstralRankTierKey(
  rank: string
): 'spark' | 'ember' | 'flame' | 'nova' | 'eclipse' | 'celestial' | 'transcendent' {
  const key = rank.trim().toLowerCase();
  if (key === 'transcendent' || key === 'monarch') return 'transcendent';
  if (key === 'celestial' || key === 'sovereign') return 'celestial';
  if (key === 'eclipse') return 'eclipse';
  if (key === 'nova') return 'nova';
  if (key === 'flame' || key === 'vanguard') return 'flame';
  if (key === 'ember' || key === 'awakened') return 'ember';
  return 'spark';
}

export const AstralRankBadge: React.FC<AstralRankBadgeProps> = ({
  rank,
  color,
  size = 'sm',
  variant = 'badge',
  className = '',
}) => {
  const resolvedColor = resolveRankColor(rank, color);
  const tierKey = getAstralRankTierKey(rank);
  const animatedTierClass = tierKey !== 'spark' ? 'rx-rank-glyph-animate' : '';

  if (variant === 'icon') {
    const iconSize = size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
    return (
      <span
        title={`${rank} Rank`}
        aria-label={`${rank} Rank`}
        className={`inline-flex items-center justify-center shrink-0 ${animatedTierClass} ${className}`}
        style={{filter: `drop-shadow(0 0 6px ${resolvedColor}70)`}}
      >
        <RankGlyph rank={rank} color={resolvedColor} className={iconSize} />
      </span>
    );
  }

  const containerSize =
    size === 'xs'
      ? 'w-[18px] h-[18px]'
      : size === 'md'
      ? 'w-7 h-7'
      : 'w-5 h-5';
  const glyphSize =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <span
      title={`${rank} Rank`}
      aria-label={`${rank} Rank`}
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${animatedTierClass} ${containerSize} ${className}`}
      style={{
        backgroundColor: 'var(--rx-surface)',
        backgroundImage: `radial-gradient(circle at 35% 30%, ${resolvedColor}40, transparent 78%)`,
        border: `1px solid ${resolvedColor}88`,
        boxShadow: `0 0 10px ${resolvedColor}55`,
      }}
    >
      <RankGlyph rank={rank} color={resolvedColor} className={glyphSize} />
    </span>
  );
};
