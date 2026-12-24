import {Preferences} from '@capacitor/preferences';
import {
  fetchAnimeDetail,
  formatCountdown,
  getCurrentAndNextSeason,
  isMangaMedia,
} from './anilist';
import {
  RyuxyUpdater,
  computeLifetimeLevel,
  getLevelTitle,
  isNativeAndroidUpdaterAvailable,
} from './appMeta';
import {isBookMedia, isCinemaMedia} from './mediaUtils';
import {getSequenceProgress} from './xpConstants';
import {
  RadarWidgetData,
  RadarWidgetItem,
  RankWidgetData,
  StaffRole,
  WatchlistEntry,
  WidgetAnimeData,
  XpStats,
} from '../types/anime';

export const WIDGET_PREF_KEY = 'ryuxy_widget_data';
export const RADAR_WIDGET_PREF_KEY = 'ryuxy_radar_data';
export const RANK_WIDGET_PREF_KEY = 'ryuxy_rank_data';
export const PENDING_WIDGET_INC_KEY = 'ryuxy_widget_pending_inc';

export async function readPendingWidgetIncrements(): Promise<Record<number, number>> {
  try {
    const {value} = await Preferences.get({key: PENDING_WIDGET_INC_KEY});
    if (!value) return {};
    const parsed = JSON.parse(value) as Record<string, number>;
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const id = Number(k);
      const count = Number(v);
      if (id > 0 && Number.isFinite(count) && count > 0) {
        out[id] = Math.floor(count);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function clearPendingWidgetIncrements(
  processed?: number[] | Record<number, number>
): Promise<void> {
  try {
    if (!processed) {
      await Preferences.remove({key: PENDING_WIDGET_INC_KEY});
      return;
    }
    const {value} = await Preferences.get({key: PENDING_WIDGET_INC_KEY});
    if (!value) return;
    const parsed = JSON.parse(value) as Record<string, number>;
    if (Array.isArray(processed)) {
      if (processed.length === 0) return;
      for (const id of processed) {
        delete parsed[String(id)];
      }
    } else {
      const entries = Object.entries(processed);
      if (entries.length === 0) return;
      for (const [idStr, doneCount] of entries) {
        const current = Number(parsed[idStr] || 0);
        const remaining = Math.floor(current) - Math.floor(doneCount);
        if (remaining > 0) {
          parsed[idStr] = remaining;
        } else {
          delete parsed[idStr];
        }
      }
    }
    const remainingKeys = Object.keys(parsed).filter((k) => Number(parsed[k]) > 0);
    if (remainingKeys.length === 0) {
      await Preferences.remove({key: PENDING_WIDGET_INC_KEY});
    } else {
      await Preferences.set({
        key: PENDING_WIDGET_INC_KEY,
        value: JSON.stringify(parsed),
      });
    }
  } catch {
    // ignore storage errors
  }
}

export async function consumePendingWidgetIncrements(): Promise<Record<number, number>> {
  const out = await readPendingWidgetIncrements();
  if (Object.keys(out).length > 0) {
    await clearPendingWidgetIncrements(out);
  }
  return out;
}

export async function notifyAndroidWidgetsRefresh(): Promise<void> {
  try {
    if (!isNativeAndroidUpdaterAvailable()) return;
    await RyuxyUpdater.refreshWidgets();
  } catch {
    // ignore native widget refresh errors
  }
}

function getEntryMillis(entry: WatchlistEntry): number {
  if (
    entry.updatedAt &&
    typeof (entry.updatedAt as {toMillis?: () => number}).toMillis === 'function'
  ) {
    return (entry.updatedAt as {toMillis: () => number}).toMillis();
  }
  return 0;
}

export function formatWidgetProgressLabel(
  watched: number,
  total: number | null | undefined,
  isManga: boolean,
  isBook = false
): string {
  const safeWatched = Number.isFinite(watched) && watched >= 0 ? Math.floor(watched) : 0;
  const totalText = total && total > 0 ? ` / ${total}` : '';
  const unitLabel = isBook ? 'Pg' : isManga ? 'Ch' : 'Ep';
  return `${unitLabel} ${safeWatched}${totalText}`;
}

export async function syncWatchingWidgetData(watchlist: WatchlistEntry[]): Promise<void> {
  const activeEntries = watchlist
    .filter((entry) => entry.status === 'watching')
    .sort((a, b) => getEntryMillis(b) - getEntryMillis(a));

  const seasonLabel = getCurrentAndNextSeason().current.label;
  const top = activeEntries[0];

  if (!top) {
    try {
      await Preferences.set({
        key: WIDGET_PREF_KEY,
        value: JSON.stringify({
          anilistId: 0,
          title: 'Open Ryuxy',
          coverImage: '',
          episodesWatched: 0,
          totalEpisodes: null,
          progressLabel: 'No active titles yet',
          nextEpisodeAlert: `${seasonLabel} · Track a title to pin here`,
          seasonStatus: `${seasonLabel} · Tap to explore`,
          activeIndex: 0,
          items: [],
          updatedAt: Date.now(),
        } satisfies WidgetAnimeData),
      });
      await Preferences.set({
        key: RADAR_WIDGET_PREF_KEY,
        value: JSON.stringify({items: [], updatedAt: Date.now()} satisfies RadarWidgetData),
      });
      await notifyAndroidWidgetsRefresh();
    } catch {
      // ignore storage errors
    }
    return;
  }

  let existingActiveId = 0;
  try {
    const existingRaw = await Preferences.get({key: WIDGET_PREF_KEY});
    if (existingRaw.value) {
      const parsed = JSON.parse(existingRaw.value) as Partial<WidgetAnimeData>;
      if (parsed.anilistId && parsed.anilistId > 0) {
        existingActiveId = parsed.anilistId;
      }
    }
  } catch {
    // ignore
  }

  const animeCandidates = activeEntries
    .filter(
      (entry) =>
        entry.anilistId > 0 &&
        entry.anilistId < 40_000_000 &&
        !isMangaMedia({type: entry.mediaType, format: entry.format}) &&
        !isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format}) &&
        !isCinemaMedia({id: entry.anilistId, type: entry.mediaType})
    )
    .slice(0, 4);

  const radarItems: RadarWidgetItem[] = [];
  const metaById = new Map<number, {nextEpisodeAlert: string; seasonStatus: string}>();

  for (const candidate of animeCandidates) {
    try {
      const detail = await fetchAnimeDetail(candidate.anilistId);
      let alertStr = '';
      let statusStr = '';
      if (detail.nextAiringEpisode) {
        const countdown = formatCountdown(detail.nextAiringEpisode.airingAt);
        alertStr = `Ep ${detail.nextAiringEpisode.episode} in ${countdown}`;
        radarItems.push({
          anilistId: candidate.anilistId,
          title: candidate.title,
          alert: alertStr,
          coverImage: candidate.coverImage || '',
        });
        const latestAired = detail.nextAiringEpisode.episode - 1;
        statusStr =
          latestAired > candidate.episodesWatched
            ? `Ep ${latestAired} released!`
            : `${seasonLabel} · ${alertStr}`;
      } else if (detail.relations?.edges?.length) {
        const sequel = detail.relations.edges.find(
          (e) =>
            e.relationType === 'SEQUEL' &&
            (e.node.status === 'RELEASING' || e.node.status === 'NOT_YET_RELEASED')
        );
        if (sequel) {
          const seqMsg =
            sequel.node.status === 'RELEASING' ? 'New season airing!' : 'New season announced!';
          radarItems.push({
            anilistId: candidate.anilistId,
            title: candidate.title,
            alert: seqMsg,
            coverImage: candidate.coverImage || '',
          });
          statusStr = `${seasonLabel} · ${seqMsg}`;
        }
      }
      if (!statusStr) {
        statusStr =
          detail.status === 'RELEASING'
            ? `${seasonLabel} · Airing`
            : detail.status === 'FINISHED'
            ? `${seasonLabel} · Completed series`
            : `${seasonLabel} · Tracking`;
      }
      metaById.set(candidate.anilistId, {
        nextEpisodeAlert: alertStr,
        seasonStatus: statusStr,
      });
    } catch {
      metaById.set(candidate.anilistId, {
        nextEpisodeAlert: '',
        seasonStatus: `${seasonLabel} · Tracking on Ryuxy`,
      });
    }
  }

  const nowTs = Date.now();
  const widgetItems: Omit<WidgetAnimeData, 'items' | 'activeIndex'>[] = activeEntries
    .slice(0, 8)
    .map((entry) => {
      const isBook = isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format});
      const isManga = !isBook && isMangaMedia({type: entry.mediaType, format: entry.format});
      const meta = metaById.get(entry.anilistId);
      const watched = Number.isFinite(entry.episodesWatched) ? entry.episodesWatched : 0;
      const total = entry.totalEpisodes ?? null;
      return {
        anilistId: entry.anilistId,
        title: entry.title,
        coverImage: entry.coverImage || '',
        episodesWatched: watched,
        totalEpisodes: total,
        progressLabel: formatWidgetProgressLabel(watched, total, isManga, isBook),
        nextEpisodeAlert: meta?.nextEpisodeAlert || '',
        seasonStatus:
          meta?.seasonStatus ||
          (isBook
            ? `${seasonLabel} · Reading Book`
            : isManga
            ? `${seasonLabel} · Reading Manga`
            : `${seasonLabel} · Watching`),
        mediaType: entry.mediaType || (isBook ? 'BOOK' : isManga ? 'MANGA' : 'ANIME'),
        updatedAt: nowTs,
      };
    });

  const preservedIdx = existingActiveId
    ? widgetItems.findIndex((i) => i.anilistId === existingActiveId)
    : -1;
  const activeIdx = preservedIdx >= 0 ? preservedIdx : 0;
  const activeItem = widgetItems[activeIdx] ?? widgetItems[0];

  const payload: WidgetAnimeData = {
    ...activeItem,
    activeIndex: activeIdx,
    items: widgetItems,
  };

  try {
    await Preferences.set({
      key: WIDGET_PREF_KEY,
      value: JSON.stringify(payload),
    });
    await Preferences.set({
      key: RADAR_WIDGET_PREF_KEY,
      value: JSON.stringify({
        items: radarItems.slice(0, 2),
        updatedAt: nowTs,
      } satisfies RadarWidgetData),
    });
    await notifyAndroidWidgetsRefresh();
  } catch {
    // ignore storage errors
  }
}

