import React from 'react';
import {Crown, Shield, Trophy} from 'lucide-react';
import {getLevelTitle} from '../services/appMeta';
import {
  getCrestImagePath,
  getCrestRadialGlowGradient,
  getCrestThemePalette,
  normalizeSovereignCrestKey,
  SovereignCrestKey,
} from '../services/crestEmblems';
import {StaffRole} from '../types/anime';

export type SovereignRoleKey = SovereignCrestKey;
export type LuxuryFrameKey = 'monarch' | 'sentinel' | 'default';

export function getLuxuryFrameKey(
  role?: StaffRole | string | null,
  isOwner = false,
  isAdmin = false
): LuxuryFrameKey {
  const norm = (role || '').trim().toLowerCase();
  if (isOwner || norm === 'owner' || norm === 'monarch') return 'monarch';
  if (isAdmin || norm === 'admin' || norm === 'sentinel') return 'sentinel';
  return 'default';
}

export type SovereignCrestSizeVariant = 'micro' | 'sm' | 'md' | 'lg';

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
  const src = getCrestImagePath(key);
  if (!src) return null;

  const dropFilter = crisp
    ? undefined
    : `drop-shadow(0 0 8px ${palette.dropShadowColor})`;

  const ambientClass =
    animated && !crisp ? 'rx-crest-ambient-pulse' : '';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-visible ${className}`}
      aria-label={`${palette.label} Sovereign Crest`}
    >
      {showRadialGlow && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-full"
          style={{background: getCrestRadialGlowGradient(key, sizeVariant === 'lg' ? 'full' : 'soft')}}
        />
      )}
      <img
        src={src}
        alt={palette.label}
        decoding="async"
        draggable={false}
        className={`relative z-10 w-full h-full object-contain pointer-events-none ${ambientClass}`}
        style={dropFilter ? {filter: dropFilter} : undefined}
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
        className={`rx-luxury-pill rx-pill-monarch inline-flex items-center rounded-full font-mono font-extrabold uppercase tracking-[0.12em] text-amber-200 shrink-0 ${textCls} ${className}`}
      >
        <Crown className={`${iconCls} text-amber-300 shrink-0`} aria-hidden="true" />
        <span>MONARCH</span>
      </span>
    );
  }

  return (
    <span
      className={`rx-luxury-pill rx-pill-sentinel inline-flex items-center rounded-full font-mono font-extrabold uppercase tracking-[0.12em] text-teal-200 shrink-0 ${textCls} ${className}`}
    >
      <Shield className={`${iconCls} text-teal-300 shrink-0`} aria-hidden="true" />
      <span>SENTINEL</span>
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
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const meta = getLevelTitle(safeLevel);
  const resolvedTitle = (title || meta.title).toUpperCase();
  const resolvedColor = color || meta.color;
  const textCls =
    size === 'xs'
      ? 'text-[9.5px] px-2 py-0.5 gap-1'
      : 'text-[10.5px] px-2.5 py-0.5 gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-full font-mono font-bold uppercase tracking-[0.1em] border shrink-0 tabular-nums ${textCls} ${className}`}
      style={{
        backgroundColor: `${resolvedColor}18`,
        borderColor: `${resolvedColor}52`,
        color: resolvedColor,
      }}
    >
      {showPrefix && <span className="text-white/95">LV. {safeLevel}</span>}
      {showPrefix && <span className="opacity-45">•</span>}
      <span>{resolvedTitle}</span>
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
      ? 'border-amber-300/60 bg-amber-400/15 text-amber-200'
      : rank === 2
      ? 'border-slate-200/50 bg-slate-300/15 text-slate-100'
      : rank === 3
      ? 'border-orange-300/50 bg-orange-400/15 text-orange-200'
      : 'border-sky-300/45 bg-sky-400/12 text-sky-200';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-mono font-bold uppercase tracking-wider shrink-0 tabular-nums ${tone} ${textCls} ${className}`}
    >
      <Trophy className={`${iconCls} shrink-0`} aria-hidden="true" />
      <span>
        #{rank} {label}
      </span>
    </span>
  );
};
