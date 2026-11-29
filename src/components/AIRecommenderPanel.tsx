import React, {useState} from 'react';
import {ArrowRight, Loader2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {searchAnime, searchManga} from '../services/anilist';
import {AIRecommendation, fetchAiRecommendations} from '../services/appMeta';
import {AnimeMedia, MediaType} from '../types/anime';

interface AIRecommenderPanelProps {
  defaultType?: MediaType;
  onSelectMedia?: (media: AnimeMedia) => void;
}

export const AIRecommenderPanel: React.FC<AIRecommenderPanelProps> = ({
  defaultType = 'ANIME',
  onSelectMedia,
}) => {
  const {watchlistArray, preferences, hasServerAiKey} = useVault();
  const [mediaType, setMediaType] = useState<MediaType>(defaultType);
  const [mood, setMood] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<AIRecommendation[]>([]);
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);

  const canRunAi = Boolean(preferences.aiApiKey.trim() || hasServerAiKey);

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const list = await fetchAiRecommendations({
        mood,
        mediaType,
        watchlist: watchlistArray,
        apiKey: preferences.aiApiKey,
      });
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch recommendations.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTitle = async (title: string) => {
    if (!onSelectMedia) return;
    setOpeningTitle(title);
    try {
      const results =
        mediaType === 'MANGA'
          ? await searchManga({search: title, perPage: 1})
          : await searchAnime({search: title, perPage: 1});
      if (results[0]) {
        onSelectMedia(results[0]);
      }
    } finally {
      setOpeningTitle(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
          <div>
            <h3 className="font-display text-sm sm:text-base font-semibold text-white">
              Ryuxy AI Recommender
            </h3>
            <p className="text-xs text-slate-400">
              Tailored {mediaType === 'MANGA' ? 'manga & manhwa' : 'anime'} picks based on your tracked list
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-white/8">
          <button
            type="button"
            onClick={() => setMediaType('ANIME')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mediaType === 'ANIME' ? 'bg-[var(--rx-accent)] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Anime
          </button>
          <button
            type="button"
            onClick={() => setMediaType('MANGA')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mediaType === 'MANGA' ? 'bg-[var(--rx-secondary)] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Manga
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
              : 'e.g., Psychological thriller like Death Note...'
          }
          className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{loading ? 'Thinking...' : 'Get Picks'}</span>
        </button>
      </form>

      {!canRunAi && (
        <p className="text-xs text-slate-400">
          Add your Gemini API key in Profile → AI &amp; Key if the server key is not configured.
        </p>
      )}

      {error && (
        <p className="text-xs text-[var(--rx-secondary-text)] bg-[var(--rx-secondary-soft)] border border-[var(--rx-secondary)]/30 rounded-xl p-3">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.map((rec, i) => (
            <div
              key={`${rec.title}-${i}`}
              className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 p-3.5 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-white truncate">
                    {rec.title}
                  </span>
                  <span className="font-mono text-xs text-[var(--rx-accent-text)] shrink-0 tabular-nums">
                    {rec.matchScore}% match
                  </span>
                </div>
                <div className="text-[11px] text-[var(--rx-secondary-text)]">
                  {rec.originOrFormat}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{rec.reason}</p>
              </div>
              {onSelectMedia && (
                <button
                  type="button"
                  onClick={() => void handleOpenTitle(rec.title)}
                  disabled={openingTitle === rec.title}
                  className="self-start min-h-[34px] px-3 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <span>{openingTitle === rec.title ? 'Opening...' : 'Open in Ryuxy'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
