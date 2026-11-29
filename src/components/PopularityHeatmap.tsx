import React, {useEffect, useMemo, useRef, useState} from 'react';
import * as d3 from 'd3';
import {BarChart3, Flame, LogIn, Users} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getThemeMeta} from '../services/appMeta';
import {AnimeMedia, GroupWatchlistEntry} from '../types/anime';

interface PopularityHeatmapProps {
  knownMedia: AnimeMedia[];
  onSelectAnimeId: (id: number) => void;
}

type HeatmapMode = 'genres' | 'series';

interface MatrixColumn {
  key: 'watching' | 'watch_later' | 'completed' | 'mustWatch';
  label: string;
  shortLabel: string;
}

const COLUMNS: MatrixColumn[] = [
  {key: 'watching', label: 'Watching', shortLabel: 'Watching'},
  {key: 'watch_later', label: 'Watch Later', shortLabel: 'Later'},
  {key: 'completed', label: 'Completed', shortLabel: 'Done'},
  {key: 'mustWatch', label: 'Must Watch', shortLabel: 'Must'},
];

interface HeatmapCell {
  rowId: string;
  rowLabel: string;
  anilistId?: number;
  colKey: MatrixColumn['key'];
  colLabel: string;
  count: number;
  friends: string[];
  titles: string[];
}

