import {AnimeMedia, BookCatalogItem, OfflineBookRecord} from '../types/anime';
import {hashBookKeyToId} from './mediaUtils';
import {readSwrSync, SWR_DEFAULT_TTL_MS, swrFetch} from './swrCache';
import {sanitizeExternalUrl} from './urlSafety';

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
  subject?: string[];
  ia?: string[];
  ebook_access?: string;
}

interface GoogleBooksVolume {
  id?: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    pageCount?: number;
    description?: string;
    categories?: string[];
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
}

interface GutendexBook {
  id: number;
  title: string;
  authors?: {name?: string}[];
  subjects?: string[];
  summaries?: string[];
  formats?: Record<string, string>;
}

export interface CuratedBooksShelves {
  sciFiFantasy: BookCatalogItem[];
  lightNovels: BookCatalogItem[];
  instantClassics: BookCatalogItem[];
}

const BOOK_CATALOG_MAP_KEY = 'ryuxy_books_catalog_cache_v1';
const GUTENDEX_POPULAR_SWR_KEY = 'books:gutendex_popular_v2';
const CURATED_SHELVES_SWR_KEY = 'books:curated_shelves_v2';
const CURATED_SHELVES_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CuratedBookSeed {
  shelf: 'scifi_fantasy' | 'light_novel';
  slug: string;
  title: string;
  authors: string[];
  searchQuery: string;
  publishYear: number;
  pageCount: number;
  subjects: string[];
  isbn?: string;
  fallbackCoverUrl?: string;
  description: string;
}

