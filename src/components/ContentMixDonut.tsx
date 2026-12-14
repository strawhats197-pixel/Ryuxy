import React, {useMemo, useState} from 'react';
import {ChevronDown, ChevronUp, Sparkles, Tag} from 'lucide-react';
import {
  ContentMix,
  GenreStat,
  MediaFormat,
  MediaType,
  TopGenresByMedium,
} from '../types/anime';

export type DonutMediumKey = 'anime' | 'manga' | 'cinema';

export interface DonutSourceEntry {
  anilistId?: number;
  tmdbId?: number | null;
  mediaType?: MediaType;
  format?: MediaFormat;
  genres?: string[];
  customTags?: string[];
}

const MEDIUM_META: Record<
  DonutMediumKey,
  {
    label: string;
    hex: string;
    dotClass: string;
    barClass: string;
    activePillClass: string;
    badgeTextClass: string;
  }
> = {
  anime: {
    label: 'Anime',
    hex: '#F43F5E',
    dotClass: 'bg-rose-500',
    barClass: 'bg-gradient-to-r from-rose-500 to-rose-400',
    activePillClass: 'border-rose-400/70 bg-rose-500/15 text-white ring-1 ring-rose-400/40',
    badgeTextClass: 'text-rose-300',
  },
  manga: {
    label: 'Manga',
    hex: '#8B5CF6',
    dotClass: 'bg-violet-500',
    barClass: 'bg-gradient-to-r from-violet-500 to-violet-400',
    activePillClass: 'border-violet-400/70 bg-violet-500/15 text-white ring-1 ring-violet-400/40',
    badgeTextClass: 'text-violet-300',
  },
  cinema: {
    label: 'Cinema',
    hex: '#22D3EE',
    dotClass: 'bg-cyan-400',
    barClass: 'bg-gradient-to-r from-cyan-400 to-sky-400',
    activePillClass: 'border-cyan-400/70 bg-cyan-500/15 text-white ring-1 ring-cyan-400/40',
    badgeTextClass: 'text-cyan-300',
  },
};

export function classifyEntryMedium(entry: DonutSourceEntry): DonutMediumKey {
  const isCinema =
    entry.mediaType === 'CINEMA' ||
    Boolean(entry.tmdbId) ||
    (typeof entry.anilistId === 'number' && entry.anilistId >= 100_000_000);
  if (isCinema) return 'cinema';

  const isManga =
    entry.mediaType === 'MANGA' ||
    entry.format === 'MANGA' ||
    entry.format === 'NOVEL' ||
    entry.format === 'ONE_SHOT';
  if (isManga) return 'manga';

  return 'anime';
}

function normalizeGenreLabel(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (/^sci-?fi$/i.test(cleaned)) return 'Sci-Fi';
  if (/^slice of life$/i.test(cleaned)) return 'Slice of Life';
  return cleaned
    .split(' ')
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
    .slice(0, 40);
}

export function computeTopGenresByMedium(entries: DonutSourceEntry[]): TopGenresByMedium {
  const buckets: Record<DonutMediumKey, Map<string, number>> = {
    anime: new Map(),
    manga: new Map(),
    cinema: new Map(),
  };

  for (const entry of entries) {
    const medium = classifyEntryMedium(entry);
    const seenForEntry = new Set<string>();
    const rawTags = [...(entry.genres ?? []), ...(entry.customTags ?? [])];
    for (const rawTag of rawTags) {
      if (typeof rawTag !== 'string') continue;
      const label = normalizeGenreLabel(rawTag);
      if (!label) continue;
      const key = label.toLowerCase();
      if (seenForEntry.has(key)) continue;
      seenForEntry.add(key);
      const map = buckets[medium];
      map.set(label, (map.get(label) ?? 0) + 1);
    }
  }

  const sortBucket = (map: Map<string, number>): GenreStat[] =>
    Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([name, count]) => ({name, count}));

  return {
    anime: sortBucket(buckets.anime),
    manga: sortBucket(buckets.manga),
    cinema: sortBucket(buckets.cinema),
  };
}

interface ContentMixDonutProps {
  contentMix: ContentMix;
  entries?: DonutSourceEntry[];
  topGenres?: TopGenresByMedium;
  compact?: boolean;
  horizontal?: boolean;
  borderless?: boolean;
}

