import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  Crop,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type {FeaturedTop5Category} from '../context/VaultContext';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {
  GlobalPrestigeBadge,
  resolveDisplayedTop5Badges,
  VALID_TOP5_BADGE_CATEGORIES,
} from '../services/part2Logic';
import {
  DEFAULT_PROFILE_BANNER_PRESET,
  getLevelBannerPresetId,
  getProfileBannerPreset,
  isPresetBannerUrl,
  PROFILE_BANNER_PRESETS,
  type ProfileBannerCategory,
} from '../services/profileBanners';
import {isSafeExternalUrl} from '../services/urlSafety';
import {AnimeMedia, FavoriteSlot} from '../types/anime';

export interface EditProfilePayload {
  displayName: string;
  username: string;
  photoURL: string;
  bannerUrl?: string;
  mood: string;
  favoriteCharacter: string;
  topFavorites: FavoriteSlot[];
  featuredTop5Categories?: FeaturedTop5Category[];
}

interface EditProfileModalProps {
  open: boolean;
  initialProfile: EditProfilePayload;
  bannerSuggestionTitles?: string[];
  earnedTop5Badges?: GlobalPrestigeBadge[];
  initialFocusSection?: 'hallOfFame' | 'badges' | null;
  isListPublic?: boolean;
  savingPrivacy?: boolean;
  lifetimeLevel?: number;
  isMonarch?: boolean;
  isSentinel?: boolean;
  onToggleListPublic?: () => void;
  onClose: () => void;
  onSave: (payload: EditProfilePayload) => Promise<void>;
  checkUsernameAvailable: (
    username: string
  ) => Promise<{available: boolean; reason?: string}>;
}

const CROP_VIEW_SIZE = 240;
const EXPORT_AVATAR_SIZE = 256;

