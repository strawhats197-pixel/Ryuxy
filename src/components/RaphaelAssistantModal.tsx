import React, {useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Camera,
  Check,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Plus,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getPreferredTitle, isMangaMedia, searchAnime, searchManga} from '../services/anilist';
import {streamRaphaelAi} from '../services/appMeta';
import {
  ResolvedMusicTrack,
  formatMusicDuration,
  isMusicPlayPrompt,
  openSpotifySearch,
  resolveMusicFromPrompt,
} from '../services/musicPlayer';
import {
  ExecutedListUpdateItem,
  ParsedListAction,
  formatListStatusLabel,
  mapCanonicalToWatchStatus,
  mapWatchToCanonicalStatus,
  parseRaphaelListCommand,
  resolveMediaForListAction,
} from '../services/raphaelListParser';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia, MediaType} from '../types/anime';

interface RaphaelAssistantModalProps {
  open: boolean;
  onClose: () => void;
  onSelectAnime: (anime: AnimeMedia) => void;
  onPlayMusic?: (track: ResolvedMusicTrack, queue?: ResolvedMusicTrack[]) => void;
  onSeekMusic?: (time: number) => void;
  onPrevTrack?: () => void;
  onNextTrack?: () => void;
  onToggleMute?: () => void;
  activeMusicTrackId?: string | null;
  isMusicPlaying?: boolean;
  musicCurrentTime?: number;
  musicDuration?: number;
  isMusicMuted?: boolean;
}

interface EnrichedSuggestion {
  title: string;
  reason: string;
  matchScore: number;
  mediaType: MediaType;
  media: AnimeMedia | null;
}

