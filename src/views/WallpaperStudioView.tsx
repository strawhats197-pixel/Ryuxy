import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  Palette,
  Plus,
  Search,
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
import {db, formatFirestoreErrorMessage} from '../lib/firebase';
import {
  fetchTrendingAnime,
  getPreferredTitle,
  isMangaMedia,
} from '../services/anilist';
import {
  extractDominantHexFromImage,
  getThemeMeta,
  THEME_OPTIONS,
} from '../services/appMeta';
import {
  AnimeMedia,
  CommunityWallpaperRole,
  CommunityWallpaperStatus,
  CommunityWallpaperUpload,
  WallpaperFormat,
} from '../types/anime';

export type WallpaperStudioTab = 'gallery' | 'finder';
type GalleryFormatFilter = 'all' | 'wallpapers' | WallpaperFormat;
type GalleryCollectionFilter = 'all' | 'vault' | 'anime' | 'crests';
type GalleryItemSource = 'community' | 'auto' | 'studio';

export interface WallpaperStudioViewProps {
  onBack: () => void;
  initialTab?: WallpaperStudioTab;
}

interface StudioGalleryItem {
  id: string;
  docId?: string;
  uid?: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  source: GalleryItemSource;
  collection: Exclude<GalleryCollectionFilter, 'all'> | 'community';
  format: WallpaperFormat;
  imageUrl: string;
  externalUrl?: string;
  accentHex?: string;
  glowHex?: string;
  bgHex?: string;
  uploaderName?: string;
  uploaderRole?: CommunityWallpaperRole;
  createdAtMs?: number;
}

interface StudioToast {
  id: number;
  text: string;
  tone: 'success' | 'info';
  fallbackUrl?: string;
}

const FORMAT_OPTIONS: {
  value: GalleryFormatFilter;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {value: 'all', label: 'All', icon: Layers},
  {value: 'wallpapers', label: 'Wallpapers', icon: ImageIcon},
  {value: 'pfp', label: 'PFPs', icon: UserCheck},
  {value: 'phone', label: 'Phone 9:16', icon: Smartphone},
  {value: 'desktop', label: 'Desktop 16:9', icon: Monitor},
];

const COLLECTION_OPTIONS: {
  value: GalleryCollectionFilter;
  label: string;
}[] = [
  {value: 'all', label: 'All Studio'},
  {value: 'vault', label: 'My Vault'},
  {value: 'anime', label: 'Anime Drops'},
  {value: 'crests', label: 'Ryuxy Crests'},
];

const CREST_GALLERY_SEEDS: {
  slug: string;
  title: string;
  subtitle: string;
  accentHex: string;
  glowHex: string;
}[] = [
  {
    slug: 'monarch',
    title: 'Sovereign Monarch Crest',
    subtitle: '24K Gold & Crimson Sovereign PFP',
    accentHex: '#E11D48',
    glowHex: '#FBBF24',
  },
  {
    slug: 'sentinel',
    title: 'Obsidian Sentinel Crest',
    subtitle: 'Aegis Sovereign Guardian PFP',
    accentHex: '#06B6D4',
    glowHex: '#A855F7',
  },
  {
    slug: 'transcendent',
    title: 'Transcendent Astral Emblem',
    subtitle: 'Apex Gold Astrolabe PFP',
    accentHex: '#FBBF24',
    glowHex: '#FEF08A',
  },
  {
    slug: 'celestial',
    title: 'Celestial Zenith Crest',
    subtitle: 'Astral Sapphire Astrolabe PFP',
    accentHex: '#38BDF8',
    glowHex: '#93C5FD',
  },
  {
    slug: 'eclipse',
    title: 'Eclipse Singularity Crest',
    subtitle: 'Limitless Amethyst Astrolabe PFP',
    accentHex: '#8B5CF6',
    glowHex: '#C084FC',
  },
  {
    slug: 'nova',
    title: 'Crimson Nova Crest',
    subtitle: 'Starburst Rose-Gold PFP',
    accentHex: '#E11D48',
    glowHex: '#FB7185',
  },
  {
    slug: 'flame',
    title: 'Vermilion Flame Crest',
    subtitle: 'Blazing Amber Astrolabe PFP',
    accentHex: '#F97316',
    glowHex: '#FDBA74',
  },
  {
    slug: 'ember',
    title: 'Molten Ember Crest',
    subtitle: 'Solar Forge Astrolabe PFP',
    accentHex: '#FB923C',
    glowHex: '#FDE047',
  },
  {
    slug: 'spark',
    title: 'Starlight Spark Crest',
    subtitle: 'Platinum Obsidian Astrolabe PFP',
    accentHex: '#94A3B8',
    glowHex: '#E2E8F0',
  },
];

