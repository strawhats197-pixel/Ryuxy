import {Preferences} from '@capacitor/preferences';
import {fetchAnimeDetail, formatCountdown, isMangaMedia} from './anilist';
import {WatchlistEntry, WidgetAnimeData} from '../types/anime';

export const WIDGET_PREF_KEY = 'ryuxy_widget_data';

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
    } catch {
      // ignore storage errors
    }
    return;
  }

  let nextEpisodeAlert = '';
  let seasonStatus = '';

  try {
    const detail = await fetchAnimeDetail(top.anilistId);
    if (detail.nextAiringEpisode) {
      const countdown = formatCountdown(detail.nextAiringEpisode.airingAt);
      nextEpisodeAlert = `Ep ${detail.nextAiringEpisode.episode} in ${countdown}`;
      if (detail.nextAiringEpisode.episode > top.episodesWatched) {
        const latestAired = detail.nextAiringEpisode.episode - 1;
        if (latestAired > top.episodesWatched) {
          seasonStatus = `Ep ${latestAired} released!`;
        } else {
          seasonStatus = nextEpisodeAlert;
        }
      } else {
        seasonStatus = nextEpisodeAlert;
      }
    } else if (detail.relations?.edges?.length) {
      const sequel = detail.relations.edges.find(
        (e) =>
          e.relationType === 'SEQUEL' &&
          (e.node.status === 'RELEASING' || e.node.status === 'NOT_YET_RELEASED')
      );
      if (sequel) {
        seasonStatus =
          sequel.node.status === 'RELEASING' ? 'New season airing!' : 'New season announced!';
      }
    }
    if (!seasonStatus) {
      seasonStatus =
        detail.status === 'RELEASING'
          ? 'Currently airing'
          : detail.status === 'FINISHED'
          ? 'Completed series'
          : 'Tracking on Ryuxy';
    }
  } catch {
    seasonStatus = 'Tracking on Ryuxy';
  }

  const totalText = top.totalEpisodes ? ` / ${top.totalEpisodes}` : '';
  const progressLabel = `You're at Episode ${top.episodesWatched}${totalText}`;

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
  } catch {
    // ignore storage errors
  }
}