export const PopularityHeatmap: React.FC<PopularityHeatmapProps> = ({
  knownMedia,
  onSelectAnimeId,
}) => {
  const {user, groupWatchlist, watchlistArray, preferences, requestSignIn} = useVault();
  const [mode, setMode] = useState<HeatmapMode>('genres');
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const themeMeta = useMemo(() => getThemeMeta(preferences.theme), [preferences.theme]);

  const genreLookup = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const m of knownMedia) {
      if (m.genres?.length) map.set(m.id, m.genres);
    }
    return map;
  }, [knownMedia]);

  const effectiveEntries = useMemo<GroupWatchlistEntry[]>(() => {
    if (user && groupWatchlist.length > 0) {
      return groupWatchlist.map((item) => ({
        ...item,
        genres: item.genres?.length ? item.genres : genreLookup.get(item.anilistId) ?? [],
      }));
    }
    if (watchlistArray.length > 0) {
      return watchlistArray.map((item) => ({
        uid: item.uid || 'local',
        userName: user?.displayName || 'You',
        anilistId: item.anilistId,
        title: item.title,
        coverImage: item.coverImage,
        format: item.format,
        status: item.status,
        episodesWatched: item.episodesWatched,
        rating: item.rating ?? null,
        mustWatch: item.mustWatch,
        genres: item.genres?.length ? item.genres : genreLookup.get(item.anilistId) ?? [],
        visibility: 'friends',
      }));
    }
    return [];
  }, [user, groupWatchlist, watchlistArray, genreLookup]);

  const uniqueFriendsCount = useMemo(() => {
    return new Set(effectiveEntries.map((e) => e.uid)).size;
  }, [effectiveEntries]);

  const {rows, cells, maxCount} = useMemo(() => {
    if (effectiveEntries.length === 0) {
      return {
        rows: [] as {id: string; label: string; anilistId?: number}[],
        cells: [] as HeatmapCell[],
        maxCount: 0,
      };
    }

    if (mode === 'genres') {
      const genreBuckets = new Map<
        string,
        {
          totalWeight: number;
          cols: Record<MatrixColumn['key'], {count: number; friends: Set<string>; titles: Set<string>}>;
        }
      >();

      const ensureBucket = (genre: string) => {
        let bucket = genreBuckets.get(genre);
        if (!bucket) {
          bucket = {
            totalWeight: 0,
            cols: {
              watching: {count: 0, friends: new Set(), titles: new Set()},
              watch_later: {count: 0, friends: new Set(), titles: new Set()},
              completed: {count: 0, friends: new Set(), titles: new Set()},
              mustWatch: {count: 0, friends: new Set(), titles: new Set()},
            },
          };
          genreBuckets.set(genre, bucket);
        }
        return bucket;
      };

      for (const entry of effectiveEntries) {
        const entryGenres = entry.genres.length > 0 ? entry.genres : ['Uncategorized'];
        for (const g of entryGenres) {
          const b = ensureBucket(g);
          b.totalWeight += entry.status === 'watching' ? 2 : 1;
          if (
            entry.status === 'watching' ||
            entry.status === 'watch_later' ||
            entry.status === 'completed'
          ) {
            b.cols[entry.status].count += 1;
            b.cols[entry.status].friends.add(entry.userName);
            b.cols[entry.status].titles.add(entry.title);
          }
          if (entry.mustWatch) {
            b.cols.mustWatch.count += 1;
            b.cols.mustWatch.friends.add(entry.userName);
            b.cols.mustWatch.titles.add(entry.title);
          }
        }
      }

      const sortedRows: {id: string; label: string; anilistId?: number}[] = Array.from(
        genreBuckets.entries()
      )
        .sort((a, b) => b[1].totalWeight - a[1].totalWeight)
        .slice(0, 8)
        .map(([g]) => ({id: g, label: g}));

      const nextCells: HeatmapCell[] = [];
      let peak = 0;

      for (const r of sortedRows) {
        const b = genreBuckets.get(r.id)!;
        for (const col of COLUMNS) {
          const cellData = b.cols[col.key];
          if (cellData.count > peak) peak = cellData.count;
          nextCells.push({
            rowId: r.id,
            rowLabel: r.label,
            colKey: col.key,
            colLabel: col.label,
            count: cellData.count,
            friends: Array.from(cellData.friends),
            titles: Array.from(cellData.titles),
          });
        }
      }

      return {rows: sortedRows, cells: nextCells, maxCount: peak};
    }

    const seriesBuckets = new Map<
      number,
      {
        title: string;
        totalWeight: number;
        cols: Record<MatrixColumn['key'], {count: number; friends: Set<string>; titles: Set<string>}>;
      }
    >();

    for (const entry of effectiveEntries) {
      let bucket = seriesBuckets.get(entry.anilistId);
      if (!bucket) {
        bucket = {
          title: entry.title,
          totalWeight: 0,
          cols: {
            watching: {count: 0, friends: new Set(), titles: new Set()},
            watch_later: {count: 0, friends: new Set(), titles: new Set()},
            completed: {count: 0, friends: new Set(), titles: new Set()},
            mustWatch: {count: 0, friends: new Set(), titles: new Set()},
          },
        };
        seriesBuckets.set(entry.anilistId, bucket);
      }
      bucket.totalWeight += (entry.status === 'watching' ? 2 : 1) + (entry.mustWatch ? 1 : 0);
      if (
        entry.status === 'watching' ||
        entry.status === 'watch_later' ||
        entry.status === 'completed'
      ) {
        bucket.cols[entry.status].count += 1;
        bucket.cols[entry.status].friends.add(entry.userName);
        bucket.cols[entry.status].titles.add(entry.title);
      }
      if (entry.mustWatch) {
        bucket.cols.mustWatch.count += 1;
        bucket.cols.mustWatch.friends.add(entry.userName);
        bucket.cols.mustWatch.titles.add(entry.title);
      }
    }

    const sortedRows = Array.from(seriesBuckets.entries())
      .sort((a, b) => b[1].totalWeight - a[1].totalWeight)
      .slice(0, 8)
      .map(([anilistId, data]) => ({
        id: String(anilistId),
        label: data.title,
        anilistId,
      }));

    const nextCells: HeatmapCell[] = [];
    let peak = 0;

    for (const r of sortedRows) {
      const b = seriesBuckets.get(r.anilistId!)!;
      for (const col of COLUMNS) {
        const cellData = b.cols[col.key];
        if (cellData.count > peak) peak = cellData.count;
        nextCells.push({
          rowId: r.id,
          rowLabel: r.label,
          anilistId: r.anilistId,
          colKey: col.key,
          colLabel: col.label,
          count: cellData.count,
          friends: Array.from(cellData.friends),
          titles: Array.from(cellData.titles),
        });
      }
    }

    return {rows: sortedRows, cells: nextCells, maxCount: peak};
  }, [effectiveEntries, mode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 120) {
        setContainerWidth(Math.floor(width));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || rows.length === 0) return;

    const isCompact = containerWidth < 520;
    const margin = {
      top: 32,
      right: 10,
      bottom: 10,
      left: isCompact ? 116 : 168,
    };
    const rowHeight = 38;
    const innerWidth = Math.max(180, containerWidth - margin.left - margin.right);
    const innerHeight = rows.length * rowHeight;
    const totalHeight = margin.top + innerHeight + margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${containerWidth} ${totalHeight}`).attr('height', totalHeight);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(COLUMNS.map((c) => c.key))
      .range([0, innerWidth])
      .padding(0.14);

    const yScale = d3
      .scaleBand<string>()
      .domain(rows.map((r) => r.id))
      .range([0, innerHeight])
      .padding(0.16);

    const domainMax = Math.max(1, maxCount);
    const colorScale = d3
      .scaleSequential(
        d3.interpolateRgbBasis([
          themeMeta.surfaceHex,
          themeMeta.accentHex,
          themeMeta.secondaryHex,
        ])
      )
      .domain([0, domainMax]);

    g.selectAll('.col-label')
      .data(COLUMNS)
      .enter()
      .append('text')
      .attr('class', 'col-label')
      .attr('x', (d) => (xScale(d.key) ?? 0) + xScale.bandwidth() / 2)
      .attr('y', -12)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94A3B8')
      .attr('font-size', isCompact ? '11px' : '12px')
      .attr('font-weight', '600')
      .text((d) => (isCompact ? d.shortLabel : d.label));

    const maxChars = isCompact ? 15 : 23;
    g.selectAll('.row-label')
      .data(rows)
      .enter()
      .append('text')
      .attr('class', 'row-label')
      .attr('x', -10)
      .attr('y', (d) => (yScale(d.id) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', (d) => (d.anilistId ? '#E2E8F0' : '#CBD5E1'))
      .attr('font-size', isCompact ? '11px' : '12.5px')
      .attr('font-weight', '500')
      .style('cursor', (d) => (d.anilistId ? 'pointer' : 'default'))
      .text((d) =>
        d.label.length > maxChars ? `${d.label.slice(0, maxChars - 1)}…` : d.label
      )
      .on('click', (_event, d) => {
        if (d.anilistId) onSelectAnimeId(d.anilistId);
      });

    const cellGroup = g
      .selectAll('.heat-cell')
      .data(cells)
      .enter()
      .append('g')
      .attr('class', 'heat-cell')
      .style('cursor', (d) => (d.anilistId || d.count > 0 ? 'pointer' : 'default'))
      .on('mouseenter', (_event, d) => {
        setHoveredCell(d);
      })
      .on('click', (_event, d) => {
        setHoveredCell(d);
        if (d.anilistId) {
          onSelectAnimeId(d.anilistId);
        }
      });

    cellGroup
      .append('rect')
      .attr('x', (d) => xScale(d.colKey) ?? 0)
      .attr('y', (d) => yScale(d.rowId) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 8)
      .attr('ry', 8)
      .attr('fill', (d) => (d.count === 0 ? themeMeta.bgHex : colorScale(d.count)))
      .attr('stroke', (d) =>
        d.count === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)'
      )
      .attr('stroke-width', 1);

    cellGroup
      .append('text')
      .attr('x', (d) => (xScale(d.colKey) ?? 0) + xScale.bandwidth() / 2)
      .attr('y', (d) => (yScale(d.rowId) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', (d) => (d.count === 0 ? '#475569' : '#FFFFFF'))
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .style('pointer-events', 'none')
      .text((d) => (d.count > 0 ? String(d.count) : '0'));
  }, [rows, cells, maxCount, containerWidth, onSelectAnimeId, themeMeta]);

  useEffect(() => {
    setHoveredCell(null);
  }, [mode, effectiveEntries.length]);

  return (
    <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--rx-secondary)]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Friend Watchlist Popularity Heatmap
            </h2>
          </div>
          <p className="text-xs text-slate-400 tabular-nums">
            {effectiveEntries.length > 0
              ? `${effectiveEntries.length} tracked entries across ${uniqueFriendsCount} ${
                  uniqueFriendsCount === 1 ? 'member' : 'friends'
                }`
              : 'Live watch intensity across your friend group'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-white/8 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('genres')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'genres'
                ? 'bg-[var(--rx-accent)] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            By Genre
          </button>
          <button
            type="button"
            onClick={() => setMode('series')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'series'
                ? 'bg-[var(--rx-secondary)] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            By Series
          </button>
        </div>
      </div>

      {!user && effectiveEntries.length === 0 ? (
        <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Users className="w-5 h-5 text-[var(--rx-accent-bright)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="font-display text-sm font-semibold text-white">
                Sign in to unlock your friend group heatmap
              </h3>
              <p className="text-xs text-slate-400">
                Connect with Google to visualize which anime genres and series are trending in your group&apos;s watchlists.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              requestSignIn('Sign in with Google to view live friend-group watchlist trends.')
            }
            className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 p-6 text-center space-y-1.5">
          <Flame className="w-5 h-5 text-[var(--rx-secondary)] mx-auto" />
          <p className="text-sm font-medium text-white">No watchlist data recorded yet</p>
          <p className="text-xs text-slate-400">
            Add any anime or manga to start populating the live D3 heatmap.
          </p>
        </div>
      ) : (
        <>
          <div ref={containerRef} className="w-full overflow-hidden">
            <svg
              ref={svgRef}
              className="w-full block select-none"
              role="img"
              aria-label="Friend group popularity heatmap"
            />
          </div>

          <div className="pt-3 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="text-slate-300 min-h-[20px]">
              {hoveredCell ? (
                <span>
                  <strong className="text-white">{hoveredCell.rowLabel}</strong>
                  <span className="text-slate-500 mx-1.5">·</span>
                  <span className="text-[var(--rx-accent-text)]">{hoveredCell.colLabel}:</span>{' '}
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {hoveredCell.count}
                  </span>
                  {hoveredCell.friends.length > 0 && (
                    <span className="text-slate-400">
                      {' '}
                      ({hoveredCell.friends.slice(0, 4).join(', ')}
                      {hoveredCell.friends.length > 4 ? ` +${hoveredCell.friends.length - 4}` : ''})
                    </span>
                  )}
                  {mode === 'genres' && hoveredCell.titles.length > 0 && (
                    <span className="text-slate-400">
                      {' '}
                      — {hoveredCell.titles.slice(0, 3).join(', ')}
                      {hoveredCell.titles.length > 3 ? '…' : ''}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-slate-400">
                  Hover or tap any cell to inspect friends and titles
                  {mode === 'series' ? ' · Click a series to open details' : ''}.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">0</span>
              <div
                className="w-24 h-2.5 rounded-full border border-white/10"
                style={{
                  background: `linear-gradient(90deg, ${themeMeta.surfaceHex} 0%, ${themeMeta.accentHex} 55%, ${themeMeta.secondaryHex} 100%)`,
                }}
              />
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {maxCount} max
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
