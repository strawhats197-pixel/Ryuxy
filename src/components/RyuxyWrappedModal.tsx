import React, {useEffect, useMemo, useState} from 'react';
import {Download, Loader2, Share2, Sparkles, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  computeLifetimeLevel,
  computeSeasonalRank,
  fetchWrappedPersona,
} from '../services/appMeta';
import {
  generateWrappedShareCardBlob,
  saveCardBlobToDevice,
  shareOrDownloadCardBlob,
} from '../services/shareCard';

interface RyuxyWrappedModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'monthly' | 'yearly';
}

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
  const [personaTitle, setPersonaTitle] = useState('Crimson Vault Tactician');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [renderingCard, setRenderingCard] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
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
    let bestBackdrop: string | null = null;
    let bestScore = -1;

    for (const item of watchlistArray) {
      if (typeof item.rating === 'number' && item.rating > 0) {
        ratedSum += item.rating;
        ratedCount += 1;
      }
      for (const g of item.genres || []) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
      if (item.coverImage) {
        const s = (item.rating ?? 0) * 10 + (item.status === 'completed' ? 5 : 0);
        if (s > bestScore) {
          bestScore = s;
          bestBackdrop = item.coverImage;
        }
      }
    }
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g);

    return {
      totalTitles: watchlistArray.length,
      avgRating: ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '—',
      topGenres: topGenres.length > 0 ? topGenres : [activeWrapped.topGenre || 'Action'],
      backdropImageUrl: bestBackdrop,
    };
  }, [watchlistArray, activeWrapped.topGenre]);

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

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    setRenderingCard(true);

    void generateWrappedShareCardBlob({
      displayName: currentUserProfile.displayName || 'Ryuxy Explorer',
      mode,
      periodLabel: activeWrapped.monthLabel,
      avatarUrl: activeAvatarUrl || currentUserProfile.photoURL,
      backdropImageUrl: overallSummary.backdropImageUrl,
      seasonalRank: seasonal.rank,
      lifetimeLevel: level,
      titlesCompleted: activeWrapped.titlesCompleted,
      episodesLogged: activeWrapped.episodesLogged,
      chaptersLogged: activeWrapped.chaptersLogged,
      moviesLogged: activeWrapped.moviesLogged,
      topGenre: activeWrapped.topGenre,
      streak: activeWrapped.streak,
      animePct: contentMix.animePct,
      mangaPct: contentMix.mangaPct,
      cinemaPct: contentMix.cinemaPct,
      personaTitle,
    })
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setCardBlob(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
      })
      .catch(() => {
        if (!cancelled) setFeedback('Could not render 9:16 card preview.');
      })
      .finally(() => {
        if (!cancelled) setRenderingCard(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    mode,
    activeWrapped,
    currentUserProfile.displayName,
    currentUserProfile.photoURL,
    activeAvatarUrl,
    overallSummary.backdropImageUrl,
    seasonal.rank,
    level,
    contentMix.animePct,
    contentMix.mangaPct,
    contentMix.cinemaPct,
    personaTitle,
  ]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const ensureBlob = async () => {
    if (cardBlob) return cardBlob;
    return generateWrappedShareCardBlob({
      displayName: currentUserProfile.displayName || 'Ryuxy Explorer',
      mode,
      periodLabel: activeWrapped.monthLabel,
      avatarUrl: activeAvatarUrl || currentUserProfile.photoURL,
      backdropImageUrl: overallSummary.backdropImageUrl,
      seasonalRank: seasonal.rank,
      lifetimeLevel: level,
      titlesCompleted: activeWrapped.titlesCompleted,
      episodesLogged: activeWrapped.episodesLogged,
      chaptersLogged: activeWrapped.chaptersLogged,
      moviesLogged: activeWrapped.moviesLogged,
      topGenre: activeWrapped.topGenre,
      streak: activeWrapped.streak,
      animePct: contentMix.animePct,
      mangaPct: contentMix.mangaPct,
      cinemaPct: contentMix.cinemaPct,
      personaTitle,
    });
  };

  const handleShare = async () => {
    setSharing(true);
    setFeedback(null);
    try {
      const blob = await ensureBlob();
      const res = await shareOrDownloadCardBlob({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}.png`,
        title: `Ryuxy ${activeWrapped.monthLabel} Wrapped`,
        text: `${currentUserProfile.displayName}'s ${activeWrapped.monthLabel} Recap on Ryuxy`,
      });
      setFeedback(res === 'shared' ? 'Story card ready to share!' : 'Saved 9:16 card image!');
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
      const blob = await ensureBlob();
      const saveRes = await saveCardBlobToDevice({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}.png`,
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

  return (
    <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md space-y-3 my-auto">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>Ryuxy Wrapped · 9:16 Story</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="grid grid-cols-2 rounded-xl bg-white/10 p-0.5 border border-white/10 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMode('monthly')}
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
                onClick={() => setMode('yearly')}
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

        {/* Live 9:16 Story Preview */}
        <div className="relative mx-auto w-full max-w-[300px] aspect-[9/16] rounded-3xl overflow-hidden border border-amber-300/25 bg-[#06070B] shadow-[0_24px_70px_rgba(225,29,72,0.22)] flex items-center justify-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${activeWrapped.monthLabel} Ryuxy Wrapped 9:16 Story Card`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--rx-accent-bright)]" />
              <span>Rendering 9:16 Story Card...</span>
            </div>
          )}
          {renderingCard && previewUrl && (
            <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-black/70 text-[10px] text-white inline-flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              Updating...
            </div>
          )}
        </div>

        {feedback && (
          <div className="text-center text-xs font-semibold text-emerald-300">{feedback}</div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={sharing || renderingCard}
            onClick={() => void handleShare()}
            className="rx-pill-cta min-h-11 px-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {sharing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            <span>Share Story</span>
          </button>

          <button
            type="button"
            disabled={saving || renderingCard}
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
