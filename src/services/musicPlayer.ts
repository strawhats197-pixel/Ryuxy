import {Capacitor} from '@capacitor/core';
import {openExternalReaderUrl} from './mangaReader';

export interface ResolvedMusicTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  streamUrl: string;
  spotifyUrl: string;
  spotifyQuery?: string;
  isLiveStream?: boolean;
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

export function buildSpotifyDeepLinks(queryOrUrl: string): {
  query: string;
  webUrl: string;
  appUri: string;
  androidIntentUrl: string;
} {
  const query = extractSpotifySearchQuery(queryOrUrl);
  const encoded = encodeURIComponent(query);
  const webUrl = `https://open.spotify.com/search/${encoded}`;
  const appUri = `spotify:search:${encoded}`;
  const androidIntentUrl = `intent://search/${encoded}#Intent;scheme=spotify;package=com.spotify.music;S.browser_fallback_url=${webUrl};end`;
  return {query, webUrl, appUri, androidIntentUrl};
}

export async function openSpotifySearch(queryOrUrl: string): Promise<void> {
  const {webUrl, appUri, androidIntentUrl} = buildSpotifyDeepLinks(queryOrUrl);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = Capacitor.getPlatform();
  const isNativeAndroid = Capacitor.isNativePlatform() && platform === 'android';
  const isNativeIos = Capacitor.isNativePlatform() && platform === 'ios';
  const isMobileAndroidWeb = !Capacitor.isNativePlatform() && /Android/i.test(ua);
  const isMobileIosWeb = !Capacitor.isNativePlatform() && /iPhone|iPad|iPod/i.test(ua);

  if (isMobileAndroidWeb) {
    window.location.href = androidIntentUrl;
    return;
  }

  if (isNativeAndroid || isNativeIos || isMobileIosWeb) {
    let appOpened = false;
    const markBackgrounded = () => {
      if (document.visibilityState === 'hidden') {
        appOpened = true;
      }
    };
    const onBlur = () => {
      appOpened = true;
    };

    document.addEventListener('visibilitychange', markBackgrounded);
    window.addEventListener('blur', onBlur);

    try {
      // Trigger spotify:search:<query> so Capacitor BridgeActivity launches ACTION_VIEW directly
      window.location.href = appUri;
    } catch {
      // Fallback handled by timer below
    }

    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', markBackgrounded);
      window.removeEventListener('blur', onBlur);
      if (!appOpened && document.visibilityState === 'visible') {
        void openExternalReaderUrl(webUrl);
      }
    }, 900);
    return;
  }

  await openExternalReaderUrl(webUrl);
}

const CURATED_CHILL_STREAMS: ResolvedMusicTrack[] = [
  {
    id: 'stream-somafm-groovesalad',
    title: 'Groove Salad · Chill & Downtempo Beats',
    artist: 'SomaFM Radio (24/7 Chill)',
    streamUrl: 'https://ice2.somafm.com/groovesalad-128-mp3',
    spotifyUrl: 'spotify:search:chill%20lofi%20beats',
    spotifyQuery: 'chill lofi beats',
    isLiveStream: true,
  },
  {
    id: 'stream-nightride-chillsynth',
    title: 'ChillSynth · Late Night Lo-Fi & Synth',
    artist: 'Nightride FM (24/7 Stream)',
    streamUrl: 'https://stream.nightride.fm/chillsynth.m4a',
    spotifyUrl: 'spotify:search:chillsynth%20lofi',
    spotifyQuery: 'chillsynth lofi',
    isLiveStream: true,
  },
  {
    id: 'stream-somafm-lush',
    title: 'Lush · Ambient Vocals & Dreamwave',
    artist: 'SomaFM Radio (24/7 Chill)',
    streamUrl: 'https://ice2.somafm.com/lush-128-mp3',
    spotifyUrl: 'spotify:search:ambient%20chill%20vocals',
    spotifyQuery: 'ambient chill vocals',
    isLiveStream: true,
  },
];

