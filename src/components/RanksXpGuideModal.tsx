import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  HelpCircle,
  Play,
  Shield,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  computeEffectiveSeasonalRank,
  computeLifetimeLevel,
  getNextStreakMilestone,
  LIFETIME_LEVEL_STEPS_1_TO_15,
  LIFETIME_LEVEL_THRESHOLDS,
  resolveEffectiveSeasonalRankXp,
  SEASONAL_RANK_TIERS,
} from '../services/appMeta';
import {RankCrestKey} from '../services/crestEmblems';
import {StaffRole, XpStats} from '../types/anime';
import {AstralRankPill, StaffRoleBadge} from './AstralRankBadge';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {RankCrest} from './RankCrest';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats: XpStats;
}

const XP_EARN_RULES = [
  {label: 'Episode Watched (Anime / Cinema Series)', value: '+15 XP / ep'},
  {label: 'Chapter Read (Manga / Manhwa / Manhua)', value: '+20 XP / ch'},
  {label: 'Series Completion Bonus', value: '+100 XP (once)'},
  {label: 'Movie Completion Bonus', value: '+40 XP (once)'},
  {label: 'Community Link Submission Approved', value: '+150 XP'},
  {label: 'Daily Trivia Arena', value: 'Up to 50 XP / day'},
  {label: '5-Day Streak Milestone Bonus', value: 'min(75 × (days/5), 450) XP'},
];

interface RankShowcaseSlide {
  name: string;
  crestKey: RankCrestKey;
  kind: 'astral' | 'sovereign';
  staffRole?: StaffRole;
  numeral: string;
  tagLabel: string;
  materialTitle: string;
  lore: string;
  titleGradient: string;
  accentHex: string;
  secondaryHex: string;
  barGradient: string;
  plaqueTierLabel: string;
  xpPreviewPct: number;
}

