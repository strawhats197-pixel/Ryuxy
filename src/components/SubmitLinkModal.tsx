import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {CheckCircle2, Headphones, Link2, Send, Sparkles, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {AUDIO_TRACK_ORDER, getAudioTrackOptions} from '../services/sheets';
import {isSafeExternalUrl} from '../services/urlSafety';
import {AudioTrackOption} from '../types/anime';

export interface SubmitLinkPreset {
  anilistId?: number;
  animeTitle: string;
  coverImage?: string;
  mediaType?: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK';
}

interface SubmitLinkModalProps {
  open: boolean;
  presetAnime?: SubmitLinkPreset | null;
  onClose: () => void;
}

export const SubmitLinkModal: React.FC<SubmitLinkModalProps> = ({
  open,
  presetAnime,
  onClose,
}) => {
  const {submitCommunityLink} = useVault();
  const [animeTitle, setAnimeTitle] = useState('');
  const [url, setUrl] = useState('');
  const [audioTracks, setAudioTracks] = useState<AudioTrackOption[]>(['sub']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mountedRef = useRef(true);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }
    setError('');
    setSubmitted(false);
    setAnimeTitle(presetAnime?.animeTitle ?? '');
    setUrl('');
    setAudioTracks(['sub']);
  }, [open, presetAnime]);

  if (!open) return null;

  const handleToggleTrack = (track: AudioTrackOption) => {
    setAudioTracks((prev) => {
      if (prev.includes(track)) {
        return prev.length > 1 ? prev.filter((t) => t !== track) : prev;
      }
      return AUDIO_TRACK_ORDER.filter((opt) => opt === track || prev.includes(opt));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanTitle = animeTitle.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle) {
      setError('Please enter the anime or cinema title.');
      return;
    }
    if (!isSafeExternalUrl(cleanUrl, true)) {
      setError('Link must start with https://, http://, or tg://.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCommunityLink({
        animeTitle: cleanTitle,
        url: cleanUrl,
        anilistId: presetAnime?.anilistId,
        coverImage: presetAnime?.coverImage,
        mediaType: presetAnime?.mediaType,
        audioTracks: AUDIO_TRACK_ORDER.filter((t) => audioTracks.includes(t)),
      });
      if (!mountedRef.current) return;
      setSubmitted(true);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        if (mountedRef.current) onClose();
      }, 1200);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to submit link.');
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Submit Watch or Telegram Link"
    >
      <div className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
              <Send className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                Submit Watch / Telegram Link
              </h2>
              <p className="text-[11px] text-emerald-300 font-medium truncate">
                Earn +400 XP once approved by Monarch or Sentinel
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

        {submitted ? (
          <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 p-4 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
            <p className="text-sm font-semibold text-white">Submitted for Review!</p>
            <p className="text-xs text-slate-300">
              Your +400 XP reward will credit automatically when Monarch or Sentinel approves it.
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-200">
                Title Name
              </label>
              <input
                type="text"
                required
                maxLength={240}
                value={animeTitle}
                onChange={(e) => setAnimeTitle(e.target.value)}
                placeholder="e.g., Solo Leveling"
                className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Website / Telegram Link</span>
              </label>
              <input
                type="url"
                inputMode="url"
                required
                maxLength={1000}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://t.me/... or https://..."
                className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                <span>Audio Tracks (Multi-Select)</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {getAudioTrackOptions(
                  presetAnime?.mediaType === 'CINEMA' ||
                    (presetAnime?.anilistId ?? 0) >= 100_000_000
                ).map((opt) => {
                  const selected = audioTracks.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleToggleTrack(opt.value)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                        selected
                          ? opt.value === 'hindi_dub'
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : opt.value === 'eng_dub'
                            ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                            : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-[var(--rx-bg)] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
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
                className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {submitting ? (
                  <Sparkles className="w-4 h-4 animate-pulse" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{submitting ? 'Submitting...' : 'Submit Link'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};