export function isMusicPlayPrompt(rawPrompt: string): boolean {
  const trimmed = rawPrompt.trim();
  if (!trimmed) return false;
  if (/^play\s+/i.test(trimmed)) return true;
  if (/\bplay\b.+\b(song|track|music|lofi|lo-fi|chill|spotify|beats|ost|opening|ending)\b/i.test(trimmed)) {
    return true;
  }
  return false;
}

function cleanMusicQuery(rawPrompt: string): {query: string; preferSpotify: boolean; isChillPreset: boolean} {
  const preferSpotify = /\bspotify\b/i.test(rawPrompt);
  let q = rawPrompt
    .trim()
    .replace(/^(please|hey raphael|raphael)\s+/i, '')
    .replace(/^play\s+(me\s+)?(some\s+|the\s+|a\s+)?/i, '')
    .replace(/\b(on spotify|via spotify|in spotify|using spotify)\b/gi, '')
    .replace(/\b(song|track)\s*$/i, '')
    .trim();

  if (!q || /^(music|something|a song|some music)$/i.test(q)) {
    q = 'chill lofi beats';
  }

  const isChillPreset =
    /\b(chill|lofi|lo-fi|study|sleep|ambient|relaxing|calm|downtempo)\b/i.test(q) &&
    q.split(/\s+/).length <= 4;

  return {query: q, preferSpotify, isChillPreset};
}

export async function resolveMusicFromPrompt(rawPrompt: string): Promise<{
  primary: ResolvedMusicTrack;
  alternates: ResolvedMusicTrack[];
  preferSpotify: boolean;
  cleanQuery: string;
}> {
  const {query, preferSpotify, isChillPreset} = cleanMusicQuery(rawPrompt);
  const {appUri: spotifyBaseUrl} = buildSpotifyDeepLinks(query);

  if (isChillPreset) {
    const stream = CURATED_CHILL_STREAMS[0];
    return {
      primary: {
        ...stream,
        spotifyUrl: spotifyBaseUrl,
        spotifyQuery: query,
      },
      alternates: CURATED_CHILL_STREAMS.slice(1).map((s) => ({
        ...s,
        spotifyUrl: spotifyBaseUrl,
        spotifyQuery: s.spotifyQuery || query,
      })),
      preferSpotify,
      cleanQuery: query,
    };
  }

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&media=music&limit=5`;
    const res = await fetch(url, {signal: AbortSignal.timeout(5500)});
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          artworkUrl100?: string;
          previewUrl?: string;
        }>;
      };
      const items: ResolvedMusicTrack[] = (json.results ?? [])
        .filter((r) => Boolean(r.trackName && r.previewUrl))
        .map((r) => {
          const title = (r.trackName || query).trim();
          const artist = (r.artistName || 'Unknown Artist').trim();
          const trackQuery = `${title} ${artist}`.trim();
          return {
            id: `itunes-${r.trackId || Math.random().toString(36).slice(2)}`,
            title,
            artist,
            artworkUrl: r.artworkUrl100?.replace('100x100bb', '200x200bb'),
            streamUrl: r.previewUrl!,
            spotifyUrl: buildSpotifyDeepLinks(trackQuery).appUri,
            spotifyQuery: trackQuery,
            isLiveStream: false,
          };
        });

      if (items.length > 0) {
        return {
          primary: items[0],
          alternates: items.slice(1, 4),
          preferSpotify,
          cleanQuery: query,
        };
      }
    }
  } catch {
    // Fallback below if offline or timeout
  }

  const fallbackStream = CURATED_CHILL_STREAMS[0];
  return {
    primary: {
      id: `fallback-${Date.now()}`,
      title: query.charAt(0).toUpperCase() + query.slice(1),
      artist: 'Ambient Radio Fallback · Use Spotify for full track',
      streamUrl: fallbackStream.streamUrl,
      spotifyUrl: spotifyBaseUrl,
      spotifyQuery: query,
      isLiveStream: true,
    },
    alternates: CURATED_CHILL_STREAMS.slice(1).map((s) => ({
      ...s,
      spotifyUrl: spotifyBaseUrl,
      spotifyQuery: s.spotifyQuery || query,
    })),
    preferSpotify,
    cleanQuery: query,
  };
}
