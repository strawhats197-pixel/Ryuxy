import type { WatchlistEntry } from '../types/anime';

/**
 * Reserved internal custom tag persisted inside `customTags` so Favorites
 * sync seamlessly with Firestore without modifying `firestore.rules`.
 */
export const FAVORITE_CUSTOM_TAG = '__rx_fav__';

/**
 * Returns true if the watchlist entry is marked as a Favorite either via
 * the reserved custom tag or the optional runtime `favorite` flag.
 */
export function isWatchlistFavorite(
  entry: Pick<WatchlistEntry, 'customTags' | 'favorite'> | null | undefined,
): boolean {
  if (!entry) return false;
  if (entry.favorite === true) return true;
  return Array.isArray(entry.customTags) && entry.customTags.includes(FAVORITE_CUSTOM_TAG);
}

/**
 * Filters out internal reserved tags (like `__rx_fav__`) so user-facing
 * tag chips only display tags created by the user.
 */
export function filterVisibleCustomTags(tags: string[] | null | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((tag) => tag && tag !== FAVORITE_CUSTOM_TAG);
}

/**
 * Returns a new `customTags` array with the Favorite marker added or removed,
 * preserving user tags and respecting Firestore's 15-tag cap.
 */
export function toggleFavoriteTag(
  tags: string[] | null | undefined,
  nextFavorite: boolean,
): string[] {
  const visible = filterVisibleCustomTags(tags);
  if (!nextFavorite) {
    return visible.slice(0, 15);
  }
  const capped = visible.slice(0, 14);
  return [...capped, FAVORITE_CUSTOM_TAG];
}
