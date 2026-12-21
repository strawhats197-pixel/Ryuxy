import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  CheckCircle2,
  Film,
  Globe,
  Headphones,
  Link2,
  Search,
  Send,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {
  AUDIO_TRACK_ORDER,
  deriveLinkAudioTracks,
  getAudioTrackOptions,
  tracksToLegacyLanguageCategory,
} from '../services/sheets';
import {searchCinema, TMDB_MOVIE_OFFSET, toImdbNumericId} from '../services/tmdb';
import {isSafeExternalUrl} from '../services/urlSafety';
import {AnimeMedia, AudioTrackOption, DirectLink, DirectLinkInput} from '../types/anime';

export interface DirectLinkPreset {
  anilistId: number;
  animeTitle: string;
  coverImage?: string;
}

export interface DirectLinkSubmissionPreset {
  submissionId: string;
  animeTitle: string;
  url: string;
  anilistId?: number;
  coverImage?: string;
  mediaType?: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK';
  audioTracks?: AudioTrackOption[];
}

interface DirectLinkModalProps {
  open: boolean;
  editingLink?: DirectLink | null;
  presetAnime?: DirectLinkPreset | null;
  presetSubmission?: DirectLinkSubmissionPreset | null;
  presetMediaType?: 'ANIME' | 'CINEMA';
  onClose: () => void;
  onSave: (input: DirectLinkInput, editingId?: string) => Promise<void>;
}

const LABEL_PRESETS = [
  'Telegram 1080p Batch',
  'Ep 1-24 Hindi Dub',
  'Dual Audio HEVC',
  'Season 1 Complete',
];

const QUALITY_PRESETS = ['1080p', '720p', '4K', 'HD', 'HEVC'];

