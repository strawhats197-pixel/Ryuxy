import React from 'react';
import {Crown, Shield, Trophy} from 'lucide-react';
import {getLevelTitle} from '../services/appMeta';
import {
  CollectorEmblemKey,
  getCollectorEmblemForLevel,
  getLevelEmblemKeyForLevel,
} from '../services/collectorEmblems';
import {
  getCrestRadialGlowGradient,
  getCrestThemePalette,
  normalizeSovereignCrestKey,
  SovereignCrestKey,
} from '../services/crestEmblems';
import {StaffRole} from '../types/anime';
import {CollectorEmblem} from './CollectorEmblem';

export type SovereignRoleKey = SovereignCrestKey;
export type LuxuryFrameKey = CollectorEmblemKey | 'default';

export function getLuxuryFrameKey(
  role?: StaffRole | string | null,
  isOwner = false,
  isAdmin = false,
  lifetimeLevel?: number | null
): LuxuryFrameKey {
  const norm = (role || '').trim().toLowerCase();
  if (isOwner || norm === 'owner' || norm === 'monarch') return 'monarch';
  if (isAdmin || norm === 'admin' || norm === 'sentinel') return 'sentinel';
  if (typeof lifetimeLevel === 'number' && Number.isFinite(lifetimeLevel) && lifetimeLevel >= 1) {
    return getLevelEmblemKeyForLevel(lifetimeLevel);
  }
  return 'default';
}

export type SovereignCrestSizeVariant = 'micro' | 'sm' | 'md' | 'lg';

const SIZE_VARIANT_PX: Record<SovereignCrestSizeVariant, number> = {
  micro: 16,
  sm: 28,
  md: 48,
  lg: 64,
};

interface SovereignCrestProps {
  role: SovereignCrestKey | string;
  sizeVariant?: SovereignCrestSizeVariant;
  animated?: boolean;
  showRadialGlow?: boolean;
  crisp?: boolean;
  className?: string;
}

export const SovereignCrest: React.FC<SovereignCrestProps> = ({
  role,
  sizeVariant = 'md',
  animated = true,
  showRadialGlow = false,
  crisp = false,
  className = 'w-12 h-12',
}) => {
  const key = normalizeSovereignCrestKey(role) ?? 'sentinel';
  const palette = getCrestThemePalette(key);
  const ambientClass = animated && !crisp ? 'rx-crest-ambient-pulse' : '';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-visible ${className}`}
      aria-label={`${palette.label} Collector Emblem`}
    >
      {showRadialGlow && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-full"
          style={{
            background: getCrestRadialGlowGradient(key, sizeVariant === 'lg' ? 'full' : 'soft'),
          }}
        />
      )}
      <CollectorEmblem
        emblemKey={key}
        sizePx={SIZE_VARIANT_PX[sizeVariant]}
        crisp={crisp}
        className={`relative z-10 !w-full !h-full pointer-events-none ${ambientClass}`}
      />
    </span>
  );
};

interface StaffRoleBadgeProps {
  role?: StaffRole | string | null;
  isOwnerFlag?: boolean;
  isAdminFlag?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}

export const StaffRoleBadge: React.FC<StaffRoleBadgeProps> = ({
  role,
  isOwnerFlag = false,
  isAdminFlag = false,
  size = 'sm',
  className = '',
}) => {
  const norm = (role || '').trim().toLowerCase();
  const isMonarch = isOwnerFlag || norm === 'owner' || norm === 'monarch';
  const isSentinel = !isMonarch && (isAdminFlag || norm === 'admin' || norm === 'sentinel');

  if (!isMonarch && !isSentinel) return null;

  const textCls =
    size === 'xs'
      ? 'text-[9.5px] px-2 py-0.5 gap-1'
      : 'text-[10.5px] px-2.5 py-0.5 gap-1.5';
  const iconCls = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  if (isMonarch) {
    return (
      <span
        data-testid="profile-identity-role-badge"
        className={`rx-luxury-pill rx-pill-monarch inline-flex items-center rounded-full font-mono font-extrabold uppercase tracking-[0.13em] shrink-0 ${textCls} ${className}`}
        style={{
          background:
            'linear-gradient(135deg, #0d0c0e 0%, #1a0a10 100%) padding-box, linear-gradient(135deg, #f2c9bc 0%, #dda698 48%, #e11d48 100%) border-box',
          border: '1px solid transparent',
          boxShadow:
            '0 0 14px -4px rgba(225, 29, 72, 0.44), inset 0 1px 0 rgba(242, 201, 188, 0.24)',
        }}
      >
        <Crown
          className={`${iconCls} text-[#f2c9bc] drop-shadow-[0_0_5px_rgba(225,29,72,0.6)] shrink-0`}
          fill="rgba(242, 201, 188, 0.24)"
          strokeWidth={2.2}
          aria-hidden="true"
        />
        <span className="bg-gradient-to-r from-[#fff7f5] via-[#f2c9bc] to-[#fb7185] bg-clip-text text-transparent drop-shadow-[0_0_6px_rgba(225,29,72,0.38)]">
          MONARCH
        </span>
      </span>
    );
  }

  return (
    <span
      className={`rx-luxury-pill rx-pill-sentinel inline-flex items-center rounded-full font-mono font-extrabold uppercase tracking-[0.12em] shrink-0 ${textCls} ${className}`}
      style={{
        background: 'linear-gradient(135deg, rgba(56,189,248,0.16), rgba(30,64,175,0.22))',
        border: '1px solid rgba(56,189,248,0.46)',
      }}
    >
      <Shield className={`${iconCls} text-[#e0f2fe] shrink-0`} aria-hidden="true" />
      <span className="bg-gradient-to-r from-[#e0f2fe] via-[#38bdf8] to-[#1e40af] bg-clip-text text-transparent">
        SENTINEL
      </span>
    </span>
  );
};