function clampPan(
  pan: {x: number; y: number},
  imgSize: {w: number; h: number},
  zoom: number
): {x: number; y: number} {
  if (!imgSize.w || !imgSize.h) return {x: 0, y: 0};
  const baseScale = Math.max(CROP_VIEW_SIZE / imgSize.w, CROP_VIEW_SIZE / imgSize.h);
  const renderedW = imgSize.w * baseScale * zoom;
  const renderedH = imgSize.h * baseScale * zoom;
  const maxX = Math.max(0, (renderedW - CROP_VIEW_SIZE) / 2);
  const maxY = Math.max(0, (renderedH - CROP_VIEW_SIZE) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, pan.x)),
    y: Math.max(-maxY, Math.min(maxY, pan.y)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid image file.'));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderCroppedAvatarDataUrl(
  img: HTMLImageElement,
  pan: {x: number; y: number},
  zoom: number
): string {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) {
    throw new Error('Image dimensions could not be read.');
  }
  const baseScale = Math.max(CROP_VIEW_SIZE / natW, CROP_VIEW_SIZE / natH);
  const totalScale = baseScale * zoom;
  const outScale = EXPORT_AVATAR_SIZE / CROP_VIEW_SIZE;

  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_AVATAR_SIZE;
  canvas.height = EXPORT_AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  ctx.fillStyle = '#0B0F19';
  ctx.fillRect(0, 0, EXPORT_AVATAR_SIZE, EXPORT_AVATAR_SIZE);

  const drawW = natW * totalScale * outScale;
  const drawH = natH * totalScale * outScale;
  const centerX = EXPORT_AVATAR_SIZE / 2 + pan.x * outScale;
  const centerY = EXPORT_AVATAR_SIZE / 2 + pan.y * outScale;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);

  let quality = 0.85;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 29000 && quality > 0.45) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  initialProfile,
  bannerSuggestionTitles,
  earnedTop5Badges = [],
  initialFocusSection = null,
  isListPublic,
  savingPrivacy = false,
  lifetimeLevel = 1,
  isMonarch = false,
  isSentinel = false,
  onToggleListPublic,
  onClose,
  onSave,
  checkUsernameAvailable,
}) => {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [nameDraft, setNameDraft] = useState(initialProfile.displayName);
  const [usernameDraft, setUsernameDraft] = useState(initialProfile.username);
  const [avatarDraft, setAvatarDraft] = useState(initialProfile.photoURL);
  const [bannerDraft, setBannerDraft] = useState(initialProfile.bannerUrl || '');
  const [bannerUrlInput, setBannerUrlInput] = useState(
    initialProfile.bannerUrl && !isPresetBannerUrl(initialProfile.bannerUrl)
      ? initialProfile.bannerUrl
      : ''
  );
  const [bannerCategoryTab, setBannerCategoryTab] = useState<'all' | ProfileBannerCategory>('all');
  const [showBannerUrlInput, setShowBannerUrlInput] = useState(false);
  const [bannerSearch, setBannerSearch] = useState('');
  const [bannerOptions, setBannerOptions] = useState<
    {id: number; title: string; bannerUrl: string}[]
  >([]);
  const [loadingBanners, setLoadingBanners] = useState(false);
  const [moodDraft, setMoodDraft] = useState(initialProfile.mood);
  const [favCharDraft, setFavCharDraft] = useState(initialProfile.favoriteCharacter);
  const [topFavsDraft, setTopFavsDraft] = useState<FavoriteSlot[]>(
    Array.isArray(initialProfile.topFavorites) ? initialProfile.topFavorites.slice(0, 5) : []
  );
  const [featuredBadgesDraft, setFeaturedBadgesDraft] = useState<FeaturedTop5Category[]>(() =>
    resolveDisplayedTop5Badges(
      earnedTop5Badges,
      initialProfile.featuredTop5Categories,
      2
    )
      .map((b) => b.category)
      .filter((c): c is FeaturedTop5Category => c !== 'books')
  );

  const [showUrlInput, setShowUrlInput] = useState(false);
  const [externalUrlDraft, setExternalUrlDraft] = useState('');

  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cropImgNat, setCropImgNat] = useState<{w: number; h: number}>({w: 0, h: 0});
  const [cropZoom, setCropZoom] = useState(1);
  const [cropPan, setCropPan] = useState<{x: number; y: number}>({x: 0, y: 0});
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0});

  const [favSearch, setFavSearch] = useState('');
  const [favMatches, setFavMatches] = useState<AnimeMedia[]>([]);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking?: boolean;
    available?: boolean;
    message?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hallOfFameRef = useRef<HTMLDivElement | null>(null);
  const badgesRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const focusScrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusScrollTimerRef.current !== null) {
        window.clearTimeout(focusScrollTimerRef.current);
        focusScrollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      if (focusScrollTimerRef.current !== null) {
        window.clearTimeout(focusScrollTimerRef.current);
        focusScrollTimerRef.current = null;
      }
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setNameDraft(initialProfile.displayName);
      setUsernameDraft(initialProfile.username);
      setAvatarDraft(initialProfile.photoURL);
      setBannerDraft(initialProfile.bannerUrl || '');
      setBannerUrlInput(
        initialProfile.bannerUrl && !isPresetBannerUrl(initialProfile.bannerUrl)
          ? initialProfile.bannerUrl
          : ''
      );
      setBannerCategoryTab('all');
      setShowBannerUrlInput(false);
      setBannerSearch('');
      setMoodDraft(initialProfile.mood);
      setFavCharDraft(initialProfile.favoriteCharacter);
      setTopFavsDraft(
        Array.isArray(initialProfile.topFavorites) ? initialProfile.topFavorites.slice(0, 5) : []
      );
      const initialFeatured = Array.isArray(initialProfile.featuredTop5Categories)
        ? initialProfile.featuredTop5Categories
            .filter((cat): cat is FeaturedTop5Category =>
              VALID_TOP5_BADGE_CATEGORIES.includes(cat as FeaturedTop5Category)
            )
            .slice(0, 2)
        : [];
      if (initialFeatured.length > 0) {
        setFeaturedBadgesDraft(initialFeatured);
      } else if (earnedTop5Badges.length > 0) {
        setFeaturedBadgesDraft(
          resolveDisplayedTop5Badges(earnedTop5Badges, undefined, 2)
            .map((b) => b.category)
            .filter((c): c is FeaturedTop5Category => c !== 'books')
        );
      } else {
        setFeaturedBadgesDraft([]);
      }
      setExternalUrlDraft(
        isSafeExternalUrl(initialProfile.photoURL, false) ? initialProfile.photoURL : ''
      );
      setShowUrlInput(false);
      setCropSource(null);
      setFavSearch('');
      setFavMatches([]);
      setUsernameStatus({});
      setErrorMsg(null);
      if (initialFocusSection) {
        if (focusScrollTimerRef.current !== null) {
          window.clearTimeout(focusScrollTimerRef.current);
        }
        const targetRef = initialFocusSection === 'hallOfFame' ? hallOfFameRef : badgesRef;
        focusScrollTimerRef.current = window.setTimeout(() => {
          focusScrollTimerRef.current = null;
          targetRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
        }, 90);
      }
    }
  }, [open, initialProfile, earnedTop5Badges, initialFocusSection]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (cropSource) setCropSource(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, cropSource, onClose]);

  useEffect(() => {
    if (!open) return;
    const clean = usernameDraft.trim().toLowerCase().replace(/^@+/, '');
    if (!clean || clean === initialProfile.username) {
      setUsernameStatus({});
      return;
    }
    let active = true;
    setUsernameStatus({checking: true});
    const timer = setTimeout(() => {
      void checkUsernameAvailable(clean)
        .then((res) => {
          if (!active) return;
          setUsernameStatus({
            checking: false,
            available: res.available,
            message: res.available ? `@${clean} is available` : res.reason,
          });
        })
        .catch(() => {
          if (active) setUsernameStatus({});
        });
    }, 360);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, usernameDraft, initialProfile.username, checkUsernameAvailable]);

  useEffect(() => {
    if (!open) return;
    const q = favSearch.trim();
    if (q.length < 2) {
      setFavMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 5, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setFavMatches(res);
        })
        .catch(() => {
          if (active) setFavMatches([]);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, favSearch]);

  useEffect(() => {
    if (!open) return;
    const query = bannerSearch.trim();
    let cancelled = false;
    setLoadingBanners(true);
    const seedQueries =
      query.length >= 2
        ? [query]
        : (bannerSuggestionTitles || []).filter(Boolean).slice(0, 3);
    const timer = setTimeout(() => {
      const calls =
        seedQueries.length > 0
          ? seedQueries.map((s) =>
              searchAnime({
                search: s,
                perPage: query.length >= 2 ? 8 : 3,
                sort: 'POPULARITY_DESC',
              }).catch(() => [] as AnimeMedia[])
            )
          : [
              searchAnime({
                perPage: 10,
                sort: 'TRENDING_DESC',
              }).catch(() => [] as AnimeMedia[]),
            ];
      void Promise.all(calls)
        .then((lists) => {
          if (cancelled) return;
          const seen = new Set<string>();
          const resolved: {id: number; title: string; bannerUrl: string}[] = [];
          lists.flat().forEach((m) => {
            if (!m?.bannerImage || seen.has(m.bannerImage)) return;
            seen.add(m.bannerImage);
            resolved.push({
              id: m.id,
              title: getPreferredTitle(m.title),
              bannerUrl: m.bannerImage,
            });
          });
          setBannerOptions(resolved.slice(0, 8));
        })
        .finally(() => {
          if (!cancelled) setLoadingBanners(false);
        });
    }, query.length >= 2 ? 280 : 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, bannerSearch, bannerSuggestionTitles]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (cropSource) setCropSource(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, saving, cropSource, onClose]);

  if (!open) return null;

  const openCropperWithSrc = (src: string) => {
    setErrorMsg(null);
    setCropZoom(1);
    setCropPan({x: 0, y: 0});
    setCropImgNat({w: 0, h: 0});
    setCropSource(src);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      openCropperWithSrc(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read photo.');
    }
  };

  const handleApplyCrop = () => {
    const imgEl = cropImgRef.current;
    if (!imgEl || !cropImgNat.w || !cropImgNat.h) {
      setErrorMsg('Wait for the photo to finish loading before applying crop.');
      return;
    }
    try {
      const compressedDataUrl = renderCroppedAvatarDataUrl(imgEl, cropPan, cropZoom);
      setAvatarDraft(compressedDataUrl);
      setExternalUrlDraft('');
      setShowUrlInput(false);
      setCropSource(null);
      setErrorMsg(null);
    } catch {
      setErrorMsg(
        'This external image blocks canvas cropping. Upload a photo from your device or paste a direct image URL.'
      );
    }
  };

  const handleApplyExternalUrl = () => {
    const trimmed = externalUrlDraft.trim();
    if (!trimmed) {
      setAvatarDraft('');
      setShowUrlInput(false);
      return;
    }
    if (!isSafeExternalUrl(trimmed, false)) {
      setErrorMsg('Enter a valid https:// or http:// image URL.');
      return;
    }
    setErrorMsg(null);
    setAvatarDraft(trimmed);
    setShowUrlInput(false);
  };

  const handleApplyBannerUrl = () => {
    const trimmed = bannerUrlInput.trim();
    if (!trimmed) {
      setBannerDraft('');
      setShowBannerUrlInput(false);
      return;
    }
    if (!isSafeExternalUrl(trimmed, false)) {
      setErrorMsg('Enter a valid https:// or http:// banner image URL.');
      return;
    }
    setErrorMsg(null);
    setBannerDraft(trimmed.slice(0, 500));
    setShowBannerUrlInput(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }
    let resolvedPhotoUrl = avatarDraft;
    if (cropSource && cropImgRef.current && cropImgNat.w > 0 && cropImgNat.h > 0) {
      try {
        resolvedPhotoUrl = renderCroppedAvatarDataUrl(cropImgRef.current, cropPan, cropZoom);
        setAvatarDraft(resolvedPhotoUrl);
        setExternalUrlDraft('');
        setShowUrlInput(false);
        setCropSource(null);
      } catch {
        setErrorMsg(
          'This external image blocks canvas cropping. Upload a photo from your device or paste a direct image URL.'
        );
        return;
      }
    } else if (showUrlInput) {
      const trimmedExternalUrl = externalUrlDraft.trim();
      if (
        trimmedExternalUrl &&
        isSafeExternalUrl(trimmedExternalUrl, false) &&
        trimmedExternalUrl !== avatarDraft
      ) {
        resolvedPhotoUrl = trimmedExternalUrl;
        setAvatarDraft(resolvedPhotoUrl);
        setShowUrlInput(false);
      }
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        displayName: nameDraft.trim(),
        username: usernameDraft.trim(),
        photoURL: resolvedPhotoUrl,
        bannerUrl: bannerDraft.trim(),
        mood: moodDraft.trim(),
        favoriteCharacter: favCharDraft.trim(),
        topFavorites: topFavsDraft.slice(0, 5),
        featuredTop5Categories: featuredBadgesDraft.slice(0, 2),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const cropBaseScale =
    cropImgNat.w > 0 && cropImgNat.h > 0
      ? Math.max(CROP_VIEW_SIZE / cropImgNat.w, CROP_VIEW_SIZE / cropImgNat.h)
      : 1;
  const previewLetter = (nameDraft.trim() || 'R').charAt(0).toUpperCase();

  return createPortal(
    <div
      data-testid="edit-profile-page"
      role="region"
      aria-label="Edit Profile"
      className="fixed inset-0 z-[95] w-full max-w-full min-w-0 box-border bg-[#06080f] text-white flex flex-col overflow-hidden"
    >
      {/* Dedicated Sticky Full-Screen Page Header */}
      <header className="sticky top-0 z-30 shrink-0 w-full max-w-full min-w-0 box-border bg-[#080b14]/98 border-b border-white/[0.08] px-3.5 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top,0px),1.25rem)] lg:pt-[max(env(safe-area-inset-top,0px),0.9rem)]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2.5 w-full min-w-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (cropSource) setCropSource(null);
              else onClose();
            }}
            aria-label={cropSource ? 'Back to Edit Profile' : 'Back to Profile'}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{cropSource ? 'Back' : 'Back to Profile'}</span>
          </button>

          <h2 className="font-display text-sm sm:text-base font-bold text-white truncate min-w-0">
            {cropSource ? 'Crop Avatar' : 'Edit Profile'}
          </h2>

          {!cropSource ? (
            <button
              type="button"
              disabled={saving || usernameStatus.available === false}
              onClick={() => formRef.current?.requestSubmit()}
              className="rx-pill-cta min-h-[38px] px-4 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </>
              )}
            </button>
          ) : (
            <div className="w-14 shrink-0" />
          )}
        </div>
      </header>

      {/* Interactive Circular Avatar Cropper Stage */}
      {cropSource ? (
        <div className="p-5 overflow-y-auto flex-1 flex flex-col items-center justify-center gap-4 max-w-2xl mx-auto w-full">
            <div
              style={{width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE}}
              className="relative rounded-2xl overflow-hidden bg-black border border-white/15 touch-none select-none cursor-grab active:cursor-grabbing shadow-inner"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragStateRef.current = {
                  dragging: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origPanX: cropPan.x,
                  origPanY: cropPan.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragStateRef.current.dragging) return;
                const dx = e.clientX - dragStateRef.current.startX;
                const dy = e.clientY - dragStateRef.current.startY;
                setCropPan(
                  clampPan(
                    {
                      x: dragStateRef.current.origPanX + dx,
                      y: dragStateRef.current.origPanY + dy,
                    },
                    cropImgNat,
                    cropZoom
                  )
                );
              }}
              onPointerUp={(e) => {
                dragStateRef.current.dragging = false;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }}
              onPointerCancel={() => {
                dragStateRef.current.dragging = false;
              }}
            >
              <img
                ref={cropImgRef}
                src={cropSource}
                alt="Avatar crop preview"
                crossOrigin={/^https?:\/\//i.test(cropSource) ? 'anonymous' : undefined}
                draggable={false}
                onLoad={(e) => {
                  const natW = e.currentTarget.naturalWidth;
                  const natH = e.currentTarget.naturalHeight;
                  setCropImgNat({w: natW, h: natH});
                  setCropPan({x: 0, y: 0});
                }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: cropImgNat.w ? cropImgNat.w * cropBaseScale * cropZoom : '100%',
                  height: cropImgNat.h ? cropImgNat.h * cropBaseScale * cropZoom : '100%',
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(calc(-50% + ${cropPan.x}px), calc(-50% + ${cropPan.y}px))`,
                }}
              />
              {/* Circular Cutout Overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/85"
                style={{boxShadow: '0 0 0 9999px rgba(6, 8, 14, 0.72)'}}
              />
            </div>

            <div className="w-full max-w-xs space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ZoomIn className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                  Zoom
                </span>
                <span className="font-mono text-slate-400">{cropZoom.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={cropZoom}
                onChange={(e) => {
                  const nextZoom = Number(e.target.value);
                  setCropZoom(nextZoom);
                  setCropPan((prev) => clampPan(prev, cropImgNat, nextZoom));
                }}
                aria-label="Zoom avatar"
                className="w-full accent-[var(--rx-accent-bright)] cursor-pointer"
              />
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCropZoom(1);
                    setCropPan({x: 0, y: 0});
                  }}
                  className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCropSource(null)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/8 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCrop}
                    className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Crop</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
      ) : (
        <form
          ref={formRef}
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          {/* Full-Screen Scrollable Body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 pt-5 pb-12">
            <div className="max-w-2xl mx-auto w-full space-y-5">
              {/* Avatar Studio */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-[var(--rx-accent)]/55 bg-[var(--rx-accent-soft)] flex items-center justify-center shrink-0 shadow-lg">
                    {avatarDraft ? (
                      <img
                        src={avatarDraft}
                        alt={nameDraft || 'Profile avatar'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-3xl font-extrabold text-[var(--rx-accent-bright)]">
                        {previewLetter}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-2 text-center sm:text-left">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Avatar Studio
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Upload a photo and crop inside the circle, paste an image link, or reset to your initial badge.
                    </p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)]/30 border border-[var(--rx-accent)]/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition"
                      >
                        <Camera className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                        <span>Upload Photo</span>
                      </button>
                      {avatarDraft && (
                        <button
                          type="button"
                          onClick={() => openCropperWithSrc(avatarDraft)}
                          className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition"
                        >
                          <Crop className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Crop / Adjust</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowUrlInput((v) => !v)}
                        className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition"
                      >
                        <Link2 className="w-3.5 h-3.5 text-slate-300" />
                        <span>Paste URL</span>
                      </button>
                      {avatarDraft && (
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarDraft('');
                            setExternalUrlDraft('');
                          }}
                          className="min-h-[36px] px-3 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/30 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Photo</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFilePicked(e)}
                  className="hidden"
                />

                {showUrlInput && (
                  <div className="flex items-center gap-2 pt-2 border-t border-white/8">
                    <input
                      type="url"
                      value={externalUrlDraft}
                      onChange={(e) => setExternalUrlDraft(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyExternalUrl}
                      className="min-h-[38px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white"
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>

              {/* Profile Cover Banner Studio */}
              {(() => {
                const activePreset = getProfileBannerPreset(bannerDraft);
                const isCustomExternalBanner =
                  Boolean(bannerDraft) && !activePreset && isSafeExternalUrl(bannerDraft, false);
                const resolvedPreviewPreset = activePreset ?? DEFAULT_PROFILE_BANNER_PRESET;
                const currentLevelBannerId = getLevelBannerPresetId(lifetimeLevel);
                const hasRoleBanners = isMonarch || isSentinel;
                const visiblePresets = PROFILE_BANNER_PRESETS.filter((preset) => {
                  if (preset.category === 'role') {
                    if (preset.roleRequirement === 'monarch' && !isMonarch) return false;
                    if (preset.roleRequirement === 'sentinel' && !isSentinel) return false;
                  }
                  if (bannerCategoryTab === 'all') return true;
                  return preset.category === bannerCategoryTab;
                });

                const bannerTabs: {id: 'all' | ProfileBannerCategory; label: string}[] = [
                  {id: 'all', label: 'All'},
                  {id: 'level', label: 'Levels'},
                  ...(hasRoleBanners ? [{id: 'role' as const, label: 'Role'}] : []),
                  {id: 'gradient', label: 'Luxury'},
                  {id: 'anime', label: 'Anime Aura'},
                ];

                return (
                  <div className="pt-5 border-t border-white/[0.06] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
                          <span>Profile Banner Studio</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Choose a curated widescreen atmospheric banner or paste a custom URL.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowBannerUrlInput((v) => !v)}
                          className="min-h-[34px] px-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Paste URL</span>
                        </button>
                        {bannerDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              setBannerDraft('');
                              setBannerUrlInput('');
                            }}
                            className="min-h-[34px] px-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/30 text-[11px] font-semibold text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Default</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live Widescreen Cover Preview */}
                    <div className="relative h-24 rounded-xl overflow-hidden border border-white/12 bg-[#060911]">
                      {isCustomExternalBanner ? (
                        <img
                          src={bannerDraft}
                          alt="Cover banner preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <>
                          <div
                            className="w-full h-full"
                            style={{background: resolvedPreviewPreset.backgroundCss}}
                          />
                          {resolvedPreviewPreset.overlayCss && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{background: resolvedPreviewPreset.overlayCss}}
                            />
                          )}
                        </>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090d16]/85 via-transparent to-black/20 pointer-events-none" />
                      <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-black/60 border border-white/15 text-[10px] font-mono text-slate-200 inline-flex items-center gap-1.5 backdrop-blur-sm">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: isCustomExternalBanner
                              ? '#F59E0B'
                              : resolvedPreviewPreset.accentHex,
                          }}
                        />
                        <span>
                          {isCustomExternalBanner
                            ? 'Custom Cover Active'
                            : resolvedPreviewPreset.name}
                        </span>
                      </span>
                    </div>

                    {/* Category Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {bannerTabs.map((tab) => {
                        const active = bannerCategoryTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setBannerCategoryTab(tab.id)}
                            className={`min-h-[30px] px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-white/[0.14] text-white border border-white/20'
                                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200 border border-white/[0.06]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Curated Widescreen Atmospheric Banner Swatch Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {visiblePresets.map((preset) => {
                        const isSelected =
                          bannerDraft.toLowerCase() === preset.key.toLowerCase() ||
                          (!bannerDraft && preset.id === DEFAULT_PROFILE_BANNER_PRESET.id);
                        const isCurrentLevelBanner =
                          preset.category === 'level' && preset.id === currentLevelBannerId;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setBannerDraft(preset.key);
                              setBannerUrlInput('');
                            }}
                            title={`${preset.name} — ${preset.subtitle}`}
                            className={`group relative h-14 rounded-xl overflow-hidden text-left transition cursor-pointer border ${
                              isSelected
                                ? 'border-amber-300 ring-1 ring-amber-400/50'
                                : 'border-white/10 hover:border-white/30'
                            }`}
                          >
                            <div
                              className="absolute inset-0"
                              style={{background: preset.backgroundCss}}
                            />
                            {preset.overlayCss && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 pointer-events-none"
                                style={{background: preset.overlayCss}}
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                            <div className="relative h-full p-2 flex flex-col justify-between">
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{backgroundColor: preset.accentHex}}
                                />
                                {isSelected ? (
                                  <span className="w-4 h-4 rounded-full bg-amber-400/90 text-slate-950 flex items-center justify-center shrink-0">
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                ) : isCurrentLevelBanner ? (
                                  <span className="px-1.5 py-0.5 rounded bg-black/55 border border-white/15 text-[8.5px] font-mono font-semibold text-slate-200 leading-none">
                                    YOUR LV.
                                  </span>
                                ) : preset.minLevel ? (
                                  <span className="text-[8.5px] font-mono text-slate-300/80 leading-none">
                                    Lv.{preset.minLevel}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[10.5px] font-semibold text-white leading-tight truncate drop-shadow-sm">
                                {preset.name}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {showBannerUrlInput && (
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={bannerUrlInput}
                          onChange={(e) => setBannerUrlInput(e.target.value)}
                          placeholder="https://example.com/banner.jpg"
                          className="flex-1 min-h-[36px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                        <button
                          type="button"
                          onClick={handleApplyBannerUrl}
                          className="min-h-[36px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                    )}

                    {/* Optional Anime Artwork Search */}
                    <div className="space-y-2 pt-1">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={bannerSearch}
                          onChange={(e) => setBannerSearch(e.target.value)}
                          placeholder="Or search custom anime banners..."
                          className="w-full min-h-[36px] rounded-xl bg-[var(--rx-surface)] border border-white/10 pl-8 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                      </div>
                      {bannerSearch.trim().length >= 2 && loadingBanners && bannerOptions.length === 0 ? (
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Searching anime cover banners...</span>
                        </div>
                      ) : bannerSearch.trim().length >= 2 && bannerOptions.length > 0 ? (
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                          {bannerOptions.map((opt) => {
                            const selected = bannerDraft === opt.bannerUrl;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setBannerDraft(opt.bannerUrl);
                                  setBannerUrlInput(opt.bannerUrl);
                                }}
                                title={opt.title}
                                className={`relative shrink-0 w-32 h-14 rounded-lg overflow-hidden border transition cursor-pointer ${
                                  selected
                                    ? 'border-amber-300 ring-2 ring-amber-400/50'
                                    : 'border-white/12 hover:border-white/35'
                                }`}
                              >
                                <img
                                  src={opt.bannerUrl}
                                  alt={opt.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1.5 py-0.5">
                                  <div className="text-[9px] font-semibold text-white truncate">
                                    {opt.title}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })()}

              {/* Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Display Name</label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={80}
                    required
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)]/80 border border-white/12 px-3 text-sm text-white focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Unique Username (@handle)
                  </label>
                  <input
                    type="text"
                    value={usernameDraft}
                    onChange={(e) => setUsernameDraft(e.target.value.toLowerCase())}
                    placeholder="ryuxy_fan"
                    maxLength={24}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)]/80 border border-white/12 px-3 text-sm font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  {usernameStatus.checking ? (
                    <p className="text-[11px] text-slate-400">Checking availability...</p>
                  ) : usernameStatus.message ? (
                    <p
                      className={`text-[11px] ${
                        usernameStatus.available ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {usernameStatus.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Mood / Bio</label>
                  <input
                    type="text"
                    value={moodDraft}
                    onChange={(e) => setMoodDraft(e.target.value)}
                    placeholder="e.g., Binging Solo Leveling S2"
                    maxLength={120}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)]/80 border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Favorite Character
                  </label>
                  <input
                    type="text"
                    value={favCharDraft}
                    onChange={(e) => setFavCharDraft(e.target.value)}
                    placeholder="e.g., Gojo Satoru"
                    maxLength={80}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)]/80 border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              </div>

              {/* Privacy: Public Watchlist Toggle */}
              {typeof isListPublic === 'boolean' && onToggleListPublic && (
                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isListPublic
                          ? 'bg-sky-500/15 text-sky-400'
                          : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {isListPublic ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white truncate">
                        Public Watchlist
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {isListPublic
                          ? 'Friends and leaderboard members can view your watchlist shelves.'
                          : 'Private — only you can browse your anime & manga shelves.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isListPublic}
                    aria-label="Toggle Public Watchlist Shelf"
                    disabled={savingPrivacy}
                    onClick={onToggleListPublic}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none disabled:opacity-60 cursor-pointer ${
                      isListPublic ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isListPublic ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {/* Featured Top-5 Leaderboard Badges (Max 2 when holding 3+) */}
              {(earnedTop5Badges.length >= 3 || featuredBadgesDraft.length > 0) &&
                earnedTop5Badges.length > 0 && (
                  <div ref={badgesRef} className="space-y-2 pt-2 border-t border-white/8">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-300 inline-flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-amber-300" />
                        <span>Featured Leaderboard Badges (Max 2)</span>
                      </label>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {featuredBadgesDraft.length}/2 active
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Profiles show up to 2 Top-5 leaderboard badges. Pick which ones to spotlight.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {earnedTop5Badges
                        .filter((b) => b.category !== 'books')
                        .map((badge) => {
                          const cat = badge.category as FeaturedTop5Category;
                          const isSelected = featuredBadgesDraft.includes(cat);
                          return (
                            <button
                              key={badge.category}
                              type="button"
                              onClick={() => {
                                setFeaturedBadgesDraft((prev) => {
                                  if (prev.includes(cat)) {
                                    return prev.filter((c) => c !== cat);
                                  }
                                  if (prev.length >= 2) {
                                    return [prev[1], cat];
                                  }
                                  return [...prev, cat];
                                });
                              }}
                              className={`min-h-[34px] px-3 rounded-xl text-xs font-mono font-bold border inline-flex items-center gap-1.5 transition ${
                                isSelected
                                  ? 'bg-amber-400/20 border-amber-300/70 text-amber-100 shadow-[0_0_14px_-4px_rgba(251,191,36,0.45)]'
                                  : 'bg-[var(--rx-bg)]/80 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 text-amber-300 shrink-0" />}
                              <span>
                                #{badge.rank} • {badge.label}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

              {/* Top 5 Hall of Fame Picker */}
              <div ref={hallOfFameRef} className="space-y-2.5 pt-2 border-t border-white/8">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Top 5 Hall of Fame ({topFavsDraft.length}/5)</span>
                  </label>
                  {topFavsDraft.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTopFavsDraft([])}
                      className="text-[11px] text-slate-400 hover:text-white"
                    >
                      Clear shelf
                    </button>
                  )}
                </div>

                {topFavsDraft.length < 5 && (
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={favSearch}
                      onChange={(e) => setFavSearch(e.target.value)}
                      placeholder="Search anime to pin to your Top 5 Hall of Fame..."
                      className="w-full min-h-[40px] rounded-xl bg-[var(--rx-bg)]/80 border border-white/12 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                  </div>
                )}

                {favMatches.length > 0 && (
                  <div className="rounded-xl bg-[var(--rx-surface)] border border-white/10 divide-y divide-white/8 max-h-44 overflow-y-auto">
                    {favMatches.map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => {
                          if (
                            topFavsDraft.length < 5 &&
                            !topFavsDraft.some((f) => f.anilistId === m.id)
                          ) {
                            setTopFavsDraft((prev) => [
                              ...prev.slice(0, 4),
                              {
                                anilistId: m.id,
                                title: getPreferredTitle(m.title),
                                coverImage:
                                  m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                                mediaType: m.type || 'ANIME',
                              },
                            ]);
                          }
                          setFavSearch('');
                          setFavMatches([]);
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
                        <span className="text-xs text-white truncate flex-1">
                          {getPreferredTitle(m.title)}
                        </span>
                        <Plus className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {topFavsDraft.length > 0 && (
                  <div className="grid grid-cols-5 gap-2 pt-1">
                    {topFavsDraft.slice(0, 5).map((slot, idx) => (
                      <div
                        key={slot.anilistId}
                        className="relative aspect-[2/3] rounded-lg overflow-hidden bg-[var(--rx-surface)] border border-white/15"
                      >
                        {slot.coverImage && (
                          <img
                            src={slot.coverImage}
                            alt={slot.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 font-mono text-[9px] font-bold text-amber-200">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTopFavsDraft((prev) =>
                              prev.filter((f) => f.anilistId !== slot.anilistId)
                            )
                          }
                          aria-label={`Remove ${slot.title}`}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-400/30 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}
            </div>
          </div>
        </form>
      )}
    </div>,
    document.body
  );
};
