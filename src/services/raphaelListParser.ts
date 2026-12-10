import {searchAnime, searchManga} from './anilist';
import {searchCinema} from './tmdb';
import {AnimeMedia, MediaType, WatchStatus} from '../types/anime';

export type CanonicalListStatus = 'COMPLETED' | 'WATCHING' | 'DROPPED' | 'PLANNING';

export interface ParsedListAction {
  title: string;
  canonicalStatus: CanonicalListStatus;
  watchStatus: WatchStatus;
  mediaHint: MediaType | 'AUTO';
  progress?: number;
}

export interface ExecutedListUpdateItem {
  requestedTitle: string;
  media: AnimeMedia | null;
  resolvedTitle: string;
  canonicalStatus: CanonicalListStatus;
  appliedWatchStatus: WatchStatus;
  episodesSet: number;
  totalCount: number | null;
  saved: boolean;
  reason?: string;
}

export function mapCanonicalToWatchStatus(raw: string): WatchStatus {
  const s = raw.trim().toUpperCase();
  if (s === 'COMPLETED' || s === 'WATCHED' || s === 'FINISHED' || s === 'DONE' || s === 'SEEN') {
    return 'completed';
  }
  if (s === 'WATCHING' || s === 'READING' || s === 'CURRENTLY WATCHING' || s === 'CURRENTLY READING') {
    return 'watching';
  }
  if (s === 'DROPPED' || s === 'DROP') {
    return 'dropped';
  }
  return 'watch_later';
}

export function mapWatchToCanonicalStatus(status: WatchStatus): CanonicalListStatus {
  switch (status) {
    case 'completed':
      return 'COMPLETED';
    case 'watching':
      return 'WATCHING';
    case 'dropped':
      return 'DROPPED';
    default:
      return 'PLANNING';
  }
}

export function formatListStatusLabel(status: WatchStatus, mediaType?: MediaType): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'watching':
      return mediaType === 'MANGA' ? 'Reading' : 'Watching';
    case 'dropped':
      return 'Dropped';
    default:
      return mediaType === 'MANGA' ? 'Read Later' : 'Watch Later';
  }
}

function detectExplicitStatusInText(text: string): WatchStatus | null {
  const lower = text.toLowerCase();

  // Dropped
  if (/\b(?:dropped|drop)\b/.test(lower)) {
    return 'dropped';
  }

  // Planning / Watch Later (ONLY when user specifies watch later, plan to watch, want to watch)
  if (
    /\b(?:watch\s+later|read\s+later|plan\s+to\s+watch|plan\s+to\s+read|want\s+to\s+watch|want\s+to\s+read|planning|ptw|watchlist\s+later)\b/.test(
      lower
    )
  ) {
    return 'watch_later';
  }

  // Watching / Reading
  if (
    /\b(?:currently\s+watching|currently\s+reading|watching|reading)\b/.test(lower)
  ) {
    return 'watching';
  }

  // Completed ("watched", "finished", "completed", "done", "seen")
  if (
    /\b(?:watched|finished|completed|complete|done|seen)\b/.test(lower) ||
    /\b(?:already|just)\s+read\b/.test(lower)
  ) {
    return 'completed';
  }

  return null;
}

function detectMediaHint(text: string): MediaType | 'AUTO' {
  const lower = text.toLowerCase();
  if (/\b(?:manga|manhwa|manhua|webtoon|light\s+novel|chapter|chapters|reading)\b/.test(lower)) {
    return 'MANGA';
  }
  if (/\b(?:movie|film|cinema|k-?drama|tv\s+show|tv\s+series|web\s+series)\b/.test(lower)) {
    return 'CINEMA';
  }
  if (/\b(?:anime|episode|episodes|ova|ona)\b/.test(lower)) {
    return 'ANIME';
  }
  return 'AUTO';
}