interface LevelTitlePillProps {
  level: number;
  title?: string;
  color?: string;
  size?: 'xs' | 'sm';
  showPrefix?: boolean;
  className?: string;
}

export const LevelTitlePill: React.FC<LevelTitlePillProps> = ({
  level,
  title,
  color,
  size = 'sm',
  showPrefix = true,
  className = '',
}) => {
  const safeRankIndex = Number.isFinite(level) ? Math.max(1, Math.min(10, Math.floor(level))) : 1;
  const meta = getLevelTitle(safeRankIndex);
  const emblemMeta = getCollectorEmblemForLevel(safeRankIndex);
  const resolvedTitle = (title || meta.title).toUpperCase();
  const resolvedColor = color || emblemMeta.midHex;
  const textCls =
    size === 'xs'
      ? 'text-[9.5px] px-2 py-0.5 gap-1'
      : 'text-[10.5px] px-2.5 py-0.5 gap-1.5';

  return (
    <span
      className={`rx-level-pill-light inline-flex items-center rounded-full font-mono font-bold uppercase tracking-[0.1em] border shrink-0 tabular-nums whitespace-nowrap ${textCls} ${className}`}
      style={{
        backgroundColor: emblemMeta.surfaceTintRgba,
        borderColor: emblemMeta.rimRgba,
        color: resolvedColor,
      }}
    >
      {showPrefix && <span className="rx-level-pill-prefix text-white/95">{meta.shortSequenceLabel}</span>}
      {showPrefix && <span className="opacity-45">·</span>}
      <span className={`rx-level-pill-title bg-gradient-to-r ${emblemMeta.titleGradientClass} bg-clip-text text-transparent`}>
        {resolvedTitle}
      </span>
    </span>
  );
};

interface Top5GlobalBadgePillProps {
  rank: 1 | 2 | 3 | 4 | 5;
  label: string;
  size?: 'xs' | 'sm';
  className?: string;
}

export const Top5GlobalBadgePill: React.FC<Top5GlobalBadgePillProps> = ({
  rank,
  label,
  size = 'sm',
  className = '',
}) => {
  const textCls =
    size === 'xs'
      ? 'text-[9.5px] px-2 py-0.5 gap-1'
      : 'text-[10.5px] px-2.5 py-0.5 gap-1.5';
  const iconCls = size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  const tone =
    rank === 1
      ? 'border-white/[0.16] bg-white/[0.06] text-[#F5E6B8]'
      : rank === 2
      ? 'border-white/[0.14] bg-white/[0.05] text-slate-200'
      : rank === 3
      ? 'border-white/[0.12] bg-white/[0.045] text-amber-200/80'
      : 'border-white/[0.10] bg-white/[0.04] text-zinc-300';

  return (
    <span
      className={`rx-top5-pill-light inline-flex items-center rounded-full border font-mono font-semibold uppercase tracking-wider shrink-0 tabular-nums ${tone} ${textCls} ${className}`}
    >
      <Trophy
        className={`${iconCls} shrink-0 ${
          rank === 1 ? 'text-[#E5C97B]' : rank === 2 ? 'text-slate-300' : rank === 3 ? 'text-amber-300/75' : 'text-zinc-400'
        }`}
        aria-hidden="true"
      />
      <span>
        #{rank} {label}
      </span>
    </span>
  );
};
