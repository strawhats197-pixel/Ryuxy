import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Camera,
  Check,
  Compass,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {RaphaelMark} from './RaphaelMark';
import {
  resolveRaphaelVisualState,
  type RaphaelVisualState,
} from '../services/raphaelLogoEngine';
import {formatFirestoreErrorMessage} from '../lib/firebase';
import {classifyRaphaelErrorMessage} from '../utils/raphaelErrors';
import {getPreferredTitle, isMangaMedia, searchAnime, searchManga} from '../services/anilist';
import {RaphaelHistoryTurn, streamRaphaelAi} from '../services/appMeta';
import {
  ResolvedMusicTrack,
  formatMusicDuration,
  getMusicAppLabel,
  isMusicPlayPrompt,
  openPreferredMusicApp,
  resolveMusicFromPrompt,
} from '../services/musicPlayer';
import {
  ConversationTurnContext,
  ExecutedListUpdateItem,
  ParsedListAction,
  formatListStatusLabel,
  mapCanonicalToWatchStatus,
  mapWatchToCanonicalStatus,
  parseRaphaelListCommand,
  resolveFollowUpListCommand,
  resolveMediaCandidatesForListAction,
} from '../services/raphaelListParser';
import {isCinemaMedia, searchCinema} from '../services/tmdb';
import {AnimeMedia, MediaType, PreferredMusicApp} from '../types/anime';

const RAPHAEL_CHAT_STORAGE_KEY = 'ryuxy_raphael_chat_v1';
const MAX_STORED_TURNS = 24;

interface RaphaelAssistantModalProps {
  open: boolean;
  onClose: () => void;
  onSelectAnime: (anime: AnimeMedia) => void;
  onPlayMusic?: (track: ResolvedMusicTrack, queue?: ResolvedMusicTrack[]) => void;
  onLaunchMusicApp?: (track: ResolvedMusicTrack) => void;
  onSeekMusic?: (time: number) => void;
  onPrevTrack?: () => void;
  onNextTrack?: () => void;
  onToggleMute?: () => void;
  activeMusicTrackId?: string | null;
  backgroundFallbackTrackId?: string | null;
  isResolvingMusic?: boolean;
  isMusicPlaying?: boolean;
  musicCurrentTime?: number;
  musicDuration?: number;
  isMusicMuted?: boolean;
  preferredMusicApp?: PreferredMusicApp;
}

interface EnrichedSuggestion {
  title: string;
  reason: string;
  matchScore: number;
  mediaType: MediaType;
  media: AnimeMedia | null;
}

interface RaphaelMusicCard {
  primary: ResolvedMusicTrack;
  alternates: ResolvedMusicTrack[];
}

interface RaphaelChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  hasScreenshot?: boolean;
  detectedTitle?: string;
  results?: EnrichedSuggestion[];
  listUpdateResults?: ExecutedListUpdateItem[];
  musicCard?: RaphaelMusicCard;
  createdAt: number;
}

function loadStoredChatMessages(): RaphaelChatMessage[] {
  try {
    const raw = localStorage.getItem(RAPHAEL_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is RaphaelChatMessage =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string'
      )
      .slice(-MAX_STORED_TURNS);
  } catch {
    return [];
  }
}

function persistChatMessages(messages: RaphaelChatMessage[]): void {
  try {
    const trimmed = messages.slice(-MAX_STORED_TURNS);
    localStorage.setItem(RAPHAEL_CHAT_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function extractRecentAnimeContext(messages: RaphaelChatMessage[]): string | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === 'assistant') {
      if (msg.detectedTitle?.trim()) return msg.detectedTitle.trim();
      if (msg.musicCard?.primary.animeTitle?.trim()) {
        return msg.musicCard.primary.animeTitle.trim();
      }
      if (msg.results && msg.results.length > 0) {
        const first = msg.results[0];
        if (first.media) return getPreferredTitle(first.media.title);
        if (first.title?.trim()) return first.title.trim();
      }
      if (msg.listUpdateResults && msg.listUpdateResults.length > 0) {
        return msg.listUpdateResults[0].resolvedTitle;
      }
    }
  }
  return undefined;
}

function buildConversationTurnContexts(messages: RaphaelChatMessage[]): ConversationTurnContext[] {
  return messages.slice(-12).map((m) => ({
    role: m.role,
    text: m.text,
    detectedTitle: m.detectedTitle,
    suggestions: m.results?.map((s) => ({
      title: s.media ? getPreferredTitle(s.media.title) : s.title,
      mediaType: s.mediaType,
    })),
  }));
}

function buildModelHistory(messages: RaphaelChatMessage[]): RaphaelHistoryTurn[] {
  return messages
    .filter((m) => m.text.trim().length > 0)
    .slice(-12)
    .map((m) => {
      const suggestionNames =
        m.results && m.results.length > 0
          ? ` (Suggested titles: ${m.results
              .map((s) => (s.media ? getPreferredTitle(s.media.title) : s.title))
              .join(', ')})`
          : '';
      const detected = m.detectedTitle ? ` [Detected: ${m.detectedTitle}]` : '';
      return {
        role: m.role === 'user' ? 'user' : 'model',
        text: `${m.text}${detected}${suggestionNames}`.slice(0, 1200),
      };
    });
}

const CelestialSigilStage: React.FC<{
  state: RaphaelVisualState;
  compact?: boolean;
  children?: React.ReactNode;
}> = ({state, compact = false, children}) => (
  <div
    data-raphael-stage-state={state}
    className={`relative w-full max-w-full min-w-0 box-border flex flex-col items-center justify-center text-center ${
      compact ? 'py-4' : 'py-6 sm:py-8'
    }`}
  >
    <div className="relative z-10 w-full max-w-full min-w-0 box-border flex flex-col items-center text-center gap-5">
      <div className="rx-raphael-hero-tile w-[52px] h-[52px] rounded-[16px] flex items-center justify-center shrink-0">
        <RaphaelMark size={26} className="shrink-0" />
      </div>

      {children}
    </div>
  </div>
);

