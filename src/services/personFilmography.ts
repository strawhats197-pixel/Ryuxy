export interface RawCreditEntry {
  id?: number | string;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  character?: string;
  job?: string;
  genre_ids?: number[];
  popularity?: number;
  vote_count?: number;
  vote_average?: number;
  episode_count?: number;
  release_date?: string;
  first_air_date?: string;
  [key: string]: unknown;
}

const EXCLUDED_TV_GENRE_IDS = new Set([10767, 10763]); // Talk, News

const TALK_SHOW_TITLE_PATTERNS = [
  /\btonight show\b/i,
  /\blate show\b/i,
  /\blate night with\b/i,
  /\bjimmy fallon\b/i,
  /\bjimmy kimmel\b/i,
  /\bstephen colbert\b/i,
  /\bdavid letterman\b/i,
  /\bconan o'brien\b/i,
  /\bdaily show\b/i,
  /\bsaturday night live\b/i,
  /\bellen degeneres\b/i,
  /\bgraham norton\b/i,
  /\bkelly clarkson show\b/i,
  /\bwatch what happens live\b/i,
  /\bgood morning america\b/i,
  /\btoday show\b/i,
  /\bentertainment tonight\b/i,
  /\baccess hollywood\b/i,
  /\bthe view\b/i,
  /\bhot ones\b/i,
  /\bactors on actors\b/i,
  /\boscars\b/i,
  /\bacademy awards\b/i,
  /\bgolden globes\b/i,
  /\bemmy awards\b/i,
  /\bmtv movie\b/i,
];

const SELF_CHARACTER_PATTERN =
  /^\s*(self|himself|herself|themselves|narrator\s*\(uncredited\)|guest|host|presenter|special guest|correspondent|panelist|cameo\s*\(uncredited\))\b/i;

export function isTalkShowOrSelfCredit(credit: RawCreditEntry): boolean {
  if (!credit || typeof credit !== 'object') return true;
  if (credit.media_type !== 'movie' && credit.media_type !== 'tv') return true;

  const genreIds = Array.isArray(credit.genre_ids) ? credit.genre_ids : [];
  if (genreIds.some((g) => EXCLUDED_TV_GENRE_IDS.has(Number(g)))) {
    return true;
  }

  const label = String(credit.title || credit.name || credit.original_title || credit.original_name || '').trim();
  if (label && TALK_SHOW_TITLE_PATTERNS.some((re) => re.test(label))) {
    return true;
  }

  const character = String(credit.character || '').trim();
  if (character) {
    if (SELF_CHARACTER_PATTERN.test(character)) return true;
    if (/\buncredited\b/i.test(character) && /\b(self|himself|herself|guest)\b/i.test(character)) {
      return true;
    }
    if (/\(archive footage\)/i.test(character)) return true;
  }

  // Filter out 1-episode TV guest appearances with no real character name.
  if (credit.media_type === 'tv' && Number(credit.episode_count || 0) === 1 && !character && !credit.job) {
    return true;
  }

  return false;
}

export function filterAndSortPersonCredits<T extends RawCreditEntry>(credits: T[]): T[] {
  const seen = new Set<string>();
  const filtered: T[] = [];

  for (const credit of credits) {
    if (isTalkShowOrSelfCredit(credit)) continue;
    const key = `${String(credit.media_type)}:${Number(credit.id)}`;
    if (!credit.id || seen.has(key)) continue;
    seen.add(key);
    filtered.push(credit);
  }

  filtered.sort((a, b) => {
    const scoreA =
      Math.log10(Math.max(1, Number(a.vote_count || 0)) + 1) * 35 +
      Number(a.popularity || 0);
    const scoreB =
      Math.log10(Math.max(1, Number(b.vote_count || 0)) + 1) * 35 +
      Number(b.popularity || 0);
    return scoreB - scoreA;
  });

  return filtered;
}
