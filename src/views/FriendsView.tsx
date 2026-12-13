import React, {Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  ExternalLink,
  Film,
  Flame,
  Gift,
  Globe,
  HeartHandshake,
  Link2,
  ListPlus,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Share2,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Vote,
  X,
  XCircle,
} from 'lucide-react';
import {
  AstralRankPill,
  getLuxuryFrameKey,
  RankGlyph,
  resolveRankColor,
  StaffRoleBadge,
  Top5GlobalBadgePill,
} from '../components/AstralRankBadge';
import {
  AvatarEnergyWaveFrame,
  resolveUserWaveCoatKey,
} from '../components/NavEnergyWave';
import {SubmitLinkModal} from '../components/SubmitLinkModal';
import {useVault} from '../context/VaultContext';

const TriviaArenaPanel = React.lazy(() =>
  import('../components/TriviaArenaPanel').then((m) => ({default: m.TriviaArenaPanel}))
);
import {getPreferredTitle, isMangaMedia, searchAnime, searchManga} from '../services/anilist';
import {getSafeDisplayInitial} from '../services/exploreHelpers';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  apiUrl,
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  resolveSafeMemberAvatar,
} from '../services/appMeta';
import {
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  getEffectiveUserRole,
  GlobalPrestigeBadge,
  LeaderboardCategory,
  LeaderboardParticipantInput,
  LeaderboardScope,
  LeaderboardTimeframe,
  RankedLeaderboardEntry,
  resolveDisplayedTop5Badges,
  sortAndRankLeaderboard,
} from '../services/part2Logic';
import {groupConsecutiveChatMessages} from '../services/part4Logic';
import {
  AnimeMedia,
  CommunityMessage,
  FriendProfile,
  GroupWatchlistEntry,
  MediaFormat,
  SeasonalRankName,
  StaffRole,
  WatchlistEntry,
  WatchPollOption,
} from '../types/anime';

interface FriendsViewProps {
  onSelectAnimeId: (id: number) => void;
}

type FriendsSection =
  | 'friends'
  | 'chat'
  | 'arena'
  | 'leaderboard'
  | 'shared'
  | 'polls'
  | 'requests';

function formatRelativeTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'Just now';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.floor(diffHrs / 24)}d ago`;
}

function formatCompactChatTime(ts: unknown): string {
  if (!ts) return 'now';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h`;
  return `${Math.floor(diffHrs / 24)}d`;
}

const CHAT_REACTION_EMOJIS = ['🔥', '❤️', '😂', '⚡'] as const;
const CHAT_REACTIONS_STORAGE_KEY = 'ryuxy:community_chat_reactions_v1';
const VIP_INVITE_IMAGE_PATH = '/ryuxy-invite-card.png';

let preloadedVipInviteBlob: Blob | null = null;
let vipInviteBlobPromise: Promise<Blob | null> | null = null;

function getOrPreloadVipInviteBlob(): Promise<Blob | null> {
  if (preloadedVipInviteBlob) return Promise.resolve(preloadedVipInviteBlob);
  if (vipInviteBlobPromise) return vipInviteBlobPromise;
  if (typeof fetch === 'undefined') return Promise.resolve(null);
  vipInviteBlobPromise = fetch(VIP_INVITE_IMAGE_PATH)
    .then(async (res) => {
      if (!res.ok) {
        vipInviteBlobPromise = null;
        return null;
      }
      const b = await res.blob();
      preloadedVipInviteBlob = b;
      return b;
    })
    .catch(() => {
      vipInviteBlobPromise = null;
      return null;
    });
  return vipInviteBlobPromise;
}

function loadStoredChatReactions(): Record<string, Record<string, string[]>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHAT_REACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatShortReferralTime(ts: unknown): string {
  if (!ts) return 'Recent';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'Recent';
  return new Date(ms).toLocaleDateString();
}

function computeTasteMatch(
  myMap: Map<number, {rating?: number | null; status: string; genres?: string[]}>,
  friendEntries: GroupWatchlistEntry[]
): number | null {
  if (myMap.size === 0 || friendEntries.length === 0) return null;

  let sharedCount = 0;
  let scoreSum = 0;
  const myGenres = new Set<string>();
  const friendGenres = new Set<string>();

  for (const [, val] of myMap.entries()) {
    for (const g of val.genres ?? []) myGenres.add(g);
  }
  for (const fe of friendEntries) {
    for (const g of fe.genres ?? []) friendGenres.add(g);
    const mine = myMap.get(fe.anilistId);
    if (mine) {
      sharedCount += 1;
      if (mine.rating && fe.rating) {
        const diff = Math.abs(mine.rating - fe.rating);
        scoreSum += Math.max(0.2, 1 - diff / 9);
      } else {
        scoreSum += 0.85;
      }
    }
  }

  let genreOverlap = 0;
  if (myGenres.size > 0 && friendGenres.size > 0) {
    let common = 0;
    for (const g of myGenres) {
      if (friendGenres.has(g)) common += 1;
    }
    genreOverlap = common / Math.max(1, Math.min(myGenres.size, friendGenres.size));
  }

  if (sharedCount === 0 && genreOverlap === 0) return null;
  const sharedPart = sharedCount > 0 ? (scoreSum / sharedCount) * 72 : 35;
  const depthBonus = Math.min(18, sharedCount * 3);
  const genrePart = genreOverlap * 18;
  return Math.max(12, Math.min(99, Math.round(sharedPart + depthBonus * 0.5 + genrePart * 0.6)));
}

const RoleBadge: React.FC<{role?: StaffRole}> = ({role}) => (
  <StaffRoleBadge role={role} size="xs" />
);

function toChatTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    return (ts as {toMillis: () => number}).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as {seconds: number}).seconds) * 1000;
  }
  if (typeof ts === 'number' && Number.isFinite(ts)) {
    return ts;
  }
  return 0;
}

function getChatCalendarDayKey(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatChatDateDividerLabel(ms: number): string {
  if (!ms) return 'Today';
  const target = new Date(ms);
  const now = new Date();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return target.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: target.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function extractFirstHttpUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (!m?.[0]) return null;
  return m[0].replace(/[),.;!?]+$/, '');
}

function parseInstantFallbackPreview(rawUrl: string): {
  url: string;
  domain: string;
  title: string;
  description: string;
  image: string;
  kind: 'youtube' | 'instagram' | 'anilist' | 'imdb' | 'link';
} | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com') {
      let vid: string | null = null;
      if (host === 'youtu.be') {
        vid = parsed.pathname.split('/').filter(Boolean)[0] || null;
      } else {
        vid = parsed.searchParams.get('v');
        if (!vid) {
          const segs = parsed.pathname.split('/').filter(Boolean);
          if (segs.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(segs[0])) {
            vid = segs[1];
          }
        }
      }
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return {
          url: rawUrl,
          domain: 'youtube.com',
          title: 'YouTube Video / Trailer',
          description: 'Tap to watch on YouTube',
          image: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          kind: 'youtube',
        };
      }
    }
    const kind: 'instagram' | 'anilist' | 'imdb' | 'link' = /(^|\.)instagram\.com$|(^|\.)instagr\.am$/i.test(host)
      ? 'instagram'
      : /(^|\.)anilist\.co$/i.test(host)
        ? 'anilist'
        : /(^|\.)imdb\.com$/i.test(host)
          ? 'imdb'
          : 'link';
    const title =
      kind === 'instagram'
        ? 'Instagram Reel / Post'
        : kind === 'anilist'
          ? 'AniList Link'
          : kind === 'imdb'
            ? 'IMDb Title Page'
            : host;
    return {
      url: rawUrl,
      domain: host,
      title,
      description: parsed.pathname !== '/' ? parsed.pathname.slice(0, 80) : host,
      image: '',
      kind,
    };
  } catch {
    return null;
  }
}

interface RichLinkPreviewData {
  url: string;
  domain: string;
  title: string;
  description: string;
  image: string;
  kind: 'youtube' | 'instagram' | 'anilist' | 'imdb' | 'link';
}

const MAX_LINK_PREVIEW_CACHE = 120;
const chatLinkPreviewCache = new Map<string, RichLinkPreviewData>();
const EMPTY_CHAT_REACTIONS: Record<string, string[]> = {};

function getCachedLinkPreview(url: string): RichLinkPreviewData | undefined {
  const hit = chatLinkPreviewCache.get(url);
  if (!hit) return undefined;
  chatLinkPreviewCache.delete(url);
  chatLinkPreviewCache.set(url, hit);
  return hit;
}

function setCachedLinkPreview(url: string, data: RichLinkPreviewData): void {
  if (chatLinkPreviewCache.has(url)) {
    chatLinkPreviewCache.delete(url);
  } else if (chatLinkPreviewCache.size >= MAX_LINK_PREVIEW_CACHE) {
    const oldestKey = chatLinkPreviewCache.keys().next().value;
    if (oldestKey !== undefined) {
      chatLinkPreviewCache.delete(oldestKey);
    }
  }
  chatLinkPreviewCache.set(url, data);
}

