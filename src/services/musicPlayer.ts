import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {getFirebaseIdToken} from '../lib/firebase';
import {PreferredMusicApp} from '../types/anime';
import {jikanFetchJson} from './jikan';
import {apiUrl} from './appMeta';
import {openExternalReaderUrl} from './mangaReader';
import {
  isSpotifyConnected,
  searchAndPlaySpotifyInBackground,
  type SpotifyTrackMatch,
} from './spotifyAuth';

export interface ResolvedMusicTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  streamUrl: string;
  videoId?: string;
  durationSec?: number;
  spotifyUrl: string;
  spotifyQuery?: string;
  spotifyUri?: string;
  spotifyDeviceName?: string;
  spotifyNoActiveDevice?: boolean;
  spotifyFallbackReason?: string;
  spotifyPreviewUrl?: string;
  isLiveStream?: boolean;
  hasFullAudio: boolean;
  playMode: 'in_app' | 'spotify_handoff';
  themeLabel?: string;
  animeTitle?: string;
  source?:
    | 'animethemes'
    | 'youtube'
    | 'piped'
    | 'invidious'
    | 'audius'
    | 'itunes'
    | 'radio'
    | 'metadata'
    | 'spotify';
}

export const PREFERRED_MUSIC_APP_STORAGE_KEY = 'ryuxy_preferred_music_app';

export const MUSIC_APP_OPTIONS: {
  id: PreferredMusicApp;
  label: string;
  packageName: string;
  subtitle: string;
}[] = [
  {
    id: 'spotify',
    label: 'Spotify',
    packageName: 'com.spotify.music',
    subtitle: 'Open tracks & background intents in Spotify',
  },
  {
    id: 'ytmusic',
    label: 'YT Music',
    packageName: 'com.google.android.apps.youtube.music',
    subtitle: 'Open tracks & background intents in YouTube Music',
  },
  {
    id: 'metrolist',
    label: 'Metrolist',
    packageName: 'com.metrolist.music',
    subtitle: 'Open tracks & background intents in Metrolist',
  },
];

export function normalizePreferredMusicApp(raw: unknown): PreferredMusicApp {
  if (raw === 'ytmusic' || raw === 'metrolist' || raw === 'spotify') return raw;
  return 'spotify';
}

export function getStoredPreferredMusicApp(): PreferredMusicApp {
  try {
    return normalizePreferredMusicApp(localStorage.getItem(PREFERRED_MUSIC_APP_STORAGE_KEY));
  } catch {
    return 'spotify';
  }
}

export function saveStoredPreferredMusicApp(app: PreferredMusicApp): void {
  try {
    localStorage.setItem(PREFERRED_MUSIC_APP_STORAGE_KEY, normalizePreferredMusicApp(app));
  } catch {
    // ignore storage errors
  }
}

export function getMusicAppLabel(app?: PreferredMusicApp | null): string {
  const norm = normalizePreferredMusicApp(app);
  if (norm === 'ytmusic') return 'YT Music';
  if (norm === 'metrolist') return 'Metrolist';
  return 'Spotify';
}