export async function syncRankWidgetData(params: {
  displayName: string;
  role: StaffRole;
  xpStats: XpStats;
}): Promise<void> {
  const {level, progressPct} = computeLifetimeLevel(params.xpStats.lifetimeXP);
  const levelMeta = getLevelTitle(level);
  const roleLabel =
    params.role === 'owner' || params.role === 'monarch'
      ? 'Monarch'
      : params.role === 'admin' || params.role === 'sentinel'
      ? 'Sentinel'
      : 'Member';

  const seqProg = getSequenceProgress(params.xpStats.lifetimeXP);
  const payload: RankWidgetData = {
    displayName: params.displayName,
    roleLabel,
    levelTitle: seqProg.sequence.fullLabel,
    levelColor: seqProg.sequence.color,
    lifetimeLevel: seqProg.sequence.rankIndex,
    xpProgressPct: seqProg.progressPct,
    dailyStreak: params.xpStats.dailyStreak,
    xpSummary: seqProg.nextSequence
      ? `${params.xpStats.lifetimeXP.toLocaleString()} XP → ${seqProg.nextSequence.label}`
      : `${params.xpStats.lifetimeXP.toLocaleString()} XP · Pinnacle`,
    updatedAt: Date.now(),
  };

  try {
    await Preferences.set({
      key: RANK_WIDGET_PREF_KEY,
      value: JSON.stringify(payload),
    });
    await notifyAndroidWidgetsRefresh();
  } catch {
    // ignore storage errors
  }
}
