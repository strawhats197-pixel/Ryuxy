import React, {useId} from 'react';
import {COLLECTOR_EMBLEMS} from '../services/collectorEmblems';
import {LuxuryFrameKey} from './SovereignRoleBadge';

export type NavTabKey = 'anime' | 'manga' | 'explore' | 'lists' | 'friends';

interface NavTabIconProps {
  tab: NavTabKey;
  active?: boolean;
  coatKey?: LuxuryFrameKey | null;
  className?: string;
}

const COAT_GRADIENT_STOPS: Record<LuxuryFrameKey, [string, string, string]> = {
  newbie: ['#FFFFFF', COLLECTOR_EMBLEMS.newbie.lightHex, COLLECTOR_EMBLEMS.newbie.midHex],
  wanderer: ['#FFFFFF', COLLECTOR_EMBLEMS.wanderer.lightHex, COLLECTOR_EMBLEMS.wanderer.midHex],
  seeker: ['#FFFFFF', COLLECTOR_EMBLEMS.seeker.lightHex, COLLECTOR_EMBLEMS.seeker.midHex],
  conqueror: ['#FFFFFF', COLLECTOR_EMBLEMS.conqueror.lightHex, COLLECTOR_EMBLEMS.conqueror.midHex],
  otaku: ['#FFFFFF', COLLECTOR_EMBLEMS.otaku.lightHex, COLLECTOR_EMBLEMS.otaku.midHex],
  knight: ['#FFFFFF', COLLECTOR_EMBLEMS.knight.lightHex, COLLECTOR_EMBLEMS.knight.midHex],
  elite: ['#FFFFFF', COLLECTOR_EMBLEMS.elite.lightHex, COLLECTOR_EMBLEMS.elite.midHex],
  mythic: ['#FFFFFF', COLLECTOR_EMBLEMS.mythic.lightHex, COLLECTOR_EMBLEMS.mythic.midHex],
  emperor: ['#FFFFFF', COLLECTOR_EMBLEMS.emperor.lightHex, COLLECTOR_EMBLEMS.emperor.midHex],
  transcended: ['#FFFFFF', COLLECTOR_EMBLEMS.transcended.lightHex, COLLECTOR_EMBLEMS.transcended.midHex],
  transcended_apex: ['#FFFFFF', COLLECTOR_EMBLEMS.transcended_apex.lightHex, COLLECTOR_EMBLEMS.transcended_apex.midHex],
  sentinel: ['#FFFFFF', COLLECTOR_EMBLEMS.sentinel.lightHex, COLLECTOR_EMBLEMS.sentinel.midHex],
  monarch: ['#FFFFFF', COLLECTOR_EMBLEMS.monarch.lightHex, COLLECTOR_EMBLEMS.monarch.midHex],
  default: ['#FFFFFF', '#FDE047', '#F43F5E'],
};

