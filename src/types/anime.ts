export type MediaType = 'ANIME' | 'MANGA';
export type CountryCode = 'JP' | 'KR' | 'CN' | 'TW';
export type MediaSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export type MediaFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'SPECIAL'
  | 'OVA'
  | 'ONA'
  | 'MUSIC'
  | 'MANGA'
  | 'NOVEL'
  | 'ONE_SHOT';

export type MediaStatus = 'FINISHED' | 'RELEASING' | 'NOT_YET_RELEASED' | 'CANCELLED' | 'HIATUS';
export type WatchStatus = 'watching' | 'watch_later' | 'completed' | 'dropped';
export type LanguageCategory = 'hindi_dub' | 'eng_dub' | 'sub' | 'multi';
export type ThemeId = 'crimson' | 'neon_blue' | 'violet' | 'emerald' | 'gold';

export interface FuzzyDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

export interface AnimeTitle {
  romaji: string | null;
  english: string | null;
  native: string | null;
}

export interface NextAiringEpisode {
  episode: number;
  airingAt: number;
  timeUntilAiring: number;
}

export interface AnimeRelationEdge {
  relationType:
    | 'PREQUEL'
    | 'SEQUEL'
    | 'SIDE_STORY'
    | 'PARENT'
    | 'ALTERNATIVE'
    | 'SPIN_OFF'
    | 'ADAPTATION'
    | 'CHARACTER'
    | 'SUMMARY'
    | 'OTHER';
  node: {
    id: number;
    type: MediaType;
    format: MediaFormat | null;
    status: MediaStatus | null;
    episodes: number | null;
    chapters?: number | null;
    countryOfOrigin?: CountryCode | null;
    seasonYear: number | null;
    startDate: FuzzyDate | null;
    title: AnimeTitle;
    coverImage: {
      large: string | null;
      extraLarge: string | null;
    };
  };
}

export interface AnimeMedia {
  id: number;
  idMal: number | null;
  type?: MediaType;
  countryOfOrigin?: CountryCode | null;
  title: AnimeTitle;
  coverImage: {
    large: string | null;
    extraLarge: string | null;
    color: string | null;
  };
  bannerImage: string | null;
  description: string | null;
  genres: string[];
  studios?: {
    nodes: {id: number; name: string; isAnimationStudio: boolean}[];
  };
  staff?: {
    edges: {
      role: string;
      node: {id: number; name: {full: string | null}};
    }[];
  };
  averageScore: number | null;
  popularity: number | null;
  format: MediaFormat | null;
  episodes: number | null;
  chapters?: number | null;
  volumes?: number | null;
  duration: number | null;
  status: MediaStatus | null;
  startDate: FuzzyDate | null;
  endDate: FuzzyDate | null;
  season: MediaSeason | null;
  seasonYear: number | null;
  nextAiringEpisode: NextAiringEpisode | null;
  trailer?: {
    id: string;
    site: string;
    thumbnail: string | null;
  } | null;
  relations?: {
    edges: AnimeRelationEdge[];
  };
}

export interface AiringScheduleItem {
  id: number;
  episode: number;
  airingAt: number;
  timeUntilAiring: number;
  media: AnimeMedia;
}

export interface JikanEpisode {
  mal_id: number;
  title: string | null;
  title_romanji: string | null;
  aired: string | null;
  filler: boolean;
  recap: boolean;
  score: number | null;
}

export interface JikanThemes {
  openings: string[];
  endings: string[];
}

export interface FavoriteSlot {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: MediaType;
}

export interface WatchlistEntry {
  uid: string;
  anilistId: number;
  malId?: number | null;
  title: string;
  coverImage?: string;
  format: MediaFormat;
  mediaType?: MediaType;
  countryOfOrigin?: CountryCode;
  totalEpisodes?: number | null;
  status: WatchStatus;
  episodesWatched: number;
  watchedEpisodeNumbers?: number[];
  rating?: number | null;
  mustWatch: boolean;
  genres?: string[];
  customTags?: string[];
  lastUsedSiteName?: string;
  lastUsedSiteUrl?: string;
  notes?: string;
  updatedAt?: unknown;
}

export interface GroupWatchlistEntry {
  id?: string;
  uid: string;
  userName: string;
  anilistId: number;
  title: string;
  coverImage?: string;
  format: MediaFormat;
  mediaType?: MediaType;
  countryOfOrigin?: CountryCode;
  status: WatchStatus;
  episodesWatched: number;
  rating?: number | null;
  mustWatch: boolean;
  genres: string[];
  visibility: 'friends';
  updatedAt?: unknown;
}

