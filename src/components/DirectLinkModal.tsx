import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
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
import {LANGUAGE_CATEGORY_LABEL, LANGUAGE_CATEGORY_ORDER} from '../services/sheets';
import {AnimeMedia, DirectLink, DirectLinkInput, LanguageCategory} from '../types/anime';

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
}

interface DirectLinkModalProps {
  open: boolean;
  editingLink?: DirectLink | null;
  presetAnime?: DirectLinkPreset | null;
  presetSubmission?: DirectLinkSubmissionPreset | null;
  onClose: () => void;
  onSave: (input: DirectLinkInput, editingId?: string) => Promise<void>;
}

const LABEL_PRESETS = [
  'Telegram 1080p Batch',
  'Ep 1-24 Hindi Dub',
  'Dual Audio HEVC',
  'Season 1 Complete',
];

const QUALITY_PRESETS = ['1080p', '720p', '4K', 'HEVC', 'Batch'];

export const DirectLinkModal: React.FC<DirectLinkModalProps> = ({
  open,
  editingLink,
  presetAnime,
  presetSubmission,
  onClose,
  onSave,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AnimeMedia[]>([]);
  const [searching, setSearching] = useState(false);

  const [anilistId, setAnilistId] = useState<string>('');
  const [animeTitle, setAnimeTitle] = useState<string>('');
  const [coverImage, setCoverImage] = useState<string>('');
  const [buttonLabel, setButtonLabel] = useState<string>('');
  const [platformType, setPlatformType] = useState<'telegram' | 'website'>('telegram');
  const [languageCategory, setLanguageCategory] = useState<LanguageCategory>('hindi_dub');
  const [url, setUrl] = useState<string>('');
  const [qualityTag, setQualityTag] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const submitModeLabel = presetSubmission ? 'Approve & Publish (+150 XP)' : 'Publish Link';

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSearchQuery('');
    setSearchResults([]);

    if (editingLink) {
      setAnilistId(String(editingLink.anilistId));
      setAnimeTitle(editingLink.animeTitle);
      setCoverImage(editingLink.coverImage || '');
      setButtonLabel(editingLink.buttonLabel);
      setPlatformType(editingLink.platformType);
      setLanguageCategory(editingLink.languageCategory);
      setUrl(editingLink.url);
      setQualityTag(editingLink.qualityTag || '');
      setNotes(editingLink.notes || '');
    } else if (presetSubmission) {
      const lowerUrl = presetSubmission.url.trim().toLowerCase();
      const detectedPlatform =
        lowerUrl.includes('t.me/') || lowerUrl.startsWith('tg://') ? 'telegram' : 'website';
      setAnilistId(presetSubmission.anilistId ? String(presetSubmission.anilistId) : '');
      setAnimeTitle(presetSubmission.animeTitle);
      setCoverImage(presetSubmission.coverImage || '');
      setButtonLabel('');
      setPlatformType(detectedPlatform);
      setLanguageCategory('sub');
      setUrl(presetSubmission.url);
      setQualityTag('');
      setNotes('');
      if (!presetSubmission.anilistId && presetSubmission.animeTitle.trim().length >= 2) {
        setSearchQuery(presetSubmission.animeTitle.trim());
      }
    } else if (presetAnime) {
      setAnilistId(String(presetAnime.anilistId));
      setAnimeTitle(presetAnime.animeTitle);
      setCoverImage(presetAnime.coverImage || '');
      setButtonLabel('');
      setPlatformType('telegram');
      setLanguageCategory('hindi_dub');
      setUrl('');
      setQualityTag('');
      setNotes('');
    } else {
      setAnilistId('');
      setAnimeTitle('');
      setCoverImage('');
      setButtonLabel('');
      setPlatformType('telegram');
      setLanguageCategory('hindi_dub');
      setUrl('');
      setQualityTag('');
      setNotes('');
    }
  }, [open, editingLink, presetAnime, presetSubmission]);

  useEffect(() => {
    if (!open) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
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
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, searchQuery]);

  if (!open) return null;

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
    if (
      !cleanUrl ||
      (!cleanUrl.startsWith('https://') &&
        !cleanUrl.startsWith('http://') &&
        !cleanUrl.startsWith('tg://'))
    ) {
      setError('Enter a valid URL starting with https://, http://, or tg://.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          anilistId: Math.round(parsedId),
          animeTitle: cleanTitle,
          coverImage: coverImage.trim() || undefined,
          buttonLabel: cleanLabel,
          platformType,
          languageCategory,
          url: cleanUrl,
          qualityTag: qualityTag.trim(),
          notes: notes.trim(),
        },
        editingLink?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save link to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const isPresetLocked = Boolean(presetAnime && !editingLink);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingLink ? 'Edit Direct Link' : 'Add Direct Anime Link'}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl p-5 space-y-4">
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
                  ? 'Match AniList entry, pick platform & audio category, and award +150 XP'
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
          {/* Anime Search / Auto-fill AniList ID */}
          <div className="space-y-2 rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-3.5">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              <span>Anime Search / AniList ID</span>
            </label>

            {!isPresetLocked && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search anime title to auto-fill ID..."
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
              </div>
            )}

            {searching && (
              <p className="text-[11px] text-slate-400">Searching AniList...</p>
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
                        AniList #{m.id} · {m.format || 'TV'} · {m.seasonYear || 'TBA'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Selected / Editable Title & AniList ID */}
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
                    AniList ID
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    readOnly={isPresetLocked}
                    value={anilistId}
                    onChange={(e) => setAnilistId(e.target.value)}
                    placeholder="151807"
                    className="w-full min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-2.5 text-xs font-mono text-white read-only:opacity-75 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
                <div className="col-span-8">
                  <label className="block text-[10px] uppercase tracking-wide text-slate-400 mb-1">
                    Anime Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    readOnly={isPresetLocked}
                    value={animeTitle}
                    onChange={(e) => setAnimeTitle(e.target.value)}
                    placeholder="Solo Leveling"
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

          {/* Platform Type + Audio Category */}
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
                <span>Audio Category</span>
              </label>
              <select
                value={languageCategory}
                onChange={(e) => setLanguageCategory(e.target.value as LanguageCategory)}
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-medium text-white focus:outline-none focus:border-[var(--rx-accent)]"
              >
                {LANGUAGE_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {LANGUAGE_CATEGORY_LABEL[cat]}
                  </option>
                ))}
              </select>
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
              placeholder="e.g., Telegram 1080p Batch or Ep 1-24 Hindi"
              className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
            />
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
          </div>

          {/* Quality / Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                <span>Quality Tag (Optional)</span>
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
                placeholder="MKV Dual Audio · Ep 1-24"
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
          </div>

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
              {saving ? <Sparkles className="w-4 h-4 animate-pulse" /> : <CheckCircle2 className="w-4 h-4" />}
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
    </div>
  );
};
