import React, {useEffect, useId, useState} from 'react';
import {normalizeRankCrestKey} from '../services/crestEmblems';
import {StaffRole} from '../types/anime';

export interface TierMedallionPalette {
  ringGradient: string;
  glowShadow: string;
  tierLabel: string;
}

export function resolveTierMedallionPalette(options: {
  rank?: string;
  role?: StaffRole | string;
  isOwner?: boolean;
  isAdmin?: boolean;
  isSignedIn?: boolean;
}): TierMedallionPalette {
  const roleNorm = String(options.role || '').trim().toLowerCase();
  const isMonarch =
    Boolean(options.isOwner) || roleNorm === 'owner' || roleNorm === 'monarch';
  if (isMonarch) {
    return {
      ringGradient: 'linear-gradient(135deg, #FEF08A 0%, #FBBF24 44%, #E11D48 100%)',
      glowShadow: '0 0 12px rgba(251, 191, 36, 0.38), 0 0 4px rgba(225, 29, 72, 0.35)',
      tierLabel: 'Monarch',
    };
  }

  const isSentinel =
    Boolean(options.isAdmin) || roleNorm === 'admin' || roleNorm === 'sentinel';
  if (isSentinel) {
    return {
      ringGradient: 'linear-gradient(135deg, #DDD6FE 0%, #8B5CF6 52%, #2DD4BF 100%)',
      glowShadow: '0 0 12px rgba(139, 92, 246, 0.36), 0 0 4px rgba(45, 212, 191, 0.28)',
      tierLabel: 'Sovereign',
    };
  }

  if (!options.isSignedIn) {
    return {
      ringGradient: 'linear-gradient(135deg, #F1F5F9 0%, #94A3B8 48%, #E11D48 100%)',
      glowShadow: '0 0 10px rgba(225, 29, 72, 0.26), 0 0 4px rgba(241, 245, 249, 0.18)',
      tierLabel: 'Guest',
    };
  }

  const key = normalizeRankCrestKey(options.rank || 'Spark');
  switch (key) {
    case 'transcendent':
      return {
        ringGradient: 'linear-gradient(135deg, #FEF08A 0%, #A855F7 52%, #34D399 100%)',
        glowShadow: '0 0 12px rgba(168, 85, 247, 0.35), 0 0 4px rgba(254, 240, 138, 0.28)',
        tierLabel: 'Sovereign',
      };
    case 'celestial':
      return {
        ringGradient: 'linear-gradient(135deg, #E0F2FE 0%, #60A5FA 48%, #8B5CF6 100%)',
        glowShadow: '0 0 12px rgba(96, 165, 250, 0.35)',
        tierLabel: 'Sovereign',
      };
    case 'eclipse':
      return {
        ringGradient: 'linear-gradient(135deg, #F3E8FF 0%, #A855F7 50%, #6366F1 100%)',
        glowShadow: '0 0 12px rgba(168, 85, 247, 0.38)',
        tierLabel: 'Sovereign',
      };
    case 'nova':
      return {
        ringGradient: 'linear-gradient(135deg, #FFE4E6 0%, #FB7185 52%, #F59E0B 100%)',
        glowShadow: '0 0 12px rgba(251, 113, 133, 0.36)',
        tierLabel: 'Ember',
      };
    case 'flame':
      return {
        ringGradient: 'linear-gradient(135deg, #FDE68A 0%, #F97316 52%, #EA580C 100%)',
        glowShadow: '0 0 12px rgba(249, 115, 22, 0.36)',
        tierLabel: 'Ember',
      };
    case 'ember':
      return {
        ringGradient: 'linear-gradient(135deg, #FEF3C7 0%, #F59E0B 52%, #B45309 100%)',
        glowShadow: '0 0 12px rgba(245, 158, 11, 0.36)',
        tierLabel: 'Ember',
      };
    case 'spark':
    default:
      return {
        ringGradient: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 48%, #FB7185 100%)',
        glowShadow: '0 0 10px rgba(226, 232, 240, 0.28), 0 0 4px rgba(251, 113, 133, 0.24)',
        tierLabel: 'Spark',
      };
  }
}

