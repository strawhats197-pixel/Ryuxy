import React, {useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Check,
  Download,
  Globe,
  HelpCircle,
  Loader2,
  MessageCircle,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  LOCAL_DEVICE_MODE_MESSAGE,
  hasConfiguredCloudBackend,
  wakeServerProgressive,
} from '../services/appMeta';
import {
  deriveExtensionRepoName,
  fetchExtensionRepoCatalog,
  normalizeExtensionRepoUrl,
  pingSuwayomiServer,
} from '../services/suwayomi';
import {isSafeExternalUrl} from '../services/urlSafety';
import {SuwayomiExtension} from '../types/anime';

import {getFirebaseIdToken} from '../lib/firebase';

const ExtensionIcon: React.FC<{src?: string; name: string}> = ({src, name}) => {
  const [failed, setFailed] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailed(false);
    setResolvedSrc(null);
    if (!src || !src.includes('/api/suwayomi/image')) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    void (async () => {
      try {
        const token = await getFirebaseIdToken();
        const res = await fetch(src, {
          headers: token ? {Authorization: `Bearer ${token}`} : undefined,
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          if (!cancelled) setFailed(true);
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedSrc(objectUrl);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  const effectiveSrc = src?.includes('/api/suwayomi/image') ? resolvedSrc : src;

  if (!src || failed || (src.includes('/api/suwayomi/image') && !effectiveSrc)) {
    return (
      <div className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
        <Puzzle className="w-4 h-4 text-slate-400" />
      </div>
    );
  }
  return (
    <img
      src={effectiveSrc || src}
      alt={name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-9 h-9 rounded-lg object-cover bg-white/5 shrink-0"
    />
  );
};

interface MangaExtensionsManagerProps {
  onAskInSquadLounge?: () => void;
}

export const MangaExtensionsManager: React.FC<MangaExtensionsManagerProps> = ({
  onAskInSquadLounge,
}) => {
  const {
    mangaExtensions,
    addMangaExtension,
    toggleMangaExtension,
    removeMangaExtension,
    resetMangaExtensions,
    extensionRepos,
    installedExtPkgs,
    addExtensionRepo,
    removeExtensionRepo,
    installUserExtension,
    uninstallUserExtension,
  } = useVault();

  const [repoName, setRepoName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [repoErr, setRepoErr] = useState('');
  const [catalog, setCatalog] = useState<SuwayomiExtension[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [serverWaking, setServerWaking] = useState(false);
  const [wakeStatusText, setWakeStatusText] = useState('');
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const wakeAbortRef = React.useRef<AbortController | null>(null);
  const mountedRef = React.useRef(true);
  const [extSearch, setExtSearch] = useState('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      wakeAbortRef.current?.abort();
      wakeAbortRef.current = null;
    };
  }, []);
  const [langFilter, setLangFilter] = useState<string>('en');
  const [busyPkg, setBusyPkg] = useState<string | null>(null);
  const [extActionMsg, setExtActionMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [showWebFallback, setShowWebFallback] = useState(false);
  const [showRepoGuide, setShowRepoGuide] = useState(false);

  const [name, setName] = useState('');
  const [urlTemplate, setUrlTemplate] = useState('https://example.com/search?q={query}');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    fetchExtensionRepoCatalog(extensionRepos)
      .then((list) => {
        if (active) setCatalog(list);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    if (!hasConfiguredCloudBackend()) {
      setServerOnline(false);
      setServerWaking(false);
      setWakeStatusText(LOCAL_DEVICE_MODE_MESSAGE);
    } else {
      setServerWaking(true);
      setWakeStatusText('Checking cloud reader...');
      pingSuwayomiServer()
        .then((online) => {
          if (active) setServerOnline(online);
        })
        .finally(() => {
          if (active) {
            setServerWaking(false);
            setWakeStatusText('');
          }
        });
    }

    return () => {
      active = false;
      wakeAbortRef.current?.abort();
    };
  }, [extensionRepos]);

  const installedSet = useMemo(() => new Set(installedExtPkgs), [installedExtPkgs]);

  const languages = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach((e) => counts.set(e.lang, (counts.get(e.lang) ?? 0) + 1));
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([l]) => l);
    return ['all', ...Array.from(new Set(['en', 'all', ...top]))];
  }, [catalog]);

  const matchedExtensions = useMemo(() => {
    const q = extSearch.trim().toLowerCase();
    return catalog
      .filter((e) => !e.isObsolete && !e.isNsfw)
      .filter((e) => (langFilter === 'all' ? true : e.lang === langFilter || e.lang === 'all'))
      .filter((e) =>
        !q ? true : e.name.toLowerCase().includes(q) || e.pkgName.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const ai = installedSet.has(a.pkgName) ? 0 : 1;
        const bi = installedSet.has(b.pkgName) ? 0 : 1;
        if (ai !== bi) return ai - bi;
        return a.name.localeCompare(b.name);
      });
  }, [catalog, extSearch, langFilter, installedSet]);

  const filteredExtensions = useMemo(
    () => matchedExtensions.slice(0, 120),
    [matchedExtensions]
  );

  const handleRetryWake = async () => {
    wakeAbortRef.current?.abort();
    const controller = new AbortController();
    wakeAbortRef.current = controller;

    setServerWaking(true);
    setExtActionMsg(null);
    try {
      const wakeRes = await wakeServerProgressive({
        maxDurationMs: 45_000,
        intervalMs: 3_000,
        signal: controller.signal,
        onProgress: (_, msg) => {
          if (mountedRef.current && !controller.signal.aborted) {
            setWakeStatusText(msg);
          }
        },
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (wakeRes.online) {
        const suwayomiReady = await pingSuwayomiServer();
        if (!mountedRef.current || controller.signal.aborted) return;
        setServerOnline(suwayomiReady);
        setExtActionMsg({
          ok: true,
          text: suwayomiReady
            ? 'Cloud reader is online and synced.'
            : 'Backend is online; built-in manga sources remain active.',
        });
      } else {
        setServerOnline(false);
        setExtActionMsg({
          ok: true,
          text: wakeRes.statusText || LOCAL_DEVICE_MODE_MESSAGE,
        });
      }
    } finally {
      if (wakeAbortRef.current === controller) {
        wakeAbortRef.current = null;
      }
      if (mountedRef.current) {
        setServerWaking(false);
        setWakeStatusText('');
      }
    }
  };

  const handleAddRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepoErr('');
    setExtActionMsg(null);
    const normalizedUrl = normalizeExtensionRepoUrl(repoUrl);
    if (!isSafeExternalUrl(normalizedUrl, false)) {
      setRepoErr('Enter a valid GitHub repo (e.g. Kareadita/tach-extension), URL, or index.min.json.');
      return;
    }
    try {
      await addExtensionRepo(normalizedUrl, repoName.trim() || undefined);
      if (!mountedRef.current) return;
      setRepoName('');
      setRepoUrl('');
      setExtActionMsg({ok: true, text: 'Extension repository added. Merging catalog...'});
    } catch (err) {
      if (!mountedRef.current) return;
      setRepoErr(err instanceof Error ? err.message : 'Unable to add repository.');
    }
  };

  const handleToggleInstall = async (ext: SuwayomiExtension) => {
    setBusyPkg(ext.pkgName);
    setExtActionMsg(null);
    try {
      if (installedSet.has(ext.pkgName)) {
        await uninstallUserExtension(ext.pkgName);
        if (!mountedRef.current) return;
        setExtActionMsg({
          ok: true,
          text: `Removed ${ext.name} from your active sources.`,
        });
      } else {
        setServerWaking(Boolean(serverOnline));
        const installed = await installUserExtension(ext.pkgName, ext.repoUrl, ext.apkUrl);
        if (!mountedRef.current) return;
        if (installed) {
          setExtActionMsg({
            ok: true,
            text: serverOnline
              ? `Installed ${ext.name} — ready to read!`
              : `Enabled ${ext.name} locally — built-in sources active.`,
          });
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setExtActionMsg({
        ok: false,
        text:
          err instanceof Error
            ? `Saved ${ext.name} locally (${err.message})`
            : `Updated ${ext.name} locally.`,
      });
    } finally {
      if (mountedRef.current) {
        setBusyPkg(null);
        setServerWaking(false);
      }
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = name.trim();
    const cleanUrl = urlTemplate.trim();
    if (!cleanName) {
      setError('Enter an extension name.');
      return;
    }
    if (!isSafeExternalUrl(cleanUrl, false)) {
      setError('URL template must start with http:// or https://');
      return;
    }
    addMangaExtension(cleanName, cleanUrl);
    setName('');
    setUrlTemplate('https://example.com/search?q={query}');
  };

  const handleAskInSquadLounge = () => {
    if (onAskInSquadLounge) {
      onAskInSquadLounge();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ryuxy:open-squad-lounge'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Suwayomi + Keiyoushi Per-User Extension Manager */}
      <div className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4 relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Puzzle className="w-5 h-5 text-[var(--rx-accent-bright)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                  Ryuxy Manga Extensions ({installedExtPkgs.length} installed)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRepoGuide((prev) => !prev)}
                  aria-expanded={showRepoGuide}
                  aria-label="Repo Discovery Guide"
                  title="Repo Discovery Guide"
                  className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                    showRepoGuide
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-white/[0.06] hover:bg-white/12 border-white/15 text-slate-300 hover:text-white'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Ryuxy-compatible repos &amp; 1-tap extension installs ({catalog.length} cataloged)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            {serverWaking ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
                <Loader2 className="w-3 h-3 animate-spin" />
                {wakeStatusText || 'Waking cloud server...'}
              </span>
            ) : serverOnline ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                Cloud Reader Ready
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-200 border border-emerald-400/30">
                  {hasConfiguredCloudBackend()
                    ? 'Cloud Reader Offline · Built-in Sources Active'
                    : 'Local Device Mode Active · Built-in Sources Ready'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRetryWake()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry Wake</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Compact ? Info Popover for Repo Discovery Guide */}
        {showRepoGuide && (
          <div className="rounded-xl border border-amber-400/35 bg-[#12100a]/95 p-3.5 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Repo Discovery Guide</span>
              </div>
              <button
                type="button"
                onClick={handleAskInSquadLounge}
                className="min-h-[30px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <MessageCircle className="w-3 h-3 shrink-0" />
                <span>Ask in Squad Lounge</span>
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Paste any valid Mihon, Tachiyomi, or Aniyomi JSON repository link (ending in{' '}
              <span className="font-mono text-amber-200">index.min.json</span> or{' '}
              <span className="font-mono text-amber-200">owner/repo</span>) from GitHub or ask fellow readers in Squad Lounge.
            </p>
          </div>
        )}

        {/* Extension Repositories */}
        <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/10 p-3 space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span>Extension Repos ({extensionRepos.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {extensionRepos.map((r) => {
              const displayLabel =
                !r.name || r.name === 'raw.githubusercontent.com'
                  ? deriveExtensionRepoName(r.url)
                  : r.name;
              return (
                <span
                  key={r.id}
                  title={r.url}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--rx-surface)] border border-white/10 text-xs text-slate-200"
                >
                  <span className="truncate max-w-[220px]">{displayLabel}</span>
                  {!r.isDefault && (
                    <button
                      type="button"
                      onClick={() => void removeExtensionRepo(r.id)}
                      aria-label={`Remove repo ${displayLabel}`}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
          <form onSubmit={(e) => void handleAddRepo(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder="Repo Name (optional)"
              className="sm:col-span-3 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
            />
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="GitHub owner/repo, repo URL, or index.min.json..."
              className="sm:col-span-7 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Repo
            </button>
          </form>
          {repoErr && <p className="text-xs text-rose-300">{repoErr}</p>}
        </div>

        {/* Search + Lang Filter */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={extSearch}
              onChange={(e) => setExtSearch(e.target.value)}
              placeholder="Search extensions (Asura Scans, MangaDex, Comick...)"
              className="w-full min-h-[40px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {Array.from(new Set(languages)).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLangFilter(lang)}
                className={`px-3 min-h-[38px] rounded-xl text-xs font-semibold uppercase shrink-0 border ${
                  langFilter === lang
                    ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                    : 'bg-[var(--rx-bg)] border-white/10 text-slate-300'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        {extActionMsg && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              extActionMsg.ok
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
            }`}
          >
            {extActionMsg.text}
          </div>
        )}

        {loadingCatalog ? (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--rx-accent-bright)]" />
            <span>Loading Ryuxy extension catalog...</span>
          </div>
        ) : filteredExtensions.length === 0 ? (
          <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-5 text-center text-xs text-slate-400">
            No extensions matched &ldquo;{extSearch}&rdquo;.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-0.5">
              {filteredExtensions.map((ext) => {
                const isInstalled = installedSet.has(ext.pkgName);
                const isBusy = busyPkg === ext.pkgName;
                return (
                  <div
                    key={ext.pkgName}
                    className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ExtensionIcon src={ext.iconUrl} name={ext.name} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{ext.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase truncate">
                          {ext.lang} {ext.versionName ? `· v${ext.versionName}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleInstall(ext)}
                      className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition disabled:opacity-65 ${
                        isInstalled
                          ? 'bg-emerald-500/20 hover:bg-rose-500/25 border border-emerald-400/35 hover:border-rose-400/40 text-emerald-200 hover:text-rose-200'
                          : 'bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{isInstalled ? 'Removing...' : 'Installing...'}</span>
                        </>
                      ) : isInstalled ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Installed</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Install</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
            {matchedExtensions.length > filteredExtensions.length && (
              <p className="text-[11px] text-slate-400 text-center">
                Showing {filteredExtensions.length} of {matchedExtensions.length} matching extensions — search to narrow results
              </p>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Web Fallback Reader Templates */}
      <div className="rounded-2xl bg-[var(--rx-surface)]/75 border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowWebFallback((v) => !v)}
            className="flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <BookOpen className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>
              Web Fallback Reader Sources ({mangaExtensions.filter((e) => e.enabled).length} enabled)
            </span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowWebFallback((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-white/5 text-[11px] text-slate-300"
            >
              {showWebFallback ? 'Hide' : 'Manage'}
            </button>
            <button
              type="button"
              onClick={resetMangaExtensions}
              className="px-2.5 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {showWebFallback && (
          <div className="space-y-3 pt-1">
            <div className="space-y-2">
              {mangaExtensions.map((ext) => (
                <div
                  key={ext.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 px-3 py-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ext.enabled}
                      onClick={() => toggleMangaExtension(ext.id)}
                      className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                        ext.enabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          ext.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{ext.name}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {ext.urlTemplate}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMangaExtension(ext.id)}
                    aria-label={`Remove ${ext.name}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Site Name"
                className="sm:col-span-4 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
              />
              <input
                type="url"
                value={urlTemplate}
                onChange={(e) => setUrlTemplate(e.target.value)}
                placeholder="https://site.com/search?q={query}"
                className="sm:col-span-6 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-slate-200"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--rx-accent)] text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
            {error && <p className="text-xs text-[var(--rx-secondary-text)]">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
