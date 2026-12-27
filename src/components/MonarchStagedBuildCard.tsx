import React from 'react';
import { CheckCircle2, Download, Rocket } from 'lucide-react';
import { useAppUpdater } from '../context/AppUpdateContext';
import { useVault } from '../context/VaultContext';
import { isMonarchUid } from '../utils/releaseGate';

export const MonarchStagedBuildCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { user } = useVault();
  const {
    stagedBuild,
    approvingRelease,
    approveError,
    justApprovedTag,
    approveStagedBuild,
    downloadStagedBuildForMonarch,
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

      {approveError && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {approveError}
        </p>
      )}

      {!isConfirmed && stagedBuild && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadStagedBuildForMonarch()}
            className="liquid-glass-pill min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Install &amp; Test APK</span>
          </button>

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