function hasListManagementIntent(prompt: string): boolean {
  const lower = prompt.trim().toLowerCase();
  if (!lower) return false;

  // Reject pure recommendation / question prompts that happen to mention "like X" or "best X"
  if (
    /^(?:what|which|who|where|when|why|how|recommend|suggest|find\s+me|give\s+me|best|top|similar|any\s+good)\b/.test(
      lower
    ) &&
    !/\b(?:add|mark|put|log|move|set|save|import)\b/.test(lower)
  ) {
    return false;
  }

  // Explicit command verbs targeting list/status
  if (
    /\b(?:add|put|log|mark|set|move|save|track|import)\b/.test(lower) &&
    !/\b(?:how\s+to\s+add|why\s+did)\b/.test(lower)
  ) {
    return true;
  }

  // First-person or labeled status statements ("I watched Death Note", "Watched: Death Note, Monster")
  if (
    /^(?:i(?:'ve|\s+have|\s+am|'m)?\s+(?:already\s+|just\s+|recently\s+)?)?(?:watched|finished|completed|done|seen|watching|currently\s+watching|reading|currently\s+reading|dropped|watch\s+later|plan\s+to\s+watch|want\s+to\s+watch)\b/.test(
      lower
    )
  ) {
    return true;
  }

  return false;
}

function stripCommandAndStatusWords(rawClause: string): string {
  let s = rawClause.trim();
  // Remove leading punctuation/bullets
  s = s.replace(/^[-*•\d.)\s]+/, '');

  // Strip trailing destination clauses ("to my completed list", "as watched", "to watch later", "on my watchlist", etc.)
  s = s.replace(
    /\s+(?:to|into|in|on|as)\s+(?:my\s+)?(?:(?:currently\s+)?watching|currently\s+reading|reading|watch\s+later|read\s+later|plan\s+to\s+watch|plan\s+to\s+read|want\s+to\s+watch|completed|watched|finished|done|seen|dropped|watchlist|watch\s+list|list|library|vault)(?:\s+list)?\s*$/gi,
    ''
  );
  // Second pass in case prompt had both "as completed to my list"
  s = s.replace(
    /\s+(?:to|into|in|on|as)\s+(?:my\s+)?(?:(?:currently\s+)?watching|currently\s+reading|reading|watch\s+later|read\s+later|plan\s+to\s+watch|plan\s+to\s+read|want\s+to\s+watch|completed|watched|finished|done|seen|dropped|watchlist|watch\s+list|list|library|vault)(?:\s+list)?\s*$/gi,
    ''
  );

  // Strip leading pronoun + tense + action/status phrases iteratively
  const leadingPatterns = [
    /^(?:hey\s+raphael,?\s*|raphael,?\s*|please\s+|can\s+you\s+|could\s+you\s+)/i,
    /^(?:i(?:'ve|\s+have|\s+am|'m)?\s+)/i,
    /^(?:already|just|recently|also|then)\s+/i,
    /^(?:add|put|log|mark|set|move|save|track|import)\s+/i,
    /^(?:watched|finished|completed|complete|done\s+with|done|seen|currently\s+watching|watching|currently\s+reading|reading|dropped|drop|watch\s+later|read\s+later|plan\s+to\s+watch|plan\s+to\s+read|want\s+to\s+watch|want\s+to\s+read)\s*:?\s*/i,
    /^(?:the\s+)?(?:anime|manga|manhwa|manhua|movie|film|show|series)\s+(?:called|named|titled)?\s*/i,
    /^(?:my\s+)?(?:watchlist|list)\s*:?\s*/i,
  ];

  let changed = true;
  while (changed) {
    changed = false;
    for (const pat of leadingPatterns) {
      const next = s.replace(pat, '').trim();
      if (next !== s) {
        s = next;
        changed = true;
      }
    }
  }

  // Strip lingering trailing descriptors like "anime", "manga", "series", "movie", "please"
  s = s
    .replace(/\s+(?:anime|manga|manhwa|manhua|movie|film|series|please)\s*$/i, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();

  return s;
}

function splitTitleCandidates(cleanTitlesText: string): string[] {
  if (!cleanTitlesText) return [];
  // Keep "and" / "&" intact so compound titles like "Spice and Wolf" or "Tiger & Bunny"
  // are tested against full-title matches before any conjunction split.
  const parts = cleanTitlesText
    .split(/\s*[,;\n]+\s*/i)
    .map((part) =>
      part
        .replace(/^(?:the\s+)?(?:anime|manga|manhwa|movie|film)\s+/i, '')
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
        .trim()
    )
    .filter((part) => part.length >= 2 && !/^(?:my\s+list|watchlist|list|it|them|these|those)$/i.test(part));

  return Array.from(new Set(parts));
}

