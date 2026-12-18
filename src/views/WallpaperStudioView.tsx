import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Inbox,
  Layers,
  Loader2,
  Monitor,
  Palette,
  Plus,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {WallpaperFinderPanel} from '../components/WallpaperFinderPanel';
import {useVault} from '../context/VaultContext';
import {db, formatFirestoreErrorMessage, isOwnerAuthUser} from '../lib/firebase';
import {isSafeWallpaperImageSrc} from '../services/exploreHelpers';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  extractDominantHexFromImage,
  getBackendApiBaseUrl,
  getThemeMeta,
  THEME_OPTIONS,
} from '../services/appMeta';
import {buildMediaDeepLinkUrl} from '../services/part4Logic';
import {saveCardBlobToDevice} from '../services/shareCard';
import {
  filterStudioGalleryItems,
  inferWallpaperMediaCategory,
  isBlockedWallpaperItem,
  normalizeStudioSourceLabel,
  normalizeWallpaperBlockId,
  normalizeWallpaperMediaCategory,
  normalizeWallpaperUrlKey,
  StudioUnifiedFilter,
  WallpaperMediaCategoryFilter,
} from '../services/wallpapersFeed';
import {
  IncomingWallpaperSharePayload,
  normalizeIncomingWallpaperShare,
} from '../services/shareImport';
import {
  CommunityWallpaperRole,
  CommunityWallpaperStatus,
  CommunityWallpaperUpload,
  FriendProfile,
  SharedMediaRecord,
  WallpaperFormat,
  WallpaperMediaCategory,
} from '../types/anime';

export type WallpaperStudioTab = 'gallery' | 'shared' | 'finder';
type GalleryItemSource = 'community' | 'auto' | 'studio';

export interface WallpaperStudioViewProps {
  onBack: () => void;
  initialTab?: WallpaperStudioTab;
  initialMediaId?: string | null;
  incomingShare?: IncomingWallpaperSharePayload | null;
  onConsumeIncomingShare?: () => void;
}

interface StudioGalleryItem {
  id: string;
  docId?: string;
  uid?: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  source: GalleryItemSource;
  collection: 'community' | 'vault' | 'anime' | 'cinema' | 'manga' | 'aesthetic' | 'crests';
  format: WallpaperFormat;
  mediaCategory?: WallpaperMediaCategory;
  imageUrl: string;
  thumbnailUrl?: string;
  externalUrl?: string;
  accentHex?: string;
  glowHex?: string;
  bgHex?: string;
  uploaderName?: string;
  uploaderRole?: CommunityWallpaperRole;
  createdAtMs?: number;
}

interface CuratedFeedItem {
  id: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  format: WallpaperFormat;
  mediaCategory?: WallpaperMediaCategory;
  imageUrl: string;
  thumbnailUrl?: string;
  externalUrl?: string;
  accentHex?: string;
}

interface StudioToast {
  id: number;
  text: string;
  tone: 'success' | 'info';
  fallbackUrl?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const MEDIA_CATEGORY_CHIPS: {
  value: WallpaperMediaCategoryFilter;
  label: string;
}[] = [
  {value: 'all', label: 'All'},
  {value: 'anime', label: 'Anime & Manga'},
  {value: 'cinema', label: 'Cinema'},
  {value: 'aesthetic', label: 'Aesthetic'},
];

const UPLOAD_CATEGORY_OPTIONS: {
  value: WallpaperMediaCategory;
  label: string;
}[] = [
  {value: 'anime', label: 'Anime'},
  {value: 'cinema', label: 'Cinema'},
  {value: 'manga', label: 'Manga'},
  {value: 'aesthetic', label: 'Aesthetic'},
];

const UNIFIED_FILTER_CHIPS: {
  value: StudioUnifiedFilter;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {value: 'all', label: 'All', icon: Layers},
  {value: 'wallpapers', label: 'Wallpapers', icon: ImageIcon},
  {value: 'pfp', label: 'PFPs', icon: UserCheck},
  {value: 'phone', label: 'Phone 9:16', icon: Smartphone},
  {value: 'desktop', label: 'Desktop 16:9', icon: Monitor},
];

function buildThemeStudioSvgDataUrl(opts: {
  bgHex: string;
  accentHex: string;
  secondaryHex: string;
  glowHex: string;
  format: 'phone' | 'desktop';
}): string {
  const width = opts.format === 'desktop' ? 800 : 450;
  const height = opts.format === 'desktop' ? 450 : 800;
  const cx = width / 2;
  const cy = height / 2;
  const r1 = Math.min(width, height) * 0.35;
  const r2 = Math.min(width, height) * 0.24;
  const r3 = Math.min(width, height) * 0.14;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="gBg" cx="50%" cy="46%" r="74%">
      <stop offset="0%" stop-color="${opts.accentHex}" stop-opacity="0.36"/>
      <stop offset="44%" stop-color="${opts.secondaryHex}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${opts.bgHex}" stop-opacity="1"/>
    </radialGradient>
    <radialGradient id="gHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${opts.glowHex}" stop-opacity="0.34"/>
      <stop offset="55%" stop-color="${opts.accentHex}" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="${opts.bgHex}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gBlade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${opts.glowHex}" stop-opacity="0.95"/>
      <stop offset="50%" stop-color="${opts.accentHex}" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="${opts.secondaryHex}" stop-opacity="0.85"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="${opts.bgHex}"/>
  <rect width="${width}" height="${height}" fill="url(#gBg)"/>
  <circle cx="${cx}" cy="${cy}" r="${r1 * 1.15}" fill="url(#gHalo)"/>
  <g opacity="0.22" stroke="${opts.glowHex}" stroke-width="1" fill="none">
    <circle cx="${cx}" cy="${cy}" r="${r1 * 1.18}" stroke-dasharray="6 8"/>
    <circle cx="${cx}" cy="${cy}" r="${r1}" stroke-width="1.4"/>
    <circle cx="${cx}" cy="${cy}" r="${r2}" stroke-dasharray="3 6"/>
    <circle cx="${cx}" cy="${cy}" r="${r3}"/>
  </g>
  <g>
    <polygon points="${cx},${cy - r1 * 0.88} ${cx + r3 * 0.48},${cy - r3 * 0.48} ${cx + r1 * 0.88},${cy} ${cx + r3 * 0.48},${cy + r3 * 0.48} ${cx},${cy + r1 * 0.88} ${cx - r3 * 0.48},${cy + r3 * 0.48} ${cx - r1 * 0.88},${cy} ${cx - r3 * 0.48},${cy - r3 * 0.48}" fill="none" stroke="${opts.glowHex}" stroke-opacity="0.28" stroke-width="7"/>
    <polygon points="${cx},${cy - r1 * 0.88} ${cx + r3 * 0.48},${cy - r3 * 0.48} ${cx + r1 * 0.88},${cy} ${cx + r3 * 0.48},${cy + r3 * 0.48} ${cx},${cy + r1 * 0.88} ${cx - r3 * 0.48},${cy + r3 * 0.48} ${cx - r1 * 0.88},${cy} ${cx - r3 * 0.48},${cy - r3 * 0.48}" fill="none" stroke="url(#gBlade)" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r3 * 0.55}" fill="${opts.bgHex}" stroke="${opts.glowHex}" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="${r3 * 0.18}" fill="${opts.glowHex}"/>
  </g>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const WALLPAPER_FEED_CACHE_KEY = 'ryuxy_wallpaper_feed_v3';

function isCleanFeedItem(entry: CuratedFeedItem | null | undefined): entry is CuratedFeedItem {
  if (!entry) return false;
  const url = String(entry.imageUrl || '').trim();
  const title = String(entry.title || '').trim();
  if (!url || !title) return false;
  if (url.includes('/crests/')) return false;
  if (/#[A-Z0-9]{3,}/i.test(title)) return false;
  return true;
}

function readCachedWallpaperFeedSync(storageKey = WALLPAPER_FEED_CACHE_KEY): CuratedFeedItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    localStorage.removeItem('ryuxy_wallpaper_feed_v1');
    localStorage.removeItem('ryuxy_wallpaper_feed_v2');
    localStorage.removeItem('ryuxy_cinema_wallpapers_v1');
    localStorage.removeItem('ryuxy_manga_wallpapers_v1');
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as {items?: CuratedFeedItem[]};
    return Array.isArray(parsed?.items) ? parsed.items.filter(isCleanFeedItem) : [];
  } catch {
    return [];
  }
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'ryuxy-wallpaper'
  );
}

function getAspectLabel(format: WallpaperFormat): string {
  if (format === 'pfp') return '1:1 PFP';
  if (format === 'phone') return '9:16 Phone';
  return '16:9 Desktop';
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

function extractCreatedAtMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object' && val !== null) {
    const obj = val as {toMillis?: () => number; seconds?: number};
    if (typeof obj.toMillis === 'function') {
      try {
        return obj.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000;
    }
  }
  return 0;
}

function mapDocToCommunityUpload(
  docId: string,
  data: Record<string, unknown>
): CommunityWallpaperUpload | null {
  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '';
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
  const uploaderName =
    typeof data.uploaderName === 'string' && data.uploaderName.trim()
      ? data.uploaderName.trim()
      : 'Collector';
  const rawRole = typeof data.uploaderRole === 'string' ? data.uploaderRole : 'member';
  const uploaderRole: CommunityWallpaperRole =
    rawRole === 'monarch' || rawRole === 'sentinel' ? rawRole : 'member';
  const rawFormat = typeof data.format === 'string' ? data.format : 'phone';
  const format: WallpaperFormat =
    rawFormat === 'pfp' || rawFormat === 'desktop' ? rawFormat : 'phone';
  const rawStatus = typeof data.status === 'string' ? data.status : 'approved';
  const status: CommunityWallpaperStatus =
    rawStatus === 'pending' || rawStatus === 'rejected' ? rawStatus : 'approved';
  const mediaCategory = normalizeWallpaperMediaCategory(data.mediaCategory);

  if (!imageUrl || !isSafeWallpaperImageSrc(imageUrl) || !title || !uid) return null;

  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    uid,
    uploaderName,
    uploaderRole,
    title,
    subtitle: typeof data.subtitle === 'string' ? data.subtitle.trim() : undefined,
    format,
    mediaCategory,
    imageUrl,
    status,
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

async function compressImageFileForFirestore(
  file: File,
  format: WallpaperFormat
): Promise<string> {
  const maxBytesLength = 390000; // Strictly under Firestore rule 450,000 char ceiling
  const maxDim = format === 'pfp' ? 640 : 1200;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = objectUrl;
    });

    const scaleBase = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    let targetW = Math.max(120, Math.round((img.width || maxDim) * scaleBase));
    let targetH = Math.max(120, Math.round((img.height || maxDim) * scaleBase));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    const attemptEncode = (w: number, h: number, mime: string, q: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#06080F';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL(mime, q);
    };

    const mimeCandidates = ['image/webp', 'image/jpeg'];
    const qualitySteps = [0.84, 0.72, 0.6, 0.48];

    for (let shrink = 0; shrink < 3; shrink += 1) {
      for (const mime of mimeCandidates) {
        for (const q of qualitySteps) {
          const encoded = attemptEncode(targetW, targetH, mime, q);
          if (
            /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(encoded) &&
            encoded.length <= maxBytesLength
          ) {
            return encoded;
          }
        }
      }
      targetW = Math.max(120, Math.round(targetW * 0.78));
      targetH = Math.max(120, Math.round(targetH * 0.78));
    }

    throw new Error('Image is too large even after compression. Try a smaller file or HTTPS link.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function rasterizeImageToPngDataUrl(
  src: string,
  targetW: number,
  targetH: number
): Promise<string> {
  if (!Number.isFinite(targetW) || !Number.isFinite(targetH) || targetW <= 0 || targetH <= 0) {
    return Promise.reject(new Error('Invalid target dimensions'));
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        if (!img.width || !img.height || img.width <= 0 || img.height <= 0) {
          reject(new Error('Invalid image dimensions'));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, targetW, targetH);
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Image failed to decode'));
    img.src = src;
  });
}

