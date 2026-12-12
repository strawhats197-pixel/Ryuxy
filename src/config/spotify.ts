const RAW_ENV =
  typeof import.meta !== 'undefined'
    ? (import.meta as {env?: Record<string, string | undefined>}).env
    : undefined;

export const DEFAULT_SPOTIFY_CLIENT_ID = RAW_ENV?.VITE_SPOTIFY_CLIENT_ID?.trim() || '';

export const SPOTIFY_REDIRECT_URI = 'https://localhost/auth/spotify/callback';

export const SPOTIFY_PREVIEW_CALLBACK_URLS: readonly string[] = (
  RAW_ENV?.VITE_SPOTIFY_PREVIEW_CALLBACK_URLS || ''
)
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

