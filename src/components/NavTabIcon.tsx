import React, {useId} from 'react';
import {LuxuryFrameKey} from './AstralRankBadge';

export type NavTabKey = 'anime' | 'manga' | 'explore' | 'lists' | 'friends';

interface NavTabIconProps {
  tab: NavTabKey;
  active?: boolean;
  coatKey?: LuxuryFrameKey | null;
  className?: string;
}

const COAT_GRADIENT_STOPS: Record<LuxuryFrameKey, [string, string, string]> = {
  monarch: ['#FEF08A', '#F5C451', '#FB7185'],
  sentinel: ['#E0F2FE', '#38BDF8', '#818CF8'],
  transcendent: ['#F8FAFC', '#38BDF8', '#F472B6'],
  celestial: ['#E0F2FE', '#38BDF8', '#6366F1'],
  eclipse: ['#F3E8FF', '#A855F7', '#6366F1'],
  nova: ['#FFE4E6', '#F43F5E', '#EC4899'],
  flame: ['#FEF3C7', '#FB923C', '#EA580C'],
  ember: ['#FEF3C7', '#F59E0B', '#D97706'],
  spark: ['#F8FAFC', '#CBD5E1', '#F4B4C6'],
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
      // Bold cinematic widescreen frame + carved play gem
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <rect
                x="2.2"
                y="4"
                width="19.6"
                height="13.8"
                rx="3.4"
                fill={activeFill}
              />
              <path
                d="M10.1 8.2L15.7 10.9L10.1 13.6V8.2Z"
                fill="#090D16"
                stroke="#090D16"
                strokeWidth="0.8"
                strokeLinejoin="round"
              />
              <path
                d="M7.2 20.2H16.8"
                stroke={activeFill}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <rect
                x="2.5"
                y="4.4"
                width="19"
                height="13.4"
                rx="3.2"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M10.2 8.6L15.4 11.1L10.2 13.6V8.6Z"
                fill="currentColor"
                fillOpacity="0.85"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <path
                d="M7.5 20.2H16.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
      );

    case 'manga':
      // Bold tankobon open manga spread with speed-line accents
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M2.6 5.6C2.6 4.6 3.4 3.8 4.4 3.8H9.5C10.9 3.8 11.7 4.7 11.7 6V19.6C10.8 18.7 9.6 18.2 8.2 18.2H4.4C3.4 18.2 2.6 17.4 2.6 16.4V5.6Z"
                fill={activeFill}
              />
              <path
                d="M21.4 5.6C21.4 4.6 20.6 3.8 19.6 3.8H14.5C13.1 3.8 12.3 4.7 12.3 6V19.6C13.2 18.7 14.4 18.2 15.8 18.2H19.6C20.6 18.2 21.4 17.4 21.4 16.4V5.6Z"
                fill={activeFill}
                fillOpacity="0.84"
              />
              <path
                d="M5.4 8.3H9.1M5.4 11.5H8.3"
                stroke="#090D16"
                strokeWidth="1.65"
                strokeLinecap="round"
              />
              <path
                d="M14.9 8.4L18.4 7.5M14.9 11.5L18.4 10.6M14.9 14.5L17.4 13.9"
                stroke="#090D16"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <path
                d="M3 5.7C3 4.8 3.7 4.1 4.6 4.1H9.5C10.8 4.1 12 5.1 12 6.4V19.2C11.1 18.4 9.9 18 8.6 18H4.6C3.7 18 3 17.3 3 16.4V5.7Z"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M21 5.7C21 4.8 20.3 4.1 19.4 4.1H14.5C13.2 4.1 12 5.1 12 6.4V19.2C12.9 18.4 14.1 18 15.4 18H19.4C20.3 18 21 17.3 21 16.4V5.7Z"
                fill="currentColor"
                fillOpacity="0.1"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M5.7 8.4H9.1M5.7 11.4H8.3"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeOpacity="0.8"
              />
              <path
                d="M14.8 8.5L18.1 7.7M14.8 11.5L18.1 10.7"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeOpacity="0.8"
              />
            </>
          )}
        </svg>
      );

    case 'explore':
      // Bold 4-point astral compass emblem inside orbital bezel
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <circle
                cx="12"
                cy="12"
                r="9.3"
                fill={activeFill}
                fillOpacity="0.24"
                stroke={activeFill}
                strokeWidth="2.1"
              />
              <path
                d="M12 4.6L14.2 9.8L19.4 12L14.2 14.2L12 19.4L9.8 14.2L4.6 12L9.8 9.8L12 4.6Z"
                fill={activeFill}
              />
              <circle cx="12" cy="12" r="1.75" fill="#090D16" />
            </>
          ) : (
            <>
              <circle
                cx="12"
                cy="12"
                r="9"
                fill="currentColor"
                fillOpacity="0.12"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M12 5.3L13.9 10.1L18.7 12L13.9 13.9L12 18.7L10.1 13.9L5.3 12L10.1 10.1L12 5.3Z"
                fill="currentColor"
                fillOpacity="0.58"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="1.35" fill="currentColor" />
            </>
          )}
        </svg>
      );

    case 'lists':
      // Bold collector vault ribbon bookmark with carved diamond jewel
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M5.8 4.4C5.8 3.3 6.7 2.5 7.8 2.5H16.2C17.3 2.5 18.2 3.3 18.2 4.4V20.9L12 17L5.8 20.9V4.4Z"
                fill={activeFill}
              />
              <path
                d="M12 6.5L14.8 9.9L12 13.3L9.2 9.9L12 6.5Z"
                fill="#090D16"
              />
            </>
          ) : (
            <>
              <path
                d="M6.2 4.6C6.2 3.6 7 2.9 7.9 2.9H16.1C17 2.9 17.8 3.6 17.8 4.6V20.5L12 16.9L6.2 20.5V4.6Z"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M12 6.9L14.4 9.9L12 12.9L9.6 9.9L12 6.9Z"
                fill="currentColor"
                fillOpacity="0.72"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>
      );

    case 'friends':
      // Bold crowned guild fellowship crest
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          {renderGradientDefs()}
          {active ? (
            <>
              <path
                d="M5.8 6.4L7.5 3.6L9.8 5.4L12.1 3.6L13.8 6.4H5.8Z"
                fill={activeFill}
              />
              <circle cx="9.8" cy="10.4" r="3.2" fill={activeFill} />
              <path
                d="M3.2 20.2C3.2 16.9 6.1 14.8 9.8 14.8C13.5 14.8 16.4 16.9 16.4 20.2H3.2Z"
                fill={activeFill}
              />
              <circle cx="17.3" cy="10.8" r="2.35" fill={activeFill} fillOpacity="0.78" />
              <path
                d="M17.2 15.1C19.6 15.5 21.2 17.3 21.2 20.1H17.5C17.4 18.2 16.7 16.5 15.6 15.3C16.1 15.1 16.7 15 17.2 15.1Z"
                fill={activeFill}
                fillOpacity="0.78"
              />
            </>
          ) : (
            <>
              <path
                d="M6.2 6.3L7.7 4L9.8 5.5L11.9 4L13.4 6.3H6.2Z"
                fill="currentColor"
                fillOpacity="0.7"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinejoin="round"
              />
              <circle
                cx="9.8"
                cy="10.3"
                r="3"
                fill="currentColor"
                fillOpacity={inactiveFillOpacity}
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M3.6 19.7C3.6 16.8 6.3 14.9 9.8 14.9C13.3 14.9 16 16.8 16 19.7"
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
                strokeWidth="1.65"
              />
              <path
                d="M17.3 15.2C19.4 15.7 20.8 17.3 20.8 19.5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
      );
  }
};
