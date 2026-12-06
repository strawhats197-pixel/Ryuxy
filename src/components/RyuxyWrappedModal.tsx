import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  computeLifetimeLevel,
  computeSeasonalRank,
  fetchWrappedPersona,
} from '../services/appMeta';
import {
  WrappedSlideParams,
  WrappedTopTitleItem,
  generateWrappedSlideBlob,
  saveCardBlobToDevice,
  shareOrDownloadCardBlob,
} from '../services/shareCard';

interface RyuxyWrappedModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'monthly' | 'yearly';
}

const SLIDE_LABELS = ['Intro', '#1 Pass', 'Top 5', 'Archetype', 'Summary'] as const;

export const RyuxyWrappedModal: React.FC<RyuxyWrappedModalProps> = ({
  open,
  onClose,
  initialMode = 'monthly',
}) => {
  const {
    watchlistArray,
    currentUserProfile,
    activeAvatarUrl,
    xpStats,
    preferences,
    monthlyWrappedStats,
    yearlyWrappedStats,
    contentMix,
  } = useVault();

  const [mode, setMode] = useState<'monthly' | 'yearly'>(initialMode);
  const [slideIndex, setSlideIndex] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [personaTitle, setPersonaTitle] = useState('Crimson Vault Tactician');
  const [previewUrls, setPreviewUrls] = useState<Partial<Record<number, string>>>({});
  const [slideBlobs, setSlideBlobs] = useState<Partial<Record<number, Blob>>>({});
  const [renderingSlide, setRenderingSlide] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const previewUrlsRef = useRef<Partial<Record<number, string>>>({});
  previewUrlsRef.current = previewUrls;

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSlideIndex(0);
      setFeedback(null);
    }
  }, [open, initialMode]);

  const activeWrapped = mode === 'yearly' ? yearlyWrappedStats : monthlyWrappedStats;
  const {level} = computeLifetimeLevel(xpStats.lifetimeXP);
  const seasonal = computeSeasonalRank(xpStats.seasonalXP);

  const overallSummary = useMemo(() => {
    let ratedSum = 0;
    let ratedCount = 0;
    const genreCounts = new Map<string, number>();

    for (const item of watchlistArray) {
      if (typeof item.rating === 'number' && item.rating > 0) {
        ratedSum += item.rating;
        ratedCount += 1;
      }
      for (const g of item.genres || []) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }

    const sortedEntries = [...watchlistArray].sort((a, b) => {
      const scoreA =
        (a.rating ?? 0) * 100 +
        (a.status === 'completed' ? 50 : 0) +
        Math.min(50, a.episodesWatched ?? 0);
      const scoreB =
        (b.rating ?? 0) * 100 +
        (b.status === 'completed' ? 50 : 0) +
        Math.min(50, b.episodesWatched ?? 0);
      return scoreB - scoreA;
    });

    const toWrappedItem = (
      entry: (typeof watchlistArray)[number],
      idx: number
    ): WrappedTopTitleItem => {
      const isManga = entry.mediaType === 'MANGA';
      const isCinema = entry.mediaType === 'CINEMA' || entry.anilistId >= 100_000_000;
      const unit = isManga ? 'Ch' : isCinema && entry.format === 'MOVIE' ? 'Film' : 'Eps';
      const ratingLabel = entry.rating && entry.rating > 0 ? ` • ★ ${entry.rating}/10` : '';
      return {
        rank: idx + 1,
        title: entry.title,
        subtitle: `${entry.episodesWatched ?? 0} ${unit}${ratingLabel}`,
        coverImage: entry.coverImage || null,
        mediaType: isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME',
      };
    };

    const topTitles = sortedEntries.slice(0, 5).map(toWrappedItem);
    const topAnimeTitles = sortedEntries
      .filter((e) => e.mediaType !== 'MANGA' && e.mediaType !== 'CINEMA' && e.anilistId < 100_000_000)
      .slice(0, 5)
      .map(toWrappedItem);
    const topMangaCinemaTitles = sortedEntries
      .filter((e) => e.mediaType === 'MANGA' || e.mediaType === 'CINEMA' || e.anilistId >= 100_000_000)
      .slice(0, 5)
      .map(toWrappedItem);

    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g);

    const estimatedHours = Math.max(
      1,
      Math.round(
        (activeWrapped.episodesLogged * 24 +
          activeWrapped.chaptersLogged * 8 +
          activeWrapped.moviesLogged * 110) /
          60
      )
    );

    return {
      totalTitles: watchlistArray.length,
      avgRating: ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '—',
      topGenres: topGenres.length > 0 ? topGenres : [activeWrapped.topGenre || 'Action'],
      backdropImageUrl: topTitles[0]?.coverImage || null,
      topTitles,
      topAnimeTitles,
      topMangaCinemaTitles,
      estimatedHours,
    };
  }, [
    watchlistArray,
    activeWrapped.topGenre,
    activeWrapped.episodesLogged,
    activeWrapped.chaptersLogged,
    activeWrapped.moviesLogged,
  ]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetchWrappedPersona({
      stats: {
        totalTitles: overallSummary.totalTitles,
        totalEpisodes: activeWrapped.episodesLogged,
        totalChapters: activeWrapped.chaptersLogged,
        completedCount: activeWrapped.titlesCompleted,
        avgRating: overallSummary.avgRating,
        topGenres: overallSummary.topGenres,
        seasonalRank: seasonal.rank,
        level,
      },
      apiKey: preferences.aiApiKey,
      aiProvider: preferences.aiProvider,
      aiModel: preferences.aiModel,
      aiBaseUrl: preferences.aiBaseUrl,
    }).then((res) => {
      if (!cancelled && res.personaTitle) {
        setPersonaTitle(res.personaTitle);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    overallSummary.totalTitles,
    overallSummary.avgRating,
    overallSummary.topGenres,
    activeWrapped.episodesLogged,
    activeWrapped.chaptersLogged,
    activeWrapped.titlesCompleted,
    seasonal.rank,
    level,
    preferences.aiApiKey,
    preferences.aiProvider,
    preferences.aiModel,
    preferences.aiBaseUrl,
  ]);

  const baseParams = useMemo<WrappedSlideParams>(
    () => ({
      displayName: currentUserProfile.displayName || 'Ryuxy Explorer',
      mode,
      periodLabel: activeWrapped.monthLabel,
      yearNumber: String(new Date().getFullYear()),
      avatarUrl: activeAvatarUrl || currentUserProfile.photoURL,
      backdropImageUrl: overallSummary.backdropImageUrl,
      seasonalRank: seasonal.rank,
      lifetimeLevel: level,
      titlesCompleted: activeWrapped.titlesCompleted,
      episodesLogged: activeWrapped.episodesLogged,
      chaptersLogged: activeWrapped.chaptersLogged,
      moviesLogged: activeWrapped.moviesLogged,
      estimatedHours: overallSummary.estimatedHours,
      topGenre: activeWrapped.topGenre,
      streak: activeWrapped.streak,
      animePct: contentMix.animePct,
      mangaPct: contentMix.mangaPct,
      cinemaPct: contentMix.cinemaPct,
      personaTitle,
      topTitles: overallSummary.topTitles,
      topAnimeTitles: overallSummary.topAnimeTitles,
      topMangaCinemaTitles: overallSummary.topMangaCinemaTitles,
    }),
    [
      currentUserProfile.displayName,
      currentUserProfile.photoURL,
      activeAvatarUrl,
      mode,
      activeWrapped,
      overallSummary,
      seasonal.rank,
      level,
      contentMix.animePct,
      contentMix.mangaPct,
      contentMix.cinemaPct,
      personaTitle,
    ]
  );

  // Clear cached slides whenever underlying stats/mode/persona change
  useEffect(() => {
    setSlideBlobs({});
    setPreviewUrls((prev) => {
      Object.values(prev).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
      return {};
    });
  }, [baseParams]);

  // Render active slide (and pre-render next slide quietly)
  useEffect(() => {
    if (!open) return;
    if (previewUrls[slideIndex] && slideBlobs[slideIndex]) return;

    let cancelled = false;
    setRenderingSlide(true);

    void generateWrappedSlideBlob({...baseParams, slideIndex})
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setSlideBlobs((prev) => ({...prev, [slideIndex]: blob}));
        setPreviewUrls((prev) => {
          const old = prev[slideIndex];
          if (old) URL.revokeObjectURL(old);
          return {...prev, [slideIndex]: url};
        });

        // Pre-warm next slide in background
        const nextIdx = (slideIndex + 1) as 0 | 1 | 2 | 3 | 4;
        if (nextIdx <= 4 && !previewUrlsRef.current[nextIdx]) {
          void generateWrappedSlideBlob({...baseParams, slideIndex: nextIdx})
            .then((nextBlob) => {
              if (cancelled) return;
              const nextUrl = URL.createObjectURL(nextBlob);
              setSlideBlobs((p) => ({...p, [nextIdx]: nextBlob}));
              setPreviewUrls((p) => {
                if (p[nextIdx]) URL.revokeObjectURL(nextUrl);
                return p[nextIdx] ? p : {...p, [nextIdx]: nextUrl};
              });
            })
            .catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) setFeedback('Could not render 9:16 story slide.');
      })
      .finally(() => {
        if (!cancelled) setRenderingSlide(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, slideIndex, baseParams, previewUrls, slideBlobs]);

  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, []);

  const goPrevSlide = useCallback(() => {
    setFeedback(null);
    setSlideIndex((prev) => (prev > 0 ? ((prev - 1) as 0 | 1 | 2 | 3 | 4) : 0));
  }, []);

  const goNextSlide = useCallback(() => {
    setFeedback(null);
    setSlideIndex((prev) => (prev < 4 ? ((prev + 1) as 0 | 1 | 2 | 3 | 4) : 4));
  }, []);

  if (!open) return null;

  const ensureCurrentBlob = async (): Promise<Blob> => {
    const cached = slideBlobs[slideIndex];
    if (cached) return cached;
    return generateWrappedSlideBlob({...baseParams, slideIndex});
  };

  const handleShare = async () => {
    setSharing(true);
    setFeedback(null);
    try {
      const blob = await ensureCurrentBlob();
      const res = await shareOrDownloadCardBlob({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-slide-${slideIndex + 1}.png`,
        title: `Ryuxy ${activeWrapped.monthLabel} Wrapped (${SLIDE_LABELS[slideIndex]})`,
        text: `${currentUserProfile.displayName}'s ${activeWrapped.monthLabel} Wrapped on Ryuxy`,
      });
      setFeedback(res === 'shared' ? 'Story slide ready to share!' : 'Saved 9:16 story PNG!');
    } catch {
      setFeedback('Could not share right now — try Save Image instead.');
    } finally {
      setSharing(false);
    }
  };

  const handleDownload = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const blob = await ensureCurrentBlob();
      const saveRes = await saveCardBlobToDevice({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-slide-${slideIndex + 1}.png`,
      });
      if (saveRes.status === 'pictures') {
        setFeedback('Saved to Pictures/Ryuxy!');
      } else if (saveRes.status === 'documents') {
        setFeedback('Saved to Documents/Ryuxy!');
      } else {
        setFeedback('Saved 1080×1920 Story PNG!');
      }
    } catch {
      setFeedback('Could not save PNG image.');
    } finally {
      setSaving(false);
    }
  };

  const currentPreviewUrl = previewUrls[slideIndex];

  return (
    <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] overflow-y-auto">
      <div className="w-full max-w-md space-y-2.5 my-auto">
        {/* Top Segmented Story Progress Bars (5 slides) */}
        <div className="grid grid-cols-5 gap-1.5 px-1" role="tablist" aria-label="Wrapped Story Slides">
          {SLIDE_LABELS.map((label, idx) => {
            const filled = idx <= slideIndex;
            const active = idx === slideIndex;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${idx + 1}: ${label}`}
                onClick={() => {
                  setFeedback(null);
                  setSlideIndex(idx as 0 | 1 | 2 | 3 | 4);
                }}
                className="group py-1 text-left"
              >
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      filled
                        ? active
                          ? 'bg-gradient-to-r from-[#A855F7] via-[#F43F5E] to-[#D4AF37] w-full'
                          : 'bg-white/85 w-full'
                        : 'w-0'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-sm font-bold text-white flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="truncate">Ryuxy Wrapped · {slideIndex + 1}/5</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="grid grid-cols-2 rounded-xl bg-white/10 p-0.5 border border-white/10 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('monthly');
                  setSlideIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  mode === 'monthly'
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('yearly');
                  setSlideIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  mode === 'yearly'
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Yearly
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Wrapped"
              className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive 9:16 Story Stage (Tap Left/Right + Swipe) */}
        <div
          onTouchStart={(e) => {
            touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (delta > 40) goPrevSlide();
            else if (delta < -40) goNextSlide();
          }}
          className="relative mx-auto w-full max-w-[300px] aspect-[9/16] max-h-[66dvh] rounded-3xl overflow-hidden border border-[#D4AF37]/35 bg-[#07070A] shadow-[0_24px_70px_rgba(168,85,247,0.22)] flex items-center justify-center select-none"
        >
          {currentPreviewUrl ? (
            <img
              src={currentPreviewUrl}
              alt={`${activeWrapped.monthLabel} Slide ${slideIndex + 1}: ${SLIDE_LABELS[slideIndex]}`}
              className="w-full h-full object-contain pointer-events-none"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
              <span>Rendering {SLIDE_LABELS[slideIndex]} Slide...</span>
            </div>
          )}

          {renderingSlide && currentPreviewUrl && (
            <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-black/70 text-[10px] text-white inline-flex items-center gap-1 pointer-events-none">
              <Loader2 className="w-3 h-3 animate-spin" />
              Updating...
            </div>
          )}

          {/* Tap Left (32%) / Tap Right (68%) Story Zones */}
          <button
            type="button"
            onClick={goPrevSlide}
            aria-label="Previous story slide"
            className="absolute inset-y-0 left-0 w-[32%] cursor-pointer focus:outline-none group flex items-center justify-start pl-2"
          >
            {slideIndex > 0 && (
              <span className="w-7 h-7 rounded-full bg-black/45 text-white/80 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                <ChevronLeft className="w-4 h-4" />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={goNextSlide}
            aria-label="Next story slide"
            className="absolute inset-y-0 right-0 w-[68%] cursor-pointer focus:outline-none group flex items-center justify-end pr-2"
          >
            {slideIndex < 4 && (
              <span className="w-7 h-7 rounded-full bg-black/45 text-white/80 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </span>
            )}
          </button>
        </div>

        {feedback && (
          <div className="text-center text-xs font-semibold text-emerald-300">{feedback}</div>
        )}

        {/* Quick Slide Stepper + Share / Save */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
          <button
            type="button"
            disabled={slideIndex === 0}
            onClick={goPrevSlide}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-35 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-semibold text-slate-300">{SLIDE_LABELS[slideIndex]}</span>
          <button
            type="button"
            disabled={slideIndex === 4}
            onClick={goNextSlide}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-35 inline-flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={sharing || renderingSlide}
            onClick={() => void handleShare()}
            className="rx-pill-cta min-h-11 px-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {sharing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            <span>Share Slide</span>
          </button>

          <button
            type="button"
            disabled={saving || renderingSlide}
            onClick={() => void handleDownload()}
            className="min-h-11 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Save Image</span>
          </button>
        </div>
      </div>
    </div>
  );
};
