import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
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
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {RaphaelSigilIcon} from './RaphaelSigilIcon';
import {
  resolveRaphaelVisualState,
  type RaphaelVisualState,
} from '../services/raphaelLogoEngine';
import {formatFirestoreErrorMessage} from '../lib/firebase';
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

const RAPHAEL_SNOW_STORAGE_KEY = 'ryuxy_raphael_snow_enabled_v1';
const RAPHAEL_SNOW_SYNC_EVENT = 'ryuxy:winter-frost-changed';

function readStoredRaphaelSnow(): boolean {
  try {
    const raw = localStorage.getItem(RAPHAEL_SNOW_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function writeStoredRaphaelSnow(enabled: boolean): void {
  try {
    localStorage.setItem(RAPHAEL_SNOW_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  try {
    window.dispatchEvent(new CustomEvent(RAPHAEL_SNOW_SYNC_EVENT, {detail: {enabled}}));
  } catch {
    // ignore event errors
  }
}

/**
 * Clean, crisp white snowfall canvas (0.8px–2.2px, opacity 0.25–0.72).
 * Zero blurry bokeh circles, zero radial glow blobs, zero blue/cyan tint.
 */
const RaphaelCleanSnowfall: React.FC<{
  active: boolean;
  onAccumulationChange?: (pct: number) => void;
}> = ({active, onAccumulationChange}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery =
      typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    let prefersReduced = Boolean(motionQuery?.matches);

    let rafId = 0;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    type CleanFlake = {
      x: number;
      y: number;
      r: number;
      vy: number;
      vx: number;
      alpha: number;
      phase: number;
      swaySpeed: number;
    };

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(240, Math.round(rect?.width || window.innerWidth));
      height = Math.max(320, Math.round(rect?.height || window.innerHeight));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = width < 640 ? 44 : 64;
    const flakes: CleanFlake[] = Array.from({length: count}, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.8 + Math.random() * 1.4, // 0.8px to 2.2px crisp white flakes
      vy: 0.42 + Math.random() * 0.92,
      vx: (Math.random() - 0.5) * 0.28,
      alpha: 0.25 + Math.random() * 0.47, // 0.25 to 0.72 subtle opacity
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.009 + Math.random() * 0.015,
    }));

    const startMs = performance.now();
    let lastReportedStep = -1;
    let pausedAt = 0;
    let totalPausedMs = 0;

    const draw = (now: number, advance: boolean) => {
      ctx.clearRect(0, 0, width, height);

      if (advance) {
        const elapsedSec = Math.max(0, (now - startMs - totalPausedMs) / 1000);
        const pct = Math.min(1, elapsedSec / 18); // smoothly grows over ~18s
        const step = Math.round(pct * 36);
        if (step !== lastReportedStep) {
          lastReportedStep = step;
          onAccumulationChange?.(pct);
        }
      }

      for (const f of flakes) {
        if (advance) {
          f.phase += f.swaySpeed;
          f.x += f.vx + Math.sin(f.phase) * 0.26;
          f.y += f.vy;
          if (f.y > height + 4) {
            f.y = -4;
            f.x = Math.random() * width;
          }
          if (f.x < -4) f.x = width + 4;
          if (f.x > width + 4) f.x = -4;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha.toFixed(3)})`;
        ctx.fill();
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      if (document.hidden || prefersReduced) {
        rafId = 0;
        return;
      }
      draw(now, true);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      if (prefersReduced) {
        onAccumulationChange?.(0.8);
        draw(performance.now(), false);
        return;
      }
      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        pausedAt = performance.now();
        stopLoop();
      } else {
        if (pausedAt > 0) {
          totalPausedMs += performance.now() - pausedAt;
          pausedAt = 0;
        }
        startLoop();
      }
    };

    const onMotion = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
      startLoop();
    };

    onAccumulationChange?.(0);
    startLoop();

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery?.addEventListener?.('change', onMotion);

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotion);
    };
  }, [active, onAccumulationChange]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[15] w-full h-full"
    />
  );
};

/**
 * Delicate pure-white / off-white (#F1F5F9 -> #FFFFFF) organic wavy snowdrift
 * resting strictly along the OUTER top rim of the rounded composer box.
 * Starts invisible and grows smoothly to a thin 4px–7px cap over ~18 seconds.
 */
const ComposerSnowcapRim: React.FC<{accumulation: number}> = ({accumulation}) => {
  const clamped = Math.max(0, Math.min(1, accumulation));
  if (clamped <= 0.005) return null;
  const maxHeightPx = 7;
  const currentScaleY = Math.max(0.05, clamped);

  return (
    <svg
      viewBox="0 0 600 10"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none select-none absolute left-3 right-3 bottom-[calc(100%-1px)] w-[calc(100%-1.5rem)] z-[16] transition-opacity duration-500"
      style={{
        height: `${maxHeightPx}px`,
        opacity: Math.min(0.96, clamped * 1.15),
        transform: `scaleY(${currentScaleY})`,
        transformOrigin: 'bottom center',
      }}
    >
      <defs>
        <linearGradient id="rx-clean-snowcap-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F1F5F9" />
        </linearGradient>
      </defs>
      <path
        d="M0 10 Q16 8 36 7 Q68 3 102 6 Q142 1.5 186 5.5 Q228 2 276 6 Q320 1 368 5.5 Q416 2.5 462 6 Q506 2.5 546 6 Q576 7.5 600 10 Z"
        fill="url(#rx-clean-snowcap-grad)"
      />
    </svg>
  );
};

const CelestialSigilStage: React.FC<{
  state: RaphaelVisualState;
  compact?: boolean;
  children?: React.ReactNode;
}> = ({state, compact = false, children}) => (
  <div
    data-raphael-stage-state={state}
    className={`relative w-full max-w-full min-w-0 box-border overflow-hidden rounded-2xl border border-amber-200/18 shadow-[0_22px_54px_rgba(0,0,0,0.58)] ${
      compact ? 'px-4 py-6 sm:px-6 sm:py-7' : 'px-5 py-7 sm:px-8 sm:py-9'
    }`}
    style={{
      background:
        'radial-gradient(circle at 38% 24%, #192b27 0%, #0a1412 58%, #050908 100%)',
    }}
  >
    <div className="relative z-10 w-full max-w-full min-w-0 box-border flex flex-col items-center text-center space-y-4">
      {/* 116px Transparent Celestial Crescent & 4-Point Astral Star Centerpiece */}
      <div className="relative inline-flex items-center justify-center py-2 max-w-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 rounded-full"
          style={{
            background:
              state === 'thinking'
                ? 'radial-gradient(circle, rgba(243,223,162,0.22) 0%, rgba(120,210,196,0.16) 42%, transparent 74%)'
                : state === 'greeting'
                ? 'radial-gradient(circle, rgba(255,248,225,0.22) 0%, rgba(184,216,208,0.14) 44%, transparent 74%)'
                : state === 'loading'
                ? 'radial-gradient(circle, rgba(216,243,236,0.18) 0%, rgba(243,223,162,0.12) 44%, transparent 74%)'
                : 'radial-gradient(circle, rgba(184,216,208,0.14) 0%, rgba(45,118,110,0.08) 46%, transparent 74%)',
          }}
        />
        <RaphaelSigilIcon
          size={116}
          mode="full"
          state={state}
          className="relative z-10"
        />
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
  const [chatMessages, setChatMessages] = useState<RaphaelChatMessage[]>(() =>
    loadStoredChatMessages()
  );
  const [streamingReply, setStreamingReply] = useState('');
  const [isBooting, setIsBooting] = useState(false);
  const [isGreeting, setIsGreeting] = useState(false);
  const [isToolOrAudioLoading, setIsToolOrAudioLoading] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<number, boolean>>({});
  const [snowEnabled, setSnowEnabled] = useState<boolean>(() => readStoredRaphaelSnow());
  const [snowAccumulation, setSnowAccumulation] = useState(0);

  useEffect(() => {
    setSnowEnabled(readStoredRaphaelSnow());
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{enabled?: boolean}>).detail;
      if (typeof detail?.enabled === 'boolean') {
        setSnowEnabled(detail.enabled);
      } else {
        setSnowEnabled(readStoredRaphaelSnow());
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === RAPHAEL_SNOW_STORAGE_KEY) {
        setSnowEnabled(readStoredRaphaelSnow());
      }
    };
    window.addEventListener(RAPHAEL_SNOW_SYNC_EVENT, onSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RAPHAEL_SNOW_SYNC_EVENT, onSync);
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  useEffect(() => {
    if (!snowEnabled || !open) {
      setSnowAccumulation(0);
    }
  }, [snowEnabled, open]);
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
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (mountedRef.current && typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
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

  const handleAsk = async (presetPrompt?: string) => {
    if (loading) return;
    const activePrompt = (presetPrompt ?? queryText).trim();
    if (!activePrompt && !imageDataUrl) {
      setErrorMsg('Ask Raphael a question or upload an anime screenshot first.');
      return;
    }

    const attachedImage = imageDataUrl;
    const attachedMime = imageMime;

    // Clear composer input cleanly after submitting
    setQueryText('');
    setImageDataUrl('');

    const priorMessagesSnapshot = [...chatMessages];
    const userMessage: RaphaelChatMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: activePrompt || 'Identify this anime screenshot.',
      hasScreenshot: Boolean(attachedImage),
      createdAt: Date.now(),
    };

    setChatMessages((prev) => [...prev, userMessage].slice(-MAX_STORED_TURNS));

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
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

      const aiActions: ParsedListAction[] = (res.listActions ?? [])
        .filter((a) => Boolean(a?.title?.trim()))
        .map((a) => {
          const matchedDeterministic = deterministicActions.find(
            (d) => d.title.toLowerCase() === a.title.trim().toLowerCase()
          );
          const watchStatus = matchedDeterministic
            ? matchedDeterministic.watchStatus
            : mapCanonicalToWatchStatus(a.status);
          return {
            title: a.title.trim(),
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
          setErrorMsg(
            formatFirestoreErrorMessage(err, 'Raphael could not process that request right now.')
          );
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
      <div className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 space-y-3 border border-[var(--rx-accent)]/35">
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
      className="fixed inset-0 z-[100] w-full max-w-full min-w-0 box-border overflow-x-hidden bg-[#09090d] text-white flex flex-col"
    >
      <RaphaelCleanSnowfall
        active={open && snowEnabled}
        onAccumulationChange={setSnowAccumulation}
      />
      {/* Top App Bar */}
      <header className="relative z-10 shrink-0 w-full max-w-full min-w-0 box-border border-b border-white/10 bg-[#09090d]/92 backdrop-blur-xl pt-[calc(env(safe-area-inset-top)+0.75rem)] px-3 sm:px-4 pb-3">
        <div className="max-w-3xl mx-auto w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from Raphael"
              className="min-h-10 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 overflow-hidden">
              <RaphaelSigilIcon size={28} mode="compact" state={raphaelState} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0 max-w-full">
                  <h2 className="text-sm sm:text-base font-bold text-white truncate">
                    Raphael
                  </h2>
                  <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-rose-500/12 border border-amber-400/25 text-amber-200/90 whitespace-nowrap shrink-0">
                    WISDOM KING
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClearChat}
              disabled={!hasConversationContent && !loading}
              aria-label="Clear chat"
              title="Clear chat history"
              className="min-h-10 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40 transition"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Conversation Thread */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-full min-w-0 box-border overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-4 flex flex-col">
        <div
          className={`max-w-3xl mx-auto w-full max-w-full min-w-0 box-border space-y-4 ${
            chatMessages.length === 0 && !streamingReply
              ? 'min-h-full flex-1 flex flex-col justify-center'
              : ''
          }`}
        >
          {chatMessages.length === 0 && !streamingReply && (
            <CelestialSigilStage state={raphaelState}>
              <div className="w-full max-w-full sm:max-w-md min-w-0 box-border space-y-1.5">
                <p className="text-xs sm:text-sm text-slate-200/95 leading-relaxed break-words whitespace-normal">
                  Notice. Ready for multi-turn discovery, screenshot identification, list updates, and theme playback.
                </p>
              </div>

              <div className="w-full max-w-lg min-w-0 box-border pt-1">
                <div className="grid grid-cols-2 gap-2 w-full">
                  {[
                    {
                      label: 'Discover',
                      prompt: 'Dark psychological thriller like Death Note',
                      icon: Compass,
                      accent: 'text-emerald-300',
                    },
                    {
                      label: 'Action',
                      prompt: 'Hype battle shonen with god-tier animation',
                      icon: Flame,
                      accent: 'text-amber-300',
                    },
                    {
                      label: 'Music',
                      prompt: 'Play Attack on Titan openings and endings',
                      icon: Music2,
                      accent: 'text-sky-300',
                    },
                    {
                      label: 'Screenshot ID',
                      prompt: '',
                      icon: Camera,
                      accent: 'text-violet-300',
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
                        className="group flex flex-col items-start gap-1 rounded-xl bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.09] hover:border-amber-200/25 p-2.5 sm:p-3 text-left transition min-w-0"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${card.accent}`} />
                          <span>{card.label}</span>
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-200/90 leading-snug line-clamp-2">
                          {card.upload ? 'Upload a frame to identify the anime' : card.prompt}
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
                <div className="max-w-[85%] min-w-0 box-border rounded-2xl rounded-br-sm px-3.5 py-2.5 bg-[var(--rx-accent)]/25 border border-[var(--rx-accent)]/40 text-sm text-white space-y-1">
                  {msg.hasScreenshot && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--rx-accent-text)]">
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
                    <div className="shrink-0 pt-1">
                      <RaphaelSigilIcon size={28} mode="compact" state="idle" />
                    </div>
                    <div className="rx-glass-card flex-1 min-w-0 box-border rounded-2xl rounded-tl-sm p-3.5 sm:p-4 space-y-2 border border-white/10">
                      {msg.detectedTitle && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] max-w-full break-words">
                          <Wand2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-words">Detected: {msg.detectedTitle}</span>
                        </div>
                      )}
                      <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                )}

                {msg.listUpdateResults && msg.listUpdateResults.length > 0 && (
                  <div className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 sm:p-4 space-y-3 border border-emerald-400/35 bg-emerald-500/[0.06]">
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

          {/* Live Streaming Draft with 28px Active Thinking/Loading Raphael Sigil */}
          {streamingReply && (
            <div className="flex items-start gap-2.5 w-full max-w-full min-w-0 box-border">
              <div className="shrink-0 pt-1">
                <RaphaelSigilIcon
                  size={28}
                  mode="compact"
                  state={raphaelState === 'loading' ? 'loading' : 'thinking'}
                />
              </div>
              <div className="rx-glass-card flex-1 min-w-0 box-border rounded-2xl rounded-tl-sm p-4 border border-amber-200/25">
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                  {streamingReply}
                </p>
              </div>
            </div>
          )}

          {/* Active Thinking / Loading State: Borderless Animated Raphael Emblem */}
          {loading && !streamingReply && chatMessages.length > 0 && (
            <div className="flex items-center gap-3 py-2 px-1 w-full max-w-full min-w-0 bg-transparent border-0">
              <RaphaelSigilIcon
                size={56}
                state={raphaelState === 'loading' ? 'loading' : 'thinking'}
                className="shrink-0"
              />
              <span className="text-xs text-slate-400 truncate min-w-0">
                {statusMsg || 'Thinking...'}
              </span>
            </div>
          )}

          {statusMsg && !(loading && !streamingReply && chatMessages.length > 0) && (
            <div className="flex items-center gap-2.5 w-full max-w-full min-w-0 box-border text-xs text-amber-100/95 bg-amber-400/10 border border-amber-200/20 px-3 py-2 rounded-xl">
              <RaphaelSigilIcon
                size={28}
                mode="compact"
                state={raphaelState === 'loading' ? 'loading' : 'thinking'}
                className="shrink-0"
              />
              <span className="break-words min-w-0">{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="w-full max-w-full min-w-0 box-border text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 px-3 py-2.5 rounded-xl break-words">
              {errorMsg}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* Sticky Bottom Composer Bar — borderless so rounded box floats cleanly on dark background */}
      <footer className="relative z-10 shrink-0 w-full max-w-full min-w-0 box-border bg-[#09090d] px-3 sm:px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="relative z-10 max-w-3xl mx-auto w-full max-w-full min-w-0 box-border space-y-2.5">
          {imageDataUrl && (
            <div className="relative inline-flex max-w-full min-w-0 box-border items-center gap-3 p-2 rounded-xl bg-black/50 border border-white/10">
              <img
                src={imageDataUrl}
                alt="Screenshot preview"
                className="h-14 w-20 object-cover rounded-lg shrink-0"
              />
              <div className="text-xs text-slate-300 pr-7 min-w-0 break-words">
                Screenshot attached for Vision scan
              </div>
              <button
                type="button"
                onClick={() => setImageDataUrl('')}
                aria-label="Remove screenshot"
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {snowEnabled && (
            <div className="flex justify-end pr-1 pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setSnowEnabled(false);
                  setSnowAccumulation(0);
                  writeStoredRaphaelSnow(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/60 hover:bg-black/80 border border-white/12 text-[10.5px] font-medium text-slate-300 hover:text-white backdrop-blur-sm transition"
              >
                <span>Hide snow</span>
                <X className="w-3 h-3 opacity-80" />
              </button>
            </div>
          )}

          <div className="relative w-full max-w-full min-w-0 box-border rounded-2xl bg-[#101218] p-3 space-y-2.5 border border-white/12 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]">
            {snowEnabled && <ComposerSnowcapRim accumulation={snowAccumulation} />}
            <textarea
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAsk();
                }
              }}
              rows={2}
              placeholder="Ask Raphael anything..."
              className="relative z-10 w-full max-w-full min-w-0 box-border bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none resize-none"
            />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 w-full max-w-full min-w-0">
              <div className="flex items-center gap-2">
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
                  className="min-h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span className="hidden sm:inline">Identify Screenshot</span>
                  <span className="sm:hidden">Screenshot</span>
                </button>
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
                  className={`min-h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
                    listeningVoice
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-300 animate-pulse'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {loading && (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="min-h-10 px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200 flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleAsk()}
                  className="min-h-10 px-4 rounded-xl bg-[#11151d] hover:bg-[#19202c] border border-amber-200/35 shadow-[0_6px_18px_-8px_rgba(242,223,176,0.45)] text-xs sm:text-sm font-semibold text-[#f2dfb0] flex items-center gap-2 disabled:opacity-60 transition"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Streaming...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Ask Raphael
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>,
    document.body
  );
};
