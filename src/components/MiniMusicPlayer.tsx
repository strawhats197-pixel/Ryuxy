import React from 'react';
import {
  ExternalLink,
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
  openSpotifySearch,
} from '../services/musicPlayer';

interface MiniMusicPlayerProps {
  track: ResolvedMusicTrack | null;
  isPlaying: boolean;
  isSpotifyPlaying?: boolean;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  hasMultipleTracks: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onToggleMute: () => void;
  onLaunchSpotify?: (track: ResolvedMusicTrack) => void;
  onClose: () => void;
}

export const MiniMusicPlayer: React.FC<MiniMusicPlayerProps> = ({
  track,
  isPlaying,
  isSpotifyPlaying = false,
  currentTime,
  duration,
  isMuted,
  hasMultipleTracks,
  onTogglePlay,
  onSeek,
  onPrevTrack,
  onNextTrack,
  onToggleMute,
  onLaunchSpotify,
  onClose,
}) => {
  if (!track) return null;

  const isSpotifyOnly =
    isSpotifyPlaying || !track.streamUrl || track.playMode === 'spotify_handoff' || !track.hasFullAudio;
  const isLive = Boolean(track.isLiveStream) || !Number.isFinite(duration) || duration <= 0;
  const maxDuration = !isLive && duration > 0 ? duration : 100;
  const sliderVal = !isLive && duration > 0 ? Math.min(currentTime, duration) : 0;

  return (
    <div
      role="region"
      aria-label="Music Player"
      className="fixed left-3 right-3 sm:left-auto sm:right-6 bottom-[calc(82px+env(safe-area-inset-bottom))] lg:bottom-6 sm:w-[400px] z-[90] rounded-2xl border border-white/15 bg-[#121520]/95 backdrop-blur-xl shadow-2xl p-3 space-y-2"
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
                isSpotifyOnly
                  ? 'text-[#1DB954] animate-pulse'
                  : isPlaying
                  ? 'text-[var(--rx-accent-bright)] animate-pulse'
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
          <div className="text-[11px] text-slate-400 truncate">{track.artist}</div>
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

          {!isSpotifyOnly && (
            <>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                className="w-8 h-8 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white flex items-center justify-center transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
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
            </>
          )}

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
              if (onLaunchSpotify) onLaunchSpotify(track);
              else void openSpotifySearch(track.spotifyQuery || track.spotifyUrl);
            }}
            title={isSpotifyOnly ? 'Playing on Spotify' : 'Open in Spotify'}
            className={`h-7 px-2 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              isSpotifyOnly
                ? 'bg-[#1DB954]/25 border-[#1DB954]/60 text-[#1DB954]'
                : 'bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border-[#1DB954]/40 text-[#1DB954]'
            }`}
          >
            {isSpotifyOnly ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-[#1DB954] animate-pulse" />
                <span>Playing on Spotify</span>
              </>
            ) : (
              <>
                <span>Spotify</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </>
            )}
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

      {!isSpotifyOnly && (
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
            {formatMusicDuration(currentTime)} / {isLive ? 'LIVE' : formatMusicDuration(duration)}
          </span>
        </div>
      )}
    </div>
  );
};
