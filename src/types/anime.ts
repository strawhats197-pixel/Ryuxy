export type MediaType = 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK';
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
  | 'ONE_SHOT'
  | 'EPUB'
  | 'PDF'
  | 'BOOK';

export type MediaStatus = 'FINISHED' | 'RELEASING' | 'NOT_YET_RELEASED' | 'CANCELLED' | 'HIATUS';
export type WatchStatus = 'watching' | 'watch_later' | 'completed' | 'dropped';
export type LanguageCategory = 'hindi_dub' | 'eng_dub' | 'sub' | 'multi';
export type AudioTrackOption = 'sub' | 'eng_dub' | 'hindi_dub';

export type StaffRole = 'owner' | 'monarch' | 'admin' | 'sentinel' | 'member';
export type BgMode = 'amoled' | 'light';
export type FontPreset =
  | 'montserrat'
  | 'plus_jakarta'
  | 'outfit'
  | 'space_grotesk'
  | 'inter'
  | 'poppins';

export type ThemeId =
  // Default Dark (7)
  | 'obsidian_ruby'
  | 'midnight_sapphire'
  | 'royal_amethyst'
  | 'solar_amber'
  | 'imperial_emerald'
  | 'celestial_indigo'
  | 'scorched_vermilion'
  // AMOLED Black (7)
  | 'platinum_noir'
  | 'monarch_violet'
  | 'arctic_ice'
  | 'blood_crimson'
  | 'electric_cyan'
  | 'molten_gold'
  | 'neon_jade'
  // Light / White (7)
  | 'porcelain_rose'
  | 'glacial_sapphire'
  | 'wisteria_violet'
  | 'forest_emerald'
  | 'burnished_amber'
  | 'scarlet_coral'
  | 'architectural_ink'
  | 'custom';

export interface CustomThemeHex {
  bgPrimary: string;
  accentColor: string;
  accentGlow: string;
}

export interface XpLedgerEntry {
  key: string; // e.g. `media_${anilistId}_s${seasonNumber}` or `media_${anilistId}`
  anilistId: number;
  mediaType: MediaType;
  seasonNumber?: number;
  progressXp: number;
  completionXp: number;
  removedAt?: number;
  updatedAt: number;
}

export interface XpHighWaterLedger {
  awardedTitleKeys: string[];
  highestRewardedProgress: Record<string, number>;
  completedRewardedKeys: string[];
  completionTimestamps: Record<string, number>;
  ratedTitleKeys?: string[];
  ratedEpisodeKeys?: string[];
}

export interface XpStats {
  lifetimeXP: number;
  dailyStreak: number;
  lastActiveDate: string;
}

export interface ContentMix {
  animePct: number;
  mangaPct: number;
  cinemaPct: number;
  bookPct?: number;
  animeCount?: number;
  mangaCount?: number;
  cinemaCount?: number;
  bookCount?: number;
  moviePct?: number;
  seriesPct?: number;
  kdramaPct?: number;
  totalTracked: number;
}

export interface GenreStat {
  name: string;
  count: number;
}

export interface TopGenresByMedium {
  anime?: GenreStat[];
  manga?: GenreStat[];
  cinema?: GenreStat[];
}

export interface UserWatchlistSummaryItem {
  anilistId: number;
  tmdbId?: number | null;
  title: string;
  coverImage?: string;
  format: MediaFormat;
  mediaType?: MediaType;
  countryOfOrigin?: CountryCode;
  status: WatchStatus;
  episodesWatched: number;
  totalEpisodes?: number | null;
  seasonYear?: number | null;
  rating?: number | null;
  genres?: string[];
}

export interface CurrentlyWatchingSummary {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: MediaType;
  progressText?: string;
}