export const RaphaelAssistantModal: React.FC<RaphaelAssistantModalProps> = ({
  open,
  onClose,
  onSelectAnime,
  onPlayMusic,
  onLaunchMusicApp,
  onSeekMusic,
  onPrevTrack,
  onNextTrack,
  onToggleMute,
  activeMusicTrackId,
  backgroundFallbackTrackId,
  isResolvingMusic = false,
  isMusicPlaying,
  musicCurrentTime = 0,
  musicDuration = 0,
  isMusicMuted = false,
  preferredMusicApp,
}) => {
  const {user, watchlist, watchlistArray, preferences, upsertWatchlist} = useVault();
  const activeMusicApp = preferredMusicApp ?? preferences.preferredMusicApp ?? 'spotify';
  const activeMusicAppLabel = getMusicAppLabel(activeMusicApp);
  const [queryText, setQueryText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const [lastFailedImage, setLastFailedImage] = useState<{dataUrl: string; mime: string} | null>(null);
  const [chatMessages, setChatMessages] = useState<RaphaelChatMessage[]>(() =>
    loadStoredChatMessages()
  );
  const [streamingReply, setStreamingReply] = useState('');
  const [isBooting, setIsBooting] = useState(false);
  const [isGreeting, setIsGreeting] = useState(false);
  const [isToolOrAudioLoading, setIsToolOrAudioLoading] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<number, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speechRecRef = useRef<{
    stop: () => void;
    abort?: () => void;
    onresult?: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
    onerror?: (() => void) | null;
    onend?: (() => void) | null;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const greetTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  const stopSpeechRecognition = () => {
    const rec = speechRecRef.current;
    speechRecRef.current = null;
    if (!rec) return;
    try {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
    } catch {
      // ignore
    }
    try {
      if (typeof rec.abort === 'function') {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      isOpenRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      stopSpeechRecognition();
      if (greetTimerRef.current) {
        window.clearTimeout(greetTimerRef.current);
        greetTimerRef.current = null;
      }
    };
  }, []);

  const raphaelState: RaphaelVisualState = resolveRaphaelVisualState({
    isGreeting,
    isBooting,
    isThinking: loading,
    isToolOrAudioLoading: isToolOrAudioLoading || isResolvingMusic,
    isListeningVoice: listeningVoice,
  });

  useEffect(() => {
    persistChatMessages(chatMessages);
  }, [chatMessages]);

  // Automatic initial boot shimmer -> luminous Greeting awakening -> smooth Idle settle on open
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      stopSpeechRecognition();
      setListeningVoice(false);
      setLoading(false);
      setIsToolOrAudioLoading(false);
      setStreamingReply('');
      setStatusMsg('');
      setIsBooting(false);
      setIsGreeting(false);
      if (greetTimerRef.current) {
        window.clearTimeout(greetTimerRef.current);
        greetTimerRef.current = null;
      }
      return;
    }

    setIsBooting(true);
    setIsGreeting(true);
    const bootTimer = window.setTimeout(() => {
      setIsBooting(false);
    }, 420);
    const greetTimer = window.setTimeout(() => {
      setIsGreeting(false);
    }, 3400);
    greetTimerRef.current = greetTimer;

    return () => {
      window.clearTimeout(bootTimer);
      window.clearTimeout(greetTimer);
      greetTimerRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
    }, 60);
    return () => window.clearTimeout(t);
  }, [open, chatMessages.length, streamingReply]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (!allowedTypes.has(file.type.toLowerCase())) {
      setErrorMsg('Please select a PNG, JPEG, WebP, or GIF screenshot.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Screenshot is too large. Please upload an image under 5 MB.');
      return;
    }
    setErrorMsg('');
    setImageMime(file.type.toLowerCase());
    const reader = new FileReader();
    reader.onload = () => {
      if (mountedRef.current && typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.onerror = () => {
      if (mountedRef.current) setErrorMsg('Could not read the selected screenshot.');
    };
    reader.readAsDataURL(file);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (streamingReply.trim()) {
      const partialMsg: RaphaelChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        text: streamingReply.trim(),
        createdAt: Date.now(),
      };
      setChatMessages((prev) => [...prev, partialMsg]);
    }
    setStreamingReply('');
    setLoading(false);
    setStatusMsg('');
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (listeningVoice) {
      stopSpeechRecognition();
      setListeningVoice(false);
    }
    setLoading(false);
    setIsToolOrAudioLoading(false);
    setQueryText('');
    setImageDataUrl('');
    setStatusMsg('');
    setErrorMsg('');
    setStreamingReply('');
    setChatMessages([]);
    setIsGreeting(true);
    if (greetTimerRef.current) window.clearTimeout(greetTimerRef.current);
    greetTimerRef.current = window.setTimeout(() => setIsGreeting(false), 3000);
    try {
      localStorage.removeItem(RAPHAEL_CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const executeParsedListActions = async (
    actions: ParsedListAction[],
    signal: AbortSignal
  ): Promise<ExecutedListUpdateItem[]> => {
    setIsToolOrAudioLoading(true);
    const outcomes: ExecutedListUpdateItem[] = [];
    try {
      for (const action of actions) {
      if (signal.aborted) break;
      setStatusMsg(`Resolving "${action.title}" on AniList & TMDB...`);
      const candidates = await resolveMediaCandidatesForListAction(action.title, action.mediaHint);
      if (signal.aborted) break;
      for (const candidate of candidates) {
        const media = candidate.media;
        if (!media) {
          outcomes.push({
            requestedTitle: candidate.requestedTitle,
            media: null,
            resolvedTitle: candidate.requestedTitle,
            canonicalStatus: action.canonicalStatus,
            appliedWatchStatus: action.watchStatus,
            episodesSet: 0,
            totalCount: null,
            saved: false,
            reason: 'No matching title found on AniList or TMDB.',
          });
          continue;
        }

        const resolvedTitle = getPreferredTitle(media.title);
        const isManga = !isCinemaMedia(media) && isMangaMedia(media);
        const isCinema = isCinemaMedia(media);
        const totalCount = isManga
          ? media.chapters ?? null
          : isCinema && media.format === 'MOVIE'
          ? 1
          : media.episodes ?? null;
        const effectiveWatchStatus =
          media.status === 'RELEASING' && action.watchStatus === 'completed'
            ? 'watching'
            : action.watchStatus;
        const episodesWatched =
          effectiveWatchStatus === 'completed'
            ? totalCount ?? 1
            : action.progress ?? (watchlist[media.id]?.episodesWatched ?? 0);

        let ok = false;
        let errReason: string | undefined;
        try {
          ok = await upsertWatchlist(
            media,
            {
              status: effectiveWatchStatus,
              episodesWatched,
            },
            true
          );
        } catch (err) {
          ok = false;
          errReason = formatFirestoreErrorMessage(
            err,
            'Could not save this title right now. Please try again.'
          );
        }
        if (ok) {
          setAddedIds((prev) => ({...prev, [media.id]: true}));
        }
        outcomes.push({
          requestedTitle: candidate.requestedTitle,
          media,
          resolvedTitle,
          canonicalStatus: mapWatchToCanonicalStatus(effectiveWatchStatus),
          appliedWatchStatus: effectiveWatchStatus,
          episodesSet: episodesWatched,
          totalCount,
          saved: ok,
          reason: ok
            ? effectiveWatchStatus !== action.watchStatus
              ? 'Ongoing release placed in Watching.'
              : undefined
            : errReason ||
              (!user
                ? 'Sign in required to save to your cloud list.'
                : 'Could not save this title right now. Please try again.'),
        });
      }
      }
    } finally {
      setIsToolOrAudioLoading(false);
    }
    return outcomes;
  };

  const triggerInAppTrack = (track: ResolvedMusicTrack, queue: ResolvedMusicTrack[]) => {
    onPlayMusic?.(track, queue);
  };

  const handleManualLaunchApp = (track: ResolvedMusicTrack) => {
    if (onLaunchMusicApp) {
      onLaunchMusicApp(track);
    } else {
      const directSpotifyUrl =
        activeMusicApp === 'spotify' &&
        /^https:\/\/open\.spotify\.com\/(track|album|playlist|artist)\//i.test(
          track.spotifyUrl || ''
        );
      void openPreferredMusicApp(
        directSpotifyUrl ? track.spotifyUrl : track.spotifyQuery || track.spotifyUrl,
        activeMusicApp
      );
    }
  };

  const handleAsk = async (
    presetPrompt?: string,
    options?: {retryInPlace?: boolean; retryImage?: {dataUrl: string; mime: string} | null}
  ) => {
    if (loading) return;
    const retryInPlace = Boolean(options?.retryInPlace);
    const activePrompt = (presetPrompt ?? queryText).trim();
    const attachedImage = retryInPlace ? options?.retryImage?.dataUrl || '' : imageDataUrl;
    const attachedMime = retryInPlace ? options?.retryImage?.mime || 'image/jpeg' : imageMime;

    if (!activePrompt && !attachedImage) {
      setErrorMsg('Ask Raphael a question or upload an anime screenshot first.');
      return;
    }

    if (!retryInPlace) {
      // Clear composer input cleanly after submitting a new message
      setQueryText('');
      setImageDataUrl('');
    }

    // When retrying in place, reuse the existing trailing user bubble instead of duplicating it
    const existingTrailingUserIdx = retryInPlace
      ? chatMessages.length > 0 && chatMessages[chatMessages.length - 1]?.role === 'user'
        ? chatMessages.length - 1
        : -1
      : -1;
    const priorMessagesSnapshot =
      existingTrailingUserIdx >= 0
        ? chatMessages.slice(0, existingTrailingUserIdx)
        : [...chatMessages];

    if (!retryInPlace || existingTrailingUserIdx < 0) {
      const userMessage: RaphaelChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: activePrompt || 'Identify this anime screenshot.',
        hasScreenshot: Boolean(attachedImage),
        createdAt: Date.now(),
      };
      setChatMessages((prev) => [...prev, userMessage].slice(-MAX_STORED_TURNS));
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    setLastFailedPrompt('');
    setLastFailedImage(null);
    setStreamingReply('');

    const priorContexts = buildConversationTurnContexts(priorMessagesSnapshot);
    const modelHistory = buildModelHistory(priorMessagesSnapshot);
    const contextAnimeTitle = extractRecentAnimeContext(priorMessagesSnapshot);

    // 1) Music / Anime OP-ED playback intent
    if (!attachedImage && isMusicPlayPrompt(activePrompt)) {
      setIsToolOrAudioLoading(true);
      setStatusMsg('Finding full-length in-app audio stream...');
      try {
        const musicRes = await resolveMusicFromPrompt(activePrompt, contextAnimeTitle);
        if (controller.signal.aborted || !mountedRef.current) return;
        const queue = [musicRes.primary, ...musicRes.alternates];
        const isSpotifyBackground =
          musicRes.primary.source === 'spotify' &&
          !musicRes.primary.spotifyNoActiveDevice &&
          musicRes.primary.playMode === 'in_app';
        const hasPlayableStream =
          Boolean(musicRes.primary.streamUrl) && musicRes.primary.playMode === 'in_app';
        const isSpotifyWakeNeeded = Boolean(musicRes.primary.spotifyNoActiveDevice);
        const spotifyFallbackReason = musicRes.primary.spotifyFallbackReason;
        const isSpotifyPremiumRequired = Boolean(
          spotifyFallbackReason && /premium/i.test(spotifyFallbackReason)
        );
        const hadSpotifyFallback = Boolean(isSpotifyWakeNeeded || spotifyFallbackReason);

        const themePrefix = musicRes.primary.themeLabel
          ? ` (${musicRes.primary.themeLabel})`
          : '';
        const assistantText = isSpotifyBackground
          ? `Playing on background Spotify${
              musicRes.primary.spotifyDeviceName ? ` (${musicRes.primary.spotifyDeviceName})` : ''
            }: "${musicRes.primary.title}"${themePrefix} by ${musicRes.primary.artist}. Use the mini-player below anytime.`
          : hasPlayableStream && hadSpotifyFallback
          ? `Now playing inside Ryuxy: "${musicRes.primary.title}"${themePrefix} by ${musicRes.primary.artist}. (${
              isSpotifyPremiumRequired
                ? 'Spotify background control requires Spotify Premium'
                : 'No active Spotify device was open'
            } — tap Open in Spotify anytime.)`
          : hasPlayableStream
          ? `Now playing inside Ryuxy: "${musicRes.primary.title}"${themePrefix} by ${musicRes.primary.artist}. Control playback below, switch tracks, or tap Open in ${activeMusicAppLabel}.`
          : hadSpotifyFallback
          ? `Found "${musicRes.primary.title}"${themePrefix} by ${musicRes.primary.artist}. Tap Play for in-app audio or Open in Spotify — Spotify background control requires Spotify Premium with the Spotify app open.`
          : `Found "${musicRes.primary.title}"${themePrefix} by ${musicRes.primary.artist}. Tap Play below for in-app audio or Open in ${activeMusicAppLabel}.`;

        const assistantMsg: RaphaelChatMessage = {
          id: `asst-${Date.now()}`,
          role: 'assistant',
          text: assistantText,
          detectedTitle: musicRes.primary.animeTitle,
          musicCard: {primary: musicRes.primary, alternates: musicRes.alternates},
          createdAt: Date.now(),
        };

        setChatMessages((prev) => [...prev, assistantMsg].slice(-MAX_STORED_TURNS));
        if (isSpotifyBackground || hasPlayableStream) {
          onPlayMusic?.(musicRes.primary, queue);
        }
        setStatusMsg('');
      } catch {
        if (!controller.signal.aborted && mountedRef.current) {
          setErrorMsg('Could not resolve that music request right now.');
          setStatusMsg('');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        if (mountedRef.current) {
          setIsToolOrAudioLoading(false);
          setLoading(false);
        }
      }
      return;
    }

    // 2) Follow-up ("add those", "add the second one") & direct deterministic list actions
    const followUpActions = !attachedImage
      ? resolveFollowUpListCommand(activePrompt, priorContexts)
      : [];
    const directDeterministicActions = !attachedImage
      ? parseRaphaelListCommand(activePrompt)
      : [];
    const deterministicActions =
      followUpActions.length > 0 ? followUpActions : directDeterministicActions;

    // Run deterministic offline/follow-up list updates directly when no API key is configured OR it's a clear follow-up reference
    if (
      deterministicActions.length > 0 &&
      (followUpActions.length > 0 || !preferences.aiApiKey?.trim())
    ) {
      try {
        const outcomes = await executeParsedListActions(deterministicActions, controller.signal);
        if (controller.signal.aborted || !mountedRef.current) return;
        const savedCount = outcomes.filter((o) => o.saved).length;
        const assistantMsg: RaphaelChatMessage = {
          id: `asst-${Date.now()}`,
          role: 'assistant',
          text:
            savedCount > 0
              ? `Updated your Ryuxy list with ${savedCount} ${
                  savedCount === 1 ? 'title' : 'titles'
                } and synced XP.`
              : 'Parsed your list request below — review the status details or sign in to sync.',
          listUpdateResults: outcomes,
          createdAt: Date.now(),
        };
        setChatMessages((prev) => [...prev, assistantMsg].slice(-MAX_STORED_TURNS));
        setStatusMsg('');
      } catch (err) {
        if (!controller.signal.aborted && mountedRef.current) {
          setErrorMsg(
            formatFirestoreErrorMessage(err, 'Unable to update your list right now. Please try again.')
          );
          setStatusMsg('');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        if (mountedRef.current) {
          setLoading(false);
        }
      }
      return;
    }

    // 3) Full multi-turn AI streaming response
    setStatusMsg('Streaming from Raphael...');

    try {
      const res = await streamRaphaelAi({
        query: activePrompt,
        history: modelHistory,
        imageBase64: attachedImage || undefined,
        imageMimeType: attachedMime,
        watchlist: watchlistArray,
        apiKey: preferences.aiApiKey,
        aiProvider: preferences.aiProvider,
        aiModel: preferences.aiModel,
        aiBaseUrl: preferences.aiBaseUrl,
        onDelta: (partialReply) => {
          if (!controller.signal.aborted && mountedRef.current) {
            setStreamingReply(partialReply);
          }
        },
        onStatusChange: (m) => {
          if (!controller.signal.aborted && mountedRef.current) setStatusMsg(m);
        },
        signal: controller.signal,
      });

      if (controller.signal.aborted || !mountedRef.current) return;

      const sanitizeActionTitle = (raw: string) =>
        raw.replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 140);
      const aiActions: ParsedListAction[] = (res.listActions ?? [])
        .slice(0, 10)
        .filter((a) => Boolean(a?.title && sanitizeActionTitle(a.title)))
        .map((a) => {
          const cleanTitle = sanitizeActionTitle(a.title);
          const matchedDeterministic = deterministicActions.find(
            (d) => d.title.toLowerCase() === cleanTitle.toLowerCase()
          );
          const watchStatus = matchedDeterministic
            ? matchedDeterministic.watchStatus
            : mapCanonicalToWatchStatus(a.status);
          return {
            title: cleanTitle,
            canonicalStatus: mapWatchToCanonicalStatus(watchStatus),
            watchStatus,
            mediaHint: a.mediaType ?? matchedDeterministic?.mediaHint ?? 'AUTO',
          };
        });
      const actionsToRun = aiActions.length > 0 ? aiActions : deterministicActions;

      let outcomes: ExecutedListUpdateItem[] = [];
      if (actionsToRun.length > 0) {
        outcomes = await executeParsedListActions(actionsToRun, controller.signal);
        if (controller.signal.aborted || !mountedRef.current) return;
      }

      let enriched: EnrichedSuggestion[] = [];
      if (res.suggestions.length > 0) {
        if (!controller.signal.aborted && mountedRef.current) {
          setStatusMsg('Resolving AniList cards...');
        }
        enriched = await Promise.all(
          res.suggestions.map(async (s) => {
            try {
              const found =
                s.mediaType === 'MANGA'
                  ? await searchManga({search: s.title, page: 1, perPage: 1})
                  : s.mediaType === 'CINEMA'
                  ? (await searchCinema({query: s.title, kind: 'all', page: 1})).items
                  : await searchAnime({search: s.title, page: 1, perPage: 1});
              return {
                ...s,
                media: found[0] ?? null,
              };
            } catch {
              return {...s, media: null};
            }
          })
        );
      }

      if (controller.signal.aborted || !mountedRef.current) return;

      const assistantMsg: RaphaelChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        detectedTitle: res.detectedTitle || undefined,
        results: enriched.length > 0 ? enriched : undefined,
        listUpdateResults: outcomes.length > 0 ? outcomes : undefined,
        createdAt: Date.now(),
      };

      setStreamingReply('');
      setChatMessages((prev) => [...prev, assistantMsg].slice(-MAX_STORED_TURNS));
      setStatusMsg('');
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      if (!isAbort) {
        if (deterministicActions.length > 0) {
          try {
            const outcomes = await executeParsedListActions(deterministicActions, controller.signal);
            if (!controller.signal.aborted && mountedRef.current) {
              const savedCount = outcomes.filter((o) => o.saved).length;
              const assistantMsg: RaphaelChatMessage = {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                text:
                  savedCount > 0
                    ? `Updated your Ryuxy list with ${savedCount} ${
                        savedCount === 1 ? 'title' : 'titles'
                      } using local command parsing.`
                    : 'Parsed your list command below.',
                listUpdateResults: outcomes,
                createdAt: Date.now(),
              };
              setStreamingReply('');
              setChatMessages((prev) => [...prev, assistantMsg].slice(-MAX_STORED_TURNS));
              setErrorMsg('');
              setStatusMsg('');
              return;
            }
          } catch {
            // fall through to original error
          }
        }
        if (mountedRef.current) {
          setStreamingReply('');
          const friendly = classifyRaphaelErrorMessage(err);
          setErrorMsg(friendly);
          if (activePrompt || attachedImage) {
            setLastFailedPrompt(activePrompt || 'Identify this anime screenshot.');
            setLastFailedImage(attachedImage ? {dataUrl: attachedImage, mime: attachedMime} : null);
          }
        }
      }
      if (mountedRef.current) {
        setStatusMsg('');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleQuickAdd = async (media: AnimeMedia) => {
    try {
      const ok = await upsertWatchlist(media, {status: 'watch_later'}, true);
      if (ok) {
        setAddedIds((prev) => ({...prev, [media.id]: true}));
      }
    } catch (err) {
      setErrorMsg(
        formatFirestoreErrorMessage(err, 'Unable to add this title right now. Please try again.')
      );
    }
  };

  const hasConversationContent = Boolean(
    chatMessages.length > 0 || streamingReply || errorMsg || imageDataUrl || queryText
  );

  const renderMusicCard = (card: RaphaelMusicCard) => {
    const queue = [card.primary, ...card.alternates];
    const displayedTrack = queue.find((t) => t.id === activeMusicTrackId) ?? card.primary;
    const isCurrentActive = activeMusicTrackId === displayedTrack.id;
    const isCurrentResolving = isCurrentActive && Boolean(isResolvingMusic);
    const isCurrentPlaying = isCurrentActive && Boolean(isMusicPlaying);
    const isCurrentFallback =
      isCurrentActive && backgroundFallbackTrackId === displayedTrack.id;

    const curIdx = queue.findIndex((t) => t.id === displayedTrack.id);
    const prevTrackInCard =
      queue.length > 1
        ? queue[(curIdx - 1 + queue.length) % queue.length]
        : displayedTrack;
    const nextTrackInCard =
      queue.length > 1
        ? queue[(curIdx + 1) % queue.length]
        : displayedTrack;

    const rawDuration = isCurrentActive
      ? musicDuration > 0
        ? musicDuration
        : displayedTrack.durationSec || 0
      : displayedTrack.durationSec || 0;
    const effectiveDuration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
    const isLive = Boolean(displayedTrack.isLiveStream) || effectiveDuration <= 0;
    const effectiveTime = isCurrentActive ? musicCurrentTime : 0;
    const sliderMax = !isLive && effectiveDuration > 0 ? effectiveDuration : 100;
    const sliderVal =
      isCurrentActive && !isLive && effectiveDuration > 0
        ? Math.min(effectiveTime, effectiveDuration)
        : 0;

    return (
      <div className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 space-y-3 border border-white/[0.08] border-l-[rgba(212,175,55,0.3)] bg-[#0C0E15]/90">
        <div className="flex items-center gap-3 w-full max-w-full min-w-0">
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--rx-accent-soft)] border border-white/10 shrink-0 flex items-center justify-center">
            {displayedTrack.artworkUrl ? (
              <img
                src={displayedTrack.artworkUrl}
                alt={displayedTrack.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Music2 className="w-5 h-5 text-[var(--rx-accent-bright)]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {displayedTrack.themeLabel && (
                <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 text-[10px] font-bold text-[var(--rx-accent-bright)] shrink-0">
                  {displayedTrack.themeLabel}
                </span>
              )}
              <div className="text-sm font-bold text-white truncate">{displayedTrack.title}</div>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate mt-0.5">
              <span className="truncate">{displayedTrack.artist}</span>
              {displayedTrack.source === 'spotify' && !displayedTrack.spotifyNoActiveDevice ? (
                <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                  · Spotify{displayedTrack.spotifyDeviceName ? ` (${displayedTrack.spotifyDeviceName})` : ' Active'}
                </span>
              ) : displayedTrack.spotifyNoActiveDevice && !displayedTrack.streamUrl ? (
                <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                  · No active device
                </span>
              ) : displayedTrack.spotifyFallbackReason && !displayedTrack.streamUrl ? (
                <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                  · Open in Spotify
                </span>
              ) : isCurrentFallback ? (
                <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                  · Open in {activeMusicAppLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Seekable Progress Bar + Elapsed / Total Timer */}
        <div className="flex items-center gap-2.5 w-full max-w-full min-w-0 box-border">
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={0.1}
            value={sliderVal}
            disabled={!isCurrentActive || isLive}
            onChange={(e) => onSeekMusic?.(Number(e.target.value))}
            aria-label="Seek music playback position"
            className="flex-1 min-w-0 h-1.5 accent-[var(--rx-accent-bright)] cursor-pointer disabled:opacity-45"
          />
          <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
            {formatMusicDuration(effectiveTime)} /{' '}
            {isLive
              ? displayedTrack.isLiveStream
                ? 'LIVE'
                : '--:--'
              : formatMusicDuration(effectiveDuration)}
          </span>
        </div>

        {/* Full In-App Transport & Manual Preferred App Button */}
        <div className="flex flex-wrap items-center gap-1.5 w-full max-w-full min-w-0 box-border">
          <button
            type="button"
            disabled={queue.length <= 1}
            onClick={() => {
              if (isCurrentActive && onPrevTrack) {
                onPrevTrack();
              } else {
                triggerInAppTrack(prevTrackInCard, queue);
              }
            }}
            aria-label="Previous track"
            className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition disabled:opacity-35"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => triggerInAppTrack(displayedTrack, queue)}
            className="flex-1 min-h-10 px-3 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
          >
            {isCurrentResolving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Resolving Stream...</span>
              </>
            ) : isCurrentPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={queue.length <= 1}
            onClick={() => {
              if (isCurrentActive && onNextTrack) {
                onNextTrack();
              } else {
                triggerInAppTrack(nextTrackInCard, queue);
              }
            }}
            aria-label="Next track"
            className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition disabled:opacity-35"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleMute?.()}
            aria-label={isMusicMuted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition"
          >
            {isMusicMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleManualLaunchApp(displayedTrack)}
            className={`min-h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              displayedTrack.spotifyNoActiveDevice
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/45 text-emerald-200'
                : 'bg-white/8 hover:bg-white/15 border-white/15 text-slate-200 hover:text-white'
            }`}
          >
            <span>
              {displayedTrack.spotifyNoActiveDevice
                ? 'Open Spotify to Wake'
                : `Open in ${activeMusicAppLabel}`}
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        {card.alternates.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {card.alternates.some((a) => Boolean(a.themeLabel))
                ? 'All Openings, Endings & Matches'
                : 'More Matches'}
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
              {card.alternates.map((alt) => {
                const isAltActive = activeMusicTrackId === alt.id;
                return (
                  <div
                    key={alt.id}
                    className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border transition ${
                      isAltActive
                        ? 'bg-[var(--rx-accent-soft)]/35 border-[var(--rx-accent)]/45'
                        : 'bg-white/[0.03] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => triggerInAppTrack(alt, queue)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2"
                    >
                      {isAltActive && isMusicPlaying ? (
                        <Pause className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                      ) : (
                        <Play className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                      )}
                      {alt.themeLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold text-slate-200 shrink-0">
                          {alt.themeLabel}
                        </span>
                      )}
                      <span className="text-xs font-medium text-white truncate">{alt.title}</span>
                      <span className="text-[11px] text-slate-400 truncate">· {alt.artist}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleManualLaunchApp(alt)}
                      className="text-[10px] font-bold shrink-0 px-2 py-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white transition-colors"
                    >
                      {activeMusicAppLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Raphael Page"
      className="rx-origin-top-right-overlay fixed inset-0 z-[100] w-full max-w-full min-w-0 box-border overflow-x-hidden bg-[#07080D] text-white flex flex-col"
    >
      {/* Whisper-soft top-center warm ambient light + ultra-faint radial dot-matrix texture */}
      <div
        aria-hidden="true"
        className="rx-raphael-ambient-glow pointer-events-none absolute inset-0 z-0"
      />
      <div
        aria-hidden="true"
        className="rx-raphael-dot-texture pointer-events-none absolute inset-0 z-0"
      />

      {/* Top App Bar — frosted obsidian glass */}
      <header className="relative z-10 shrink-0 w-full max-w-full min-w-0 box-border border-b border-white/[0.08] bg-[rgba(9,10,15,0.72)] backdrop-blur-2xl pt-[calc(env(safe-area-inset-top)+0.65rem)] px-3 sm:px-4 pb-2.5">
        <div className="max-w-3xl mx-auto w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from Raphael"
              className="liquid-glass-close-orb h-9 w-9 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>

            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <RaphaelMark size={18} className="shrink-0" />
              <h2 className="text-[15px] font-semibold tracking-tight text-white truncate">
                Raphael
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearChat}
            disabled={!hasConversationContent && !loading}
            aria-label="Clear chat"
            title="Clear chat history"
            className="h-9 w-9 rounded-full hover:bg-white/[0.06] text-white/45 hover:text-[#F6E7C6] inline-flex items-center justify-center shrink-0 disabled:opacity-30 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Scrollable Conversation Thread */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-full min-w-0 box-border overflow-y-auto overflow-x-hidden px-0 sm:px-4 py-4 flex flex-col">
        <div
          className={`max-w-3xl mx-auto w-full max-w-full min-w-0 box-border space-y-4 ${
            chatMessages.length === 0 && !streamingReply
              ? 'flex-1 flex flex-col justify-center py-4 sm:py-8'
              : 'px-3 sm:px-0'
          }`}
        >
          {chatMessages.length === 0 && !streamingReply && (
            <CelestialSigilStage state={raphaelState}>
              <div className="w-full max-w-md min-w-0 box-border px-4 space-y-2.5 flex flex-col items-center">
                <h1 className="rx-raphael-headline-grad text-[25px] font-semibold tracking-[-0.02em] leading-[1.18] text-balance">
                  Notice. How may I assist?
                </h1>
                <p className="text-[13.5px] text-white/45 max-w-[300px] text-center leading-relaxed">
                  Discovery, screenshot ID, list sync &amp; soundtrack control
                </p>
              </div>

              <div className="w-full max-w-md min-w-0 box-border px-4 pt-2">
                <div className="grid grid-cols-2 gap-3 w-full">
                  {[
                    {
                      label: 'Discover',
                      subtitle: 'Dark psychological thriller picks',
                      prompt: 'Dark psychological thriller like Death Note',
                      icon: Compass,
                    },
                    {
                      label: 'Action',
                      subtitle: 'Elite-animation battle shonen',
                      prompt: 'Hype battle shonen with god-tier animation',
                      icon: Flame,
                    },
                    {
                      label: 'Soundtracks',
                      subtitle: 'Play Attack on Titan openings',
                      prompt: 'Play Attack on Titan openings and endings',
                      icon: Music2,
                    },
                    {
                      label: 'Screenshot ID',
                      subtitle: 'Identify any anime from a frame',
                      prompt: '',
                      icon: Camera,
                      upload: true,
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.label}
                        type="button"
                        onClick={() => {
                          if (card.upload) {
                            fileRef.current?.click();
                          } else {
                            void handleAsk(card.prompt);
                          }
                        }}
                        className="rx-raphael-prompt-card group flex flex-col items-start gap-2.5 rounded-2xl p-4 text-left transition-all duration-200 active:scale-[0.98] min-w-0 cursor-pointer"
                      >
                        <span className="w-full flex items-start justify-between gap-2">
                          <span className="w-[28px] h-[28px] rounded-[9px] bg-[rgba(212,175,55,0.09)] border border-[rgba(212,175,55,0.22)] shadow-[inset_0_1px_0_rgba(255,244,214,0.12)] flex items-center justify-center shrink-0 transition-colors group-hover:bg-[rgba(212,175,55,0.15)] group-hover:border-[rgba(212,175,55,0.38)]">
                            <Icon className="w-3.5 h-3.5 text-[#EAD28B]" strokeWidth={1.75} />
                          </span>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 text-white/20 group-hover:text-[#E5C76B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mt-0.5"
                            strokeWidth={1.75}
                          />
                        </span>
                        <span className="space-y-1 w-full min-w-0">
                          <span className="block text-[13.5px] font-semibold text-white/92 leading-snug">
                            {card.label}
                          </span>
                          <span className="block text-[12px] text-white/50 group-hover:text-white/70 leading-snug transition-colors line-clamp-2">
                            {card.subtitle}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CelestialSigilStage>
          )}

          {/* Persistent Conversation History */}
          {chatMessages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end w-full max-w-full min-w-0 box-border">
                <div className="max-w-[85%] min-w-0 box-border rounded-2xl rounded-br-sm px-3.5 py-2.5 bg-[rgba(212,175,55,0.11)] border border-[rgba(212,175,55,0.22)] text-sm text-white/95 space-y-1">
                  {msg.hasScreenshot && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#E6C77A]">
                      <ImageIcon className="w-3 h-3" />
                      <span>Screenshot scan</span>
                    </div>
                  )}
                  <p className="whitespace-pre-line break-words leading-relaxed">{msg.text}</p>
                </div>
              </div>
            ) : (
              <div key={msg.id} className="w-full max-w-full min-w-0 box-border space-y-3">
                {(msg.text || msg.detectedTitle) && (
                  <div className="flex items-start gap-2.5 w-full max-w-full min-w-0 box-border">
                    <div className="rx-raphael-avatar-chip w-[30px] h-[30px] mt-0.5 rounded-[10px] flex items-center justify-center shrink-0">
                      <RaphaelMark size={20} className="shrink-0" />
                    </div>
                    <div className="flex-1 min-w-0 box-border rounded-2xl rounded-tl-sm px-3.5 py-3 sm:p-4 space-y-2 bg-white/[0.025] border border-white/[0.07] border-l-[rgba(212,175,55,0.3)]">
                      {msg.detectedTitle && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-[rgba(212,175,55,0.10)] border border-[rgba(212,175,55,0.22)] text-[#E6C77A] max-w-full break-words">
                          <Wand2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-words">Detected: {msg.detectedTitle}</span>
                        </div>
                      )}
                      <p className="text-[13.5px] sm:text-sm text-[#F5EFE0]/92 leading-[1.6] whitespace-pre-line break-words">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                )}

                {msg.listUpdateResults && msg.listUpdateResults.length > 0 && (
                  <div className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 sm:p-4 space-y-3 border border-white/[0.08] border-l-[rgba(212,175,55,0.3)] bg-[#0C0E15]/88">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300 min-w-0">
                        <Check className="w-4 h-4 shrink-0" />
                        <span className="truncate">Watchlist Update Summary</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {msg.listUpdateResults.filter((r) => r.saved).length}/
                        {msg.listUpdateResults.length} saved
                      </span>
                    </div>
                    <div className="space-y-2 w-full max-w-full min-w-0">
                      {msg.listUpdateResults.map((item, idx) => {
                        const shelfLabel = formatListStatusLabel(
                          item.appliedWatchStatus,
                          item.media?.type
                        );
                        const badgeTone =
                          item.appliedWatchStatus === 'completed'
                            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                            : item.appliedWatchStatus === 'watching'
                            ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                            : item.appliedWatchStatus === 'dropped'
                            ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                            : 'bg-amber-500/20 border-amber-400/40 text-amber-200';
                        return (
                          <div
                            key={`${item.requestedTitle}-${idx}`}
                            className="flex items-center justify-between gap-2.5 w-full max-w-full min-w-0 box-border rounded-xl bg-black/35 border border-white/10 px-3 py-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {item.media?.coverImage?.large ? (
                                <img
                                  src={item.media.coverImage.large}
                                  alt={item.resolvedTitle}
                                  className="w-8 h-11 object-cover rounded-md shrink-0"
                                />
                              ) : null}
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  disabled={!item.media}
                                  onClick={() => {
                                    if (item.media) {
                                      onSelectAnime(item.media);
                                      onClose();
                                    }
                                  }}
                                  className="text-xs sm:text-sm font-semibold text-white hover:text-[var(--rx-accent-bright)] text-left truncate block max-w-full disabled:cursor-default disabled:hover:text-white"
                                >
                                  {item.resolvedTitle}
                                </button>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {item.saved
                                    ? item.appliedWatchStatus === 'completed' && item.totalCount
                                      ? `${item.episodesSet}/${item.totalCount} completed · Synced to cloud`
                                      : 'Synced to your Ryuxy list'
                                    : item.reason || 'Not added'}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${
                                item.saved
                                  ? badgeTone
                                  : 'bg-white/8 border-white/15 text-slate-400'
                              }`}
                            >
                              {item.saved ? shelfLabel : 'Not Found'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {msg.musicCard && renderMusicCard(msg.musicCard)}

                {msg.results && msg.results.length > 0 && (
                  <div className="space-y-2.5 w-full max-w-full min-w-0 box-border">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Tailored Matches
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 w-full max-w-full min-w-0">
                      {msg.results.map((item, idx) => {
                        const media = item.media;
                        const inVault = media
                          ? Boolean(watchlist[media.id] || addedIds[media.id])
                          : false;
                        return (
                          <div
                            key={`${item.title}-${idx}`}
                            className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3 flex items-center gap-3"
                          >
                            {media?.coverImage?.large ? (
                              <img
                                src={media.coverImage.large}
                                alt={item.title}
                                className="w-14 h-20 object-cover rounded-xl shrink-0"
                              />
                            ) : (
                              <div className="w-14 h-20 rounded-xl bg-white/5 flex items-center justify-center shrink-0 text-xs text-slate-500">
                                {item.mediaType}
                              </div>
                            )}

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (media) {
                                      onSelectAnime(media);
                                      onClose();
                                    }
                                  }}
                                  className="text-sm font-bold text-white hover:text-[var(--rx-accent-bright)] text-left truncate max-w-full"
                                >
                                  {media ? getPreferredTitle(media.title) : item.title}
                                </button>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 shrink-0">
                                  {item.matchScore}% Match
                                </span>
                              </div>
                              <p className="text-xs text-slate-400 mt-1 line-clamp-2 break-words">
                                {item.reason}
                              </p>
                            </div>

                            {media && (
                              <div className="flex flex-col gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleQuickAdd(media)}
                                  disabled={inVault}
                                  className={`min-h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                                    inVault
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] text-white border border-[var(--rx-accent)]/30'
                                  }`}
                                >
                                  {inVault ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                  {inVault ? 'Saved' : 'Add'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* Live Streaming Draft — clean editorial block */}
          {streamingReply && (
            <div className="flex items-start gap-2.5 w-full max-w-full min-w-0 box-border">
              <div className="rx-raphael-avatar-chip w-[30px] h-[30px] mt-0.5 rounded-[10px] flex items-center justify-center shrink-0">
                <RaphaelMark size={20} className="shrink-0" />
              </div>
              <div className="flex-1 min-w-0 box-border rounded-2xl rounded-tl-sm px-3.5 py-3 sm:p-4 bg-white/[0.025] border border-white/[0.07] border-l-[rgba(212,175,55,0.3)]">
                <p className="text-[13.5px] sm:text-sm text-[#F5EFE0]/92 leading-[1.6] whitespace-pre-line break-words">
                  {streamingReply}
                </p>
              </div>
            </div>
          )}

          {/* Minimal Shimmer Thinking Indicator (no oversized AI emblem) */}
          {loading && !streamingReply && (
            <div className="flex items-center gap-2 py-2 px-1 w-full max-w-full min-w-0">
              <span className="text-xs font-medium text-[#E6C77A]/70 animate-pulse">
                {statusMsg && !/streaming/i.test(statusMsg) ? statusMsg : 'Thinking...'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-3 text-xs text-rose-200 bg-rose-500/[0.12] px-3.5 py-2.5 rounded-xl">
              <span className="break-words min-w-0 flex-1">{errorMsg}</span>
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    const retryPrompt = lastFailedPrompt;
                    const retryImage = lastFailedImage;
                    setErrorMsg('');
                    setLastFailedPrompt('');
                    setLastFailedImage(null);
                    void handleAsk(retryPrompt, {retryInPlace: true, retryImage});
                  }}
                  className="shrink-0 min-h-[30px] px-3 rounded-lg bg-white text-[#08080A] text-[11px] font-semibold hover:bg-zinc-200 transition-colors"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* Floating Luxury Obsidian Composer Dock */}
      <footer className="relative z-10 shrink-0 w-full max-w-full min-w-0 box-border bg-gradient-to-t from-[#07080D] via-[#07080D]/92 to-transparent px-3.5 pt-2 pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="relative z-10 max-w-3xl mx-auto w-full max-w-full min-w-0 box-border space-y-2">
          {imageDataUrl && (
            <div className="relative inline-flex max-w-full min-w-0 box-border items-center gap-3 p-2 rounded-xl bg-white/[0.05] border border-white/[0.08]">
              <img
                src={imageDataUrl}
                alt="Screenshot preview"
                className="h-14 w-20 object-cover rounded-lg shrink-0"
              />
              <div className="text-xs text-white/75 pr-7 min-w-0 break-words">
                Screenshot attached for Vision scan
              </div>
              <button
                type="button"
                onClick={() => setImageDataUrl('')}
                aria-label="Remove screenshot"
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 text-white/65 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="liquid-glass-input rx-raphael-composer-dock relative w-full max-w-full min-w-0 box-border rounded-[26px] px-2 py-1.5 flex items-center gap-1.5 transition-all duration-200">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Identify screenshot"
              title="Identify screenshot"
              className="h-9 w-9 rounded-full hover:bg-white/[0.06] text-white/50 hover:text-[#F6E7C6] inline-flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <Camera className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>

            <textarea
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAsk();
                }
              }}
              rows={1}
              placeholder="Ask Raphael anything..."
              className="relative z-10 flex-1 min-w-0 max-h-28 py-2 px-1 bg-transparent text-sm text-[#F5EFE0] placeholder-white/35 focus:outline-none resize-none leading-snug"
            />

            <button
              type="button"
              onClick={() => {
                if (listeningVoice) {
                  stopSpeechRecognition();
                  setListeningVoice(false);
                  return;
                }
                type SpeechRecInstance = {
                  lang: string;
                  interimResults: boolean;
                  onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
                  onerror: (() => void) | null;
                  onend: (() => void) | null;
                  start: () => void;
                  stop: () => void;
                  abort?: () => void;
                };
                const win = window as unknown as {
                  SpeechRecognition?: new () => SpeechRecInstance;
                  webkitSpeechRecognition?: new () => SpeechRecInstance;
                };
                const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
                if (!RecCtor) {
                  setErrorMsg('Voice dictation is not supported on this device.');
                  return;
                }
                stopSpeechRecognition();
                const rec = new RecCtor();
                rec.lang = 'en-US';
                rec.interimResults = false;
                rec.onresult = (ev) => {
                  if (!mountedRef.current || !isOpenRef.current || speechRecRef.current !== rec) {
                    return;
                  }
                  const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
                  if (spoken) {
                    setQueryText(spoken);
                    void handleAsk(spoken);
                  }
                };
                rec.onerror = () => {
                  if (speechRecRef.current === rec) {
                    speechRecRef.current = null;
                  }
                  if (mountedRef.current) setListeningVoice(false);
                };
                rec.onend = () => {
                  if (speechRecRef.current === rec) {
                    speechRecRef.current = null;
                  }
                  if (mountedRef.current) setListeningVoice(false);
                };
                speechRecRef.current = rec;
                setListeningVoice(true);
                try {
                  rec.start();
                } catch {
                  if (speechRecRef.current === rec) {
                    speechRecRef.current = null;
                  }
                  setListeningVoice(false);
                  setErrorMsg('Could not start voice dictation.');
                }
              }}
              aria-label={listeningVoice ? 'Stop voice input' : 'Speak prompt'}
              title="Voice command (e.g. Play chill music)"
              className={`h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                listeningVoice
                  ? 'bg-rose-500/20 text-rose-300 animate-pulse'
                  : 'hover:bg-white/[0.06] text-white/50 hover:text-[#F6E7C6]'
              }`}
            >
              {listeningVoice ? <MicOff className="w-[18px] h-[18px]" strokeWidth={1.75} /> : <Mic className="w-[18px] h-[18px]" strokeWidth={1.75} />}
            </button>

            {loading ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop response"
                className="rx-raphael-send-btn h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition active:scale-95 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleAsk()}
                aria-label="Send message to Raphael"
                className="rx-raphael-send-btn h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 transition active:scale-95 disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>,
    document.body
  );
};
