import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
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
import type {MonthlyWrappedStats} from '../context/VaultContext';
import {ContentMixDonut} from './ContentMixDonut';

export type WrappedRecapPeriod = 'monthly' | 'yearly' | 'all_time';

interface TasteAnalyticsPageProps {
  open: boolean;
  onClose: () => void;
  contentMix: ContentMix;
  entries: WatchlistEntry[];
  streakDays: number;
  initialPeriod?: WrappedRecapPeriod;
  onPeriodChange?: (period: WrappedRecapPeriod) => void;
  monthlyWrappedStats?: MonthlyWrappedStats;
  yearlyWrappedStats?: MonthlyWrappedStats;
  allTimeWrappedStats?: MonthlyWrappedStats;
  onOpenWrapped?: (period?: WrappedRecapPeriod) => void;
}

const PERIOD_OPTIONS: ReadonlyArray<{value: WrappedRecapPeriod; label: string}> = [
  {value: 'monthly', label: 'Monthly'},
  {value: 'yearly', label: 'Yearly'},
  {value: 'all_time', label: 'All-Time'},
];

export const TasteAnalyticsPage: React.FC<TasteAnalyticsPageProps> = ({
  open,
  onClose,
  contentMix,
  entries,
  streakDays,
  initialPeriod = 'monthly',
  onPeriodChange,
  monthlyWrappedStats,
  yearlyWrappedStats,
  allTimeWrappedStats,
  onOpenWrapped,
}) => {
  const [period, setPeriod] = useState<WrappedRecapPeriod>(initialPeriod);

  useEffect(() => {
    if (open) {
      setPeriod(initialPeriod);
    }
  }, [open, initialPeriod]);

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

  const activeWrapped =
    period === 'all_time'
      ? allTimeWrappedStats
      : period === 'yearly'
      ? yearlyWrappedStats
      : monthlyWrappedStats;
  const wrappedTabIdx = period === 'monthly' ? 0 : period === 'yearly' ? 1 : 2;
  const maxGenre = Math.max(1, stats.topGenres[0]?.count ?? 1);
  const totalSafe = Math.max(1, stats.total);

  const handleSelectPeriod = (next: WrappedRecapPeriod) => {
    setPeriod(next);
    onPeriodChange?.(next);
  };

  return createPortal(
    <div
      data-testid="taste-analytics-page"
      data-ryu-hide="true"
      role="region"
      aria-label="Wrapped and Taste Analytics"
      className="fixed inset-0 z-[95] w-full max-w-full min-w-0 box-border rx-opaque-page flex flex-col overflow-hidden"
    >
      {/* Dedicated Sticky Page Header */}
      <header className="sticky top-0 z-30 shrink-0 w-full max-w-full min-w-0 box-border bg-[var(--bg-base)] border-b border-[var(--rx-border)] px-4 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top,0px),1rem)] lg:pt-[max(env(safe-area-inset-top,0px),0.75rem)]">
        <div className="max-w-2xl mx-auto flex items-center gap-3 w-full min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className="w-9 h-9 -ml-1 rounded-full hover:bg-[var(--rx-surface-hover)] flex items-center justify-center text-[var(--rx-text)] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <h1 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] truncate">
            Wrapped &amp; Analytics
          </h1>
        </div>
      </header>

      {/* Scrollable Wrapped Recap + Analytics Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 pt-4 pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-2xl mx-auto w-full space-y-6">
          {/* Monthly / Yearly / All-Time Wrapped Recap Card */}
          {activeWrapped && (
            <section
              data-testid="wrapped-recap-card"
              className="rx-hub-bento-card rounded-2xl p-4 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-[var(--rx-text)] leading-snug truncate">
                    {activeWrapped.monthLabel}
                  </h2>
                  <p className="text-xs text-[var(--rx-text-muted)] leading-snug truncate mt-0.5">
                    Top Genre:{' '}
                    <span className="text-[var(--rx-text)] font-medium">
                      {activeWrapped.topGenre}
                    </span>
                  </p>
                </div>
                {onOpenWrapped && (
                  <button
                    type="button"
                    data-testid="launch-wrapped-story-btn"
                    onClick={() => {
                      onClose();
                      onOpenWrapped(period);
                    }}
                    className="min-h-[36px] px-3.5 rounded-full bg-[var(--rx-accent)] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95 cursor-pointer"
                    style={{color: 'var(--rx-accent-ink, #FFFFFF)'}}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Open Story</span>
                  </button>
                )}
              </div>

              {/* Sliding Segmented Switcher: Monthly | Yearly | All-Time */}
              <div
                role="tablist"
                aria-label="Stats period"
                className="relative grid grid-cols-3 bg-[var(--rx-bg)] border border-[var(--rx-border)] rounded-full p-1"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] transition-transform duration-200 ease-out"
                  style={{
                    transform: `translate3d(${wrappedTabIdx * 100}%, 0, 0)`,
                  }}
                />
                {PERIOD_OPTIONS.map((opt) => {
                  const active = period === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectPeriod(opt.value)}
                      className={`relative z-10 min-h-[32px] px-2 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'text-[var(--rx-text)] font-semibold'
                          : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] font-medium'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* 3 Neutral Bento Stat Wells */}
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="rx-hub-bento-well rounded-xl py-3 px-2 text-center">
                  <div className="text-[20px] font-semibold text-[var(--rx-text)] leading-tight tabular-nums">
                    {activeWrapped.titlesCompleted.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--rx-text-muted)] mt-1">
                    Completed
                  </div>
                </div>
                <div className="rx-hub-bento-well rounded-xl py-3 px-2 text-center">
                  <div className="text-[20px] font-semibold text-[var(--rx-text)] leading-tight tabular-nums">
                    {activeWrapped.episodesLogged.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--rx-text-muted)] mt-1">
                    Episodes
                  </div>
                </div>
                <div className="rx-hub-bento-well rounded-xl py-3 px-2 text-center">
                  <div className="text-[20px] font-semibold text-[var(--rx-text)] leading-tight tabular-nums">
                    {activeWrapped.chaptersLogged.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--rx-text-muted)] mt-1">
                    Chapters
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Interactive Content Mix Donut & Tap-to-Inspect Medium Genres */}
          <section className="space-y-2">
            <ContentMixDonut contentMix={contentMix} entries={entries} />
          </section>

          {/* Lifetime Activity Snapshot */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-[var(--rx-border)]">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--rx-text-muted)]">
                <Play className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Episodes</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-[var(--rx-text)] tabular-nums">
                {stats.episodesLogged.toLocaleString()}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--rx-text-muted)]">
                <BookOpen className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                <span>Chapters</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-[var(--rx-text)] tabular-nums">
                {stats.chaptersLogged.toLocaleString()}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--rx-text-muted)]">
                <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Avg Score</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-[var(--rx-text)] tabular-nums">
                {stats.avgRating !== null ? stats.avgRating.toFixed(1) : '—'}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--rx-text-muted)]">
                <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span>Active Streak</span>
              </div>
              <div className="font-mono text-xl font-extrabold text-[var(--rx-text)] tabular-nums">
                {streakDays}d
              </div>
            </div>
          </section>

          {/* Shelf Status Breakdown */}
          <section className="pt-6 border-t border-[var(--rx-border)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--rx-text-muted)]">
                Library Status Breakdown
              </h2>
              <span className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                {stats.total.toLocaleString()} tracked
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                {
                  label: 'Watching',
                  count: stats.watching,
                  icon: Play,
                  color: 'text-sky-500',
                  bar: 'bg-sky-500',
                },
                {
                  label: 'Completed',
                  count: stats.completed,
                  icon: CheckCircle2,
                  color: 'text-emerald-500',
                  bar: 'bg-emerald-500',
                },
                {
                  label: 'Watch Later',
                  count: stats.watchLater,
                  icon: Clock,
                  color: 'text-amber-500',
                  bar: 'bg-amber-500',
                },
                {
                  label: 'Dropped',
                  count: stats.dropped,
                  icon: XCircle,
                  color: 'text-rose-500',
                  bar: 'bg-rose-500',
                },
              ].map((row) => {
                const Icon = row.icon;
                const pct = Math.round((row.count / totalSafe) * 100);
                return (
                  <div key={row.label} className="space-y-1.5 py-1">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-[var(--rx-text-muted)] font-medium truncate">
                        <Icon className={`w-3 h-3 shrink-0 ${row.color}`} />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="font-mono font-bold text-[var(--rx-text)] tabular-nums">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-[var(--rx-surface-hover)] overflow-hidden">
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
          <section className="pt-6 border-t border-[var(--rx-border)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-[var(--rx-text-muted)] shrink-0" />
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--rx-text-muted)]">
                  Top Genres &amp; Styles Overall
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                Top {stats.topGenres.length}
              </span>
            </div>

            {stats.topGenres.length === 0 ? (
              <p className="text-xs text-[var(--rx-text-muted)]">
                Add titles to your library to unlock your genre &amp; style profile.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {stats.topGenres.map((genre) => {
                  const pct = Math.max(10, Math.round((genre.count / maxGenre) * 100));
                  return (
                    <div key={genre.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--rx-text)] font-medium truncate">
                          {genre.name}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--rx-text-muted)] tabular-nums shrink-0 ml-2">
                          {genre.count} {genre.count === 1 ? 'title' : 'titles'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--rx-surface-hover)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--rx-accent)]"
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
                onOpenWrapped(period);
              }}
              className="rx-hub-bento-card w-full min-h-[48px] rounded-2xl px-4 text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-2 active:scale-[0.99] cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
              <span>Open Full Wrapped Story</span>
            </button>
          )}
        </div>
      </main>
    </div>,
    document.body
  );
};
