import type {CustomList, WatchlistEntry} from '../types/anime';

export interface CollectionPreviewItem {
  anilistId: number;
  title: string;
  coverImage: string;
}

export interface CollectionCardSummary {
  id: string;
  name: string;
  emoji: string;
  itemCount: number;
  countLabel: string;
  previews: CollectionPreviewItem[];
}

export function formatCollectionCountLabel(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return `${safe} ${safe === 1 ? 'title' : 'titles'}`;
}

export function resolveCollectionCardSummary(
  list: CustomList,
  watchlistById: ReadonlyMap<number, WatchlistEntry>,
  maxPreviews = 3
): CollectionCardSummary {
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(list.anilistIds) ? list.anilistIds : []).filter(
        (id): id is number => typeof id === 'number' && Number.isFinite(id)
      )
    )
  );

  const previews: CollectionPreviewItem[] = [];
  const cap = Math.max(0, Math.floor(maxPreviews));
  if (cap > 0) {
    for (const id of uniqueIds) {
      const entry = watchlistById.get(id);
      const cover = typeof entry?.coverImage === 'string' ? entry.coverImage.trim() : '';
      if (!entry || !cover) continue;
      previews.push({
        anilistId: id,
        title: entry.title || 'Title',
        coverImage: cover,
      });
      if (previews.length >= cap) break;
    }
  }

  return {
    id: list.id,
    name: (list.name || '').trim() || 'Untitled Collection',
    emoji: (list.emoji || '').trim() || '📋',
    itemCount: uniqueIds.length,
    countLabel: formatCollectionCountLabel(uniqueIds.length),
    previews,
  };
}

export function buildWatchlistLookupMap(
  entries: ReadonlyArray<WatchlistEntry>
): Map<number, WatchlistEntry> {
  const map = new Map<number, WatchlistEntry>();
  for (const entry of entries) {
    if (typeof entry.anilistId === 'number' && Number.isFinite(entry.anilistId)) {
      map.set(entry.anilistId, entry);
    }
  }
  return map;
}
