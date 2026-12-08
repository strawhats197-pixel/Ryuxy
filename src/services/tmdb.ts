import {apiUrl, getStoredCinemaKeys} from './appMeta';
import {SWR_DEFAULT_TTL_MS, swrFetch} from './swrCache';
import {AnimeMedia, CountryCode, MediaFormat, MediaStatus, MediaType} from '../types/anime';

function isTmdbAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as {name?: unknown}).name || '') : '';
  const msg = 'message' in err ? String((err as {message?: unknown}).message || '') : '';
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /signal is aborted|the user aborted a request|timed out/i.test(msg)
  );
}

function buildTmdbSignal(externalSignal?: AbortSignal, timeoutMs = 9500): AbortSignal {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSig;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([externalSignal, timeoutSig]);
  }
  return externalSignal;
}

import {isCinemaMedia, TMDB_MOVIE_OFFSET} from './mediaUtils';
export {isCinemaMedia, TMDB_MOVIE_OFFSET};
export const TMDB_TV_OFFSET = 200_000_000;
export const TVMAZE_SHOW_OFFSET = 300_000_000;
export const IMDB_MOVIE_OFFSET = 1_000_000_000;
export const IMDB_TV_OFFSET = 2_000_000_000;

export type CinemaSourceKind = 'tmdb' | 'tvmaze' | 'imdb';

export function toTmdbMovieId(tmdbId: number): number {
  return TMDB_MOVIE_OFFSET + Math.abs(Math.round(tmdbId));
}

export function toTmdbTvId(tmdbId: number): number {
  return TMDB_TV_OFFSET + Math.abs(Math.round(tmdbId));
}

export function toTvMazeShowId(showId: number): number {
  return TVMAZE_SHOW_OFFSET + Math.abs(Math.round(showId));
}

export function toImdbNumericId(imdbId: string, kind: 'movie' | 'tv'): number {
  const num = parseInt(imdbId.replace(/^tt/i, ''), 10) || 1;
  return (kind === 'tv' ? IMDB_TV_OFFSET : IMDB_MOVIE_OFFSET) + Math.abs(Math.round(num));
}

export function parseCinemaId(id: number): {
  kind: 'movie' | 'tv';
  source: CinemaSourceKind;
  rawId: number;
  tmdbId: number;
  imdbId?: string;
} | null {
  if (!Number.isFinite(id) || id < TMDB_MOVIE_OFFSET) return null;
  if (id >= IMDB_TV_OFFSET) {
    const rawId = id - IMDB_TV_OFFSET;
    return {
      kind: 'tv',
      source: 'imdb',
      rawId,
      tmdbId: rawId,
      imdbId: `tt${String(rawId).padStart(7, '0')}`,
    };
  }
  if (id >= IMDB_MOVIE_OFFSET) {
    const rawId = id - IMDB_MOVIE_OFFSET;
    return {
      kind: 'movie',
      source: 'imdb',
      rawId,
      tmdbId: rawId,
      imdbId: `tt${String(rawId).padStart(7, '0')}`,
    };
  }
  if (id >= TVMAZE_SHOW_OFFSET) {
    const rawId = id - TVMAZE_SHOW_OFFSET;
    return {kind: 'tv', source: 'tvmaze', rawId, tmdbId: rawId};
  }
  if (id >= TMDB_TV_OFFSET) {
    const rawId = id - TMDB_TV_OFFSET;
    return {kind: 'tv', source: 'tmdb', rawId, tmdbId: rawId};
  }
  const rawId = id - TMDB_MOVIE_OFFSET;
  return {kind: 'movie', source: 'tmdb', rawId, tmdbId: rawId};
}

export const TMDB_GENRES: {id: number; name: string}[] = [
  {id: 28, name: 'Action'},
  {id: 12, name: 'Adventure'},
  {id: 16, name: 'Animation'},
  {id: 35, name: 'Comedy'},
  {id: 80, name: 'Crime'},
  {id: 18, name: 'Drama'},
  {id: 14, name: 'Fantasy'},
  {id: 27, name: 'Horror'},
  {id: 9648, name: 'Mystery'},
  {id: 10749, name: 'Romance'},
  {id: 878, name: 'Sci-Fi'},
  {id: 53, name: 'Thriller'},
];

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10765: 'Sci-Fi & Fantasy',
  10759: 'Action & Adventure',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

export interface RawTmdbResult {
  id: number;
  internal_source?: CinemaSourceKind;
  media_type?: 'movie' | 'tv';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  popularity?: number;
  release_date?: string;
  first_air_date?: string;
  origin_country?: string[];
  original_language?: string;
  genre_ids?: number[];
  genres?: {id: number; name: string}[];
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_episodes?: number | null;
  number_of_seasons?: number | null;
  status?: string;
  imdb_id?: string | null;
  external_ids?: {imdb_id?: string | null};
  seasons?: {
    season_number: number;
    name: string;
    episode_count: number;
    air_date?: string | null;
    poster_path?: string | null;
  }[];
  videos?: {
    results?: {key?: string; name?: string; site?: string; type?: string}[];
  };
  belongs_to_collection?: {
    id: number;
    name?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
  } | null;
  budget?: number | null;
  revenue?: number | null;
  production_companies?: {id?: number; name?: string}[];
  created_by?: {id?: number; name?: string}[];
  credits?: {
    cast?: {
      id?: number;
      name?: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
    }[];
    crew?: {
      id?: number;
      name?: string;
      job?: string;
      department?: string;
    }[];
  };
  release_dates?: {
    results?: {
      iso_3166_1?: string;
      release_dates?: {certification?: string; type?: number}[];
    }[];
  };
  content_ratings?: {
    results?: {iso_3166_1?: string; rating?: string}[];
  };
  recommendations?: {results?: RawTmdbResult[]};
  similar?: {results?: RawTmdbResult[]};
}

function resolveCinemaImageUrl(pathOrUrl?: string | null, tmdbSize = 'w500'): string | null {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `https://image.tmdb.org/t/p/${tmdbSize}${pathOrUrl}`;
}

function mapCountry(countries?: string[], lang?: string): CountryCode | null {
  const c = (countries?.[0] || '').toUpperCase();
  if (c === 'KR' || lang === 'ko') return 'KR';
  if (c === 'JP' || lang === 'ja') return 'JP';
  if (c === 'CN' || lang === 'zh') return 'CN';
  if (c === 'TW') return 'TW';
  return null;
}

function mapTmdbStatus(status?: string, isMovie?: boolean): MediaStatus {
  const s = (status || '').toLowerCase();
  if (s.includes('returning') || s.includes('production')) return 'RELEASING';
  if (s.includes('planned') || s.includes('rumored')) return 'NOT_YET_RELEASED';
  if (s.includes('canceled') || s.includes('cancelled')) return 'CANCELLED';
  if (s.includes('ended') || s.includes('released') || isMovie) return 'FINISHED';
  return 'FINISHED';
}