export const ContentMixDonut: React.FC<ContentMixDonutProps> = ({
  contentMix,
  entries,
  topGenres,
  compact = false,
  horizontal = false,
  borderless = false,
}) => {
  const [selectedMedium, setSelectedMedium] = useState<DonutMediumKey | null>(null);

  const total = contentMix.totalTracked || 0;
  const computedGenres = useMemo(() => {
    if (entries && entries.length > 0) {
      return computeTopGenresByMedium(entries);
    }
    return topGenres ?? {};
  }, [entries, topGenres]);

  const segments = useMemo(() => {
    if (total <= 0) return [];
    const cinemaPctRaw =
      typeof contentMix.cinemaPct === 'number'
        ? contentMix.cinemaPct
        : Math.min(
            100,
            (contentMix.moviePct ?? 0) +
              (contentMix.seriesPct ?? 0) +
              (contentMix.kdramaPct ?? 0)
          );
    const animeCount =
      contentMix.animeCount ?? Math.round((contentMix.animePct / 100) * total);
    const mangaCount =
      contentMix.mangaCount ?? Math.round((contentMix.mangaPct / 100) * total);
    const cinemaCount =
      contentMix.cinemaCount ?? Math.round((cinemaPctRaw / 100) * total);

    const raw = [
      {
        key: 'anime' as DonutMediumKey,
        label: MEDIUM_META.anime.label,
        pct: contentMix.animePct,
        count: animeCount,
        hex: MEDIUM_META.anime.hex,
        dotClass: MEDIUM_META.anime.dotClass,
      },
      {
        key: 'manga' as DonutMediumKey,
        label: MEDIUM_META.manga.label,
        pct: contentMix.mangaPct,
        count: mangaCount,
        hex: MEDIUM_META.manga.hex,
        dotClass: MEDIUM_META.manga.dotClass,
      },
      {
        key: 'cinema' as DonutMediumKey,
        label: MEDIUM_META.cinema.label,
        pct: cinemaPctRaw,
        count: cinemaCount,
        hex: MEDIUM_META.cinema.hex,
        dotClass: MEDIUM_META.cinema.dotClass,
      },
    ].filter((s) => s.count > 0 || s.pct > 0);

    return raw;
  }, [contentMix, total]);

  const svgMetrics = useMemo(() => {
    const size = 180;
    const cx = size / 2;
    const cy = size / 2;
    const r = 64;
    const circumference = 2 * Math.PI * r;
    const totalCount = Math.max(
      segments.reduce((sum, s) => sum + (s.count > 0 ? s.count : s.pct), 0),
      1
    );
    const gap = segments.length > 1 ? 4 : 0;

    let offsetAcc = 0;
    const arcs = segments.map((seg) => {
      const weight = seg.count > 0 ? seg.count : seg.pct;
      const rawLength = (weight / totalCount) * circumference;
      const drawLength = Math.max(segments.length > 1 ? 8 : circumference, rawLength - gap);
      const dashOffset = -offsetAcc;
      offsetAcc += rawLength;
      return {
        ...seg,
        dashArray: `${drawLength} ${circumference}`,
        dashOffset,
      };
    });

    return {size, cx, cy, r, circumference, arcs};
  }, [segments]);

  if (total <= 0 || segments.length === 0) {
    return (
      <div
        className={
          horizontal
            ? 'space-y-2'
            : borderless
            ? 'border-t border-white/[0.06] pt-4 space-y-3'
            : compact
            ? 'rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 p-3.5 space-y-3'
            : 'space-y-3'
        }
      >
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Content Mix</span>
          <span className="font-mono text-slate-400 tabular-nums">0 titles</span>
        </div>

        <div className={horizontal ? 'flex items-center gap-3.5' : 'flex flex-col sm:flex-row items-center gap-4 sm:gap-6'}>
          <div
            className={`relative shrink-0 flex items-center justify-center ${
              horizontal ? 'w-[88px] h-[88px]' : compact ? 'w-32 h-32' : 'w-36 h-36 sm:w-40 sm:h-40'
            }`}
          >
            <svg
              viewBox={`0 0 ${svgMetrics.size} ${svgMetrics.size}`}
              className="w-full h-full -rotate-90 overflow-visible"
              role="img"
              aria-label="Content Mix donut chart: 0 tracked titles"
            >
              <circle
                cx={svgMetrics.cx}
                cy={svgMetrics.cy}
                r={svgMetrics.r}
                fill="none"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth={horizontal ? 22 : 20}
              />
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span
                className={`font-mono font-extrabold text-slate-300 tabular-nums leading-none ${
                  horizontal ? 'text-base' : compact ? 'text-xl' : 'text-2xl'
                }`}
              >
                0
              </span>
              <span className={`${horizontal ? 'text-[8px]' : 'text-[10px]'} font-bold uppercase tracking-widest text-slate-500 mt-0.5`}>
                TITLES
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            {horizontal ? (
              <p className="text-xs text-slate-400">No tracked titles synced yet</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {(['anime', 'manga', 'cinema'] as DonutMediumKey[]).map((key) => {
                    const meta = MEDIUM_META[key];
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums border bg-white/[0.03] border-white/10 text-slate-400"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 opacity-50 ${meta.dotClass}`} />
                        <span>{meta.label} 0% • 0</span>
                      </span>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-slate-500 shrink-0" />
                  <span>No tracked titles synced yet</span>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const activeSeg = selectedMedium
    ? segments.find((s) => s.key === selectedMedium) ?? null
    : null;
  const activeGenres: GenreStat[] = selectedMedium
    ? computedGenres[selectedMedium] ?? []
    : [];
  const maxGenreCount = Math.max(1, ...activeGenres.map((g) => g.count));

  const toggleMedium = (key: DonutMediumKey) => {
    setSelectedMedium((prev) => (prev === key ? null : key));
  };

  if (horizontal) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-4 min-w-0">
          {/* Compact 88px Donut on the Left */}
          <div className="relative shrink-0 w-[88px] h-[88px] flex items-center justify-center">
            <svg
              viewBox={`0 0 ${svgMetrics.size} ${svgMetrics.size}`}
              className="w-full h-full -rotate-90 overflow-visible"
              role="img"
              aria-label={`Content Mix donut chart: ${segments
                .map((s) => `${s.label} ${s.pct}% (${s.count})`)
                .join(', ')}`}
            >
              <circle
                cx={svgMetrics.cx}
                cy={svgMetrics.cy}
                r={svgMetrics.r}
                fill="none"
                stroke="rgba(255,255,255,0.07)"
                strokeWidth={22}
              />
              {svgMetrics.arcs.map((arc) => {
                const isSelected = selectedMedium === arc.key;
                const isDimmed = selectedMedium !== null && !isSelected;
                return (
                  <circle
                    key={arc.key}
                    cx={svgMetrics.cx}
                    cy={svgMetrics.cy}
                    r={svgMetrics.r}
                    fill="none"
                    stroke={arc.hex}
                    strokeWidth={isSelected ? 26 : 22}
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                    strokeLinecap="butt"
                    opacity={isDimmed ? 0.35 : 1}
                    style={{
                      filter: isSelected ? `drop-shadow(0 0 8px ${arc.hex}88)` : undefined,
                    }}
                    className="cursor-pointer transition-all duration-300 focus:outline-none"
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Inspect top genres for ${arc.label}: ${arc.pct}% (${arc.count} titles)`}
                    onClick={() => toggleMedium(arc.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleMedium(arc.key);
                      }
                    }}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className="font-mono text-base font-extrabold text-white tabular-nums leading-none">
                {activeSeg ? activeSeg.count : total}
              </span>
              <span className="text-[8px] font-bold uppercase tracking-widest text-slate-400 mt-0.5 truncate max-w-[54px]">
                {activeSeg ? activeSeg.label : 'TITLES'}
              </span>
            </div>
          </div>

          {/* Clean Borderless Legend & Counts on the Right */}
          <div className="flex-1 min-w-0 space-y-1">
            {segments.map((seg) => {
              const isSelected = selectedMedium === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => toggleMedium(seg.key)}
                  aria-pressed={isSelected}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white/[0.08] text-white'
                      : 'hover:bg-white/[0.04] text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span className="font-semibold truncate">{seg.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums shrink-0">
                    <span className="text-white font-semibold">{seg.pct}%</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{seg.count}</span>
                    {isSelected ? (
                      <ChevronUp className="w-3 h-3 text-slate-300" />
                    ) : (
                      <ChevronDown className="w-3 h-3 text-slate-500" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Borderless Expanded Top Genres & Styles */}
        {selectedMedium && activeSeg && (
          <div className="border-t border-white/[0.06] pt-2.5 space-y-2 animate-in fade-in duration-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <Tag className={`w-3 h-3 ${MEDIUM_META[selectedMedium].badgeTextClass}`} />
                <span>Top {activeSeg.label} Genres</span>
              </div>
              <span className="text-[10.5px] font-mono text-slate-400 tabular-nums">
                {activeSeg.count} {activeSeg.count === 1 ? 'title' : 'titles'}
              </span>
            </div>

            {activeGenres.length === 0 ? (
              <p className="text-xs text-slate-400">
                No genre tags synced for {activeSeg.label} titles yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {activeGenres.slice(0, 4).map((genre) => {
                  const barWidth = Math.max(12, Math.round((genre.count / maxGenreCount) * 100));
                  return (
                    <div key={genre.name} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-200 font-medium truncate">{genre.name}</span>
                        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums shrink-0 ml-1.5">
                          {genre.count}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${MEDIUM_META[selectedMedium].barClass}`}
                          style={{width: `${barWidth}%`}}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        borderless
          ? 'border-t border-white/[0.06] pt-4 space-y-3'
          : compact
          ? 'rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 p-3.5 space-y-3'
          : 'space-y-3'
      }
    >
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <span>Content Mix Breakdown</span>
        <span className="font-mono text-slate-300 tabular-nums">{total} titles</span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
        {/* SVG Circular Donut Chart */}
        <div
          className={`relative shrink-0 flex items-center justify-center ${
            compact ? 'w-32 h-32' : 'w-36 h-36 sm:w-40 sm:h-40'
          }`}
        >
          <svg
            viewBox={`0 0 ${svgMetrics.size} ${svgMetrics.size}`}
            className="w-full h-full -rotate-90 overflow-visible"
            role="img"
            aria-label={`Content Mix donut chart: ${segments
              .map((s) => `${s.label} ${s.pct}% (${s.count})`)
              .join(', ')}`}
          >
            <circle
              cx={svgMetrics.cx}
              cy={svgMetrics.cy}
              r={svgMetrics.r}
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth={20}
            />
            {svgMetrics.arcs.map((arc) => {
              const isSelected = selectedMedium === arc.key;
              const isDimmed = selectedMedium !== null && !isSelected;
              return (
                <circle
                  key={arc.key}
                  cx={svgMetrics.cx}
                  cy={svgMetrics.cy}
                  r={svgMetrics.r}
                  fill="none"
                  stroke={arc.hex}
                  strokeWidth={isSelected ? 24 : 20}
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                  opacity={isDimmed ? 0.35 : 1}
                  style={{
                    filter: isSelected ? `drop-shadow(0 0 8px ${arc.hex}88)` : undefined,
                  }}
                  className="cursor-pointer transition-all duration-300 focus:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`Inspect top genres for ${arc.label}: ${arc.pct}% (${arc.count} titles)`}
                  onClick={() => toggleMedium(arc.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleMedium(arc.key);
                    }
                  }}
                />
              );
            })}
          </svg>

          {/* Center Label */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span
              className={`font-mono font-extrabold text-white tabular-nums leading-none ${
                compact ? 'text-xl' : 'text-2xl'
              }`}
            >
              {activeSeg ? activeSeg.count : total}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">
              {activeSeg ? activeSeg.label : 'TITLES'}
            </span>
          </div>
        </div>

        {/* Interactive Legend Pills */}
        <div className="flex-1 w-full space-y-2">
          <div className="flex flex-wrap gap-2">
            {segments.map((seg) => {
              const isSelected = selectedMedium === seg.key;
              const meta = MEDIUM_META[seg.key];
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => toggleMedium(seg.key)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums border transition-all ${
                    isSelected
                      ? meta.activePillClass
                      : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                  <span>
                    {seg.label} {seg.pct}% • {seg.count}
                  </span>
                  {isSelected ? (
                    <ChevronUp className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
            <span>
              {activeSeg
                ? `Showing Top Genres & Styles for ${activeSeg.label} (tap again to collapse)`
                : 'Tap a segment or legend pill to inspect Top Genres & Styles'}
            </span>
          </p>
        </div>
      </div>

      {/* Expanded Top Genres & Styles Breakdown */}
      {selectedMedium && activeSeg && (
        <div
          className={
            compact
              ? 'rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3.5 space-y-2.5 animate-in fade-in duration-200'
              : 'pt-3.5 border-t border-white/[0.06] space-y-2.5 animate-in fade-in duration-200'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Tag className={`w-3.5 h-3.5 ${MEDIUM_META[selectedMedium].badgeTextClass}`} />
              <span>Top {activeSeg.label} Genres &amp; Styles</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {activeSeg.count} {activeSeg.count === 1 ? 'title' : 'titles'}
            </span>
          </div>

          {activeGenres.length === 0 ? (
            <p className="text-xs text-slate-400 py-1">
              No genre tags synced for {activeSeg.label} titles yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              {activeGenres.map((genre) => {
                const barWidth = Math.max(12, Math.round((genre.count / maxGenreCount) * 100));
                return (
                  <div key={genre.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-medium truncate">{genre.name}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0 ml-2">
                        {genre.count} {genre.count === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${MEDIUM_META[selectedMedium].barClass}`}
                        style={{width: `${barWidth}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
