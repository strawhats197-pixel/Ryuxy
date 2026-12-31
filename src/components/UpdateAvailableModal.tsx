import React from 'react';
import {createPortal} from 'react-dom';
import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {useAppUpdater} from '../context/AppUpdateContext';
import {
  isNativeAndroidUpdaterAvailable,
  parseStructuredReleaseNotes,
  RYUXY_WEBSITE_URL,
} from '../services/appMeta';

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSpeedMb(bps: number): string {
  if (!bps || bps <= 0) return '';
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
}

export const UpdateAvailableModal: React.FC = () => {
  const {
    installedVersion,
    isNativeAndroid,
    release,
    swUpdateAvailable,
    modalOpen,
    downloadPhase,
    downloadPercent,
    bytesDownloaded,
    totalBytes,
    downloadSpeedBps,
    downloadError,
    closeModal,
    skipThisVersion,
    startDownloadUpdate,
    cancelDownloadUpdate,
    installDownloadedApk,
    grantInstallPermissionAndInstall,
    applySwUpdate,
  } = useAppUpdater();

  if (!modalOpen) return null;
  if (!release?.hasUpdate && !swUpdateAvailable) return null;

  const hasApk = Boolean(release?.apkAsset?.downloadUrl);
  const nativeInstallerReady = isNativeAndroid && isNativeAndroidUpdaterAvailable();
  const downloadedMb = formatBytesMb(bytesDownloaded);
  const totalMb = formatBytesMb(totalBytes || release?.apkAsset?.sizeBytes || 0);
  const speedMb = formatSpeedMb(downloadSpeedBps);
  const openApkInBrowser = () => {
    const url = release?.apkAsset?.downloadUrl || RYUXY_WEBSITE_URL;
    if (Capacitor.isNativePlatform()) {
      void Browser.open({url}).catch(() => undefined);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };
  const structuredNotes = release?.hasUpdate
    ? parseStructuredReleaseNotes(release.body, release.tagName, release.publishedAt)
    : null;

  return createPortal(
    <div
      className="liquid-glass-scrim fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ryuxy Update Available"
    >
      <div className="liquid-glass-surface w-full max-w-md sm:max-w-lg max-h-[84dvh] overflow-y-auto rounded-[28px]">
        <div className="p-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-text)] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rx-accent-text)]">
                  New Update Available
                </span>
                {structuredNotes && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 text-[10px] font-bold text-[var(--rx-accent-text)]">
                    {structuredNotes.codename}
                  </span>
                )}
              </div>
              <h2 className="font-display text-lg font-bold text-[var(--rx-text)] truncate">
                {release?.hasUpdate ? `Ryuxy ${release.tagName}` : 'Web App Update Ready'}
              </h2>
              {release?.hasUpdate && (
                <p className="text-xs text-[var(--rx-text-muted)] tabular-nums">
                  Installed: {installedVersion} → Latest: {release.tagName}
                  {release.apkAsset && totalMb ? ` · ${totalMb}` : ''}
                  {structuredNotes?.publishedLabel ? ` · ${structuredNotes.publishedLabel}` : ''}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => closeModal(true)}
            aria-label="Dismiss update notification"
            className="liquid-glass-close-orb h-9 w-9 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {release?.hasUpdate && structuredNotes && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--rx-text)]">Release Highlights</div>
              <div className="max-h-56 overflow-y-auto rounded-2xl bg-[var(--rx-bg)]/70 border border-[var(--rx-border)] p-3.5 space-y-3 text-xs leading-relaxed">
                {structuredNotes.whatsNew.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      What&apos;s New
                    </div>
                    <ul className="space-y-1 text-[var(--rx-text-muted)]">
                      {structuredNotes.whatsNew.map((line, i) => (
                        <li key={`new-${i}`} className="flex gap-2">
                          <span className="text-emerald-400 shrink-0">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {structuredNotes.improvements.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Improvements &amp; Changes
                    </div>
                    <ul className="space-y-1 text-[var(--rx-text-muted)]">
                      {structuredNotes.improvements.map((line, i) => (
                        <li key={`imp-${i}`} className="flex gap-2">
                          <span className="text-sky-400 shrink-0">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {structuredNotes.bugFixes.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                      Bug Fixes
                    </div>
                    <ul className="space-y-1 text-[var(--rx-text-muted)]">
                      {structuredNotes.bugFixes.map((line, i) => (
                        <li key={`fix-${i}`} className="flex gap-2">
                          <span className="text-rose-400 shrink-0">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {structuredNotes.importantNotes.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      Important Notes
                    </div>
                    <ul className="space-y-1 text-[var(--rx-text-muted)]">
                      {structuredNotes.importantNotes.map((line, i) => (
                        <li key={`note-${i}`} className="flex gap-2">
                          <span className="text-amber-400 shrink-0">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {downloadPhase === 'downloading' && (
            <div className="rounded-2xl bg-[var(--rx-bg)]/70 border border-[var(--rx-border)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--rx-text)]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--rx-accent-bright)]" />
                  <span>Downloading {release?.apkAsset?.name || 'APK'}...</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--rx-accent-text)]">
                  {downloadPercent > 0 ? `${downloadPercent}%` : downloadedMb || 'Starting...'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${downloadPercent <= 0 ? 0 : Math.min(100, Math.max(2, downloadPercent))}%`,
                    background:
                      'linear-gradient(90deg, var(--rx-accent), var(--rx-accent-bright))',
                  }}
                />
              </div>
              {(downloadedMb || totalMb || speedMb) && (
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                  <span>
                    {downloadedMb || '0.0 MB'}
                    {totalMb ? ` / ${totalMb}` : ''}
                  </span>
                  {speedMb && <span className="text-[var(--rx-accent-text)] font-semibold">{speedMb}</span>}
                </div>
              )}
            </div>
          )}

          {downloadPhase === 'downloaded' && (
            <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/35 p-3.5 flex items-center gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Update APK downloaded ({release?.apkAsset?.name}). Tap Install Update to launch the Android installer.
              </span>
            </div>
          )}

          {downloadPhase === 'needs_permission' && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-400/35 p-3.5 space-y-2 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Android requires permission to install updates from Ryuxy. Tap &ldquo;Allow &amp; Install&rdquo; to enable &ldquo;Install unknown apps&rdquo; in Settings.
                </span>
              </div>
            </div>
          )}

          {downloadPhase === 'error' && downloadError && (
            <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{downloadError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {downloadPhase === 'downloading' ? (
              <button
                type="button"
                onClick={() => void cancelDownloadUpdate()}
                className="liquid-glass-pill min-h-[42px] px-4 text-xs font-semibold whitespace-nowrap active:scale-[0.98]"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => closeModal(true)}
                className="liquid-glass-pill min-h-[42px] px-4 text-xs font-semibold whitespace-nowrap active:scale-[0.98]"
              >
                Later
              </button>
            )}

            {swUpdateAvailable && !isNativeAndroid && (
              <button
                type="button"
                onClick={() => void applySwUpdate()}
                className="liquid-glass-pill min-h-[42px] px-4 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Web App</span>
              </button>
            )}

            {release?.hasUpdate && downloadPhase === 'downloaded' && nativeInstallerReady && (
              <button
                type="button"
                onClick={() => void installDownloadedApk()}
                className="liquid-glass-cta min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <PackageCheck className="w-4 h-4" />
                <span>Install Update</span>
              </button>
            )}

            {release?.hasUpdate && downloadPhase === 'needs_permission' && nativeInstallerReady && (
              <button
                type="button"
                onClick={() => void grantInstallPermissionAndInstall()}
                className="liquid-glass-cta min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Allow &amp; Install</span>
              </button>
            )}

            {release?.hasUpdate && downloadPhase === 'installing' && (
              <button
                type="button"
                disabled
                className="liquid-glass-cta min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-2 opacity-75 whitespace-nowrap"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening Installer...</span>
              </button>
            )}

            {release?.hasUpdate &&
              downloadPhase !== 'downloaded' &&
              downloadPhase !== 'needs_permission' &&
              downloadPhase !== 'installing' && (
                <button
                  type="button"
                  disabled={downloadPhase === 'downloading'}
                  onClick={() => void startDownloadUpdate()}
                  className="liquid-glass-cta min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-2 disabled:opacity-65 whitespace-nowrap"
                >
                  {downloadPhase === 'downloading' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Downloading...</span>
                    </>
                  ) : downloadPhase === 'error' ? (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Download</span>
                    </>
                  ) : (
                    <>
                      {hasApk ? (
                        <Download className="w-4 h-4" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      <span>{hasApk ? 'Download Update' : 'Visit Ryuxy'}</span>
                    </>
                  )}
                </button>
              )}
          </div>

          {release?.hasUpdate &&
            downloadPhase !== 'installing' && (
              <div className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                {hasApk && (
                  <button
                    type="button"
                    onClick={openApkInBrowser}
                    className="text-[11px] font-semibold text-[var(--rx-accent-text)] hover:opacity-90 underline underline-offset-4 transition-opacity py-1 px-2 inline-flex items-center gap-1"
                  >
                    <span>Download in Browser</span>
                    <ExternalLink className="w-3 h-3 opacity-80" />
                  </button>
                )}
                <a
                  href={RYUXY_WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] underline underline-offset-4 decoration-white/20 hover:decoration-white/50 transition-colors py-1 px-2 inline-flex items-center gap-1"
                >
                  <span>ryuxyapp.vercel.app</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
                {downloadPhase !== 'downloading' && (
                  <button
                    type="button"
                    onClick={skipThisVersion}
                    className="text-[11px] font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] underline underline-offset-4 decoration-white/20 hover:decoration-white/50 transition-colors py-1 px-2"
                  >
                    Skip {release.tagName}
                  </button>
                )}
              </div>
            )}
        </div>
      </div>
    </div>,
    document.body
  );
};
