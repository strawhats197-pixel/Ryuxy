import React, {useEffect, useState} from 'react';
import {User} from 'lucide-react';
import {StaffRole} from '../types/anime';
import {getLuxuryFrameKey, LuxuryFrameKey} from './AstralRankBadge';
import {AvatarEnergyWaveFrame} from './NavEnergyWave';
import {RankCrest} from './RankCrest';

export interface CollectorAvatarMedallionProps {
  avatarUrl?: string | null;
  displayName?: string;
  sizeClass?: string;
  rank: string;
  role?: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  isSignedIn?: boolean;
  rounded?: boolean;
  showCrestBadge?: boolean;
  coatKey?: LuxuryFrameKey | null;
  energyWaveEnabled?: boolean;
  waveSize?: 'sm' | 'lg';
  className?: string;
}

const METALLIC_RING_STYLES: Record<
  LuxuryFrameKey,
  {background: string; glow: string}
> = {
  monarch: {
    background: 'linear-gradient(135deg, #FEF08A 0%, #F59E0B 38%, #E11D48 78%, #881337 100%)',
    glow: '0 0 14px -2px rgba(251, 191, 36, 0.55)',
  },
  sentinel: {
    background: 'linear-gradient(135deg, #99F6E4 0%, #14B8A6 42%, #8B5CF6 82%, #4C1D95 100%)',
    glow: '0 0 14px -2px rgba(45, 212, 191, 0.5)',
  },
  transcendent: {
    background: 'linear-gradient(135deg, #FEF9C3 0%, #FBBF24 44%, #38BDF8 84%, #0284C7 100%)',
    glow: '0 0 13px -2px rgba(251, 191, 36, 0.46)',
  },
  celestial: {
    background: 'linear-gradient(135deg, #E0F2FE 0%, #38BDF8 52%, #0369A1 100%)',
    glow: '0 0 12px -2px rgba(56, 189, 248, 0.44)',
  },
  eclipse: {
    background: 'linear-gradient(135deg, #DDD6FE 0%, #A855F7 48%, #4C1D95 100%)',
    glow: '0 0 12px -2px rgba(168, 85, 247, 0.44)',
  },
  nova: {
    background: 'linear-gradient(135deg, #FFE4E6 0%, #FB7185 45%, #E11D48 100%)',
    glow: '0 0 12px -2px rgba(251, 113, 133, 0.44)',
  },
  flame: {
    background: 'linear-gradient(135deg, #FDE68A 0%, #F97316 50%, #C2410C 100%)',
    glow: '0 0 12px -2px rgba(249, 115, 22, 0.42)',
  },
  ember: {
    background: 'linear-gradient(135deg, #FCD34D 0%, #F59E0B 52%, #92400E 100%)',
    glow: '0 0 10px -2px rgba(245, 158, 11, 0.38)',
  },
  spark: {
    background: 'linear-gradient(135deg, #F8FAFC 0%, #CBD5E1 52%, #64748B 100%)',
    glow: '0 0 9px -2px rgba(226, 232, 240, 0.32)',
  },
};

export const CollectorAvatarMedallion: React.FC<CollectorAvatarMedallionProps> = ({
  avatarUrl,
  displayName = 'Ryuxy',
  sizeClass = 'w-10 h-10',
  rank,
  role,
  isOwner = false,
  isAdmin = false,
  isSignedIn = true,
  rounded = false,
  showCrestBadge = false,
  coatKey,
  energyWaveEnabled = false,
  waveSize = 'sm',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const effectiveRole: StaffRole | undefined =
    role || (isOwner ? 'owner' : isAdmin ? 'admin' : undefined);
  const frameKey = getLuxuryFrameKey(rank, effectiveRole);
  const ringStyle = METALLIC_RING_STYLES[frameKey];
  const showImage = isSignedIn && Boolean(avatarUrl) && !imgFailed;
  const resolvedWaveCoatKey = coatKey !== undefined ? coatKey : frameKey;
  const showElectricWave = Boolean(energyWaveEnabled && isSignedIn && resolvedWaveCoatKey);

  const medallionNode = !showImage ? (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${
        rounded ? 'rounded-[15px]' : 'rounded-full'
      } ${!showElectricWave ? className : ''}`}
      style={
        showElectricWave
          ? {
              padding: '1.5px',
              background: '#090c14',
            }
          : undefined
      }
    >
      <div
        className={`${sizeClass} ${
          rounded ? 'rounded-[13.5px]' : 'rounded-full'
        } bg-[#131726] ${showElectricWave ? '' : 'border border-white/15'} overflow-hidden flex items-center justify-center`}
      >
        <User
          className="w-[46%] h-[46%] text-slate-400"
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      {showCrestBadge && isSignedIn && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 z-20 w-5 h-5 rounded-full bg-[#090b13] border border-white/20 flex items-center justify-center shadow-md"
        >
          <RankCrest rank={frameKey} sizeVariant="micro" animated={false} className="w-3.5 h-3.5" />
        </span>
      )}
    </div>
  ) : (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${
        rounded ? 'rounded-[15px]' : 'rounded-full'
      } ${!showElectricWave ? className : ''}`}
      style={
        showElectricWave
          ? {
              padding: '1.5px',
              background: '#090c14',
            }
          : {
              padding: '1.5px',
              background: ringStyle.background,
              boxShadow: ringStyle.glow,
            }
      }
    >
      <div
        className={`${sizeClass} ${
          rounded ? 'rounded-[13.5px]' : 'rounded-full'
        } overflow-hidden flex items-center justify-center relative bg-[#070910]`}
      >
        <img
          src={avatarUrl!}
          alt={displayName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>

      {showCrestBadge && isSignedIn && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 z-20 w-5 h-5 rounded-full bg-[#090b13] border border-white/20 flex items-center justify-center shadow-md"
        >
          <RankCrest rank={frameKey} sizeVariant="micro" animated={false} className="w-3.5 h-3.5" />
        </span>
      )}
    </div>
  );

  if (!showElectricWave) {
    return medallionNode;
  }

  return (
    <AvatarEnergyWaveFrame
      coatKey={resolvedWaveCoatKey ?? frameKey}
      enabled={showElectricWave}
      size={waveSize}
      className={className}
    >
      {medallionNode}
    </AvatarEnergyWaveFrame>
  );
};
