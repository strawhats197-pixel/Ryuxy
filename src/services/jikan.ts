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

function isGenericEpisodeTitle(title: string | null | undefined, epNum: number): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

export async function fetchKitsuEpisodeTitleMap(
  malId?: number | null,
  titleHint?: string
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (!malId && !titleHint?.trim()) return result;

  const cacheKey = `kitsu_eps_${malId || titleHint?.trim().toLowerCase()}`;
  const cached = await idbCacheGet<Array<[number, string]>>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (Array.isArray(cached) && cached.length > 0) {
    return new Map(cached);
  }

  try {
    let kitsuId = '';
    if (malId && malId > 0) {
      const mResp = await fetch(
        `https://kitsu.io/api/edge/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${malId}&include=item`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (mResp.ok) {
        const mJson = (await mResp.json()) as {
          included?: Array<{id?: string; type?: string}>;
        };
        const item = mJson.included?.find((i) => i.type === 'anime');
        if (item?.id) kitsuId = item.id;
      }
    }
    if (!kitsuId && titleHint?.trim()) {
      const sResp = await fetch(
        `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(titleHint.trim())}&page[limit]=1`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (sResp.ok) {
        const sJson = (await sResp.json()) as {data?: Array<{id?: string}>};
        if (sJson.data?.[0]?.id) kitsuId = sJson.data[0].id;
      }
    }
    if (!kitsuId) return result;

    let offset = 0;
    const limit = 20;
    for (let page = 0; page < 12; page += 1) {
      const eResp = await fetch(
        `https://kitsu.io/api/edge/episodes?filter[mediaId]=${encodeURIComponent(
          kitsuId
        )}&page[limit]=${limit}&page[offset]=${offset}&sort=number`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (!eResp.ok) break;
      const eJson = (await eResp.json()) as {
        data?: Array<{
          attributes?: {
            number?: number;
            canonicalTitle?: string | null;
            titles?: {en_us?: string | null; en?: string | null; en_jp?: string | null};
          };
        }>;
      };
      const rows = eJson.data ?? [];
      for (const r of rows) {
        const num = Number(r.attributes?.number);
        const epTitle = (
          r.attributes?.titles?.en_us ||
          r.attributes?.titles?.en ||
          r.attributes?.canonicalTitle ||
          r.attributes?.titles?.en_jp ||
          ''
        ).trim();
        if (Number.isFinite(num) && num > 0 && epTitle && !isGenericEpisodeTitle(epTitle, num)) {
          result.set(num, epTitle);
        }
      }
      if (rows.length < limit) break;
      offset += limit;
    }

    if (result.size > 0) {
      void idbCacheSet('jikan', cacheKey, Array.from(result.entries()), {maxBytes: 250_000});
    }
  } catch {
    // ignore Kitsu fallback failure
  }
  return result;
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
      const normalized = (json.data ?? []).map((ep) => {
        const cleanTitle = (ep.title || '').trim();
        const cleanRomaji = (ep.title_romanji || '').trim();
        const resolved =
          cleanTitle && !isGenericEpisodeTitle(cleanTitle, ep.mal_id)
            ? cleanTitle
            : cleanRomaji && !isGenericEpisodeTitle(cleanRomaji, ep.mal_id)
            ? cleanRomaji
            : cleanTitle || `Episode ${ep.mal_id}`;
        return {
          ...ep,
          title: resolved,
        };
      });
      const result: JikanEpisodesResult = {
        episodes: normalized,
        hasNextPage: Boolean(json.pagination?.has_next_page),
        lastVisiblePage: json.pagination?.last_visible_page ?? 1,
      };
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 400_000});
      return result;
    }
    throw new Error('Jikan API rate limit exceeded. Please retry in a moment.');
  });
}

