import {useEffect, useRef, useState} from 'react';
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

  const mediaRef = useRef(media);
  mediaRef.current = media;

  const mediaId = media?.id ?? 0;
  const mediaType = media?.type ?? '';
  const mediaFormat = media?.format ?? '';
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
    const currentMedia = mediaRef.current;
    if (!enabled || !currentMedia || !mediaTitle) {
      setResolved(null);
      return;
    }

    const syncVal = getCachedResolvedMediaRating(currentMedia);
    setResolved(syncVal);

    if (syncVal?.source === 'imdb') {
      return;
    }

    let active = true;
    // Slight stagger prevents 24+ Explore cards from bursting external APIs simultaneously on mount
    const delayMs = 60 + ((Math.abs(mediaId) % 8) * 35);
    const timer = window.setTimeout(() => {
      if (!active) return;
      fetchResolvedMediaRating(currentMedia)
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
    mediaId,
    mediaType,
    mediaFormat,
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
