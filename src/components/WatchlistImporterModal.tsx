import React, {useRef, useState} from 'react';
import {
  Check,
  Download,
  FileCode2,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {BulkImportItem, useVault} from '../context/VaultContext';
import {fetchAniListUserList, getPreferredTitle, searchAnime, searchManga} from '../services/anilist';
import {fetchMalImport, normalizeImportedWatchlist} from '../services/appMeta';
import {AnimeMedia, WatchStatus} from '../types/anime';

interface WatchlistImporterModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportTab = 'anilist' | 'mal' | 'text' | 'screenshot';

interface PreviewRow {
  key: string;
  selected: boolean;
  rawTitle: string;
  anime: AnimeMedia | null;
  status: WatchStatus;
  episodesWatched: number;
  rating: number | null;
}

export const WatchlistImporterModal: React.FC<WatchlistImporterModalProps> = ({
  open,
  onClose,
}) => {
  const {preferences, bulkImportWatchlist} = useVault();
  const [tab, setTab] = useState<ImportTab>('anilist');
  const [username, setUsername] = useState('');
  const [rawText, setRawText] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [step, setStep] = useState<'input' | 'matching' | 'preview' | 'done'>('input');
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [importedCount, setImportedCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageBase64(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleFileTextPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRawText(reader.result);
    };
    reader.readAsText(file);
  };

  const startParse = async () => {
    setErrorMsg('');
    setStep('matching');
    setProgressPct(10);
    setProgressLabel('Fetching watchlist entries...');

    try {
      if (tab === 'anilist') {
        if (!username.trim()) throw new Error('Enter your AniList username.');
        const rows = await fetchAniListUserList(username.trim());
        if (rows.length === 0) throw new Error('No anime/manga entries found for that AniList user.');
        setProgressPct(100);
        setPreviewRows(
          rows.map((r, idx) => {
            const media: AnimeMedia = {
              id: r.anilistId,
              idMal: r.malId,
              type: r.mediaType,
              countryOfOrigin: r.countryOfOrigin ?? null,
              title: {
                english: r.title,
                romaji: r.title,
                native: null,
              },
              coverImage: {
                large: r.coverImage || null,
                extraLarge: r.coverImage || null,
                color: null,
              },
              bannerImage: null,
              description: null,
              genres: r.genres,
              averageScore: null,
              popularity: null,
              format: r.format,
              episodes: r.mediaType === 'ANIME' ? r.totalEpisodes : null,
              chapters: r.mediaType === 'MANGA' ? r.totalEpisodes : null,
              volumes: null,
              duration: null,
              status: null,
              startDate: null,
              endDate: null,
              season: null,
              seasonYear: null,
              nextAiringEpisode: null,
            };
            return {
              key: `al-${r.anilistId}-${idx}`,
              selected: true,
              rawTitle: r.title,
              anime: media,
              status: r.status,
              episodesWatched: r.episodesWatched,
              rating: r.rating,
            };
          })
        );
        setStep('preview');
        return;
      }

      const candidates =
        tab === 'mal'
          ? await fetchMalImport(username.trim())
          : await normalizeImportedWatchlist({
              rawText: tab === 'text' ? rawText : undefined,
              imageBase64: tab === 'screenshot' ? imageBase64 : undefined,
              imageMimeType: imageMime,
              apiKey: preferences.aiApiKey,
            });

      if (candidates.length === 0) {
        throw new Error('Could not detect any anime or manga titles from that source.');
      }

      const matched: PreviewRow[] = [];
      const capped = candidates.slice(0, 120);
      for (let i = 0; i < capped.length; i += 1) {
        const item = capped[i];
        setProgressLabel(`Matching ${i + 1}/${capped.length}: ${item.title}`);
        setProgressPct(Math.round(((i + 1) / capped.length) * 90) + 10);
        try {
          const found =
            item.mediaType === 'MANGA'
              ? await searchManga({search: item.title, page: 1, perPage: 1})
              : await searchAnime({search: item.title, page: 1, perPage: 1});
          matched.push({
            key: `imp-${i}-${item.title}`,
            selected: Boolean(found[0]),
            rawTitle: item.title,
            anime: found[0] ?? null,
            status: item.status,
            episodesWatched: item.progress,
            rating: item.rating,
          });
        } catch {
          matched.push({
            key: `imp-${i}-${item.title}`,
            selected: false,
            rawTitle: item.title,
            anime: null,
            status: item.status,
            episodesWatched: item.progress,
            rating: item.rating,
          });
        }
      }

      setPreviewRows(matched);
      setStep('preview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
      setStep('input');
    }
  };

  const confirmImport = async () => {
    const ready: BulkImportItem[] = previewRows
      .filter((r) => r.selected && r.anime)
      .map((r) => ({
        anime: r.anime!,
        status: r.status,
        episodesWatched: r.episodesWatched,
        rating: r.rating,
      }));
    if (ready.length === 0) {
      setErrorMsg('Select at least one matched title to import.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await bulkImportWatchlist(ready);
      setImportedCount(res.importedCount);
      setStep('done');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch save failed.');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = previewRows.filter((r) => r.selected && r.anime).length;

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="rx-glass-panel w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center">
              <Download className="w-5 h-5 text-[var(--rx-accent-bright)]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">Import Watchlist</h2>
              <p className="text-xs text-slate-400">
                Sync from AniList, MyAnimeList, XML/JSON, text, or screenshots
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close importer"
            className="h-10 w-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {step === 'input' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    {id: 'anilist', label: 'AniList User'},
                    {id: 'mal', label: 'MAL User'},
                    {id: 'text', label: 'XML / JSON / Text'},
                    {id: 'screenshot', label: 'Screenshot AI'},
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setErrorMsg('');
                    }}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border transition ${
                      tab === item.id
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {(tab === 'anilist' || tab === 'mal') && (
                <div className="rx-glass-card rounded-2xl p-4 space-y-3">
                  <label className="block text-xs font-semibold text-slate-300">
                    {tab === 'anilist' ? 'AniList Public Username' : 'MyAnimeList Public Username'}
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={tab === 'anilist' ? 'e.g. strawhat_user' : 'e.g. mal_user'}
                    className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  <p className="text-xs text-slate-400">
                    Your {tab === 'anilist' ? 'AniList' : 'MAL'} anime &amp; manga list must be set to Public.
                  </p>
                </div>
              )}

              {tab === 'text' && (
                <div className="rx-glass-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <FileCode2 className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                      Paste List, MAL XML, or JSON
                    </label>
                    <label className="cursor-pointer text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      Load File
                      <input
                        type="file"
                        accept=".txt,.xml,.json,.csv"
                        onChange={handleFileTextPick}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={6}
                    placeholder={'Attack on Titan - Completed 10/10\nSolo Leveling - Ep 12\nJujutsu Kaisen - Watching'}
                    className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              )}

              {tab === 'screenshot' && (
                <div className="rx-glass-card rounded-2xl p-4 space-y-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImagePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full py-8 rounded-2xl border-2 border-dashed border-white/15 hover:border-[var(--rx-accent)]/60 flex flex-col items-center justify-center gap-2 text-slate-300 transition"
                  >
                    <ImagePlus className="w-7 h-7 text-[var(--rx-accent-bright)]" />
                    <span className="text-xs font-semibold">
                      {imageBase64 ? 'Tap to choose a different screenshot' : 'Upload a watchlist screenshot'}
                    </span>
                  </button>
                  {imageBase64 && (
                    <img
                      src={imageBase64}
                      alt="Watchlist upload"
                      className="w-full max-h-48 object-contain rounded-xl bg-black/40"
                    />
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 px-3 py-2.5 rounded-xl">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={() => void startParse()}
                className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Scan &amp; Preview Matches
              </button>
            </>
          )}

          {step === 'matching' && (
            <div className="py-10 space-y-4 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--rx-accent-bright)] mx-auto" />
              <div className="text-sm font-semibold text-white">{progressLabel || 'Processing...'}</div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--rx-accent)] transition-all duration-300"
                  style={{width: `${progressPct}%`}}
                />
              </div>
              <div className="text-xs text-slate-400">{progressPct}% complete</div>
            </div>
          )}

          {step === 'preview' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300 font-medium">
                  Matched <strong className="text-white">{selectedCount}</strong> of {previewRows.length} titles
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewRows((prev) =>
                        prev.map((r) => ({...r, selected: Boolean(r.anime)}))
                      )
                    }
                    className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                  >
                    Select Matched
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('input')}
                    className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                  >
                    Back
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 px-3 py-2 rounded-xl">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1">
                {previewRows.map((row) => (
                  <label
                    key={row.key}
                    className={`rx-glass-card rounded-xl p-2.5 flex items-center gap-3 cursor-pointer ${
                      !row.anime ? 'opacity-50' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={row.selected}
                      disabled={!row.anime}
                      onChange={(e) =>
                        setPreviewRows((prev) =>
                          prev.map((p) =>
                            p.key === row.key ? {...p, selected: e.target.checked} : p
                          )
                        )
                      }
                      className="h-4 w-4 accent-[var(--rx-accent)]"
                    />
                    {row.anime?.coverImage?.large && (
                      <img
                        src={row.anime.coverImage.large}
                        alt={row.rawTitle}
                        className="w-10 h-14 object-cover rounded-lg shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {row.anime ? getPreferredTitle(row.anime.title) : row.rawTitle}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {row.anime ? (
                          <>
                            {row.status.replace('_', ' ')} · Progress: {row.episodesWatched}
                            {row.rating ? ` · ★ ${row.rating}/10` : ''}
                          </>
                        ) : (
                          'No AniList match found'
                        )}
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              <button
                type="button"
                disabled={saving || selectedCount === 0}
                onClick={() => void confirmImport()}
                className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving {selectedCount} titles...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Import {selectedCount} Titles
                  </>
                )}
              </button>
            </>
          )}

          {step === 'done' && (
            <div className="py-10 text-center space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center mx-auto">
                <Check className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Watchlist Imported!</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Successfully synced {importedCount} titles to your Ryuxy cloud library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('input');
                  onClose();
                }}
                className="rx-pill-cta px-6 min-h-10 rounded-xl text-sm font-semibold text-white"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
