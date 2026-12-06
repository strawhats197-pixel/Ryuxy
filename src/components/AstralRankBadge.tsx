import React from 'react';
import {SEASONAL_RANK_TIERS} from '../services/appMeta';
import {StaffRole} from '../types/anime';

export type AstralTierKey =
  | 'spark'
  | 'ember'
  | 'flame'
  | 'nova'
  | 'eclipse'
  | 'celestial'
  | 'transcendent';

export type LuxuryFrameKey = AstralTierKey | 'monarch' | 'sentinel';

export interface AstralRankBadgeProps {
  rank: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'badge' | 'icon';
  className?: string;
}

const RANK_COLOR_FALLBACKS: Record<string, string> = {
  spark: '#CBD5E1',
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
  owner: '#FACC15',
  sentinel: '#22D3EE',
  admin: '#22D3EE',
};

export function resolveRankColor(rank: string, color?: string): string {
  if (color) return color;
  const key = rank.trim().toLowerCase();
  if (key === 'spark') return '#CBD5E1';
  const matched = SEASONAL_RANK_TIERS.find((t) => t.name.toLowerCase() === key);
  if (matched) return matched.color;
  return RANK_COLOR_FALLBACKS[key] ?? '#CBD5E1';
}

export function RankGlyph({
  rank,
  color,
  className,
}: {
  rank: string;
  color: string;
  className: string;
}) {
  const key = rank.trim().toLowerCase();

  // Sentinel / Admin: Astral Titanium Geometric Guardian Shield
  if (key === 'sentinel' || key === 'admin') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.2L19.5 5.4V11.4C19.5 16.5 16.2 20.3 12 22C7.8 20.3 4.5 16.5 4.5 11.4V5.4L12 2.2Z"
          fill={color}
          fillOpacity="0.2"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12 6.6L15.6 10.6L12 17.2L8.4 10.6L12 6.6Z"
          fill={color}
          fillOpacity="0.35"
          stroke="#A78BFA"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="11.2" r="1.35" fill="#E0F2FE" />
      </svg>
    );
  }

  // Monarch / Owner: Imperial 5-Point Sovereign Crown
  if (key === 'monarch' || key === 'owner') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M3.2 17.6L4.8 7.2L9.2 11.3L12 4.6L14.8 11.3L19.2 7.2L20.8 17.6H3.2Z"
          fill={color}
          fillOpacity="0.32"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M5 20.2H19" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="3.2" r="1.2" fill="#FEF08A" />
        <circle cx="4.8" cy="6" r="1" fill="#FB7185" />
        <circle cx="19.2" cy="6" r="1" fill="#FB7185" />
      </svg>
    );
  }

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
        <circle cx="18.5" cy="5.5" r="1.2" fill="#FDA4AF" />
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
          fill="#FDE68A"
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
          fill="#FBBF24"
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
        <circle cx="12" cy="12" r="2.2" fill="#F472B6" />
      </svg>
    );
  }

  // Eclipse: crescent ring & orbital corona
  if (key === 'eclipse') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke={color} strokeOpacity="0.55" strokeWidth="1.4" />
        <path
          d="M14.8 4.4A7.8 7.8 0 1 0 19.6 14.8A6.3 6.3 0 0 1 14.8 4.4Z"
          fill={color}
          fillOpacity="0.34"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="17.4" cy="6.6" r="1.4" fill="#C084FC" />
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
          fill="#E0F2FE"
        />
      </svg>
    );
  }

  // Transcendent: Apex Sovereign Sunburst Crown
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 17.5L5.2 7.5L9.5 11.4L12 5L14.5 11.4L18.8 7.5L20.5 17.5H3.5Z"
        fill={color}
        fillOpacity="0.32"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M5 20H19" stroke="#FDE047" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="3.5" r="1.25" fill="#FEF08A" />
    </svg>
  );
}

export function getAstralRankTierKey(rank: string): AstralTierKey {
  const key = rank.trim().toLowerCase();
  if (key === 'transcendent' || key === 'monarch') return 'transcendent';
  if (key === 'celestial' || key === 'sovereign') return 'celestial';
  if (key === 'eclipse') return 'eclipse';
  if (key === 'nova') return 'nova';
  if (key === 'flame' || key === 'vanguard') return 'flame';
  if (key === 'ember' || key === 'awakened') return 'ember';
  return 'spark';
}

export function getLuxuryFrameKey(rank: string, role?: StaffRole): LuxuryFrameKey {
  if (role === 'owner' || role === 'monarch') return 'monarch';
  if (role === 'admin' || role === 'sentinel') return 'sentinel';
  return getAstralRankTierKey(rank);
}

