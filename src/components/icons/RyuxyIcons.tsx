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
  strokeWidth = 1.75,
  style,
}) =>
  filled ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path fillRule="evenodd" clipRule="evenodd" d="M10.788 3.21c.448-.377 1.076-.58 1.212-.58s.764.203 1.212.58l7.5 6.322c.5.421.788 1.04.788 1.693V19a2.5 2.5 0 0 1-2.5 2.5h-14A2.5 2.5 0 0 1 2.5 19v-7.775c0-.653.288-1.272.788-1.693l7.5-6.322ZM10 19v-4a2 2 0 1 1 4 0v4h-4Z" />
    </svg>
  ) : (
    <svg
      width="20"
      height="20"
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
      <path d="M3 10.75L12 3.25l9 7.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8.25Z" />
      <path d="M9.5 21v-5.25a2.5 2.5 0 0 1 5 0V21" />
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
  strokeWidth = 1.75,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 3.15a8.85 8.85 0 1 0 0 17.7 8.85 8.85 0 0 0 0-17.7Zm3.82 5.03a.7.7 0 0 1 .17.72l-1.82 4.82a1.2 1.2 0 0 1-.69.69l-4.82 1.82a.7.7 0 0 1-.87-.87l1.82-4.82a1.2 1.2 0 0 1 .69-.69l4.82-1.82a.7.7 0 0 1 .7.15ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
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
      <circle cx="12" cy="12" r="8.65" />
      <path d="m15.6 8.4-1.88 4.98-5.32 2.22 2.22-5.32L15.6 8.4Z" />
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
  strokeWidth = 1.75,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M2.65 7A1.95 1.95 0 0 1 4.6 5.1c2.32-.08 4.4.57 6.38 1.95v12.4c-1.88-1.12-4-1.64-6.38-1.52A1.95 1.95 0 0 1 2.65 16Z" />
      <path d="M21.35 7A1.95 1.95 0 0 0 19.4 5.1c-2.32-.08-4.4.57-6.38 1.95v12.4c1.88-1.12 4-1.64 6.38-1.52A1.95 1.95 0 0 0 21.35 16Z" />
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
      <path d="M12 6.95C10.12 5.65 7.6 5.1 4.65 5.2A1.85 1.85 0 0 0 2.85 7.05V16a1.85 1.85 0 0 0 1.75 1.85c2.9.12 5.38.6 7.4 1.8 2.02-1.2 4.5-1.68 7.4-1.8a1.85 1.85 0 0 0 1.75-1.85V7.05a1.85 1.85 0 0 0-1.8-1.85c-2.95-.1-5.47.45-7.35 1.75Z" />
      <path d="M12 6.95v12.7" />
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

export const RxProfileIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.75,
  style,
}) =>
  filled ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <path d="M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
      <path d="M12 13.5c-4.2 0-7.5 2.3-7.5 5.25 0 .97.78 1.75 1.75 1.75h11.5c.97 0 1.75-.78 1.75-1.75 0-2.95-3.3-5.25-7.5-5.25Z" />
    </svg>
  ) : (
    <svg
      width="20"
      height="20"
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
      <circle cx="12" cy="7.5" r="3.75" />
      <path d="M4.75 19.25c.75-3.3 3.7-5.5 7.25-5.5s6.5 2.2 7.25 5.5" />
    </svg>
  );

export const RxLayoutGridIcon: React.FC<RxIconProps> = ({
  className = 'w-5 h-5',
  filled = false,
  strokeWidth = 1.75,
  style,
}) =>
  filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} style={style}>
      <rect x="4" y="4" width="6.75" height="6.75" rx="2.15" />
      <rect x="13.25" y="4" width="6.75" height="6.75" rx="2.15" />
      <rect x="4" y="13.25" width="6.75" height="6.75" rx="2.15" />
      <rect x="13.25" y="13.25" width="6.75" height="6.75" rx="2.15" />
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
      <rect x="4.1" y="4.1" width="6.5" height="6.5" rx="2.05" />
      <rect x="13.4" y="4.1" width="6.5" height="6.5" rx="2.05" />
      <rect x="4.1" y="13.4" width="6.5" height="6.5" rx="2.05" />
      <rect x="13.4" y="13.4" width="6.5" height="6.5" rx="2.05" />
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