const UNIFIED_RANK_SLIDES: RankShowcaseSlide[] = [
  {
    name: 'Spark',
    crestKey: 'spark',
    kind: 'astral',
    numeral: 'I',
    tagLabel: 'TIER I • 0 XP',
    materialTitle: 'Platinum Starlight',
    lore: 'Initiate astral glimmer forged in smoked quartz and silver-rose starlight.',
    titleGradient: 'from-slate-100 via-slate-200 to-rose-200',
    accentHex: '#E2E8F0',
    secondaryHex: '#FB7185',
    barGradient: 'linear-gradient(90deg, #FB7185 0%, #FDE68A 52%, #E2E8F0 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 24,
  },
  {
    name: 'Ember',
    crestKey: 'ember',
    kind: 'astral',
    numeral: 'II',
    tagLabel: 'TIER II • 1,000 XP',
    materialTitle: 'Molten Bronze',
    lore: 'Smoldering bronze-amber core radiating steady rising ember warmth.',
    titleGradient: 'from-amber-100 via-orange-300 to-amber-500',
    accentHex: '#F59E0B',
    secondaryHex: '#EA580C',
    barGradient: 'linear-gradient(90deg, #B45309 0%, #F59E0B 56%, #FEF3C7 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 38,
  },
  {
    name: 'Flame',
    crestKey: 'flame',
    kind: 'astral',
    numeral: 'III',
    tagLabel: 'TIER III • 2,500 XP',
    materialTitle: 'Solar Copper',
    lore: 'Burnished copper-gold alloy swept by diagonal solar heat waves.',
    titleGradient: 'from-amber-100 via-orange-400 to-yellow-300',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    barGradient: 'linear-gradient(90deg, #EA580C 0%, #F97316 56%, #FDE047 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 52,
  },
  {
    name: 'Nova',
    crestKey: 'nova',
    kind: 'astral',
    numeral: 'IV',
    tagLabel: 'TIER IV • 4,800 XP',
    materialTitle: 'Crimson-Rose Supernova',
    lore: 'Detonating crimson-rose stellar core cut by razor starlight glints.',
    titleGradient: 'from-rose-100 via-rose-400 to-amber-200',
    accentHex: '#FB7185',
    secondaryHex: '#E11D48',
    barGradient: 'linear-gradient(90deg, #E11D48 0%, #FB7185 58%, #FFE4E6 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 64,
  },
  {
    name: 'Eclipse',
    crestKey: 'eclipse',
    kind: 'astral',
    numeral: 'V',
    tagLabel: 'TIER V • 7,800 XP',
    materialTitle: 'Ultraviolet Nebula',
    lore: 'Obsidian lunar umbra ringed by an endlessly orbiting ultraviolet corona.',
    titleGradient: 'from-violet-100 via-purple-300 to-indigo-400',
    accentHex: '#A78BFA',
    secondaryHex: '#6366F1',
    barGradient: 'linear-gradient(90deg, #6366F1 0%, #A855F7 58%, #F3E8FF 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 76,
  },
  {
    name: 'Celestial',
    crestKey: 'celestial',
    kind: 'astral',
    numeral: 'VI',
    tagLabel: 'TIER VI • 11,200 XP',
    materialTitle: 'Cosmic Sapphire',
    lore: 'Diamond-sapphire crystal prism shimmering beneath living ice-blue starlight.',
    titleGradient: 'from-sky-100 via-cyan-300 to-blue-400',
    accentHex: '#38BDF8',
    secondaryHex: '#0284C7',
    barGradient: 'linear-gradient(90deg, #2563EB 0%, #60A5FA 56%, #E0F2FE 100%)',
    plaqueTierLabel: 'ASTRAL TIER',
    xpPreviewPct: 86,
  },
  {
    name: 'Transcendent',
    crestKey: 'transcendent',
    kind: 'astral',
    numeral: 'VII',
    tagLabel: 'APEX TIER VII • 15,000+ XP',
    materialTitle: 'Champagne Gold & Sapphire Aurora',
    lore: 'Divine champagne-gold and sapphire-aurora collector crest reserved for quarterly legends.',
    titleGradient: 'from-slate-50 via-amber-200 to-sky-300',
    accentHex: '#FBBF24',
    secondaryHex: '#38BDF8',
    barGradient: 'linear-gradient(90deg, #34D399 0%, #FBBF24 58%, #FEF08A 100%)',
    plaqueTierLabel: 'ASTRAL APEX',
    xpPreviewPct: 100,
  },
  {
    name: 'Sentinel',
    crestKey: 'sentinel',
    kind: 'sovereign',
    staffRole: 'sentinel',
    numeral: 'S',
    tagLabel: 'TIER S+ • APPOINTED SOVEREIGN',
    materialTitle: 'Brushed Platinum, Teal & Amethyst',
    lore: 'Guardian entrusted with resolving link reports, curating templates, and vault fidelity.',
    titleGradient: 'from-teal-200 via-emerald-200 to-violet-300',
    accentHex: '#2DD4BF',
    secondaryHex: '#8B5CF6',
    barGradient: 'linear-gradient(90deg, #8B5CF6 0%, #38BDF8 58%, #99F6E4 100%)',
    plaqueTierLabel: 'SOVEREIGN',
    xpPreviewPct: 100,
  },
  {
    name: 'Monarch',
    crestKey: 'monarch',
    kind: 'sovereign',
    staffRole: 'monarch',
    numeral: 'S+',
    tagLabel: 'TIER S+ • APPOINTED SOVEREIGN',
    materialTitle: '24K Imperial Gold & Crimson',
    lore: 'Supreme founder authority governing Sentinel appointments, spotlights, and architecture.',
    titleGradient: 'from-amber-100 via-amber-300 to-rose-400',
    accentHex: '#FBBF24',
    secondaryHex: '#E11D48',
    barGradient: 'linear-gradient(90deg, #E11D48 0%, #FBBF24 62%, #FEF08A 100%)',
    plaqueTierLabel: 'SOVEREIGN APEX',
    xpPreviewPct: 100,
  },
];

