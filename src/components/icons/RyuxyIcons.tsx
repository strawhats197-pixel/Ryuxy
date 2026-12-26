import React from 'react';

export interface RxIconProps {
  className?: string;
  filled?: boolean;
  strokeWidth?: number;
  style?: React.CSSProperties;
}

/* ── Dock Navigation Icons (24×24 optical grid, Apple SF / Phosphor Filled-Duotone style) ── */

export const RxHomeIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M12.97 2.59a1.5 1.5 0 0 0-1.94 0l-7.5 6.363A1.5 1.5 0 0 0 3 10.097V19a2.5 2.5 0 0 0 2.5 2.5H9a1 1 0 0 0 1-1v-4.25a2 2 0 0 1 4 0V20.5a1 1 0 0 0 1 1h3.5A2.5 2.5 0 0 0 21 19v-8.903a1.5 1.5 0 0 0-.53-1.144l-7.5-6.363Z" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M4 10.2 11.1 4.1a1.4 1.4 0 0 1 1.8 0L20 10.2V19a2 2 0 0 1-2 2h-3.6v-4.5a2.4 2.4 0 0 0-4.8 0V21H6a2 2 0 0 1-2-2v-8.8Z" />
    </svg>
  );

export const RxListsIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path
        opacity="0.45"
        d="M8.5 3A2.5 2.5 0 0 0 6 5.5v.25h8.75A3.25 3.25 0 0 1 18 9v8.8l1.38.92a.9.9 0 0 0 1.4-.75V5.5A2.5 2.5 0 0 0 18.28 3H8.5Z"
      />
      <path d="M6.25 7.25A2.25 2.25 0 0 0 4 9.5v11.1a.9.9 0 0 0 1.4.75l4.98-3.32a1.1 1.1 0 0 1 1.24 0l4.98 3.32a.9.9 0 0 0 1.4-.75V9.5a2.25 2.25 0 0 0-2.25-2.25h-9.5Z" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M8.2 4.2h8.6a2 2 0 0 1 2 2v10.2" opacity="0.55" />
      <path d="M6.2 7.5h8.4a2 2 0 0 1 2 2v10.8l-6.2-4-6.2 4V9.5a2 2 0 0 1 2-2Z" />
    </svg>
  );

export const RxFriendsIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <circle cx="9.25" cy="8.25" r="3.75" />
      <path d="M2.5 18.75c0-2.9 2.95-5.25 6.75-5.25s6.75 2.35 6.75 5.25c0 .97-.78 1.75-1.75 1.75h-10A1.75 1.75 0 0 1 2.5 18.75Z" />
      <circle cx="16.8" cy="9.25" r="2.75" opacity="0.58" />
      <path
        opacity="0.58"
        d="M16.9 14c2.65.16 4.6 1.83 4.6 4.1 0 .77-.63 1.4-1.4 1.4h-2.55a6.65 6.65 0 0 0-.65-5.5Z"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <circle cx="9.25" cy="8.25" r="3.25" />
      <path d="M3.25 19.25c0-2.6 2.68-4.7 6-4.7s6 2.1 6 4.7" />
      <circle cx="16.8" cy="9.3" r="2.3" opacity="0.65" />
      <path d="M16.8 14.35c2.25.2 3.95 1.65 3.95 3.65" opacity="0.65" />
    </svg>
  );

export const RxExploreIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.25C6.615 2.25 2.25 6.615 2.25 12S6.615 21.75 12 21.75 21.75 17.385 21.75 12 17.385 2.25 12 2.25Zm4.17 5.58a.85.85 0 0 1 .21.84l-1.92 5.4a1.5 1.5 0 0 1-.91.91l-5.4 1.92a.85.85 0 0 1-1.05-1.05l1.92-5.4a1.5 1.5 0 0 1 .91-.91l5.4-1.92a.85.85 0 0 1 .84.21ZM12 13.15a1.15 1.15 0 1 0 0-2.3 1.15 1.15 0 0 0 0 2.3Z"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <circle cx="12" cy="12" r="9" />
      <path
        d="m15.7 8.3-1.85 5.1-5.55 2.3 2.3-5.55 5.1-1.85Z"
        fill="currentColor"
        fillOpacity="0.2"
      />
    </svg>
  );

