import React, {useEffect, useState} from 'react';
import {BookOpen, Clapperboard, Film} from 'lucide-react';
import {MediaFormat, MediaType} from '../types/anime';

interface MediaPosterImageProps {
  src?: string | null;
  alt: string;
  mediaType?: MediaType;
  format?: MediaFormat | string | null;
  isManga?: boolean;
  isBook?: boolean;
  isCinema?: boolean;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  compact?: boolean;
}

export const MediaPosterImage: React.FC<MediaPosterImageProps> = ({
  src,
  alt,
  mediaType,
  format,
  isManga,
  isBook,
  isCinema,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  loading = 'lazy',
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const cleanSrc = (src || '').trim();

  useEffect(() => {
    setImgError(false);
  }, [cleanSrc]);

  const effectiveIsBook = Boolean(
    isBook || mediaType === 'BOOK' || format === 'BOOK' || format === 'EPUB' || format === 'PDF'
  );
  const effectiveIsManga = Boolean(
    !effectiveIsBook && (isManga || mediaType === 'MANGA' || format === 'MANGA' || format === 'ONE_SHOT')
  );
  const effectiveIsCinema = Boolean(!effectiveIsBook && (isCinema || mediaType === 'CINEMA'));

  if (!cleanSrc || imgError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top_right,rgba(212,175,55,0.16),transparent_55%),linear-gradient(155deg,#080b12_0%,#0f1422_55%,#07090f_100%)] p-2.5 text-center select-none ${className}`}
      >
        <div className="pointer-events-none absolute inset-0 border border-white/10 rounded-[inherit]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/45 to-transparent" />
        <span className="font-mono text-[9px] font-bold tracking-[0.26em] text-[#D4AF37]/75 mb-1.5">
          RYUXY
        </span>
        <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center mb-1.5 shadow-inner">
          {effectiveIsManga || effectiveIsBook ? (
            <BookOpen className="w-4 h-4 text-[#D4AF37]" />
          ) : effectiveIsCinema ? (
            <Clapperboard className="w-4 h-4 text-[#D4AF37]" />
          ) : (
            <Film className="w-4 h-4 text-[#D4AF37]" />
          )}
        </div>
        {!compact && (
          <span className="text-[11px] font-display font-semibold text-slate-300/90 line-clamp-2 leading-tight max-w-full px-1">
            {alt || 'Untitled'}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${imgClassName} ${className}`}
    />
  );
};

interface PosterGridSkeletonProps {
  count?: number;
  density?: '2col' | '3col' | 'detailed';
  gridClass?: string;
}

export const PosterGridSkeleton: React.FC<PosterGridSkeletonProps> = ({
  count = 8,
  density = '2col',
  gridClass,
}) => {
  if (density === 'detailed') {
    return (
      <div className={gridClass || 'grid grid-cols-1 md:grid-cols-2 gap-3'} aria-hidden="true">
        {Array.from({length: Math.min(6, count)}).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-white/10 bg-[#0b0f1a]/90 p-3 flex items-center gap-3.5 animate-pulse"
          >
            <div className="w-20 sm:w-24 aspect-[2/3] rounded-xl bg-gradient-to-br from-[#13192a] via-[#1c2235] to-[#0d111b] border border-[#D4AF37]/15 shrink-0" />
            <div className="flex-1 space-y-2.5">
              <div className="h-3 w-20 rounded bg-white/10" />
              <div className="h-4 w-3/4 rounded bg-white/15" />
              <div className="h-3 w-1/2 rounded bg-white/10" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const resolvedGridClass =
    gridClass ||
    (density === '3col'
      ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4');

  return (
    <div className={resolvedGridClass} aria-hidden="true">
      {Array.from({length: count}).map((_, idx) => (
        <div key={idx} className="space-y-2 animate-pulse">
          <div className="relative w-full aspect-[2/3] rounded-2xl overflow-hidden border border-[#D4AF37]/15 bg-gradient-to-br from-[#0c101b] via-[#171d2f] to-[#080b12]">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(212,175,55,0.12),transparent_55%)]" />
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
              <div className="h-3 w-12 rounded bg-white/10" />
              <div className="h-3 w-8 rounded bg-[#D4AF37]/20" />
            </div>
          </div>
          <div className="h-3.5 w-4/5 rounded bg-white/12" />
          <div className="h-2.5 w-1/2 rounded bg-white/8" />
        </div>
      ))}
    </div>
  );
};
