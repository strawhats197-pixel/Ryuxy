import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  Crop,
  Film,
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
  Tv,
  X,
  ZoomIn,
} from 'lucide-react';
import type {FeaturedTop5Category} from '../context/VaultContext';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {LiquidGlassLoader, LiquidGlassSkeleton} from './LiquidGlassLoader';
import {
  GlobalPrestigeBadge,
  resolveDisplayedTop5Badges,
  VALID_TOP5_BADGE_CATEGORIES,
} from '../services/part2Logic';
import {
  DEFAULT_PROFILE_BANNER_PRESET,
  fetchCuratedAnimeBanners,
  fetchCuratedCinemaBanners,
  getProfileBannerPreset,
  isPresetBannerUrl,
  PROFILE_BANNER_PRESETS,
  searchAnimeWidescreenBanners,
  searchCinemaWidescreenBanners,
  type WidescreenBannerItem,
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
  earnedTop5Badges = [],
  initialFocusSection = null,
  isListPublic,
  savingPrivacy = false,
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
  const [selectedBannerLabel, setSelectedBannerLabel] = useState<string>('');
  const [bannerUrlInput, setBannerUrlInput] = useState(
    initialProfile.bannerUrl && !isPresetBannerUrl(initialProfile.bannerUrl)
      ? initialProfile.bannerUrl
      : ''
  );
  const [showBannerUrlInput, setShowBannerUrlInput] = useState(false);

  // Dedicated Banner Studio modal state
  const [bannerStudioOpen, setBannerStudioOpen] = useState(false);
  const [bannerStudioTab, setBannerStudioTab] = useState<'anime' | 'cinema' | 'luxury'>('anime');
  const [animeBannerQuery, setAnimeBannerQuery] = useState('');
  const [cinemaBannerQuery, setCinemaBannerQuery] = useState('');
  const [curatedAnimeBanners, setCuratedAnimeBanners] = useState<WidescreenBannerItem[]>([]);
  const [animeSearchBanners, setAnimeSearchBanners] = useState<WidescreenBannerItem[]>([]);
  const [loadingAnimeBanners, setLoadingAnimeBanners] = useState(false);
  const [curatedCinemaBanners, setCuratedCinemaBanners] = useState<WidescreenBannerItem[]>([]);
  const [cinemaSearchBanners, setCinemaSearchBanners] = useState<WidescreenBannerItem[]>([]);
  const [loadingCinemaBanners, setLoadingCinemaBanners] = useState(false);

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
      setSelectedBannerLabel('');
      setBannerUrlInput(
        initialProfile.bannerUrl && !isPresetBannerUrl(initialProfile.bannerUrl)
          ? initialProfile.bannerUrl
          : ''
      );
      setShowBannerUrlInput(false);
      setBannerStudioOpen(false);
      setBannerStudioTab('anime');
      setAnimeBannerQuery('');
      setCinemaBannerQuery('');
      setAnimeSearchBanners([]);
      setCinemaSearchBanners([]);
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

  // Load curated & searched Anime widescreen banners only while Banner Studio Anime tab is active
  useEffect(() => {
    if (!open || !bannerStudioOpen || bannerStudioTab !== 'anime') return;
    const query = animeBannerQuery.trim();
    const ctrl = new AbortController();
    let cancelled = false;

    if (query.length >= 2) {
      setLoadingAnimeBanners(true);
      const timer = window.setTimeout(() => {
        void searchAnimeWidescreenBanners(query, ctrl.signal)
          .then((items) => {
            if (!cancelled) setAnimeSearchBanners(items);
          })
          .catch(() => {
            if (!cancelled) setAnimeSearchBanners([]);
          })
          .finally(() => {
            if (!cancelled) setLoadingAnimeBanners(false);
          });
      }, 260);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
        ctrl.abort();
      };
    }

    setAnimeSearchBanners([]);
    if (curatedAnimeBanners.length > 0) {
      setLoadingAnimeBanners(false);
      return;
    }
    setLoadingAnimeBanners(true);
    void fetchCuratedAnimeBanners(ctrl.signal)
      .then((items) => {
        if (!cancelled) setCuratedAnimeBanners(items);
      })
      .catch(() => {
        // keep empty gracefully
      })
      .finally(() => {
        if (!cancelled) setLoadingAnimeBanners(false);
      });
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [open, bannerStudioOpen, bannerStudioTab, animeBannerQuery, curatedAnimeBanners.length]);

  // Load curated & searched Cinema widescreen backdrops only while Banner Studio Cinema tab is active
  useEffect(() => {
    if (!open || !bannerStudioOpen || bannerStudioTab !== 'cinema') return;
    const query = cinemaBannerQuery.trim();
    const ctrl = new AbortController();
    let cancelled = false;

    if (query.length >= 2) {
      setLoadingCinemaBanners(true);
      const timer = window.setTimeout(() => {
        void searchCinemaWidescreenBanners(query, ctrl.signal)
          .then((items) => {
            if (!cancelled) setCinemaSearchBanners(items);
          })
          .catch(() => {
            if (!cancelled) setCinemaSearchBanners([]);
          })
          .finally(() => {
            if (!cancelled) setLoadingCinemaBanners(false);
          });
      }, 280);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
        ctrl.abort();
      };
    }

    setCinemaSearchBanners([]);
    if (curatedCinemaBanners.length > 0) {
      setLoadingCinemaBanners(false);
      return;
    }
    setLoadingCinemaBanners(true);
    void fetchCuratedCinemaBanners(ctrl.signal)
      .then((items) => {
        if (!cancelled) setCuratedCinemaBanners(items);
      })
      .catch(() => {
        // keep empty gracefully
      })
      .finally(() => {
        if (!cancelled) setLoadingCinemaBanners(false);
      });
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [open, bannerStudioOpen, bannerStudioTab, cinemaBannerQuery, curatedCinemaBanners.length]);

  // Unified body scroll lock + Escape key handling (Banner Studio -> Cropper -> Edit Profile)
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (bannerStudioOpen) setBannerStudioOpen(false);
        else if (cropSource) setCropSource(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, saving, bannerStudioOpen, cropSource, onClose]);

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
    const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (!allowedImageTypes.has(file.type.toLowerCase())) {
      setErrorMsg('Please select a PNG, JPEG, WebP, or GIF photo.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Photo is too large. Please pick an image under 8 MB.');
      return;
    }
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
      setSelectedBannerLabel('');
      setShowBannerUrlInput(false);
      return;
    }
    if (!isSafeExternalUrl(trimmed, false)) {
      setErrorMsg('Enter a valid https:// or http:// banner image URL.');
      return;
    }
    setErrorMsg(null);
    setBannerDraft(trimmed.slice(0, 500));
    setSelectedBannerLabel('Custom Cover');
    setShowBannerUrlInput(false);
  };

  const handleSelectStudioBanner = (nextUrl: string, label: string, isExternal: boolean) => {
    setBannerDraft(nextUrl);
    setSelectedBannerLabel(label);
    setBannerUrlInput(isExternal ? nextUrl : '');
    setShowBannerUrlInput(false);
    setBannerStudioOpen(false);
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

              {/* Compact Profile Cover Banner Preview + Studio Trigger */}
              {(() => {
                const activePreset = getProfileBannerPreset(bannerDraft);
                const isCustomExternalBanner =
                  Boolean(bannerDraft) && !activePreset && isSafeExternalUrl(bannerDraft, false);
                const resolvedPreviewPreset = activePreset ?? DEFAULT_PROFILE_BANNER_PRESET;
                const isNonDefaultBanner =
                  Boolean(bannerDraft) &&
                  bannerDraft.toLowerCase() !== DEFAULT_PROFILE_BANNER_PRESET.key.toLowerCase();
                const previewTitle = isCustomExternalBanner
                  ? selectedBannerLabel || 'Custom Cover Banner'
                  : resolvedPreviewPreset.name;

                return (
                  <div className="pt-5 border-t border-white/[0.06] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
                          <span>Cover Banner</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Widescreen anime scenes, cinema backdrops, or luxury auras.
                        </p>
                      </div>
                    </div>

                    {/* Sleek Wide Live Preview Strip */}
                    <button
                      type="button"
                      onClick={() => setBannerStudioOpen(true)}
                      aria-label="Open Banner Studio"
                      className="group relative block w-full aspect-[16/6] min-h-[96px] max-h-[124px] rounded-xl overflow-hidden border border-white/12 hover:border-white/28 bg-[#060911] text-left transition cursor-pointer"
                    >
                      {isCustomExternalBanner ? (
                        <img
                          src={bannerDraft}
                          alt={previewTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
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
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
                      <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-end justify-between gap-2 pointer-events-none">
                        <span className="text-xs font-semibold text-white truncate drop-shadow-sm">
                          {previewTitle}
                        </span>
                        <span className="text-[10px] font-medium text-slate-300/90 shrink-0 group-hover:text-white transition-colors">
                          Tap to customize
                        </span>
                      </div>
                    </button>

                    {/* Compact Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBannerStudioOpen(true)}
                        className="rx-pill-cta min-h-[38px] px-4 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Change Banner</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBannerUrlInput((v) => !v)}
                        className={`min-h-[38px] px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                          showBannerUrlInput
                            ? 'bg-white/15 border-white/25 text-white'
                            : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-slate-200'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5 text-slate-300" />
                        <span>Paste URL</span>
                      </button>
                      {isNonDefaultBanner && (
                        <button
                          type="button"
                          onClick={() => {
                            setBannerDraft('');
                            setSelectedBannerLabel('');
                            setBannerUrlInput('');
                          }}
                          className="min-h-[38px] px-3.5 rounded-full bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/30 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>

                    {showBannerUrlInput && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="url"
                          value={bannerUrlInput}
                          onChange={(e) => setBannerUrlInput(e.target.value)}
                          placeholder="https://example.com/widescreen-banner.jpg"
                          className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                        <button
                          type="button"
                          onClick={handleApplyBannerUrl}
                          className="min-h-[38px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                    )}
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

      {/* Dedicated Banner Studio Modal / Bottom Sheet */}
      {bannerStudioOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Banner Studio"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBannerStudioOpen(false);
          }}
          className="fixed inset-0 z-[115] bg-black/78 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        >
          <div className="w-full sm:max-w-2xl max-h-[88dvh] sm:max-h-[82dvh] rounded-t-3xl sm:rounded-2xl bg-[#080c16] border-t sm:border border-white/12 shadow-[0_24px_70px_-14px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            {/* Sticky Modal Header + 3 Clean Tabs + Contextual Search */}
            <div className="sticky top-0 z-20 shrink-0 bg-[#080c16]/98 border-b border-white/[0.08] px-4 sm:px-5 pt-2 sm:pt-4 pb-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-white truncate">
                    Banner Studio
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    Pick a widescreen cover banner for your profile
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBannerStudioOpen(false)}
                  aria-label="Close Banner Studio"
                  className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/10 text-slate-200 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 3 Clean Category Tabs */}
              <div
                role="tablist"
                aria-label="Banner categories"
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07]"
              >
                {(
                  [
                    {id: 'anime', label: 'Anime', icon: Tv},
                    {id: 'cinema', label: 'Cinema', icon: Film},
                    {id: 'luxury', label: 'Luxury & Aura', icon: Sparkles},
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = bannerStudioTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setBannerStudioTab(tab.id)}
                      className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        active
                          ? 'bg-white/[0.14] text-white shadow-sm border border-white/15'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Contextual Live Search Bar (Anime / Cinema) */}
              {bannerStudioTab === 'anime' && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={animeBannerQuery}
                    onChange={(e) => setAnimeBannerQuery(e.target.value)}
                    placeholder="Search any anime banner..."
                    className="w-full min-h-[40px] rounded-xl bg-[#0d1322] border border-white/12 pl-9 pr-9 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  {animeBannerQuery && (
                    <button
                      type="button"
                      onClick={() => setAnimeBannerQuery('')}
                      aria-label="Clear anime search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {bannerStudioTab === 'cinema' && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={cinemaBannerQuery}
                    onChange={(e) => setCinemaBannerQuery(e.target.value)}
                    placeholder="Search movie or series banners..."
                    className="w-full min-h-[40px] rounded-xl bg-[#0d1322] border border-white/12 pl-9 pr-9 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  {cinemaBannerQuery && (
                    <button
                      type="button"
                      onClick={() => setCinemaBannerQuery('')}
                      aria-label="Clear cinema search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Scrollable Gallery Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 pb-[max(env(safe-area-inset-bottom,0px),1.25rem)]">
              {/* TAB 1: ANIME */}
              {bannerStudioTab === 'anime' && (() => {
                const isSearching = animeBannerQuery.trim().length >= 2;
                const items = isSearching ? animeSearchBanners : curatedAnimeBanners;
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold uppercase tracking-wider text-slate-300">
                        {isSearching ? 'Widescreen Anime Results' : 'Featured Anime Banners'}
                      </span>
                      {loadingAnimeBanners && (
                        <LiquidGlassLoader label="Loading…" size="sm" variant="orbs" />
                      )}
                    </div>

                    {loadingAnimeBanners && items.length === 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Array.from({length: 6}).map((_, i) => (
                          <LiquidGlassSkeleton
                            key={i}
                            className="aspect-[16/6]"
                            rounded="rounded-xl"
                          />
                        ))}
                      </div>
                    ) : items.length === 0 ? (
                      <div className="py-10 text-center space-y-1.5">
                        <p className="text-xs font-medium text-slate-300">
                          {isSearching
                            ? `No official widescreen anime banners found for "${animeBannerQuery.trim()}".`
                            : 'Could not load featured anime banners right now.'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Try another title — only official widescreen banners are shown.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.map((item) => {
                          const isSelected = bannerDraft === item.bannerUrl;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                handleSelectStudioBanner(item.bannerUrl, item.title, true)
                              }
                              className={`group relative aspect-[16/6] w-full rounded-xl overflow-hidden bg-[#060911] text-left transition cursor-pointer border ${
                                isSelected
                                  ? 'border-amber-300 ring-2 ring-amber-400/45'
                                  : 'border-white/10 hover:border-white/30'
                              }`}
                            >
                              <img
                                src={item.bannerUrl}
                                alt={item.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                              {isSelected && (
                                <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                              <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-end justify-between gap-2">
                                <span className="text-xs font-semibold text-white truncate drop-shadow-sm">
                                  {item.title}
                                </span>
                                {item.subtitle && (
                                  <span className="text-[10px] font-mono text-slate-300/85 shrink-0">
                                    {item.subtitle}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 2: CINEMA */}
              {bannerStudioTab === 'cinema' && (() => {
                const isSearching = cinemaBannerQuery.trim().length >= 2;
                const items = isSearching ? cinemaSearchBanners : curatedCinemaBanners;
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold uppercase tracking-wider text-slate-300">
                        {isSearching ? 'Widescreen Cinema Results' : 'Featured Cinema Backdrops'}
                      </span>
                      {loadingCinemaBanners && (
                        <LiquidGlassLoader label="Loading…" size="sm" variant="orbs" />
                      )}
                    </div>

                    {loadingCinemaBanners && items.length === 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Array.from({length: 6}).map((_, i) => (
                          <LiquidGlassSkeleton
                            key={i}
                            className="aspect-[16/6]"
                            rounded="rounded-xl"
                          />
                        ))}
                      </div>
                    ) : items.length === 0 ? (
                      <div className="py-10 text-center space-y-1.5">
                        <p className="text-xs font-medium text-slate-300">
                          {isSearching
                            ? `No widescreen cinema backdrops found for "${cinemaBannerQuery.trim()}".`
                            : 'Could not load featured cinema backdrops right now.'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Try another movie or series — vertical posters are automatically excluded.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.map((item) => {
                          const isSelected = bannerDraft === item.bannerUrl;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                handleSelectStudioBanner(item.bannerUrl, item.title, true)
                              }
                              className={`group relative aspect-[16/6] w-full rounded-xl overflow-hidden bg-[#060911] text-left transition cursor-pointer border ${
                                isSelected
                                  ? 'border-amber-300 ring-2 ring-amber-400/45'
                                  : 'border-white/10 hover:border-white/30'
                              }`}
                            >
                              <img
                                src={item.bannerUrl}
                                alt={item.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                              {isSelected && (
                                <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                              <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-end justify-between gap-2">
                                <span className="text-xs font-semibold text-white truncate drop-shadow-sm">
                                  {item.title}
                                </span>
                                {item.subtitle && (
                                  <span className="text-[10px] font-mono text-slate-300/85 shrink-0">
                                    {item.subtitle}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 3: LUXURY & AURA */}
              {bannerStudioTab === 'luxury' && (() => {
                const visiblePresets = PROFILE_BANNER_PRESETS.filter((preset) => {
                  if (preset.roleRequirement === 'monarch' && !isMonarch) return false;
                  if (preset.roleRequirement === 'sentinel' && !isSentinel) return false;
                  return true;
                });

                return (
                  <div className="space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Signature Atmospheric Auras
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {visiblePresets.map((preset) => {
                        const isSelected =
                          bannerDraft.toLowerCase() === preset.key.toLowerCase() ||
                          (!bannerDraft && preset.id === DEFAULT_PROFILE_BANNER_PRESET.id);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              handleSelectStudioBanner(preset.key, preset.name, false)
                            }
                            title={preset.subtitle}
                            className={`group relative aspect-[16/6] w-full rounded-xl overflow-hidden bg-[#060911] text-left transition cursor-pointer border ${
                              isSelected
                                ? 'border-amber-300 ring-2 ring-amber-400/45'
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
                            {isSelected && (
                              <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                            <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-end justify-between gap-2">
                              <span className="text-xs font-semibold text-white truncate drop-shadow-sm">
                                {preset.name}
                              </span>
                              {preset.roleRequirement && (
                                <span className="text-[9.5px] font-mono uppercase tracking-wider text-amber-200/90 shrink-0">
                                  {preset.roleRequirement}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
