import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  normalizeRyuPose,
  type RyuAuraPalette,
  type RyuEvolutionStage,
  type RyuPose,
  type RyuSpritePose,
} from '../services/ryuLogic';
import {
  getCachedRyuSpriteUrl,
  getProcessedRyuSpriteUrl,
  resolveRyuSpriteSpec,
} from '../services/ryuSpriteEngine';

export interface RyuSpiritAvatarProps {
  pose: RyuPose;
  stage: RyuEvolutionStage;
  palette?: RyuAuraPalette;
  size?: number;
  facingLeft?: boolean;
  className?: string;
  pulseKey?: number;
  showParticles?: boolean;
  disableMotion?: boolean;
}

type ParticleKind = 'embers' | 'music' | 'hearts' | 'sleep' | 'stars' | 'blaze';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

function getParticleKind(pose: RyuSpritePose): ParticleKind {
  switch (pose) {
    case 'music_headphones':
    case 'dj_singing':
    case 'dj_note_orb':
      return 'music';
    case 'love_heart_eyes':
    case 'dj_heart_eyes':
    case 'shy_blush':
      return 'hearts';
    case 'cozy_sleep':
    case 'dreaming_food':
    case 'dj_sleep':
    case 'yawn_stretch':
      return 'sleep';
    case 'excited_sparkle':
    case 'smug_proud':
    case 'cheeky_wink':
    case 'victory_peace':
    case 'meditation_rune':
    case 'laughing_joy':
    case 'royal_bow':
      return 'stars';
    case 'fierce_crouch':
    case 'overdrive_flame':
    case 'monarch_rage':
    case 'blue_aura_surge':
    case 'flame_breath':
    case 'barrel_roll':
      return 'blaze';
    default:
      return 'embers';
  }
}

function getBreatheClass(pose: RyuSpritePose, motionEnabled: boolean): string {
  if (!motionEnabled) return '';
  if (
    pose === 'cozy_sleep' ||
    pose === 'dreaming_food' ||
    pose === 'dj_sleep' ||
    pose === 'yawn_stretch'
  ) {
    return 'rx-ryu-breathe-sleep';
  }
  if (pose === 'music_headphones' || pose === 'dj_singing' || pose === 'dj_note_orb') {
    return 'rx-ryu-breathe-music';
  }
  if (pose === 'fast_flight' || pose === 'dj_flight' || pose === 'barrel_roll') {
    return 'rx-ryu-breathe-flight';
  }
  if (
    pose === 'excited_sparkle' ||
    pose === 'overdrive_flame' ||
    pose === 'blue_aura_surge' ||
    pose === 'flame_breath' ||
    pose === 'victory_peace' ||
    pose === 'laughing_joy'
  ) {
    return 'rx-ryu-breathe-hyped';
  }
  return 'rx-ryu-breathe-idle';
}

