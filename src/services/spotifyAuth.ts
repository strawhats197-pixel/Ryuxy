export interface SpotifyTokenSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  clientId: string;
  displayName?: string;
  product?: string;
}

export interface SpotifyTrackMatch {
  id: string;
  uri: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  durationSec: number;
  previewUrl?: string;
  spotifyUrl: string;
}

export interface SpotifyDeviceInfo {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  is_restricted?: boolean;
}

export interface SpotifyBackgroundPlayResult {
  status: 'playing_background' | 'no_active_device' | 'not_connected' | 'not_found' | 'error';
  track?: SpotifyTrackMatch;
  queueTracks?: SpotifyTrackMatch[];
  deviceName?: string;
  reason?: string;
}

export interface SpotifyLivePlaybackState {
  isPlaying: boolean;
  progressSec: number;
  durationSec: number;
  trackId?: string;
  title?: string;
  artist?: string;
  artworkUrl?: string;
  deviceName?: string;
  spotifyUrl?: string;
}

import {Capacitor} from '@capacitor/core';
import {App as CapApp} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {
  DEFAULT_SPOTIFY_CLIENT_ID,
  SPOTIFY_PREVIEW_CALLBACK_URLS,
  SPOTIFY_REDIRECT_URI,
} from '../config/spotify';

export const SPOTIFY_NATIVE_REDIRECT_URI = 'ryuxy://auth/spotify/callback';

export const SPOTIFY_KNOWN_CALLBACK_URLS: readonly string[] = [
  SPOTIFY_REDIRECT_URI,
  SPOTIFY_NATIVE_REDIRECT_URI,
  ...SPOTIFY_PREVIEW_CALLBACK_URLS,
];

const SPOTIFY_CLIENT_ID_KEY = 'ryuxy_spotify_client_id_v1';
const SPOTIFY_SESSION_KEY = 'ryuxy_spotify_session_v1';
const SPOTIFY_PKCE_STATE_KEY = 'ryuxy_spotify_pkce_state_v1';
const SPOTIFY_SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-read-private',
].join(' ');

let syncedFirestoreSpotifyClientId = '';
let refreshPromise: Promise<string | null> | null = null;

function emitSpotifyAuthChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ryuxy:spotify-auth-changed'));
  }
}

