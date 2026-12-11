import React, {useId} from 'react';
import {
  RyuAuraPalette,
  RyuEvolutionStage,
  RyuPose,
} from '../services/ryuLogic';

export interface RyuSpiritAvatarProps {
  pose?: RyuPose;
  stage?: RyuEvolutionStage;
  palette: RyuAuraPalette;
  size?: number;
  facingLeft?: boolean;
  className?: string;
}

export const RyuSpiritAvatar: React.FC<RyuSpiritAvatarProps> = ({
  pose = 'idle_happy',
  stage = 1,
  palette,
  size = 64,
  facingLeft = false,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const bodyScale = stage === 3 ? 1.06 : stage === 2 ? 1.0 : 0.94;
  const wingScale = stage === 3 ? 1.15 : stage === 2 ? 1.02 : 0.84;

  const isStage3 = stage === 3;
  const isStage2Plus = stage >= 2;

  const isSleep = pose === 'cozy_sleep';
  const isYawn = pose === 'yawn_stretch';
  const isMusic = pose === 'music_headphones';
  const isPopcorn = pose === 'anime_popcorn';
  const isManga = pose === 'manga_book';
  const isMagnifier = pose === 'search_magnifier';
  const isHeartEyes = pose === 'love_heart_eyes';
  const isSad = pose === 'sad_teary';
  const isDizzy = pose === 'dizzy_spin';
  const isOverdrive = pose === 'overdrive_aura';
  const isSneaky = pose === 'sneaky_stalk';
  const isWink = pose === 'wink_finger_guns';
  const isPanic = pose === 'panic_flail';
  const isShocked = pose === 'shocked_exclaim';
  const isCurious = pose === 'curious_tilt';
  const isFlame = pose === 'flame_breath';
  const isCelebrate = pose === 'celebrate_stars' || pose === 'level_up_flex';
  const isFlex = pose === 'level_up_flex';
  const isLedgePeek = pose === 'ledge_peek';

  const rootMotionClass =
    pose === 'dizzy_spin'
      ? 'rx-ryu-dizzy'
      : pose === 'panic_flail'
      ? 'rx-ryu-panic'
      : pose === 'barrel_roll'
      ? 'rx-ryu-pet'
      : pose === 'hyped_bouncing' || pose === 'celebrate_stars' || pose === 'level_up_flex'
      ? 'rx-ryu-hyped'
      : pose === 'sneaky_stalk'
      ? 'rx-ryu-stalk'
      : pose === 'chasing_tail'
      ? 'rx-ryu-chase-tail'
      : pose === 'music_headphones'
      ? 'rx-ryu-music-bob'
      : pose === 'cozy_sleep'
      ? 'rx-ryu-sleepy'
      : pose === 'curious_tilt'
      ? 'rx-ryu-curious'
      : 'rx-ryu-float';

  const headTiltDeg = isCurious ? -11 : isSneaky ? 6 : isYawn ? -6 : isWink ? -4 : 0;

  const goldGradId = `${uid}-gold`;
  const scaleGradId = `${uid}-scales`;
  const bellyGradId = `${uid}-belly`;
  const wingMembraneId = `${uid}-wing`;
  const flameGradId = `${uid}-flame`;
  const crystalGradId = `${uid}-crystal`;
  const eyeGradId = `${uid}-eye`;

  return (
    <svg
      viewBox="0 0 128 128"
      width={size}
      height={size}
      fill="none"
      overflow="visible"
      shapeRendering="geometricPrecision"
      aria-hidden="true"
      className={`select-none pointer-events-none ${rootMotionClass} ${className}`}
      style={{
        filter: `drop-shadow(0 6px 12px rgba(4, 6, 14, 0.72)) drop-shadow(0 0 10px ${palette.glow})`,
      }}
    >
      <defs>
        <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="35%" stopColor="#FBBF24" />
          <stop offset="80%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>

        <linearGradient id={scaleGradId} x1="24" y1="18" x2="96" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2F376D" />
          <stop offset="55%" stopColor="#1E2248" />
          <stop offset="100%" stopColor="#12142D" />
        </linearGradient>

        <linearGradient id={bellyGradId} x1="64" y1="68" x2="64" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF8EE" />
          <stop offset="58%" stopColor="#EAE0D5" />
          <stop offset="100%" stopColor="#C8BAD6" />
        </linearGradient>

        <linearGradient id={wingMembraneId} x1="16" y1="54" x2="54" y2="92" gradientUnits="userSpaceOnUse">
          {isStage3 ? (
            <>
              <stop offset="0%" stopColor="#251A52" />
              <stop offset="45%" stopColor="#9D174D" />
              <stop offset="78%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#FDE047" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#151C4C" />
              <stop offset="48%" stopColor="#1D4ED8" />
              <stop offset="85%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#FBBF24" />
            </>
          )}
        </linearGradient>

        <linearGradient id={flameGradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={isStage3 ? '#E11D48' : '#EA580C'} />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="85%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#FFFBEB" />
        </linearGradient>

        <linearGradient id={crystalGradId} x1="56" y1="68" x2="72" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>

        <radialGradient id={eyeGradId} cx="50%" cy="42%" r="58%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="45%" stopColor="#1D4ED8" />
          <stop offset="85%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#050814" />
        </radialGradient>
      </defs>

      {/* Overdrive / Fast Flight Aura Rings */}
      {(isOverdrive || pose === 'fast_flight') && (
        <g opacity="0.92">
          <ellipse
            cx="64"
            cy="72"
            rx="46"
            ry="32"
            stroke={palette.primary}
            strokeWidth="2.2"
            strokeDasharray="16 8"
          />
          <ellipse
            cx="64"
            cy="72"
            rx="52"
            ry="38"
            stroke={palette.secondary}
            strokeWidth="1.3"
            strokeDasharray="8 12"
            opacity="0.7"
          />
        </g>
      )}

      {/* Stage 3 Sovereign Halo Ring */}
      {isStage3 && (
        <g className="rx-ryu-halo" opacity="0.95">
          <ellipse
            cx="64"
            cy="20"
            rx="28"
            ry="7.5"
            stroke={`url(#${goldGradId})`}
            strokeWidth="2.2"
          />
          <polygon points="64,8.5 66.8,12.2 70.5,14 66.8,15.8 64,19.5 61.2,15.8 57.5,14 61.2,12.2" fill="#FEF08A" />
          <circle cx="37" cy="20" r="2.2" fill="#FDE68A" />
          <circle cx="91" cy="20" r="2.2" fill="#FDE68A" />
        </g>
      )}

      <g
        transform={`translate(64 72) scale(${facingLeft ? -bodyScale : bodyScale} ${bodyScale}) translate(-64 -72)`}
      >
        {/* Articulated Flame Tail */}
        <g className="rx-ryu-tail">
          <path
            d="M 74 96 C 92 98, 104 88, 108 74 C 102 82, 92 86, 76 86 Z"
            fill={`url(#${scaleGradId})`}
            stroke="#0F1126"
            strokeWidth="1.2"
          />
          {isStage2Plus && (
            <path
              d="M 88 91 L 96 86 L 94 94 Z"
              fill={isStage3 ? '#FB7185' : '#F59E0B'}
              opacity="0.88"
            />
          )}
          {/* Tail Flame Plume */}
          <path
            d="M 104 78 C 110 64, 122 60, 120 48 C 114 55, 108 54, 111 43 C 101 52, 96 64, 101 77 Z"
            fill={`url(#${flameGradId})`}
          />
          <path
            d="M 105 74 C 109 65, 115 62, 114 55 C 108 60, 104 66, 105 74 Z"
            fill="#FFFBEB"
            opacity="0.85"
          />
        </g>

        {/* Left & Right Articulated Cosmic Nebula Wings */}
        <g
          className="rx-ryu-wing-l"
          transform={`translate(48 68) scale(${wingScale}) translate(-48 -68)`}
        >
          <path
            d="M 48 66 C 34 48, 18 46, 8 56 C 14 66, 14 78, 10 86 C 19 82, 24 85, 29 90 C 33 82, 41 79, 48 76 Z"
            fill={`url(#${wingMembraneId})`}
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Wing Bone Rib + Shoulder Gold Claw */}
          <path
            d="M 48 66 C 33 50, 18 48, 8 56"
            stroke={`url(#${goldGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <polygon points="10,55 4,51 9,59" fill="#FEF08A" />
          <line x1="34" y1="59" x2="20" y2="82" stroke="#FDE68A" strokeOpacity="0.65" strokeWidth="1" />
          <line x1="40" y1="64" x2="31" y2="85" stroke="#FDE68A" strokeOpacity="0.55" strokeWidth="1" />
          {/* Starlight Speckles on Wing */}
          <circle cx="23" cy="64" r="1.2" fill="#FFFDF7" />
          <circle cx="17" cy="72" r="0.95" fill="#A5F3FC" />
          <circle cx="31" cy="74" r="1.05" fill="#FDE68A" />
        </g>

        <g
          className="rx-ryu-wing-r"
          transform={`translate(80 68) scale(${wingScale}) translate(-80 -68)`}
        >
          <path
            d="M 80 66 C 94 48, 110 46, 120 56 C 114 66, 114 78, 118 86 C 109 82, 104 85, 99 90 C 95 82, 87 79, 80 76 Z"
            fill={`url(#${wingMembraneId})`}
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M 80 66 C 95 50, 110 48, 120 56"
            stroke={`url(#${goldGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <polygon points="118,55 124,51 119,59" fill="#FEF08A" />
          <line x1="94" y1="59" x2="108" y2="82" stroke="#FDE68A" strokeOpacity="0.65" strokeWidth="1" />
          <line x1="88" y1="64" x2="97" y2="85" stroke="#FDE68A" strokeOpacity="0.55" strokeWidth="1" />
          <circle cx="105" cy="64" r="1.2" fill="#FFFDF7" />
          <circle cx="111" cy="72" r="0.95" fill="#A5F3FC" />
          <circle cx="97" cy="74" r="1.05" fill="#FDE68A" />
        </g>

        {/* Torso + Segmented Cream Belly */}
        {!isLedgePeek && (
          <g>
            <ellipse
              cx="64"
              cy="86"
              rx="19"
              ry="20"
              fill={`url(#${scaleGradId})`}
              stroke="#0D0F22"
              strokeWidth="1.5"
            />
            <path
              d="M 53 72 C 53 92, 55 103, 64 105 C 73 103, 75 92, 75 72 Z"
              fill={`url(#${bellyGradId})`}
            />
            <path d="M 55 82 Q 64 85 73 82" stroke="#B7A6C4" strokeWidth="1" />
            <path d="M 55 90 Q 64 93 73 90" stroke="#B7A6C4" strokeWidth="1" />
            <path d="M 57 98 Q 64 100 71 98" stroke="#B7A6C4" strokeWidth="1" />

            {/* Golden Chest Armor & Luminous Ice-Cyan Diamond Crystal */}
            <path
              d="M 48 67 L 56 76 L 64 70 L 72 76 L 80 67 L 73 64 L 64 68 L 55 64 Z"
              fill={`url(#${goldGradId})`}
              stroke="#78350F"
              strokeWidth="0.9"
            />
            <polygon
              points="64,67 71,76 64,85 57,76"
              fill={`url(#${crystalGradId})`}
              stroke="#FEF08A"
              strokeWidth="1.5"
            />
            <polygon points="64,69 67.5,75.5 64,80 60.5,75.5" fill="#E0F2FE" opacity="0.82" />

            {/* Lower Feet with Gold Claws */}
            <g>
              <ellipse cx="52" cy="105" rx="8.5" ry="6" fill={`url(#${scaleGradId})`} stroke="#0D0F22" strokeWidth="1.2" />
              <polygon points="46,109 49,105 50,111" fill="#FBBF24" />
              <polygon points="51,111 53,106 54.5,112" fill="#FDE68A" />
              <polygon points="56,110 57,106 59,110" fill="#FBBF24" />

              <ellipse cx="76" cy="105" rx="8.5" ry="6" fill={`url(#${scaleGradId})`} stroke="#0D0F22" strokeWidth="1.2" />
              <polygon points="72,110 71,106 69,110" fill="#FBBF24" />
              <polygon points="77,111 75,106 73.5,112" fill="#FDE68A" />
              <polygon points="82,109 79,105 78,111" fill="#FBBF24" />
            </g>

            {/* Forearms / Paws matching Poses */}
            {isFlex ? (
              <>
                <path d="M 47 76 C 37 74, 34 65, 42 63" stroke="#1E2248" strokeWidth="8.5" strokeLinecap="round" />
                <circle cx="42" cy="63" r="4.5" fill="#FBBF24" />
                <path d="M 81 76 C 91 74, 94 65, 86 63" stroke="#1E2248" strokeWidth="8.5" strokeLinecap="round" />
                <circle cx="86" cy="63" r="4.5" fill="#FBBF24" />
              </>
            ) : isCelebrate || isPanic ? (
              <>
                <path d="M 48 75 L 36 58" stroke="#1E2248" strokeWidth="7.5" strokeLinecap="round" />
                <circle cx="35" cy="57" r="4" fill="#FBBF24" />
                <path d="M 80 75 L 92 58" stroke="#1E2248" strokeWidth="7.5" strokeLinecap="round" />
                <circle cx="93" cy="57" r="4" fill="#FBBF24" />
              </>
            ) : isWink ? (
              <>
                <path d="M 48 77 L 36 74" stroke="#1E2248" strokeWidth="7" strokeLinecap="round" />
                <polygon points="36,74 30,72 34,77" fill="#FDE047" />
                <path d="M 80 77 L 93 72" stroke="#1E2248" strokeWidth="7" strokeLinecap="round" />
                <polygon points="93,72 99,70 95,75" fill="#FDE047" />
              </>
            ) : (
              <>
                <path d="M 48 75 C 43 82, 46 88, 52 87" stroke="#1E2248" strokeWidth="7" strokeLinecap="round" />
                <path d="M 80 75 C 85 82, 82 88, 76 87" stroke="#1E2248" strokeWidth="7" strokeLinecap="round" />
              </>
            )}
          </g>
        )}

        {/* Articulated Head Group */}
        <g transform={`rotate(${headTiltDeg} 64 50)`}>
          {/* Sculpted Gold Curved Horns */}
          <path
            d="M 44 26 C 35 16, 37 5, 48 2 C 44 10, 47 17, 52 24 Z"
            fill={`url(#${goldGradId})`}
            stroke="#78350F"
            strokeWidth="0.9"
          />
          <path
            d="M 84 26 C 93 16, 91 5, 80 2 C 84 10, 81 17, 76 24 Z"
            fill={`url(#${goldGradId})`}
            stroke="#78350F"
            strokeWidth="0.9"
          />
          {/* Horn Ridge Grooves */}
          <path d="M 42 15 Q 45 14 48 16" stroke="#92400E" strokeWidth="1" />
          <path d="M 43 10 Q 46 9 47 11" stroke="#92400E" strokeWidth="1" />
          <path d="M 86 15 Q 83 14 80 16" stroke="#92400E" strokeWidth="1" />
          <path d="M 85 10 Q 82 9 81 11" stroke="#92400E" strokeWidth="1" />

          {/* Cheek Gold Fins */}
          <polygon points="36,41 25,35 33,47" fill={`url(#${goldGradId})`} />
          <polygon points="35,48 26,48 34,53" fill={`url(#${goldGradId})`} />
          <polygon points="92,41 103,35 95,47" fill={`url(#${goldGradId})`} />
          <polygon points="93,48 102,48 94,53" fill={`url(#${goldGradId})`} />

          {/* Head Crown Spikes & Rounded Dragon Face */}
          <path
            d="M 50 22 L 56 11 L 62 18 L 66 9 L 71 19 L 78 13 L 79 24 C 91 27, 94 41, 88 53 C 83 62, 74 66, 64 66 C 54 66, 45 62, 40 53 C 34 41, 37 27, 50 22 Z"
            fill={`url(#${scaleGradId})`}
            stroke="#0D0F22"
            strokeWidth="1.4"
          />

          {/* Cream Snout Cheek Base */}
          <path
            d="M 41 47 C 44 59, 53 65, 64 65 C 75 65, 84 59, 87 47 C 81 51, 73 53, 64 53 C 55 53, 47 51, 41 47 Z"
            fill={`url(#${bellyGradId})`}
          />

          {/* Forehead 4-Point Astral Star Crest */}
          <polygon
            points="64,17 67.5,24.5 75,28 67.5,31.5 64,39 60.5,31.5 53,28 60.5,24.5"
            fill={`url(#${goldGradId})`}
            stroke="#78350F"
            strokeWidth="0.9"
          />
          <polygon
            points="64,21.5 66,26 70.5,28 66,30 64,34.5 62,30 57.5,28 62,26"
            fill="#FFFBEB"
          />

          {/* Soft Cheek Blush */}
          <ellipse cx="44" cy="52" rx="4.2" ry="2.2" fill="#FB7185" opacity={isHeartEyes || isSad ? 0.52 : 0.3} />
          <ellipse cx="84" cy="52" rx="4.2" ry="2.2" fill="#FB7185" opacity={isHeartEyes || isSad ? 0.52 : 0.3} />

          {/* Expressive Sapphire / Dynamic Eyes */}
          {isSleep || isMusic || isYawn ? (
            <g>
              <path
                d={isMusic ? 'M 43 44 Q 49 38 55 44' : 'M 43 44 Q 49 48 55 44'}
                stroke="#0F172A"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d={isMusic ? 'M 73 44 Q 79 38 85 44' : 'M 73 44 Q 79 48 85 44'}
                stroke="#0F172A"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
          ) : isDizzy ? (
            <g>
              <circle cx="49" cy="43" r="6.8" fill="#E0F2FE" stroke="#0F172A" strokeWidth="1.5" />
              <path d="M 49 43 m -3 0 a 3 3 0 1 0 6 0 a 2 2 0 1 0 -4 0" stroke="#1D4ED8" strokeWidth="1.6" />
              <circle cx="79" cy="43" r="6.8" fill="#E0F2FE" stroke="#0F172A" strokeWidth="1.5" />
              <path d="M 79 43 m -3 0 a 3 3 0 1 0 6 0 a 2 2 0 1 0 -4 0" stroke="#1D4ED8" strokeWidth="1.6" />
            </g>
          ) : isHeartEyes ? (
            <g>
              {[49, 79].map((cx) => (
                <g key={cx}>
                  <ellipse cx={cx} cy="43" rx="7.6" ry="8" fill="#0F172A" />
                  <path
                    d={`M ${cx} 47.5 C ${cx - 6} 43, ${cx - 6} 37.5, ${cx - 2.5} 37.5 C ${cx - 0.5} 37.5, ${cx} 39.5, ${cx} 39.5 C ${cx} 39.5, ${cx + 0.5} 37.5, ${cx + 2.5} 37.5 C ${cx + 6} 37.5, ${cx + 6} 43, ${cx} 47.5 Z`}
                    fill="#FBBF24"
                  />
                  <circle cx={cx - 2.2} cy="39.8" r="1.4" fill="#FFFBEB" />
                </g>
              ))}
            </g>
          ) : (
            <g>
              {/* Left Eye */}
              {isWink ? (
                <path d="M 43 44 L 53 41 L 44 47" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <g>
                  <ellipse cx="49" cy="43" rx="7.8" ry={isSneaky ? 5.2 : 8.2} fill="#090D1F" />
                  <ellipse cx="49" cy="43.4" rx="6.6" ry={isSneaky ? 4.3 : 7} fill={isOverdrive ? '#FBBF24' : `url(#${eyeGradId})`} />
                  {!isShocked ? (
                    <>
                      <polygon points="49,39 50.6,42.2 53.8,43.8 50.6,45.4 49,48.6 47.4,45.4 44.2,43.8 47.4,42.2" fill="#E0F2FE" />
                      <circle cx="46" cy="39.4" r="2.2" fill="#FFFFFF" />
                      <circle cx="52.4" cy="46.4" r="1.1" fill="#A5F3FC" />
                    </>
                  ) : (
                    <circle cx="49" cy="43.5" r="2.4" fill="#FFFFFF" />
                  )}
                  {isSad && (
                    <path d="M 43 50 C 41 55, 45 57, 46 53 Z" fill="#67E8F9" />
                  )}
                </g>
              )}

              {/* Right Eye */}
              <g>
                <ellipse cx="79" cy="43" rx="7.8" ry={isSneaky ? 5.2 : 8.2} fill="#090D1F" />
                <ellipse cx="79" cy="43.4" rx="6.6" ry={isSneaky ? 4.3 : 7} fill={isOverdrive ? '#FBBF24' : `url(#${eyeGradId})`} />
                {!isShocked ? (
                  <>
                    <polygon points="79,39 80.6,42.2 83.8,43.8 80.6,45.4 79,48.6 77.4,45.4 74.2,43.8 77.4,42.2" fill="#E0F2FE" />
                    <circle cx="76" cy="39.4" r="2.2" fill="#FFFFFF" />
                    <circle cx="82.4" cy="46.4" r="1.1" fill="#A5F3FC" />
                  </>
                ) : (
                  <circle cx="79" cy="43.5" r="2.4" fill="#FFFFFF" />
                )}
                {isSad && (
                  <path d="M 85 50 C 87 55, 83 57, 82 53 Z" fill="#67E8F9" />
                )}
              </g>
            </g>
          )}

          {/* Mouth & Cute Fangs */}
          {isShocked || isYawn ? (
            <ellipse cx="64" cy="56.5" rx="4.2" ry={isYawn ? 5 : 4.2} fill="#9F1239" stroke="#1F2937" strokeWidth="1" />
          ) : isSad ? (
            <path d="M 59 58 Q 64 54 69 58" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
          ) : isSleep ? (
            <path d="M 60 56 Q 64 58 68 56" stroke="#1F2937" strokeWidth="1.6" strokeLinecap="round" />
          ) : (
            <g>
              <path
                d="M 57 54.5 Q 64 63 71 54.5 Z"
                fill="#9F1239"
                stroke="#1F2937"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <ellipse cx="64" cy="59" rx="3.2" ry="1.8" fill="#FB7185" />
              <polygon points="59,54.8 60.4,57.2 61.6,54.8" fill="#FFFFFF" />
              <polygon points="66.4,54.8 67.6,57.2 69,54.8" fill="#FFFFFF" />
            </g>
          )}

          {/* Studio Headphones Prop */}
          {isMusic && (
            <g>
              <path
                d="M 35 45 C 33 17, 95 17, 93 45"
                stroke="#111827"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M 35 45 C 33 17, 95 17, 93 45"
                stroke="#FBBF24"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <rect x="29" y="36" width="9" height="16" rx="4.5" fill="#1F2937" stroke="#FBBF24" strokeWidth="1.6" />
              <rect x="90" y="36" width="9" height="16" rx="4.5" fill="#1F2937" stroke="#FBBF24" strokeWidth="1.6" />
              <text x="16" y="24" fill="#FDE047" fontSize="13" fontWeight="bold">♪</text>
              <text x="101" y="28" fill="#67E8F9" fontSize="13" fontWeight="bold">♫</text>
            </g>
          )}
        </g>

        {/* Activity Props held by Ryu */}
        {isPopcorn && (
          <g transform="translate(0 4)">
            <polygon points="50,76 78,76 74,104 54,104" fill="#E11D48" stroke="#1F2937" strokeWidth="1.3" />
            <polygon points="56,76 61,76 60,104 57,104" fill="#FFFDF7" />
            <polygon points="67,76 72,76 71,104 68,104" fill="#FFFDF7" />
            <circle cx="55" cy="74" r="4.5" fill="#FEF08A" />
            <circle cx="64" cy="72" r="5" fill="#FDE047" />
            <circle cx="72" cy="74" r="4.5" fill="#FEF08A" />
            <circle cx="60" cy="76" r="4" fill="#FFFBEB" />
            <circle cx="68" cy="76" r="4" fill="#FDE047" />
          </g>
        )}

        {isManga && (
          <g transform="translate(0 2)">
            <path
              d="M 40 74 L 64 81 L 64 103 L 40 96 Z"
              fill="#1E1B4B"
              stroke="#FBBF24"
              strokeWidth="1.6"
            />
            <path
              d="M 88 74 L 64 81 L 64 103 L 88 96 Z"
              fill="#1E1B4B"
              stroke="#FBBF24"
              strokeWidth="1.6"
            />
            <path d="M 43 76 L 62 82 L 62 99 L 43 93 Z" fill="#E0F2FE" />
            <path d="M 85 76 L 66 82 L 66 99 L 85 93 Z" fill="#E0F2FE" />
            <polygon points="75,86 77,89 80,90 77,91 75,94 73,91 70,90 73,89" fill="#38BDF8" />
          </g>
        )}

        {isMagnifier && (
          <g>
            <circle cx="50" cy="44" r="14" fill="#A5F3FC" fillOpacity="0.22" stroke={`url(#${goldGradId})`} strokeWidth="3.2" />
            <line x1="40" y1="54" x2="31" y2="66" stroke="#B45309" strokeWidth="4.2" strokeLinecap="round" />
            <text x="20" y="34" fill="#FBBF24" fontSize="18" fontWeight="bold">?</text>
          </g>
        )}

        {isFlame && (
          <g>
            <path
              d="M 70 57 C 86 52, 98 44, 114 48 C 103 55, 106 62, 118 63 C 102 68, 86 67, 70 59 Z"
              fill={`url(#${flameGradId})`}
            />
            <path
              d="M 73 57 C 84 55, 93 52, 102 55 C 94 60, 84 61, 73 58 Z"
              fill="#FFFBEB"
            />
          </g>
        )}
      </g>

      {/* Ambient Pose Emotes (Floating Stars / Hearts / Exclamation / zZz) */}
      {isHeartEyes && (
        <g>
          <path d="M 22 30 C 17 25, 17 19, 21 19 C 23 19, 24 21, 24 21 C 24 21, 25 19, 27 19 C 31 19, 31 25, 22 30 Z" fill="#FB7185" />
          <path d="M 104 26 C 99 21, 99 15, 103 15 C 105 15, 106 17, 106 17 C 106 17, 107 15, 109 15 C 113 15, 113 21, 104 26 Z" fill="#F43F5E" />
        </g>
      )}

      {(isShocked || isPanic) && (
        <g>
          <text x="16" y="29" fill="#FBBF24" fontSize="20" fontWeight="900">!!</text>
        </g>
      )}

      {isCurious && (
        <g>
          <text x="18" y="31" fill="#FDE047" fontSize="20" fontWeight="900">?</text>
        </g>
      )}

      {isCelebrate && (
        <g>
          <polygon points="22,22 24,27 29,29 24,31 22,36 20,31 15,29 20,27" fill="#FEF08A" />
          <polygon points="104,24 106,28 110,30 106,32 104,36 102,32 98,30 102,28" fill="#67E8F9" />
        </g>
      )}

      {isSleep && (
        <g>
          <text x="92" y="28" fill="#A5F3FC" fontSize="12" fontWeight="800">z</text>
          <text x="101" y="19" fill="#FDE68A" fontSize="15" fontWeight="800">Z</text>
        </g>
      )}
    </svg>
  );
};
