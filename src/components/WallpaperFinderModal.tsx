import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {Sparkles, X} from 'lucide-react';
import {WallpaperFinderPanel} from './WallpaperFinderPanel';

interface WallpaperFinderModalProps {
  open: boolean;
  onClose: () => void;
}

export const WallpaperFinderModal: React.FC<WallpaperFinderModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[88] bg-black/88 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
      role="dialog"
      aria-modal="true"
      aria-label="AI Wallpaper & PFP Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl max-h-[90dvh] rounded-3xl bg-[#070910] border border-white/14 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
        {/* Sticky Obsidian Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#090d16]/95 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/45 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                AI Wallpaper &amp; PFP Studio
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Curated artwork concepts, 1:1 avatars &amp; theme palette sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Wallpaper Studio"
            className="min-h-[38px] min-w-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        {/* Scrollable Studio Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <WallpaperFinderPanel embeddedInModal />
        </div>
      </div>
    </div>,
    document.body
  );
};
