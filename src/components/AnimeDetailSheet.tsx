import React, {Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import {HoldToDeleteButton} from './TactileControls';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Building2,
  Calendar,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flag,
  Flame,
  Globe,
  Headphones,
  Image as ImageIcon,
  Layers,
  ListOrdered,
  Loader2,
  Lock,
  MessageSquarePlus,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Shield,
  Star,
  Subtitles,
  Tag,
  Trash2,
  Tv,
  Upload,
  User,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {MediaPosterImage} from './MediaPosterImage';
import {DirectLinkModal} from './DirectLinkModal';
import {MiniSkeletonLoader} from './MiniSkeletonLoader';
import {LiquidGlassSkeleton} from './LiquidGlassLoader';
import {RyuxyLoader} from './RyuxyLoader';
import {
  computeProgressBarPercent,
  isProgressIncrementDisabled,
  resolveEffectiveTotalUnits,
  resolveProgressOnManualStatusChange,
  resolveWatchStatusOnProgressChange,
} from '../utils/watchProgress';
import {ShareCardPreviewModal} from './ShareCardPreviewModal';
import {SubmitLinkModal} from './SubmitLinkModal';
import {LiquidHeartButton, TabPillGlide} from './MicroInteractions';
import {
  filterVisibleCustomTags,
  isWatchlistFavorite,
  toggleFavoriteTag,
} from '../utils/favorites';
import {EpisodeGuideModal, EpisodeGuideSeasonOption} from './EpisodeGuideModal';
import {inferAnimeSeasonNumber} from '../services/episodeGuideMeta';
import {CommunityCommentsSection} from './CommunityCommentsSection';
import {
  fetchMediaCommunityData,
  getMediaKey,
  MediaComment,
  MediaRatingsDoc,
  submitEpisodeVote,
  submitTitleVote,
  UserMediaVoteDoc,
} from '../services/communityRatings';
const MangaReaderOverlay = React.lazy(() =>
  import('./MangaReaderOverlay').then((m) => ({default: m.MangaReaderOverlay}))
);
const BookReaderModal = React.lazy(() =>
  import('./BookReaderModal').then((m) => ({default: m.BookReaderModal}))
);
import {
  computeAvailableEpisodeCap,
  findWatchlistEntryForMedia,
  useVault,
} from '../context/VaultContext';
import {
  AniListStaffProfile,
  FranchiseEntry,
  fetchFullFranchiseTree,
  fetchMediaDetail,
  fetchStaffWorks,
  formatAniListDate,
  formatCountdown,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  resolveAniListMalId,
  resolveKnownEpisodeCount,
  searchAnimeByStudio,
  stripHtml,
} from '../services/anilist';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {
  checkStreamLinksAvailability,
  computeLifetimeLevel,
  fetchAnimeEpisodesAndArcs,
  fetchCatchMeUp,
  fetchFillerRanges,
  getLevelTitle,
  isUnreleasedMedia,
} from '../services/appMeta';
import {
  DubLookupResult,
  fetchAnimeDubInfo,
  getReleasedSubEpisodeCount,
  inferLocalDubMetadata,
  isEnglishOriginalCinemaMedia,
  resolveDisplayAudioCounts,
} from '../services/dubMetadata';
import {
  fetchAnimeEpisodes,
  fetchKitsuEpisodeTitleMap,
  fetchUnifiedAnimeThemes,
  getCachedAnimeEpisodesSync,
  resolveMalIdByTitle,
} from '../services/jikan';
import {
  MangaChapterSource,
  MangaFetchSourceMode,
  fetchLiveReleasedChapterCount,
  fetchMangaChapters,
  fetchMangaPages,
  openExternalReaderUrl,
  probeMangaSourcesAvailability,
} from '../services/mangaReader';
import {
  ensureTrackPlayableStream,
  getMusicAppLabel,
  openPreferredMusicApp,
  resolvePlayableAudioSrc,
} from '../services/musicPlayer';
import {
  WatchOrderEntry,
  WatchOrderFilterMode,
  buildWatchOrderEntries,
  resolveActiveWatchOrderEntryKey,
} from '../services/watchOrder';
import {getOfflineChaptersForManga, saveOfflineChapter} from '../services/offlineManga';
import {getOfflineBookById, saveOfflineBookFile} from '../services/offlineBooks';
import {
  bookToAnimeMedia,
  getCachedBookMetaById,
  offlineBookToCatalogItem,
} from '../services/booksCatalog';
import {
  getConciseMediaStatusLabel,
  isBookMedia,
  isGenuineLandscapeBanner,
  isStrictlyUnreleasedMedia,
  stripCinemaTrailingYear,
} from '../services/mediaUtils';
import {
  cancelTitleAiringNotification,
  isTitleAiringAlertSubscribed,
  requestAiringNotificationPermission,
  scheduleSingleAiringNotification,
  setTitleAiringAlertSubscribed,
} from '../services/notifications';
import {
  SuwayomiSourceInfo,
  fetchSuwayomiChaptersForSource,
  fetchSuwayomiSources,
} from '../services/suwayomi';
import {
  PersonCreditProfile,
  fetchCinemaCollection,
  fetchCinemaCreditDetails,
  fetchCinemaDetail,
  fetchCinemaRecommendations,
  isCinemaMedia,
} from '../services/tmdb';
import {
  computeSyncedEpisodeTotal,
  getOrderedCinemaAudioTabs,
} from '../services/part3Logic';
import {
  buildArcEpisodeSlice,
  computeArcRequiredJikanPages,
  shouldShowEpisodeRangeTabs,
  shouldShowFlatChecklistBelowArcs,
} from '../services/part4Logic';
import {
  CINEMA_SEARCH_TEMPLATES,
  LANGUAGE_CATEGORY_LABEL,
  buildSearchUrl,
  deriveLinkAudioTracks,
  deriveTemplateAudioTracks,
  isExtensionCompatibleWithMedia,
  matchLinksForAnime,
} from '../services/sheets';
import {
  getEpisodeKindLabel,
  normalizeEpisodeKind,
} from '../services/fillerList';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  AnimeEpisodeInfo,
  AnimeMedia,
  AnimeThemeTrack,
  AnimeThemesResult,
  AudioTrackOption,
  BookCatalogItem,
  CatchMeUpResult,
  DirectLink,
  DirectLinkInput,
  EpisodeJournalEntry,
  EpisodeKind,
  FillerRange,
  ImdbRating,
  JikanEpisode,
  MangaChapter,
  OfflineBookRecord,
  SearchSiteTemplate,
  StoryArc,
  WatchStatus,
} from '../types/anime';

interface AnimeDetailSheetProps {
  animeId: number | null;
  initialMedia?: AnimeMedia | null;
  initialScrollTarget?: 'launcher' | null;
  originPoint?: {x: number; y: number} | null;
  onClose: () => void;
  onNavigateAnime: (id: number) => void;
  onRegisterReaderClose?: (fn: (() => void) | null) => void;
}

interface SeasonPillItem {
  id: number;
  prefix: string;
  typeLabel: string;
  coverImage: string;
  label: string;
  year: number | null;
  month?: number;
  day?: number;
  episodes: number | null;
  isCurrent: boolean;
  format?: string;
  relationType?: string;
  prequelIds?: number[];
  sequelIds?: number[];
  sortDateScore?: number;
}

