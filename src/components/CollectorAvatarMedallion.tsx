import React, {useEffect, useState} from 'react';
import {User} from 'lucide-react';
import {StaffRole} from '../types/anime';
import {getLuxuryFrameKey, LuxuryFrameKey, SovereignCrest} from './SovereignRoleBadge';
import {AvatarEnergyWaveFrame} from './NavEnergyWave';

export interface CollectorAvatarMedallionProps {
  avatarUrl?: string | null;
  displayName?: string;
  sizeClass?: string;
  rank?: string;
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
  default: {
    background: 'linear-gradient(135deg, #FEF08A 0%, #FB7185 45%, #E11D48 100%)',
    glow: '0 0 11px -2px rgba(244, 63, 94, 0.38)',
  },
};

export const CollectorAvatarMedallion: React.FC<CollectorAvatarMedallionProps> = ({
  avatarUrl,
  displayName = 'Ryuxy',
  sizeClass = 'w-10 h-10',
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
  const frameKey = getLuxuryFrameKey(effectiveRole, isOwner, isAdmin);
  const ringStyle = METALLIC_RING_STYLES[frameKey];
  const showImage = isSignedIn && Boolean(avatarUrl) && !imgFailed;
  const resolvedWaveCoatKey = coatKey !== undefined ? coatKey : frameKey;
  const showElectricWave = Boolean(energyWaveEnabled && isSignedIn && resolvedWaveCoatKey);
  const canRenderSovereignBadge =
    showCrestBadge && isSignedIn && (frameKey === 'monarch' || frameKey === 'sentinel');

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

      {canRenderSovereignBadge && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 z-20 w-5 h-5 rounded-full bg-[#090b13] border border-white/20 flex items-center justify-center shadow-md"
        >
          <SovereignCrest role={frameKey} sizeVariant="micro" animated={false} className="w-3.5 h-3.5" />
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

      {canRenderSovereignBadge && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 z-20 w-5 h-5 rounded-full bg-[#090b13] border border-white/20 flex items-center justify-center shadow-md"
        >
          <SovereignCrest role={frameKey} sizeVariant="micro" animated={false} className="w-3.5 h-3.5" />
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