const ChatRichLinkPreviewCard: React.FC<{url: string}> = ({url}) => {
  const [preview, setPreview] = useState<RichLinkPreviewData | null>(
    () => getCachedLinkPreview(url) ?? parseInstantFallbackPreview(url)
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    const cached = getCachedLinkPreview(url);
    if (cached) {
      setPreview(cached);
      return;
    }
    const fallback = parseInstantFallbackPreview(url);
    if (fallback) setPreview(fallback);

    let cancelled = false;
    fetch(apiUrl(`/api/link-preview?url=${encodeURIComponent(url)}`), {
      signal: AbortSignal.timeout(7000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: (Partial<RichLinkPreviewData> & {ok?: boolean}) | null) => {
        if (cancelled || !data?.ok || !data.url || !isSafeExternalUrl(data.url, false)) return;
        const resolved: RichLinkPreviewData = {
          url: data.url,
          domain: data.domain || fallback?.domain || 'link',
          title: data.title || fallback?.title || data.domain || 'Open Link',
          description: data.description || fallback?.description || '',
          image: data.image && isSafeExternalUrl(data.image, false) ? data.image : fallback?.image || '',
          kind: data.kind || fallback?.kind || 'link',
        };
        setCachedLinkPreview(url, resolved);
        setPreview(resolved);
      })
      .catch(() => {
        // Keep fallback card cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!preview || !isSafeExternalUrl(preview.url, false)) return null;

  const badgeTone =
    preview.kind === 'youtube'
      ? 'bg-red-500/20 border-red-400/35 text-red-200'
      : preview.kind === 'instagram'
        ? 'bg-pink-500/20 border-pink-400/35 text-pink-200'
        : preview.kind === 'imdb'
          ? 'bg-amber-500/20 border-amber-400/35 text-amber-200'
          : preview.kind === 'anilist'
            ? 'bg-sky-500/20 border-sky-400/35 text-sky-200'
            : 'bg-white/[0.07] border-white/15 text-slate-200';

  const domainLabel =
    preview.kind === 'youtube'
      ? 'YouTube'
      : preview.kind === 'instagram'
        ? 'Instagram'
        : preview.kind === 'anilist'
          ? 'AniList'
          : preview.kind === 'imdb'
            ? 'IMDb'
            : preview.domain;

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="rx-keep-white block rounded-xl overflow-hidden bg-[#070a12]/95 border border-white/[0.11] hover:border-white/25 transition-colors max-w-[300px] text-left group/link"
    >
      {preview.image && isSafeExternalUrl(preview.image, false) && !imgFailed && (
        <div className="relative h-32 w-full bg-black/60 overflow-hidden">
          <img
            src={preview.image}
            alt={preview.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover/link:scale-[1.03] transition-transform duration-300"
          />
          {preview.kind === 'youtube' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
              <span className="w-9 h-9 rounded-full bg-red-600/90 text-white flex items-center justify-center shadow-lg">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </span>
            </div>
          )}
        </div>
      )}
      <div className="p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${badgeTone}`}
          >
            {domainLabel}
          </span>
          <ExternalLink className="w-3 h-3 text-slate-400 group-hover/link:text-white shrink-0" />
        </div>
        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
          {preview.title}
        </div>
        {preview.description && (
          <div className="text-[10.5px] text-slate-400 line-clamp-1">
            {preview.description}
          </div>
        )}
      </div>
    </a>
  );
};

const SpoilerAwareMessageText: React.FC<{text: string}> = ({text}) => {
  const [revealedParts, setRevealedParts] = useState<Record<number, boolean>>({});
  const parts = useMemo(() => text.split(/(\|\|[^|]+\|\|)/g), [text]);

  useEffect(() => {
    setRevealedParts({});
  }, [text]);

  const renderUrlLinkedSegment = (segment: string, keyPrefix: string) => {
    const tokens = segment.split(/(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi);
    return tokens.map((tok, tIdx) => {
      if (/^https?:\/\//i.test(tok)) {
        const cleanHref = tok.replace(/[),.;!?]+$/, '');
        const trailing = tok.slice(cleanHref.length);
        if (!isSafeExternalUrl(cleanHref, false)) {
          return <React.Fragment key={`${keyPrefix}-${tIdx}`}>{tok}</React.Fragment>;
        }
        return (
          <React.Fragment key={`${keyPrefix}-${tIdx}`}>
            <a
              href={cleanHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-sky-300 hover:text-sky-200 underline decoration-sky-400/50 underline-offset-2 break-all"
            >
              {cleanHref}
            </a>
            {trailing}
          </React.Fragment>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${tIdx}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <p className="text-[13px] text-slate-100 leading-snug break-words whitespace-pre-wrap">
      {parts.map((part, idx) => {
        if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
          const inner = part.slice(2, -2);
          const isOpen = Boolean(revealedParts[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRevealedParts((prev) => ({...prev, [idx]: !prev[idx]}));
              }}
              title={isOpen ? 'Tap to hide spoiler' : 'Tap to reveal spoiler'}
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 mx-0.5 text-left transition-all ${
                isOpen
                  ? 'bg-amber-500/15 text-amber-100 border border-amber-400/35'
                  : 'bg-white/10 border border-white/15 hover:border-white/30 text-slate-200'
              }`}
            >
              <span className={isOpen ? 'blur-0' : 'blur-[4.5px] opacity-60 select-none'}>
                {inner}
              </span>
            </button>
          );
        }
        return <React.Fragment key={idx}>{renderUrlLinkedSegment(part, String(idx))}</React.Fragment>;
      })}
    </p>
  );
};

interface ChatMessageRowProps {
  msg: CommunityMessage;
  currentUid: string;
  isOwn: boolean;
  canDelete: boolean;
  resolvedRole: StaffRole;
  resolvedRank: SeasonalRankName;
  resolvedPhoto?: string;
  isGroupedWithPrev: boolean;
  showDateDivider: boolean;
  spacingClass: 'mt-1' | 'mt-3';
  dateDividerLabel: string;
  timeLabel: string;
  isToolbarOpen: boolean;
  chatCoatKey: ReturnType<typeof resolveUserWaveCoatKey>;
  navCoatEnabled: boolean;
  rankTint: string;
  isAttachedSaved: boolean;
  resolvedAttachedType: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK';
  resolvedAttachedFormat: string;
  resolvedAttachedScore: number | null;
  msgReactions: Record<string, string[]>;
  onOpenProfile: (uid: string) => void;
  onToggleToolbar: (msgId: string) => void;
  onToggleReaction: (msgId: string, emoji: string) => void;
  onReply: (msg: CommunityMessage) => void;
  onDelete: (msgId: string) => void;
  onSelectAnime: (id: number) => void;
  onAddAttached: (
    attached: NonNullable<CommunityMessage['attachedMedia']>,
    resolvedType: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK',
    resolvedFormat: string,
    resolvedScore: number | null
  ) => void;
}

const ChatMessageRow: React.FC<ChatMessageRowProps> = React.memo(
  ({
    msg,
    currentUid,
    isOwn,
    canDelete,
    resolvedRole,
    resolvedRank,
    resolvedPhoto,
    isGroupedWithPrev,
    showDateDivider,
    dateDividerLabel,
    timeLabel,
    isToolbarOpen,
    chatCoatKey,
    navCoatEnabled,
    rankTint,
    isAttachedSaved,
    resolvedAttachedType,
    resolvedAttachedFormat,
    resolvedAttachedScore,
    msgReactions,
    onOpenProfile,
    onToggleToolbar,
    onToggleReaction,
    onReply,
    onDelete,
    onSelectAnime,
    onAddAttached,
  }) => {
    const trimmedText = (msg.text || '').trim();
    const firstUrlInMsg = extractFirstHttpUrl(trimmedText);
    const isMonarchMsg = resolvedRole === 'monarch';
    const isSentinelMsg = resolvedRole === 'sentinel';
    const isTranscendentMsg =
      !isMonarchMsg && !isSentinelMsg && resolvedRank === 'Transcendent';
    const attached = msg.attachedMedia;
    const hasBubbleTextContent = Boolean(trimmedText || msg.replyPreview || firstUrlInMsg);
    const crestKey = isMonarchMsg ? 'monarch' : isSentinelMsg ? 'sentinel' : resolvedRank;
    const crestColor = isMonarchMsg ? '#FBBF24' : isSentinelMsg ? '#2DD4BF' : rankTint;
    const reactionEntries = Object.entries(msgReactions).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );

    return (
      <>
        {showDateDivider && (
          <div className="flex items-center justify-center my-2.5 select-none">
            <span className="px-3 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[10px] font-semibold tracking-wider uppercase text-slate-400">
              {dateDividerLabel}
            </span>
          </div>
        )}
        <div
          className={`flex items-end gap-2 w-full max-w-full min-w-0 ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          } ${isGroupedWithPrev ? 'mt-1' : 'mt-2.5'}`}
        >
          {/* Side-by-side 30px sender avatar (aligned cleanly with grouped continuation spacer) */}
          {!isGroupedWithPrev ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenProfile(msg.uid);
              }}
              className="shrink-0 leading-none mb-0.5 transition-transform hover:scale-105"
              title={`View ${msg.userName}'s profile`}
            >
              <AvatarEnergyWaveFrame coatKey={chatCoatKey} enabled={navCoatEnabled} size="sm">
                {resolvedPhoto ? (
                  <img
                    src={resolvedPhoto}
                    alt={msg.userName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-[30px] h-[30px] rounded-full object-cover bg-[#080b13]"
                  />
                ) : (
                  <div className="w-[30px] h-[30px] rounded-full bg-[#0c111d] text-white text-[11px] font-bold flex items-center justify-center">
                    {msg.userName.charAt(0).toUpperCase()}
                  </div>
                )}
              </AvatarEnergyWaveFrame>
            </button>
          ) : (
            <span aria-hidden="true" className="w-[30px] shrink-0" />
          )}

          <div
            className={`group/msg relative max-w-[82%] sm:max-w-[74%] min-w-0 flex flex-col ${
              isOwn ? 'items-end' : 'items-start'
            }`}
          >
            {/* Compact single 11px header line above the first bubble of each sender group */}
            {!isGroupedWithPrev && (
              <div
                className={`flex items-center gap-1.5 mb-1 px-0.5 max-w-full text-[11px] leading-none ${
                  isOwn ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProfile(msg.uid);
                  }}
                  className={`font-semibold truncate hover:underline text-left ${
                    isTranscendentMsg
                      ? 'bg-gradient-to-r from-sky-200 via-pink-200 to-amber-200 bg-clip-text text-transparent'
                      : ''
                  }`}
                  style={isTranscendentMsg ? undefined : {color: rankTint}}
                >
                  {msg.userName}
                </button>

                <span
                  className="inline-flex items-center justify-center shrink-0"
                  title={
                    isMonarchMsg
                      ? 'Monarch'
                      : isSentinelMsg
                        ? 'Sentinel'
                        : `${resolvedRank} Rank`
                  }
                >
                  <RankGlyph rank={crestKey} color={crestColor} className="w-3.5 h-3.5" />
                </span>

                <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                  {timeLabel}
                </span>
              </div>
            )}

            {/* Floating reaction / reply / delete quick toolbar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute -top-7 z-20 ${
                isOwn ? 'right-0' : 'left-0'
              } rounded-full bg-[#0b0f19]/95 backdrop-blur-md border border-white/15 px-1.5 py-0.5 shadow-lg flex items-center gap-0.5 transition-all duration-150 ${
                isToolbarOpen
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-1 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:translate-y-0 group-hover/msg:pointer-events-auto'
              }`}
            >
              {CHAT_REACTION_EMOJIS.map((emoji) => {
                const reacted = Boolean(msgReactions[emoji]?.includes(currentUid));
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onToggleReaction(msg.id, emoji)}
                    aria-label={`React with ${emoji}`}
                    className={`w-[24px] h-[24px] rounded-full text-[12px] flex items-center justify-center transition-transform active:scale-125 ${
                      reacted ? 'bg-rose-500/25 ring-1 ring-rose-400/50' : 'hover:bg-white/10'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
              <span className="w-px h-3.5 bg-white/12 mx-0.5" />
              <button
                type="button"
                onClick={() => onReply(msg)}
                aria-label="Reply to message"
                title="Reply"
                className="w-[24px] h-[24px] rounded-full text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center"
              >
                <Reply className="w-3 h-3" />
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(msg.id)}
                  aria-label="Delete message"
                  title="Delete"
                  className="w-[24px] h-[24px] rounded-full text-slate-300 hover:text-rose-400 hover:bg-rose-500/15 flex items-center justify-center"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className={`flex flex-col gap-1.5 max-w-full ${isOwn ? 'items-end' : 'items-start'}`}>
              {hasBubbleTextContent && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleToolbar(msg.id);
                  }}
                  className={`cursor-pointer border px-3 py-1.5 rounded-2xl text-[13px] leading-snug space-y-1.5 backdrop-blur-md transition-colors max-w-full ${
                    isOwn
                      ? 'rx-keep-white rounded-br-sm bg-gradient-to-br from-[#2d121c]/95 via-[#1c0f17]/95 to-[#25170e]/90 border-amber-300/25 shadow-[0_4px_14px_rgba(225,29,72,0.16)] text-white'
                      : 'rounded-bl-sm bg-[#0e121e]/92 border-[rgba(255,255,255,0.08)] shadow-[0_4px_12px_rgba(0,0,0,0.3)] text-slate-100'
                  }`}
                >
                  {msg.replyPreview && (
                    <div className="rounded-lg bg-black/30 border-l-2 border-amber-400/70 px-2 py-0.5 text-[11px] text-slate-300 truncate">
                      {msg.replyPreview}
                    </div>
                  )}

                  {trimmedText && <SpoilerAwareMessageText text={msg.text} />}

                  {firstUrlInMsg && <ChatRichLinkPreviewCard url={firstUrlInMsg} />}
                </div>
              )}

              {/* Compact Horizontal Shared Media Card (zero bulky outer wrapper box) */}
              {attached && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!hasBubbleTextContent) onToggleToolbar(msg.id);
                  }}
                  className="rx-keep-white rounded-2xl bg-[#0b101c]/92 backdrop-blur-md border border-white/[0.1] p-2 flex items-center gap-2.5 text-left w-full max-w-[268px] sm:max-w-[285px] shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAnime(attached.anilistId);
                    }}
                    className="shrink-0 rounded-lg overflow-hidden bg-black/50 border border-white/10"
                  >
                    {attached.coverImage ? (
                      <img
                        src={attached.coverImage}
                        alt={attached.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-[44px] h-[62px] object-cover"
                      />
                    ) : (
                      <div className="w-[44px] h-[62px] flex items-center justify-center text-slate-400">
                        <Film className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAnime(attached.anilistId);
                      }}
                      className="block text-left w-full"
                    >
                      <div className="text-xs font-bold text-white truncate hover:text-amber-200 transition-colors">
                        {attached.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-300 font-mono tabular-nums mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-slate-200 font-semibold">
                          {resolvedAttachedFormat}
                        </span>
                        {typeof resolvedAttachedScore === 'number' && resolvedAttachedScore > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-300 font-semibold">
                            ★ {(resolvedAttachedScore / 10).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddAttached(
                            attached,
                            resolvedAttachedType,
                            resolvedAttachedFormat,
                            resolvedAttachedScore
                          );
                        }}
                        className={`min-h-[24px] px-2.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 transition-colors ${
                          isAttachedSaved
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                            : 'bg-gradient-to-r from-amber-400/90 to-rose-500 text-white shadow-sm hover:brightness-110'
                        }`}
                      >
                        {isAttachedSaved ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAnime(attached.anilistId);
                        }}
                        className="min-h-[24px] px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-[10px] font-semibold text-white transition-colors"
                      >
                        View
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {reactionEntries.length > 0 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`flex flex-wrap gap-1 mt-1 ${
                  isOwn ? 'justify-end' : 'justify-start'
                }`}
              >
                {reactionEntries.map(([emoji, uids]) => {
                  const mine = uids.includes(currentUid);
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onToggleReaction(msg.id, emoji)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                        mine
                          ? 'bg-rose-500/20 border-rose-400/40 text-rose-100'
                          : 'bg-[#121622] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span>{emoji}</span>
                      <span className="tabular-nums text-[10px]">{uids.length}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </>
    );
  }
);

export const FriendsView: React.FC<FriendsViewProps> = ({onSelectAnimeId}) => {
  const {
    user,
    authReady,
    isAdmin,
    isStaff,
    userRole,
    watchlist,
    watchlistArray,
    arenaScores,
    groupWatchlist,
    friendProfiles,
    requests,
    polls,
    pollVotes,
    sharedWatchlists,
    communityMessages,
    hasMoreChatMessages,
    preferences,
    requestSignIn,
    submitAnimeRequest,
    toggleRequestStatus,
    deleteAnimeRequest,
    createPoll,
    votePoll,
    deletePoll,
    createSharedWatchlist,
    addToSharedWatchlist,
    removeFromSharedWatchlist,
    deleteSharedWatchlist,
    upsertWatchlist,
    sendCommunityMessage,
    deleteCommunityMessage,
    loadOlderChatMessages,
    friendCode,
    referrals,
    redeemedReferralCode,
    referralCount,
    referralXpEarned,
    redeemReferralCode,
    myFriendUids,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
    openPublicProfile,
    staffSettings,
    sentinelUids,
    deletedUids,
    xpStats,
    activeAvatarUrl,
    currentUserProfile,
  } = useVault();

  const [section, setSection] = useState<FriendsSection>('friends');
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);

  useEffect(() => {
    const onOpenSquadLounge = () => {
      setSelectedFriend(null);
      setSection('chat');
    };
    window.addEventListener('ryuxy:open-squad-lounge', onOpenSquadLounge);
    return () => window.removeEventListener('ryuxy:open-squad-lounge', onOpenSquadLounge);
  }, []);

  useEffect(() => {
    void getOrPreloadVipInviteBlob();
  }, []);
  const [lbScope, setLbScope] = useState<LeaderboardScope>('global');
  const [lbTimeframe, setLbTimeframe] = useState<LeaderboardTimeframe>('seasonal');
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>('all');

  // My Friends tab state
  const [friendSearch, setFriendSearch] = useState('');
  const [copiedFriendCode, setCopiedFriendCode] = useState(false);
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);
  const [friendMsg, setFriendMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Referral Hub state
  const [referralCodeDraft, setReferralCodeDraft] = useState('');
  const [applyingReferral, setApplyingReferral] = useState(false);
  const [referralMsg, setReferralMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Requests & Community Link Submission state
  const [reqSearch, setReqSearch] = useState('');
  const [reqMatches, setReqMatches] = useState<AnimeMedia[]>([]);
  const [selectedAnime, setSelectedAnime] = useState<AnimeMedia | null>(null);
  const [reqNote, setReqNote] = useState('Need Telegram 1080p Dual / Hindi Dub link');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState('');
  const [submitLinkOpen, setSubmitLinkOpen] = useState(false);

  // Polls creator state
  const [pollQuestion, setPollQuestion] = useState('What should we watch together this weekend?');
  const [pollSearch, setPollSearch] = useState('');
  const [pollSearchResults, setPollSearchResults] = useState<AnimeMedia[]>([]);
  const [pollOptions, setPollOptions] = useState<WatchPollOption[]>([]);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollError, setPollError] = useState('');
  const pollSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Shared watchlists state
  const [sharedTitle, setSharedTitle] = useState('');
  const [sharedDesc, setSharedDesc] = useState('');
  const [creatingShared, setCreatingShared] = useState(false);
  const [activeSharedSearchId, setActiveSharedSearchId] = useState<string | null>(null);
  const [sharedItemQuery, setSharedItemQuery] = useState('');
  const [sharedItemMatches, setSharedItemMatches] = useState<AnimeMedia[]>([]);
  const sharedTitleInputRef = useRef<HTMLInputElement | null>(null);

  // Community chat state
  const [chatText, setChatText] = useState('');
  const [chatReplyTo, setChatReplyTo] = useState<CommunityMessage | null>(null);
  const [chatShowMediaPicker, setChatShowMediaPicker] = useState(false);
  const [chatMediaQuery, setChatMediaQuery] = useState('');
  const [chatMediaMatches, setChatMediaMatches] = useState<AnimeMedia[]>([]);
  const [chatAttachedMedia, setChatAttachedMedia] =
    useState<CommunityMessage['attachedMedia']>(undefined);
  const [sendingChat, setSendingChat] = useState(false);
  const [spoilerMode, setSpoilerMode] = useState(false);
  const [chatSendError, setChatSendError] = useState<string | null>(null);
  const [confirmRemoveFriendUid, setConfirmRemoveFriendUid] = useState<string | null>(null);
  const [confirmDeleteSharedId, setConfirmDeleteSharedId] = useState<string | null>(null);
  const [confirmDeletePollId, setConfirmDeletePollId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const reqSuccessTimerRef = useRef<number | null>(null);
  const copyCodeTimerRef = useRef<number | null>(null);
  const chatScrollTimerRef = useRef<number | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const [activeChatMsgId, setActiveChatMsgId] = useState<string | null>(null);
  const [chatReactions, setChatReactions] = useState<Record<string, Record<string, string[]>>>(() =>
    loadStoredChatReactions()
  );
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (reqSuccessTimerRef.current !== null) window.clearTimeout(reqSuccessTimerRef.current);
      if (copyCodeTimerRef.current !== null) window.clearTimeout(copyCodeTimerRef.current);
      if (chatScrollTimerRef.current !== null) window.clearTimeout(chatScrollTimerRef.current);
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const scheduleConfirmReset = (clearFn: () => void) => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      clearFn();
      confirmTimerRef.current = null;
    }, 3500);
  };

  const toggleChatReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (!user?.uid) return;
      setChatReactions((prev) => {
        const msgMap = {...(prev[messageId] || {})};
        const currentUsers = Array.isArray(msgMap[emoji]) ? [...msgMap[emoji]] : [];
        const hasReacted = currentUsers.includes(user.uid);
        if (hasReacted) {
          const filtered = currentUsers.filter((id) => id !== user.uid);
          if (filtered.length === 0) {
            delete msgMap[emoji];
          } else {
            msgMap[emoji] = filtered;
          }
        } else {
          msgMap[emoji] = [...currentUsers, user.uid];
        }
        const next = {...prev};
        if (Object.keys(msgMap).length === 0) {
          delete next[messageId];
        } else {
          next[messageId] = msgMap;
        }
        try {
          window.localStorage.setItem(CHAT_REACTIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [user?.uid]
  );

  const chatQuickPickMedia = useMemo(
    () =>
      [...watchlistArray]
        .sort(
          (a, b) =>
            (b.rating ?? 0) - (a.rating ?? 0) ||
            (b.episodesWatched ?? 0) - (a.episodesWatched ?? 0)
        )
        .slice(0, 6),
    [watchlistArray]
  );

  useEffect(() => {
    const q = reqSearch.trim();
    if (q.length < 2) {
      setReqMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setReqMatches(res);
        })
        .catch(() => {
          if (active) setReqMatches([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reqSearch]);

  useEffect(() => {
    const q = pollSearch.trim();
    if (q.length < 2) {
      setPollSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setPollSearchResults(res);
        })
        .catch(() => {
          if (active) setPollSearchResults([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pollSearch]);

  useEffect(() => {
    const q = sharedItemQuery.trim();
    if (!activeSharedSearchId || q.length < 2) {
      setSharedItemMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      Promise.all([
        searchAnime({search: q, perPage: 4, sort: 'POPULARITY_DESC'}),
        searchManga({search: q, perPage: 2, sort: 'POPULARITY_DESC'}),
      ])
        .then(([a, m]) => {
          if (active) setSharedItemMatches([...a, ...m].slice(0, 6));
        })
        .catch(() => {
          if (active) setSharedItemMatches([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sharedItemQuery, activeSharedSearchId]);

  useEffect(() => {
    const q = chatMediaQuery.trim();
    if (!chatShowMediaPicker || q.length < 2) {
      setChatMediaMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      Promise.all([
        searchAnime({search: q, perPage: 4, sort: 'POPULARITY_DESC'}),
        searchManga({search: q, perPage: 2, sort: 'POPULARITY_DESC'}),
      ])
        .then(([a, m]) => {
          if (active) setChatMediaMatches([...a, ...m].slice(0, 6));
        })
        .catch(() => {
          if (active) setChatMediaMatches([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [chatMediaQuery, chatShowMediaPicker]);

  const orderedChatMessages = useMemo(
    () => [...communityMessages],
    [communityMessages]
  );

  const chatGroupMeta = useMemo(
    () => groupConsecutiveChatMessages(orderedChatMessages),
    [orderedChatMessages]
  );

  const handleToggleChatToolbar = useCallback((msgId: string) => {
    setActiveChatMsgId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleReplyChatMsg = useCallback((msg: CommunityMessage) => {
    setChatReplyTo(msg);
    setActiveChatMsgId(null);
    chatInputRef.current?.focus();
  }, []);

  const handleDeleteChatMsg = useCallback(
    (msgId: string) => {
      setActiveChatMsgId(null);
      void deleteCommunityMessage(msgId);
    },
    [deleteCommunityMessage]
  );

  const handleAddAttachedFromChat = useCallback(
    (
      attached: NonNullable<CommunityMessage['attachedMedia']>,
      resolvedAttachedType: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK',
      resolvedAttachedFormat: string,
      resolvedAttachedScore: number | null
    ) => {
      const isManga = resolvedAttachedType === 'MANGA';
      const stubMedia: AnimeMedia = {
        id: attached.anilistId,
        idMal: null,
        title: {
          english: attached.title,
          romaji: attached.title,
          native: attached.title,
        },
        coverImage: {
          large: attached.coverImage || null,
          extraLarge: attached.coverImage || null,
          color: null,
        },
        bannerImage: null,
        description: null,
        genres: [],
        type: resolvedAttachedType,
        format: (resolvedAttachedFormat ||
          (isManga
            ? 'MANGA'
            : resolvedAttachedType === 'CINEMA'
              ? 'MOVIE'
              : resolvedAttachedType === 'BOOK'
                ? 'BOOK'
                : 'TV')) as MediaFormat,
        averageScore: resolvedAttachedScore ?? null,
        popularity: null,
        episodes: null,
        duration: null,
        status: null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
      };
      void upsertWatchlist(stubMedia, {status: 'watch_later'}, false);
    },
    [upsertWatchlist]
  );

  useEffect(() => {
    if (section !== 'chat') return;
    const raf = requestAnimationFrame(() => {
      chatBottomRef.current?.scrollIntoView({behavior: 'auto'});
    });
    return () => cancelAnimationFrame(raf);
  }, [section, orderedChatMessages.length]);

  const myWatchlistMap = useMemo(() => {
    const map = new Map<number, {rating?: number | null; status: string; genres?: string[]}>();
    for (const item of watchlistArray) {
      map.set(item.anilistId, {
        rating: item.rating,
        status: item.status,
        genres: item.genres,
      });
    }
    return map;
  }, [watchlistArray]);

  const friendGroupEntriesByUid = useMemo(() => {
    const map = new Map<string, GroupWatchlistEntry[]>();
    for (const item of groupWatchlist) {
      const list = map.get(item.uid) ?? [];
      list.push(item);
      map.set(item.uid, list);
    }
    return map;
  }, [groupWatchlist]);

  const friendMatchScores = useMemo(() => {
    const scores = new Map<string, number | null>();
    for (const fp of friendProfiles) {
      if (user && fp.uid === user.uid) {
        scores.set(fp.uid, 100);
      } else {
        const entries = friendGroupEntriesByUid.get(fp.uid) ?? [];
        scores.set(fp.uid, computeTasteMatch(myWatchlistMap, entries));
      }
    }
    return scores;
  }, [friendProfiles, friendGroupEntriesByUid, myWatchlistMap, user]);

  const selectedFriendInsights = useMemo(() => {
    if (!selectedFriend) return {bothLoved: [], recommendedNinePlus: []};
    const entries = friendGroupEntriesByUid.get(selectedFriend.uid) ?? [];

    const bothLoved: GroupWatchlistEntry[] = [];
    const recommendedNinePlus: GroupWatchlistEntry[] = [];

    for (const fe of entries) {
      const mine = watchlist[fe.anilistId];
      if (mine) {
        const myHigh = (mine.rating ?? 0) >= 8 || mine.mustWatch || mine.status === 'completed';
        const friendHigh = (fe.rating ?? 0) >= 8 || fe.mustWatch || fe.status === 'completed';
        if (myHigh && friendHigh) {
          bothLoved.push(fe);
        }
      } else if ((fe.rating ?? 0) >= 9) {
        recommendedNinePlus.push(fe);
      }
    }

    bothLoved.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    recommendedNinePlus.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

    return {
      bothLoved: bothLoved.slice(0, 6),
      recommendedNinePlus: recommendedNinePlus.slice(0, 6),
    };
  }, [selectedFriend, friendGroupEntriesByUid, watchlist]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnime) return;
    setSubmittingReq(true);
    setReqSuccess('');
    try {
      const ok = await submitAnimeRequest(selectedAnime, reqNote);
      if (ok) {
        setSelectedAnime(null);
        setReqSearch('');
        setReqMatches([]);
        setReqNote('Need Telegram 1080p Dual / Hindi Dub link');
        setReqSuccess('Request posted to your group queue.');
        if (reqSuccessTimerRef.current !== null) {
          window.clearTimeout(reqSuccessTimerRef.current);
        }
        reqSuccessTimerRef.current = window.setTimeout(() => {
          setReqSuccess('');
          reqSuccessTimerRef.current = null;
        }, 3000);
      }
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleAddPollOption = (anime: AnimeMedia) => {
    if (pollOptions.length >= 4) return;
    if (pollOptions.some((o) => o.anilistId === anime.id)) return;
    setPollOptions((prev) => [
      ...prev,
      {
        id: `opt_${anime.id}`,
        anilistId: anime.id,
        title: getPreferredTitle(anime.title),
        coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || undefined,
      },
    ]);
    setPollSearch('');
    setPollSearchResults([]);
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPollError('');
    if (pollOptions.length < 2) {
      setPollError('Add at least 2 anime options to start a group poll.');
      return;
    }
    setCreatingPoll(true);
    try {
      const ok = await createPoll(pollQuestion, pollOptions);
      if (ok) {
        setPollQuestion('What should we watch together this weekend?');
        setPollOptions([]);
      }
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Unable to create poll.');
    } finally {
      setCreatingPoll(false);
    }
  };

  const handleCreateSharedList = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sharedTitle.trim();
    if (!clean) return;
    setCreatingShared(true);
    try {
      await createSharedWatchlist({title: clean, description: sharedDesc.trim()});
      setSharedTitle('');
      setSharedDesc('');
    } finally {
      setCreatingShared(false);
    }
  };

  const handleInsertSpoiler = () => {
    const input = chatInputRef.current;
    if (input) {
      const start = input.selectionStart ?? chatText.length;
      const end = input.selectionEnd ?? chatText.length;
      const selected = chatText.slice(start, end);
      if (selected.length > 0) {
        const replacement =
          selected.startsWith('||') && selected.endsWith('||') && selected.length > 4
            ? selected.slice(2, -2)
            : `||${selected}||`;
        const nextText = `${chatText.slice(0, start)}${replacement}${chatText.slice(end)}`;
        setChatText(nextText);
        const caretPos = start + replacement.length;
        requestAnimationFrame(() => {
          chatInputRef.current?.focus();
          chatInputRef.current?.setSelectionRange(caretPos, caretPos);
        });
        return;
      }
    }
    setSpoilerMode((prev) => !prev);
    requestAnimationFrame(() => {
      chatInputRef.current?.focus();
    });
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTrimmed = chatText.trim();
    if (!rawTrimmed && !chatAttachedMedia) return;
    let payloadText = rawTrimmed || (chatAttachedMedia ? `Check out ${chatAttachedMedia.title}` : '');
    if (spoilerMode && rawTrimmed) {
      const alreadyWrapped =
        rawTrimmed.startsWith('||') &&
        rawTrimmed.endsWith('||') &&
        rawTrimmed.length > 4 &&
        !rawTrimmed.slice(2, -2).includes('||');
      if (!alreadyWrapped) {
        const sanitized = rawTrimmed.replace(/\|+/g, ' ').trim();
        payloadText = sanitized ? `||${sanitized}||` : rawTrimmed;
      }
    }
    setSendingChat(true);
    setChatSendError(null);
    try {
      const ok = await sendCommunityMessage({
        text: payloadText,
        replyTo: chatReplyTo,
        attachedMedia: chatAttachedMedia,
      });
      if (ok) {
        setChatText('');
        setChatReplyTo(null);
        setChatAttachedMedia(undefined);
        setChatShowMediaPicker(false);
        if (chatScrollTimerRef.current !== null) {
          window.clearTimeout(chatScrollTimerRef.current);
        }
        chatScrollTimerRef.current = window.setTimeout(() => {
          chatBottomRef.current?.scrollIntoView({behavior: 'smooth'});
          chatScrollTimerRef.current = null;
        }, 120);
      }
    } catch (err) {
      setChatSendError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to send message right now. Please try again.'
      );
    } finally {
      setSendingChat(false);
    }
  };

  const pendingReqCount = requests.filter((r) => r.status === 'Pending').length;

  const bannedUidSet = useMemo(
    () => new Set(staffSettings.bannedUids ?? []),
    [staffSettings.bannedUids]
  );

  const deletedUidSet = useMemo(() => new Set(deletedUids ?? []), [deletedUids]);

  const isActiveMemberProfile = (fp: FriendProfile): boolean => {
    if (!fp || !fp.uid) return false;
    if (bannedUidSet.has(fp.uid) || deletedUidSet.has(fp.uid)) return false;
    if (!fp.displayName || !fp.displayName.trim()) return false;
    if (fp.deleted === true || fp.isDeleted === true) return false;
    return true;
  };

  const withSafeAvatar = (fp: FriendProfile): FriendProfile => ({
    ...fp,
    photoURL:
      resolveSafeMemberAvatar(
        fp.uid,
        fp.avatar || fp.photoURL,
        user?.uid,
        activeAvatarUrl
      ) || undefined,
  });

  const activeIncomingRequests = useMemo(
    () =>
      incomingFriendRequests
        .filter((r) => !bannedUidSet.has(r.fromUid) && !deletedUidSet.has(r.fromUid))
        .map((r) => ({
          ...r,
          fromPhoto:
            resolveSafeMemberAvatar(r.fromUid, r.fromPhoto, user?.uid, activeAvatarUrl) ||
            undefined,
        })),
    [incomingFriendRequests, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl]
  );

  const activeOutgoingRequests = useMemo(
    () =>
      outgoingFriendRequests
        .filter((r) => !bannedUidSet.has(r.toUid) && !deletedUidSet.has(r.toUid))
        .map((r) => ({
          ...r,
          toPhoto:
            resolveSafeMemberAvatar(r.toUid, r.toPhoto, user?.uid, activeAvatarUrl) || undefined,
        })),
    [outgoingFriendRequests, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl]
  );

  const cachedFriendsByUidRef = useRef<Map<string, FriendProfile>>(new Map());

  useEffect(() => {
    cachedFriendsByUidRef.current.clear();
  }, [user?.uid]);

  const myFriendsList = useMemo(() => {
    const allowedUids = new Set(myFriendUids);
    for (const cachedUid of cachedFriendsByUidRef.current.keys()) {
      if (!allowedUids.has(cachedUid) || bannedUidSet.has(cachedUid) || deletedUidSet.has(cachedUid)) {
        cachedFriendsByUidRef.current.delete(cachedUid);
      }
    }
    const profileMap = new Map(
      friendProfiles.filter(isActiveMemberProfile).map((fp) => [fp.uid, withSafeAvatar(fp)])
    );
    const resolved: FriendProfile[] = [];
    for (const uid of myFriendUids) {
      if (bannedUidSet.has(uid) || deletedUidSet.has(uid)) {
        cachedFriendsByUidRef.current.delete(uid);
        continue;
      }
      const live = profileMap.get(uid);
      if (live) {
        cachedFriendsByUidRef.current.set(uid, live);
        resolved.push(live);
      } else {
        const cached = cachedFriendsByUidRef.current.get(uid);
        if (cached) {
          resolved.push(cached);
        }
      }
    }
    return resolved;
  }, [friendProfiles, myFriendUids, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl]);

  const friendSearchMatches = useMemo(() => {
    const q = friendSearch.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return [];
    return friendProfiles
      .filter((fp) => {
        if (!isActiveMemberProfile(fp)) return false;
        if (user && fp.uid === user.uid) return false;
        const code = (fp.friendCode || `RYX-${fp.uid.slice(0, 4).toUpperCase()}`).toLowerCase();
        const uname = (fp.username || '').toLowerCase();
        const dname = (fp.displayName || '').toLowerCase();
        return code.includes(q) || uname.includes(q) || dname.includes(q);
      })
      .map(withSafeAvatar)
      .slice(0, 12);
  }, [friendSearch, friendProfiles, user, bannedUidSet, deletedUidSet, activeAvatarUrl]);

  const leaderboardParticipants = useMemo<LeaderboardParticipantInput[]>(() => {
    const myArenaScores = user ? arenaScores.filter((s) => s.uid === user.uid) : [];
    const liveSelf = computeCategoryBreakdown(watchlistArray, myArenaScores, {
      seasonalXP: xpStats.seasonalXP,
    });
    const myCompletedCount = watchlistArray.filter((item) => item.status === 'completed').length;
    const selfEff = computeEffectiveXp({
      seasonalXP: xpStats.seasonalXP,
      lifetimeXP: xpStats.lifetimeXP,
      episodesCount: liveSelf.episodesCount,
      chaptersCount: liveSelf.chaptersCount,
      booksCount: liveSelf.booksCount,
      cinemaCount: liveSelf.cinemaCount,
      completedCount: myCompletedCount,
      animeXp: liveSelf.animeXp,
      mangaXp: liveSelf.mangaXp,
      booksXp: liveSelf.booksXp,
      cinemaXp: liveSelf.cinemaXp,
      arenaXp: liveSelf.arenaXp,
    });
    const selfSeasonal = computeEffectiveSeasonalRank({
      seasonalXP: selfEff.seasonalXp,
      lifetimeXP: selfEff.lifetimeXp,
    });
    const selfLevel = computeLifetimeLevel(selfEff.lifetimeXp).level;

    const mapped: LeaderboardParticipantInput[] = friendProfiles
      .filter(isActiveMemberProfile)
      .map((fp) => {
        if (user && fp.uid === user.uid) {
          return {
            ...fp,
            displayName: currentUserProfile.displayName || user.displayName || fp.displayName,
            username: currentUserProfile.username || fp.username,
            photoURL: activeAvatarUrl || undefined,
            role: getEffectiveUserRole(user.uid, userRole, {
              sentinelUids,
              staffSettings,
            }),
            seasonalXP: selfEff.seasonalXp,
            lifetimeXP: selfEff.lifetimeXp,
            dailyStreak: xpStats.dailyStreak,
            animeXp: liveSelf.animeXp,
            mangaXp: liveSelf.mangaXp,
            booksXp: liveSelf.booksXp,
            cinemaXp: liveSelf.cinemaXp,
            arenaXp: liveSelf.arenaXp,
            episodesCount: liveSelf.episodesCount,
            chaptersCount: liveSelf.chaptersCount,
            booksCount: liveSelf.booksCount,
            cinemaCount: liveSelf.cinemaCount,
            completedCount: myCompletedCount,
            arenaWins: liveSelf.arenaWins,
            episodesWatched: liveSelf.episodesCount,
            chaptersRead: liveSelf.chaptersCount,
            moviesWatched: liveSelf.cinemaCount,
            featuredTop5Categories: currentUserProfile.featuredTop5Categories,
            astralRank: selfSeasonal.rank,
            level: selfLevel,
          };
        }
        const safe = withSafeAvatar(fp);
        const fpRole = getEffectiveUserRole(fp.uid, fp.role, {
          sentinelUids,
          staffSettings,
        });
        const fpGroupItems = friendGroupEntriesByUid.get(fp.uid) ?? [];
        const fpGroupBreakdown =
          fpGroupItems.length > 0
            ? computeCategoryBreakdown(
                fpGroupItems.map((w) => ({
                  mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
                  format: (w.format as WatchlistEntry['format']) || 'TV',
                  status: (w.status as WatchlistEntry['status']) || 'watching',
                  episodesWatched: w.episodesWatched || 0,
                }))
              )
            : null;
        const fpGroupCompleted = fpGroupItems.filter((w) => w.status === 'completed').length;
        const mergedEpisodes = Math.max(fp.episodesWatched ?? 0, fpGroupBreakdown?.episodesCount ?? 0);
        const mergedChapters = Math.max(fp.chaptersRead ?? 0, fpGroupBreakdown?.chaptersCount ?? 0);
        const mergedMovies = Math.max(fp.moviesWatched ?? 0, fpGroupBreakdown?.cinemaCount ?? 0);
        const mergedCompleted = Math.max(fp.completedCount ?? 0, fpGroupCompleted);
        const mergedBooks = fpGroupBreakdown?.booksCount ?? 0;

        const fpEff = computeEffectiveXp({
          ...fp,
          episodesWatched: mergedEpisodes,
          chaptersRead: mergedChapters,
          moviesWatched: mergedMovies,
          booksCount: mergedBooks,
          completedCount: mergedCompleted,
          animeXp: fpGroupBreakdown?.animeXp,
          mangaXp: fpGroupBreakdown?.mangaXp,
          booksXp: fpGroupBreakdown?.booksXp,
          cinemaXp: fpGroupBreakdown?.cinemaXp,
        });
        const fpRank = computeEffectiveSeasonalRank({
          ...fp,
          seasonalXP: fpEff.seasonalXp,
          lifetimeXP: fpEff.lifetimeXp,
        });
        return {
          ...safe,
          role: fpRole,
          seasonalXP: fpEff.seasonalXp,
          lifetimeXP: fpEff.lifetimeXp,
          episodesCount: mergedEpisodes,
          chaptersCount: mergedChapters,
          cinemaCount: mergedMovies,
          booksCount: mergedBooks,
          completedCount: mergedCompleted,
          episodesWatched: mergedEpisodes,
          chaptersRead: mergedChapters,
          moviesWatched: mergedMovies,
          animeXp: fpGroupBreakdown?.animeXp,
          mangaXp: fpGroupBreakdown?.mangaXp,
          booksXp: fpGroupBreakdown?.booksXp,
          cinemaXp: fpGroupBreakdown?.cinemaXp,
          watchlistItems: fpGroupItems,
          astralRank: fpRank.rank,
          level: computeLifetimeLevel(fpEff.lifetimeXp).level,
        };
      });

    if (
      user &&
      !bannedUidSet.has(user.uid) &&
      !deletedUidSet.has(user.uid) &&
      !mapped.some((p) => p.uid === user.uid)
    ) {
      mapped.push({
        uid: user.uid,
        displayName: currentUserProfile.displayName || user.displayName || 'Ryuxy Member',
        username: currentUserProfile.username || undefined,
        photoURL: activeAvatarUrl || undefined,
        role: getEffectiveUserRole(user.uid, userRole, {
          sentinelUids,
          staffSettings,
        }),
        seasonalXP: selfEff.seasonalXp,
        lifetimeXP: selfEff.lifetimeXp,
        dailyStreak: xpStats.dailyStreak,
        animeXp: liveSelf.animeXp,
        mangaXp: liveSelf.mangaXp,
        booksXp: liveSelf.booksXp,
        cinemaXp: liveSelf.cinemaXp,
        arenaXp: liveSelf.arenaXp,
        episodesCount: liveSelf.episodesCount,
        chaptersCount: liveSelf.chaptersCount,
        booksCount: liveSelf.booksCount,
        cinemaCount: liveSelf.cinemaCount,
        completedCount: myCompletedCount,
        arenaWins: liveSelf.arenaWins,
        episodesWatched: liveSelf.episodesCount,
        chaptersRead: liveSelf.chaptersCount,
        moviesWatched: liveSelf.cinemaCount,
        astralRank: selfSeasonal.rank,
        level: selfLevel,
      });
    }

    return mapped;
  }, [
    friendProfiles,
    friendGroupEntriesByUid,
    user,
    userRole,
    sentinelUids,
    staffSettings,
    arenaScores,
    watchlistArray,
    bannedUidSet,
    deletedUidSet,
    currentUserProfile.displayName,
    currentUserProfile.username,
    currentUserProfile.featuredTop5Categories,
    activeAvatarUrl,
    xpStats.seasonalXP,
    xpStats.lifetimeXP,
    xpStats.dailyStreak,
  ]);

  const liveMemberByUid = useMemo(() => {
    const map = new Map<
      string,
      {
        role?: StaffRole;
        seasonalRank: SeasonalRankName;
        level: number;
        displayName: string;
        photoURL?: string;
      }
    >();
    for (const p of leaderboardParticipants) {
      const eff = computeEffectiveXp(p);
      const seasonal = computeEffectiveSeasonalRank({
        ...p,
        seasonalXP: eff.seasonalXp,
        lifetimeXP: eff.lifetimeXp,
      });
      const lvl = computeLifetimeLevel(eff.lifetimeXp).level;
      map.set(p.uid, {
        role: getEffectiveUserRole(p.uid, p.role, {
          sentinelUids,
          staffSettings,
        }),
        seasonalRank: seasonal.rank,
        level: lvl,
        displayName: p.displayName,
        photoURL: p.photoURL || p.avatar,
      });
    }
    return map;
  }, [leaderboardParticipants, sentinelUids, staffSettings]);

  const loungeOnlineMembers = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const active: Array<{uid: string; displayName: string; photoURL?: string}> = [];
    for (const fp of friendProfiles) {
      if (!isActiveMemberProfile(fp)) continue;
      const isSelf = Boolean(user && fp.uid === user.uid);
      const updatedTs = fp.updatedAt;
      const updatedMs =
        typeof updatedTs === 'object' && updatedTs !== null && 'seconds' in updatedTs
          ? Number((updatedTs as {seconds: number}).seconds) * 1000
          : typeof updatedTs === 'number'
            ? updatedTs
            : 0;
      const isRecent =
        isSelf ||
        fp.lastActiveDate === todayKey ||
        (updatedMs > 0 && Date.now() - updatedMs < 24 * 60 * 60 * 1000);
      if (!isRecent) continue;
      const live = liveMemberByUid.get(fp.uid);
      active.push({
        uid: fp.uid,
        displayName:
          (isSelf
            ? currentUserProfile.displayName || user?.displayName
            : undefined) ||
          live?.displayName ||
          fp.displayName,
        photoURL:
          live?.photoURL ||
          resolveSafeMemberAvatar(fp.uid, fp.avatar || fp.photoURL, user?.uid, activeAvatarUrl) ||
          undefined,
      });
      if (active.length >= 6) break;
    }
    if (user && !active.some((m) => m.uid === user.uid)) {
      active.unshift({
        uid: user.uid,
        displayName: currentUserProfile.displayName || user.displayName || 'You',
        photoURL: activeAvatarUrl || undefined,
      });
    }
    return active.slice(0, 6);
  }, [
    friendProfiles,
    liveMemberByUid,
    user,
    currentUserProfile.displayName,
    activeAvatarUrl,
    bannedUidSet,
    deletedUidSet,
  ]);

  const rankedLeaderboard = useMemo(
    () =>
      sortAndRankLeaderboard(leaderboardParticipants, {
        scope: lbScope,
        myFriendUids,
        currentUid: user?.uid ?? '',
        timeframe: lbTimeframe,
        category: lbCategory,
        limit: lbScope === 'global' ? 50 : 100,
        sentinelUids,
        staffSettings,
      }),
    [
      leaderboardParticipants,
      lbScope,
      myFriendUids,
      user?.uid,
      lbTimeframe,
      lbCategory,
      sentinelUids,
      staffSettings,
    ]
  );

  const globalTop5ByUid = useMemo(() => {
    const map = new Map<string, GlobalPrestigeBadge[]>();
    const participantMap = new Map(leaderboardParticipants.map((p) => [p.uid, p]));
    for (const entry of rankedLeaderboard.topList.slice(0, 25)) {
      const earned = computeGlobalTop5Badges(leaderboardParticipants, entry.uid);
      const preferred = participantMap.get(entry.uid)?.featuredTop5Categories;
      map.set(entry.uid, resolveDisplayedTop5Badges(earned, preferred, 2));
    }
    if (rankedLeaderboard.currentUserEntry && !map.has(rankedLeaderboard.currentUserEntry.uid)) {
      const selfUid = rankedLeaderboard.currentUserEntry.uid;
      const earned = computeGlobalTop5Badges(leaderboardParticipants, selfUid);
      const preferred = participantMap.get(selfUid)?.featuredTop5Categories;
      map.set(selfUid, resolveDisplayedTop5Badges(earned, preferred, 2));
    }
    return map;
  }, [leaderboardParticipants, rankedLeaderboard]);

  const formatEntryMetric = (entry: RankedLeaderboardEntry) => {
    if (lbCategory === 'anime') return `${entry.episodesCount.toLocaleString()} eps`;
    if (lbCategory === 'manga') return `${entry.chaptersCount.toLocaleString()} ch`;
    if (lbCategory === 'books') return `${entry.booksCount.toLocaleString()} books`;
    if (lbCategory === 'cinema') return `${entry.cinemaCount.toLocaleString()} watched`;
    if (lbCategory === 'arena') return `${entry.arenaWins.toLocaleString()} wins`;
    return `${entry.episodesCount + entry.chaptersCount} eps/ch`;
  };

  if (!user) {
    if (!authReady) {
      return (
        <div className="rx-glass-card rounded-3xl p-8 sm:p-10 text-center max-w-xl mx-auto space-y-3 my-6">
          <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto animate-pulse">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">Restoring your session...</h2>
        </div>
      );
    }
    return (
      <div className="rx-glass-card rounded-3xl p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4 my-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
          <Users className="w-7 h-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">Join the Ryuxy Community</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Sign in to react to friend updates, compare Taste Match %, collaborate on Shared Watchlists, vote on Polls, and chat in real time.
        </p>
        <button
          onClick={() =>
            requestSignIn('Sign in to access the Community Hub, shared lists, polls, and live chat.')
          }
          className="rx-pill-cta min-h-[48px] px-6 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center transition-colors"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleCopyFriendCode = async () => {
    const code = friendCode || (user ? `RYX-${user.uid.slice(0, 4).toUpperCase()}` : '');
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedFriendCode(true);
      if (copyCodeTimerRef.current !== null) {
        window.clearTimeout(copyCodeTimerRef.current);
      }
      copyCodeTimerRef.current = window.setTimeout(() => {
        setCopiedFriendCode(false);
        copyCodeTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleShareFriendCode = async () => {
    const code = friendCode || (user ? `RYX-${user.uid.slice(0, 4).toUpperCase()}` : '');
    if (!code) return;
    const text = `Add me on Ryuxy! Friend ID: ${code}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({title: 'Add me on Ryuxy', text, url: window.location.origin});
      } else {
        await navigator.clipboard.writeText(text);
        setCopiedFriendCode(true);
        if (copyCodeTimerRef.current !== null) {
          window.clearTimeout(copyCodeTimerRef.current);
        }
        copyCodeTimerRef.current = window.setTimeout(() => {
          setCopiedFriendCode(false);
          copyCodeTimerRef.current = null;
        }, 1800);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const handleShareReferralInvite = async () => {
    const code = friendCode || (user ? `RYX-${user.uid.slice(0, 4).toUpperCase()}` : '');
    if (!code) return;
    const shareUrl = 'https://github.com/strawhats197-pixel/Ryuxy-Releases/releases/latest';
    const shareText = `Join me on Ryuxy to track anime, manga & movies! Use my referral code ${code} to claim +100 XP welcome bonus: ${shareUrl}`;
    try {
      const inviteBlob = preloadedVipInviteBlob ?? (await getOrPreloadVipInviteBlob());
      if (inviteBlob) {
        const {shareOrDownloadCardBlob} = await import('../services/shareCard');
        const outcome = await shareOrDownloadCardBlob({
          blob: inviteBlob,
          fileName: `ryuxy-vip-invite-${code.toLowerCase()}.png`,
          title: 'Join me on Ryuxy (+100 XP Bonus)',
          text: shareText,
          url: shareUrl,
        });
        if (outcome === 'shared') return;
        await navigator.clipboard.writeText(shareText).catch(() => undefined);
        setReferralMsg({
          ok: true,
          text: 'VIP Invite card saved & referral message copied!',
        });
        return;
      }
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: 'Join me on Ryuxy (+100 XP Bonus)',
          text: shareText,
          url: shareUrl,
          dialogTitle: 'Invite a Friend to Ryuxy',
        });
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Join me on Ryuxy (+100 XP Bonus)',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // fall through to clipboard copy if share canceled or unsupported
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setReferralMsg({ok: true, text: 'Invite message & code copied to clipboard!'});
    } catch {
      setReferralMsg({ok: false, text: 'Copy failed — share your Friend ID manually above.'});
    }
  };

  const handleRedeemReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = referralCodeDraft.trim().toUpperCase();
    if (!clean) return;
    setApplyingReferral(true);
    setReferralMsg(null);
    try {
      const res = await redeemReferralCode(clean);
      setReferralCodeDraft('');
      setReferralMsg({
        ok: true,
        text: `Applied! +100 XP welcome bonus unlocked (${res.referrerName} earned +200 XP).`,
      });
    } catch (err) {
      setReferralMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to apply referral code.',
      });
    } finally {
      setApplyingReferral(false);
    }
  };

  const handleRecommendFriend = (fp: FriendProfile) => {
    const handle = fp.username ? `@${fp.username}` : fp.displayName;
    setChatText(`Hey ${handle}, check out this pick: `);
    setChatShowMediaPicker(true);
    setSection('chat');
  };

  const myFriendCode = friendCode || `RYX-${user.uid.slice(0, 4).toUpperCase()}`;

  return (
    <div
      className={
        section === 'chat'
          ? 'w-full max-w-full min-w-0 box-border space-y-1.5 pb-0 -mb-24 lg:mb-0'
          : 'w-full max-w-full min-w-0 box-border space-y-6 pb-28 lg:pb-8'
      }
    >
      {/* Sub-navigation tabs (tap-only) */}
      <div className="w-full max-w-full min-w-0 box-border flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setSection('friends')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'friends'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>My Friends</span>
          {incomingFriendRequests.length > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[var(--rx-secondary)] text-white text-[10px] font-bold tabular-nums">
              {incomingFriendRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection('chat')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'chat'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Community</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('arena')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'arena'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Swords className="w-3.5 h-3.5 shrink-0" />
          <span>Arena</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('leaderboard')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'leaderboard'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          <span>Leaderboard</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('shared')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'shared'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <ListPlus className="w-3.5 h-3.5 shrink-0" />
          <span>Shared Lists ({sharedWatchlists.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('polls')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'polls'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Vote className="w-3.5 h-3.5 shrink-0" />
          <span>Polls ({polls.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('requests')}
          className={`min-h-[34px] h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'requests'
              ? 'bg-[var(--rx-secondary)] text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
          <span>Requests ({pendingReqCount})</span>
        </button>
      </div>

      {/* My Friends Tab: Friend ID, Search, Requests & Friends List */}
      {section === 'friends' && (
        <div className="space-y-5 w-full max-w-full min-w-0 overflow-x-hidden">
          {/* My Friend ID & Search */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full max-w-full min-w-0">
            <div className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3 w-full max-w-full min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Your Friend ID
                  </div>
                  <div className="font-mono text-xl font-bold text-white tracking-wider mt-0.5 truncate">
                    {myFriendCode}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyFriendCode()}
                    className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    {copiedFriendCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedFriendCode ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareFriendCode()}
                    aria-label="Share Friend ID"
                    className="rx-pill-cta min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed break-words">
                Share your <span className="font-mono text-slate-200">{myFriendCode}</span> ID with friends so they can add you, compare Taste Match %, and browse your lists.
              </p>
            </div>

            <div className="lg:col-span-7 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3 w-full max-w-full min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                  Find Friends
                </h2>
                <span className="text-[11px] text-slate-400 min-w-0">
                  Search by RYX-XXXX, @username, or name
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Enter RYX-XXXX, @handle, or display name..."
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
              </div>

              {friendMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    friendMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-0 break-words">{friendMsg.text}</span>
                </p>
              )}

              {friendSearch.trim().length > 0 && (
                <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 divide-y divide-white/8 max-h-60 overflow-y-auto w-full max-w-full min-w-0">
                  {friendSearchMatches.length === 0 ? (
                    <div className="p-3.5 text-xs text-slate-400 text-center">
                      No matching Ryuxy members found for &ldquo;{friendSearch.trim()}&rdquo;.
                    </div>
                  ) : (
                    friendSearchMatches.map((fp) => {
                      const isFriend = myFriendUids.includes(fp.uid);
                      const incoming = incomingFriendRequests.find((r) => r.fromUid === fp.uid);
                      const outgoing = outgoingFriendRequests.find((r) => r.toUid === fp.uid);
                      const matchPct = friendMatchScores.get(fp.uid) ?? null;
                      const busy = friendBusyUid === fp.uid;
                      const matchSeasonal = computeEffectiveSeasonalRank(fp);
                      const resolvedFpRole = getEffectiveUserRole(fp.uid, fp.role, {
                        sentinelUids,
                        staffSettings,
                      });
                      return (
                        <div
                          key={fp.uid}
                          className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 w-full max-w-full min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => openPublicProfile(fp.uid)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                          >
                            <AvatarEnergyWaveFrame
                              coatKey={resolveUserWaveCoatKey({
                                rank: matchSeasonal.rank,
                                role: resolvedFpRole,
                                sentinelUids,
                                staffSettings,
                              })}
                              enabled={preferences?.navCoatEnabled !== false}
                              size="sm"
                              className="shrink-0"
                            >
                              {fp.photoURL ? (
                                <img
                                  src={fp.photoURL}
                                  alt={fp.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center">
                                  {getSafeDisplayInitial(fp.displayName)}
                                </div>
                              )}
                            </AvatarEnergyWaveFrame>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {fp.displayName}
                                </span>
                                <RoleBadge role={resolvedFpRole} />
                                {fp.username && (
                                  <span className="text-[11px] font-mono text-slate-400 truncate">
                                    @{fp.username}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                                <span className="font-mono">
                                  {fp.friendCode || `RYX-${fp.uid.slice(0, 4).toUpperCase()}`}
                                </span>
                                {matchPct !== null && (
                                  <span className="text-[var(--rx-accent-text)] font-semibold">
                                    · {matchPct}% Match
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {isFriend ? (
                            <span className="min-h-[34px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Friends</span>
                            </span>
                          ) : incoming ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setFriendBusyUid(fp.uid);
                                try {
                                  await acceptFriendRequest(incoming);
                                  setFriendMsg({ok: true, text: `Accepted ${fp.displayName}!`});
                                } catch (err) {
                                  setFriendMsg({
                                    ok: false,
                                    text: err instanceof Error ? err.message : 'Unable to accept request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept</span>
                            </button>
                          ) : outgoing ? (
                            <span className="min-h-[34px] px-3 rounded-xl bg-white/8 border border-white/10 text-xs font-semibold text-slate-300 inline-flex items-center gap-1 shrink-0">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Requested</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setFriendBusyUid(fp.uid);
                                try {
                                  await sendFriendRequest(fp);
                                  setFriendMsg({
                                    ok: true,
                                    text: `Friend request sent to ${fp.displayName}.`,
                                  });
                                } catch (err) {
                                  setFriendMsg({
                                    ok: false,
                                    text: err instanceof Error ? err.message : 'Unable to send request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Add Friend</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Incoming & Outgoing Friend Requests */}
          {(activeIncomingRequests.length > 0 || activeOutgoingRequests.length > 0) && (
            <div className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3 w-full max-w-full min-w-0 overflow-hidden">
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                Friend Requests ({activeIncomingRequests.length} incoming
                {activeOutgoingRequests.length > 0
                  ? ` · ${activeOutgoingRequests.length} sent`
                  : ''}
                )
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 w-full max-w-full min-w-0">
                {activeIncomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-[var(--rx-bg)]/80 border border-[var(--rx-accent)]/35 p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 w-full max-w-full min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => openPublicProfile(req.fromUid)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {req.fromPhoto ? (
                        <img
                          src={req.fromPhoto}
                          alt={req.fromName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                          {getSafeDisplayInitial(req.fromName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                          {req.fromName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {req.fromUsername ? `@${req.fromUsername} · ` : ''}Wants to connect
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={friendBusyUid === req.id}
                        onClick={async () => {
                          setFriendBusyUid(req.id);
                          setFriendMsg(null);
                          try {
                            await acceptFriendRequest(req);
                            setFriendMsg({ok: true, text: `Connected with ${req.fromName}!`});
                          } catch (err) {
                            setFriendMsg({
                              ok: false,
                              text: err instanceof Error ? err.message : 'Unable to accept request.',
                            });
                          } finally {
                            setFriendBusyUid(null);
                          }
                        }}
                        className="rx-pill-cta min-h-[34px] px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={friendBusyUid === req.id}
                        onClick={async () => {
                          setFriendBusyUid(req.id);
                          setFriendMsg(null);
                          try {
                            await declineFriendRequest(req.id);
                          } catch (err) {
                            setFriendMsg({
                              ok: false,
                              text: err instanceof Error ? err.message : 'Unable to decline request.',
                            });
                          } finally {
                            setFriendBusyUid(null);
                          }
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-white/8 hover:bg-rose-500/20 text-xs font-semibold text-slate-300 hover:text-rose-200 disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}

                {activeOutgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/10 p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 w-full max-w-full min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => openPublicProfile(req.toUid)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {req.toPhoto ? (
                        <img
                          src={req.toPhoto}
                          alt={req.toName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white/10 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {getSafeDisplayInitial(req.toName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {req.toName}
                        </div>
                        <div className="text-[11px] text-slate-400">Request pending</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={friendBusyUid === req.id}
                      onClick={async () => {
                        setFriendBusyUid(req.id);
                        setFriendMsg(null);
                        try {
                          await cancelFriendRequest(req.id);
                          setFriendMsg({ok: true, text: 'Friend request canceled.'});
                        } catch (err) {
                          setFriendMsg({
                            ok: false,
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Could not cancel friend request right now.',
                          });
                        } finally {
                          setFriendBusyUid(null);
                        }
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white/6 hover:bg-rose-500/20 text-[11px] font-medium text-slate-300 hover:text-rose-200 shrink-0 disabled:opacity-50"
                    >
                      {friendBusyUid === req.id ? 'Canceling...' : 'Cancel'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Friends List */}
          <div className="rx-glass-card rounded-2xl overflow-hidden w-full max-w-full min-w-0">
            <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-white">
                  Connected Friends ({myFriendsList.length})
                </h2>
                <p className="text-xs text-slate-400 break-words">
                  Tap any friend to open their Public Profile, Taste Match %, and tracked lists
                </p>
              </div>
              <Users className="w-5 h-5 text-[var(--rx-accent-bright)] shrink-0" />
            </div>

            {myFriendsList.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs sm:text-sm text-slate-300 font-medium">
                  No friends connected yet
                </p>
                <p className="text-xs text-slate-400">
                  Search above using a friend&apos;s <span className="font-mono">RYX-XXXX</span> code or @username to send an invite.
                </p>
              </div>
            ) : (
              <div className="p-3 sm:p-4 space-y-2.5 w-full max-w-full min-w-0">
                {myFriendsList.map((fp) => {
                  const matchPct = friendMatchScores.get(fp.uid) ?? null;
                  const fpEff = computeEffectiveXp(fp);
                  const seasonal = computeEffectiveSeasonalRank({
                    ...fp,
                    seasonalXP: fpEff.seasonalXp,
                    lifetimeXP: fpEff.lifetimeXp,
                  });
                  const {level} = computeLifetimeLevel(fpEff.lifetimeXp);
                  const resolvedFpRole = getEffectiveUserRole(fp.uid, fp.role, {
                    sentinelUids,
                    staffSettings,
                  });
                  const frameKey = getLuxuryFrameKey(seasonal.rank, resolvedFpRole);
                  const auraHex =
                    frameKey === 'monarch'
                      ? '#FACC15'
                      : frameKey === 'sentinel'
                      ? '#22D3EE'
                      : seasonal.color;
                  return (
                    <div
                      key={fp.uid}
                      className={`rx-friend-card rx-friend-${frameKey} w-full max-w-full min-w-0 overflow-hidden p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background: `radial-gradient(circle at 96% 12%, ${auraHex}20 0%, transparent 56%)`,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => openPublicProfile(fp.uid)}
                        className="relative z-10 flex items-center gap-3 w-full sm:w-auto min-w-0 flex-1 text-left"
                      >
                        <AvatarEnergyWaveFrame
                          coatKey={resolveUserWaveCoatKey({
                            rank: seasonal.rank,
                            role: resolvedFpRole,
                            sentinelUids,
                            staffSettings,
                          })}
                          enabled={preferences?.navCoatEnabled !== false}
                          size="lg"
                          className="shrink-0"
                        >
                          {fp.photoURL ? (
                            <img
                              src={fp.photoURL}
                              alt={fp.displayName}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-sm font-bold flex items-center justify-center">
                              {getSafeDisplayInitial(fp.displayName)}
                            </div>
                          )}
                        </AvatarEnergyWaveFrame>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-sm font-semibold text-white truncate max-w-full hover:text-[var(--rx-accent-text)]">
                              {fp.displayName}
                            </span>
                            {fp.username && (
                              <span className="text-[11px] font-mono text-slate-400 truncate max-w-full">
                                @{fp.username}
                              </span>
                            )}
                            <RoleBadge role={resolvedFpRole} />
                            <AstralRankPill
                              rank={seasonal.rank}
                              color={seasonal.color}
                              suffix={`Lv.${level}`}
                              size="xs"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums min-w-0">
                            {matchPct !== null && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-mono text-[11px] font-semibold">
                                <HeartHandshake className="w-3 h-3 shrink-0" />
                                Taste Match: {matchPct}%
                              </span>
                            )}
                            <span>{fp.completedCount} completed</span>
                            <span>· {fp.episodesWatched} Eps/Ch</span>
                          </div>
                        </div>
                      </button>

                      <div className="relative z-10 flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto max-w-full min-w-0 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPublicProfile(fp.uid)}
                          className="min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                          <span>View Lists</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRecommendFriend(fp)}
                          className="min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/35 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5 shrink-0" />
                          <span>Recommend</span>
                        </button>
                        <button
                          type="button"
                          disabled={friendBusyUid === fp.uid}
                          onClick={async () => {
                            if (confirmRemoveFriendUid !== fp.uid) {
                              setConfirmRemoveFriendUid(fp.uid);
                              scheduleConfirmReset(() =>
                                setConfirmRemoveFriendUid((curr) => (curr === fp.uid ? null : curr))
                              );
                              return;
                            }
                            setConfirmRemoveFriendUid(null);
                            setFriendBusyUid(fp.uid);
                            setFriendMsg(null);
                            try {
                              await removeFriend(fp.uid);
                              setFriendMsg({ok: true, text: `Removed ${fp.displayName} from friends.`});
                            } catch (err) {
                              setFriendMsg({
                                ok: false,
                                text: err instanceof Error ? err.message : 'Unable to remove friend.',
                              });
                            } finally {
                              setFriendBusyUid(null);
                            }
                          }}
                          aria-label={
                            confirmRemoveFriendUid === fp.uid
                              ? `Confirm removing ${fp.displayName}`
                              : `Remove ${fp.displayName} from friends`
                          }
                          title={
                            confirmRemoveFriendUid === fp.uid
                              ? 'Tap again to confirm removal'
                              : 'Remove friend'
                          }
                          className={`min-h-[34px] px-2 rounded-xl flex items-center justify-center shrink-0 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            confirmRemoveFriendUid === fp.uid
                              ? 'bg-rose-600 text-white'
                              : 'min-w-[34px] bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300'
                          }`}
                        >
                          {confirmRemoveFriendUid === fp.uid ? (
                            <span>Remove?</span>
                          ) : (
                            <UserMinus className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Referral Hub: Invite Friends & Earn +200 XP */}
          <section className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                </div>
                <div>
                  <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                    Invite Friends &amp; Earn +200 XP
                  </h2>
                  <p className="text-xs text-slate-400">
                    Friends claim +100 XP when joining with your code, and you receive +200 XP per invite.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
                +200 XP / Friend
              </span>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5">
                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                    Your Unique Referral Code
                  </div>
                  <div className="font-mono text-base sm:text-lg font-bold tracking-wider text-white">
                    {myFriendCode}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyFriendCode()}
                    className="min-h-[42px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    {copiedFriendCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedFriendCode ? 'Copied' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareReferralInvite()}
                    className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Invite</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[var(--rx-bg)]/65 border border-white/8 p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                    <span>Friends Invited</span>
                  </div>
                  <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                    {referralCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--rx-bg)]/65 border border-white/8 p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Referral XP Earned</span>
                  </div>
                  <div className="font-mono text-xl font-bold text-emerald-300 tabular-nums mt-1">
                    +{referralXpEarned.toLocaleString()} XP
                  </div>
                </div>
              </div>

              {referrals.length > 0 && (
                <div className="rounded-xl bg-[var(--rx-bg)]/55 border border-white/8 p-3 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent Invited Friends
                  </div>
                  <div className="space-y-1.5">
                    {referrals.slice(0, 3).map((rec) => (
                      <div
                        key={rec.inviteeUid}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-200 font-medium truncate">
                          {rec.inviteeName || 'Ryuxy Member'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-500">
                            {formatShortReferralTime(rec.createdAt)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 font-mono text-[11px] font-bold text-emerald-300">
                            +{rec.referrerBonusXp || 200} XP
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {redeemedReferralCode ? (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Referral code <strong className="font-mono">{redeemedReferralCode}</strong>{' '}
                    applied (+100 XP welcome bonus unlocked).
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleRedeemReferral(e)}
                  className="rounded-xl bg-[var(--rx-bg)]/65 border border-white/10 p-3 space-y-2"
                >
                  <label
                    htmlFor="friends-referral-code-input"
                    className="text-xs font-semibold text-white block"
                  >
                    Have a Referral Code?
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="friends-referral-code-input"
                      type="text"
                      value={referralCodeDraft}
                      onChange={(e) => setReferralCodeDraft(e.target.value.toUpperCase())}
                      placeholder="Enter friend code (e.g., RYX-4A92)"
                      maxLength={16}
                      className="flex-1 min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white uppercase tracking-wider focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                    <button
                      type="submit"
                      disabled={applyingReferral || !referralCodeDraft.trim()}
                      className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
                    >
                      {applyingReferral ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Gift className="w-3.5 h-3.5" />
                      )}
                      <span>{applyingReferral ? 'Applying...' : 'Claim +100 XP'}</span>
                    </button>
                  </div>
                </form>
              )}

              {referralMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    referralMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                  }`}
                >
                  {referralMsg.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{referralMsg.text}</span>
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Daily Trivia Arena */}
      {section === 'arena' && (
        <Suspense fallback={null}>
          <TriviaArenaPanel />
        </Suspense>
      )}

      {/* Multi-Scope Squad & Global Vault Leaderboard */}
      {section === 'leaderboard' && (
        <div className="rx-glass-card rounded-2xl overflow-hidden w-full max-w-full min-w-0">
          <div className="p-4 sm:p-5 border-b border-white/8 space-y-3">
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  {lbScope === 'global' ? (
                    <Globe className="w-4 h-4 text-sky-300 shrink-0" />
                  ) : (
                    <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {lbScope === 'global'
                      ? 'Global Vault Leaderboard (Top 50)'
                      : 'Squad Leaderboard & Taste Match'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  Tap any member to inspect their Astral Rank, Global badge &amp; favorites
                </p>
              </div>

              {/* Sleek Compact 2-Row Segmented Glass Bar (Scope + Timeframe) */}
              <div className="rounded-2xl bg-[#070a13]/85 backdrop-blur-md border border-white/[0.09] p-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div className="grid grid-cols-2 items-center justify-between p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.06] gap-1 flex-1">
                  <button
                    type="button"
                    onClick={() => setLbScope('friends')}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                      lbScope === 'friends'
                        ? 'rx-pill-cta text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Friends Squad
                  </button>
                  <button
                    type="button"
                    onClick={() => setLbScope('global')}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                      lbScope === 'global'
                        ? 'rx-pill-cta text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Global Vault
                  </button>
                </div>

                <div className="grid grid-cols-2 items-center justify-between p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.06] gap-1 sm:w-[210px] shrink-0">
                  <button
                    type="button"
                    onClick={() => setLbTimeframe('seasonal')}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                      lbTimeframe === 'seasonal'
                        ? 'bg-white/[0.14] text-white border border-white/15 shadow-sm'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Seasonal
                  </button>
                  <button
                    type="button"
                    onClick={() => setLbTimeframe('alltime')}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                      lbTimeframe === 'alltime'
                        ? 'bg-white/[0.14] text-white border border-white/15 shadow-sm'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    All-Time
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Pills (Horizontally scrollable with right-edge clearance) */}
            <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-5">
              {(
                [
                  {key: 'all', label: 'All'},
                  {key: 'anime', label: 'Anime'},
                  {key: 'manga', label: 'Manga'},
                  {key: 'books', label: 'Books'},
                  {key: 'cinema', label: 'Cinema'},
                  {key: 'arena', label: 'Arena'},
                ] as {key: LeaderboardCategory; label: string}[]
              ).map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setLbCategory(cat.key)}
                  className={`min-h-[30px] px-3 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    lbCategory === cat.key
                      ? 'rx-pill-cta border-transparent text-white shadow-sm'
                      : 'bg-[#090d17] border-white/10 text-slate-300 hover:text-white hover:border-white/20'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {rankedLeaderboard.topList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Watch episodes, read chapters, or play Daily Trivia Arena to rank here.
            </div>
          ) : (
            <div className="p-3 sm:p-4 space-y-3.5">
              {/* Elevated Top-3 Olympic Podium Stage (#2 Left, #1 Elevated Center, #3 Right) */}
              {(() => {
                const podiumTop3 = rankedLeaderboard.topList.slice(0, 3);
                const first = podiumTop3[0];
                const second = podiumTop3[1];
                const third = podiumTop3[2];
                const podiumOrdered: {entry: RankedLeaderboardEntry; spot: 1 | 2 | 3}[] = [];
                if (second) podiumOrdered.push({entry: second, spot: 2});
                if (first) podiumOrdered.push({entry: first, spot: 1});
                if (third) podiumOrdered.push({entry: third, spot: 3});

                const gridColsClass =
                  podiumTop3.length >= 3
                    ? 'grid-cols-3 gap-2 sm:gap-3 items-end'
                    : podiumTop3.length === 2
                    ? 'grid-cols-2 gap-2.5 max-w-md mx-auto items-end'
                    : 'grid-cols-1 max-w-[240px] mx-auto items-end';

                return (
                  <div className={`grid ${gridColsClass} pt-2`}>
                    {podiumOrdered.map(({entry, spot}) => {
                      const seasonal = computeEffectiveSeasonalRank(entry);
                      const resolvedRole = getEffectiveUserRole(entry.uid, entry.role, {
                        sentinelUids,
                        staffSettings,
                      });
                      const isMonarch = resolvedRole === 'monarch';
                      const isSentinel = resolvedRole === 'sentinel';
                      const primaryCrestKey = isMonarch
                        ? 'monarch'
                        : isSentinel
                        ? 'sentinel'
                        : seasonal.rank;
                      const primaryCrestColor = isMonarch
                        ? '#FBBF24'
                        : isSentinel
                        ? '#2DD4BF'
                        : seasonal.color;
                      const globalBadges = globalTop5ByUid.get(entry.uid) ?? [];
                      const isFirst = spot === 1;
                      const isSecond = spot === 2;
                      const isCurrentUser = entry.uid === user.uid;

                      const podiumCardClass = isFirst
                        ? 'rx-keep-white relative rounded-2xl border border-[#FBBF24]/85 bg-gradient-to-b from-[#2f180b]/95 via-[#1c0c15]/96 to-[#070a12]/98 px-2 py-3.5 sm:px-3.5 sm:py-4 flex flex-col items-center text-center shadow-[0_14px_34px_rgba(251,191,36,0.24),0_0_24px_rgba(225,29,72,0.16)] backdrop-blur-md hover:brightness-110 transition overflow-hidden min-h-[204px] sm:min-h-[224px]'
                        : isSecond
                        ? 'rx-keep-white relative rounded-2xl border border-cyan-300/60 bg-gradient-to-b from-[#0d2233]/95 via-[#0e1627]/96 to-[#070a12]/98 px-2 py-3 sm:px-3 sm:py-3.5 flex flex-col items-center text-center shadow-[0_10px_26px_rgba(56,189,248,0.18)] backdrop-blur-md hover:brightness-110 transition overflow-hidden min-h-[180px] sm:min-h-[198px]'
                        : 'rx-keep-white relative rounded-2xl border border-amber-500/60 bg-gradient-to-b from-[#2b150b]/95 via-[#171014]/96 to-[#070a12]/98 px-2 py-3 sm:px-3 sm:py-3.5 flex flex-col items-center text-center shadow-[0_10px_26px_rgba(217,119,6,0.18)] backdrop-blur-md hover:brightness-110 transition overflow-hidden min-h-[168px] sm:min-h-[184px]';

                      const rankBadgeClass = isFirst
                        ? 'bg-gradient-to-r from-amber-300/25 via-amber-500/25 to-rose-500/25 border-amber-300/75 text-[#FEF08A]'
                        : isSecond
                        ? 'bg-cyan-300/15 border-cyan-300/60 text-cyan-100'
                        : 'bg-amber-600/20 border-amber-500/55 text-amber-200';

                      const xpColorClass = isFirst
                        ? 'text-[#FDE047]'
                        : isSecond
                        ? 'text-cyan-100'
                        : 'text-amber-300';

                      return (
                        <button
                          type="button"
                          key={entry.uid}
                          onClick={() => openPublicProfile(entry.uid)}
                          className={podiumCardClass}
                        >
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: isFirst
                                ? 'radial-gradient(circle at 50% 6%, rgba(251,191,36,0.28) 0%, rgba(225,29,72,0.14) 38%, transparent 72%)'
                                : isSecond
                                ? 'radial-gradient(circle at 50% 6%, rgba(103,232,249,0.22) 0%, rgba(226,232,240,0.08) 40%, transparent 70%)'
                                : 'radial-gradient(circle at 50% 6%, rgba(245,158,11,0.22) 0%, transparent 66%)',
                            }}
                          />
                          {isCurrentUser && (
                            <span className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/50 text-[9px] font-bold uppercase tracking-wider text-[var(--rx-accent-bright)]">
                              You
                            </span>
                          )}
                          <div className="relative z-10 flex flex-col items-center gap-2 w-full min-w-0">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] sm:text-[11px] font-extrabold tabular-nums ${rankBadgeClass}`}
                            >
                              {isFirst && <Crown className="w-3 h-3 text-[#FBBF24] shrink-0" />}
                              <span>#{entry.rank}</span>
                            </span>

                            <AvatarEnergyWaveFrame
                              coatKey={resolveUserWaveCoatKey({
                                rank: seasonal.rank,
                                role: resolvedRole,
                                sentinelUids,
                                staffSettings,
                              })}
                              enabled={preferences?.navCoatEnabled !== false}
                              size="lg"
                              className="shrink-0"
                            >
                              {entry.avatar ? (
                                <img
                                  src={entry.avatar}
                                  alt={entry.displayName}
                                  referrerPolicy="no-referrer"
                                  className={`${
                                    isFirst ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10 sm:w-12 sm:h-12'
                                  } rounded-full object-cover border border-white/25 bg-[var(--rx-bg)]`}
                                />
                              ) : (
                                <div
                                  className={`${
                                    isFirst
                                      ? 'w-12 h-12 sm:w-14 sm:h-14 text-base'
                                      : 'w-10 h-10 sm:w-12 sm:h-12 text-sm'
                                  } rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-bold flex items-center justify-center`}
                                >
                                  {getSafeDisplayInitial(entry.displayName)}
                                </div>
                              )}
                            </AvatarEnergyWaveFrame>

                            {/* User title paired with prominent 18px-20px Rank/Role Crest */}
                            <div className="w-full min-w-0 flex items-center justify-center gap-1 px-0.5">
                              <RankGlyph
                                rank={primaryCrestKey}
                                color={primaryCrestColor}
                                className={isFirst ? 'w-5 h-5' : 'w-[18px] h-[18px]'}
                              />
                              <span className="text-xs sm:text-sm font-bold text-white truncate">
                                {entry.displayName}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
                              {isMonarch || isSentinel ? (
                                <RoleBadge role={resolvedRole} />
                              ) : (
                                <AstralRankPill
                                  rank={seasonal.rank}
                                  color={seasonal.color}
                                  suffix={`Lv.${entry.level}`}
                                  size="xs"
                                />
                              )}
                              {globalBadges.slice(0, 1).map((gb) => (
                                <Top5GlobalBadgePill
                                  key={`${entry.uid}-${gb.category}-${gb.rank}`}
                                  rank={gb.rank}
                                  label={gb.label}
                                  size="xs"
                                />
                              ))}
                            </div>

                            <div className="pt-0.5 tabular-nums">
                              <div className={`font-mono text-xs sm:text-sm font-extrabold ${xpColorClass}`}>
                                {entry.score.toLocaleString()} XP
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {formatEntryMetric(entry)}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Clean #4+ Ranked Rows (Decluttered single primary badge + 16px crest + bold XP) */}
              {rankedLeaderboard.topList.length > 3 && (
                <div className="space-y-2">
                  {rankedLeaderboard.topList.slice(3).map((entry) => {
                    const matchPct =
                      entry.uid !== user.uid ? (friendMatchScores.get(entry.uid) ?? null) : null;
                    const seasonal = computeEffectiveSeasonalRank(entry);
                    const resolvedRole = getEffectiveUserRole(entry.uid, entry.role, {
                      sentinelUids,
                      staffSettings,
                    });
                    const isMonarch = resolvedRole === 'monarch';
                    const isSentinel = resolvedRole === 'sentinel';
                    const isCurrentUser = entry.uid === user.uid;
                    const frameKey = getLuxuryFrameKey(seasonal.rank, resolvedRole);
                    const auraHex =
                      frameKey === 'monarch'
                        ? '#FBBF24'
                        : frameKey === 'sentinel'
                        ? '#2DD4BF'
                        : seasonal.color;

                    return (
                      <button
                        type="button"
                        key={entry.uid}
                        onClick={() => openPublicProfile(entry.uid)}
                        className={`rx-friend-card rx-friend-${frameKey} w-full max-w-full min-w-0 py-2.5 px-3 text-left flex flex-col gap-1.5 transition-all ${
                          isCurrentUser
                            ? '!border-amber-400/60 shadow-[0_0_0_1px_rgba(251,191,36,0.25),0_6px_20px_rgba(245,158,11,0.14)]'
                            : ''
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background: isCurrentUser
                              ? 'radial-gradient(circle at 96% 14%, rgba(251,191,36,0.22) 0%, transparent 60%)'
                              : `radial-gradient(circle at 96% 12%, ${auraHex}1c 0%, transparent 56%)`,
                          }}
                        />

                        {/* Line 1: #Rank + 36px Avatar + Name + single primary badge + 16px crest + right-aligned bold XP */}
                        <div className="relative z-10 flex items-center justify-between gap-2 min-w-0 w-full">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="inline-flex items-center justify-center min-w-[30px] px-1.5 py-0.5 rounded-lg bg-white/[0.04] border border-white/10 font-mono text-[11px] font-bold text-slate-300 tabular-nums shrink-0">
                              #{entry.rank}
                            </span>

                            <AvatarEnergyWaveFrame
                              coatKey={resolveUserWaveCoatKey({
                                rank: seasonal.rank,
                                role: resolvedRole,
                                sentinelUids,
                                staffSettings,
                              })}
                              enabled={preferences?.navCoatEnabled !== false}
                              size="sm"
                              className="shrink-0"
                            >
                              {entry.avatar ? (
                                <img
                                  src={entry.avatar}
                                  alt={entry.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center">
                                  {getSafeDisplayInitial(entry.displayName)}
                                </div>
                              )}
                            </AvatarEnergyWaveFrame>

                            <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px] sm:max-w-[200px]">
                                {entry.displayName}
                              </span>
                              {isCurrentUser && (
                                <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/45 text-[9.5px] font-bold uppercase tracking-wider text-amber-200 shrink-0">
                                  You
                                </span>
                              )}
                              {isMonarch || isSentinel ? (
                                <>
                                  <RoleBadge role={resolvedRole} />
                                  <RankGlyph
                                    rank={seasonal.rank}
                                    color={seasonal.color}
                                    className="w-4 h-4"
                                  />
                                </>
                              ) : (
                                <AstralRankPill
                                  rank={seasonal.rank}
                                  color={seasonal.color}
                                  suffix={`Lv.${entry.level}`}
                                  size="xs"
                                />
                              )}
                            </div>
                          </div>

                          <span className="font-mono text-xs sm:text-sm font-extrabold text-white tabular-nums shrink-0">
                            {entry.score.toLocaleString()} XP
                          </span>
                        </div>

                        {/* Line 2: Compact inline metadata + right-aligned Astral Rank label */}
                        <div className="relative z-10 flex items-center justify-between gap-2 pl-[38px] text-[11px] text-slate-400 tabular-nums">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span>{formatEntryMetric(entry)}</span>
                            {!isCurrentUser && matchPct !== null && (
                              <>
                                <span aria-hidden="true">•</span>
                                <span className="text-[var(--rx-accent-text)] font-medium">
                                  Match {matchPct}%
                                </span>
                              </>
                            )}
                            {entry.dailyStreak > 0 && (
                              <>
                                <span aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-0.5 text-orange-300 font-semibold">
                                  <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                                  <span>{entry.dailyStreak}d</span>
                                </span>
                              </>
                            )}
                          </div>
                          <span className="font-semibold shrink-0" style={{color: seasonal.color}}>
                            {seasonal.rank}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Sticky Your Position Summary Bar */}
              {rankedLeaderboard.currentUserEntry && (
                <div className="rx-keep-white sticky bottom-2 z-20 rounded-2xl bg-[#0b101b]/95 border border-[var(--rx-accent)]/45 px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 font-mono text-xs font-extrabold text-[var(--rx-accent-text)] shrink-0 tabular-nums">
                      #{rankedLeaderboard.currentUserEntry.rank} / {rankedLeaderboard.totalParticipants}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">
                      Your Position ({rankedLeaderboard.currentUserEntry.displayName})
                    </span>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <span className="text-xs font-bold text-[#D4AF37]">
                      {rankedLeaderboard.currentUserEntry.score.toLocaleString()} XP
                    </span>
                    <span className="text-[10px] text-slate-400 ml-2 hidden sm:inline">
                      · {formatEntryMetric(rankedLeaderboard.currentUserEntry)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collaborative Shared Watchlists */}
      {section === 'shared' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateSharedList(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Create Shared Squad List
              </h2>
              <p className="text-xs text-slate-400">
                Build a collaborative watch queue that anyone in the squad can add or curate titles into.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--rx-text-muted)]">List Title</label>
              <input
                ref={sharedTitleInputRef}
                type="text"
                value={sharedTitle}
                onChange={(e) => setSharedTitle(e.target.value)}
                placeholder="e.g., Friday Night Anime Marathon"
                maxLength={60}
                required
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-sm text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--rx-text-muted)]">Description (Optional)</label>
              <input
                type="text"
                value={sharedDesc}
                onChange={(e) => setSharedDesc(e.target.value)}
                placeholder="Peak fights, subbed or Hindi dub"
                maxLength={140}
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-xs text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
            <button
              type="submit"
              disabled={creatingShared || !sharedTitle.trim()}
              className="rx-pill-cta min-h-[44px] w-full rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ListPlus className="w-4 h-4" />
              <span>{creatingShared ? 'Creating...' : 'Create Shared List'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-[var(--rx-text)]">
              Collaborative Squad Lists
            </h2>
            {sharedWatchlists.length === 0 ? (
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-[var(--rx-text-muted)] space-y-3">
                <p>No shared watchlists yet. Create one above to build a group binge queue!</p>
                <button
                  type="button"
                  onClick={() => {
                    sharedTitleInputRef.current?.focus();
                    sharedTitleInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
                  }}
                  className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create one above</span>
                </button>
              </div>
            ) : (
              sharedWatchlists.map((list) => {
                const canDelete = isAdmin || list.uid === user.uid;
                const isSearching = activeSharedSearchId === list.id;
                return (
                  <div
                    key={list.id}
                    className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="font-display text-base font-bold text-white truncate">
                          {list.title}
                        </h3>
                        {list.description && (
                          <p className="text-xs text-slate-300">{list.description}</p>
                        )}
                        <div className="text-[11px] text-slate-400">
                          Created by {list.userName} · {list.entries.length} titles
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSearching) {
                              setActiveSharedSearchId(null);
                              setSharedItemQuery('');
                            } else {
                              setActiveSharedSearchId(list.id);
                              setSharedItemQuery('');
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isSearching ? 'Close' : 'Add Title'}</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={busyActionId === list.id}
                            onClick={async () => {
                              if (confirmDeleteSharedId !== list.id) {
                                setConfirmDeleteSharedId(list.id);
                                scheduleConfirmReset(() =>
                                  setConfirmDeleteSharedId((curr) => (curr === list.id ? null : curr))
                                );
                                return;
                              }
                              setConfirmDeleteSharedId(null);
                              setBusyActionId(list.id);
                              try {
                                await deleteSharedWatchlist(list.id);
                              } finally {
                                setBusyActionId((curr) => (curr === list.id ? null : curr));
                              }
                            }}
                            aria-label={
                              confirmDeleteSharedId === list.id
                                ? `Confirm deleting shared list ${list.title}`
                                : `Delete shared list ${list.title}`
                            }
                            className={`min-h-[34px] px-2 rounded-xl flex items-center justify-center text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              confirmDeleteSharedId === list.id
                                ? 'bg-rose-600 text-white'
                                : 'min-w-[34px] bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300'
                            }`}
                          >
                            {confirmDeleteSharedId === list.id ? (
                              <span>Delete?</span>
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isSearching && (
                      <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3 space-y-2">
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sharedItemQuery}
                            onChange={(e) => setSharedItemQuery(e.target.value)}
                            placeholder="Search anime or manga to add..."
                            autoFocus
                            className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                        </div>
                        {sharedItemMatches.length > 0 && (
                          <div className="divide-y divide-white/8 max-h-48 overflow-y-auto rounded-xl border border-white/10">
                            {sharedItemMatches.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  void addToSharedWatchlist(list.id, {
                                    anilistId: m.id,
                                    title: getPreferredTitle(m.title),
                                    coverImage:
                                      m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                                    mediaType: m.type === 'MANGA' ? 'MANGA' : 'ANIME',
                                  });
                                  setSharedItemQuery('');
                                  setSharedItemMatches([]);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                              >
                                {m.coverImage?.large && (
                                  <img
                                    src={m.coverImage.large}
                                    alt={getPreferredTitle(m.title)}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-10 rounded object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {getPreferredTitle(m.title)}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {m.type || 'ANIME'} · {m.format || 'TV'}
                                  </div>
                                </div>
                                <Plus className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {list.entries.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {list.entries.map((entry) => (
                          <div
                            key={entry.anilistId}
                            className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-2 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectAnimeId(entry.anilistId)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                            >
                              {entry.coverImage && (
                                <img
                                  src={entry.coverImage}
                                  alt={entry.title}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-12 rounded-lg object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {entry.title}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  Added by {entry.addedByName}
                                </div>
                              </div>
                            </button>
                            {(isAdmin || list.uid === user.uid || entry.addedByUid === user.uid) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void removeFromSharedWatchlist(list.id, entry.anilistId)
                                }
                                aria-label={`Remove ${entry.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-400 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Group Watch-Together Polls */}
      {section === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreatePoll(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Start a Watch-Together Poll
              </h2>
              <p className="text-xs text-slate-400">
                Let the squad vote on which anime or movie to binge next.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Poll Question</label>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                maxLength={160}
                required
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Add Up to 4 Anime Options ({pollOptions.length}/4)
              </label>
              {pollOptions.length < 4 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={pollSearchInputRef}
                    type="text"
                    value={pollSearch}
                    onChange={(e) => setPollSearch(e.target.value)}
                    placeholder="Search AniList to add option..."
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] pl-9 pr-3 text-xs text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              )}

              {pollSearchResults.length > 0 && (
                <div className="rounded-xl bg-[var(--rx-bg)] border border-white/10 divide-y divide-white/8 overflow-hidden max-h-52 overflow-y-auto">
                  {pollSearchResults.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => handleAddPollOption(m)}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                    >
                      {m.coverImage?.large && (
                        <img
                          src={m.coverImage.large}
                          alt={getPreferredTitle(m.title)}
                          referrerPolicy="no-referrer"
                          className="w-7 h-10 rounded object-cover shrink-0"
                        />
                      )}
                      <span className="text-xs font-medium text-white truncate flex-1">
                        {getPreferredTitle(m.title)}
                      </span>
                      <Plus className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {pollOptions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {pollOptions.map((opt) => (
                    <div
                      key={opt.id}
                      className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {opt.coverImage && (
                          <img
                            src={opt.coverImage}
                            alt={opt.title}
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover shrink-0"
                          />
                        )}
                        <span className="text-xs font-medium text-white truncate">{opt.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((o) => o.id !== opt.id))
                        }
                        aria-label={`Remove ${opt.title}`}
                        className="text-slate-400 hover:text-rose-400 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {pollError && <p className="text-xs text-rose-400">{pollError}</p>}

            <button
              type="submit"
              disabled={creatingPoll || pollOptions.length < 2}
              className="rx-pill-cta min-h-[44px] w-full rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{creatingPoll ? 'Publishing...' : 'Publish Poll'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-[var(--rx-text)]">
              Active Squad Polls
            </h2>
            {polls.length === 0 ? (
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-[var(--rx-text-muted)] space-y-3">
                <p>No polls yet. Pick 2–4 titles above to ask your squad what to watch!</p>
                <button
                  type="button"
                  onClick={() => {
                    pollSearchInputRef.current?.focus();
                    pollSearchInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
                  }}
                  className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pick 2–4 titles above</span>
                </button>
              </div>
            ) : (
              polls.map((poll) => {
                const votes = pollVotes[poll.id] ?? [];
                const totalVotes = votes.length;
                const myVote = votes.find((v) => v.uid === user.uid);
                const canDelete = isAdmin || poll.uid === user.uid;

                return (
                  <div
                    key={poll.id}
                    className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="font-display text-base font-bold text-white">
                          {poll.question}
                        </h3>
                        <div className="text-[11px] text-slate-400">
                          Started by {poll.userName} · {totalVotes}{' '}
                          {totalVotes === 1 ? 'vote' : 'votes'}
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyActionId === poll.id}
                          onClick={async () => {
                            if (confirmDeletePollId !== poll.id) {
                              setConfirmDeletePollId(poll.id);
                              scheduleConfirmReset(() =>
                                setConfirmDeletePollId((curr) => (curr === poll.id ? null : curr))
                              );
                              return;
                            }
                            setConfirmDeletePollId(null);
                            setBusyActionId(poll.id);
                            setPollError('');
                            try {
                              await deletePoll(poll.id);
                            } catch (err) {
                              setPollError(
                                err instanceof Error ? err.message : 'Unable to delete poll.'
                              );
                            } finally {
                              setBusyActionId((curr) => (curr === poll.id ? null : curr));
                            }
                          }}
                          aria-label={
                            confirmDeletePollId === poll.id ? 'Confirm delete poll' : 'Delete poll'
                          }
                          className={`min-h-[34px] px-2 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            confirmDeletePollId === poll.id
                              ? 'bg-rose-600 text-white'
                              : 'min-w-[34px] bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)]'
                          }`}
                        >
                          {confirmDeletePollId === poll.id ? (
                            <span>Delete?</span>
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {poll.options.map((opt) => {
                        const count = votes.filter((v) => v.optionId === opt.id).length;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const isMine = myVote?.optionId === opt.id;

                        return (
                          <div
                            key={opt.id}
                            className={`relative rounded-xl border overflow-hidden transition-colors ${
                              isMine
                                ? 'border-[var(--rx-accent)] bg-[var(--rx-bg)]'
                                : 'border-white/10 bg-[var(--rx-bg)]/75 hover:border-white/25'
                            }`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-[var(--rx-accent-soft)] transition-all duration-300 pointer-events-none"
                              style={{width: `${pct}%`}}
                            />
                            <div className="relative z-10 px-3 py-2.5 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => void votePoll(poll.id, opt.id)}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                              >
                                {opt.coverImage && (
                                  <img
                                    src={opt.coverImage}
                                    alt={opt.title}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-11 rounded object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-semibold text-white truncate flex items-center gap-1.5">
                                    <span>{opt.title}</span>
                                    {isMine && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                                    {count} {count === 1 ? 'vote' : 'votes'} ({pct}%)
                                  </div>
                                </div>
                              </button>

                              {opt.anilistId > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onSelectAnimeId(opt.anilistId)}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 shrink-0"
                                >
                                  Info
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Anime Request Box */}
      {section === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSubmitRequest(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Request Telegram Upload
                </h2>
                <p className="text-xs text-slate-400">
                  Search an anime to request a link, or share a working link to earn +150 XP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitLinkOpen(true)}
                className="rx-pill-cta min-h-[36px] px-3.5 rounded-xl text-[11px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Submit Link (+150 XP)</span>
              </button>
            </div>

            {!selectedAnime ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Type anime title..."
                    className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-secondary)]"
                  />
                </div>
                {reqMatches.length > 0 && (
                  <div className="rounded-xl bg-[var(--rx-bg)] border border-white/10 divide-y divide-white/8 overflow-hidden">
                    {reqMatches.map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setSelectedAnime(m)}
                        className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-white/5"
                      >
                        {m.coverImage?.large && (
                          <img
                            src={m.coverImage.large}
                            alt={getPreferredTitle(m.title)}
                            referrerPolicy="no-referrer"
                            className="w-8 h-11 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {getPreferredTitle(m.title)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {m.format || 'TV'} · {m.seasonYear || 'TBA'}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/40 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedAnime.coverImage?.large && (
                    <img
                      src={selectedAnime.coverImage.large}
                      alt={getPreferredTitle(selectedAnime.title)}
                      referrerPolicy="no-referrer"
                      className="w-10 h-14 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {getPreferredTitle(selectedAnime.title)}
                    </div>
                    <div className="text-xs text-slate-400">
                      AniList #{selectedAnime.id}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAnime(null)}
                  className="text-xs text-[var(--rx-secondary)] hover:underline shrink-0"
                >
                  Change
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Request Details</label>
              <input
                type="text"
                value={reqNote}
                onChange={(e) => setReqNote(e.target.value)}
                maxLength={300}
                required
                placeholder="e.g., Need Telegram 1080p Dual Audio link"
                className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--rx-secondary)]"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedAnime || submittingReq}
              className="min-h-[46px] w-full rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submittingReq ? 'Submitting...' : 'Submit Request'}</span>
            </button>

            {reqSuccess && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{reqSuccess}</span>
              </p>
            )}
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Group Request Queue
            </h2>
            {requests.length === 0 ? (
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
                No upload requests yet. Search an anime on the left to request a link!
              </div>
            ) : (
              <div className="space-y-2.5">
                {requests.map((req) => {
                  const isAdded = req.status === 'Added';
                  const canDelete = isAdmin || req.uid === user.uid;
                  return (
                    <div
                      key={req.id}
                      className="rx-glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          onClick={() => onSelectAnimeId(req.anilistId)}
                          className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-[var(--rx-bg)] shrink-0"
                        >
                          {req.coverImage && (
                            <img
                              src={req.coverImage}
                              alt={req.animeTitle}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                        <div className="min-w-0 space-y-1">
                          <button
                            onClick={() => onSelectAnimeId(req.anilistId)}
                            className="text-left block w-full"
                          >
                            <h3 className="font-display text-sm font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                              {req.animeTitle}
                            </h3>
                          </button>
                          <p className="text-xs text-slate-300 truncate">{req.requestNote}</p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => openPublicProfile(req.uid)}
                              className="hover:text-[var(--rx-accent-text)] hover:underline"
                            >
                              by {req.userName}
                            </button>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                isAdded ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {isAdded ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {req.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && (
                          <button
                            onClick={() => void toggleRequestStatus(req)}
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                              isAdded
                                ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                            }`}
                          >
                            {isAdded ? 'Reopen' : 'Mark Added'}
                          </button>
                        )}
                        {canDelete && req.id && (
                          <button
                            onClick={() => void deleteAnimeRequest(req.id!)}
                            aria-label="Delete request"
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Squad Lounge — Edge-to-Edge Borderless Messenger */}
      {section === 'chat' && (
        <div
          onClick={() => setActiveChatMsgId(null)}
          className="-mx-3 sm:-mx-6 lg:mx-0 max-w-[100vw] lg:max-w-4xl min-w-0 box-border overflow-x-hidden flex flex-col bg-[#080b13] h-[calc(100dvh-172px-max(env(safe-area-inset-top,0px),36px)-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-136px)] min-h-[360px]"
        >
          {/* Compact 36px Lounge Header */}
          <div className="h-9 min-h-[36px] px-3.5 sm:px-4 border-b border-white/[0.06] bg-[#0a0e18] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MessageCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              <h2 className="font-display text-xs sm:text-sm font-bold text-white tracking-tight truncate">
                Squad Lounge
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] pl-1.5 pr-2 py-0.5">
                {loungeOnlineMembers.length > 0 && (
                  <div className="flex items-center -space-x-1.5">
                    {loungeOnlineMembers.slice(0, 4).map((m) => (
                      <button
                        key={m.uid}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPublicProfile(m.uid);
                        }}
                        title={m.displayName}
                        className="w-[18px] h-[18px] rounded-full ring-1 ring-[#0a0e18] overflow-hidden bg-slate-800 shrink-0"
                      >
                        {m.photoURL ? (
                          <img
                            src={m.photoURL}
                            alt={m.displayName}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-[8px] font-bold text-white">
                            {getSafeDisplayInitial(m.displayName)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{Math.max(1, loungeOnlineMembers.length)} Online</span>
                </span>
              </div>

              {hasMoreChatMessages && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    loadOlderChatMessages();
                  }}
                  className="h-6 px-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10.5px] font-semibold text-slate-200 inline-flex items-center gap-1 transition-colors"
                >
                  <ChevronUp className="w-3 h-3" />
                  <span>Older</span>
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Message Stream */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-4 pb-2.5 sm:px-4">
            {orderedChatMessages.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400">
                No messages yet. Start the conversation or recommend a title below!
              </div>
            ) : (
              orderedChatMessages.map((msg, idx) => {
                const isOwn = msg.uid === user.uid;
                const canDelete = isStaff || isOwn;
                const liveMember = liveMemberByUid.get(msg.uid);
                const resolvedRole = getEffectiveUserRole(msg.uid, liveMember?.role ?? msg.userRole, {
                  isOwner: isOwn && userRole === 'owner',
                  isAdmin: isOwn && isAdmin,
                  sentinelUids,
                  staffSettings,
                });
                const resolvedRank = ((liveMember?.seasonalRank ?? msg.seasonalRank) ||
                  'Spark') as SeasonalRankName;
                const resolvedPhoto = liveMember?.photoURL || msg.userPhoto;
                const msgMs = toChatTimestampMs(msg.createdAt);
                const meta = chatGroupMeta[idx];
                const isMonarchMsg = resolvedRole === 'monarch';
                const isSentinelMsg = resolvedRole === 'sentinel';
                const chatCoatKey = resolveUserWaveCoatKey({
                  rank: resolvedRank,
                  role: resolvedRole,
                  sentinelUids,
                  staffSettings,
                });
                const rankTint = isMonarchMsg
                  ? '#FDE68A'
                  : isSentinelMsg
                    ? '#7DD3FC'
                    : resolveRankColor(resolvedRank);
                const attached = msg.attachedMedia;
                const localAttachedEntry = attached ? watchlist[attached.anilistId] : undefined;
                const isAttachedSaved = Boolean(localAttachedEntry);
                const resolvedAttachedType = (attached?.mediaType ||
                  localAttachedEntry?.mediaType ||
                  'ANIME') as 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK';
                const resolvedAttachedFormat =
                  attached?.format || localAttachedEntry?.format || resolvedAttachedType;
                const resolvedAttachedScore =
                  typeof attached?.averageScore === 'number' && attached.averageScore > 0
                    ? attached.averageScore
                    : typeof localAttachedEntry?.rating === 'number' &&
                        localAttachedEntry.rating > 0
                      ? Math.round(localAttachedEntry.rating * 10)
                      : null;

                return (
                  <ChatMessageRow
                    key={msg.id}
                    msg={msg}
                    currentUid={user.uid}
                    isOwn={isOwn}
                    canDelete={canDelete}
                    resolvedRole={resolvedRole}
                    resolvedRank={resolvedRank}
                    resolvedPhoto={resolvedPhoto}
                    isGroupedWithPrev={meta?.isGroupedWithPrev ?? false}
                    showDateDivider={meta?.showDateDivider ?? idx === 0}
                    spacingClass={meta?.spacingClass ?? 'mt-3'}
                    dateDividerLabel={formatChatDateDividerLabel(msgMs)}
                    timeLabel={formatCompactChatTime(msg.createdAt)}
                    isToolbarOpen={activeChatMsgId === msg.id}
                    chatCoatKey={chatCoatKey}
                    navCoatEnabled={preferences?.navCoatEnabled !== false}
                    rankTint={rankTint}
                    isAttachedSaved={isAttachedSaved}
                    resolvedAttachedType={resolvedAttachedType}
                    resolvedAttachedFormat={resolvedAttachedFormat}
                    resolvedAttachedScore={resolvedAttachedScore}
                    msgReactions={chatReactions[msg.id] ?? EMPTY_CHAT_REACTIONS}
                    onOpenProfile={openPublicProfile}
                    onToggleToolbar={handleToggleChatToolbar}
                    onToggleReaction={toggleChatReaction}
                    onReply={handleReplyChatMsg}
                    onDelete={handleDeleteChatMsg}
                    onSelectAnime={onSelectAnimeId}
                    onAddAttached={handleAddAttachedFromChat}
                  />
                );
              })
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Floating Obsidian Glass Pill Composer */}
          <form
            data-ryu-composer="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSendChat(e)}
            className="rx-keep-white px-2.5 py-2 bg-gradient-to-t from-[#05070e] via-[#06080f]/95 to-transparent border-t border-white/[0.06] space-y-1.5 shrink-0"
          >
            {chatReplyTo && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] border border-white/10 px-3 py-1 text-xs text-slate-300">
                <span className="truncate">
                  Replying to <strong className="text-white">{chatReplyTo.userName}</strong>:{' '}
                  {chatReplyTo.text}
                </span>
                <button
                  type="button"
                  onClick={() => setChatReplyTo(null)}
                  className="text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chatAttachedMedia && (
              <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#141826]/95 border border-amber-400/30 px-2.5 py-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  {chatAttachedMedia.coverImage ? (
                    <img
                      src={chatAttachedMedia.coverImage}
                      alt={chatAttachedMedia.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-7 h-9 rounded object-cover shrink-0 border border-white/10"
                    />
                  ) : (
                    <div className="w-7 h-9 rounded bg-white/10 flex items-center justify-center shrink-0">
                      <Film className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                      Recommending Title
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {chatAttachedMedia.title}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChatAttachedMedia(undefined)}
                  aria-label="Remove attached recommendation"
                  className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chatSendError && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-400/35 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span>{chatSendError}</span>
                <button
                  type="button"
                  onClick={() => setChatSendError(null)}
                  className="text-rose-200 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chatShowMediaPicker && (
              <div className="rounded-2xl bg-[#0b101b]/95 backdrop-blur-md border border-white/12 p-2.5 space-y-2 shadow-xl">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chatMediaQuery}
                    onChange={(e) => setChatMediaQuery(e.target.value)}
                    placeholder="Search anime, manga, or movie to recommend..."
                    className="w-full min-h-[38px] rounded-xl bg-[#070a11] border border-white/10 pl-8 pr-3 text-xs text-white focus:outline-none focus:border-rose-400/50"
                  />
                </div>
                {chatMediaMatches.length > 0 ? (
                  <div className="divide-y divide-white/[0.06] max-h-40 overflow-y-auto rounded-xl border border-white/10">
                    {chatMediaMatches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setChatAttachedMedia({
                            anilistId: m.id,
                            title: getPreferredTitle(m.title),
                            coverImage:
                              m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                            mediaType: m.type || 'ANIME',
                            format: m.format || null,
                            averageScore:
                              typeof m.averageScore === 'number' ? m.averageScore : null,
                          });
                          setChatShowMediaPicker(false);
                          setChatMediaQuery('');
                          setChatMediaMatches([]);
                        }}
                        className="w-full px-2.5 py-2 flex items-center gap-2 text-left hover:bg-white/5"
                      >
                        {m.coverImage?.large && (
                          <img
                            src={m.coverImage.large}
                            alt={getPreferredTitle(m.title)}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover shrink-0"
                          />
                        )}
                        <span className="text-xs text-white truncate flex-1">
                          {getPreferredTitle(m.title)}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {m.format || m.type || 'ANIME'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : chatMediaQuery.trim().length < 2 && chatQuickPickMedia.length > 0 ? (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                      Quick picks from your vault
                    </div>
                    <div className="divide-y divide-white/[0.06] max-h-36 overflow-y-auto rounded-xl border border-white/10">
                      {chatQuickPickMedia.map((item) => (
                        <button
                          key={item.anilistId}
                          type="button"
                          onClick={() => {
                            setChatAttachedMedia({
                              anilistId: item.anilistId,
                              title: item.title,
                              coverImage: item.coverImage || undefined,
                              mediaType: item.mediaType,
                              format: item.format || null,
                              averageScore:
                                typeof item.rating === 'number' && item.rating > 0
                                  ? Math.round(item.rating * 10)
                                  : null,
                            });
                            setChatShowMediaPicker(false);
                            setChatMediaQuery('');
                          }}
                          className="w-full px-2.5 py-2 flex items-center gap-2 text-left hover:bg-white/5"
                        >
                          {item.coverImage && (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-6 h-8 rounded object-cover shrink-0"
                            />
                          )}
                          <span className="text-xs text-white truncate flex-1">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-amber-300 font-semibold shrink-0">
                            Attach
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {spoilerMode && (
              <div className="flex items-center justify-between gap-2 rounded-full bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-amber-500/10 border border-amber-400/35 px-3 py-1 text-[11px] text-amber-100">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Spoiler Mode ON</span>
                  <span className="text-amber-200/80 font-normal hidden sm:inline">
                    · Messages auto-blur on send
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSpoilerMode(false)}
                  aria-label="Turn off Spoiler Mode"
                  className="text-amber-200 hover:text-white inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider shrink-0"
                >
                  <span>Off</span>
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="h-[44px] min-h-[44px] flex items-center gap-1.5 rounded-full bg-[#0b101d]/95 backdrop-blur-xl border border-white/[0.12] px-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <button
                type="button"
                onClick={() => setChatShowMediaPicker((v) => !v)}
                aria-label="Recommend title"
                title="Recommend title"
                className={`h-8 min-h-[32px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors ${
                  chatShowMediaPicker || chatAttachedMedia
                    ? 'bg-rose-500/20 border-rose-400/45 text-amber-200'
                    : 'bg-white/[0.06] border-white/[0.09] text-slate-200 hover:text-white hover:bg-white/[0.12]'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Recommend</span>
              </button>
              <button
                type="button"
                onClick={handleInsertSpoiler}
                aria-pressed={spoilerMode}
                aria-label={spoilerMode ? 'Disable Spoiler Mode' : 'Enable Spoiler Mode'}
                title={spoilerMode ? 'Spoiler Mode ON (auto-blurs sent messages)' : 'Toggle Spoiler Mode or wrap selection'}
                className={`h-8 min-h-[32px] px-2.5 rounded-full border text-[11px] font-bold inline-flex items-center justify-center gap-1 shrink-0 transition-colors ${
                  spoilerMode
                    ? 'bg-gradient-to-r from-amber-500/25 to-rose-500/25 border-amber-400/55 text-amber-100'
                    : 'border-white/[0.09] bg-white/[0.06] hover:bg-white/[0.12] text-amber-200'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{spoilerMode ? 'Spoiler ON' : 'Spoiler'}</span>
              </button>
              <input
                ref={chatInputRef}
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={spoilerMode ? 'Type spoiler message (auto-blurs)...' : 'Message the squad...'}
                maxLength={600}
                className="flex-1 min-w-0 h-8 bg-transparent px-2 text-[13px] text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat || (!chatText.trim() && !chatAttachedMedia)}
                aria-label="Send message"
                className="h-8 min-h-[32px] min-w-[34px] px-3 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-rose-600 text-white text-xs font-bold hover:brightness-110 inline-flex items-center justify-center gap-1.5 shrink-0 shadow-[0_4px_14px_rgba(225,29,72,0.38)] transition disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Friend Profile & Top 3x3 Favorites Modal (Portal z-[100]) */}
      {selectedFriend &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setSelectedFriend(null)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={selectedFriend.displayName}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="rx-glass-panel w-full max-w-md sm:max-w-lg rounded-2xl border border-white/15 p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto"
            >
            <div className="flex items-start justify-between gap-3">
              {(() => {
                const sfEff = computeEffectiveXp(selectedFriend);
                const sfSeasonal = computeEffectiveSeasonalRank({
                  ...selectedFriend,
                  seasonalXP: sfEff.seasonalXp,
                  lifetimeXP: sfEff.lifetimeXp,
                });
                const sfLevel = computeLifetimeLevel(sfEff.lifetimeXp).level;
                const sfRole = getEffectiveUserRole(selectedFriend.uid, selectedFriend.role, {
                  sentinelUids,
                  staffSettings,
                });
                const sfAvatar = resolveSafeMemberAvatar(
                  selectedFriend.uid,
                  selectedFriend.avatar || selectedFriend.photoURL,
                  user.uid,
                  activeAvatarUrl
                );
                return (
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AvatarEnergyWaveFrame
                      coatKey={resolveUserWaveCoatKey({
                        rank: sfSeasonal.rank,
                        role: sfRole,
                        sentinelUids,
                        staffSettings,
                      })}
                      enabled={preferences?.navCoatEnabled !== false}
                      size="lg"
                      className="shrink-0"
                    >
                      {sfAvatar ? (
                        <img
                          src={sfAvatar}
                          alt={selectedFriend.displayName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] font-display text-xl font-bold flex items-center justify-center">
                          {getSafeDisplayInitial(selectedFriend.displayName)}
                        </div>
                      )}
                    </AvatarEnergyWaveFrame>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-lg font-bold text-white truncate">
                          {selectedFriend.displayName}
                        </h3>
                        <RoleBadge role={sfRole} />
                        <AstralRankPill
                          rank={sfSeasonal.rank}
                          color={sfSeasonal.color}
                          suffix={`Lv.${sfLevel}`}
                          size="xs"
                        />
                        {selectedFriend.username && (
                          <span className="text-xs font-mono text-[var(--rx-accent-text)]">
                            @{selectedFriend.username}
                          </span>
                        )}
                      </div>
                  {selectedFriend.mood && (
                    <p className="text-xs text-slate-300">{selectedFriend.mood}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {selectedFriend.favoriteCharacter && (
                      <span>Fav Character: {selectedFriend.favoriteCharacter}</span>
                    )}
                    {selectedFriend.uid !== user.uid &&
                      (friendMatchScores.get(selectedFriend.uid) ?? null) !== null && (
                        <span className="text-[var(--rx-secondary-text)] font-semibold">
                          · Taste Match: {friendMatchScores.get(selectedFriend.uid)}%
                        </span>
                      )}
                  </div>
                </div>
              </div>
              );
              })()}

              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                aria-label="Close friend profile"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top 5 Hall of Fame (shown only when friend has pinned favorites) */}
            {Array.isArray(selectedFriend.topFavorites) && selectedFriend.topFavorites.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Top 5 Hall of Fame</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {Math.min(5, selectedFriend.topFavorites.length)}/5
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {selectedFriend.topFavorites.slice(0, 5).map((slot, idx) => (
                    <button
                      type="button"
                      key={slot.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(slot.anilistId);
                      }}
                      className="group relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/15 hover:border-amber-300/60 text-left transition"
                    >
                      {slot.coverImage ? (
                        <img
                          src={slot.coverImage}
                          alt={slot.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                      <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/75 border border-white/15 font-mono text-[8.5px] font-bold text-amber-200">
                        #{idx + 1}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/95 via-black/60 to-transparent">
                        <div className="text-[9px] font-semibold text-white line-clamp-1">
                          {slot.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Shows You Both Loved */}
            {selectedFriend.uid !== user.uid && selectedFriendInsights.bothLoved.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-white">Shows You Both Loved</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedFriendInsights.bothLoved.map((item) => (
                    <button
                      type="button"
                      key={item.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(item.anilistId);
                      }}
                      className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 hover:border-[var(--rx-accent)]/50 p-2.5 flex items-center gap-2.5 text-left"
                    >
                      {item.coverImage && (
                        <img
                          src={item.coverImage}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-9 h-12 rounded object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-mono text-amber-300">
                          {item.rating ? `${item.rating}/10` : 'Loved'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Unwatched by You, Rated 9+ by Friend */}
            {selectedFriend.uid !== user.uid &&
              selectedFriendInsights.recommendedNinePlus.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--rx-secondary-text)]">
                    Unwatched by You · Rated 9+ by {selectedFriend.displayName}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedFriendInsights.recommendedNinePlus.map((item) => (
                      <button
                        type="button"
                        key={item.anilistId}
                        onClick={() => {
                          setSelectedFriend(null);
                          onSelectAnimeId(item.anilistId);
                        }}
                        className="rounded-xl bg-[var(--rx-bg)]/80 border border-[var(--rx-secondary)]/30 hover:border-[var(--rx-secondary)] p-2.5 flex items-center gap-2.5 text-left"
                      >
                        {item.coverImage && (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] font-mono text-amber-300">
                            ★ {item.rating}/10
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      <SubmitLinkModal
        open={submitLinkOpen}
        onClose={() => setSubmitLinkOpen(false)}
      />
    </div>
  );
};