function renderRoleBadge(role?: CommunityWallpaperRole, uploaderName?: string) {
  if (role === 'monarch') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 shrink-0">
        <Crown className="w-2.5 h-2.5 text-amber-300" />
        <span>Monarch</span>
      </span>
    );
  }
  if (role === 'sentinel') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-400/35 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 shrink-0">
        <ShieldCheck className="w-2.5 h-2.5 text-cyan-300" />
        <span>Sentinel</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] border border-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 truncate max-w-[120px]">
      <Users className="w-2.5 h-2.5 text-[var(--rx-accent-bright)] shrink-0" />
      <span className="truncate">{uploaderName || 'Community'}</span>
    </span>
  );
}

export const WallpaperStudioView: React.FC<WallpaperStudioViewProps> = ({
  onBack,
  initialTab = 'gallery',
  initialMediaId = null,
  incomingShare = null,
  onConsumeIncomingShare,
}) => {
  const {
    user,
    currentUserProfile,
    isOwner,
    isAdmin,
    isStaff,
    requestSignIn,
    preferences,
    activeAvatarUrl,
    setCustomAvatar,
    updatePreferences,
    friendProfiles,
    myFriendUids,
    userRole,
    acquireScope,
  } = useVault();

  const canDeleteAll = Boolean(
    user &&
      !user.isAnonymous &&
      (isOwner ||
        isAdmin ||
        isStaff ||
        userRole === 'owner' ||
        userRole === 'admin' ||
        isOwnerAuthUser(user, null))
  );

  const [studioTab, setStudioTab] = useState<WallpaperStudioTab>(initialTab);
  const [mediaCategoryFilter, setMediaCategoryFilter] = useState<WallpaperMediaCategoryFilter>('all');
  const [unifiedFilter, setUnifiedFilter] = useState<StudioUnifiedFilter>('all');
  const [communityOnly, setCommunityOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedItems, setFeedItems] = useState<CuratedFeedItem[]>(() =>
    readCachedWallpaperFeedSync(WALLPAPER_FEED_CACHE_KEY)
  );
  const [visibleCount, setVisibleCount] = useState(18);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [communityUploads, setCommunityUploads] = useState<CommunityWallpaperUpload[]>([]);
  const [pendingUploads, setPendingUploads] = useState<CommunityWallpaperUpload[]>([]);
  const [myPendingCount, setMyPendingCount] = useState(0);
  const [sharedWithMe, setSharedWithMe] = useState<SharedMediaRecord[]>([]);
  const [sharedByMe, setSharedByMe] = useState<SharedMediaRecord[]>([]);

  const [firestoreBlockedIds, setFirestoreBlockedIds] = useState<string[]>([]);
  const [firestoreBlockedUrls, setFirestoreBlockedUrls] = useState<string[]>([]);
  const [optimisticBlockedIds, setOptimisticBlockedIds] = useState<string[]>([]);
  const [optimisticBlockedUrls, setOptimisticBlockedUrls] = useState<string[]>([]);

  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<StudioGalleryItem | null>(null);
  const [shareItem, setShareItem] = useState<StudioGalleryItem | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [sharingFriendUid, setSharingFriendUid] = useState<string | null>(null);
  const [sharedSentFriendUids, setSharedSentFriendUids] = useState<Record<string, boolean>>({});
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [removingShareId, setRemovingShareId] = useState<string | null>(null);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [settingAvatarId, setSettingAvatarId] = useState<string | null>(null);
  const [matchingThemeId, setMatchingThemeId] = useState<string | null>(null);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<StudioToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => acquireScope('social'), [acquireScope]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubtitle, setUploadSubtitle] = useState('');
  const [uploadFormat, setUploadFormat] = useState<WallpaperFormat>('phone');
  const [uploadCategory, setUploadCategory] = useState<WallpaperMediaCategory>('anime');
  const [uploadImageUrl, setUploadImageUrl] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [compressingUpload, setCompressingUpload] = useState(false);
  const [resolvingShareUrl, setResolvingShareUrl] = useState(false);
  const [submittingUpload, setSubmittingUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledDeepLinkRef = useRef<string | null>(null);
  const handledShareIdRef = useRef<string | null>(null);

  const activeTheme = getThemeMeta(preferences.theme);

  const showToast = useCallback(
    (
      text: string,
      tone: 'success' | 'info' = 'info',
      fallbackUrl?: string,
      opts?: {actionLabel?: string; onAction?: () => void; durationMs?: number}
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      const id = Date.now();
      setToast({
        id,
        text,
        tone,
        fallbackUrl,
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
        toastTimerRef.current = null;
      }, opts?.durationMs ?? 4500);
    },
    []
  );

  useEffect(() => {
    setStudioTab(initialTab);
  }, [initialTab]);

  // Pre-fill and open Upload Wallpaper modal when shared from Android (e.g., Pinterest) or Web Share Target
  useEffect(() => {
    if (!incomingShare) return;
    if (handledShareIdRef.current === incomingShare.id) return;
    handledShareIdRef.current = incomingShare.id;

    const normalized = normalizeIncomingWallpaperShare(incomingShare);
    onConsumeIncomingShare?.();
    if (!normalized) return;

    setStudioTab('gallery');
    setPreviewItem(null);
    setShareItem(null);
    setUploadError(null);
    setUploadFormat(normalized.format);
    setUploadCategory(normalized.category);
    setUploadTitle(normalized.title);
    setUploadSubtitle(normalized.subtitle);
    setUploadImageUrl(normalized.directImageUrl || normalized.sourceUrl);
    setUploadOpen(true);

    if (!normalized.needsPreviewResolve || !normalized.sourceUrl) {
      return;
    }

    let active = true;
    const controller = new AbortController();
    setResolvingShareUrl(true);

    const apiBase = getBackendApiBaseUrl();
    const previewEndpoint = `${apiBase}/api/link-preview?url=${encodeURIComponent(
      normalized.sourceUrl
    )}`;

    fetch(previewEndpoint, {signal: controller.signal})
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (data: {
          ok?: boolean;
          title?: string;
          description?: string;
          image?: string;
        } | null) => {
          if (!active) return;
          const resolvedImg = typeof data?.image === 'string' ? data.image.trim() : '';
          if (resolvedImg && /^https:\/\/\S+$/i.test(resolvedImg)) {
            setUploadImageUrl(resolvedImg);
            if (
              data?.title &&
              data.title.trim() &&
              (normalized.title === 'Shared Artwork' || normalized.title.length < 4)
            ) {
              setUploadTitle(data.title.trim().slice(0, 120));
            }
            showToast('Pinterest artwork imported and ready to publish.', 'success');
          } else {
            setUploadError(
              'Shared link detected, but no direct image preview was returned. Paste a direct HTTPS image URL or choose a downloaded image file.'
            );
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setUploadError(
          'Could not extract the artwork image automatically — paste a direct HTTPS image URL or choose a file.'
        );
      })
      .finally(() => {
        if (active) setResolvingShareUrl(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [incomingShare, onConsumeIncomingShare, showToast]);

  // Escape closes modals before returning back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (shareItem) {
        setShareItem(null);
      } else if (uploadOpen) {
        setUploadOpen(false);
      } else if (previewItem) {
        setPreviewItem(null);
      } else {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, previewItem, uploadOpen, shareItem]);

  // Subscribe to approved community & staff wallpapers/PFPs
  useEffect(() => {
    const approvedQuery = query(
      collection(db, 'community_wallpapers'),
      where('status', '==', 'approved'),
      limit(60)
    );
    const unsub = onSnapshot(
      approvedQuery,
      (snap) => {
        const list: CommunityWallpaperUpload[] = [];
        snap.forEach((d) => {
          const parsed = mapDocToCommunityUpload(d.id, d.data() as Record<string, unknown>);
          if (parsed) list.push(parsed);
        });
        list.sort((a, b) => extractCreatedAtMs(b.createdAt) - extractCreatedAtMs(a.createdAt));
        setCommunityUploads(list);
      },
      () => {
        // Gracefully ignore listener failures for unauthenticated/offline sessions
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to Shared With Me & Shared By Me (/sharedMedia)
  useEffect(() => {
    if (!user || user.isAnonymous) {
      setSharedWithMe([]);
      setSharedByMe([]);
      return;
    }

    const parseSharedDoc = (id: string, data: Record<string, unknown>): SharedMediaRecord | null => {
      const mediaId = typeof data.mediaId === 'string' ? data.mediaId : '';
      const title = typeof data.title === 'string' ? data.title : '';
      const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl : '';
      const senderUid = typeof data.senderUid === 'string' ? data.senderUid : '';
      const recipientUid = typeof data.recipientUid === 'string' ? data.recipientUid : '';
      if (!mediaId || !title || !isSafeWallpaperImageSrc(imageUrl) || !senderUid || !recipientUid) return null;
      const rawFmt = typeof data.format === 'string' ? data.format : 'phone';
      const format: WallpaperFormat =
        rawFmt === 'pfp' || rawFmt === 'desktop' ? rawFmt : 'phone';
      const rawRole = typeof data.uploaderRole === 'string' ? data.uploaderRole : undefined;
      const uploaderRole: CommunityWallpaperRole | undefined =
        rawRole === 'monarch' || rawRole === 'sentinel' || rawRole === 'member'
          ? rawRole
          : undefined;
      return {
        id: typeof data.id === 'string' && data.id ? data.id : id,
        senderUid,
        senderName: typeof data.senderName === 'string' ? data.senderName : 'Collector',
        senderPhoto: typeof data.senderPhoto === 'string' ? data.senderPhoto : undefined,
        recipientUid,
        recipientName: typeof data.recipientName === 'string' ? data.recipientName : 'Friend',
        mediaId,
        docId: typeof data.docId === 'string' ? data.docId : undefined,
        title,
        subtitle: typeof data.subtitle === 'string' ? data.subtitle : undefined,
        format,
        imageUrl,
        sourceLabel: typeof data.sourceLabel === 'string' ? data.sourceLabel : undefined,
        uploaderName: typeof data.uploaderName === 'string' ? data.uploaderName : undefined,
        uploaderRole,
        note: typeof data.note === 'string' ? data.note : undefined,
        createdAt: data.createdAt,
      };
    };

    const qInbound = query(
      collection(db, 'sharedMedia'),
      where('recipientUid', '==', user.uid),
      limit(40)
    );
    const qOutbound = query(
      collection(db, 'sharedMedia'),
      where('senderUid', '==', user.uid),
      limit(40)
    );

    const unsubIn = onSnapshot(
      qInbound,
      (snap) => {
        const list: SharedMediaRecord[] = [];
        snap.forEach((d) => {
          const parsed = parseSharedDoc(d.id, d.data() as Record<string, unknown>);
          if (parsed) list.push(parsed);
        });
        list.sort((a, b) => extractCreatedAtMs(b.createdAt) - extractCreatedAtMs(a.createdAt));
        setSharedWithMe(list);
      },
      () => setSharedWithMe([])
    );

    const unsubOut = onSnapshot(
      qOutbound,
      (snap) => {
        const list: SharedMediaRecord[] = [];
        snap.forEach((d) => {
          const parsed = parseSharedDoc(d.id, d.data() as Record<string, unknown>);
          if (parsed) list.push(parsed);
        });
        list.sort((a, b) => extractCreatedAtMs(b.createdAt) - extractCreatedAtMs(a.createdAt));
        setSharedByMe(list);
      },
      () => setSharedByMe([])
    );

    return () => {
      unsubIn();
      unsubOut();
    };
  }, [user]);

  // Subscribe to pending moderation queue when user is Monarch or Sentinel
  useEffect(() => {
    if (!user || !isStaff) {
      setPendingUploads([]);
      return;
    }
    const pendingQuery = query(
      collection(db, 'community_wallpapers'),
      where('status', '==', 'pending'),
      limit(25)
    );
    const unsub = onSnapshot(
      pendingQuery,
      (snap) => {
        const list: CommunityWallpaperUpload[] = [];
        snap.forEach((d) => {
          const parsed = mapDocToCommunityUpload(d.id, d.data() as Record<string, unknown>);
          if (parsed) list.push(parsed);
        });
        list.sort((a, b) => extractCreatedAtMs(b.createdAt) - extractCreatedAtMs(a.createdAt));
        setPendingUploads(list);
      },
      () => {
        setPendingUploads([]);
      }
    );
    return () => unsub();
  }, [user, isStaff]);

  // Track signed-in member's own pending uploads count for clarity
  useEffect(() => {
    if (!user || isStaff) {
      setMyPendingCount(0);
      return;
    }
    const myQuery = query(
      collection(db, 'community_wallpapers'),
      where('uid', '==', user.uid),
      limit(20)
    );
    const unsub = onSnapshot(
      myQuery,
      (snap) => {
        let count = 0;
        snap.forEach((d) => {
          const status = d.data()?.status;
          if (status === 'pending') count += 1;
        });
        setMyPendingCount(count);
      },
      () => {
        setMyPendingCount(0);
      }
    );
    return () => unsub();
  }, [user, isStaff]);

  // Subscribe to Monarch blockedWallpapers tombstones
  useEffect(() => {
    const qBlocked = query(collection(db, 'blockedWallpapers'), limit(250));
    const unsub = onSnapshot(
      qBlocked,
      (snap) => {
        const nextIds: string[] = [];
        const nextUrls: string[] = [];
        snap.forEach((d) => {
          const data = d.data() as {id?: string; imageUrl?: string};
          nextIds.push(data.id || d.id);
          if (typeof data.imageUrl === 'string' && data.imageUrl.trim()) {
            const rawUrl = data.imageUrl.trim();
            nextUrls.push(rawUrl);
            const norm = normalizeWallpaperUrlKey(rawUrl);
            if (norm) nextUrls.push(norm);
          }
        });
        setFirestoreBlockedIds(nextIds);
        setFirestoreBlockedUrls(nextUrls);
      },
      () => {
        // Ignore unauthenticated/offline blocklist errors cleanly
      }
    );
    return () => unsub();
  }, []);

  // Fetch real textless wallpapers (9:16 Phone & 16:9 Desktop) & 1:1 Character PFPs
  useEffect(() => {
    let active = true;

    const fetchDirectWallhavenFallback = async (): Promise<CuratedFeedItem[]> => {
      type WhRow = {
        id?: string;
        url?: string;
        path?: string;
        thumbs?: {large?: string; small?: string};
        colors?: string[];
      };
      const specs: {
        url: string;
        format: WallpaperFormat;
        mediaCategory: WallpaperMediaCategory;
        sourceLabel: string;
        titlePrefix: string;
        subtitle: string;
      }[] = [
        {
          url: 'https://wallhaven.cc/api/v1/search?categories=010&purity=100&sorting=toplist&topRange=1y&ratios=portrait',
          format: 'phone',
          mediaCategory: 'anime',
          sourceLabel: 'Anime & Manga',
          titlePrefix: 'Anime Portrait',
          subtitle: '9:16 Textless Wallpaper',
        },
        {
          url: 'https://wallhaven.cc/api/v1/search?categories=100&purity=100&sorting=toplist&topRange=1y&ratios=landscape',
          format: 'desktop',
          mediaCategory: 'aesthetic',
          sourceLabel: 'Aesthetic Art',
          titlePrefix: 'Aesthetic Horizon',
          subtitle: '16:9 Textless Wallpaper',
        },
      ];

      const batches = await Promise.all(
        specs.map(async (spec) => {
          try {
            const resp = await fetch(spec.url, {
              headers: {Accept: 'application/json'},
              signal:
                typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
                  ? AbortSignal.timeout(7000)
                  : undefined,
            });
            if (!resp.ok) return [] as CuratedFeedItem[];
            const json = (await resp.json()) as {data?: WhRow[]};
            const rows = Array.isArray(json?.data) ? json.data : [];
            const mapped: CuratedFeedItem[] = [];
            for (let i = 0; i < rows.length; i += 1) {
              const row = rows[i];
              const imageUrl = String(row?.path || '').trim();
              if (!imageUrl || !/^https:\/\//i.test(imageUrl)) continue;
              const thumb = String(row?.thumbs?.large || row?.thumbs?.small || '').trim();
              mapped.push({
                id: `wh-direct-${spec.mediaCategory}-${spec.format}-${row.id || i}`,
                title: `${spec.titlePrefix} ${i + 1}`,
                subtitle: spec.subtitle,
                sourceLabel: spec.sourceLabel,
                format: spec.format,
                mediaCategory: spec.mediaCategory,
                imageUrl,
                thumbnailUrl: /^https:\/\//i.test(thumb) ? thumb : undefined,
                externalUrl: row?.url || (row?.id ? `https://wallhaven.cc/w/${row.id}` : undefined),
                accentHex: Array.isArray(row?.colors) && row.colors[0] ? row.colors[0] : undefined,
              });
            }
            return mapped;
          } catch {
            return [] as CuratedFeedItem[];
          }
        })
      );

      const interleaved: CuratedFeedItem[] = [];
      const maxLen = Math.max(...batches.map((b) => b.length), 0);
      for (let i = 0; i < maxLen; i += 1) {
        for (const batch of batches) {
          if (batch[i]) interleaved.push(batch[i]);
        }
      }
      return interleaved;
    };

    const loadFeed = async () => {
      const baseUrl = getBackendApiBaseUrl();
      const feedUrl = baseUrl ? `${baseUrl}/api/wallpapers/feed` : '/api/wallpapers/feed';
      let backendItems: CuratedFeedItem[] = [];
      try {
        const res = await fetch(feedUrl, {
          signal:
            typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(8000)
              : undefined,
        });
        if (res.ok) {
          const json = (await res.json()) as {ok?: boolean; items?: CuratedFeedItem[]} | null;
          if (json?.ok && Array.isArray(json.items)) {
            backendItems = json.items.filter(isCleanFeedItem);
          }
        }
      } catch {
        // Fallback to direct Wallhaven client queries below
      }

      let combined = backendItems;
      if (combined.length < 12) {
        const directItems = await fetchDirectWallhavenFallback();
        if (directItems.length > 0) {
          const seen = new Set(combined.map((it) => it.imageUrl));
          const extra = directItems.filter((it) => !seen.has(it.imageUrl));
          combined = [...combined, ...extra];
        }
      }

      if (!active || combined.length === 0) return;
      setFeedItems(combined);
      try {
        localStorage.setItem(WALLPAPER_FEED_CACHE_KEY, JSON.stringify({items: combined}));
      } catch {
        // ignore storage quota errors
      }
    };

    void loadFeed();
    return () => {
      active = false;
    };
  }, []);

  const blockedIdSet = useMemo(
    () => new Set([...firestoreBlockedIds, ...optimisticBlockedIds]),
    [firestoreBlockedIds, optimisticBlockedIds]
  );

  const blockedUrlSet = useMemo(
    () => new Set([...firestoreBlockedUrls, ...optimisticBlockedUrls]),
    [firestoreBlockedUrls, optimisticBlockedUrls]
  );

  const studioItems = useMemo<StudioGalleryItem[]>(() => {
    const items: StudioGalleryItem[] = [];
    const seenUrls = new Set<string>();

    // 0. Approved Ryuxy Community, Sentinel & Monarch Uploads
    for (const upload of communityUploads) {
      const roleLabel =
        upload.uploaderRole === 'monarch'
          ? 'Monarch Curated'
          : upload.uploaderRole === 'sentinel'
            ? 'Sentinel Drop'
            : `@${upload.uploaderName}`;
      const inferredCategory = inferWallpaperMediaCategory({
        id: `community-${upload.id}`,
        title: upload.title,
        subtitle: upload.subtitle || '',
        sourceLabel: roleLabel,
        source: 'community',
        collection: 'community',
        format: upload.format,
        mediaCategory: upload.mediaCategory,
        uploaderName: upload.uploaderName,
      });
      items.push({
        id: `community-${upload.id}`,
        docId: upload.id,
        uid: upload.uid,
        title: upload.title,
        subtitle:
          upload.subtitle ||
          `Shared by ${upload.uploaderName} · ${getAspectLabel(upload.format)}`,
        sourceLabel: roleLabel,
        source: 'community',
        collection: 'community',
        format: upload.format,
        mediaCategory: inferredCategory,
        imageUrl: upload.imageUrl,
        uploaderName: upload.uploaderName,
        uploaderRole: upload.uploaderRole,
        createdAtMs: extractCreatedAtMs(upload.createdAt),
      });
    }

    // 1. Curated Textless Wallhaven Wallpapers & Clean Character PFPs from /api/wallpapers/feed
    for (const entry of feedItems) {
      const url = (entry.imageUrl || '').trim();
      if (!url || url.includes('/crests/') || /#[A-Z0-9]{3,}/i.test(entry.title) || seenUrls.has(url)) {
        continue;
      }
      seenUrls.add(url);
      const inferredCategory = inferWallpaperMediaCategory({
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        sourceLabel: entry.sourceLabel,
        source: 'auto',
        collection: 'anime',
        format: entry.format,
        mediaCategory: entry.mediaCategory,
        externalUrl: entry.externalUrl,
      });
      items.push({
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        sourceLabel: normalizeStudioSourceLabel(entry.sourceLabel),
        source: 'auto',
        collection:
          inferredCategory === 'cinema'
            ? 'cinema'
            : inferredCategory === 'manga'
            ? 'manga'
            : inferredCategory === 'aesthetic'
            ? 'aesthetic'
            : 'anime',
        format: entry.format,
        mediaCategory: inferredCategory,
        imageUrl: url,
        thumbnailUrl: entry.thumbnailUrl,
        externalUrl: entry.externalUrl,
        accentHex: entry.accentHex,
      });
    }

    // 2. Offline-Guaranteed Clean Textless 4K AMOLED 9:16 & 16:9 Studio Backdrops
    for (const theme of THEME_OPTIONS.slice(0, 6)) {
      items.push({
        id: `studio-phone-${theme.id}`,
        title: `${theme.name} Sigil`,
        subtitle: `${theme.subtitle} · 9:16 AMOLED`,
        sourceLabel: '4K AMOLED',
        source: 'studio',
        collection: 'vault',
        format: 'phone',
        mediaCategory: 'aesthetic',
        imageUrl: buildThemeStudioSvgDataUrl({
          bgHex: theme.bgHex,
          accentHex: theme.accentHex,
          secondaryHex: theme.secondaryHex,
          glowHex: theme.glowHex,
          format: 'phone',
        }),
        accentHex: theme.accentHex,
        glowHex: theme.glowHex,
        bgHex: theme.bgHex,
      });
      items.push({
        id: `studio-desktop-${theme.id}`,
        title: `${theme.name} Horizon`,
        subtitle: `${theme.subtitle} · 16:9 AMOLED`,
        sourceLabel: '4K AMOLED',
        source: 'studio',
        collection: 'vault',
        format: 'desktop',
        mediaCategory: 'aesthetic',
        imageUrl: buildThemeStudioSvgDataUrl({
          bgHex: theme.bgHex,
          accentHex: theme.accentHex,
          secondaryHex: theme.secondaryHex,
          glowHex: theme.glowHex,
          format: 'desktop',
        }),
        accentHex: theme.accentHex,
        glowHex: theme.glowHex,
        bgHex: theme.bgHex,
      });
    }

    return items.filter(
      (item) =>
        !item.imageUrl.includes('/crests/') &&
        !isBlockedWallpaperItem(item, blockedIdSet, blockedUrlSet)
    );
  }, [communityUploads, feedItems, blockedIdSet, blockedUrlSet]);

  const filteredItems = useMemo(
    () =>
      filterStudioGalleryItems(studioItems, {
        communityOnly,
        filter: unifiedFilter,
        mediaCategory: mediaCategoryFilter,
        searchQuery,
      }),
    [studioItems, communityOnly, unifiedFilter, mediaCategoryFilter, searchQuery]
  );

  const visibleItems = useMemo(
    () => filteredItems.filter((item) => !brokenIds[item.id]),
    [filteredItems, brokenIds]
  );

  // Reset progressive windowing to 18 items whenever active filters/search change
  useEffect(() => {
    setVisibleCount(18);
  }, [mediaCategoryFilter, unifiedFilter, communityOnly, searchQuery, studioTab]);

  const windowedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount]
  );
  const hasMoreItems = visibleCount < visibleItems.length;

  useEffect(() => {
    if (studioTab !== 'gallery' || !hasMoreItems) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + 18, visibleItems.length));
        }
      },
      {
        root: scrollContainerRef.current,
        rootMargin: '280px 0px',
        threshold: 0.01,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [studioTab, hasMoreItems, visibleItems.length]);

  // Auto-open Artwork Detail Lightbox when opened via ?media=<id>
  useEffect(() => {
    const cleanId = initialMediaId?.trim();
    if (!cleanId) {
      handledDeepLinkRef.current = null;
      return;
    }
    if (handledDeepLinkRef.current === cleanId) return;

    const matchStudio = studioItems.find(
      (it) =>
        it.id === cleanId ||
        it.docId === cleanId ||
        (cleanId.startsWith('community-') && it.docId === cleanId.slice('community-'.length))
    );
    if (matchStudio) {
      handledDeepLinkRef.current = cleanId;
      setStudioTab('gallery');
      setPreviewItem(matchStudio);
      return;
    }

    const matchShared = [...sharedWithMe, ...sharedByMe].find(
      (rec) => rec.mediaId === cleanId || rec.id === cleanId || rec.docId === cleanId
    );
    if (matchShared) {
      handledDeepLinkRef.current = cleanId;
      setStudioTab('shared');
      setPreviewItem({
        id: matchShared.mediaId,
        docId: matchShared.docId,
        title: matchShared.title,
        subtitle: matchShared.subtitle || `Recommended by ${matchShared.senderName}`,
        sourceLabel: matchShared.sourceLabel || `Shared by ${matchShared.senderName}`,
        source: matchShared.docId ? 'community' : 'auto',
        collection: matchShared.docId ? 'community' : 'anime',
        format: matchShared.format,
        imageUrl: matchShared.imageUrl,
        uploaderName: matchShared.uploaderName,
        uploaderRole: matchShared.uploaderRole,
      });
      return;
    }

    const docLookupId = cleanId.startsWith('community-')
      ? cleanId.slice('community-'.length)
      : cleanId;
    if (/^[a-zA-Z0-9_-]{3,128}$/.test(docLookupId)) {
      let active = true;
      void getDoc(doc(db, 'community_wallpapers', docLookupId))
        .then((snap) => {
          if (!active || !snap.exists()) return;
          const parsed = mapDocToCommunityUpload(snap.id, snap.data() as Record<string, unknown>);
          if (!parsed) return;
          handledDeepLinkRef.current = cleanId;
          setStudioTab('gallery');
          setPreviewItem({
            id: `community-${parsed.id}`,
            docId: parsed.id,
            uid: parsed.uid,
            title: parsed.title,
            subtitle:
              parsed.subtitle ||
              `Shared by ${parsed.uploaderName} · ${getAspectLabel(parsed.format)}`,
            sourceLabel:
              parsed.uploaderRole === 'monarch'
                ? 'Monarch Vault'
                : parsed.uploaderRole === 'sentinel'
                ? 'Sentinel Drop'
                : `@${parsed.uploaderName}`,
            source: 'community',
            collection: 'community',
            format: parsed.format,
            mediaCategory: parsed.mediaCategory,
            imageUrl: parsed.imageUrl,
            uploaderName: parsed.uploaderName,
            uploaderRole: parsed.uploaderRole,
            createdAtMs: extractCreatedAtMs(parsed.createdAt),
          });
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }
  }, [initialMediaId, studioItems, sharedWithMe, sharedByMe]);

  const myFriendsList = useMemo<FriendProfile[]>(() => {
    const uidSet = new Set(myFriendUids);
    return friendProfiles.filter(
      (f) => f.uid && f.uid !== user?.uid && uidSet.has(f.uid)
    );
  }, [friendProfiles, myFriendUids, user?.uid]);

  const handleToggleCommunityOnly = () => {
    setCommunityOnly((prev) => !prev);
  };

  const openUploadModal = () => {
    if (!user || user.isAnonymous) {
      requestSignIn('Sign in to upload wallpapers and collector PFPs to the Ryuxy Community Vault.');
      return;
    }
    setUploadError(null);
    if (unifiedFilter === 'pfp' || unifiedFilter === 'phone' || unifiedFilter === 'desktop') {
      setUploadFormat(unifiedFilter);
    }
    if (mediaCategoryFilter !== 'all') {
      setUploadCategory(mediaCategoryFilter);
    }
    setUploadOpen(true);
  };

  const handleSelectUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a PNG, JPG, or WebP image file.');
      return;
    }
    setUploadError(null);
    setCompressingUpload(true);
    try {
      const compressed = await compressImageFileForFirestore(file, uploadFormat);
      setUploadImageUrl(compressed);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process this image file.'
      );
    } finally {
      setCompressingUpload(false);
    }
  };

  const handleSubmitCommunityUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.isAnonymous) {
      requestSignIn('Sign in to submit artwork to the Community Vault.');
      return;
    }
    const cleanTitle = uploadTitle.trim().slice(0, 120);
    const cleanSub = uploadSubtitle.trim().slice(0, 200);
    const cleanImg = uploadImageUrl.trim();

    if (!cleanTitle) {
      setUploadError('Enter a title for your wallpaper or PFP.');
      return;
    }
    const isHttps = /^https:\/\/\S+$/i.test(cleanImg);
    const isData = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(cleanImg);
    if (!isHttps && !isData) {
      setUploadError('Choose an image file or enter a valid HTTPS image URL.');
      return;
    }
    if (cleanImg.length > 450000) {
      setUploadError('Image exceeds size limit. Please pick a smaller image or HTTPS link.');
      return;
    }

    setUploadError(null);
    setSubmittingUpload(true);
    try {
      const docId = `cw_${user.uid.slice(0, 10)}_${Date.now().toString(36)}`;
      const uploaderRole: CommunityWallpaperRole = isOwner
        ? 'monarch'
        : isAdmin
        ? 'sentinel'
        : 'member';
      const uploaderName =
        (currentUserProfile.displayName || user.displayName || 'Collector').trim().slice(0, 80) ||
        'Collector';

      const payload: Record<string, unknown> = {
        id: docId,
        uid: user.uid,
        uploaderName,
        uploaderRole,
        title: cleanTitle,
        format: uploadFormat,
        mediaCategory: uploadCategory,
        imageUrl: cleanImg,
        status: isStaff ? 'approved' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanSub) {
        payload.subtitle = cleanSub;
      }
      if (isStaff) {
        payload.reviewedBy = user.uid;
      }

      try {
        await setDoc(doc(db, 'community_wallpapers', docId), payload);
      } catch (writeErr) {
        const errCode =
          typeof writeErr === 'object' && writeErr !== null && 'code' in writeErr
            ? String((writeErr as {code?: unknown}).code || '')
            : '';
        if (errCode !== 'permission-denied') {
          throw writeErr;
        }
        // Fallback if live Firestore rules haven't deployed mediaCategory yet
        const fallbackPayload = {...payload};
        delete fallbackPayload.mediaCategory;
        if (uploadCategory !== 'anime') {
          const categoryTag =
            uploadCategory === 'cinema'
              ? 'Cinema'
              : uploadCategory === 'manga'
              ? 'Manga'
              : 'Aesthetic';
          const baseSub = typeof fallbackPayload.subtitle === 'string' ? fallbackPayload.subtitle : '';
          if (!new RegExp(`\\b${categoryTag}\\b`, 'i').test(`${cleanTitle} ${baseSub}`)) {
            fallbackPayload.subtitle = (
              baseSub ? `${categoryTag} · ${baseSub}` : `${categoryTag} · ${getAspectLabel(uploadFormat)}`
            ).slice(0, 200);
          }
        }
        await setDoc(doc(db, 'community_wallpapers', docId), fallbackPayload);
      }

      setUploadTitle('');
      setUploadSubtitle('');
      setUploadImageUrl('');
      setUploadOpen(false);
      showToast(
        isStaff
          ? `Published "${cleanTitle}" straight to Community Vault.`
          : `Submitted "${cleanTitle}" for Sentinel / Monarch approval.`,
        'success'
      );
    } catch (err) {
      setUploadError(
        formatFirestoreErrorMessage(err, 'Could not upload right now. Please try again.')
      );
    } finally {
      setSubmittingUpload(false);
    }
  };

  const handleModerateUpload = async (
    item: CommunityWallpaperUpload,
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (!user || !isStaff) return;
    setModeratingId(item.id);
    try {
      await updateDoc(doc(db, 'community_wallpapers', item.id), {
        status: nextStatus,
        reviewedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'approved'
          ? `Approved "${item.title}" for Community Vault.`
          : `Rejected "${item.title}".`,
        'success'
      );
    } catch (err) {
      showToast(formatFirestoreErrorMessage(err, 'Moderation update failed.'), 'info');
    } finally {
      setModeratingId(null);
    }
  };

  const handleDeleteCommunityItem = async (item: StudioGalleryItem) => {
    if (!item.docId || !user) return;
    setDeletingId(item.id);
    try {
      await deleteDoc(doc(db, 'community_wallpapers', item.docId));
      if (previewItem?.id === item.id) {
        setPreviewItem(null);
      }
      showToast(`Removed "${item.title}" from Community Vault.`, 'info');
    } catch (err) {
      showToast(formatFirestoreErrorMessage(err, 'Unable to remove this upload.'), 'info');
    } finally {
      setDeletingId(null);
    }
  };

  const handleMonarchDeleteItem = async (item: StudioGalleryItem) => {
    if (!user || !canDeleteAll) return;
    const blockId = normalizeWallpaperBlockId(item.imageUrl || item.id);
    const normUrl = normalizeWallpaperUrlKey(item.imageUrl);
    const rawUrl = (item.imageUrl || '').trim();

    // Instant 0ms optimistic hide
    setOptimisticBlockedIds((prev) => Array.from(new Set([...prev, blockId, item.id])));
    setOptimisticBlockedUrls((prev) =>
      Array.from(new Set([...prev, ...(normUrl ? [normUrl] : []), ...(rawUrl ? [rawUrl] : [])]))
    );
    if (previewItem?.id === item.id) {
      setPreviewItem(null);
    }
    setDeletingId(item.id);

    let communityBackup: Record<string, unknown> | null = null;
    try {
      if (item.source === 'community' && item.docId) {
        const existingSnap = await getDoc(doc(db, 'community_wallpapers', item.docId));
        if (existingSnap.exists()) {
          communityBackup = existingSnap.data() as Record<string, unknown>;
        }
        await deleteDoc(doc(db, 'community_wallpapers', item.docId));
      }

      await setDoc(doc(db, 'blockedWallpapers', blockId), {
        id: blockId,
        imageUrl: (rawUrl || item.id).slice(0, 450000),
        title: (item.title || 'Wallpaper').slice(0, 140),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      const undoDelete = async () => {
        setOptimisticBlockedIds((prev) => prev.filter((id) => id !== blockId && id !== item.id));
        setOptimisticBlockedUrls((prev) =>
          prev.filter((u) => u !== normUrl && u !== rawUrl)
        );
        try {
          await deleteDoc(doc(db, 'blockedWallpapers', blockId));
          if (item.source === 'community' && item.docId && communityBackup) {
            await setDoc(doc(db, 'community_wallpapers', item.docId), {
              ...communityBackup,
              updatedAt: serverTimestamp(),
            });
          }
          showToast(`Restored "${item.title}".`, 'success');
        } catch (undoErr) {
          showToast(
            formatFirestoreErrorMessage(undoErr, 'Could not undo deletion.'),
            'info'
          );
        }
      };

      showToast(`Deleted "${item.title}".`, 'info', undefined, {
        actionLabel: 'Undo',
        onAction: () => void undoDelete(),
        durationMs: 4000,
      });
    } catch (err) {
      setOptimisticBlockedIds((prev) => prev.filter((id) => id !== blockId && id !== item.id));
      setOptimisticBlockedUrls((prev) =>
        prev.filter((u) => u !== normUrl && u !== rawUrl)
      );
      showToast(formatFirestoreErrorMessage(err, 'Unable to delete this item.'), 'info');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownload = async (item: StudioGalleryItem) => {
    setDownloadingId(item.id);
    try {
      const targetW =
        item.format === 'desktop' ? 1920 : item.format === 'phone' ? 1080 : 1024;
      const targetH =
        item.format === 'desktop' ? 1080 : item.format === 'phone' ? 1920 : 1024;

      if (item.imageUrl.startsWith('data:image/svg+xml')) {
        const pngUrl = await rasterizeImageToPngDataUrl(item.imageUrl, targetW, targetH);
        const blob = await dataUrlToBlob(pngUrl);
        const res = await saveCardBlobToDevice({
          blob,
          fileName: `${sanitizeFilename(item.title)}.png`,
        });
        showToast(
          res.status === 'pictures'
            ? `Saved "${item.title}" to Pictures/Ryuxy.`
            : `Saved "${item.title}" as PNG.`,
          'success'
        );
        return;
      }

      if (item.imageUrl.startsWith('data:image/')) {
        const ext = item.imageUrl.includes('webp')
          ? 'webp'
          : item.imageUrl.includes('png')
          ? 'png'
          : 'jpg';
        const blob = await dataUrlToBlob(item.imageUrl);
        const res = await saveCardBlobToDevice({
          blob,
          fileName: `${sanitizeFilename(item.title)}.${ext}`,
        });
        showToast(
          res.status === 'pictures'
            ? `Saved "${item.title}" to Pictures/Ryuxy.`
            : `Saved "${item.title}".`,
          'success'
        );
        return;
      }

      if (item.imageUrl.startsWith('/')) {
        const response = await fetch(item.imageUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const res = await saveCardBlobToDevice({
          blob,
          fileName: `${sanitizeFilename(item.title)}.png`,
        });
        showToast(
          res.status === 'pictures'
            ? `Saved "${item.title}" to Pictures/Ryuxy.`
            : `Saved "${item.title}".`,
          'success'
        );
        return;
      }

      const response = await fetch(item.imageUrl, {mode: 'cors'});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('Non-image response');
      const ext = blob.type.includes('png')
        ? 'png'
        : blob.type.includes('webp')
        ? 'webp'
        : 'jpg';
      const res = await saveCardBlobToDevice({
        blob,
        fileName: `${sanitizeFilename(item.title)}.${ext}`,
      });
      showToast(
        res.status === 'pictures'
          ? `Saved "${item.title}" to Pictures/Ryuxy.`
          : `Downloaded "${item.title}".`,
        'success'
      );
    } catch {
      const rawTarget = item.externalUrl || item.imageUrl;
      const target = isSafeExternalUrl(rawTarget, false) ? rawTarget : '';
      if (target) {
        const a = document.createElement('a');
        a.href = target;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      showToast(
        target
          ? 'Direct download blocked by source CORS — opened artwork source in a new tab.'
          : 'Direct download is unavailable for this artwork.',
        'info',
        target || undefined
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const openShareSheet = (item: StudioGalleryItem) => {
    setShareItem(item);
    setShareNote('');
    setCopiedShareLink(false);
    setSharedSentFriendUids({});
  };

  const getShareDeepLink = (item: StudioGalleryItem): string => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://ryuxy.app';
    return buildMediaDeepLinkUrl(origin, item.id);
  };

  const handleCopyShareLink = async (item: StudioGalleryItem) => {
    const url = getShareDeepLink(item);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedShareLink(false);
        copyTimerRef.current = null;
      }, 2400);
      showToast(`Copied deep link for "${item.title}".`, 'success');
    } catch {
      showToast('Unable to access clipboard in this browser.', 'info');
    }
  };

  const handleNativeSocialShare = async (item: StudioGalleryItem) => {
    const url = getShareDeepLink(item);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${item.title} · Ryuxy Studio`,
          text: `${item.title} (${getAspectLabel(item.format)}) on Ryuxy`,
          url,
        });
        showToast(`Shared "${item.title}".`, 'success');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyShareLink(item);
  };

  const handleShareWithFriend = async (item: StudioGalleryItem, friend: FriendProfile) => {
    if (!user || user.isAnonymous) {
      requestSignIn('Sign in to recommend wallpapers and PFPs directly to your Ryuxy friends.');
      return;
    }
    if (!friend.uid || friend.uid === user.uid) return;
    if (item.imageUrl.length > 450000) {
      showToast('This artwork payload is too large to send directly.', 'info');
      return;
    }

    setSharingFriendUid(friend.uid);
    try {
      const shareId = `sm_${user.uid.slice(0, 8)}_${friend.uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const senderName =
        (currentUserProfile.displayName || user.displayName || 'Collector').trim().slice(0, 80) ||
        'Collector';
      const recipientName =
        (friend.displayName || friend.username || 'Friend').trim().slice(0, 80) || 'Friend';

      const payload: Record<string, unknown> = {
        id: shareId,
        senderUid: user.uid,
        senderName,
        recipientUid: friend.uid,
        recipientName,
        mediaId: item.id.slice(0, 160),
        title: item.title.slice(0, 120) || 'Artwork',
        format: item.format,
        imageUrl: item.imageUrl,
        createdAt: serverTimestamp(),
      };

      const cleanPhoto = (activeAvatarUrl || currentUserProfile.photoURL || user.photoURL || '').trim();
      if (cleanPhoto && cleanPhoto.length <= 150000) {
        payload.senderPhoto = cleanPhoto;
      }
      if (item.docId && /^[a-zA-Z0-9_-]{3,128}$/.test(item.docId)) {
        payload.docId = item.docId;
      }
      const cleanSub = item.subtitle?.trim().slice(0, 200);
      if (cleanSub) payload.subtitle = cleanSub;
      const cleanSource = item.sourceLabel?.trim().slice(0, 80);
      if (cleanSource) payload.sourceLabel = cleanSource;
      const cleanUploader = item.uploaderName?.trim().slice(0, 80);
      if (cleanUploader) payload.uploaderName = cleanUploader;
      if (item.uploaderRole) payload.uploaderRole = item.uploaderRole;
      const cleanNote = shareNote.trim().slice(0, 240);
      if (cleanNote) payload.note = cleanNote;

      await setDoc(doc(db, 'sharedMedia', shareId), payload);
      setSharedSentFriendUids((prev) => ({...prev, [friend.uid]: true}));
      showToast(`Recommended "${item.title}" to ${recipientName}!`, 'success');
    } catch (err) {
      showToast(
        formatFirestoreErrorMessage(err, 'Could not send recommendation right now.'),
        'info'
      );
    } finally {
      setSharingFriendUid(null);
    }
  };

  const handleRemoveSharedMedia = async (rec: SharedMediaRecord) => {
    if (!user || user.isAnonymous) return;
    setRemovingShareId(rec.id);
    try {
      await deleteDoc(doc(db, 'sharedMedia', rec.id));
      showToast(`Removed "${rec.title}" from Shared.`, 'info');
    } catch (err) {
      showToast(formatFirestoreErrorMessage(err, 'Unable to remove shared item.'), 'info');
    } finally {
      setRemovingShareId(null);
    }
  };

  const openSharedRecordInLightbox = (rec: SharedMediaRecord) => {
    setPreviewItem({
      id: rec.mediaId,
      docId: rec.docId,
      title: rec.title,
      subtitle: rec.subtitle || `Recommended by ${rec.senderName}`,
      sourceLabel: rec.sourceLabel || `Shared by ${rec.senderName}`,
      source: rec.docId ? 'community' : 'auto',
      collection: rec.docId ? 'community' : 'anime',
      format: rec.format,
      imageUrl: rec.imageUrl,
      uploaderName: rec.uploaderName,
      uploaderRole: rec.uploaderRole,
    });
  };

  const handleSetAvatar = async (item: StudioGalleryItem) => {
    setSettingAvatarId(item.id);
    try {
      let avatarPayload = item.imageUrl;
      if (item.imageUrl.startsWith('/') || item.imageUrl.startsWith('data:image/svg+xml')) {
        avatarPayload = await rasterizeImageToPngDataUrl(item.imageUrl, 256, 256);
      }
      await setCustomAvatar(avatarPayload);
      showToast(`Updated your Ryuxy avatar to "${item.title}".`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Sign in to sync your Ryuxy avatar.',
        'info'
      );
    } finally {
      setSettingAvatarId(null);
    }
  };

  const handleMatchTheme = async (item: StudioGalleryItem) => {
    setMatchingThemeId(item.id);
    try {
      if (item.accentHex) {
        updatePreferences({
          theme: 'custom',
          customHex: {
            bgPrimary:
              preferences.bgMode === 'amoled' ? '#000000' : item.bgHex || '#0F1115',
            accentColor: item.accentHex,
            accentGlow: item.glowHex || item.accentHex,
          },
        });
        showToast(`Synced Ryuxy accent theme (${item.accentHex}) to "${item.title}".`, 'success');
        return;
      }

      const hex = await extractDominantHexFromImage(item.imageUrl);
      if (!hex) {
        showToast(
          'Source image blocks pixel sampling — try a Ryuxy Edition card or AniList drop.',
          'info'
        );
        return;
      }
      updatePreferences({
        theme: 'custom',
        customHex: {
          bgPrimary: preferences.bgMode === 'amoled' ? '#000000' : hex.bgPrimary,
          accentColor: hex.accentColor,
          accentGlow: hex.accentGlow,
        },
      });
      showToast(`Synced Ryuxy accent theme (${hex.accentColor}) to "${item.title}".`, 'success');
    } finally {
      setMatchingThemeId(null);
    }
  };

  const communityCount = useMemo(
    () => studioItems.filter((item) => item.source === 'community').length,
    [studioItems]
  );

  return (
    <div
      className="fixed inset-0 z-[55] w-full max-w-[100vw] min-w-0 box-border bg-[var(--rx-bg)] text-[var(--rx-text)] flex flex-col overflow-hidden"
      role="region"
      aria-label="Wallpapers and PFPs Studio"
    >
      {/* Sticky Top Header */}
      <header className="shrink-0 bg-[#090d16] rx-sticky-topbar border-b border-[var(--rx-border)] shadow-sm pt-[max(env(safe-area-inset-top,0px),1rem)] lg:pt-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to previous view"
              className="min-h-[44px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Wallpapers &amp; PFPs
              </h1>
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                4K Backdrops, Collector PFPs &amp; Community Artwork Vault
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openUploadModal}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              <span>Upload</span>
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[var(--rx-accent-text)] shrink-0">
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[110px] sm:max-w-none truncate">{activeTheme.name}</span>
            </span>
          </div>
        </div>

        {/* Studio Mode Switcher */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div
            role="tablist"
            aria-label="Wallpaper Studio Modes"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'gallery'}
              onClick={() => setStudioTab('gallery')}
              className={`relative min-h-[44px] py-2.5 px-3 text-[13.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                studioTab === 'gallery'
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ImageIcon className={`w-4 h-4 shrink-0 ${studioTab === 'gallery' ? 'text-[var(--rx-accent-bright)]' : ''}`} />
              <span>Gallery</span>
              {studioTab === 'gallery' && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--rx-accent)]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'shared'}
              onClick={() => setStudioTab('shared')}
              className={`relative min-h-[44px] py-2.5 px-3 text-[13.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                studioTab === 'shared'
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Inbox className={`w-4 h-4 shrink-0 ${studioTab === 'shared' ? 'text-[var(--rx-accent-bright)]' : ''}`} />
              <span>Shared</span>
              {sharedWithMe.length > 0 && (
                <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-mono tabular-nums leading-none">
                  {sharedWithMe.length}
                </span>
              )}
              {studioTab === 'shared' && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--rx-accent)]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'finder'}
              onClick={() => setStudioTab('finder')}
              className={`relative min-h-[44px] py-2.5 px-3 text-[13.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                studioTab === 'finder'
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className={`w-4 h-4 shrink-0 ${studioTab === 'finder' ? 'text-[var(--rx-accent-bright)]' : ''}`} />
              <span>Finder</span>
              {studioTab === 'finder' && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--rx-accent)]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Workspace Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto"
        style={{paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)'}}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 py-3.5 sm:py-5">
          {studioTab === 'gallery' ? (
            <div className="space-y-3.5">
              {/* Compact Search + Category Pills + Format Filter Strip */}
              <div className="space-y-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter anime, cinema, aesthetic, or uploader..."
                    className="w-full min-h-[42px] rounded-xl bg-[#0D101B] border border-white/10 pl-10 pr-9 text-xs sm:text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Borderless-Feel Horizontal Media Category Pills */}
                <div
                  role="tablist"
                  aria-label="Media category filter"
                  className="flex overflow-x-auto no-scrollbar items-center gap-1.5 pt-0.5 pb-2 border-b border-white/[0.06]"
                >
                  {MEDIA_CATEGORY_CHIPS.map((cat) => {
                    const active = mediaCategoryFilter === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setMediaCategoryFilter(cat.value)}
                        className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 select-none touch-manipulation ${
                          active
                            ? 'rx-pill-cta text-white'
                            : 'bg-[#0D101B]/80 text-[var(--rx-text-muted)] hover:bg-[#14192b] hover:text-white'
                        }`}
                      >
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Single-Row Horizontal Scrollable Format Strip */}
                <div
                  role="toolbar"
                  aria-label="Gallery filters"
                  className="flex overflow-x-auto no-scrollbar gap-2 py-0.5 items-center"
                >
                  <button
                    type="button"
                    aria-pressed={communityOnly}
                    onClick={handleToggleCommunityOnly}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 border select-none touch-manipulation ${
                      communityOnly
                        ? 'bg-gradient-to-r from-amber-500/25 via-rose-500/20 to-violet-500/25 border-amber-400/60 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                        : 'bg-[#0D101B] text-[var(--rx-text-muted)] border-white/10 hover:text-[var(--rx-text)] hover:border-white/25'
                    }`}
                  >
                    <Users
                      className={`w-3.5 h-3.5 shrink-0 ${
                        communityOnly ? 'text-amber-300' : ''
                      }`}
                    />
                    <span>Community Only</span>
                    <span
                      className={`ml-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                        communityOnly
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {communityCount}
                    </span>
                  </button>

                  {UNIFIED_FILTER_CHIPS.map((chip) => {
                    const Icon = chip.icon;
                    const active = unifiedFilter === chip.value;
                    return (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => setUnifiedFilter(chip.value)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border select-none touch-manipulation ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[#0D101B] text-[var(--rx-text-muted)] border-white/10 hover:text-[var(--rx-text)] hover:border-white/25'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>

                {myPendingCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
                    <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      {myPendingCount} upload{myPendingCount > 1 ? 's' : ''} awaiting approval
                    </span>
                  </div>
                )}
              </div>

              {/* Staff Pending Moderation Strip (Monarch & Sentinel only) */}
              {isStaff && pendingUploads.length > 0 && (
                <div className="rounded-2xl bg-[#0B101D] border border-amber-400/35 p-3.5 space-y-2.5 rx-keep-white">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                      <h2 className="font-display text-xs sm:text-sm font-bold text-white">
                        Pending Community Uploads ({pendingUploads.length})
                      </h2>
                    </div>
                    <span className="text-[11px] text-amber-200/80 hidden sm:inline">
                      Approve to publish into Community Vault
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {pendingUploads.map((pending) => (
                      <div
                        key={pending.id}
                        className="rounded-xl bg-[#070911] border border-white/10 p-2.5 flex items-center gap-2.5"
                      >
                        <img
                          src={pending.imageUrl}
                          alt={pending.title}
                          className="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0 bg-black"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">
                            {pending.title}
                          </p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            {getAspectLabel(pending.format)} · by {pending.uploaderName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleModerateUpload(pending, 'approved')}
                            disabled={moderatingId === pending.id}
                            aria-label={`Approve ${pending.title}`}
                            className="min-h-[36px] px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            {moderatingId === pending.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerateUpload(pending, 'rejected')}
                            disabled={moderatingId === pending.id}
                            aria-label={`Reject ${pending.title}`}
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 flex items-center justify-center disabled:opacity-60"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Edge-to-Edge 2-Column Masonry Gallery */}
              {visibleItems.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3.5">
                  {communityOnly ? (
                    <>
                      <Users className="w-9 h-9 text-amber-300 mx-auto" />
                      <div className="space-y-1 max-w-md mx-auto">
                        <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                          No community uploads match right now
                        </h2>
                        <p className="text-xs text-[var(--rx-text-muted)]">
                          Be the first collector to share a wallpaper or PFP in this filter, or switch back to browse all curated studio &amp; anime artwork.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={openUploadModal}
                          className="rx-pill-cta min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>+ Upload</span>
                        </button>
                        {(searchQuery || unifiedFilter !== 'all' || mediaCategoryFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setUnifiedFilter('all');
                              setMediaCategoryFilter('all');
                            }}
                            className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)]"
                          >
                            Reset Filters
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setCommunityOnly(false)}
                          className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                        >
                          Show All Artwork
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-8 h-8 text-[var(--rx-accent-bright)] mx-auto" />
                      <div className="space-y-1">
                        <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                          No matching artwork in this filter
                        </h2>
                        <p className="text-xs text-[var(--rx-text-muted)]">
                          Clear your search or switch to the Finder tab for personalized AI queries.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setUnifiedFilter('all');
                            setMediaCategoryFilter('all');
                            setCommunityOnly(false);
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)]"
                        >
                          Reset Filters
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudioTab('finder')}
                          className="rx-pill-cta min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Open Finder</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
                    {windowedItems.map((item) => {
                      const isAvatarActive = activeAvatarUrl === item.imageUrl;
                      const gridSrc = item.thumbnailUrl || item.imageUrl;

                      return (
                        <article
                          key={item.id}
                          style={{
                            contain: 'layout paint',
                            contentVisibility: 'auto',
                            containIntrinsicSize: '240px 320px',
                          }}
                          className="relative rounded-2xl overflow-hidden bg-[#0D101B] border border-white/10 hover:border-[var(--rx-accent)]/60 transition-colors rx-keep-white select-none"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            aria-label={`Inspect ${item.title}`}
                            className="relative block w-full aspect-[3/4] overflow-hidden bg-[#06080f] text-left focus:outline-none touch-manipulation"
                          >
                            <img
                              src={gridSrc}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onLoad={(e) => {
                                if (gridSrc.startsWith('data:')) return;
                                const img = e.currentTarget;
                                const minDim = item.thumbnailUrl
                                  ? 120
                                  : item.format === 'pfp'
                                    ? 150
                                    : 300;
                                if (
                                  (img.naturalWidth || 0) < minDim ||
                                  (img.naturalHeight || 0) < minDim
                                ) {
                                  setBrokenIds((prev) => ({...prev, [item.id]: true}));
                                }
                              }}
                              onError={() =>
                                setBrokenIds((prev) => ({...prev, [item.id]: true}))
                              }
                              className="w-full h-full object-cover"
                            />

                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

                            <div className="pointer-events-none absolute inset-x-0 top-0 p-2 flex items-center justify-between gap-1.5">
                              <span className="rounded-md bg-black/75 border border-white/15 px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-slate-100">
                                {getAspectLabel(item.format)}
                              </span>
                              {isAvatarActive && (
                                <span className="rounded-md bg-black/75 border border-emerald-400/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-200 inline-flex items-center gap-1">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>PFP</span>
                                </span>
                              )}
                            </div>

                            <div
                              className={`pointer-events-none absolute inset-x-0 bottom-0 p-2.5 space-y-0.5 ${
                                canDeleteAll ? 'pr-24' : 'pr-16'
                              }`}
                            >
                              <h2 className="font-display text-xs sm:text-[13px] font-bold text-white line-clamp-1 drop-shadow">
                                {item.title}
                              </h2>
                              <div className="flex items-center gap-1.5">
                                {item.source === 'community' ? (
                                  renderRoleBadge(item.uploaderRole, item.uploaderName)
                                ) : (
                                  <span className="text-[10px] text-slate-300 truncate">
                                    {item.sourceLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {/* Crisp Overlay Quick Actions (Download, Share & Monarch/Admin Delete) */}
                          <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDownload(item);
                              }}
                              disabled={downloadingId === item.id}
                              aria-label={`Download ${item.title}`}
                              title="Download"
                              className="w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-colors disabled:opacity-60 touch-manipulation"
                            >
                              {downloadingId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openShareSheet(item);
                              }}
                              aria-label={`Share ${item.title}`}
                              title="Share"
                              className="w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-colors touch-manipulation"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>

                            {canDeleteAll && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMonarchDeleteItem(item);
                                }}
                                disabled={deletingId === item.id}
                                aria-label={`Delete ${item.title}`}
                                title="Delete"
                                className="w-8 h-8 rounded-xl bg-black/75 hover:bg-rose-700 border border-rose-400/40 text-rose-200 hover:text-white flex items-center justify-center transition-colors disabled:opacity-60 touch-manipulation"
                              >
                                {deletingId === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {hasMoreItems && (
                    <div
                      ref={loadMoreSentinelRef}
                      className="pt-3 pb-2 flex items-center justify-center"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleCount((prev) => Math.min(prev + 18, visibleItems.length))
                        }
                        className="min-h-[38px] px-4 rounded-xl bg-[#0D101B] hover:bg-[#14192b] border border-white/15 text-xs font-semibold text-slate-200 select-none touch-manipulation transition-colors"
                      >
                        Load More ({visibleItems.length - windowedItems.length} left)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : studioTab === 'shared' ? (
            <div className="space-y-6">
              {!user || user.isAnonymous ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <Inbox className="w-9 h-9 text-[var(--rx-accent-bright)] mx-auto" />
                  <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                    Sign in to view Shared Artwork
                  </h2>
                  <p className="text-xs text-[var(--rx-text-muted)] max-w-md mx-auto">
                    Send and receive wallpapers &amp; collector PFPs directly with your Ryuxy friends.
                  </p>
                  <button
                    type="button"
                    onClick={() => requestSignIn('Sign in with Google to sync shared wallpapers and PFPs with friends.')}
                    className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
                  >
                    Sign In
                  </button>
                </div>
              ) : (
                <>
                  {/* Shared With You */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)]">
                        Shared With You ({sharedWithMe.length})
                      </h2>
                    </div>

                    {sharedWithMe.length === 0 ? (
                      <div className="py-8 px-4 text-center text-xs text-slate-400">
                        No wallpapers or PFPs shared with you yet. When friends recommend art, it appears here.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
                        {sharedWithMe.map((rec) => (
                          <article
                            key={rec.id}
                            className="py-3.5 flex items-center gap-3 rx-keep-white"
                          >
                            <button
                              type="button"
                              onClick={() => openSharedRecordInLightbox(rec)}
                              className="w-20 h-20 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0"
                            >
                              <img
                                src={rec.imageUrl}
                                alt={rec.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <div className="min-w-0 flex-1 space-y-1">
                              <button
                                type="button"
                                onClick={() => openSharedRecordInLightbox(rec)}
                                className="text-left block w-full"
                              >
                                <h3 className="font-display text-xs sm:text-sm font-bold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {rec.title}
                                </h3>
                              </button>
                              <p className="text-[11px] text-slate-400 truncate">
                                From <span className="text-slate-200 font-semibold">{rec.senderName}</span> · {getAspectLabel(rec.format)}
                              </p>
                              {rec.note && (
                                <p className="text-[11px] italic text-amber-200/90 line-clamp-2">
                                  “{rec.note}”
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => openSharedRecordInLightbox(rec)}
                                  className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                                >
                                  View
                                </button>
                                <button
                                  type="button"
                                  disabled={removingShareId === rec.id}
                                  onClick={() => void handleRemoveSharedMedia(rec)}
                                  aria-label={`Remove ${rec.title} from shared`}
                                  className="min-h-[30px] px-2.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Shared By You */}
                  <section className="space-y-3 border-t border-white/[0.06] pt-6">
                    <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)]">
                      Shared By You ({sharedByMe.length})
                    </h2>
                    {sharedByMe.length === 0 ? (
                      <div className="py-8 px-4 text-center text-xs text-slate-400">
                        Use the Share button on any wallpaper or PFP to recommend it to your Ryuxy friends.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
                        {sharedByMe.map((rec) => (
                          <article
                            key={rec.id}
                            className="py-3.5 flex items-center gap-3 rx-keep-white"
                          >
                            <button
                              type="button"
                              onClick={() => openSharedRecordInLightbox(rec)}
                              className="w-20 h-20 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0"
                            >
                              <img
                                src={rec.imageUrl}
                                alt={rec.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <div className="min-w-0 flex-1 space-y-1">
                              <button
                                type="button"
                                onClick={() => openSharedRecordInLightbox(rec)}
                                className="text-left block w-full"
                              >
                                <h3 className="font-display text-xs sm:text-sm font-bold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {rec.title}
                                </h3>
                              </button>
                              <p className="text-[11px] text-slate-400 truncate">
                                To <span className="text-slate-200 font-semibold">{rec.recipientName}</span> · {getAspectLabel(rec.format)}
                              </p>
                              {rec.note && (
                                <p className="text-[11px] italic text-slate-300 line-clamp-2">
                                  “{rec.note}”
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => openSharedRecordInLightbox(rec)}
                                  className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                                >
                                  View
                                </button>
                                <button
                                  type="button"
                                  disabled={removingShareId === rec.id}
                                  onClick={() => void handleRemoveSharedMedia(rec)}
                                  aria-label={`Delete sent share ${rec.title}`}
                                  className="min-h-[30px] px-2.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          ) : (
            <div className="rx-keep-white">
              <WallpaperFinderPanel embeddedInModal />
            </div>
          )}
        </div>
      </div>

      {/* Upload Wallpaper / PFP Modal */}
      {uploadOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingUpload) setUploadOpen(false);
            }}
            className="fixed inset-0 z-[115] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Upload Community Wallpaper or PFP"
          >
            <form
              onSubmit={(e) => void handleSubmitCommunityUpload(e)}
              className="w-full max-w-lg rounded-3xl bg-[#0D101B] border border-white/15 p-5 sm:p-6 space-y-4 my-auto rx-keep-white"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded-md mb-1.5">
                    <Users className="w-3 h-3 text-amber-300" />
                    <span>
                      {isStaff ? 'Instant Staff Publish' : 'Community Vault Submission'}
                    </span>
                  </span>
                  <h2 className="font-display text-lg font-bold text-white">
                    Upload Wallpaper or PFP
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isStaff
                      ? 'Monarch & Sentinel uploads appear immediately in Community Only.'
                      : 'Submissions go to Sentinel & Monarch review before appearing in Community Only.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  disabled={submittingUpload}
                  aria-label="Close upload modal"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Format picker */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-200">
                  Artwork Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {value: 'phone', label: 'Phone 9:16', icon: Smartphone},
                      {value: 'desktop', label: 'Desktop 16:9', icon: Monitor},
                      {value: 'pfp', label: 'PFP 1:1', icon: UserCheck},
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = uploadFormat === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setUploadFormat(opt.value)}
                        className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[#070911] border-white/12 text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Media Category selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-200">
                  Category
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {UPLOAD_CATEGORY_OPTIONS.map((opt) => {
                    const active = uploadCategory === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setUploadCategory(opt.value)}
                        className={`min-h-[36px] px-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.98] border ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[#070911] border-white/12 text-slate-300 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="cw-title" className="block text-xs font-semibold text-slate-200">
                    Title
                  </label>
                  <input
                    id="cw-title"
                    type="text"
                    required
                    maxLength={120}
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="e.g. Sung Jin-Woo Abyssal Shadow"
                    className="w-full min-h-[42px] rounded-xl bg-[#070911] border border-white/15 px-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="cw-sub" className="block text-xs font-semibold text-slate-200">
                    Series / Vibe <span className="text-slate-500 font-normal">(optional)</span>
                  </label>
                  <input
                    id="cw-sub"
                    type="text"
                    maxLength={200}
                    value={uploadSubtitle}
                    onChange={(e) => setUploadSubtitle(e.target.value)}
                    placeholder="e.g. Solo Leveling · Dark AMOLED"
                    className="w-full min-h-[42px] rounded-xl bg-[#070911] border border-white/15 px-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              </div>

              {/* Image file or HTTPS URL */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-200">
                    Artwork Image
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleSelectUploadFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={compressingUpload}
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/16 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {compressingUpload ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                    )}
                    <span>{compressingUpload ? 'Optimizing...' : 'Choose File'}</span>
                  </button>
                </div>

                <input
                  type="url"
                  value={uploadImageUrl.startsWith('data:') ? '' : uploadImageUrl}
                  onChange={(e) => setUploadImageUrl(e.target.value)}
                  placeholder="Or paste an https:// image URL..."
                  className="w-full min-h-[42px] rounded-xl bg-[#070911] border border-white/15 px-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />

                {resolvingShareUrl && (
                  <div className="rounded-xl bg-[#070911] border border-white/10 px-3 py-2.5 flex items-center gap-2.5 text-xs text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--rx-accent-bright)] shrink-0" />
                    <span>Resolving shared artwork preview…</span>
                  </div>
                )}

                {uploadImageUrl && (
                  <div className="rounded-xl bg-[#070911] border border-white/10 p-2.5 flex items-center gap-3">
                    <img
                      src={uploadImageUrl}
                      alt="Upload preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-white/10 bg-black shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-emerald-300">
                        {uploadImageUrl.startsWith('data:')
                          ? 'Image optimized & ready'
                          : 'HTTPS artwork link ready'}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {uploadImageUrl.startsWith('data:')
                          ? `${Math.round(uploadImageUrl.length / 1024)} KB encoded payload`
                          : uploadImageUrl}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadImageUrl('')}
                      aria-label="Clear selected artwork"
                      className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 flex items-center justify-center shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {uploadError && (
                <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-400/30 rounded-xl px-3 py-2">
                  {uploadError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  disabled={submittingUpload}
                  className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUpload || compressingUpload}
                  className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {submittingUpload ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{isStaff ? 'Publish Now' : 'Submit to Vault'}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Full-Screen Artwork Detail Lightbox */}
      {previewItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewItem(null);
            }}
            className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={previewItem.title}
          >
            <div className="w-full max-w-3xl rounded-3xl bg-[#0D101B] border border-white/15 p-4 sm:p-6 space-y-4 my-auto rx-keep-white">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block text-[11px] font-mono font-semibold text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md">
                      {getAspectLabel(previewItem.format)} · {previewItem.sourceLabel}
                    </span>
                    {previewItem.source === 'community' &&
                      renderRoleBadge(previewItem.uploaderRole, previewItem.uploaderName)}
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    {previewItem.title}
                  </h2>
                  <p className="text-xs text-slate-400">{previewItem.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="Close artwork detail view"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#06080f] border border-white/10 overflow-hidden flex items-center justify-center max-h-[58vh] p-2">
                {!brokenIds[previewItem.id] ? (
                  <img
                    src={previewItem.imageUrl}
                    alt={previewItem.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenIds((prev) => ({...prev, [previewItem.id]: true}))
                    }
                    className="max-h-[54vh] w-auto max-w-full rounded-xl object-contain"
                  />
                ) : (
                  <div className="py-16 px-6 text-center space-y-2">
                    <Sparkles className="w-8 h-8 text-amber-300 mx-auto" />
                    <p className="text-sm font-semibold text-white">{previewItem.title}</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => void handleDownload(previewItem)}
                  disabled={downloadingId === previewItem.id}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {downloadingId === previewItem.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Download to Gallery</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSetAvatar(previewItem)}
                  disabled={settingAvatarId === previewItem.id}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-secondary)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {settingAvatarId === previewItem.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                  <span>Set as Profile PFP</span>
                </button>

                <button
                  type="button"
                  onClick={() => openShareSheet(previewItem)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Share2 className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Share</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleMatchTheme(previewItem)}
                  disabled={matchingThemeId === previewItem.id}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {matchingThemeId === previewItem.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Palette className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  )}
                  <span>Match Theme</span>
                </button>

                {canDeleteAll ? (
                  <button
                    type="button"
                    onClick={() => void handleMonarchDeleteItem(previewItem)}
                    disabled={deletingId === previewItem.id}
                    className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/18 hover:bg-rose-500/30 border border-rose-400/45 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {deletingId === previewItem.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    <span>Delete</span>
                  </button>
                ) : (
                  previewItem.source === 'community' &&
                  Boolean(previewItem.docId) &&
                  Boolean(user && (isStaff || previewItem.uid === user.uid)) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCommunityItem(previewItem)}
                      disabled={deletingId === previewItem.id}
                      className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {deletingId === previewItem.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                      <span>Remove</span>
                    </button>
                  )
                )}

                {previewItem.externalUrl && isSafeExternalUrl(previewItem.externalUrl, false) && (
                  <a
                    href={previewItem.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Share Sheet Modal (Social Share, Copy Deep Link, Recommend to Ryuxy Friends) */}
      {shareItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareItem(null);
            }}
            className="fixed inset-0 z-[118] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`Share ${shareItem.title}`}
          >
            <div className="w-full max-w-md rounded-3xl bg-[#0D101B] border border-white/15 p-5 space-y-4 my-auto rx-keep-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={shareItem.imageUrl}
                    alt={shareItem.title}
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0 bg-black"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-white truncate">
                      Share Artwork
                    </h2>
                    <p className="text-xs text-slate-400 truncate">
                      {shareItem.title} · {getAspectLabel(shareItem.format)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShareItem(null)}
                  aria-label="Close share sheet"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleNativeSocialShare(shareItem)}
                  className="rx-pill-cta min-h-[42px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share to Social</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink(shareItem)}
                  className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                >
                  {copiedShareLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                  )}
                  <span>{copiedShareLink ? 'Link Copied' : 'Copy Link'}</span>
                </button>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                    <span>Recommend to Ryuxy Friends</span>
                  </span>
                  {myFriendsList.length > 0 && (
                    <span className="text-[11px] font-mono text-slate-400">
                      {myFriendsList.length} friend{myFriendsList.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                {myFriendsList.length > 0 && (
                  <input
                    type="text"
                    maxLength={240}
                    value={shareNote}
                    onChange={(e) => setShareNote(e.target.value)}
                    placeholder="Add a short note (optional)..."
                    className="w-full min-h-[38px] rounded-xl bg-[#070911] border border-white/12 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                )}

                {!user || user.isAnonymous ? (
                  <p className="text-xs text-slate-400">
                    Sign in with Google to send artwork directly to your friends.
                  </p>
                ) : myFriendsList.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Add friends in the Friends tab to send wallpaper and PFP recommendations in-app.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                    {myFriendsList.map((friend) => {
                      const friendName = friend.displayName || friend.username || 'Collector';
                      const rankLabel =
                        friend.rankTitle ||
                        (typeof friend.level === 'number' ? `Lv. ${friend.level}` : 'Collector');
                      const sent = Boolean(sharedSentFriendUids[friend.uid]);
                      const sending = sharingFriendUid === friend.uid;
                      return (
                        <div
                          key={friend.uid}
                          className="rounded-xl bg-[#070911] border border-white/10 px-2.5 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {friend.avatar || friend.photoURL ? (
                              <img
                                src={friend.avatar || friend.photoURL}
                                alt={friendName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold text-white shrink-0">
                                {friendName.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {friendName}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {rankLabel}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={sending || sent}
                            onClick={() => void handleShareWithFriend(shareItem, friend)}
                            className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                              sent
                                ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                                : 'bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/45 text-[var(--rx-accent-text)]'
                            }`}
                          >
                            {sending ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : sent ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>{sent ? 'Sent' : 'Send'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Studio Toast */}
      {toast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-[120] rounded-2xl bg-[#0D101B] border border-[var(--rx-accent)]/60 p-3.5 shadow-2xl flex items-center justify-between gap-3 rx-keep-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles
                className={`w-4 h-4 shrink-0 ${
                  toast.tone === 'success' ? 'text-emerald-400' : 'text-[var(--rx-secondary)]'
                }`}
              />
              <span className="text-xs text-slate-100 leading-snug">{toast.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-bold whitespace-nowrap transition-colors"
                >
                  {toast.actionLabel}
                </button>
              )}
              {toast.fallbackUrl && isSafeExternalUrl(toast.fallbackUrl, false) && (
                <a
                  href={toast.fallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
