import React, {useState} from 'react';
import {Download, RefreshCw, Share, WifiOff, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`rx-pill-cta min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-white font-semibold text-sm whitespace-nowrap shrink-0 ${
          compact ? 'px-3.5 py-2' : 'w-full px-4 py-2.5'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install Ryuxy App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[var(--rx-surface)] border border-white/15 hover:border-[var(--rx-accent)] text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-3.5 py-2' : 'w-full px-4 py-2.5'
          }`}
        >
          <Download className="w-4 h-4 shrink-0 text-[var(--rx-secondary)]" />
          <span>Install Ryuxy App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="rx-glass-panel w-full max-w-sm rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white">Install Ryuxy on iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[var(--rx-secondary)] pt-0.5">01</span>
                  <span>
                    Tap the <Share className="inline w-4 h-4 mx-1 text-sky-400" /> <strong>Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[var(--rx-secondary)] pt-0.5">02</span>
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[var(--rx-secondary)] pt-0.5">03</span>
                  <span>Launch Ryuxy from your home screen in standalone app mode.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] w-full rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium text-sm transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const {isOnline, pendingSyncCount} = useVault();
  if (isOnline && pendingSyncCount === 0) return null;

  if (!isOnline) {
    return (
      <div className="fixed top-14 lg:top-4 right-4 left-4 sm:left-auto z-50 flex items-center justify-between gap-2 rounded-2xl bg-amber-500 text-slate-950 px-3.5 py-2 text-xs font-bold shadow-xl">
        <div className="flex items-center gap-2 min-w-0">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Offline Mode — Changes will sync when back online</span>
        </div>
        {pendingSyncCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-slate-950/15 font-mono text-[10px] shrink-0">
            {pendingSyncCount} queued
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="fixed top-14 lg:top-4 right-4 z-50 flex items-center gap-2 rounded-2xl bg-emerald-500/95 text-slate-950 px-3.5 py-2 text-xs font-bold shadow-xl">
      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
      <span>Syncing {pendingSyncCount} queued changes...</span>
    </div>
  );
};
