import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Github,
  Globe,
  HardDriveDownload,
  Headphones,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Palette,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserCircle2,
  Wifi,
} from 'lucide-react';
import {AIRecommenderPanel} from '../components/AIRecommenderPanel';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {WallpaperFinderPanel} from '../components/WallpaperFinderPanel';
import {useVault} from '../context/VaultContext';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {isMangaMedia} from '../services/anilist';
import {
  APP_VERSION,
  BUILD_DATE,
  THEME_OPTIONS,
  testAiApiKey,
} from '../services/appMeta';
import {
  DEFAULT_SEARCH_TEMPLATES,
  LANGUAGE_CATEGORY_LABEL,
  LANGUAGE_CATEGORY_ORDER,
} from '../services/sheets';
import {AnimeMedia, LanguageCategory, SearchSiteTemplate} from '../types/anime';

type ProfileSection = 'account' | 'appearance' | 'extensions' | 'ai' | 'updates' | 'admin';

interface ProfileAdminViewProps {
  onSelectMedia?: (media: AnimeMedia) => void;
}

export const ProfileAdminView: React.FC<ProfileAdminViewProps> = ({onSelectMedia}) => {
  const {
    user,
    isAdmin,
    watchlistArray,
    searchTemplates,
    sheetCsvUrl,
    sheetLinks,
    sheetSource,
    preferences,
    activeAvatarUrl,
    hasServerAiKey,
    releaseInfo,
    checkingRelease,
    releaseError,
    signIn,
    signOut,
    updatePreferences,
    setCustomAvatar,
    checkGithubUpdates,
    exportBackupJson,
    importBackupJson,
    saveAdminSettings,
    grantAdminUid,
    refreshSheetLinks,
  } = useVault();

  const {isInstalled} = usePWAInstall();
  const [section, setSection] = useState<ProfileSection>('account');
  const [aiTab, setAiTab] = useState<'wallpapers' | 'recommend'>('wallpapers');

  // AI key management
  const [apiKeyDraft, setApiKeyDraft] = useState(preferences.aiApiKey);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<{ok: boolean; text: string} | null>(null);

  // GitHub repo updater
  const [repoInput, setRepoInput] = useState(preferences.githubRepo);

  // Backup / Restore
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Admin state
  const [csvInput, setCsvInput] = useState(sheetCsvUrl);
  const [templatesDraft, setTemplatesDraft] = useState<SearchSiteTemplate[]>(searchTemplates);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteTemplate, setNewSiteTemplate] = useState('https://example.com/search?q={query}');
  const [newSiteLang, setNewSiteLang] = useState<LanguageCategory>('sub');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsErr, setSettingsErr] = useState('');

  const [friendAdminUid, setFriendAdminUid] = useState('');
  const [friendAdminLabel, setFriendAdminLabel] = useState('');
  const [adminGrantMsg, setAdminGrantMsg] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);
  const [swActive, setSwActive] = useState(false);

  useEffect(() => {
    setApiKeyDraft(preferences.aiApiKey);
  }, [preferences.aiApiKey]);

  useEffect(() => {
    setRepoInput(preferences.githubRepo);
  }, [preferences.githubRepo]);

  useEffect(() => {
    setCsvInput(sheetCsvUrl);
  }, [sheetCsvUrl]);

  useEffect(() => {
    setTemplatesDraft(searchTemplates);
  }, [searchTemplates]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => setSwActive(regs.length > 0))
        .catch(() => setSwActive(false));
    }
  }, []);

  const stats = useMemo(() => {
    let episodes = 0;
    let chapters = 0;
    let movies = 0;
    let completed = 0;
    for (const item of watchlistArray) {
      if (isMangaMedia({type: item.mediaType, format: item.format})) {
        chapters += item.episodesWatched || 0;
      } else if (item.format === 'MOVIE') {
        if (item.status === 'completed' || item.episodesWatched >= 1) movies += 1;
      } else {
        episodes += item.episodesWatched || 0;
      }
      if (item.status === 'completed') completed += 1;
    }
    return {episodes, chapters, movies, completed};
  }, [watchlistArray]);

  const handleCopyUid = async () => {
    if (!user) return;
    await navigator.clipboard.writeText(user.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleSaveApiKey = () => {
    updatePreferences({aiApiKey: apiKeyDraft.trim()});
    setAiStatusMsg({
      ok: true,
      text: apiKeyDraft.trim() ? 'Gemini API key saved locally.' : 'Custom key cleared.',
    });
  };

  const handleClearApiKey = () => {
    setApiKeyDraft('');
    updatePreferences({aiApiKey: ''});
    setAiStatusMsg({ok: true, text: 'Custom API key cleared.'});
  };

  const handleTestApiKey = async () => {
    setTestingAi(true);
    setAiStatusMsg(null);
    try {
      const res = await testAiApiKey(apiKeyDraft.trim());
      if (res.ok) {
        setAiStatusMsg({ok: true, text: `Connected cleanly (${res.reply || 'OK'}).`});
      } else {
        setAiStatusMsg({ok: false, text: res.error || 'Connection test failed.'});
      }
    } catch (err) {
      setAiStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reach AI endpoint.',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleCheckUpdates = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = repoInput.trim();
    updatePreferences({githubRepo: cleaned});
    await checkGithubUpdates(cleaned);
  };

  const handleExportJson = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ryuxy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupMsg({ok: true, text: `Exported ${watchlistArray.length} tracked entries.`});
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg(null);
    try {
      const raw = await file.text();
      const {importedCount} = await importBackupJson(raw);
      setBackupMsg({
        ok: true,
        text: `Restored settings & ${importedCount} tracked ${importedCount === 1 ? 'entry' : 'entries'}.`,
      });
    } catch (err) {
      setBackupMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to parse backup JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleAddTemplate = () => {
    const name = newSiteName.trim();
    const urlTemplate = newSiteTemplate.trim();
    if (!name || !urlTemplate.startsWith('http')) return;
    const id =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32) || `site-${Date.now()}`;
    setTemplatesDraft((prev) => [
      ...prev,
      {
        id: `${id}-${Date.now().toString(36)}`,
        name,
        urlTemplate,
        languageCategory: newSiteLang,
      },
    ]);
    setNewSiteName('');
    setNewSiteTemplate('https://example.com/search?q={query}');
  };

  const handleRemoveTemplate = (id: string) => {
    setTemplatesDraft((prev) => prev.filter((t) => t.id !== id));
  };

  const handleUpdateTemplateField = (
    id: string,
    field: 'name' | 'urlTemplate' | 'languageCategory',
    value: string
  ) => {
    setTemplatesDraft((prev) =>
      prev.map((t) => (t.id === id ? {...t, [field]: value} : t))
    );
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsErr('');
    try {
      await saveAdminSettings(csvInput, templatesDraft);
      await refreshSheetLinks();
      setSettingsMsg('Global settings saved and synced.');
      setTimeout(() => setSettingsMsg(''), 3000);
    } catch (err) {
      setSettingsErr(err instanceof Error ? err.message : 'Failed to save admin settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminGrantMsg('');
    try {
      await grantAdminUid(friendAdminUid, friendAdminLabel);
      setFriendAdminUid('');
      setFriendAdminLabel('');
      setAdminGrantMsg('Admin privileges granted.');
    } catch (err) {
      setAdminGrantMsg(err instanceof Error ? err.message : 'Could not grant admin.');
    }
  };

  const sectionTabs: {
    key: ProfileSection;
    label: string;
    icon: React.ComponentType<{className?: string}>;
    badge?: boolean;
  }[] = [
    {key: 'account', label: 'Account', icon: UserCircle2},
    {key: 'appearance', label: 'Themes & Playback', icon: Palette},
    {key: 'extensions', label: 'Extensions', icon: Puzzle},
    {key: 'ai', label: 'AI & Key', icon: KeyRound},
    {key: 'updates', label: 'Updates & Backup', icon: Github, badge: Boolean(releaseInfo?.hasUpdate)},
    {key: 'admin', label: 'Admin Sources', icon: Shield},
  ];

  return (
    <div className="space-y-6 pb-10 max-w-4xl">
      {/* Update Banner when new GitHub release is detected */}
      {releaseInfo?.hasUpdate && (
        <div className="rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-white">
              Update available: {releaseInfo.tagName}
            </div>
            <p className="text-xs text-[var(--rx-accent-text)]">
              You are running {APP_VERSION}. A newer Ryuxy release is published on GitHub.
            </p>
          </div>
          <a
            href={releaseInfo.htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open Release</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Profile Header & Internal Settings Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {sectionTabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSection(tab.key)}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 shrink-0 transition-colors whitespace-nowrap relative ${
                active
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'bg-[var(--rx-surface)]/85 text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="w-2 h-2 rounded-full bg-[var(--rx-secondary)] shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: ACCOUNT & STATS */}
      {section === 'account' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {activeAvatarUrl ? (
                  <img
                    src={activeAvatarUrl}
                    alt={user?.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-2xl object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)] font-display text-xl font-bold shrink-0">
                    {user ? (user.displayName || 'R').charAt(0).toUpperCase() : 'G'}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-white truncate">
                      {user ? user.displayName || 'Ryuxy Member' : 'Guest Mode'}
                    </h2>
                    {isAdmin && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--rx-secondary)]">
                        <Shield className="w-3.5 h-3.5" />
                        Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {user
                      ? user.email
                      : 'Sign in with Google to sync watchlists, manga progress & friend activity'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    {user && (
                      <button
                        onClick={() => void handleCopyUid()}
                        className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 hover:text-slate-200"
                      >
                        <span>UID: {user.uid.slice(0, 12)}...</span>
                        {copiedUid ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSection('ai');
                        setAiTab('wallpapers');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--rx-accent-text)] hover:underline"
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>Find Anime PFP</span>
                    </button>
                    {preferences.customAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => void setCustomAvatar('')}
                        className="text-[11px] font-medium text-slate-400 hover:text-white"
                      >
                        Reset Avatar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {user ? (
                <button
                  onClick={() => void signOut()}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/12 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  onClick={() => void signIn()}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-sm font-semibold shrink-0"
                >
                  Sign in with Google
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/8">
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">Episodes Watched</div>
                <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                  {stats.episodes}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">Chapters Read</div>
                <div className="font-mono text-xl font-bold text-[var(--rx-accent-text)] tabular-nums mt-1">
                  {stats.chapters}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">Movies Watched</div>
                <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                  {stats.movies}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">Completed Titles</div>
                <div className="font-mono text-xl font-bold text-[var(--rx-secondary-text)] tabular-nums mt-1">
                  {stats.completed}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Ryuxy Native App Experience
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Install Ryuxy to your home screen for standalone app launch and offline caching.
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <PWAInstallButton compact />
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: THEMES & PLAYBACK PREFERENCES */}
      {section === 'appearance' && (
        <div className="space-y-6">
          {/* 5-Theme Switcher */}
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Palette className="w-5 h-5 text-[var(--rx-accent-bright)]" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">App Theme</h2>
                <p className="text-xs text-slate-400">
                  Switch surfaces &amp; neon accents across the entire app immediately
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {THEME_OPTIONS.map((t) => {
                const active = preferences.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updatePreferences({theme: t.id})}
                    className={`rounded-2xl p-3.5 text-left border transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-[var(--rx-bg)] border-[var(--rx-accent)] ring-1 ring-[var(--rx-accent)]'
                        : 'bg-[var(--rx-bg)]/60 border-white/8 hover:border-white/25'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                        <span className="truncate">{t.name}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />}
                      </div>
                      <div className="text-xs text-slate-400 truncate">{t.subtitle}</div>
                    </div>
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{backgroundColor: t.bgHex}}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{backgroundColor: t.accentHex}}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{backgroundColor: t.secondaryHex}}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                Match your wallpaper &amp; PFP colors to your active Ryuxy theme.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSection('ai');
                  setAiTab('wallpapers');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>AI Wallpaper &amp; PFP Finder</span>
              </button>
            </div>
          </section>

          {/* Default Audio, Spoiler Protection, Data Saver */}
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[var(--rx-secondary)]" />
                <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                  Default Audio Preference
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Prioritizes and highlights your preferred audio track first on every Anime detail page.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {LANGUAGE_CATEGORY_ORDER.map((cat) => {
                  const active = preferences.defaultAudio === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => updatePreferences({defaultAudio: cat})}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--rx-accent)] text-white'
                          : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/25'
                      }`}
                    >
                      {LANGUAGE_CATEGORY_LABEL[cat]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-white/8 space-y-3">
              {/* Spoiler Protection Toggle */}
              <div className="flex items-center justify-between gap-4 rounded-xl bg-[var(--rx-bg)]/65 border border-white/8 p-3.5">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-[var(--rx-secondary)] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">Spoiler Protection</div>
                    <p className="text-xs text-slate-400">
                      Blur synopses on unfinished titles and hide friend review notes until tapped.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.spoilerProtection}
                  onClick={() =>
                    updatePreferences({spoilerProtection: !preferences.spoilerProtection})
                  }
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    preferences.spoilerProtection ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      preferences.spoilerProtection ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Data Saver Toggle */}
              <div className="flex items-center justify-between gap-4 rounded-xl bg-[var(--rx-bg)]/65 border border-white/8 p-3.5">
                <div className="flex items-start gap-3">
                  <Wifi className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">Data Saver Mode</div>
                    <p className="text-xs text-slate-400">
                      Skip wide hero banner backdrops and load lighter cover art on mobile connections.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.dataSaver}
                  onClick={() => updatePreferences({dataSaver: !preferences.dataSaver})}
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    preferences.dataSaver ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      preferences.dataSaver ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: MANGA EXTENSIONS */}
      {section === 'extensions' && <MangaExtensionsManager />}

      {/* SECTION 4: AI API KEY & RECOMMENDER */}
      {section === 'ai' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[var(--rx-accent-bright)]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Gemini AI API Key
                  </h2>
                  <p className="text-xs text-slate-400">
                    Use your own Gemini API key for AI recommendations (falls back to server config if set)
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono text-[var(--rx-accent-text)]">
                {preferences.aiApiKey.trim()
                  ? 'Custom Key Active'
                  : hasServerAiKey
                  ? 'Server Default Key'
                  : 'Not Configured'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder="AIza..."
                  autoComplete="off"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-3.5 pr-11 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestApiKey()}
                  disabled={testingAi}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {testingAi ? 'Testing...' : 'Test'}
                </button>
                <button
                  type="button"
                  onClick={handleClearApiKey}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-[var(--rx-secondary-soft)] border border-white/10 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>

            {aiStatusMsg && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  aiStatusMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{aiStatusMsg.text}</span>
              </p>
            )}
          </section>

          <div className="flex items-center gap-2 p-1 rounded-xl bg-[var(--rx-surface)] border border-white/10 w-fit">
            <button
              type="button"
              onClick={() => setAiTab('wallpapers')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                aiTab === 'wallpapers'
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Wallpaper &amp; PFP Finder</span>
            </button>
            <button
              type="button"
              onClick={() => setAiTab('recommend')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                aiTab === 'recommend'
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Recommender</span>
            </button>
          </div>

          {aiTab === 'wallpapers' ? (
            <WallpaperFinderPanel />
          ) : (
            <AIRecommenderPanel onSelectMedia={onSelectMedia} />
          )}
        </div>
      )}

      {/* SECTION 5: VERSION DETAILS, GITHUB UPDATES & BACKUP */}
      {section === 'updates' && (
        <div className="space-y-6">
          {/* Version Details & GitHub Checker */}
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Github className="w-5 h-5 text-white" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Version &amp; GitHub Updates
                  </h2>
                  <p className="text-xs text-slate-400">
                    Check a GitHub repository for newer Ryuxy releases
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">App Version</div>
                <div className="font-mono text-base font-bold text-white mt-1">
                  {APP_VERSION}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">Build Date</div>
                <div className="font-mono text-base font-bold text-slate-200 mt-1">
                  {BUILD_DATE}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-3.5">
                <div className="text-xs text-slate-400">PWA Runtime</div>
                <div className="text-sm font-semibold text-[var(--rx-accent-text)] mt-1">
                  {isInstalled
                    ? 'Installed Standalone'
                    : swActive
                    ? 'Offline Cache Ready'
                    : 'Browser Session'}
                </div>
              </div>
            </div>

            <form onSubmit={(e) => void handleCheckUpdates(e)} className="space-y-2.5 pt-2 border-t border-white/8">
              <label className="block text-xs font-medium text-slate-300">
                GitHub Repository (<code className="font-mono">owner/repo</code>)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="owner/ryuxy"
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <button
                  type="submit"
                  disabled={checkingRelease}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingRelease ? 'animate-spin' : ''}`} />
                  <span>{checkingRelease ? 'Checking...' : 'Check Updates'}</span>
                </button>
              </div>
            </form>

            {releaseError && (
              <p className="text-xs text-[var(--rx-secondary-text)]">{releaseError}</p>
            )}

            {releaseInfo && !releaseError && (
              <div className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-white">
                    {releaseInfo.hasUpdate
                      ? `New Release Available: ${releaseInfo.tagName}`
                      : `Up to Date (${releaseInfo.tagName})`}
                  </div>
                  <p className="text-xs text-slate-400">
                    {releaseInfo.name}
                    {releaseInfo.publishedAt
                      ? ` · Published ${new Date(releaseInfo.publishedAt).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>
                <a
                  href={releaseInfo.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <span>View Release</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </section>

          {/* Backup & Restore JSON */}
          <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <HardDriveDownload className="w-5 h-5 text-[var(--rx-secondary)]" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Backup &amp; Restore
                </h2>
                <p className="text-xs text-slate-400">
                  Export or restore your anime &amp; manga progress, preferences, and reader extensions as JSON
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportJson}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Restore from JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportJson(e)}
                className="hidden"
              />
            </div>

            {backupMsg && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  backupMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{backupMsg.text}</span>
              </p>
            )}
          </section>
        </div>
      )}

      {/* SECTION 6: ADMIN CONTROLS */}
      {section === 'admin' && (
        <section className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-[var(--rx-secondary)]" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Admin Settings &amp; Link Sources
                </h2>
                <p className="text-xs text-slate-400">
                  {isAdmin
                    ? 'Manage global Google Sheet links & streaming site audio categories.'
                    : 'Read-only preview. Only designated group admins can modify global templates.'}
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-400 tabular-nums">
              {sheetLinks.length} links loaded ({sheetSource})
            </div>
          </div>

          {/* Google Sheet CSV URL */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Published Google Sheet CSV URL</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={csvInput}
                disabled={!isAdmin}
                onChange={(e) => setCsvInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)] disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => void refreshSheetLinks()}
                className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/12 text-xs font-medium text-white flex items-center justify-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Now</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 font-mono break-all">
              Columns: anilist_id, anime_title, button_label, platform_type, url, quality_tag, language_category (hindi_dub | eng_dub | sub | multi), notes
            </p>
          </div>

          {/* Auto-Search Templates with languageCategory */}
          <div className="space-y-3 pt-4 border-t border-white/8">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Globe className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <span>Global Auto-Search Website Templates</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setTemplatesDraft(DEFAULT_SEARCH_TEMPLATES)}
                  className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Defaults</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {templatesDraft.map((site) => (
                <div
                  key={site.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl bg-[var(--rx-bg)]/70 p-2.5 border border-white/8"
                >
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={site.name}
                    onChange={(e) => handleUpdateTemplateField(site.id, 'name', e.target.value)}
                    className="sm:col-span-3 min-h-[40px] rounded-lg bg-[var(--rx-surface)] border border-white/10 px-3 text-xs font-medium text-white disabled:opacity-65"
                  />
                  <input
                    type="url"
                    disabled={!isAdmin}
                    value={site.urlTemplate}
                    onChange={(e) =>
                      handleUpdateTemplateField(site.id, 'urlTemplate', e.target.value)
                    }
                    className="sm:col-span-5 min-h-[40px] rounded-lg bg-[var(--rx-surface)] border border-white/10 px-3 text-xs font-mono text-slate-200 disabled:opacity-65"
                  />
                  <select
                    disabled={!isAdmin}
                    value={site.languageCategory || 'sub'}
                    onChange={(e) =>
                      handleUpdateTemplateField(site.id, 'languageCategory', e.target.value)
                    }
                    aria-label={`${site.name} audio category`}
                    className="sm:col-span-3 min-h-[40px] rounded-lg bg-[var(--rx-surface)] border border-white/10 px-2.5 text-xs text-white disabled:opacity-65"
                  >
                    {LANGUAGE_CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {LANGUAGE_CATEGORY_LABEL[cat]}
                      </option>
                    ))}
                  </select>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTemplate(site.id)}
                      aria-label={`Remove ${site.name}`}
                      className="sm:col-span-1 min-h-[40px] rounded-lg bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="Site Name"
                  className="sm:col-span-3 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                />
                <input
                  type="url"
                  value={newSiteTemplate}
                  onChange={(e) => setNewSiteTemplate(e.target.value)}
                  placeholder="https://site.to/search?q={query}"
                  className="sm:col-span-5 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-slate-200"
                />
                <select
                  value={newSiteLang}
                  onChange={(e) => setNewSiteLang(e.target.value as LanguageCategory)}
                  aria-label="New site audio category"
                  className="sm:col-span-2 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-2.5 text-xs text-white"
                >
                  {LANGUAGE_CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {LANGUAGE_CATEGORY_LABEL[cat]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddTemplate}
                  className="sm:col-span-2 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            )}

            {isAdmin && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <div>
                  {settingsMsg && (
                    <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{settingsMsg}</span>
                    </p>
                  )}
                  {settingsErr && <p className="text-xs text-[var(--rx-secondary)]">{settingsErr}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveSettings()}
                  disabled={savingSettings}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSettings ? 'Saving...' : 'Save Settings to Cloud'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Grant Admin UID */}
          {isAdmin && (
            <form
              onSubmit={(e) => void handleGrantAdmin(e)}
              className="pt-4 border-t border-white/8 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <UserCheck className="w-4 h-4 text-sky-400" />
                <span>Grant Admin Access to a Friend (by UID)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={friendAdminUid}
                  onChange={(e) => setFriendAdminUid(e.target.value)}
                  required
                  placeholder="Friend's Firebase UID"
                  className="sm:col-span-6 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={friendAdminLabel}
                  onChange={(e) => setFriendAdminLabel(e.target.value)}
                  placeholder="Name / Label"
                  className="sm:col-span-4 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[42px] rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-xs font-semibold text-white"
                >
                  Grant
                </button>
              </div>
              {adminGrantMsg && <p className="text-xs text-emerald-400">{adminGrantMsg}</p>}
            </form>
          )}
        </section>
      )}

      {/* Creator Credit Footer */}
      <footer className="pt-4 border-t border-white/8 text-center">
        <p className="text-xs font-medium text-slate-400">Created by: Nilesh Parmar</p>
      </footer>
    </div>
  );
};