export const NavTabIcon: React.FC<NavTabIconProps> = ({
  tab,
  active = false,
  coatKey = null,
  className = 'w-5 h-5 shrink-0',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `rx-nav-grad-${tab}-${uid}`;
  const stops = coatKey ? COAT_GRADIENT_STOPS[coatKey] : null;
  const activeFill = active ? `url(#${gradId})` : 'currentColor';
  const inactiveFillOpacity = 0.2;

  const renderGradientDefs = () => (
    <defs>
      <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={stops ? stops[0] : '#FFFFFF'} />
        <stop offset="52%" stopColor={stops ? stops[1] : 'var(--rx-accent-bright, #FB7185)'} />
        <stop offset="100%" stopColor={stops ? stops[2] : 'var(--rx-accent, #E11D48)'} />
      </linearGradient>
    </defs>
  );

  switch (tab) {
    case 'anime':
      // Japanese Torii Gate + 4-Point Anime Star Sparkle (unified 17x17 optical bounds, 1.8px stroke)
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              {/* Swept Torii Kasagi curved roof lintel */}
              <path
                d="M2.8 4.0C7.0 5.9 17.0 5.9 21.2 4.0L19.9 7.1C16.2 8.4 7.8 8.4 4.1 7.1L2.8 4.0Z"
                fill={activeFill}
              />
              {/* Lower Nuki tie-beam extending past pillars */}
              <rect x="4.5" y="9.5" width="15.0" height="1.8" rx="0.7" fill={activeFill} />
              {/* Center Gakuzuka strut */}
              <rect x="10.9" y="7.4" width="2.2" height="2.4" rx="0.4" fill={activeFill} />
              {/* Left & Right Hashira pillars + bases */}
              <path d="M6.8 7.6H8.6L8.4 20.4H6.5L6.8 7.6Z" fill={activeFill} />
              <rect x="5.6" y="19.2" width="3.8" height="1.6" rx="0.55" fill={activeFill} />
              <path d="M15.4 7.6H17.2L17.5 20.4H15.6L15.4 7.6Z" fill={activeFill} />
              <rect x="14.6" y="19.2" width="3.8" height="1.6" rx="0.55" fill={activeFill} />
              {/* 4-Point Anime Star Sparkle inside the Torii portal */}
              <path
                d="M12 12.6L13.0 15.0L15.4 16.0L13.0 17.0L12 19.4L11.0 17.0L8.6 16.0L11.0 15.0L12 12.6Z"
                fill={activeFill}
              />
              <circle cx="12" cy="16.0" r="0.65" fill="#090c14" />
            </>
          ) : (
            <>
              {/* Swept Duotone Torii Gate */}
              <path
                d="M3.0 4.3C7.0 6.1 17.0 6.1 21.0 4.3L19.8 7.1C16.2 8.3 7.8 8.3 4.2 7.1L3.0 4.3Z"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M4.6 10.2H19.4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M12 8.0V10.2"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M7.5 7.8L7.1 20.0M16.5 7.8L16.9 20.0"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M5.6 20.2H8.6M15.4 20.2H18.4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* 4-Point Anime Star Sparkle */}
              <path
                d="M12 12.8L12.85 15.0L15.05 15.85L12.85 16.7L12 18.9L11.15 16.7L8.95 15.85L11.15 15.0L12 12.8Z"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>
      );

    case 'manga':
      // Open manga tankobon spread (unified 17x17 optical bounds, 1.8px stroke)
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M3.2 5.4C3.2 4.4 4.0 3.7 5.0 3.7H9.6C10.9 3.7 11.7 4.6 11.7 5.9V19.9C10.8 19.0 9.6 18.5 8.2 18.5H5.0C4.0 18.5 3.2 17.7 3.2 16.7V5.4Z"
                fill={activeFill}
              />
              <path
                d="M20.8 5.4C20.8 4.4 20.0 3.7 19.0 3.7H14.4C13.1 3.7 12.3 4.6 12.3 5.9V19.9C13.2 19.0 14.4 18.5 15.8 18.5H19.0C20.0 18.5 20.8 17.7 20.8 16.7V5.4Z"
                fill={activeFill}
                fillOpacity="0.86"
              />
              <path
                d="M5.7 8.4H9.1M5.7 11.6H8.3"
                stroke="#090c14"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M14.9 8.5L18.2 7.6M14.9 11.6L18.2 10.7M14.9 14.6L17.3 14.0"
                stroke="#090c14"
                strokeWidth="1.65"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <path
                d="M3.4 5.5C3.4 4.6 4.1 3.9 5.0 3.9H9.6C10.9 3.9 12 4.9 12 6.2V19.7C11.1 18.9 9.9 18.4 8.6 18.4H5.0C4.1 18.4 3.4 17.7 3.4 16.8V5.5Z"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M20.6 5.5C20.6 4.6 19.9 3.9 19.0 3.9H14.4C13.1 3.9 12 4.9 12 6.2V19.7C12.9 18.9 14.1 18.4 15.4 18.4H19.0C19.9 18.4 20.6 17.7 20.6 16.8V5.5Z"
                fill="currentColor"
                fillOpacity="0.1"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M5.8 8.4H9.0M5.8 11.5H8.2"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeOpacity="0.82"
              />
              <path
                d="M14.9 8.5L18.1 7.7M14.9 11.6L18.1 10.8"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeOpacity="0.82"
              />
            </>
          )}
        </svg>
      );

    case 'explore':
      // 4-point astral compass emblem (unified ~17x17 optical circle, 1.8px stroke)
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <circle
                cx="12"
                cy="12"
                r="8.6"
                fill={activeFill}
                fillOpacity="0.24"
                stroke={activeFill}
                strokeWidth="2.0"
              />
              <path
                d="M12 5.0L14.0 10.0L19.0 12L14.0 14.0L12 19.0L10.0 14.0L5.0 12L10.0 10.0L12 5.0Z"
                fill={activeFill}
              />
              <circle cx="12" cy="12" r="1.65" fill="#090c14" />
            </>
          ) : (
            <>
              <circle
                cx="12"
                cy="12"
                r="8.4"
                fill="currentColor"
                fillOpacity="0.12"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M12 5.6L13.75 10.25L18.4 12L13.75 13.75L12 18.4L10.25 13.75L5.6 12L10.25 10.25L12 5.6Z"
                fill="currentColor"
                fillOpacity="0.54"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="1.3" fill="currentColor" />
            </>
          )}
        </svg>
      );

    case 'lists':
      // Collector vault ribbon bookmark (balanced width/height, 1.8px stroke)
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M5.4 4.8C5.4 3.7 6.3 2.9 7.4 2.9H16.6C17.7 2.9 18.6 3.7 18.6 4.8V20.6L12 16.8L5.4 20.6V4.8Z"
                fill={activeFill}
              />
              <path
                d="M12 6.8L14.7 10.0L12 13.2L9.3 10.0L12 6.8Z"
                fill="#090c14"
              />
            </>
          ) : (
            <>
              <path
                d="M5.6 4.9C5.6 3.9 6.4 3.2 7.4 3.2H16.6C17.6 3.2 18.4 3.9 18.4 4.9V20.3L12 16.7L5.6 20.3V4.9Z"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M12 7.0L14.3 10.0L12 13.0L9.7 10.0L12 7.0Z"
                fill="currentColor"
                fillOpacity="0.68"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>
      );

    case 'friends':
      // Crowned guild twin-user crest (unified optical bounds, 1.8px stroke)
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M5.8 6.4L7.4 3.6L9.7 5.4L12.0 3.6L13.6 6.4H5.8Z"
                fill={activeFill}
              />
              <circle cx="9.7" cy="10.4" r="3.1" fill={activeFill} />
              <path
                d="M3.4 20.2C3.4 16.9 6.2 14.8 9.7 14.8C13.2 14.8 16.0 16.9 16.0 20.2H3.4Z"
                fill={activeFill}
              />
              <circle cx="17.1" cy="10.8" r="2.35" fill={activeFill} fillOpacity="0.82" />
              <path
                d="M17.0 15.1C19.4 15.5 20.9 17.3 20.9 20.1H17.3C17.2 18.2 16.5 16.5 15.5 15.3C16.0 15.1 16.5 15 17.0 15.1Z"
                fill={activeFill}
                fillOpacity="0.82"
              />
            </>
          ) : (
            <>
              <path
                d="M6.0 6.3L7.5 4.0L9.7 5.5L11.9 4.0L13.4 6.3H6.0Z"
                fill="currentColor"
                fillOpacity="0.65"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <circle
                cx="9.7"
                cy="10.3"
                r="2.9"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M3.6 19.8C3.6 16.9 6.2 15.0 9.7 15.0C13.2 15.0 15.8 16.9 15.8 19.8"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle
                cx="16.9"
                cy="10.8"
                r="2.2"
                fill="currentColor"
                fillOpacity="0.14"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M17.3 15.3C19.3 15.8 20.6 17.4 20.6 19.6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
      );
  }
};
