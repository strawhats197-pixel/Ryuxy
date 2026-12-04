import React from 'react';
import {ExternalLink, Music2, Pause, Play, X} from 'lucide-react';
import {ResolvedMusicTrack} from '../services/musicPlayer';
import {openExternalReaderUrl} from '../services/mangaReader';

interface MiniMusicPlayerProps {
  track: ResolvedMusicTrack | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClose: () => void;
}

export const MiniMusicPlayer: React.FC<MiniMusicPlayerProps> = ({
  track,
  isPlaying,
  onTogglePlay,
  onClose,
}) => {
  if (!track) return null;

  return (
    <div
      role="region"
      aria-label="Music Player"
      className="fixed left-3 right-3 sm:left-auto sm:right-6 bottom-[calc(82px+env(safe-area-inset-bottom))] lg:bottom-6 sm:w-[380px] z-[90] rounded-2xl border border-white/15 bg-[#121520]/95 backdrop-blur-xl shadow-2xl p-2.5 flex items-center gap-2.5"
    >
      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--rx-accent-soft)] border border-white/10 shrink-0 flex items-center justify-center">
        {track.artworkUrl ? (
          <img
            src={track.artworkUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <Music2 className={`w-5 h-5 text-[var(--rx-accent-bright)] ${isPlaying ? 'animate-pulse' : ''}`} />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-xs font-bold text-white truncate">{track.title}</div>
        <div className="text-[11px] text-slate-400 truncate">
          {track.artist}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause music' : 'Play music'}
          className="w-9 h-9 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white flex items-center justify-center transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={() => void openExternalReaderUrl(track.spotifyUrl)}
          title="Open in Spotify"
          className="h-9 px-2.5 rounded-xl bg-[#1DB954]/20 hover:bg-[#1DB954]/30 border border-[#1DB954]/45 text-[#1DB954] text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
        >
          <span>Spotify</span>
          <ExternalLink className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close music player"
          className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/12 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