// Fallback obsidian collector avatar SVG data URI so guests also see the metallic tier ring cleanly
const GUEST_COLLECTOR_AVATAR_SVG = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
    <rect width="96" height="96" fill="#0A0E1A"/>
    <circle cx="48" cy="48" r="34" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
    <circle cx="48" cy="37" r="14" fill="rgba(226,232,240,0.85)"/>
    <path d="M22 80C24 63 35 55 48 55C61 55 72 63 74 80" fill="rgba(226,232,240,0.85)"/>
  </svg>`
)}`;

const FILIGREE_CORNER_POSITIONS = [
  'top-3 left-3',
  'top-3 right-3 scale-x-[-1]',
  'bottom-3 left-3 scale-y-[-1]',
  'bottom-3 right-3 scale-[-1]',
] as const;

function AmbientFiligreeCorners({accentHex, secondaryHex}: {accentHex: string; secondaryHex: string}) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {FILIGREE_CORNER_POSITIONS.map((posClass, idx) => (
        <svg
          key={idx}
          viewBox="0 0 28 28"
          fill="none"
          className={`absolute w-6 h-6 sm:w-7 sm:h-7 transition-opacity duration-300 ${posClass}`}
        >
          <path
            d="M2 24V7.5L7.5 2H24"
            stroke={accentHex}
            strokeOpacity="0.45"
            strokeWidth="1.25"
            strokeLinecap="square"
          />
          <path
            d="M5.5 18V9L9 5.5H18"
            stroke={secondaryHex}
            strokeOpacity="0.28"
            strokeWidth="0.9"
            strokeLinecap="square"
          />
          <polygon points="4.5,2 6.5,4 4.5,6 2.5,4" fill={accentHex} fillOpacity="0.65" />
        </svg>
      ))}
    </div>
  );
}

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats,
}) => {
  const {
    user,
    currentUserProfile,
    activeAvatarUrl,
    userRole,
    isOwner,
    isAdmin,
    triggerLevelMilestonePreview,
  } = useVault();

  const effectiveRankXp = resolveEffectiveSeasonalRankXp(xpStats);
  const seasonal = computeEffectiveSeasonalRank(xpStats);
  const lifetime = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(xpStats?.dailyStreak ?? 0);

  const isMonarchAccount =
    isOwner || userRole === 'owner' || userRole === 'monarch';
  const isSentinelAccount =
    !isMonarchAccount && (isAdmin || userRole === 'admin' || userRole === 'sentinel');

  const initialSlideIndex = useMemo(() => {
    if (isMonarchAccount) return UNIFIED_RANK_SLIDES.findIndex((s) => s.crestKey === 'monarch');
    if (isSentinelAccount) return UNIFIED_RANK_SLIDES.findIndex((s) => s.crestKey === 'sentinel');
    const idx = UNIFIED_RANK_SLIDES.findIndex((s) => s.name === seasonal.rank);
    return idx >= 0 ? idx : 0;
  }, [isMonarchAccount, isSentinelAccount, seasonal.rank]);

  const [activeIndex, setActiveIndex] = useState<number>(initialSlideIndex);
  const [xpSheetOpen, setXpSheetOpen] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const pointerStartRef = useRef<{x: number; y: number; pointerId: number} | null>(null);
  const dockScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setXpSheetOpen(false);
      setDragOffsetPx(0);
      setIsDragging(false);
      pointerStartRef.current = null;
      return;
    }
    setActiveIndex(initialSlideIndex);
  }, [open, initialSlideIndex]);

  useEffect(() => {
    if (!open) return;
    const dockEl = dockScrollRef.current;
    if (!dockEl) return;
    const activeBtn = dockEl.querySelector<HTMLElement>(`[data-rank-dock-idx="${activeIndex}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({behavior: 'smooth', inline: 'center', block: 'nearest'});
    }
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (xpSheetOpen) {
          setXpSheetOpen(false);
        } else {
          onClose();
        }
      } else if (!xpSheetOpen && e.key === 'ArrowLeft') {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (!xpSheetOpen && e.key === 'ArrowRight') {
        setActiveIndex((prev) => Math.min(UNIFIED_RANK_SLIDES.length - 1, prev + 1));
      }
    };
    const onShareCard = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('ryuxy:trigger-rank-card', onShareCard);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ryuxy:trigger-rank-card', onShareCard);
    };
  }, [open, xpSheetOpen, onClose]);

  if (!open) return null;

  const activeSlide = UNIFIED_RANK_SLIDES[activeIndex] ?? UNIFIED_RANK_SLIDES[0];
  const previewDisplayName = user ? currentUserProfile.displayName || 'Collector' : 'Collector Preview';
  const previewHandle = currentUserProfile.username ? `@${currentUserProfile.username}` : '@ryuxy';
  const previewAvatarSrc = activeAvatarUrl || GUEST_COLLECTOR_AVATAR_SVG;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (xpSheetOpen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a')) return;
    pointerStartRef.current = {x: e.clientX, y: e.clientY, pointerId: e.pointerId};
    setIsDragging(true);
    setDragOffsetPx(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    // Resist over-drag past the first or last slide
    if (Math.abs(dx) > Math.abs(dy) * 0.65) {
      const atLeftEdge = activeIndex === 0 && dx > 0;
      const atRightEdge = activeIndex === UNIFIED_RANK_SLIDES.length - 1 && dx < 0;
      setDragOffsetPx(atLeftEdge || atRightEdge ? dx * 0.28 : dx);
    }
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.x;
    pointerStartRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
    if (Math.abs(dx) < 42) return;
    if (dx < 0) {
      setActiveIndex((prev) => Math.min(UNIFIED_RANK_SLIDES.length - 1, prev + 1));
    } else {
      setActiveIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const isHeldSlide = (slide: RankShowcaseSlide) => {
    if (slide.crestKey === 'monarch') return isMonarchAccount;
    if (slide.crestKey === 'sentinel') return isSentinelAccount;
    return !isMonarchAccount && !isSentinelAccount && seasonal.rank === slide.name;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#06080F] text-white overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Ranks and Prestige Archive"
    >
      {/* Dynamic Ambient Theme Shift Background (Lightweight GPU Radial Glows) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(ellipse 75% 48% at 50% 24%, ${activeSlide.accentHex}1f 0%, ${activeSlide.secondaryHex}12 46%, transparent 78%), radial-gradient(ellipse 65% 40% at 50% 88%, ${activeSlide.secondaryHex}14 0%, transparent 74%)`,
        }}
      />

      {/* Sleek Top App Bar */}
      <header
        className="relative z-20 shrink-0 border-b border-white/10 bg-[#06080F]/95 px-3 sm:px-6 pb-3"
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.9rem)'}}
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className="min-h-[42px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="min-w-0 text-center px-2">
            <h1 className="font-display text-sm sm:text-base font-bold text-white tracking-tight truncate">
              Ranks &amp; Prestige Archive
            </h1>
            <div className="text-[11px] font-mono text-slate-400 tabular-nums">
              {activeIndex + 1} / {UNIFIED_RANK_SLIDES.length}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setXpSheetOpen(true)}
            className="min-h-[40px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 border transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: `${activeSlide.accentHex}16`,
              borderColor: `${activeSlide.accentHex}4d`,
              color: activeSlide.accentHex,
            }}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>XP &amp; Levels ?</span>
          </button>
        </div>
      </header>

      {/* Main Full-Screen Horizontal Swipe Stage */}
      <main
        className="relative z-10 flex-1 min-h-0 w-full overflow-hidden touch-pan-y flex flex-col justify-center"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
      >
        <AmbientFiligreeCorners
          accentHex={activeSlide.accentHex}
          secondaryHex={activeSlide.secondaryHex}
        />

        {/* Desktop / Tablet Stepper Arrows */}
        <button
          type="button"
          aria-label="Previous rank"
          disabled={activeIndex === 0}
          onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
          className="hidden sm:flex absolute left-4 lg:left-8 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-[#0C101E]/95 hover:bg-[#13192D] border border-white/15 text-slate-200 hover:text-white items-center justify-center transition-colors disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Next rank"
          disabled={activeIndex === UNIFIED_RANK_SLIDES.length - 1}
          onClick={() =>
            setActiveIndex((prev) => Math.min(UNIFIED_RANK_SLIDES.length - 1, prev + 1))
          }
          className="hidden sm:flex absolute right-4 lg:right-8 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-[#0C101E]/95 hover:bg-[#13192D] border border-white/15 text-slate-200 hover:text-white items-center justify-center transition-colors disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* GPU-Composited Horizontal Slide Track */}
        <div
          className="h-full w-full flex"
          style={{
            willChange: 'transform',
            transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition: isDragging
              ? 'none'
              : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {UNIFIED_RANK_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const held = isHeldSlide(slide);
            const isSovereign = slide.kind === 'sovereign';

            return (
              <section
                key={slide.crestKey}
                aria-hidden={!isActive}
                className="w-full h-full flex-none overflow-y-auto px-4 sm:px-14 py-4 sm:py-6 flex flex-col items-center justify-center"
              >
                <div className="w-full max-w-xl mx-auto my-auto flex flex-col items-center text-center gap-4 sm:gap-5">
                  {/* Hero Borderless 148px Crest */}
                  <div className="relative flex items-center justify-center pt-1">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-6 rounded-full"
                      style={{
                        background: `radial-gradient(circle, ${slide.accentHex}34 0%, ${slide.secondaryHex}1a 46%, transparent 74%)`,
                      }}
                    />
                    <RankCrest
                      rank={slide.crestKey}
                      animated={isActive}
                      showRadialGlow={isActive}
                      className="relative z-10 w-[148px] h-[148px]"
                    />
                  </div>

                  {/* Rank Identity */}
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono font-bold tracking-[0.14em]">
                      <span
                        className="px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 whitespace-nowrap"
                        style={{
                          color: slide.accentHex,
                          borderColor: `${slide.accentHex}50`,
                          backgroundColor: `${slide.accentHex}14`,
                        }}
                      >
                        {slide.crestKey === 'monarch' && <Crown className="w-3 h-3 shrink-0" />}
                        {slide.crestKey === 'sentinel' && <Shield className="w-3 h-3 shrink-0" />}
                        <span>{slide.tagLabel}</span>
                      </span>
                      {held && (
                        <span className="text-[10.5px] font-semibold text-emerald-300 tracking-normal">
                          · Your Current Rank
                        </span>
                      )}
                    </div>

                    <h2
                      className={`font-display text-2xl sm:text-3xl font-black uppercase tracking-[0.16em] bg-gradient-to-r ${slide.titleGradient} bg-clip-text text-transparent`}
                    >
                      {slide.name}
                    </h2>

                    <div
                      className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                      style={{color: `${slide.accentHex}cc`}}
                    >
                      {slide.materialTitle}
                    </div>

                    <p className="text-xs sm:text-[13px] text-slate-300/90 leading-relaxed">
                      {slide.lore}
                    </p>
                  </div>

                  {/* Built-In Live Collector Preview Strip */}
                  <div className="w-full space-y-2.5 pt-1 text-left">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
                      <span className="font-medium text-slate-300">Live Collector UI Preview</span>
                      <span className="font-mono text-[10.5px]">Updates automatically</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* 1. Profile Avatar Tier Ring & Nameplate Badge */}
                      <div
                        className="rounded-2xl border px-3.5 py-3 flex items-center gap-3 overflow-hidden"
                        style={{
                          background: 'linear-gradient(145deg, #0D1220 0%, #090C15 100%)',
                          borderColor: `${slide.accentHex}38`,
                        }}
                      >
                        <CollectorAvatarMedallion
                          avatarUrl={previewAvatarSrc}
                          displayName={previewDisplayName}
                          sizeClass="w-11 h-11"
                          rank={slide.name}
                          role={slide.staffRole}
                          isOwner={slide.crestKey === 'monarch'}
                          isAdmin={slide.crestKey === 'sentinel'}
                          isSignedIn
                          showCrestBadge
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <span className="font-display text-xs sm:text-sm font-bold text-white truncate">
                              {previewDisplayName}
                            </span>
                            <span className="text-[10.5px] font-mono text-slate-400 truncate">
                              {previewHandle}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isSovereign ? (
                              <StaffRoleBadge
                                role={slide.staffRole}
                                isOwnerFlag={slide.crestKey === 'monarch'}
                                size="xs"
                              />
                            ) : (
                              <AstralRankPill
                                rank={slide.name}
                                color={slide.accentHex}
                                size="xs"
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 2. Profile Prestige Plaque Preview */}
                      <div
                        className="rounded-2xl border px-3.5 py-3 flex flex-col justify-between gap-2.5 relative overflow-hidden"
                        style={{
                          background:
                            'linear-gradient(135deg, #0F1424 0%, #151C32 55%, #0A0D18 100%)',
                          borderColor: `${slide.accentHex}45`,
                        }}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: `radial-gradient(circle at 26px 26px, ${slide.accentHex}20 0%, transparent 62%)`,
                          }}
                        />

                        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <RankCrest
                            rank={slide.crestKey}
                            animated={false}
                            crisp
                            className="w-10 h-10 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white truncate">
                                {slide.name}
                              </span>
                              <span className="text-[10px] font-mono font-semibold text-slate-300 tabular-nums shrink-0">
                                LV. {lifetime.level}
                              </span>
                            </div>
                            <div
                              className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] truncate"
                              style={{color: slide.accentHex}}
                            >
                              {slide.plaqueTierLabel}
                            </div>
                          </div>
                        </div>

                        <div className="relative z-10 h-1.5 w-full rounded-full bg-[#060811] border border-white/10 p-[1px] flex items-center overflow-visible">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${slide.xpPreviewPct}%`,
                              background: slide.barGradient,
                              boxShadow: `0 0 10px ${slide.accentHex}70`,
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full pointer-events-none"
                            style={{
                              left: `calc(${Math.min(97, Math.max(3, slide.xpPreviewPct))}% - 4px)`,
                              background: '#FFFFFF',
                              boxShadow: `0 0 8px ${slide.accentHex}`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {/* Bottom Quick-Jump Tier Dock */}
      <footer
        className="relative z-20 shrink-0 border-t border-white/10 bg-[#06080F]/96 px-3 sm:px-6 pt-2.5"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 0.7rem)'}}
      >
        <div
          ref={dockScrollRef}
          className="max-w-5xl mx-auto flex items-center sm:justify-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          role="tablist"
          aria-label="Quick-jump rank tiers"
        >
          {UNIFIED_RANK_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            const held = isHeldSlide(slide);
            return (
              <button
                key={slide.crestKey}
                type="button"
                role="tab"
                data-rank-dock-idx={idx}
                aria-selected={active}
                aria-label={`Jump to ${slide.name}`}
                onClick={() => setActiveIndex(idx)}
                className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: `${slide.accentHex}1c`,
                        borderColor: `${slide.accentHex}75`,
                        color: slide.accentHex,
                        boxShadow: `0 0 14px -4px ${slide.accentHex}60`,
                      }
                    : undefined
                }
              >
                <RankCrest
                  rank={slide.crestKey}
                  sizeVariant="micro"
                  animated={false}
                  className="w-4 h-4 shrink-0"
                />
                <span>{slide.name}</span>
                {held && !active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{backgroundColor: slide.accentHex}}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </footer>

      {/* Slide-Up XP & Levels Bottom Sheet */}
      {xpSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setXpSheetOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="XP Rules and Endless Lifetime Level Curve"
            className="w-full sm:max-w-2xl max-h-[86vh] rounded-t-3xl sm:rounded-3xl bg-[#0A0D18] border border-white/15 flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Drag Handle & Sheet Header */}
            <div className="shrink-0 px-5 pt-3 pb-3.5 border-b border-white/10">
              <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Zap className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                  <h2 className="font-display text-base font-bold text-white truncate">
                    XP Rules &amp; Lifetime Levels
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setXpSheetOpen(false)}
                  aria-label="Close XP rules sheet"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
              style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1.5rem)'}}
            >
              {/* Current Standing Summary */}
              <div className="rounded-2xl border border-white/12 bg-[#0E1322] grid grid-cols-3 divide-x divide-white/10 overflow-hidden">
                <div className="p-3 space-y-1 min-w-0">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                    <Sparkles className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                    <span className="truncate">Active Rank</span>
                  </div>
                  <div className="text-xs font-bold text-white truncate">{seasonal.rank}</div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate">
                    {effectiveRankXp.toLocaleString()} XP
                  </div>
                </div>

                <div className="p-3 space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                      <Star className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="truncate">Lifetime</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setXpSheetOpen(false);
                        triggerLevelMilestonePreview(30);
                      }}
                      className="px-1.5 py-0.5 rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-[10px] font-bold text-amber-200 inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-2 h-2 fill-current" />
                      <span>Lv.30</span>
                    </button>
                  </div>
                  <div className="font-display text-sm font-extrabold text-white tabular-nums truncate">
                    Level {lifetime.level}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate">
                    {(xpStats?.lifetimeXP ?? 0).toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()}
                  </div>
                </div>

                <div className="p-3 space-y-1 min-w-0">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                    <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                    <span className="truncate">Streak</span>
                  </div>
                  <div className="font-display text-sm font-extrabold text-orange-300 tabular-nums truncate">
                    {xpStats?.dailyStreak ?? 0} days
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums truncate">
                    Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
                  </div>
                </div>
              </div>

              {/* How You Earn XP */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
                  How You Earn XP
                </h3>
                <div className="rounded-2xl border border-white/10 bg-[#080B14] divide-y divide-white/8 overflow-hidden">
                  {XP_EARN_RULES.map((rule) => (
                    <div
                      key={rule.label}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-slate-200">{rule.label}</span>
                      <span className="font-mono font-bold text-[var(--rx-accent-text)] shrink-0 tabular-nums">
                        {rule.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Endless Lifetime Level Curve */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
                  Endless Lifetime Level Curve (Lv 1 → Lv 15+)
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {LIFETIME_LEVEL_THRESHOLDS.map((totalXp, idx) => {
                    const lv = idx + 1;
                    const step = LIFETIME_LEVEL_STEPS_1_TO_15[idx];
                    const isCurrent = lifetime.level === lv;
                    return (
                      <div
                        key={lv}
                        className={`rounded-xl p-2.5 border text-center tabular-nums ${
                          isCurrent
                            ? 'bg-amber-400/15 border-amber-400/60'
                            : 'bg-[#0C101B] border-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold text-white">Lv {lv}</div>
                        <div className="text-[10px] font-mono text-[var(--rx-accent-text)]">
                          {totalXp.toLocaleString()} XP
                        </div>
                        {step > 0 && <div className="text-[10px] text-slate-400">+{step} step</div>}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Seasonal Astral XP resets each quarter while banking your peak rank trophy. Level 16 &amp; beyond continues endlessly (+200 XP per level step: Lv 16 = +1,700 XP, Lv 17 = +1,900 XP...).
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