export function setSyncedSpotifyClientId(clientId: string): void {
  const clean = (clientId || '').trim();
  if (syncedFirestoreSpotifyClientId === clean) return;
  syncedFirestoreSpotifyClientId = clean;
  try {
    if (clean) {
      localStorage.setItem(SPOTIFY_CLIENT_ID_KEY, clean);
    } else {
      localStorage.removeItem(SPOTIFY_CLIENT_ID_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitSpotifyAuthChange();
}

export function getSpotifyRedirectUri(): string {
  if (Capacitor.isNativePlatform()) {
    return SPOTIFY_NATIVE_REDIRECT_URI;
  }
  if (typeof window === 'undefined' || !window.location?.origin) {
    return SPOTIFY_REDIRECT_URI;
  }
  const origin = window.location.origin;
  if (/^capacitor:\/\//i.test(origin)) {
    return SPOTIFY_REDIRECT_URI;
  }
  if (/^https?:\/\//i.test(origin)) {
    return `${origin}/auth/spotify/callback`;
  }
  return SPOTIFY_REDIRECT_URI;
}

export function getSpotifyClientId(): string {
  if (syncedFirestoreSpotifyClientId) {
    return syncedFirestoreSpotifyClientId;
  }
  try {
    const stored = localStorage.getItem(SPOTIFY_CLIENT_ID_KEY)?.trim();
    if (stored) return stored;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SPOTIFY_CLIENT_ID;
}

export function setSpotifyClientId(clientId: string): void {
  const clean = clientId.trim();
  syncedFirestoreSpotifyClientId = clean;
  try {
    if (clean) {
      localStorage.setItem(SPOTIFY_CLIENT_ID_KEY, clean);
    } else {
      localStorage.removeItem(SPOTIFY_CLIENT_ID_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitSpotifyAuthChange();
}

export function getSpotifySession(): SpotifyTokenSession | null {
  try {
    const raw = localStorage.getItem(SPOTIFY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpotifyTokenSession>;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId : getSpotifyClientId(),
      displayName: parsed.displayName,
      product: parsed.product,
    };
  } catch {
    return null;
  }
}

function saveSpotifySession(session: SpotifyTokenSession | null): void {
  try {
    if (session) {
      localStorage.setItem(SPOTIFY_SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SPOTIFY_SESSION_KEY);
    }
  } catch {
    // ignore
  }
  emitSpotifyAuthChange();
}

function clearPendingSpotifyPkceState(): void {
  try {
    sessionStorage.removeItem(SPOTIFY_PKCE_STATE_KEY);
    localStorage.removeItem(SPOTIFY_PKCE_STATE_KEY);
  } catch {
    // ignore
  }
}

export function disconnectSpotify(): void {
  saveSpotifySession(null);
  clearPendingSpotifyPkceState();
}

export function isSpotifyConnected(): boolean {
  const session = getSpotifySession();
  return Boolean(session && (session.accessToken || session.refreshToken));
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomVerifier(length = 64): string {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

async function exchangeCodeForSpotifyToken(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  redirectUri: string;
}): Promise<SpotifyTokenSession> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: body.toString(),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || `Spotify token exchange failed (${resp.status}).`
    );
  }

  let displayName: string | undefined;
  let product: string | undefined;
  try {
    const meResp = await fetch('https://api.spotify.com/v1/me', {
      headers: {Authorization: `Bearer ${data.access_token}`},
    });
    if (meResp.ok) {
      const me = (await meResp.json()) as {display_name?: string; id?: string; product?: string};
      displayName = me.display_name || me.id;
      product = me.product;
    }
  } catch {
    // ignore /me metadata failure
  }

  const session: SpotifyTokenSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600)) * 1000,
    clientId: params.clientId,
    displayName,
    product,
  };
  saveSpotifySession(session);
  return session;
}

export async function connectSpotify(explicitClientId?: string): Promise<SpotifyTokenSession> {
  const clientId = (explicitClientId ?? getSpotifyClientId()).trim();
  if (!clientId) {
    throw new Error('Spotify integration is not configured by the app owner yet.');
  }
  setSpotifyClientId(clientId);

  const redirectUri = getSpotifyRedirectUri();
  const codeVerifier = generateRandomVerifier(64);
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const state = generateRandomVerifier(24);

  const pendingPayload = JSON.stringify({
    codeVerifier,
    state,
    redirectUri,
    clientId,
  });
  try {
    sessionStorage.setItem(SPOTIFY_PKCE_STATE_KEY, pendingPayload);
    localStorage.setItem(SPOTIFY_PKCE_STATE_KEY, pendingPayload);
  } catch {
    // ignore
  }

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('scope', SPOTIFY_SCOPES);

  if (Capacitor.isNativePlatform()) {
    return new Promise<SpotifyTokenSession>((resolve, reject) => {
      let settled = false;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      let finishedGraceId: ReturnType<typeof setTimeout> | null = null;
      let appUrlHandle: {remove: () => Promise<void>} | null = null;
      let browserFinishedHandle: {remove: () => Promise<void>} | null = null;

      const cleanup = () => {
        if (timeoutId !== null) clearTimeout(timeoutId);
        if (finishedGraceId !== null) clearTimeout(finishedGraceId);
        if (appUrlHandle) {
          void appUrlHandle.remove().catch(() => undefined);
          appUrlHandle = null;
        }
        if (browserFinishedHandle) {
          void browserFinishedHandle.remove().catch(() => undefined);
          browserFinishedHandle = null;
        }
      };

      const finishWithError = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        clearPendingSpotifyPkceState();
        reject(err);
      };

      void CapApp.addListener('appUrlOpen', ({url}) => {
        if (!url || settled) return;
        let parsed: URL;
        try {
          parsed = new URL(url);
        } catch {
          return;
        }
        if (
          parsed.protocol !== 'ryuxy:' ||
          parsed.hostname !== 'auth' ||
          !parsed.pathname.startsWith('/spotify/callback')
        ) {
          return;
        }

        settled = true;
        cleanup();
        void Browser.close().catch(() => undefined);

        const error = parsed.searchParams.get('error');
        const code = parsed.searchParams.get('code');
        const returnedState = parsed.searchParams.get('state');

        if (error) {
          clearPendingSpotifyPkceState();
          reject(new Error(`Spotify authorization canceled: ${error}`));
          return;
        }
        if (!code || returnedState !== state) {
          clearPendingSpotifyPkceState();
          reject(new Error('Invalid Spotify OAuth callback state. Please try again.'));
          return;
        }

        void exchangeCodeForSpotifyToken({
          code,
          codeVerifier,
          clientId,
          redirectUri,
        })
          .then(resolve)
          .catch(reject)
          .finally(() => {
            clearPendingSpotifyPkceState();
          });
      })
        .then((handle) => {
          if (settled) {
            void handle.remove().catch(() => undefined);
          } else {
            appUrlHandle = handle;
          }
        })
        .catch(() => undefined);

      void Browser.addListener('browserFinished', () => {
        if (settled) return;
        if (finishedGraceId !== null) clearTimeout(finishedGraceId);
        finishedGraceId = setTimeout(() => {
          finishWithError(
            new Error('Spotify login window was closed before completing authorization.')
          );
        }, 900);
      })
        .then((handle) => {
          if (settled) {
            void handle.remove().catch(() => undefined);
          } else {
            browserFinishedHandle = handle;
          }
        })
        .catch(() => undefined);

      timeoutId = setTimeout(() => {
        void Browser.close().catch(() => undefined);
        finishWithError(new Error('Spotify login timed out. Please try again.'));
      }, 180000);

      void Browser.open({url: authUrl.toString()}).catch((err) => {
        finishWithError(
          err instanceof Error ? err : new Error('Could not open browser for Spotify sign-in.')
        );
      });
    });
  }

  const expectedCallbackOrigin = new URL(redirectUri).origin;

  const popup = window.open(
    authUrl.toString(),
    'ryuxy_spotify_oauth',
    'width=520,height=740,menubar=no,toolbar=no,location=yes,status=no'
  );
  if (!popup) {
    clearPendingSpotifyPkceState();
    throw new Error('Popup blocked. Allow popups for Ryuxy to connect Spotify.');
  }

  return new Promise<SpotifyTokenSession>((resolve, reject) => {
    let settled = false;
    let pollClosedId: number | null = null;
    let timeoutId: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      if (pollClosedId !== null) window.clearInterval(pollClosedId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };

    const onMessage = (event: MessageEvent) => {
      const isAllowedOrigin =
        event.origin === window.location.origin || event.origin === expectedCallbackOrigin;
      if (!isAllowedOrigin) return;
      if (event.source !== popup) return;
      const payload = event.data as {
        type?: string;
        code?: string;
        state?: string;
        error?: string;
      } | null;
      if (!payload || payload.type !== 'SPOTIFY_OAUTH_CALLBACK') return;
      if (settled) return;
      settled = true;
      cleanup();

      if (payload.error) {
        clearPendingSpotifyPkceState();
        reject(new Error(`Spotify authorization canceled: ${payload.error}`));
        return;
      }
      if (!payload.code || payload.state !== state) {
        clearPendingSpotifyPkceState();
        reject(new Error('Invalid Spotify OAuth callback state. Please try again.'));
        return;
      }

      void exchangeCodeForSpotifyToken({
        code: payload.code,
        codeVerifier,
        clientId,
        redirectUri,
      })
        .then(resolve)
        .catch(reject)
        .finally(() => {
          clearPendingSpotifyPkceState();
        });
    };

    window.addEventListener('message', onMessage);

    pollClosedId = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        clearPendingSpotifyPkceState();
        reject(new Error('Spotify login window was closed before completing authorization.'));
      }
    }, 500);

    timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        clearPendingSpotifyPkceState();
        try {
          popup.close();
        } catch {
          // ignore
        }
        reject(new Error('Spotify login timed out. Please try again.'));
      }
    }, 180000);
  });
}

