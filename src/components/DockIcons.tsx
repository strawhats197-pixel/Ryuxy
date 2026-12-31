import React from 'react';

export interface DockIconProps {
  active?: boolean;
  className?: string;
}

export const DockHomeIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M11.1 2.9a1.45 1.45 0 0 1 1.8 0l7.7 6.2c.56.45.9 1.14.9 1.86V19a2.5 2.5 0 0 1-2.5 2.5h-4.5v-5.2a2.5 2.5 0 0 0-5 0v5.2H5A2.5 2.5 0 0 1 2.5 19v-8.04c0-.72.34-1.41.9-1.86l7.7-6.2Z"
        />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 10.6 12 3.4l9 7.2V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8.4Z" />
      <path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5" />
    </svg>
  );
};

export const DockExploreIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 2.25a9.75 9.75 0 1 0 0 19.5 9.75 9.75 0 0 0 0-19.5Zm3.82 5.93-2.18 5.46-5.46 2.18 2.18-5.46 5.46-2.18Z"
        />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.25" />
      <polygon points="15.7 8.3 13.7 13.7 8.3 15.7 10.3 10.3 15.7 8.3" />
    </svg>
  );
};

export const DockReadIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M2.5 5.6A2.6 2.6 0 0 1 5.1 3h5.15c.72 0 1.25.53 1.25 1.25V20.5c-.78-.65-1.95-1-3.2-1H4.5a2 2 0 0 1-2-2V5.6Zm19 0A2.6 2.6 0 0 0 18.9 3h-5.15c-.72 0-1.25.53-1.25 1.25V20.5c.78-.65 1.95-1 3.2-1h3.8a2 2 0 0 0 2-2V5.6Z" />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.5 5.5A2.5 2.5 0 0 1 5 3h5.5A1.5 1.5 0 0 1 12 4.5V20a3.5 3.5 0 0 0-3-1.5H4.5a2 2 0 0 1-2-2v-11Z" />
      <path d="M21.5 5.5A2.5 2.5 0 0 0 19 3h-5.5A1.5 1.5 0 0 0 12 4.5V20a3.5 3.5 0 0 1 3-1.5h4.5a2 2 0 0 0 2-2v-11Z" />
    </svg>
  );
};

export const DockProfileIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="7.1" r="3.6" />
        <path d="M5.2 19.2c0-2.95 3.04-5.1 6.8-5.1s6.8 2.15 6.8 5.1c0 1-.82 1.8-1.85 1.8H7.05c-1.03 0-1.85-.8-1.85-1.8Z" />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="7.2" r="3.3" />
      <path d="M5.7 19.1c0-2.65 2.82-4.6 6.3-4.6s6.3 1.95 6.3 4.6c0 .85-.7 1.5-1.55 1.5h-9.5c-.85 0-1.55-.65-1.55-1.5Z" />
    </svg>
  );
};

export const DockMoreIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="3" width="7.8" height="7.8" rx="2.6" fill="currentColor" />
        <rect x="13.2" y="13.2" width="7.8" height="7.8" rx="2.6" fill="currentColor" />
        <circle cx="17.1" cy="6.9" r="3.9" fill="currentColor" opacity="0.45" />
        <circle cx="6.9" cy="17.1" r="3.9" fill="currentColor" opacity="0.45" />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.2" y="3.2" width="7.4" height="7.4" rx="2.4" />
      <rect x="13.4" y="13.4" width="7.4" height="7.4" rx="2.4" />
      <circle cx="17.1" cy="6.9" r="3.7" />
      <circle cx="6.9" cy="17.1" r="3.7" />
    </svg>
  );
};

export const DockLibraryIcon: React.FC<DockIconProps> = ({
  active = false,
  className = 'w-[20px] h-[20px] shrink-0',
}) => {
  if (active) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v15.1a.9.9 0 0 1-1.42.73L12 16.75l-6.58 4.58A.9.9 0 0 1 4 20.6V5.5Z" />
      </svg>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 5.2A2.2 2.2 0 0 1 7.2 3h9.6A2.2 2.2 0 0 1 19 5.2v15.5l-7-4.8-7 4.8V5.2Z" />
    </svg>
  );
};