export function splitCompoundTitleFallback(title: string): string[] {
  const parts = title
    .split(/\s*(?:\s+and\s+|\s*&\s*)\s*/i)
    .map((part) =>
      part
        .replace(/^(?:the\s+)?(?:anime|manga|manhwa|movie|film)\s+/i, '')
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
        .trim()
    )
    .filter((part) => part.length >= 2 && !/^(?:my\s+list|watchlist|list|it|them|these|those)$/i.test(part));
  return Array.from(new Set(parts));
}

/**
 * Deterministic natural-language fallback & companion parser for Raphael AI text-to-list requests.
 * Strictly maps:
 *  - watched / finished / completed / done / seen -> COMPLETED ('completed')
 *  - watching / currently watching / reading -> WATCHING ('watching')
 *  - dropped -> DROPPED ('dropped')
 *  - watch later / plan to watch / want to watch / unspecified -> PLANNING ('watch_later')
 */
export function parseRaphaelListCommand(prompt: string): ParsedListAction[] {
  const trimmed = prompt.trim();
  if (!hasListManagementIntent(trimmed)) return [];

  // Check if the prompt closes with an overall trailing target status ("add X and Y to completed")
  const trailingStatusMatch = trimmed.match(
    /\s+(?:to|into|in|as)\s+(?:my\s+)?(completed|watched|finished|done|seen|(?:currently\s+)?watching|currently\s+reading|reading|dropped|watch\s+later|plan\s+to\s+watch|want\s+to\s+watch)(?:\s+list)?\s*$/i
  );
  const globalStatus = trailingStatusMatch
    ? detectExplicitStatusInText(trailingStatusMatch[1])
    : detectExplicitStatusInText(trimmed);

  // Break multi-status prompts into clauses on semicolons, newlines, or comma/and + status verb boundaries
  const clauseRegex =
    /(?:\s*[;\n]+\s*|\s*(?:,|\band\b)\s+(?=(?:i(?:'ve|\s+have|\s+am|'m)?\s+)?(?:add|mark|watched|finished|completed|done|seen|currently\s+watching|watching|currently\s+reading|reading|dropped|watch\s+later|plan\s+to\s+watch|want\s+to\s+watch)\b))/gi;
  const rawClauses = trimmed
    .split(clauseRegex)
    .map((c) => c.trim())
    .filter(Boolean);

  const actions: ParsedListAction[] = [];
  const seen = new Set<string>();

  for (const clause of rawClauses) {
    const clauseStatus = detectExplicitStatusInText(clause) ?? globalStatus ?? 'watch_later';
    const mediaHint = detectMediaHint(clause);
    const stripped = stripCommandAndStatusWords(clause);
    const titles = splitTitleCandidates(stripped);

    for (const title of titles) {
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      actions.push({
        title,
        canonicalStatus: mapWatchToCanonicalStatus(clauseStatus),
        watchStatus: clauseStatus,
        mediaHint,
      });
    }
  }

  return actions;
}

