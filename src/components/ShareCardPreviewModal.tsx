import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {CheckCircle2, Download, Loader2, Share2, Sparkles, X} from 'lucide-react';

interface ShareCardPreviewModalProps {
  open: boolean;
  blob: Blob | null;
  fileName: string;
  title: string;
  shareText: string;
  heading?: string;
  onClose: () => void;
}

export const ShareCardPreviewModal: React.FC<ShareCardPreviewModalProps> = ({
  open,
  blob,
  fileName,
  title,
  shareText,
  heading = 'Collector Share Card',
  onClose,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    setFeedback(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, blob]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !blob || typeof document === 'undefined') return null;

  const handleDownload = async () => {
    setDownloading(true);
    setFeedback(null);
    try {
      const {saveCardBlobToDevice} = await import('../services/shareCard');
      const res = await saveCardBlobToDevice({blob, fileName});
      if (res.status === 'pictures') {
        setFeedback('Saved to Pictures/Ryuxy!');
      } else if (res.status === 'documents') {
        setFeedback('Saved to Documents/Ryuxy!');
      } else {
        setFeedback('Card image downloaded!');
      }
    } catch {
      setFeedback('Could not download card image.');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    setFeedback(null);
    try {
      const {shareOrDownloadCardBlob} = await import('../services/shareCard');
      const res = await shareOrDownloadCardBlob({
        blob,
        fileName,
        title,
        text: shareText,
      });
      setFeedback(res === 'shared' ? 'Share sheet opened!' : 'Card image downloaded!');
    } catch {
      setFeedback('Share unavailable — tap Download Card instead.');
    } finally {
      setSharing(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      onClick={onClose}
      className="fixed inset-0 z-[105] bg-black/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#090c15] border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.85)] p-4 space-y-3.5 my-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-white truncate">{heading}</h3>
              <p className="text-[11px] text-slate-400 truncate">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card preview"
            className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#05060a] border border-white/10 p-2 flex items-center justify-center overflow-hidden">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={title}
              className="max-h-[58dvh] w-auto max-w-full rounded-xl object-contain shadow-xl"
            />
          ) : (
            <div className="h-64 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
            </div>
          )}
        </div>

        {feedback && (
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={downloading || sharing}
            onClick={() => void handleDownload()}
            className="min-h-11 px-3 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-amber-300" />
            )}
            <span>Download Card</span>
          </button>
          <button
            type="button"
            disabled={sharing || downloading}
            onClick={() => void handleShare()}
            className="rx-keep-white min-h-11 px-3 rounded-2xl bg-[#e11d48] hover:bg-[#be123c] active:scale-[0.98] border border-rose-400/35 shadow-[0_10px_24px_-8px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] text-xs font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {sharing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