export function formatMusicDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function extractSpotifySearchQuery(queryOrUrl: string): string {
  const raw = queryOrUrl.trim();
  if (!raw) return 'chill lofi beats';
  const webMatch = raw.match(/open\.spotify\.com\/search\/([^/?#]+)/i);
  if (webMatch?.[1]) {
    try {
      return decodeURIComponent(webMatch[1]).trim() || 'chill lofi beats';
    } catch {
      return webMatch[1];
    }
  }
  const ytMatch = raw.match(/music\.youtube\.com\/search\?q=([^&#]+)/i);
  if (ytMatch?.[1]) {
    try {
      return decodeURIComponent(ytMatch[1]).trim() || 'chill lofi beats';
    } catch {
      return ytMatch[1];
    }
  }
  const appMatch = raw.match(/^spotify:search:(.+)$/i);
  if (appMatch?.[1]) {
    try {
      return decodeURIComponent(appMatch[1]).trim() || 'chill lofi beats';
    } catch {
      return appMatch[1];
    }
  }
  return raw;
}

export function buildMusicAppDeepLinks(
  queryOrUrl: string,
  app: PreferredMusicApp = 'spotify'
): {
  query: string;
  webUrl: string;
  appUri: string;
  packageName: string;
  androidIntentUrl: string;
  silentMediaIntentUrl: string;
} {
  const query = extractSpotifySearchQuery(queryOrUrl);
  const encoded = encodeURIComponent(query);

  if (app === 'ytmusic') {
    const webUrl = `https://music.youtube.com/search?q=${encoded}`;
    const packageName = 'com.google.android.apps.youtube.music';
    return {
      query,
      webUrl,
      appUri: webUrl,
      packageName,
      androidIntentUrl: `intent://music.youtube.com/search?q=${encoded}#Intent;scheme=https;package=${packageName};S.browser_fallback_url=${encodeURIComponent(webUrl)};end`,
      silentMediaIntentUrl: `intent:#Intent;action=android.media.action.MEDIA_PLAY_FROM_SEARCH;package=${packageName};S.query=${encoded};S.android.intent.extra.focus=vnd.android.cursor.item/audio;end`,
    };
  }

  if (app === 'metrolist') {
    const webUrl = `https://music.youtube.com/search?q=${encoded}`;
    const packageName = 'com.metrolist.music';
    return {
      query,
      webUrl,
      appUri: webUrl,
      packageName,
      androidIntentUrl: `intent://music.youtube.com/search?q=${encoded}#Intent;scheme=https;package=${packageName};S.browser_fallback_url=${encodeURIComponent(webUrl)};end`,
      silentMediaIntentUrl: `intent:#Intent;action=android.media.action.MEDIA_PLAY_FROM_SEARCH;package=${packageName};S.query=${encoded};S.android.intent.extra.focus=vnd.android.cursor.item/audio;end`,
    };
  }

  const webUrl = `https://open.spotify.com/search/${encoded}`;
  const appUri = `spotify:search:${encoded}`;
  const packageName = 'com.spotify.music';
  return {
    query,
    webUrl,
    appUri,
    packageName,
    androidIntentUrl: `intent://search/${encoded}#Intent;scheme=spotify;package=${packageName};S.browser_fallback_url=${encodeURIComponent(webUrl)};end`,
    silentMediaIntentUrl: `intent:#Intent;action=android.media.action.MEDIA_PLAY_FROM_SEARCH;package=${packageName};S.query=${encoded};S.android.intent.extra.focus=vnd.android.cursor.item/audio;end`,
  };
}

export function buildSpotifyDeepLinks(queryOrUrl: string) {
  return buildMusicAppDeepLinks(queryOrUrl, 'spotify');
}

export async function openPreferredMusicApp(
  queryOrUrl: string,
  app: PreferredMusicApp = getStoredPreferredMusicApp()
): Promise<void> {
  if (app === 'spotify' && /^https:\/\/open\.spotify\.com\/(track|album|playlist|artist)\//i.test(queryOrUrl.trim())) {
    await openExternalReaderUrl(queryOrUrl.trim());
    return;
  }
  const {webUrl} = buildMusicAppDeepLinks(queryOrUrl, app);
  // Universal HTTPS links trigger Android App Links cleanly in Chrome Custom Tabs / external browser
  // without breaking WebView via unhandled spotify:/intent:// schemes.
  await openExternalReaderUrl(webUrl);
}

export async function openSpotifySearch(queryOrUrl: string): Promise<void> {
  await openPreferredMusicApp(queryOrUrl, getStoredPreferredMusicApp());
}

/**
 * Legacy silent intent helper kept as a safe no-op to avoid WebView-blocked hidden intent:// iframes.
 */
export function triggerSilentBackgroundMusicIntent(
  _queryOrUrl: string,
  _app: PreferredMusicApp = getStoredPreferredMusicApp()
): boolean {
  return false;
}

const CURATED_CHILL_STREAMS: ResolvedMusicTrack[] = [
  {
    id: 'stream-somafm-groovesalad',
    title: 'Groove Salad · Chill & Downtempo Beats',
    artist: 'SomaFM Radio (24/7 Live Stream)',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    spotifyUrl: 'spotify:search:chill%20lofi%20beats',
    spotifyQuery: 'chill lofi beats',
    isLiveStream: true,
    hasFullAudio: true,
    playMode: 'in_app',
    source: 'radio',
  },
  {
    id: 'stream-nightride-chillsynth',
    title: 'ChillSynth · Late Night Lo-Fi & Synth',
    artist: 'Nightride FM (24/7 Live Stream)',
    streamUrl: 'https://stream.nightride.fm/chillsynth.m4a',
    spotifyUrl: 'spotify:search:chillsynth%20lofi',
    spotifyQuery: 'chillsynth lofi',
    isLiveStream: true,
    hasFullAudio: true,
    playMode: 'in_app',
    source: 'radio',
  },
  {
    id: 'stream-somafm-lush',
    title: 'Lush · Ambient Vocals & Dreamwave',
    artist: 'SomaFM Radio (24/7 Live Stream)',
    streamUrl: 'https://ice1.somafm.com/lush-128-mp3',
    spotifyUrl: 'spotify:search:ambient%20chill%20vocals',
    spotifyQuery: 'ambient chill vocals',
    isLiveStream: true,
    hasFullAudio: true,
    playMode: 'in_app',
    source: 'radio',
  },
];

const ANIME_ABBREVIATIONS: Record<string, string> = {
  aot: 'Attack on Titan',
  snk: 'Attack on Titan',
  jjk: 'Jujutsu Kaisen',
  mha: 'My Hero Academia',
  bnha: 'My Hero Academia',
  ds: 'Demon Slayer',
  kny: 'Demon Slayer',
  op: 'One Piece',
  csm: 'Chainsaw Man',
  fmab: 'Fullmetal Alchemist Brotherhood',
  fma: 'Fullmetal Alchemist',
  hxh: 'Hunter x Hunter',
  tg: 'Tokyo Ghoul',
  sao: 'Sword Art Online',
  opm: 'One Punch Man',
  cg: 'Code Geass',
  re0: 'Re:Zero',
  rezero: 'Re:Zero',
  tr: 'Tokyo Revengers',
  bc: 'Black Clover',
  jjba: "JoJo's Bizarre Adventure",
  dn: 'Death Note',
  nge: 'Neon Genesis Evangelion',
  eva: 'Neon Genesis Evangelion',
  mob: 'Mob Psycho 100',
  mp100: 'Mob Psycho 100',
  sd: 'Solo Leveling',
  sl: 'Solo Leveling',
  frieren: 'Frieren Beyond Journey End',
  sxf: 'Spy x Family',
  vinland: 'Vinland Saga',
  bleach: 'Bleach',
  naruto: 'Naruto Shippuden',
};

function expandAnimeAbbreviations(rawAnimeQuery: string): string {
  const words = rawAnimeQuery.trim().split(/\s+/);
  const expanded = words.map((w) => {
    const clean = w.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    return ANIME_ABBREVIATIONS[clean] || w;
  });
  return expanded.join(' ').trim();
}

export function isMusicPlayPrompt(rawPrompt: string): boolean {
  const trimmed = rawPrompt.trim();
  if (!trimmed) return false;
  if (/^play\s+/i.test(trimmed)) return true;
  if (
    /\bplay\b.+\b(song|track|music|lofi|lo-fi|chill|spotify|yt\s*music|youtube\s*music|metrolist|beats|ost|op\s*\d*|ed\s*\d*|opening|ending|theme|soundtrack)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

interface ParsedMusicIntent {
  query: string;
  isChillPreset: boolean;
  themeKind: 'all' | 'opening' | 'ending' | null;
  themeNumber: number | null;
  animeTitleQuery: string;
}

function cleanMusicQuery(rawPrompt: string, contextAnimeTitle?: string): ParsedMusicIntent {
  let q = rawPrompt
    .trim()
    .replace(/^(please|hey raphael|raphael)\s+/i, '')
    .replace(/^play\s+(me\s+)?(some\s+|the\s+|a\s+|its\s+)?/i, '')
    .replace(/\b(on spotify|via spotify|in spotify|using spotify|on yt music|on youtube music|on metrolist)\b/gi, '')
    .trim();

  const themeMatch = q.match(
    /\b(opening|openings|op|ending|endings|ed|ost|theme|themes|soundtrack)\s*(\d+)?\b/i
  );
  let themeKind: 'all' | 'opening' | 'ending' | null = null;
  let themeNumber: number | null = null;
  let animeTitleQuery = '';

  if (themeMatch) {
    const kw = themeMatch[1].toLowerCase();
    if (kw.startsWith('op') || kw.startsWith('opening')) {
      themeKind = 'opening';
    } else if (kw.startsWith('ed') || kw.startsWith('ending')) {
      themeKind = 'ending';
    } else {
      themeKind = 'all';
    }
    if (themeMatch[2]) {
      const n = Number(themeMatch[2]);
      if (Number.isFinite(n) && n > 0) themeNumber = n;
    }

    let strippedAnime = q
      .replace(/\b(opening|openings|ending|endings|ost|theme|themes|soundtrack)\s*(\d+)?\b/gi, ' ')
      .replace(/\b(?:from|of|for)\s+/gi, ' ')
      .replace(/\b(music|song|track|songs|tracks)\b/gi, ' ')
      .replace(/\b(its|that anime'?s|this anime'?s|the anime'?s)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    strippedAnime = strippedAnime.replace(/\s+(op|ed)\s*(\d+)?$/i, '').trim();
    if (!strippedAnime && contextAnimeTitle?.trim()) {
      strippedAnime = contextAnimeTitle.trim();
    }
    animeTitleQuery = expandAnimeAbbreviations(strippedAnime || contextAnimeTitle || '');
    const kindLabel =
      themeKind === 'ending'
        ? `ending${themeNumber ? ` ${themeNumber}` : ''}`
        : themeKind === 'opening'
        ? `opening${themeNumber ? ` ${themeNumber}` : ''}`
        : 'theme song';
    q = `${animeTitleQuery} ${kindLabel}`.trim();
  } else {
    q = q.replace(/\b(song|track)\s*$/i, '').trim();
  }

  if (!q || /^(music|something|a song|some music)$/i.test(q)) {
    q = 'chill lofi beats';
  }

  const isChillPreset =
    !themeKind &&
    /\b(chill|lofi|lo-fi|study|sleep|ambient|relaxing|calm|downtempo)\b/i.test(q) &&
    q.split(/\s+/).length <= 4;

  return {
    query: expandAnimeAbbreviations(q),
    isChillPreset,
    themeKind,
    themeNumber,
    animeTitleQuery,
  };
}

function cleanJikanThemeString(raw: string): {title: string; artist: string} {
  const noPrefix = raw.replace(/^\d+\s*:\s*/, '').replace(/\s*\(eps?[^)]*\)\s*$/i, '').trim();
  const quoted = noPrefix.match(/^"([^"]+)"\s*(?:by\s+(.+))?$/i);
  if (quoted) {
    return {
      title: quoted[1].trim(),
      artist: (quoted[2] || 'Anime OST').trim(),
    };
  }
  const bySplit = noPrefix.split(/\s+by\s+/i);
  if (bySplit.length >= 2) {
    return {
      title: bySplit[0].replace(/^"|"$/g, '').trim(),
      artist: bySplit.slice(1).join(' by ').trim() || 'Anime OST',
    };
  }
  return {
    title: noPrefix.replace(/^"|"$/g, '').trim() || 'Theme Song',
    artist: 'Anime OST',
  };
}

interface AnimeThemesApiResponse {
  anime?: Array<{
    name?: string;
    images?: Array<{facet?: string; link?: string}>;
    animethemes?: Array<{
      type?: string;
      sequence?: number | null;
      slug?: string;
      song?: {
        title?: string;
        artists?: Array<{name?: string}>;
      };
      animethemeentries?: Array<{
        videos?: Array<{
          audio?: {
            link?: string;
          };
        }>;
      }>;
    }>;
  }>;
}

interface BackendResolvedMatch {
  id: string;
  videoId?: string;
  title: string;
  artist: string;
  durationSec?: number;
  artworkUrl?: string;
  streamUrl: string;
  hasFullAudio: boolean;
  source?: 'youtube' | 'piped' | 'invidious' | 'audius' | 'itunes';
}

const resolvedStreamCache = new Map<string, {ts: number; streamUrl: string; durationSec?: number}>();
const PIPED_PUBLIC_APIS = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.private.coffee',
  'https://pipedapi.adminforge.de',
];
const INVIDIOUS_PUBLIC_APIS = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
];

async function resolveYouTubeAudioOnDevice(
  videoId: string
): Promise<{streamUrl: string; durationSec?: number} | null> {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  const cached = resolvedStreamCache.get(videoId);
  if (cached && Date.now() - cached.ts < 15 * 60_000) {
    return {streamUrl: cached.streamUrl, durationSec: cached.durationSec};
  }

  // Only attempt direct Innertube/Piped device calls inside native Android/iOS runtime (no browser CORS block)
  if (!Capacitor.isNativePlatform()) return null;

  // 1) Try YouTube Innertube ANDROID_VR / TVHTML5 / IOS via native CapacitorHttp (uses phone IP directly)
  const clients: Array<{
    clientName: string;
    clientVersion: string;
    ua: string;
    thirdParty?: {embedUrl: string};
  }> = [
    {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    },
    {
      clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
      clientVersion: '2.0',
      ua: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
      thirdParty: {embedUrl: 'https://www.youtube.com/'},
    },
    {
      clientName: 'IOS',
      clientVersion: '20.10.4',
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)',
    },
  ];

  for (const client of clients) {
    try {
      const resp = await CapacitorHttp.post({
        url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': client.ua,
        },
        data: {
          videoId,
          context: {
            client: {
              clientName: client.clientName,
              clientVersion: client.clientVersion,
              hl: 'en',
              gl: 'US',
            },
            ...(client.thirdParty ? {thirdParty: client.thirdParty} : {}),
          },
        },
        connectTimeout: 5000,
        readTimeout: 5000,
      });
      if (resp.status < 200 || resp.status >= 300) continue;
      const json = (typeof resp.data === 'string' ? JSON.parse(resp.data) : resp.data) as {
        streamingData?: {
          adaptiveFormats?: Array<{
            mimeType?: string;
            bitrate?: number;
            url?: string;
            approxDurationMs?: string;
          }>;
        };
      };
      const audios = (json?.streamingData?.adaptiveFormats ?? [])
        .filter((f) => Boolean(f.url) && f.mimeType?.startsWith('audio/'))
        .sort((a, b) => {
          const aMp4 = a.mimeType?.includes('audio/mp4') ? 1 : 0;
          const bMp4 = b.mimeType?.includes('audio/mp4') ? 1 : 0;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (b.bitrate ?? 0) - (a.bitrate ?? 0);
        });
      if (audios[0]?.url) {
        const durSec = audios[0].approxDurationMs
          ? Math.round(Number(audios[0].approxDurationMs) / 1000)
          : undefined;
        resolvedStreamCache.set(videoId, {
          ts: Date.now(),
          streamUrl: audios[0].url,
          durationSec: durSec,
        });
        return {streamUrl: audios[0].url, durationSec: durSec};
      }
    } catch {
      // try next client
    }
  }

  // 2) Try Piped instances via native CapacitorHttp
  for (const api of PIPED_PUBLIC_APIS) {
    try {
      const resp = await CapacitorHttp.get({
        url: `${api}/streams/${videoId}`,
        connectTimeout: 4000,
        readTimeout: 4000,
      });
      if (resp.status < 200 || resp.status >= 300) continue;
      const json = (typeof resp.data === 'string' ? JSON.parse(resp.data) : resp.data) as {
        duration?: number;
        audioStreams?: Array<{url?: string; mimeType?: string; bitrate?: number}>;
      };
      const best = (json?.audioStreams ?? [])
        .filter((a) => Boolean(a.url))
        .sort((a, b) => {
          const aMp4 = a.mimeType?.includes('mp4') ? 1 : 0;
          const bMp4 = b.mimeType?.includes('mp4') ? 1 : 0;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (b.bitrate ?? 0) - (a.bitrate ?? 0);
        })[0];
      if (best?.url) {
        resolvedStreamCache.set(videoId, {
          ts: Date.now(),
          streamUrl: best.url,
          durationSec: json.duration,
        });
        return {streamUrl: best.url, durationSec: json.duration};
      }
    } catch {
      // ignore
    }
  }

  // 3) Try Invidious instances via native CapacitorHttp
  for (const api of INVIDIOUS_PUBLIC_APIS) {
    try {
      const resp = await CapacitorHttp.get({
        url: `${api}/api/v1/videos/${videoId}?local=true`,
        connectTimeout: 4000,
        readTimeout: 4000,
      });
      if (resp.status < 200 || resp.status >= 300) continue;
      const json = (typeof resp.data === 'string' ? JSON.parse(resp.data) : resp.data) as {
        lengthSeconds?: number;
        adaptiveFormats?: Array<{url?: string; type?: string; bitrate?: string | number}>;
      };
      const best = (json?.adaptiveFormats ?? [])
        .filter((f) => Boolean(f.url) && f.type?.startsWith('audio/'))
        .sort((a, b) => {
          const aMp4 = a.type?.includes('audio/mp4') ? 1 : 0;
          const bMp4 = b.type?.includes('audio/mp4') ? 1 : 0;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0);
        })[0];
      if (best?.url) {
        resolvedStreamCache.set(videoId, {
          ts: Date.now(),
          streamUrl: best.url,
          durationSec: json.lengthSeconds,
        });
        return {streamUrl: best.url, durationSec: json.lengthSeconds};
      }
    } catch {
      // ignore
    }
  }

  return null;
}

async function fetchItunesTracks(query: string): Promise<ResolvedMusicTrack[]> {
  const preferredApp = getStoredPreferredMusicApp();
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=5`,
      {signal: AbortSignal.timeout(4500)}
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
      }>;
    };
    return (json.results ?? [])
      .filter((r) => Boolean(r.trackName))
      .map((r) => {
        const title = (r.trackName || query).trim();
        const artist = (r.artistName || 'Artist').trim();
        const trackQuery = `${title} ${artist}`.trim();
        const streamUrl = r.previewUrl && /^https?:\/\//i.test(r.previewUrl) ? r.previewUrl : '';
        return {
          id: `itunes-${r.trackId || Math.random().toString(36).slice(2)}`,
          title,
          artist,
          artworkUrl: r.artworkUrl100?.replace('100x100bb', '300x300bb'),
          streamUrl,
          durationSec: streamUrl ? 30 : undefined,
          spotifyUrl: buildMusicAppDeepLinks(trackQuery, preferredApp).webUrl,
          spotifyQuery: trackQuery,
          isLiveStream: false,
          hasFullAudio: Boolean(streamUrl),
          playMode: streamUrl ? ('in_app' as const) : ('spotify_handoff' as const),
          source: streamUrl ? ('itunes' as const) : ('metadata' as const),
        };
      });
  } catch {
    return [];
  }
}

async function resolveTracksViaBackend(
  query: string,
  videoId?: string
): Promise<BackendResolvedMatch[]> {
  try {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (videoId) params.set('videoId', videoId);
    const res = await fetch(apiUrl(`/api/music/resolve?${params.toString()}`), {
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {matches?: BackendResolvedMatch[]};
    return Array.isArray(json.matches) ? json.matches : [];
  } catch {
    return [];
  }
}

function toResolvedTrackFromBackend(m: BackendResolvedMatch): ResolvedMusicTrack {
  const trackQuery = `${m.title} ${m.artist}`.trim();
  const streamUrl = m.streamUrl
    ? m.streamUrl.startsWith('/api/')
      ? apiUrl(m.streamUrl)
      : m.streamUrl
    : '';
  return {
    id: m.id || `yt-${m.videoId || Math.random().toString(36).slice(2)}`,
    title: m.title,
    artist: m.artist,
    artworkUrl: m.artworkUrl,
    streamUrl,
    videoId: m.videoId,
    durationSec: m.durationSec,
    spotifyUrl: buildMusicAppDeepLinks(trackQuery, getStoredPreferredMusicApp()).webUrl,
    spotifyQuery: trackQuery,
    isLiveStream: false,
    hasFullAudio: Boolean(streamUrl),
    playMode: streamUrl ? 'in_app' : 'spotify_handoff',
    source: m.source || 'youtube',
  };
}

export async function ensureTrackPlayableStream(
  track: ResolvedMusicTrack,
  forceAlternate = false
): Promise<ResolvedMusicTrack> {
  if (!forceAlternate && track.streamUrl && track.hasFullAudio) {
    return track;
  }

  if (!forceAlternate && track.videoId) {
    const deviceRes = await resolveYouTubeAudioOnDevice(track.videoId);
    if (deviceRes?.streamUrl) {
      return {
        ...track,
        streamUrl: deviceRes.streamUrl,
        durationSec: deviceRes.durationSec ?? track.durationSec,
        hasFullAudio: true,
        playMode: 'in_app',
      };
    }

    const vidMatches = await resolveTracksViaBackend(
      track.spotifyQuery || `${track.title} ${track.artist}`.trim(),
      track.videoId
    );
    const vidPlayable = vidMatches.find((m) => Boolean(m.streamUrl));
    if (vidPlayable?.streamUrl) {
      return {
        ...track,
        streamUrl: vidPlayable.streamUrl.startsWith('/api/')
          ? apiUrl(vidPlayable.streamUrl)
          : vidPlayable.streamUrl,
        durationSec: vidPlayable.durationSec ?? track.durationSec,
        hasFullAudio: true,
        playMode: 'in_app',
      };
    }
  }

  // Search full query (YouTube / Piped / Invidious / Audius / backend iTunes fallback)
  const q = track.spotifyQuery || `${track.title} ${track.artist}`.trim();
  const matches = await resolveTracksViaBackend(q);
  const normalizePlayableUrl = (u?: string) =>
    u && u.startsWith('/api/') ? apiUrl(u) : (u || '');
  const currentNormUrl = normalizePlayableUrl(track.streamUrl);
  const withStream = matches.find(
    (m) => Boolean(m.streamUrl) && (!forceAlternate || normalizePlayableUrl(m.streamUrl) !== currentNormUrl)
  );
  if (withStream?.streamUrl) {
    const absStream = withStream.streamUrl.startsWith('/api/')
      ? apiUrl(withStream.streamUrl)
      : withStream.streamUrl;
    return {
      ...track,
      streamUrl: absStream,
      videoId: withStream.videoId ?? track.videoId,
      durationSec: withStream.durationSec ?? track.durationSec,
      artworkUrl: track.artworkUrl || withStream.artworkUrl,
      hasFullAudio: true,
      playMode: 'in_app',
      source: withStream.source || track.source,
    };
  }

  // On native Android, try resolving up to 2 backend YouTube videoIds on-device
  for (const ytCand of matches.filter((m) => Boolean(m.videoId)).slice(0, 2)) {
    if (!ytCand.videoId) continue;
    const deviceRes = await resolveYouTubeAudioOnDevice(ytCand.videoId);
    if (deviceRes?.streamUrl) {
      return {
        ...track,
        streamUrl: deviceRes.streamUrl,
        videoId: ytCand.videoId,
        durationSec: deviceRes.durationSec ?? ytCand.durationSec ?? track.durationSec,
        artworkUrl: track.artworkUrl || ytCand.artworkUrl,
        hasFullAudio: true,
        playMode: 'in_app',
      };
    }
  }

  // Direct client-side iTunes M4A fallback so playback + duration never fail with 0:00 / --:--
  const itunesFallback = (await fetchItunesTracks(q)).find((t) => Boolean(t.streamUrl));
  if (itunesFallback?.streamUrl) {
    return {
      ...track,
      streamUrl: itunesFallback.streamUrl,
      durationSec: itunesFallback.durationSec ?? track.durationSec ?? 30,
      artworkUrl: track.artworkUrl || itunesFallback.artworkUrl,
      hasFullAudio: true,
      playMode: 'in_app',
      source: 'itunes',
    };
  }

  const hasStream = Boolean(track.streamUrl);
  return {
    ...track,
    hasFullAudio: hasStream,
    playMode: hasStream ? 'in_app' : 'spotify_handoff',
  };
}

export function isAuthorizedMusicStreamUrl(
  rawUrl: string,
  baseOrigin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://localhost'
): boolean {
  const clean = (rawUrl || '').trim();
  if (!clean) return false;
  try {
    const target = new URL(clean, baseOrigin);
    const expectedOrigin = new URL(apiUrl('/api/music/stream'), baseOrigin).origin;
    return target.origin === expectedOrigin && target.pathname.startsWith('/api/music/stream');
  } catch {
    return false;
  }
}

export async function resolvePlayableAudioSrc(
  streamUrl: string
): Promise<{src: string; revoke: () => void}> {
  const clean = (streamUrl || '').trim();
  if (!isAuthorizedMusicStreamUrl(clean)) {
    return {src: clean, revoke: () => {}};
  }
  try {
    const token = await getFirebaseIdToken();
    const res = await fetch(clean, {
      headers: token ? {Authorization: `Bearer ${token}`} : undefined,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      return {src: '', revoke: () => {}};
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    return {
      src: objUrl,
      revoke: () => {
        try {
          URL.revokeObjectURL(objUrl);
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return {src: '', revoke: () => {}};
  }
}

async function fetchAnimeThemesTracks(animeQuery: string): Promise<ResolvedMusicTrack[]> {
  if (!animeQuery.trim()) return [];
  const tracks: ResolvedMusicTrack[] = [];
  const seenKeys = new Set<string>();

  try {
    const atUrl = `https://api.animethemes.moe/anime?q=${encodeURIComponent(
      animeQuery
    )}&page[size]=2&include=animethemes.animethemeentries.videos.audio,animethemes.song.artists,images`;
    const atRes = await fetch(atUrl, {signal: AbortSignal.timeout(5500)});
    if (atRes.ok) {
      const json = (await atRes.json()) as AnimeThemesApiResponse;
      const anime = json.anime?.[0];
      if (anime) {
        const animeName = (anime.name || animeQuery).trim();
        const artworkUrl =
          anime.images?.find((i) => i.facet === 'Small Cover')?.link ||
          anime.images?.find((i) => i.facet === 'Large Cover')?.link ||
          anime.images?.[0]?.link;

        for (const theme of anime.animethemes ?? []) {
          const typeCode = theme.type === 'ED' ? 'ED' : 'OP';
          const seq = theme.sequence ?? 1;
          const label = `${typeCode} ${seq}`;
          const songTitle = (theme.song?.title || `${animeName} ${label}`).trim();
          const artists =
            (theme.song?.artists ?? [])
              .map((a) => a.name?.trim())
              .filter(Boolean)
              .join(', ') || animeName;

          let audioLink = '';
          for (const entry of theme.animethemeentries ?? []) {
            for (const vid of entry.videos ?? []) {
              if (vid.audio?.link && /^https?:\/\//i.test(vid.audio.link)) {
                audioLink = vid.audio.link;
                break;
              }
            }
            if (audioLink) break;
          }

          const dedupeKey = `${label}:${songTitle.toLowerCase()}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          const trackQuery = `${songTitle} ${artists} ${animeName}`.trim();
          tracks.push({
            id: `at-${label.toLowerCase().replace(/\s+/g, '-')}-${tracks.length}`,
            title: songTitle,
            artist: artists,
            artworkUrl,
            streamUrl: audioLink,
            spotifyUrl: buildMusicAppDeepLinks(trackQuery, getStoredPreferredMusicApp()).webUrl,
            spotifyQuery: trackQuery,
            isLiveStream: false,
            hasFullAudio: Boolean(audioLink),
            playMode: audioLink ? 'in_app' : 'spotify_handoff',
            themeLabel: label,
            animeTitle: animeName,
            source: audioLink ? 'animethemes' : 'metadata',
          });
        }
      }
    }
  } catch {
    // Fall through to Jikan
  }

  if (tracks.length === 0) {
    try {
      const searchJson = await jikanFetchJson<{
        data?: Array<{
          mal_id?: number;
          title?: string;
          title_english?: string;
          images?: {jpg?: {image_url?: string; large_image_url?: string}};
        }>;
      }>(`/anime?q=${encodeURIComponent(animeQuery)}&limit=1`, {
        cacheKey: `music_search_${animeQuery.toLowerCase()}`,
      });
      const hit = searchJson?.data?.[0];
      if (hit?.mal_id) {
        const animeName = (hit.title_english || hit.title || animeQuery).trim();
        const artworkUrl = hit.images?.jpg?.large_image_url || hit.images?.jpg?.image_url;
        const themesJson = await jikanFetchJson<{
          data?: {openings?: string[]; endings?: string[]};
        }>(`/anime/${hit.mal_id}/themes`, {
          cacheKey: `themes_${hit.mal_id}`,
        });
        if (themesJson) {
          const ops = themesJson.data?.openings ?? [];
          const eds = themesJson.data?.endings ?? [];

            ops.forEach((raw, idx) => {
              const {title, artist} = cleanJikanThemeString(raw);
              const label = `OP ${idx + 1}`;
              const trackQuery = `${title} ${artist} ${animeName}`.trim();
              tracks.push({
                id: `jikan-op-${hit.mal_id}-${idx + 1}`,
                title,
                artist,
                artworkUrl,
                streamUrl: '',
                spotifyUrl: buildMusicAppDeepLinks(trackQuery, getStoredPreferredMusicApp()).webUrl,
                spotifyQuery: trackQuery,
                isLiveStream: false,
                hasFullAudio: false,
                playMode: 'spotify_handoff',
                themeLabel: label,
                animeTitle: animeName,
                source: 'metadata',
              });
            });

            eds.forEach((raw, idx) => {
              const {title, artist} = cleanJikanThemeString(raw);
              const label = `ED ${idx + 1}`;
              const trackQuery = `${title} ${artist} ${animeName}`.trim();
              tracks.push({
                id: `jikan-ed-${hit.mal_id}-${idx + 1}`,
                title,
                artist,
                artworkUrl,
                streamUrl: '',
                spotifyUrl: buildMusicAppDeepLinks(trackQuery, getStoredPreferredMusicApp()).webUrl,
                spotifyQuery: trackQuery,
                isLiveStream: false,
                hasFullAudio: false,
                playMode: 'spotify_handoff',
                themeLabel: label,
                animeTitle: animeName,
                source: 'metadata',
              });
          });
        }
      }
    } catch {
      // ignore Jikan theme error
    }
  }

  return tracks;
}

