import {Preferences} from '@capacitor/preferences';
import {fetchAnimeDetail, formatCountdown, isMangaMedia} from './anilist';
import {computeLifetimeLevel, computeSeasonalRank} from './appMeta';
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

export async function consumePendingWidgetIncrements(): Promise<Record<number, number>> {
  try {
    const {value} = await Preferences.get({key: PENDING_WIDGET_INC_KEY});
    if (!value) return {};
    const parsed = JSON.parse(value) as Record<string, number>;
    await Preferences.remove({key: PENDING_WIDGET_INC_KEY});
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const id = Number(k);
      const count = Number(v);
      if (id > 0 && Number.isFinite(count) && count > 0) {
        out[id] = count;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function syncWatchingWidgetData(watchlist: WatchlistEntry[]): Promise<void> {
  const watchingAnime = watchlist
    .filter(
      (entry) =>
        entry.status === 'watching' &&
        !isMangaMedia({type: entry.mediaType, format: entry.format})
    )
    .sort((a, b) => {
      const ta =
        a.updatedAt && typeof (a.updatedAt as {toMillis?: () => number}).toMillis === 'function'
          ? (a.updatedAt as {toMillis: () => number}).toMillis()
          : 0;
      const tb =
        b.updatedAt && typeof (b.updatedAt as {toMillis?: () => number}).toMillis === 'function'
          ? (b.updatedAt as {toMillis: () => number}).toMillis()
          : 0;
      return tb - ta;
    });

  const top = watchingAnime[0];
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
          progressLabel: 'No active anime yet',
          nextEpisodeAlert: 'Start tracking an anime to pin here',
          seasonStatus: 'Tap to explore trending anime',
          updatedAt: Date.now(),
        } satisfies WidgetAnimeData),
      });
      await Preferences.set({
        key: RADAR_WIDGET_PREF_KEY,
        value: JSON.stringify({items: [], updatedAt: Date.now()} satisfies RadarWidgetData),
      });
    } catch {
      // ignore storage errors
    }
    return;
  }

  let nextEpisodeAlert = '';
  let seasonStatus = '';
  const radarItems: RadarWidgetItem[] = [];

  for (const candidate of watchingAnime.slice(0, 4)) {
    try {
      const detail = await fetchAnimeDetail(candidate.anilistId);
      if (detail.nextAiringEpisode) {
        const countdown = formatCountdown(detail.nextAiringEpisode.airingAt);
        const alertStr = `Ep ${detail.nextAiringEpisode.episode} in ${countdown}`;
        radarItems.push({
          anilistId: candidate.anilistId,
          title: candidate.title,
          alert: alertStr,
          coverImage: candidate.coverImage || '',
        });
        if (candidate.anilistId === top.anilistId) {
          nextEpisodeAlert = alertStr;
          const latestAired = detail.nextAiringEpisode.episode - 1;
          seasonStatus =
            latestAired > top.episodesWatched ? `Ep ${latestAired} released!` : alertStr;
        }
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
          if (candidate.anilistId === top.anilistId) {
            seasonStatus = seqMsg;
          }
        }
      }
      if (candidate.anilistId === top.anilistId && !seasonStatus) {
        seasonStatus =
          detail.status === 'RELEASING'
            ? 'Currently airing'
            : detail.status === 'FINISHED'
            ? 'Completed series'
            : 'Tracking on Ryuxy';
      }
    } catch {
      if (candidate.anilistId === top.anilistId && !seasonStatus) {
        seasonStatus = 'Tracking on Ryuxy';
      }
    }
  }

  const totalText = top.totalEpisodes ? ` / ${top.totalEpisodes}` : '';
  const progressLabel = `Episode ${top.episodesWatched}${totalText}`;

  const payload: WidgetAnimeData = {
    anilistId: top.anilistId,
    title: top.title,
    coverImage: top.coverImage || '',
    episodesWatched: top.episodesWatched,
    totalEpisodes: top.totalEpisodes ?? null,
    progressLabel,
    nextEpisodeAlert,
    seasonStatus,
    updatedAt: Date.now(),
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
        updatedAt: Date.now(),
      } satisfies RadarWidgetData),
    });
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
  const {rank} = computeSeasonalRank(params.xpStats.seasonalXP);
  const roleLabel =
    params.role === 'owner'
      ? 'Monarch'
      : params.role === 'admin'
      ? 'Sentinel'
      : 'Member';

  const payload: RankWidgetData = {
    displayName: params.displayName,
    roleLabel,
    seasonalRank: rank,
    lifetimeLevel: level,
    xpProgressPct: progressPct,
    dailyStreak: params.xpStats.dailyStreak,
    xpSummary: `${params.xpStats.seasonalXP.toLocaleString()} XP · ${params.xpStats.activeSeasonKey.replace('_', ' ')}`,
    updatedAt: Date.now(),
  };

  try {
    await Preferences.set({
      key: RANK_WIDGET_PREF_KEY,
      value: JSON.stringify(payload),
    });
  } catch {
    // ignore storage errors
  }
}