export const INSTANT_CLASSIC_SEEDS: BookCatalogItem[] = [
  {
    id: hashBookKeyToId('gutendex:1661'),
    bookKey: 'gutendex:1661',
    source: 'gutendex',
    title: 'The Adventures of Sherlock Holmes',
    authors: ['Arthur Conan Doyle'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg',
    publishYear: 1892,
    pageCount: 307,
    subjects: ['Mystery', 'Detective', 'Classic'],
    description:
      'Twelve classic detective mysteries following Sherlock Holmes and Dr. John Watson from Baker Street across Victorian London.',
    epubUrl: 'https://www.gutenberg.org/ebooks/1661.epub3.images',
    format: 'EPUB',
    gutenbergId: 1661,
  },
  {
    id: hashBookKeyToId('gutendex:345'),
    bookKey: 'gutendex:345',
    source: 'gutendex',
    title: 'Dracula',
    authors: ['Bram Stoker'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/345/pg345.cover.medium.jpg',
    publishYear: 1897,
    pageCount: 418,
    subjects: ['Gothic Horror', 'Vampires', 'Classic'],
    description:
      'Jonathan Harker’s fateful journey to Transylvania unleashes Count Dracula upon London in Bram Stoker’s immortal gothic epistolary classic.',
    epubUrl: 'https://www.gutenberg.org/ebooks/345.epub3.images',
    format: 'EPUB',
    gutenbergId: 345,
  },
  {
    id: hashBookKeyToId('gutendex:84'),
    bookKey: 'gutendex:84',
    source: 'gutendex',
    title: 'Frankenstein; Or, The Modern Prometheus',
    authors: ['Mary Wollstonecraft Shelley'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/84/pg84.cover.medium.jpg',
    publishYear: 1818,
    pageCount: 280,
    subjects: ['Sci-Fi Origin', 'Gothic', 'Classic'],
    description:
      'Victor Frankenstein’s ambitious experiment to conquer death creates an intelligent being rejected by creator and society alike.',
    epubUrl: 'https://www.gutenberg.org/ebooks/84.epub3.images',
    format: 'EPUB',
    gutenbergId: 84,
  },
  {
    id: hashBookKeyToId('gutendex:35'),
    bookKey: 'gutendex:35',
    source: 'gutendex',
    title: 'The Time Machine',
    authors: ['H. G. Wells'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/35/pg35.cover.medium.jpg',
    publishYear: 1895,
    pageCount: 118,
    subjects: ['Sci-Fi', 'Time Travel', 'Classic'],
    description:
      'A Victorian scientist journeys to AD 802,701 and uncovers the haunting evolutionary divide between the Eloi and Morlocks.',
    epubUrl: 'https://www.gutenberg.org/ebooks/35.epub3.images',
    format: 'EPUB',
    gutenbergId: 35,
  },
  {
    id: hashBookKeyToId('gutendex:36'),
    bookKey: 'gutendex:36',
    source: 'gutendex',
    title: 'The War of the Worlds',
    authors: ['H. G. Wells'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/36/pg36.cover.medium.jpg',
    publishYear: 1898,
    pageCount: 192,
    subjects: ['Sci-Fi', 'Alien Invasion', 'Classic'],
    description:
      'Martian tripods descend onto southern England in the foundational alien invasion novel of modern science fiction.',
    epubUrl: 'https://www.gutenberg.org/ebooks/36.epub3.images',
    format: 'EPUB',
    gutenbergId: 36,
  },
  {
    id: hashBookKeyToId('gutendex:164'),
    bookKey: 'gutendex:164',
    source: 'gutendex',
    title: 'Twenty Thousand Leagues under the Sea',
    authors: ['Jules Verne'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/164/pg164.cover.medium.jpg',
    publishYear: 1870,
    pageCount: 426,
    subjects: ['Adventure', 'Nautilus', 'Sci-Fi'],
    description:
      'Captain Nemo guides the futuristic submarine Nautilus beneath the world’s oceans alongside Professor Aronnax and Ned Land.',
    epubUrl: 'https://www.gutenberg.org/ebooks/164.epub3.images',
    format: 'EPUB',
    gutenbergId: 164,
  },
  {
    id: hashBookKeyToId('gutendex:1727'),
    bookKey: 'gutendex:1727',
    source: 'gutendex',
    title: 'The Odyssey',
    authors: ['Homer'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1727/pg1727.cover.medium.jpg',
    publishYear: -700,
    pageCount: 416,
    subjects: ['Mythology', 'Epic', 'Adventure'],
    description:
      'Odysseus braves monsters, gods, and ten perilous years across the wine-dark sea to return home to Ithaca.',
    epubUrl: 'https://www.gutenberg.org/ebooks/1727.epub3.images',
    format: 'EPUB',
    gutenbergId: 1727,
  },
  {
    id: hashBookKeyToId('gutendex:1184'),
    bookKey: 'gutendex:1184',
    source: 'gutendex',
    title: 'The Count of Monte Cristo',
    authors: ['Alexandre Dumas'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1184/pg1184.cover.medium.jpg',
    publishYear: 1844,
    pageCount: 1276,
    subjects: ['Adventure', 'Revenge', 'Classic'],
    description:
      'Wrongfully imprisoned in the Château d’If, Edmond Dantès escapes after fourteen years and orchestrates a sweeping reckoning as the Count of Monte Cristo.',
    epubUrl: 'https://www.gutenberg.org/ebooks/1184.epub3.images',
    format: 'EPUB',
    gutenbergId: 1184,
  },
  {
    id: hashBookKeyToId('gutendex:1342'),
    bookKey: 'gutendex:1342',
    source: 'gutendex',
    title: 'Pride and Prejudice',
    authors: ['Jane Austen'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
    publishYear: 1813,
    pageCount: 432,
    subjects: ['Romance', 'Satire', 'Classic'],
    description:
      'Sharp-witted Elizabeth Bennet and aloof Fitzwilliam Darcy clash over pride, class, and first impressions in Regency England.',
    epubUrl: 'https://www.gutenberg.org/ebooks/1342.epub3.images',
    format: 'EPUB',
    gutenbergId: 1342,
  },
  {
    id: hashBookKeyToId('gutendex:174'),
    bookKey: 'gutendex:174',
    source: 'gutendex',
    title: 'The Picture of Dorian Gray',
    authors: ['Oscar Wilde'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/174/pg174.cover.medium.jpg',
    publishYear: 1890,
    pageCount: 254,
    subjects: ['Gothic', 'Philosophy', 'Classic'],
    description:
      'Dorian Gray preserves eternal youth while a locked portrait in his attic bears every scar of his hidden decadence and guilt.',
    epubUrl: 'https://www.gutenberg.org/ebooks/174.epub3.images',
    format: 'EPUB',
    gutenbergId: 174,
  },
  {
    id: hashBookKeyToId('gutendex:11'),
    bookKey: 'gutendex:11',
    source: 'gutendex',
    title: "Alice's Adventures in Wonderland",
    authors: ['Lewis Carroll'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/11/pg11.cover.medium.jpg',
    publishYear: 1865,
    pageCount: 192,
    subjects: ['Fantasy', 'Whimsy', 'Classic'],
    description:
      'Falling down a rabbit hole into a surreal world of riddles, tea parties, and the Queen of Hearts, Alice navigates unforgettable nonsense.',
    epubUrl: 'https://www.gutenberg.org/ebooks/11.epub3.images',
    format: 'EPUB',
    gutenbergId: 11,
  },
  {
    id: hashBookKeyToId('gutendex:132'),
    bookKey: 'gutendex:132',
    source: 'gutendex',
    title: 'The Art of War',
    authors: ['Sun Tzu'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/132/pg132.cover.medium.jpg',
    publishYear: -500,
    pageCount: 160,
    subjects: ['Strategy', 'Philosophy', 'History'],
    description:
      'Ancient Chinese military strategist Sun Tzu’s timeless treatise on preparation, deception, positioning, and winning without needless conflict.',
    epubUrl: 'https://www.gutenberg.org/ebooks/132.epub3.images',
    format: 'EPUB',
    gutenbergId: 132,
  },
];

const CURATED_SEEDS: CuratedBookSeed[] = [
  // Epic Sci-Fi & Fantasy
  {
    shelf: 'scifi_fantasy',
    slug: 'dune-frank-herbert',
    title: 'Dune',
    authors: ['Frank Herbert'],
    searchQuery: 'Dune Frank Herbert',
    publishYear: 1965,
    pageCount: 688,
    subjects: ['Sci-Fi', 'Space Opera', 'Classic'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780441172719-L.jpg?default=false',
    description:
      'Set on the desert planet Arrakis, Paul Atreides navigates feudal politics, ecology, and destiny over the universe’s most coveted substance: melange.',
  },
  {
    shelf: 'scifi_fantasy',
    slug: 'lord-of-the-rings-tolkien',
    title: 'The Lord of the Rings',
    authors: ['J.R.R. Tolkien'],
    searchQuery: 'The Lord of the Rings J.R.R. Tolkien',
    publishYear: 1954,
    pageCount: 1178,
    subjects: ['High Fantasy', 'Adventure', 'Epic'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780544003415-L.jpg?default=false',
    description:
      'Frodo Baggins and the Fellowship embark across Middle-earth to destroy the One Ring and defeat the Dark Lord Sauron.',
  },
  {
    shelf: 'scifi_fantasy',
    slug: 'project-hail-mary-weir',
    title: 'Project Hail Mary',
    authors: ['Andy Weir'],
    searchQuery: 'Project Hail Mary Andy Weir',
    publishYear: 2021,
    pageCount: 496,
    subjects: ['Sci-Fi', 'Survival', 'First Contact'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780593135204-L.jpg?default=false',
    description:
      'A lone astronaut wakes light-years from Earth with fragmented memories and Earth’s final hope riding on an impossible scientific mission.',
  },
  {
    shelf: 'scifi_fantasy',
    slug: 'the-witcher-last-wish',
    title: 'The Witcher: The Last Wish',
    authors: ['Andrzej Sapkowski'],
    searchQuery: 'The Last Wish Andrzej Sapkowski Witcher',
    publishYear: 1993,
    pageCount: 360,
    subjects: ['Dark Fantasy', 'Monster Hunter', 'Folklore'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780316029186-L.jpg?default=false',
    description:
      'Geralt of Rivia, a genetically mutated monster hunter, battles curses, kings, and the hidden price of destiny across the Continent.',
  },
  {
    shelf: 'scifi_fantasy',
    slug: 'the-name-of-the-wind-rothfuss',
    title: 'The Name of the Wind',
    authors: ['Patrick Rothfuss'],
    searchQuery: 'The Name of the Wind Patrick Rothfuss',
    publishYear: 2007,
    pageCount: 662,
    subjects: ['Epic Fantasy', 'Magic Academy', 'Music'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780756404741-L.jpg?default=false',
    description:
      'Kvothe, legendary arcane prodigy and musician, recounts the truth behind his rise from a traveling troupe to the University and infamy.',
  },
  {
    shelf: 'scifi_fantasy',
    slug: 'mistborn-final-empire-sanderson',
    title: 'Mistborn: The Final Empire',
    authors: ['Brandon Sanderson'],
    searchQuery: 'Mistborn The Final Empire Brandon Sanderson',
    publishYear: 2006,
    pageCount: 541,
    subjects: ['Epic Fantasy', 'Heist', 'Allomancy'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780765350381-L.jpg?default=false',
    description:
      'In an ash-choked empire ruled for a thousand years by an immortal tyrant, a street thief discovers rare Mistborn powers and joins a rebellion.',
  },

  // Top Light Novels & Web Novels
  {
    shelf: 'light_novel',
    slug: 'omniscient-readers-viewpoint',
    title: "Omniscient Reader's Viewpoint",
    authors: ['singNsong'],
    searchQuery: "Omniscient Reader's Viewpoint novel",
    publishYear: 2018,
    pageCount: 551,
    subjects: ['Web Novel', 'Action Fantasy', 'System'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9798400901065-L.jpg?default=false',
    description:
      'When Kim Dokja’s favorite web novel suddenly becomes apocalyptic reality, he alone knows every hidden scenario, constellation, and ending.',
  },
  {
    shelf: 'light_novel',
    slug: 'solo-leveling-novel-chugong',
    title: 'Solo Leveling',
    authors: ['Chugong'],
    searchQuery: 'Solo Leveling novel Chugong',
    publishYear: 2016,
    pageCount: 320,
    subjects: ['Light Novel', 'Dungeon', 'Progression'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9781975319274-L.jpg?default=false',
    description:
      'E-rank hunter Sung Jinwoo awakens as a solitary Player capable of leveling up without limits inside deadly monster gates.',
  },
  {
    shelf: 'light_novel',
    slug: 'mushoku-tensei-jobless-reincarnation',
    title: 'Mushoku Tensei: Jobless Reincarnation',
    authors: ['Rifujin na Magonote'],
    searchQuery: 'Mushoku Tensei Jobless Reincarnation light novel',
    publishYear: 2014,
    pageCount: 290,
    subjects: ['Light Novel', 'Isekai', 'Adventure'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9781642751383-L.jpg?default=false',
    description:
      'Reborn into a world of sword and sorcery with all his past memories intact, Rudeus Greyrat vows to live a full life without regrets.',
  },
  {
    shelf: 'light_novel',
    slug: 'rezero-starting-life-another-world',
    title: 'Re:Zero - Starting Life in Another World',
    authors: ['Tappei Nagatsuki'],
    searchQuery: 'Re:Zero Starting Life in Another World light novel',
    publishYear: 2014,
    pageCount: 288,
    subjects: ['Light Novel', 'Dark Isekai', 'Time Loop'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9780316315302-L.jpg?default=false',
    description:
      'Transported to a fantasy kingdom, Subaru Natsuki gains only one tragic power: Return by Death, rewinding time each time he falls.',
  },
  {
    shelf: 'light_novel',
    slug: 'classroom-of-the-elite-kinugasa',
    title: 'Classroom of the Elite',
    authors: ['Syougo Kinugasa'],
    searchQuery: 'Classroom of the Elite light novel',
    publishYear: 2015,
    pageCount: 336,
    subjects: ['Light Novel', 'Psychological', 'School'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9781642751376-L.jpg?default=false',
    description:
      'Inside Tokyo’s meritocratic Advanced Nurturing High School, quiet strategist Kiyotaka Ayanokoji pulls the strings behind Class 1-D.',
  },
  {
    shelf: 'light_novel',
    slug: 'beginning-after-the-end-turtleme',
    title: 'The Beginning After the End',
    authors: ['TurtleMe'],
    searchQuery: 'The Beginning After the End TurtleMe',
    publishYear: 2017,
    pageCount: 380,
    subjects: ['Web Novel', 'Progression Fantasy', 'Reincarnation'],
    fallbackCoverUrl: 'https://covers.openlibrary.org/b/isbn/9781975345631-L.jpg?default=false',
    description:
      'A lonely king of unrivaled strength is reincarnated into Dicathen as Arthur Leywin—gifted a second chance to protect those he loves.',
  },
];

function saveBookMetaCache(items: BookCatalogItem[]): void {
  if (!items.length || typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(BOOK_CATALOG_MAP_KEY);
    const map: Record<number, BookCatalogItem> = raw
      ? (JSON.parse(raw) as Record<number, BookCatalogItem>)
      : {};
    for (const item of items) {
      map[item.id] = item;
    }
    const trimmed = Object.entries(map).slice(-180);
    localStorage.setItem(BOOK_CATALOG_MAP_KEY, JSON.stringify(Object.fromEntries(trimmed)));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedBookMetaById(id: number): BookCatalogItem | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BOOK_CATALOG_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<number, BookCatalogItem>;
    return map[id] ?? null;
  } catch {
    return null;
  }
}

export function cacheSingleBookMeta(item: BookCatalogItem): void {
  saveBookMetaCache([item]);
}

function extractIsbnFromCoverUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const m = url.match(/\/isbn\/(\d{10,13})/i);
  return m?.[1];
}

function seedToBookCatalogItem(seed: CuratedBookSeed): BookCatalogItem {
  const bookKey = `curated:${seed.slug}`;
  const isbn = seed.isbn || extractIsbnFromCoverUrl(seed.fallbackCoverUrl);
  return {
    id: hashBookKeyToId(bookKey),
    bookKey,
    source: 'openlibrary',
    title: seed.title,
    authors: seed.authors,
    coverUrl: seed.fallbackCoverUrl ?? null,
    publishYear: seed.publishYear,
    pageCount: seed.pageCount,
    subjects: seed.subjects,
    description: seed.description,
    epubUrl: null,
    pdfUrl: null,
    format: 'BOOK',
    isbn,
    previewUrl: isbn ? `https://books.google.com/books?vid=ISBN${isbn}&lpg=PP1&pg=PP1&output=embed` : undefined,
  };
}

export function resolveBookPreviewUrls(
  book: Pick<BookCatalogItem, 'previewUrl' | 'googleBookId' | 'iaId' | 'isbn' | 'openLibraryKey' | 'title'>
): {embedUrl: string; externalUrl: string} {
  if (book.googleBookId) {
    const cleanId = encodeURIComponent(book.googleBookId);
    return {
      embedUrl: `https://books.google.com/books?id=${cleanId}&lpg=PP1&pg=PP1&output=embed`,
      externalUrl: `https://books.google.com/books?id=${cleanId}&printsec=frontcover`,
    };
  }
  if (book.iaId) {
    const cleanIa = encodeURIComponent(book.iaId);
    return {
      embedUrl: `https://archive.org/embed/${cleanIa}?ui=embed`,
      externalUrl: `https://archive.org/details/${cleanIa}?view=theater`,
    };
  }
  if (book.isbn) {
    const cleanIsbn = encodeURIComponent(book.isbn.replace(/[^0-9Xx]/g, ''));
    return {
      embedUrl: `https://books.google.com/books?vid=ISBN${cleanIsbn}&lpg=PP1&pg=PP1&output=embed`,
      externalUrl: `https://books.google.com/books?vid=ISBN${cleanIsbn}`,
    };
  }
  if (book.openLibraryKey) {
    const cleanKey = (
      book.openLibraryKey.startsWith('/') ? book.openLibraryKey : `/${book.openLibraryKey}`
    ).replace(/^\/+/, '/');
    const safeOlUrl = sanitizeExternalUrl(`https://openlibrary.org${cleanKey}`, false);
    if (safeOlUrl) {
      return {
        embedUrl: safeOlUrl,
        externalUrl: safeOlUrl,
      };
    }
  }
  const q = encodeURIComponent(book.title);
  const safePreview = sanitizeExternalUrl(book.previewUrl, false);
  return {
    embedUrl: safePreview || `https://books.google.com/books?q=${q}&output=embed`,
    externalUrl: `https://books.google.com/books?q=${q}`,
  };
}

export function getCuratedSeedShelves(): Pick<CuratedBooksShelves, 'sciFiFantasy' | 'lightNovels'> {
  const sciFiFantasy = CURATED_SEEDS.filter((s) => s.shelf === 'scifi_fantasy').map(seedToBookCatalogItem);
  const lightNovels = CURATED_SEEDS.filter((s) => s.shelf === 'light_novel').map(seedToBookCatalogItem);
  return {sciFiFantasy, lightNovels};
}

export function getInitialCuratedBooksShelves(): CuratedBooksShelves {
  const {sciFiFantasy, lightNovels} = getCuratedSeedShelves();
  return {
    sciFiFantasy,
    lightNovels,
    instantClassics: INSTANT_CLASSIC_SEEDS,
  };
}

export function readTrendingClassicsSync(): BookCatalogItem[] {
  const hit = readSwrSync<BookCatalogItem[]>(GUTENDEX_POPULAR_SWR_KEY, {
    ttlMs: SWR_DEFAULT_TTL_MS,
    allowStale: true,
  });
  return mergeClassicBooksWithSeeds(Array.isArray(hit?.data) ? hit.data : []);
}

export function readCuratedBooksShelvesSync(): CuratedBooksShelves | null {
  const hit = readSwrSync<CuratedBooksShelves>(CURATED_SHELVES_SWR_KEY, {
    ttlMs: CURATED_SHELVES_TTL_MS,
    allowStale: true,
  });
  if (!hit?.data) return null;
  return {
    ...hit.data,
    instantClassics: mergeClassicBooksWithSeeds(hit.data.instantClassics ?? []),
  };
}

function upgradeGoogleBookCoverUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let next = raw.replace(/^http:\/\//i, 'https://');
  next = next.replace(/zoom=\d+/i, 'zoom=2');
  return next;
}

function normalizeGoogleBook(vol: GoogleBooksVolume): BookCatalogItem | null {
  const info = vol.volumeInfo;
  const title = (info?.title || '').trim();
  const volId = (vol.id || '').trim();
  if (!title || !volId) return null;
  const coverUrl =
    upgradeGoogleBookCoverUrl(info?.imageLinks?.thumbnail || info?.imageLinks?.smallThumbnail) ||
    null;
  const yearMatch = (info?.publishedDate || '').match(/\d{4}/);
  const publishYear = yearMatch ? Number(yearMatch[0]) : null;
  const bookKey = `gbooks:${volId}`;
  return {
    id: hashBookKeyToId(bookKey),
    bookKey,
    source: 'openlibrary',
    title,
    authors: Array.isArray(info?.authors) ? info.authors.slice(0, 3) : [],
    coverUrl,
    publishYear: publishYear && Number.isFinite(publishYear) ? publishYear : null,
    pageCount: typeof info?.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : 300,
    subjects: Array.isArray(info?.categories) ? info.categories.slice(0, 4) : [],
    description: info?.description ? info.description.slice(0, 550) : null,
    epubUrl: null,
    pdfUrl: null,
    format: 'BOOK',
    googleBookId: volId,
    previewUrl: `https://books.google.com/books?id=${encodeURIComponent(volId)}&lpg=PP1&pg=PP1&output=embed`,
  };
}

export function isBookDirectlyReadable(
  book: Partial<Pick<BookCatalogItem, 'epubUrl' | 'pdfUrl' | 'textUrl'>> | null | undefined
): boolean {
  if (!book) return false;
  return Boolean(book.epubUrl || book.pdfUrl || book.textUrl);
}

function normalizeGutendexBook(raw: GutendexBook): BookCatalogItem | null {
  const title = (raw.title || '').trim();
  if (!title) return null;
  const formats = raw.formats ?? {};
  const epubUrl =
    formats['application/epub+zip'] ||
    Object.entries(formats).find(([k]) => k.includes('epub'))?.[1] ||
    null;
  const textUrl =
    formats['text/plain; charset=utf-8'] ||
    formats['text/plain; charset=us-ascii'] ||
    formats['text/plain'] ||
    Object.entries(formats).find(([k]) => k.startsWith('text/plain'))?.[1] ||
    null;
  if (!epubUrl && !textUrl) return null;
  const coverUrl =
    formats['image/jpeg'] ||
    Object.entries(formats).find(([k]) => k.startsWith('image/'))?.[1] ||
    null;
  const bookKey = `gutendex:${raw.id}`;
  return {
    id: hashBookKeyToId(bookKey),
    bookKey,
    source: 'gutendex',
    title,
    authors: (raw.authors ?? []).map((a) => a.name || '').filter(Boolean),
    coverUrl,
    publishYear: null,
    pageCount: 280,
    subjects: (raw.subjects ?? []).slice(0, 5),
    description: raw.summaries?.[0] || null,
    epubUrl,
    textUrl,
    format: epubUrl ? 'EPUB' : 'BOOK',
    gutenbergId: raw.id,
  };
}

function normalizeOpenLibraryDoc(doc: OpenLibraryDoc): BookCatalogItem | null {
  const title = (doc.title || '').trim();
  const key = (doc.key || '').trim();
  if (!title || !key) return null;
  const iaFirst = Array.isArray(doc.ia) && doc.ia.length > 0 ? doc.ia[0] : null;
  const epubUrl =
    doc.ebook_access === 'public' && iaFirst
      ? `https://archive.org/download/${encodeURIComponent(iaFirst)}/${encodeURIComponent(iaFirst)}.epub`
      : null;
  const bookKey = `ol:${key}`;
  return {
    id: hashBookKeyToId(bookKey),
    bookKey,
    source: 'openlibrary',
    title,
    authors: (doc.author_name ?? []).slice(0, 3),
    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false` : null,
    publishYear: typeof doc.first_publish_year === 'number' ? doc.first_publish_year : null,
    pageCount: typeof doc.number_of_pages_median === 'number' ? doc.number_of_pages_median : 250,
    subjects: (doc.subject ?? []).slice(0, 5),
    description: null,
    epubUrl,
    format: epubUrl ? 'EPUB' : 'BOOK',
    openLibraryKey: key,
    iaId: iaFirst || undefined,
    previewUrl: iaFirst ? `https://archive.org/embed/${encodeURIComponent(iaFirst)}?ui=embed` : undefined,
  };
}

async function enrichCuratedSeed(
  seed: CuratedBookSeed,
  signal?: AbortSignal
): Promise<BookCatalogItem> {
  const base = seedToBookCatalogItem(seed);
  try {
    const [olRes, gbRes] = await Promise.allSettled([
      fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(seed.searchQuery)}&limit=2&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,ia,ebook_access`,
        {signal: signal ?? AbortSignal.timeout(5500)}
      ).then((r) => (r.ok ? (r.json() as Promise<{docs?: OpenLibraryDoc[]}>) : null)),
      fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(seed.searchQuery)}&maxResults=1`,
        {signal: signal ?? AbortSignal.timeout(5500)}
      ).then((r) => (r.ok ? (r.json() as Promise<{items?: GoogleBooksVolume[]}>) : null)),
    ]);

    const olDoc =
      olRes.status === 'fulfilled'
        ? olRes.value?.docs?.find((d) => typeof d.cover_i === 'number') ?? olRes.value?.docs?.[0]
        : undefined;
    const gbVol = gbRes.status === 'fulfilled' ? gbRes.value?.items?.[0] : undefined;

    const olCover = olDoc?.cover_i
      ? `https://covers.openlibrary.org/b/id/${olDoc.cover_i}-L.jpg?default=false`
      : null;
    const gbCover = upgradeGoogleBookCoverUrl(
      gbVol?.volumeInfo?.imageLinks?.thumbnail || gbVol?.volumeInfo?.imageLinks?.smallThumbnail
    );

    const iaFirst = Array.isArray(olDoc?.ia) && olDoc.ia.length > 0 ? olDoc.ia[0] : null;
    const publicEpub =
      olDoc?.ebook_access === 'public' && iaFirst
        ? `https://archive.org/download/${encodeURIComponent(iaFirst)}/${encodeURIComponent(iaFirst)}.epub`
        : null;

    return {
      ...base,
      coverUrl: gbCover || olCover || base.coverUrl,
      openLibraryKey: olDoc?.key || undefined,
      googleBookId: gbVol?.id || undefined,
      iaId: iaFirst || undefined,
      previewUrl: gbVol?.id
        ? `https://books.google.com/books?id=${encodeURIComponent(gbVol.id)}&lpg=PP1&pg=PP1&output=embed`
        : iaFirst
        ? `https://archive.org/embed/${encodeURIComponent(iaFirst)}?ui=embed`
        : base.previewUrl,
      pageCount:
        gbVol?.volumeInfo?.pageCount ||
        olDoc?.number_of_pages_median ||
        base.pageCount,
      description: gbVol?.volumeInfo?.description
        ? gbVol.volumeInfo.description.slice(0, 550)
        : base.description,
      epubUrl: publicEpub,
      format: publicEpub ? 'EPUB' : 'BOOK',
    };
  } catch {
    return base;
  }
}

function mergeClassicBooksWithSeeds(liveItems: BookCatalogItem[]): BookCatalogItem[] {
  const out: BookCatalogItem[] = [];
  const seenGutenberg = new Set<number>();
  const seenTitles = new Set<string>();
  for (const item of [...INSTANT_CLASSIC_SEEDS, ...liveItems]) {
    if (!isBookDirectlyReadable(item)) continue;
    const normTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (item.gutenbergId && seenGutenberg.has(item.gutenbergId)) continue;
    if (seenTitles.has(normTitle)) continue;
    if (item.gutenbergId) seenGutenberg.add(item.gutenbergId);
    seenTitles.add(normTitle);
    const enrichedTextUrl =
      item.textUrl ||
      (item.gutenbergId
        ? `https://www.gutenberg.org/cache/epub/${item.gutenbergId}/pg${item.gutenbergId}.txt`
        : null);
    out.push({...item, textUrl: enrichedTextUrl});
  }
  return out;
}

export async function fetchTrendingClassics(
  signal?: AbortSignal,
  onUpdate?: (items: BookCatalogItem[]) => void
): Promise<BookCatalogItem[]> {
  try {
    const items = await swrFetch<BookCatalogItem[]>(
      GUTENDEX_POPULAR_SWR_KEY,
      async (sig) => {
        const resp = await fetch('https://gutendex.com/books/?sort=popular', {
          signal: sig ?? AbortSignal.timeout(7000),
        });
        if (!resp.ok) throw new Error(`Gutendex unavailable (${resp.status})`);
        const json = (await resp.json()) as {results?: GutendexBook[]};
        const live = (json.results ?? [])
          .map(normalizeGutendexBook)
          .filter((b): b is BookCatalogItem => Boolean(b));
        return mergeClassicBooksWithSeeds(live);
      },
      {
        signal,
        ttlMs: SWR_DEFAULT_TTL_MS,
        onUpdate: onUpdate
          ? (fresh) => onUpdate(mergeClassicBooksWithSeeds(fresh))
          : undefined,
      }
    );
    const merged = mergeClassicBooksWithSeeds(items);
    saveBookMetaCache(merged);
    return merged;
  } catch {
    saveBookMetaCache(INSTANT_CLASSIC_SEEDS);
    return INSTANT_CLASSIC_SEEDS;
  }
}

export async function fetchCuratedBooksShelves(
  signal?: AbortSignal,
  onUpdate?: (shelves: CuratedBooksShelves) => void
): Promise<CuratedBooksShelves> {
  const shelves = await swrFetch<CuratedBooksShelves>(
    CURATED_SHELVES_SWR_KEY,
    async (sig) => {
      const [classicsRes, enrichedSeeds] = await Promise.all([
        fetchTrendingClassics(sig).catch(() => INSTANT_CLASSIC_SEEDS),
        Promise.all(CURATED_SEEDS.map((seed) => enrichCuratedSeed(seed, sig))),
      ]);
      const sciFiFantasy = enrichedSeeds.filter((_, idx) => CURATED_SEEDS[idx].shelf === 'scifi_fantasy');
      const lightNovels = enrichedSeeds.filter((_, idx) => CURATED_SEEDS[idx].shelf === 'light_novel');
      return {
        sciFiFantasy,
        lightNovels,
        instantClassics: mergeClassicBooksWithSeeds(classicsRes),
      };
    },
    {
      signal,
      ttlMs: CURATED_SHELVES_TTL_MS,
      onUpdate: onUpdate
        ? (fresh) =>
            onUpdate({
              ...fresh,
              instantClassics: mergeClassicBooksWithSeeds(fresh.instantClassics ?? []),
            })
        : undefined,
    }
  );
  const normalized: CuratedBooksShelves = {
    ...shelves,
    instantClassics: mergeClassicBooksWithSeeds(shelves.instantClassics ?? []),
  };
  saveBookMetaCache([
    ...normalized.sciFiFantasy,
    ...normalized.lightNovels,
    ...normalized.instantClassics,
  ]);
  return normalized;
}

export async function searchBooksCatalog(
  queryStr: string,
  opts?: {signal?: AbortSignal; onUpdate?: (items: BookCatalogItem[]) => void}
): Promise<BookCatalogItem[]> {
  const clean = queryStr.trim();
  if (clean.length < 2) {
    return fetchTrendingClassics(opts?.signal, opts?.onUpdate);
  }
  const cacheKey = `books:search_readable_v3_${clean.toLowerCase()}`;
  const items = await swrFetch<BookCatalogItem[]>(
    cacheKey,
    async (sig) => {
      const [olRes, gRes] = await Promise.allSettled([
        fetch(
          `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=18&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,subject,ia,ebook_access`,
          {signal: sig ?? AbortSignal.timeout(6500)}
        ).then((r) => (r.ok ? (r.json() as Promise<{docs?: OpenLibraryDoc[]}>) : {docs: []})),
        fetch(`https://gutendex.com/books/?search=${encodeURIComponent(clean)}`, {
          signal: sig ?? AbortSignal.timeout(6500),
        }).then((r) => (r.ok ? (r.json() as Promise<{results?: GutendexBook[]}>) : {results: []})),
      ]);

      const gBooks =
        gRes.status === 'fulfilled'
          ? (gRes.value.results ?? [])
              .map(normalizeGutendexBook)
              .filter((b): b is BookCatalogItem => Boolean(b && isBookDirectlyReadable(b)))
          : [];
      const olBooks =
        olRes.status === 'fulfilled'
          ? (olRes.value.docs ?? [])
              .map(normalizeOpenLibraryDoc)
              .filter((b): b is BookCatalogItem => Boolean(b && isBookDirectlyReadable(b)))
          : [];

      const qLower = clean.toLowerCase();
      const matchingSeeds = mergeClassicBooksWithSeeds([]).filter(
        (b) =>
          b.title.toLowerCase().includes(qLower) ||
          b.authors.some((a) => a.toLowerCase().includes(qLower)) ||
          b.subjects.some((s) => s.toLowerCase().includes(qLower))
      );

      const out: BookCatalogItem[] = [];
      const seenTitles = new Set<string>();
      for (const b of [...gBooks, ...olBooks, ...matchingSeeds]) {
        if (!isBookDirectlyReadable(b)) continue;
        const key = b.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (seenTitles.has(key)) continue;
        seenTitles.add(key);
        out.push(b);
      }
      return out.slice(0, 32);
    },
    {signal: opts?.signal, ttlMs: SWR_DEFAULT_TTL_MS, onUpdate: opts?.onUpdate}
  );
  saveBookMetaCache(items);
  return items;
}

export function bookToAnimeMedia(book: BookCatalogItem): AnimeMedia {
  cacheSingleBookMeta(book);
  return {
    id: book.id,
    idMal: null,
    type: 'BOOK',
    title: {
      english: book.title,
      romaji: book.title,
      native: book.authors.length > 0 ? book.authors.join(', ') : null,
    },
    coverImage: {
      large: book.coverUrl,
      extraLarge: book.coverUrl,
      color: null,
    },
    bannerImage: book.coverUrl,
    description:
      book.description ||
      (book.authors.length > 0
        ? `By ${book.authors.join(', ')}${book.publishYear ? ` (${book.publishYear})` : ''}.`
        : null),
    genres: book.subjects.slice(0, 4),
    averageScore: null,
    popularity: null,
    format: book.format,
    episodes: null,
    chapters: book.pageCount ?? null,
    volumes: null,
    duration: null,
    status: 'FINISHED',
    startDate: book.publishYear ? {year: book.publishYear, month: null, day: null} : null,
    endDate: null,
    season: null,
    seasonYear: book.publishYear,
    nextAiringEpisode: null,
  };
}

export function offlineBookToCatalogItem(rec: OfflineBookRecord): BookCatalogItem {
  return {
    id: rec.id,
    bookKey: rec.bookKey,
    source: 'local',
    title: rec.title,
    authors: rec.authors,
    coverUrl: rec.coverUrl ?? null,
    publishYear: null,
    pageCount: rec.totalPages ?? null,
    subjects: ['Local File', rec.format],
    description: `Imported ${rec.format} file (${rec.fileName})`,
    epubUrl: null,
    pdfUrl: null,
    format: rec.format,
  };
}
