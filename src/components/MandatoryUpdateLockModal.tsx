import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Download, ExternalLink, Lock } from 'lucide-react';
import { useAppUpdater } from '../context/AppUpdateContext';
import { RYUXY_PUBLIC_WEBSITE_URL } from '../utils/releaseGate';

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MandatoryUpdateLockModal: React.FC = () => {
  const {
    installedVersion,
    release,
    releaseGate,
    mandatoryStatus,
    startDownloadUpdate,
    cancelDownloadUpdate,
    downloadPhase,
    downloadPercent,
    bytesDownloaded,
    totalBytes,
    downloadSpeedBps,
  } = useAppUpdater();

  const locked = Boolean(mandatoryStatus?.isLocked && releaseGate);

  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [locked]);

  if (!locked || !releaseGate || typeof document === 'undefined') return null;

  const shortNotes = releaseGate.releaseNotes
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n');

  const apkUrl = release?.apkAsset?.downloadUrl || releaseGate.approvedApkUrl || RYUXY_PUBLIC_WEBSITE_URL;
  const resolvedTotal = totalBytes || releaseGate.approvedApkSizeBytes || 0;
  const speedMb = downloadSpeedBps > 0 ? `${(downloadSpeedBps / (1024 * 1024)).toFixed(1)} MB/s` : '';

  const handleDownloadNow = () => {
    if (releaseGate.approvedApkUrl) {
      void startDownloadUpdate();
      return;
    }
    window.location.assign(RYUXY_PUBLIC_WEBSITE_URL);
  };

  const handleOpenInBrowser = () => {
    if (Capacitor.isNativePlatform()) {
      void Browser.open({url: apkUrl}).catch(() => undefined);
    } else {
      window.open(apkUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Update Required"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[#050507]/96 backdrop-blur-2xl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(60% 45% at 50% 25%, rgba(var(--accent-rgb, 225, 29, 72), 0.18), transparent 72%)',
        }}
      />

      <div className="liquid-glass-surface relative w-full max-w-md rounded-[28px] p-6 sm:p-7 flex flex-col gap-5 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="font-display text-2xl font-bold tracking-[-0.03em] text-white">
            Ryuxy
          </div>
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/15 bg-white/[0.06]"
            style={{ color: 'var(--rx-accent-bright)' }}
          >
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-white tracking-tight">
              Update Required
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              This build is more than 15 days behind the latest approved release. Please update to continue using Ryuxy.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] px-4 py-3 flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-zinc-400">
            Installed: <strong className="text-zinc-200">{installedVersion}</strong>
          </span>
          <span className="text-white/30">→</span>
          <span style={{ color: 'var(--rx-accent-bright)' }}>
            Required: <strong>{releaseGate.approvedTag}</strong>
          </span>
        </div>

        {shortNotes && (
          <div className="rounded-2xl bg-black/35 border border-white/[0.07] p-3.5 text-left max-h-40 overflow-y-auto">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Release Notes
            </div>
            <p className="text-xs text-zinc-300 whitespace-pre-line leading-relaxed">
              {shortNotes}
            </p>
          </div>
        )}

        {downloadPhase === 'downloading' && (
          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 text-left space-y-2">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${downloadPercent <= 0 ? 0 : Math.min(100, Math.max(2, downloadPercent))}%`,
                  background: 'linear-gradient(90deg, var(--rx-accent), var(--rx-accent-bright))',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-300">
              <span>
                {formatBytesMb(bytesDownloaded)}
                {resolvedTotal > 0 ? ` / ${formatBytesMb(resolvedTotal)}` : ''}
              </span>
              <span style={{color: 'var(--rx-accent-bright)'}}>
                {speedMb || (downloadPercent > 0 ? `${downloadPercent}%` : 'Starting...')}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          {downloadPhase === 'downloading' ? (
            <button
              type="button"
              onClick={() => void cancelDownloadUpdate()}
              className="liquid-glass-pill min-h-[46px] px-5 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              Cancel Download
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownloadNow}
              className="liquid-glass-cta min-h-[48px] px-5 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download &amp; Update Now</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenInBrowser}
            className="liquid-glass-pill min-h-[44px] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <span>Download in Browser</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
