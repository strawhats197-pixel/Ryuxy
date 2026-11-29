import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flame,
  Globe,
  Headphones,
  Layers,
  MessageSquarePlus,
  Play,
  Plus,
  Send,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  fetchMediaDetail,
  formatAniListDate,
  formatCountdown,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  stripHtml,
} from '../services/anilist';
import {fetchAnimeEpisodes} from '../services/jikan';
import {
  LANGUAGE_CATEGORY_LABEL,
  LANGUAGE_CATEGORY_ORDER,
  buildSearchUrl,
  matchLinksForAnime,
  normalizeLanguageCategory,
} from '../services/sheets';
import {
  AnimeMedia,
  JikanEpisode,
  LanguageCategory,
  SearchSiteTemplate,
  SheetDirectLink,
  WatchStatus,
} from '../types/anime';

interface AnimeDetailSheetProps {
  animeId: number | null;
  initialMedia?: AnimeMedia | null;
  onClose: () => void;
  onNavigateAnime: (id: number) => void;
}

const FALLBACK_BANNER = '/src/assets/images/anivault_hero_backdrop_1795958439511.jpg';

const RELATION_PRIORITY: Record<string, number> = {
  PARENT: 1,
  PREQUEL: 2,
  SEQUEL: 3,
  SIDE_STORY: 4,
  ADAPTATION: 5,
  ALTERNATIVE: 6,
  SPIN_OFF: 7,
};

const RELATION_LABEL: Record<string, string> = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  SIDE_STORY: 'Side Story',
  PARENT: 'Parent Story',
  ADAPTATION: 'Adaptation',
  ALTERNATIVE: 'Alternative',
  SPIN_OFF: 'Spin-off',
  SUMMARY: 'Summary',
};

const ANIME_STATUS_OPTIONS: {value: WatchStatus; label: string}[] = [
  {value: 'watching', label: 'Watching'},
  {value: 'watch_later', label: 'Watch Later'},
  {value: 'completed', label: 'Completed'},
  {value: 'dropped', label: 'Dropped'},
];

const MANGA_STATUS_OPTIONS: {value: WatchStatus; label: string}[] = [
  {value: 'watching', label: 'Reading'},
  {value: 'watch_later', label: 'Read Later'},
  {value: 'completed', label: 'Completed'},
  {value: 'dropped', label: 'Dropped'},
];