export async function resolveMalIdByTitle(title: string): Promise<number | null> {
  const clean = title.trim();
  if (!clean) return null;
  const cacheKey = `mal_lookup_${clean.toLowerCase()}`;
  const cached = await idbCacheGet<{malId: number | null}>('jikan', cacheKey, {
    ttlMs: ANIMETHEMES_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached !== null) {
    return typeof cached.malId === 'number' && cached.malId > 0 ? cached.malId : null;
  }

  try {
    return await enqueueJikan(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(
          `${JIKAN_BASE}/anime?q=${encodeURIComponent(clean)}&limit=1`,
          {signal: controller.signal}
        );
        if (!res.ok) return null;
        const json = (await res.json()) as {data?: Array<{mal_id?: number}>};
        const found = json.data?.[0]?.mal_id;
        const malId = typeof found === 'number' && Number.isFinite(found) && found > 0 ? found : null;
        void idbCacheSet('jikan', cacheKey, {malId}, {maxBytes: 1024});
        return malId;
      } finally {
        clearTimeout(timer);
      }
    });
  } catch {
    return null;
  }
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${JIKAN_BASE}/anime/${malId}/themes`, {
        signal: controller.signal,
      });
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
    } finally {
      clearTimeout(timer);
    }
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

function parseAnimeThemesNodes(rawThemes: RawAnimeThemeNode[]): AnimeThemesResult {
  const openings: AnimeThemeTrack[] = [];
  const endings: AnimeThemeTrack[] = [];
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
  return {openings, endings};
}

async function fetchAnimeThemesEndpoint(url: string): Promise<AnimeThemesResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) return {openings: [], endings: []};
    const json = (await res.json()) as {
      anime?: Array<{animethemes?: RawAnimeThemeNode[]}>;
    };
    return parseAnimeThemesNodes(json.anime?.[0]?.animethemes ?? []);
  } catch {
    return {openings: [], endings: []};
  } finally {
    clearTimeout(timer);
  }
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
  working = working
    .replace(/\s*\((?:eps?|episodes?)\s*[^)]*\)\s*$/i, '')
    .replace(/\s*\[(?:eps?|episodes?)\s*[^\]]*\]\s*$/i, '')
    .trim();

  let title = working;
  let artist = '';
  const quotedBy = working.match(/^["“'](.+?)["”']\s+by\s+(.+)$/i);
  if (quotedBy) {
    title = quotedBy[1].trim();
    artist = quotedBy[2].trim();
  } else {
    const plainBy = working.match(/^(.+?)\s+by\s+(.+)$/i);
    if (plainBy) {
      title = plainBy[1].replace(/^["“']|["”']$/g, '').trim();
      artist = plainBy[2].trim();
    } else {
      title = working.replace(/^["“']|["”']$/g, '').trim();
    }
  }
  artist = artist.replace(/\s*\((?:eps?|episodes?)[^)]*\)\s*$/i, '').trim();

  return {
    id: `jikan-${type}-${seq}-${idx}`,
    type,
    badge: `${type} ${seq}`,
    sequence: seq,
    title: title || `${type} ${seq} Theme`,
    artist: artist || 'Unknown Artist',
  };
}

function stripSplitCourSuffix(rawTitle: string): string {
  return rawTitle
    .replace(/\b(?:1st|2nd|3rd|4th|first|second|third|fourth|final)\s+stage\b/gi, '')
    .replace(/\b(?:season|part|cour|stage)\s+\d+\b/gi, '')
    .replace(/\s*\(\s*(?:part|cour|season|stage)\s*\d*\s*\)/gi, '')
    .replace(/\s*[:\-–—]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function fetchUnifiedAnimeThemes(
  anilistId: number,
  malId?: number | null,
  animeTitle?: string,
  altTitles?: string[]
): Promise<AnimeThemesResult> {
  const safeAniListId = Math.round(anilistId || 0);
  const candidateTitles = Array.from(
    new Set([animeTitle, ...(altTitles ?? [])].map((t) => (t || '').trim()).filter(Boolean))
  );
  let safeMalId = malId && Number.isFinite(malId) && malId > 0 ? Math.round(malId) : 0;
  if (!safeMalId) {
    for (const ct of candidateTitles.slice(0, 2)) {
      const found = await resolveMalIdByTitle(ct);
      if (found) {
        safeMalId = found;
        break;
      }
    }
  }

  const cacheKey = `animethemes_al_${safeAniListId}_mal_${safeMalId}`;
  const cached = await idbCacheGet<AnimeThemesResult>('jikan', cacheKey, {
    ttlMs: ANIMETHEMES_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached && (cached.openings.length > 0 || cached.endings.length > 0)) {
    return cached;
  }

  const atInclude = 'include=animethemes.animethemeentries.videos.audio,animethemes.song.artists';

  const loadForPair = async (
    queryAniId: number,
    queryMalId: number,
    searchTitle?: string
  ): Promise<AnimeThemesResult> => {
    const [atAniList, atMal, atTitle, jikanRaw] = await Promise.all([
      queryAniId > 0
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?filter[has]=resources&filter[site]=AniList&filter[external_id]=${queryAniId}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      queryMalId > 0
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?filter[has]=resources&filter[site]=MyAnimeList&filter[external_id]=${queryMalId}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      searchTitle
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?q=${encodeURIComponent(searchTitle)}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      queryMalId > 0
        ? fetchAnimeThemes(queryMalId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const atCandidates = [atMal, atAniList, atTitle];
    const atMerged = atCandidates.reduce((best, cur) =>
      cur.openings.length + cur.endings.length > best.openings.length + best.endings.length
        ? cur
        : best
    );

    const jikanOps = (jikanRaw?.openings ?? []).map((raw, idx) =>
      parseJikanThemeLine(raw, 'OP', idx)
    );
    const jikanEds = (jikanRaw?.endings ?? []).map((raw, idx) =>
      parseJikanThemeLine(raw, 'ED', idx)
    );

    const mergeLists = (primary: AnimeThemeTrack[], secondary: AnimeThemeTrack[]) => {
      if (primary.length === 0) return secondary;
      if (secondary.length === 0) return primary;
      return primary.map((item) => {
        if (item.audioUrl) return item;
        const matched = secondary.find(
          (s) =>
            s.audioUrl &&
            (s.sequence === item.sequence ||
              s.title.toLowerCase() === item.title.toLowerCase())
        );
        return matched?.audioUrl ? {...item, audioUrl: matched.audioUrl} : item;
      });
    };

    return {
      openings:
        atMerged.openings.length >= jikanOps.length
          ? mergeLists(atMerged.openings, jikanOps)
          : mergeLists(jikanOps, atMerged.openings),
      endings:
        atMerged.endings.length >= jikanEds.length
          ? mergeLists(atMerged.endings, jikanEds)
          : mergeLists(jikanEds, atMerged.endings),
    };
  };

  let result = await loadForPair(safeAniListId, safeMalId, candidateTitles[0]);

  // Try alternate romaji/english titles before stripping split-cour suffix
  if (result.openings.length === 0 && result.endings.length === 0) {
    for (const alt of candidateTitles.slice(1, 3)) {
      const altMalId = safeMalId || (await resolveMalIdByTitle(alt)) || 0;
      const altRes = await loadForPair(0, altMalId, alt);
      if (altRes.openings.length > 0 || altRes.endings.length > 0) {
        result = altRes;
        break;
      }
    }
  }

  // Split-cour / Stage / Part fallback: retry with stripped base franchise title when 0 themes matched
  if (result.openings.length === 0 && result.endings.length === 0 && candidateTitles[0]) {
    const baseTitle = stripSplitCourSuffix(candidateTitles[0]);
    if (baseTitle && baseTitle.toLowerCase() !== candidateTitles[0].toLowerCase()) {
      const baseMalId = (await resolveMalIdByTitle(baseTitle)) ?? 0;
      result = await loadForPair(0, baseMalId, baseTitle);
    }
  }

  if (result.openings.length > 0 || result.endings.length > 0) {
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
