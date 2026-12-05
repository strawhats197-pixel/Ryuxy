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
  hasFullAudio: boolean;
  playMode: 'in_app' | 'spotify_handoff';
  themeLabel?: string;
  animeTitle?: string;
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
    artist: 'SomaFM Radio (24/7 Live Stream)',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    spotifyUrl: 'spotify:search:chill%20lofi%20beats',
    spotifyQuery: 'chill lofi beats',
    isLiveStream: true,
    hasFullAudio: true,
    playMode: 'in_app',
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
    /\bplay\b.+\b(song|track|music|lofi|lo-fi|chill|spotify|beats|ost|op\s*\d*|ed\s*\d*|opening|ending|theme|soundtrack)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

interface ParsedMusicIntent {
  query: string;
  preferSpotify: boolean;
  isChillPreset: boolean;
  themeKind: 'all' | 'opening' | 'ending' | null;
  themeNumber: number | null;
  animeTitleQuery: string;
}

function cleanMusicQuery(rawPrompt: string, contextAnimeTitle?: string): ParsedMusicIntent {
  const preferSpotify = /\bspotify\b/i.test(rawPrompt);
  let q = rawPrompt
    .trim()
    .replace(/^(please|hey raphael|raphael)\s+/i, '')
    .replace(/^play\s+(me\s+)?(some\s+|the\s+|a\s+|its\s+)?/i, '')
    .replace(/\b(on spotify|via spotify|in spotify|using spotify)\b/gi, '')
    .trim();

  // Detect explicit opening / ending / OP / ED intent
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

    // Strip theme words & filler words ("music", "song", "track", "from", "of") to isolate anime name
    let strippedAnime = q
      .replace(/\b(opening|openings|ending|endings|ost|theme|themes|soundtrack)\s*(\d+)?\b/gi, ' ')
      // Only remove standalone OP/ED when not at index 0 followed by "opening"/"ending" ("OP opening" -> One Piece)
      .replace(/\b(?:from|of|for)\s+/gi, ' ')
      .replace(/\b(music|song|track|songs|tracks)\b/gi, ' ')
      .replace(/\b(its|that anime'?s|this anime'?s|the anime'?s)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Remove trailing op/ed token if it was used as the theme keyword (e.g. "One Piece OP" -> "One Piece")
    strippedAnime = strippedAnime.replace(/\s+(op|ed)\s*(\d+)?$/i, '').trim();
    // Also remove leading op/ed if preceded by theme word already handled or standalone "op" when followed by nothing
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
    preferSpotify,
    isChillPreset,
    themeKind,
    themeNumber,
    animeTitleQuery,
  };
}

function cleanJikanThemeString(raw: string): {title: string; artist: string} {
  // Format examples: `1: "Guren no Yumiya (紅蓮の弓矢)" by Linked Horizon (eps 1-13)`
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
      type?: string; // 'OP' | 'ED'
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

async function fetchAnimeThemesTracks(
  animeQuery: string
): Promise<ResolvedMusicTrack[]> {
  if (!animeQuery.trim()) return [];
  const tracks: ResolvedMusicTrack[] = [];
  const seenKeys = new Set<string>();

  // 1) Try AnimeThemes.moe (provides full-length direct .ogg audio streams!)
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

          const spotifyQuery = `${songTitle} ${artists} ${animeName}`.trim();
          tracks.push({
            id: `at-${label.toLowerCase().replace(/\s+/g, '-')}-${tracks.length}`,
            title: songTitle,
            artist: artists,
            artworkUrl,
            streamUrl: audioLink,
            spotifyUrl: buildSpotifyDeepLinks(spotifyQuery).appUri,
            spotifyQuery,
            isLiveStream: false,
            hasFullAudio: Boolean(audioLink),
            playMode: audioLink ? 'in_app' : 'spotify_handoff',
            themeLabel: label,
            animeTitle: animeName,
          });
        }
      }
    }
  } catch {
    // Fall through to Jikan v4 theme lookup
  }

  // 2) Enrich or fallback using Jikan v4 anime themes endpoint
  if (tracks.length === 0) {
    try {
      const searchRes = await fetch(
        `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(animeQuery)}&limit=1`,
        {signal: AbortSignal.timeout(5000)}
      );
      if (searchRes.ok) {
        const searchJson = (await searchRes.json()) as {
          data?: Array<{
            mal_id?: number;
            title?: string;
            title_english?: string;
            images?: {jpg?: {image_url?: string; large_image_url?: string}};
          }>;
        };
        const hit = searchJson.data?.[0];
        if (hit?.mal_id) {
          const animeName = (hit.title_english || hit.title || animeQuery).trim();
          const artworkUrl =
            hit.images?.jpg?.large_image_url || hit.images?.jpg?.image_url;
          const themesRes = await fetch(
            `https://api.jikan.moe/v4/anime/${hit.mal_id}/themes`,
            {signal: AbortSignal.timeout(5000)}
          );
          if (themesRes.ok) {
            const themesJson = (await themesRes.json()) as {
              data?: {openings?: string[]; endings?: string[]};
            };
            const ops = themesJson.data?.openings ?? [];
            const eds = themesJson.data?.endings ?? [];

            ops.forEach((raw, idx) => {
              const {title, artist} = cleanJikanThemeString(raw);
              const label = `OP ${idx + 1}`;
              const spotifyQuery = `${title} ${artist} ${animeName}`.trim();
              tracks.push({
                id: `jikan-op-${hit.mal_id}-${idx + 1}`,
                title,
                artist,
                artworkUrl,
                streamUrl: '',
                spotifyUrl: buildSpotifyDeepLinks(spotifyQuery).appUri,
                spotifyQuery,
                isLiveStream: false,
                hasFullAudio: false,
                playMode: 'spotify_handoff',
                themeLabel: label,
                animeTitle: animeName,
              });
            });

            eds.forEach((raw, idx) => {
              const {title, artist} = cleanJikanThemeString(raw);
              const label = `ED ${idx + 1}`;
              const spotifyQuery = `${title} ${artist} ${animeName}`.trim();
              tracks.push({
                id: `jikan-ed-${hit.mal_id}-${idx + 1}`,
                title,
                artist,
                artworkUrl,
                streamUrl: '',
                spotifyUrl: buildSpotifyDeepLinks(spotifyQuery).appUri,
                spotifyQuery,
                isLiveStream: false,
                hasFullAudio: false,
                playMode: 'spotify_handoff',
                themeLabel: label,
                animeTitle: animeName,
              });
            });
          }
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
  const {query, preferSpotify, isChillPreset, themeKind, themeNumber, animeTitleQuery} =
    cleanMusicQuery(rawPrompt, contextAnimeTitle);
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
      isThemeQuery: false,
    };
  }

  // 1) Anime OP / ED smart resolution via AnimeThemes.moe (full .ogg streams) + Jikan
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

        // Prefer tracks that actually have full-length audio
        if (a.hasFullAudio !== b.hasFullAudio) return a.hasFullAudio ? -1 : 1;
        return 0;
      });

      const primary = preferSpotify
        ? {...sorted[0], streamUrl: '', hasFullAudio: false, playMode: 'spotify_handoff' as const}
        : sorted[0];

      return {
        primary,
        alternates: sorted.slice(1, 14),
        preferSpotify: preferSpotify || !primary.hasFullAudio,
        cleanQuery: query,
        isThemeQuery: true,
      };
    }
  }

  // 2) General song metadata lookup ONLY (NEVER use 30s iTunes previewUrl for playback!)
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&media=music&limit=5`;
    const res = await fetch(url, {signal: AbortSignal.timeout(4500)});
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          artworkUrl100?: string;
        }>;
      };
      const items: ResolvedMusicTrack[] = (json.results ?? [])
        .filter((r) => Boolean(r.trackName))
        .map((r) => {
          const title = (r.trackName || query).trim();
          const artist = (r.artistName || 'Spotify Track').trim();
          const trackQuery = `${title} ${artist}`.trim();
          return {
            id: `spotify-meta-${r.trackId || Math.random().toString(36).slice(2)}`,
            title,
            artist,
            artworkUrl: r.artworkUrl100?.replace('100x100bb', '200x200bb'),
            streamUrl: '',
            spotifyUrl: buildSpotifyDeepLinks(trackQuery).appUri,
            spotifyQuery: trackQuery,
            isLiveStream: false,
            hasFullAudio: false,
            playMode: 'spotify_handoff',
          };
        });

      if (items.length > 0) {
        return {
          primary: items[0],
          alternates: items.slice(1, 4),
          preferSpotify: true,
          cleanQuery: query,
          isThemeQuery: Boolean(themeKind),
        };
      }
    }
  } catch {
    // Offline or timeout — proceed straight to Spotify handoff below
  }

  // 3) No full-length in-app audio exists -> hand off cleanly to Spotify (never play 30s clip or wrong radio)
  const displayTitle = query.replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    primary: {
      id: `spotify-handoff-${Date.now()}`,
      title: displayTitle,
      artist: 'Full Track on Spotify',
      streamUrl: '',
      spotifyUrl: spotifyBaseUrl,
      spotifyQuery: query,
      isLiveStream: false,
      hasFullAudio: false,
      playMode: 'spotify_handoff',
    },
    alternates: [],
    preferSpotify: true,
    cleanQuery: query,
    isThemeQuery: Boolean(themeKind),
  };
}