export interface FriendProfile {
  uid: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  mood?: string;
  favoriteCharacter?: string;
  topFavorites?: FavoriteSlot[];
  episodesWatched: number;
  moviesWatched: number;
  completedCount: number;
  visibility: 'friends';
  updatedAt?: unknown;
}

export interface ActivityItem {
  id?: string;
  uid: string;
  userName: string;
  userPhoto?: string;
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
  actionType: 'started' | 'completed' | 'rated' | 'must_watch' | 'updated';
  rating?: number | null;
  mustWatch: boolean;
  note?: string;
  visibility: 'friends';
  createdAt?: unknown;
}

export interface AnimeRequest {
  id?: string;
  uid: string;
  userName: string;
  userPhoto?: string;
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
  requestNote: string;
  status: 'Pending' | 'Added';
  visibility: 'friends';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WatchPollOption {
  id: string;
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: MediaType;
}

export interface WatchPoll {
  id: string;
  uid: string;
  userName: string;
  question: string;
  options: WatchPollOption[];
  visibility: 'friends';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PollVote {
  uid: string;
  pollId: string;
  optionId: string;
  userName: string;
  updatedAt?: unknown;
}

export interface BrokenLinkReport {
  id: string;
  uid: string;
  userName: string;
  linkId: string;
  anilistId: number;
  animeTitle: string;
  buttonLabel: string;
  url: string;
  reason?: string;
  status: 'Open' | 'Resolved';
  visibility: 'friends';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchSiteTemplate {
  id: string;
  name: string;
  urlTemplate: string;
  accentColor?: string;
  languageCategory?: LanguageCategory;
}

export interface MangaExtension {
  id: string;
  name: string;
  urlTemplate: string;
  enabled: boolean;
}

export interface PublicAppSettings {
  sheetCsvUrl?: string;
  searchTemplates: SearchSiteTemplate[];
  mangaExtensions?: MangaExtension[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DirectLink {
  id: string;
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
  buttonLabel: string;
  platformType: 'telegram' | 'website';
  languageCategory: LanguageCategory;
  url: string;
  qualityTag: string;
  notes: string;
  visibility?: 'friends';
  createdBy?: string;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectLinkInput {
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
  buttonLabel: string;
  platformType: 'telegram' | 'website';
  languageCategory: LanguageCategory;
  url: string;
  qualityTag?: string;
  notes?: string;
}

export interface UserPreferences {
  theme: ThemeId;
  defaultAudio: LanguageCategory;
  spoilerProtection: boolean;
  dataSaver: boolean;
  aiApiKey: string;
  githubRepo: string;
  customAvatarUrl?: string;
}

export type WallpaperFormat = 'pfp' | 'phone' | 'desktop';
export type WallpaperAspectRatio = '1:1' | '9:16' | '16:9';

export interface WallpaperArtworkOption {
  label: string;
  imageUrl: string;
  sourceUrl: string;
}

export interface WallpaperSuggestion {
  id: string;
  animeTitle: string;
  conceptTitle: string;
  characterOrScene: string;
  format: WallpaperFormat;
  aspectRatio: WallpaperAspectRatio;
  vibeTags: string[];
  colorMood: string;
  pinterestQuery: string;
  wallhavenQuery: string;
  reason: string;
  pinterestUrl: string;
  wallhavenUrl: string;
  anilistUrl?: string;
  previewImageUrl?: string;
  artworkOptions?: WallpaperArtworkOption[];
}

export interface GitHubReleaseInfo {
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string;
  body: string;
  hasUpdate: boolean;
}

export interface MangaChapter {
  id: string;
  chapterNumber: string;
  numericChapter: number | null;
  label: string;
  url: string;
  pagesCount?: number;
  scanlationGroup?: string;
  publishedAt?: string;
  source: 'mangadex' | 'extension';
}

export interface MangaPage {
  index: number;
  imageUrl: string;
  rawUrl?: string;
}

export type MangaReadingMode = 'longstrip' | 'vertical_paged' | 'rtl' | 'ltr';
export type MangaFitMode = 'fit_width' | 'fit_height' | 'original';
export type MangaReaderBg = '#000000' | '#121216' | '#F4ECD8' | '#FFFFFF';

export interface MangaReaderSettings {
  readingMode: MangaReadingMode;
  fitMode: MangaFitMode;
  backgroundColor: MangaReaderBg;
  pageGap: number;
  showPageIndicator: boolean;
  keepScreenAwake: boolean;
  autoTrackProgress: boolean;
}

export interface WidgetAnimeData {
  anilistId: number;
  title: string;
  coverImage: string;
  episodesWatched: number;
  totalEpisodes: number | null;
  progressLabel: string;
  nextEpisodeAlert: string;
  seasonStatus: string;
  updatedAt: number;
}
