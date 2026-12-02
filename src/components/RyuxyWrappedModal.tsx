import React, {useEffect, useMemo, useRef, useState} from 'react';
import html2canvas from 'html2canvas';
import {Crown, Download, Flame, Loader2, Sparkles, Star, Trophy, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {computeLifetimeLevel, computeSeasonalRank, fetchWrappedPersona} from '../services/appMeta';

interface RyuxyWrappedModalProps {
  open: boolean;
  onClose: () => void;
}

export const RyuxyWrappedModal: React.FC<RyuxyWrappedModalProps> = ({open, onClose}) => {
  const {watchlistArray, currentUserProfile, xpStats, preferences} = useVault();
  const cardRef = useRef<HTMLDivElement>(null);
  const [persona, setPersona] = useState<{personaTitle: string; tagline: string}>({
    personaTitle: 'Crimson Vault Tactician',
    tagline: 'Every season conquered leaves a sharper legend behind.',
  });
  const [loadingPersona, setLoadingPersona] = useState(false);
  const [exporting, setExporting] = useState(false);

  const stats = useMemo(() => {
    let totalEpisodes = 0;
    let totalChapters = 0;
    let completedCount = 0;
    let ratedSum = 0;
    let ratedCount = 0;
    const genreCounts = new Map<string, number>();

    for (const item of watchlistArray) {
      const isManga =
        item.mediaType === 'MANGA' ||
        item.format === 'MANGA' ||
        item.format === 'NOVEL' ||
        item.format === 'ONE_SHOT';
      if (isManga) {
        totalChapters += Math.max(0, item.episodesWatched || 0);
      } else {
        totalEpisodes += Math.max(0, item.episodesWatched || 0);
      }
      if (item.status === 'completed') completedCount += 1;
      if (typeof item.rating === 'number' && item.rating > 0) {
        ratedSum += item.rating;
        ratedCount += 1;
      }
      for (const g of item.genres || []) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }

    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const topRated = [...watchlistArray]
      .filter((w) => Boolean(w.coverImage))
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, 4);

    return {
      totalTitles: watchlistArray.length,
      totalEpisodes,
      totalChapters,
      completedCount,
      avgRating: ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '—',
      topGenres,
      topRated,
    };
  }, [watchlistArray]);

  const {level} = computeLifetimeLevel(xpStats.lifetimeXP);
  const seasonal = computeSeasonalRank(xpStats.seasonalXP);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingPersona(true);
    void fetchWrappedPersona({
      stats: {
        totalTitles: stats.totalTitles,
        totalEpisodes: stats.totalEpisodes,
        totalChapters: stats.totalChapters,
        completedCount: stats.completedCount,
        avgRating: stats.avgRating,
        topGenres: stats.topGenres.map(([g]) => g),
        seasonalRank: seasonal.rank,
        level,
      },
      apiKey: preferences.aiApiKey,
      aiProvider: preferences.aiProvider,
      aiModel: preferences.aiModel,
      aiBaseUrl: preferences.aiBaseUrl,
    })
      .then((res) => {
        if (!cancelled) setPersona(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingPersona(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    stats,
    seasonal.rank,
    level,
    preferences.aiApiKey,
    preferences.aiProvider,
    preferences.aiModel,
    preferences.aiBaseUrl,
  ]);

  if (!open) return null;

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#090A0F',
      });
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `ryuxy-wrapped-${Date.now()}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  const maxGenre = stats.topGenres[0]?.[1] || 1;

  return (
    <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md space-y-3 my-auto">
        <div className="flex items-center justify-between px-1">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            Ryuxy Wrapped · 9:16 Share Card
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

        {/* 9:16 Shareable Card Canvas */}
        <div
          ref={cardRef}
          className="relative rounded-3xl overflow-hidden border border-white/20 bg-gradient-to-br from-[#141622] via-[#0B0C12] to-[#07080D] p-5 shadow-2xl space-y-4"
        >
          <div
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-35 blur-3xl"
            style={{background: 'var(--rx-accent)'}}
          />
          <div
            className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full opacity-25 blur-3xl"
            style={{background: 'var(--rx-secondary)'}}
          />

          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {currentUserProfile.photoURL ? (
                <img
                  src={currentUserProfile.photoURL}
                  alt={currentUserProfile.displayName}
                  className="h-11 w-11 rounded-2xl object-cover border border-white/20"
                />
              ) : (
                <div className="h-11 w-11 rounded-2xl bg-[var(--rx-accent-soft)] flex items-center justify-center font-bold text-white">
                  {currentUserProfile.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <div className="text-sm font-bold text-white">{currentUserProfile.displayName}</div>
                <div className="text-[11px] text-slate-400">
                  Lv.{level} · {seasonal.rank} Tier
                </div>
              </div>
            </div>
            <div className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-widest text-[var(--rx-accent-text)]">
              RYUXY WRAPPED
            </div>
          </div>

          {/* Persona Banner */}
          <div className="relative rounded-2xl p-4 bg-white/[0.04] border border-white/15 space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              Otaku Persona
            </div>
            <div className="text-lg font-extrabold text-white">
              {loadingPersona ? 'Analyzing Vault...' : persona.personaTitle}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{persona.tagline}</p>
          </div>

          {/* Stats Grid */}
          <div className="relative grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/10">
              <div className="text-[11px] text-slate-400">Episodes Watched</div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {stats.totalEpisodes.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/10">
              <div className="text-[11px] text-slate-400">Manga Chapters</div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {stats.totalChapters.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/10">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-400" /> Completed
              </div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {stats.completedCount}
              </div>
            </div>
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/10">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Flame className="w-3 h-3 text-orange-400" /> Daily Streak
              </div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {xpStats.dailyStreak}d · ★ {stats.avgRating}
              </div>
            </div>
          </div>

          {/* Top Genres */}
          {stats.topGenres.length > 0 && (
            <div className="relative space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Top Genres
              </div>
              {stats.topGenres.map(([genre, count]) => (
                <div key={genre} className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-200">
                    <span>{genre}</span>
                    <span className="tabular-nums text-slate-400">{count} titles</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.round((count / maxGenre) * 100)}%`,
                        background: 'var(--rx-accent)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Top Posters */}
          {stats.topRated.length > 0 && (
            <div className="relative space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Star className="w-3 h-3 text-amber-400" /> Standout Picks
              </div>
              <div className="grid grid-cols-4 gap-2">
                {stats.topRated.map((item) => (
                  <div key={item.anilistId} className="space-y-1">
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      className="w-full aspect-[2/3] object-cover rounded-xl border border-white/15"
                    />
                    <div className="text-[10px] text-slate-300 truncate">{item.title}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleDownloadPng()}
          className="rx-pill-cta w-full min-h-11 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {exporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Rendering PNG...
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Download Wrapped Card (9:16 PNG)
            </>
          )}
        </button>
      </div>
    </div>
  );
};
