import React from 'react';
import {
  Brain,
  Compass,
  Cpu,
  Flame,
  Ghost,
  Heart,
  Laugh,
  Moon,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Swords,
  Theater,
  Trophy,
} from 'lucide-react';

export interface ExploreGenreCard {
  name: string;
  tmdbId: number;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  gradient: string;
  accentHex: string;
  backdropUrl: string;
  animeOnly?: boolean;
}

export const EXPLORE_GENRE_CARDS: readonly ExploreGenreCard[] = [
  {
    name: 'Action',
    tmdbId: 28,
    icon: Swords,
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #1c1917 100%)',
    accentHex: '#FB7185',
    backdropUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Adventure',
    tmdbId: 12,
    icon: Compass,
    gradient: 'linear-gradient(135deg, #14532d 0%, #0f172a 100%)',
    accentHex: '#34D399',
    backdropUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Comedy',
    tmdbId: 35,
    icon: Laugh,
    gradient: 'linear-gradient(135deg, #78350f 0%, #1c1917 100%)',
    accentHex: '#FBBF24',
    backdropUrl: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Crime',
    tmdbId: 80,
    icon: Scale,
    gradient: 'linear-gradient(135deg, #334155 0%, #09090b 100%)',
    accentHex: '#CBD5E1',
    backdropUrl: 'https://images.unsplash.com/photo-1505664194779-8beaceb93744?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Drama',
    tmdbId: 18,
    icon: Theater,
    gradient: 'linear-gradient(135deg, #312e81 0%, #0f172a 100%)',
    accentHex: '#818CF8',
    backdropUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Fantasy',
    tmdbId: 14,
    icon: Sparkles,
    gradient: 'linear-gradient(135deg, #581c87 0%, #0f172a 100%)',
    accentHex: '#C084FC',
    backdropUrl: 'https://images.unsplash.com/photo-1518709766631-a6a7f45921c3?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Horror',
    tmdbId: 27,
    icon: Ghost,
    gradient: 'linear-gradient(135deg, #450a0a 0%, #09090b 100%)',
    accentHex: '#F87171',
    backdropUrl: 'https://images.unsplash.com/photo-1509248961158-e54f6934749c?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Mecha',
    tmdbId: 878,
    icon: Cpu,
    gradient: 'linear-gradient(135deg, #0c4a6e 0%, #09090b 100%)',
    accentHex: '#38BDF8',
    backdropUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=640&q=60',
    animeOnly: true,
  },
  {
    name: 'Mystery',
    tmdbId: 9648,
    icon: Search,
    gradient: 'linear-gradient(135deg, #1e293b 0%, #020617 100%)',
    accentHex: '#94A3B8',
    backdropUrl: 'https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Psychological',
    tmdbId: 53,
    icon: Brain,
    gradient: 'linear-gradient(135deg, #4c1d95 0%, #09090b 100%)',
    accentHex: '#A78BFA',
    backdropUrl: 'https://images.unsplash.com/photo-1507413245164-6160d8298b31?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Romance',
    tmdbId: 10749,
    icon: Heart,
    gradient: 'linear-gradient(135deg, #831843 0%, #18181b 100%)',
    accentHex: '#F472B6',
    backdropUrl: 'https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Sci-Fi',
    tmdbId: 878,
    icon: Flame,
    gradient: 'linear-gradient(135deg, #164e63 0%, #09090b 100%)',
    accentHex: '#22D3EE',
    backdropUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Slice of Life',
    tmdbId: 10751,
    icon: Sun,
    gradient: 'linear-gradient(135deg, #713f12 0%, #1c1917 100%)',
    accentHex: '#FCD34D',
    backdropUrl: 'https://images.unsplash.com/photo-1490730141103-6cac27aaab94?auto=format&fit=crop&w=640&q=60',
    animeOnly: true,
  },
  {
    name: 'Sports',
    tmdbId: 18,
    icon: Trophy,
    gradient: 'linear-gradient(135deg, #065f46 0%, #0f172a 100%)',
    accentHex: '#6EE7B7',
    backdropUrl: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Supernatural',
    tmdbId: 14,
    icon: Moon,
    gradient: 'linear-gradient(135deg, #3b0764 0%, #09090b 100%)',
    accentHex: '#D8B4FE',
    backdropUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=640&q=60',
  },
  {
    name: 'Thriller',
    tmdbId: 53,
    icon: ShieldAlert,
    gradient: 'linear-gradient(135deg, #3f3f46 0%, #09090b 100%)',
    accentHex: '#E4E4E7',
    backdropUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=640&q=60',
  },
];

interface ExploreGenresGridProps {
  mediaScope?: 'all' | 'anime' | 'movie' | 'tv' | 'kdrama';
  onSelectGenre: (genre: ExploreGenreCard) => void;
}

export const ExploreGenresGrid: React.FC<ExploreGenresGridProps> = ({
  mediaScope = 'all',
  onSelectGenre,
}) => {
  const hideAnimeOnly = mediaScope === 'movie' || mediaScope === 'tv' || mediaScope === 'kdrama';
  const visibleCards = hideAnimeOnly
    ? EXPLORE_GENRE_CARDS.filter((c) => !c.animeOnly)
    : EXPLORE_GENRE_CARDS;

  return (
    <div
      data-testid="explore-genres-grid"
      data-tile-count={visibleCards.length}
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 pt-1"
    >
      {visibleCards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.name}
            type="button"
            onClick={() => onSelectGenre(card)}
            className="force-dark-surface group relative h-[98px] sm:h-[112px] rounded-2xl overflow-hidden border border-white/[0.12] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer active:scale-[0.98] transition-transform"
            style={{ background: card.gradient }}
          >
            <img
              src={card.backdropUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:opacity-60 transition-opacity"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 42%, rgba(10,12,18,0.14) 0%, rgba(10,12,18,0.58) 100%)',
              }}
            />
            <div
              className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center bg-black/35 border border-white/20"
              style={{ color: card.accentHex }}
            >
              <Icon className="w-4 h-4" strokeWidth={2} />
            </div>
            <span className="relative z-10 font-display text-[12px] sm:text-[13px] font-extrabold uppercase tracking-[0.1em] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
              {card.name}
            </span>
          </button>
        );
      })}
    </div>
  );
};
