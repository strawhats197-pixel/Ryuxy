import React from 'react';
import { CheckCircle2, Download, Loader2, PackageCheck, Rocket, ShieldAlert, X } from 'lucide-react';
import { useAppUpdater } from '../context/AppUpdateContext';
import { useVault } from '../context/VaultContext';
import { isMonarchUid } from '../utils/releaseGate';

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MonarchStagedBuildCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { user } = useVault();
  const {
    stagedBuild,
    approvingRelease,
    approveError,
    justApprovedTag,
    downloadPhase,
    downloadPercent,
    bytesDownloaded,
    totalBytes,
    downloadSpeedBps,
    downloadError,
    approveStagedBuild,
    downloadStagedBuildForMonarch,
    cancelDownloadUpdate,
    installDownloadedApk,
    grantInstallPermissionAndInstall,
  } = useAppUpdater();

  if (!isMonarchUid(user?.uid)) return null;
  if (!stagedBuild && !justApprovedTag) return null;

  const isConfirmed = !stagedBuild && Boolean(justApprovedTag);
  const changelogSnippet = stagedBuild?.body
    ? stagedBuild.body
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(' · ')
    : '';
  const resolvedTotal = totalBytes || stagedBuild?.apkAsset?.sizeBytes || 0;
  const speedMb =
    downloadSpeedBps > 0 ? `${(downloadSpeedBps / (1024 * 1024)).toFixed(1)} MB/s` : '';
  const isDownloading = downloadPhase === 'downloading';

  return (
    <section
      aria-label="Staged Build Ready (Monarch Preview)"
      className={`liquid-glass-surface rounded-[24px] ${
        compact ? 'p-3.5' : 'p-4'
      } flex flex-col gap-3`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-white/[0.12] bg-white/[0.06]"
            style={{ color: isConfirmed ? '#34D399' : 'var(--rx-accent-bright)' }}
          >
            {isConfirmed ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Rocket className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div
              className="text-[10.5px] font-mono font-bold uppercase tracking-wider"
              style={{ color: isConfirmed ? '#34D399' : 'var(--rx-accent-text)' }}
            >
              {isConfirmed ? 'Live for Everyone' : 'Staged Build Ready (Monarch Preview)'}
            </div>
            <div className="font-display text-sm font-bold text-white truncate">
              {isConfirmed
                ? `Ryuxy ${justApprovedTag} is now approved globally`
                : `Ryuxy ${stagedBuild?.tagName}`}
            </div>
            {!isConfirmed && changelogSnippet && (
              <p className="text-xs text-zinc-400 line-clamp-2 leading-snug">
                {changelogSnippet}
              </p>
            )}
          </div>
        </div>
      </div>

      {!isConfirmed && isDownloading && (
        <div
          data-testid="monarch-staged-download-progress"
          className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 space-y-2"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-white">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--rx-accent-bright)]" />
              <span className="truncate">Downloading staged APK...</span>
            </span>
            <span className="font-mono tabular-nums text-[var(--rx-accent-text)] shrink-0">
              {downloadPercent > 0 ? `${downloadPercent}%` : 'Starting...'}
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
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-300">
            <span>
              {formatBytesMb(bytesDownloaded)}
              {resolvedTotal > 0 ? ` / ${formatBytesMb(resolvedTotal)}` : ''}
            </span>
            <span style={{ color: 'var(--rx-accent-bright)' }}>
              {speedMb || (downloadPercent > 0 ? `${downloadPercent}%` : 'Connecting...')}
            </span>
          </div>
        </div>
      )}

      {!isConfirmed && downloadPhase === 'error' && downloadError && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {downloadError}
        </p>
      )}

      {approveError && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {approveError}
        </p>
      )}

      {!isConfirmed && stagedBuild && (
        <div className="flex flex-wrap items-center gap-2">
          {isDownloading ? (
            <button
              type="button"
              onClick={() => void cancelDownloadUpdate()}
              className="liquid-glass-pill min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>Cancel Download</span>
            </button>
          ) : downloadPhase === 'needs_permission' ? (
            <button
              type="button"
              onClick={() => void grantInstallPermissionAndInstall()}
              className="liquid-glass-pill min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Allow &amp; Install</span>
            </button>
          ) : downloadPhase === 'downloaded' ? (
            <button
              type="button"
              onClick={() => void installDownloadedApk()}
              className="liquid-glass-pill min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PackageCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Install Test APK</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void downloadStagedBuildForMonarch()}
              className="liquid-glass-pill min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Install &amp; Test APK</span>
            </button>
          )}

          <button
            type="button"
            disabled={approvingRelease}
            onClick={() => void approveStagedBuild()}
            className="liquid-glass-cta min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
          >
            {approvingRelease ? (
              <>
                <span aria-hidden="true" className="rx-micro-spinner" />
                <span>Releasing...</span>
              </>
            ) : (
              <>
                <span className="rx-icon-pop">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                </span>
                <span>Approve &amp; Release to Everyone</span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
