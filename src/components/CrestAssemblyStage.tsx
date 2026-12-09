import React, {useState} from 'react';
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

const NOVA_8_SPIKE_ANGLES = [0, 45, 90, 135] as const;

export const CrestAssemblyStage: React.FC<CrestAssemblyStageProps> = ({
  crestKey,
  sizeClass = 'w-60 h-60',
  reducedMotion = false,
  className = '',
}) => {
  const key = normalizeRankCrestKey(String(crestKey));
  const palette = CREST_THEME_PALETTES[key];
  const imgSrc = getCrestImagePath(key);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const imgFailed = failedKey === key;

  if (reducedMotion) {
    return (
      <div className={`relative flex items-center justify-center ${sizeClass} ${className}`}>
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full blur-xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${palette.primary}38 0%, ${palette.secondary}24 55%, transparent 78%)`,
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

  const isTransparentSovereign = key === 'monarch' || key === 'sentinel';
  const sovereignDropShadow =
    key === 'monarch'
      ? 'drop-shadow(0 0 18px rgba(251,191,36,0.42)) drop-shadow(0 0 36px rgba(244,63,94,0.25))'
      : key === 'sentinel'
      ? 'drop-shadow(0 0 18px rgba(45,212,191,0.42)) drop-shadow(0 0 36px rgba(139,92,246,0.25))'
      : undefined;
  const secondaryWaveColor =
    key === 'transcendent'
      ? '#34D399'
      : key === 'monarch'
      ? '#E11D48'
      : palette.secondary;

  const renderTierSlices = () => {
    switch (key) {
      // 1. SPARK: Crisp pinpoint starlight flash + diagonal 4-point platinum shard convergence
      case 'spark':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-spark-shard-tl absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 50% 0, 50% 50%, 0 50%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-tr absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(50% 0, 100% 0, 100% 50%, 50% 50%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-bl absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 50%, 50% 50%, 50% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-spark-shard-br absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(50% 50%, 100% 50%, 100% 100%, 50% 100%)',
              }}
            />
          </>
        );

      // 2. EMBER: Rising ember particles from below + twin bronze feather blades sweeping upward into place
      case 'ember':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
                maskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 44% 0, 44% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 56% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-ember-core-rise absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(34% 0, 66% 0, 66% 100%, 34% 100%)',
              }}
            />
          </>
        );

      // 3. FLAME: Fast solar vortex spin + 3 copper-gold flame blades snapping inward with warm heat-wave ripple
      case 'flame':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-flame-blade-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 45% 0, 50% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-flame-blade-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(55% 0, 100% 0, 100% 100%, 50% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-flame-blade-top absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(26% 0, 74% 0, 56% 74%, 44% 74%)',
              }}
            />
          </>
        );

      // 4. NOVA: Imploding crimson-rose starlight burst + 8-point supernova shockwave expansion
      case 'nova':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage2-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 46% 0, 46% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage2-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(54% 0, 100% 0, 100% 100%, 54% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage3-core absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(32% 0, 68% 0, 68% 100%, 32% 100%)',
              }}
            />
          </>
        );

      // 5. ECLIPSE: Counter-rotating dark-violet lunar rings locking into an eclipse totality corona flash
      case 'eclipse':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-eclipse-cw absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
                maskImage: 'radial-gradient(circle, transparent 39%, black 46%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-eclipse-umbra absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(circle, black 40%, transparent 47%)',
                maskImage: 'radial-gradient(circle, black 40%, transparent 47%)',
              }}
            />
          </>
        );

      // 6. CELESTIAL: Top-down sapphire star-beam descent + crystalline ice-diamond rays fanning outward
      case 'celestial':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-celestial-fan-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 46% 0, 46% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-celestial-fan-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(54% 0, 100% 0, 100% 100%, 54% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-stage3-core absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(34% 0, 66% 0, 66% 100%, 34% 100%)',
              }}
            />
          </>
        );

      // 7. TRANSCENDENT: Dual counter-rotating gold & emerald astrolabe rings + 4-point divine star-cross locking simultaneously with prism aurora shockwave
      case 'transcendent':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-transcendent-ring-cw absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
                maskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-cross-v absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(38% 0, 62% 0, 62% 100%, 38% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-transcendent-cross-h absolute inset-0 w-full h-full object-contain p-0"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 36%, 100% 36%, 100% 64%, 0 64%)',
              }}
            />
          </>
        );

      // 8. SENTINEL (Transparent RGBA): Twin angular platinum-gold side-blades slamming inward horizontally while vertical teal-amethyst guardian blade drops straight down
      case 'sentinel':
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 42%, black 48%)',
                maskImage: 'radial-gradient(circle, transparent 42%, black 48%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-blade-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(0 0, 42% 0, 42% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-blade-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(58% 0, 100% 0, 100% 100%, 58% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-sentinel-center-drop absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(34% 0, 66% 0, 66% 100%, 34% 100%)',
              }}
            />
          </>
        );

      // 9. MONARCH (Transparent RGBA): 5-Stage Imperial Coronation (Outer gold ring -> wide seraph wings sweeping open -> vertical crimson-obsidian pillar -> 24k Imperial Crown descending onto apex -> double crimson-gold shockwave)
      case 'monarch':
      default:
        return (
          <>
            <img
              {...sharedImgProps}
              onError={() => setFailedKey(key)}
              className="rx-asm-monarch-s1-ring absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                WebkitMaskImage: 'radial-gradient(circle, transparent 42%, black 48%)',
                maskImage: 'radial-gradient(circle, transparent 42%, black 48%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s2-wing-left absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(0 12%, 42% 12%, 42% 100%, 0 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s2-wing-right absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(58% 12%, 100% 12%, 100% 100%, 58% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s3-pillar absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(35% 24%, 65% 24%, 65% 100%, 35% 100%)',
              }}
            />
            <img
              {...sharedImgProps}
              className="rx-asm-monarch-s4-crown absolute inset-0 w-full h-full object-contain p-0"
              style={{
                filter: sovereignDropShadow,
                clipPath: 'polygon(20% 0, 80% 0, 74% 34%, 26% 34%)',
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
      className={`relative flex items-center justify-center bg-transparent overflow-visible select-none pointer-events-none ${sizeClass} ${className}`}
    >
      {/* Ambient radial energy backdrop intensifying at ignition */}
      <div
        aria-hidden="true"
        className="rx-asm-stage4-aura absolute -inset-8 rounded-full blur-2xl pointer-events-none"
        style={{
          background:
            key === 'monarch'
              ? 'radial-gradient(circle, rgba(251,191,36,0.26) 0%, rgba(244,63,94,0.16) 44%, transparent 74%)'
              : key === 'sentinel'
              ? 'radial-gradient(circle, rgba(45,212,191,0.26) 0%, rgba(139,92,246,0.16) 44%, transparent 74%)'
              : `radial-gradient(circle, ${palette.primary}44 0%, ${secondaryWaveColor}2c 48%, transparent 76%)`,
        }}
      />

      {/* Tier-specific Stage 1–3 Pre-Lock Energy Props */}
      {key === 'spark' && (
        <div
          aria-hidden="true"
          className="rx-asm-spark-pinpoint absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <div className="w-24 h-[2px] bg-gradient-to-r from-transparent via-white to-transparent" />
          <div className="absolute w-[2px] h-24 bg-gradient-to-b from-transparent via-white to-transparent" />
          <div className="absolute w-3 h-3 rounded-full bg-white shadow-[0_0_22px_#ffffff]" />
        </div>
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
        <svg
          viewBox="0 0 180 180"
          aria-hidden="true"
          className="rx-asm-flame-vortex absolute -inset-3.5 w-[calc(100%+1.75rem)] h-[calc(100%+1.75rem)] pointer-events-none"
        >
          <circle
            cx="90"
            cy="90"
            r="78"
            fill="none"
            stroke="#F97316"
            strokeWidth="2"
            strokeDasharray="24 12 8 12"
            strokeOpacity="0.8"
          />
          <circle
            cx="90"
            cy="90"
            r="64"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="1.2"
            strokeDasharray="16 14"
            strokeOpacity="0.65"
          />
        </svg>
      )}

      {key === 'nova' && (
        <>
          <div
            aria-hidden="true"
            className="rx-asm-nova-implode absolute -inset-3 rounded-full border-2 pointer-events-none"
            style={{
              borderColor: '#FB7185',
              boxShadow: '0 0 28px rgba(251, 113, 133, 0.55)',
            }}
          />
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            {NOVA_8_SPIKE_ANGLES.map((deg) => (
              <span
                key={deg}
                className="rx-asm-nova-spike absolute left-1/2 top-1/2 w-[140%] h-[2px] pointer-events-none"
                style={
                  {
                    '--rx-deg': `${deg}deg`,
                    background:
                      'linear-gradient(90deg, transparent, #FB7185, #FFFFFF, #FDBA74, transparent)',
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        </>
      )}

      {key === 'eclipse' && (
        <>
          <svg
            viewBox="0 0 180 180"
            aria-hidden="true"
            className="rx-asm-eclipse-ccw absolute -inset-3.5 w-[calc(100%+1.75rem)] h-[calc(100%+1.75rem)] pointer-events-none"
          >
            <circle
              cx="90"
              cy="90"
              r="78"
              fill="none"
              stroke="#8B5CF6"
              strokeWidth="1.4"
              strokeDasharray="12 10"
              strokeOpacity="0.72"
            />
            <circle
              cx="90"
              cy="90"
              r="66"
              fill="none"
              stroke="#C084FC"
              strokeWidth="1"
              strokeDasharray="28 18"
              strokeOpacity="0.6"
            />
          </svg>
          <div
            aria-hidden="true"
            className="rx-asm-eclipse-corona absolute -inset-1 rounded-full border-2 pointer-events-none"
            style={{
              borderColor: '#DDD6FE',
              boxShadow: '0 0 34px rgba(192, 132, 252, 0.9), inset 0 0 20px rgba(139, 92, 246, 0.6)',
            }}
          />
        </>
      )}

      {key === 'celestial' && (
        <div
          aria-hidden="true"
          className="rx-asm-celestial-beam absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(186,230,253,0.92) 48%, rgba(56,189,248,0.55) 85%, transparent 100%)',
            filter: 'blur(3px)',
          }}
        />
      )}

      {key === 'transcendent' && (
        <svg
          viewBox="0 0 180 180"
          aria-hidden="true"
          className="rx-asm-transcendent-ring-ccw absolute -inset-3.5 w-[calc(100%+1.75rem)] h-[calc(100%+1.75rem)] pointer-events-none"
        >
          <circle
            cx="90"
            cy="90"
            r="82"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="1.2"
            strokeDasharray="10 8"
            strokeOpacity="0.75"
          />
          <circle
            cx="90"
            cy="90"
            r="72"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.4"
            strokeDasharray="22 12"
            strokeOpacity="0.75"
          />
          <path
            d="M90 3V13M90 167V177M3 90H13M167 90H177"
            stroke="#FEF9C3"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
        </svg>
      )}

      {(key === 'monarch' || key === 'sentinel' || key === 'spark') && (
        <svg
          viewBox="0 0 180 180"
          aria-hidden="true"
          className="rx-asm-stage1-astrolabe absolute -inset-3.5 w-[calc(100%+1.75rem)] h-[calc(100%+1.75rem)] pointer-events-none"
        >
          <circle
            cx="90"
            cy="90"
            r="80"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1"
            strokeDasharray="2 8"
            strokeOpacity="0.65"
          />
          <circle
            cx="90"
            cy="90"
            r="70"
            fill="none"
            stroke={secondaryWaveColor}
            strokeWidth="1.2"
            strokeDasharray="18 14"
            strokeOpacity="0.52"
          />
          <path
            d="M90 3V13M90 167V177M3 90H13M167 90H177"
            stroke={palette.highlight}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
        </svg>
      )}

      {/* Stage 4/5: Ignition Radial Flash + Tier Shockwaves */}
      <div
        aria-hidden="true"
        className="rx-asm-stage4-flash absolute -inset-6 rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, rgba(255,255,255,0.92) 0%, ${palette.highlight}c0 22%, ${palette.primary}60 48%, transparent 74%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="rx-asm-stage4-shockwave absolute inset-0 rounded-full border-2 pointer-events-none"
        style={{
          borderColor: palette.primary,
          boxShadow: `0 0 24px ${palette.primary}99, inset 0 0 14px ${secondaryWaveColor}66`,
        }}
      />
      <div
        aria-hidden="true"
        className="rx-asm-stage4-shockwave-secondary absolute inset-2 rounded-full border pointer-events-none"
        style={{
          borderColor: secondaryWaveColor,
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

      {/* Unframed Emblem Slices Stage (true RGBA alpha for Sovereign roles, mix-blend-lighten for Astral ranks) */}
      {!imgFailed ? (
        <div
          className="rx-asm-stage4-jolt relative z-10 w-full h-full flex items-center justify-center bg-transparent overflow-visible"
          style={isTransparentSovereign ? undefined : {mixBlendMode: 'lighten'}}
        >
          {renderTierSlices()}

          {/* Unified Final Lock-In Crest eliminating any slice seam cleanly */}
          <img
            {...sharedImgProps}
            className="rx-asm-stage4-locked absolute inset-0 w-full h-full object-contain p-0"
            style={
              isTransparentSovereign
                ? {filter: sovereignDropShadow}
                : {mixBlendMode: 'lighten'}
            }
          />

          {/* Diagonal Metallic Light-Sweep Shimmer masked cleanly to transparent RGBA contour */}
          {isTransparentSovereign && (
            <div
              aria-hidden="true"
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{
                mixBlendMode: 'overlay',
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
                  background: `linear-gradient(105deg, transparent 0%, ${palette.sweepTint} 44%, rgba(255,255,255,0.9) 52%, ${palette.sweepTint} 60%, transparent 100%)`,
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <RankCrest
          rank={key}
          animated
          className="relative z-10 w-full h-full"
          outerRingClassName="rx-asm-stage1-ring-slice"
          wingsClassName="rx-asm-stage2-wing-left"
          coreSigilClassName="rx-asm-stage3-core"
        />
      )}
    </div>
  );
};