function isGenericEpTitle(rawTitle: string | null | undefined, epNum: number): boolean {
  const clean = (rawTitle || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

function parseStreamingEpNumberAndTitle(raw: string): {num: number; title: string} | null {
  const clean = raw.trim();
  if (!clean) return null;
  const m = clean.match(/^(?:episode|ep\.?)\s*(\d+)\s*[:\-–—]?\s*(.*)$/i);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const title = (m[2] || '').trim();
  if (!title || isGenericEpTitle(title, num)) return null;
  return {num, title};
}

function isValidYoutubeId(id: string | null | undefined): id is string {
  return Boolean(id && /^[a-zA-Z0-9_-]{4,32}$/.test(id.trim()));
}

const RELATION_PRIORITY: Record<string, number> = {
  PARENT: 1,
  PREQUEL: 2,
  SEQUEL: 3,
  SIDE_STORY: 4,
  ADAPTATION: 5,
  ALTERNATIVE: 6,
  SPIN_OFF: 7,
};

const RELATION_LABEL: Record<string, string> = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  SIDE_STORY: 'Side Story',
  PARENT: 'Parent Story',
  ADAPTATION: 'Adaptation',
  ALTERNATIVE: 'Alternative',
  SPIN_OFF: 'Spin-off',
  SUMMARY: 'Summary',
};

const ANIME_STATUS_OPTIONS: {value: WatchStatus; label: string}[] = [
  {value: 'watching', label: 'Watching'},
  {value: 'watch_later', label: 'Watch Later'},
  {value: 'completed', label: 'Completed'},
  {value: 'dropped', label: 'Dropped'},
];

const MANGA_STATUS_OPTIONS: {value: WatchStatus; label: string}[] = [
  {value: 'watching', label: 'Reading'},
  {value: 'watch_later', label: 'Read Later'},
  {value: 'completed', label: 'Completed'},
  {value: 'dropped', label: 'Dropped'},
];

const QUICK_PERSONAL_TAGS = ['Peak Fiction', 'Rewatch', 'Hindi Dub Gems', 'Waiting for S2'];

const SOURCE_LABEL_MAP: Record<MangaChapterSource, string> = {
  mangadex: 'MangaDex',
  comick: 'ComicK',
  weebcentral: 'WeebCentral',
  mangapill: 'MangaPill',
  suwayomi: 'Suwayomi Extension',
  offline: 'Offline Storage',
  extension: 'Extension',
};

function buildFallbackEpisodes(
  totalCount: number,
  page: number,
  fillerRanges: FillerRange[]
): JikanEpisode[] {
  const safeTotal = Math.max(1, Math.min(5000, totalCount));
  const start = (page - 1) * 100 + 1;
  const end = Math.min(safeTotal, page * 100);
  if (start > end) return [];
  const rows: JikanEpisode[] = [];
  for (let epNum = start; epNum <= end; epNum += 1) {
    const isFiller = fillerRanges.some(
      (r) => r.type === 'filler' && epNum >= r.start && epNum <= r.end
    );
    rows.push({
      mal_id: epNum,
      title: `Episode ${epNum}`,
      title_romanji: null,
      aired: null,
      filler: isFiller,
      recap: false,
      score: null,
    });
  }
  return rows;
}

interface ChecklistEpisodeRowProps {
  epNumber: number;
  title: string;
  kind: EpisodeKind;
  recap?: boolean;
  aired?: string | null;
  checked: boolean;
  lockedUnaired: boolean;
  compact?: boolean;
  onToggle: (epNum: number) => void;
}

const ChecklistEpisodeRow: React.FC<ChecklistEpisodeRowProps> = React.memo(
  ({epNumber, title, kind, recap, aired, checked, lockedUnaired, compact = false, onToggle}) => {
    const kindClasses =
      kind === 'filler'
        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
        : kind === 'anime_canon'
        ? 'bg-violet-500/15 border-violet-400/35 text-violet-300'
        : kind === 'mixed'
        ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300'
        : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300';

    if (compact) {
      return (
        <button
          type="button"
          disabled={lockedUnaired}
          onClick={() => onToggle(epNumber)}
          className="w-full min-h-[46px] px-3.5 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-white/[0.03] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                checked
                  ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                  : 'border-white/25'
              }`}
            >
              {checked && <Check className="w-3 h-3" />}
            </div>
            <span className="font-mono text-xs text-slate-400 shrink-0 tabular-nums">
              Ep {String(epNumber).padStart(2, '0')}
            </span>
            <span
              className={`text-xs sm:text-sm truncate ${
                checked ? 'text-slate-400 line-through' : 'text-white'
              }`}
            >
              {title}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${kindClasses}`}
          >
            {getEpisodeKindLabel(kind, recap)}
          </span>
        </button>
      );
    }

    const airDateText = aired
      ? new Date(aired).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : null;

    return (
      <button
        type="button"
        disabled={lockedUnaired}
        onClick={() => onToggle(epNumber)}
        className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-white/[0.03] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
              checked
                ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                : 'border-white/25 bg-transparent text-transparent'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                Ep {String(epNumber).padStart(2, '0')}
              </span>
              <span
                className={`font-medium truncate ${
                  checked ? 'text-slate-400 line-through' : 'text-white'
                }`}
              >
                {title}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
              {airDateText && <span>{airDateText}</span>}
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${kindClasses}`}
              >
                {getEpisodeKindLabel(kind, recap)}
              </span>
            </div>
          </div>
        </div>
      </button>
    );
  }
);

function formatAudioSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatCinemaRuntime(minutes?: number | null): string | null {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs <= 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function formatCinemaDate(dateStr?: string | null): string | null {
  if (!dateStr || !dateStr.trim()) return null;
  const parsed = new Date(`${dateStr.trim()}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatCompactUsd(amount?: number | null): string | null {
  if (!amount || !Number.isFinite(amount) || amount <= 0) return null;
  if (amount >= 1_000_000_000) {
    const val = (amount / 1_000_000_000).toFixed(2).replace(/\.00$/, '');
    return `$${val}B`;
  }
  if (amount >= 1_000_000) {
    const val = (amount / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `$${val}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${Math.round(amount)}`;
}

export const AnimeDetailSheet: React.FC<AnimeDetailSheetProps> = ({
  animeId,
  initialMedia,
  initialScrollTarget = null,
  originPoint = null,
  onClose,
  onNavigateAnime,
  onRegisterReaderClose,
}) => {
  const [isClosingBloom, setIsClosingBloom] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const handleAnimatedClose = useCallback(() => {
    const reduced =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-reduced-motion') === 'true';
    if (reduced) {
      onClose();
      return;
    }
    if (isClosingBloom) return;
    setIsClosingBloom(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 185);
  }, [isClosingBloom, onClose]);
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);
  const {
    user,
    isAdmin,
    isOwner,
    userRole,
    activeAvatarUrl,
    requestSignIn,
    xpStats,
    currentUserProfile,
    watchlist,
    customLists,
    searchTemplates,
    cinemaSearchTemplates,
    directLinks: allDirectLinks,
    mangaExtensions,
    installedExtPkgs,
    preferences,
    showToast,
    hiddenStreamSites,
    toggleHiddenStreamSite,
    upsertWatchlist,
    incrementEpisode,
    trackMangaChapterCompletion,
    toggleEpisodeNumber,
    toggleItemInCustomList,
    recordLastUsedSite,
    updateWatchlistTags,
    removeFromWatchlist,
    saveEpisodeJournal,
    refreshWatchlistMetadata,
    submitAnimeRequest,
    reportBrokenLink,
    addDirectLink,
    updateDirectLink,
    deleteDirectLink,
    acquireScope,
    awardTitleRatingXp,
    awardEpisodeRatingXp,
    setEpisodeRating,
  } = useVault();

  const mountedRef = useRef(true);
  const activeAnimeIdRef = useRef<number | null>(animeId);
  activeAnimeIdRef.current = animeId;
  const activeMalIdRef = useRef<number | null>(null);
  const catchUpReqIdRef = useRef(0);
  const saveReviewReqIdRef = useRef(0);
  const saveJournalReqIdRef = useRef(0);
  const copiedTimerRef = useRef<number | null>(null);
  const savedBannerTimerRef = useRef<number | null>(null);
  const requestCloseTimerRef = useRef<number | null>(null);
  const shareCopiedTimerRef = useRef<number | null>(null);
  const deleteConfirmTimerRef = useRef<number | null>(null);

  useEffect(() => (animeId !== null ? acquireScope('lists') : undefined), [animeId, acquireScope]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      if (savedBannerTimerRef.current !== null) window.clearTimeout(savedBannerTimerRef.current);
      if (requestCloseTimerRef.current !== null) window.clearTimeout(requestCloseTimerRef.current);
      if (shareCopiedTimerRef.current !== null) window.clearTimeout(shareCopiedTimerRef.current);
      if (deleteConfirmTimerRef.current !== null) window.clearTimeout(deleteConfirmTimerRef.current);
    };
  }, []);

  const scrollRafRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, []);
  const [detail, setDetail] = useState<AnimeMedia | null>(initialMedia ?? null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandSynopsis, setExpandSynopsis] = useState(false);
  const [revealSpoiler, setRevealSpoiler] = useState(false);
  const [episodeGuideOpen, setEpisodeGuideOpen] = useState(false);
  const [episodeGuideSeasonOverride, setEpisodeGuideSeasonOverride] = useState<number | null>(null);
  const [collectionQuickAdd, setCollectionQuickAdd] = useState<{
    media: AnimeMedia;
    top: number;
    left: number;
  } | null>(null);
  const [communityAggregate, setCommunityAggregate] = useState<MediaRatingsDoc>({
    titleSum: 0,
    titleCount: 0,
    titleAvg: 0,
    episodes: {},
  });
  const [communityUserVote, setCommunityUserVote] = useState<UserMediaVoteDoc>({
    titleRating: null,
    episodeRatings: {},
  });
  const [communityComments, setCommunityComments] = useState<MediaComment[]>([]);
  const [showTrailer, setShowTrailer] = useState(false);
  const [activeTrailerVideo, setActiveTrailerVideo] = useState<{key: string; name: string} | null>(
    null
  );
  const [airingBellOn, setAiringBellOn] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);
  const [completionCardPreview, setCompletionCardPreview] = useState<{
    blob: Blob;
    fileName: string;
    title: string;
    shareText: string;
  } | null>(null);

  const [episodes, setEpisodes] = useState<JikanEpisode[]>([]);
  const [jikanEpCacheByNum, setJikanEpCacheByNum] = useState<Record<number, JikanEpisode>>({});
  const loadedJikanPagesRef = useRef<Set<number>>(new Set());
  const [richEpisodes, setRichEpisodes] = useState<AnimeEpisodeInfo[]>([]);
  const [storyArcs, setStoryArcs] = useState<StoryArc[]>([]);
  const [epViewMode, setEpViewMode] = useState<'arcs' | 'quick'>('arcs');
  const [watchMirrorTab, setWatchMirrorTab] = useState<AudioTrackOption>('sub');
  const [expandedArcNames, setExpandedArcNames] = useState<Record<string, boolean>>({});
  const [epPage, setEpPage] = useState(1);
  const [epTotalPages, setEpTotalPages] = useState(1);
  const [loadingEps, setLoadingEps] = useState(false);
  const [epUsingFallback, setEpUsingFallback] = useState(false);
  const [fillerRanges, setFillerRanges] = useState<FillerRange[]>([]);
  const [cinemaCollectionParts, setCinemaCollectionParts] = useState<AnimeMedia[]>([]);
  const [cinemaRelated, setCinemaRelated] = useState<AnimeMedia[]>([]);
  const [watchedUpToDraft, setWatchedUpToDraft] = useState<number>(0);
  const [editingInlineProgress, setEditingInlineProgress] = useState(false);

  const [catchUpLoading, setCatchUpLoading] = useState(false);
  const [catchUpResult, setCatchUpResult] = useState<CatchMeUpResult | null>(null);
  const [catchUpError, setCatchUpError] = useState('');

  const [themes, setThemes] = useState<AnimeThemesResult>({openings: [], endings: []});
  const [loadingThemes, setLoadingThemes] = useState(false);
  const [themesError, setThemesError] = useState(false);
  const [themesRetryKey, setThemesRetryKey] = useState(0);
  const [themeTab, setThemeTab] = useState<'OP' | 'ED'>('OP');
  const [showAllThemes, setShowAllThemes] = useState(false);
  const [activeThemeTrack, setActiveThemeTrack] = useState<AnimeThemeTrack | null>(null);
  const [resolvingThemeTrackId, setResolvingThemeTrackId] = useState<string | null>(null);
  const [isThemePlaying, setIsThemePlaying] = useState(false);
  const [themeProgress, setThemeProgress] = useState(0);
  const [themeDuration, setThemeDuration] = useState(0);
  const [themeAudioError, setThemeAudioError] = useState('');
  const themeAudioRef = useRef<HTMLAudioElement | null>(null);
  const themePlayReqIdRef = useRef(0);
  const preferredMusicApp = preferences.preferredMusicApp ?? 'spotify';
  const preferredMusicAppLabel = getMusicAppLabel(preferredMusicApp);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [reportedLinks, setReportedLinks] = useState<Record<string, boolean>>({});
  const [linkAvailability, setLinkAvailability] = useState<
    Record<string, {available: boolean; status?: number}>
  >({});
  const [dubLookup, setDubLookup] = useState<DubLookupResult | null>(null);
  const [siteAvailability, setSiteAvailability] = useState<
    Record<string, {available: boolean; status?: number}>
  >({});
  const [checkingGlobalSites, setCheckingGlobalSites] = useState(false);
  const [showHiddenSitesMenu, setShowHiddenSitesMenu] = useState(false);

  const [ratingInput, setRatingInput] = useState<number | null>(null);
  const [mustWatchInput, setMustWatchInput] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [customListPickerOpen, setCustomListPickerOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);
  const statusMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [statusPopoverPos, setStatusPopoverPos] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    originClass: string;
  } | null>(null);
  const [showReviewPanel, setShowReviewPanel] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestNote, setRequestNote] = useState('Need 1080p Dual / Hindi Dub Telegram link');
  const [requestSent, setRequestSent] = useState(false);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [submitLinkModalOpen, setSubmitLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<DirectLink | null>(null);
  const [confirmDeleteLinkId, setConfirmDeleteLinkId] = useState<string | null>(null);

  // Built-in Manga Reader state
  const [selectedSourceId, setSelectedSourceId] = useState<string>('auto_multi');
  const [resolvedMangaSource, setResolvedMangaSource] = useState<MangaChapterSource>('mangadex');
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [liveMangaChapterCount, setLiveMangaChapterCount] = useState<number | null>(null);
  const [chapterChunkPage, setChapterChunkPage] = useState(0);
  const [chapterSortAsc, setChapterSortAsc] = useState(true);
  const [chapterVolumeFilter, setChapterVolumeFilter] = useState<string>('all');
  const [chaptersFallbackUrl, setChaptersFallbackUrl] = useState('');
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chapterTimedOut, setChapterTimedOut] = useState(false);
  const [sourceAvailability, setSourceAvailability] = useState<Record<string, boolean> | null>(null);
  const [suwayomiSources, setSuwayomiSources] = useState<SuwayomiSourceInfo[]>([]);
  const [activeReaderIdx, setActiveReaderIdx] = useState<number | null>(null);
  const [offlineChapterIds, setOfflineChapterIds] = useState<Set<string>>(() => new Set());
  const [downloadingChapterIds, setDownloadingChapterIds] = useState<Record<string, boolean>>({});
  const [batchDownloadProgress, setBatchDownloadProgress] = useState<{
    done: number;
    total: number;
    rangeLabel: string;
  } | null>(null);

  const [franchiseEntries, setFranchiseEntries] = useState<FranchiseEntry[]>([]);
  const franchiseReqIdRef = useRef(0);
  const [watchOrderOpen, setWatchOrderOpen] = useState(false);
  const [watchOrderMode, setWatchOrderMode] = useState<'chronological' | 'release'>('chronological');
  const [watchOrderFilter, setWatchOrderFilter] = useState<WatchOrderFilterMode>('all');
  const [resolvedMalId, setResolvedMalId] = useState<number | null>(initialMedia?.idMal ?? null);
  const [kitsuEpTitles, setKitsuEpTitles] = useState<Record<number, string>>({});
  const [offlineBookRecord, setOfflineBookRecord] = useState<OfflineBookRecord | null>(null);
  const [bookReaderOpen, setBookReaderOpen] = useState(false);
  const [attachingBook, setAttachingBook] = useState(false);
  const [refreshingMeta, setRefreshingMeta] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [journalEpDraft, setJournalEpDraft] = useState(1);
  const [journalTextDraft, setJournalTextDraft] = useState('');
  const [savingJournal, setSavingJournal] = useState(false);
  const [spotlightCredit, setSpotlightCredit] = useState<{
    kind: 'studio' | 'staff' | 'cinema_person' | 'cinema_company';
    name: string;
    id?: number;
    roleLabel?: string;
  } | null>(null);
  const [spotlightWorks, setSpotlightWorks] = useState<AnimeMedia[]>([]);
  const [spotlightProfile, setSpotlightProfile] = useState<PersonCreditProfile | AniListStaffProfile | null>(null);
  const [spotlightBioExpanded, setSpotlightBioExpanded] = useState(false);
  const [spotlightLoading, setSpotlightLoading] = useState(false);
  const [bannerRatioLandscape, setBannerRatioLandscape] = useState<boolean | null>(null);
  const [headerTitleVisible, setHeaderTitleVisible] = useState(false);
  const heroTitleRef = useRef<HTMLHeadingElement | null>(null);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);
  const launcherSectionRef = useRef<HTMLElement | null>(null);
  const lastAutoScrollKeyRef = useRef<string>('');

  useEffect(() => {
    if (!animeId || initialScrollTarget !== 'launcher' || !detail) {
      if (!animeId) lastAutoScrollKeyRef.current = '';
      return;
    }
    const scrollKey = `${animeId}:${initialScrollTarget}`;
    if (lastAutoScrollKeyRef.current === scrollKey) return;
    lastAutoScrollKeyRef.current = scrollKey;
    const timer = window.setTimeout(() => {
      launcherSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 180);
    return () => window.clearTimeout(timer);
  }, [animeId, initialScrollTarget, detail]);

  useEffect(() => {
    if (!animeId) return;
    const snap = initialMedia && initialMedia.id === animeId ? initialMedia : null;
    setDetail(snap);
    setBannerRatioLandscape(null);
    setHeaderTitleVisible(false);
    detailScrollRef.current?.scrollTo({top: 0});
    setResolvedMalId(snap?.idMal ?? null);
    setKitsuEpTitles({});
    setFranchiseEntries([]);
    setWatchOrderOpen(false);
    setWatchOrderMode('chronological');
    setWatchOrderFilter('all');
    setAiringBellOn(isTitleAiringAlertSubscribed(animeId));
    setSharingCard(false);
    setEpisodes([]);
    setJikanEpCacheByNum({});
    loadedJikanPagesRef.current.clear();
    setRichEpisodes([]);
    setStoryArcs([]);
    setExpandedArcNames({});
    setEpPage(1);
    setEpTotalPages(1);
    setEpUsingFallback(false);
    setFillerRanges([]);
    setCinemaCollectionParts([]);
    setCinemaRelated([]);
    catchUpReqIdRef.current += 1;
    saveReviewReqIdRef.current += 1;
    saveJournalReqIdRef.current += 1;
    setCatchUpLoading(false);
    setCatchUpResult(null);
    setCatchUpError('');
    setThemes({openings: [], endings: []});
    setLoadingThemes(false);
    setThemeTab('OP');
    setShowAllThemes(false);
    setShowTrailer(false);
    setActiveTrailerVideo(null);
    setExpandSynopsis(false);
    setRevealSpoiler(false);
    setStatusMenuOpen(false);
    setRequestOpen(false);
    setRequestSent(false);
    setSavingReview(false);
    setSavedBanner('');
    setNewTagInput('');
    setCustomListPickerOpen(false);
    setShowReviewPanel(false);
    setEditingInlineProgress(false);
    setSavingJournal(false);
    setLinkAvailability({});
    setDubLookup(null);
    setSiteAvailability({});
    setCheckingGlobalSites(false);
    setShowHiddenSitesMenu(false);
    setDownloadingChapterIds({});
    setLoadingEps(false);
    setRefreshingMeta(false);
    setConfirmDeleteLinkId(null);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    if (savedBannerTimerRef.current !== null) {
      window.clearTimeout(savedBannerTimerRef.current);
      savedBannerTimerRef.current = null;
    }
    if (requestCloseTimerRef.current !== null) {
      window.clearTimeout(requestCloseTimerRef.current);
      requestCloseTimerRef.current = null;
    }
    if (shareCopiedTimerRef.current !== null) {
      window.clearTimeout(shareCopiedTimerRef.current);
      shareCopiedTimerRef.current = null;
    }
    if (deleteConfirmTimerRef.current !== null) {
      window.clearTimeout(deleteConfirmTimerRef.current);
      deleteConfirmTimerRef.current = null;
    }
    const snapIsCinema = snap ? isCinemaMedia(snap) : isCinemaMedia({id: animeId});
    const initialTrack: AudioTrackOption = snapIsCinema
      ? 'eng_dub'
      : preferences.defaultAudio === 'eng_dub' || preferences.defaultAudio === 'hindi_dub'
      ? preferences.defaultAudio
      : 'sub';
    setWatchMirrorTab(initialTrack);
    setSpotlightCredit(null);
    setSpotlightWorks([]);
    setJournalOpen(false);
    setJournalTextDraft('');
    setChapters([]);
    setLiveMangaChapterCount(null);
    setChapterChunkPage(0);
    setChapterVolumeFilter('all');
    setChaptersFallbackUrl('');
    setChapterTimedOut(false);
    setSourceAvailability(null);
    setActiveReaderIdx(null);
    setBatchDownloadProgress(null);
    setOfflineBookRecord(null);
    setBookReaderOpen(false);
    setAttachingBook(false);

    let active = true;
    const cachedBook = getCachedBookMetaById(animeId);
    const isBookTarget =
      isBookMedia({id: animeId, type: snap?.type, format: snap?.format}) || Boolean(cachedBook);

    if (isBookTarget) {
      if (snap) {
        setDetail(snap);
        setLoadingDetail(false);
      } else if (cachedBook) {
        setDetail(bookToAnimeMedia(cachedBook));
        setLoadingDetail(false);
      } else {
        setLoadingDetail(true);
        void getOfflineBookById(animeId)
          .then((rec) => {
            if (!active) return;
            if (rec) {
              setOfflineBookRecord(rec);
              setDetail(bookToAnimeMedia(offlineBookToCatalogItem(rec)));
            }
          })
          .finally(() => {
            if (active) setLoadingDetail(false);
          });
      }
      return () => {
        active = false;
      };
    }

    setLoadingDetail(true);
    const snapTitleHint = snap
      ? (snap.title?.english || snap.title?.romaji || snap.title?.native || '').trim()
      : '';
    const detailLoader =
      isCinemaMedia({id: animeId, type: snap?.type})
        ? fetchCinemaDetail(animeId, snapTitleHint || undefined)
        : fetchMediaDetail(animeId, snap?.type);

    detailLoader
      .then((res) => {
        if (!active) return;
        if (!snap) {
          setDetail(res);
          return;
        }
        const hasTitle = Boolean(res.title?.english || res.title?.romaji || res.title?.native);
        const hasCover = Boolean(res.coverImage?.extraLarge || res.coverImage?.large);
        const mergedCast = res.cinemaCredits?.cast?.length
          ? res.cinemaCredits.cast
          : snap.cinemaCredits?.cast ?? [];
        const mergedDirector =
          res.cinemaCredits?.directorOrCreator || snap.cinemaCredits?.directorOrCreator || null;
        setDetail({
          ...snap,
          ...res,
          title: hasTitle ? res.title : snap.title,
          coverImage: hasCover ? res.coverImage : snap.coverImage,
          description: res.description?.trim() ? res.description : snap.description,
          genres: res.genres?.length ? res.genres : snap.genres,
          imdbId: res.imdbId || snap.imdbId,
          imdbRating: res.imdbRating ?? snap.imdbRating,
          tmdbRating: res.tmdbRating ?? snap.tmdbRating,
          ratingSource: res.ratingSource ?? snap.ratingSource,
          seasonsCount: res.seasonsCount ?? snap.seasonsCount,
          runtimeMinutes: res.runtimeMinutes ?? snap.runtimeMinutes,
          releaseDateFull: res.releaseDateFull || snap.releaseDateFull || null,
          cinemaCredits:
            mergedDirector || mergedCast.length > 0
              ? {directorOrCreator: mergedDirector, cast: mergedCast}
              : res.cinemaCredits ?? snap.cinemaCredits,
          cinemaSeasons: res.cinemaSeasons?.length ? res.cinemaSeasons : snap.cinemaSeasons,
        });
      })
      .catch(() => {
        // Keep initialMedia if offline
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [animeId, initialMedia]);

  const themeAudioObjectRevokeRef = useRef<(() => void) | null>(null);
  const stopThemeAudio = useCallback(() => {
    themePlayReqIdRef.current += 1;
    if (themeAudioObjectRevokeRef.current) {
      try {
        themeAudioObjectRevokeRef.current();
      } catch {
        // ignore
      }
      themeAudioObjectRevokeRef.current = null;
    }
    const audio = themeAudioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setActiveThemeTrack(null);
    setResolvingThemeTrackId(null);
    setIsThemePlaying(false);
    setThemeProgress(0);
    setThemeDuration(0);
    setThemeAudioError('');
  }, []);

  useEffect(() => {
    stopThemeAudio();
  }, [animeId, stopThemeAudio]);

  useEffect(() => () => stopThemeAudio(), [stopThemeAudio]);

  const handleTogglePlayTrack = useCallback(
    async (track: AnimeThemeTrack, spotifyQuery: string) => {
      const audio = themeAudioRef.current;
      if (!audio) return;

      if (activeThemeTrack?.id === track.id && activeThemeTrack.audioUrl) {
        if (isThemePlaying) {
          audio.pause();
          setIsThemePlaying(false);
        } else {
          setThemeAudioError('');
          try {
            await audio.play();
            setIsThemePlaying(true);
          } catch {
            setIsThemePlaying(false);
            setThemeAudioError(
              `In-app audio unavailable — tap ${preferredMusicAppLabel} below to listen.`
            );
          }
        }
        return;
      }

      const reqId = ++themePlayReqIdRef.current;
      setThemeAudioError('');
      setActiveThemeTrack(track);
      setThemeProgress(0);
      setThemeDuration(0);

      let streamUrl = track.audioUrl || '';
      if (!streamUrl) {
        setResolvingThemeTrackId(track.id);
        try {
          const resolved = await ensureTrackPlayableStream({
            id: `theme-${track.id}`,
            title: track.title,
            artist: track.artist,
            streamUrl: '',
            spotifyUrl: spotifyQuery,
            spotifyQuery,
            hasFullAudio: false,
            playMode: 'in_app',
            themeLabel: track.badge,
            animeTitle: detail ? getPreferredTitle(detail.title) : undefined,
            source: 'metadata',
          });
          if (themePlayReqIdRef.current !== reqId) return;
          streamUrl = resolved.streamUrl || '';
          if (resolved.durationSec && resolved.durationSec > 0) {
            setThemeDuration(resolved.durationSec);
          }
          if (streamUrl) {
            const updatedTrack: AnimeThemeTrack = {...track, audioUrl: streamUrl};
            setActiveThemeTrack(updatedTrack);
            setThemes((prev) => ({
              openings: prev.openings.map((t) => (t.id === track.id ? updatedTrack : t)),
              endings: prev.endings.map((t) => (t.id === track.id ? updatedTrack : t)),
            }));
          }
        } catch {
          streamUrl = '';
        } finally {
          if (themePlayReqIdRef.current === reqId) {
            setResolvingThemeTrackId(null);
          }
        }
      }

      if (themePlayReqIdRef.current !== reqId) return;

      if (!streamUrl) {
        setIsThemePlaying(false);
        setThemeAudioError(
          `Direct stream unavailable — tap ${preferredMusicAppLabel} below to listen.`
        );
        return;
      }

      if (themeAudioObjectRevokeRef.current) {
        try {
          themeAudioObjectRevokeRef.current();
        } catch {
          // ignore
        }
        themeAudioObjectRevokeRef.current = null;
      }
      const resolvedAudio = await resolvePlayableAudioSrc(streamUrl);
      if (themePlayReqIdRef.current !== reqId) {
        resolvedAudio.revoke();
        return;
      }
      if (!resolvedAudio.src) {
        resolvedAudio.revoke();
        setIsThemePlaying(false);
        setThemeAudioError(
          `Direct stream unavailable — tap ${preferredMusicAppLabel} below to listen.`
        );
        return;
      }
      themeAudioObjectRevokeRef.current = resolvedAudio.revoke;

      audio.src = resolvedAudio.src;
      audio.load();
      try {
        await audio.play();
        if (themePlayReqIdRef.current === reqId) {
          setIsThemePlaying(true);
        }
      } catch {
        if (themePlayReqIdRef.current === reqId) {
          setIsThemePlaying(false);
          setThemeAudioError(
            `Playback blocked — tap ${preferredMusicAppLabel} below to listen.`
          );
        }
      }
    },
    [
      activeThemeTrack,
      detail,
      isThemePlaying,
      preferredMusicApp,
      preferredMusicAppLabel,
    ]
  );

  // Sync Media Session API while an OP/ED theme is playing inside AnimeDetailSheet
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const clearSession = () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('seekto', null);
        ms.playbackState = 'none';
        ms.metadata = null;
      } catch {
        // ignore unsupported mediaSession fields
      }
    };

    if (!activeThemeTrack) {
      clearSession();
      return;
    }
    const animeName = detail ? getPreferredTitle(detail.title) : 'Anime Theme';
    const coverArt = detail?.coverImage?.extraLarge || detail?.coverImage?.large || '';
    try {
      ms.metadata = new MediaMetadata({
        title: `${activeThemeTrack.badge ? `${activeThemeTrack.badge} · ` : ''}${activeThemeTrack.title}`,
        artist: activeThemeTrack.artist || animeName,
        album: animeName,
        artwork: coverArt ? [{src: coverArt, sizes: '300x300', type: 'image/jpeg'}] : [],
      });
      ms.playbackState = isThemePlaying ? 'playing' : 'paused';
      ms.setActionHandler('play', () => {
        if (themeAudioRef.current && !isThemePlaying) {
          void themeAudioRef.current.play().then(() => setIsThemePlaying(true)).catch(() => {});
        }
      });
      ms.setActionHandler('pause', () => {
        if (themeAudioRef.current && isThemePlaying) {
          themeAudioRef.current.pause();
          setIsThemePlaying(false);
        }
      });
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && themeAudioRef.current) {
          themeAudioRef.current.currentTime = details.seekTime;
          setThemeProgress(details.seekTime);
        }
      });
    } catch {
      // ignore unsupported mediaSession fields
    }
    return () => {
      clearSession();
    };
  }, [activeThemeTrack, detail, isThemePlaying]);

  // Register reader overlay close handler for Android hardware back button
  useEffect(() => {
    if (!onRegisterReaderClose) return;
    if (bookReaderOpen) {
      onRegisterReaderClose(() => setBookReaderOpen(false));
    } else if (activeReaderIdx !== null) {
      onRegisterReaderClose(() => setActiveReaderIdx(null));
    } else {
      onRegisterReaderClose(null);
    }
    return () => {
      onRegisterReaderClose(null);
    };
  }, [activeReaderIdx, bookReaderOpen, onRegisterReaderClose]);

  const entry = useMemo(
    () => findWatchlistEntryForMedia(watchlist, detail ?? (animeId ? {id: animeId} : null)),
    [watchlist, detail, animeId]
  );
  const trackedEntryId = entry?.anilistId ?? detail?.id ?? animeId ?? 0;
  const trackedMedia = useMemo(
    () => (detail ? (trackedEntryId ? {...detail, id: trackedEntryId} : detail) : null),
    [detail, trackedEntryId]
  );
  useEffect(() => {
    setRatingInput(entry?.rating ?? null);
    setMustWatchInput(entry?.mustWatch ?? false);
    setNoteInput(entry?.notes ?? '');
    setWatchedUpToDraft(entry?.episodesWatched ?? 0);
    setJournalEpDraft(Math.max(1, entry?.episodesWatched || 1));
  }, [
    animeId,
    trackedEntryId,
    entry?.rating,
    entry?.mustWatch,
    entry?.notes,
    entry?.episodesWatched,
  ]);

  useEffect(() => {
    if (!spotlightCredit) {
      setSpotlightWorks([]);
      setSpotlightProfile(null);
      setSpotlightBioExpanded(false);
      setSpotlightLoading(false);
      return;
    }
    let active = true;
    const ctrl = new AbortController();
    setSpotlightLoading(true);
    setSpotlightWorks([]);
    setSpotlightProfile(null);
    setSpotlightBioExpanded(false);
    const run = async () => {
      if (spotlightCredit.kind === 'cinema_person' || spotlightCredit.kind === 'cinema_company') {
        const res = await fetchCinemaCreditDetails({
          kind: spotlightCredit.kind === 'cinema_company' ? 'company' : 'person',
          id: spotlightCredit.id,
          name: spotlightCredit.name,
        });
        return {profile: res.person, works: res.works};
      }
      if (spotlightCredit.kind === 'studio') {
        const res = await searchAnimeByStudio(spotlightCredit.name, {
          perPage: 24,
          signal: ctrl.signal,
        });
        return {profile: null, works: res?.items ?? []};
      }
      const staffRes = await fetchStaffWorks(spotlightCredit.name, {
        staffId: spotlightCredit.id,
        signal: ctrl.signal,
      });
      return {profile: staffRes?.profile ?? null, works: staffRes?.items ?? []};
    };
    void run()
      .then((res) => {
        if (active) {
          setSpotlightProfile(res.profile);
          setSpotlightWorks(res.works);
        }
      })
      .catch(() => {
        if (active) {
          setSpotlightProfile(null);
          setSpotlightWorks([]);
        }
      })
      .finally(() => {
        if (active) setSpotlightLoading(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [spotlightCredit]);

  const isBook = isBookMedia(detail);
  const isManga = !isBook && isMangaMedia(detail);
  const isCinema = !isBook && isCinemaMedia(detail);
  const resolvedTotalCount = useMemo(() => resolveKnownEpisodeCount(detail), [detail]);
  const title = useMemo(() => getPreferredTitle(detail?.title), [detail?.title]);
  const resolvedRating = useResolvedImdbRating(detail, !isManga && !isBook);

  // Fetch AI filler ranges when applicable
  useEffect(() => {
    if (!detail || !title || title === 'Untitled') return;
    if (isBook || isManga || isCinema || detail.format === 'MOVIE' || !resolvedTotalCount || resolvedTotalCount < 12) {
      return;
    }
    let active = true;
    fetchFillerRanges({
      anilistId: detail.id,
      title,
      totalEpisodes: resolvedTotalCount,
      apiKey: preferences.aiApiKey,
      aiProvider: preferences.aiProvider,
      aiModel: preferences.aiModel,
      aiBaseUrl: preferences.aiBaseUrl,
    })
      .then((ranges) => {
        if (active) setFillerRanges(ranges);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [
    detail,
    title,
    isBook,
    isManga,
    isCinema,
    resolvedTotalCount,
    preferences.aiApiKey,
    preferences.aiProvider,
    preferences.aiModel,
    preferences.aiBaseUrl,
  ]);

  const effectiveMalId = detail?.idMal || resolvedMalId || null;
  activeMalIdRef.current = effectiveMalId;

  // Ensure idMal is always resolved for Anime (even when opened from cache/watchlist summary without idMal)
  useEffect(() => {
    if (!detail?.id || isBook || isManga || isCinema) return;
    if (detail.idMal && detail.idMal > 0) {
      setResolvedMalId(detail.idMal);
      return;
    }
    let active = true;
    void (async () => {
      const fromAniList = await resolveAniListMalId(detail.id);
      if (!active) return;
      if (fromAniList) {
        setResolvedMalId(fromAniList);
        return;
      }
      const queryTitle = detail.title?.romaji || detail.title?.english || '';
      if (queryTitle) {
        const byTitle = await resolveMalIdByTitle(queryTitle);
        if (active && byTitle) setResolvedMalId(byTitle);
      }
    })();
    return () => {
      active = false;
    };
  }, [detail?.id, detail?.idMal, detail?.title?.romaji, detail?.title?.english, isBook, isManga, isCinema]);

  // Multi-hop zero-flicker franchise tree loader (with AbortController & request-ID guard)
  useEffect(() => {
    if (!detail?.id || isBook || isManga || isCinema) {
      setFranchiseEntries([]);
      return;
    }
    const reqId = ++franchiseReqIdRef.current;
    const controller = new AbortController();
    void fetchFullFranchiseTree(detail, controller.signal)
      .then((entries) => {
        if (controller.signal.aborted || reqId !== franchiseReqIdRef.current) return;
        if (entries.length > 0) {
          setFranchiseEntries(entries);
        }
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [detail, isBook, isManga, isCinema]);

  const fallbackEpisodeTotal = useMemo(() => {
    const richMax =
      richEpisodes.length > 0 ? richEpisodes[richEpisodes.length - 1]?.number ?? 0 : 0;
    if (resolvedTotalCount && resolvedTotalCount > 0) {
      return Math.max(resolvedTotalCount, richMax);
    }
    if (detail?.nextAiringEpisode?.episode && detail.nextAiringEpisode.episode > 1) {
      return Math.max(detail.nextAiringEpisode.episode - 1, richMax);
    }
    return Math.max(entry?.episodesWatched ?? 0, richMax, 12);
  }, [resolvedTotalCount, detail?.nextAiringEpisode?.episode, entry?.episodesWatched, richEpisodes]);

  const loadEpisodeChecklist = useCallback(
    async (signalActive: () => boolean) => {
      if (!detail || isManga || detail.format === 'MOVIE') return;
      if (isStrictlyUnreleasedMedia(detail)) {
        if (signalActive()) {
          setEpisodes([]);
          setEpTotalPages(1);
          setEpUsingFallback(false);
          setLoadingEps(false);
        }
        return;
      }

      const syncCached = getCachedAnimeEpisodesSync(effectiveMalId, epPage);
      if (syncCached && syncCached.episodes.length > 0) {
        if (signalActive()) {
          loadedJikanPagesRef.current.add(epPage);
          setJikanEpCacheByNum((prev) => {
            const next = {...prev};
            for (const ep of syncCached.episodes) next[ep.mal_id] = ep;
            return next;
          });
          setEpisodes(syncCached.episodes);
          setEpTotalPages(syncCached.lastVisiblePage);
          setEpUsingFallback(false);
          setLoadingEps(false);
        }
        return;
      }

      const instantRows = buildFallbackEpisodes(fallbackEpisodeTotal, epPage, fillerRanges);
      const instantPages = Math.max(1, Math.ceil(fallbackEpisodeTotal / 100));
      if (signalActive()) {
        setEpisodes(instantRows);
        setEpTotalPages(instantPages);
        setEpUsingFallback(true);
      }

      if (!effectiveMalId) {
        // Still try Kitsu episode titles by title if MAL ID hasn't resolved yet
        if (title && title !== 'Untitled') {
          void fetchKitsuEpisodeTitleMap(null, title).then((kMap) => {
            if (!signalActive() || kMap.size === 0) return;
            const obj: Record<number, string> = {};
            kMap.forEach((v, k) => {
              obj[k] = v;
            });
            setKitsuEpTitles(obj);
          });
        }
        if (signalActive()) setLoadingEps(false);
        return;
      }

      if (signalActive()) setLoadingEps(true);
      try {
        const res = await fetchAnimeEpisodes(effectiveMalId, epPage);
        if (!signalActive()) return;
        if (res.episodes.length > 0) {
          loadedJikanPagesRef.current.add(epPage);
          setJikanEpCacheByNum((prev) => {
            const next = {...prev};
            for (const ep of res.episodes) next[ep.mal_id] = ep;
            return next;
          });
          setEpisodes(res.episodes);
          setEpTotalPages(res.lastVisiblePage);
          setEpUsingFallback(false);
          const hasGeneric = res.episodes.some((ep) => isGenericEpTitle(ep.title, ep.mal_id));
          if (hasGeneric) {
            void fetchKitsuEpisodeTitleMap(effectiveMalId, title).then((kMap) => {
              if (!signalActive() || kMap.size === 0) return;
              const obj: Record<number, string> = {};
              kMap.forEach((v, k) => {
                obj[k] = v;
              });
              setKitsuEpTitles(obj);
            });
          }
        } else {
          void fetchKitsuEpisodeTitleMap(effectiveMalId, title).then((kMap) => {
            if (!signalActive() || kMap.size === 0) return;
            const obj: Record<number, string> = {};
            kMap.forEach((v, k) => {
              obj[k] = v;
            });
            setKitsuEpTitles(obj);
          });
        }
      } catch {
        // Keep instant numbered rows rendered if Jikan fails or times out
        void fetchKitsuEpisodeTitleMap(effectiveMalId, title).then((kMap) => {
          if (!signalActive() || kMap.size === 0) return;
          const obj: Record<number, string> = {};
          kMap.forEach((v, k) => {
            obj[k] = v;
          });
          setKitsuEpTitles(obj);
        });
      } finally {
        if (signalActive()) setLoadingEps(false);
      }
    },
    [detail, isManga, epPage, fallbackEpisodeTotal, fillerRanges, effectiveMalId, title]
  );

  // Dedicated OP/ED Themes Loader (keyed strictly by title identity so episode pagination never aborts it)
  useEffect(() => {
    if (!detail?.id || isBook || isManga || isCinema) {
      setLoadingThemes(false);
      setThemesError(false);
      return;
    }

    let active = true;
    let settled = false;
    setLoadingThemes(true);
    setThemesError(false);
    const safetyTimer = setTimeout(() => {
      if (active && !settled) {
        setLoadingThemes(false);
        setThemesError(true);
      }
    }, 7000);

    const altTitles = [
      detail.title?.romaji,
      detail.title?.english,
      ...(detail.synonyms ?? []),
    ].filter((t): t is string => Boolean(t && t.trim()));

    fetchUnifiedAnimeThemes(
      detail.id,
      effectiveMalId,
      title && title !== 'Untitled' ? title : undefined,
      altTitles
    )
      .then((res) => {
        if (!active) return;
        settled = true;
        setThemes(res);
        setThemesError(false);
        if (res.openings.length > 0) setThemeTab('OP');
        else if (res.endings.length > 0) setThemeTab('ED');
      })
      .catch(() => {
        if (!active) return;
        settled = true;
        setThemesError(true);
      })
      .finally(() => {
        clearTimeout(safetyTimer);
        if (active) setLoadingThemes(false);
      });

    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, [detail?.id, detail?.title?.romaji, detail?.title?.english, detail?.synonyms, effectiveMalId, title, isBook, isManga, isCinema, themesRetryKey]);

  // Cinema Franchise Collection & Related Movies/Series Loader
  useEffect(() => {
    if (!detail || !isCinema) {
      setCinemaCollectionParts([]);
      setCinemaRelated([]);
      return;
    }
    let active = true;
    const colId = detail.cinemaCollection?.id;
    if (colId) {
      void fetchCinemaCollection(colId)
        .then((parts) => {
          if (!active) return;
          const sorted = [...parts].sort((a, b) => {
            const ya = a.startDate?.year || a.seasonYear || 9999;
            const yb = b.startDate?.year || b.seasonYear || 9999;
            if (ya !== yb) return ya - yb;
            const ma = a.startDate?.month || 13;
            const mb = b.startDate?.month || 13;
            if (ma !== mb) return ma - mb;
            return (a.startDate?.day || 32) - (b.startDate?.day || 32);
          });
          setCinemaCollectionParts(sorted);
        })
        .catch(() => undefined);
    } else {
      setCinemaCollectionParts([]);
    }

    if (detail.tmdbId) {
      const kind: 'movie' | 'tv' =
        detail.cinemaKind === 'movie' || detail.format === 'MOVIE' ? 'movie' : 'tv';
      void fetchCinemaRecommendations(kind, detail.tmdbId)
        .then((items) => {
          if (active) setCinemaRelated(items);
        })
        .catch(() => undefined);
    } else {
      setCinemaRelated([]);
    }

    return () => {
      active = false;
    };
  }, [detail?.id, detail?.tmdbId, detail?.cinemaCollection?.id, detail?.cinemaKind, detail?.format, isCinema]);

  useEffect(() => {
    if (!detail || isBook || isManga || isCinema || detail.format === 'MOVIE') return;

    let active = true;
    void loadEpisodeChecklist(() => active);
    void fetchAnimeEpisodesAndArcs({
      anilistId: detail.id,
      malId: effectiveMalId,
      title,
      englishTitle: detail.title?.english,
      romajiTitle: detail.title?.romaji,
      synonyms: detail.synonyms,
      totalEpisodes: resolvedTotalCount,
    })
      .then((res) => {
        if (!active) return;
        if (res.episodes.length > 0) setRichEpisodes(res.episodes);
        if (res.arcs.length > 0) {
          setStoryArcs(res.arcs);
          setExpandedArcNames({[res.arcs[0].name]: true});
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [detail, isBook, isManga, isCinema, loadEpisodeChecklist, effectiveMalId, title, resolvedTotalCount]);

  // Load offline book record when viewing a Book / Light Novel
  useEffect(() => {
    if (!detail?.id || !isBook) {
      setOfflineBookRecord(null);
      return;
    }
    let active = true;
    void getOfflineBookById(detail.id)
      .then((rec) => {
        if (active) setOfflineBookRecord(rec);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail?.id, isBook]);

  const bookCatalogItem = useMemo<BookCatalogItem | null>(() => {
    if (!detail || !isBook) return null;
    const cached = getCachedBookMetaById(detail.id);
    if (cached) return cached;
    if (offlineBookRecord) return offlineBookToCatalogItem(offlineBookRecord);
    return {
      id: detail.id,
      bookKey: `media:${detail.id}`,
      source: detail.format === 'EPUB' || detail.format === 'PDF' ? 'openlibrary' : 'local',
      title: getPreferredTitle(detail.title),
      authors: detail.title?.native ? [detail.title.native] : [],
      coverUrl: detail.coverImage?.extraLarge || detail.coverImage?.large || null,
      publishYear: detail.seasonYear ?? detail.startDate?.year ?? null,
      pageCount: detail.chapters ?? null,
      subjects: detail.genres ?? [],
      description: detail.description ?? null,
      epubUrl: null,
      pdfUrl: null,
      format: detail.format === 'PDF' ? 'PDF' : 'EPUB',
    };
  }, [detail, isBook, offlineBookRecord]);

  // Load offline chapters index for current manga
  useEffect(() => {
    if (!detail?.id || !isManga) {
      setOfflineChapterIds(new Set());
      return;
    }
    let active = true;
    void getOfflineChaptersForManga(detail.id)
      .then((rows) => {
        if (!active) return;
        setOfflineChapterIds(new Set(rows.map((r) => r.chapterId)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail?.id, isManga]);

  const compatibleMangaExtensions = useMemo(
    () =>
      mangaExtensions.filter((e) => {
        if (!e.enabled) return false;
        if (e.id === 'mangadex' || e.name.toLowerCase().includes('mangadex')) return false;
        if (!isExtensionCompatibleWithMedia(e, detail?.countryOfOrigin, detail?.format)) return false;
        if (sourceAvailability && sourceAvailability[e.id] === false) return false;
        return true;
      }),
    [mangaExtensions, detail?.countryOfOrigin, detail?.format, sourceAvailability]
  );

  // Fetch installed Suwayomi sources when reading Manga/Manhwa
  useEffect(() => {
    if (!detail || !isManga || installedExtPkgs.length === 0) {
      setSuwayomiSources([]);
      return;
    }
    let active = true;
    void fetchSuwayomiSources(installedExtPkgs, {
      countryOfOrigin: detail.countryOfOrigin,
      mediaFormat: detail.format,
    })
      .then((rows) => {
        if (active) setSuwayomiSources(rows);
      })
      .catch(() => {
        if (active) setSuwayomiSources([]);
      });
    return () => {
      active = false;
    };
  }, [detail, isManga, installedExtPkgs]);

  // Probe available manga extensions dynamically so broken/empty sources are hidden cleanly
  useEffect(() => {
    if (!detail || !isManga || !title || title === 'Loading...') return;
    let active = true;
    const altTitles = [
      detail.title.english,
      detail.title.romaji,
      detail.title.native,
      ...(detail.synonyms ?? []),
    ].filter((t): t is string => Boolean(t && t.trim()));
    const enabledCandidates = mangaExtensions.filter(
      (e) => e.enabled && isExtensionCompatibleWithMedia(e, detail.countryOfOrigin, detail.format)
    );
    void probeMangaSourcesAvailability(title, enabledCandidates, {
      altTitles,
      countryOfOrigin: detail.countryOfOrigin,
      mediaFormat: detail.format,
    })
      .then((avail) => {
        if (active) setSourceAvailability(avail);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail, isManga, title, mangaExtensions]);

  // Auto-reset incompatible or unavailable source selection
  useEffect(() => {
    const isSuwayomiValid =
      selectedSourceId.startsWith('suwayomi:') &&
      suwayomiSources.some((s) => `suwayomi:${s.id}` === selectedSourceId);
    if (
      selectedSourceId !== 'auto_multi' &&
      !(selectedSourceId === 'mangadex_only' && sourceAvailability?.mangadex !== false) &&
      !(selectedSourceId === 'comick_only' && sourceAvailability?.comick !== false) &&
      !(selectedSourceId === 'weebcentral_only' && sourceAvailability?.weebcentral !== false) &&
      !isSuwayomiValid &&
      !compatibleMangaExtensions.some((e) => e.id === selectedSourceId)
    ) {
      setSelectedSourceId('auto_multi');
    }
  }, [selectedSourceId, compatibleMangaExtensions, suwayomiSources, sourceAvailability]);

  // Fetch built-in manga chapters when detail is manga (strict 8s safety timeout)
  useEffect(() => {
    if (!detail || !isManga || !title || title === 'Loading...') return;
    let active = true;
    setLoadingChapters(true);
    setChapterTimedOut(false);

    const altTitles = [
      detail.title.english,
      detail.title.romaji,
      detail.title.native,
      ...(detail.synonyms ?? []),
    ].filter((t): t is string => Boolean(t && t.trim()));

    let timeoutId: number | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = window.setTimeout(() => reject(new Error('CHAPTER_FETCH_TIMEOUT')), 20000);
    });

    const loadTask = async () => {
      if (selectedSourceId.startsWith('suwayomi:')) {
        const srcId = selectedSourceId.slice('suwayomi:'.length);
        const srcObj = suwayomiSources.find((s) => s.id === srcId);
        const list = await fetchSuwayomiChaptersForSource(
          srcId,
          srcObj?.displayName || 'Suwayomi',
          [title, ...altTitles]
        );
        return {
          chapters: list,
          source: 'suwayomi' as MangaChapterSource,
          fallbackExternalUrl: `https://comick.io/search?q=${encodeURIComponent(title)}`,
        };
      }

      const sourceMode: MangaFetchSourceMode =
        selectedSourceId === 'auto_multi'
          ? 'auto'
          : selectedSourceId === 'mangadex_only'
          ? 'mangadex_only'
          : selectedSourceId === 'comick_only'
          ? 'comick_only'
          : selectedSourceId === 'weebcentral_only'
          ? 'weebcentral_only'
          : 'extension';
      const chosenExt =
        sourceMode === 'extension'
          ? compatibleMangaExtensions.find((e) => e.id === selectedSourceId) ?? null
          : null;

      return fetchMangaChapters(title, chosenExt, {
        altTitles,
        sourceMode,
        countryOfOrigin: detail.countryOfOrigin,
        mediaFormat: detail.format,
      });
    };

    Promise.race([loadTask(), timeoutPromise])
      .then((res) => {
        if (!active) return;
        setChapters(res.chapters);
        setResolvedMangaSource(res.source);
        setChaptersFallbackUrl(res.fallbackExternalUrl);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.message === 'CHAPTER_FETCH_TIMEOUT') {
          setChapterTimedOut(true);
        }
        setChapters([]);
      })
      .finally(() => {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        if (active) setLoadingChapters(false);
      });

    return () => {
      active = false;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [detail, isManga, title, selectedSourceId, compatibleMangaExtensions, suwayomiSources]);

  // Lightweight live released chapter count fallback for ongoing manga with null totalCount
  useEffect(() => {
    if (!detail || !isManga || detail.status !== 'RELEASING' || (resolvedTotalCount && resolvedTotalCount > 0)) {
      return;
    }
    const ctrl = new AbortController();
    const titles = [detail.title.english, detail.title.romaji, title];
    void fetchLiveReleasedChapterCount(titles, effectiveMalId, ctrl.signal)
      .then((count) => {
        if (!ctrl.signal.aborted && count && count > 0) {
          setLiveMangaChapterCount(count);
        }
      })
      .catch(() => undefined);
    return () => {
      ctrl.abort();
    };
  }, [detail, isManga, resolvedTotalCount, title, effectiveMalId]);

  const directLinks = useMemo(() => {
    if (!detail || isBook || isManga) return [];
    return matchLinksForAnime(
      allDirectLinks,
      detail.id,
      [detail.title.english, detail.title.romaji, detail.title.native],
      detail.type
    );
  }, [allDirectLinks, detail, isBook, isManga]);

  // Probe stream link reachability asynchronously
  useEffect(() => {
    if (!detail || isBook || isManga || directLinks.length === 0) {
      setLinkAvailability({});
      return;
    }
    let active = true;
    void checkStreamLinksAvailability(directLinks.map((l) => ({id: l.id, url: l.url})))
      .then((res) => {
        if (active) setLinkAvailability(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail, isBook, isManga, directLinks]);

  // Resolve official English/Hindi dub availability for Anime
  useEffect(() => {
    if (!detail || isBook || isManga || isCinema || isStrictlyUnreleasedMedia(detail)) {
      setDubLookup(null);
      return;
    }
    let active = true;
    void fetchAnimeDubInfo(detail)
      .then((res) => {
        if (active) setDubLookup(res);
      })
      .catch(() => {
        if (active) setDubLookup(null);
      });
    return () => {
      active = false;
    };
  }, [detail, isBook, isManga, isCinema]);

  const telegramDirectLinks = useMemo(
    () => directLinks.filter((l) => l.platformType !== 'website'),
    [directLinks]
  );

  const websiteDirectLinks = useMemo(
    () => directLinks.filter((l) => l.platformType === 'website'),
    [directLinks]
  );

  const localDubMeta = useMemo(
    () =>
      !isBook && !isManga && !isCinema && detail
        ? inferLocalDubMetadata(detail, getReleasedSubEpisodeCount(detail))
        : null,
    [detail, isBook, isManga, isCinema]
  );

  const audioAvailability = useMemo(() => {
    const directTracks = new Set(directLinks.flatMap((l) => deriveLinkAudioTracks(l)));
    const isEngOrigCinema = detail ? isEnglishOriginalCinemaMedia(detail) : false;
    return {
      hasSub: !isManga,
      hasEng:
        isEngOrigCinema ||
        directTracks.has('eng_dub') ||
        Boolean(dubLookup?.hasEnglishDub) ||
        Boolean(localDubMeta?.hasEnglishDub),
      hasHindi:
        directTracks.has('hindi_dub') ||
        Boolean(dubLookup?.hasHindiDub) ||
        Boolean(localDubMeta?.hasHindiDub),
    };
  }, [detail, isManga, directLinks, dubLookup, localDubMeta]);

  useEffect(() => {
    if (!statusMenuOpen) {
      setStatusPopoverPos(null);
      return;
    }
    const POPOVER_WIDTH = 215;
    const MIN_BELOW_HEIGHT = 235;
    const VIEWPORT_PAD = 12;
    const updatePosition = () => {
      const btn = statusMenuTriggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const alignLeft = btn.dataset.alignSide === 'left';
      const clampedLeft = Math.max(
        VIEWPORT_PAD,
        Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PAD)
      );
      const clampedRight = Math.min(
        Math.max(VIEWPORT_PAD, window.innerWidth - rect.right),
        Math.max(VIEWPORT_PAD, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PAD)
      );
      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
      const openAbove = spaceBelow < MIN_BELOW_HEIGHT && rect.top > MIN_BELOW_HEIGHT;
      if (openAbove) {
        setStatusPopoverPos({
          bottom: Math.max(VIEWPORT_PAD, window.innerHeight - rect.top + 8),
          left: alignLeft ? clampedLeft : undefined,
          right: alignLeft ? undefined : clampedRight,
          originClass: alignLeft ? 'origin-bottom-left' : 'origin-bottom-right',
        });
      } else {
        setStatusPopoverPos({
          top: Math.max(VIEWPORT_PAD, rect.bottom + 8),
          left: alignLeft ? clampedLeft : undefined,
          right: alignLeft ? undefined : clampedRight,
          originClass: alignLeft ? 'origin-top-left' : 'origin-top-right',
        });
      }
    };
    updatePosition();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setStatusMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [statusMenuOpen]);

  // Keep Watch & Stream Launcher default audio tab aligned with user preference & verified tracks (Cinema defaults to English)
  useEffect(() => {
    if (isCinema) {
      setWatchMirrorTab('eng_dub');
      return;
    }
    const pref = preferences.defaultAudio;
    if (pref === 'hindi_dub' && audioAvailability.hasHindi) {
      setWatchMirrorTab('hindi_dub');
    } else if (pref === 'eng_dub' && audioAvailability.hasEng) {
      setWatchMirrorTab('eng_dub');
    } else {
      setWatchMirrorTab('sub');
    }
  }, [animeId, isCinema, preferences.defaultAudio, audioAvailability.hasEng, audioAvailability.hasHindi]);

  const candidateGlobalSites = useMemo(() => {
    if (!detail || isBook || isManga) return [] as SearchSiteTemplate[];
    const hiddenSet = new Set(hiddenStreamSites);
    const activeSitePool = isCinema
      ? cinemaSearchTemplates.length > 0
        ? cinemaSearchTemplates
        : CINEMA_SEARCH_TEMPLATES
      : searchTemplates;

    // Never hide configured global websites based on audio classification or probe failures;
    // only exclude sites explicitly hidden by the user.
    return activeSitePool.filter((s) => !hiddenSet.has(s.name));
  }, [detail, isBook, isManga, hiddenStreamSites, isCinema, cinemaSearchTemplates, searchTemplates]);

  // Gate global streaming websites via cached /api/stream/check-availability title verification
  useEffect(() => {
    if (!detail || isBook || isManga || !title || title === 'Loading...' || title === 'Untitled') {
      setSiteAvailability({});
      setCheckingGlobalSites(false);
      return;
    }
    if (candidateGlobalSites.length === 0) {
      setSiteAvailability({});
      setCheckingGlobalSites(false);
      return;
    }
    let active = true;
    setCheckingGlobalSites(true);
    const altTitle =
      detail.title.romaji && detail.title.romaji !== title
        ? detail.title.romaji
        : detail.title.english || undefined;

    void checkStreamLinksAvailability(
      candidateGlobalSites.map((s) => ({
        id: s.id,
        url: buildSearchUrl(s.urlTemplate, title),
        mode: 'search' as const,
        title,
      })),
      {mode: 'search', title, altTitle}
    )
      .then((res) => {
        if (active) setSiteAvailability(res);
      })
      .catch(() => {
        if (active) setSiteAvailability({});
      })
      .finally(() => {
        if (active) setCheckingGlobalSites(false);
      });

    return () => {
      active = false;
    };
  }, [detail, isBook, isManga, title, candidateGlobalSites]);

  const seasonPills = useMemo<SeasonPillItem[]>(() => {
    if (!detail || isBook || isManga || isCinema) {
      return [];
    }

    const currentKnownEps =
      detail.episodes ??
      (detail.status === 'RELEASING' &&
      detail.nextAiringEpisode?.episode &&
      detail.nextAiringEpisode.episode > 1
        ? detail.nextAiringEpisode.episode - 1
        : null);

    const allowedRel = new Set([
      'PREQUEL',
      'SEQUEL',
      'SIDE_STORY',
      'SPIN_OFF',
      'PARENT',
      'SUMMARY',
      'ALTERNATIVE',
    ]);
    const allowedFmt = new Set(['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL']);
    const edges = (detail.relations?.edges ?? []).filter(
      (e) =>
        allowedRel.has(e.relationType) &&
        e.node.type === 'ANIME' &&
        (!e.node.format || allowedFmt.has(e.node.format))
    );

    type RawPill = {
      id: number;
      label: string;
      format: string;
      relationType: string;
      coverImage: string;
      year: number | null;
      month: number;
      day: number;
      episodes: number | null;
      isCurrent: boolean;
      prequelIds: number[];
      sequelIds: number[];
    };
    const map = new Map<number, RawPill>();

    // Populate from deterministic multi-hop franchise tree first (cached across season clicks)
    for (const node of franchiseEntries) {
      const isCurrent = node.id === detail.id;
      const y = node.seasonYear || node.startDate?.year || null;
      const m = node.startDate?.month || 13;
      const d = node.startDate?.day || 32;
      map.set(node.id, {
        id: node.id,
        label: getPreferredTitle(node.title),
        format: node.format || 'TV',
        relationType: isCurrent ? 'CURRENT' : node.relationType || 'OTHER',
        coverImage: node.coverImage?.extraLarge || node.coverImage?.large || '',
        year: y,
        month: m,
        day: d,
        episodes: isCurrent ? currentKnownEps ?? node.episodes : node.episodes,
        isCurrent,
        prequelIds: node.prequelIds ?? [],
        sequelIds: node.sequelIds ?? [],
      });
    }

    // Ensure current detail & any 1-hop edges are always present synchronously (zero wait flicker)
    map.set(detail.id, {
      id: detail.id,
      label: getPreferredTitle(detail.title),
      format: detail.format || 'TV',
      relationType: 'CURRENT',
      coverImage: detail.coverImage?.extraLarge || detail.coverImage?.large || '',
      year: detail.seasonYear || detail.startDate?.year || null,
      month: detail.startDate?.month || 13,
      day: detail.startDate?.day || 32,
      episodes: currentKnownEps,
      isCurrent: true,
      prequelIds: map.get(detail.id)?.prequelIds ?? [],
      sequelIds: map.get(detail.id)?.sequelIds ?? [],
    });

    for (const e of edges) {
      const existing = map.get(e.node.id);
      const nodeEps =
        e.node.episodes ??
        (e.node.status === 'RELEASING' &&
        e.node.nextAiringEpisode?.episode &&
        e.node.nextAiringEpisode.episode > 1
          ? e.node.nextAiringEpisode.episode - 1
          : null);
      if (!existing) {
        map.set(e.node.id, {
          id: e.node.id,
          label: getPreferredTitle(e.node.title),
          format: e.node.format || 'TV',
          relationType: e.relationType,
          coverImage: e.node.coverImage?.extraLarge || e.node.coverImage?.large || '',
          year: e.node.seasonYear || e.node.startDate?.year || null,
          month: e.node.startDate?.month || 13,
          day: e.node.startDate?.day || 32,
          episodes: nodeEps,
          isCurrent: false,
          prequelIds: e.relationType === 'SEQUEL' ? [detail.id] : [],
          sequelIds: e.relationType === 'PREQUEL' ? [detail.id] : [],
        });
      }
    }

    if (map.size <= 1) {
      return [];
    }

    const sorted = Array.from(map.values()).sort((a, b) => {
      const ya = a.year || 9999;
      const yb = b.year || 9999;
      if (ya !== yb) return ya - yb;
      if (a.month !== b.month) return a.month - b.month;
      if (a.day !== b.day) return a.day - b.day;
      return a.id - b.id;
    });

    let tvIdx = 0;
    return sorted.map((item) => {
      let prefix: string;
      let typeLabel: string;
      if (item.relationType === 'SPIN_OFF') {
        prefix = 'Spin-off';
        typeLabel = 'Spin-off';
      } else if (item.relationType === 'SIDE_STORY') {
        prefix = 'Side Story';
        typeLabel = 'Side Story';
      } else if (item.relationType === 'SUMMARY') {
        prefix = 'Summary';
        typeLabel = 'Summary';
      } else if (item.relationType === 'ALTERNATIVE') {
        prefix = 'Alt';
        typeLabel = 'Alternative';
      } else if (item.format === 'MOVIE') {
        prefix = 'Movie';
        typeLabel = 'Movie';
      } else if (item.format === 'OVA') {
        prefix = 'OVA';
        typeLabel = 'OVA';
      } else if (item.format === 'ONA') {
        prefix = 'ONA';
        typeLabel = 'ONA';
      } else if (item.format === 'SPECIAL') {
        prefix = 'Special';
        typeLabel = 'Special';
      } else if (item.format === 'TV_SHORT') {
        prefix = 'Short';
        typeLabel = 'TV Short';
      } else if (item.format === 'TV') {
        tvIdx += 1;
        prefix = `S${tvIdx}`;
        typeLabel = `Season ${tvIdx}`;
      } else {
        prefix = item.format || 'Entry';
        typeLabel = item.format || 'Special';
      }
      const sortDateScore = (item.year || 9999) * 10000 + item.month * 100 + item.day;
      return {
        id: item.id,
        prefix,
        typeLabel,
        coverImage: item.coverImage,
        label: item.label,
        year: item.year,
        month: item.month,
        day: item.day,
        episodes: item.episodes,
        isCurrent: item.isCurrent,
        format: item.format,
        relationType: item.relationType,
        prequelIds: item.prequelIds,
        sequelIds: item.sequelIds,
        sortDateScore,
      };
    });
  }, [detail, franchiseEntries, isBook, isManga, isCinema]);

  const watchOrderList = useMemo<WatchOrderEntry[]>(() => {
    return buildWatchOrderEntries(seasonPills, watchOrderMode, watchOrderFilter);
  }, [seasonPills, watchOrderMode, watchOrderFilter]);

  const activeWatchOrderKey = useMemo(
    () =>
      detail
        ? resolveActiveWatchOrderEntryKey(
            watchOrderList,
            detail.id,
            entry?.episodesWatched ?? 0
          )
        : null,
    [watchOrderList, detail, entry?.episodesWatched]
  );

  const connectedRelations = useMemo(() => {
    const seasonIds = new Set(seasonPills.map((s) => s.id));
    const edges = detail?.relations?.edges ?? [];
    return edges
      .filter((e) =>
        ['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'ADAPTATION', 'ALTERNATIVE', 'SPIN_OFF', 'SUMMARY'].includes(
          e.relationType
        )
      )
      .filter((e) => !seasonIds.has(e.node.id))
      // Exclude unreadable Light Novels (NOVEL) so only valid Manga / One-Shot / Anime relations display
      .filter((e) => !(e.node.type === 'MANGA' && e.node.format !== 'MANGA' && e.node.format !== 'ONE_SHOT'))
      .sort(
        (a, b) =>
          (RELATION_PRIORITY[a.relationType] ?? 99) - (RELATION_PRIORITY[b.relationType] ?? 99)
      );
  }, [detail?.relations, seasonPills]);

  const adaptationBridgeEdge = useMemo(() => {
    const edges = detail?.relations?.edges ?? [];
    const targetType = isManga ? 'ANIME' : 'MANGA';
    return (
      edges.find(
        (e) =>
          e.relationType === 'ADAPTATION' &&
          e.node.type === targetType &&
          (isManga || e.node.format === 'MANGA' || e.node.format === 'ONE_SHOT')
      ) ?? null
    );
  }, [detail?.relations, isManga]);

  const streamingTitleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const se of detail?.streamingEpisodes ?? []) {
      const parsed = parseStreamingEpNumberAndTitle(se.title || '');
      if (parsed && !map.has(parsed.num)) {
        map.set(parsed.num, parsed.title);
      }
    }
    return map;
  }, [detail?.streamingEpisodes]);

  const mergedEpisodes = useMemo(() => {
    const richMap = new Map<number, AnimeEpisodeInfo>();
    for (const r of richEpisodes) richMap.set(r.number, r);
    return episodes.map((ep) => {
      const rich = richMap.get(ep.mal_id);
      const jikanFiller = Boolean(ep.filler);
      const jikanRecap = Boolean(ep.recap);

      let kind: EpisodeKind;
      if (
        rich?.source === 'animefillerlist' ||
        rich?.source === 'merged' ||
        (rich?.kind && rich.kind !== 'canon')
      ) {
        kind = normalizeEpisodeKind(rich?.rawType || rich?.kind, jikanFiller, jikanRecap);
      } else if (rich?.kind === 'canon' && (jikanFiller || jikanRecap)) {
        kind = jikanFiller ? 'filler' : 'mixed';
      } else if (jikanFiller) {
        kind = 'filler';
      } else if (jikanRecap) {
        kind = 'mixed';
      } else {
        kind = rich?.kind || 'canon';
      }

      const isFiller = kind === 'filler';
      const isRecap = !isFiller && (jikanRecap || Boolean(rich?.recap));

      const jikanTitle = (ep.title || '').trim();
      const romajiTitle = (ep.title_romanji || '').trim();
      const richTitle = (rich?.title || '').trim();
      const kitsuTitle = (kitsuEpTitles[ep.mal_id] || '').trim();
      const streamTitle = (streamingTitleMap.get(ep.mal_id) || '').trim();

      const resolvedTitle = !isGenericEpTitle(jikanTitle, ep.mal_id)
        ? jikanTitle
        : !isGenericEpTitle(richTitle, ep.mal_id)
        ? richTitle
        : !isGenericEpTitle(romajiTitle, ep.mal_id)
        ? romajiTitle
        : !isGenericEpTitle(kitsuTitle, ep.mal_id)
        ? kitsuTitle
        : !isGenericEpTitle(streamTitle, ep.mal_id)
        ? streamTitle
        : `Episode ${ep.mal_id}`;

      return {
        ...ep,
        title: resolvedTitle,
        filler: isFiller,
        recap: isRecap,
        kind,
        rawType: rich?.rawType || getEpisodeKindLabel(kind, isRecap),
        aired: ep.aired || rich?.aired || null,
      };
    });
  }, [episodes, richEpisodes, kitsuEpTitles, streamingTitleMap]);

  const fillerEpisodeCount = useMemo(() => {
    if (richEpisodes.length > 0) {
      const richFillers = richEpisodes.filter((r) => r.kind === 'filler' || r.filler).length;
      if (richFillers > 0) return richFillers;
    }
    if (mergedEpisodes.length > 0) {
      const mergedFillers = mergedEpisodes.filter((ep) => ep.filler || ep.kind === 'filler').length;
      if (mergedFillers > 0) return mergedFillers;
    }
    if (fillerRanges.length > 0) {
      return fillerRanges
        .filter((r) => r.type === 'filler')
        .reduce((sum, r) => sum + Math.max(0, r.end - r.start + 1), 0);
    }
    return 0;
  }, [richEpisodes, mergedEpisodes, fillerRanges]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (!mountedRef.current) return;
      setCopiedKey(key);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        if (mountedRef.current) setCopiedKey(null);
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleStatusChange = async (status: WatchStatus) => {
    if (!detail) return;
    if (
      isStrictlyUnreleasedMedia(detail) &&
      (status === 'watching' || status === 'completed' || status === 'dropped')
    ) {
      return;
    }
    if (status === 'completed' && detail.status === 'RELEASING') {
      return;
    }
    const maxChap = isManga
      ? Math.max(
          liveMangaChapterCount ?? 0,
          chapters.reduce((m, c) => Math.max(m, Math.round(c.numericChapter ?? 0)), 0)
        )
      : 0;
    const autoFillCount =
      status === 'completed'
        ? resolveProgressOnManualStatusChange({
            nextStatus: status,
            mediaStatus: detail.status,
            currentProgress: entry?.episodesWatched ?? 0,
            totalUnits: resolvedTotalCount || maxChap || null,
            format: detail.format,
          })
        : undefined;
    try {
      await upsertWatchlist(
        trackedMedia ?? detail,
        {
          status,
          ...(autoFillCount && autoFillCount > 0 ? {episodesWatched: autoFillCount} : {}),
        },
        status === 'watching' || status === 'completed'
      );
    } catch {
      showToast('Could not update status right now.', 'error');
    }
  };

  const handleProgressDelta = async (delta: number) => {
    if (!detail || isStrictlyUnreleasedMedia(detail)) return;
    const isReleasing = detail.status === 'RELEASING';
    try {
      const effectiveMovieTotal = resolveEffectiveTotalUnits({
        format: detail.format,
        totalUnits: totalCount ?? resolvedTotalCount,
      });
      const isSinglePartMovie =
        !isManga && detail.format === 'MOVIE' && (effectiveMovieTotal ?? 1) <= 1;
      if (delta === 1 && entry && !isManga && !isSinglePartMovie) {
        await incrementEpisode({...entry, anilistId: trackedEntryId}, {isReleasing});
        return;
      }
      const current = entry?.episodesWatched ?? 0;
      const isMovie = !isManga && detail.format === 'MOVIE';
      const availableCap = computeAvailableEpisodeCap(detail, totalCount ?? resolvedTotalCount);
      const totalLimit = isReleasing
        ? 20000
        : availableCap ??
          (isManga ? totalCount ?? 5000 : totalCount ?? (isMovie ? effectiveMovieTotal ?? 1 : 5000));
      const next = Math.max(0, Math.min(totalLimit, current + delta));
      const maxKnown = availableCap ?? totalCount ?? (isMovie ? effectiveMovieTotal : null);
      const nextStatus: WatchStatus = resolveWatchStatusOnProgressChange({
        currentStatus: entry?.status ?? 'watching',
        mediaStatus: detail.status,
        nextProgress: next,
        totalUnits: maxKnown,
        format: detail.format,
        mediaType: detail.type,
      });

      const watchedSet = new Set(entry?.watchedEpisodeNumbers ?? []);
      if (delta > 0 && next > 0) {
        watchedSet.add(next);
      } else if (delta < 0 && current > 0) {
        watchedSet.delete(current);
      }
      const watchedEpisodeNumbers = Array.from(watchedSet)
        .sort((a, b) => a - b)
        .slice(0, 2000);

      await upsertWatchlist(
        trackedMedia ?? detail,
        {
          episodesWatched: next,
          watchedEpisodeNumbers,
          status: nextStatus,
        },
        !entry && next > 0
      );
    } catch {
      showToast('Could not update progress right now.', 'error');
    }
  };

  const handleSetWatchedUpTo = async (targetCount: number) => {
    if (!detail || isStrictlyUnreleasedMedia(detail)) return;
    const isReleasing = detail.status === 'RELEASING';
    const availableCap = computeAvailableEpisodeCap(detail, totalCount ?? resolvedTotalCount);
    const effectiveMovieTotal = resolveEffectiveTotalUnits({
      format: detail.format,
      totalUnits: totalCount ?? resolvedTotalCount,
    });
    const totalLimit = isReleasing
      ? 20000
      : availableCap ??
        totalCount ??
        resolvedTotalCount ??
        (detail.format === 'MOVIE' ? effectiveMovieTotal ?? 1 : 5000);
    const clamped = Math.max(0, Math.min(totalLimit, Math.round(targetCount)));
    const nextNums = Array.from({length: Math.min(clamped, 1000)}, (_, idx) => idx + 1);
    const effectiveTotal = totalCount ?? resolvedTotalCount ?? effectiveMovieTotal;
    const nextStatus: WatchStatus = resolveWatchStatusOnProgressChange({
      currentStatus: entry?.status ?? 'watching',
      mediaStatus: detail.status,
      nextProgress: clamped,
      totalUnits: effectiveTotal,
      format: detail.format,
      mediaType: detail.type,
    });
    try {
      await upsertWatchlist(trackedMedia ?? detail, {
        episodesWatched: clamped,
        watchedEpisodeNumbers: nextNums,
        status: nextStatus,
      });
    } catch {
      showToast('Could not save progress right now.', 'error');
    }
  };

  const handleCatchMeUp = async () => {
    if (!detail || currentProgress <= 0) return;
    const reqAnimeId = detail.id;
    const reqId = ++catchUpReqIdRef.current;
    setCatchUpLoading(true);
    setCatchUpError('');
    try {
      const recap = await fetchCatchMeUp({
        anilistId: reqAnimeId,
        title,
        episodeLimit: currentProgress,
        mediaType: isManga ? 'MANGA' : 'ANIME',
        apiKey: preferences.aiApiKey,
        aiProvider: preferences.aiProvider,
        aiModel: preferences.aiModel,
        aiBaseUrl: preferences.aiBaseUrl,
      });
      if (
        !mountedRef.current ||
        activeAnimeIdRef.current !== reqAnimeId ||
        catchUpReqIdRef.current !== reqId
      ) {
        return;
      }
      setCatchUpResult(recap);
    } catch (err) {
      if (
        !mountedRef.current ||
        activeAnimeIdRef.current !== reqAnimeId ||
        catchUpReqIdRef.current !== reqId
      ) {
        return;
      }
      setCatchUpError(err instanceof Error ? err.message : 'Unable to generate recap.');
    } finally {
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        catchUpReqIdRef.current === reqId
      ) {
        setCatchUpLoading(false);
      }
    }
  };

  const handleSaveReview = async () => {
    if (!detail) return;
    const reqAnimeId = detail.id;
    const reqId = ++saveReviewReqIdRef.current;
    setSavingReview(true);
    setSavedBanner('');
    try {
      const ok = await upsertWatchlist(
        trackedMedia ?? detail,
        {
          status: entry?.status ?? 'watching',
          rating: ratingInput,
          mustWatch: mustWatchInput,
          notes: noteInput,
        },
        true
      );
      if (ok && typeof ratingInput === 'number' && ratingInput >= 1 && ratingInput <= 10) {
        const mKey = getMediaKey({
          id: detail.id,
          tmdbId: detail.tmdbId,
          cinemaKind: detail.cinemaKind,
          mediaType: detail.type,
          format: detail.format,
        });
        void awardTitleRatingXp(mKey);
        if (user?.uid) {
          submitTitleVote(mKey, user.uid, ratingInput)
            .then((res) => {
              if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
                setCommunityAggregate(res.aggregate);
                setCommunityUserVote(res.userVote);
              }
            })
            .catch(() => undefined);
        }
      }
      if (
        ok &&
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveReviewReqIdRef.current === reqId
      ) {
        setSavedBanner('Saved & shared with friends');
        if (savedBannerTimerRef.current !== null) window.clearTimeout(savedBannerTimerRef.current);
        savedBannerTimerRef.current = window.setTimeout(() => {
          savedBannerTimerRef.current = null;
          if (mountedRef.current) setSavedBanner('');
        }, 2500);
      }
    } catch {
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveReviewReqIdRef.current === reqId
      ) {
        showToast('Could not save review right now.', 'error');
      }
    } finally {
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveReviewReqIdRef.current === reqId
      ) {
        setSavingReview(false);
      }
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const reqAnimeId = detail.id;
    try {
      const ok = await submitAnimeRequest(detail, requestNote);
      if (ok && mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        setRequestSent(true);
        if (requestCloseTimerRef.current !== null) window.clearTimeout(requestCloseTimerRef.current);
        requestCloseTimerRef.current = window.setTimeout(() => {
          requestCloseTimerRef.current = null;
          if (mountedRef.current) setRequestOpen(false);
        }, 1400);
      }
    } catch {
      showToast('Could not submit request right now.', 'error');
    }
  };

  const handleAddTag = async (rawTag: string) => {
    if (!detail) return;
    const cleaned = rawTag.trim().slice(0, 32);
    if (!cleaned) return;
    const existing = entry?.customTags ?? [];
    try {
      if (!existing.includes(cleaned)) {
        await updateWatchlistTags(trackedMedia ?? detail, [...existing, cleaned]);
      }
      if (mountedRef.current) setNewTagInput('');
    } catch {
      showToast('Could not add tag right now.', 'error');
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!detail) return;
    const next = (entry?.customTags ?? []).filter((t) => t !== tagToRemove);
    try {
      await updateWatchlistTags(trackedMedia ?? detail, next);
    } catch {
      showToast('Could not remove tag right now.', 'error');
    }
  };

  const isFavoriteTitle = isWatchlistFavorite(entry);

  const handleToggleFavorite = async () => {
    if (!detail) return;
    const nextFav = !isFavoriteTitle;
    const nextTags = toggleFavoriteTag(entry?.customTags, nextFav);
    try {
      if (entry) {
        await updateWatchlistTags(trackedMedia ?? detail, nextTags);
      } else {
        await upsertWatchlist(
          trackedMedia ?? detail,
          {status: 'watch_later', customTags: nextTags},
          false
        );
      }
      window.dispatchEvent(
        new CustomEvent('ryuxy:media-rated', {
          detail: {favorite: nextFav, id: detail.id},
        })
      );
      showToast(nextFav ? 'Added to Favorites' : 'Removed from Favorites', 'success');
    } catch {
      showToast('Could not update favorite right now.', 'error');
    }
  };

  const handleReportDeadLink = async (link: DirectLink) => {
    setReportedLinks((prev) => ({...prev, [link.id]: true}));
    try {
      await reportBrokenLink(link, 'Broken or dead link reported by user');
    } catch {
      showToast('Could not report link right now.', 'error');
    }
  };

  const rawBannerSrc = preferences.dataSaver ? '' : detail?.bannerImage || '';
  const coverSrc = preferences.dataSaver
    ? detail?.coverImage?.large || detail?.coverImage?.extraLarge || ''
    : detail?.coverImage?.extraLarge || detail?.coverImage?.large || '';
  const hasLandscapeBanner = Boolean(
    isGenuineLandscapeBanner(rawBannerSrc, coverSrc) && bannerRatioLandscape !== false
  );
  const studioOrAuthor = isCinema
    ? detail?.productionStudios?.[0] || detail?.studios?.nodes?.[0]?.name || null
    : isManga
    ? detail?.staff?.edges?.[0]?.node?.name?.full || null
    : detail?.studios?.nodes?.[0]?.name || null;

  const watchedSet = new Set(entry?.watchedEpisodeNumbers ?? []);
  const activeMediaKey = useMemo(
    () =>
      detail
        ? getMediaKey({
            id: detail.id,
            tmdbId: detail.tmdbId,
            cinemaKind: detail.cinemaKind,
            mediaType: detail.type,
            format: detail.format,
          })
        : '',
    [detail]
  );

  // Lazy fetch community ratings & comments ONLY when Media Details is open
  useEffect(() => {
    if (!activeMediaKey) return;
    let cancelled = false;
    fetchMediaCommunityData(activeMediaKey, user?.uid).then((snap) => {
      if (cancelled || !mountedRef.current) return;
      setCommunityAggregate(snap.aggregate);
      setCommunityUserVote(snap.userVote);
      setCommunityComments(snap.comments);
    });
    return () => {
      cancelled = true;
    };
  }, [activeMediaKey, user?.uid]);

  const handleRateEpisodeFromGuide = useCallback(
    async (epKey: string, score: number | null) => {
      if (!detail || !activeMediaKey || !user?.uid) return;
      try {
        const res = await submitEpisodeVote(activeMediaKey, user.uid, epKey, score);
        if (mountedRef.current) {
          setCommunityAggregate(res.aggregate);
          setCommunityUserVote(res.userVote);
        }
        await setEpisodeRating(detail.id, epKey, score);
        if (score !== null) {
          await awardEpisodeRatingXp(activeMediaKey, epKey);
        }
      } catch {
        showToast('Could not save episode rating right now.', 'error');
      }
    },
    [detail, activeMediaKey, user?.uid, setEpisodeRating, awardEpisodeRatingXp, showToast]
  );

  const episodeGuideEpisodes = useMemo<AnimeEpisodeInfo[]>(
    () =>
      mergedEpisodes.map((ep) => ({
        number: ep.mal_id,
        title: ep.title || ep.title_romanji || `Episode ${ep.mal_id}`,
        filler: ep.filler,
        recap: ep.recap,
        kind: ep.kind,
        rawType: ep.rawType,
        aired: ep.aired,
        score: typeof ep.score === 'number' ? ep.score : null,
      })),
    [mergedEpisodes]
  );

  const detectedAnimeSeason = useMemo(() => {
    if (isCinema || !detail) return 1;
    return inferAnimeSeasonNumber(
      title,
      detail.title?.english && detail.title.english !== title
        ? detail.title.english
        : detail.title?.romaji && detail.title.romaji !== title
        ? detail.title.romaji
        : ''
    );
  }, [isCinema, detail, title]);
  const episodeGuideSeasons = useMemo<EpisodeGuideSeasonOption[]>(() => {
    if (detail?.cinemaSeasons && detail.cinemaSeasons.length > 0) {
      return detail.cinemaSeasons.map((cs) => ({
        seasonNumber: cs.seasonNumber,
        label: cs.name || `Season ${cs.seasonNumber}`,
        episodeCount: cs.episodeCount,
      }));
    }
    return [
      {
        seasonNumber: detectedAnimeSeason,
        label: `Season ${detectedAnimeSeason}`,
        anilistId: detail?.id,
        episodeCount: resolvedTotalCount ?? undefined,
      },
    ];
  }, [detail?.cinemaSeasons, detail?.id, resolvedTotalCount, detectedAnimeSeason]);
  const fetchedMaxChapter = isManga
    ? chapters.reduce((m, c) => Math.max(m, Math.round(c.numericChapter ?? 0)), 0)
    : 0;
  const fetchedEpisodeMax =
    !isManga && !isCinema
      ? Math.max(
          episodes.length > 0
            ? episodes.reduce((m, ep) => Math.max(m, ep.mal_id || 0), 0)
            : 0,
          richEpisodes.length > 0
            ? richEpisodes.reduce((m, ep) => Math.max(m, ep.number || 0), 0)
            : 0
        )
      : 0;
  const syncedAnimeEpisodes = useMemo(() => {
    if (!detail || isManga || isBook || isCinema) return null;
    return computeSyncedEpisodeTotal({
      cachedEpisodes: resolvedTotalCount,
      nextAiringEpisode: detail.nextAiringEpisode?.episode,
      subEps: fetchedEpisodeMax > 0 ? fetchedEpisodeMax : null,
      dubEps: dubLookup?.dubEpisodes,
      isReleasing: detail.status === 'RELEASING',
    });
  }, [detail, isManga, isBook, isCinema, resolvedTotalCount, dubLookup, fetchedEpisodeMax]);

  const mangaBestChapterCount = Math.max(
    resolvedTotalCount ?? 0,
    liveMangaChapterCount ?? 0,
    fetchedMaxChapter ?? 0
  );
  const totalCount = isManga
    ? mangaBestChapterCount > 0
      ? mangaBestChapterCount
      : null
    : isCinema
    ? resolvedTotalCount ?? (detail?.format === 'MOVIE' ? 1 : null)
    : syncedAnimeEpisodes ??
      resolvedTotalCount ??
      (detail?.format === 'MOVIE' ? 1 : fetchedEpisodeMax > 0 ? fetchedEpisodeMax : null);
  const availableCap = detail ? computeAvailableEpisodeCap(detail, totalCount) : null;
  const currentProgress = entry?.episodesWatched ?? 0;

  const cinemaWatchOrderCount =
    cinemaCollectionParts.length > 1
      ? cinemaCollectionParts.length
      : detail?.cinemaSeasons?.length ?? 0;
  const watchOrderCount = isCinema ? cinemaWatchOrderCount : seasonPills.length;

  const nextFranchiseSequel = useMemo(() => {
    if (!detail || isBook || isManga) return null;
    if (isCinema) {
      if (cinemaCollectionParts.length > 1) {
        const idx = cinemaCollectionParts.findIndex((p) => p.id === detail.id);
        const nextPart = idx >= 0 ? cinemaCollectionParts[idx + 1] : null;
        if (nextPart) {
          return {
            id: nextPart.id,
            title: getPreferredTitle(nextPart.title),
            label: `Part ${idx + 2}`,
          };
        }
      }
      return null;
    }
    if (watchOrderList.length > 1) {
      const idx = watchOrderList.findIndex((item) => item.id === detail.id);
      const nextStep =
        idx >= 0
          ? watchOrderList.slice(idx + 1).find((item) => item.id !== detail.id)
          : null;
      if (nextStep) {
        return {
          id: nextStep.id,
          title: nextStep.label,
          label: nextStep.typeLabel,
        };
      }
    }
    return null;
  }, [detail, isBook, isManga, isCinema, cinemaCollectionParts, watchOrderList]);

  const handleRefreshMetadata = async () => {
    if (!detail || isBook || refreshingMeta) return;
    const reqAnimeId = detail.id;
    setRefreshingMeta(true);
    try {
      const fresh = isCinema
        ? await fetchCinemaDetail(reqAnimeId, getPreferredTitle(detail.title))
        : await fetchMediaDetail(reqAnimeId);
      if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) return;
      if (fresh) {
        setDetail(fresh);
        if (entry) {
          await refreshWatchlistMetadata(trackedEntryId, fresh);
        }
        if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
          showToast('Metadata refreshed.', 'success');
        }
      }
    } catch {
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        showToast('Could not refresh metadata right now.', 'error');
      }
    } finally {
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        setRefreshingMeta(false);
      }
    }
  };

  const handleSaveJournalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const reqAnimeId = detail.id;
    const reqId = ++saveJournalReqIdRef.current;
    const cleanText = journalTextDraft.trim().slice(0, 300);
    if (!cleanText) return;
    setSavingJournal(true);
    try {
      const existing: EpisodeJournalEntry[] = entry?.episodeJournal ?? [];
      const nextEp = Math.max(1, Math.round(journalEpDraft || 1));
      const nextList: EpisodeJournalEntry[] = [
        {ep: nextEp, text: cleanText, updatedAt: Date.now()},
        ...existing.filter((item) => item.ep !== nextEp || item.text !== cleanText),
      ].slice(0, 100);
      await saveEpisodeJournal(trackedMedia ?? detail, nextList);
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveJournalReqIdRef.current === reqId
      ) {
        setJournalTextDraft('');
        showToast(`Saved note for ${isManga ? 'Ch' : 'Ep'} ${nextEp}.`, 'success');
      }
    } catch {
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveJournalReqIdRef.current === reqId
      ) {
        showToast('Could not save journal note right now.', 'error');
      }
    } finally {
      if (
        mountedRef.current &&
        activeAnimeIdRef.current === reqAnimeId &&
        saveJournalReqIdRef.current === reqId
      ) {
        setSavingJournal(false);
      }
    }
  };

  const handleRemoveJournalNote = async (target: EpisodeJournalEntry) => {
    if (!detail || !entry?.episodeJournal) return;
    const nextList = entry.episodeJournal.filter(
      (item) => !(item.ep === target.ep && item.updatedAt === target.updatedAt)
    );
    try {
      await saveEpisodeJournal(trackedMedia ?? detail, nextList);
    } catch {
      showToast('Could not remove journal note right now.', 'error');
    }
  };
  const canonRemaining = (() => {
    if (richEpisodes.length > 0 && (totalCount === null || richEpisodes.length >= totalCount)) {
      return richEpisodes.filter((ep) => {
        if (ep.kind === 'filler' || ep.filler) return false;
        const isWatched =
          watchedSet.has(ep.number) ||
          (!entry?.watchedEpisodeNumbers?.length && currentProgress >= ep.number);
        return !isWatched;
      }).length;
    }
    if (totalCount === null) return null;
    const fillerSource =
      richEpisodes.length > 0
        ? richEpisodes.filter((r) => r.kind === 'filler' || r.filler).map((r) => r.number)
        : mergedEpisodes.filter((ep) => ep.filler || ep.kind === 'filler').map((ep) => ep.mal_id);
    if (fillerSource.length > 0) {
      const fillerBeforeOrEqual = fillerSource.filter((num) =>
        watchedSet.size > 0 ? watchedSet.has(num) : num <= currentProgress
      ).length;
      const fillersRemaining = Math.max(0, fillerEpisodeCount - fillerBeforeOrEqual);
      return Math.max(0, totalCount - currentProgress - fillersRemaining);
    }
    return Math.max(0, totalCount - currentProgress - fillerEpisodeCount);
  })();
  const progressPct = computeProgressBarPercent(
    currentProgress,
    totalCount,
    entry?.status
  );
  const unitLabel = isBook
    ? 'Pg'
    : isManga
    ? 'Ch'
    : detail?.format === 'MOVIE'
    ? 'Movie'
    : 'Eps';
  const statusOptions = isBook || isManga ? MANGA_STATUS_OPTIONS : ANIME_STATUS_OPTIONS;
  const displayTitle = isCinema ? stripCinemaTrailingYear(title) : title;

  const handleAttachBookFile = async (file: File) => {
    if (!detail) return;
    const reqAnimeId = detail.id;
    setAttachingBook(true);
    try {
      const rec = await saveOfflineBookFile({
        file,
        fileName: file.name,
        targetBook: bookCatalogItem,
        titleOverride: displayTitle,
      });
      if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) return;
      setOfflineBookRecord(rec);
      await upsertWatchlist(
        trackedMedia ?? detail,
        {
          status: entry?.status ?? 'watching',
          episodesWatched: entry?.episodesWatched ?? 0,
        },
        false
      );
      if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) return;
      setBookReaderOpen(true);
      showToast(`Attached ${rec.fileName} for offline reading`, 'success');
    } catch (err) {
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        showToast(
          err instanceof Error ? err.message : 'Could not attach book file.',
          'info'
        );
      }
    } finally {
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        setAttachingBook(false);
      }
    }
  };
  const availableVolumes = Array.from(
    new Set(chapters.map((c) => (c.volume ? String(c.volume).trim() : '')).filter(Boolean))
  ).sort((a, b) => Number(a) - Number(b));
  const filteredAndSortedChapters = (() => {
    const volFiltered =
      chapterVolumeFilter === 'all'
        ? chapters
        : chapters.filter((c) => String(c.volume || '').trim() === chapterVolumeFilter);
    const list = [...volFiltered];
    list.sort((a, b) => {
      const na = a.numericChapter ?? 0;
      const nb = b.numericChapter ?? 0;
      return chapterSortAsc ? na - nb : nb - na;
    });
    return list;
  })();
  const CHUNK_SIZE = 50;
  const totalChapterChunks = Math.max(1, Math.ceil(filteredAndSortedChapters.length / CHUNK_SIZE));
  const safeChunkPage = Math.min(chapterChunkPage, totalChapterChunks - 1);
  const pagedChapters = filteredAndSortedChapters.slice(
    safeChunkPage * CHUNK_SIZE,
    (safeChunkPage + 1) * CHUNK_SIZE
  );

  const handleDownloadChapter = async (ch: MangaChapter) => {
    if (!detail || downloadingChapterIds[ch.id]) return;
    const reqAnimeId = detail.id;
    setDownloadingChapterIds((prev) => ({...prev, [ch.id]: true}));
    let resCleanup: (() => void) | undefined;
    try {
      const res = await fetchMangaPages(ch, preferences.dataSaver, reqAnimeId);
      resCleanup = res.cleanup;
      if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) return;
      if (res.pages.length > 0) {
        await saveOfflineChapter({
          anilistId: reqAnimeId,
          mangaTitle: title,
          coverImage: coverSrc || undefined,
          chapter: ch,
          pages: res.pages,
        });
        if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
          setOfflineChapterIds((prev) => {
            const next = new Set(prev);
            next.add(ch.id);
            return next;
          });
        }
      }
    } catch {
      // ignore download error
    } finally {
      resCleanup?.();
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        setDownloadingChapterIds((prev) => ({...prev, [ch.id]: false}));
      }
    }
  };

  const nextBatchChapters = (() => {
    if (!isManga || chapters.length === 0) return [] as MangaChapter[];
    const asc = [...chapters].sort(
      (a, b) => (a.numericChapter ?? 0) - (b.numericChapter ?? 0)
    );
    return asc
      .filter((ch) => {
        if (offlineChapterIds.has(ch.id)) return false;
        const chNum = ch.numericChapter ?? 0;
        return !watchedSet.has(Math.round(chNum)) && chNum > currentProgress;
      })
      .slice(0, 10);
  })();

  const nextBatchLabel = (() => {
    if (nextBatchChapters.length === 0) return '';
    const first = nextBatchChapters[0]?.chapterNumber || '1';
    const last = nextBatchChapters[nextBatchChapters.length - 1]?.chapterNumber || first;
    return first === last ? `Ch. ${first}` : `Ch. ${first}–${last}`;
  })();

  const handleBatchDownload = async (mode: 'next10' | 'all') => {
    if (!detail || batchDownloadProgress || chapters.length === 0) return;
    const reqAnimeId = detail.id;
    const asc = [...chapters].sort(
      (a, b) => (a.numericChapter ?? 0) - (b.numericChapter ?? 0)
    );
    const candidates = asc.filter((ch) => {
      if (offlineChapterIds.has(ch.id)) return false;
      if (mode === 'next10') {
        const chNum = ch.numericChapter ?? 0;
        return !watchedSet.has(Math.round(chNum)) && chNum > currentProgress;
      }
      return true;
    });
    const queue = mode === 'next10' ? candidates.slice(0, 10) : candidates.slice(0, 30);
    if (queue.length === 0) return;
    const first = queue[0]?.chapterNumber || '1';
    const last = queue[queue.length - 1]?.chapterNumber || first;
    const rangeLabel = first === last ? `Ch. ${first}` : `Ch. ${first}–${last}`;
    setBatchDownloadProgress({done: 0, total: queue.length, rangeLabel});
    try {
      for (let i = 0; i < queue.length; i += 1) {
        if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) break;
        const ch = queue[i];
        let resCleanup: (() => void) | undefined;
        try {
          const res = await fetchMangaPages(ch, preferences.dataSaver, reqAnimeId);
          resCleanup = res.cleanup;
          if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) break;
          if (res.pages.length > 0) {
            await saveOfflineChapter({
              anilistId: reqAnimeId,
              mangaTitle: title,
              coverImage: coverSrc || undefined,
              chapter: ch,
              pages: res.pages,
            });
            if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
              setOfflineChapterIds((prev) => {
                const next = new Set(prev);
                next.add(ch.id);
                return next;
              });
            }
          }
        } catch {
          // continue next chapter
        } finally {
          resCleanup?.();
        }
        if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
          setBatchDownloadProgress({done: i + 1, total: queue.length, rangeLabel});
        }
      }
    } finally {
      if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
        setBatchDownloadProgress(null);
      }
    }
  };

  const accumulatedJikanEpisodes = useMemo(
    () => Object.values(jikanEpCacheByNum).sort((a, b) => a.mal_id - b.mal_id),
    [jikanEpCacheByNum]
  );

  const handleToggleStoryArc = useCallback(
    (arc: StoryArc) => {
      const willOpen = !expandedArcNames[arc.name];
      setExpandedArcNames((prev) => ({
        ...prev,
        [arc.name]: !prev[arc.name],
      }));
      if (!willOpen || !effectiveMalId) return;
      const reqMalId = effectiveMalId;

      const pages = computeArcRequiredJikanPages(arc.start, arc.end);
      for (const page of pages) {
        if (loadedJikanPagesRef.current.has(page)) continue;
        const syncCached = getCachedAnimeEpisodesSync(reqMalId, page);
        if (syncCached && syncCached.episodes.length > 0) {
          loadedJikanPagesRef.current.add(page);
          setJikanEpCacheByNum((prev) => {
            const next = {...prev};
            for (const ep of syncCached.episodes) next[ep.mal_id] = ep;
            return next;
          });
          continue;
        }
        loadedJikanPagesRef.current.add(page);
        void fetchAnimeEpisodes(reqMalId, page)
          .then((res) => {
            if (
              !mountedRef.current ||
              activeMalIdRef.current !== reqMalId ||
              res.episodes.length === 0
            ) {
              return;
            }
            setJikanEpCacheByNum((prev) => {
              const next = {...prev};
              for (const ep of res.episodes) next[ep.mal_id] = ep;
              return next;
            });
          })
          .catch(() => {
            if (activeMalIdRef.current === reqMalId) {
              loadedJikanPagesRef.current.delete(page);
            }
          });
      }
    },
    [effectiveMalId, expandedArcNames]
  );

  const handleToggleEpisodeCheck = useCallback(
    (epNum: number) => {
      if (!detail) return;
      void toggleEpisodeNumber(trackedMedia ?? detail, epNum);
    },
    [detail, trackedMedia, toggleEpisodeNumber]
  );

  const blurSynopsis =
    preferences.spoilerProtection && !revealSpoiler && entry?.status !== 'completed';

  const handleShareTitle = async () => {
    if (!detail) return;
    try {
      const payload = [
        {
          id: detail.id,
          title,
          mediaType: detail.type || (isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME'),
          coverImage: coverSrc || undefined,
          format: detail.format || undefined,
          status: entry?.status || 'watch_later',
        },
      ];
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      const shareUrl = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(encoded)}`;
      if (typeof navigator.share === 'function') {
        await navigator.share({title: `${title} on Ryuxy`, url: shareUrl});
      } else {
        await navigator.clipboard.writeText(shareUrl);
        if (!mountedRef.current) return;
        setShareCopied(true);
        if (shareCopiedTimerRef.current !== null) window.clearTimeout(shareCopiedTimerRef.current);
        shareCopiedTimerRef.current = window.setTimeout(() => {
          shareCopiedTimerRef.current = null;
          if (mountedRef.current) setShareCopied(false);
        }, 2000);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const mangaWebUrl =
    chaptersFallbackUrl ||
    `https://mangadex.org/titles?q=${encodeURIComponent(title)}`;

  const combinedSeasonEpisodes = seasonPills.reduce(
    (sum, sp) => sum + (sp.episodes || 0),
    0
  );

  if (!animeId) return null;

  return createPortal(
    <div
      ref={detailScrollRef}
      data-ryu-hide="true"
      onScroll={(e) => {
        const el = e.currentTarget;
        if (scrollRafRef.current !== null) return;
        scrollRafRef.current = window.requestAnimationFrame(() => {
          scrollRafRef.current = null;
          const heading = heroTitleRef.current;
          if (!heading) return;
          const rect = heading.getBoundingClientRect();
          const containerTop = el.getBoundingClientRect().top;
          const nextVisible = rect.top < containerTop + 60;
          setHeaderTitleVisible((prev) => (prev === nextVisible ? prev : nextVisible));
        });
      }}
      style={{
        transformOrigin: originPoint
          ? `${originPoint.x}px ${originPoint.y}px`
          : '50% 42%',
      }}
      className={`${
        isClosingBloom ? 'rx-detail-card-bloom-out' : 'rx-detail-card-bloom'
      } rx-detail-sheet-shell rx-opaque-page fixed inset-0 z-[120] w-full max-w-full overflow-x-hidden overflow-y-auto`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Clean Slim Sticky Header — transparent at top, opaque matching bar after scrolling past hero */}
      <div
        className={`rx-detail-sheet-header sticky top-0 z-30 pt-[env(safe-area-inset-top)] transition-colors duration-200 border-b ${
          headerTitleVisible
            ? 'is-scrolled'
            : 'bg-transparent border-transparent'
        }`}
      >
        <div className="w-full max-w-full min-w-0 box-border flex items-center justify-between px-2.5 sm:px-6 h-11 gap-2">
          <button
            type="button"
            onClick={handleAnimatedClose}
            aria-label="Back"
            className="rx-detail-hdr-btn min-h-[40px] min-w-[40px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span
            className={`relative z-10 font-display text-[13px] sm:text-sm font-semibold text-white flex-1 min-w-0 text-center truncate whitespace-nowrap max-w-[60vw] mx-auto px-1 transition-opacity duration-150 ${
              headerTitleVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {displayTitle}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {detail && !isBook && (
              <button
                type="button"
                disabled={refreshingMeta}
                onClick={() => void handleRefreshMetadata()}
                title="Refresh Metadata / Fix Match"
                aria-label="Refresh metadata"
                className="rx-detail-hdr-btn min-h-[38px] min-w-[38px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 ${refreshingMeta ? 'animate-spin' : ''}`}
                />
              </button>
            )}
            {isManga && (
              <button
                type="button"
                onClick={() => {
                  if (detail) void recordLastUsedSite(detail, 'WebView', mangaWebUrl);
                  void openExternalReaderUrl(mangaWebUrl);
                }}
                title="Open in WebView"
                aria-label="Open manga in WebView"
                className="rx-detail-hdr-btn min-h-[38px] min-w-[38px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleShareTitle()}
              aria-label="Share title link"
              className={`rx-detail-hdr-btn min-h-[38px] min-w-[38px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 hover:text-white transition-colors shrink-0 cursor-pointer ${
                shareCopied ? 'rx-liquid-copy-sheen bg-white/[0.08]' : ''
              }`}
            >
              {shareCopied ? (
                <span className="rx-icon-pop">
                  <Check className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                </span>
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto pb-24">
        {/* Hero Banner fading smoothly into active sheet background */}
        {!preferences.dataSaver && hasLandscapeBanner && rawBannerSrc ? (
          <div className="relative h-44 sm:h-60 w-full overflow-hidden">
            <img
              key={rawBannerSrc}
              src={rawBannerSrc}
              alt={displayTitle}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (
                  img.naturalWidth > 0 &&
                  img.naturalHeight > 0 &&
                  img.naturalWidth <= img.naturalHeight * 1.15
                ) {
                  setBannerRatioLandscape(false);
                } else {
                  setBannerRatioLandscape(true);
                }
              }}
              onError={() => setBannerRatioLandscape(false)}
              className="w-full h-full object-cover object-center opacity-85"
            />
            <div className="rx-detail-hero-fade pointer-events-none absolute inset-0" />
          </div>
        ) : !preferences.dataSaver && coverSrc ? (
          <div className="relative h-40 sm:h-52 w-full overflow-hidden">
            <img
              key={`ambient-${coverSrc}`}
              src={coverSrc}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center scale-125 blur-2xl opacity-50"
            />
            <div className="rx-detail-hero-fade pointer-events-none absolute inset-0" />
          </div>
        ) : (
          <div className="h-3 sm:h-4 w-full" />
        )}

        <div
          className={`px-4 sm:px-6 ${
            !preferences.dataSaver && ((hasLandscapeBanner && rawBannerSrc) || coverSrc)
              ? '-mt-24 sm:-mt-28'
              : 'mt-0'
          } relative z-10 space-y-4`}
        >
          {/* Left-Aligned Borderless Poster + Metadata Below */}
          <div className="space-y-3 text-left">
            <div className="aspect-[2/3] w-[112px] sm:w-[132px] rounded-xl overflow-hidden bg-[#0D0E12] shadow-2xl">
              <MediaPosterImage
                src={coverSrc}
                alt={displayTitle}
                mediaType={detail?.type}
                format={detail?.format}
                isManga={isManga}
                isBook={isBook}
                isCinema={isCinema}
                imgClassName="w-full h-full object-cover object-top"
                className="w-full h-full"
              />
            </div>

            {loadingDetail && !detail ? (
              <div className="space-y-2 pt-1">
                <LiquidGlassSkeleton className="h-6 w-52 sm:w-72" rounded="rounded-lg" />
                <LiquidGlassSkeleton className="h-3.5 w-60" rounded="rounded-lg" />
                <LiquidGlassSkeleton className="h-3.5 w-44" rounded="rounded-lg" />
                <LiquidGlassSkeleton className="h-3.5 w-40" rounded="rounded-lg" />
              </div>
            ) : (
              <div className="space-y-1.5">
                {/* Line 1: Bold Title */}
                <h1
                  ref={heroTitleRef}
                  className="font-display text-xl sm:text-2xl font-bold text-white leading-tight [text-wrap:balance]"
                >
                  {displayTitle}
                </h1>

                {/* Line 2: Rating · Audio · Studio (inline, borderless) */}
                {(() => {
                  const originCountry = String(detail?.countryOfOrigin || '').toUpperCase();
                  const isEnglishOriginalCinema =
                    isCinema &&
                    (originCountry === 'US' ||
                      originCountry === 'GB' ||
                      originCountry === 'CA' ||
                      originCountry === 'AU' ||
                      originCountry === 'NZ' ||
                      originCountry === 'IE');
                  const strictlyUnreleased = isStrictlyUnreleasedMedia(detail);
                  const showSubBadge =
                    !isBook &&
                    !isManga &&
                    !strictlyUnreleased &&
                    audioAvailability.hasSub &&
                    !isEnglishOriginalCinema;
                  const showEngBadge =
                    !isBook &&
                    !isManga &&
                    !strictlyUnreleased &&
                    audioAvailability.hasEng;
                  const showHindiBadge =
                    !isBook &&
                    !isManga &&
                    !strictlyUnreleased &&
                    audioAvailability.hasHindi;
                  const airedSubCount =
                    !isCinema && detail ? getReleasedSubEpisodeCount(detail) : 0;
                  const fallbackSubCount = fetchedEpisodeMax > 0 ? fetchedEpisodeMax : totalCount || 0;
                  const resolvedCounts = resolveDisplayAudioCounts({
                    status: detail?.status,
                    airedSubCount: airedSubCount > 0 ? airedSubCount : fallbackSubCount,
                    linkSub: fallbackSubCount,
                    hasEng: showEngBadge,
                    dubEpisodes: dubLookup?.dubEpisodes || 0,
                    hasHindi: showHindiBadge,
                    hindiEpisodes: dubLookup?.hindiEpisodes || 0,
                  });

                  const segments: React.ReactNode[] = [];
                  if (!isBook) {
                    if (isManga) {
                      if (!isUnreleasedMedia(detail) && detail?.averageScore) {
                        segments.push(
                          <span key="rating" className="text-amber-400 font-semibold tabular-nums">
                            ★ {(detail.averageScore / 10).toFixed(1)}
                          </span>
                        );
                      }
                    } else if (resolvedRating && resolvedRating.source !== 'tmdb') {
                      const sourceLabel = resolvedRating.source === 'imdb' ? 'IMDb' : '';
                      const label = `★ ${resolvedRating.rating.toFixed(1)}${sourceLabel ? ` ${sourceLabel}` : ''}`;
                      if (resolvedRating.source === 'imdb') {
                        const rawImdbUrl =
                          resolvedRating.url ||
                          (resolvedRating.imdbId || detail?.imdbId
                            ? `https://www.imdb.com/title/${resolvedRating.imdbId || detail?.imdbId}/`
                            : `https://www.imdb.com/find/?q=${encodeURIComponent(title)}`);
                        const safeImdbHref = isSafeExternalUrl(rawImdbUrl, false) ? rawImdbUrl : undefined;
                        segments.push(
                          safeImdbHref ? (
                            <a
                              key="rating"
                              href={safeImdbHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-amber-400 font-semibold tabular-nums hover:underline"
                            >
                              {label}
                            </a>
                          ) : (
                            <span key="rating" className="text-amber-400 font-semibold tabular-nums">
                              {label}
                            </span>
                          )
                        );
                      } else {
                        segments.push(
                          <span key="rating" className="text-amber-400 font-semibold tabular-nums">
                            {label}
                          </span>
                        );
                      }
                    }
                    if (communityAggregate.titleCount >= 1 && communityAggregate.titleAvg > 0) {
                      segments.push(
                        <span
                          key="ryuxy-rating"
                          className="text-[var(--rx-accent-text)] font-semibold tabular-nums"
                        >
                          ★ {communityAggregate.titleAvg.toFixed(1)} Ryuxy ({communityAggregate.titleCount})
                        </span>
                      );
                    }
                  }
                  if (showSubBadge) {
                    segments.push(
                      <span
                        key="sub"
                        className="inline-flex items-center px-1.5 py-[2px] rounded-md bg-[#0E111A] border border-white/[0.1] text-[9.5px] font-semibold tracking-[0.04em] leading-none text-emerald-300 tabular-nums"
                      >
                        {!isCinema && resolvedCounts.sub > 0
                          ? `SUB ${resolvedCounts.sub}`
                          : 'SUB'}
                      </span>
                    );
                  }
                  if (showEngBadge) {
                    segments.push(
                      <span
                        key="eng"
                        className="inline-flex items-center px-1.5 py-[2px] rounded-md bg-[#0E111A] border border-white/[0.1] text-[9.5px] font-semibold tracking-[0.04em] leading-none text-sky-300 tabular-nums"
                      >
                        {!isCinema && resolvedCounts.eng > 0
                          ? `EN DUB ${resolvedCounts.eng}`
                          : 'EN DUB'}
                      </span>
                    );
                  }
                  if (showHindiBadge) {
                    segments.push(
                      <span
                        key="hin"
                        className="inline-flex items-center px-1.5 py-[2px] rounded-md bg-[#0E111A] border border-white/[0.1] text-[9.5px] font-semibold tracking-[0.04em] leading-none text-amber-300 tabular-nums"
                      >
                        {!isCinema && resolvedCounts.hindi > 0
                          ? `HI DUB ${resolvedCounts.hindi}`
                          : 'HI DUB'}
                      </span>
                    );
                  }
                  if (studioOrAuthor) {
                    segments.push(
                      <button
                        key="studio"
                        type="button"
                        onClick={() =>
                          setSpotlightCredit({
                            kind: isCinema ? 'cinema_company' : isManga ? 'staff' : 'studio',
                            name: studioOrAuthor,
                            roleLabel: isCinema ? 'Studio' : isManga ? 'Author / Staff' : 'Studio',
                          })
                        }
                        className="text-zinc-300 hover:text-white transition-colors font-medium cursor-pointer"
                      >
                        {studioOrAuthor}
                      </button>
                    );
                  }
                  if (segments.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug">
                      {segments.map((seg, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && <span className="text-zinc-600">·</span>}
                          {seg}
                        </React.Fragment>
                      ))}
                    </div>
                  );
                })()}

                {/* Line 3: Format · Eps · Runtime · Status · Year */}
                {detail && (() => {
                  const unreleasedDetail = isStrictlyUnreleasedMedia(detail);
                  const formatLabel = isBook
                    ? detail.format === 'PDF'
                      ? 'PDF Book'
                      : 'EPUB Book'
                    : isManga
                    ? getOriginLabel(detail.countryOfOrigin, detail.format)
                    : isCinema
                    ? detail.format === 'MOVIE'
                      ? 'Movie'
                      : detail.countryOfOrigin === 'KR'
                      ? 'K-Drama'
                      : 'TV Series'
                    : detail.format?.replace('_', ' ') || 'TV';

                  let countOrRuntime = '';
                  if (isBook) {
                    const pages = offlineBookRecord?.totalPages ?? detail.chapters ?? null;
                    countOrRuntime = pages && pages > 0 ? `${pages} Pages` : '';
                  } else if (isManga) {
                    countOrRuntime = detail.chapters
                      ? `${detail.chapters} Chs`
                      : totalCount && totalCount > 0
                      ? `${totalCount}+ Chs`
                      : detail.volumes
                      ? `${detail.volumes} Vols`
                      : '';
                  } else if (detail.format === 'MOVIE') {
                    const mins = detail.runtimeMinutes || detail.duration || 0;
                    if (mins > 0 && !unreleasedDetail) {
                      const hrs = Math.floor(mins / 60);
                      const rem = mins % 60;
                      countOrRuntime = hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
                    }
                  } else if (!unreleasedDetail) {
                    countOrRuntime = detail.episodes
                      ? `${detail.episodes} Eps`
                      : totalCount && totalCount > 0
                      ? `${totalCount}+ Eps`
                      : detail.status === 'RELEASING'
                      ? 'Ongoing'
                      : '';
                  }

                  const seasonsPart =
                    detail.seasonsCount && detail.seasonsCount > 1
                      ? `${detail.seasonsCount} Seasons`
                      : '';

                  const runtimeMins =
                    !isManga && !unreleasedDetail && detail.format !== 'MOVIE'
                      ? detail.runtimeMinutes || detail.duration || null
                      : null;
                  const runtimePart = runtimeMins ? `${runtimeMins}m` : '';

                  const conciseStatus = isBook
                    ? offlineBookRecord
                      ? 'Offline Ready'
                      : 'Available'
                    : unreleasedDetail
                    ? 'Upcoming'
                    : getConciseMediaStatusLabel(detail.status, detail.format, detail.type, detail.startDate) ||
                      detail.status ||
                      '';

                  const releaseYear = detail.startDate?.year || detail.seasonYear || null;

                  const infoParts = [
                    formatLabel,
                    countOrRuntime,
                    seasonsPart,
                    runtimePart,
                    conciseStatus,
                    releaseYear ? String(releaseYear) : '',
                  ].filter(Boolean);

                  const genresList = detail.genres?.slice(0, 4) || [];

                  return (
                    <>
                      {infoParts.length > 0 && (
                        <p className="text-xs text-zinc-400 font-medium tabular-nums leading-snug">
                          {infoParts.join(' · ')}
                        </p>
                      )}
                      {/* Line 4: Genres */}
                      {genresList.length > 0 && (
                        <p className="text-[11.5px] text-zinc-500 font-medium leading-snug truncate">
                          {genresList.join(' · ')}
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Slim Airing Countdown Strip */}
            {detail?.nextAiringEpisode && (
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-zinc-200 min-w-0 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">
                    {(() => {
                      const cd = formatCountdown(detail.nextAiringEpisode.airingAt);
                      return /^aired/i.test(cd.trim())
                        ? `Ep ${detail.nextAiringEpisode.episode} · ${cd}`
                        : `Ep ${detail.nextAiringEpisode.episode} airs in ${cd}`;
                    })()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !airingBellOn;
                    setAiringBellOn(next);
                    setTitleAiringAlertSubscribed(detail.id, next);
                    if (next && detail.nextAiringEpisode) {
                      void requestAiringNotificationPermission().then((ok) => {
                        if (ok && detail.nextAiringEpisode) {
                          void scheduleSingleAiringNotification({
                            anilistId: detail.id,
                            title,
                            episode: detail.nextAiringEpisode.episode,
                            airingAtSeconds: detail.nextAiringEpisode.airingAt,
                          });
                        }
                      });
                    } else {
                      void cancelTitleAiringNotification(detail.id);
                    }
                  }}
                  className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                    airingBellOn
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {airingBellOn ? (
                    <BellRing className="w-3.5 h-3.5" />
                  ) : (
                    <Bell className="w-3.5 h-3.5" />
                  )}
                  <span>{airingBellOn ? 'Notified' : 'Notify'}</span>
                </button>
              </div>
            )}

            {/* Quick Action: Manga/Anime Chapter Bridge */}
            {detail && adaptationBridgeEdge && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => onNavigateAnime(adaptationBridgeEdge.node.id)}
                  className="text-xs font-medium text-[var(--rx-accent-text)] hover:text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    {isManga ? 'Watch Anime Adaptation' : 'Continue in Manga Reader'}
                  </span>
                </button>
              </div>
            )}

            {/* Compact Episode Guide & Watch Order / Watch Trailer Action Row */}
            {detail && (() => {
              const showEpisodeGuideBtn =
                !isBook && !isManga && detail.format !== 'MOVIE';
              const showWatchOrderBtn =
                !isBook && !isManga && watchOrderCount >= 2;
              const hasValidTrailer =
                !isBook &&
                !isManga &&
                detail.trailer?.site === 'youtube' &&
                isValidYoutubeId(detail.trailer.id);
              const pairTrailerWithGuide =
                showEpisodeGuideBtn && !showWatchOrderBtn && hasValidTrailer;
              if (!showEpisodeGuideBtn && !showWatchOrderBtn) return null;
              return (
                <div className="flex items-center gap-2 pt-1">
                  {showEpisodeGuideBtn && (
                    <button
                      type="button"
                      onClick={() => setEpisodeGuideOpen(true)}
                      className="flex-1 min-w-0 h-[38px] px-2.5 rounded-xl bg-[#0D0E12] hover:bg-[#14161D] border border-white/[0.08] flex items-center justify-between gap-1 text-[12px] font-medium tracking-[-0.01em] text-white transition-colors active:scale-[0.99]"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                        <BookOpen className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>Episode Guide</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    </button>
                  )}
                  {showWatchOrderBtn && (
                    <button
                      type="button"
                      onClick={() => setWatchOrderOpen(true)}
                      className="flex-1 min-w-0 h-[38px] px-2.5 rounded-xl bg-[#0D0E12] hover:bg-[#14161D] border border-white/[0.08] flex items-center justify-between gap-1 text-[12px] font-medium tracking-[-0.01em] text-white transition-colors active:scale-[0.99]"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                        <ListOrdered className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>Watch Order · {watchOrderCount}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    </button>
                  )}
                  {pairTrailerWithGuide && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowTrailer((prev) => {
                          const next = !prev;
                          if (next) {
                            requestAnimationFrame(() => {
                              setTimeout(() => {
                                document
                                  .getElementById('detail-trailer-section')
                                  ?.scrollIntoView({behavior: 'smooth', block: 'center'});
                              }, 60);
                            });
                          }
                          return next;
                        });
                      }}
                      className={`flex-1 min-w-0 h-[38px] px-2.5 rounded-xl border flex items-center justify-between gap-1 text-[12px] font-medium tracking-[-0.01em] transition-colors active:scale-[0.99] ${
                        showTrailer
                          ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/45 text-white'
                          : 'bg-[#0D0E12] hover:bg-[#14161D] border-white/[0.08] text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                        <Play className="w-3.5 h-3.5 text-[var(--rx-secondary)] shrink-0" />
                        <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    </button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Flat Obsidian Progress Tracking Card (or Smart Compact Untracked Action Row) */}
          {detail && (
            <section className={entry ? 'rounded-2xl bg-[#0D0E12] border border-white/[0.08] p-4 space-y-3' : 'space-y-2'}>
              {entry && (
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[14px] font-semibold text-white">
                    {isBook
                      ? 'Your Book Progress'
                      : isManga
                      ? 'Your Reading Progress'
                      : 'Your Watch Progress'}
                  </h2>
                  {detail.status === 'RELEASING' && (
                    <span className="text-[11px] font-medium text-amber-300/90">
                      Ongoing
                    </span>
                  )}
                </div>
              )}

              {/* Compact Status Dropdown Pill + Inline Quick Actions */}
              {(() => {
                const isUnreleased = isStrictlyUnreleasedMedia(detail);
                const activeOption = statusOptions.find((o) => o.value === entry?.status);
                const activeLabel = activeOption
                  ? activeOption.value === 'watch_later'
                    ? 'Later'
                    : activeOption.label
                  : 'Add to List';
                const statusDotClass = (value?: string) => {
                  switch (value) {
                    case 'watching':
                      return 'bg-sky-400';
                    case 'watch_later':
                      return 'bg-amber-400';
                    case 'completed':
                      return 'bg-emerald-400';
                    case 'dropped':
                      return 'bg-rose-400';
                    default:
                      return 'bg-slate-400/70';
                  }
                };
                const statusPillClass = (value?: string) => {
                  switch (value) {
                    case 'watching':
                      return 'bg-sky-500/14 hover:bg-sky-500/22 border-sky-400/35 text-sky-200';
                    case 'watch_later':
                      return 'bg-amber-500/14 hover:bg-amber-500/22 border-amber-400/35 text-amber-200';
                    case 'completed':
                      return 'bg-emerald-500/14 hover:bg-emerald-500/22 border-emerald-400/35 text-emerald-200';
                    case 'dropped':
                      return 'bg-rose-500/14 hover:bg-rose-500/22 border-rose-400/35 text-rose-200';
                    default:
                      return 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-slate-200';
                  }
                };
                const statusRowActiveClass = (value?: string) => {
                  switch (value) {
                    case 'watching':
                      return 'bg-sky-500/16 text-sky-100';
                    case 'watch_later':
                      return 'bg-amber-500/16 text-amber-100';
                    case 'completed':
                      return 'bg-emerald-500/16 text-emerald-100';
                    case 'dropped':
                      return 'bg-rose-500/16 text-rose-100';
                    default:
                      return 'bg-white/[0.08] text-white';
                  }
                };
                const statusCheckClass = (value: string) => {
                  switch (value) {
                    case 'watching':
                      return 'text-sky-400';
                    case 'watch_later':
                      return 'text-amber-400';
                    case 'completed':
                      return 'text-emerald-400';
                    case 'dropped':
                      return 'text-rose-400';
                    default:
                      return 'text-white';
                  }
                };
                const renderStatusOptionIcon = (value: string) => {
                  switch (value) {
                    case 'watching':
                      return isManga || isBook ? (
                        <Eye className="w-[15px] h-[15px]" />
                      ) : (
                        <Play className="w-[15px] h-[15px] fill-current" />
                      );
                    case 'watch_later':
                      return <Bookmark className="w-[15px] h-[15px]" />;
                    case 'completed':
                      return <CheckCircle2 className="w-[15px] h-[15px]" />;
                    case 'dropped':
                      return <XCircle className="w-[15px] h-[15px]" />;
                    default:
                      return <Bookmark className="w-[15px] h-[15px]" />;
                  }
                };
                const statusIconColorClass = (value: string, locked: boolean) => {
                  if (locked) return 'text-zinc-500';
                  switch (value) {
                    case 'watching':
                      return 'text-sky-400';
                    case 'watch_later':
                      return 'text-amber-400';
                    case 'completed':
                      return 'text-emerald-400';
                    case 'dropped':
                      return 'text-rose-400';
                    default:
                      return 'text-zinc-400';
                  }
                };
                const hasCatchUpBtn = !isBook && detail.format !== 'MOVIE' && currentProgress > 0;
                const hasCustomListBtn = Boolean(user);
                const hasShareCardBtn = entry?.status === 'completed';
                const hasLeadingActions = hasCatchUpBtn || hasCustomListBtn || hasShareCardBtn;
                const alignStatusLeft = !entry && !hasLeadingActions;
                const statusPopoverPortal =
                  statusMenuOpen &&
                  statusPopoverPos &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <>
                      <div
                        aria-hidden="true"
                        onClick={() => setStatusMenuOpen(false)}
                        className="liquid-glass-scrim fixed inset-0 z-[149]"
                      />
                      <div
                        role="menu"
                        aria-label="Update status"
                        data-testid="watch-status-popover"
                        data-ryu-hide="true"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          top: statusPopoverPos.top,
                          bottom: statusPopoverPos.bottom,
                          left: statusPopoverPos.left,
                          right: statusPopoverPos.right,
                        }}
                        className={`liquid-glass-surface fixed z-[150] w-[216px] rounded-2xl p-1.5 ${statusPopoverPos.originClass}`}
                      >
                        {isUnreleased && (
                          <p className="px-3 pt-1 pb-1.5 text-[10px] text-amber-300/90 leading-tight border-b border-white/[0.08] mb-1">
                            Upcoming · locked
                          </p>
                        )}

                        <div className="space-y-0.5">
                          {statusOptions.map((opt) => {
                            const active = entry?.status === opt.value;
                            const lockedUnreleased =
                              isUnreleased &&
                              (opt.value === 'watching' ||
                                opt.value === 'completed' ||
                                opt.value === 'dropped');
                            const lockedReleasing =
                              opt.value === 'completed' && detail.status === 'RELEASING';
                            const isLocked = lockedUnreleased || lockedReleasing;
                            const shortLabel = opt.value === 'watch_later' ? 'Later' : opt.label;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                disabled={isLocked}
                                onClick={() => {
                                  if (isLocked) return;
                                  setStatusMenuOpen(false);
                                  void handleStatusChange(opt.value);
                                }}
                                className={`w-full min-h-[38px] px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                                  active
                                    ? statusRowActiveClass(opt.value)
                                    : isLocked
                                    ? 'opacity-50 cursor-not-allowed'
                                    : 'hover:bg-white/[0.06] cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span
                                    className={`shrink-0 ${statusIconColorClass(
                                      opt.value,
                                      isLocked
                                    )}`}
                                  >
                                    {renderStatusOptionIcon(opt.value)}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className={`text-[13px] font-medium leading-tight truncate ${
                                        isLocked ? 'text-zinc-400' : 'text-white'
                                      }`}
                                    >
                                      {shortLabel}
                                    </div>
                                    {lockedReleasing && (
                                      <div className="text-[10px] text-zinc-400 leading-tight mt-0.5 truncate">
                                        Ongoing · locked
                                      </div>
                                    )}
                                  </div>
                                </div>
                                {isLocked ? (
                                  <Lock className="w-3 h-3 shrink-0 text-zinc-500" />
                                ) : active ? (
                                  <Check
                                    className={`w-3.5 h-3.5 shrink-0 ${statusCheckClass(opt.value)}`}
                                  />
                                ) : null}
                              </button>
                            );
                          })}

                          {entry && (
                            <>
                              <div role="separator" className="my-1 border-t border-white/[0.08]" />
                              <HoldToDeleteButton
                                role="menuitem"
                                title="Press and hold to remove from your list"
                                ariaLabel="Hold to remove from list"
                                onConfirm={() => {
                                  setStatusMenuOpen(false);
                                  void removeFromWatchlist(trackedEntryId);
                                }}
                                className="w-full min-h-[38px] px-3 py-2 rounded-lg text-left flex items-center gap-2 text-[13px] font-medium text-rose-300 hover:bg-rose-500/12 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Hold to Remove</span>
                              </HoldToDeleteButton>
                            </>
                          )}
                        </div>
                      </div>
                    </>,
                    document.body
                  );

                if (!entry) {
                  return (
                    <>
                      <div className="flex items-center gap-2">
                        <div ref={statusMenuRef} className="relative flex-1 min-w-0">
                          <button
                            ref={statusMenuTriggerRef}
                            type="button"
                            data-testid="watch-status-pill-btn"
                            data-align-side="left"
                            aria-haspopup="menu"
                            aria-expanded={statusMenuOpen}
                            onClick={() => setStatusMenuOpen((v) => !v)}
                            className="w-full h-[40px] px-3 rounded-xl bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] shadow-[0_6px_18px_-8px_var(--rx-accent-glow)] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>Add to List</span>
                          </button>
                          {statusPopoverPortal}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleStatusChange('watch_later')}
                          className="h-[40px] px-3 rounded-xl bg-[#0D0E12] hover:bg-[#14161D] border border-white/[0.1] text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-colors cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span>Watch Later</span>
                        </button>

                        <LiquidHeartButton
                          active={isFavoriteTitle}
                          onToggle={() => void handleToggleFavorite()}
                          ariaLabel={isFavoriteTitle ? 'Remove from Favorites' : 'Add to Favorites'}
                          sizeClass="w-[17px] h-[17px]"
                          className={`h-[40px] w-[40px] rounded-xl border shrink-0 transition-colors ${
                            isFavoriteTitle
                              ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                              : 'bg-[#0D0E12] hover:bg-[#14161D] border-white/[0.1] text-zinc-300'
                          }`}
                        />

                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (!user) {
                                requestSignIn('Sign in to organize titles into custom lists.');
                                return;
                              }
                              setCustomListPickerOpen((v) => !v);
                            }}
                            aria-label="Add to custom list"
                            className="h-[40px] px-3 rounded-xl bg-[#0D0E12] hover:bg-[#14161D] border border-white/[0.1] text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 active:scale-[0.98] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="hidden sm:inline">Custom List</span>
                          </button>
                          {customListPickerOpen && user && (
                            <div className="absolute right-0 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-[#14141B] border border-white/[0.12] p-1.5 shadow-2xl z-30 space-y-0.5">
                              {customLists.filter((l) => l.uid === user.uid).length === 0 ? (
                                <p className="text-[11px] text-zinc-400 p-2">
                                  Create a custom folder in My Lists first.
                                </p>
                              ) : (
                                customLists
                                  .filter((l) => l.uid === user.uid)
                                  .map((list) => {
                                    const savedInList = list.anilistIds.includes(trackedEntryId);
                                    return (
                                      <button
                                        key={list.id}
                                        type="button"
                                        onClick={() => void toggleItemInCustomList(list.id, trackedEntryId)}
                                        className="w-full px-2.5 py-2 rounded-lg hover:bg-white/[0.06] flex items-center justify-between gap-2 text-xs text-left text-white"
                                      >
                                        <span className="truncate">
                                          {list.emoji} {list.name}
                                        </span>
                                        {savedInList && (
                                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      {isUnreleased && (
                        <p className="text-[11px] text-amber-300/90 px-0.5">
                          Upcoming title — saves to Watch Later until premiere.
                        </p>
                      )}
                    </>
                  );
                }

                return (
                  <>
                    {/* Top Row: Status dropdown left + Stepper right */}
                    <div className="flex items-center justify-between gap-2">
                      <div ref={statusMenuRef} className="relative">
                        <button
                          ref={statusMenuTriggerRef}
                          type="button"
                          data-testid="watch-status-pill-btn"
                          data-align-side="left"
                          aria-haspopup="menu"
                          aria-expanded={statusMenuOpen}
                          onClick={() => setStatusMenuOpen((v) => !v)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border cursor-pointer ${statusPillClass(entry?.status)}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass(entry?.status)}`}
                          />
                          <span>{activeLabel}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 opacity-80 transition-transform ${
                              statusMenuOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {statusPopoverPortal}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <LiquidHeartButton
                          active={isFavoriteTitle}
                          onToggle={() => void handleToggleFavorite()}
                          ariaLabel={isFavoriteTitle ? 'Remove from Favorites' : 'Add to Favorites'}
                          sizeClass="w-[16px] h-[16px]"
                          className={`min-h-[34px] min-w-[34px] rounded-xl border shrink-0 transition-colors ${
                            isFavoriteTitle
                              ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.08] text-zinc-300'
                          }`}
                        />
                        <button
                          type="button"
                          disabled={isUnreleased || currentProgress <= 0}
                          onClick={() => void handleProgressDelta(-1)}
                          className="min-h-[34px] min-w-[34px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white font-mono text-sm flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                          aria-label="Decrease progress"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          disabled={
                            isUnreleased ||
                            isProgressIncrementDisabled({
                              mediaStatus: detail.status,
                              currentProgress,
                              totalUnits: totalCount ?? resolvedTotalCount,
                              availableCap,
                              format: detail.format,
                            })
                          }
                          onClick={() => void handleProgressDelta(1)}
                          className="min-h-[34px] px-3.5 rounded-xl bg-white hover:bg-zinc-200 text-[#08080A] font-semibold text-xs flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <span>
                            {isBook
                              ? '+1 Pg'
                              : isManga
                              ? '+1 Ch'
                              : detail.format === 'MOVIE'
                              ? (totalCount ?? 1) > 1
                                ? entry?.status === 'completed' || currentProgress >= (totalCount ?? 1)
                                  ? 'Watched'
                                  : '+1 Part'
                                : entry?.status === 'completed' || currentProgress >= 1
                                ? 'Watched'
                                : 'Mark Watched'
                              : '+1 Ep'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {isUnreleased && (
                      <p className="text-[11px] text-amber-300/90">
                        Upcoming title — stays in Later until it premieres.
                      </p>
                    )}

                    {/* Integrated Progress Bar + Tappable Inline Episode Editor + - / +1 Controls */}
                    <div className="flex items-center gap-3 pt-2.5 border-t border-white/[0.08]">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                          <span className="text-slate-400 shrink-0 whitespace-nowrap">
                            {isBook
                              ? 'Pages Read'
                              : isManga
                              ? 'Chapters Read'
                              : detail.format === 'MOVIE'
                              ? 'Movie Progress'
                              : 'Progress'}
                          </span>

                          {!isUnreleased && detail.format !== 'MOVIE' && editingInlineProgress ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSetWatchedUpTo(watchedUpToDraft);
                                setEditingInlineProgress(false);
                              }}
                              className="inline-flex items-center gap-1 shrink-0"
                            >
                              <input
                                type="number"
                                min={0}
                                max={
                                  detail.status === 'RELEASING'
                                    ? 20000
                                    : availableCap ?? totalCount ?? 5000
                                }
                                value={watchedUpToDraft}
                                autoFocus
                                onChange={(e) =>
                                  setWatchedUpToDraft(Math.max(0, Number(e.target.value) || 0))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    setEditingInlineProgress(false);
                                  }
                                }}
                                aria-label={isManga ? 'Set chapters read' : 'Set episodes watched'}
                                className="w-14 h-6 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-accent)] px-1.5 text-xs font-mono text-white text-center focus:outline-none"
                              />
                              <button
                                type="submit"
                                aria-label="Apply progress"
                                className="h-6 px-1.5 rounded-md bg-[var(--rx-accent)] text-white text-[10px] font-bold flex items-center gap-0.5"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              disabled={isUnreleased || detail.format === 'MOVIE'}
                              onClick={() => {
                                if (isUnreleased || detail.format === 'MOVIE') return;
                                setWatchedUpToDraft(currentProgress);
                                setEditingInlineProgress(true);
                              }}
                              title={
                                isUnreleased
                                  ? 'Upcoming title — progress unlocks on premiere'
                                  : detail.format === 'MOVIE'
                                  ? undefined
                                  : 'Tap to type episode count'
                              }
                              className={`font-mono text-white font-semibold shrink-0 inline-flex items-center gap-1 whitespace-nowrap ${
                                !isUnreleased && detail.format !== 'MOVIE'
                                  ? 'hover:text-[var(--rx-accent-text)] cursor-pointer'
                                  : 'disabled:opacity-60'
                              }`}
                            >
                              {!isManga && detail.format === 'MOVIE' && (totalCount ?? 1) <= 1 ? (
                                <span
                                  className={
                                    currentProgress >= 1 || entry?.status === 'completed'
                                      ? 'text-emerald-400'
                                      : 'text-slate-300'
                                  }
                                >
                                  {currentProgress >= 1 || entry?.status === 'completed' ? 'Watched' : 'Unwatched'}
                                </span>
                              ) : totalCount ? (
                                <>
                                  {entry?.status === 'completed' ? totalCount : currentProgress} /{' '}
                                  {detail.status === 'RELEASING' ? `${totalCount}+` : totalCount}{' '}
                                  {!isManga && detail.format === 'MOVIE' ? 'Parts' : unitLabel}
                                </>
                              ) : detail.status === 'RELEASING' ? (
                                <>
                                  {currentProgress} {unitLabel} · Ongoing
                                </>
                              ) : (
                                <>
                                  {currentProgress} {unitLabel}
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              entry?.status === 'completed'
                                ? 'bg-emerald-500'
                                : 'bg-[var(--rx-accent)]'
                            }`}
                            style={{
                              width: `${progressPct}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Soft-fill Quick Action Micro-Pills */}
                    {(hasCatchUpBtn || user || entry?.status === 'completed') && (
                      <div className="pt-2.5 border-t border-white/[0.08] flex items-center gap-2 flex-wrap">
                        {hasCatchUpBtn && (
                          <button
                            type="button"
                            disabled={catchUpLoading}
                            onClick={() => void handleCatchMeUp()}
                            className="bg-white/[0.06] hover:bg-white/[0.11] active:scale-[0.97] rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/85 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                          >
                            {catchUpLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-white/75" />
                            )}
                            <span>Catch Me Up</span>
                          </button>
                        )}
                        {user && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setCustomListPickerOpen((v) => !v)}
                              className="bg-white/[0.06] hover:bg-white/[0.11] active:scale-[0.97] rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/85 hover:text-white inline-flex items-center gap-1.5 transition-all cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-white/75" />
                              <span>Custom List</span>
                            </button>
                            {customListPickerOpen && (
                              <div className="absolute left-0 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-[#14141B] border border-white/[0.12] p-1.5 shadow-2xl z-30 space-y-0.5">
                                {customLists.filter((l) => l.uid === user.uid).length === 0 ? (
                                  <p className="text-[11px] text-zinc-400 p-2">
                                    Create a custom folder in My Lists first.
                                  </p>
                                ) : (
                                  customLists
                                    .filter((l) => l.uid === user.uid)
                                    .map((list) => {
                                      const savedInList = list.anilistIds.includes(trackedEntryId);
                                      return (
                                        <button
                                          key={list.id}
                                          type="button"
                                          onClick={() => void toggleItemInCustomList(list.id, trackedEntryId)}
                                          className="w-full px-2.5 py-2 rounded-lg hover:bg-white/[0.06] flex items-center justify-between gap-2 text-xs text-left text-white"
                                        >
                                          <span className="truncate">
                                            {list.emoji} {list.name}
                                          </span>
                                          {savedInList && (
                                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        {entry?.status === 'completed' && (
                          <button
                            type="button"
                            disabled={sharingCard}
                            onClick={() => {
                              const reqAnimeId = detail.id;
                              setSharingCard(true);
                              void import('../services/shareCard')
                                .then(({generateCompletionShareCardBlob}) =>
                                  generateCompletionShareCardBlob({
                                    title: displayTitle,
                                    formatLabel: isBook
                                      ? 'Book'
                                      : isManga
                                      ? getOriginLabel(detail.countryOfOrigin, detail.format)
                                      : detail.format?.replace('_', ' ') || 'Anime',
                                    progressText: totalCount
                                      ? `${currentProgress} / ${totalCount} ${unitLabel}`
                                      : `${currentProgress} ${unitLabel}`,
                                    rating: entry.rating,
                                    genres: detail.genres,
                                    coverImage: coverSrc || undefined,
                                    userName:
                                      currentUserProfile.displayName || user?.displayName || 'Hunter',
                                    rankTitle: getLevelTitle(computeLifetimeLevel(xpStats.lifetimeXP).level).title,
                                  }).then((blob) => {
                                    if (!mountedRef.current || activeAnimeIdRef.current !== reqAnimeId) {
                                      return;
                                    }
                                    setCompletionCardPreview({
                                      blob,
                                      fileName: `${displayTitle}-completed-ryuxy.png`,
                                      title: `${displayTitle} — Completed on Ryuxy`,
                                      shareText: `Completed ${displayTitle} on Ryuxy!`,
                                    });
                                  })
                                )
                                .catch(() => undefined)
                                .finally(() => {
                                  if (mountedRef.current && activeAnimeIdRef.current === reqAnimeId) {
                                    setSharingCard(false);
                                  }
                                });
                            }}
                            className="bg-white/[0.06] hover:bg-white/[0.11] active:scale-[0.97] rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/85 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50 transition-all cursor-pointer"
                          >
                            {sharingCard ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5" />
                            )}
                            <span>Share Card</span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}

              {catchUpError && <p className="text-xs text-rose-300">{catchUpError}</p>}

              {catchUpResult && (
                <div className="rx-glass-card rounded-2xl p-4 space-y-2 border-[var(--rx-accent)]/35">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--rx-accent-text)]">
                      ✨ Spoiler-Free Recap (Up to {isManga ? 'Ch' : 'Ep'}{' '}
                      {catchUpResult.episodeLimit})
                    </span>
                    <button
                      type="button"
                      onClick={() => setCatchUpResult(null)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {catchUpResult.summary}
                  </p>
                  {catchUpResult.keyPoints.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                      {catchUpResult.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                  )}
                  {catchUpResult.whereWeLeftOff && (
                    <div className="text-xs font-medium text-emerald-300 pt-1">
                      Where you left off: {catchUpResult.whereWeLeftOff}
                    </div>
                  )}
                </div>
              )}

              {/* Flat Hairline Accordions: Rating & Notes expands ABOVE Episode Journal */}
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {nextFranchiseSequel && (
                  <button
                    type="button"
                    onClick={() => onNavigateAnime(nextFranchiseSequel.id)}
                    className="w-full py-2.5 text-left text-[13px] font-medium text-white flex items-center justify-between gap-2 hover:text-[var(--rx-accent-text)] transition-colors"
                  >
                    <span className="truncate">
                      Next in Franchise · {nextFranchiseSequel.title}
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  </button>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => setShowReviewPanel((v) => !v)}
                    className="w-full py-2.5 text-left text-[13px] font-medium text-zinc-200 hover:text-white flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">
                        {entry?.rating
                          ? `Rating & Notes · ${entry.rating}/10`
                          : 'Rating & Notes'}
                      </span>
                    </span>
                    {showReviewPanel ? (
                      <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                    )}
                  </button>

                  {showReviewPanel && (
                    <div className="space-y-3 pt-2 pb-3.5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Star className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-xs text-[var(--rx-text-muted)]">
                              Your Rating{ratingInput ? `: ${ratingInput}/10` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMustWatchInput((v) => !v)}
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              mustWatchInput
                                ? 'bg-[var(--rx-secondary-soft)] text-[var(--rx-secondary-text)]'
                                : 'bg-white/[0.06] hover:bg-white/[0.11] text-[var(--rx-text-muted)] hover:text-white'
                            }`}
                          >
                            <Flame className="w-3 h-3" />
                            <span>{isManga ? 'Must Read' : 'Must Watch'}</span>
                          </button>
                        </div>

                        <div
                          role="radiogroup"
                          aria-label="Rating out of 10"
                          className="grid grid-cols-10 gap-1"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                            const active = ratingInput === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                aria-label={`Rate ${n} out of 10`}
                                onClick={() => setRatingInput((prev) => (prev === n ? null : n))}
                                className={`h-8 rounded-lg text-xs font-mono font-semibold transition-all active:scale-95 cursor-pointer ${
                                  active
                                    ? 'bg-[#F1F5F9] text-[#08080A]'
                                    : 'bg-white/[0.055] hover:bg-white/[0.12] text-white/75'
                                }`}
                              >
                                {n}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          maxLength={400}
                          placeholder="Add a quick review note..."
                          className="flex-1 min-h-[40px] rounded-xl bg-white/[0.05] px-3 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--rx-accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveReview()}
                          disabled={savingReview}
                          className="rx-pill-cta min-h-[40px] px-4 rounded-xl text-white font-medium text-xs transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          {savingReview ? 'Saving...' : 'Save & Share'}
                        </button>
                      </div>

                      {savedBanner && (
                        <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{savedBanner}</span>
                        </p>
                      )}

                      {/* Custom Personal Tags */}
                      <div className="pt-2.5 border-t border-white/[0.06] space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--rx-text-muted)]">
                          <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                          <span>Personal Mini-List Tags</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {filterVisibleCustomTags(entry?.customTags).map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] text-xs text-[var(--rx-text)]"
                            >
                              <span>{tag}</span>
                              <button
                                type="button"
                                onClick={() => void handleRemoveTag(tag)}
                                aria-label={`Remove tag ${tag}`}
                                className="text-[var(--rx-text-muted)] hover:text-rose-400"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleAddTag(newTagInput);
                            }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={newTagInput}
                              onChange={(e) => setNewTagInput(e.target.value)}
                              placeholder="+ Add tag..."
                              maxLength={32}
                              className="w-32 min-h-[30px] rounded-lg bg-white/[0.05] px-2.5 text-xs text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--rx-accent)]"
                            />
                            {newTagInput.trim() && (
                              <button
                                type="submit"
                                className="min-h-[30px] px-2.5 rounded-lg bg-[var(--rx-accent)] text-white text-xs font-semibold"
                              >
                                Add
                              </button>
                            )}
                          </form>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_PERSONAL_TAGS.filter((t) => !(entry?.customTags ?? []).includes(t)).map(
                            (sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => void handleAddTag(sug)}
                                className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] text-[11px] text-[var(--rx-text-muted)] hover:text-white transition-colors"
                              >
                                + {sug}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setJournalOpen((v) => !v)}
                    className="w-full py-2.5 text-left text-[13px] font-medium text-zinc-200 hover:text-white flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <Pencil className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        {isManga ? 'Chapter Journal' : 'Episode Journal'}
                        {(entry?.episodeJournal?.length ?? 0) > 0
                          ? ` (${entry!.episodeJournal!.length})`
                          : ''}
                      </span>
                    </span>
                    {journalOpen ? (
                      <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                    )}
                  </button>

                  {journalOpen && (
                    <div className="space-y-2.5 pt-2 pb-3">
                      <form
                        onSubmit={(e) => void handleSaveJournalNote(e)}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    <input
                      type="number"
                      min={1}
                      max={20000}
                      value={journalEpDraft}
                      onChange={(e) => setJournalEpDraft(Math.max(1, Number(e.target.value) || 1))}
                      aria-label={isManga ? 'Chapter number' : 'Episode number'}
                      className="w-16 min-h-[34px] rounded-xl bg-white/[0.05] px-2 text-xs font-mono text-white text-center focus:outline-none focus:ring-1 focus:ring-[var(--rx-accent)]"
                    />
                    <input
                      type="text"
                      value={journalTextDraft}
                      onChange={(e) => setJournalTextDraft(e.target.value)}
                      maxLength={300}
                      placeholder={`Quick thought on ${isManga ? 'Ch' : 'Ep'} ${journalEpDraft}...`}
                      className="flex-1 min-w-[160px] min-h-[34px] rounded-xl bg-white/[0.05] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[var(--rx-accent)]"
                    />
                    <button
                      type="submit"
                      disabled={savingJournal || !journalTextDraft.trim()}
                      className="rx-pill-cta min-h-[34px] px-3.5 rounded-xl text-xs font-semibold text-white disabled:opacity-50 shrink-0"
                    >
                      {savingJournal ? 'Saving...' : 'Add Note'}
                    </button>
                  </form>

                  {(entry?.episodeJournal?.length ?? 0) > 0 && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {entry!.episodeJournal!.map((jn, idx) => (
                        <div
                          key={`${jn.ep}-${jn.updatedAt}-${idx}`}
                          className="flex items-start justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-mono font-bold text-[var(--rx-accent-text)] mr-1.5">
                              {isManga ? 'Ch' : 'Ep'} {jn.ep}:
                            </span>
                            <span className="text-slate-200 break-words">{jn.text}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemoveJournalNote(jn)}
                            aria-label="Delete journal note"
                            className="text-slate-400 hover:text-rose-400 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  </div>
                )}
                </div>
              </div>
            </section>
          )}

          {/* Book & Light Novel Reader OR Manga Reader OR Watch & Stream Launcher */}
          {detail && isBook ? (
            <section
              ref={launcherSectionRef}
              className="scroll-mt-24 border-t border-white/[0.06] pt-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-semibold text-white">
                      Book &amp; Light Novel Reader
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[10px] font-bold uppercase text-[var(--rx-accent-text)]">
                      {offlineBookRecord?.format || bookCatalogItem?.format || 'EPUB'}
                    </span>
                    {offlineBookRecord && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-[10px] font-semibold text-emerald-300">
                        Offline Ready
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {currentProgress > 0
                      ? `Currently at Page ${currentProgress}${
                          offlineBookRecord?.totalPages || bookCatalogItem?.pageCount
                            ? ` / ${offlineBookRecord?.totalPages || bookCatalogItem?.pageCount}`
                            : ''
                        }`
                      : 'Read online via proxy or attach a local .epub / .pdf file for offline storage.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(offlineBookRecord || bookCatalogItem?.epubUrl || bookCatalogItem?.pdfUrl) && (
                    <button
                      type="button"
                      onClick={() => setBookReaderOpen(true)}
                      className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{currentProgress > 0 ? 'Continue Reading' : 'Read Now'}</span>
                    </button>
                  )}

                  <label className="min-h-[38px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                    {attachingBook ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--rx-accent-bright)]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                    )}
                    <span>
                      {attachingBook
                        ? 'Importing...'
                        : offlineBookRecord
                        ? 'Replace Local File'
                        : 'Attach .epub / .pdf'}
                    </span>
                    <input
                      type="file"
                      accept=".epub,.pdf,application/epub+zip,application/pdf"
                      className="sr-only"
                      disabled={attachingBook}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleAttachBookFile(f);
                      }}
                    />
                  </label>
                </div>
              </div>
            </section>
          ) : detail && isManga ? (
            <section
              ref={launcherSectionRef}
              className="scroll-mt-24 border-t border-white/[0.06] pt-5 space-y-4"
            >
              {/* Built-in Chapter Reader Section */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-semibold text-white">
                        Read Inside App
                      </h2>
                      {chapters.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 text-[11px] font-semibold text-[var(--rx-accent-text)]">
                          {SOURCE_LABEL_MAP[resolvedMangaSource] || 'In-App'}
                        </span>
                      )}
                      {offlineChapterIds.size > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">
                          {offlineChapterIds.size} Offline
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      Multi-source In-App reader with offline download &amp; chapter sync
                    </p>
                  </div>
                  <div className="w-full overflow-x-auto no-scrollbar pb-0.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSourceId('auto_multi')}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                          selectedSourceId === 'auto_multi'
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        Auto
                      </button>
                      {sourceAvailability?.mangadex !== false && (
                        <button
                          type="button"
                          onClick={() => setSelectedSourceId('mangadex_only')}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                            selectedSourceId === 'mangadex_only'
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          MangaDex
                        </button>
                      )}
                      {sourceAvailability?.comick !== false && (
                        <button
                          type="button"
                          onClick={() => setSelectedSourceId('comick_only')}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                            selectedSourceId === 'comick_only'
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          ComicK
                        </button>
                      )}
                      {sourceAvailability?.weebcentral !== false && (
                        <button
                          type="button"
                          onClick={() => setSelectedSourceId('weebcentral_only')}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                            selectedSourceId === 'weebcentral_only'
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          WeebCentral
                        </button>
                      )}
                      {suwayomiSources.map((src) => {
                        const suwId = `suwayomi:${src.id}`;
                        return (
                          <button
                            key={suwId}
                            type="button"
                            onClick={() => setSelectedSourceId(suwId)}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                              selectedSourceId === suwId
                                ? 'rx-pill-cta border-transparent text-white'
                                : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {src.displayName}
                          </button>
                        );
                      })}
                      {compatibleMangaExtensions
                        .filter((e) => e.id !== 'comick' && e.id !== 'weebcentral')
                        .map((ext) => (
                          <button
                            key={ext.id}
                            type="button"
                            onClick={() => setSelectedSourceId(ext.id)}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-colors ${
                              selectedSourceId === ext.id
                                ? 'rx-pill-cta border-transparent text-white'
                                : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {ext.name}
                          </button>
                        ))}
                    </div>
                  </div>
                </div>

                {/* In-App Chapter Controls: Sort, Volume Filter, Batch Download */}
                {chapters.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setChapterSortAsc((v) => !v);
                          setChapterChunkPage(0);
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-surface)] border border-white/10 text-xs font-semibold text-slate-200 hover:border-[var(--rx-accent)]"
                      >
                        {chapterSortAsc ? 'Sort: Ch 1 → Latest' : 'Sort: Latest → Ch 1'}
                      </button>
                      {availableVolumes.length > 0 && (
                        <select
                          value={chapterVolumeFilter}
                          onChange={(e) => {
                            setChapterVolumeFilter(e.target.value);
                            setChapterChunkPage(0);
                          }}
                          aria-label="Filter by volume"
                          className="min-h-[32px] rounded-lg bg-[var(--rx-surface)] border border-white/10 px-2.5 text-xs text-slate-200"
                        >
                          <option value="all">All Volumes ({chapters.length})</option>
                          {availableVolumes.map((vol) => (
                            <option key={vol} value={vol}>
                              Vol. {vol}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {batchDownloadProgress ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-mono">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            Downloading {batchDownloadProgress.rangeLabel}... ({batchDownloadProgress.done}/{batchDownloadProgress.total})
                          </span>
                        </span>
                      ) : nextBatchChapters.length > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleBatchDownload('next10')}
                            className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                            <span>Download {nextBatchLabel}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleBatchDownload('all')}
                            className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Download All</span>
                          </button>
                        </>
                      ) : (
                        <span className="min-h-[32px] px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>✓ Downloaded</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {loadingChapters ? (
                  <div className="py-4 flex items-center">
                    <RyuxyLoader variant="compact" caption={`Searching sources for ${title}…`} />
                  </div>
                ) : filteredAndSortedChapters.length === 0 ? (
                  <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-slate-400">
                      {chapterTimedOut
                        ? 'Source lookup timed out after 20s. Try another source above or open in WebView.'
                        : 'No readable English chapters matched automatically for this title. Try switching source above or browse externally.'}
                    </p>
                    {chaptersFallbackUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          void recordLastUsedSite(detail, 'Reader Browser', chaptersFallbackUrl);
                          void openExternalReaderUrl(chaptersFallbackUrl);
                        }}
                        className="min-h-[38px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in Reader Browser</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredAndSortedChapters.length > CHUNK_SIZE && (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                        {Array.from({length: totalChapterChunks}).map((_, cIdx) => {
                          const start = cIdx * CHUNK_SIZE + 1;
                          const end = Math.min(
                            filteredAndSortedChapters.length,
                            (cIdx + 1) * CHUNK_SIZE
                          );
                          return (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => setChapterChunkPage(cIdx)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold shrink-0 transition ${
                                safeChunkPage === cIdx
                                  ? 'bg-[var(--rx-accent)] text-white'
                                  : 'bg-[var(--rx-bg)] text-slate-300 border border-white/10 hover:border-white/25'
                              }`}
                            >
                              {start}–{end}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="border-t border-white/[0.05] divide-y divide-white/[0.05] max-h-80 overflow-y-auto">
                      {pagedChapters.map((ch, localIdx) => {
                        const originalIdx = chapters.findIndex((c) => c.id === ch.id);
                        const chNum = ch.numericChapter ?? localIdx + 1;
                        const isRead =
                          watchedSet.has(Math.round(chNum)) ||
                          (currentProgress > 0 && chNum <= currentProgress);
                        const isOffline = offlineChapterIds.has(ch.id);
                        const isDownloading = Boolean(downloadingChapterIds[ch.id]);
                        return (
                          <div
                            key={ch.id}
                            className="w-full px-1 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                void recordLastUsedSite(
                                  detail,
                                  ch.scanlationGroup || 'Ryuxy Reader',
                                  ch.url
                                );
                                setActiveReaderIdx(originalIdx >= 0 ? originalIdx : localIdx);
                              }}
                              className="min-w-0 flex-1 text-left flex items-center gap-2.5"
                            >
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  isRead ? 'bg-zinc-600' : 'bg-[var(--rx-accent-bright)]'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`text-[13px] sm:text-sm font-medium truncate ${
                                    isRead ? 'text-zinc-500' : 'text-zinc-100'
                                  }`}
                                >
                                  {ch.label}
                                </div>
                                <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                                  {ch.scanlationGroup || 'MangaDex'}
                                  {ch.volume ? ` · Vol ${ch.volume}` : ''}
                                  {ch.pagesCount ? ` · ${ch.pagesCount} pages` : ''}
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isDownloading || isOffline}
                                onClick={() => void handleDownloadChapter(ch)}
                                title={isOffline ? 'Saved Offline' : 'Download Offline'}
                                aria-label={isOffline ? 'Saved Offline' : 'Download Chapter'}
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                                  isOffline
                                    ? 'text-emerald-400'
                                    : 'hover:bg-white/[0.07] text-zinc-400 hover:text-white'
                                }`}
                              >
                                {isDownloading ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isOffline ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void recordLastUsedSite(
                                    detail,
                                    ch.scanlationGroup || 'Ryuxy Reader',
                                    ch.url
                                  );
                                  setActiveReaderIdx(originalIdx >= 0 ? originalIdx : localIdx);
                                }}
                                className={`text-[11.5px] font-medium px-2 py-1 rounded-full transition-colors shrink-0 ${
                                  isRead
                                    ? 'text-zinc-500 hover:text-zinc-300'
                                    : 'text-zinc-200 hover:text-white'
                                }`}
                              >
                                {isRead ? 'Read' : 'Open'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* External Reader Extensions */}
              <div className="pt-4 border-t border-white/8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      External Reader Extensions
                    </h3>
                    <p className="text-xs text-slate-400">
                      Open {title} across your enabled reader sites
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(title, 'title')}
                    className="min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                  >
                    {copiedKey === 'title' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'title' ? 'Title Copied' : 'Copy Title'}</span>
                  </button>
                </div>

                {compatibleMangaExtensions.length === 0 ? (
                  <div className="py-2 text-xs text-slate-400">
                    No compatible reader extensions are enabled for this format. Enable or add sources in Manga → Extensions or Profile → Extensions.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {compatibleMangaExtensions.map((ext) => {
                      const url = buildSearchUrl(ext.urlTemplate, title);
                      return (
                        <button
                          type="button"
                          key={ext.id}
                          onClick={() => {
                            void recordLastUsedSite(detail, ext.name, url);
                            void openExternalReaderUrl(url);
                          }}
                          className="min-h-[50px] flex items-center justify-between gap-3 rounded-xl bg-[var(--rx-bg)]/85 hover:bg-[var(--rx-surface-hover)] border border-white/10 hover:border-[var(--rx-accent)]/60 px-4 py-3 text-sm font-medium text-white transition-colors text-left"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <BookOpen className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                            <span className="truncate">Read on {ext.name}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          ) : detail && isStrictlyUnreleasedMedia(detail) ? (
            <section
              ref={launcherSectionRef}
              className="scroll-mt-24 border-t border-white/[0.06] pt-5 flex items-center justify-between gap-3"
            >
              <div className="space-y-0.5">
                <h2 className="font-display text-sm font-semibold text-white">
                  Upcoming · Not Yet Released
                </h2>
                <p className="text-xs text-slate-400">
                  Watch streams and episode drops will unlock once this title premieres.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/35 text-[11px] font-semibold text-violet-300 shrink-0">
                Upcoming
              </span>
            </section>
          ) : detail ? (
            /* Unified Watch & Stream Launcher (Primary Action Card directly below Your Watch Progress) */
            (() => {
              const preferredTrack: AudioTrackOption =
                preferences.defaultAudio === 'eng_dub' || preferences.defaultAudio === 'hindi_dub'
                  ? preferences.defaultAudio
                  : 'sub';
              const baseTrackOrder: AudioTrackOption[] = ['sub', 'eng_dub', 'hindi_dub'];
              const orderedTabTracks: AudioTrackOption[] = isCinema
                ? getOrderedCinemaAudioTabs().map((t) => t.id)
                : [preferredTrack, ...baseTrackOrder.filter((t) => t !== preferredTrack)];
              const mirrorTabs: {track: AudioTrackOption; label: string; count: number}[] =
                orderedTabTracks.map((track) => {
                  const directCount = directLinks.filter((l) =>
                    deriveLinkAudioTracks(l).includes(track)
                  ).length;
                  const siteCount = candidateGlobalSites.filter((s) =>
                    deriveTemplateAudioTracks(s).includes(track)
                  ).length;
                  return {
                    track,
                    label:
                      track === 'hindi_dub'
                        ? 'Hindi'
                        : track === 'eng_dub'
                        ? isCinema
                          ? 'English'
                          : 'Dub'
                        : isCinema
                        ? 'Eng Sub'
                        : 'Sub',
                    count: directCount + siteCount,
                  };
                });

              const activeTabDirect = [...telegramDirectLinks, ...websiteDirectLinks].filter((l) =>
                deriveLinkAudioTracks(l).includes(watchMirrorTab)
              );
              const activeTabSites = candidateGlobalSites.filter((s) =>
                deriveTemplateAudioTracks(s).includes(watchMirrorTab)
              );

              return (
                <section
                  ref={launcherSectionRef}
                  data-testid="watch-stream-launcher"
                  className="scroll-mt-24 rounded-2xl rx-obsidian-stream-card p-4 space-y-3.5"
                >
                  {/* Header: Soft-Fill Play Badge + Watch & Stream + Borderless Copy Title */}
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-white/[0.06] text-white/90 flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </span>
                      <h2 className="font-display text-[14.5px] font-bold text-white truncate">
                        Watch &amp; Stream
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => void copyText(title, 'title')}
                      className="bg-white/[0.06] hover:bg-white/[0.11] text-white/85 hover:text-white min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedKey === 'title' ? (
                        <Check className="w-3 h-3 text-emerald-300" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-80" />
                      )}
                      <span>{copiedKey === 'title' ? 'Copied' : 'Copy Title'}</span>
                    </button>
                  </div>

                  {/* Borderless Unified Segmented Audio Track with Liquid Pill Glide */}
                  <TabPillGlide<AudioTrackOption>
                    ariaLabel="Audio tracks"
                    variant="obsidian"
                    value={watchMirrorTab}
                    onChange={(next) => setWatchMirrorTab(next)}
                    options={mirrorTabs.map((tab) => {
                      const active = watchMirrorTab === tab.track;
                      return {
                        value: tab.track,
                        label: tab.label,
                        badge: (
                          <span
                            className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded-md leading-none ${
                              active
                                ? 'bg-white/[0.10] text-white/90'
                                : 'bg-white/[0.045] text-white/45'
                            }`}
                          >
                            {tab.count}
                          </span>
                        ),
                      };
                    })}
                  />

                  {checkingGlobalSites && activeTabDirect.length === 0 && activeTabSites.length === 0 ? (
                    <div className="rx-obsidian-source-tile rounded-xl p-4 flex items-center justify-center gap-2 text-xs text-white/60">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white/70" />
                      <span>Checking streaming mirrors for {title}...</span>
                    </div>
                  ) : activeTabDirect.length === 0 && activeTabSites.length === 0 ? (
                    <div className="rx-obsidian-source-tile rounded-xl p-4 text-xs text-white/50 text-center">
                      No Telegram drops or mirrors matched for{' '}
                      {watchMirrorTab === 'hindi_dub'
                        ? 'Hindi'
                        : watchMirrorTab === 'eng_dub'
                        ? isCinema
                          ? 'English'
                          : 'Dub'
                        : 'Sub'}{' '}
                      yet. Use Request Link or Submit Link below.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeTabDirect.length > 0 && (
                        <div className="space-y-2">
                          {activeTabDirect.map((link) => {
                            const isTg = link.platformType === 'telegram';
                            const linkCopyKey = `link-${link.id}`;
                            const isCopied = copiedKey === linkCopyKey;
                            const isReported = Boolean(reportedLinks[link.id]);
                            const confirmingDelete = confirmDeleteLinkId === link.id;
                            return (
                              <div
                                key={link.id}
                                className="rx-obsidian-source-tile min-h-[48px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-white transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    void recordLastUsedSite(detail, link.buttonLabel, link.url);
                                    void openExternalReaderUrl(link.url);
                                  }}
                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                                >
                                  <span className="w-7 h-7 rounded-lg bg-white/[0.06] text-white/80 flex items-center justify-center shrink-0">
                                    {isTg ? <Send className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs sm:text-[13px] font-semibold flex items-center gap-1.5 min-w-0 group-hover:opacity-85 transition-opacity">
                                      {linkAvailability[link.id] && (
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            linkAvailability[link.id].available
                                              ? 'bg-emerald-400'
                                              : 'bg-rose-400'
                                          }`}
                                          title={
                                            linkAvailability[link.id].available
                                              ? 'Link reachable'
                                              : 'Link unreachable'
                                          }
                                        />
                                      )}
                                      <span className="min-w-0 flex-1 truncate">{link.buttonLabel}</span>
                                      <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0" />
                                    </div>
                                    {(link.qualityTag || link.notes || isTg || link.exactSeasonOnly) && (
                                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                        {[
                                          link.qualityTag,
                                          link.exactSeasonOnly ? 'This Season Only' : '',
                                          link.notes || (isTg && !link.qualityTag ? 'Telegram Channel' : ''),
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                    )}
                                  </div>
                                </button>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void copyText(link.url, linkCopyKey)}
                                    title="Copy Link"
                                    aria-label={`Copy link for ${link.buttonLabel}`}
                                    className="rx-stream-ghost-icon min-h-[30px] min-w-[30px] rounded-lg text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isReported}
                                    onClick={() => void handleReportDeadLink(link)}
                                    title="Report Dead Link"
                                    aria-label={`Report dead link for ${link.buttonLabel}`}
                                    className={`rx-stream-ghost-icon min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                      isReported
                                        ? 'text-amber-400'
                                        : 'text-zinc-400 hover:text-amber-300'
                                    }`}
                                  >
                                    <Flag className="w-3 h-3" />
                                  </button>
                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingLink(link);
                                          setLinkModalOpen(true);
                                        }}
                                        aria-label={`Edit ${link.buttonLabel}`}
                                        className="rx-stream-ghost-icon min-h-[30px] min-w-[30px] rounded-lg text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (confirmingDelete) {
                                            setConfirmDeleteLinkId(null);
                                            void deleteDirectLink(link.id);
                                          } else {
                                            setConfirmDeleteLinkId(link.id);
                                            if (deleteConfirmTimerRef.current !== null) {
                                              window.clearTimeout(deleteConfirmTimerRef.current);
                                            }
                                            deleteConfirmTimerRef.current = window.setTimeout(() => {
                                              deleteConfirmTimerRef.current = null;
                                              if (mountedRef.current) {
                                                setConfirmDeleteLinkId((curr) =>
                                                  curr === link.id ? null : curr
                                                );
                                              }
                                            }, 3000);
                                          }
                                        }}
                                        aria-label={
                                          confirmingDelete
                                            ? `Confirm delete ${link.buttonLabel}`
                                            : `Delete ${link.buttonLabel}`
                                        }
                                        className={`rx-stream-ghost-icon min-h-[30px] px-1.5 rounded-lg flex items-center justify-center text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                          confirmingDelete
                                            ? 'text-rose-400 bg-rose-500/15'
                                            : 'text-zinc-400 hover:text-rose-400'
                                        }`}
                                      >
                                        {confirmingDelete ? (
                                          <span>Confirm</span>
                                        ) : (
                                          <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {activeTabSites.length > 0 && (
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap pb-0.5 pr-2">
                          {activeTabSites.map((site) => {
                            const url = buildSearchUrl(site.urlTemplate, title);
                            const isVerified = siteAvailability[site.id]?.available === true;
                            return (
                              <div
                                key={site.id}
                                className="rx-stream-site-pill h-9 pl-3.5 pr-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-1 shrink-0 transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    void recordLastUsedSite(detail, site.name, url);
                                    void openExternalReaderUrl(url);
                                  }}
                                  title={
                                    isVerified
                                      ? `${site.name} · Verified match`
                                      : `Search on ${site.name}`
                                  }
                                  className="inline-flex items-center gap-1.5 text-left cursor-pointer group whitespace-nowrap"
                                >
                                  <span className="font-medium text-[12.5px] text-zinc-100 group-hover:text-white transition-colors">
                                    {site.name}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-zinc-500 group-hover:text-zinc-200 shrink-0 transition-colors" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void toggleHiddenStreamSite(site.name)}
                                  title={`Hide ${site.name}`}
                                  aria-label={`Hide ${site.name}`}
                                  className="w-5 h-5 rounded-full text-zinc-600/80 hover:text-zinc-200 hover:bg-white/[0.07] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                >
                                  <EyeOff className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {hiddenStreamSites.length > 0 && (
                    <div className="pt-0.5 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setShowHiddenSitesMenu((v) => !v)}
                        className="text-xs font-medium text-zinc-400 hover:text-white underline underline-offset-2 cursor-pointer"
                      >
                        {hiddenStreamSites.length} hidden site
                        {hiddenStreamSites.length > 1 ? 's' : ''} ·{' '}
                        {showHiddenSitesMenu ? 'Hide' : 'Restore'}
                      </button>
                      {showHiddenSitesMenu && (
                        <div className="flex flex-wrap gap-1.5">
                          {hiddenStreamSites.map((siteName) => (
                            <button
                              key={siteName}
                              type="button"
                              onClick={() => void toggleHiddenStreamSite(siteName)}
                              className="rx-stream-elevated-pill px-2.5 py-1 rounded-lg text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3 h-3 text-emerald-400" />
                              <span>Restore {siteName}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Community Action Footer separated by subtle neutral hairline */}
                  <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLink(null);
                          setLinkModalOpen(true);
                        }}
                        className="bg-white/[0.06] hover:bg-white/[0.10] text-white/90 min-h-[36px] px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Link</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubmitLinkModalOpen(true)}
                        className="bg-white/[0.06] hover:bg-white/[0.10] text-white/90 min-h-[36px] px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          Submit Link{' '}
                          <span className="text-amber-300/90 font-semibold">(+400 XP)</span>
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setRequestOpen((v) => !v)}
                      className={`min-h-[36px] px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                        requestOpen
                          ? 'bg-white/[0.14] text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.10] text-white/90'
                      }`}
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 opacity-80" />
                      <span>Request Link</span>
                    </button>
                  </div>

                  {requestOpen && (
                    <form
                      onSubmit={(e) => void handleSubmitRequest(e)}
                      className="rounded-xl bg-white/[0.04] p-3 space-y-2"
                    >
                      <label className="block text-xs font-medium text-slate-300">
                        What quality / audio track do you want uploaded?
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={requestNote}
                          onChange={(e) => setRequestNote(e.target.value)}
                          maxLength={300}
                          required
                          className="flex-1 min-h-[38px] rounded-xl bg-white/[0.06] px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-[var(--rx-accent)]"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {requestSent ? 'Request Sent' : 'Submit Request'}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              );
            })()
          ) : null}

          {/* Synopsis & Trailer (Spoiler-aware, 3-line crop) */}
          {detail && (
            <section className="border-t border-white/[0.06] pt-5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-white">Synopsis</h2>
                  {preferences.spoilerProtection && entry?.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => setRevealSpoiler((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--rx-accent-text)] hover:text-white"
                    >
                      {revealSpoiler ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!isBook &&
                  !isManga &&
                  detail.trailer?.site === 'youtube' &&
                  isValidYoutubeId(detail.trailer.id) &&
                  !(detail.format !== 'MOVIE' && watchOrderCount < 2) && (
                    <button
                      onClick={() => setShowTrailer((v) => !v)}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        showTrailer
                          ? 'bg-[var(--rx-accent-soft)] ring-1 ring-[var(--rx-accent)]/50 text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.11] text-slate-200'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                      <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                    </button>
                  )}
              </div>

              {showTrailer && isValidYoutubeId(detail.trailer?.id) && (
                <div
                  id="detail-trailer-section"
                  className="aspect-video w-full rounded-2xl overflow-hidden bg-black"
                >
                  <iframe
                    src={`https://www.youtube.com/embed/${encodeURIComponent(detail.trailer.id.trim())}`}
                    title={`${displayTitle} Trailer`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}

              <div className="relative">
                <p
                  onClick={() => {
                    if (blurSynopsis) setRevealSpoiler(true);
                  }}
                  className={`text-sm text-slate-300 leading-relaxed whitespace-pre-line transition-all ${
                    expandSynopsis ? '' : 'line-clamp-3'
                  } ${blurSynopsis ? 'blur-sm select-none cursor-pointer' : ''}`}
                >
                  {stripHtml(detail.description)}
                </p>
                {blurSynopsis && (
                  <button
                    type="button"
                    onClick={() => setRevealSpoiler(true)}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rx-secondary-text)] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Spoiler protection active · Tap to reveal synopsis</span>
                  </button>
                )}
              </div>

              {!blurSynopsis && stripHtml(detail.description).length > 180 && (
                <button
                  type="button"
                  onClick={() => setExpandSynopsis((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rx-accent-bright)] hover:text-[var(--rx-accent-text)]"
                >
                  <span>{expandSynopsis ? 'Less' : 'More'}</span>
                  {expandSynopsis ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </section>
          )}

          {/* Cinema Enrichment Sections directly below Synopsis */}
          {detail && isCinema && (() => {
            const runtimeStr = formatCinemaRuntime(detail.runtimeMinutes);
            const releaseStr = formatCinemaDate(detail.releaseDateFull);
            const directorStr = detail.cinemaCredits?.directorOrCreator || null;
            const studioStr =
              detail.productionStudios && detail.productionStudios.length > 0
                ? detail.productionStudios.slice(0, 2).join(', ')
                : null;
            const certStr = detail.certification || null;
            const budgetStr = formatCompactUsd(detail.budget);
            const revenueStr = formatCompactUsd(detail.revenue);
            const boxOfficeStr =
              budgetStr && revenueStr
                ? `${budgetStr} / ${revenueStr}`
                : revenueStr
                ? `${revenueStr} Box Office`
                : budgetStr
                ? `${budgetStr} Budget`
                : null;

            const infoCards: {
              key: string;
              label: string;
              value: string;
              icon: React.ReactNode;
              onClick?: () => void;
            }[] = [
              runtimeStr
                ? {
                    key: 'runtime',
                    label: detail.format === 'MOVIE' ? 'Runtime' : 'Ep Runtime',
                    value: runtimeStr,
                    icon: <Clock className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />,
                  }
                : null,
              releaseStr
                ? {
                    key: 'release',
                    label: detail.format === 'MOVIE' ? 'Release Date' : 'First Aired',
                    value: releaseStr,
                    icon: <Calendar className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />,
                  }
                : null,
              detail.imdbRating && detail.imdbRating > 0
                ? {
                    key: 'imdbScore',
                    label: 'IMDb Score',
                    value: `${detail.imdbRating.toFixed(1)} / 10`,
                    icon: <Star className="w-3.5 h-3.5 text-amber-400" />,
                  }
                : null,
              studioStr
                ? {
                    key: 'studio',
                    label: detail.format === 'MOVIE' ? 'Studio' : 'Network / Studio',
                    value: studioStr,
                    icon: <Building2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />,
                    onClick: () =>
                      setSpotlightCredit({
                        kind: 'cinema_company',
                        name: detail.productionStudios?.[0] || studioStr,
                        roleLabel: detail.format === 'MOVIE' ? 'Studio' : 'Network / Studio',
                      }),
                  }
                : null,
              certStr
                ? {
                    key: 'cert',
                    label: 'Age Rating',
                    value: certStr,
                    icon: <Shield className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />,
                  }
                : null,
              boxOfficeStr
                ? {
                    key: 'boxoffice',
                    label: budgetStr && revenueStr ? 'Budget / Box Office' : 'Box Office',
                    value: boxOfficeStr,
                    icon: <DollarSign className="w-3.5 h-3.5 text-emerald-400" />,
                  }
                : null,
            ].filter((x): x is NonNullable<typeof x> => Boolean(x));

            const trailerItems =
              detail.cinemaTrailers && detail.cinemaTrailers.length > 0
                ? detail.cinemaTrailers
                : detail.trailer?.site === 'youtube' && detail.trailer.id
                ? [
                    {
                      key: detail.trailer.id,
                      name: 'Official Trailer',
                      type: 'Trailer',
                      thumbnailUrl: `https://i.ytimg.com/vi/${detail.trailer.id}/hqdefault.jpg`,
                    },
                  ]
                : [];

            const castList = detail.cinemaCredits?.cast ?? [];

            const hasCollection = cinemaCollectionParts.length > 1;
            const collectionIds = new Set<number>();
            const collectionTmdbIds = new Set<number>();
            if (hasCollection) {
              for (const part of cinemaCollectionParts) {
                collectionIds.add(part.id);
                if (typeof part.tmdbId === 'number' && part.tmdbId > 0) {
                  collectionTmdbIds.add(part.tmdbId);
                }
              }
            }
            const currentTmdbId =
              typeof detail.tmdbId === 'number' && detail.tmdbId > 0 ? detail.tmdbId : null;

            const mergedSimilarMap = new Map<number, AnimeMedia>();
            const seenSimilarTmdbIds = new Set<number>();
            for (const item of [...(detail.cinemaSimilar ?? []), ...cinemaRelated]) {
              if (!item) continue;
              const itemTmdbId =
                typeof item.tmdbId === 'number' && item.tmdbId > 0 ? item.tmdbId : null;
              if (item.id === detail.id || (currentTmdbId !== null && itemTmdbId === currentTmdbId)) {
                continue;
              }
              if (collectionIds.has(item.id) || (itemTmdbId !== null && collectionTmdbIds.has(itemTmdbId))) {
                continue;
              }
              if (mergedSimilarMap.has(item.id) || (itemTmdbId !== null && seenSimilarTmdbIds.has(itemTmdbId))) {
                continue;
              }
              mergedSimilarMap.set(item.id, item);
              if (itemTmdbId !== null) seenSimilarTmdbIds.add(itemTmdbId);
            }
            const moreLikeThis = Array.from(mergedSimilarMap.values()).slice(0, 16);
            const hasMoreLikeThis = moreLikeThis.length > 0;
            const totalDiscoveryCount =
              (hasCollection ? cinemaCollectionParts.length : 0) + moreLikeThis.length;
            const discoveryHeaderTitle = hasCollection
              ? hasMoreLikeThis
                ? `${detail.cinemaCollection?.name || 'Franchise Collection'} & More`
                : detail.cinemaCollection?.name || 'Franchise Collection'
              : 'More Like This';

            return (
              <div className="space-y-5">
                {/* 1. Cast & Director Circular Avatar Carousel (Directly Below Synopsis) */}
                {(castList.length > 0 || directorStr) && (
                  <section className="border-t border-white/[0.06] pt-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                        <h2 className="font-display text-base font-semibold text-white">
                          Cast &amp; Director
                        </h2>
                      </div>
                      {directorStr && (
                        <span className="text-[11px] font-medium text-slate-400 truncate max-w-[200px]">
                          {detail.format === 'MOVIE' ? 'Dir.' : 'Creator'} {directorStr}
                        </span>
                      )}
                    </div>

                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {directorStr && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpotlightCredit({
                              kind: 'cinema_person',
                              name: directorStr.split(',')[0].trim(),
                              roleLabel: detail.format === 'MOVIE' ? 'Director' : 'Creator',
                            })
                          }
                          className="w-20 shrink-0 flex flex-col items-center text-center gap-1.5 group focus:outline-none"
                        >
                          <div className="w-14 h-14 rounded-full bg-amber-500/15 flex items-center justify-center text-amber-200 font-display text-sm font-bold shadow-sm group-hover:bg-amber-500/25 transition-colors">
                            {directorStr
                              .split(',')[0]
                              .trim()
                              .split(/\s+/)
                              .map((w) => w[0])
                              .filter(Boolean)
                              .slice(0, 2)
                              .join('')
                              .toUpperCase() || 'DR'}
                          </div>
                          <div className="w-full space-y-0.5">
                            <div className="text-[11px] font-semibold text-amber-200 line-clamp-1">
                              {directorStr.split(',')[0].trim()}
                            </div>
                            <div className="text-[10px] text-amber-300/80 line-clamp-1">
                              {detail.format === 'MOVIE' ? 'Director' : 'Creator'}
                            </div>
                          </div>
                        </button>
                      )}

                      {castList.map((member) => {
                        const initials = member.name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .filter(Boolean)
                          .slice(0, 2)
                          .join('')
                          .toUpperCase();
                        return (
                          <button
                            key={`${member.id}-${member.character}-${member.name}`}
                            type="button"
                            onClick={() =>
                              setSpotlightCredit({
                                kind: 'cinema_person',
                                id: member.id,
                                name: member.name,
                                roleLabel: member.character || 'Cast',
                              })
                            }
                            className="w-20 shrink-0 flex flex-col items-center text-center gap-1.5 group focus:outline-none"
                          >
                            <div className="w-14 h-14 rounded-full overflow-hidden bg-white/[0.06] group-hover:ring-1 group-hover:ring-[var(--rx-accent)] transition-all flex items-center justify-center shrink-0">
                              {member.profileUrl ? (
                                <img
                                  src={member.profileUrl}
                                  alt={member.name}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <span className="font-display text-xs font-bold text-slate-300">
                                  {initials || <User className="w-5 h-5 text-slate-500" />}
                                </span>
                              )}
                            </div>
                            <div className="w-full space-y-0.5">
                              <div className="text-[11px] font-semibold text-white line-clamp-1">
                                {member.name}
                              </div>
                              {member.character && (
                                <div className="text-[10px] text-slate-400 line-clamp-1">
                                  {member.character}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 2. Movie / Series Info Grid */}
                {infoCards.length > 0 && (
                  <section className="border-t border-white/[0.06] pt-5 space-y-2.5">
                    <h2 className="font-display text-base font-semibold text-white">
                      {detail.format === 'MOVIE' ? 'Movie Info' : 'Series Info'}
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {infoCards.map((card) =>
                        card.onClick ? (
                          <button
                            key={card.key}
                            type="button"
                            onClick={card.onClick}
                            className="rounded-xl bg-white/[0.04] hover:bg-white/[0.09] p-3 space-y-1 min-w-0 text-left transition-colors"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                              {card.icon}
                              <span className="truncate">{card.label}</span>
                            </div>
                            <div className="text-xs sm:text-sm font-semibold text-[var(--rx-accent-text)] truncate">
                              {card.value}
                            </div>
                          </button>
                        ) : (
                          <div
                            key={card.key}
                            className="rounded-xl bg-white/[0.04] p-3 space-y-1 min-w-0"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                              {card.icon}
                              <span className="truncate">{card.label}</span>
                            </div>
                            <div className="text-xs sm:text-sm font-semibold text-white truncate">
                              {card.value}
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </section>
                )}

                {/* 3. Trailers & Teasers */}
                {trailerItems.length > 0 && (
                  <section className="border-t border-white/[0.06] pt-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Video className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                        <h2 className="font-display text-base font-semibold text-white">
                          Trailers &amp; Teasers
                        </h2>
                      </div>
                      {activeTrailerVideo && (
                        <button
                          type="button"
                          onClick={() => setActiveTrailerVideo(null)}
                          className="min-h-[28px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Close Player</span>
                        </button>
                      )}
                    </div>

                    {activeTrailerVideo && isValidYoutubeId(activeTrailerVideo.key) && (
                      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/12">
                        <iframe
                          src={`https://www.youtube.com/embed/${encodeURIComponent(activeTrailerVideo.key.trim())}?autoplay=1&rel=0`}
                          title={activeTrailerVideo.name}
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    )}

                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {trailerItems.map((vid) => {
                        const isPlayingThis = activeTrailerVideo?.key === vid.key;
                        return (
                          <button
                            key={vid.key}
                            type="button"
                            onClick={() =>
                              setActiveTrailerVideo(
                                isPlayingThis ? null : {key: vid.key, name: vid.name}
                              )
                            }
                            className={`w-56 sm:w-64 shrink-0 text-left group rounded-xl overflow-hidden border transition-colors ${
                              isPlayingThis
                                ? 'bg-[var(--rx-accent-soft)]/25 border-[var(--rx-accent)]'
                                : 'bg-white/[0.03] border-white/[0.06] hover:border-[var(--rx-accent)]/60'
                            }`}
                          >
                            <div className="relative aspect-video w-full bg-black overflow-hidden">
                              <img
                                src={vid.thumbnailUrl}
                                alt={vid.name}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex items-center justify-center">
                                <div className="w-10 h-10 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                </div>
                              </div>
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-semibold text-slate-100">
                                {vid.type || 'Trailer'}
                              </span>
                            </div>
                            <div className="p-2.5">
                              <div className="text-xs font-semibold text-white line-clamp-1">
                                {vid.name}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 4. Unified Franchise Collection & More Like This */}
                {(hasCollection || hasMoreLikeThis) && (
                  <section className="border-t border-white/[0.06] pt-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Layers className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                        <h2 className="font-display text-base font-semibold text-white truncate">
                          {discoveryHeaderTitle}
                        </h2>
                      </div>
                      <span className="text-xs font-mono text-[var(--rx-accent-text)] tabular-nums shrink-0">
                        {totalDiscoveryCount} {totalDiscoveryCount === 1 ? 'Title' : 'Titles'}
                      </span>
                    </div>

                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {hasCollection &&
                        cinemaCollectionParts.map((part, idx) => {
                          const isCurrent = part.id === detail.id;
                          const partTitle = getPreferredTitle(part.title);
                          const partCover =
                            part.coverImage?.extraLarge || part.coverImage?.large || '';
                          const partYear = part.startDate?.year || part.seasonYear || null;
                          const savedPart = findWatchlistEntryForMedia(watchlist, part);
                          const statusBadgeText = savedPart
                            ? savedPart.status === 'watch_later'
                              ? 'Watch Later'
                              : savedPart.status === 'completed'
                              ? 'Completed'
                              : savedPart.status === 'dropped'
                              ? 'Dropped'
                              : 'Watching'
                            : null;
                          return (
                            <div
                              key={`col-${part.id}`}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                if (!isCurrent) onNavigateAnime(part.id);
                              }}
                              onKeyDown={(e) => {
                                if ((e.key === 'Enter' || e.key === ' ') && !isCurrent) {
                                  e.preventDefault();
                                  onNavigateAnime(part.id);
                                }
                              }}
                              className={`w-36 shrink-0 text-left group rounded-xl overflow-hidden transition-all duration-150 cursor-pointer flex flex-col ${
                                isCurrent
                                  ? 'ring-2 ring-[var(--rx-accent)] bg-[var(--rx-accent-soft)]/25'
                                  : 'bg-white/[0.04] hover:bg-white/[0.08]'
                              }`}
                            >
                              <div className="relative aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                                {partCover ? (
                                  <img
                                    src={partCover}
                                    alt={partTitle}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <Film className="w-6 h-6 text-slate-600" />
                                  </div>
                                )}
                              </div>
                              <div className="p-2.5 space-y-1 flex-1 flex flex-col">
                                <div className="text-[11px] font-semibold text-[var(--rx-secondary)] truncate">
                                  Part {idx + 1}
                                </div>
                                <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                  {partTitle}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate tabular-nums">
                                  {partYear || 'Movie'}
                                </div>
                                <div className="pt-1 mt-auto">
                                  {statusBadgeText ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setCollectionQuickAdd({
                                          media: part,
                                          top: rect.bottom + 6,
                                          left: Math.max(12, Math.min(rect.left, window.innerWidth - 172)),
                                        });
                                      }}
                                      className="w-full py-1 px-2 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10.5px] font-semibold truncate text-center hover:bg-emerald-500/25 transition-colors cursor-pointer"
                                    >
                                      {statusBadgeText}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setCollectionQuickAdd({
                                          media: part,
                                          top: rect.bottom + 6,
                                          left: Math.max(12, Math.min(rect.left, window.innerWidth - 172)),
                                        });
                                      }}
                                      className="w-full py-1 px-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>Add</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                      {moreLikeThis.map((item) => {
                        const relTitle = getPreferredTitle(item.title);
                        const relCover =
                          item.coverImage?.extraLarge || item.coverImage?.large || '';
                        const relYear = item.startDate?.year || item.seasonYear || null;
                        const relType = item.format === 'MOVIE' ? 'Movie' : 'TV Series';
                        const savedRel = findWatchlistEntryForMedia(watchlist, item);
                        const relStatusText = savedRel
                          ? savedRel.status === 'watch_later'
                            ? 'Watch Later'
                            : savedRel.status === 'completed'
                            ? 'Completed'
                            : savedRel.status === 'dropped'
                            ? 'Dropped'
                            : 'Watching'
                          : null;
                        return (
                          <div
                            key={`sim-${item.id}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => onNavigateAnime(item.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onNavigateAnime(item.id);
                              }
                            }}
                            className="w-36 shrink-0 text-left group rounded-xl bg-white/[0.04] hover:bg-white/[0.08] overflow-hidden transition-all duration-150 cursor-pointer flex flex-col"
                          >
                            <div className="relative aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                              {relCover ? (
                                <img
                                  src={relCover}
                                  alt={relTitle}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Film className="w-6 h-6 text-slate-600" />
                                </div>
                              )}
                            </div>
                            <div className="p-2.5 space-y-1 flex-1 flex flex-col">
                              <div className="text-[11px] font-medium text-[var(--rx-secondary)] truncate">
                                {relType}
                              </div>
                              <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                {relTitle}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate tabular-nums">
                                {relYear || relType}
                                {item.imdbRating && item.imdbRating > 0 && item.ratingSource !== 'tmdb'
                                  ? ` · ★ ${item.imdbRating.toFixed(1)}`
                                  : ''}
                              </div>
                              <div className="pt-1 mt-auto">
                                {relStatusText ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setCollectionQuickAdd({
                                        media: item,
                                        top: rect.bottom + 6,
                                        left: Math.max(12, Math.min(rect.left, window.innerWidth - 172)),
                                      });
                                    }}
                                    className="w-full py-1 px-2 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10.5px] font-semibold truncate text-center hover:bg-emerald-500/25 transition-colors cursor-pointer"
                                  >
                                    {relStatusText}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setCollectionQuickAdd({
                                        media: item,
                                        top: rect.bottom + 6,
                                        left: Math.max(12, Math.min(rect.left, window.innerWidth - 172)),
                                      });
                                    }}
                                    className="w-full py-1 px-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Add</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            );
          })()}

          {/* Opening & Ending Themes (Anime only, directly below Synopsis) */}
          {detail &&
            !isBook &&
            !isManga &&
            !isCinema &&
            (loadingThemes || themes.openings.length > 0 || themes.endings.length > 0) && (() => {
              const activeTracks = themeTab === 'OP' ? themes.openings : themes.endings;
              const visibleTracks = showAllThemes ? activeTracks : activeTracks.slice(0, 5);
              return (
                <section className="rx-oped-section border-t border-white/[0.06] pt-5 space-y-3.5">
                  <audio
                    ref={themeAudioRef}
                    preload="none"
                    onTimeUpdate={(e) => setThemeProgress(e.currentTarget.currentTime || 0)}
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setThemeDuration(d);
                    }}
                    onPlay={() => setIsThemePlaying(true)}
                    onPause={() => setIsThemePlaying(false)}
                    onEnded={() => {
                      setIsThemePlaying(false);
                      setThemeProgress(0);
                    }}
                    onError={() => {
                      setIsThemePlaying(false);
                      setResolvingThemeTrackId(null);
                      setThemeAudioError(
                        `In-app audio unavailable — tap ${preferredMusicAppLabel} below to listen.`
                      );
                    }}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <Music2 className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                      <h2 className="font-display text-base font-semibold text-white">
                        Opening &amp; Ending Themes (OP &amp; ED)
                      </h2>
                    </div>

                    {!loadingThemes && (themes.openings.length > 0 || themes.endings.length > 0) && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={themes.openings.length === 0}
                          onClick={() => {
                            setThemeTab('OP');
                            setShowAllThemes(false);
                          }}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                            themeTab === 'OP'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Openings ({themes.openings.length})
                        </button>
                        <button
                          type="button"
                          disabled={themes.endings.length === 0}
                          onClick={() => {
                            setThemeTab('ED');
                            setShowAllThemes(false);
                          }}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                            themeTab === 'ED'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Endings ({themes.endings.length})
                        </button>
                      </div>
                    )}
                  </div>

                  {activeThemeTrack && (
                    <div className="rounded-xl bg-black/45 border border-[var(--rx-accent)]/35 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              const q = `${activeThemeTrack.title} ${activeThemeTrack.artist}`.trim();
                              void handleTogglePlayTrack(activeThemeTrack, q);
                            }}
                            aria-label={isThemePlaying ? 'Pause theme audio' : 'Play theme audio'}
                            className="w-8 h-8 rounded-lg bg-[var(--rx-accent)] text-white flex items-center justify-center shrink-0 hover:opacity-90"
                          >
                            {resolvingThemeTrackId === activeThemeTrack.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isThemePlaying ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 ml-0.5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-mono text-[10px] font-bold shrink-0">
                                {activeThemeTrack.badge}
                              </span>
                              <span className="text-xs font-semibold text-white truncate">
                                {activeThemeTrack.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {activeThemeTrack.artist}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={stopThemeAudio}
                          aria-label="Stop theme player"
                          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          min={0}
                          max={themeDuration > 0 ? themeDuration : 100}
                          step={0.1}
                          value={
                            themeDuration > 0 ? Math.min(themeProgress, themeDuration) : 0
                          }
                          disabled={themeDuration <= 0}
                          onChange={(e) => {
                            const nextTime = Number(e.target.value);
                            setThemeProgress(nextTime);
                            if (themeAudioRef.current) {
                              themeAudioRef.current.currentTime = nextTime;
                            }
                          }}
                          aria-label="Seek theme playback position"
                          className="flex-1 h-1.5 accent-[var(--rx-accent-bright)] cursor-pointer disabled:opacity-50"
                        />
                        <span className="text-[10px] font-mono text-slate-300 tabular-nums shrink-0">
                          {formatAudioSeconds(themeProgress)} / {formatAudioSeconds(themeDuration)}
                        </span>
                      </div>

                      {themeAudioError && (
                        <p className="text-[11px] text-amber-300">{themeAudioError}</p>
                      )}
                    </div>
                  )}

                  {loadingThemes && themes.openings.length === 0 && themes.endings.length === 0 ? (
                    <MiniSkeletonLoader label="Loading OP & ED themes…" size={84} className="py-4" />
                  ) : themesError && themes.openings.length === 0 && themes.endings.length === 0 ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2.5">
                      <span className="text-xs text-slate-400">
                        Could not load OP &amp; ED themes right now.
                      </span>
                      <button
                        type="button"
                        onClick={() => setThemesRetryKey((k) => k + 1)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-semibold text-white shrink-0 transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry Themes</span>
                      </button>
                    </div>
                  ) : activeTracks.length === 0 ? (
                    <div className="py-2 text-xs text-slate-400">
                      No {themeTab === 'OP' ? 'opening' : 'ending'} themes listed for this title.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {visibleTracks.map((track) => {
                        const spotifyQuery = `${track.title} ${track.artist}`.trim();
                        const isThisActive = activeThemeTrack?.id === track.id;
                        const isThisResolving = resolvingThemeTrackId === track.id;
                        const isThisPlaying = isThisActive && isThemePlaying;
                        return (
                          <div
                            key={track.id}
                            className={`rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                              isThisActive
                                ? 'bg-[var(--rx-accent-soft)]/30 ring-1 ring-[var(--rx-accent)]/45'
                                : 'bg-white/[0.04] hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="px-2 py-0.5 rounded-md bg-white/[0.08] font-mono text-[10px] font-bold text-slate-200 shrink-0">
                                {track.badge}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">
                                  {track.title}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {track.artist}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleTogglePlayTrack(track, spotifyQuery)}
                                title={
                                  isThisPlaying
                                    ? 'Pause in-app audio'
                                    : 'Play full audio in Ryuxy'
                                }
                                aria-label={
                                  isThisPlaying
                                    ? `Pause ${track.title}`
                                    : `Play ${track.title}`
                                }
                                className={`min-h-[32px] min-w-[32px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                                  isThisActive
                                    ? 'bg-[var(--rx-accent)] text-white'
                                    : 'bg-white/[0.07] hover:bg-white/[0.14] text-slate-200'
                                }`}
                              >
                                {isThisResolving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isThisPlaying ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void openPreferredMusicApp(spotifyQuery, preferredMusicApp)
                                }
                                title={`Open ${track.title} in ${preferredMusicAppLabel}`}
                                className="min-h-[32px] px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <span>{preferredMusicAppLabel}</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {activeTracks.length > 5 && (
                        <button
                          type="button"
                          onClick={() => setShowAllThemes((v) => !v)}
                          className="w-full min-h-[34px] rounded-xl bg-white/[0.05] hover:bg-white/[0.10] text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          {showAllThemes ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Show fewer themes</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Show all {activeTracks.length} themes</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })()}

          {/* Anime & Manga Studios & Creators Spotlight */}
          {detail &&
            !isBook &&
            !isCinema &&
            ((detail.studios?.nodes?.length ?? 0) > 0 || (detail.staff?.edges?.length ?? 0) > 0) && (
              <section className="border-t border-white/[0.06] pt-4 space-y-3">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  Studios &amp; Creators
                </h2>

                {(detail.studios?.nodes?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(detail.studios?.nodes ?? []).slice(0, 4).map((st) => (
                      <button
                        key={`studio-${st.name}`}
                        type="button"
                        onClick={() =>
                          setSpotlightCredit({
                            kind: 'studio',
                            name: st.name,
                            roleLabel: 'Animation Studio',
                          })
                        }
                        className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-[12.5px] font-semibold text-zinc-100 transition-colors cursor-pointer active:scale-[0.98]"
                      >
                        {st.name}
                      </button>
                    ))}
                  </div>
                )}

                {(detail.staff?.edges?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(detail.staff?.edges ?? []).slice(0, 6).map((st) => (
                      <button
                        key={`staff-${st.node.id}-${st.role || ''}`}
                        type="button"
                        onClick={() =>
                          setSpotlightCredit({
                            kind: 'staff',
                            id: st.node.id,
                            name: st.node.name.full || 'Staff',
                            roleLabel: st.role || 'Staff',
                          })
                        }
                        className="rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-3 py-2 text-left min-w-0 transition-colors cursor-pointer active:scale-[0.98]"
                      >
                        <div className="text-[12.5px] font-semibold text-zinc-100 truncate">
                          {st.node.name.full || 'Staff'}
                        </div>
                        {st.role && (
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {st.role}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

          {/* Related Source Material & Adaptations (Anime / Manga) */}
          {!isBook && connectedRelations.length > 0 && (
            <section className="border-t border-white/[0.06] pt-5 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <h2 className="font-display text-base font-semibold text-white">
                  {isManga
                    ? 'Related Titles & Adaptations'
                    : 'Source Material & Manga Adaptations'}
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {connectedRelations.map((edge) => {
                  const relTitle = getPreferredTitle(edge.node.title);
                  const relCover = edge.node.coverImage?.extraLarge || edge.node.coverImage?.large || '';
                  return (
                    <button
                      key={`${edge.relationType}-${edge.node.id}`}
                      onClick={() => onNavigateAnime(edge.node.id)}
                      className="w-36 shrink-0 text-left group transition-transform duration-150 active:scale-[0.98]"
                    >
                      <div className="aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08] overflow-hidden">
                        {relCover ? (
                          <img
                            src={relCover}
                            alt={relTitle}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Tv className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                      </div>
                      <div className="pt-2 px-0.5 space-y-0.5">
                        <div className="text-[11px] font-medium text-[var(--rx-secondary)] truncate">
                          {RELATION_LABEL[edge.relationType] || edge.relationType}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug group-hover:text-[var(--rx-accent-text)] transition-colors">
                          {relTitle}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate tabular-nums">
                          {edge.node.type === 'MANGA'
                            ? getOriginLabel(edge.node.countryOfOrigin, edge.node.format)
                            : edge.node.format || 'ANIME'}
                          {edge.node.seasonYear ? ` · ${edge.node.seasonYear}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tier 5: Franchise Seasons, Movies & Spin-offs (Relocated below Source Material so Episodes & Player appear first) */}
          {detail && !isBook && !detail.cinemaSeasons?.length && seasonPills.length > 1 && (
            <section className="border-t border-white/[0.06] pt-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h2 className="font-display text-base font-semibold text-white">
                    Seasons, Movies &amp; Spin-offs
                  </h2>
                </div>
                {combinedSeasonEpisodes > 0 && (
                  <span className="text-xs font-mono text-[var(--rx-accent-text)] tabular-nums">
                    {combinedSeasonEpisodes} Total Eps
                  </span>
                )}
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 pt-0.5 px-0.5">
                {seasonPills.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      if (!sp.isCurrent) onNavigateAnime(sp.id);
                    }}
                    className="w-36 shrink-0 text-left group transition-transform duration-150 active:scale-[0.98]"
                  >
                    <div
                      className={`relative aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] overflow-hidden transition-all ${
                        sp.isCurrent
                          ? 'ring-2 ring-[var(--rx-accent)]'
                          : 'ring-1 ring-inset ring-white/[0.08]'
                      }`}
                    >
                      {sp.coverImage ? (
                        <img
                          src={sp.coverImage}
                          alt={sp.label}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Tv className="w-6 h-6 text-slate-600" />
                        </div>
                      )}
                      {sp.isCurrent && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-[var(--rx-accent)] text-white text-[10px] font-bold uppercase tracking-wider shadow">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="pt-2 px-0.5 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[var(--rx-secondary)] truncate">
                        {sp.typeLabel}
                      </div>
                      <div className="text-xs font-semibold text-white line-clamp-2 leading-snug group-hover:text-[var(--rx-accent-text)] transition-colors">
                        {sp.label}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate tabular-nums">
                        {[sp.year, sp.episodes ? `${sp.episodes} Eps` : null]
                          .filter(Boolean)
                          .join(' · ') || sp.prefix}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Global Community Comments (lazy loaded with Media Details) */}
          {detail && activeMediaKey && (
            <section className="border-t border-white/[0.06] pt-5">
              <CommunityCommentsSection
                mediaKey={activeMediaKey}
                comments={communityComments}
                onCommentsChange={setCommunityComments}
                currentUid={user?.uid}
                currentDisplayName={currentUserProfile.displayName || user?.displayName || 'Collector'}
                currentAvatarUrl={activeAvatarUrl || currentUserProfile.photoURL || ''}
                currentRoleBadge={isOwner ? 'monarch' : userRole}
                isModerator={isOwner || isAdmin || userRole === 'monarch' || userRole === 'sentinel'}
                onRequireSignIn={() => requestSignIn('Sign in to post a comment on Ryuxy.')}
              />
            </section>
          )}
        </div>
      </div>

      {detail && isAdmin && (
        <DirectLinkModal
          open={linkModalOpen}
          editingLink={editingLink}
          presetAnime={{
            anilistId: detail.id,
            animeTitle: title,
            coverImage: detail.coverImage?.extraLarge || detail.coverImage?.large || undefined,
          }}
          onClose={() => {
            setLinkModalOpen(false);
            setEditingLink(null);
          }}
          onSave={async (input: DirectLinkInput, editingId?: string) => {
            if (editingId) {
              await updateDirectLink(editingId, input);
            } else {
              await addDirectLink(input);
            }
          }}
        />
      )}

      {detail && (
        <SubmitLinkModal
          open={submitLinkModalOpen}
          presetAnime={{
            anilistId: detail.id,
            animeTitle: title,
            coverImage: detail.coverImage?.extraLarge || detail.coverImage?.large || undefined,
            mediaType: detail.type,
          }}
          onClose={() => setSubmitLinkModalOpen(false)}
        />
      )}

      {detail && isManga && activeReaderIdx !== null && chapters[activeReaderIdx] && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[128] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Manga Reader…" />
            </div>
          }
        >
          <MangaReaderOverlay
            anilistId={detail.id}
            mangaTitle={title}
            mangaCover={coverSrc || undefined}
            chapters={chapters}
            initialChapterIndex={activeReaderIdx}
            dataSaver={preferences.dataSaver}
            origin={detail.countryOfOrigin ?? null}
            availableExtensions={compatibleMangaExtensions}
            availableSuwayomiSources={suwayomiSources}
            sourceAvailability={sourceAvailability}
            activeSourceLabel={
              selectedSourceId === 'mangadex_only'
                ? 'MangaDex'
                : selectedSourceId === 'comick_only'
                ? 'ComicK'
                : selectedSourceId === 'weebcentral_only'
                ? 'WeebCentral'
                : selectedSourceId.startsWith('suwayomi:')
                ? suwayomiSources.find((s) => `suwayomi:${s.id}` === selectedSourceId)?.displayName ||
                  'Suwayomi'
                : compatibleMangaExtensions.find((e) => e.id === selectedSourceId)?.name || 'Auto'
            }
            onSwitchSource={(mode, ext, suwayomiSourceId) => {
              if (mode === 'auto') setSelectedSourceId('auto_multi');
              else if (mode === 'mangadex_only') setSelectedSourceId('mangadex_only');
              else if (mode === 'comick_only') setSelectedSourceId('comick_only');
              else if (mode === 'weebcentral_only') setSelectedSourceId('weebcentral_only');
              else if (mode === 'suwayomi' && suwayomiSourceId)
                setSelectedSourceId(`suwayomi:${suwayomiSourceId}`);
              else if (ext) setSelectedSourceId(ext.id);
            }}
            onClose={() => setActiveReaderIdx(null)}
            onAutoTrackChapter={(chNum) => trackMangaChapterCompletion(detail, chNum)}
          />
        </Suspense>
      )}

      {detail && isBook && bookReaderOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[128] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Book Reader…" />
            </div>
          }
        >
          <BookReaderModal
            open={bookReaderOpen}
            book={bookCatalogItem}
            offlineRecord={offlineBookRecord}
            initialPage={entry?.episodesWatched ?? 1}
            onClose={() => setBookReaderOpen(false)}
            onAttachLocalFile={(file) => void handleAttachBookFile(file)}
            onSyncProgress={(page, totalPages) => {
              const clamped = Math.max(0, Math.round(page));
              const isCompleted = totalPages > 0 && clamped >= totalPages;
              void upsertWatchlist(trackedMedia ?? detail, {
                status: isCompleted ? 'completed' : entry?.status ?? 'watching',
                episodesWatched: clamped,
              });
            }}
          />
        </Suspense>
      )}

      {/* Dedicated Full-Screen Watch Order Page */}
      {detail &&
        !isBook &&
        !isManga &&
        watchOrderOpen &&
        watchOrderCount >= 2 &&
        createPortal(
          <div
            data-testid="watch-order-page"
            data-ryu-hide="true"
            className="rx-detail-sheet-shell rx-opaque-page fixed inset-0 z-[145] flex flex-col overflow-hidden text-[var(--rx-text)]"
            style={{backgroundColor: 'var(--bg-base)'}}
            role="dialog"
            aria-modal="true"
            aria-label={`${title} Watch Order`}
          >
            <header
              className="rx-detail-sheet-header is-scrolled shrink-0 sticky top-0 z-10 pt-[max(env(safe-area-inset-top),0.75rem)] border-b border-[var(--rx-border)] px-2.5 sm:px-6"
              style={{backgroundColor: 'var(--bg-base)'}}
            >
              <div className="max-w-3xl mx-auto h-12 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWatchOrderOpen(false)}
                  aria-label="Back from watch order"
                  className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[var(--rx-text)] shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h3 className="font-display text-[15px] font-semibold text-[var(--rx-text)] truncate">
                  Watch Order · {isCinema ? watchOrderCount : watchOrderList.length} Steps
                </h3>
              </div>

              {!isCinema && (
                <div className="max-w-3xl mx-auto pb-3 flex items-center justify-between gap-2 flex-wrap px-1.5">
                  <div className="inline-flex items-center rounded-xl bg-white/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => setWatchOrderMode('chronological')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors ${
                        watchOrderMode === 'chronological'
                          ? 'bg-white text-[#08080A] font-semibold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Chronological
                    </button>
                    <button
                      type="button"
                      onClick={() => setWatchOrderMode('release')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors ${
                        watchOrderMode === 'release'
                          ? 'bg-white text-[#08080A] font-semibold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Release
                    </button>
                  </div>

                  <div className="inline-flex items-center rounded-xl bg-white/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => setWatchOrderFilter('all')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors ${
                        watchOrderFilter === 'all'
                          ? 'bg-white text-[#08080A] font-semibold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setWatchOrderFilter('canon')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors ${
                        watchOrderFilter === 'canon'
                          ? 'bg-white text-[#08080A] font-semibold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Canon Only
                    </button>
                  </div>
                </div>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
              <div className="max-w-3xl mx-auto divide-y divide-white/[0.07]">
                {isCinema ? (
                  cinemaCollectionParts.length > 1 ? (
                    cinemaCollectionParts.map((part, idx) => {
                      const isActivePart = part.id === detail.id;
                      const partTitle = getPreferredTitle(part.title);
                      const partYear = part.startDate?.year || part.seasonYear || null;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => {
                            setWatchOrderOpen(false);
                            if (!isActivePart) onNavigateAnime(part.id);
                          }}
                          className="w-full py-3 flex items-center gap-3 text-left hover:bg-white/[0.03] transition-colors px-1"
                        >
                          <span className={`w-6 font-mono text-xs tabular-nums shrink-0 ${isActivePart ? 'text-white font-semibold' : 'text-zinc-500'}`}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#0D0E12] shrink-0">
                            <MediaPosterImage
                              src={part.coverImage?.extraLarge || part.coverImage?.large}
                              alt={partTitle}
                              mediaType={part.type}
                              format={part.format}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13.5px] font-semibold text-white truncate">
                              {partTitle}
                            </div>
                            <div className="text-xs text-zinc-400 tabular-nums mt-0.5">
                              {partYear || 'Release'}
                              {isActivePart ? ' · Current' : ''}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                        </button>
                      );
                    })
                  ) : (
                    (detail.cinemaSeasons ?? []).map((cs) => (
                      <button
                        key={cs.seasonNumber}
                        type="button"
                        onClick={() => {
                          setWatchOrderOpen(false);
                          setEpisodeGuideSeasonOverride(cs.seasonNumber);
                          setEpisodeGuideOpen(true);
                        }}
                        className="w-full py-3 flex items-center gap-3 px-1 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <span className="w-6 font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                          {String(cs.seasonNumber).padStart(2, '0')}
                        </span>
                        <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#0D0E12] shrink-0">
                          <MediaPosterImage
                            src={cs.posterPath || coverSrc}
                            alt={cs.name}
                            mediaType="CINEMA"
                            format="TV"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13.5px] font-semibold text-white truncate">
                            {cs.name}
                          </div>
                          <div className="text-xs text-zinc-400 tabular-nums mt-0.5">
                            {cs.episodeCount} Episodes{cs.airDate ? ` · ${cs.airDate.slice(0, 4)}` : ''}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                      </button>
                    ))
                  )
                ) : watchOrderList.length === 0 ? (
                  <div className="py-12 text-center text-xs text-zinc-400">
                    No canon entries match this filter. Switch to All to view spin-offs and specials.
                  </div>
                ) : (
                  watchOrderList.map((item, idx) => {
                    const isActiveStep = activeWatchOrderKey === item.entryKey;
                    const epMeta =
                      item.episodeRangeStart !== undefined
                        ? `Ep ${item.episodeRangeStart}–${item.episodeRangeEnd ?? item.episodeRangeStart}`
                        : item.episodes
                        ? `${item.episodes} ${item.episodes === 1 ? 'Ep' : 'Eps'}`
                        : null;
                    return (
                      <button
                        key={item.entryKey}
                        type="button"
                        onClick={() => {
                          setWatchOrderOpen(false);
                          if (!item.isCurrent) onNavigateAnime(item.id);
                        }}
                        className="w-full py-3 flex items-center gap-3 text-left hover:bg-white/[0.03] transition-colors px-1"
                      >
                        <span className={`w-6 font-mono text-xs tabular-nums shrink-0 ${isActiveStep ? 'text-white font-semibold' : 'text-zinc-500'}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#0D0E12] shrink-0">
                          <MediaPosterImage
                            src={item.coverImage}
                            alt={item.label}
                            format={item.format as AnimeMedia['format']}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="text-[13.5px] font-semibold text-white truncate">
                            {item.label}
                          </div>
                          <div className="text-xs flex items-center gap-x-1.5 gap-y-0.5 flex-wrap tabular-nums">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              {item.canonTier === 'canon' ? (
                                <span className="text-emerald-400 font-medium">Canon</span>
                              ) : item.canonTier === 'recap' ? (
                                <span className="text-amber-300/90 font-medium">Recap</span>
                              ) : (
                                <span className="text-zinc-500 font-medium">Optional</span>
                              )}
                              <span className="text-zinc-600">·</span>
                            </span>
                            <span className="text-zinc-400">
                              {[item.typeLabel, item.year, epMeta].filter(Boolean).join(' · ') || item.format || 'Anime'}
                            </span>
                            {isActiveStep && (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-zinc-600">·</span>
                                <span className="text-white font-medium">Current</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Dedicated Full-Screen Cast / Person / Studio Page */}
      {spotlightCredit &&
        createPortal(
          <div
            data-testid="person-detail-page"
            data-ryu-hide="true"
            className="rx-detail-sheet-shell fixed inset-0 z-[135] flex flex-col overflow-hidden text-white"
            role="dialog"
            aria-modal="true"
            aria-label={`${spotlightCredit.name} Credits`}
          >
            <header className="rx-detail-sheet-header is-scrolled shrink-0 sticky top-0 z-10 pt-[max(env(safe-area-inset-top),0.75rem)] border-b px-2.5 sm:px-6">
              <div className="max-w-4xl mx-auto h-12 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSpotlightCredit(null)}
                  aria-label="Back from person details"
                  className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-white shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h3 className="font-display text-[15px] font-semibold text-white truncate">
                  {spotlightCredit.name}
                </h3>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-[calc(3rem+env(safe-area-inset-bottom,0px))]">
              <div className="max-w-4xl mx-auto space-y-6">
                {/* Profile Header */}
                {(() => {
                  const tmdbProf =
                    spotlightProfile && 'knownForDepartment' in spotlightProfile
                      ? spotlightProfile
                      : null;
                  const aniProf =
                    spotlightProfile && 'primaryOccupations' in spotlightProfile
                      ? spotlightProfile
                      : null;
                  const portrait = tmdbProf?.profilePath || aniProf?.imageUrl || null;
                  const dept =
                    tmdbProf?.knownForDepartment ||
                    aniProf?.primaryOccupations?.[0] ||
                    spotlightCredit.roleLabel ||
                    '';
                  const birthStr = tmdbProf?.birthday || aniProf?.birthDate || null;
                  const birthPlace = tmdbProf?.placeOfBirth || aniProf?.homeTown || null;
                  const bio = tmdbProf?.biography || aniProf?.description || '';
                  const ageStr = (() => {
                    if (!birthStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthStr)) return '';
                    const bYear = Number(birthStr.slice(0, 4));
                    const endYear =
                      tmdbProf?.deathday && /^\d{4}/.test(tmdbProf.deathday)
                        ? Number(tmdbProf.deathday.slice(0, 4))
                        : new Date().getFullYear();
                    const age = endYear - bYear;
                    return age > 0 && age < 130 ? `Age ${age}` : '';
                  })();

                  return (
                    <div className="space-y-4">
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[#0D0E12] shrink-0 flex items-center justify-center">
                          {portrait ? (
                            <img
                              src={portrait}
                              alt={spotlightCredit.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          ) : spotlightCredit.kind === 'studio' ||
                            spotlightCredit.kind === 'cinema_company' ? (
                            <Building2 className="w-8 h-8 text-zinc-500" />
                          ) : (
                            <User className="w-8 h-8 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h1 className="font-display text-xl font-bold text-white leading-tight">
                            {spotlightProfile?.name || spotlightCredit.name}
                          </h1>
                          {dept && <p className="text-xs font-medium text-zinc-400">{dept}</p>}
                          {(birthStr || ageStr) && (
                            <p className="text-xs text-zinc-500 tabular-nums">
                              {[birthStr, ageStr].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {birthPlace && (
                            <p className="text-xs text-zinc-500 truncate">{birthPlace}</p>
                          )}
                        </div>
                      </div>

                      {bio && (
                        <div className="space-y-1">
                          <p
                            className={`text-[13px] text-zinc-300 leading-relaxed whitespace-pre-line ${
                              spotlightBioExpanded ? '' : 'line-clamp-3'
                            }`}
                          >
                            {bio}
                          </p>
                          {bio.length > 180 && (
                            <button
                              type="button"
                              onClick={() => setSpotlightBioExpanded((v) => !v)}
                              className="text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                            >
                              {spotlightBioExpanded ? 'Show less' : 'Read more'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Borderless 2-Column Filmography Poster Grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Filmography
                    </h2>
                    {spotlightWorks.length > 0 && (
                      <span className="text-xs text-zinc-500 tabular-nums">
                        {spotlightWorks.length} titles
                      </span>
                    )}
                  </div>

                  {spotlightLoading ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {Array.from({length: 6}).map((_, i) => (
                        <div key={i} className="space-y-2">
                          <LiquidGlassSkeleton className="aspect-[2/3] w-full" rounded="rounded-xl" />
                          <LiquidGlassSkeleton className="h-3 w-3/4" rounded="rounded-md" />
                        </div>
                      ))}
                    </div>
                  ) : spotlightWorks.length === 0 ? (
                    <div className="py-12 text-center text-xs text-zinc-400">
                      No additional catalog works found for {spotlightCredit.name}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {spotlightWorks.map((work) => {
                        const workTitle = getPreferredTitle(work.title);
                        const savedEntry = findWatchlistEntryForMedia(watchlist, work);
                        return (
                          <button
                            key={work.id}
                            type="button"
                            onClick={() => {
                              setSpotlightCredit(null);
                              onNavigateAnime(work.id);
                            }}
                            className="text-left space-y-1.5 group active:scale-[0.98] transition-transform"
                          >
                            <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#0D0E12]">
                              <MediaPosterImage
                                src={work.coverImage?.extraLarge || work.coverImage?.large}
                                alt={workTitle}
                                mediaType={work.type}
                                format={work.format}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              />
                              {savedEntry && (
                                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/80 text-[9.5px] font-semibold text-emerald-300 uppercase">
                                  {savedEntry.status.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <div className="space-y-0.5 px-0.5">
                              <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                {workTitle}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate tabular-nums">
                                {[work.seasonYear || work.startDate?.year, work.format]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      <ShareCardPreviewModal
        open={Boolean(completionCardPreview)}
        blob={completionCardPreview?.blob ?? null}
        fileName={completionCardPreview?.fileName ?? 'ryuxy-completed-card.png'}
        title={completionCardPreview?.title ?? 'Completed on Ryuxy'}
        shareText={completionCardPreview?.shareText ?? ''}
        heading="Completed Title Share Card"
        onClose={() => setCompletionCardPreview(null)}
      />
      {detail && activeMediaKey && (
        <EpisodeGuideModal
          open={episodeGuideOpen}
          onClose={() => {
            setEpisodeGuideOpen(false);
            setEpisodeGuideSeasonOverride(null);
          }}
          title={title}
          altTitle={
            detail.title?.english && detail.title.english !== title
              ? detail.title.english
              : detail.title?.romaji && detail.title.romaji !== title
              ? detail.title.romaji
              : ''
          }
          year={detail.seasonYear || detail.startDate?.year || null}
          mediaKey={activeMediaKey}
          isCinema={isCinema}
          tmdbId={detail.tmdbId}
          imdbId={resolvedRating?.imdbId || detail.imdbId || null}
          malId={effectiveMalId}
          posterImage={detail.coverImage?.extraLarge || detail.coverImage?.large || ''}
          bannerImage={detail.bannerImage || ''}
          runtimeMinutes={detail.duration || null}
          totalEpisodes={totalCount || detail.episodes || episodeGuideEpisodes.length}
          seasons={episodeGuideSeasons}
          activeSeasonNumber={episodeGuideSeasonOverride ?? detectedAnimeSeason}
          episodes={episodeGuideEpisodes}
          arcs={storyArcs}
          episodesLoading={loadingEps}
          watchedNumbers={
            entry?.watchedEpisodeNumbers && entry.watchedEpisodeNumbers.length > 0
              ? entry.watchedEpisodeNumbers
              : Array.from({length: Math.max(0, currentProgress)}, (_, i) => i + 1)
          }
          onToggleWatched={(epNum) => handleToggleEpisodeCheck(epNum)}
          onMarkArc={(_start, end) => {
            void handleSetWatchedUpTo(end);
          }}
          aggregate={communityAggregate}
          userVote={communityUserVote}
          localEpisodeRatings={entry?.episodeRatings}
          onRateEpisode={handleRateEpisodeFromGuide}
          comments={communityComments}
          onCommentsChange={setCommunityComments}
          currentUid={user?.uid}
          currentDisplayName={currentUserProfile.displayName || user?.displayName || 'Collector'}
          currentAvatarUrl={activeAvatarUrl || currentUserProfile.photoURL || ''}
          currentRoleBadge={isOwner ? 'monarch' : userRole}
          isModerator={isOwner || isAdmin || userRole === 'monarch' || userRole === 'sentinel'}
          onRequireSignIn={() => requestSignIn('Sign in to rate episodes and post comments.')}
        />
      )}
      {collectionQuickAdd &&
        createPortal(
          <div
            className="fixed inset-0 z-[130]"
            onClick={() => setCollectionQuickAdd(null)}
          >
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              style={{
                top: Math.max(12, Math.min(collectionQuickAdd.top, window.innerHeight - 196)),
                left: Math.max(12, Math.min(collectionQuickAdd.left, window.innerWidth - 172)),
              }}
              className="fixed w-40 rounded-xl bg-[#12131A] border border-white/[0.10] p-1.5 shadow-2xl space-y-0.5 rx-origin-menu"
            >
              {(
                [
                  {status: 'watching', label: 'Watching'},
                  {status: 'watch_later', label: 'Watch Later'},
                  {status: 'completed', label: 'Completed'},
                  {status: 'dropped', label: 'Dropped'},
                ] as {status: WatchStatus; label: string}[]
              ).map((opt) => {
                const existingItem = findWatchlistEntryForMedia(watchlist, collectionQuickAdd.media);
                const isSelected = existingItem?.status === opt.status;
                return (
                  <button
                    key={opt.status}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = collectionQuickAdd.media;
                      setCollectionQuickAdd(null);
                      void upsertWatchlist(target, {status: opt.status}, true);
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.12] text-white'
                        : 'text-white/80 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>,
    document.body
  );
};
