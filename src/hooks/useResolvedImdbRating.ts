import {useEffect, useState} from 'react';
import {
  fetchResolvedMediaRating,
  getCachedResolvedMediaRating,
  ResolvedMediaRating,
} from '../services/appMeta';
import {AnimeMedia} from '../types/anime';

export function useResolvedImdbRating(
  media?: AnimeMedia | null,
  enabled = true
): ResolvedMediaRating | null {
  const [resolved, setResolved] = useState<ResolvedMediaRating | null>(() =>
    enabled ? getCachedResolvedMediaRating(media) : null
  );

  const mediaId = media?.id ?? 0;
  const mediaTitle =
    media?.title?.english || media?.title?.romaji || media?.title?.native || '';
  const mediaRomaji = media?.title?.romaji ?? '';
  const mediaYear = media?.seasonYear ?? media?.startDate?.year ?? 0;
  const mediaStatus = media?.status ?? '';
  const mediaAvgScore = media?.averageScore ?? 0;
  const mediaImdbId = media?.imdbId ?? '';
  const mediaImdbRating = media?.imdbRating ?? null;
  const mediaTmdbRating = media?.tmdbRating ?? null;
  const mediaRatingSource = media?.ratingSource ?? null;

  useEffect(() => {
    if (!enabled || !media || !mediaTitle) {
      setResolved(null);
      return;
    }

    const syncVal = getCachedResolvedMediaRating(media);
    setResolved(syncVal);

    if (syncVal?.source === 'imdb') {
      return;
    }

    let active = true;
    // Slight stagger prevents 24+ Explore cards from bursting external APIs simultaneously on mount
    const delayMs = 60 + ((mediaId % 8) * 35);
    const timer = window.setTimeout(() => {
      if (!active) return;
      fetchResolvedMediaRating(media)
        .then((res) => {
          if (active) {
            setResolved(res);
          }
        })
        .catch(() => undefined);
    }, delayMs);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    enabled,
    media,
    mediaId,
    mediaTitle,
    mediaRomaji,
    mediaYear,
    mediaStatus,
    mediaAvgScore,
    mediaImdbId,
    mediaImdbRating,
    mediaTmdbRating,
    mediaRatingSource,
  ]);

  return resolved;
}