export function normalizeTmdbToAnimeMedia(raw: RawTmdbResult, forcedKind?: 'movie' | 'tv'): AnimeMedia {
  const kind: 'movie' | 'tv' = forcedKind || (raw.media_type === 'tv' || raw.name ? 'tv' : 'movie');
  const source: CinemaSourceKind = raw.internal_source || 'tmdb';
  const imdbId = raw.imdb_id || raw.external_ids?.imdb_id || null;

  let internalId: number;
  if (source === 'tvmaze') {
    internalId = toTvMazeShowId(raw.id);
  } else if (source === 'imdb') {
    internalId = imdbId
      ? toImdbNumericId(imdbId, kind)
      : (kind === 'tv' ? IMDB_TV_OFFSET : IMDB_MOVIE_OFFSET) + Math.abs(Math.round(raw.id));
  } else {
    internalId = kind === 'movie' ? toTmdbMovieId(raw.id) : toTmdbTvId(raw.id);
  }

  const format: MediaFormat = kind === 'movie' ? 'MOVIE' : 'TV';
  const titleText = (raw.title || raw.name || raw.original_title || raw.original_name || 'Untitled').trim();
  const originalTitle = (raw.original_title || raw.original_name || '').trim() || null;
  const posterSource = raw.poster_path || raw.backdrop_path || null;
  const posterCard = resolveCinemaImageUrl(posterSource, 'w342');
  const posterLarge = resolveCinemaImageUrl(posterSource, 'w500');
  const backdrop = resolveCinemaImageUrl(raw.backdrop_path || raw.poster_path, 'w1280');
  const dateStr = raw.release_date || raw.first_air_date || '';
  const year = dateStr ? Number(dateStr.slice(0, 4)) || null : null;
  const month = dateStr && dateStr.length >= 7 ? Number(dateStr.slice(5, 7)) || null : null;
  const day = dateStr && dateStr.length >= 10 ? Number(dateStr.slice(8, 10)) || null : null;

  const genres = raw.genres?.length
    ? raw.genres.map((g) => g.name)
    : (raw.genre_ids ?? []).map((id) => TMDB_GENRE_MAP[id]).filter(Boolean);

  const allYoutubeVideos = (raw.videos?.results ?? []).filter(
    (v): v is {key: string; name?: string; site?: string; type?: string} =>
      v.site === 'YouTube' && Boolean(v.key)
  );
  const ytTrailer =
    allYoutubeVideos.find((v) => v.type === 'Trailer') ||
    allYoutubeVideos.find((v) => v.type === 'Teaser') ||
    allYoutubeVideos[0];

  const cinemaTrailers = allYoutubeVideos
    .filter((v) => v.type === 'Trailer' || v.type === 'Teaser' || v.type === 'Clip')
    .slice(0, 10)
    .map((v) => ({
      key: v.key,
      name: (v.name || v.type || 'Trailer').trim(),
      type: v.type || 'Trailer',
      thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(v.key)}/hqdefault.jpg`,
    }));

  // Resolve age certification (US preferred, fallback first non-empty region)
  let certification: string | null = null;
  if (kind === 'movie' && Array.isArray(raw.release_dates?.results)) {
    const usEntry = raw.release_dates.results.find((r) => r.iso_3166_1 === 'US');
    const pickCert = (entry?: {release_dates?: {certification?: string}[]}) =>
      entry?.release_dates?.find((rd) => Boolean(rd.certification?.trim()))?.certification?.trim() ||
      null;
    certification =
      pickCert(usEntry) ||
      raw.release_dates.results.map(pickCert).find((c): c is string => Boolean(c)) ||
      null;
  } else if (kind === 'tv' && Array.isArray(raw.content_ratings?.results)) {
    const usRating = raw.content_ratings.results.find(
      (r) => r.iso_3166_1 === 'US' && Boolean(r.rating?.trim())
    );
    certification =
      usRating?.rating?.trim() ||
      raw.content_ratings.results.find((r) => Boolean(r.rating?.trim()))?.rating?.trim() ||
      null;
  }

  // Resolve Director (movie) or Creator / Showrunner (TV)
  let directorOrCreator: string | null = null;
  if (kind === 'tv' && Array.isArray(raw.created_by) && raw.created_by.length > 0) {
    directorOrCreator = raw.created_by
      .map((c) => c.name?.trim())
      .filter((n): n is string => Boolean(n))
      .slice(0, 2)
      .join(', ') || null;
  }
  if (!directorOrCreator && Array.isArray(raw.credits?.crew)) {
    const directors = raw.credits.crew
      .filter((c) => c.job === 'Director' && Boolean(c.name?.trim()))
      .map((c) => c.name!.trim());
    if (directors.length > 0) {
      directorOrCreator = Array.from(new Set(directors)).slice(0, 2).join(', ');
    }
  }

  const castList = Array.isArray(raw.credits?.cast)
    ? raw.credits.cast
        .filter((c) => Boolean(c.name?.trim()))
        .slice(0, 15)
        .map((c, idx) => ({
          id: c.id ?? idx + 1,
          name: c.name!.trim(),
          character: (c.character || '').trim(),
          profileUrl: resolveCinemaImageUrl(c.profile_path, 'w185'),
        }))
    : [];

  const productionStudios = Array.isArray(raw.production_companies)
    ? raw.production_companies
        .map((p) => p.name?.trim())
        .filter((n): n is string => Boolean(n))
        .slice(0, 3)
    : [];

  const rawSimilarPool = [
    ...(raw.recommendations?.results ?? []),
    ...(raw.similar?.results ?? []),
  ];
  const seenSimilarIds = new Set<number>();
  const cinemaSimilar: AnimeMedia[] = [];
  for (const simRaw of rawSimilarPool) {
    if (!simRaw || !simRaw.id || seenSimilarIds.has(simRaw.id)) continue;
    seenSimilarIds.add(simRaw.id);
    const simNorm = normalizeTmdbToAnimeMedia(
      simRaw,
      simRaw.media_type === 'tv' || simRaw.media_type === 'movie' ? simRaw.media_type : kind
    );
    if (!isJapaneseAnimeMedia(simNorm)) {
      cinemaSimilar.push(simNorm);
    }
    if (cinemaSimilar.length >= 16) break;
  }

  const voteScore =
    typeof raw.vote_average === 'number' && raw.vote_average > 0
      ? Math.round(raw.vote_average * 10)
      : null;

  const runtime =
    kind === 'movie'
      ? raw.runtime ?? null
      : Array.isArray(raw.episode_run_time) && raw.episode_run_time.length > 0
      ? raw.episode_run_time[0]
      : null;

  const filteredSeasons = (raw.seasons ?? [])
    .filter((s) => s.season_number >= 1)
    .map((s) => ({
      seasonNumber: s.season_number,
      name: s.name || `Season ${s.season_number}`,
      episodeCount: s.episode_count || 0,
      airDate: s.air_date || null,
      posterPath: resolveCinemaImageUrl(s.poster_path, 'w342'),
    }));

  const voteRounded =
    typeof raw.vote_average === 'number' && raw.vote_average > 0
      ? Math.round(raw.vote_average * 10) / 10
      : null;

  return {
    id: internalId,
    idMal: null,
    tmdbId: source === 'tmdb' ? raw.id : null,
    cinemaKind: kind,
    imdbId,
    imdbRating: source === 'imdb' ? voteRounded : null,
    tmdbRating: voteRounded,
    ratingSource: source === 'imdb' && voteRounded ? 'imdb' : voteRounded ? 'tmdb' : null,
    type: 'CINEMA',
    countryOfOrigin: mapCountry(raw.origin_country, raw.original_language),
    title: {
      english: titleText,
      romaji: titleText,
      native: originalTitle,
    },
    coverImage: {
      large: posterCard,
      extraLarge: posterLarge,
      color: null,
    },
    bannerImage: backdrop,
    description: raw.overview || null,
    genres: genres.slice(0, 6),
    averageScore: voteScore,
    popularity: typeof raw.popularity === 'number' ? Math.round(raw.popularity * 100) : null,
    format,
    episodes: kind === 'movie' ? 1 : raw.number_of_episodes ?? null,
    seasonsCount: kind === 'tv' ? raw.number_of_seasons ?? (filteredSeasons.length || null) : null,
    runtimeMinutes: runtime,
    duration: runtime,
    status: mapTmdbStatus(raw.status, kind === 'movie'),
    startDate: {year, month, day},
    endDate: null,
    season: null,
    seasonYear: year,
    nextAiringEpisode: null,
    trailer: ytTrailer?.key
      ? {
          id: ytTrailer.key,
          site: 'youtube',
          thumbnail: null,
        }
      : null,
    cinemaSeasons: filteredSeasons.length > 0 ? filteredSeasons : undefined,
    cinemaCollection: raw.belongs_to_collection?.id
      ? {
          id: raw.belongs_to_collection.id,
          name: raw.belongs_to_collection.name || 'Collection',
          posterPath: resolveCinemaImageUrl(raw.belongs_to_collection.poster_path, 'w342'),
          backdropPath: resolveCinemaImageUrl(raw.belongs_to_collection.backdrop_path, 'w780'),
        }
      : null,
    releaseDateFull: dateStr || null,
    certification,
    budget: typeof raw.budget === 'number' && raw.budget > 0 ? raw.budget : null,
    revenue: typeof raw.revenue === 'number' && raw.revenue > 0 ? raw.revenue : null,
    productionStudios: productionStudios.length > 0 ? productionStudios : undefined,
    cinemaTrailers: cinemaTrailers.length > 0 ? cinemaTrailers : undefined,
    cinemaCredits:
      directorOrCreator || castList.length > 0
        ? {directorOrCreator, cast: castList}
        : null,
    cinemaSimilar: cinemaSimilar.length > 0 ? cinemaSimilar : undefined,
  };
}

interface TvMazeClientShow {
  id: number;
  name?: string;
  summary?: string | null;
  language?: string | null;
  genres?: string[];
  status?: string | null;
  runtime?: number | null;
  averageRuntime?: number | null;
  premiered?: string | null;
  weight?: number;
  rating?: {average?: number | null};
  network?: {name?: string | null; country?: {code?: string | null} | null} | null;
  webChannel?: {name?: string | null; country?: {code?: string | null} | null} | null;
  externals?: {imdb?: string | null} | null;
  image?: {medium?: string | null; original?: string | null} | null;
  _embedded?: {
    seasons?: {
      number?: number;
      name?: string;
      episodeOrder?: number | null;
      premiereDate?: string | null;
      image?: {medium?: string | null} | null;
    }[];
    episodes?: {season?: number}[];
    cast?: {
      person?: {
        id?: number;
        name?: string | null;
        image?: {medium?: string | null; original?: string | null} | null;
      } | null;
      character?: {name?: string | null} | null;
    }[];
    crew?: {
      type?: string | null;
      person?: {id?: number; name?: string | null} | null;
    }[];
  };
}

function tvMazeShowToRaw(show: TvMazeClientShow): RawTmdbResult {
  const cleanSummary = (show.summary || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const countryCode =
    show.network?.country?.code ||
    show.webChannel?.country?.code ||
    (show.language === 'Korean' ? 'KR' : show.language === 'Japanese' ? 'JP' : '');
  const langCode =
    show.language === 'Korean' ? 'ko' : show.language === 'Japanese' ? 'ja' : 'en';
  const seasons = (show._embedded?.seasons ?? []).filter((s) => (s.number ?? 0) >= 1);
  const episodes = show._embedded?.episodes ?? [];
  const networkName = (show.webChannel?.name || show.network?.name || '').trim();
  const castList = (show._embedded?.cast ?? [])
    .filter((c) => Boolean(c?.person?.name))
    .slice(0, 14)
    .map((c, idx) => ({
      id: c.person?.id || idx + 1,
      name: c.person?.name || 'Actor',
      character: c.character?.name || 'Cast',
      profile_path: c.person?.image?.medium || c.person?.image?.original || null,
    }));
  const crewList = (show._embedded?.crew ?? [])
    .filter((c) => Boolean(c?.person?.name))
    .map((c, idx) => ({
      id: c.person?.id || idx + 1,
      name: c.person?.name || '',
      job: c.type || 'Creator',
    }));
  const creatorCandidates = crewList.filter((c) =>
    /creator|showrunner|director|executive producer/i.test(c.job)
  );

  return {
    id: show.id,
    internal_source: 'tvmaze',
    media_type: 'tv',
    name: show.name || 'Untitled',
    original_name: show.name || 'Untitled',
    overview: cleanSummary,
    poster_path: show.image?.medium || show.image?.original || null,
    backdrop_path: show.image?.original || show.image?.medium || null,
    vote_average: typeof show.rating?.average === 'number' ? show.rating.average : 0,
    popularity: typeof show.weight === 'number' ? show.weight : 50,
    first_air_date: show.premiered || '',
    origin_country: countryCode ? [countryCode] : [],
    original_language: langCode,
    genres: (show.genres ?? []).map((g, idx) => ({id: idx + 1, name: g})),
    episode_run_time:
      show.averageRuntime || show.runtime ? [Number(show.averageRuntime || show.runtime)] : [],
    number_of_episodes: episodes.length > 0 ? episodes.length : null,
    number_of_seasons: seasons.length > 0 ? seasons.length : null,
    status: show.status === 'Running' ? 'Returning Series' : 'Ended',
    imdb_id: show.externals?.imdb || null,
    production_companies: networkName ? [{id: 1, name: networkName}] : [],
    created_by: creatorCandidates.slice(0, 3).map((c) => ({id: c.id, name: c.name})),
    credits: castList.length > 0 || crewList.length > 0 ? {cast: castList, crew: crewList} : undefined,
    seasons: seasons.map((s) => ({
      season_number: s.number ?? 1,
      name: s.name || `Season ${s.number ?? 1}`,
      episode_count:
        typeof s.episodeOrder === 'number' && s.episodeOrder > 0
          ? s.episodeOrder
          : episodes.filter((e) => e.season === s.number).length,
      air_date: s.premiereDate || null,
      poster_path: s.image?.medium || null,
    })),
  };
}

async function fetchDirectClientFallback(params: {
  query?: string;
  kind?: 'all' | 'movie' | 'tv' | 'kdrama';
  genreId?: number | '';
  sort?: 'trending' | 'popular' | 'top_rated' | 'newest';
  page?: number;
}): Promise<AnimeMedia[]> {
  const {query = '', kind = 'all', genreId = '', sort = 'popular', page = 1} = params;
  const genreName = genreId ? TMDB_GENRE_MAP[genreId] || '' : '';
  const items: AnimeMedia[] = [];

  if (query.trim()) {
    const clean = query.trim();
    const firstChar = clean.toLowerCase().replace(/[^a-z0-9]/g, '').charAt(0) || 'x';
    const [imdbRes, tvRes, movieRes] = await Promise.allSettled([
      fetch(
        `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(firstChar)}/${encodeURIComponent(
          clean
        )}.json`,
        {signal: AbortSignal.timeout(6000)}
      )
        .then((r) =>
          r.ok
            ? (r.json() as Promise<{
                d?: {
                  id: string;
                  l?: string;
                  qid?: string;
                  s?: string;
                  y?: number;
                  i?: {imageUrl?: string};
                }[];
              }>)
            : {d: []}
        )
        .then((json) =>
          (json.d ?? [])
            .filter((row) => {
              if (!row?.id) return false;
              const qid = (row.qid || '').toLowerCase();
              if (kind === 'movie') return qid === 'movie' || qid === 'tvmovie';
              if (kind === 'tv' || kind === 'kdrama') {
                return qid === 'tvseries' || qid === 'tvminiseries';
              }
              return (
                qid === 'movie' ||
                qid === 'tvmovie' ||
                qid === 'tvseries' ||
                qid === 'tvminiseries'
              );
            })
            .map((row) => {
              const isTv = row.qid === 'tvseries' || row.qid === 'tvminiseries';
              const poster = row.i?.imageUrl
                ? row.i.imageUrl.replace(/_V1_\..*$/, '_V1_SX500.jpg')
                : null;
              return normalizeTmdbToAnimeMedia(
                {
                  id: parseInt(row.id.replace(/^tt/i, ''), 10) || 1,
                  internal_source: 'imdb',
                  media_type: isTv ? 'tv' : 'movie',
                  title: isTv ? undefined : row.l || 'Untitled',
                  name: isTv ? row.l || 'Untitled' : undefined,
                  overview: row.s || '',
                  poster_path: poster,
                  backdrop_path: poster,
                  release_date: !isTv && row.y ? `${row.y}-01-01` : '',
                  first_air_date: isTv && row.y ? `${row.y}-01-01` : '',
                  imdb_id: row.id,
                },
                isTv ? 'tv' : 'movie'
              );
            })
        ),
      kind === 'movie'
        ? Promise.resolve([] as AnimeMedia[])
        : fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(clean)}`, {
            signal: AbortSignal.timeout(6000),
          })
            .then((r) => (r.ok ? (r.json() as Promise<{show: TvMazeClientShow}[]>) : []))
            .then((rows) =>
              rows
                .filter((row) => row.show && (row.show.image?.medium || row.show.image?.original))
                .map((row) => normalizeTmdbToAnimeMedia(tvMazeShowToRaw(row.show), 'tv'))
            ),
      kind === 'tv' || kind === 'kdrama'
        ? Promise.resolve([] as AnimeMedia[])
        : fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(
              clean
            )}&media=movie&entity=movie&limit=18`,
            {signal: AbortSignal.timeout(6000)}
          )
            .then((r) =>
              r.ok
                ? (r.json() as Promise<{
                    results?: {
                      trackId: number;
                      trackName?: string;
                      longDescription?: string;
                      shortDescription?: string;
                      artworkUrl100?: string;
                      releaseDate?: string;
                      primaryGenreName?: string;
                      trackTimeMillis?: number;
                    }[];
                  }>)
                : {results: []}
            )
            .then((json) =>
              (json.results ?? []).map((m) => {
                const art = m.artworkUrl100
                  ? m.artworkUrl100.replace('100x100bb', '600x900bb')
                  : null;
                return normalizeTmdbToAnimeMedia(
                  {
                    id: m.trackId,
                    internal_source: 'imdb',
                    media_type: 'movie',
                    title: m.trackName || 'Untitled',
                    overview: m.longDescription || m.shortDescription || '',
                    poster_path: art,
                    backdrop_path: art,
                    release_date: (m.releaseDate || '').slice(0, 10),
                    genres: m.primaryGenreName ? [{id: 1, name: m.primaryGenreName}] : [],
                    runtime: m.trackTimeMillis ? Math.round(m.trackTimeMillis / 60000) : null,
                  },
                  'movie'
                );
              })
            ),
    ]);

    if (tvRes.status === 'fulfilled') items.push(...tvRes.value);
    if (imdbRes.status === 'fulfilled') items.push(...imdbRes.value);
    if (movieRes.status === 'fulfilled') items.push(...movieRes.value);
    const seenKeys = new Set<string>();
    const deduped = items.filter((item) => {
      const titleKey = (item.title.english || item.title.romaji || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const key = item.imdbId ? `imdb:${item.imdbId}` : `${item.cinemaKind || ''}:${titleKey}:${item.seasonYear || ''}`;
      if (!titleKey || seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });
    const normQuery = clean.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const ranked = [...deduped].sort((a, b) => {
      const score = (item: AnimeMedia): number => {
        const normT = (item.title.english || item.title.romaji || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
        let s = 0;
        if (normT === normQuery) s += 1000;
        else if (normT.startsWith(normQuery)) s += 550;
        else if (normT.includes(normQuery)) s += 250;
        if (normQuery.includes(':') && item.format === 'MOVIE') s += 140;
        if ((item.seasonYear || 0) >= 2024 && normT.includes(normQuery)) s += 90;
        if (item.coverImage?.large) s += 50;
        return s;
      };
      return score(b) - score(a);
    });
    if (kind === 'kdrama') {
      return ranked.filter((i) => i.countryOfOrigin === 'KR');
    }
    if (ranked.length > 0) {
      return ranked.slice(0, 32);
    }
    // Check known client studio fallback if direct title search yielded nothing
    const clientStudio = matchClientCinemaStudio(clean);
    if (clientStudio) {
      return fetchClientStudioSamples(clientStudio, kind);
    }
    return [];
  }

  // Catalog browse fallback (TVmaze + iTunes RSS)
  const tvPromise =
    kind === 'movie'
      ? Promise.resolve([] as AnimeMedia[])
      : kind === 'kdrama'
      ? Promise.allSettled(
          ['Squid Game', 'Vincenzo', 'The Glory', 'All of Us Are Dead', 'Queen of Tears', 'Kingdom', 'Moving', 'Crash Landing on You'].map(
            (title) =>
              fetch(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`, {
                signal: AbortSignal.timeout(5000),
              }).then((r) => (r.ok ? (r.json() as Promise<TvMazeClientShow>) : null))
          )
        ).then((settled) =>
          settled
            .map((s) => (s.status === 'fulfilled' ? s.value : null))
            .filter((s): s is TvMazeClientShow => Boolean(s && s.id))
            .map((s) => normalizeTmdbToAnimeMedia(tvMazeShowToRaw(s), 'tv'))
        )
      : fetch(`https://api.tvmaze.com/shows?page=${Math.max(0, page - 1)}`, {
          signal: AbortSignal.timeout(6500),
        })
          .then((r) => (r.ok ? (r.json() as Promise<TvMazeClientShow[]>) : []))
          .then((rows) =>
            rows
              .filter((s) => Boolean(s.image?.medium || s.image?.original))
              .map((s) => normalizeTmdbToAnimeMedia(tvMazeShowToRaw(s), 'tv'))
          );

  const moviePromise =
    kind === 'tv' || kind === 'kdrama' || page > 1
      ? Promise.resolve([] as AnimeMedia[])
      : fetch('https://itunes.apple.com/us/rss/topmovies/limit=25/json', {
          signal: AbortSignal.timeout(6500),
        })
          .then((r) =>
            r.ok
              ? (r.json() as Promise<{
                  feed?: {
                    entry?: {
                      id?: {attributes?: {'im:id'?: string}};
                      'im:name'?: {label?: string};
                      summary?: {label?: string};
                      'im:image'?: {label?: string}[];
                      'im:releaseDate'?: {label?: string};
                      category?: {attributes?: {label?: string}};
                    }[];
                  };
                }>)
              : null
          )
          .then((json) =>
            (json?.feed?.entry ?? []).map((e, idx) => {
              const art = e['im:image']?.[e['im:image'].length - 1]?.label?.replace(/\d+x\d+bb/, '600x900bb') || null;
              const rawId = Number(e.id?.attributes?.['im:id']) || 500000 + idx;
              return normalizeTmdbToAnimeMedia(
                {
                  id: rawId,
                  internal_source: 'imdb',
                  media_type: 'movie',
                  title: e['im:name']?.label || 'Movie',
                  overview: e.summary?.label || '',
                  poster_path: art,
                  backdrop_path: art,
                  release_date: (e['im:releaseDate']?.label || '').slice(0, 10),
                  genres: e.category?.attributes?.label ? [{id: 1, name: e.category.attributes.label}] : [],
                },
                'movie'
              );
            })
          );

  const [tvItems, movieItems] = await Promise.all([tvPromise.catch(() => []), moviePromise.catch(() => [])]);
  let merged = [...movieItems, ...tvItems];
  if (genreName) {
    const gLower = genreName.toLowerCase();
    merged = merged.filter((m) => m.genres.some((g) => g.toLowerCase().includes(gLower)));
  }
  if (sort === 'top_rated') {
    merged.sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
  } else if (sort === 'newest') {
    merged.sort((a, b) => (b.seasonYear ?? 0) - (a.seasonYear ?? 0));
  }
  return merged.slice(0, 24);
}

