import React, {useEffect, useMemo} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  Sparkles,
  Star,
  Tag,
  XCircle,
} from 'lucide-react';
import {ContentMix, WatchlistEntry} from '../types/anime';
import {ContentMixDonut} from './ContentMixDonut';

interface TasteAnalyticsPageProps {
  open: boolean;
  onClose: () => void;
  contentMix: ContentMix;
  entries: WatchlistEntry[];
  streakDays: number;
  onOpenWrapped?: () => void;
}

export const TasteAnalyticsPage: React.FC<TasteAnalyticsPageProps> = ({
  open,
  onClose,
  contentMix,
  entries,
  streakDays,
  onOpenWrapped,
}) => {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const stats = useMemo(() => {
    let watching = 0;
    let completed = 0;
    let watchLater = 0;
    let dropped = 0;
    let episodesLogged = 0;
    let chaptersLogged = 0;
    let ratingSum = 0;
    let ratingCount = 0;
    const genreCounts = new Map<string, number>();

    for (const item of entries) {
      if (item.status === 'watching') watching += 1;
      else if (item.status === 'completed') completed += 1;
      else if (item.status === 'watch_later') watchLater += 1;
      else if (item.status === 'dropped') dropped += 1;

      const prog = Math.max(0, Number(item.episodesWatched) || 0);
      const isManga =
        item.mediaType === 'MANGA' ||
        item.format === 'MANGA' ||
        item.format === 'NOVEL' ||
        item.format === 'ONE_SHOT';
      if (isManga) {
        chaptersLogged += prog;
      } else {
        episodesLogged += prog;
      }

      if (typeof item.rating === 'number' && item.rating > 0) {
        ratingSum += item.rating;
        ratingCount += 1;
      }

      const seen = new Set<string>();
      for (const raw of [...(item.genres ?? []), ...(item.customTags ?? [])]) {
        if (typeof raw !== 'string') continue;
        const clean = raw.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        genreCounts.set(clean, (genreCounts.get(clean) ?? 0) + 1);
      }
    }

    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([name, count]) => ({name, count}));

    return {
      total: entries.length,
      watching,
      completed,
      watchLater,
      dropped,
      episodesLogged,
      chaptersLogged,
      avgRating: ratingCount > 0 ? ratingSum / ratingCount : null,
      ratingCount,
      topGenres,
    };
  }, [entries]);

  if (!open) return null;

  const maxGenre = Math.max(1, stats.topGenres[0]?.count ?? 1);
  const totalSafe = Math.max(1, stats.total);

  return createPortal(
    <div
      data-testid="taste-analytics-page"
      role="region"
      aria-label="Taste Analytics and Stats"
      className="fixed inset-0 z-[95] w-full max-w-full min-w-0 box-border bg-[#06080f] text-white flex flex-col overflow-hidden"
    >
      {/* Dedicated Sticky Page Header */}
      <header className="sticky top-0 z-30 shrink-0 w-full max-w-full min-w-0 box-border bg-[#080b14]/98 border-b border-white/[0.08] px-3.5 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top,0px),1.25rem)] lg:pt-[max(env(safe-area-inset-top,0px),0.9rem)]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3 w-full min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Profile</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <BarChart3 className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
            <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
              Taste Analytics &amp; Stats
            </h1>
          </div>
        </div>
      </header>

      {/* Scrollable Analytics Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-6 pt-4 pb-12">
        <div className="max-w-2xl mx-auto w-full space-y-4">
          {/* Interactive Content Mix Donut & Tap-to-Inspect Medium Genres */}
          <section className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-4 sm:p-5">
            <ContentMixDonut contentMix={contentMix} entries={entries} />
          </section>

          {/* Lifetime Activity Snapshot */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Play className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Episodes</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-white tabular-nums">
                {stats.episodesLogged.toLocaleString()}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <BookOpen className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span>Chapters</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-white tabular-nums">
                {stats.chaptersLogged.toLocaleString()}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Star className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Avg Score</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-amber-200 tabular-nums">
                {stats.avgRating !== null ? stats.avgRating.toFixed(1) : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>Active Streak</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-white tabular-nums">
                {streakDays}d
              </div>
            </div>
          </section>

          {/* Shelf Status Breakdown */}
          <section className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                Library Status Breakdown
              </h2>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {stats.total.toLocaleString()} tracked
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                {
                  label: 'Watching',
                  count: stats.watching,
                  icon: Play,
                  color: 'text-sky-400',
                  bar: 'bg-sky-400',
                },
                {
                  label: 'Completed',
                  count: stats.completed,
                  icon: CheckCircle2,
                  color: 'text-emerald-400',
                  bar: 'bg-emerald-400',
                },
                {
                  label: 'Watch Later',
                  count: stats.watchLater,
                  icon: Clock,
                  color: 'text-amber-300',
                  bar: 'bg-amber-300',
                },
                {
                  label: 'Dropped',
                  count: stats.dropped,
                  icon: XCircle,
                  color: 'text-rose-400',
                  bar: 'bg-rose-400',
                },
              ].map((row) => {
                const Icon = row.icon;
                const pct = Math.round((row.count / totalSafe) * 100);
                return (
                  <div
                    key={row.label}
                    className="rounded-xl bg-white/[0.03] px-3 py-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-slate-300 font-medium truncate">
                        <Icon className={`w-3 h-3 shrink-0 ${row.color}`} />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.bar}`}
                        style={{width: `${row.count > 0 ? Math.max(6, pct) : 0}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Overall Top Genres & Styles */}
          <section className="rounded-2xl bg-[#0B0F1A] border border-white/[0.08] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                  Top Genres &amp; Styles Overall
                </h2>
              </div>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                Top {stats.topGenres.length}
              </span>
            </div>

            {stats.topGenres.length === 0 ? (
              <p className="text-xs text-slate-400">
                Add titles to your vault to unlock your genre &amp; style profile.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                {stats.topGenres.map((genre) => {
                  const pct = Math.max(10, Math.round((genre.count / maxGenre) * 100));
                  return (
                    <div key={genre.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-100 font-medium truncate">{genre.name}</span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0 ml-2">
                          {genre.count} {genre.count === 1 ? 'title' : 'titles'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--rx-accent)] to-amber-400"
                          style={{width: `${pct}%`}}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {onOpenWrapped && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWrapped();
              }}
              className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-rose-500/20 via-amber-500/15 to-rose-500/20 hover:from-rose-500/30 hover:to-amber-500/25 border border-amber-400/30 px-4 text-xs font-semibold text-amber-100 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Open Full Wrapped Story</span>
            </button>
          )}
        </div>
      </main>
    </div>,
    document.body
  );
};