export async function getValidSpotifyAccessToken(): Promise<string | null> {
  const session = getSpotifySession();
  if (!session) return null;

  if (session.accessToken && session.expiresAt > Date.now() + 60_000) {
    return session.accessToken;
  }

  if (!session.refreshToken || !session.clientId) {
    return session.accessToken && session.expiresAt > Date.now() ? session.accessToken : null;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
        client_id: session.clientId,
      });
      const resp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: body.toString(),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (!resp.ok || !data.access_token) {
        if (resp.status === 400 || resp.status === 401) {
          disconnectSpotify();
        }
        return null;
      }
      const nextSession: SpotifyTokenSession = {
        ...session,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || session.refreshToken,
        expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600)) * 1000,
      };
      saveSpotifySession(nextSession);
      return nextSession.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function spotifyApiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getValidSpotifyAccessToken();
  if (!token) {
    throw new Error('Spotify not connected');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers,
  });
}

function mapSpotifyTrack(raw: {
  id: string;
  uri: string;
  name: string;
  artists?: Array<{name?: string}>;
  album?: {images?: Array<{url?: string}>};
  duration_ms?: number;
  preview_url?: string | null;
  external_urls?: {spotify?: string};
}): SpotifyTrackMatch {
  return {
    id: raw.id,
    uri: raw.uri,
    title: raw.name,
    artist:
      raw.artists
        ?.map((a) => a.name)
        .filter(Boolean)
        .join(', ') || 'Spotify Artist',
    artworkUrl: raw.album?.images?.[0]?.url,
    durationSec: Math.round((raw.duration_ms || 0) / 1000),
    previewUrl: raw.preview_url || undefined,
    spotifyUrl:
      raw.external_urls?.spotify ||
      `https://open.spotify.com/track/${encodeURIComponent(raw.id)}`,
  };
}