export interface TriviaDailyState {
  dateKey: string;
  completedRuns: number;
  xpEarnedToday: number;
}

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
    nextAiringEpisode?: {episode: number} | null;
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
  synonyms?: string[] | null;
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
  streamingEpisodes?: {
    title?: string | null;
    thumbnail?: string | null;
    url?: string | null;
    site?: string | null;
  }[];
  relations?: {
    edges: AnimeRelationEdge[];
  };
  tmdbId?: number | null;
  cinemaKind?: 'movie' | 'tv';
  imdbId?: string | null;
  imdbRating?: number | null;
  tmdbRating?: number | null;
  ratingSource?: RatingSource | null;
  seasonsCount?: number | null;
  runtimeMinutes?: number | null;
  cinemaSeasons?: {
    seasonNumber: number;
    name: string;
    episodeCount: number;
    airDate?: string | null;
    posterPath?: string | null;
  }[];
  cinemaCollection?: {
    id: number;
    name: string;
    posterPath?: string | null;
    backdropPath?: string | null;
  } | null;
  releaseDateFull?: string | null;
  certification?: string | null;
  budget?: number | null;
  revenue?: number | null;
  productionStudios?: string[];
  cinemaTrailers?: {
    key: string;
    name: string;
    type: string;
    thumbnailUrl: string;
  }[];
  cinemaCredits?: {
    directorOrCreator?: string | null;
    cast: {
      id: number;
      name: string;
      character: string;
      profileUrl: string | null;
    }[];
  } | null;
  cinemaSimilar?: AnimeMedia[];
}

export type RatingSource = 'imdb' | 'tmdb' | 'mal';

export interface FranchiseSeasonItem {
  id: number;
  title: string;
  seasonYear: number | null;
  format: MediaFormat | null;
  status: MediaStatus | null;
  episodes: number | null;
  coverImage: string;
  orderIndex: number;
}