export function getAvatarHaloClass(rank: string, role?: StaffRole): string {
  return `rx-avatar-halo-${getLuxuryFrameKey(rank, role)}`;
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
    const iconSize =
      size === 'xs'
        ? 'w-3.5 h-3.5'
        : size === 'md'
        ? 'w-5 h-5'
        : size === 'lg'
        ? 'w-6 h-6'
        : 'w-4 h-4';
    return (
      <span
        title={`${rank} Rank`}
        aria-label={`${rank} Rank`}
        className={`inline-flex items-center justify-center shrink-0 ${animatedTierClass} ${className}`}
        style={{filter: `drop-shadow(0 0 6px ${resolvedColor}75)`}}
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
      : size === 'lg'
      ? 'w-10 h-10'
      : 'w-5 h-5';
  const glyphSize =
    size === 'xs'
      ? 'w-3 h-3'
      : size === 'md'
      ? 'w-4 h-4'
      : size === 'lg'
      ? 'w-5.5 h-5.5'
      : 'w-3.5 h-3.5';

  return (
    <span
      title={`${rank} Rank`}
      aria-label={`${rank} Rank`}
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${animatedTierClass} ${containerSize} ${className}`}
      style={{
        backgroundColor: '#090b13',
        backgroundImage: `radial-gradient(circle at 35% 30%, ${resolvedColor}48, transparent 78%)`,
        border: `1px solid ${resolvedColor}88`,
        boxShadow: `0 0 12px ${resolvedColor}55, inset 0 1px 0 rgba(255,255,255,0.2)`,
      }}
    >
      <RankGlyph rank={rank} color={resolvedColor} className={glyphSize} />
    </span>
  );
};

export interface AstralRankPillProps {
  rank: string;
  color?: string;
  suffix?: string;
  size?: 'xs' | 'sm';
  onClick?: () => void;
  className?: string;
}

export const AstralRankPill: React.FC<AstralRankPillProps> = ({
  rank,
  color,
  suffix,
  size = 'sm',
  onClick,
  className = '',
}) => {
  const tierKey = getAstralRankTierKey(rank);
  const resolvedColor = resolveRankColor(rank, color);
  const hasSheen =
    tierKey === 'transcendent'
      ? 'rx-foil-gold'
      : tierKey === 'celestial'
      ? 'rx-foil-sheen'
      : '';
  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1 rounded-lg'
      : 'px-2.5 py-1 text-xs gap-1.5 rounded-xl';

  const content = (
    <>
      <span className="relative z-10 inline-flex items-center">
        <AstralRankBadge rank={rank} color={resolvedColor} size="xs" variant="icon" />
      </span>
      <span
        className={`relative z-10 font-extrabold tracking-tight whitespace-nowrap ${
          tierKey === 'transcendent'
            ? 'bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-400 bg-clip-text text-transparent'
            : ''
        }`}
        style={tierKey === 'transcendent' ? undefined : {color: resolvedColor}}
      >
        {rank}
      </span>
      {suffix && (
        <span className="relative z-10 font-mono text-slate-300/90 font-semibold whitespace-nowrap tabular-nums">
          · {suffix}
        </span>
      )}
    </>
  );

  const baseClass = `rx-luxury-pill rx-pill-${tierKey} ${hasSheen} inline-flex items-center font-bold ${sizeClass} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} hover:brightness-110 active:scale-[0.98] transition`}
      >
        {content}
      </button>
    );
  }

  return <span className={baseClass}>{content}</span>;
};

export const StaffRoleBadge: React.FC<{
  role?: StaffRole;
  isOwnerFlag?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}> = ({role, isOwnerFlag, size = 'xs', className = ''}) => {
  const isMonarch = role === 'owner' || role === 'monarch' || isOwnerFlag === true;
  const isSentinel = !isMonarch && (role === 'admin' || role === 'sentinel');
  if (!isMonarch && !isSentinel) return null;

  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-1 text-xs gap-1.5 rounded-xl'
      : 'px-2 py-0.5 text-[10px] gap-1 rounded-lg';

  if (isMonarch) {
    return (
      <span
        className={`rx-luxury-pill rx-pill-monarch rx-foil-gold inline-flex items-center font-extrabold tracking-wide shrink-0 ${sizeClass} ${className}`}
      >
        <span className="relative z-10 inline-flex items-center">
          <RankGlyph
            rank="monarch"
            color="#FACC15"
            className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3'}
          />
        </span>
        <span className="relative z-10 bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-400 bg-clip-text text-transparent">
          Monarch
        </span>
      </span>
    );
  }

  return (
    <span
      className={`rx-luxury-pill rx-pill-sentinel rx-foil-titanium inline-flex items-center font-extrabold tracking-wide shrink-0 ${sizeClass} ${className}`}
    >
      <span className="relative z-10 inline-flex items-center">
        <RankGlyph
          rank="sentinel"
          color="#22D3EE"
          className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3'}
        />
      </span>
      <span className="relative z-10 bg-gradient-to-r from-cyan-100 via-sky-300 to-violet-300 bg-clip-text text-transparent">
        Sentinel
      </span>
    </span>
  );
};