export const AnimeDetailSheet: React.FC<AnimeDetailSheetProps> = ({
  animeId,
  initialMedia,
  onClose,
  onNavigateAnime,
}) => {
  const {
    watchlist,
    searchTemplates,
    sheetLinks,
    mangaExtensions,
    preferences,
    upsertWatchlist,
    toggleEpisodeNumber,
    removeFromWatchlist,
    submitAnimeRequest,
  } = useVault();

  const [detail, setDetail] = useState<AnimeMedia | null>(initialMedia ?? null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandSynopsis, setExpandSynopsis] = useState(false);
  const [revealSpoiler, setRevealSpoiler] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);

  const [episodes, setEpisodes] = useState<JikanEpisode[]>([]);
  const [epPage, setEpPage] = useState(1);
  const [epTotalPages, setEpTotalPages] = useState(1);
  const [loadingEps, setLoadingEps] = useState(false);
  const [epError, setEpError] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [ratingInput, setRatingInput] = useState<number | null>(null);
  const [mustWatchInput, setMustWatchInput] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestNote, setRequestNote] = useState('Need 1080p Dual / Hindi Dub Telegram link');
  const [requestSent, setRequestSent] = useState(false);

  useEffect(() => {
    if (!animeId) return;
    setDetail(initialMedia && initialMedia.id === animeId ? initialMedia : null);
    setEpisodes([]);
    setEpPage(1);
    setEpError('');
    setShowTrailer(false);
    setExpandSynopsis(false);
    setRevealSpoiler(false);
    setRequestOpen(false);
    setRequestSent(false);
    setSavedBanner('');

    let active = true;
    setLoadingDetail(true);
    fetchMediaDetail(animeId, initialMedia?.type)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {
        // Keep initialMedia if offline
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [animeId, initialMedia]);

  const entry = animeId ? watchlist[animeId] : undefined;
  useEffect(() => {
    setRatingInput(entry?.rating ?? null);
    setMustWatchInput(entry?.mustWatch ?? false);
    setNoteInput(entry?.notes ?? '');
  }, [animeId, entry?.rating, entry?.mustWatch, entry?.notes]);

  const isManga = isMangaMedia(detail);

  useEffect(() => {
    const malId = detail?.idMal;
    if (!malId || isManga || detail?.format === 'MOVIE') return;

    let active = true;
    setLoadingEps(true);
    setEpError('');
    fetchAnimeEpisodes(malId, epPage)
      .then((res) => {
        if (active) {
          setEpisodes(res.episodes);
          setEpTotalPages(res.lastVisiblePage);
        }
      })
      .catch((err) => {
        if (active) {
          setEpError(err instanceof Error ? err.message : 'Could not load episodes from Jikan.');
        }
      })
      .finally(() => {
        if (active) setLoadingEps(false);
      });

    return () => {
      active = false;
    };
  }, [detail?.idMal, detail?.format, isManga, epPage]);

  const title = useMemo(() => getPreferredTitle(detail?.title), [detail?.title]);

  const directLinks = useMemo(() => {
    if (!detail || isManga) return [];
    return matchLinksForAnime(sheetLinks, detail.id, [
      detail.title.english,
      detail.title.romaji,
      detail.title.native,
    ]);
  }, [sheetLinks, detail, isManga]);

  const orderedLanguageGroups = useMemo(() => {
    const orderedCats = [
      preferences.defaultAudio,
      ...LANGUAGE_CATEGORY_ORDER.filter((c) => c !== preferences.defaultAudio),
    ];

    const grouped: {
      category: LanguageCategory;
      label: string;
      isPreferred: boolean;
      direct: SheetDirectLink[];
      sites: SearchSiteTemplate[];
    }[] = [];

    for (const cat of orderedCats) {
      const catDirect = directLinks.filter((l) => l.languageCategory === cat);
      const catSites = searchTemplates.filter(
        (s) =>
          (s.languageCategory
            ? normalizeLanguageCategory(s.languageCategory)
            : normalizeLanguageCategory(undefined, s.name)) === cat
      );
      if (catDirect.length > 0 || catSites.length > 0) {
        grouped.push({
          category: cat,
          label: LANGUAGE_CATEGORY_LABEL[cat],
          isPreferred: cat === preferences.defaultAudio,
          direct: catDirect,
          sites: catSites,
        });
      }
    }
    return grouped;
  }, [directLinks, searchTemplates, preferences.defaultAudio]);

  const enabledMangaExtensions = useMemo(
    () => mangaExtensions.filter((e) => e.enabled),
    [mangaExtensions]
  );

  const connectedRelations = useMemo(() => {
    const edges = detail?.relations?.edges ?? [];
    return edges
      .filter((e) =>
        ['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'ADAPTATION', 'ALTERNATIVE', 'SPIN_OFF', 'SUMMARY'].includes(
          e.relationType
        )
      )
      .sort(
        (a, b) =>
          (RELATION_PRIORITY[a.relationType] ?? 99) - (RELATION_PRIORITY[b.relationType] ?? 99)
      );
  }, [detail?.relations]);

  if (!animeId) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleStatusChange = async (status: WatchStatus) => {
    if (!detail) return;
    await upsertWatchlist(detail, {status}, status === 'watching' || status === 'completed');
  };

  const handleProgressDelta = async (delta: number) => {
    if (!detail) return;
    const current = entry?.episodesWatched ?? 0;
    const totalLimit = isManga
      ? detail.chapters ?? 5000
      : detail.episodes ?? (detail.format === 'MOVIE' ? 1 : 5000);
    const next = Math.max(0, Math.min(totalLimit, current + delta));
    const maxKnown = isManga ? detail.chapters : detail.episodes;
    const nextStatus: WatchStatus =
      maxKnown && next >= maxKnown ? 'completed' : entry?.status ?? 'watching';
    await upsertWatchlist(detail, {episodesWatched: next, status: nextStatus});
  };

  const handleSaveReview = async () => {
    if (!detail) return;
    setSavingReview(true);
    setSavedBanner('');
    try {
      const ok = await upsertWatchlist(
        detail,
        {
          status: entry?.status ?? 'watching',
          rating: ratingInput,
          mustWatch: mustWatchInput,
          notes: noteInput,
        },
        true
      );
      if (ok) {
        setSavedBanner('Saved & shared with friends');
        setTimeout(() => setSavedBanner(''), 2500);
      }
    } finally {
      setSavingReview(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const ok = await submitAnimeRequest(detail, requestNote);
    if (ok) {
      setRequestSent(true);
      setTimeout(() => setRequestOpen(false), 1400);
    }
  };

  const bannerSrc = preferences.dataSaver ? '' : detail?.bannerImage || FALLBACK_BANNER;
  const coverSrc = preferences.dataSaver
    ? detail?.coverImage?.large || detail?.coverImage?.extraLarge || ''
    : detail?.coverImage?.extraLarge || detail?.coverImage?.large || '';
  const studioOrAuthor = isManga
    ? detail?.staff?.edges?.[0]?.node?.name?.full || null
    : detail?.studios?.nodes?.[0]?.name || null;

  const watchedSet = new Set(entry?.watchedEpisodeNumbers ?? []);
  const totalCount = isManga
    ? detail?.chapters ?? null
    : detail?.episodes ?? (detail?.format === 'MOVIE' ? 1 : null);
  const currentProgress = entry?.episodesWatched ?? 0;
  const progressPct = totalCount
    ? Math.min(100, Math.round((currentProgress / totalCount) * 100))
    : 0;
  const unitLabel = isManga ? 'Ch' : detail?.format === 'MOVIE' ? 'Movie' : 'Eps';
  const statusOptions = isManga ? MANGA_STATUS_OPTIONS : ANIME_STATUS_OPTIONS;

  const blurSynopsis =
    preferences.spoilerProtection && !revealSpoiler && entry?.status !== 'completed';

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--rx-bg)]/95 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Floating Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 h-14 bg-[var(--rx-bg)]/85 backdrop-blur-md border-b border-white/8">
        <button
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-2 text-sm font-medium text-slate-200 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>
        <span className="font-display text-sm font-semibold text-white truncate max-w-[55%]">
          {title}
        </span>
        <button
          onClick={onClose}
          aria-label="Close detail view"
          className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="max-w-5xl mx-auto pb-20">
        {/* Hero Banner (skipped when Data Saver is enabled) */}
        <div
          className={`relative ${
            preferences.dataSaver ? 'h-28 sm:h-36' : 'h-52 sm:h-72'
          } w-full overflow-hidden bg-[var(--rx-surface)]`}
        >
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_BANNER;
              }}
              className="w-full h-full object-cover opacity-70"
            />
          ) : (
            <div
              className="w-full h-full opacity-40"
              style={{
                background:
                  'radial-gradient(circle at top right, var(--rx-accent-soft), transparent 70%)',
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--rx-bg)] via-[var(--rx-bg)]/55 to-transparent" />
        </div>

        <div
          className={`px-4 sm:px-6 ${
            preferences.dataSaver ? '-mt-16 sm:-mt-20' : '-mt-20 sm:-mt-28'
          } relative z-10 space-y-8`}
        >
          {/* Poster + Title + Metadata */}
          <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 items-start">
            <div className="w-28 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden bg-[var(--rx-surface)] border border-white/15 shrink-0 shadow-2xl">
              {coverSrc ? (
                <img
                  src={coverSrc}
                  alt={title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  {isManga ? (
                    <BookOpen className="w-8 h-8 text-[var(--rx-accent)]" />
                  ) : (
                    <Film className="w-8 h-8 text-[var(--rx-accent)]" />
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-3 pt-1 sm:pt-10">
              {loadingDetail && !detail ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-7 w-64 bg-white/10 rounded-lg" />
                  <div className="h-4 w-48 bg-white/10 rounded-lg" />
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight [text-wrap:balance]">
                      {title}
                    </h1>
                    {detail?.title.romaji && detail.title.romaji !== title && (
                      <p className="text-sm text-slate-400 truncate">{detail.title.romaji}</p>
                    )}
                  </div>

                  {/* Unboxed Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-300 tabular-nums">
                    <span>
                      {isManga
                        ? getOriginLabel(detail?.countryOfOrigin, detail?.format)
                        : detail?.format?.replace('_', ' ') || 'TV'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isManga
                        ? detail?.chapters
                          ? `${detail.chapters} Chapters`
                          : detail?.volumes
                          ? `${detail.volumes} Volumes`
                          : 'Ongoing'
                        : detail?.format === 'MOVIE'
                        ? '1 Movie'
                        : detail?.episodes
                        ? `${detail.episodes} Episodes`
                        : 'Episodes TBA'}
                    </span>
                    {!isManga && detail?.duration && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{detail.duration} min</span>
                      </>
                    )}
                    {detail?.averageScore && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-mono font-semibold">
                          {(detail.averageScore / 10).toFixed(1)} ★
                        </span>
                      </>
                    )}
                    {studioOrAuthor && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--rx-accent-text)]">{studioOrAuthor}</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                    <span>
                      Status:{' '}
                      <strong className="text-slate-200 font-medium">
                        {detail?.status === 'RELEASING'
                          ? isManga
                            ? 'Publishing'
                            : 'Airing Now'
                          : detail?.status === 'NOT_YET_RELEASED'
                          ? 'Upcoming'
                          : detail?.status === 'FINISHED'
                          ? 'Finished'
                          : detail?.status || 'Unknown'}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Release: {formatAniListDate(detail?.startDate, detail?.season, detail?.seasonYear)}
                    </span>
                    {detail?.genres && detail.genres.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{detail.genres.slice(0, 4).join(' / ')}</span>
                      </>
                    )}
                  </div>

                  {detail?.nextAiringEpisode && (
                    <div className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-[var(--rx-secondary)] pt-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Episode {detail.nextAiringEpisode.episode} airs in{' '}
                        {formatCountdown(detail.nextAiringEpisode.airingAt)}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Progress Tracking Section */}
          {detail && (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-white">
                  {isManga ? 'Your Reading Progress' : 'Your Watch Progress'}
                </h2>
                {entry && (
                  <button
                    onClick={() => void removeFromWatchlist(detail.id)}
                    className="min-h-[36px] px-2.5 flex items-center gap-1.5 text-xs text-slate-400 hover:text-[var(--rx-secondary)] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {statusOptions.map((opt) => {
                  const active = entry?.status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => void handleStatusChange(opt.value)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--rx-accent)] text-white'
                          : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-400">
                      {isManga
                        ? 'Chapters Read'
                        : detail.format === 'MOVIE'
                        ? 'Movie Progress'
                        : 'Episodes Watched'}
                    </span>
                    <span className="font-mono text-white font-semibold">
                      {currentProgress} / {totalCount ?? '?'} {unitLabel}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${totalCount ? progressPct : Math.min(100, currentProgress * 6)}%`,
                        background:
                          'linear-gradient(90deg, var(--rx-accent) 0%, var(--rx-secondary) 100%)',
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => void handleProgressDelta(-1)}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-base flex items-center justify-center"
                    aria-label="Decrease progress"
                  >
                    -
                  </button>
                  <button
                    onClick={() => void handleProgressDelta(1)}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] font-medium text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {isManga
                        ? '+1 Chapter'
                        : detail.format === 'MOVIE'
                        ? 'Mark Watched'
                        : '+1 Episode'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Rating + Must Watch + Note */}
              <div className="pt-3 border-t border-white/8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-300" />
                    <span className="text-xs text-slate-300">Your Rating:</span>
                    <select
                      value={ratingInput ?? ''}
                      onChange={(e) => setRatingInput(e.target.value ? Number(e.target.value) : null)}
                      aria-label="Rating out of 10"
                      className="min-h-[38px] rounded-lg bg-[var(--rx-bg)] border border-white/15 px-2.5 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                    >
                      <option value="">Unrated</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} / 10
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMustWatchInput((v) => !v)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                      mustWatchInput
                        ? 'bg-[var(--rx-secondary-soft)] border-[var(--rx-secondary)]/60 text-[var(--rx-secondary-text)]'
                        : 'bg-[var(--rx-bg)]/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>{isManga ? 'Must Read Tag' : 'Must Watch Tag'}</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    maxLength={400}
                    placeholder="Add a quick review note for your friend group..."
                    className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  <button
                    onClick={() => void handleSaveReview()}
                    disabled={savingReview}
                    className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white font-medium text-sm transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    {savingReview ? 'Saving...' : 'Save & Share'}
                  </button>
                </div>

                {savedBanner && (
                  <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{savedBanner}</span>
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Watch (Anime grouped by Audio Language) OR Read (Manga Extensions) */}
          {detail && isManga ? (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Reader Extensions
                  </h2>
                  <p className="text-xs text-slate-400">
                    Open {title} directly across your enabled reader sources
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(title, 'title')}
                    className="min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                  >
                    {copiedKey === 'title' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'title' ? 'Title Copied' : 'Copy Title'}</span>
                  </button>
                </div>
              </div>

              {enabledMangaExtensions.length === 0 ? (
                <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 p-4 text-xs text-slate-400">
                  No reader extensions are enabled. Enable or add sources in Manga → Extensions or Profile → Extensions.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {enabledMangaExtensions.map((ext) => {
                    const url = buildSearchUrl(ext.urlTemplate, title);
                    return (
                      <a
                        key={ext.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[52px] flex items-center justify-between gap-3 rounded-xl bg-[var(--rx-bg)]/85 hover:bg-[var(--rx-surface-hover)] border border-white/10 hover:border-[var(--rx-accent)]/60 px-4 py-3 text-sm font-medium text-white transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <BookOpen className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                          <span className="truncate">Read on {ext.name}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              )}
            </section>
          ) : detail ? (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Watch &amp; Stream Launcher
                  </h2>
                  <p className="text-xs text-slate-400">
                    Organized by audio track with your preferred{' '}
                    <span className="text-[var(--rx-accent-text)] font-medium">
                      {LANGUAGE_CATEGORY_LABEL[preferences.defaultAudio]}
                    </span>{' '}
                    sources prioritized first
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(title, 'title')}
                    className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                  >
                    {copiedKey === 'title' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'title' ? 'Copied' : 'Copy Title'}</span>
                  </button>
                  <button
                    onClick={() => setRequestOpen((v) => !v)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                    <span>Request Link</span>
                  </button>
                </div>
              </div>

              {requestOpen && (
                <form
                  onSubmit={(e) => void handleSubmitRequest(e)}
                  className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/40 p-3.5 space-y-3"
                >
                  <label className="block text-xs font-medium text-slate-300">
                    What quality / audio track do you want uploaded?
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      maxLength={300}
                      required
                      className="flex-1 min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-sm text-white focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      {requestSent ? 'Request Sent' : 'Submit Request'}
                    </button>
                  </div>
                </form>
              )}

              {/* Grouped Watch Buttons by Audio Language */}
              <div className="space-y-4">
                {orderedLanguageGroups.map((group) => (
                  <div
                    key={group.category}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      group.isPreferred
                        ? 'bg-[var(--rx-bg)]/85 border-[var(--rx-accent)]/45'
                        : 'bg-[var(--rx-bg)]/55 border-white/8'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Headphones
                          className={`w-4 h-4 ${
                            group.isPreferred
                              ? 'text-[var(--rx-accent-bright)]'
                              : 'text-slate-400'
                          }`}
                        />
                        <h3 className="font-display text-sm font-semibold text-white">
                          {group.label}
                        </h3>
                        {group.isPreferred && (
                          <span className="text-[11px] font-medium text-[var(--rx-accent-text)]">
                            · Preferred
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {group.direct.length + group.sites.length} sources
                      </span>
                    </div>

                    {group.direct.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {group.direct.map((link) => {
                          const isTg = link.platformType === 'telegram';
                          return (
                            <a
                              key={link.id}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`min-h-[54px] flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border transition-colors ${
                                isTg
                                  ? 'bg-sky-500/12 border-sky-400/35 hover:bg-sky-500/20 text-white'
                                  : 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/40 hover:opacity-90 text-white'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    isTg
                                      ? 'bg-sky-500/25 text-sky-300'
                                      : 'bg-[var(--rx-accent)]/30 text-[var(--rx-accent-text)]'
                                  }`}
                                >
                                  {isTg ? <Send className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-semibold truncate">
                                    {link.buttonLabel}
                                  </div>
                                  <div className="text-[11px] text-slate-300 truncate">
                                    {[link.qualityTag, link.notes].filter(Boolean).join(' · ') ||
                                      (isTg ? 'Telegram Channel' : 'Direct Website')}
                                  </div>
                                </div>
                              </div>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    )}

                    {group.sites.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {group.sites.map((site) => {
                          const url = buildSearchUrl(site.urlTemplate, title);
                          return (
                            <a
                              key={site.id}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] flex items-center justify-between gap-2 rounded-xl bg-[var(--rx-surface)]/90 hover:bg-[var(--rx-surface-hover)] border border-white/10 hover:border-[var(--rx-accent)]/60 px-3 py-2 text-xs sm:text-sm font-medium text-white transition-colors"
                            >
                              <span className="truncate">{site.name}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Synopsis & Trailer (Spoiler-aware) */}
          {detail && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-white">Synopsis</h2>
                  {preferences.spoilerProtection && entry?.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => setRevealSpoiler((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--rx-accent-text)] hover:text-white"
                    >
                      {revealSpoiler ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!isManga && detail.trailer?.site === 'youtube' && detail.trailer.id && (
                  <button
                    onClick={() => setShowTrailer((v) => !v)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[var(--rx-surface)] border border-white/10 hover:border-[var(--rx-secondary)]/60 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                    <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                  </button>
                )}
              </div>

              {showTrailer && detail.trailer?.id && (
                <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/10">
                  <iframe
                    src={`https://www.youtube.com/embed/${detail.trailer.id}`}
                    title={`${title} Trailer`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}

              <div className="relative">
                <p
                  onClick={() => {
                    if (blurSynopsis) setRevealSpoiler(true);
                  }}
                  className={`text-sm text-slate-300 leading-relaxed whitespace-pre-line transition-all ${
                    expandSynopsis ? '' : 'line-clamp-4'
                  } ${blurSynopsis ? 'blur-sm select-none cursor-pointer' : ''}`}
                >
                  {stripHtml(detail.description)}
                </p>
                {blurSynopsis && (
                  <button
                    type="button"
                    onClick={() => setRevealSpoiler(true)}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rx-secondary-text)] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Spoiler protection active · Tap to reveal synopsis</span>
                  </button>
                )}
              </div>

              {!blurSynopsis && stripHtml(detail.description).length > 260 && (
                <button
                  onClick={() => setExpandSynopsis((v) => !v)}
                  className="text-xs font-medium text-[var(--rx-accent-bright)] hover:text-[var(--rx-accent-text)]"
                >
                  {expandSynopsis ? 'Show less' : 'Read full synopsis'}
                </button>
              )}
            </section>
          )}

          {/* Connected Seasons, Sequels, Adaptations */}
          {connectedRelations.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <h2 className="font-display text-base font-semibold text-white">
                  {isManga ? 'Related Titles & Adaptations' : 'Connected Seasons & Movies (Watch Order)'}
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {connectedRelations.map((edge) => {
                  const relTitle = getPreferredTitle(edge.node.title);
                  const relCover = edge.node.coverImage?.extraLarge || edge.node.coverImage?.large || '';
                  return (
                    <button
                      key={`${edge.relationType}-${edge.node.id}`}
                      onClick={() => onNavigateAnime(edge.node.id)}
                      className="w-36 shrink-0 text-left group rounded-xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-[var(--rx-accent)]/60 overflow-hidden transition-colors"
                    >
                      <div className="aspect-[3/4] w-full bg-[var(--rx-bg)] overflow-hidden">
                        {relCover ? (
                          <img
                            src={relCover}
                            alt={relTitle}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Tv className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="text-[11px] font-medium text-[var(--rx-secondary)] truncate">
                          {RELATION_LABEL[edge.relationType] || edge.relationType}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                          {relTitle}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate tabular-nums">
                          {edge.node.type === 'MANGA'
                            ? getOriginLabel(edge.node.countryOfOrigin, edge.node.format)
                            : edge.node.format || 'ANIME'}
                          {edge.node.seasonYear ? ` · ${edge.node.seasonYear}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Complete Episode Breakdown (Anime only) */}
          {detail && !isManga && detail.format !== 'MOVIE' && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-white">Episode Checklist</h2>
                {epTotalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      disabled={epPage <= 1 || loadingEps}
                      onClick={() => setEpPage((p) => Math.max(1, p - 1))}
                      className="min-h-[38px] min-w-[38px] rounded-lg bg-[var(--rx-surface)] border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-40"
                      aria-label="Previous episode page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-300">
                      Page {epPage} / {epTotalPages}
                    </span>
                    <button
                      disabled={epPage >= epTotalPages || loadingEps}
                      onClick={() => setEpPage((p) => Math.min(epTotalPages, p + 1))}
                      className="min-h-[38px] min-w-[38px] rounded-lg bg-[var(--rx-surface)] border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-40"
                      aria-label="Next episode page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {loadingEps ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : epError ? (
                <div className="rounded-xl bg-[var(--rx-surface)] border border-white/10 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-300">{epError}</p>
                  <button
                    onClick={() =>
                      detail.idMal &&
                      void fetchAnimeEpisodes(detail.idMal, epPage).then((r) => {
                        setEpisodes(r.episodes);
                        setEpError('');
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--rx-accent)] text-xs font-medium text-white shrink-0"
                  >
                    Retry
                  </button>
                </div>
              ) : episodes.length === 0 ? (
                <div className="rounded-xl bg-[var(--rx-surface)]/60 border border-white/8 p-4 text-xs text-slate-400">
                  {detail.status === 'NOT_YET_RELEASED'
                    ? 'Episodes will appear here once broadcast begins.'
                    : 'Individual episode metadata is not yet listed on MyAnimeList. Use the +1 Episode counter above to track progress.'}
                </div>
              ) : (
                <div className="divide-y divide-white/8 rounded-2xl bg-[var(--rx-surface)]/70 border border-white/8 overflow-hidden">
                  {episodes.map((ep) => {
                    const checked =
                      watchedSet.has(ep.mal_id) ||
                      (!entry?.watchedEpisodeNumbers?.length && currentProgress >= ep.mal_id);
                    const airDateText = ep.aired
                      ? new Date(ep.aired).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : null;

                    return (
                      <button
                        key={ep.mal_id}
                        type="button"
                        onClick={() => void toggleEpisodeNumber(detail, ep.mal_id)}
                        className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                : 'border-white/25 bg-transparent text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                                Ep {String(ep.mal_id).padStart(2, '0')}
                              </span>
                              <span
                                className={`font-medium truncate ${
                                  checked ? 'text-slate-400 line-through' : 'text-white'
                                }`}
                              >
                                {ep.title || ep.title_romanji || `Episode ${ep.mal_id}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                              {airDateText && <span>{airDateText}</span>}
                              {airDateText && <span aria-hidden="true">·</span>}
                              <span
                                className={
                                  ep.filler
                                    ? 'text-amber-400 font-medium'
                                    : ep.recap
                                    ? 'text-sky-400 font-medium'
                                    : 'text-emerald-400 font-medium'
                                }
                              >
                                {ep.filler ? 'Filler' : ep.recap ? 'Recap' : 'Canon'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Bookmark
                          className={`w-4 h-4 shrink-0 ${
                            checked ? 'text-[var(--rx-accent)]' : 'text-slate-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