export interface UnifiedFranchiseGroup {
  primaryMedia: AnimeMedia;
  seasons: AnimeMedia[];
  seasonCount: number;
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

export interface AnimeThemeTrack {
  id: string;
  type: 'OP' | 'ED';
  badge: string;
  sequence: number;
  title: string;
  artist: string;
  audioUrl?: string;
}

export interface AnimeThemesResult {
  openings: AnimeThemeTrack[];
  endings: AnimeThemeTrack[];
}

export type EpisodeKind = 'manga_canon' | 'anime_canon' | 'mixed' | 'filler' | 'canon';
export type EpisodeChecklistFilter = 'all' | 'canon_only' | 'manga_canon' | 'filler';

export interface FillerRange {
  start: number;
  end: number;
  type: EpisodeKind;
}

export interface CatchMeUpResult {
  episodeLimit: number;
  summary: string;
  keyPoints: string[];
  whereWeLeftOff: string;
  cachedAt?: number;
}

export interface ImdbRating {
  imdbId: string;
  rating: number | null;
  votes: number | null;
  url: string;
  source?: RatingSource | null;
  tmdbVote?: number | null;
}

export interface FavoriteSlot {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: MediaType;
}

export interface EpisodeJournalEntry {
  ep: number;
  text: string;
  updatedAt: number;
}

export interface StudioOrPersonWorksResult {
  kind: 'studio' | 'staff' | 'person' | 'company';
  name: string;
  subtitle?: string;
  works: AnimeMedia[];
}

export interface WatchlistEntry {
  uid: string;
  anilistId: number;
  malId?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  imdbRating?: number | null;
  seasonsCount?: number | null;
  runtimeMinutes?: number | null;
  title: string;
  coverImage?: string;
  format: MediaFormat;
  mediaType?: MediaType;
  mediaStatus?: MediaStatus | null;
  seasonYear?: number | null;
  countryOfOrigin?: CountryCode;
  totalEpisodes?: number | null;
  status: WatchStatus;
  episodesWatched: number;
  watchedEpisodeNumbers?: number[];
  rating?: number | null;
  episodeRatings?: Record<string, number>;
  mustWatch: boolean;
  favorite?: boolean;
  genres?: string[];
  customTags?: string[];
  lastUsedSiteName?: string;
  lastUsedSiteUrl?: string;
  notes?: string;
  normalizedKey?: string;
  episodeJournal?: EpisodeJournalEntry[];
  completionXpAwarded?: boolean;
  rewatchCount?: number;
  updatedAt?: unknown;
}

export interface GroupWatchlistEntry {
  id?: string;
  uid: string;
  userName: string;
  anilistId: number;
  tmdbId?: number | null;
  imdbRating?: number | null;
  title: string;
  coverImage?: string;
  format: MediaFormat;
  mediaType?: MediaType;
  countryOfOrigin?: CountryCode;
  status: WatchStatus;
  episodesWatched: number;
  totalEpisodes?: number | null;
  seasonYear?: number | null;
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
  avatar?: string;
  photoURL?: string;
  bannerUrl?: string;
  mood?: string;
  bio?: string;
  favoriteCharacter?: string;
  topFavorites?: FavoriteSlot[];
  top3x3?: FavoriteSlot[];
  featuredTop5Categories?: ('overall' | 'anime' | 'manga' | 'cinema' | 'arena')[];
  role?: StaffRole;
  episodesWatched: number;
  chaptersRead?: number;
  moviesWatched: number;
  completedCount: number;
  animeXp?: number;
  mangaXp?: number;
  booksXp?: number;
  cinemaXp?: number;
  arenaXp?: number;
  episodesCount?: number;
  chaptersCount?: number;
  booksCount?: number;
  cinemaCount?: number;
  arenaWins?: number;
  xp?: number;
  lifetimeXP?: number;
  level?: number;
  rankTitle?: string;
  streak?: number;
  dailyStreak?: number;
  lastActiveDate?: string;
  friendCode?: string;
  referralCount?: number;
  referralXpEarned?: number;
  contentMix?: ContentMix;
  topGenres?: TopGenresByMedium;
  isListPublic?: boolean;
  watchlistItems?: UserWatchlistSummaryItem[];
  currentlyWatching?: CurrentlyWatchingSummary[];
  deleted?: boolean;
  isDeleted?: boolean;
  visibility: 'friends';
  updatedAt?: unknown;
}

export interface PublicUserDoc {
  uid: string;
  displayName: string;
  name?: string;
  username?: string;
  friendCode?: string;
  avatar?: string;
  photoURL?: string;
  bannerUrl?: string;
  mood?: string;
  bio?: string;
  favoriteCharacter?: string;
  topFavorites?: FavoriteSlot[];
  top3x3?: FavoriteSlot[];
  featuredTop5Categories?: ('overall' | 'anime' | 'manga' | 'cinema' | 'arena')[];
  linkedProviders?: string[];
  role?: StaffRole;
  isOwner?: boolean;
  isListPublic?: boolean;
  deleted?: boolean;
  isDeleted?: boolean;
  episodesWatched?: number;
  chaptersRead?: number;
  moviesWatched?: number;
  completedCount?: number;
  animeXp?: number;
  mangaXp?: number;
  booksXp?: number;
  cinemaXp?: number;
  arenaXp?: number;
  episodesCount?: number;
  chaptersCount?: number;
  booksCount?: number;
  cinemaCount?: number;
  arenaWins?: number;
  xp?: number;
  lifetimeXP?: number;
  level?: number;
  rankTitle?: string;
  streak?: number;
  dailyStreak?: number;
  lastActiveDate?: string;
  redeemedReferralCode?: string;
  referredByUid?: string;
  referralCount?: number;
  referralXpEarned?: number;
  contentMix?: ContentMix;
  topGenres?: TopGenresByMedium;
  watchlistItems?: UserWatchlistSummaryItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferralRecord {
  id: string;
  inviteeUid: string;
  inviteeName: string;
  referrerUid: string;
  referralCodeUsed: string;
  referrerBonusXp: number;
  inviteeBonusXp: number;
  notifiedReferrer: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromName: string;
  fromUsername?: string;
  fromPhoto?: string;
  toUid: string;
  toName: string;
  toUsername?: string;
  toPhoto?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendshipRecord {
  id: string;
  uids: string[];
  createdAt?: unknown;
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

export type ActivityReactionEmoji = '🔥' | '❤️' | '😱';

export interface ActivityReaction {
  uid: string;
  activityId: string;
  userName: string;
  emoji: ActivityReactionEmoji;
  updatedAt?: unknown;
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

export interface ProfileReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetUid: string;
  targetDisplayName: string;
  targetMood?: string;
  reason: string;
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
  audioTracks?: AudioTrackOption[];
  qualityTag?: string;
}

export interface MangaExtension {
  id: string;
  name: string;
  urlTemplate: string;
  enabled: boolean;
  origins?: CountryCode[];
}

export interface GlobalAnnouncement {
  message: string;
  active: boolean;
  tone?: 'crimson' | 'amber' | 'violet';
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface CommunityLinks {
  instagram: string;
  discord: string;
  telegram: string;
}

export interface PublicAppSettings {
  sheetCsvUrl?: string;
  searchTemplates: SearchSiteTemplate[];
  cinemaSearchTemplates?: SearchSiteTemplate[];
  mangaExtensions?: MangaExtension[];
  announcement?: GlobalAnnouncement;
  communityLinks?: CommunityLinks;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface StaffSettings {
  sentinelUid?: string;
  sentinelUids?: string[];
  bannedUids: string[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface SystemRolesConfig {
  sentinels: string[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface SystemStreamResolverConfig {
  baseUrl: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  role?: 'admin' | 'sentinel';
  label?: string;
  grantedAt?: unknown;
}

export interface StaffLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'monarch' | 'admin' | 'sentinel';
  action: string;
  targetLabel?: string;
  details?: string;
  createdAt?: unknown;
}

export interface CustomList {
  id: string;
  uid: string;
  userName: string;
  name: string;
  emoji: string;
  accentColor: string;
  visibility: 'private' | 'friends';
  anilistIds: number[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedWatchlistEntryItem {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: MediaType;
  addedByUid: string;
  addedByName: string;
}

export interface SharedWatchlist {
  id: string;
  uid: string;
  userName: string;
  title: string;
  description?: string;
  entries: SharedWatchlistEntryItem[];
  visibility: 'friends';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityMessage {
  id: string;
  uid: string;
  userName: string;
  userPhoto?: string;
  userRole?: StaffRole;
  lifetimeLevel?: number;
  text: string;
  replyToId?: string;
  replyPreview?: string;
  attachedMedia?: {
    anilistId: number;
    title: string;
    coverImage?: string;
    mediaType?: MediaType;
    format?: MediaFormat | null;
    averageScore?: number | null;
  };
  visibility: 'friends';
  createdAt?: unknown;
}

export interface DirectLink {
  id: string;
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
  buttonLabel: string;
  platformType: 'telegram' | 'website';
  mediaType?: MediaType;
  languageCategory: LanguageCategory;
  audioTracks?: AudioTrackOption[];
  url: string;
  qualityTag: string;
  notes: string;
  exactSeasonOnly?: boolean;
  targetAnilistId?: number;
  status?: 'approved' | 'pending' | 'rejected';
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
  mediaType?: MediaType;
  languageCategory: LanguageCategory;
  audioTracks?: AudioTrackOption[];
  url: string;
  qualityTag?: string;
  notes?: string;
  exactSeasonOnly?: boolean;
  targetAnilistId?: number;
  status?: 'approved' | 'pending' | 'rejected';
}

export interface LinkSubmission {
  id: string;
  uid: string;
  userName: string;
  anilistId?: number;
  mediaType?: MediaType;
  animeTitle: string;
  coverImage?: string;
  audioTracks?: AudioTrackOption[];
  url: string;
  status: 'pending' | 'approved' | 'rejected';
  xpAwarded: boolean;
  approvedLinkId?: string;
  reviewedBy?: string;
  visibility: 'friends';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AIProviderId = 'auto' | 'gemini' | 'openrouter' | 'custom';

export type PreferredMusicApp = 'spotify' | 'ytmusic' | 'metrolist';

export type AndroidAppIconVariant =
  | 'ryuxy_01'
  | 'ryuxy_02'
  | 'ryuxy_03'
  | 'ryuxy_04'
  | 'ryuxy_05'
  | 'ryuxy_06'
  | 'ryuxy_07'
  | 'ryuxy_08'
  | 'ryuxy_09'
  | 'ryuxy_10'
  | 'ryuxy_11'
  | 'ryuxy_12';

export type DisplayScalePreset = 'compact' | 'cozy' | 'standard' | 'large';

export interface UserPreferences {
  theme: ThemeId;
  bgMode: BgMode;
  fontFamily?: FontPreset;
  displayScale?: DisplayScalePreset;
  customHex?: CustomThemeHex;
  defaultAudio: LanguageCategory;
  preferredMusicApp?: PreferredMusicApp;
  spoilerProtection: boolean;
  dataSaver: boolean;
  aiApiKey: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  githubRepo: string;
  customAvatarUrl?: string;
  airingAlertsEnabled?: boolean;
  appCoatEnabled?: boolean;
  navCoatEnabled?: boolean;
  navWaveQuality?: 'balanced' | 'ultra';
  androidAppIcon?: AndroidAppIconVariant;
  ryuCompanionEnabled?: boolean;
  ryuCompanionName?: string;
  ryuFlightMode?: 'roam' | 'perch';
  ryuAnticsEnabled?: boolean;
  ryuAuraTheme?: 'monarch' | 'cyan' | 'violet';
  ryuPreferredStage?: 1 | 2 | 3 | null;
  hapticsEnabled?: boolean;
  soundEffectsEnabled?: boolean;
  premiumAnimations?: boolean;
  socialActivityVisible?: boolean;
  socialWatchingStatusVisible?: boolean;
  socialRequestPrivacy?: 'handle_and_code' | 'code_only';
}

export interface HeroSpotlightOverride {
  anilistId: number;
  title: string;
  mediaType: MediaType;
  coverImage?: string;
  bannerImage?: string;
  customTagline?: string;
  active: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface MonthlyActivityEntry {
  episodes: number;
  chapters: number;
  movies: number;
  completedIds: number[];
}

export interface ArenaHighScore {
  id: string;
  uid: string;
  displayName: string;
  photoURL?: string;
  dateKey: string;
  category: 'all' | 'ANIME' | 'MANGA' | 'CINEMA';
  score: number;
  xpEarned: number;
  correctCount: number;
  totalQuestions: number;
  visibility: 'friends';
  updatedAt?: unknown;
}

export type WallpaperFormat = 'pfp' | 'phone' | 'desktop';
export type WallpaperAspectRatio = '1:1' | '9:16' | '16:9';
export type WallpaperMediaCategory = 'anime' | 'cinema' | 'manga' | 'aesthetic';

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

export type CommunityWallpaperRole = 'monarch' | 'sentinel' | 'member';
export type CommunityWallpaperStatus = 'approved' | 'pending' | 'rejected';

export interface CommunityWallpaperUpload {
  id: string;
  uid: string;
  uploaderName: string;
  uploaderRole: CommunityWallpaperRole;
  title: string;
  subtitle?: string;
  format: WallpaperFormat;
  mediaCategory?: WallpaperMediaCategory;
  imageUrl: string;
  status: CommunityWallpaperStatus;
  reviewedBy?: string;
  accentHex?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedMediaRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  recipientUid: string;
  recipientName: string;
  mediaId: string;
  docId?: string;
  title: string;
  subtitle?: string;
  format: WallpaperFormat;
  mediaCategory?: WallpaperMediaCategory;
  imageUrl: string;
  sourceLabel?: string;
  uploaderName?: string;
  uploaderRole?: CommunityWallpaperRole;
  note?: string;
  createdAt?: unknown;
}

export interface GitHubReleaseAsset {
  name: string;
  downloadUrl: string;
  sizeBytes: number;
  contentType: string;
  sha256?: string;
}

export interface GitHubReleaseInfo {
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string;
  body: string;
  hasUpdate: boolean;
  installedVersion: string;
  apkAsset: GitHubReleaseAsset | null;
  noPublishedRelease?: boolean;
}

export interface MangaChapter {
  id: string;
  chapterNumber: string;
  numericChapter: number | null;
  label: string;
  url: string;
  volume?: string | null;
  pagesCount?: number;
  scanlationGroup?: string;
  publishedAt?: string;
  source: 'mangadex' | 'comick' | 'weebcentral' | 'mangapill' | 'suwayomi' | 'extension' | 'offline';
  suwayomiMangaId?: number;
  suwayomiChapterId?: number;
}

export interface MangaPage {
  index: number;
  imageUrl: string;
  rawUrl?: string;
}

export interface SuwayomiExtensionRepo {
  id: string;
  name: string;
  url: string;
  isDefault?: boolean;
}

export interface SuwayomiExtension {
  pkgName: string;
  name: string;
  lang: string;
  versionName?: string;
  iconUrl?: string;
  apkName?: string;
  apkUrl?: string;
  repoUrl?: string;
  isInstalled?: boolean;
  hasUpdate?: boolean;
  isObsolete?: boolean;
  isNsfw?: boolean;
  sourceIds?: string[];
}

export interface OfflineChapterRecord {
  key: string; // `${anilistId}__${chapterId}`
  anilistId: number;
  mangaTitle: string;
  coverImage?: string;
  chapterId: string;
  chapterNumber: string;
  label: string;
  source: string;
  pages: {index: number; blob: Blob}[];
  sizeBytes: number;
  downloadedAt: number;
}

export interface AnimeEpisodeInfo {
  number: number;
  title: string;
  filler: boolean;
  recap: boolean;
  kind?: EpisodeKind;
  rawType?: string;
  aired?: string | null;
  score?: number | null;
  overview?: string | null;
  source?: 'animefillerlist' | 'jikan' | 'merged';
}

export interface StoryArc {
  name: string;
  start: number;
  end: number;
  type: EpisodeKind;
}

export type MangaReadingMode = 'longstrip' | 'vertical_paged' | 'rtl' | 'ltr';
export type MangaFitMode = 'fit_width' | 'fit_height' | 'original';
export type MangaReaderBg = '#000000' | '#050507' | '#121216' | '#F4ECD8' | '#FFFFFF';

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
  mediaType?: MediaType;
  activeIndex?: number;
  items?: Omit<WidgetAnimeData, 'items' | 'activeIndex'>[];
  updatedAt: number;
}

export interface RadarWidgetItem {
  anilistId: number;
  title: string;
  alert: string;
  coverImage: string;
}

export interface RadarWidgetData {
  items: RadarWidgetItem[];
  updatedAt: number;
}

export interface RankWidgetData {
  displayName: string;
  roleLabel: string;
  levelTitle: string;
  levelColor: string;
  lifetimeLevel: number;
  xpProgressPct: number;
  dailyStreak: number;
  xpSummary: string;
  updatedAt: number;
}

export type PreferredVideoPlayer = 'mx_player' | 'vlc' | 'system' | 'browser';

export interface BookCatalogItem {
  id: number;
  bookKey: string;
  source: 'openlibrary' | 'gutendex' | 'local';
  title: string;
  authors: string[];
  coverUrl: string | null;
  publishYear: number | null;
  pageCount: number | null;
  subjects: string[];
  description: string | null;
  epubUrl: string | null;
  pdfUrl?: string | null;
  textUrl?: string | null;
  format: 'EPUB' | 'PDF' | 'BOOK';
  openLibraryKey?: string;
  gutenbergId?: number;
  googleBookId?: string;
  iaId?: string;
  isbn?: string;
  previewUrl?: string;
}

export interface OfflineBookRecord {
  id: number;
  bookKey: string;
  title: string;
  authors: string[];
  coverUrl?: string;
  format: 'EPUB' | 'PDF';
  fileName: string;
  blob: Blob;
  sizeBytes: number;
  lastCfi?: string;
  lastPage?: number;
  totalPages?: number;
  updatedAt: number;
}

export interface ViralMilestoneItem {
  id: string;
  anilistId?: number;
  animeTitle: string;
  coverImage?: string;
  bannerImage?: string;
  episodeBanner?: string;
  rating: number;
  ratingSource?: 'IMDb' | 'MAL';
  seasonEpisodeLabel: string;
  hypeTag?: string;
  categoryLabel?: string;
  platformBadge?: string;
  postMode?: 'insta_link' | 'upload_image' | 'manual_card';
  storyUrl?: string;
  instagramUrl?: string;
  isStaffPinned?: boolean;
  createdAt?: number;
}

export interface ViralMilestonesConfig {
  items: ViralMilestoneItem[];
  updatedBy: string;
  updatedAt?: unknown;
}

