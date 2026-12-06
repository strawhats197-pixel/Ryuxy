import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import {App as CapApp} from '@capacitor/app';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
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
  Star,
  Tag,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {DirectLinkModal} from './DirectLinkModal';
import {MangaReaderOverlay} from './MangaReaderOverlay';
import {SubmitLinkModal} from './SubmitLinkModal';
import {computeAvailableEpisodeCap, useVault} from '../context/VaultContext';
import {
  FranchiseEntry,
  fetchFullFranchiseTree,
  fetchMediaDetail,
  formatAniListDate,
  formatCountdown,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  resolveAniListMalId,
  resolveKnownEpisodeCount,
  stripHtml,
} from '../services/anilist';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {
  checkStreamLinksAvailability,
  computeSeasonalRank,
  fetchAnimeEpisodesAndArcs,
  fetchCatchMeUp,
  fetchFillerRanges,
  isUnreleasedMedia,
} from '../services/appMeta';
import {DubLookupResult, fetchAnimeDubInfo} from '../services/dubMetadata';
import {
  fetchAnimeEpisodes,
  fetchKitsuEpisodeTitleMap,
  fetchUnifiedAnimeThemes,
  resolveMalIdByTitle,
} from '../services/jikan';
import {
  MangaChapterSource,
  MangaFetchSourceMode,
  fetchMangaChapters,
  fetchMangaPages,
  openExternalReaderUrl,
  probeMangaSourcesAvailability,
} from '../services/mangaReader';
import {
  ensureTrackPlayableStream,
  getMusicAppLabel,
  openPreferredMusicApp,
} from '../services/musicPlayer';
import {
  WatchOrderEntry,
  WatchOrderFilterMode,
  buildWatchOrderEntries,
} from '../services/watchOrder';
import {getOfflineChaptersForManga, saveOfflineChapter} from '../services/offlineManga';
import {
  cancelTitleAiringNotification,
  isTitleAiringAlertSubscribed,
  requestAiringNotificationPermission,
  scheduleSingleAiringNotification,
  setTitleAiringAlertSubscribed,
} from '../services/notifications';
import {generateCompletionShareCardBlob, shareOrDownloadCardBlob} from '../services/shareCard';
import {
  SuwayomiSourceInfo,
  fetchSuwayomiChaptersForSource,
  fetchSuwayomiSources,
} from '../services/suwayomi';
import {
  fetchCinemaCollection,
  fetchCinemaDetail,
  fetchCinemaRecommendations,
  isCinemaMedia,
} from '../services/tmdb';
import {
  CINEMA_SEARCH_TEMPLATES,
  LANGUAGE_CATEGORY_LABEL,
  buildSearchUrl,
  deriveLinkAudioTracks,
  deriveTemplateAudioTracks,
  getAudioTrackOptions,
  getWatchGroupAudioLabel,
  isExtensionCompatibleWithMedia,
  matchLinksForAnime,
} from '../services/sheets';
import {
  VIDEO_PLAYER_OPTIONS,
  getVideoPlayerLabel,
  launchEpisodeInVideoPlayer,
  normalizePreferredVideoPlayer,
  resolveBestEpisodeLaunchUrl,
  saveStoredPreferredVideoPlayer,
} from '../services/videoLauncher';
import {resolveEpisodeDirectStream} from '../services/streamResolver';
import {
  AnimeEpisodeInfo,
  AnimeMedia,
  AnimeThemeTrack,
  AnimeThemesResult,
  AudioTrackOption,
  CatchMeUpResult,
  DirectLink,
  DirectLinkInput,
  FillerRange,
  ImdbRating,
  JikanEpisode,
  MangaChapter,
  PreferredVideoPlayer,
  SearchSiteTemplate,
  StoryArc,
  WatchStatus,
} from '../types/anime';

