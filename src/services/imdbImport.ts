import {apiUrl} from './appMeta';
import {WatchlistEntry, WatchStatus} from '../types/anime';

export interface ImdbImportRow {
  imdbId?: string;
  title: string;
  year?: number | null;
  titleType?: string;
  yourRating?: number | null;
  imdbRating?: number | null;
  status: WatchStatus;
  mediaKind: 'movie' | 'tv';
}

function parseCsvRecords(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(current.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

export function parseImdbCsv(csvText: string): ImdbImportRow[] {
  const parsedRows = parseCsvRecords(csvText);
  if (parsedRows.length < 2) return [];

  const headers = parsedRows[0].map((h) => h.trim().toLowerCase());
  const idxOf = (names: string[]) => {
    for (const n of names) {
      const exactIdx = headers.findIndex((h) => h === n);
      if (exactIdx >= 0) return exactIdx;
    }
    for (const n of names) {
      const partialIdx = headers.findIndex((h) => h.includes(n));
      if (partialIdx >= 0) return partialIdx;
    }
    return -1;
  };

  const constIdx = idxOf(['const']);
  const titleIdx = idxOf(['title', 'name']);
  const ratingIdx = idxOf(['your rating', 'user rating']);
  const imdbRatingIdx = idxOf(['imdb rating']);
  const typeIdx = idxOf(['title type', 'type']);
  const yearIdx = idxOf(['year']);

  if (titleIdx < 0) return [];

  const rows: ImdbImportRow[] = [];
  for (let i = 1; i < parsedRows.length && rows.length < 200; i += 1) {
    const cols = parsedRows[i];
    const rawTitle = cols[titleIdx]?.trim() || '';
    if (!rawTitle) continue;
    const rawConst = constIdx >= 0 ? cols[constIdx]?.trim() || '' : '';
    const rawType = (typeIdx >= 0 ? cols[typeIdx] || '' : '').toLowerCase();
    const rawYourRating = ratingIdx >= 0 ? Number(cols[ratingIdx]) : NaN;
    const rawImdbRating = imdbRatingIdx >= 0 ? Number(cols[imdbRatingIdx]) : NaN;
    const rawYear = yearIdx >= 0 ? Number(cols[yearIdx]) : NaN;

    const yourRating =
      Number.isFinite(rawYourRating) && rawYourRating >= 1 && rawYourRating <= 10
        ? Math.round(rawYourRating)
        : null;
    const imdbRating =
      Number.isFinite(rawImdbRating) && rawImdbRating > 0 && rawImdbRating <= 10
        ? Math.round(rawImdbRating * 10) / 10
        : null;
    const isSeries = rawType.includes('series') || rawType.includes('tv');

    rows.push({
      imdbId: /^tt\d+$/.test(rawConst) ? rawConst : undefined,
      title: rawTitle,
      year: Number.isFinite(rawYear) && rawYear > 1880 ? rawYear : null,
      titleType: rawType || (isSeries ? 'tvSeries' : 'movie'),
      yourRating,
      imdbRating,
      status: yourRating ? 'completed' : 'watch_later',
      mediaKind: isSeries ? 'tv' : 'movie',
    });
  }

  return rows;
}

export async function fetchImdbPublicList(listUrl: string): Promise<ImdbImportRow[]> {
  const res = await fetch(apiUrl('/api/import/imdb-list'), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({url: listUrl.trim()}),
    signal: AbortSignal.timeout(14000),
  });
  const rawText = await res.text();
  let json: {
    ok?: boolean;
    error?: string;
    items?: ImdbImportRow[];
  } = {};
  try {
    json = rawText ? (JSON.parse(rawText) as typeof json) : {};
  } catch {
    throw new Error(
      !res.ok
        ? `Could not import public IMDb list (server returned ${res.status}).`
        : 'Server returned a non-JSON response while importing IMDb list.'
    );
  }
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Could not import public IMDb list (${res.status}).`);
  }
  return json.items ?? [];
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportWatchlistToImdbCsv(entries: WatchlistEntry[]): string {
  const header = [
    'Const',
    'Title',
    'Media Type',
    'Format',
    'Status',
    'Progress',
    'Your Rating',
    'IMDb Rating',
    'Notes',
  ];
  const rows = entries.map((e) =>
    [
      e.imdbId || `rx_${e.anilistId}`,
      e.title,
      e.mediaType || 'ANIME',
      e.format,
      e.status,
      e.episodesWatched,
      e.rating ?? '',
      e.imdbRating ?? '',
      e.notes ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
