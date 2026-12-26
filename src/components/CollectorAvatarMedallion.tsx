import React, {useEffect, useState} from 'react';
import {User} from 'lucide-react';
import {COLLECTOR_EMBLEMS, CollectorEmblemKey} from '../services/collectorEmblems';
import {StaffRole} from '../types/anime';
import {getLuxuryFrameKey, LuxuryFrameKey} from './SovereignRoleBadge';
import {
  AvatarCornerEmblemBadge,
  AvatarEmblemBadgeSize,
  AvatarEnergyWaveFrame,
  resolveAvatarEmblemKey,
  WaveQuality,
} from './NavEnergyWave';

export interface CollectorAvatarMedallionProps {
  avatarUrl?: string | null;
  displayName?: string;
  sizeClass?: string;
  rank?: string;
  role?: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  isSignedIn?: boolean;
  lifetimeLevel?: number | null;
  rounded?: boolean;
  showCrestBadge?: boolean;
  showEmblemBadge?: boolean;
  emblemBadgeSize?: AvatarEmblemBadgeSize;
  coatKey?: LuxuryFrameKey | null;
  energyWaveEnabled?: boolean;
  waveSize?: 'sm' | 'lg';
  waveQuality?: WaveQuality;
  className?: string;
}

function buildRingStyle(key: CollectorEmblemKey): {background: string; glow: string} {
  const m = COLLECTOR_EMBLEMS[key];
  return {
    background: `linear-gradient(135deg, ${m.lightHex} 0%, ${m.midHex} 48%, ${m.deepHex} 100%)`,
    glow: `0 0 13px -2px ${m.glowRgba}`,
  };
}

const METALLIC_RING_STYLES: Record<LuxuryFrameKey, {background: string; glow: string}> = {
  newbie: buildRingStyle('newbie'),
  wanderer: buildRingStyle('wanderer'),
  seeker: buildRingStyle('seeker'),
  conqueror: buildRingStyle('conqueror'),
  otaku: buildRingStyle('otaku'),
  knight: buildRingStyle('knight'),
  elite: buildRingStyle('elite'),
  mythic: buildRingStyle('mythic'),
  emperor: buildRingStyle('emperor'),
  transcended: buildRingStyle('transcended'),
  transcended_apex: buildRingStyle('transcended_apex'),
  sentinel: buildRingStyle('sentinel'),
  monarch: buildRingStyle('monarch'),
  default: buildRingStyle('newbie'),
};

function inferEmblemBadgeSize(
  sizeClass: string,
  waveSize: 'sm' | 'lg'
): AvatarEmblemBadgeSize {
  if (waveSize === 'lg' || /\bw-(16|20|24)\b/.test(sizeClass)) return 'lg';
  if (/\bw-(12|14)\b/.test(sizeClass)) return 'md';
  return 'sm';
}

export const CollectorAvatarMedallion: React.FC<CollectorAvatarMedallionProps> = ({
  avatarUrl,
  displayName = 'Ryuxy',
  sizeClass = 'w-10 h-10',
  role,
  isOwner = false,
  isAdmin = false,
  isSignedIn = true,
  lifetimeLevel,
  rounded = false,
  showEmblemBadge = false,
  emblemBadgeSize,
  coatKey,
  energyWaveEnabled = false,
  waveSize = 'sm',
  waveQuality,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const effectiveRole: StaffRole | undefined =
    role || (isOwner ? 'owner' : isAdmin ? 'admin' : undefined);
  const frameKey = getLuxuryFrameKey(effectiveRole, isOwner, isAdmin, lifetimeLevel);
  const sequenceFrameKey = getLuxuryFrameKey('member', false, false, lifetimeLevel);
  const resolvedWaveCoatKey = coatKey !== undefined ? coatKey : sequenceFrameKey;
  const activeCoatKey: LuxuryFrameKey = resolvedWaveCoatKey ?? sequenceFrameKey;
  const ringStyle = METALLIC_RING_STYLES[activeCoatKey] ?? METALLIC_RING_STYLES.default;
  const showImage = isSignedIn && Boolean(avatarUrl) && !imgFailed;
  const showElectricWave = Boolean(energyWaveEnabled && isSignedIn && resolvedWaveCoatKey);
  const shouldRenderBadge = Boolean(showEmblemBadge && isSignedIn);
  const resolvedBadgeSize = emblemBadgeSize ?? inferEmblemBadgeSize(sizeClass, waveSize);
  const badgeEmblemKey = resolveAvatarEmblemKey(frameKey);

  const medallionNode = !showImage ? (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${
        rounded ? 'rounded-[15px]' : 'rounded-full'
      } ${!showElectricWave ? className : ''}`}
      style={
        showElectricWave
          ? {
              padding: 0,
              background: 'transparent',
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

      {shouldRenderBadge && !showElectricWave && (
        <AvatarCornerEmblemBadge
          emblemKey={badgeEmblemKey}
          badgeSize={resolvedBadgeSize}
        />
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
              padding: 0,
              background: 'transparent',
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
        } overflow-hidden flex items-center justify-center relative ${
          showElectricWave ? 'bg-transparent' : 'bg-[#070910]'
        }`}
      >
        <img
          src={avatarUrl!}
          alt={displayName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>

      {shouldRenderBadge && !showElectricWave && (
        <AvatarCornerEmblemBadge
          emblemKey={badgeEmblemKey}
          badgeSize={resolvedBadgeSize}
        />
      )}
    </div>
  );

  if (!showElectricWave) {
    return medallionNode;
  }

  return (
    <AvatarEnergyWaveFrame
      coatKey={activeCoatKey}
      enabled={showElectricWave}
      size={waveSize}
      quality={waveQuality}
      showEmblemBadge={shouldRenderBadge}
      emblemBadgeSize={resolvedBadgeSize}
      className={className}
    >
      {medallionNode}
    </AvatarEnergyWaveFrame>
  );
};
