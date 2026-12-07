import React, {useState} from 'react';
import {
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ResolvedMusicTrack,
  formatMusicDuration,
  getMusicAppLabel,
  openPreferredMusicApp,
} from '../services/musicPlayer';
import {PreferredMusicApp} from '../types/anime';

interface MiniMusicPlayerProps {
  track: ResolvedMusicTrack | null;
  isPlaying: boolean;
  isResolving?: boolean;
  isBackgroundFallback?: boolean;
  preferredMusicApp?: PreferredMusicApp;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  hasMultipleTracks: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onToggleMute: () => void;
  onLaunchMusicApp?: (track: ResolvedMusicTrack) => void;
  onClose: () => void;
}

export const MiniMusicPlayer: React.FC<MiniMusicPlayerProps> = ({
  track,
  isPlaying,
  isResolving = false,
  isBackgroundFallback = false,
  preferredMusicApp = 'spotify',
  currentTime,
  duration,
  isMuted,
  hasMultipleTracks,
  onTogglePlay,
  onSeek,
  onPrevTrack,
  onNextTrack,
  onToggleMute,
  onLaunchMusicApp,
  onClose,
}) => {
  const [minimized, setMinimized] = useState(false);

  if (!track) return null;

  const appLabel = getMusicAppLabel(preferredMusicApp);
  const effectiveDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : track.durationSec && track.durationSec > 0
      ? track.durationSec
      : 0;
  const isLive = Boolean(track.isLiveStream) || effectiveDuration <= 0;
  const maxDuration = !isLive && effectiveDuration > 0 ? effectiveDuration : 100;
  const sliderVal = !isLive && effectiveDuration > 0 ? Math.min(currentTime, effectiveDuration) : 0;

  if (minimized) {
    return (
      <div
        role="region"
        aria-label="Minimized Music Player"
        className="fixed left-3 sm:left-auto sm:right-6 bottom-[calc(98px+env(safe-area-inset-bottom))] lg:bottom-6 z-[90] max-w-[230px] rounded-full border border-white/15 bg-[#121520]/95 backdrop-blur-xl shadow-2xl px-2.5 py-1.5 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause music' : 'Play music'}
          className="w-7 h-7 rounded-full bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white flex items-center justify-center shrink-0 transition-colors"
        >
          {isResolving ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3 h-3" />
          ) : (
            <Play className="w-3 h-3 ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Expand music player"
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
        >
          <span className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
            <span
              className={`w-[2px] rounded-full bg-emerald-400 transition-all ${
                isPlaying ? 'h-3 motion-safe:animate-pulse' : 'h-1.5 opacity-60'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-emerald-400 transition-all ${
                isPlaying ? 'h-2 motion-safe:animate-pulse' : 'h-2.5 opacity-60'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-emerald-400 transition-all ${
                isPlaying ? 'h-2.5 motion-safe:animate-pulse' : 'h-1 opacity-60'
              }`}
            />
          </span>
          <span className="text-[11px] font-semibold text-white truncate">
            {track.title}
          </span>
          <Maximize2 className="w-3 h-3 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close music player"
          className="w-6 h-6 rounded-full bg-white/5 hover:bg-white/12 text-slate-400 hover:text-white flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Music Player"
      className="fixed left-3 right-3 sm:left-auto sm:right-6 bottom-[calc(98px+env(safe-area-inset-bottom))] lg:bottom-6 sm:w-[420px] z-[90] rounded-2xl border border-white/15 bg-[#121520]/95 backdrop-blur-xl shadow-2xl p-3 space-y-2"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-10 h-10 rounded-xl overflow-hidden bg-[var(--rx-accent-soft)] border border-white/10 shrink-0 flex items-center justify-center">
          {track.artworkUrl ? (
            <img
              src={track.artworkUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <Music2
              className={`w-4 h-4 ${
                isPlaying
                  ? 'text-[var(--rx-accent-bright)] motion-safe:animate-pulse'
                  : 'text-[var(--rx-accent-bright)]'
              }`}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            {track.themeLabel && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[9px] font-bold shrink-0">
                {track.themeLabel}
              </span>
            )}
            <div className="text-xs font-bold text-white truncate">{track.title}</div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
            <span className="truncate">{track.artist}</span>
            {track.source === 'spotify' && !track.spotifyNoActiveDevice ? (
              <span className="text-[9px] font-semibold text-emerald-300 shrink-0">
                · Spotify{track.spotifyDeviceName ? ` (${track.spotifyDeviceName})` : ' Background'}
              </span>
            ) : track.spotifyNoActiveDevice ? (
              <span className="text-[9px] font-semibold text-amber-300 shrink-0">
                · No active Spotify device
              </span>
            ) : isBackgroundFallback ? (
              <span className="text-[9px] font-semibold text-amber-300 shrink-0">
                · Open in {appLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrevTrack}
            disabled={!hasMultipleTracks}
            aria-label="Previous track"
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white flex items-center justify-center transition-colors disabled:opacity-35"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause music' : 'Play music'}
            className="w-8 h-8 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white flex items-center justify-center transition-colors"
          >
            {isResolving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNextTrack}
            disabled={!hasMultipleTracks}
            aria-label="Next track"
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white flex items-center justify-center transition-colors disabled:opacity-35"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (onLaunchMusicApp) onLaunchMusicApp(track);
              else void openPreferredMusicApp(track.spotifyUrl || track.spotifyQuery || '', preferredMusicApp);
            }}
            title={track.spotifyNoActiveDevice ? 'Open Spotify to Wake' : `Open in ${appLabel}`}
            aria-label={track.spotifyNoActiveDevice ? 'Open Spotify to Wake' : `Open in ${appLabel}`}
            className={`h-7 px-2 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              track.spotifyNoActiveDevice
                ? 'border-emerald-400/45 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200'
                : 'border-white/15 bg-white/8 hover:bg-white/15 text-slate-200 hover:text-white'
            }`}
          >
            <span>{track.spotifyNoActiveDevice ? 'Open Spotify to Wake' : appLabel}</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize music player"
            title="Minimize"
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close music player"
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={maxDuration}
          step={0.1}
          value={sliderVal}
          disabled={isLive}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Seek music playback position"
          className="flex-1 h-1.5 accent-[var(--rx-accent-bright)] cursor-pointer disabled:opacity-45"
        />
        <span className="text-[10px] font-mono text-slate-300 tabular-nums shrink-0">
          {formatMusicDuration(currentTime)} /{' '}
          {isLive ? (track.isLiveStream ? 'LIVE' : '--:--') : formatMusicDuration(effectiveDuration)}
        </span>
      </div>
    </div>
  );
};