export const RxAnimeIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.5 4.25A3.25 3.25 0 0 0 2.25 7.5v9a3.25 3.25 0 0 0 3.25 3.25h13a3.25 3.25 0 0 0 3.25-3.25v-9a3.25 3.25 0 0 0-3.25-3.25h-13Zm5.12 4.46c-.62-.38-1.42.06-1.42.79v5c0 .73.8 1.17 1.42.79l4.2-2.5a.92.92 0 0 0 0-1.58l-4.2-2.5Z"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <rect x="3" y="5" width="18" height="14" rx="3.2" />
      <path
        d="m10.2 9.4 4.4 2.6-4.4 2.6V9.4Z"
        fill="currentColor"
        fillOpacity="0.22"
      />
    </svg>
  );

export const RxMangaIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M11.25 6.45C9.55 5.15 7.1 4.6 4.25 4.72A1.75 1.75 0 0 0 2.5 6.47v11.06c0 .93.74 1.7 1.67 1.74 2.64.11 5.03.52 7.08 1.73V6.45Z" />
      <path
        opacity="0.72"
        d="M12.75 6.45c1.7-1.3 4.15-1.85 7-1.73a1.75 1.75 0 0 1 1.75 1.75v11.06a1.75 1.75 0 0 1-1.67 1.74c-2.64.11-5.03.52-7.08 1.73V6.45Z"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M12 6.8C10.2 5.45 7.6 4.9 4.5 5a1.5 1.5 0 0 0-1.5 1.5v10.6c0 .8.62 1.46 1.42 1.5 2.9.12 5.46.6 7.58 1.9 2.12-1.3 4.68-1.78 7.58-1.9.8-.04 1.42-.7 1.42-1.5V6.5A1.5 1.5 0 0 0 19.5 5c-3.1-.1-5.7.45-7.5 1.8Z" />
      <path d="M12 6.8v13.7" opacity="0.65" />
    </svg>
  );

export const RxCinemaIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M4.6 8.5 6.4 4h2.5L7.1 8.5H4.6Zm4.95 0L11.35 4h2.6l-1.8 4.5h-2.6Zm5.05 0L16.4 4h2.6a2 2 0 0 1 2 2v2.5h-6.4Z" opacity="0.62" />
      <path d="M3 9.75h18v7.75a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9.75Z" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <rect x="3" y="4.75" width="18" height="14.5" rx="3" />
      <path d="M3 9.5h18" />
      <path d="m7.5 4.75 2 4.75M13.5 4.75l2 4.75" opacity="0.65" />
    </svg>
  );

/* ── Grown Profile Menu Icons (Quiet-Luxury Geometry — Pill 3) ── */