export const RyuxyRCrestSvg: React.FC<{className?: string}> = ({className = 'w-5 h-5'}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const metalGold = `${uid}-r-gold`;
  const crimsonRuby = `${uid}-r-ruby`;
  const obsidianPlate = `${uid}-r-obs`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={metalGold} x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="38%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={crimsonRuby} x1="16" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="48%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
        <radialGradient id={obsidianPlate} cx="42%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#1E2438" />
          <stop offset="65%" stopColor="#0D111C" />
          <stop offset="100%" stopColor="#06080F" />
        </radialGradient>
      </defs>

      {/* Recessed sculpted obsidian core shield */}
      <circle cx="24" cy="24" r="21" fill={`url(#${obsidianPlate})`} />
      <circle cx="24" cy="24" r="18.2" stroke={`url(#${metalGold})`} strokeOpacity="0.28" strokeWidth="0.9" />
      <path d="M24 4.5L25.4 7.5H22.6L24 4.5Z" fill={`url(#${metalGold})`} opacity="0.85" />

      {/* Sculpted Ryuxy 'R' Crest: Crimson-Ruby Stem + 24K Gold Chamfered Wing & Kick */}
      <path
        d="M14.5 12H25.8C30.8 12 34 14.9 34 19.3C34 22.8 31.8 25.4 28.2 26.3L34.6 36H29.1L23.4 26.8H19.4V36H14.5V12Z"
        fill={`url(#${crimsonRuby})`}
        stroke={`url(#${metalGold})`}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Sculpted Metallic Gold Inner Cutout & Bevel Highlight */}
      <path
        d="M19.4 16V22.8H25.2C27.7 22.8 29.1 21.5 29.1 19.4C29.1 17.3 27.7 16 25.2 16H19.4Z"
        fill="#0D111C"
        stroke={`url(#${metalGold})`}
        strokeWidth="0.95"
      />
      <path
        d="M14.5 12H25.8C29.2 12 31.8 13.4 33.1 15.8C31.4 14.4 29 13.7 25.6 13.7H16.2V35.2L14.5 36V12Z"
        fill={`url(#${metalGold})`}
        opacity="0.72"
      />
    </svg>
  );
};

export interface CollectorAvatarMedallionProps {
  avatarUrl?: string | null;
  displayName?: string;
  sizeClass?: string;
  crestSizeClass?: string;
  rank?: string;
  role?: StaffRole | string;
  isOwner?: boolean;
  isAdmin?: boolean;
  isSignedIn?: boolean;
  className?: string;
}

export const CollectorAvatarMedallion: React.FC<CollectorAvatarMedallionProps> = ({
  avatarUrl,
  displayName = 'Ryuxy Member',
  sizeClass = 'w-9 h-9',
  crestSizeClass = 'w-full h-full',
  rank,
  role,
  isOwner,
  isAdmin,
  isSignedIn = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanAvatarUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';

  useEffect(() => {
    setImgFailed(false);
  }, [cleanAvatarUrl]);

  const palette = resolveTierMedallionPalette({
    rank,
    role,
    isOwner,
    isAdmin,
    isSignedIn,
  });

  const showPhoto = Boolean(cleanAvatarUrl) && !imgFailed;

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full p-[1.5px] shrink-0 select-none ${sizeClass} ${className}`}
      style={{
        background: palette.ringGradient,
        boxShadow: palette.glowShadow,
      }}
    >
      <span className="w-full h-full rounded-full overflow-hidden bg-[#0D111C] flex items-center justify-center">
        {showPhoto ? (
          <img
            src={cleanAvatarUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover bg-[#0D111C]"
          />
        ) : (
          <RyuxyRCrestSvg className={crestSizeClass} />
        )}
      </span>
    </span>
  );
};
