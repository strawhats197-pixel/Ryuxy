import React from 'react';
import {SEASONAL_RANK_TIERS} from '../services/appMeta';
import {StaffRole} from '../types/anime';
import {RankCrest} from './RankCrest';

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
  size?: 'xs' | 'header' | 'sm' | 'md' | 'lg';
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
  transcendent: '#FBBF24',
  awakened: '#FB923C',
  vanguard: '#F97316',
  sovereign: '#38BDF8',
  monarch: '#FBBF24',
  owner: '#FBBF24',
  sentinel: '#14B8A6',
  admin: '#14B8A6',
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
  animated = false,
}: {
  rank: string;
  color?: string;
  className: string;
  animated?: boolean;
}) {
  const glowColor = resolveRankColor(rank, color);
  return (
    <RankCrest
      rank={rank}
      className={`shrink-0 ${className}`}
      style={{
        filter: `drop-shadow(0 0 4px ${glowColor}55) drop-shadow(0 1px 2px rgba(0,0,0,0.7))`,
      }}
      animated={animated}
      sizeVariant="micro"
    />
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
        ? 'w-4 h-4'
        : size === 'header'
        ? 'w-[18px] h-[18px]'
        : size === 'md'
        ? 'w-5 h-5'
        : size === 'lg'
        ? 'w-6 h-6'
        : 'w-[18px] h-[18px]';
    return (
      <span
        title={`${rank} Rank`}
        aria-label={`${rank} Rank`}
        className={`inline-flex items-center justify-center shrink-0 ${animatedTierClass} ${className}`}
      >
        <RankGlyph rank={rank} color={resolvedColor} className={iconSize} />
      </span>
    );
  }

  const containerSize =
    size === 'xs'
      ? 'w-5 h-5'
      : size === 'header'
      ? 'w-[22px] h-[22px]'
      : size === 'md'
      ? 'w-7 h-7'
      : size === 'lg'
      ? 'w-10 h-10'
      : 'w-6 h-6';
  const glyphSize =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'header'
      ? 'w-[17px] h-[17px]'
      : size === 'md'
      ? 'w-[18px] h-[18px]'
      : size === 'lg'
      ? 'w-6 h-6'
      : 'w-[18px] h-[18px]';

  const isHeader = size === 'header';

  return (
    <span
      title={`${rank} Rank`}
      aria-label={`${rank} Rank`}
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${animatedTierClass} ${containerSize} ${className}`}
      style={{
        backgroundColor: isHeader ? '#0D0F18' : '#090b13',
        backgroundImage: `radial-gradient(circle at 38% 34%, ${resolvedColor}3a, transparent 78%)`,
        border: isHeader ? `1.5px solid ${resolvedColor}` : `1px solid ${resolvedColor}88`,
        boxShadow: isHeader
          ? `0 0 12px ${resolvedColor}6b, inset 0 1px 0 rgba(255,255,255,0.22)`
          : `0 0 12px ${resolvedColor}55, inset 0 1px 0 rgba(255,255,255,0.2)`,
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
      ? 'rx-foil-aurora'
      : tierKey === 'celestial'
      ? 'rx-foil-sheen'
      : '';
  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10.5px] gap-1.5 rounded-lg'
      : 'px-2.5 py-1 text-xs gap-1.5 rounded-xl';

  const content = (
    <>
      <span className="relative z-10 inline-flex items-center shrink-0">
        <AstralRankBadge
          rank={rank}
          color={tierKey === 'transcendent' ? '#FBBF24' : resolvedColor}
          size={size === 'sm' ? 'sm' : 'xs'}
          variant="icon"
        />
      </span>
      <span
        className={`relative z-10 font-extrabold tracking-tight whitespace-nowrap ${
          tierKey === 'transcendent'
            ? 'bg-gradient-to-r from-slate-50 via-amber-200 via-yellow-200 to-sky-300 bg-clip-text text-transparent'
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

  const baseClass = `rx-luxury-pill rx-pill-${tierKey} ${hasSheen} inline-flex items-center font-bold shrink-0 ${sizeClass} ${className}`;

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
      : 'px-2 py-0.5 text-[10.5px] gap-1.5 rounded-lg';

  if (isMonarch) {
    return (
      <span
        className={`rx-luxury-pill rx-pill-monarch rx-foil-gold inline-flex items-center font-black uppercase tracking-[0.08em] shrink-0 ${sizeClass} ${className}`}
      >
        <span className="relative z-10 inline-flex items-center shrink-0">
          <RankGlyph
            rank="monarch"
            color="#FBBF24"
            className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-4 h-4'}
          />
        </span>
        <span className="relative z-10 bg-gradient-to-r from-amber-200 via-yellow-200 to-rose-400 bg-clip-text text-transparent">
          MONARCH
        </span>
      </span>
    );
  }

  return (
    <span
      className={`rx-luxury-pill rx-pill-sentinel rx-foil-titanium inline-flex items-center font-black uppercase tracking-[0.08em] shrink-0 ${sizeClass} ${className}`}
    >
      <span className="relative z-10 inline-flex items-center shrink-0">
        <RankGlyph
          rank="sentinel"
          color="#2DD4BF"
          className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-4 h-4'}
        />
      </span>
      <span className="relative z-10 bg-gradient-to-r from-teal-200 via-emerald-200 to-violet-300 bg-clip-text text-transparent">
        SENTINEL
      </span>
    </span>
  );
};

export interface Top5GlobalBadgePillProps {
  rank: 1 | 2 | 3 | 4 | 5;
  label: string;
  size?: 'xs' | 'sm';
  className?: string;
}

export const Top5GlobalBadgePill: React.FC<Top5GlobalBadgePillProps> = ({
  rank,
  label,
  size = 'xs',
  className = '',
}) => {
  const palette =
    rank === 1
      ? {
          bg: 'linear-gradient(135deg, #271a06 0%, #3d2808 60%, #1c1205 100%)',
          border: 'rgba(250, 204, 21, 0.72)',
          text: '#FEF08A',
          glow: 'rgba(250, 204, 21, 0.36)',
        }
      : rank === 2
      ? {
          bg: 'linear-gradient(135deg, #111827 0%, #1e293b 60%, #0f172a 100%)',
          border: 'rgba(226, 232, 240, 0.62)',
          text: '#F1F5F9',
          glow: 'rgba(226, 232, 240, 0.25)',
        }
      : rank === 3
      ? {
          bg: 'linear-gradient(135deg, #26120c 0%, #3a1a11 60%, #180c08 100%)',
          border: 'rgba(251, 146, 60, 0.65)',
          text: '#FED7AA',
          glow: 'rgba(251, 146, 60, 0.28)',
        }
      : {
          bg: 'linear-gradient(135deg, #0b132b 0%, #162044 60%, #0c1226 100%)',
          border: 'rgba(56, 189, 248, 0.56)',
          text: '#BAE6FD',
          glow: 'rgba(56, 189, 248, 0.24)',
        };

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono font-bold tracking-tight whitespace-nowrap shrink-0 ${
        size === 'sm' ? 'px-2.5 py-1 text-[11px] rounded-xl' : 'px-2 py-0.5 text-[10px] rounded-lg'
      } ${className}`}
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.text,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.18), 0 4px 12px -4px ${palette.glow}`,
      }}
      title={`#${rank} Global in ${label}`}
    >
      <span>#{rank}</span>
      <span className="opacity-70">•</span>
      <span>{label}</span>
    </span>
  );
};