const CLIENT_CINEMA_STUDIOS: {
  name: string;
  aliases: string[];
  titles: {title: string; kind: 'movie' | 'tv'}[];
}[] = [
  {
    name: 'Marvel Studios',
    aliases: ['marvel', 'marvel studios', 'mcu'],
    titles: [
      {title: 'Iron Man', kind: 'movie'},
      {title: 'Thor', kind: 'movie'},
      {title: 'Thor: Ragnarok', kind: 'movie'},
      {title: 'Avengers: Endgame', kind: 'movie'},
      {title: 'Guardians of the Galaxy', kind: 'movie'},
      {title: 'Black Panther', kind: 'movie'},
      {title: 'Loki', kind: 'tv'},
    ],
  },
  {
    name: 'DC Studios',
    aliases: ['dc', 'dc studios', 'dc comics'],
    titles: [
      {title: 'The Dark Knight', kind: 'movie'},
      {title: 'The Batman', kind: 'movie'},
      {title: 'Joker', kind: 'movie'},
      {title: 'Man of Steel', kind: 'movie'},
      {title: 'Wonder Woman', kind: 'movie'},
      {title: 'Peacemaker', kind: 'tv'},
    ],
  },
  {
    name: 'Pixar',
    aliases: ['pixar', 'pixar animation studios'],
    titles: [
      {title: 'Toy Story', kind: 'movie'},
      {title: 'Finding Nemo', kind: 'movie'},
      {title: 'Inside Out 2', kind: 'movie'},
      {title: 'Coco', kind: 'movie'},
      {title: 'Up', kind: 'movie'},
    ],
  },
  {
    name: 'Walt Disney Pictures',
    aliases: ['disney', 'walt disney', 'walt disney pictures'],
    titles: [
      {title: 'The Lion King', kind: 'movie'},
      {title: 'Moana', kind: 'movie'},
      {title: 'Frozen', kind: 'movie'},
      {title: 'Encanto', kind: 'movie'},
    ],
  },
  {
    name: 'A24',
    aliases: ['a24', 'a24 films'],
    titles: [
      {title: 'Everything Everywhere All at Once', kind: 'movie'},
      {title: 'Past Lives', kind: 'movie'},
      {title: 'Hereditary', kind: 'movie'},
      {title: 'Ex Machina', kind: 'movie'},
    ],
  },
  {
    name: 'Studio Ghibli',
    aliases: ['ghibli', 'studio ghibli'],
    titles: [
      {title: 'Spirited Away', kind: 'movie'},
      {title: 'Princess Mononoke', kind: 'movie'},
      {title: 'My Neighbor Totoro', kind: 'movie'},
      {title: 'Howl\'s Moving Castle', kind: 'movie'},
    ],
  },
  {
    name: 'Sony Pictures',
    aliases: ['sony', 'sony pictures', 'columbia pictures'],
    titles: [
      {title: 'Spider-Man: Across the Spider-Verse', kind: 'movie'},
      {title: 'Spider-Man: No Way Home', kind: 'movie'},
      {title: 'Venom', kind: 'movie'},
    ],
  },
  {
    name: 'HBO',
    aliases: ['hbo', 'max', 'hbo max'],
    titles: [
      {title: 'The Last of Us', kind: 'tv'},
      {title: 'House of the Dragon', kind: 'tv'},
      {title: 'Succession', kind: 'tv'},
      {title: 'Chernobyl', kind: 'tv'},
    ],
  },
  {
    name: 'Netflix',
    aliases: ['netflix', 'netflix originals'],
    titles: [
      {title: 'Stranger Things', kind: 'tv'},
      {title: 'Squid Game', kind: 'tv'},
      {title: 'Dark', kind: 'tv'},
      {title: 'Wednesday', kind: 'tv'},
    ],
  },
];