function buildThemeStudioSvgDataUrl(opts: {
  title: string;
  subtitle: string;
  bgHex: string;
  accentHex: string;
  secondaryHex: string;
  glowHex: string;
  format: 'phone' | 'desktop';
}): string {
  const width = opts.format === 'desktop' ? 1600 : 900;
  const height = opts.format === 'desktop' ? 900 : 1600;
  const cx = width / 2;
  const cy = height / 2;
  const r1 = Math.min(width, height) * 0.34;
  const r2 = Math.min(width, height) * 0.24;
  const r3 = Math.min(width, height) * 0.14;
  const escapedTitle = opts.title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const escapedSub = opts.subtitle
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="gBg" cx="50%" cy="42%" r="72%">
      <stop offset="0%" stop-color="${opts.accentHex}" stop-opacity="0.34"/>
      <stop offset="42%" stop-color="${opts.secondaryHex}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${opts.bgHex}" stop-opacity="1"/>
    </radialGradient>
    <linearGradient id="gBlade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${opts.glowHex}" stop-opacity="0.95"/>
      <stop offset="50%" stop-color="${opts.accentHex}" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="${opts.secondaryHex}" stop-opacity="0.85"/>
    </linearGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="16" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="${opts.bgHex}"/>
  <rect width="${width}" height="${height}" fill="url(#gBg)"/>
  <g opacity="0.22" stroke="${opts.glowHex}" stroke-width="1.5" fill="none">
    <circle cx="${cx}" cy="${cy}" r="${r1 * 1.18}" stroke-dasharray="10 14"/>
    <circle cx="${cx}" cy="${cy}" r="${r1}" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="${r2}" stroke-dasharray="4 10"/>
    <circle cx="${cx}" cy="${cy}" r="${r3}"/>
  </g>
  <g filter="url(#glow)">
    <polygon points="${cx},${cy - r1 * 0.88} ${cx + r3 * 0.48},${cy - r3 * 0.48} ${cx + r1 * 0.88},${cy} ${cx + r3 * 0.48},${cy + r3 * 0.48} ${cx},${cy + r1 * 0.88} ${cx - r3 * 0.48},${cy + r3 * 0.48} ${cx - r1 * 0.88},${cy} ${cx - r3 * 0.48},${cy - r3 * 0.48}" fill="none" stroke="url(#gBlade)" stroke-width="4.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r3 * 0.55}" fill="${opts.bgHex}" stroke="${opts.glowHex}" stroke-width="3.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r3 * 0.18}" fill="${opts.glowHex}"/>
  </g>
  <g fill="#F8FAFC" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif">
    <text x="${cx}" y="${height - Math.round(height * 0.1)}" font-size="${opts.format === 'desktop' ? 34 : 38}" font-weight="700" letter-spacing="4">${escapedTitle.toUpperCase()}</text>
    <text x="${cx}" y="${height - Math.round(height * 0.065)}" font-size="${opts.format === 'desktop' ? 18 : 22}" fill="${opts.glowHex}" opacity="0.86" letter-spacing="2">${escapedSub}</text>
  </g>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function readCachedHomeTrendingSync(): AnimeMedia[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem('ryuxy_home_swr_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as {trending?: AnimeMedia[]};
    return Array.isArray(parsed?.trending) ? parsed.trending : [];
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

function getPreviewContainerClass(format: WallpaperFormat): string {
  if (format === 'pfp') return 'w-full max-w-[220px] aspect-square mx-auto';
  if (format === 'desktop') return 'w-full aspect-video';
  return 'w-full max-w-[180px] aspect-[9/16] mx-auto';
}

function getAspectLabel(format: WallpaperFormat): string {
  if (format === 'pfp') return '1:1 PFP';
  if (format === 'phone') return '9:16 Phone';
  return '16:9 Desktop';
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

  if (!imageUrl || !title || !uid) return null;

  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    uid,
    uploaderName,
    uploaderRole,
    title,
    subtitle: typeof data.subtitle === 'string' ? data.subtitle.trim() : undefined,
    format,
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
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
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
}) => {
  const {
    user,
    currentUserProfile,
    isOwner,
    isAdmin,
    isStaff,
    requestSignIn,
    watchlistArray,
    preferences,
    activeAvatarUrl,
    setCustomAvatar,
    updatePreferences,
  } = useVault();

  const [studioTab, setStudioTab] = useState<WallpaperStudioTab>(initialTab);
  const [formatFilter, setFormatFilter] = useState<GalleryFormatFilter>('all');
  const [collectionFilter, setCollectionFilter] = useState<GalleryCollectionFilter>('all');
  const [communityOnly, setCommunityOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [trendingMedia, setTrendingMedia] = useState<AnimeMedia[]>(() =>
    readCachedHomeTrendingSync()
  );
  const [communityUploads, setCommunityUploads] = useState<CommunityWallpaperUpload[]>([]);
  const [pendingUploads, setPendingUploads] = useState<CommunityWallpaperUpload[]>([]);
  const [myPendingCount, setMyPendingCount] = useState(0);

  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<StudioGalleryItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [settingAvatarId, setSettingAvatarId] = useState<string | null>(null);
  const [matchingThemeId, setMatchingThemeId] = useState<string | null>(null);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<StudioToast | null>(null);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubtitle, setUploadSubtitle] = useState('');
  const [uploadFormat, setUploadFormat] = useState<WallpaperFormat>('phone');
  const [uploadImageUrl, setUploadImageUrl] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [compressingUpload, setCompressingUpload] = useState(false);
  const [submittingUpload, setSubmittingUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTheme = getThemeMeta(preferences.theme);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'info' = 'info', fallbackUrl?: string) => {
      const id = Date.now();
      setToast({id, text, tone, fallbackUrl});
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4800);
    },
    []
  );

  useEffect(() => {
    setStudioTab(initialTab);
  }, [initialTab]);

  // Escape closes modals before returning back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (uploadOpen) {
        setUploadOpen(false);
      } else if (previewItem) {
        setPreviewItem(null);
      } else {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, previewItem, uploadOpen]);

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

  // Non-blocking background refresh of trending anime banners & covers
  useEffect(() => {
    let active = true;
    fetchTrendingAnime(1, 14)
      .then((items) => {
        if (active && Array.isArray(items) && items.length > 0) {
          setTrendingMedia(items);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const studioItems = useMemo<StudioGalleryItem[]>(() => {
    const items: StudioGalleryItem[] = [];
    const seenUrls = new Set<string>();

    // 0. Approved Ryuxy Community, Sentinel & Monarch Uploads
    for (const upload of communityUploads) {
      const roleLabel =
        upload.uploaderRole === 'monarch'
          ? 'Monarch Vault'
          : upload.uploaderRole === 'sentinel'
          ? 'Sentinel Drop'
          : `@${upload.uploaderName}`;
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
        imageUrl: upload.imageUrl,
        uploaderName: upload.uploaderName,
        uploaderRole: upload.uploaderRole,
        createdAtMs: extractCreatedAtMs(upload.createdAt),
      });
    }

    // 1. User's Watchlist Library Artwork (Immediate, Zero Network Wait)
    const prioritizedVault = [
      ...watchlistArray.filter((e) => e.status === 'watching'),
      ...watchlistArray.filter((e) => e.mustWatch || (e.rating ?? 0) >= 8),
      ...watchlistArray,
    ];
    for (const entry of prioritizedVault) {
      if (isMangaMedia({type: entry.mediaType, format: entry.format})) continue;
      const cover = entry.coverImage?.trim();
      if (!cover || seenUrls.has(`vault-${cover}`)) continue;
      seenUrls.add(`vault-${cover}`);
      items.push({
        id: `vault-phone-${entry.anilistId}`,
        title: entry.title,
        subtitle:
          entry.status === 'watching'
            ? 'Currently Watching · Lockscreen Crop'
            : 'Saved Vault Series · Key Visual',
        sourceLabel: 'My Vault',
        source: 'auto',
        collection: 'vault',
        format: 'phone',
        imageUrl: cover,
        externalUrl: `https://anilist.co/anime/${entry.anilistId}`,
      });
      if (items.filter((i) => i.collection === 'vault').length < 8) {
        items.push({
          id: `vault-pfp-${entry.anilistId}`,
          title: `${entry.title} Avatar`,
          subtitle: '1:1 Square Collector PFP Crop',
          sourceLabel: 'My Vault',
          source: 'auto',
          collection: 'vault',
          format: 'pfp',
          imageUrl: cover,
          externalUrl: `https://anilist.co/anime/${entry.anilistId}`,
        });
      }
      if (items.filter((i) => i.collection === 'vault').length >= 16) break;
    }

    // 2. Live/Cached Trending Anime Key Visuals & Widescreen Banners
    for (const media of trendingMedia.slice(0, 14)) {
      const title = getPreferredTitle(media.title);
      const banner = media.bannerImage?.trim();
      const cover = (media.coverImage?.extraLarge || media.coverImage?.large || '').trim();
      const aniUrl = `https://anilist.co/anime/${media.id}`;

      if (banner && !seenUrls.has(banner)) {
        seenUrls.add(banner);
        items.push({
          id: `anime-desktop-${media.id}`,
          title,
          subtitle: `${media.genres.slice(0, 2).join(' · ') || 'Trending Anime'} · 16:9 Backdrop`,
          sourceLabel: 'AniList Backdrop',
          source: 'auto',
          collection: 'anime',
          format: 'desktop',
          imageUrl: banner,
          externalUrl: aniUrl,
          accentHex: media.coverImage?.color || undefined,
        });
      }
      if (cover && !seenUrls.has(`anime-cover-${cover}`)) {
        seenUrls.add(`anime-cover-${cover}`);
        items.push({
          id: `anime-phone-${media.id}`,
          title,
          subtitle: `${media.format?.replace('_', ' ') || 'TV'} Key Visual`,
          sourceLabel: 'AniList Visual',
          source: 'auto',
          collection: 'anime',
          format: 'phone',
          imageUrl: cover,
          externalUrl: aniUrl,
          accentHex: media.coverImage?.color || undefined,
        });
      }
    }

    // 3. Offline-Guaranteed Ryuxy Astral Crests (1:1 PFPs)
    for (const crest of CREST_GALLERY_SEEDS) {
      items.push({
        id: `crest-pfp-${crest.slug}`,
        title: crest.title,
        subtitle: crest.subtitle,
        sourceLabel: 'Ryuxy Crest',
        source: 'studio',
        collection: 'crests',
        format: 'pfp',
        imageUrl: `/crests/${crest.slug}.png`,
        accentHex: crest.accentHex,
        glowHex: crest.glowHex,
        bgHex: '#000000',
      });
    }

    // 4. Offline-Guaranteed Theme Edition 9:16 & 16:9 Studio Backdrops
    for (const theme of THEME_OPTIONS.slice(0, 6)) {
      items.push({
        id: `studio-phone-${theme.id}`,
        title: `${theme.name} Sigil`,
        subtitle: `${theme.subtitle} · 9:16 Edition`,
        sourceLabel: 'Ryuxy Edition',
        source: 'studio',
        collection: 'crests',
        format: 'phone',
        imageUrl: buildThemeStudioSvgDataUrl({
          title: theme.name,
          subtitle: theme.subtitle,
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
        subtitle: `${theme.subtitle} · 16:9 Edition`,
        sourceLabel: 'Ryuxy Edition',
        source: 'studio',
        collection: 'crests',
        format: 'desktop',
        imageUrl: buildThemeStudioSvgDataUrl({
          title: theme.name,
          subtitle: theme.subtitle,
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

    return items;
  }, [communityUploads, watchlistArray, trendingMedia]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studioItems.filter((item) => {
      if (communityOnly && item.source !== 'community') return false;
      if (formatFilter === 'wallpapers') {
        if (item.format !== 'phone' && item.format !== 'desktop') return false;
      } else if (formatFilter !== 'all' && item.format !== formatFilter) {
        return false;
      }
      if (!communityOnly && collectionFilter !== 'all' && item.collection !== collectionFilter) {
        return false;
      }
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.subtitle.toLowerCase().includes(q) &&
        !item.sourceLabel.toLowerCase().includes(q) &&
        !(item.uploaderName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [studioItems, communityOnly, formatFilter, collectionFilter, searchQuery]);

  const handleToggleCommunityOnly = () => {
    setCommunityOnly((prev) => {
      const next = !prev;
      if (next) {
        setCollectionFilter('all');
      }
      return next;
    });
  };

  const openUploadModal = () => {
    if (!user || user.isAnonymous) {
      requestSignIn('Sign in to upload wallpapers and collector PFPs to the Ryuxy Community Vault.');
      return;
    }
    setUploadError(null);
    if (formatFilter === 'pfp' || formatFilter === 'phone' || formatFilter === 'desktop') {
      setUploadFormat(formatFilter);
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

      await setDoc(doc(db, 'community_wallpapers', docId), payload);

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

  const triggerDownloadUrl = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
        triggerDownloadUrl(pngUrl, `${sanitizeFilename(item.title)}.png`);
        showToast(`Saved "${item.title}" as PNG.`, 'success');
        return;
      }

      if (item.imageUrl.startsWith('data:image/')) {
        const ext = item.imageUrl.includes('webp')
          ? 'webp'
          : item.imageUrl.includes('png')
          ? 'png'
          : 'jpg';
        triggerDownloadUrl(item.imageUrl, `${sanitizeFilename(item.title)}.${ext}`);
        showToast(`Saved "${item.title}".`, 'success');
        return;
      }

      if (item.imageUrl.startsWith('/')) {
        triggerDownloadUrl(item.imageUrl, `${sanitizeFilename(item.title)}.png`);
        showToast(`Saved "${item.title}".`, 'success');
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
      const blobUrl = URL.createObjectURL(blob);
      triggerDownloadUrl(blobUrl, `${sanitizeFilename(item.title)}.${ext}`);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      showToast(`Downloaded "${item.title}".`, 'success');
    } catch {
      const target = item.externalUrl || item.imageUrl;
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
        'Direct download blocked by source CORS — opened artwork source in a new tab.',
        'info',
        target
      );
    } finally {
      setDownloadingId(null);
    }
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
      className="fixed inset-0 z-[55] bg-[var(--rx-bg)] text-[var(--rx-text)] flex flex-col overflow-hidden"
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
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-2.5">
          <div
            role="tablist"
            aria-label="Wallpaper Studio Modes"
            className="inline-flex w-full sm:w-auto items-center rounded-2xl bg-[#05070d] border border-white/10 p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'gallery'}
              onClick={() => setStudioTab('gallery')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                studioTab === 'gallery'
                  ? 'rx-pill-cta text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Wallpapers &amp; PFPs</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'finder'}
              onClick={() => setStudioTab('finder')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                studioTab === 'finder'
                  ? 'rx-pill-cta text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Wallpaper &amp; PFP Finder</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Workspace Body */}
      <div
        className="flex-1 overflow-y-auto"
        style={{paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)'}}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
          {studioTab === 'gallery' ? (
            <div className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="rx-glass-card rounded-2xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter anime, crest, or uploader..."
                      className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] pl-10 pr-9 text-xs sm:text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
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

                  {!communityOnly && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {COLLECTION_OPTIONS.map((opt) => {
                        const active = collectionFilter === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setCollectionFilter(opt.value)}
                            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-slate-950'
                                : 'bg-[var(--rx-bg)] text-[var(--rx-text-muted)] border border-[var(--rx-border)] hover:text-[var(--rx-text)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Format Filter Chips + Community Only Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {FORMAT_OPTIONS.map((chip) => {
                      const Icon = chip.icon;
                      const active = formatFilter === chip.value;
                      return (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() => setFormatFilter(chip.value)}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            active
                              ? 'rx-pill-cta text-white'
                              : 'bg-[var(--rx-bg)] text-[var(--rx-text-muted)] border border-[var(--rx-border)] hover:text-[var(--rx-text)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{chip.label}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      aria-pressed={communityOnly}
                      onClick={handleToggleCommunityOnly}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap border ${
                        communityOnly
                          ? 'bg-gradient-to-r from-amber-500/25 via-rose-500/20 to-violet-500/25 border-amber-400/60 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.22)]'
                          : 'bg-[var(--rx-bg)] text-[var(--rx-text-muted)] border-[var(--rx-border)] hover:text-[var(--rx-text)] hover:border-white/25'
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
                  </div>

                  {myPendingCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
                      <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        {myPendingCount} upload{myPendingCount > 1 ? 's' : ''} awaiting approval
                      </span>
                    </span>
                  )}
                </div>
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
                    <span className="text-[11px] text-amber-200/80">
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

              {/* Gallery Grid / Empty States */}
              {filteredItems.length === 0 ? (
                <div className="rx-glass-card rounded-2xl p-8 text-center space-y-3.5">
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
                        {(searchQuery || formatFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setFormatFilter('all');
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
                          Clear your search or switch to the Wallpaper &amp; PFP Finder tab for personalized AI queries.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setFormatFilter('all');
                            setCollectionFilter('all');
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredItems.map((item) => {
                    const isBroken = Boolean(brokenIds[item.id]);
                    const isAvatarActive = activeAvatarUrl === item.imageUrl;
                    const canDelete =
                      item.source === 'community' &&
                      Boolean(item.docId) &&
                      Boolean(user && (isStaff || item.uid === user.uid));

                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl bg-[#0D101B] border border-white/10 hover:border-[var(--rx-accent)]/50 p-3.5 flex flex-col justify-between gap-3 transition-colors rx-keep-white"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-mono font-semibold text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md">
                              {getAspectLabel(item.format)}
                            </span>
                            {item.source === 'community' ? (
                              renderRoleBadge(item.uploaderRole, item.uploaderName)
                            ) : (
                              <span className="text-[11px] text-slate-400 truncate">
                                {item.sourceLabel}
                              </span>
                            )}
                          </div>

                          <div className="rounded-xl overflow-hidden bg-[#06080f] border border-white/10 p-2">
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className={`relative block overflow-hidden rounded-lg group focus:outline-none ${getPreviewContainerClass(
                                item.format
                              )}`}
                            >
                              {!isBroken ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenIds((prev) => ({...prev, [item.id]: true}))
                                  }
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              ) : (
                                <div
                                  className="w-full h-full flex flex-col items-center justify-center p-4 text-center"
                                  style={{
                                    background:
                                      'radial-gradient(circle at 30% 25%, rgba(225,29,72,0.28), #090d16 75%)',
                                  }}
                                >
                                  <Sparkles className="w-6 h-6 text-amber-300 mb-1.5" />
                                  <span className="text-xs font-semibold text-white line-clamp-2">
                                    {item.title}
                                  </span>
                                </div>
                              )}
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                                <span className="opacity-0 group-hover:opacity-100 transition-opacity rounded-lg bg-black/80 px-2.5 py-1.5 text-[11px] font-semibold text-white inline-flex items-center gap-1">
                                  <Maximize2 className="w-3.5 h-3.5" />
                                  <span>Preview</span>
                                </span>
                              </div>
                            </button>
                          </div>

                          <div className="space-y-0.5">
                            <h2 className="font-display text-sm font-bold text-white line-clamp-1">
                              {item.title}
                            </h2>
                            <p className="text-[11px] text-slate-400 line-clamp-1">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-2 border-t border-white/8">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDownload(item)}
                              disabled={downloadingId === item.id}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/45 text-[var(--rx-accent-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                            >
                              {downloadingId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>Download</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleMatchTheme(item)}
                              disabled={matchingThemeId === item.id}
                              aria-label={`Match app theme to ${item.title}`}
                              title="Match App Theme to Wallpaper"
                              className="min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                            >
                              {matchingThemeId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Palette className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                              )}
                              <span>Theme</span>
                            </button>

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteCommunityItem(item)}
                                disabled={deletingId === item.id}
                                aria-label={`Delete ${item.title}`}
                                title="Delete Community Upload"
                                className="min-h-[40px] min-w-[40px] rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-rose-300 flex items-center justify-center disabled:opacity-60"
                              >
                                {deletingId === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {item.format === 'pfp' && (
                            <button
                              type="button"
                              onClick={() => void handleSetAvatar(item)}
                              disabled={settingAvatarId === item.id}
                              className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                isAvatarActive
                                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                                  : 'bg-[var(--rx-secondary)] hover:opacity-90 text-white'
                              }`}
                            >
                              {settingAvatarId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isAvatarActive ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isAvatarActive ? 'Active Ryuxy Avatar' : 'Set as My Ryuxy Avatar'}
                              </span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0B0E18] border border-white/10 p-3.5 sm:p-5 rx-keep-white">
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

                {uploadImageUrl && (
                  <div className="rounded-xl bg-[#070911] border border-white/10 p-2.5 flex items-center gap-3">
                    <img
                      src={uploadImageUrl}
                      alt="Upload preview"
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

      {/* Full-Screen Artwork Preview Modal */}
      {previewItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewItem(null);
            }}
            className="fixed inset-0 z-[110] bg-black/88 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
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
                  aria-label="Close artwork preview"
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
                  <span>Download</span>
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
                  <span>Set as My Ryuxy Avatar</span>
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
                  <span>Match App Theme</span>
                </button>

                {previewItem.externalUrl && (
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
            {toast.fallbackUrl && (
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
          </div>,
          document.body
        )}
    </div>
  );
};
