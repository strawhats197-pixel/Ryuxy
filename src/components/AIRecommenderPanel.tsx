import React, {useEffect, useRef, useState} from 'react';
import {ArrowRight, Clapperboard, Loader2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {searchAnime, searchManga} from '../services/anilist';
import {AIRecommendation, fetchAiRecommendations} from '../services/appMeta';
import {searchCinema} from '../services/tmdb';
import {AnimeMedia, MediaType} from '../types/anime';

interface AIRecommenderPanelProps {
  defaultType?: MediaType;
  onSelectMedia?: (media: AnimeMedia) => void;
}

interface EnrichedRecommendation extends AIRecommendation {
  resolvedMedia?: AnimeMedia | null;
}

export const AIRecommenderPanel: React.FC<AIRecommenderPanelProps> = ({
  defaultType = 'ANIME',
  onSelectMedia,
}) => {
  const {watchlistArray, preferences, hasServerAiKey} = useVault();
  const [mediaType, setMediaType] = useState<MediaType>(defaultType);
  const [mood, setMood] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');
  const [items, setItems] = useState<EnrichedRecommendation[]>([]);
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const reqIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqIdRef.current += 1;
    };
  }, []);

  const canRunAi = Boolean(preferences.aiApiKey.trim() || hasServerAiKey);

  const resolveSingleTitle = async (title: string, targetType: MediaType): Promise<AnimeMedia | null> => {
    try {
      if (targetType === 'MANGA') {
        const res = await searchManga({search: title, perPage: 1});
        return res[0] ?? null;
      }
      if (targetType === 'CINEMA') {
        const res = await searchCinema({query: title, kind: 'all', page: 1});
        return res.items[0] ?? null;
      }
      const res = await searchAnime({search: title, perPage: 1});
      return res[0] ?? null;
    } catch {
      return null;
    }
  };

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError('');
    setStatusNote('');
    try {
      const targetType = mediaType;
      const list = await fetchAiRecommendations({
        mood,
        mediaType: targetType,
        watchlist: watchlistArray,
        apiKey: preferences.aiApiKey,
        aiProvider: preferences.aiProvider,
        aiModel: preferences.aiModel,
        aiBaseUrl: preferences.aiBaseUrl,
        onStatusChange: (msg) => {
          if (mountedRef.current && reqIdRef.current === reqId) {
            setStatusNote(msg);
          }
        },
      });
      if (!mountedRef.current || reqIdRef.current !== reqId) return;
      setItems(list);
      // Background-enrich with posters from AniList / TMDB without blocking initial display
      void Promise.allSettled(
        list.map(async (rec) => {
          const media = await resolveSingleTitle(rec.title, targetType);
          return {title: rec.title, media};
        })
      ).then((results) => {
        if (!mountedRef.current || reqIdRef.current !== reqId) return;
        setItems((prev) =>
          prev.map((rec) => {
            const match = results.find(
              (r): r is PromiseFulfilledResult<{title: string; media: AnimeMedia | null}> =>
                r.status === 'fulfilled' && r.value.title === rec.title
            );
            return match ? {...rec, resolvedMedia: match.value.media} : rec;
          })
        );
      });
    } catch (err) {
      if (!mountedRef.current || reqIdRef.current !== reqId) return;
      setError(err instanceof Error ? err.message : 'Unable to fetch recommendations.');
    } finally {
      if (mountedRef.current && reqIdRef.current === reqId) {
        setLoading(false);
        setStatusNote('');
      }
    }
  };

  const handleOpenItem = async (rec: EnrichedRecommendation) => {
    if (!onSelectMedia) return;
    if (rec.resolvedMedia) {
      onSelectMedia(rec.resolvedMedia);
      return;
    }
    const reqId = reqIdRef.current;
    setOpeningTitle(rec.title);
    try {
      const media = await resolveSingleTitle(rec.title, mediaType);
      if (!mountedRef.current || reqIdRef.current !== reqId) return;
      if (media) {
        onSelectMedia(media);
      } else {
        setError(`Could not find "${rec.title}" in catalog. Try searching it in Explore.`);
      }
    } finally {
      if (mountedRef.current) {
        setOpeningTitle(null);
      }
    }
  };

  return (
    <div className="rounded-2xl bg-[var(--rx-surface)]/85 border border-[var(--rx-border)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
          <div>
            <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--rx-text)]">
              Ryuxy AI Recommender
            </h3>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Tailored{' '}
              {mediaType === 'MANGA'
                ? 'manga & manhwa'
                : mediaType === 'CINEMA'
                ? 'movies, series & K-dramas'
                : 'anime'}{' '}
              picks powered by Gemini 2.5
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)]">
          <button
            type="button"
            onClick={() => {
              reqIdRef.current += 1;
              setMediaType('ANIME');
              setLoading(false);
              setStatusNote('');
              setError('');
              setItems([]);
            }}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mediaType === 'ANIME'
                ? 'bg-[var(--rx-accent)] text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            Anime
          </button>
          <button
            type="button"
            onClick={() => {
              reqIdRef.current += 1;
              setMediaType('MANGA');
              setLoading(false);
              setStatusNote('');
              setError('');
              setItems([]);
            }}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mediaType === 'MANGA'
                ? 'bg-[var(--rx-secondary)] text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            Manga
          </button>
          <button
            type="button"
            onClick={() => {
              reqIdRef.current += 1;
              setMediaType('CINEMA');
              setLoading(false);
              setStatusNote('');
              setError('');
              setItems([]);
            }}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
              mediaType === 'CINEMA'
                ? 'bg-[var(--rx-accent)] text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            <Clapperboard className="w-3 h-3" />
            <span>Cinema</span>
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleRecommend(e)} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={mood}
          onChange={(e) => setMood(e.target.value)}
          maxLength={240}
          placeholder={
            mediaType === 'MANGA'
              ? 'e.g., Dark fantasy manhwa with OP protagonist...'
              : mediaType === 'CINEMA'
              ? 'e.g., Mind-bending sci-fi movies or intense K-drama thrillers...'
              : 'e.g., Psychological thriller like Death Note...'
          }
          className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
        />
        <button
          type="submit"
          disabled={loading}
          className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{loading ? statusNote || 'Thinking...' : 'Get Picks'}</span>
        </button>
      </form>

      {!canRunAi && (
        <p className="text-xs text-[var(--rx-text-muted)]">
          Add your Gemini API key above if the server key is not configured.
        </p>
      )}

      {error && (
        <p className="text-xs text-[var(--rx-secondary-text)] bg-[var(--rx-secondary-soft)] border border-[var(--rx-secondary)]/30 rounded-xl p-3">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.map((rec, i) => {
            const poster =
              rec.resolvedMedia?.coverImage?.large || rec.resolvedMedia?.coverImage?.extraLarge;
            return (
              <div
                key={`${rec.title}-${i}`}
                className="rounded-xl bg-[var(--rx-bg)]/80 border border-[var(--rx-border)] p-3 flex gap-3 items-start"
              >
                {poster && (
                  <img
                    src={poster}
                    alt={rec.title}
                    referrerPolicy="no-referrer"
                    className="w-14 aspect-[3/4] rounded-lg object-cover shrink-0 border border-[var(--rx-border)]"
                  />
                )}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[var(--rx-text)] truncate">
                        {rec.title}
                      </span>
                      <span className="font-mono text-xs text-[var(--rx-accent-text)] shrink-0 tabular-nums font-bold">
                        {rec.matchScore}% match
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--rx-secondary-text)]">
                      {rec.originOrFormat}
                      {rec.resolvedMedia?.imdbRating
                        ? ` · ★ ${rec.resolvedMedia.imdbRating.toFixed(1)} IMDb`
                        : ''}
                    </div>
                    <p className="text-xs text-[var(--rx-text-muted)] leading-relaxed">
                      {rec.reason}
                    </p>
                  </div>
                  {onSelectMedia && (
                    <button
                      type="button"
                      onClick={() => void handleOpenItem(rec)}
                      disabled={openingTitle === rec.title}
                      className="self-start min-h-[32px] px-3 rounded-lg bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-medium text-[var(--rx-text)] inline-flex items-center gap-1.5"
                    >
                      <span>{openingTitle === rec.title ? 'Opening...' : 'Open in Ryuxy'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
