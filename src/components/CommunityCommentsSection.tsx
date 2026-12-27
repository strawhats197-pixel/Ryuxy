import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  Eye,
  MessageSquare,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMMENT_COOLDOWN_SECONDS,
  deleteMediaComment,
  MAX_COMMENT_LENGTH,
  MediaComment,
  postMediaComment,
  updateMediaComment,
} from '../services/communityRatings';
import type {StaffRole} from '../types/anime';

interface CommunityCommentsSectionProps {
  mediaKey: string;
  comments: MediaComment[];
  onCommentsChange: (next: MediaComment[]) => void;
  currentUid?: string | null;
  currentDisplayName: string;
  currentAvatarUrl?: string;
  currentRoleBadge?: StaffRole | '';
  isModerator?: boolean; // Monarch or Sentinel
  episodeKeyFilter?: string | null; // Optional filter for a specific episode inside Episode Guide
  episodeLabel?: string | null;
  onRequireSignIn?: () => void;
  compact?: boolean;
}

function formatRelativeTime(ms?: number): string {
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

function getRolePillStyle(role?: StaffRole | ''): {label: string; cls: string} | null {
  if (role === 'monarch' || role === 'owner') {
    return {
      label: 'Monarch',
      cls: 'bg-amber-500/15 text-amber-300 border border-amber-400/30',
    };
  }
  if (role === 'sentinel' || role === 'admin') {
    return {
      label: 'Sentinel',
      cls: 'bg-violet-500/15 text-violet-300 border border-violet-400/30',
    };
  }
  return null;
}

export const CommunityCommentsSection: React.FC<CommunityCommentsSectionProps> = ({
  mediaKey,
  comments,
  onCommentsChange,
  currentUid,
  currentDisplayName,
  currentAvatarUrl,
  currentRoleBadge = '',
  isModerator = false,
  episodeKeyFilter = null,
  episodeLabel = null,
  onRequireSignIn,
  compact = false,
}) => {
  const [draft, setDraft] = useState('');
  const [containsSpoilers, setContainsSpoilers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editSpoilers, setEditSpoilers] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const cooldownRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) window.clearInterval(cooldownRef.current);
    };
  }, []);

  const startCooldown = () => {
    setCooldownLeft(COMMENT_COOLDOWN_SECONDS);
    if (cooldownRef.current) window.clearInterval(cooldownRef.current);
    cooldownRef.current = window.setInterval(() => {
      setCooldownLeft((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) {
            window.clearInterval(cooldownRef.current);
            cooldownRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const visibleComments = useMemo(() => {
    if (!episodeKeyFilter) return comments;
    return comments.filter((c) => c.episodeKey === episodeKeyFilter);
  }, [comments, episodeKeyFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid) {
      onRequireSignIn?.();
      return;
    }
    const clean = draft.trim();
    if (!clean || submitting || cooldownLeft > 0) return;
    if (clean.length > MAX_COMMENT_LENGTH) {
      setError(`Keep comments under ${MAX_COMMENT_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await postMediaComment({
        mediaKey,
        uid: currentUid,
        displayName: currentDisplayName,
        avatarUrl: currentAvatarUrl,
        roleBadge: currentRoleBadge,
        text: clean,
        episodeKey: episodeKeyFilter || null,
        containsSpoilers,
      });
      onCommentsChange([created, ...comments]);
      setDraft('');
      setContainsSpoilers(false);
      startCooldown();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (comment: MediaComment) => {
    setEditingId(comment.id);
    setEditDraft(comment.text);
    setEditSpoilers(comment.containsSpoilers);
    setError(null);
  };

  const handleSaveEdit = async (commentId: string) => {
    const clean = editDraft.trim();
    if (!clean || clean.length > MAX_COMMENT_LENGTH) return;
    setBusyId(commentId);
    setError(null);
    try {
      await updateMediaComment({
        mediaKey,
        commentId,
        text: clean,
        containsSpoilers: editSpoilers,
      });
      onCommentsChange(
        comments.map((c) =>
          c.id === commentId ? {...c, text: clean, containsSpoilers: editSpoilers} : c
        )
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update comment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (commentId: string) => {
    setBusyId(commentId);
    setError(null);
    try {
      await deleteMediaComment(mediaKey, commentId);
      onCommentsChange(comments.filter((c) => c.id !== commentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete comment.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      className={
        compact
          ? 'space-y-3'
          : 'rx-comments-card rounded-2xl bg-[#111116]/90 border border-white/[0.07] p-4 space-y-3.5'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
          <h3 className="font-display text-sm font-bold text-white truncate">
            {episodeLabel ? `Comments · ${episodeLabel}` : 'Community Comments'}
          </h3>
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
            ({visibleComments.length})
          </span>
        </div>
      </div>

      {/* Composer */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
        <div className="rx-comments-composer relative rounded-xl bg-white/[0.04] border border-white/[0.08] focus-within:border-[var(--rx-accent)]/55 transition-colors">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
            placeholder={
              currentUid
                ? episodeLabel
                  ? `Share your thoughts on ${episodeLabel}...`
                  : 'Share a review or thought with the community...'
                : 'Sign in to join the discussion...'
            }
            rows={compact ? 2 : 3}
            maxLength={MAX_COMMENT_LENGTH}
            className="w-full bg-transparent px-3 pt-2.5 pb-1.5 text-xs text-white placeholder:text-zinc-500 resize-none focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-1 border-t border-white/[0.05]">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={containsSpoilers}
                onChange={(e) => setContainsSpoilers(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-amber-400 cursor-pointer"
              />
              <AlertTriangle
                className={`w-3 h-3 ${containsSpoilers ? 'text-amber-400' : 'text-zinc-500'}`}
              />
              <span>Contains Spoilers</span>
            </label>

            <div className="flex items-center gap-2.5">
              <span
                className={`text-[10px] font-mono tabular-nums ${
                  draft.length >= MAX_COMMENT_LENGTH ? 'text-rose-400' : 'text-zinc-500'
                }`}
              >
                {draft.length}/{MAX_COMMENT_LENGTH}
              </span>
              <button
                type="submit"
                disabled={submitting || cooldownLeft > 0 || (Boolean(currentUid) && !draft.trim())}
                className="rx-pill-cta min-h-[32px] px-3 rounded-lg text-[11px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-45 transition-opacity"
              >
                <Send className="w-3 h-3" />
                <span>
                  {cooldownLeft > 0
                    ? `${cooldownLeft}s`
                    : currentUid
                    ? submitting
                      ? 'Posting…'
                      : 'Post'
                    : 'Sign In'}
                </span>
              </button>
            </div>
          </div>
        </div>
        {error && <p className="text-[11px] text-rose-400">{error}</p>}
      </form>

      {/* Comments list */}
      {visibleComments.length === 0 ? (
        <div className="rounded-xl bg-white/[0.025] px-3.5 py-4 text-center text-xs text-zinc-500">
          {episodeLabel
            ? 'No comments on this episode yet. Be the first to share your reaction!'
            : 'No community comments yet. Start the conversation!'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleComments.map((comment) => {
            const isOwner = Boolean(currentUid && comment.uid === currentUid);
            const canDelete = isOwner || isModerator;
            const rolePill = getRolePillStyle(comment.roleBadge);
            const isBlurred = comment.containsSpoilers && !revealedIds[comment.id];
            const isEditing = editingId === comment.id;

            return (
              <article
                key={comment.id}
                className="rx-comments-item rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {comment.avatarUrl ? (
                      <img
                        src={comment.avatarUrl}
                        alt={comment.displayName}
                        className="w-6 h-6 rounded-full object-cover bg-white/10 shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-white/10 text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                        {(comment.displayName || 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-xs font-semibold text-white truncate">
                        {comment.displayName}
                      </span>
                      {rolePill && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider leading-none ${rolePill.cls}`}
                        >
                          {rolePill.label}
                        </span>
                      )}
                      {comment.episodeKey && !episodeKeyFilter && (
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[9px] font-mono text-zinc-300 leading-none">
                          {comment.episodeKey.toUpperCase().replace('_', ' ')}
                        </span>
                      )}
                      <span className="text-[10px] text-zinc-500">
                        {formatRelativeTime(comment.createdAtMs)}
                      </span>
                    </div>
                  </div>

                  {(isOwner || canDelete) && !isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(comment)}
                          aria-label="Edit comment"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyId === comment.id}
                          onClick={() => void handleDelete(comment.id)}
                          aria-label="Delete comment"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
                      rows={2}
                      maxLength={MAX_COMMENT_LENGTH}
                      className="rx-comments-input w-full rounded-lg bg-black/40 border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]/60"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editSpoilers}
                          onChange={(e) => setEditSpoilers(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-amber-400"
                        />
                        <span>Contains Spoilers</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.06] text-[11px] font-semibold text-zinc-300 inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === comment.id || !editDraft.trim()}
                          onClick={() => void handleSaveEdit(comment.id)}
                          className="rx-pill-cta px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : isBlurred ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedIds((prev) => ({
                        ...prev,
                        [comment.id]: true,
                      }))
                    }
                    className="relative w-full text-left rounded-lg overflow-hidden bg-white/[0.03] px-3 py-2.5 group"
                  >
                    <p className="text-xs text-zinc-200 leading-relaxed blur-[6px] select-none pointer-events-none">
                      {comment.text}
                    </p>
                    <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/45 text-[11px] font-semibold text-amber-300 group-hover:bg-black/35 transition-colors">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Spoiler · Tap to reveal</span>
                    </span>
                  </button>
                ) : (
                  <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                    {comment.text}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