function normalizeLookupText(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’`]s\b/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreMediaCandidate(media: AnimeMedia, query: string): number {
  const qNorm = normalizeLookupText(query);
  if (!qNorm) return 0;
  const titles = [media.title.english, media.title.romaji, media.title.native, ...(media.synonyms ?? [])]
    .filter((t): t is string => Boolean(t && t.trim()));

  let best = 0;
  for (const rawTitle of titles) {
    const tNorm = normalizeLookupText(rawTitle);
    if (!tNorm) continue;
    if (tNorm === qNorm) best = Math.max(best, 100);
    else if (tNorm.startsWith(qNorm) || qNorm.startsWith(tNorm)) best = Math.max(best, 85);
    else if (tNorm.includes(qNorm) || qNorm.includes(tNorm)) best = Math.max(best, 70);
    else {
      const qWords = qNorm.split(' ').filter((w) => w.length >= 2);
      const tWords = new Set(tNorm.split(' ').filter((w) => w.length >= 2));
      const matched = qWords.filter((w) => tWords.has(w)).length;
      if (qWords.length > 0 && matched > 0) {
        best = Math.max(best, Math.round((matched / qWords.length) * 60));
      }
    }
  }
  return best;
}

export async function resolveMediaForListAction(
  title: string,
  mediaHint: MediaType | 'AUTO'
): Promise<AnimeMedia | null> {
  const query = title.trim();
  if (!query) return null;

  try {
    if (mediaHint === 'MANGA') {
      const mangaHits = await searchManga({search: query, page: 1, perPage: 4}).catch(() => []);
      if (mangaHits.length > 0) {
        return [...mangaHits].sort(
          (a, b) => scoreMediaCandidate(b, query) - scoreMediaCandidate(a, query)
        )[0];
      }
      const animeFallback = await searchAnime({search: query, page: 1, perPage: 3}).catch(() => []);
      return animeFallback[0] ?? null;
    }

    if (mediaHint === 'CINEMA') {
      const cinemaRes = await searchCinema({query, page: 1}).catch(() => ({items: [] as AnimeMedia[]}));
      const cinemaHits = cinemaRes.items ?? [];
      if (cinemaHits.length > 0) {
        return [...cinemaHits].sort(
          (a, b) => scoreMediaCandidate(b, query) - scoreMediaCandidate(a, query)
        )[0];
      }
      const animeFallback = await searchAnime({search: query, page: 1, perPage: 3}).catch(() => []);
      return animeFallback[0] ?? null;
    }

    if (mediaHint === 'ANIME') {
      const animeHits = await searchAnime({search: query, page: 1, perPage: 4}).catch(() => []);
      if (animeHits.length > 0) {
        return [...animeHits].sort(
          (a, b) => scoreMediaCandidate(b, query) - scoreMediaCandidate(a, query)
        )[0];
      }
      const cinemaRes = await searchCinema({query, page: 1}).catch(() => ({items: [] as AnimeMedia[]}));
      const cinemaFallback = cinemaRes.items ?? [];
      if (cinemaFallback.length > 0) return cinemaFallback[0];
      const mangaFallback = await searchManga({search: query, page: 1, perPage: 3}).catch(() => []);
      return mangaFallback[0] ?? null;
    }

    // AUTO: check AniList anime + TMDB cinema in parallel, pick best match (defaulting to Anime on close ties)
    const [animeHits, cinemaHits] = await Promise.all([
      searchAnime({search: query, page: 1, perPage: 4}).catch(() => [] as AnimeMedia[]),
      searchCinema({query, page: 1})
        .then((r) => r.items ?? [])
        .catch(() => [] as AnimeMedia[]),
    ]);

    const bestAnime = animeHits[0]
      ? [...animeHits].sort((a, b) => scoreMediaCandidate(b, query) - scoreMediaCandidate(a, query))[0]
      : null;
    const bestCinema = cinemaHits[0]
      ? [...cinemaHits].sort((a, b) => scoreMediaCandidate(b, query) - scoreMediaCandidate(a, query))[0]
      : null;

    const animeScore = bestAnime ? scoreMediaCandidate(bestAnime, query) : -1;
    const cinemaScore = bestCinema ? scoreMediaCandidate(bestCinema, query) : -1;

    if (animeScore >= 60 || (animeScore >= cinemaScore && bestAnime)) {
      return bestAnime;
    }
    if (bestCinema && cinemaScore >= 40) {
      return bestCinema;
    }
    if (bestAnime) return bestAnime;

    const mangaHits = await searchManga({search: query, page: 1, perPage: 3}).catch(() => []);
    return mangaHits[0] ?? null;
  } catch {
    return null;
  }
}

function isStrongFullTitleMatch(media: AnimeMedia | null, query: string): boolean {
  if (!media) return false;
  const qNorm = normalizeLookupText(query);
  if (!qNorm) return false;
  const titles = [media.title.english, media.title.romaji, media.title.native, ...(media.synonyms ?? [])]
    .filter((t): t is string => Boolean(t && t.trim()));
  for (const rawTitle of titles) {
    const tNorm = normalizeLookupText(rawTitle);
    if (!tNorm) continue;
    if (tNorm === qNorm || (tNorm.startsWith(qNorm) && tNorm.length >= qNorm.length)) {
      return true;
    }
  }
  return false;
}

export async function resolveMediaCandidatesForListAction(
  title: string,
  mediaHint: MediaType | 'AUTO'
): Promise<Array<{requestedTitle: string; media: AnimeMedia | null}>> {
  const fullMatch = await resolveMediaForListAction(title, mediaHint);
  const subParts = splitCompoundTitleFallback(title);
  if (subParts.length <= 1 || isStrongFullTitleMatch(fullMatch, title)) {
    return [{requestedTitle: title, media: fullMatch}];
  }
  const resolvedSubs = await Promise.all(
    subParts.map(async (subTitle) => ({
      requestedTitle: subTitle,
      media: await resolveMediaForListAction(subTitle, mediaHint),
    }))
  );
  if (resolvedSubs.some((r) => r.media !== null)) {
    return resolvedSubs;
  }
  return [{requestedTitle: title, media: fullMatch}];
}

export interface ConversationTurnContext {
  role: 'user' | 'assistant';
  text: string;
  detectedTitle?: string;
  suggestions?: Array<{title: string; mediaType?: MediaType}>;
}

const ORDINAL_MAP: Record<string, number> = {
  first: 0,
  '1st': 0,
  one: 0,
  second: 1,
  '2nd': 1,
  two: 1,
  third: 2,
  '3rd': 2,
  three: 2,
  fourth: 3,
  '4th': 3,
  four: 3,
  fifth: 4,
  '5th': 4,
  five: 4,
  last: -1,
};

/**
 * Resolves follow-up list commands such as:
 *  - "add those to my watched list"
 *  - "mark all of them as watching"
 *  - "add the second one to plan to watch"
 *  - "add it to completed"
 */
export function resolveFollowUpListCommand(
  prompt: string,
  priorTurns: ConversationTurnContext[]
): ParsedListAction[] {
  const lower = prompt.trim().toLowerCase();
  if (!lower) return [];

  const isListFollowUpVerb = /\b(?:add|put|log|mark|move|save|track)\b/.test(lower);
  const refersToPrior =
    /\b(?:those|them|these|all|both|it|that|this|the\s+(?:first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|last)\s*(?:one|two|three|title|show|anime|manga)?)\b/.test(
      lower
    );

  if (!isListFollowUpVerb || !refersToPrior) return [];

  const targetStatus = detectExplicitStatusInText(lower) ?? 'watch_later';
  const mediaHint = detectMediaHint(lower);

  // Locate most recent assistant turn with suggestions or detectedTitle
  const recentAssistant = [...priorTurns]
    .reverse()
    .find(
      (t) =>
        t.role === 'assistant' &&
        ((t.suggestions && t.suggestions.length > 0) || Boolean(t.detectedTitle?.trim()))
    );

  if (!recentAssistant) return [];

  const candidates: Array<{title: string; mediaType?: MediaType}> =
    recentAssistant.suggestions && recentAssistant.suggestions.length > 0
      ? recentAssistant.suggestions
      : recentAssistant.detectedTitle
      ? [{title: recentAssistant.detectedTitle}]
      : [];

  if (candidates.length === 0) return [];

  let picked = candidates;

  const firstCountMatch = lower.match(/\b(?:first|top)\s+(two|three|four|2|3|4)\b/);
  const ordinalMatch = lower.match(
    /\b(?:the\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|last)\s*(?:one|title|anime|manga|show)?\b/
  );

  if (firstCountMatch) {
    const n =
      firstCountMatch[1] === 'two' || firstCountMatch[1] === '2'
        ? 2
        : firstCountMatch[1] === 'three' || firstCountMatch[1] === '3'
        ? 3
        : 4;
    picked = candidates.slice(0, n);
  } else if (ordinalMatch && !/\b(?:all|those|them|these|both)\b/.test(lower)) {
    const rawOrd = ordinalMatch[1];
    const idx = ORDINAL_MAP[rawOrd];
    if (typeof idx === 'number') {
      const target = idx === -1 ? candidates[candidates.length - 1] : candidates[idx];
      picked = target ? [target] : [];
    }
  } else if (/\b(?:it|that)\b/.test(lower) && !/\b(?:those|them|these|all)\b/.test(lower)) {
    picked = [candidates[0]];
  }

  return picked
    .filter((item) => Boolean(item.title?.trim()))
    .map((item) => ({
      title: item.title.trim(),
      canonicalStatus: mapWatchToCanonicalStatus(targetStatus),
      watchStatus: targetStatus,
      mediaHint: mediaHint !== 'AUTO' ? mediaHint : item.mediaType ?? 'AUTO',
    }));
}