export async function resolveMusicFromPrompt(
  rawPrompt: string,
  contextAnimeTitle?: string
): Promise<{
  primary: ResolvedMusicTrack;
  alternates: ResolvedMusicTrack[];
  preferSpotify: boolean;
  cleanQuery: string;
  isThemeQuery: boolean;
}> {
  const {query, isChillPreset, themeKind, themeNumber, animeTitleQuery} = cleanMusicQuery(
    rawPrompt,
    contextAnimeTitle
  );
  const preferredApp = getStoredPreferredMusicApp();
  const baseAppUri = buildMusicAppDeepLinks(query, preferredApp).webUrl;

  if (isChillPreset) {
    const stream = CURATED_CHILL_STREAMS[0];
    return {
      primary: {
        ...stream,
        spotifyUrl: baseAppUri,
        spotifyQuery: query,
      },
      alternates: CURATED_CHILL_STREAMS.slice(1).map((s) => ({
        ...s,
        spotifyUrl: baseAppUri,
        spotifyQuery: s.spotifyQuery || query,
      })),
      preferSpotify: false,
      cleanQuery: query,
      isThemeQuery: false,
    };
  }

  // 0) Spotify Web API Background Playback when user connected Spotify in Profile -> Themes & Playback
  let spotifyMatch: SpotifyTrackMatch | undefined;
  let spotifyFallbackStatus: 'no_active_device' | 'error' | null = null;
  let spotifyFallbackReason: string | undefined;

  if (isSpotifyConnected() && preferredApp === 'spotify') {
    const spRes = await searchAndPlaySpotifyInBackground(query);
    const toSpotifyBackgroundTrack = (
      m: SpotifyTrackMatch,
      deviceName?: string
    ): ResolvedMusicTrack => ({
      id: `spotify-${m.id}`,
      title: m.title,
      artist: m.artist,
      artworkUrl: m.artworkUrl,
      streamUrl: m.previewUrl || '',
      durationSec: m.durationSec,
      spotifyUrl: m.spotifyUrl,
      spotifyQuery: `${m.title} ${m.artist}`,
      spotifyUri: m.uri,
      spotifyDeviceName: deviceName,
      spotifyNoActiveDevice: false,
      spotifyPreviewUrl: m.previewUrl,
      isLiveStream: false,
      hasFullAudio: true,
      playMode: 'in_app',
      source: 'spotify',
    });

    if (spRes.status === 'playing_background' && spRes.track) {
      const primary = toSpotifyBackgroundTrack(spRes.track, spRes.deviceName);
      const alternates = (spRes.queueTracks || [])
        .slice(1, 6)
        .map((m) => toSpotifyBackgroundTrack(m, spRes.deviceName));
      return {
        primary,
        alternates,
        preferSpotify: true,
        cleanQuery: query,
        isThemeQuery: Boolean(themeKind),
      };
    }

    // Spotify did NOT play in background (no_active_device, PREMIUM_REQUIRED, error, etc.).
    // Preserve the matched Spotify metadata/URL and fall through to in-app audio stream resolvers.
    if (spRes.track) {
      spotifyMatch = spRes.track;
    }
    if (spRes.status === 'no_active_device' || spRes.status === 'error') {
      spotifyFallbackStatus = spRes.status;
      spotifyFallbackReason =
        spRes.reason ||
        (spRes.status === 'no_active_device' ? 'NO_ACTIVE_DEVICE' : 'SPOTIFY_UNAVAILABLE');
    }
  }

  const finalizeInAppTrack = async (candidate: ResolvedMusicTrack): Promise<ResolvedMusicTrack> => {
    let resolved = await ensureTrackPlayableStream(candidate);

    if (!resolved.streamUrl && spotifyMatch) {
      const spotifyTrackQuery = `${spotifyMatch.title} ${spotifyMatch.artist}`.trim();
      if (
        spotifyTrackQuery &&
        spotifyTrackQuery.toLowerCase() !== (resolved.spotifyQuery || '').toLowerCase()
      ) {
        const retry = await ensureTrackPlayableStream({
          ...resolved,
          spotifyQuery: spotifyTrackQuery,
        }).catch(() => resolved);
        if (retry.streamUrl) {
          resolved = retry;
        }
      }
      if (!resolved.streamUrl && spotifyMatch.previewUrl) {
        resolved = {
          ...resolved,
          streamUrl: spotifyMatch.previewUrl,
          durationSec: 30,
          source: resolved.source || 'metadata',
        };
      }
    }

    const hasStream = Boolean(resolved.streamUrl);
    return {
      ...resolved,
      artworkUrl: resolved.artworkUrl || spotifyMatch?.artworkUrl,
      spotifyUrl: spotifyMatch?.spotifyUrl || resolved.spotifyUrl,
      spotifyNoActiveDevice:
        spotifyFallbackStatus === 'no_active_device' ? true : resolved.spotifyNoActiveDevice,
      spotifyFallbackReason: spotifyFallbackReason || resolved.spotifyFallbackReason,
      hasFullAudio: hasStream,
      playMode: hasStream ? 'in_app' : 'spotify_handoff',
    };
  };

  // 1) Anime OP / ED smart resolution via AnimeThemes.moe + Jikan + Full Stream fallback
  if (themeKind && animeTitleQuery) {
    const themeTracks = await fetchAnimeThemesTracks(animeTitleQuery);
    if (themeTracks.length > 0) {
      const sorted = [...themeTracks].sort((a, b) => {
        const aTypeMatch =
          themeKind === 'ending'
            ? a.themeLabel?.startsWith('ED')
            : themeKind === 'opening'
            ? a.themeLabel?.startsWith('OP')
            : true;
        const bTypeMatch =
          themeKind === 'ending'
            ? b.themeLabel?.startsWith('ED')
            : themeKind === 'opening'
            ? b.themeLabel?.startsWith('OP')
            : true;
        if (aTypeMatch !== bTypeMatch) return aTypeMatch ? -1 : 1;

        if (themeNumber) {
          const aNum = a.themeLabel?.endsWith(` ${themeNumber}`);
          const bNum = b.themeLabel?.endsWith(` ${themeNumber}`);
          if (aNum !== bNum) return aNum ? -1 : 1;
        }

        if (a.hasFullAudio !== b.hasFullAudio) return a.hasFullAudio ? -1 : 1;
        return 0;
      });

      const primary = await finalizeInAppTrack(sorted[0]);
      return {
        primary,
        alternates: sorted.slice(1, 14),
        preferSpotify: false,
        cleanQuery: query,
        isThemeQuery: true,
      };
    }
  }

  // 2) Full-length YouTube/Piped/Invidious/Audius resolution + iTunes artwork & guaranteed playable fallback
  const [backendMatches, itunesMeta] = await Promise.all([
    resolveTracksViaBackend(query),
    fetchItunesTracks(query),
  ]);

  const resolvedTracks = backendMatches.map(toResolvedTrackFromBackend);

  // Enrich primary track artwork from iTunes metadata if YouTube thumbnail is smaller/missing
  if (resolvedTracks.length > 0) {
    if (!resolvedTracks[0].artworkUrl && itunesMeta[0]?.artworkUrl) {
      resolvedTracks[0].artworkUrl = itunesMeta[0].artworkUrl;
    }
    const primaryReady = await finalizeInAppTrack(resolvedTracks[0]);
    const mergedAlternates = [...resolvedTracks.slice(1)];
    for (const m of itunesMeta) {
      if (
        mergedAlternates.length < 6 &&
        !mergedAlternates.some((x) => x.title.toLowerCase() === m.title.toLowerCase()) &&
        primaryReady.title.toLowerCase() !== m.title.toLowerCase()
      ) {
        mergedAlternates.push(m);
      }
    }
    return {
      primary: primaryReady,
      alternates: mergedAlternates.slice(0, 6),
      preferSpotify: false,
      cleanQuery: query,
      isThemeQuery: Boolean(themeKind),
    };
  }

  if (itunesMeta.length > 0) {
    const primaryReady = await finalizeInAppTrack(itunesMeta[0]);
    return {
      primary: primaryReady,
      alternates: itunesMeta.slice(1, 5),
      preferSpotify: false,
      cleanQuery: query,
      isThemeQuery: Boolean(themeKind),
    };
  }

  if (spotifyMatch) {
    const spotifyTrackQuery = `${spotifyMatch.title} ${spotifyMatch.artist}`.trim();
    const primaryReady = await finalizeInAppTrack({
      id: `track-${spotifyMatch.id}`,
      title: spotifyMatch.title,
      artist: spotifyMatch.artist,
      artworkUrl: spotifyMatch.artworkUrl,
      streamUrl: '',
      durationSec: spotifyMatch.durationSec,
      spotifyUrl: spotifyMatch.spotifyUrl,
      spotifyQuery: spotifyTrackQuery,
      isLiveStream: false,
      hasFullAudio: false,
      playMode: 'spotify_handoff',
      source: 'metadata',
    });
    return {
      primary: primaryReady,
      alternates: [],
      preferSpotify: false,
      cleanQuery: query,
      isThemeQuery: Boolean(themeKind),
    };
  }

  const displayTitle = query.replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    primary: {
      id: `track-${Date.now()}`,
      title: displayTitle,
      artist: 'Audio Track',
      streamUrl: '',
      spotifyUrl: baseAppUri,
      spotifyQuery: query,
      spotifyNoActiveDevice: spotifyFallbackStatus === 'no_active_device' ? true : undefined,
      spotifyFallbackReason,
      isLiveStream: false,
      hasFullAudio: false,
      playMode: 'spotify_handoff',
      source: 'metadata',
    },
    alternates: [],
    preferSpotify: false,
    cleanQuery: query,
    isThemeQuery: Boolean(themeKind),
  };
}