export const RxUserBadgeIcon: React.FC<RxIconProps> = ({
  className = 'w-[16px] h-[16px]',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} style={style}>
    <circle cx="12" cy="8.4" r="3.4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth={strokeWidth} />
    <path
      d="M5.4 19.2c0-3 2.95-5.1 6.6-5.1s6.6 2.1 6.6 5.1"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

export const RxThemesIcon: React.FC<RxIconProps> = ({
  className = 'w-[16px] h-[16px]',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} style={style}>
    <path
      d="M12 3.3c-3.1 4.1-6.2 7.35-6.2 10.65a6.2 6.2 0 1 0 12.4 0C18.2 10.65 15.1 7.4 12 3.3Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <path
      d="M9.6 15.1c.25 1.35 1.35 2.4 2.75 2.55"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      opacity="0.72"
    />
  </svg>
);

export const RxExtensionsIcon: React.FC<RxIconProps> = ({
  className = 'w-[16px] h-[16px]',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} style={style}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2.1" stroke="currentColor" strokeWidth={strokeWidth} />
    <rect
      x="13.5"
      y="3.5"
      width="7"
      height="7"
      rx="2.1"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth={strokeWidth}
    />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2.1" stroke="currentColor" strokeWidth={strokeWidth} />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2.1" stroke="currentColor" strokeWidth={strokeWidth} />
  </svg>
);

export const RxAiKeyIcon: React.FC<RxIconProps> = ({
  className = 'w-[16px] h-[16px]',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} style={style}>
    <circle
      cx="8.5"
      cy="14.5"
      r="4"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth={strokeWidth}
    />
    <path
      d="m11.6 11.4 6.6-6.6M16.2 6.8l2.1 2.1M13.9 9.1l1.7 1.7"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.5 13.6v2.8M18.1 15h2.8"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      opacity="0.72"
    />
  </svg>
);

export const RxBackupIcon: React.FC<RxIconProps> = ({
  className = 'w-[16px] h-[16px]',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} style={style}>
    <path
      d="M7.2 18.2h10.2a3.85 3.85 0 0 0 .6-7.65A5.5 5.5 0 0 0 7.45 8.9 4.35 4.35 0 0 0 7.2 18.2Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <path
      d="M12 15.2v-5m0 0-2.1 2.1M12 10.2l2.1 2.1"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/* ── Unified Action Icons ── */

export const RxSearchIcon: React.FC<RxIconProps> = ({
  className = 'w-[18px] h-[18px]',
  strokeWidth = 2,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <circle cx="11" cy="11" r="6.8" />
    <path d="m16.2 16.2 4.1 4.1" />
  </svg>
);

export const RxFiltersIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 1.9,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d="M4 6.5h16M4 12h16M4 17.5h16" opacity="0.45" />
    <circle cx="8.5" cy="6.5" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="12" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="10.5" cy="17.5" r="2.2" fill="currentColor" stroke="none" />
  </svg>
);

export const RxGridIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 1.85,
  style,
}) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
    <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2.2" />
    <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2.2" opacity="0.65" />
    <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2.2" opacity="0.65" />
    <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2.2" />
  </svg>
);

export const RxDownloadIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 1.9,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d="M12 4.5v10.2m0 0-3.8-3.8M12 14.7l3.8-3.8" />
    <path d="M4.8 17.5v1a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2v-1" />
  </svg>
);

export const RxBellIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  filled = false,
  strokeWidth = 1.9,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M12 2.75a1 1 0 0 1 1 1v.48a6.25 6.25 0 0 1 5.25 6.17v3.35l1.36 2.27a1 1 0 0 1-.86 1.51H5.25a1 1 0 0 1-.86-1.51l1.36-2.27V10.4A6.25 6.25 0 0 1 11 4.23v-.48a1 1 0 0 1 1-1Zm-2.2 16.5h4.4a2.25 2.25 0 0 1-4.4 0Z" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M6.5 10.5a5.5 5.5 0 1 1 11 0v3.3l1.4 2.4a.6.6 0 0 1-.52.9H5.62a.6.6 0 0 1-.52-.9l1.4-2.4v-3.3Z" />
      <path d="M10 19.2a2.2 2.2 0 0 0 4 0" />
    </svg>
  );

export const RxPlusIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 2.2,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d="M12 5.2v13.6M5.2 12h13.6" />
  </svg>
);

export const RxCheckIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 2.4,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d="m5.5 12.6 4.2 4.2 8.8-9.2" />
  </svg>
);

export const RxCloseIcon: React.FC<RxIconProps> = ({
  className = 'w-4 h-4',
  strokeWidth = 2.15,
  style,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    aria-hidden="true"
    className={className}
    style={style}
  >
    <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
  </svg>
);