function matchClientCinemaStudio(raw: string) {
  const clean = raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return CLIENT_CINEMA_STUDIOS.find((s) => s.aliases.includes(clean)) ?? null;
}

async function fetchClientStudioSamples(
  studio: (typeof CLIENT_CINEMA_STUDIOS)[number],
  kind: 'all' | 'movie' | 'tv' | 'kdrama'
): Promise<AnimeMedia[]> {
  const wanted = studio.titles.filter((t) =>
    kind === 'movie' ? t.kind === 'movie' : kind === 'tv' || kind === 'kdrama' ? t.kind === 'tv' : true
  );
  const settled = await Promise.all(
    wanted.slice(0, 8).map(async (entry) => {
      if (entry.kind === 'tv') {
        try {
          const r = await fetch(
            `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(entry.title)}`,
            {signal: AbortSignal.timeout(4500)}
          );
          if (r.ok) {
            const show = (await r.json()) as TvMazeClientShow;
            if (show?.id) return normalizeTmdbToAnimeMedia(tvMazeShowToRaw(show), 'tv');
          }
        } catch {
          // ignore
        }
      }
      try {
        const r = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(
            entry.title
          )}&media=movie&entity=movie&limit=2`,
          {signal: AbortSignal.timeout(4500)}
        );
        if (r.ok) {
          const json = (await r.json()) as {results?: Record<string, unknown>[]};
          const m = json.results?.[0];
          if (m?.trackName) {
            const art = typeof m.artworkUrl100 === 'string'
              ? m.artworkUrl100.replace('100x100bb', '600x900bb')
              : null;
            return normalizeTmdbToAnimeMedia(
              {
                id: Number(m.trackId) || 1,
                internal_source: 'imdb',
                media_type: 'movie',
                title: String(m.trackName),
                overview: String(m.longDescription || m.shortDescription || ''),
                poster_path: art,
                backdrop_path: art,
                release_date: typeof m.releaseDate === 'string' ? m.releaseDate.slice(0, 10) : '',
                genres: m.primaryGenreName ? [{id: 1, name: String(m.primaryGenreName)}] : [],
              },
              'movie'
            );
          }
        }
      } catch {
        // ignore
      }
      return null;
    })
  );
  return settled.filter((x): x is AnimeMedia => Boolean(x));
}

function isJapaneseAnimeMedia(m: AnimeMedia): boolean {
  const isJp = m.countryOfOrigin === 'JP';
  const hasAnim = m.genres.some((g) => g.toLowerCase() === 'animation');
  return isJp && hasAnim;
}

function filterOutJapaneseAnimeMedia(list: AnimeMedia[], keepStudio?: string): AnimeMedia[] {
  if (keepStudio === 'Studio Ghibli') return list;
  return list.filter((m) => !isJapaneseAnimeMedia(m));
}

function getCinemaKeyHeaders(): HeadersInit | undefined {
  const keys = getStoredCinemaKeys();
  const headers: Record<string, string> = {};
  if (keys.tmdbKey) headers['x-tmdb-api-key'] = keys.tmdbKey;
  if (keys.omdbKey) headers['x-omdb-api-key'] = keys.omdbKey;
  return Object.keys(headers).length > 0 ? headers : undefined;
}

export async function fetchTrendingCinema(
  kind: 'all' | 'movie' | 'tv' = 'all',
  page = 1,
  signal?: AbortSignal,
  onUpdate?: (res: {items: AnimeMedia[]; error?: string}) => void
): Promise<{items: AnimeMedia[]; error?: string}> {
  const swrKey = `tmdb:trending:${kind}:${page}`;
  return swrFetch<{items: AnimeMedia[]; error?: string}>(
    swrKey,
    async (sig) => {
      try {
        const res = await fetch(
          apiUrl(`/api/tmdb/trending?kind=${encodeURIComponent(kind)}&page=${page}`),
          {headers: getCinemaKeyHeaders(), signal: buildTmdbSignal(sig, 9000)}
        );
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            error?: string;
            results?: RawTmdbResult[];
          };
          if (json.ok && (json.results?.length ?? 0) > 0) {
            const forced = kind === 'all' ? undefined : kind;
            return {
              items: filterOutJapaneseAnimeMedia(
                (json.results ?? []).map((r) => normalizeTmdbToAnimeMedia(r, forced))
              ),
            };
          }
        }
      } catch (err) {
        if (sig?.aborted) throw err;
        // Fallback to direct public APIs below
      }

      try {
        const fallbackItems = await fetchDirectClientFallback({
          kind: kind === 'all' ? 'all' : kind,
          sort: 'trending',
          page,
        });
        return {items: filterOutJapaneseAnimeMedia(fallbackItems)};
      } catch (err) {
        if (sig?.aborted) throw err;
        return {
          items: [],
          error: isTmdbAbortLikeError(err)
            ? 'Cinema catalog timed out. Please try again.'
            : err instanceof Error
            ? err.message
            : 'Unable to fetch trending cinema.',
        };
      }
    },
    {signal, ttlMs: SWR_DEFAULT_TTL_MS, onUpdate}
  );
}

export async function searchCinema(params: {
  query?: string;
  kind?: 'all' | 'movie' | 'tv' | 'kdrama';
  genreId?: number | '';
  sort?: 'trending' | 'popular' | 'top_rated' | 'newest';
  page?: number;
  signal?: AbortSignal;
  onUpdate?: (res: {items: AnimeMedia[]; matchedStudio?: string; error?: string}) => void;
}): Promise<{items: AnimeMedia[]; matchedStudio?: string; error?: string}> {
  const {query = '', kind = 'all', genreId = '', sort = 'popular', page = 1, signal, onUpdate} = params;
  const swrKey = `tmdb:search:v2:${query.trim().toLowerCase()}:${kind}:${genreId}:${sort}:${page}`;
  const clientMatchedStudio = query.trim() ? matchClientCinemaStudio(query.trim())?.name : undefined;

  return swrFetch<{items: AnimeMedia[]; matchedStudio?: string; error?: string}>(
    swrKey,
    async (sig) => {
      try {
        if (query.trim()) {
          const qs = new URLSearchParams({
            q: query.trim(),
            kind: kind === 'kdrama' ? 'tv' : kind,
            page: String(page),
          });
          const res = await fetch(apiUrl(`/api/tmdb/search?${qs.toString()}`), {
            headers: getCinemaKeyHeaders(),
            signal: buildTmdbSignal(sig, 9000),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              ok?: boolean;
              error?: string;
              matchedStudio?: string;
              results?: RawTmdbResult[];
            };
            if (json.ok && Array.isArray(json.results)) {
              const matchedStudio = json.matchedStudio || clientMatchedStudio;
              let items = filterOutJapaneseAnimeMedia(
                json.results.map((r) =>
                  normalizeTmdbToAnimeMedia(
                    r,
                    kind === 'movie' ? 'movie' : kind === 'tv' || kind === 'kdrama' ? 'tv' : undefined
                  )
                ),
                matchedStudio
              );
              if (kind === 'kdrama') {
                items = items.filter((i) => i.countryOfOrigin === 'KR');
              }
              if (page === 1 && items.length < 5 && !sig?.aborted && !matchedStudio) {
                const extraFallback = filterOutJapaneseAnimeMedia(
                  await fetchDirectClientFallback(params).catch(() => []),
                  matchedStudio
                );
                const seenIds = new Set(items.map((i) => i.id));
                const seenTitles = new Set(
                  items.map(
                    (i) =>
                      `${(i.title.english || i.title.romaji || '')
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, '')}:${i.seasonYear || ''}`
                  )
                );
                for (const extra of extraFallback) {
                  const titleKey = `${(extra.title.english || extra.title.romaji || '')
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '')}:${extra.seasonYear || ''}`;
                  if (seenIds.has(extra.id) || seenTitles.has(titleKey)) continue;
                  seenIds.add(extra.id);
                  seenTitles.add(titleKey);
                  items.push(extra);
                }
              }
              if (items.length > 0 || page > 1) {
                return {items, matchedStudio};
              }
            }
          }
        } else if (sort === 'trending' && kind !== 'kdrama' && !genreId) {
          return fetchTrendingCinema(kind === 'all' ? 'all' : kind, page, sig);
        } else {
          const qs = new URLSearchParams({
            kind,
            sort,
            page: String(page),
          });
          if (genreId) qs.set('genreId', String(genreId));
          const res = await fetch(apiUrl(`/api/tmdb/discover?${qs.toString()}`), {
            headers: getCinemaKeyHeaders(),
            signal: buildTmdbSignal(sig, 9000),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              ok?: boolean;
              error?: string;
              results?: RawTmdbResult[];
            };
            if (json.ok && (json.results?.length ?? 0) > 0) {
              const forced = kind === 'movie' ? 'movie' : kind === 'tv' || kind === 'kdrama' ? 'tv' : undefined;
              return {
                items: filterOutJapaneseAnimeMedia(
                  (json.results ?? []).map((r) => normalizeTmdbToAnimeMedia(r, forced))
                ),
              };
            }
          }
        }
      } catch (err) {
        if (sig?.aborted) throw err;
        // Fallback to direct public APIs below
      }

      try {
        const fallbackItems = await fetchDirectClientFallback(params);
        return {
          items: filterOutJapaneseAnimeMedia(fallbackItems, clientMatchedStudio),
          matchedStudio: fallbackItems.length > 0 ? clientMatchedStudio : undefined,
        };
      } catch (err) {
        if (sig?.aborted) throw err;
        return {
          items: [],
          error: isTmdbAbortLikeError(err)
            ? 'Cinema search timed out. Please try again.'
            : err instanceof Error
            ? err.message
            : 'Unable to search Cinema.',
        };
      }
    },
    {signal, ttlMs: SWR_DEFAULT_TTL_MS, onUpdate}
  );
}

const CINEMA_TMDB_TIMEOUT_MS = 2500;

interface PublicCinemaEnrichment {
  title?: string;
  description?: string;
  directorOrCreator?: string | null;
  cast?: {id: number; name: string; character: string; profileUrl: string | null}[];
  runtimeMinutes?: number | null;
  releaseDateFull?: string | null;
  genres?: string[];
  imdbId?: string | null;
  imdbRating?: number | null;
  coverImage?: string | null;
}

async function fetchCinemaPublicEnrichment(
  titleHint: string,
  kind: 'movie' | 'tv',
  imdbId?: string | null,
  externalSignal?: AbortSignal
): Promise<PublicCinemaEnrichment | null> {
  const cleanTitle = titleHint.replace(/\s*\(\d{4}\)\s*$/, '').trim();
  const validImdb = imdbId && /^tt\d{5,12}$/i.test(imdbId) ? imdbId : null;
  if (!cleanTitle && !validImdb) return null;

  const storedOmdbKey = (getStoredCinemaKeys().omdbKey || '').trim();

  const fetchOmdb = async (): Promise<Record<string, string> | null> => {
    try {
      const qs = new URLSearchParams();
      if (validImdb) qs.set('imdbId', validImdb);
      if (cleanTitle) qs.set('title', cleanTitle);
      const serverResp = await fetch(apiUrl(`/api/omdb/detail?${qs.toString()}`), {
        headers: getCinemaKeyHeaders(),
        signal: buildTmdbSignal(externalSignal, 3200),
      });
      if (serverResp.ok) {
        const json = (await serverResp.json()) as {
          ok?: boolean;
          detail?: Record<string, string>;
        };
        if (json.ok && json.detail && json.detail.Response === 'True') {
          return json.detail;
        }
      }
      if (storedOmdbKey) {
        const directUrl = validImdb
          ? `https://www.omdbapi.com/?i=${encodeURIComponent(validImdb)}&plot=full&apikey=${encodeURIComponent(storedOmdbKey)}`
          : `https://www.omdbapi.com/?t=${encodeURIComponent(cleanTitle)}&plot=full&apikey=${encodeURIComponent(storedOmdbKey)}`;
        const directResp = await fetch(directUrl, {
          signal: buildTmdbSignal(externalSignal, 3200),
        });
        if (directResp.ok) {
          const j = (await directResp.json()) as Record<string, string>;
          if (j.Response === 'True') return j;
        }
      }
    } catch {
      // ignore OMDb fallback error
    }
    return null;
  };

  const fetchItunes = async (): Promise<Record<string, unknown> | null> => {
    if (!cleanTitle) return null;
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTitle)}&media=${
        kind === 'tv' ? 'tvShow' : 'movie'
      }&limit=3`;
      const resp = await fetch(url, {signal: buildTmdbSignal(externalSignal, 3500)});
      if (!resp.ok) return null;
      const json = (await resp.json()) as {results?: Record<string, unknown>[]};
      const lower = cleanTitle.toLowerCase();
      return (
        (json.results ?? []).find((item) =>
          String(item.trackName || item.collectionName || '')
            .toLowerCase()
            .includes(lower)
        ) ||
        json.results?.[0] ||
        null
      );
    } catch {
      return null;
    }
  };

  const [omdbRes, itunesRes] = await Promise.allSettled([
    fetchOmdb(),
    fetchItunes(),
  ]);

  const omdb = omdbRes.status === 'fulfilled' ? omdbRes.value : null;
  const itunes = itunesRes.status === 'fulfilled' ? itunesRes.value : null;

  if (!omdb && !itunes) return null;

  const title =
    (omdb?.Title && omdb.Title !== 'N/A' ? omdb.Title : '') ||
    String(itunes?.trackName || itunes?.collectionName || '') ||
    cleanTitle;

  const description =
    (omdb?.Plot && omdb.Plot !== 'N/A' ? omdb.Plot : '') ||
    String(itunes?.longDescription || itunes?.shortDescription || itunes?.description || '');

  const directorOrCreator =
    omdb?.Director && omdb.Director !== 'N/A'
      ? omdb.Director
      : typeof itunes?.artistName === 'string' && itunes.artistName.trim()
      ? itunes.artistName.trim()
      : null;

  const cast =
    omdb?.Actors && omdb.Actors !== 'N/A'
      ? omdb.Actors.split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({
            id: idx + 1,
            name,
            character: 'Cast',
            profileUrl: null,
          }))
      : [];

  const omdbRuntime =
    omdb?.Runtime && omdb.Runtime !== 'N/A' ? parseInt(omdb.Runtime, 10) || null : null;
  const itunesRuntime =
    typeof itunes?.trackTimeMillis === 'number' && itunes.trackTimeMillis > 0
      ? Math.round(itunes.trackTimeMillis / 60000)
      : null;
  const runtimeMinutes = omdbRuntime ?? itunesRuntime;

  let releaseDateFull: string | null = null;
  if (omdb?.Released && omdb.Released !== 'N/A') {
    const parsedDate = new Date(omdb.Released);
    if (!Number.isNaN(parsedDate.getTime())) {
      releaseDateFull = parsedDate.toISOString().slice(0, 10);
    }
  } else if (typeof itunes?.releaseDate === 'string' && itunes.releaseDate.length >= 10) {
    releaseDateFull = itunes.releaseDate.slice(0, 10);
  }

  const genres =
    omdb?.Genre && omdb.Genre !== 'N/A'
      ? omdb.Genre.split(',').map((g) => g.trim()).filter(Boolean)
      : typeof itunes?.primaryGenreName === 'string' && itunes.primaryGenreName.trim()
      ? [itunes.primaryGenreName.trim()]
      : [];

  const imdbScoreRaw =
    omdb?.imdbRating && omdb.imdbRating !== 'N/A' ? Number(omdb.imdbRating) : NaN;
  const imdbRating = Number.isFinite(imdbScoreRaw) && imdbScoreRaw > 0
    ? Math.round(imdbScoreRaw * 10) / 10
    : null;

  const coverImage =
    (omdb?.Poster && omdb.Poster !== 'N/A' ? omdb.Poster : null) ||
    (typeof itunes?.artworkUrl100 === 'string'
      ? itunes.artworkUrl100.replace('100x100bb', '600x600bb')
      : null) ||
    null;

  return {
    title: title || undefined,
    description: description || undefined,
    directorOrCreator,
    cast,
    runtimeMinutes,
    releaseDateFull,
    genres,
    imdbId: (omdb?.imdbID && /^tt\d+/i.test(omdb.imdbID) ? omdb.imdbID : validImdb) || null,
    imdbRating,
    coverImage,
  };
}

function mergeCinemaEnrichment(
  base: AnimeMedia | null,
  enrichment: PublicCinemaEnrichment | null,
  internalId: number,
  kind: 'movie' | 'tv'
): AnimeMedia | null {
  if (!base && !enrichment) return null;
  if (!enrichment) return base;
  const format: MediaFormat = kind === 'movie' ? 'MOVIE' : 'TV';
  if (!base) {
    const year = enrichment.releaseDateFull
      ? Number(enrichment.releaseDateFull.slice(0, 4)) || null
      : null;
    return {
      id: internalId,
      idMal: null,
      type: 'CINEMA',
      countryOfOrigin: null,
      title: {
        romaji: enrichment.title || 'Untitled',
        english: enrichment.title || 'Untitled',
        native: null,
      },
      coverImage: {
        large: enrichment.coverImage ?? null,
        extraLarge: enrichment.coverImage ?? null,
        color: '#E11D48',
      },
      bannerImage: enrichment.coverImage ?? null,
      description: enrichment.description ?? null,
      genres: enrichment.genres ?? [],
      averageScore: enrichment.imdbRating ? Math.round(enrichment.imdbRating * 10) : null,
      popularity: null,
      format,
      episodes: kind === 'movie' ? 1 : null,
      duration: enrichment.runtimeMinutes ?? null,
      status: 'FINISHED',
      startDate: {year, month: null, day: null},
      endDate: null,
      season: null,
      seasonYear: year,
      nextAiringEpisode: null,
      trailer: null,
      tmdbId: parseCinemaId(internalId)?.tmdbId ?? null,
      cinemaKind: kind,
      imdbId: enrichment.imdbId ?? null,
      imdbRating: enrichment.imdbRating ?? null,
      ratingSource: enrichment.imdbRating ? 'imdb' : null,
      runtimeMinutes: enrichment.runtimeMinutes ?? null,
      releaseDateFull: enrichment.releaseDateFull ?? null,
      cinemaCredits: {
        directorOrCreator: enrichment.directorOrCreator ?? null,
        cast: enrichment.cast ?? [],
      },
    };
  }

  const existingCast = base.cinemaCredits?.cast ?? [];
  const mergedDirector = base.cinemaCredits?.directorOrCreator || enrichment.directorOrCreator || null;
  const mergedCast = existingCast.length > 0 ? existingCast : (enrichment.cast ?? []);
  const existingDesc = (base.description || '').trim();
  const enrichedDesc = (enrichment.description || '').trim();

  return {
    ...base,
    description:
      existingDesc.length >= 60 ? base.description : enrichedDesc || base.description,
    coverImage: {
      large: base.coverImage?.large || enrichment.coverImage || null,
      extraLarge: base.coverImage?.extraLarge || enrichment.coverImage || null,
      color: base.coverImage?.color || '#E11D48',
    },
    bannerImage: base.bannerImage || enrichment.coverImage || null,
    genres: base.genres?.length ? base.genres : (enrichment.genres ?? []),
    runtimeMinutes: base.runtimeMinutes ?? enrichment.runtimeMinutes ?? null,
    duration: base.duration ?? enrichment.runtimeMinutes ?? null,
    releaseDateFull: base.releaseDateFull || enrichment.releaseDateFull || null,
    imdbId: base.imdbId || enrichment.imdbId || null,
    imdbRating: base.imdbRating ?? enrichment.imdbRating ?? null,
    cinemaCredits: {
      directorOrCreator: mergedDirector,
      cast: mergedCast,
    },
  };
}

export async function fetchCinemaDetail(
  internalId: number,
  titleHint?: string,
  opts?: {signal?: AbortSignal; onUpdate?: (fresh: AnimeMedia) => void}
): Promise<AnimeMedia> {
  const parsed = parseCinemaId(internalId);
  if (!parsed) {
    throw new Error('Invalid Cinema ID');
  }

  const swrKey = `tmdb:detail_v3:${internalId}`;
  return swrFetch<AnimeMedia>(
    swrKey,
    async (sig) => {
      const qs = new URLSearchParams({source: parsed.source});
      if (parsed.imdbId) qs.set('imdbId', parsed.imdbId);
      if (titleHint?.trim()) qs.set('title', titleHint.trim());

      let detailMedia: AnimeMedia | null = null;
      try {
        const res = await fetch(
          apiUrl(`/api/tmdb/detail/${parsed.kind}/${parsed.rawId}?${qs.toString()}`),
          {
            headers: getCinemaKeyHeaders(),
            signal: buildTmdbSignal(sig, CINEMA_TMDB_TIMEOUT_MS),
          }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            error?: string;
            detail?: RawTmdbResult;
          };
          if (json.ok && json.detail) {
            const resolvedKind =
              json.detail.media_type === 'tv' || json.detail.media_type === 'movie'
                ? json.detail.media_type
                : parsed.kind;
            detailMedia = normalizeTmdbToAnimeMedia(json.detail, resolvedKind);
          }
        }
      } catch (err) {
        if ((err as {name?: string})?.name === 'AbortError' && sig?.aborted) throw err;
        // Timed out (2.5s) or ISP-blocked -> proceed immediately to public fallbacks
      }

      if (!detailMedia && parsed.source === 'tvmaze') {
        try {
          const resp = await fetch(
            `https://api.tvmaze.com/shows/${parsed.rawId}?embed[]=seasons&embed[]=episodes&embed[]=cast&embed[]=crew`,
            {signal: buildTmdbSignal(sig, 4500)}
          );
          if (resp.ok) {
            const show = (await resp.json()) as TvMazeClientShow;
            detailMedia = normalizeTmdbToAnimeMedia(tvMazeShowToRaw(show), 'tv');
          }
        } catch {
          // continue to public enrichment fallback
        }
      }

      const needsEnrichment =
        !detailMedia ||
        !(detailMedia.description && detailMedia.description.trim().length >= 60) ||
        !detailMedia.cinemaCredits?.directorOrCreator ||
        !(detailMedia.cinemaCredits?.cast && detailMedia.cinemaCredits.cast.length > 0) ||
        !detailMedia.runtimeMinutes;

      const effectiveTitle =
        titleHint?.trim() ||
        detailMedia?.title?.english ||
        detailMedia?.title?.romaji ||
        '';

      if (needsEnrichment && (effectiveTitle || detailMedia?.imdbId || parsed.imdbId)) {
        const enriched = await fetchCinemaPublicEnrichment(
          effectiveTitle,
          detailMedia?.cinemaKind ?? parsed.kind,
          detailMedia?.imdbId || parsed.imdbId,
          sig
        );
        detailMedia = mergeCinemaEnrichment(
          detailMedia,
          enriched,
          internalId,
          detailMedia?.cinemaKind ?? parsed.kind
        );
      }

      if (detailMedia) return detailMedia;
      throw new Error('Unable to load Cinema details.');
    },
    {signal: opts?.signal, ttlMs: SWR_DEFAULT_TTL_MS, onUpdate: opts?.onUpdate}
  );
}