interface AnimeDetailSheetProps {
  animeId: number | null;
  initialMedia?: AnimeMedia | null;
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

const FALLBACK_BANNER = '/src/assets/images/anivault_hero_backdrop_1795958439511.jpg';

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

function formatAudioSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AnimeDetailSheet: React.FC<AnimeDetailSheetProps> = ({
  animeId,
  initialMedia,
  onClose,
  onNavigateAnime,
  onRegisterReaderClose,
}) => {
  const {
    user,
    isAdmin,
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
    updatePreferences,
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
    submitAnimeRequest,
    reportBrokenLink,
    addDirectLink,
    updateDirectLink,
    deleteDirectLink,
    streamResolverUrl,
    streamProviders,
  } = useVault();

  const [detail, setDetail] = useState<AnimeMedia | null>(initialMedia ?? null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandSynopsis, setExpandSynopsis] = useState(false);
  const [revealSpoiler, setRevealSpoiler] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [airingBellOn, setAiringBellOn] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  const [episodes, setEpisodes] = useState<JikanEpisode[]>([]);
  const [richEpisodes, setRichEpisodes] = useState<AnimeEpisodeInfo[]>([]);
  const [storyArcs, setStoryArcs] = useState<StoryArc[]>([]);
  const [epViewMode, setEpViewMode] = useState<'arcs' | 'quick'>('arcs');
  const [epGridTapMode, setEpGridTapMode] = useState<'play' | 'track'>('play');
  const [epAudioFilter, setEpAudioFilter] = useState<AudioTrackOption>('sub');
  const [watchMirrorTab, setWatchMirrorTab] = useState<AudioTrackOption>('sub');
  const [playerMenuOpen, setPlayerMenuOpen] = useState(false);
  const [playerMenuShiftX, setPlayerMenuShiftX] = useState(0);
  const playerMenuWrapperRef = useRef<HTMLDivElement | null>(null);
  const [resolvingEpisodeNum, setResolvingEpisodeNum] = useState<number | null>(null);
  const [streamResolveStatus, setStreamResolveStatus] = useState('');
  const [pendingWatchedPrompt, setPendingWatchedPrompt] = useState<{
    animeId: number;
    episodeNumber: number;
    title: string;
  } | null>(null);
  const pendingLaunchRef = useRef<{
    animeId: number;
    episodeNumber: number;
    title: string;
    launchedAt: number;
  } | null>(null);
  const leftAppAtRef = useRef<number | null>(null);
  const [expandedArcNames, setExpandedArcNames] = useState<Record<string, boolean>>({});
  const [epPage, setEpPage] = useState(1);
  const [epTotalPages, setEpTotalPages] = useState(1);
  const [loadingEps, setLoadingEps] = useState(false);
  const [epUsingFallback, setEpUsingFallback] = useState(false);
  const [hideFillers, setHideFillers] = useState(false);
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

  useEffect(() => {
    if (!animeId) return;
    const snap = initialMedia && initialMedia.id === animeId ? initialMedia : null;
    setDetail(snap);
    setResolvedMalId(snap?.idMal ?? null);
    setKitsuEpTitles({});
    setFranchiseEntries([]);
    setWatchOrderOpen(false);
    setWatchOrderMode('chronological');
    setWatchOrderFilter('all');
    setAiringBellOn(isTitleAiringAlertSubscribed(animeId));
    setSharingCard(false);
    setEpisodes([]);
    setRichEpisodes([]);
    setStoryArcs([]);
    setExpandedArcNames({});
    setEpPage(1);
    setEpTotalPages(1);
    setEpUsingFallback(false);
    setHideFillers(false);
    setFillerRanges([]);
    setCinemaCollectionParts([]);
    setCinemaRelated([]);
    setCatchUpResult(null);
    setCatchUpError('');
    setThemes({openings: [], endings: []});
    setLoadingThemes(false);
    setThemeTab('OP');
    setShowAllThemes(false);
    if (themeAudioRef.current) {
      themeAudioRef.current.pause();
      themeAudioRef.current.removeAttribute('src');
      themeAudioRef.current.load();
    }
    setActiveThemeTrack(null);
    setIsThemePlaying(false);
    setThemeProgress(0);
    setThemeDuration(0);
    setThemeAudioError('');
    setShowTrailer(false);
    setExpandSynopsis(false);
    setRevealSpoiler(false);
    setRequestOpen(false);
    setRequestSent(false);
    setSavedBanner('');
    setNewTagInput('');
    setCustomListPickerOpen(false);
    setShowReviewPanel(false);
    setEditingInlineProgress(false);
    setLinkAvailability({});
    setDubLookup(null);
    setSiteAvailability({});
    setCheckingGlobalSites(false);
    setShowHiddenSitesMenu(false);
    setPlayerMenuOpen(false);
    setPendingWatchedPrompt(null);
    pendingLaunchRef.current = null;
    leftAppAtRef.current = null;
    const initialTrack: AudioTrackOption =
      preferences.defaultAudio === 'eng_dub' || preferences.defaultAudio === 'hindi_dub'
        ? preferences.defaultAudio
        : 'sub';
    setWatchMirrorTab(initialTrack);
    setEpAudioFilter('sub');
    setChapters([]);
    setChapterChunkPage(0);
    setChapterVolumeFilter('all');
    setChaptersFallbackUrl('');
    setChapterTimedOut(false);
    setSourceAvailability(null);
    setActiveReaderIdx(null);
    setBatchDownloadProgress(null);

    let active = true;
    setLoadingDetail(true);
    const detailLoader =
      isCinemaMedia({id: animeId, type: snap?.type})
        ? fetchCinemaDetail(animeId)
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
        setDetail({
          ...snap,
          ...res,
          title: hasTitle ? res.title : snap.title,
          coverImage: hasCover ? res.coverImage : snap.coverImage,
          genres: res.genres?.length ? res.genres : snap.genres,
          imdbId: res.imdbId || snap.imdbId,
          imdbRating: res.imdbRating ?? snap.imdbRating,
          tmdbRating: res.tmdbRating ?? snap.tmdbRating,
          ratingSource: res.ratingSource ?? snap.ratingSource,
          seasonsCount: res.seasonsCount ?? snap.seasonsCount,
          runtimeMinutes: res.runtimeMinutes ?? snap.runtimeMinutes,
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

  const stopThemeAudio = useCallback(() => {
    themePlayReqIdRef.current += 1;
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
    if (!animeId) {
      stopThemeAudio();
    }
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

      audio.src = streamUrl;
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
    if (!activeThemeTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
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
  }, [activeThemeTrack, detail, isThemePlaying]);

  // Register reader overlay close handler for Android hardware back button
  useEffect(() => {
    if (!onRegisterReaderClose) return;
    if (activeReaderIdx !== null) {
      onRegisterReaderClose(() => setActiveReaderIdx(null));
    } else {
      onRegisterReaderClose(null);
    }
    return () => {
      onRegisterReaderClose(null);
    };
  }, [activeReaderIdx, onRegisterReaderClose]);

  const entry = animeId ? watchlist[animeId] : undefined;
  useEffect(() => {
    setRatingInput(entry?.rating ?? null);
    setMustWatchInput(entry?.mustWatch ?? false);
    setNoteInput(entry?.notes ?? '');
    setWatchedUpToDraft(entry?.episodesWatched ?? 0);
  }, [animeId, entry?.rating, entry?.mustWatch, entry?.notes, entry?.episodesWatched]);

  const isManga = isMangaMedia(detail);
  const isCinema = isCinemaMedia(detail);
  const resolvedTotalCount = useMemo(() => resolveKnownEpisodeCount(detail), [detail]);
  const title = useMemo(() => getPreferredTitle(detail?.title), [detail?.title]);
  const resolvedRating = useResolvedImdbRating(detail, !isManga);

  // Fetch AI filler ranges when applicable
  useEffect(() => {
    if (!detail || !title || title === 'Untitled') return;
    if (isManga || isCinema || detail.format === 'MOVIE' || !resolvedTotalCount || resolvedTotalCount < 12) {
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
    isManga,
    isCinema,
    resolvedTotalCount,
    preferences.aiApiKey,
    preferences.aiProvider,
    preferences.aiModel,
    preferences.aiBaseUrl,
  ]);

  const effectiveMalId = detail?.idMal || resolvedMalId || null;

  // Ensure idMal is always resolved for Anime (even when opened from cache/watchlist summary without idMal)
  useEffect(() => {
    if (!detail?.id || isManga || isCinema) return;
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
  }, [detail?.id, detail?.idMal, detail?.title?.romaji, detail?.title?.english, isManga, isCinema]);

  // Multi-hop zero-flicker franchise tree loader (with AbortController & request-ID guard)
  useEffect(() => {
    if (!detail?.id || isManga || isCinema) {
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
  }, [detail, isManga, isCinema]);

  const fallbackEpisodeTotal = useMemo(() => {
    if (resolvedTotalCount && resolvedTotalCount > 0) return resolvedTotalCount;
    if (detail?.nextAiringEpisode?.episode && detail.nextAiringEpisode.episode > 1) {
      return detail.nextAiringEpisode.episode - 1;
    }
    return Math.max(entry?.episodesWatched ?? 0, 12);
  }, [resolvedTotalCount, detail?.nextAiringEpisode?.episode, entry?.episodesWatched]);

  const loadEpisodeChecklist = useCallback(
    async (signalActive: () => boolean) => {
      if (!detail || isManga || detail.format === 'MOVIE') return;
      if (detail.status === 'NOT_YET_RELEASED') {
        if (signalActive()) {
          setEpisodes([]);
          setEpTotalPages(1);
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
    if (!detail?.id || isManga || isCinema) {
      setLoadingThemes(false);
      return;
    }

    let active = true;
    setLoadingThemes(true);
    const safetyTimer = setTimeout(() => {
      if (active) setLoadingThemes(false);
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
        setThemes(res);
        if (res.openings.length > 0) setThemeTab('OP');
        else if (res.endings.length > 0) setThemeTab('ED');
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(safetyTimer);
        if (active) setLoadingThemes(false);
      });

    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, [detail?.id, detail?.title?.romaji, detail?.title?.english, detail?.synonyms, effectiveMalId, title, isManga, isCinema]);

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
    if (!detail || isManga || isCinema || detail.format === 'MOVIE') return;

    let active = true;
    void loadEpisodeChecklist(() => active);
    void fetchAnimeEpisodesAndArcs({
      anilistId: detail.id,
      malId: effectiveMalId,
      title,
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
  }, [detail, isManga, isCinema, loadEpisodeChecklist, effectiveMalId, title, resolvedTotalCount]);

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

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('CHAPTER_FETCH_TIMEOUT')), 20000)
    );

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
        if (active) setLoadingChapters(false);
      });

    return () => {
      active = false;
    };
  }, [detail, isManga, title, selectedSourceId, compatibleMangaExtensions, suwayomiSources]);

  const directLinks = useMemo(() => {
    if (!detail || isManga) return [];
    return matchLinksForAnime(
      allDirectLinks,
      detail.id,
      [detail.title.english, detail.title.romaji, detail.title.native],
      detail.type
    );
  }, [allDirectLinks, detail, isManga]);

  // Probe stream link reachability asynchronously
  useEffect(() => {
    if (!detail || isManga || directLinks.length === 0) {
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
  }, [detail, isManga, directLinks]);

  // Resolve official English/Hindi dub availability for Anime
  useEffect(() => {
    if (!detail || isManga || isCinema || detail.status === 'NOT_YET_RELEASED') {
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
  }, [detail, isManga, isCinema]);

  const telegramDirectLinks = useMemo(
    () => directLinks.filter((l) => l.platformType !== 'website'),
    [directLinks]
  );

  const websiteDirectLinks = useMemo(
    () => directLinks.filter((l) => l.platformType === 'website'),
    [directLinks]
  );

  const audioAvailability = useMemo(() => {
    const directTracks = new Set(directLinks.flatMap((l) => deriveLinkAudioTracks(l)));
    return {
      hasSub: !isManga,
      hasEng:
        isCinema ||
        directTracks.has('eng_dub') ||
        Boolean(dubLookup?.hasEnglishDub),
      hasHindi:
        directTracks.has('hindi_dub') ||
        Boolean(dubLookup?.hasHindiDub),
    };
  }, [isManga, isCinema, directLinks, dubLookup]);

  // Keep Episode Hub audio filter aligned with verified audio availability on the active title
  useEffect(() => {
    const pref = preferences.defaultAudio;
    if (pref === 'hindi_dub' && audioAvailability.hasHindi) {
      setEpAudioFilter('hindi_dub');
    } else if (pref === 'eng_dub' && audioAvailability.hasEng) {
      setEpAudioFilter('eng_dub');
    } else {
      setEpAudioFilter('sub');
    }
  }, [animeId, preferences.defaultAudio, audioAvailability.hasEng, audioAvailability.hasHindi]);

  // Foreground-return detector for "Finished Ep X?" watched prompt
  useEffect(() => {
    const maybePromptOnReturn = () => {
      const pending = pendingLaunchRef.current;
      if (!pending) return;
      const baseline = leftAppAtRef.current ?? pending.launchedAt;
      if (Date.now() - baseline >= 4000) {
        setPendingWatchedPrompt({
          animeId: pending.animeId,
          episodeNumber: pending.episodeNumber,
          title: pending.title,
        });
        pendingLaunchRef.current = null;
        leftAppAtRef.current = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (pendingLaunchRef.current && !leftAppAtRef.current) {
          leftAppAtRef.current = Date.now();
        }
      } else if (document.visibilityState === 'visible') {
        maybePromptOnReturn();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    let capHandle: {remove: () => Promise<void>} | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({isActive}) => {
        if (!isActive) {
          if (pendingLaunchRef.current && !leftAppAtRef.current) {
            leftAppAtRef.current = Date.now();
          }
        } else {
          maybePromptOnReturn();
        }
      })
        .then((handle) => {
          capHandle = handle;
        })
        .catch(() => undefined);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (capHandle) void capHandle.remove();
    };
  }, []);

  const candidateGlobalSites = useMemo(() => {
    if (!detail || isManga) return [] as SearchSiteTemplate[];
    const hiddenSet = new Set(hiddenStreamSites);
    const activeSitePool = isCinema
      ? cinemaSearchTemplates.length > 0
        ? cinemaSearchTemplates
        : CINEMA_SEARCH_TEMPLATES
      : searchTemplates;

    // Never hide configured global websites based on audio classification or probe failures;
    // only exclude sites explicitly hidden by the user.
    return activeSitePool.filter((s) => !hiddenSet.has(s.name));
  }, [detail, isManga, hiddenStreamSites, isCinema, cinemaSearchTemplates, searchTemplates]);

  // Gate global streaming websites via cached /api/stream/check-availability title verification
  useEffect(() => {
    if (!detail || isManga || !title || title === 'Loading...' || title === 'Untitled') {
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
  }, [detail, isManga, title, candidateGlobalSites]);

  const orderedLanguageGroups = useMemo(() => {
    if (!detail || isManga) {
      return [] as {
        category: AudioTrackOption;
        label: string;
        isPreferred: boolean;
        direct: DirectLink[];
        sites: SearchSiteTemplate[];
      }[];
    }

    const baseDisplayOrder: AudioTrackOption[] = ['sub', 'eng_dub', 'hindi_dub'];
    const preferredTrack: AudioTrackOption =
      preferences.defaultAudio === 'eng_dub' || preferences.defaultAudio === 'hindi_dub'
        ? preferences.defaultAudio
        : 'sub';
    const orderedCats: AudioTrackOption[] = [
      preferredTrack,
      ...baseDisplayOrder.filter((c) => c !== preferredTrack),
    ];

    const grouped: {
      category: AudioTrackOption;
      label: string;
      isPreferred: boolean;
      direct: DirectLink[];
      sites: SearchSiteTemplate[];
    }[] = [];

    const combinedDirect = [...telegramDirectLinks, ...websiteDirectLinks];
    for (const cat of orderedCats) {
      const catDirect = combinedDirect.filter((l) => deriveLinkAudioTracks(l).includes(cat));
      const catSites = candidateGlobalSites.filter((s) =>
        deriveTemplateAudioTracks(s).includes(cat)
      );
      if (catDirect.length > 0 || catSites.length > 0) {
        grouped.push({
          category: cat,
          label: getWatchGroupAudioLabel(cat, isCinema),
          isPreferred: cat === preferredTrack,
          direct: catDirect,
          sites: catSites,
        });
      }
    }
    return grouped;
  }, [
    detail,
    isManga,
    isCinema,
    telegramDirectLinks,
    websiteDirectLinks,
    candidateGlobalSites,
    preferences.defaultAudio,
  ]);

  const seasonPills = useMemo<SeasonPillItem[]>(() => {
    if (!detail || isManga || isCinema) {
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
  }, [detail, franchiseEntries, isManga, isCinema]);

  const watchOrderList = useMemo<WatchOrderEntry[]>(() => {
    return buildWatchOrderEntries(seasonPills, watchOrderMode, watchOrderFilter);
  }, [seasonPills, watchOrderMode, watchOrderFilter]);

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
      .sort(
        (a, b) =>
          (RELATION_PRIORITY[a.relationType] ?? 99) - (RELATION_PRIORITY[b.relationType] ?? 99)
      );
  }, [detail?.relations, seasonPills]);

  const adaptationBridgeEdge = useMemo(() => {
    const edges = detail?.relations?.edges ?? [];
    const targetType = isManga ? 'ANIME' : 'MANGA';
    return edges.find((e) => e.relationType === 'ADAPTATION' && e.node.type === targetType) ?? null;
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
      const isFiller = Boolean(rich?.kind === 'filler' || (!rich?.kind && (ep.filler || rich?.filler)));
      const isMixed = Boolean(!isFiller && rich?.kind === 'mixed');
      const isRecap = Boolean(!isFiller && !isMixed && (ep.recap || rich?.recap));
      const kind: 'canon' | 'mixed' | 'filler' = isFiller
        ? 'filler'
        : isMixed || isRecap
        ? 'mixed'
        : 'canon';

      const jikanTitle = (ep.title || '').trim();
      const romajiTitle = (ep.title_romanji || '').trim();
      const richTitle = (rich?.title || '').trim();
      const kitsuTitle = (kitsuEpTitles[ep.mal_id] || '').trim();
      const streamTitle = (streamingTitleMap.get(ep.mal_id) || '').trim();

      const resolvedTitle = !isGenericEpTitle(jikanTitle, ep.mal_id)
        ? jikanTitle
        : !isGenericEpTitle(romajiTitle, ep.mal_id)
        ? romajiTitle
        : !isGenericEpTitle(richTitle, ep.mal_id)
        ? richTitle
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
        aired: ep.aired || rich?.aired || null,
      };
    });
  }, [episodes, richEpisodes, kitsuEpTitles, streamingTitleMap]);

  const fillerEpisodeCount = useMemo(() => {
    if (richEpisodes.length > 0) {
      return richEpisodes.filter((r) => r.kind === 'filler' || r.filler).length;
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

  useEffect(() => {
    if (!playerMenuOpen) return;
    const updateClamp = () => {
      const rect = playerMenuWrapperRef.current?.getBoundingClientRect();
      if (!rect || typeof window === 'undefined') {
        setPlayerMenuShiftX(0);
        return;
      }
      const viewportW = window.innerWidth || 390;
      const menuW = Math.min(256, Math.max(200, viewportW - 32));
      const minLeft = 16;
      const maxLeft = Math.max(minLeft, viewportW - 16 - menuW);
      const clampedLeft = Math.max(minLeft, Math.min(rect.left, maxLeft));
      setPlayerMenuShiftX(Math.round(clampedLeft - rect.left));
    };
    updateClamp();
    const handleOutside = (e: PointerEvent) => {
      if (
        playerMenuWrapperRef.current &&
        e.target instanceof Node &&
        !playerMenuWrapperRef.current.contains(e.target)
      ) {
        setPlayerMenuOpen(false);
      }
    };
    window.addEventListener('resize', updateClamp);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      window.removeEventListener('resize', updateClamp);
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, [playerMenuOpen]);

  if (!animeId) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleStatusChange = async (status: WatchStatus) => {
    if (!detail) return;
    if (status === 'completed' && detail.status === 'RELEASING') {
      return;
    }
    const maxChap = isManga
      ? chapters.reduce((m, c) => Math.max(m, Math.round(c.numericChapter ?? 0)), 0)
      : 0;
    const autoFillCount =
      status === 'completed'
        ? resolvedTotalCount || maxChap || (detail.format === 'MOVIE' ? 1 : 0)
        : undefined;
    await upsertWatchlist(
      detail,
      {
        status,
        ...(autoFillCount && autoFillCount > 0 ? {episodesWatched: autoFillCount} : {}),
      },
      status === 'watching' || status === 'completed'
    );
  };

  const handleProgressDelta = async (delta: number) => {
    if (!detail) return;
    if (delta === 1 && entry && !isManga && detail.format !== 'MOVIE') {
      await incrementEpisode(entry, {isReleasing: detail.status === 'RELEASING'});
      return;
    }
    const current = entry?.episodesWatched ?? 0;
    const isMovie = !isManga && detail.format === 'MOVIE';
    const availableCap = computeAvailableEpisodeCap(detail, totalCount);
    const totalLimit =
      availableCap ??
      (isManga ? totalCount ?? 5000 : totalCount ?? (isMovie ? 1 : 5000));
    const next = Math.max(0, Math.min(totalLimit, current + delta));
    const maxKnown = availableCap ?? totalCount;
    const isReleasing = detail.status === 'RELEASING';
    const nextStatus: WatchStatus =
      isMovie
        ? next >= 1
          ? 'completed'
          : 'watching'
        : !isReleasing && maxKnown && next >= maxKnown
        ? 'completed'
        : entry?.status === 'watch_later' && next > 0
        ? 'watching'
        : entry?.status ?? 'watching';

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
      detail,
      {
        episodesWatched: next,
        watchedEpisodeNumbers,
        status: nextStatus,
      },
      !entry && next > 0
    );
  };

  const handleSetWatchedUpTo = async (targetCount: number) => {
    if (!detail) return;
    const availableCap = computeAvailableEpisodeCap(detail, resolvedTotalCount);
    const totalLimit =
      availableCap ??
      resolvedTotalCount ??
      (detail.format === 'MOVIE' ? 1 : 5000);
    const clamped = Math.max(0, Math.min(totalLimit, Math.round(targetCount)));
    const nextNums = Array.from({length: Math.min(clamped, 1000)}, (_, idx) => idx + 1);
    const isReleasing = detail.status === 'RELEASING';
    const nextStatus: WatchStatus =
      !isReleasing && resolvedTotalCount && clamped >= resolvedTotalCount
        ? 'completed'
        : entry?.status ?? 'watching';
    await upsertWatchlist(detail, {
      episodesWatched: clamped,
      watchedEpisodeNumbers: nextNums,
      status: nextStatus,
    });
  };

  const preferredVideoPlayer = normalizePreferredVideoPlayer(preferences.preferredVideoPlayer);

  const handleTogglePlayerMenu = () => {
    setPlayerMenuOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined') {
        const rect = playerMenuWrapperRef.current?.getBoundingClientRect();
        if (rect) {
          const viewportW = window.innerWidth || 390;
          const menuW = Math.min(256, Math.max(200, viewportW - 32));
          const minLeft = 16;
          const maxLeft = Math.max(minLeft, viewportW - 16 - menuW);
          const clampedLeft = Math.max(minLeft, Math.min(rect.left, maxLeft));
          setPlayerMenuShiftX(Math.round(clampedLeft - rect.left));
        } else {
          setPlayerMenuShiftX(0);
        }
      }
      return next;
    });
  };

  const handleSelectVideoPlayer = (player: PreferredVideoPlayer) => {
    saveStoredPreferredVideoPlayer(player);
    updatePreferences({preferredVideoPlayer: player});
    setPlayerMenuOpen(false);
    showToast(`Default video player set to ${getVideoPlayerLabel(player)}`, 'success');
  };

  const handlePlayEpisodeInExternalPlayer = async (episodeNumber: number) => {
    if (!detail) return;

    if (preferredVideoPlayer === 'browser') {
      const resolved = resolveBestEpisodeLaunchUrl({
        title,
        mediaType: detail.type,
        episodeNumber,
        audioTrack: epAudioFilter,
        directLinks,
        siteTemplates: candidateGlobalSites,
        hiddenStreamSites,
        lastUsedSiteUrl: entry?.lastUsedSiteUrl,
        lastUsedSiteName: entry?.lastUsedSiteName,
      });

      void recordLastUsedSite(detail, resolved.sourceName, resolved.url);
      pendingLaunchRef.current = {
        animeId: detail.id,
        episodeNumber,
        title,
        launchedAt: Date.now(),
      };
      leftAppAtRef.current = Date.now();
      showToast(
        `Opening Ep ${episodeNumber} via ${resolved.sourceName} in ${getVideoPlayerLabel(preferredVideoPlayer)}`,
        'info'
      );

      await launchEpisodeInVideoPlayer({
        url: resolved.url,
        player: preferredVideoPlayer,
        title,
        episodeNumber,
      });
      return;
    }

    if (resolvingEpisodeNum !== null) return;
    setResolvingEpisodeNum(episodeNumber);
    setStreamResolveStatus('Resolving direct stream...');

    try {
      const altTitles = [
        detail.title.romaji,
        detail.title.english,
        detail.title.native,
        ...(detail.synonyms || []),
      ].filter((v): v is string => Boolean(v && v.trim()));

      const stream = await resolveEpisodeDirectStream({
        baseUrl: streamResolverUrl,
        providers: streamProviders,
        title,
        altTitles,
        malId: detail.idMal,
        anilistId: detail.id,
        episodeNumber,
        audioTrack: epAudioFilter,
        onStatus: (statusMsg) => {
          setStreamResolveStatus(statusMsg);
        },
      });

      pendingLaunchRef.current = {
        animeId: detail.id,
        episodeNumber,
        title,
        launchedAt: Date.now(),
      };
      leftAppAtRef.current = Date.now();
      void recordLastUsedSite(detail, `Consumet · ${stream.provider}`, stream.url);

      await launchEpisodeInVideoPlayer({
        url: stream.url,
        player: preferredVideoPlayer,
        title,
        episodeNumber,
        referer: stream.referer,
        userAgent: stream.userAgent,
      });

      showToast(
        `Launching Ep ${episodeNumber} in ${getVideoPlayerLabel(preferredVideoPlayer)}`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Could not find a direct video stream for this episode.',
        'error'
      );
    } finally {
      setResolvingEpisodeNum(null);
      setStreamResolveStatus('');
    }
  };

  const handleConfirmWatchedPrompt = async () => {
    if (!pendingWatchedPrompt || !detail || detail.id !== pendingWatchedPrompt.animeId) {
      setPendingWatchedPrompt(null);
      return;
    }
    const targetEp = pendingWatchedPrompt.episodeNumber;
    setPendingWatchedPrompt(null);
    if (targetEp === (entry?.episodesWatched ?? 0) + 1) {
      await handleProgressDelta(1);
    } else if (!watchedSet.has(targetEp)) {
      await toggleEpisodeNumber(detail, targetEp);
    }
    showToast(`Marked Episode ${targetEp} watched`, 'success');
  };

  const handleCatchMeUp = async () => {
    if (!detail || currentProgress <= 0) return;
    setCatchUpLoading(true);
    setCatchUpError('');
    try {
      const recap = await fetchCatchMeUp({
        anilistId: detail.id,
        title,
        episodeLimit: currentProgress,
        mediaType: isManga ? 'MANGA' : 'ANIME',
        apiKey: preferences.aiApiKey,
        aiProvider: preferences.aiProvider,
        aiModel: preferences.aiModel,
        aiBaseUrl: preferences.aiBaseUrl,
      });
      setCatchUpResult(recap);
    } catch (err) {
      setCatchUpError(err instanceof Error ? err.message : 'Unable to generate recap.');
    } finally {
      setCatchUpLoading(false);
    }
  };

  const handleSaveReview = async () => {
    if (!detail) return;
    setSavingReview(true);
    setSavedBanner('');
    try {
      const ok = await upsertWatchlist(
        detail,
        {
          status: entry?.status ?? 'watching',
          rating: ratingInput,
          mustWatch: mustWatchInput,
          notes: noteInput,
        },
        true
      );
      if (ok) {
        setSavedBanner('Saved & shared with friends');
        setTimeout(() => setSavedBanner(''), 2500);
      }
    } finally {
      setSavingReview(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const ok = await submitAnimeRequest(detail, requestNote);
    if (ok) {
      setRequestSent(true);
      setTimeout(() => setRequestOpen(false), 1400);
    }
  };

  const handleAddTag = async (rawTag: string) => {
    if (!detail) return;
    const cleaned = rawTag.trim().slice(0, 32);
    if (!cleaned) return;
    const existing = entry?.customTags ?? [];
    if (!existing.includes(cleaned)) {
      await updateWatchlistTags(detail, [...existing, cleaned]);
    }
    setNewTagInput('');
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!detail) return;
    const next = (entry?.customTags ?? []).filter((t) => t !== tagToRemove);
    await updateWatchlistTags(detail, next);
  };

  const handleReportDeadLink = async (link: DirectLink) => {
    setReportedLinks((prev) => ({...prev, [link.id]: true}));
    await reportBrokenLink(link, 'Broken or dead link reported by user');
  };

  const bannerSrc = preferences.dataSaver ? '' : detail?.bannerImage || FALLBACK_BANNER;
  const coverSrc = preferences.dataSaver
    ? detail?.coverImage?.large || detail?.coverImage?.extraLarge || ''
    : detail?.coverImage?.extraLarge || detail?.coverImage?.large || '';
  const studioOrAuthor = isManga
    ? detail?.staff?.edges?.[0]?.node?.name?.full || null
    : detail?.studios?.nodes?.[0]?.name || null;

  const watchedSet = new Set(entry?.watchedEpisodeNumbers ?? []);
  const fetchedMaxChapter = isManga
    ? chapters.reduce((m, c) => Math.max(m, Math.round(c.numericChapter ?? 0)), 0)
    : 0;
  const fetchedEpisodeMax =
    !isManga && !isCinema && episodes.length > 0
      ? episodes.reduce((m, ep) => Math.max(m, ep.mal_id || 0), 0)
      : 0;
  const totalCount = isManga
    ? resolvedTotalCount ?? (fetchedMaxChapter > 0 ? fetchedMaxChapter : null)
    : resolvedTotalCount ??
      (detail?.format === 'MOVIE' ? 1 : fetchedEpisodeMax > 0 ? fetchedEpisodeMax : null);
  const availableCap = detail ? computeAvailableEpisodeCap(detail, totalCount) : null;
  const currentProgress = entry?.episodesWatched ?? 0;
  const canonRemaining = (() => {
    if (richEpisodes.length > 0) {
      return richEpisodes.filter((ep) => {
        if (ep.kind === 'filler' || ep.filler) return false;
        const isWatched =
          watchedSet.has(ep.number) ||
          (!entry?.watchedEpisodeNumbers?.length && currentProgress >= ep.number);
        return !isWatched;
      }).length;
    }
    if (totalCount === null) return null;
    if (mergedEpisodes.length > 0) {
      const fillerBeforeOrEqual = mergedEpisodes.filter(
        (ep) => ep.filler && ep.mal_id <= currentProgress
      ).length;
      const fillersRemaining = Math.max(0, fillerEpisodeCount - fillerBeforeOrEqual);
      return Math.max(0, totalCount - currentProgress - fillersRemaining);
    }
    return Math.max(0, totalCount - currentProgress - fillerEpisodeCount);
  })();
  const progressPct = totalCount
    ? Math.min(100, Math.round((currentProgress / totalCount) * 100))
    : 0;
  const unitLabel = isManga ? 'Ch' : detail?.format === 'MOVIE' ? 'Movie' : 'Eps';
  const statusOptions = isManga ? MANGA_STATUS_OPTIONS : ANIME_STATUS_OPTIONS;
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
    setDownloadingChapterIds((prev) => ({...prev, [ch.id]: true}));
    try {
      const res = await fetchMangaPages(ch, preferences.dataSaver, detail.id);
      if (res.pages.length > 0) {
        await saveOfflineChapter({
          anilistId: detail.id,
          mangaTitle: title,
          coverImage: coverSrc || undefined,
          chapter: ch,
          pages: res.pages,
        });
        setOfflineChapterIds((prev) => {
          const next = new Set(prev);
          next.add(ch.id);
          return next;
        });
      }
    } catch {
      // ignore download error
    } finally {
      setDownloadingChapterIds((prev) => ({...prev, [ch.id]: false}));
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
        const ch = queue[i];
        try {
          const res = await fetchMangaPages(ch, preferences.dataSaver, detail.id);
          if (res.pages.length > 0) {
            await saveOfflineChapter({
              anilistId: detail.id,
              mangaTitle: title,
              coverImage: coverSrc || undefined,
              chapter: ch,
              pages: res.pages,
            });
            setOfflineChapterIds((prev) => {
              const next = new Set(prev);
              next.add(ch.id);
              return next;
            });
          }
        } catch {
          // continue next chapter
        }
        setBatchDownloadProgress({done: i + 1, total: queue.length, rangeLabel});
      }
    } finally {
      setBatchDownloadProgress(null);
    }
  };

  const filteredEpisodes = hideFillers
    ? mergedEpisodes.filter((ep) => !ep.filler)
    : mergedEpisodes;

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
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2000);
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

  return createPortal(
    <div
      className="fixed inset-0 z-[100] w-full max-w-full overflow-x-hidden overflow-y-auto bg-[var(--rx-bg)]/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Floating Bar with Android Safe Area Inset */}
      <div className="sticky top-0 z-30 pt-[max(env(safe-area-inset-top),2.25rem)] bg-[var(--rx-bg)]/85 backdrop-blur-md border-b border-[var(--rx-border)]">
        <div className="flex items-center justify-between px-4 sm:px-6 h-14 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-2 text-sm font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back</span>
          </button>
          <span className="font-display text-sm font-semibold text-[var(--rx-text)] truncate max-w-[50%]">
            {title}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {isManga && (
              <button
                type="button"
                onClick={() => {
                  if (detail) void recordLastUsedSite(detail, 'WebView', mangaWebUrl);
                  void openExternalReaderUrl(mangaWebUrl);
                }}
                title="Open in WebView"
                aria-label="Open manga in WebView"
                className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] flex items-center justify-center text-xs font-semibold text-[var(--rx-text)] hover:border-[var(--rx-accent)] transition-colors"
              >
                <Globe className="w-4 h-4 text-[var(--rx-accent-bright)]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleShareTitle()}
              aria-label="Share title link"
              className="min-h-[40px] px-3 -mr-1 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] flex items-center gap-1.5 text-xs font-semibold text-[var(--rx-text)] hover:border-[var(--rx-accent)] transition-colors"
            >
              {shareCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto pb-24">
        {/* Hero Banner (Compact atmospheric backdrop so Episodes sit above the fold on mobile) */}
        <div
          className={`relative ${
            preferences.dataSaver ? 'h-20 sm:h-28' : 'h-32 sm:h-48'
          } w-full overflow-hidden bg-[var(--rx-surface)]`}
        >
          {(bannerSrc || coverSrc) && !preferences.dataSaver ? (
            <>
              {coverSrc && (
                <img
                  src={coverSrc}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover blur-md scale-110 opacity-45"
                />
              )}
              {bannerSrc && bannerSrc !== FALLBACK_BANNER && (
                <img
                  src={bannerSrc}
                  alt={title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                  className="relative w-full h-full object-cover opacity-75"
                />
              )}
            </>
          ) : (
            <div
              className="w-full h-full opacity-40"
              style={{
                background:
                  'radial-gradient(circle at top right, var(--rx-accent-soft), transparent 70%)',
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--rx-bg)] via-[var(--rx-bg)]/65 to-transparent" />
        </div>

        <div
          className={`px-4 sm:px-6 ${
            preferences.dataSaver ? '-mt-10 sm:-mt-16' : '-mt-14 sm:-mt-20'
          } relative z-10 space-y-4 sm:space-y-6`}
        >
          {/* Poster + Title + Metadata */}
          <div className="flex flex-row gap-3.5 sm:gap-5 items-start">
            <div className="w-24 sm:w-36 aspect-[2/3] rounded-2xl overflow-hidden bg-[var(--rx-surface)] border border-white/15 shrink-0 shadow-2xl">
              {coverSrc ? (
                <img
                  src={coverSrc}
                  alt={title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  {isManga ? (
                    <BookOpen className="w-8 h-8 text-[var(--rx-accent)]" />
                  ) : (
                    <Film className="w-8 h-8 text-[var(--rx-accent)]" />
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-2 pt-2 sm:pt-5">
              {loadingDetail && !detail ? (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-6 w-48 sm:w-64 bg-white/10 rounded-lg" />
                  <div className="h-4 w-36 sm:w-48 bg-white/10 rounded-lg" />
                </div>
              ) : (
                <>
                  <div className="space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <h1 className="font-display text-lg sm:text-3xl font-bold text-[var(--rx-text)] leading-tight [text-wrap:balance]">
                        {title}
                      </h1>
                      {detail && !isManga && !isCinema && seasonPills.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => setWatchOrderOpen(true)}
                          className="hidden sm:inline-flex min-h-[32px] px-2.5 rounded-xl bg-[var(--rx-surface)]/95 hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-accent)]/45 text-xs font-semibold text-white items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0 transition-colors"
                        >
                          <ListOrdered className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                          <span>Watch Order · {seasonPills.length}</span>
                        </button>
                      )}
                    </div>
                    {detail?.title.romaji && detail.title.romaji !== title && (
                      <p className="text-xs sm:text-sm text-[var(--rx-text-muted)] truncate">
                        {detail.title.romaji}
                      </p>
                    )}
                  </div>

                  {/* Unboxed Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[var(--rx-text-muted)] tabular-nums">
                    <span>
                      {isManga
                        ? getOriginLabel(detail?.countryOfOrigin, detail?.format)
                        : isCinema
                        ? detail?.format === 'MOVIE'
                          ? 'Movie'
                          : detail?.countryOfOrigin === 'KR'
                          ? 'K-Drama'
                          : 'TV Series'
                        : detail?.format?.replace('_', ' ') || 'TV'}
                    </span>
                    {(() => {
                      if (isManga) {
                        const mangaLabel = detail?.chapters
                          ? `${detail.chapters} Chapters`
                          : fetchedMaxChapter > 0
                          ? `${fetchedMaxChapter}+ Chapters`
                          : detail?.volumes
                          ? `${detail.volumes} Volumes`
                          : detail?.status === 'NOT_YET_RELEASED'
                          ? 'Upcoming'
                          : 'Ongoing';
                        return (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{mangaLabel}</span>
                          </>
                        );
                      }
                      if (detail?.format === 'MOVIE') {
                        if (detail?.status === 'NOT_YET_RELEASED') {
                          return (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Upcoming</span>
                            </>
                          );
                        }
                        const mins = detail.runtimeMinutes || detail.duration || 0;
                        if (mins > 0) {
                          const hrs = Math.floor(mins / 60);
                          const rem = mins % 60;
                          const runtimeFmt = hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
                          return (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{runtimeFmt}</span>
                            </>
                          );
                        }
                        return null;
                      }
                      const epLabel =
                        detail?.status === 'NOT_YET_RELEASED'
                          ? 'Upcoming'
                          : detail?.episodes
                          ? `${detail.episodes} Episodes`
                          : totalCount && totalCount > 0
                          ? `${totalCount}+ Episodes`
                          : detail?.status === 'RELEASING'
                          ? 'Ongoing'
                          : 'Episodes TBA';
                      return (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{epLabel}</span>
                        </>
                      );
                    })()}
                    {detail?.seasonsCount && detail.seasonsCount > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{detail.seasonsCount} Seasons</span>
                      </>
                    )}
                    {(() => {
                      if (isManga) {
                        if (isUnreleasedMedia(detail) || !detail?.averageScore) return null;
                        return (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-400 font-mono font-bold">
                              ★ {(detail.averageScore / 10).toFixed(1)}
                            </span>
                          </>
                        );
                      }
                      if (!resolvedRating) return null;
                      const sourceLabel =
                        resolvedRating.source === 'imdb'
                          ? 'IMDb'
                          : resolvedRating.source === 'tmdb'
                          ? 'TMDB'
                          : '';
                      if (resolvedRating.source === 'imdb') {
                        return (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={
                                resolvedRating.url ||
                                (resolvedRating.imdbId || detail?.imdbId
                                  ? `https://www.imdb.com/title/${resolvedRating.imdbId || detail?.imdbId}/`
                                  : `https://www.imdb.com/find/?q=${encodeURIComponent(title)}`)
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-400 font-mono font-bold hover:bg-amber-400/25"
                            >
                              ★ {resolvedRating.rating.toFixed(1)} IMDb
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </>
                        );
                      }
                      return (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-400 font-mono font-bold">
                            ★ {resolvedRating.rating.toFixed(1)}
                            {sourceLabel ? ` ${sourceLabel}` : ''}
                          </span>
                        </>
                      );
                    })()}
                    {studioOrAuthor && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--rx-accent-text)]">{studioOrAuthor}</span>
                      </>
                    )}
                  </div>

                  {/* Audio Availability Badges + Compact Mobile Watch Order */}
                  {(audioAvailability.hasSub ||
                    audioAvailability.hasEng ||
                    audioAvailability.hasHindi ||
                    (detail && !isManga && !isCinema && seasonPills.length >= 2)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {audioAvailability.hasSub && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[10px] font-bold text-[var(--rx-text)]">
                          {isCinema ? 'Sub' : 'CC Sub'}
                        </span>
                      )}
                      {audioAvailability.hasEng && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 text-[10px] font-bold text-[var(--rx-accent-text)]">
                          {isCinema
                            ? 'English'
                            : dubLookup?.dubEpisodes && dubLookup.dubEpisodes > 0
                            ? `Eng Dub · ${dubLookup.dubEpisodes} Eps`
                            : 'Eng Dub'}
                        </span>
                      )}
                      {audioAvailability.hasHindi && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-secondary-soft)] border border-[var(--rx-secondary)]/35 text-[10px] font-bold text-[var(--rx-secondary-text)]">
                          {isCinema
                            ? 'Hindi'
                            : dubLookup?.hindiEpisodes && dubLookup.hindiEpisodes > 0
                            ? `Hindi Dub · ${dubLookup.hindiEpisodes} Eps`
                            : 'Hindi Dub'}
                        </span>
                      )}
                      {detail && !isManga && !isCinema && seasonPills.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => setWatchOrderOpen(true)}
                          className="sm:hidden px-2 py-0.5 rounded-md bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-accent)]/45 text-[10px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ListOrdered className="w-3 h-3 text-[var(--rx-accent-bright)]" />
                          <span>Watch Order · {seasonPills.length}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {(() => {
                    const conciseStatus =
                      detail?.status === 'RELEASING'
                        ? isManga
                          ? 'Publishing'
                          : 'Airing'
                        : detail?.status === 'NOT_YET_RELEASED'
                        ? 'Upcoming'
                        : detail?.status === 'FINISHED'
                        ? 'Finished'
                        : detail?.status === 'CANCELLED'
                        ? 'Cancelled'
                        : detail?.status === 'HIATUS'
                        ? 'Hiatus'
                        : detail?.status || '';
                    const releaseYear = detail?.startDate?.year || detail?.seasonYear || null;
                    const runtimeMins =
                      !isManga && detail?.format !== 'MOVIE'
                        ? detail?.runtimeMinutes || detail?.duration || null
                        : null;
                    const summaryParts = [
                      conciseStatus,
                      releaseYear ? String(releaseYear) : '',
                      runtimeMins ? `${runtimeMins}m` : '',
                    ].filter(Boolean);
                    if (summaryParts.length === 0) return null;
                    return (
                      <p className="text-xs text-[var(--rx-text-muted)] font-medium tabular-nums">
                        {summaryParts.join(' · ')}
                      </p>
                    );
                  })()}

                  {detail?.genres && detail.genres.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {detail.genres.slice(0, 4).map((genre) => (
                        <span
                          key={genre}
                          className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[10px] font-medium text-[var(--rx-text-muted)]"
                        >
                          {genre}
                        </span>
                      ))}
                    </div>
                  )}

                  {detail?.nextAiringEpisode && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-mono tabular-nums text-[var(--rx-secondary)]">
                        <Clock className="w-3 h-3" />
                        <span>
                          Ep {detail.nextAiringEpisode.episode} in{' '}
                          {formatCountdown(detail.nextAiringEpisode.airingAt)}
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
                        className={`min-h-[26px] px-2 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 transition ${
                          airingBellOn
                            ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)]'
                            : 'bg-[var(--rx-surface)] border-white/15 text-[var(--rx-text-muted)] hover:text-white'
                        }`}
                      >
                        {airingBellOn ? (
                          <BellRing className="w-3 h-3 text-[var(--rx-accent-bright)]" />
                        ) : (
                          <Bell className="w-3 h-3" />
                        )}
                        <span>{airingBellOn ? 'Alert Active' : 'Notify Ep'}</span>
                      </button>
                    </div>
                  )}

                  {/* Quick Action: Manga/Anime Chapter Bridge */}
                  {detail && adaptationBridgeEdge && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onNavigateAnime(adaptationBridgeEdge.node.id)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 transition"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>
                          {isManga ? 'Watch Anime Adaptation' : 'Continue in Manga Reader'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Cinema Seasons Pills (TMDB) */}
                  {detail?.cinemaSeasons && detail.cinemaSeasons.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rx-text-muted)]">
                        Seasons ({detail.cinemaSeasons.length})
                      </div>
                      <div className="flex flex-wrap gap-2 pb-1">
                        {detail.cinemaSeasons.map((cs) => (
                          <div
                            key={cs.seasonNumber}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--rx-border)] bg-[var(--rx-surface)] text-[var(--rx-text)]"
                          >
                            S{cs.seasonNumber}: {cs.episodeCount} Eps
                            {cs.airDate ? ` · ${cs.airDate.slice(0, 4)}` : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Horizontal Poster Card Carousel for Cinema Franchise & Sequels */}
          {detail && isCinema && cinemaCollectionParts.length > 1 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h2 className="font-display text-base font-semibold text-white">
                    Franchise &amp; Sequels
                  </h2>
                </div>
                <span className="text-xs font-mono text-[var(--rx-accent-text)] tabular-nums">
                  {cinemaCollectionParts.length} Titles
                </span>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {cinemaCollectionParts.map((part, idx) => {
                  const isCurrent = part.id === detail.id;
                  const partTitle = getPreferredTitle(part.title);
                  const partCover = part.coverImage?.extraLarge || part.coverImage?.large || '';
                  const partYear = part.startDate?.year || part.seasonYear || null;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        if (!isCurrent) onNavigateAnime(part.id);
                      }}
                      className={`w-36 shrink-0 text-left group rounded-xl overflow-hidden transition-all border ${
                        isCurrent
                          ? 'ring-2 ring-[var(--rx-accent)] border-[var(--rx-accent)] bg-[var(--rx-accent-soft)]/25'
                          : 'bg-[var(--rx-surface)]/80 border-white/8 hover:border-[var(--rx-accent)]/60'
                      }`}
                    >
                      <div className="aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                        {partCover ? (
                          <img
                            src={partCover}
                            alt={partTitle}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Film className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="text-[11px] font-semibold text-[var(--rx-secondary)] truncate">
                          Part {idx + 1}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                          {partTitle}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate tabular-nums">
                          {partYear || 'Movie'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Compact Progress Tracking Section */}
          {detail && (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                  {isManga ? 'Your Reading Progress' : 'Your Watch Progress'}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {detail.format !== 'MOVIE' && currentProgress > 0 && (
                    <button
                      type="button"
                      disabled={catchUpLoading}
                      onClick={() => void handleCatchMeUp()}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/35 text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-60 transition whitespace-nowrap"
                    >
                      {catchUpLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <span>✨</span>
                      )}
                      <span>Catch Me Up</span>
                    </button>
                  )}
                  {user && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setCustomListPickerOpen((v) => !v)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3 text-[var(--rx-accent-bright)]" />
                        <span>Custom List</span>
                      </button>
                      {customListPickerOpen && (
                        <div className="absolute right-0 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#12151E] border border-white/15 p-2 shadow-2xl z-30 space-y-1">
                          {customLists.filter((l) => l.uid === user.uid).length === 0 ? (
                            <p className="text-[11px] text-slate-400 p-2">
                              Create a custom folder in My Lists first.
                            </p>
                          ) : (
                            customLists
                              .filter((l) => l.uid === user.uid)
                              .map((list) => {
                                const savedInList = list.anilistIds.includes(detail.id);
                                return (
                                  <button
                                    key={list.id}
                                    type="button"
                                    onClick={() => void toggleItemInCustomList(list.id, detail.id)}
                                    className="w-full px-2.5 py-2 rounded-xl hover:bg-white/8 flex items-center justify-between gap-2 text-xs text-left text-white"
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
                        setSharingCard(true);
                        void generateCompletionShareCardBlob({
                          title,
                          formatLabel: isManga
                            ? getOriginLabel(detail.countryOfOrigin, detail.format)
                            : detail.format?.replace('_', ' ') || 'Anime',
                          progressText: totalCount
                            ? `${currentProgress} / ${totalCount} ${unitLabel}`
                            : `${currentProgress} ${unitLabel}`,
                          rating: entry.rating,
                          genres: detail.genres,
                          coverImage: coverSrc || undefined,
                          userName: currentUserProfile.displayName || user?.displayName || 'Hunter',
                          rankTitle: computeSeasonalRank(xpStats.seasonalXP).rank,
                        })
                          .then((blob) =>
                            shareOrDownloadCardBlob({
                              blob,
                              fileName: `${title}-completed-ryuxy.png`,
                              title: `${title} — Completed on Ryuxy`,
                              text: `Completed ${title} on Ryuxy!`,
                            })
                          )
                          .catch(() => undefined)
                          .finally(() => setSharingCard(false));
                      }}
                      className="min-h-[28px] px-2 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-60 transition"
                    >
                      {sharingCard ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3 h-3" />
                      )}
                      <span>Share Card</span>
                    </button>
                  )}
                  {entry && (
                    <button
                      type="button"
                      onClick={() => void removeFromWatchlist(detail.id)}
                      className="min-h-[28px] px-1.5 flex items-center gap-1 text-[11px] text-slate-400 hover:text-[var(--rx-secondary)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Single-Row Status Pill Bar */}
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {statusOptions.map((opt) => {
                  const active = entry?.status === opt.value;
                  const lockedReleasing =
                    opt.value === 'completed' && detail.status === 'RELEASING';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={lockedReleasing}
                      title={
                        lockedReleasing
                          ? 'Ongoing titles cannot be marked Completed until finished'
                          : undefined
                      }
                      onClick={() => void handleStatusChange(opt.value)}
                      className={`min-h-[36px] px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                        active
                          ? 'bg-[var(--rx-accent)] text-white shadow-sm'
                          : lockedReleasing
                          ? 'bg-[var(--rx-bg)]/40 text-slate-500 border border-white/5 opacity-50 cursor-not-allowed'
                          : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {detail.status === 'RELEASING' && (
                <p className="text-[10px] text-amber-300/90 leading-tight">
                  Ongoing title — stays in {isManga ? 'Reading' : 'Watching'} until it finishes.
                </p>
              )}

              {/* Integrated Compact Progress Bar + Tappable Inline Episode Editor + - / +1 Controls */}
              <div className="flex items-center gap-3 pt-0.5">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-slate-400 shrink-0 whitespace-nowrap">
                      {isManga
                        ? 'Chapters Read'
                        : detail.format === 'MOVIE'
                        ? 'Movie Progress'
                        : 'Progress'}
                    </span>

                    {detail.format !== 'MOVIE' && editingInlineProgress ? (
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
                          max={availableCap ?? totalCount ?? 5000}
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
                        disabled={detail.format === 'MOVIE'}
                        onClick={() => {
                          if (detail.format === 'MOVIE') return;
                          setWatchedUpToDraft(currentProgress);
                          setEditingInlineProgress(true);
                        }}
                        title={
                          detail.format === 'MOVIE' ? undefined : 'Tap to type episode count'
                        }
                        className={`font-mono text-white font-semibold shrink-0 inline-flex items-center gap-1 whitespace-nowrap ${
                          detail.format !== 'MOVIE'
                            ? 'hover:text-[var(--rx-accent-text)] cursor-pointer'
                            : ''
                        }`}
                      >
                        {!isManga && detail.format === 'MOVIE' ? (
                          <span className={currentProgress >= 1 ? 'text-emerald-400' : 'text-slate-300'}>
                            {currentProgress >= 1 || entry?.status === 'completed' ? 'Watched' : 'Unwatched'}
                          </span>
                        ) : totalCount ? (
                          <>
                            {currentProgress} /{' '}
                            {detail.status === 'RELEASING' ? `${totalCount}+` : totalCount}{' '}
                            {unitLabel}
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
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${totalCount ? progressPct : Math.min(100, currentProgress * 6)}%`,
                        background:
                          'linear-gradient(90deg, var(--rx-accent) 0%, var(--rx-secondary) 100%)',
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={currentProgress <= 0}
                    onClick={() => void handleProgressDelta(-1)}
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-sm flex items-center justify-center disabled:opacity-40"
                    aria-label="Decrease progress"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    disabled={availableCap !== null && currentProgress >= availableCap}
                    onClick={() => void handleProgressDelta(1)}
                    title={
                      availableCap !== null && currentProgress >= availableCap
                        ? `All ${availableCap} available ${unitLabel} tracked`
                        : undefined
                    }
                    className="rx-pill-cta min-h-[36px] px-3 rounded-xl text-white font-semibold text-xs flex items-center gap-1 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>
                      {isManga
                        ? '+1 Ch'
                        : detail.format === 'MOVIE'
                        ? currentProgress >= 1
                          ? 'Watched'
                          : 'Mark Watched'
                        : '+1 Ep'}
                    </span>
                  </button>
                </div>
              </div>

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

              {/* Compact Collapsible Rating, Must Watch, Note & Tags Pill */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowReviewPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--rx-bg)]/80 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-[var(--rx-text)] hover:text-[var(--rx-accent-text)] transition-colors"
                >
                  <Star className="w-3 h-3 text-amber-400" />
                  <span>
                    {entry?.rating || entry?.notes || (entry?.customTags?.length ?? 0) > 0
                      ? `Rating, Note & Tags (${entry?.rating ? `${entry.rating}/10` : 'Edited'})`
                      : '+ Add Rating, Note & Tags'}
                  </span>
                  {showReviewPanel ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[var(--rx-text-muted)]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--rx-text-muted)]" />
                  )}
                </button>
              </div>

              {showReviewPanel && (
                <div className="space-y-3 pt-2 border-t border-[var(--rx-border)]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Star className="w-4 h-4 text-amber-400" />
                        <span className="text-xs text-[var(--rx-text-muted)]">Your Rating:</span>
                        <select
                          value={ratingInput ?? ''}
                          onChange={(e) => setRatingInput(e.target.value ? Number(e.target.value) : null)}
                          aria-label="Rating out of 10"
                          className="min-h-[38px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] px-2.5 text-xs font-mono text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
                        >
                          <option value="">Unrated</option>
                          {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 10
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => setMustWatchInput((v) => !v)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                          mustWatchInput
                            ? 'bg-[var(--rx-secondary-soft)] border-[var(--rx-secondary)]/60 text-[var(--rx-secondary-text)]'
                            : 'bg-[var(--rx-bg)]/70 border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:border-white/25'
                        }`}
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span>{isManga ? 'Must Read Tag' : 'Must Watch Tag'}</span>
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        maxLength={400}
                        placeholder="Add a quick review note for your friend group..."
                        className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveReview()}
                        disabled={savingReview}
                        className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-white font-medium text-sm transition-colors whitespace-nowrap disabled:opacity-60"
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
                    <div className="pt-2 border-t border-[var(--rx-border)] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--rx-text-muted)]">
                        <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                        <span>Personal Mini-List Tags</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(entry?.customTags ?? []).map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-xs text-[var(--rx-text)]"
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
                            className="w-32 min-h-[32px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] px-2.5 text-xs text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                          {newTagInput.trim() && (
                            <button
                              type="submit"
                              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-accent)] text-white text-xs font-semibold"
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
                              className="px-2 py-0.5 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-border)] hover:border-[var(--rx-accent)] text-[11px] text-[var(--rx-text-muted)]"
                            >
                              + {sug}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
            </section>
          )}

          {/* Watch (Anime grouped by Audio Language) OR Read Inside App + Extensions (Manga) */}
          {detail && isManga ? (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-5">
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
                  <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-5 flex items-center gap-2.5 text-xs text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--rx-accent-bright)]" />
                    <span>Searching built-in sources for {title}...</span>
                  </div>
                ) : filteredAndSortedChapters.length === 0 ? (
                  <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                    <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 divide-y divide-white/8 max-h-80 overflow-y-auto">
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
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors"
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
                              className="min-w-0 flex-1 text-left"
                            >
                              <div
                                className={`text-xs sm:text-sm font-medium truncate ${
                                  isRead ? 'text-slate-400' : 'text-white'
                                }`}
                              >
                                {ch.label}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {ch.scanlationGroup || 'MangaDex'}
                                {ch.volume ? ` · Vol ${ch.volume}` : ''}
                                {ch.pagesCount ? ` · ${ch.pagesCount} pages` : ''}
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isDownloading || isOffline}
                                onClick={() => void handleDownloadChapter(ch)}
                                title={isOffline ? 'Saved Offline' : 'Download Offline'}
                                aria-label={isOffline ? 'Saved Offline' : 'Download Chapter'}
                                className={`min-h-[30px] min-w-[30px] px-2 rounded-lg flex items-center justify-center text-[11px] font-semibold border ${
                                  isOffline
                                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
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
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                                  isRead
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)]'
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
                  <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 p-4 text-xs text-slate-400">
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
          ) : detail && !isManga && !isCinema ? (
            <>
              {/* TIER 3 (PRIMARY HERO): Episodes & External Player Hub */}
              {(() => {
                const nextEpisodeNum =
                  detail.format === 'MOVIE'
                    ? 1
                    : Math.min(
                        availableCap ?? totalCount ?? Math.max(1, currentProgress + 1),
                        Math.max(1, currentProgress + 1)
                      );
                const verifiedAudioTabs = getAudioTrackOptions(false).filter((opt) => {
                  if (opt.value === 'sub') return true;
                  if (opt.value === 'eng_dub') return audioAvailability.hasEng;
                  if (opt.value === 'hindi_dub') return audioAvailability.hasHindi;
                  return false;
                });
                const activeAudioShort =
                  epAudioFilter === 'hindi_dub'
                    ? 'Hindi'
                    : epAudioFilter === 'eng_dub'
                    ? 'Dub'
                    : 'Sub';
                const nextSourcePreview = resolveBestEpisodeLaunchUrl({
                  title,
                  mediaType: detail.type,
                  episodeNumber: nextEpisodeNum,
                  audioTrack: epAudioFilter,
                  directLinks,
                  siteTemplates: candidateGlobalSites,
                  hiddenStreamSites,
                  lastUsedSiteUrl: entry?.lastUsedSiteUrl,
                  lastUsedSiteName: entry?.lastUsedSiteName,
                });

                return (
                  <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4 shadow-xl">
                    {/* Header + External Player Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h2 className="font-display text-base font-semibold text-white">
                          {detail.format === 'MOVIE' ? 'Watch · External Player' : 'Episodes · External Player'}
                        </h2>
                        {detail.format !== 'MOVIE' && canonRemaining !== null && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300 tabular-nums">
                            {canonRemaining} Canon Left
                          </span>
                        )}
                        {detail.format !== 'MOVIE' && fillerEpisodeCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300 tabular-nums">
                            {fillerEpisodeCount} Filler
                          </span>
                        )}
                      </div>

                      <div ref={playerMenuWrapperRef} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={handleTogglePlayerMenu}
                          className="min-h-[34px] px-3 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/45 hover:border-[var(--rx-accent)] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3 h-3 text-[var(--rx-accent-bright)] fill-current" />
                          <span>{getVideoPlayerLabel(preferredVideoPlayer)}</span>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        </button>
                        {playerMenuOpen && (
                          <div
                            style={
                              playerMenuShiftX !== 0
                                ? {transform: `translateX(${playerMenuShiftX}px)`}
                                : undefined
                            }
                            className="absolute left-0 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0E111A] border border-white/15 p-1.5 shadow-2xl z-30 space-y-1"
                          >
                            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Preferred Video Player
                            </div>
                            {VIDEO_PLAYER_OPTIONS.map((opt) => {
                              const selected = preferredVideoPlayer === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleSelectVideoPlayer(opt.id)}
                                  className={`w-full px-2.5 py-2 rounded-xl text-left flex items-start justify-between gap-2 transition-colors ${
                                    selected
                                      ? 'bg-[var(--rx-accent-soft)] text-white'
                                      : 'hover:bg-white/8 text-slate-200'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold">{opt.label}</div>
                                    <div className="text-[10px] text-slate-400 leading-snug">
                                      {opt.subtitle}
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0 mt-0.5" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Primary Launch CTA */}
                    {detail.status !== 'NOT_YET_RELEASED' && (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={resolvingEpisodeNum !== null}
                          onClick={() => void handlePlayEpisodeInExternalPlayer(nextEpisodeNum)}
                          className="w-full min-h-[46px] px-4 rounded-xl rx-pill-cta text-white font-semibold text-sm flex items-center justify-between gap-3 shadow-lg hover:opacity-95 active:scale-[0.99] transition disabled:opacity-75"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            {resolvingEpisodeNum === nextEpisodeNum ? (
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            ) : (
                              <Play className="w-4 h-4 fill-current shrink-0" />
                            )}
                            <span className="truncate">
                              {resolvingEpisodeNum === nextEpisodeNum && streamResolveStatus
                                ? streamResolveStatus
                                : detail.format === 'MOVIE'
                                ? `Play Movie · ${activeAudioShort}`
                                : `Play Episode ${nextEpisodeNum} · ${activeAudioShort}`}
                            </span>
                          </span>
                          <span className="text-[11px] font-mono text-white/85 truncate max-w-[44%] shrink-0">
                            {preferredVideoPlayer === 'browser'
                              ? `${nextSourcePreview.sourceName} · ${getVideoPlayerLabel(preferredVideoPlayer)}`
                              : `Direct · ${getVideoPlayerLabel(preferredVideoPlayer)}`}
                          </span>
                        </button>
                        {resolvingEpisodeNum !== null &&
                          resolvingEpisodeNum !== nextEpisodeNum &&
                          streamResolveStatus && (
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-200">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--rx-accent-bright)] shrink-0" />
                              <span className="truncate">
                                Ep {resolvingEpisodeNum}: {streamResolveStatus}
                              </span>
                            </div>
                          )}
                      </div>
                    )}

                    {/* Verified Audio Filter Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {verifiedAudioTabs.map((opt) => {
                          const active = epAudioFilter === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setEpAudioFilter(opt.value);
                                setWatchMirrorTab(opt.value);
                              }}
                              className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold border transition ${
                                active
                                  ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                  : 'bg-[var(--rx-bg)]/80 border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {opt.longLabel}
                            </button>
                          );
                        })}
                      </div>

                      {detail.format !== 'MOVIE' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="inline-flex rounded-xl bg-[var(--rx-bg)] border border-white/10 p-0.5">
                            <button
                              type="button"
                              onClick={() => setEpViewMode('arcs')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                                epViewMode === 'arcs'
                                  ? 'bg-[var(--rx-accent)] text-white'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              List View
                            </button>
                            <button
                              type="button"
                              onClick={() => setEpViewMode('quick')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                                epViewMode === 'quick'
                                  ? 'bg-[var(--rx-accent)] text-white'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              Compact Grid
                            </button>
                          </div>

                          {epViewMode === 'quick' && (
                            <button
                              type="button"
                              onClick={() =>
                                setEpGridTapMode((m) => (m === 'play' ? 'track' : 'play'))
                              }
                              className="min-h-[30px] px-2.5 rounded-xl bg-[var(--rx-bg)] border border-white/12 text-[11px] font-semibold text-slate-200 hover:border-[var(--rx-accent)]"
                            >
                              {epGridTapMode === 'play' ? 'Tap: ▶ Play' : 'Tap: ✓ Watch'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setHideFillers((v) => !v)}
                            className={`min-h-[30px] px-2.5 rounded-xl text-[11px] font-semibold border transition ${
                              hideFillers
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                : 'bg-[var(--rx-bg)] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {hideFillers ? 'Canon Only' : 'Hide Fillers'}
                          </button>

                          {epUsingFallback && detail.idMal && (
                            <button
                              type="button"
                              disabled={loadingEps}
                              onClick={() => void loadEpisodeChecklist(() => true)}
                              title="Sync full episode titles"
                              aria-label="Sync episode titles"
                              className="min-h-[30px] px-2.5 rounded-xl bg-[var(--rx-bg)] border border-white/10 hover:border-white/25 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 disabled:opacity-40"
                            >
                              <RefreshCw className={`w-3 h-3 ${loadingEps ? 'animate-spin' : ''}`} />
                              <span className="hidden sm:inline">Sync</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Episode Checklist Body (Series / OVA / ONA / Special) */}
                    {detail.format !== 'MOVIE' && (
                      <div className="space-y-3">
                        {epTotalPages > 1 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {Array.from({length: epTotalPages}).map((_, idx) => {
                              const p = idx + 1;
                              const rangeStart = (p - 1) * 100 + 1;
                              const maxKnown = totalCount ?? p * 100;
                              const rangeEnd = Math.min(maxKnown, p * 100);
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  disabled={loadingEps}
                                  onClick={() => setEpPage(p)}
                                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold shrink-0 border transition ${
                                    epPage === p
                                      ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                      : 'bg-[var(--rx-bg)] border-white/10 text-slate-300 hover:border-white/25'
                                  }`}
                                >
                                  {rangeStart}–{rangeEnd}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {filteredEpisodes.length === 0 ? (
                          <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-4 text-xs text-slate-400">
                            {detail.status === 'NOT_YET_RELEASED'
                              ? 'Episodes will appear here once broadcast begins.'
                              : hideFillers && episodes.length > 0
                              ? 'All episodes on this page are filler. Turn off "Hide Fillers" to view them.'
                              : 'Use the +1 Ep counter above to track progress.'}
                          </div>
                        ) : epViewMode === 'quick' ? (
                          <div className="rounded-2xl bg-[var(--rx-bg)]/70 border border-white/8 p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2.5 h-2.5 rounded-sm bg-[var(--rx-accent)]" /> Watched
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/35 border border-emerald-400/50" /> Canon
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/35 border border-amber-400/50" /> Filler
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/35 border border-sky-400/50" /> Mixed
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-400">
                                {epGridTapMode === 'play'
                                  ? `Tap number to launch in ${getVideoPlayerLabel(preferredVideoPlayer)}`
                                  : 'Tap number to toggle watched'}
                              </span>
                            </div>
                            <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5">
                              {filteredEpisodes.map((ep) => {
                                const checked =
                                  watchedSet.has(ep.mal_id) ||
                                  (!entry?.watchedEpisodeNumbers?.length && currentProgress >= ep.mal_id);
                                const lockedUnaired =
                                  availableCap !== null && ep.mal_id > availableCap;
                                return (
                                  <button
                                    key={ep.mal_id}
                                    type="button"
                                    disabled={
                                      lockedUnaired ||
                                      (epGridTapMode === 'play' && resolvingEpisodeNum !== null)
                                    }
                                    onClick={() => {
                                      if (epGridTapMode === 'play') {
                                        void handlePlayEpisodeInExternalPlayer(ep.mal_id);
                                      } else {
                                        void toggleEpisodeNumber(detail, ep.mal_id);
                                      }
                                    }}
                                    title={
                                      lockedUnaired
                                        ? `Ep ${ep.mal_id} has not aired yet`
                                        : `Ep ${ep.mal_id}: ${ep.title || `Episode ${ep.mal_id}`}`
                                    }
                                    className={`min-h-[36px] rounded-lg font-mono text-xs font-semibold border transition flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed ${
                                      checked
                                        ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                        : ep.kind === 'filler'
                                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300 hover:border-amber-400'
                                        : ep.kind === 'mixed'
                                        ? 'bg-sky-500/15 border-sky-400/35 text-sky-300 hover:border-sky-400'
                                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200 hover:border-emerald-400'
                                    }`}
                                  >
                                    {epGridTapMode === 'play' && resolvingEpisodeNum === ep.mal_id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      ep.mal_id
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {storyArcs.length > 0 && (
                              <div className="space-y-2">
                                {storyArcs.map((arc) => {
                                  const isArcOpen = Boolean(expandedArcNames[arc.name]);
                                  const arcEps = filteredEpisodes.filter(
                                    (ep) => ep.mal_id >= arc.start && ep.mal_id <= arc.end
                                  );
                                  return (
                                    <div
                                      key={`${arc.name}-${arc.start}`}
                                      className="rounded-2xl bg-[var(--rx-bg)]/75 border border-white/10 overflow-hidden"
                                    >
                                      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedArcNames((prev) => ({
                                              ...prev,
                                              [arc.name]: !prev[arc.name],
                                            }))
                                          }
                                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                                        >
                                          {isArcOpen ? (
                                            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                                          ) : (
                                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                          )}
                                          <span className="text-xs sm:text-sm font-semibold text-white truncate">
                                            {arc.name}
                                          </span>
                                          <span className="font-mono text-[11px] text-slate-400 shrink-0">
                                            Ep {arc.start}–{arc.end}
                                          </span>
                                          <span
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                                              arc.type === 'filler'
                                                ? 'bg-amber-500/15 text-amber-300'
                                                : arc.type === 'mixed'
                                                ? 'bg-sky-500/15 text-sky-300'
                                                : 'bg-emerald-500/15 text-emerald-300'
                                            }`}
                                          >
                                            {arc.type}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleSetWatchedUpTo(arc.end)}
                                          className="min-h-[28px] px-2.5 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-white shrink-0"
                                        >
                                          Mark Arc
                                        </button>
                                      </div>
                                      {isArcOpen && arcEps.length > 0 && (
                                        <div className="divide-y divide-white/8 border-t border-white/8">
                                          {arcEps.map((ep) => {
                                            const checked =
                                              watchedSet.has(ep.mal_id) ||
                                              (!entry?.watchedEpisodeNumbers?.length &&
                                                currentProgress >= ep.mal_id);
                                            const lockedUnaired =
                                              availableCap !== null && ep.mal_id > availableCap;
                                            return (
                                              <div
                                                key={ep.mal_id}
                                                className="w-full min-h-[46px] px-3.5 py-2 flex items-center justify-between gap-2.5 hover:bg-white/[0.03]"
                                              >
                                                <button
                                                  type="button"
                                                  disabled={lockedUnaired}
                                                  onClick={() => void toggleEpisodeNumber(detail, ep.mal_id)}
                                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left disabled:opacity-40 disabled:cursor-not-allowed"
                                                >
                                                  <div
                                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                                      checked
                                                        ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                                        : 'border-white/25'
                                                    }`}
                                                  >
                                                    {checked && <Check className="w-3 h-3" />}
                                                  </div>
                                                  <span className="font-mono text-xs text-slate-400 shrink-0">
                                                    Ep {String(ep.mal_id).padStart(2, '0')}
                                                  </span>
                                                  <span
                                                    className={`text-xs sm:text-sm truncate ${
                                                      checked ? 'text-slate-400 line-through' : 'text-white'
                                                    }`}
                                                  >
                                                    {ep.title || ep.title_romanji || `Episode ${ep.mal_id}`}
                                                  </span>
                                                </button>
                                                <div className="flex items-center gap-2 shrink-0">
                                                  <span
                                                    className={`text-[10px] font-semibold shrink-0 ${
                                                      ep.kind === 'filler'
                                                        ? 'text-amber-400'
                                                        : ep.recap || ep.kind === 'mixed'
                                                        ? 'text-sky-400'
                                                        : 'text-emerald-400'
                                                    }`}
                                                  >
                                                    {ep.kind === 'filler'
                                                      ? 'Filler'
                                                      : ep.recap
                                                      ? 'Recap'
                                                      : ep.kind === 'mixed'
                                                      ? 'Mixed'
                                                      : 'Canon'}
                                                  </span>
                                                  {!lockedUnaired && (
                                                    <button
                                                      type="button"
                                                      disabled={resolvingEpisodeNum !== null}
                                                      onClick={() =>
                                                        void handlePlayEpisodeInExternalPlayer(ep.mal_id)
                                                      }
                                                      className="min-h-[28px] px-2.5 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-60"
                                                    >
                                                      {resolvingEpisodeNum === ep.mal_id ? (
                                                        <Loader2 className="w-3 h-3 animate-spin" />
                                                      ) : (
                                                        <Play className="w-3 h-3 fill-current" />
                                                      )}
                                                      <span>
                                                        {resolvingEpisodeNum === ep.mal_id
                                                          ? 'Loading'
                                                          : 'Play'}
                                                      </span>
                                                    </button>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="divide-y divide-white/8 rounded-2xl bg-[var(--rx-bg)]/70 border border-white/8 overflow-hidden max-h-[26rem] overflow-y-auto">
                              {filteredEpisodes.map((ep) => {
                                const checked =
                                  watchedSet.has(ep.mal_id) ||
                                  (!entry?.watchedEpisodeNumbers?.length && currentProgress >= ep.mal_id);
                                const lockedUnaired =
                                  availableCap !== null && ep.mal_id > availableCap;
                                const airDateText = ep.aired
                                  ? new Date(ep.aired).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })
                                  : null;

                                return (
                                  <div
                                    key={ep.mal_id}
                                    className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:bg-white/[0.03] transition-colors"
                                  >
                                    <button
                                      type="button"
                                      disabled={lockedUnaired}
                                      onClick={() => void toggleEpisodeNumber(detail, ep.mal_id)}
                                      className="flex items-center gap-3 min-w-0 flex-1 text-left disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      <div
                                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                                          checked
                                            ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                            : 'border-white/25 bg-transparent text-transparent'
                                        }`}
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 text-sm">
                                          <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                                            Ep {String(ep.mal_id).padStart(2, '0')}
                                          </span>
                                          <span
                                            className={`font-medium truncate ${
                                              checked ? 'text-slate-400 line-through' : 'text-white'
                                            }`}
                                          >
                                            {ep.title || ep.title_romanji || `Episode ${ep.mal_id}`}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                                          {airDateText && <span>{airDateText}</span>}
                                          {airDateText && <span aria-hidden="true">·</span>}
                                          <span
                                            className={
                                              ep.kind === 'filler'
                                                ? 'text-amber-400 font-medium'
                                                : ep.recap
                                                ? 'text-sky-400 font-medium'
                                                : ep.kind === 'mixed'
                                                ? 'text-sky-400 font-medium'
                                                : 'text-emerald-400 font-medium'
                                            }
                                          >
                                            {ep.kind === 'filler'
                                              ? 'Filler'
                                              : ep.recap
                                              ? 'Recap'
                                              : ep.kind === 'mixed'
                                              ? 'Mixed'
                                              : 'Canon'}
                                          </span>
                                        </div>
                                      </div>
                                    </button>
                                    {!lockedUnaired && (
                                      <button
                                        type="button"
                                        disabled={resolvingEpisodeNum !== null}
                                        onClick={() =>
                                          void handlePlayEpisodeInExternalPlayer(ep.mal_id)
                                        }
                                        className="min-h-[32px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
                                      >
                                        {resolvingEpisodeNum === ep.mal_id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Play className="w-3.5 h-3.5 fill-current" />
                                        )}
                                        <span>
                                          {resolvingEpisodeNum === ep.mal_id ? 'Loading' : 'Play'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* TIER 4 (COMPACT SECONDARY): Tabbed Telegram & Web Mirrors Card */}
              {(() => {
                const mirrorTabs: {track: AudioTrackOption; label: string; count: number}[] = (
                  ['sub', 'eng_dub', 'hindi_dub'] as AudioTrackOption[]
                ).map((track) => {
                  const directCount = directLinks.filter((l) =>
                    deriveLinkAudioTracks(l).includes(track)
                  ).length;
                  const siteCount = candidateGlobalSites.filter((s) =>
                    deriveTemplateAudioTracks(s).includes(track)
                  ).length;
                  return {
                    track,
                    label: track === 'hindi_dub' ? 'Hindi' : track === 'eng_dub' ? 'Dub' : 'Sub',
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
                  <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-white">
                          Telegram &amp; Web Mirrors
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Direct Telegram channels and external streaming mirrors
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLink(null);
                              setLinkModalOpen(true);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-[11px] font-semibold text-sky-200 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Link</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSubmitLinkModalOpen(true)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-[11px] font-semibold text-sky-200 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Send className="w-3 h-3" />
                            <span>Submit (+150 XP)</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void copyText(title, 'title')}
                          className="min-h-[32px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1"
                        >
                          {copiedKey === 'title' ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === 'title' ? 'Copied' : 'Copy Title'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestOpen((v) => !v)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageSquarePlus className="w-3 h-3 text-[var(--rx-secondary)]" />
                          <span>Request</span>
                        </button>
                      </div>
                    </div>

                    {requestOpen && (
                      <form
                        onSubmit={(e) => void handleSubmitRequest(e)}
                        className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/40 p-3 space-y-2.5"
                      >
                        <label className="block text-[11px] font-medium text-slate-300">
                          What quality / audio track do you want uploaded?
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={requestNote}
                            onChange={(e) => setRequestNote(e.target.value)}
                            maxLength={300}
                            required
                            className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                          <button
                            type="submit"
                            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white text-xs font-semibold whitespace-nowrap"
                          >
                            {requestSent ? 'Request Sent' : 'Submit'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Single-Row Audio Tab Bar */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--rx-bg)]/85 p-1 border border-white/10">
                      {mirrorTabs.map((tab) => {
                        const active = watchMirrorTab === tab.track;
                        return (
                          <button
                            key={tab.track}
                            type="button"
                            onClick={() => setWatchMirrorTab(tab.track)}
                            className={`min-h-[32px] px-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 ${
                              active
                                ? 'bg-[var(--rx-accent)] text-white shadow-sm'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            <span>{tab.label}</span>
                            <span className="font-mono text-[10px] opacity-80">({tab.count})</span>
                          </button>
                        );
                      })}
                    </div>

                    {activeTabDirect.length === 0 && activeTabSites.length === 0 ? (
                      <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-3 text-xs text-slate-400 text-center">
                        No Telegram drops or mirrors matched for {watchMirrorTab === 'hindi_dub' ? 'Hindi' : watchMirrorTab === 'eng_dub' ? 'Dub' : 'Sub'} yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {activeTabDirect.length > 0 && (
                          <div className="space-y-1.5">
                            {activeTabDirect.map((link) => {
                              const isTg = link.platformType === 'telegram';
                              const linkCopyKey = `link-${link.id}`;
                              const isCopied = copiedKey === linkCopyKey;
                              const isReported = Boolean(reportedLinks[link.id]);
                              const confirmingDelete = confirmDeleteLinkId === link.id;
                              return (
                                <div
                                  key={link.id}
                                  className={`min-h-[46px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 border transition-colors ${
                                    isTg
                                      ? 'bg-sky-500/12 border-sky-400/35 hover:border-sky-400/60 text-white'
                                      : 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/40 hover:border-[var(--rx-accent)]/70 text-white'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void recordLastUsedSite(detail, link.buttonLabel, link.url);
                                      void openExternalReaderUrl(link.url);
                                    }}
                                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
                                  >
                                    <div
                                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                        isTg
                                          ? 'bg-sky-500/25 text-sky-300'
                                          : 'bg-[var(--rx-accent)]/30 text-[var(--rx-accent-text)]'
                                      }`}
                                    >
                                      {isTg ? <Send className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-semibold truncate flex items-center gap-1.5 group-hover:underline">
                                        {linkAvailability[link.id] && (
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                              linkAvailability[link.id].available
                                                ? 'bg-emerald-400'
                                                : 'bg-rose-400'
                                            }`}
                                          />
                                        )}
                                        <span className="truncate">{link.buttonLabel}</span>
                                        {link.qualityTag && (
                                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono font-semibold text-slate-200 shrink-0">
                                            {link.qualityTag}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => void copyText(link.url, linkCopyKey)}
                                      title="Copy Link"
                                      aria-label={`Copy link for ${link.buttonLabel}`}
                                      className="min-h-[30px] px-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1"
                                    >
                                      {isCopied ? (
                                        <Check className="w-3 h-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isReported}
                                      onClick={() => void handleReportDeadLink(link)}
                                      title="Report Dead Link"
                                      aria-label={`Report dead link for ${link.buttonLabel}`}
                                      className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                                        isReported
                                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                                          : 'bg-white/5 hover:bg-amber-500/15 border-white/10 text-slate-400 hover:text-amber-300'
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
                                          className="min-h-[30px] min-w-[30px] rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (confirmingDelete) {
                                              setConfirmDeleteLinkId(null);
                                              void deleteDirectLink(link.id);
                                            } else {
                                              setConfirmDeleteLinkId(link.id);
                                              setTimeout(
                                                () =>
                                                  setConfirmDeleteLinkId((curr) =>
                                                    curr === link.id ? null : curr
                                                  ),
                                                3000
                                              );
                                            }
                                          }}
                                          aria-label={
                                            confirmingDelete
                                              ? `Confirm delete ${link.buttonLabel}`
                                              : `Delete ${link.buttonLabel}`
                                          }
                                          className={`min-h-[30px] px-2 rounded-lg flex items-center justify-center text-[10px] font-semibold transition-colors ${
                                            confirmingDelete
                                              ? 'bg-[var(--rx-secondary)] text-white'
                                              : 'bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)]'
                                          }`}
                                        >
                                          {confirmingDelete ? 'Confirm' : <Trash2 className="w-3 h-3" />}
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
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {activeTabSites.map((site) => {
                              const url = buildSearchUrl(site.urlTemplate, title);
                              const isVerified = siteAvailability[site.id]?.available === true;
                              return (
                                <div
                                  key={site.id}
                                  className="min-h-[38px] flex items-center justify-between gap-1 rounded-xl bg-[var(--rx-bg)]/85 hover:bg-[var(--rx-surface-hover)] border border-white/10 hover:border-[var(--rx-accent)]/60 px-2.5 py-1.5 transition-colors"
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
                                    className="flex-1 min-w-0 flex items-center justify-between gap-1 text-xs font-medium text-white text-left"
                                  >
                                    <span className="flex items-center gap-1 min-w-0">
                                      {isVerified && (
                                        <span
                                          aria-hidden="true"
                                          className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                                        />
                                      )}
                                      <span className="truncate">{site.name}</span>
                                    </span>
                                    <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void toggleHiddenStreamSite(site.name)}
                                    title={`Hide ${site.name}`}
                                    aria-label={`Hide ${site.name}`}
                                    className="p-0.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-white/10 shrink-0"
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
                          className="text-[11px] font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] underline underline-offset-2"
                        >
                          {hiddenStreamSites.length} hidden site
                          {hiddenStreamSites.length > 1 ? 's' : ''} · {showHiddenSitesMenu ? 'Hide' : 'Restore'}
                        </button>
                        {showHiddenSitesMenu && (
                          <div className="flex flex-wrap gap-1.5">
                            {hiddenStreamSites.map((siteName) => (
                              <button
                                key={siteName}
                                type="button"
                                onClick={() => void toggleHiddenStreamSite(siteName)}
                                className="px-2 py-1 rounded-lg bg-[var(--rx-bg)] border border-white/15 text-[11px] text-slate-200 hover:border-[var(--rx-accent)] inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3 text-emerald-400" />
                                <span>Restore {siteName}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}
            </>
          ) : detail ? (
            <section className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Watch &amp; Stream Launcher
                  </h2>
                  <p className="text-xs text-slate-400">
                    {isCinema ? (
                      'Organized by language & quality with your preferred audio tracks prioritized first'
                    ) : (
                      <>
                        Organized by audio track with your preferred{' '}
                        <span className="text-[var(--rx-accent-text)] font-medium">
                          {LANGUAGE_CATEGORY_LABEL[preferences.defaultAudio]}
                        </span>{' '}
                        sources prioritized first
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLink(null);
                        setLinkModalOpen(true);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-xs font-semibold text-sky-200 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Link</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubmitLinkModalOpen(true)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-xs font-semibold text-sky-200 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Link (+150 XP)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyText(title, 'title')}
                    className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                  >
                    {copiedKey === 'title' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'title' ? 'Title Copied' : 'Copy Title'}</span>
                  </button>
                  <button
                    onClick={() => setRequestOpen((v) => !v)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                    <span>Request Link</span>
                  </button>
                </div>
              </div>

              {requestOpen && (
                <form
                  onSubmit={(e) => void handleSubmitRequest(e)}
                  className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/40 p-3.5 space-y-3"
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
                      className="flex-1 min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-sm text-white focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      {requestSent ? 'Request Sent' : 'Submit Request'}
                    </button>
                  </div>
                </form>
              )}

              {/* Grouped Watch Buttons by Audio Language (Global Sites Gated by Availability & Dub Verification) */}
              {checkingGlobalSites && orderedLanguageGroups.length === 0 ? (
                <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-4 flex items-center justify-center gap-2 text-xs text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--rx-accent-bright)]" />
                  <span>Verifying streaming availability for {title}...</span>
                </div>
              ) : orderedLanguageGroups.length === 0 ? (
                <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-4 text-xs text-slate-400 text-center">
                  No direct or verified global streams matched {title} yet. Tap Request Link or Submit Link above.
                </div>
              ) : null}

              {checkingGlobalSites && orderedLanguageGroups.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin text-[var(--rx-accent-bright)]" />
                  <span>Checking additional global streaming sites...</span>
                </div>
              )}

              <div className="space-y-4">
                {orderedLanguageGroups.map((group) => (
                  <div
                    key={group.category}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      group.isPreferred
                        ? 'bg-[var(--rx-bg)]/85 border-[var(--rx-accent)]/45'
                        : 'bg-[var(--rx-bg)]/55 border-white/8'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Headphones
                          className={`w-4 h-4 ${
                            group.isPreferred
                              ? 'text-[var(--rx-accent-bright)]'
                              : 'text-slate-400'
                          }`}
                        />
                        <h3 className="font-display text-sm font-semibold text-white">
                          {group.label}
                        </h3>
                        {group.isPreferred && (
                          <span className="text-[11px] font-medium text-[var(--rx-accent-text)]">
                            · Preferred
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-[var(--rx-text-muted)] tabular-nums">
                        {group.direct.length + group.sites.length}{' '}
                        {group.direct.length + group.sites.length === 1 ? 'source' : 'sources'}
                      </span>
                    </div>

                    {group.direct.length > 0 && (
                      <div className="grid grid-cols-1 gap-2">
                        {group.direct.map((link) => {
                          const isTg = link.platformType === 'telegram';
                          const linkCopyKey = `link-${link.id}`;
                          const isCopied = copiedKey === linkCopyKey;
                          const isReported = Boolean(reportedLinks[link.id]);
                          const confirmingDelete = confirmDeleteLinkId === link.id;
                          return (
                            <div
                              key={link.id}
                              className={`min-h-[58px] flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 border transition-colors ${
                                isTg
                                  ? 'bg-sky-500/12 border-sky-400/35 hover:border-sky-400/60 text-white'
                                  : 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/40 hover:border-[var(--rx-accent)]/70 text-white'
                              }`}
                            >
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  void recordLastUsedSite(detail, link.buttonLabel, link.url)
                                }
                                className="flex items-center gap-3 min-w-0 flex-1 group"
                              >
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    isTg
                                      ? 'bg-sky-500/25 text-sky-300'
                                      : 'bg-[var(--rx-accent)]/30 text-[var(--rx-accent-text)]'
                                  }`}
                                >
                                  {isTg ? <Send className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs sm:text-sm font-semibold truncate flex items-center gap-1.5 group-hover:underline">
                                    {linkAvailability[link.id] && (
                                      <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${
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
                                    <span className="truncate">{link.buttonLabel}</span>
                                    {!isTg && link.qualityTag && (
                                      <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent)]/25 border border-[var(--rx-accent)]/40 text-[10px] font-mono font-semibold text-[var(--rx-accent-text)] shrink-0">
                                        {link.qualityTag}
                                      </span>
                                    )}
                                    <ExternalLink className="w-3 h-3 text-slate-300 shrink-0" />
                                  </div>
                                  <div className="text-[11px] text-slate-300 truncate">
                                    {isTg
                                      ? [link.qualityTag, link.notes].filter(Boolean).join(' · ') ||
                                        'Telegram Channel'
                                      : link.notes || 'Direct Website'}
                                  </div>
                                </div>
                              </a>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void copyText(link.url, linkCopyKey)}
                                  title="Copy Link"
                                  aria-label={`Copy link for ${link.buttonLabel}`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span className="hidden sm:inline">
                                    {isCopied ? 'Copied' : 'Copy'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isReported}
                                  onClick={() => void handleReportDeadLink(link)}
                                  title="Report Dead Link"
                                  aria-label={`Report dead link for ${link.buttonLabel}`}
                                  className={`min-h-[34px] px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                                    isReported
                                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                                      : 'bg-white/5 hover:bg-amber-500/15 border-white/10 text-slate-400 hover:text-amber-300'
                                  }`}
                                >
                                  <Flag className="w-3 h-3" />
                                  {isReported && <span>Reported</span>}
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
                                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center"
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
                                          setTimeout(
                                            () =>
                                              setConfirmDeleteLinkId((curr) =>
                                                curr === link.id ? null : curr
                                              ),
                                            3000
                                          );
                                        }
                                      }}
                                      aria-label={
                                        confirmingDelete
                                          ? `Confirm delete ${link.buttonLabel}`
                                          : `Delete ${link.buttonLabel}`
                                      }
                                      className={`min-h-[34px] px-2 rounded-lg flex items-center justify-center text-[11px] font-semibold transition-colors ${
                                        confirmingDelete
                                          ? 'bg-[var(--rx-secondary)] text-white'
                                          : 'bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)]'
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

                    {group.sites.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {group.sites.map((site) => {
                          const url = buildSearchUrl(site.urlTemplate, title);
                          const isVerified = siteAvailability[site.id]?.available === true;
                          return (
                            <div
                              key={site.id}
                              className="min-h-[42px] flex items-center justify-between gap-1 rounded-xl bg-[var(--rx-surface)]/90 hover:bg-[var(--rx-surface-hover)] border border-white/10 hover:border-[var(--rx-accent)]/60 px-2 py-2 transition-colors"
                            >
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => void recordLastUsedSite(detail, site.name, url)}
                                title={
                                  isVerified
                                    ? `${site.name} · Verified match`
                                    : `Search on ${site.name}`
                                }
                                className="flex-1 min-w-0 flex items-center justify-between gap-1 text-[11.5px] sm:text-xs font-medium text-white leading-tight"
                              >
                                <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0">
                                  {isVerified && (
                                    <span
                                      aria-hidden="true"
                                      className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                                    />
                                  )}
                                  <span className="break-words">{site.name}</span>
                                  {site.qualityTag && (
                                    <span className="px-1 py-0.5 rounded bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 text-[9px] font-mono font-semibold text-[var(--rx-accent-text)] leading-none shrink-0">
                                      {site.qualityTag}
                                    </span>
                                  )}
                                </span>
                                <span className="inline-flex items-center gap-0.5 shrink-0 text-slate-400">
                                  <ExternalLink className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                  <Search className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 opacity-80" />
                                </span>
                              </a>
                              <button
                                type="button"
                                onClick={() => void toggleHiddenStreamSite(site.name)}
                                title={`Hide ${site.name}`}
                                aria-label={`Hide ${site.name}`}
                                className="p-0.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-white/10 shrink-0"
                              >
                                <EyeOff className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {hiddenStreamSites.length > 0 && (
                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowHiddenSitesMenu((v) => !v)}
                    className="text-xs font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] underline underline-offset-2"
                  >
                    {hiddenStreamSites.length} hidden site
                    {hiddenStreamSites.length > 1 ? 's' : ''} · {showHiddenSitesMenu ? 'Hide' : 'Show'}
                  </button>
                  {showHiddenSitesMenu && (
                    <div className="flex flex-wrap gap-1.5">
                      {hiddenStreamSites.map((siteName) => (
                        <button
                          key={siteName}
                          type="button"
                          onClick={() => void toggleHiddenStreamSite(siteName)}
                          className="px-2.5 py-1 rounded-lg bg-[var(--rx-bg)] border border-white/15 text-xs text-slate-200 hover:border-[var(--rx-accent)] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3 text-emerald-400" />
                          <span>Restore {siteName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : null}

          {/* Synopsis & Trailer (Spoiler-aware) */}
          {detail && (
            <section className="space-y-3">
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

                {!isManga && detail.trailer?.site === 'youtube' && detail.trailer.id && (
                  <button
                    onClick={() => setShowTrailer((v) => !v)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[var(--rx-surface)] border border-white/10 hover:border-[var(--rx-secondary)]/60 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                    <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                  </button>
                )}
              </div>

              {showTrailer && detail.trailer?.id && (
                <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/10">
                  <iframe
                    src={`https://www.youtube.com/embed/${detail.trailer.id}`}
                    title={`${title} Trailer`}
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
                    expandSynopsis ? '' : 'line-clamp-4'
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

              {!blurSynopsis && stripHtml(detail.description).length > 260 && (
                <button
                  onClick={() => setExpandSynopsis((v) => !v)}
                  className="text-xs font-medium text-[var(--rx-accent-bright)] hover:text-[var(--rx-accent-text)]"
                >
                  {expandSynopsis ? 'Show less' : 'Read full synopsis'}
                </button>
              )}
            </section>
          )}

          {/* Opening & Ending Themes (Anime only, directly below Synopsis) */}
          {detail &&
            !isManga &&
            !isCinema &&
            (loadingThemes || themes.openings.length > 0 || themes.endings.length > 0) && (() => {
              const activeTracks = themeTab === 'OP' ? themes.openings : themes.endings;
              const visibleTracks = showAllThemes ? activeTracks : activeTracks.slice(0, 5);
              return (
                <section className="rounded-2xl border border-white/10 bg-[#121216] p-4 space-y-3.5">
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
                    <div className="space-y-2">
                      <div className="h-12 rounded-xl rx-skeleton" />
                      <div className="h-12 rounded-xl rx-skeleton" />
                    </div>
                  ) : activeTracks.length === 0 ? (
                    <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 text-xs text-slate-400">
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
                            className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                              isThisActive
                                ? 'bg-[var(--rx-accent-soft)]/30 border-[var(--rx-accent)]/45'
                                : 'bg-white/[0.03] border-white/8'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="px-2 py-0.5 rounded-md bg-white/8 border border-white/10 font-mono text-[10px] font-bold text-slate-200 shrink-0">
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
                                className={`min-h-[32px] min-w-[32px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                                  isThisActive
                                    ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                                    : 'bg-white/8 hover:bg-white/15 border-white/12 text-slate-200'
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
                                className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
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
                          className="w-full min-h-[34px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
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

          {/* Related Movies & Series (Cinema) */}
          {isCinema && cinemaRelated.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <h2 className="font-display text-base font-semibold text-white">
                  Related Movies &amp; Series
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {cinemaRelated.map((item) => {
                  const relTitle = getPreferredTitle(item.title);
                  const relCover = item.coverImage?.extraLarge || item.coverImage?.large || '';
                  const relYear = item.startDate?.year || item.seasonYear || null;
                  const relType = item.format === 'MOVIE' ? 'Movie' : 'TV Series';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateAnime(item.id)}
                      className="w-36 shrink-0 text-left group rounded-xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-[var(--rx-accent)]/60 overflow-hidden transition-colors"
                    >
                      <div className="aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                        {relCover ? (
                          <img
                            src={relCover}
                            alt={relTitle}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Film className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="text-[11px] font-medium text-[var(--rx-secondary)] truncate">
                          {relType}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                          {relTitle}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate tabular-nums">
                          {relYear || relType}
                          {item.tmdbRating && item.tmdbRating > 0
                            ? ` · ★ ${item.tmdbRating.toFixed(1)}`
                            : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Related Source Material & Adaptations (Anime / Manga) */}
          {connectedRelations.length > 0 && (
            <section className="space-y-3">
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
                      className="w-36 shrink-0 text-left group rounded-xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-[var(--rx-accent)]/60 overflow-hidden transition-colors"
                    >
                      <div className="aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                        {relCover ? (
                          <img
                            src={relCover}
                            alt={relTitle}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Tv className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="text-[11px] font-medium text-[var(--rx-secondary)] truncate">
                          {RELATION_LABEL[edge.relationType] || edge.relationType}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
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
          {detail && !detail.cinemaSeasons?.length && seasonPills.length > 1 && (
            <section className="space-y-3">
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
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {seasonPills.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      if (!sp.isCurrent) onNavigateAnime(sp.id);
                    }}
                    className={`w-36 shrink-0 text-left group rounded-xl overflow-hidden transition-all border ${
                      sp.isCurrent
                        ? 'ring-2 ring-[var(--rx-accent)] border-[var(--rx-accent)] bg-[var(--rx-accent-soft)]/25'
                        : 'bg-[var(--rx-surface)]/80 border-white/8 hover:border-[var(--rx-accent)]/60'
                    }`}
                  >
                    <div className="aspect-[2/3] w-full bg-[var(--rx-bg)] overflow-hidden">
                      {sp.coverImage ? (
                        <img
                          src={sp.coverImage}
                          alt={sp.label}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Tv className="w-6 h-6 text-slate-600" />
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--rx-secondary)] truncate">
                        {sp.typeLabel}
                      </div>
                      <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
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
      )}

      {/* Foreground-Return "Finished Ep X?" Non-Blocking Prompt Portal */}
      {pendingWatchedPrompt &&
        detail &&
        pendingWatchedPrompt.animeId === detail.id &&
        createPortal(
          <div
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] inset-x-4 sm:inset-x-auto sm:right-6 sm:w-96 z-[115] rounded-2xl bg-[#0E111A]/95 backdrop-blur-xl border border-[var(--rx-accent)]/50 p-3.5 shadow-2xl flex items-center justify-between gap-3"
            role="status"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                Finished Ep {pendingWatchedPrompt.episodeNumber}?
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {pendingWatchedPrompt.title}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleConfirmWatchedPrompt()}
                className="min-h-[34px] px-3 rounded-xl rx-pill-cta text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Watched</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingWatchedPrompt(null)}
                aria-label="Dismiss watched prompt"
                className="min-h-[34px] min-w-[34px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Watch Order Guide Modal (Portaled to document.body outside backdrop-filter ancestor) */}
      {detail &&
        !isManga &&
        !isCinema &&
        watchOrderOpen &&
        seasonPills.length >= 2 &&
        createPortal(
          <div
            onClick={() => setWatchOrderOpen(false)}
            className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${title} Watch Order`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-[#0B0D14] border border-white/15 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center shrink-0">
                    <ListOrdered className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                      Watch Order · {watchOrderList.length} Steps
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      Episode-interleaved sequence for {title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWatchOrderOpen(false)}
                  aria-label="Close watch order"
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-white/8 flex items-center justify-center text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-3 border-b border-white/8 space-y-2 shrink-0 bg-black/25">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWatchOrderMode('chronological')}
                    className={`flex-1 min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                      watchOrderMode === 'chronological'
                        ? 'rx-pill-cta text-white'
                        : 'bg-[var(--rx-surface)] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    Chronological Order
                  </button>
                  <button
                    type="button"
                    onClick={() => setWatchOrderMode('release')}
                    className={`flex-1 min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                      watchOrderMode === 'release'
                        ? 'rx-pill-cta text-white'
                        : 'bg-[var(--rx-surface)] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    Release Order
                  </button>
                </div>

                <div className="flex items-center gap-1.5 rounded-xl bg-[var(--rx-surface)]/80 p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setWatchOrderFilter('all')}
                    className={`flex-1 min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      watchOrderFilter === 'all'
                        ? 'bg-white/15 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All Entries
                  </button>
                  <button
                    type="button"
                    onClick={() => setWatchOrderFilter('canon')}
                    className={`flex-1 min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      watchOrderFilter === 'canon'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Canon &amp; Essential
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {watchOrderList.length === 0 ? (
                  <div className="rounded-2xl bg-[var(--rx-bg)]/60 border border-white/10 p-4 text-center text-xs text-slate-400">
                    No canon entries match this filter. Switch to All Entries to view spin-offs and filler specials.
                  </div>
                ) : (
                  watchOrderList.map((item, idx) => {
                    const isSpecialFormat =
                      item.format === 'MOVIE' ||
                      item.format === 'OVA' ||
                      item.format === 'ONA' ||
                      item.format === 'SPECIAL';
                    const epMeta =
                      item.episodeRangeStart !== undefined
                        ? `Episodes ${item.episodeRangeStart}–${item.episodeRangeEnd ?? item.episodeRangeStart}`
                        : item.episodes
                        ? `${item.episodes} Eps`
                        : null;
                    return (
                      <button
                        key={item.entryKey}
                        type="button"
                        onClick={() => {
                          setWatchOrderOpen(false);
                          if (!item.isCurrent) onNavigateAnime(item.id);
                        }}
                        className={`w-full rounded-2xl p-2.5 flex items-center gap-3 text-left border transition-colors ${
                          item.isCurrent
                            ? 'bg-[var(--rx-accent-soft)]/30 border-[var(--rx-accent)] ring-1 ring-[var(--rx-accent)]'
                            : 'bg-[var(--rx-surface)]/70 border-white/8 hover:border-[var(--rx-accent)]/55'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                            item.isCurrent
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'bg-white/8 text-slate-300'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <div className="w-10 aspect-[2/3] rounded-lg overflow-hidden bg-white/5 shrink-0 border border-white/10">
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.label}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Tv className="w-4 h-4 text-slate-500" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] font-bold text-[var(--rx-secondary)] uppercase">
                              {item.typeLabel}
                            </span>
                            {item.isCanon && isSpecialFormat && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-300 uppercase">
                                Canon
                              </span>
                            )}
                            {item.isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent)] text-[10px] font-bold text-white uppercase">
                                You are here
                              </span>
                            )}
                          </div>
                          <div className="text-xs sm:text-sm font-semibold text-white truncate mt-0.5">
                            {item.label}
                          </div>
                          {item.watchHint && (
                            <div className="text-[11px] font-medium text-[var(--rx-accent-bright)] truncate">
                              {item.watchHint}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {[item.year, epMeta]
                              .filter(Boolean)
                              .join(' · ') || item.format || 'ANIME'}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>,
    document.body
  );
};