export const RaphaelAssistantModal: React.FC<RaphaelAssistantModalProps> = ({
  open,
  onClose,
  onSelectAnime,
  onPlayMusic,
  onSeekMusic,
  onPrevTrack,
  onNextTrack,
  onToggleMute,
  activeMusicTrackId,
  isMusicPlaying,
  musicCurrentTime = 0,
  musicDuration = 0,
  isMusicMuted = false,
}) => {
  const {watchlist, watchlistArray, preferences, upsertWatchlist} = useVault();
  const [queryText, setQueryText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageMime, setImageMime] = useState('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [replyText, setReplyText] = useState('');
  const [detectedTitle, setDetectedTitle] = useState('');
  const [results, setResults] = useState<EnrichedSuggestion[]>([]);
  const [musicCard, setMusicCard] = useState<{
    primary: ResolvedMusicTrack;
    alternates: ResolvedMusicTrack[];
  } | null>(null);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<number, boolean>>({});
  const [listUpdateResults, setListUpdateResults] = useState<ExecutedListUpdateItem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speechRecRef = useRef<{stop: () => void} | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setStatusMsg('');
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (listeningVoice) {
      speechRecRef.current?.stop();
      setListeningVoice(false);
    }
    setLoading(false);
    setQueryText('');
    setImageDataUrl('');
    setStatusMsg('');
    setErrorMsg('');
    setReplyText('');
    setDetectedTitle('');
    setResults([]);
    setMusicCard(null);
    setListUpdateResults([]);
  };

  const executeParsedListActions = async (
    actions: ParsedListAction[],
    signal: AbortSignal
  ): Promise<ExecutedListUpdateItem[]> => {
    const outcomes: ExecutedListUpdateItem[] = [];
    for (const action of actions) {
      if (signal.aborted) break;
      setStatusMsg(`Resolving "${action.title}" on AniList & TMDB...`);
      const media = await resolveMediaForListAction(action.title, action.mediaHint);
      if (signal.aborted) break;
      if (!media) {
        outcomes.push({
          requestedTitle: action.title,
          media: null,
          resolvedTitle: action.title,
          canonicalStatus: action.canonicalStatus,
          appliedWatchStatus: action.watchStatus,
          episodesSet: 0,
          totalCount: null,
          saved: false,
          reason: 'No matching title found on AniList or TMDB.',
        });
        continue;
      }

      const resolvedTitle = getPreferredTitle(media.title);
      const isManga = !isCinemaMedia(media) && isMangaMedia(media);
      const isCinema = isCinemaMedia(media);
      const totalCount = isManga
        ? media.chapters ?? null
        : isCinema && media.format === 'MOVIE'
        ? 1
        : media.episodes ?? null;
      const effectiveWatchStatus =
        media.status === 'RELEASING' && action.watchStatus === 'completed'
          ? 'watching'
          : action.watchStatus;
      const episodesWatched =
        effectiveWatchStatus === 'completed'
          ? totalCount ?? 1
          : action.progress ?? (watchlist[media.id]?.episodesWatched ?? 0);

      const ok = await upsertWatchlist(
        media,
        {
          status: effectiveWatchStatus,
          episodesWatched,
        },
        true
      );
      if (ok) {
        setAddedIds((prev) => ({...prev, [media.id]: true}));
      }
      outcomes.push({
        requestedTitle: action.title,
        media,
        resolvedTitle,
        canonicalStatus: mapWatchToCanonicalStatus(effectiveWatchStatus),
        appliedWatchStatus: effectiveWatchStatus,
        episodesSet: episodesWatched,
        totalCount,
        saved: ok,
        reason: ok
          ? effectiveWatchStatus !== action.watchStatus
            ? 'Ongoing release placed in Watching.'
            : undefined
          : 'Sign in required to save to cloud vault.',
      });
    }
    return outcomes;
  };

  const handleAsk = async (presetPrompt?: string) => {
    const activePrompt = (presetPrompt ?? queryText).trim();
    if (!activePrompt && !imageDataUrl) {
      setErrorMsg('Ask Raphael a question or upload an anime screenshot first.');
      return;
    }
    if (presetPrompt) setQueryText(presetPrompt);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    setReplyText('');
    setDetectedTitle('');
    setResults([]);
    setMusicCard(null);
    setListUpdateResults([]);

    if (!imageDataUrl && isMusicPlayPrompt(activePrompt)) {
      setStatusMsg('Finding music stream...');
      try {
        const musicRes = await resolveMusicFromPrompt(activePrompt);
        if (controller.signal.aborted) return;
        setMusicCard({primary: musicRes.primary, alternates: musicRes.alternates});
        setReplyText(
          musicRes.preferSpotify
            ? `Found "${musicRes.primary.title}" by ${musicRes.primary.artist}. Playing preview now — tap Open in Spotify for the full track.`
            : `Now playing "${musicRes.primary.title}" by ${musicRes.primary.artist}. You can also launch Spotify anytime below.`
        );
        onPlayMusic?.(musicRes.primary, [musicRes.primary, ...musicRes.alternates]);
        setStatusMsg('');
      } catch {
        if (!controller.signal.aborted) {
          setErrorMsg('Could not resolve that music request right now.');
          setStatusMsg('');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setLoading(false);
      }
      return;
    }

    const deterministicActions = !imageDataUrl ? parseRaphaelListCommand(activePrompt) : [];

    // Deterministic offline/no-API-key path when prompt is a clear list-add/status command and no user key is set
    if (deterministicActions.length > 0 && !preferences.aiApiKey?.trim()) {
      try {
        const outcomes = await executeParsedListActions(deterministicActions, controller.signal);
        if (controller.signal.aborted) return;
        setListUpdateResults(outcomes);
        const savedCount = outcomes.filter((o) => o.saved).length;
        setReplyText(
          savedCount > 0
            ? `Updated your Ryuxy list with ${savedCount} ${savedCount === 1 ? 'title' : 'titles'} and synced XP.`
            : 'Parsed your list request below — review the status details or sign in to sync.'
        );
        setStatusMsg('');
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to update watchlist.');
          setStatusMsg('');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setLoading(false);
      }
      return;
    }

    setStatusMsg('Streaming from Raphael...');

    try {
      const res = await streamRaphaelAi({
        query: activePrompt,
        imageBase64: imageDataUrl || undefined,
        imageMimeType: imageMime,
        watchlist: watchlistArray,
        apiKey: preferences.aiApiKey,
        aiProvider: preferences.aiProvider,
        aiModel: preferences.aiModel,
        aiBaseUrl: preferences.aiBaseUrl,
        onDelta: (partialReply) => {
          if (!controller.signal.aborted) {
            setReplyText(partialReply);
          }
        },
        onStatusChange: (m) => {
          if (!controller.signal.aborted) setStatusMsg(m);
        },
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setReplyText(res.reply);
      setDetectedTitle(res.detectedTitle);

      // Merge AI listActions with deterministic keyword fallback so status mapping never defaults wrongly
      const aiActions: ParsedListAction[] = (res.listActions ?? [])
        .filter((a) => Boolean(a?.title?.trim()))
        .map((a) => {
          const matchedDeterministic = deterministicActions.find(
            (d) => d.title.toLowerCase() === a.title.trim().toLowerCase()
          );
          const watchStatus = matchedDeterministic
            ? matchedDeterministic.watchStatus
            : mapCanonicalToWatchStatus(a.status);
          return {
            title: a.title.trim(),
            canonicalStatus: mapWatchToCanonicalStatus(watchStatus),
            watchStatus,
            mediaHint: a.mediaType ?? matchedDeterministic?.mediaHint ?? 'AUTO',
          };
        });
      const actionsToRun = aiActions.length > 0 ? aiActions : deterministicActions;

      if (actionsToRun.length > 0) {
        const outcomes = await executeParsedListActions(actionsToRun, controller.signal);
        if (!controller.signal.aborted) {
          setListUpdateResults(outcomes);
        }
      }

      if (res.suggestions.length > 0) {
        setStatusMsg('Resolving AniList cards...');
        const enriched = await Promise.all(
          res.suggestions.map(async (s) => {
            try {
              const found =
                s.mediaType === 'MANGA'
                  ? await searchManga({search: s.title, page: 1, perPage: 1})
                  : await searchAnime({search: s.title, page: 1, perPage: 1});
              return {
                ...s,
                media: found[0] ?? null,
              };
            } catch {
              return {...s, media: null};
            }
          })
        );
        if (!controller.signal.aborted) {
          setResults(enriched);
        }
      }
      setStatusMsg('');
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      if (!isAbort) {
        if (deterministicActions.length > 0) {
          try {
            const outcomes = await executeParsedListActions(deterministicActions, controller.signal);
            if (!controller.signal.aborted) {
              setListUpdateResults(outcomes);
              const savedCount = outcomes.filter((o) => o.saved).length;
              setReplyText(
                savedCount > 0
                  ? `Updated your Ryuxy list with ${savedCount} ${
                      savedCount === 1 ? 'title' : 'titles'
                    } using local command parsing.`
                  : 'Parsed your list command below.'
              );
              setErrorMsg('');
              setStatusMsg('');
              return;
            }
          } catch {
            // fall through to original error
          }
        }
        setErrorMsg(err instanceof Error ? err.message : 'Raphael could not process that request.');
      }
      setStatusMsg('');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleQuickAdd = async (media: AnimeMedia) => {
    const ok = await upsertWatchlist(media, {status: 'watch_later'}, true);
    if (ok) {
      setAddedIds((prev) => ({...prev, [media.id]: true}));
    }
  };

  const hasConversationContent = Boolean(
    replyText ||
      detectedTitle ||
      results.length > 0 ||
      listUpdateResults.length > 0 ||
      musicCard ||
      errorMsg ||
      imageDataUrl ||
      queryText
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Raphael AI Page"
      className="fixed inset-0 z-[100] bg-[#09090d] text-white flex flex-col"
    >
      {/* Top App Bar */}
      <header className="shrink-0 border-b border-white/10 bg-[#09090d]/95 backdrop-blur-xl pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 pb-3">
        <div className="max-w-3xl mx-auto w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from Raphael AI"
              className="min-h-10 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[var(--rx-accent-bright)]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-white truncate">
                    Raphael AI
                  </h2>
                  <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] whitespace-nowrap">
                    VISION + DISCOVERY
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearChat}
            disabled={!hasConversationContent && !loading}
            aria-label="Clear chat"
            title="Clear chat"
            className="min-h-10 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40 transition"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </header>

      {/* Scrollable Middle Conversation & Media Area */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div className="max-w-3xl mx-auto w-full space-y-4">
          {/* Quick prompt chips */}
          <div className="space-y-2">
            <p className="text-xs text-slate-400">
              Natural language recommendations, screenshot anime identifier &amp; in-app music player
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                'Dark psychological thriller like Death Note',
                'Hype battle shonen with god-tier animation',
                'Best Solo Leveling-style manhwa to binge',
                'Play chill music',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void handleAsk(chip)}
                  className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-left transition"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {statusMsg && (
            <div className="flex items-center gap-2 text-xs text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-3 py-2 rounded-xl">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 px-3 py-2.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Reply & Detected Title */}
          {(replyText || detectedTitle) && (
            <div className="rx-glass-card rounded-2xl p-4 space-y-2">
              {detectedTitle && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)]">
                  <Wand2 className="w-3.5 h-3.5" />
                  Detected: {detectedTitle}
                </div>
              )}
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{replyText}</p>
            </div>
          )}

          {/* List Update Confirmation Card */}
          {listUpdateResults.length > 0 && (
            <div className="rx-glass-card rounded-2xl p-4 space-y-3 border border-emerald-400/35 bg-emerald-500/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Watchlist Update Summary</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {listUpdateResults.filter((r) => r.saved).length}/{listUpdateResults.length} saved
                </span>
              </div>
              <div className="space-y-2">
                {listUpdateResults.map((item, idx) => {
                  const shelfLabel = formatListStatusLabel(item.appliedWatchStatus, item.media?.type);
                  const badgeTone =
                    item.appliedWatchStatus === 'completed'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      : item.appliedWatchStatus === 'watching'
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                      : item.appliedWatchStatus === 'dropped'
                      ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                      : 'bg-amber-500/20 border-amber-400/40 text-amber-200';
                  return (
                    <div
                      key={`${item.requestedTitle}-${idx}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl bg-black/35 border border-white/10 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.media?.coverImage?.large ? (
                          <img
                            src={item.media.coverImage.large}
                            alt={item.resolvedTitle}
                            className="w-8 h-11 object-cover rounded-md shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <button
                            type="button"
                            disabled={!item.media}
                            onClick={() => {
                              if (item.media) {
                                onSelectAnime(item.media);
                                onClose();
                              }
                            }}
                            className="text-xs sm:text-sm font-semibold text-white hover:text-[var(--rx-accent-bright)] text-left truncate block max-w-full disabled:cursor-default disabled:hover:text-white"
                          >
                            {item.resolvedTitle}
                          </button>
                          <div className="text-[11px] text-slate-400 truncate">
                            {item.saved
                              ? item.appliedWatchStatus === 'completed' && item.totalCount
                                ? `${item.episodesSet}/${item.totalCount} completed · Synced to cloud`
                                : 'Synced to your Ryuxy list'
                              : item.reason || 'Not added'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${
                          item.saved
                            ? badgeTone
                            : 'bg-white/8 border-white/15 text-slate-400'
                        }`}
                      >
                        {item.saved ? shelfLabel : 'Not Found'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Inline Music Card + Full Player Controls + Spotify Launcher */}
          {musicCard && (() => {
            const queue = [musicCard.primary, ...musicCard.alternates];
            const displayedTrack =
              queue.find((t) => t.id === activeMusicTrackId) ?? musicCard.primary;
            const isCurrentActive = activeMusicTrackId === displayedTrack.id;
            const isCurrentPlaying = isCurrentActive && Boolean(isMusicPlaying);
            const isLive =
              Boolean(displayedTrack.isLiveStream) ||
              !Number.isFinite(musicDuration) ||
              musicDuration <= 0;
            const effectiveTime = isCurrentActive ? musicCurrentTime : 0;
            const sliderMax = !isLive && musicDuration > 0 ? musicDuration : 100;
            const sliderVal =
              isCurrentActive && !isLive && musicDuration > 0
                ? Math.min(effectiveTime, musicDuration)
                : 0;

            return (
              <div className="rx-glass-card rounded-2xl p-3.5 space-y-3 border border-[var(--rx-accent)]/35">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--rx-accent-soft)] border border-white/10 shrink-0 flex items-center justify-center">
                    {displayedTrack.artworkUrl ? (
                      <img
                        src={displayedTrack.artworkUrl}
                        alt={displayedTrack.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-5 h-5 text-[var(--rx-accent-bright)]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {displayedTrack.title}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {displayedTrack.artist}
                    </div>
                  </div>
                </div>

                {/* Seekable Progress Bar + Elapsed / Total Timer */}
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={sliderMax}
                    step={0.1}
                    value={sliderVal}
                    disabled={!isCurrentActive || isLive}
                    onChange={(e) => onSeekMusic?.(Number(e.target.value))}
                    aria-label="Seek music playback position"
                    className="flex-1 h-1.5 accent-[var(--rx-accent-bright)] cursor-pointer disabled:opacity-45"
                  />
                  <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
                    {formatMusicDuration(effectiveTime)} /{' '}
                    {isLive ? 'LIVE' : formatMusicDuration(musicDuration)}
                  </span>
                </div>

                {/* Transport & Spotify Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={queue.length <= 1}
                    onClick={() => onPrevTrack?.()}
                    aria-label="Previous track"
                    className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition disabled:opacity-35"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayMusic?.(displayedTrack, queue)}
                    className="flex-1 min-h-10 px-3 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    {isCurrentPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={queue.length <= 1}
                    onClick={() => onNextTrack?.()}
                    aria-label="Next track"
                    className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition disabled:opacity-35"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMute?.()}
                    aria-label={isMusicMuted ? 'Unmute audio' : 'Mute audio'}
                    className="min-h-10 w-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center transition"
                  >
                    {isMusicMuted ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void openSpotifySearch(
                        displayedTrack.spotifyQuery || displayedTrack.spotifyUrl
                      )
                    }
                    className="min-h-10 px-3.5 rounded-xl bg-[#1DB954]/20 hover:bg-[#1DB954]/30 border border-[#1DB954]/45 text-[#1DB954] text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                  >
                    <span>Open in Spotify</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                {musicCard.alternates.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      More Matches
                    </div>
                    {musicCard.alternates.map((alt) => {
                      const isAltActive = activeMusicTrackId === alt.id;
                      return (
                        <div
                          key={alt.id}
                          className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border transition ${
                            isAltActive
                              ? 'bg-[var(--rx-accent-soft)]/35 border-[var(--rx-accent)]/45'
                              : 'bg-white/[0.03] border-transparent'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onPlayMusic?.(alt, queue)}
                            className="flex-1 min-w-0 text-left flex items-center gap-2"
                          >
                            {isAltActive && isMusicPlaying ? (
                              <Pause className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                            ) : (
                              <Play className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                            )}
                            <span className="text-xs font-medium text-white truncate">
                              {alt.title}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              · {alt.artist}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void openSpotifySearch(alt.spotifyQuery || alt.spotifyUrl)
                            }
                            className="text-[10px] font-bold text-[#1DB954] hover:underline shrink-0"
                          >
                            Spotify
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Suggestions with 1-tap Add */}
          {results.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tailored Matches
              </h3>
              <div className="grid grid-cols-1 gap-3">
                {results.map((item, idx) => {
                  const media = item.media;
                  const inVault = media ? Boolean(watchlist[media.id] || addedIds[media.id]) : false;
                  return (
                    <div
                      key={`${item.title}-${idx}`}
                      className="rx-glass-card rounded-2xl p-3 flex items-center gap-3"
                    >
                      {media?.coverImage?.large ? (
                        <img
                          src={media.coverImage.large}
                          alt={item.title}
                          className="w-14 h-20 object-cover rounded-xl shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-20 rounded-xl bg-white/5 flex items-center justify-center shrink-0 text-xs text-slate-500">
                          {item.mediaType}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (media) {
                                onSelectAnime(media);
                                onClose();
                              }
                            }}
                            className="text-sm font-bold text-white hover:text-[var(--rx-accent-bright)] text-left truncate"
                          >
                            {media ? getPreferredTitle(media.title) : item.title}
                          </button>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                            {item.matchScore}% Match
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.reason}</p>
                      </div>

                      {media && (
                        <div className="flex flex-col gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleQuickAdd(media)}
                            disabled={inVault}
                            className={`min-h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                              inVault
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] text-white border border-[var(--rx-accent)]/30'
                            }`}
                          >
                            {inVault ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            {inVault ? 'Saved' : 'Add'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Sticky Bottom Composer Bar */}
      <footer className="shrink-0 border-t border-white/10 bg-[#09090d]/95 backdrop-blur-xl px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="max-w-3xl mx-auto w-full space-y-2.5">
          {imageDataUrl && (
            <div className="relative inline-flex items-center gap-3 p-2 rounded-xl bg-black/50 border border-white/10">
              <img
                src={imageDataUrl}
                alt="Screenshot preview"
                className="h-14 w-20 object-cover rounded-lg"
              />
              <div className="text-xs text-slate-300 pr-7">
                Screenshot attached for Vision scan
              </div>
              <button
                type="button"
                onClick={() => setImageDataUrl('')}
                aria-label="Remove screenshot"
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="rx-glass-card rounded-2xl p-3 space-y-2.5 border border-white/15">
            <textarea
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAsk();
                }
              }}
              rows={2}
              placeholder='Ask Raphael anything, say "play chill music", or drop a screenshot...'
              className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none resize-none"
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="min-h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span className="hidden sm:inline">Identify Screenshot</span>
                  <span className="sm:hidden">Screenshot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (listeningVoice) {
                      speechRecRef.current?.stop();
                      setListeningVoice(false);
                      return;
                    }
                    const win = window as unknown as {
                      SpeechRecognition?: new () => {
                        lang: string;
                        interimResults: boolean;
                        onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
                        onerror: (() => void) | null;
                        onend: (() => void) | null;
                        start: () => void;
                        stop: () => void;
                      };
                      webkitSpeechRecognition?: new () => {
                        lang: string;
                        interimResults: boolean;
                        onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
                        onerror: (() => void) | null;
                        onend: (() => void) | null;
                        start: () => void;
                        stop: () => void;
                      };
                    };
                    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
                    if (!RecCtor) {
                      setErrorMsg('Voice dictation is not supported on this device.');
                      return;
                    }
                    const rec = new RecCtor();
                    rec.lang = 'en-US';
                    rec.interimResults = false;
                    rec.onresult = (ev) => {
                      const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
                      if (spoken) {
                        setQueryText(spoken);
                        void handleAsk(spoken);
                      }
                    };
                    rec.onerror = () => setListeningVoice(false);
                    rec.onend = () => setListeningVoice(false);
                    speechRecRef.current = rec;
                    setListeningVoice(true);
                    rec.start();
                  }}
                  aria-label={listeningVoice ? 'Stop voice input' : 'Speak prompt'}
                  title="Voice command (e.g. Play chill music)"
                  className={`min-h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
                    listeningVoice
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-300 animate-pulse'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {loading && (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="min-h-10 px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200 flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleAsk()}
                  className="rx-pill-cta min-h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white flex items-center gap-2 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Streaming...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Ask Raphael
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>,
    document.body
  );
};
