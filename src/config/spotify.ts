export const DEFAULT_SPOTIFY_CLIENT_ID =
  (typeof import.meta !== 'undefined'
    ? (import.meta as {env?: Record<string, string | undefined>}).env?.VITE_SPOTIFY_CLIENT_ID
    : ''
  )?.trim() || '';

export const SPOTIFY_REDIRECT_URI = 'https://localhost/auth/spotify/callback';
