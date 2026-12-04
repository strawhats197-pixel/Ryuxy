export interface ResolvedMusicTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  streamUrl: string;
  spotifyUrl: string;
  isLiveStream?: boolean;
}

const CURATED_CHILL_STREAMS: ResolvedMusicTrack[] = [
  {
    id: 'stream-somafm-groovesalad',
    title: 'Groove Salad · Chill & Downtempo Beats',
    artist: 'SomaFM Radio (24/7 Chill)',
    streamUrl: 'https://ice2.somafm.com/groovesalad-128-mp3',
    spotifyUrl: 'https://open.spotify.com/search/chill%20lofi%20beats',
    isLiveStream: true,
  },
  {
    id: 'stream-nightride-chillsynth',
    title: 'ChillSynth · Late Night Lo-Fi & Synth',
    artist: 'Nightride FM (24/7 Stream)',
    streamUrl: 'https://stream.nightride.fm/chillsynth.m4a',
    spotifyUrl: 'https://open.spotify.com/search/chillsynth%20lofi',
    isLiveStream: true,
  },
  {
    id: 'stream-somafm-lush',
    title: 'Lush · Ambient Vocals & Dreamwave',
    artist: 'SomaFM Radio (24/7 Chill)',
    streamUrl: 'https://ice2.somafm.com/lush-128-mp3',
    spotifyUrl: 'https://open.spotify.com/search/ambient%20chill%20vocals',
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
  const spotifyBaseUrl = `https://open.spotify.com/search/${encodeURIComponent(query)}`;

  if (isChillPreset) {
    const stream = CURATED_CHILL_STREAMS[0];
    return {
      primary: {
        ...stream,
        spotifyUrl: spotifyBaseUrl,
      },
      alternates: CURATED_CHILL_STREAMS.slice(1).map((s) => ({
        ...s,
        spotifyUrl: spotifyBaseUrl,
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
          return {
            id: `itunes-${r.trackId || Math.random().toString(36).slice(2)}`,
            title,
            artist,
            artworkUrl: r.artworkUrl100?.replace('100x100bb', '200x200bb'),
            streamUrl: r.previewUrl!,
            spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(
              `${title} ${artist}`
            )}`,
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
      isLiveStream: true,
    },
    alternates: CURATED_CHILL_STREAMS.slice(1).map((s) => ({
      ...s,
      spotifyUrl: spotifyBaseUrl,
    })),
    preferSpotify,
    cleanQuery: query,
  };
}