export const DirectLinkModal: React.FC<DirectLinkModalProps> = ({
  open,
  editingLink,
  presetAnime,
  presetSubmission,
  presetMediaType,
  onClose,
  onSave,
}) => {
  const [mediaType, setMediaType] = useState<'ANIME' | 'CINEMA'>('ANIME');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AnimeMedia[]>([]);
  const [searching, setSearching] = useState(false);

  const [anilistId, setAnilistId] = useState<string>('');
  const [animeTitle, setAnimeTitle] = useState<string>('');
  const [coverImage, setCoverImage] = useState<string>('');
  const [buttonLabel, setButtonLabel] = useState<string>('');
  const [platformType, setPlatformType] = useState<'telegram' | 'website'>('telegram');
  const [audioTracks, setAudioTracks] = useState<AudioTrackOption[]>(['sub']);
  const [url, setUrl] = useState<string>('');
  const [qualityTag, setQualityTag] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [applyAllSeasons, setApplyAllSeasons] = useState<boolean>(true);

  const submitModeLabel = presetSubmission ? 'Approve & Publish (+400 XP)' : 'Publish Link';

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSearchQuery('');
    setSearchResults([]);

    if (editingLink) {
      const inferred: 'ANIME' | 'CINEMA' =
        editingLink.mediaType === 'CINEMA' || editingLink.anilistId >= TMDB_MOVIE_OFFSET
          ? 'CINEMA'
          : 'ANIME';
      setMediaType(inferred);
      setAnilistId(String(editingLink.anilistId));
      setAnimeTitle(editingLink.animeTitle);
      setCoverImage(editingLink.coverImage || '');
      setButtonLabel(editingLink.buttonLabel);
      setPlatformType(editingLink.platformType);
      setAudioTracks(deriveLinkAudioTracks(editingLink));
      setUrl(editingLink.url);
      setQualityTag(editingLink.qualityTag || '');
      setNotes(editingLink.notes || '');
      setApplyAllSeasons(editingLink.exactSeasonOnly !== true);
    } else if (presetSubmission) {
      const lowerUrl = presetSubmission.url.trim().toLowerCase();
      const detectedPlatform =
        lowerUrl.includes('t.me/') || lowerUrl.startsWith('tg://') ? 'telegram' : 'website';
      const inferred: 'ANIME' | 'CINEMA' =
        presetSubmission.mediaType === 'CINEMA' ||
        (presetSubmission.anilistId ?? 0) >= TMDB_MOVIE_OFFSET
          ? 'CINEMA'
          : presetMediaType ?? 'ANIME';
      setMediaType(inferred);
      setAnilistId(presetSubmission.anilistId ? String(presetSubmission.anilistId) : '');
      setAnimeTitle(presetSubmission.animeTitle);
      setCoverImage(presetSubmission.coverImage || '');
      setButtonLabel('');
      setPlatformType(detectedPlatform);
      setAudioTracks(
        presetSubmission.audioTracks && presetSubmission.audioTracks.length > 0
          ? AUDIO_TRACK_ORDER.filter((o) => presetSubmission.audioTracks!.includes(o))
          : detectedPlatform === 'website'
          ? ['sub', 'eng_dub']
          : ['sub']
      );
      setUrl(presetSubmission.url);
      setQualityTag('');
      setNotes('');
      setApplyAllSeasons(true);
      if (!presetSubmission.anilistId && presetSubmission.animeTitle.trim().length >= 2) {
        setSearchQuery(presetSubmission.animeTitle.trim());
      }
    } else if (presetAnime) {
      setMediaType(
        presetAnime.anilistId >= TMDB_MOVIE_OFFSET ? 'CINEMA' : presetMediaType ?? 'ANIME'
      );
      setAnilistId(String(presetAnime.anilistId));
      setAnimeTitle(presetAnime.animeTitle);
      setCoverImage(presetAnime.coverImage || '');
      setButtonLabel('');
      setPlatformType('telegram');
      setAudioTracks(['sub']);
      setUrl('');
      setQualityTag('');
      setNotes('');
      setApplyAllSeasons(true);
    } else {
      setMediaType(presetMediaType ?? 'ANIME');
      setAnilistId('');
      setAnimeTitle('');
      setCoverImage('');
      setButtonLabel('');
      setPlatformType('telegram');
      setAudioTracks(['sub']);
      setUrl('');
      setQualityTag('');
      setNotes('');
      setApplyAllSeasons(true);
    }
  }, [open, editingLink, presetAnime, presetSubmission, presetMediaType]);

  useEffect(() => {
    if (!open) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    const imdbAbortController = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      if (mediaType === 'CINEMA') {
        const isImdbId = /^tt\d{5,12}$/i.test(q);
        searchCinema({query: q, kind: 'all', page: 1})
          .then(async (res) => {
            if (!active) return;
            let items = res.items ?? [];
            if (isImdbId && items.length === 0) {
              const imdbTimeout = window.setTimeout(() => imdbAbortController.abort(), 5000);
              try {
                const sgResp = await fetch(
                  `https://v3.sg.media-imdb.com/suggestion/${q.charAt(0).toLowerCase()}/${encodeURIComponent(
                    q.toLowerCase()
                  )}.json`,
                  {signal: imdbAbortController.signal}
                );
                if (!active) return;
                if (sgResp.ok) {
                  const sgJson = (await sgResp.json()) as {
                    d?: {id?: string; l?: string; qid?: string; y?: number; i?: {imageUrl?: string}}[];
                  };
                  const hit =
                    (sgJson.d ?? []).find((d) => d.id?.toLowerCase() === q.toLowerCase()) ??
                    sgJson.d?.[0];
                  if (hit?.id && hit?.l) {
                    const isTv = hit.qid === 'tvSeries' || hit.qid === 'tvMiniSeries';
                    items = [
                      {
                        id: toImdbNumericId(hit.id, isTv ? 'tv' : 'movie'),
                        idMal: null,
                        imdbId: hit.id,
                        type: 'CINEMA',
                        cinemaKind: isTv ? 'tv' : 'movie',
                        title: {english: hit.l, romaji: hit.l, native: null},
                        coverImage: {
                          large: hit.i?.imageUrl || null,
                          extraLarge: hit.i?.imageUrl || null,
                          color: null,
                        },
                        bannerImage: null,
                        description: null,
                        genres: [],
                        averageScore: null,
                        popularity: null,
                        format: isTv ? 'TV' : 'MOVIE',
                        episodes: null,
                        duration: null,
                        status: 'FINISHED',
                        startDate: hit.y ? {year: hit.y, month: null, day: null} : null,
                        endDate: null,
                        season: null,
                        seasonYear: hit.y ?? null,
                        nextAiringEpisode: null,
                      },
                    ];
                  }
                }
              } catch {
                // ignore fallback error
              } finally {
                window.clearTimeout(imdbTimeout);
              }
            }
            if (active) setSearchResults(items.slice(0, 6));
          })
          .catch(() => {
            if (active) setSearchResults([]);
          })
          .finally(() => {
            if (active) setSearching(false);
          });
      } else {
        searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
          .then((res) => {
            if (active) setSearchResults(res);
          })
          .catch(() => {
            if (active) setSearchResults([]);
          })
          .finally(() => {
            if (active) setSearching(false);
          });
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
      imdbAbortController.abort();
    };
  }, [open, searchQuery, mediaType]);

  if (!open) return null;

  const handleToggleAudioTrack = (track: AudioTrackOption) => {
    setAudioTracks((prev) => {
      if (prev.includes(track)) {
        return prev.length > 1 ? prev.filter((t) => t !== track) : prev;
      }
      return AUDIO_TRACK_ORDER.filter((opt) => opt === track || prev.includes(opt));
    });
  };

  const handleSelectAnime = (media: AnimeMedia) => {
    setAnilistId(String(media.id));
    setAnimeTitle(getPreferredTitle(media.title));
    setCoverImage(media.coverImage?.extraLarge || media.coverImage?.large || '');
    setSearchQuery('');
    setSearchResults([]);
    setError('');
  };

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    const lower = nextUrl.trim().toLowerCase();
    if (lower.includes('t.me/') || lower.startsWith('tg://')) {
      setPlatformType('telegram');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedId = Number(anilistId.trim());
    if (!Number.isFinite(parsedId) || parsedId <= 0) {
      setError('Select an anime from search or enter a valid AniList ID.');
      return;
    }
    const cleanTitle = animeTitle.trim();
    if (!cleanTitle) {
      setError('Anime title is required.');
      return;
    }
    const cleanLabel = buttonLabel.trim();
    if (!cleanLabel) {
      setError('Button label is required (e.g., Telegram 1080p Batch).');
      return;
    }
    const cleanUrl = url.trim();
    if (!isSafeExternalUrl(cleanUrl, true)) {
      setError('Enter a valid URL starting with https://, http://, or tg://.');
      return;
    }

    const orderedTracks = AUDIO_TRACK_ORDER.filter((t) => audioTracks.includes(t));
    const finalTracks: AudioTrackOption[] = orderedTracks.length > 0 ? orderedTracks : ['sub'];

    setSaving(true);
    try {
      const cleanId = Math.round(parsedId);
      const exactSeasonOnly = !applyAllSeasons;
      await onSave(
        {
          anilistId: cleanId,
          mediaType,
          animeTitle: cleanTitle,
          coverImage: coverImage.trim() || undefined,
          buttonLabel: cleanLabel,
          platformType,
          languageCategory: tracksToLegacyLanguageCategory(finalTracks),
          audioTracks: finalTracks,
          url: cleanUrl,
          qualityTag: qualityTag.trim(),
          notes: notes.trim(),
          exactSeasonOnly,
          ...(exactSeasonOnly ? {targetAnilistId: cleanId} : {}),
        },
        editingLink?.id
      );
      if (mountedRef.current) onClose();
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to save link to Firestore.');
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const isPresetLocked = Boolean(presetAnime && !editingLink);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingLink ? 'Edit Direct Link' : 'Add Direct Anime Link'}
    >
      <div className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
              <Send className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                {editingLink
                  ? 'Edit Direct Link'
                  : presetSubmission
                  ? 'Approve Community Submission'
                  : 'Add Direct / Telegram Link'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {presetSubmission
                  ? 'Match title, select platform & audio tracks, and award +400 XP'
                  : 'Syncs immediately to all friends via Firebase Firestore'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Anime | Cinema Media Type Switcher */}
          {!isPresetLocked && !editingLink && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--rx-bg)] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMediaType('ANIME');
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  mediaType === 'ANIME'
                    ? 'rx-pill-cta text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Anime</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaType('CINEMA');
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  mediaType === 'CINEMA'
                    ? 'rx-pill-cta text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Cinema</span>
              </button>
            </div>
          )}

          {/* Media Search / Auto-fill ID */}
          <div className="space-y-2 rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-3.5">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              <span>
                {mediaType === 'CINEMA'
                  ? 'Cinema Search (Movies, Series, K-Drama or IMDb tt...)'
                  : 'Anime Search / AniList ID'}
              </span>
            </label>

            {!isPresetLocked && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    mediaType === 'CINEMA'
                      ? 'Search movie, series, K-Drama or IMDb ID (tt...)...'
                      : 'Search anime title to auto-fill ID...'
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
              </div>
            )}

            {searching && (
              <p className="text-[11px] text-slate-400">
                {mediaType === 'CINEMA'
                  ? 'Searching Cinema & IMDb catalog...'
                  : 'Searching AniList...'}
              </p>
            )}

            {searchResults.length > 0 && (
              <div className="rounded-xl bg-[var(--rx-surface)] border border-white/12 divide-y divide-white/8 max-h-48 overflow-y-auto">
                {searchResults.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectAnime(m)}
                    className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-white/5 transition-colors"
                  >
                    {m.coverImage?.large && (
                      <img
                        src={m.coverImage.large}
                        alt={getPreferredTitle(m.title)}
                        referrerPolicy="no-referrer"
                        className="w-8 h-11 rounded object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {getPreferredTitle(m.title)}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {mediaType === 'CINEMA'
                          ? `${m.cinemaKind === 'tv' || m.format === 'TV' ? 'Series' : 'Movie'} · ${m.imdbId || (m.tmdbId ? `TMDB #${m.tmdbId}` : `#${m.id}`)}`
                          : `AniList #${m.id} · ${m.format || 'TV'}`}{' '}
                        · {m.seasonYear || 'TBA'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Selected / Editable Title & ID */}
            <div className="flex items-center gap-3 pt-1">
              {coverImage && (
                <img
                  src={coverImage}
                  alt={animeTitle}
                  referrerPolicy="no-referrer"
                  className="w-10 h-14 rounded-lg object-cover border border-white/15 shrink-0"
                />
              )}
              <div className="grid grid-cols-12 gap-2 flex-1 min-w-0">
                <div className="col-span-4">
                  <label className="block text-[10px] uppercase tracking-wide text-slate-400 mb-1">
                    {mediaType === 'CINEMA' ? 'Cinema ID' : 'AniList ID'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    readOnly={isPresetLocked}
                    value={anilistId}
                    onChange={(e) => setAnilistId(e.target.value)}
                    placeholder={mediaType === 'CINEMA' ? '100000550' : '151807'}
                    className="w-full min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-2.5 text-xs font-mono text-white read-only:opacity-75 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
                <div className="col-span-8">
                  <label className="block text-[10px] uppercase tracking-wide text-slate-400 mb-1">
                    {mediaType === 'CINEMA' ? 'Movie / Series Title' : 'Anime Title'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    readOnly={isPresetLocked}
                    value={animeTitle}
                    onChange={(e) => setAnimeTitle(e.target.value)}
                    placeholder={mediaType === 'CINEMA' ? 'Interstellar' : 'Solo Leveling'}
                    className="w-full min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-medium text-white read-only:opacity-75 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* URL Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Telegram or Stream URL</span>
            </label>
            <input
              type="text"
              inputMode="url"
              required
              maxLength={1000}
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://t.me/... or https://..."
              className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          {/* Platform Type + Multi-Select Audio Chips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Platform Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPlatformType('telegram')}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                    platformType === 'telegram'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[var(--rx-bg)] border-white/10 text-slate-300'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlatformType('website')}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                    platformType === 'website'
                      ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-white'
                      : 'bg-[var(--rx-bg)] border-white/10 text-slate-300'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Website</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                <span>Audio Tracks (Multi-Select)</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {getAudioTrackOptions(mediaType === 'CINEMA').map((opt) => {
                  const selected = audioTracks.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleToggleAudioTrack(opt.value)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1 ${
                        selected
                          ? opt.value === 'hindi_dub'
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : opt.value === 'eng_dub'
                            ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                            : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-[var(--rx-bg)] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Button Label */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Button Label</label>
            <input
              type="text"
              required
              maxLength={120}
              value={buttonLabel}
              onChange={(e) => setButtonLabel(e.target.value)}
              placeholder={
                platformType === 'website'
                  ? 'e.g., Anikoto 1080p or Official Stream'
                  : 'e.g., Telegram 1080p Batch or Ep 1-24 Hindi'
              }
              className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
            />
            {platformType === 'telegram' && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setButtonLabel(preset)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quality (Optional, Both Website & Telegram) & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                <span>Quality (Optional)</span>
              </label>
              <input
                type="text"
                maxLength={80}
                value={qualityTag}
                onChange={(e) => setQualityTag(e.target.value)}
                placeholder="1080p · HEVC"
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
              <div className="flex flex-wrap gap-1">
                {QUALITY_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() =>
                      setQualityTag((prev) =>
                        prev.includes(q) ? prev : prev.trim() ? `${prev.trim()} ${q}` : q
                      )
                    }
                    className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px] font-mono text-slate-300"
                  >
                    +{q}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Notes (Optional)</label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  platformType === 'website'
                    ? 'Ad-free mirror · Fast HLS server'
                    : 'MKV Dual Audio · Ep 1-24'
                }
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
          </div>

          {/* Season / Franchise Scope Toggle */}
          <label className="flex items-start gap-3 rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 px-3.5 py-2.5 cursor-pointer hover:border-[var(--rx-accent)]/40 transition-colors">
            <input
              type="checkbox"
              checked={applyAllSeasons}
              onChange={(e) => setApplyAllSeasons(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-white/25 bg-[var(--rx-surface)] accent-[var(--rx-accent)] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white">
                Apply to all seasons in this franchise
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">
                {applyAllSeasons
                  ? 'Link will appear across matching franchise seasons & sequels.'
                  : `Season-specific: only shown on ${animeTitle.trim() || 'this exact entry'} (#${anilistId || '—'}).`}
              </div>
            </div>
          </label>

          {error && (
            <p className="text-xs text-[var(--rx-secondary-text)] bg-[var(--rx-secondary-soft)] border border-[var(--rx-secondary)]/40 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {saving ? (
                <Sparkles className="w-4 h-4 animate-pulse" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? 'Saving...'
                  : editingLink
                  ? 'Save Changes'
                  : submitModeLabel}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