export async function fetchCinemaCollection(collectionId: number): Promise<AnimeMedia[]> {
  if (!Number.isFinite(collectionId) || collectionId <= 0) return [];
  const swrKey = `tmdb:collection:${Math.round(collectionId)}`;
  return swrFetch<AnimeMedia[]>(
    swrKey,
    async (sig) => {
      try {
        const res = await fetch(apiUrl(`/api/tmdb/collection/${Math.round(collectionId)}`), {
          headers: getCinemaKeyHeaders(),
          signal: buildTmdbSignal(sig, 7000),
        });
        if (!res.ok) return [];
        const json = (await res.json()) as {ok?: boolean; parts?: RawTmdbResult[]};
        if (!json.ok || !Array.isArray(json.parts)) return [];
        return filterOutJapaneseAnimeMedia(
          json.parts.map((p) => normalizeTmdbToAnimeMedia(p, 'movie'))
        );
      } catch {
        return [];
      }
    },
    {ttlMs: SWR_DEFAULT_TTL_MS}
  );
}

export async function fetchCinemaCreditWorks(params: {
  kind: 'person' | 'company';
  id?: number;
  name: string;
}): Promise<AnimeMedia[]> {
  const cleanName = params.name.trim();
  if (!cleanName && !params.id) return [];
  const swrKey = `tmdb:credit_works:${params.kind}:${params.id || cleanName.toLowerCase()}`;
  return swrFetch<AnimeMedia[]>(
    swrKey,
    async (sig) => {
      try {
        const qs = new URLSearchParams({kind: params.kind, name: cleanName});
        if (params.id && params.id > 0) qs.set('id', String(Math.round(params.id)));
        const res = await fetch(apiUrl(`/api/tmdb/credit-works?${qs.toString()}`), {
          headers: getCinemaKeyHeaders(),
          signal: buildTmdbSignal(sig, 7500),
        });
        if (res.ok) {
          const json = (await res.json()) as {ok?: boolean; results?: RawTmdbResult[]};
          if (json.ok && Array.isArray(json.results) && json.results.length > 0) {
            return filterOutJapaneseAnimeMedia(
              json.results.map((r) =>
                normalizeTmdbToAnimeMedia(r, r.media_type === 'tv' ? 'tv' : 'movie')
              )
            );
          }
        }
      } catch {
        // fall through to studio client sample fallback
      }
      if (params.kind === 'company' && cleanName) {
        const studio = matchClientCinemaStudio(cleanName);
        if (studio) {
          return fetchClientStudioSamples(studio, 'all');
        }
      }
      return [];
    },
    {ttlMs: SWR_DEFAULT_TTL_MS}
  );
}

export async function fetchCinemaRecommendations(
  kind: 'movie' | 'tv',
  tmdbId: number
): Promise<AnimeMedia[]> {
  if (!Number.isFinite(tmdbId) || tmdbId <= 0) return [];
  const swrKey = `tmdb:recs:${kind}:${Math.round(tmdbId)}`;
  return swrFetch<AnimeMedia[]>(
    swrKey,
    async (sig) => {
      try {
        const res = await fetch(
          apiUrl(`/api/tmdb/recommendations/${kind}/${Math.round(tmdbId)}`),
          {
            headers: getCinemaKeyHeaders(),
            signal: buildTmdbSignal(sig, 7000),
          }
        );
        if (!res.ok) return [];
        const json = (await res.json()) as {ok?: boolean; results?: RawTmdbResult[]};
        if (!json.ok || !Array.isArray(json.results)) return [];
        return filterOutJapaneseAnimeMedia(
          json.results.map((r) =>
            normalizeTmdbToAnimeMedia(
              r,
              r.media_type === 'tv' || r.media_type === 'movie' ? r.media_type : kind
            )
          )
        );
      } catch {
        return [];
      }
    },
    {ttlMs: SWR_DEFAULT_TTL_MS}
  );
}
