import React, {useEffect, useState} from 'react';
import {
  CREST_THEME_PALETTES,
  RankCrestKey,
  getCrestImagePath,
  normalizeRankCrestKey,
} from '../services/crestEmblems';
import {RankCrest} from './RankCrest';

export interface CrestAssemblyStageProps {
  crestKey: RankCrestKey | string;
  sizeClass?: string;
  reducedMotion?: boolean;
  className?: string;
}

const ASTRAL_PARTICLES = [
  {x: '-92px', y: '-104px', delay: '1100ms', size: 'w-1.5 h-1.5', tone: 'primary'},
  {x: '98px', y: '-94px', delay: '1140ms', size: 'w-1 h-1', tone: 'highlight'},
  {x: '-124px', y: '14px', delay: '1160ms', size: 'w-1 h-1', tone: 'secondary'},
  {x: '122px', y: '22px', delay: '1120ms', size: 'w-1.5 h-1.5', tone: 'primary'},
  {x: '-74px', y: '108px', delay: '1190ms', size: 'w-1 h-1', tone: 'highlight'},
  {x: '82px', y: '102px', delay: '1150ms', size: 'w-1.5 h-1.5', tone: 'secondary'},
  {x: '0px', y: '-132px', delay: '1110ms', size: 'w-1.5 h-1.5', tone: 'highlight'},
  {x: '-38px', y: '-86px', delay: '1220ms', size: 'w-1 h-1', tone: 'secondary'},
  {x: '44px', y: '92px', delay: '1240ms', size: 'w-1 h-1', tone: 'primary'},
  {x: '-106px', y: '-42px', delay: '1180ms', size: 'w-1 h-1', tone: 'highlight'},
] as const;

const EMBER_RISING_MOTES = [
  {x: '-22px', left: '28%', delay: '0ms', size: 'w-1.5 h-1.5'},
  {x: '18px', left: '66%', delay: '180ms', size: 'w-1 h-1'},
  {x: '-10px', left: '46%', delay: '340ms', size: 'w-1.5 h-1.5'},
  {x: '26px', left: '58%', delay: '500ms', size: 'w-1 h-1'},
  {x: '-28px', left: '36%', delay: '680ms', size: 'w-1.5 h-1.5'},
  {x: '10px', left: '74%', delay: '860ms', size: 'w-1 h-1'},
] as const;

const MONARCH_GOLD_DUST = [
  {x: '-82px', y: '-78px', delay: '1140ms', size: 'w-1.5 h-1.5'},
  {x: '86px', y: '-84px', delay: '1180ms', size: 'w-1 h-1'},
  {x: '-108px', y: '-18px', delay: '1220ms', size: 'w-1.5 h-1.5'},
  {x: '112px', y: '-14px', delay: '1260ms', size: 'w-1 h-1'},
  {x: '-64px', y: '-118px', delay: '1200ms', size: 'w-1 h-1'},
  {x: '68px', y: '-114px', delay: '1280ms', size: 'w-1.5 h-1.5'},
  {x: '-92px', y: '56px', delay: '1320ms', size: 'w-1 h-1'},
  {x: '94px', y: '60px', delay: '1360ms', size: 'w-1.5 h-1.5'},
] as const;

const IDLE_COSMIC_MOTES = [
  {left: '16%', bottom: '8%', drift: '-14px', delay: '1150ms', size: 'w-1 h-1', alt: false},
  {left: '28%', bottom: '18%', drift: '10px', delay: '1620ms', size: 'w-1.5 h-1.5', alt: true},
  {left: '38%', bottom: '6%', drift: '-8px', delay: '2100ms', size: 'w-1 h-1', alt: false},
  {left: '52%', bottom: '12%', drift: '14px', delay: '1420ms', size: 'w-1 h-1', alt: true},
  {left: '64%', bottom: '16%', drift: '-12px', delay: '1920ms', size: 'w-1.5 h-1.5', alt: false},
  {left: '74%', bottom: '10%', drift: '16px', delay: '2480ms', size: 'w-1 h-1', alt: true},
  {left: '84%', bottom: '20%', drift: '-10px', delay: '2820ms', size: 'w-1 h-1', alt: false},
  {left: '22%', bottom: '26%', drift: '12px', delay: '3180ms', size: 'w-1 h-1', alt: true},
  {left: '44%', bottom: '22%', drift: '-16px', delay: '2680ms', size: 'w-1.5 h-1.5', alt: false},
  {left: '69%', bottom: '24%', drift: '8px', delay: '3480ms', size: 'w-1 h-1', alt: true},
] as const;

