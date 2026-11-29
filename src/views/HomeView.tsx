import React, {useEffect, useState} from 'react';
import {
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Play,
  Send,
  Sparkles,
} from 'lucide-react';
import {AnimeCard} from '../components/AnimeCard';
import {PopularityHeatmap} from '../components/PopularityHeatmap';
import {useVault} from '../context/VaultContext';
import {
  fetchAiringToday,
  fetchTrendingAnime,
  fetchUpcomingAnime,
  formatAniListDate,
  formatCountdown,
  getPreferredTitle,
  stripHtml,
} from '../services/anilist';
import {AiringScheduleItem, AnimeMedia} from '../types/anime';

interface HomeViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  onSelectAnimeId: (id: number) => void;
  onOpenExploreUpcoming: () => void;
  onOpenWallpapers?: () => void;
}

const FALLBACK_HERO = '/src/assets/images/anivault_hero_backdrop_1795958439511.jpg';

export const HomeView: React.FC<HomeViewProps> = ({
  onSelectAnime,
  onSelectAnimeId,
  onOpenExploreUpcoming,
  onOpenWallpapers,
}) => {
  const {watchlist, upsertWatchlist, sheetLinks, sheetSource, preferences} = useVault();

  const [trending, setTrending] = useState<AnimeMedia[]>([]);
  const [airingToday, setAiringToday] = useState<AiringScheduleItem[]>([]);
  const [upcoming, setUpcoming] = useState<AnimeMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    Promise.all([
      fetchTrendingAnime(1, 14),
      fetchAiringToday(48),
      fetchUpcomingAnime(1, 12),
    ])
      .then(([trendRes, airingRes, upRes]) => {
        if (!active) return;
        setTrending(trendRes);
        const seen = new Set<number>();
        const dedupAiring = airingRes.filter((item) => {
          if (seen.has(item.media.id)) return false;
          seen.add(item.media.id);
          return true;
        });
        setAiringToday(dedupAiring.slice(0, 12));
        setUpcoming(upRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach AniList.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const heroSlides = trending.slice(0, 5);
  const currentHero = heroSlides[heroIdx] ?? null;

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const telegramLinks = sheetLinks.filter((l) => l.platformType === 'telegram').slice(0, 8);

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Banner Carousel */}
      <section className="relative rounded-3xl overflow-hidden bg-[var(--rx-surface)] border border-white/10 min-h-[290px] sm:min-h-[360px] flex items-end">
        {loading && !currentHero ? (
          <div className="w-full h-[300px] sm:h-[360px] bg-white/5 animate-pulse" />
        ) : currentHero ? (
          <>
            {!preferences.dataSaver ? (
              <img
                src={currentHero.bannerImage || currentHero.coverImage.extraLarge || FALLBACK_HERO}
                alt={getPreferredTitle(currentHero.title)}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_HERO;
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-65 transition-opacity duration-500"
              />
            ) : (
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at top right, var(--rx-accent-soft), transparent 65%)',
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--rx-bg)] via-[var(--rx-bg)]/70 to-[var(--rx-bg)]/20" />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--rx-bg)]/90 via-[var(--rx-bg)]/45 to-transparent" />

            <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col gap-3 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--rx-secondary-text)]">
                <Flame className="w-4 h-4" />
                <span>Trending Spotlight #{heroIdx + 1}</span>
                {currentHero.averageScore && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {(currentHero.averageScore / 10).toFixed(1)} ★
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
                {getPreferredTitle(currentHero.title)}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
                <span>{currentHero.format?.replace('_', ' ') || 'TV'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentHero.episodes ? `${currentHero.episodes} Episodes` : 'Ongoing'}
                </span>
                {currentHero.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentHero.genres.slice(0, 3).join(' / ')}</span>
                  </>
                )}
              </div>

              <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                {stripHtml(currentHero.description)}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  onClick={() => onSelectAnime(currentHero)}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch &amp; Track</span>
                </button>
                <button
                  onClick={() =>
                    void upsertWatchlist(currentHero, {status: 'watch_later'})
                  }
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-md text-white font-medium text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {watchlist[currentHero.id]?.status === 'watch_later' ? (
                    <BellRing className="w-4 h-4 text-[var(--rx-secondary)]" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                  <span>
                    {watchlist[currentHero.id]?.status === 'watch_later'
                      ? 'In Watch Later'
                      : 'Watch Later'}
                  </span>
                </button>
              </div>
            </div>

            {heroSlides.length > 1 && (
              <div className="absolute bottom-5 right-5 z-10 flex items-center gap-1.5">
                <button
                  onClick={() =>
                    setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                  }
                  aria-label="Previous spotlight"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--rx-bg)]/70 hover:bg-[var(--rx-bg)] border border-white/15 flex items-center justify-center text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setHeroIdx((i) => (i + 1) % heroSlides.length)}
                  aria-label="Next spotlight"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--rx-bg)]/70 hover:bg-[var(--rx-bg)] border border-white/15 flex items-center justify-center text-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="p-6 text-sm text-slate-300">
            {error || 'Unable to load spotlight anime right now.'}
          </div>
        )}
      </section>

      {onOpenWallpapers && (
        <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                AI Wallpaper &amp; PFP Finder
              </h2>
              <p className="text-xs text-slate-400">
                Get theme-matched anime PFP &amp; wallpaper ideas from your watching list with Pinterest, Wallhaven &amp; download links.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenWallpapers}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open Finder</span>
          </button>
        </section>
      )}

      {/* Airing Today / Next 48h */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--rx-secondary)]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              New Episodes Airing Today
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {airingToday.length} drops
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
            {airingToday.map((slot) => {
              const m = slot.media;
              const title = getPreferredTitle(m.title);
              const cover = preferences.dataSaver
                ? m.coverImage.large || m.coverImage.extraLarge || ''
                : m.coverImage.extraLarge || m.coverImage.large || '';
              return (
                <button
                  key={slot.id}
                  onClick={() => onSelectAnime(m)}
                  className="w-40 sm:w-44 shrink-0 text-left group rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-[var(--rx-secondary)]/50 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[3/4] bg-[var(--rx-bg)]">
                    {cover ? (
                      <img
                        src={cover}
                        alt={title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[var(--rx-bg)] via-[var(--rx-bg)]/65 to-transparent" />
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-white font-semibold">Ep {slot.episode}</span>
                      <span className="text-[var(--rx-secondary-text)] font-semibold">
                        {formatCountdown(slot.airingAt)}
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5">
                    <h3 className="font-display text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-snug group-hover:text-[var(--rx-secondary-text)] transition-colors">
                      {title}
                    </h3>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Friend Watchlist Popularity Heatmap (D3.js) */}
      <PopularityHeatmap
        knownMedia={[...trending, ...upcoming, ...airingToday.map((a) => a.media)]}
        onSelectAnimeId={onSelectAnimeId}
      />

      {/* Recently Added Telegram Links */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Recently Added Telegram Links
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {sheetSource === 'live' ? 'Live Google Sheet' : 'Ryuxy Curated'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {telegramLinks.map((link) => (
            <div
              key={link.id}
              className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-sky-400/45 p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-1">
                <div className="text-xs font-medium text-sky-400 truncate">
                  {link.qualityTag || 'Telegram Drop'}
                </div>
                <h3 className="font-display text-sm font-semibold text-white truncate">
                  {link.animeTitle}
                </h3>
                <p className="text-xs text-slate-400 line-clamp-1">{link.buttonLabel}</p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[40px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Open Telegram</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {link.anilistId && (
                  <button
                    onClick={() => onSelectAnimeId(link.anilistId!)}
                    className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors"
                  >
                    Details
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Trending Now */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[var(--rx-accent)]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">Trending Now</h2>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="aspect-[3/4] rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {trending.slice(0, 12).map((anime) => (
              <AnimeCard key={anime.id} anime={anime} onSelect={onSelectAnime} />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming / Coming Soon */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Upcoming &amp; Coming Soon
            </h2>
          </div>
          <button
            onClick={onOpenExploreUpcoming}
            className="text-xs font-medium text-[var(--rx-accent-bright)] hover:text-[var(--rx-accent-text)]"
          >
            View all
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {upcoming.slice(0, 6).map((anime) => {
              const title = getPreferredTitle(anime.title);
              const dateStr = formatAniListDate(anime.startDate, anime.season, anime.seasonYear);
              const reminded = watchlist[anime.id]?.status === 'watch_later';
              return (
                <div
                  key={anime.id}
                  className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-3 flex items-center gap-3.5"
                >
                  <button
                    onClick={() => onSelectAnime(anime)}
                    className="w-16 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
                  >
                    {anime.coverImage?.large && (
                      <img
                        src={anime.coverImage.large}
                        alt={title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <button
                      onClick={() => onSelectAnime(anime)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-display text-sm font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                        {title}
                      </h3>
                    </button>
                    <div className="text-xs text-slate-400 truncate tabular-nums">
                      {anime.format || 'TV'} · Premiere: {dateStr}
                    </div>
                    <button
                      onClick={() => void upsertWatchlist(anime, {status: 'watch_later'})}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        reminded
                          ? 'bg-[var(--rx-secondary-soft)] text-[var(--rx-secondary-text)] border border-[var(--rx-secondary)]/40'
                          : 'bg-[var(--rx-accent-soft)] hover:opacity-90 text-[var(--rx-accent-text)] border border-[var(--rx-accent)]/40'
                      }`}
                    >
                      {reminded ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>{reminded ? 'Watch Later Saved' : 'Remind Me'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
