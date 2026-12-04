import {AnimeThemeTrack, AnimeThemesResult, JikanEpisode, JikanThemes} from '../types/anime';
import {idbCacheGet, idbCacheSet} from './idbCache';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const ANIMETHEMES_BASE = 'https://api.animethemes.moe';
const JIKAN_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const ANIMETHEMES_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

interface JikanEpisodesResult {
  episodes: JikanEpisode[];
  hasNextPage: boolean;
  lastVisiblePage: number;
}

// Polite serial queue so rapid clicks don't trigger Jikan 429 rate-limits (max 3 req/sec)
let queueTail: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function enqueueJikan<T>(task: () => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < 450) {
      await new Promise((r) => setTimeout(r, 450 - elapsed));
    }
    lastRequestAt = Date.now();
    return task();
  });
  queueTail = run.catch(() => undefined);
  return run;
}

export async function fetchAnimeEpisodes(malId: number, page = 1): Promise<JikanEpisodesResult> {
  const cacheKey = `eps_${malId}_p${page}`;
  const cached = await idbCacheGet<JikanEpisodesResult>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached) {
    return cached;
  }

  return enqueueJikan(async () => {
    let attempt = 0;
    while (attempt < 3) {
      attempt += 1;
      const res = await fetch(`${JIKAN_BASE}/anime/${malId}/episodes?page=${page}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Jikan API returned ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: JikanEpisode[];
        pagination?: {has_next_page?: boolean; last_visible_page?: number};
      };
      const result: JikanEpisodesResult = {
        episodes: json.data ?? [],
        hasNextPage: Boolean(json.pagination?.has_next_page),
        lastVisiblePage: json.pagination?.last_visible_page ?? 1,
      };
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 400_000});
      return result;
    }
    throw new Error('Jikan API rate limit exceeded. Please retry in a moment.');
  });
}

export async function fetchAnimeThemes(malId: number): Promise<JikanThemes> {
  const cacheKey = `themes_${malId}`;
  const cached = await idbCacheGet<JikanThemes>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached) {
    return cached;
  }

  return enqueueJikan(async () => {
    let attempt = 0;
    while (attempt < 3) {
      attempt += 1;
      const res = await fetch(`${JIKAN_BASE}/anime/${malId}/themes`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Jikan themes returned ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: {openings?: string[]; endings?: string[]};
      };
      const result: JikanThemes = {
        openings: (json.data?.openings ?? []).filter(Boolean),
        endings: (json.data?.endings ?? []).filter(Boolean),
      };
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 100_000});
      return result;
    }
    throw new Error('Jikan themes rate limit exceeded.');
  });
}

interface RawAnimeThemeNode {
  id?: number;
  type?: string;
  sequence?: number | null;
  slug?: string;
  song?: {
    title?: string | null;
    artists?: Array<{name?: string | null}>;
  } | null;
  animethemeentries?: Array<{
    spoiler?: boolean;
    videos?: Array<{
      link?: string | null;
      audio?: {
        link?: string | null;
      } | null;
    }>;
  }>;
}

function parseJikanThemeLine(raw: string, type: 'OP' | 'ED', idx: number): AnimeThemeTrack {
  let seq = idx + 1;
  let working = raw.trim();
  const seqMatch = working.match(/^#?(\d+)\s*:\s*/);
  if (seqMatch) {
    const parsedSeq = Number(seqMatch[1]);
    if (Number.isFinite(parsedSeq) && parsedSeq > 0) seq = parsedSeq;
    working = working.slice(seqMatch[0].length).trim();
  }
  working = working.replace(/\s*\(ep[^)]*\)\s*$/i, '').trim();

  let title = working;
  let artist = '';
  const quotedBy = working.match(/^["“](.+?)["”]\s+by\s+(.+)$/i);
  if (quotedBy) {
    title = quotedBy[1].trim();
    artist = quotedBy[2].trim();
  } else {
    const plainBy = working.match(/^(.+?)\s+by\s+(.+)$/i);
    if (plainBy) {
      title = plainBy[1].replace(/^["“]|["”]$/g, '').trim();
      artist = plainBy[2].trim();
    } else {
      title = working.replace(/^["“]|["”]$/g, '').trim();
    }
  }

  return {
    id: `jikan-${type}-${seq}-${idx}`,
    type,
    badge: `${type} ${seq}`,
    sequence: seq,
    title: title || `${type} ${seq} Theme`,
    artist: artist || 'Unknown Artist',
  };
}

export async function fetchUnifiedAnimeThemes(
  anilistId: number,
  malId?: number | null
): Promise<AnimeThemesResult> {
  const safeAniListId = Math.round(anilistId || 0);
  const safeMalId = malId && Number.isFinite(malId) && malId > 0 ? Math.round(malId) : 0;
  const cacheKey = `animethemes_al_${safeAniListId}_mal_${safeMalId}`;

  const cached = await idbCacheGet<AnimeThemesResult>('jikan', cacheKey, {
    ttlMs: ANIMETHEMES_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached && (cached.openings.length > 0 || cached.endings.length > 0)) {
    return cached;
  }

  const openings: AnimeThemeTrack[] = [];
  const endings: AnimeThemeTrack[] = [];

  if (safeAniListId > 0) {
    try {
      const url = `${ANIMETHEMES_BASE}/anime?filter[has]=resources&filter[site]=AniList&filter[external_id]=${safeAniListId}&include=animethemes.animethemeentries.videos.audio,animethemes.song.artists`;
      const res = await fetch(url, {signal: AbortSignal.timeout(8500)});
      if (res.ok) {
        const json = (await res.json()) as {
          anime?: Array<{animethemes?: RawAnimeThemeNode[]}>;
        };
        const rawThemes = json.anime?.[0]?.animethemes ?? [];
        let opCounter = 0;
        let edCounter = 0;

        for (const node of rawThemes) {
          const upperType = (node.type || '').toUpperCase();
          if (upperType !== 'OP' && upperType !== 'ED') continue;
          const kind: 'OP' | 'ED' = upperType;
          if (kind === 'OP') opCounter += 1;
          else edCounter += 1;

          const seq =
            typeof node.sequence === 'number' && node.sequence > 0
              ? node.sequence
              : kind === 'OP'
              ? opCounter
              : edCounter;
          const badge = `${kind} ${seq}`;
          const title = node.song?.title?.trim() || `${node.slug || badge} Theme`;
          const artist =
            (node.song?.artists ?? [])
              .map((a) => a?.name?.trim())
              .filter((name): name is string => Boolean(name))
              .join(', ') || 'Unknown Artist';

          const entries = node.animethemeentries ?? [];
          const sortedEntries = [...entries].sort(
            (a, b) => Number(Boolean(a?.spoiler)) - Number(Boolean(b?.spoiler))
          );
          let audioUrl = '';
          for (const entry of sortedEntries) {
            const vid = (entry?.videos ?? []).find((v) => v?.audio?.link);
            if (vid?.audio?.link) {
              audioUrl = vid.audio.link.trim().replace(/^http:\/\//i, 'https://');
              break;
            }
          }

          const track: AnimeThemeTrack = {
            id: `at-${node.id ?? `${kind}-${seq}-${opCounter + edCounter}`}`,
            type: kind,
            badge,
            sequence: seq,
            title,
            artist,
            ...(audioUrl ? {audioUrl} : {}),
          };

          if (kind === 'OP') openings.push(track);
          else endings.push(track);
        }

        openings.sort((a, b) => a.sequence - b.sequence);
        endings.sort((a, b) => a.sequence - b.sequence);
      }
    } catch {
      // Fall back to Jikan v4 below
    }
  }

  if (openings.length === 0 && endings.length === 0 && safeMalId > 0) {
    try {
      const jikan = await fetchAnimeThemes(safeMalId);
      jikan.openings.forEach((raw, idx) => {
        openings.push(parseJikanThemeLine(raw, 'OP', idx));
      });
      jikan.endings.forEach((raw, idx) => {
        endings.push(parseJikanThemeLine(raw, 'ED', idx));
      });
    } catch {
      // Non-fatal empty themes fallback
    }
  }

  const result: AnimeThemesResult = {openings, endings};
  if (openings.length > 0 || endings.length > 0) {
    void idbCacheSet('jikan', cacheKey, result, {maxBytes: 150_000});
  }
  return result;
}

const MAL_SCORE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function fetchMalScore(malId?: number | null): Promise<number | null> {
  if (!malId || !Number.isFinite(malId) || malId <= 0) return null;
  const cacheKey = `score_${malId}`;
  const cached = await idbCacheGet<{score: number | null}>('jikan', cacheKey, {
    ttlMs: MAL_SCORE_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached !== null) {
    return typeof cached.score === 'number' && cached.score > 0 ? cached.score : null;
  }

  try {
    return await enqueueJikan(async () => {
      const res = await fetch(`${JIKAN_BASE}/anime/${Math.round(malId)}`, {
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {data?: {score?: number | null}};
      const rawScore = json.data?.score;
      const score =
        typeof rawScore === 'number' && Number.isFinite(rawScore) && rawScore > 0
          ? Math.round(rawScore * 10) / 10
          : null;
      void idbCacheSet('jikan', cacheKey, {score}, {maxBytes: 2048});
      return score;
    });
  } catch {
    return null;
  }
}