export const CrestAssemblyStage: React.FC<CrestAssemblyStageProps> = ({
  crestKey,
  sizeClass = 'w-64 h-64',
  reducedMotion = false,
  className = '',
}) => {
  const key = normalizeRankCrestKey(String(crestKey));
  const palette = CREST_THEME_PALETTES[key];
  const imgSrc = getCrestImagePath(key);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [readySrc, setReadySrc] = useState<string | null>(null);

  const imgFailed = failedKey === key;
  const isImageReady = readySrc === imgSrc;

  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    setReadySrc(null);

    if (typeof Image === 'undefined') {
      setReadySrc(imgSrc);
      return;
    }

    const loader = new Image();
    loader.decoding = 'sync';
    loader.referrerPolicy = 'no-referrer';
    loader.src = imgSrc;

    const finalizeReady = () => {
      if (cancelled) return;
      if (typeof loader.decode === 'function') {
        loader
          .decode()
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setReadySrc(imgSrc);
          });
      } else {
        setReadySrc(imgSrc);
      }
    };

    if (loader.complete && loader.naturalWidth > 0) {
      finalizeReady();
    } else {
      loader.onload = finalizeReady;
      loader.onerror = () => {
        if (!cancelled) {
          setFailedKey(key);
          setReadySrc(imgSrc);
        }
      };
    }

    return () => {
      cancelled = true;
    };
  }, [imgSrc, key, reducedMotion]);

  const secondaryWaveColor =
    key === 'transcendent'
      ? '#38BDF8'
      : key === 'monarch'
      ? '#E11D48'
      : palette.secondary;

  const tierDropShadow = `drop-shadow(0 0 12px ${palette.dropShadowColor}) drop-shadow(0 0 22px ${palette.dropShadowPeakColor.replace(/[\d.]+\)$/, '0.24)')})`;

  if (reducedMotion) {
    return (
      <div className={`relative flex items-center justify-center ${sizeClass} ${className}`}>
        <div
          aria-hidden="true"
          className="absolute -inset-6 rounded-full blur-2xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${palette.primary}3d 0%, ${secondaryWaveColor}24 52%, transparent 78%)`,
          }}
        />
        <RankCrest rank={key} animated={false} className="relative z-10 w-full h-full" />
      </div>
    );
  }

  const sharedImgProps = {
    src: imgSrc,
    alt: '',
    'aria-hidden': true as const,
    draggable: false,
    loading: 'eager' as const,
    decoding: 'sync' as const,
    referrerPolicy: 'no-referrer' as const,
  };

  const renderTierSlices = () => {
    switch (key) {
      // 1. SPARK: Soft quartz-platinum starlight core + 4-quadrant shard lock-in
      case 'spark':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-spark-shard-tl absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 50.5% 0, 50.5% 50.5%, 0 50.5%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-tr absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(49.5% 0, 100% 0, 100% 50.5%, 49.5% 50.5%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-bl absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 49.5%, 50.5% 49.5%, 50.5% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-br absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(49.5% 49.5%, 100% 49.5%, 100% 100%, 49.5% 100%)',
              }}
            />
          </>
        );

      // 2. EMBER: Rising ember sparks + outer halo ring + bronze wings sweeping upward + core rise
      case 'ember':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
                maskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 44% 0, 44% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 56% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-core-rise absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(33% 0, 67% 0, 67% 100%, 33% 100%)',
              }}
            />
          </>
        );

      // 3. FLAME: Copper-gold flame vortex blades snapping inward cleanly
      case 'flame':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
                maskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-flame-blade-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 45% 0, 45% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-flame-blade-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(55% 0, 100% 0, 100% 100%, 55% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-flame-blade-top absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(30% 0, 70% 0, 66% 100%, 34% 100%)',
              }}
            />
          </>
        );

      // 4. NOVA: Crimson-rose supernova flare + twin wing implosion + stellar core snap
      case 'nova':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage2-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 46% 0, 46% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage2-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(54% 0, 100% 0, 100% 100%, 54% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage3-core absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(32% 0, 68% 0, 68% 100%, 32% 100%)',
              }}
            />
          </>
        );

      // 5. ECLIPSE: Orbiting violet outer corona ring locking around central black-hole umbra
      case 'eclipse':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-eclipse-cw absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
                maskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-eclipse-umbra absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, black 40%, transparent 47%)',
                maskImage: 'radial-gradient(circle, black 40%, transparent 47%)',
              }}
            />
          </>
        );

      // 6. CELESTIAL: Sapphire star-beam + crystalline wings fanning outward + spear core drop
      case 'celestial':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-celestial-fan-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 46% 0, 46% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-celestial-fan-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(54% 0, 100% 0, 100% 100%, 54% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage3-core absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(33% 0, 67% 0, 67% 100%, 33% 100%)',
              }}
            />
          </>
        );

      // 7. TRANSCENDENT: Rotating outer gold-sapphire astrolabe halo + counter-rotating aura + auroral wings + divine star-pillar drop
      case 'transcendent':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-transcendent-ring-cw absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 40%, black 47%)',
                maskImage: 'radial-gradient(circle, transparent 40%, black 47%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-ring-ccw absolute inset-0 w-full h-full object-contain p-0 opacity-75"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 43%, black 50%)',
                maskImage: 'radial-gradient(circle, transparent 43%, black 50%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-cross-h absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(0 0, 46% 0, 46% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-cross-h absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(54% 0, 100% 0, 100% 100%, 54% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-cross-v absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                clipPath: 'polygon(33% 0, 67% 0, 67% 100%, 33% 100%)',
              }}
            />
          </>
        );

      // 8. SENTINEL: Outer guardian halo + feathered twin blades slamming inward + center spear drop
      case 'sentinel':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 38%, black 50%)',
                maskImage: 'radial-gradient(circle, transparent 38%, black 50%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-blade-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'linear-gradient(90deg, black 0%, black 35%, transparent 51%)',
                maskImage: 'linear-gradient(90deg, black 0%, black 35%, transparent 51%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-blade-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'linear-gradient(270deg, black 0%, black 35%, transparent 51%)',
                maskImage: 'linear-gradient(270deg, black 0%, black 35%, transparent 51%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-center-drop absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(ellipse 34% 78% at 50% 52%, black 52%, transparent 94%)',
                maskImage: 'radial-gradient(ellipse 34% 78% at 50% 52%, black 52%, transparent 94%)',
              }}
            />
          </>
        );

      // 9. MONARCH: 5-Stage Imperial Coronation with feathered gradient masks & central light merge (zero vertical seam lines)
      case 'monarch':
      default:
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-monarch-s1-ring absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 38%, black 50%)',
                maskImage: 'radial-gradient(circle, transparent 38%, black 50%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s2-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'linear-gradient(90deg, black 0%, black 34%, transparent 52%)',
                maskImage: 'linear-gradient(90deg, black 0%, black 34%, transparent 52%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s2-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'linear-gradient(270deg, black 0%, black 34%, transparent 52%)',
                maskImage: 'linear-gradient(270deg, black 0%, black 34%, transparent 52%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s3-pillar absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(ellipse 36% 74% at 50% 58%, black 52%, transparent 95%)',
                maskImage: 'radial-gradient(ellipse 36% 74% at 50% 58%, black 52%, transparent 95%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s4-crown absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: tierDropShadow,
                WebkitMaskImage: 'radial-gradient(ellipse 46% 36% at 50% 18%, black 54%, transparent 94%)',
                maskImage: 'radial-gradient(ellipse 46% 36% at 50% 18%, black 54%, transparent 94%)',
              }}
            />
            <div
              aria-hidden="true"
              className="rx-asm-monarch-burst absolute -inset-6 rounded-full blur-xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,251,235,0.92) 0%, rgba(251,191,36,0.58) 28%, rgba(225,29,72,0.34) 52%, transparent 76%)',
              }}
            />
          </>
        );
    }
  };

  return (
    <div
      data-testid="crest-assembly-stage"
      data-crest-key={key}
      data-image-ready={isImageReady ? '1' : '0'}
      className={`relative flex items-center justify-center bg-transparent overflow-visible select-none pointer-events-none ${sizeClass} ${className}`}
    >
      {/* Seamless Cosmic Nebula Backdrop Mist with Continuous Breathing Pulse */}
      <div
        aria-hidden="true"
        className="rx-crest-idle-aura absolute -inset-12 rounded-full blur-3xl pointer-events-none"
        style={{
          background:
            key === 'monarch'
              ? 'radial-gradient(circle, rgba(251,191,36,0.34) 0%, rgba(225,29,72,0.20) 44%, transparent 74%)'
              : key === 'sentinel'
              ? 'radial-gradient(circle, rgba(20,184,166,0.32) 0%, rgba(139,92,246,0.20) 44%, transparent 74%)'
              : key === 'transcendent'
              ? 'radial-gradient(circle, rgba(251,191,36,0.32) 0%, rgba(56,189,248,0.22) 44%, transparent 74%)'
              : `radial-gradient(circle, ${palette.primary}4a 0%, ${secondaryWaveColor}2e 46%, transparent 74%)`,
        }}
      />

      {/* Gate animation start until crest PNG is decoded in memory to eliminate first-frame pop/flicker */}
      {isImageReady && (
        <>
          {/* Continuous Rising Cosmic Starlight Motes Drifting Upward Behind the Emblem */}
          <div aria-hidden="true" className="absolute -inset-6 pointer-events-none z-[3]">
            {IDLE_COSMIC_MOTES.map((mote, idx) => (
              <span
                key={`idle-mote-${idx}`}
                className={`rx-cosmic-mote-rise absolute rounded-full ${mote.size}`}
                style={
                  {
                    left: mote.left,
                    bottom: mote.bottom,
                    backgroundColor: mote.alt ? palette.highlight : palette.primary,
                    boxShadow: `0 0 8px ${mote.alt ? palette.primary : secondaryWaveColor}`,
                    '--rx-drift': mote.drift,
                    animationDelay: mote.delay,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* Soft Pure-Nebula Tier Energy Pulses (No hard SVG strokes or bordered rings) */}
          {key === 'spark' && (
            <div
              aria-hidden="true"
              className="rx-asm-spark-pinpoint absolute inset-10 rounded-full blur-xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(226,232,240,0.45) 45%, transparent 75%)',
              }}
            />
          )}

          {key === 'ember' && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {EMBER_RISING_MOTES.map((m, idx) => (
                <span
                  key={idx}
                  className={`rx-asm-ember-rise absolute bottom-3 rounded-full ${m.size}`}
                  style={
                    {
                      left: m.left,
                      backgroundColor: idx % 2 === 0 ? '#FB923C' : '#FDE047',
                      boxShadow: '0 0 8px #F59E0B',
                      '--rx-px': m.x,
                      animationDelay: m.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {key === 'flame' && (
            <div
              aria-hidden="true"
              className="rx-asm-flame-vortex absolute -inset-4 rounded-full blur-2xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(251,191,36,0.38) 0%, rgba(249,115,22,0.28) 46%, transparent 74%)',
              }}
            />
          )}

          {key === 'nova' && (
            <>
              <div
                aria-hidden="true"
                className="rx-asm-nova-implode absolute -inset-4 rounded-full blur-2xl pointer-events-none"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(251,113,133,0.42) 38%, rgba(253,186,116,0.22) 60%, transparent 78%)',
                }}
              />
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <span
                    key={deg}
                    className="rx-asm-nova-spike absolute left-1/2 top-1/2 w-28 h-[2px] rounded-full"
                    style={
                      {
                        '--rx-deg': `${deg}deg`,
                        background:
                          'linear-gradient(90deg, rgba(255,255,255,0.92) 0%, rgba(251,113,133,0.8) 55%, transparent 100%)',
                        boxShadow: '0 0 10px rgba(251,113,133,0.6)',
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            </>
          )}

          {key === 'eclipse' && (
            <div
              aria-hidden="true"
              className="rx-asm-eclipse-corona absolute -inset-4 rounded-full blur-2xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(221,214,254,0.34) 24%, rgba(139,92,246,0.42) 52%, transparent 76%)',
              }}
            />
          )}

          {key === 'celestial' && (
            <div
              aria-hidden="true"
              className="rx-asm-celestial-beam absolute inset-y-0 left-1/2 -translate-x-1/2 w-12 blur-md pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(186,230,253,0.88) 48%, rgba(56,189,248,0.48) 85%, transparent 100%)',
              }}
            />
          )}

          {key === 'transcendent' && (
            <div
              aria-hidden="true"
              className="rx-asm-stage4-flash absolute -inset-8 rounded-full blur-2xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(251,191,36,0.45) 0%, rgba(56,189,248,0.32) 48%, transparent 76%)',
              }}
            />
          )}

          {/* Soft Ignition Radial Bloom (Zero hard bordered rings) */}
          <div
            aria-hidden="true"
            className="rx-asm-stage4-flash absolute -inset-8 rounded-full blur-xl pointer-events-none"
            style={{
              background: `radial-gradient(circle, rgba(255,255,255,0.82) 0%, ${palette.highlight}99 24%, ${palette.primary}4d 48%, transparent 74%)`,
            }}
          />

          {/* Monarch Stage 5 Drifting 24k Gold Dust Motes vs General Astral Sparks */}
          {key === 'monarch' ? (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {MONARCH_GOLD_DUST.map((m, idx) => (
                <span
                  key={idx}
                  className={`rx-asm-monarch-dust absolute left-1/2 top-1/2 rounded-full ${m.size}`}
                  style={
                    {
                      backgroundColor: idx % 3 === 0 ? '#FEF08A' : '#FBBF24',
                      boxShadow: '0 0 10px #FBBF24',
                      '--rx-px': m.x,
                      '--rx-py': m.y,
                      animationDelay: m.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ) : (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {ASTRAL_PARTICLES.map((p, idx) => {
                const color =
                  p.tone === 'primary'
                    ? palette.primary
                    : p.tone === 'secondary'
                    ? secondaryWaveColor
                    : palette.highlight;
                return (
                  <span
                    key={idx}
                    className={`rx-asm-stage4-particle absolute left-1/2 top-1/2 rounded-full ${p.size}`}
                    style={
                      {
                        backgroundColor: color,
                        boxShadow: `0 0 8px ${color}`,
                        '--rx-px': p.x,
                        '--rx-py': p.y,
                        animationDelay: p.delay,
                      } as React.CSSProperties
                    }
                  />
                );
              })}
            </div>
          )}

          {/* Unframed True-Alpha Emblem Slices + Crossfade Lock-In + Live Post-Assembly Vertical Float */}
          {!imgFailed ? (
            <div className="rx-crest-idle-breath relative z-10 w-full h-full flex items-center justify-center bg-transparent overflow-visible">
              <div className="rx-asm-stage4-jolt relative w-full h-full flex items-center justify-center bg-transparent overflow-visible">
                {renderTierSlices()}

                {/* Unified Final Lock-In Crest eliminating any slice seam cleanly */}
                <img
                  {...sharedImgProps}
                  className="rx-asm-stage4-locked absolute inset-0 w-full h-full object-contain p-0"
                  style={{filter: tierDropShadow}}
                />

                {/* Diagonal Metallic Light-Sweep Shimmer masked cleanly to transparent RGBA contour */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{
                    WebkitMaskImage: `url(${imgSrc})`,
                    maskImage: `url(${imgSrc})`,
                    WebkitMaskSize: 'contain',
                    maskSize: 'contain',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                  }}
                >
                  <div
                    className="rx-asm-stage4-shimmer absolute -inset-y-6 -left-2/3 w-1/2 pointer-events-none"
                    style={{
                      background: `linear-gradient(105deg, transparent 0%, ${palette.sweepTint} 44%, rgba(255,255,255,0.45) 52%, ${palette.sweepTint} 60%, transparent 100%)`,
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <RankCrest
              rank={key}
              animated
              className="rx-crest-idle-breath relative z-10 w-full h-full"
              outerRingClassName="rx-asm-stage1-ring-slice"
              wingsClassName="rx-asm-stage2-wing-left"
              coreSigilClassName="rx-asm-stage3-core"
            />
          )}
        </>
      )}
    </div>
  );
};