export async function getSpotifyDevices(): Promise<SpotifyDeviceInfo[]> {
  try {
    const resp = await spotifyApiFetch('/me/player/devices');
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => ({}))) as {devices?: SpotifyDeviceInfo[]};
    return Array.isArray(data.devices) ? data.devices.filter((d) => !d.is_restricted) : [];
  } catch {
    return [];
  }
}

export async function searchSpotifyTracks(query: string, limit = 6): Promise<SpotifyTrackMatch[]> {
  const clean = query.trim();
  if (!clean) return [];
  try {
    const resp = await spotifyApiFetch(
      `/search?q=${encodeURIComponent(clean)}&type=track&limit=${Math.min(10, Math.max(1, limit))}`
    );
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => ({}))) as {
      tracks?: {
        items?: Array<Parameters<typeof mapSpotifyTrack>[0]>;
      };
    };
    const items = data.tracks?.items ?? [];
    return items.map(mapSpotifyTrack);
  } catch {
    return [];
  }
}

export async function playSpotifyTrackUriInBackground(
  uri: string,
  preferredDeviceId?: string
): Promise<{ok: boolean; deviceName?: string; reason?: string}> {
  try {
    const devices = await getSpotifyDevices();
    const chosen =
      (preferredDeviceId ? devices.find((d) => d.id === preferredDeviceId) : undefined) ||
      devices.find((d) => d.is_active) ||
      devices[0];

    if (!chosen || !chosen.id) {
      return {ok: false, reason: 'NO_ACTIVE_DEVICE'};
    }

    const resp = await spotifyApiFetch(
      `/me/player/play?device_id=${encodeURIComponent(chosen.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({uris: [uri]}),
      }
    );
    if (resp.ok || resp.status === 204 || resp.status === 202) {
      return {ok: true, deviceName: chosen.name};
    }

    const errJson = (await resp.json().catch(() => ({}))) as {
      error?: {reason?: string; message?: string};
    };
    return {
      ok: false,
      reason: errJson.error?.reason || errJson.error?.message || `HTTP_${resp.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'SPOTIFY_PLAY_FAILED',
    };
  }
}

export async function searchAndPlaySpotifyInBackground(
  query: string
): Promise<SpotifyBackgroundPlayResult> {
  if (!isSpotifyConnected()) {
    return {status: 'not_connected'};
  }

  const matches = await searchSpotifyTracks(query, 6);
  if (matches.length === 0) {
    return {status: 'not_found', reason: 'NO_TRACK_MATCH'};
  }

  const primary = matches[0];
  const playRes = await playSpotifyTrackUriInBackground(primary.uri);
  if (playRes.ok) {
    return {
      status: 'playing_background',
      track: primary,
      queueTracks: matches,
      deviceName: playRes.deviceName,
    };
  }

  return {
    status: playRes.reason === 'NO_ACTIVE_DEVICE' ? 'no_active_device' : 'error',
    track: primary,
    queueTracks: matches,
    reason: playRes.reason,
  };
}

export async function getSpotifyPlaybackState(): Promise<SpotifyLivePlaybackState | null> {
  if (!isSpotifyConnected()) return null;
  try {
    const resp = await spotifyApiFetch('/me/player');
    if (resp.status === 204 || !resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as {
      is_playing?: boolean;
      progress_ms?: number;
      device?: {name?: string};
      item?: {
        id?: string;
        name?: string;
        duration_ms?: number;
        artists?: Array<{name?: string}>;
        album?: {images?: Array<{url?: string}>};
        external_urls?: {spotify?: string};
      } | null;
    } | null;
    if (!data || !data.item) return null;
    return {
      isPlaying: Boolean(data.is_playing),
      progressSec: Math.round((data.progress_ms || 0) / 1000),
      durationSec: Math.round((data.item.duration_ms || 0) / 1000),
      trackId: data.item.id,
      title: data.item.name,
      artist: data.item.artists?.map((a) => a.name).filter(Boolean).join(', '),
      artworkUrl: data.item.album?.images?.[0]?.url,
      deviceName: data.device?.name,
      spotifyUrl: data.item.external_urls?.spotify,
    };
  } catch {
    return null;
  }
}

export async function toggleSpotifyPlayPause(currentlyPlaying: boolean): Promise<boolean> {
  try {
    const resp = await spotifyApiFetch(
      currentlyPlaying ? '/me/player/pause' : '/me/player/play',
      {method: 'PUT'}
    );
    return resp.ok || resp.status === 204 || resp.status === 202;
  } catch {
    return false;
  }
}

export async function skipSpotifyTrack(direction: -1 | 1): Promise<boolean> {
  try {
    const resp = await spotifyApiFetch(
      direction < 0 ? '/me/player/previous' : '/me/player/next',
      {method: 'POST'}
    );
    return resp.ok || resp.status === 204 || resp.status === 202;
  } catch {
    return false;
  }
}

export async function seekSpotifyPosition(positionSec: number): Promise<boolean> {
  try {
    const ms = Math.max(0, Math.round(positionSec * 1000));
    const resp = await spotifyApiFetch(`/me/player/seek?position_ms=${ms}`, {
      method: 'PUT',
    });
    return resp.ok || resp.status === 204 || resp.status === 202;
  } catch {
    return false;
  }
}