export const RyuSpiritAvatar: React.FC<RyuSpiritAvatarProps> = ({
  pose,
  stage,
  size = 72,
  facingLeft = false,
  className = '',
  pulseKey = 0,
  showParticles,
  disableMotion = false,
}) => {
  const prefersReduced = usePrefersReducedMotion();
  const motionEnabled = !disableMotion && !prefersReduced;
  const shouldRenderParticles = showParticles ?? size >= 58;

  const spec = useMemo(() => resolveRyuSpriteSpec(stage, pose), [stage, pose]);
  const normalizedPose = normalizeRyuPose(pose);
  const particleKind = useMemo(() => getParticleKind(normalizedPose), [normalizedPose]);
  const breatheClass = useMemo(
    () => getBreatheClass(normalizedPose, motionEnabled),
    [motionEnabled, normalizedPose]
  );

  const [spriteUrl, setSpriteUrl] = useState<string>(
    () => getCachedRyuSpriteUrl(stage, pose) || ''
  );
  const [prevSpriteUrl, setPrevSpriteUrl] = useState<string>('');
  const [isCrossfading, setIsCrossfading] = useState(false);
  const fadeTimerRef = useRef<number | null>(null);
  const activeUrlRef = useRef<string>(spriteUrl);
  activeUrlRef.current = spriteUrl;

  useEffect(() => {
    let cancelled = false;
    const applyNextUrl = (nextUrl: string) => {
      if (!nextUrl || nextUrl === activeUrlRef.current) return;
      if (motionEnabled && activeUrlRef.current) {
        setPrevSpriteUrl(activeUrlRef.current);
        setIsCrossfading(true);
        if (fadeTimerRef.current !== null) {
          window.clearTimeout(fadeTimerRef.current);
        }
        fadeTimerRef.current = window.setTimeout(() => {
          setIsCrossfading(false);
          setPrevSpriteUrl('');
        }, 140);
      }
      setSpriteUrl(nextUrl);
    };

    const cached = getCachedRyuSpriteUrl(stage, pose);
    if (cached) {
      applyNextUrl(cached);
      return;
    }
    void getProcessedRyuSpriteUrl(stage, pose)
      .then((url) => {
        if (!cancelled && url) {
          applyNextUrl(url);
        }
      })
      .catch(() => {
        // Keep previous sprite visible if sheet load fails transiently
      });
    return () => {
      cancelled = true;
    };
  }, [stage, pose, motionEnabled]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  // Unique bounce key re-triggers GPU squash & stretch spring on pose/stage/tap change
  const bounceKey = `${stage}-${spec.resolvedPose}-${pulseKey}`;

  return (
    <div
      data-ryu-stage={stage}
      data-ryu-sheet={spec.sheet}
      data-ryu-cell={`${spec.row},${spec.col}`}
      className={`relative inline-flex items-center justify-center select-none pointer-events-none overflow-visible ${className}`}
      style={{width: size, height: size}}
    >
      {/* Interactive GPU Squash & Stretch Spring Container */}
      <div
        key={bounceKey}
        className={`relative w-full h-full flex items-center justify-center ${
          motionEnabled ? 'rx-ryu-squash-pop' : ''
        }`}
        style={{transformOrigin: '50% 82%'}}
      >
        {/* Continuous Alive GPU Breathing (3.2s sine hover + rhythmic scaleY breathing) */}
        <div
          className={`relative w-full h-full flex items-center justify-center ${breatheClass}`}
          style={{transformOrigin: '50% 85%'}}
        >
          {/* Outgoing sprite layer for silky 140ms expression crossfade (zero color filters) */}
          {prevSpriteUrl && isCrossfading && (
            <img
              src={prevSpriteUrl}
              alt=""
              draggable={false}
              decoding="async"
              className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none transition-opacity duration-150 opacity-0"
              style={{
                transform: facingLeft ? 'scaleX(-1)' : undefined,
              }}
            />
          )}

          {spriteUrl ? (
            <img
              src={spriteUrl}
              alt=""
              draggable={false}
              decoding="async"
              className="relative z-10 w-full h-full object-contain select-none pointer-events-none transition-opacity duration-150 opacity-100"
              style={{
                transform: facingLeft ? 'scaleX(-1)' : undefined,
              }}
            />
          ) : (
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-full bg-white/10 animate-pulse"
            />
          )}
        </div>
      </div>

      {/* Live Ambient GPU Particles (clean natural sparks matching expression) */}
      {shouldRenderParticles && motionEnabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {(particleKind === 'embers' || particleKind === 'blaze') && (
            <>
              <span
                className="rx-ryu-particle-ember absolute rounded-full"
                style={{
                  right: '14%',
                  bottom: '22%',
                  width: particleKind === 'blaze' ? 5 : 4,
                  height: particleKind === 'blaze' ? 5 : 4,
                  background: particleKind === 'blaze' ? '#FB923C' : '#FDE047',
                  animationDelay: '0s',
                }}
              />
              <span
                className="rx-ryu-particle-ember absolute rounded-full"
                style={{
                  right: '24%',
                  bottom: '16%',
                  width: 3.5,
                  height: 3.5,
                  background:
                    normalizedPose === 'blue_aura_surge' ? '#38BDF8' : '#FBBF24',
                  animationDelay: '0.75s',
                }}
              />
            </>
          )}

          {particleKind === 'music' && (
            <>
              <span
                className="rx-ryu-particle-float absolute text-[11px] font-bold text-amber-300"
                style={{left: '6%', top: '8%', animationDelay: '0s'}}
              >
                ♪
              </span>
              <span
                className="rx-ryu-particle-float absolute text-[12px] font-bold text-sky-300"
                style={{right: '4%', top: '2%', animationDelay: '0.85s'}}
              >
                ♫
              </span>
            </>
          )}

          {particleKind === 'hearts' && (
            <>
              <span
                className="rx-ryu-particle-float absolute text-[11px] text-rose-400"
                style={{left: '8%', top: '6%', animationDelay: '0s'}}
              >
                ♥
              </span>
              <span
                className="rx-ryu-particle-float absolute text-[10px] text-pink-300"
                style={{right: '8%', top: '2%', animationDelay: '0.9s'}}
              >
                ♥
              </span>
            </>
          )}

          {particleKind === 'sleep' && (
            <>
              <span
                className="rx-ryu-particle-sleep absolute text-[10px] font-mono font-bold text-sky-200/90"
                style={{right: '8%', top: '8%', animationDelay: '0s'}}
              >
                z
              </span>
              <span
                className="rx-ryu-particle-sleep absolute text-[12px] font-mono font-bold text-indigo-200/85"
                style={{right: '0%', top: '-4%', animationDelay: '1.05s'}}
              >
                Z
              </span>
            </>
          )}

          {particleKind === 'stars' && (
            <>
              <span
                className="rx-ryu-particle-float absolute text-[11px] text-amber-200"
                style={{left: '6%', top: '6%', animationDelay: '0s'}}
              >
                ✦
              </span>
              <span
                className="rx-ryu-particle-float absolute text-[10px] text-yellow-300"
                style={{right: '6%', top: '10%', animationDelay: '0.7s'}}
              >
                ✦
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
