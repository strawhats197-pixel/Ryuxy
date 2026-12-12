export interface WatchOrderBaseItem {
  id: number;
  prefix: string;
  typeLabel: string;
  coverImage: string;
  label: string;
  year: number | null;
  month?: number;
  day?: number;
  episodes: number | null;
  isCurrent: boolean;
  format?: string;
  relationType?: string;
  prequelIds?: number[];
  sequelIds?: number[];
  sortDateScore?: number;
}

export type WatchOrderCanonTier = 'canon' | 'recap' | 'optional';

export interface WatchOrderEntry extends WatchOrderBaseItem {
  entryKey: string;
  watchHint?: string;
  episodeRangeStart?: number;
  episodeRangeEnd?: number;
  isCanon: boolean;
  canonTier: WatchOrderCanonTier;
}

export type WatchOrderFilterMode = 'all' | 'canon';
export type WatchOrderSortMode = 'chronological' | 'release';

interface CuratedBreakpoint {
  afterEp: number;
  isCanon: boolean;
  watchHint?: string;
  match: (labelLower: string, item: WatchOrderBaseItem) => boolean;
}

interface CuratedTvRule {
  match: (labelLower: string, item: WatchOrderBaseItem) => boolean;
  defaultMaxEps: number;
  seriesLabel?: string;
  order?: number;
  breakpoints: CuratedBreakpoint[];
}

interface CuratedFranchiseDef {
  id: string;
  detect: (items: WatchOrderBaseItem[]) => boolean;
  tvRules: CuratedTvRule[];
  standaloneCanonRules?: {
    match: (labelLower: string, item: WatchOrderBaseItem) => boolean;
    order: number;
    isCanon: boolean;
    watchHint?: string;
    fixedEpisodeRanges?: {start: number; end: number; labelSuffix: string}[];
  }[];
}

function toTimestampMs(item: WatchOrderBaseItem): number | null {
  if (!item.year || item.year <= 0 || item.year >= 9000) return null;
  const m = item.month && item.month >= 1 && item.month <= 12 ? item.month - 1 : 0;
  const d = item.day && item.day >= 1 && item.day <= 31 ? item.day : 1;
  return Date.UTC(item.year, m, d);
}

function hasText(lower: string, ...needles: string[]): boolean {
  return needles.every((n) => lower.includes(n));
}

function anyText(lower: string, ...needles: string[]): boolean {
  return needles.some((n) => lower.includes(n));
}

const CURATED_FRANCHISES: CuratedFranchiseDef[] = [
  // 1. ONE PIECE
  {
    id: 'one_piece',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return i.id === 21 || l === 'one piece' || l.startsWith('one piece:') || l.startsWith('one piece film');
      }),
    tvRules: [
      {
        match: (l, item) =>
          (item.format === 'TV' || !item.format) &&
          (item.id === 21 || l === 'one piece') &&
          !l.includes('the one piece'),
        defaultMaxEps: 1170,
        breakpoints: [
          {
            afterEp: 18,
            isCanon: false,
            watchHint: 'Watch after Ep 18 (Syrup Village)',
            match: (l, it) =>
              it.format === 'MOVIE' &&
              (l === 'one piece' || l.includes('one piece: the movie') || it.year === 2000),
          },
          {
            afterEp: 53,
            isCanon: false,
            watchHint: 'Watch after Ep 53 (Loguetown)',
            match: (l) => l.includes('clockwork island') || l.includes('nejimaki'),
          },
          {
            afterEp: 102,
            isCanon: false,
            watchHint: 'Watch after Ep 102 (Early Arabasta)',
            match: (l) => l.includes('chopper') && l.includes('strange animals'),
          },
          {
            afterEp: 130,
            isCanon: false,
            watchHint: 'Watch after Ep 130 (Post-Arabasta)',
            match: (l) => l.includes('dead end'),
          },
          {
            afterEp: 183,
            isCanon: false,
            watchHint: 'Watch after Ep 183 (Skypiea)',
            match: (l) => l.includes('cursed holy sword') || l.includes('norowareta seiken'),
          },
          {
            afterEp: 224,
            isCanon: false,
            watchHint: 'Watch after Ep 224 (Long Ring Long Land)',
            match: (l) => l.includes('baron omatsuri') || l.includes('secret island'),
          },
          {
            afterEp: 263,
            isCanon: false,
            watchHint: 'Watch after Ep 263 (Water 7)',
            match: (l) => l.includes('karakuri') || l.includes('giant mechanical soldier'),
          },
          {
            afterEp: 312,
            isCanon: false,
            watchHint: 'Recap Movie · After Ep 312',
            match: (l) => l.includes('episode of arabasta') || l.includes('desert princess'),
          },
          {
            afterEp: 325,
            isCanon: false,
            watchHint: 'Recap Movie · After Ep 325',
            match: (l) => l.includes('miracle sakura') || l.includes('episode of chopper'),
          },
          {
            afterEp: 429,
            isCanon: true,
            watchHint: 'Canon Lore Tie-in · Watch after Ep 429',
            match: (l) => l.includes('strong world'),
          },
          {
            afterEp: 489,
            isCanon: false,
            watchHint: 'Watch after Ep 489',
            match: (l) => l.includes('straw hat chase') || l.includes('mugiwara chase'),
          },
          {
            afterEp: 578,
            isCanon: true,
            watchHint: 'Oda-Supervised Tie-in · Watch after Ep 578',
            match: (l) => l.includes('film: z') || l.includes('film z'),
          },
          {
            afterEp: 750,
            isCanon: false,
            watchHint: 'Watch after Ep 750 (Post-Dressrosa)',
            match: (l) => l.includes('film: gold') || l.includes('film gold'),
          },
          {
            afterEp: 896,
            isCanon: false,
            watchHint: '20th Anniversary · Watch after Ep 896',
            match: (l) => l.includes('stampede'),
          },
          {
            afterEp: 1030,
            isCanon: true,
            watchHint: 'Canon Character Backstory · Watch after Ep 1030',
            match: (l) => l.includes('film: red') || l.includes('film red'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('fan letter'),
        order: 2024.102,
        isCanon: true,
        watchHint: 'Special · Watch after Sabaody / Return to Sabaody (Ep 522+)',
      },
      {
        match: (l) => l.includes('the one piece'),
        order: 9990,
        isCanon: false,
        watchHint: 'Modern Remake Adaptation',
      },
    ],
  },

  // 2. NARUTO & NARUTO SHIPPUDEN
  {
    id: 'naruto',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return i.id === 20 || i.id === 1735 || l === 'naruto' || l.includes('naruto: shippuden') || l.includes('naruto shippuden');
      }),
    tvRules: [
      {
        match: (l, item) =>
          (item.format === 'TV' || !item.format) &&
          (item.id === 20 || (l === 'naruto')),
        defaultMaxEps: 220,
        breakpoints: [
          {
            afterEp: 101,
            isCanon: false,
            watchHint: 'Watch after Ep 101',
            match: (l) => l.includes('land of snow') || l.includes('yukihime'),
          },
          {
            afterEp: 160,
            isCanon: false,
            watchHint: 'Watch after Ep 160',
            match: (l) => l.includes('stone of gelel') || l.includes('gelel'),
          },
          {
            afterEp: 196,
            isCanon: false,
            watchHint: 'Watch after Ep 196',
            match: (l) => l.includes('crescent moon') || l.includes('mikazuki'),
          },
        ],
      },
      {
        match: (l, item) =>
          (item.format === 'TV' || !item.format) &&
          (item.id === 1735 || l.includes('shippuden') || l.includes('shippuuden')) &&
          !l.includes('movie') &&
          !l.includes('sunny'),
        defaultMaxEps: 500,
        breakpoints: [
          {
            afterEp: 32,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 32',
            match: (l, it) =>
              it.format === 'MOVIE' &&
              (l.includes('shippuden the movie') || l === 'naruto shippuden: the movie' || (l.includes('shippuden') && !anyText(l, 'bonds', 'will of fire', 'lost tower', 'blood prison', 'road to ninja', 'the last', 'boruto'))) &&
              it.year === 2007,
          },
          {
            afterEp: 71,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 71',
            match: (l) => l.includes('bonds') || l.includes('kizuna'),
          },
          {
            afterEp: 126,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 126',
            match: (l) => l.includes('will of fire') || l.includes('hi no ishi'),
          },
          {
            afterEp: 169,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 169',
            match: (l) => l.includes('lost tower'),
          },
          {
            afterEp: 222,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 222',
            match: (l) => l.includes('blood prison'),
          },
          {
            afterEp: 271,
            isCanon: false,
            watchHint: 'Watch after Shippuden Ep 271',
            match: (l) => l.includes('road to ninja'),
          },
          {
            afterEp: 479,
            isCanon: true,
            watchHint: 'CANON · Watch after Shippuden Ep 479 (or Ep 493)',
            match: (l) => l.includes('the last'),
          },
          {
            afterEp: 500,
            isCanon: true,
            watchHint: 'CANON Sequel Film · Watch after Shippuden Ep 500',
            match: (l, it) => it.format === 'MOVIE' && l.includes('boruto'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {
        match: (l, it) => it.format === 'TV' && l.includes('boruto'),
        order: 2017.0405,
        isCanon: true,
        watchHint: 'Sequel Series · Watch after Shippuden & The Last',
      },
      {
        match: (l) => l.includes('rock lee'),
        order: 9950,
        isCanon: false,
        watchHint: 'Comedy Spin-off',
      },
    ],
  },

  // 3. BLEACH
  {
    id: 'bleach',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return i.id === 269 || l === 'bleach' || l.includes('thousand-year blood war');
      }),
    tvRules: [
      {
        match: (l, item) =>
          (item.format === 'TV' || !item.format) &&
          (item.id === 269 || l === 'bleach'),
        defaultMaxEps: 366,
        breakpoints: [
          {
            afterEp: 117,
            isCanon: true,
            watchHint: 'Semi-Canon (TYBW Lore) · Watch after Ep 117',
            match: (l) => l.includes('memories of nobody'),
          },
          {
            afterEp: 150,
            isCanon: false,
            watchHint: 'Watch after Ep 150',
            match: (l) => l.includes('diamonddust rebellion'),
          },
          {
            afterEp: 212,
            isCanon: false,
            watchHint: 'Watch after Ep 212',
            match: (l) => l.includes('fade to black'),
          },
          {
            afterEp: 299,
            isCanon: false,
            watchHint: 'Watch after Ep 299',
            match: (l) => l.includes('hell verse'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('thousand-year blood war') && !anyText(l, 'separation', 'conflict', 'calamity'),
        order: 2022.1,
        isCanon: true,
        watchHint: 'CANON Cour 1 · Watch after Bleach Ep 366',
      },
      {
        match: (l) => l.includes('separation'),
        order: 2023.07,
        isCanon: true,
        watchHint: 'CANON Cour 2',
      },
      {
        match: (l) => l.includes('conflict'),
        order: 2024.1,
        isCanon: true,
        watchHint: 'CANON Cour 3',
      },
      {
        match: (l) => l.includes('calamity'),
        order: 2026.07,
        isCanon: true,
        watchHint: 'CANON Final Cour',
      },
    ],
  },

  // 4. DRAGON BALL / Z / KAI / SUPER / DAIMA / GT
  {
    id: 'dragon_ball',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return i.id === 223 || i.id === 813 || l === 'dragon ball' || l === 'dragon ball z' || l.includes('dragon ball super');
      }),
    tvRules: [
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) && (it.id === 223 || l === 'dragon ball'),
        defaultMaxEps: 153,
        breakpoints: [
          {
            afterEp: 45,
            isCanon: false,
            watchHint: 'Alternate Retelling · Watch after Ep 45',
            match: (l) => l.includes('blood rubies'),
          },
          {
            afterEp: 70,
            isCanon: false,
            watchHint: 'Watch after Ep 70',
            match: (l) => l.includes('sleeping princess'),
          },
          {
            afterEp: 100,
            isCanon: false,
            watchHint: 'Watch after Ep 100',
            match: (l) => l.includes('mystical adventure'),
          },
          {
            afterEp: 153,
            isCanon: false,
            watchHint: '10th Anniversary Retelling · After DB Ep 153',
            match: (l) => l.includes('path to power'),
          },
        ],
      },
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          (it.id === 813 || l === 'dragon ball z') &&
          !l.includes('kai'),
        defaultMaxEps: 291,
        breakpoints: [
          {
            afterEp: 1,
            isCanon: false,
            watchHint: 'Watch before Ep 1 or after Ep 1',
            match: (l) => l.includes('dead zone'),
          },
          {
            afterEp: 35,
            isCanon: false,
            watchHint: 'Watch after Ep 35 (Saiyan Saga)',
            match: (l) => l.includes("world's strongest"),
          },
          {
            afterEp: 60,
            isCanon: false,
            watchHint: 'Watch after Ep 60',
            match: (l) => l.includes('tree of might'),
          },
          {
            afterEp: 107,
            isCanon: false,
            watchHint: 'Watch after Frieza Saga (Ep 107)',
            match: (l) => l.includes('lord slug'),
          },
          {
            afterEp: 125,
            isCanon: false,
            watchHint: 'Watch after Ep 125',
            match: (l) => l.includes("cooler's revenge"),
          },
          {
            afterEp: 145,
            isCanon: false,
            watchHint: 'Watch after Ep 145 (Androids)',
            match: (l) => l.includes('return of cooler') || l.includes('android 13'),
          },
          {
            afterEp: 165,
            isCanon: false,
            watchHint: 'Watch during Cell Games buildup (after Ep 165)',
            match: (l) => l.includes('broly') && l.includes('legendary'),
          },
          {
            afterEp: 194,
            isCanon: false,
            watchHint: 'Watch after Cell Games (Ep 194)',
            match: (l) => l.includes('bojack unbound'),
          },
          {
            afterEp: 220,
            isCanon: false,
            watchHint: 'Watch after Ep 220',
            match: (l) => l.includes('second coming') || l.includes('bio-broly'),
          },
          {
            afterEp: 255,
            isCanon: false,
            watchHint: 'Watch after Ep 255 (Buu Saga)',
            match: (l) => l.includes('fusion reborn'),
          },
          {
            afterEp: 288,
            isCanon: false,
            watchHint: 'Watch after Kid Buu defeat (Ep 288)',
            match: (l) => l.includes('wrath of the dragon'),
          },
          {
            afterEp: 291,
            isCanon: true,
            watchHint: 'CANON · Bridge to Dragon Ball Super',
            match: (l) => l.includes('battle of gods') || l.includes('resurrection'),
          },
        ],
      },
      {
        match: (l, it) => (it.format === 'TV' || !it.format) && l === 'dragon ball super',
        defaultMaxEps: 131,
        breakpoints: [
          {
            afterEp: 131,
            isCanon: true,
            watchHint: 'CANON · Watch after Dragon Ball Super Ep 131',
            match: (l) => l.includes('dragon ball super: broly'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('daima'),
        order: 2014.5,
        isCanon: true,
        watchHint: 'CANON · Takes place after DBZ Buu Saga, before Super',
      },
      {
        match: (l) => l.includes('dragon ball super: super hero'),
        order: 2022.06,
        isCanon: true,
        watchHint: 'CANON · Watch after Dragon Ball Super: Broly',
      },
      {
        match: (l) => l === 'dragon ball gt',
        order: 9900,
        isCanon: false,
        watchHint: 'Alternate Non-Canon Sequel',
      },
    ],
  },

  // 5. MY HERO ACADEMIA
  {
    id: 'mha',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return l.includes('my hero academia') || l.includes('boku no hero academia');
      }),
    tvRules: [
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          (l === 'my hero academia' || l === 'boku no hero academia' || l.includes('season 1')),
        defaultMaxEps: 13,
        breakpoints: [],
      },
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          anyText(l, 'season 2', '2nd season'),
        defaultMaxEps: 25,
        breakpoints: [
          {
            afterEp: 25,
            isCanon: true,
            watchHint: 'CANON · Watch between Season 2 & Season 3',
            match: (l) => l.includes('two heroes'),
          },
        ],
      },
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          anyText(l, 'season 4', '4th season'),
        defaultMaxEps: 25,
        breakpoints: [
          {
            afterEp: 25,
            isCanon: true,
            watchHint: 'CANON · Watch after Season 4 (or S5 Ep 13)',
            match: (l) => l.includes('heroes rising'),
          },
        ],
      },
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          anyText(l, 'season 5', '5th season'),
        defaultMaxEps: 25,
        breakpoints: [
          {
            afterEp: 18,
            isCanon: true,
            watchHint: 'CANON · Watch after Season 5 Ep 18 (Endeavor Agency)',
            match: (l) => l.includes("world heroes' mission") || l.includes('world heroes mission'),
          },
        ],
      },
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          anyText(l, 'season 7', '7th season'),
        defaultMaxEps: 21,
        breakpoints: [
          {
            afterEp: 4,
            isCanon: true,
            watchHint: 'CANON · Takes place right before Final War (S7 Ep 5)',
            match: (l) => l.includes("you're next"),
          },
        ],
      },
    ],
  },

  // 6. ATTACK ON TITAN
  {
    id: 'aot',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return l.includes('attack on titan') || l.includes('shingeki no kyojin');
      }),
    tvRules: [
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          (l === 'attack on titan' || l === 'shingeki no kyojin' || l.includes('season 1')),
        defaultMaxEps: 25,
        breakpoints: [
          {
            afterEp: 13,
            isCanon: true,
            watchHint: "CANON OVA · Watch after S1 Ep 13 (Ilse's Notebook)",
            match: (l) => l.includes('ilse') || l.includes('sudden visitors') || l.includes('distress'),
          },
          {
            afterEp: 25,
            isCanon: true,
            watchHint: 'CANON Levi Prequel · Watch after Season 1',
            match: (l) => l.includes('no regrets') || l.includes('lost girls') || l.includes('kui naki sentaku'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('junior high'),
        order: 9980,
        isCanon: false,
        watchHint: 'Comedy Parody Spin-off',
      },
      {
        match: (l) => l.includes('crimson bow') || l.includes('wings of freedom') || l.includes('roar of awakening') || l.includes('chronicle'),
        order: 9990,
        isCanon: false,
        watchHint: 'Recap Compilation Film',
      },
    ],
  },

  // 7. FATE
  {
    id: 'fate',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return l.includes('fate/stay night') || l.includes('fate/zero');
      }),
    tvRules: [],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('unlimited blade works') && l.includes('prologue'),
        order: 10,
        isCanon: true,
        watchHint: 'CANON Entry Route · Episode 0 Prologue',
      },
      {
        match: (l) => l.includes('unlimited blade works') && !l.includes('2nd') && !l.includes('sunny'),
        order: 20,
        isCanon: true,
        watchHint: 'CANON Main Route · Watch First (Rin Route Part 1)',
      },
      {
        match: (l) => l.includes('unlimited blade works') && l.includes('2nd'),
        order: 30,
        isCanon: true,
        watchHint: 'CANON Main Route · Watch Second (Rin Route Part 2)',
      },
      {
        match: (l) => l.includes('presage flower'),
        order: 40,
        isCanon: true,
        watchHint: "CANON Heaven's Feel Route I",
      },
      {
        match: (l) => l.includes('lost butterfly'),
        order: 50,
        isCanon: true,
        watchHint: "CANON Heaven's Feel Route II",
      },
      {
        match: (l) => l.includes('spring song'),
        order: 60,
        isCanon: true,
        watchHint: "CANON Heaven's Feel Route III",
      },
      {
        match: (l) => l.includes('fate/zero') && !l.includes('2nd'),
        order: 70,
        isCanon: true,
        watchHint: 'CANON Prequel · Watch after Stay Night routes to avoid spoilers',
      },
      {
        match: (l) => l.includes('fate/zero') && l.includes('2nd'),
        order: 80,
        isCanon: true,
        watchHint: 'CANON Prequel Part 2',
      },
      {
        match: (l) => l === 'fate/stay night' || (l.includes('fate/stay night') && !l.includes('blade works') && !l.includes('heaven')),
        order: 90,
        isCanon: true,
        watchHint: '2006 Saber Route Adaptation',
      },
      {
        match: (l) => l.includes('el-melloi'),
        order: 110,
        isCanon: true,
        watchHint: 'CANON Zero Sequel · Waver Spin-off',
      },
      {
        match: (l) => l.includes("today's menu") || l.includes('emiya'),
        order: 200,
        isCanon: false,
        watchHint: 'Slice-of-Life Spin-off',
      },
      {
        match: (l) => l.includes('carnival phantasm') || l.includes('kaleid'),
        order: 250,
        isCanon: false,
        watchHint: 'Parody / Alternate Universe Spin-off',
      },
    ],
  },

  // 8. MONOGATARI SERIES
  {
    id: 'monogatari',
    detect: (items) =>
      items.some((i) => i.label.toLowerCase().includes('bakemonogatari') || i.label.toLowerCase().includes('kizumonogatari')),
    tvRules: [
      {
        match: (l, it) =>
          (it.format === 'TV' || !it.format) &&
          l.includes('monogatari series: second season'),
        defaultMaxEps: 26,
        order: 50,
        breakpoints: [
          {
            afterEp: 10,
            isCanon: true,
            watchHint: 'CANON Arc (Kabukimonogatari -> Onimonogatari bridge)',
            match: (l) => l.includes('hanamonogatari'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {match: (l) => l.includes('kizumonogatari') && (l.includes('tekketsu') || l.includes('part 1') || l.includes('i ')), order: 10, isCanon: true, watchHint: 'CANON Prequel Film 1 (Novel Order)'},
      {match: (l) => l.includes('kizumonogatari') && (l.includes('nekketsu') || l.includes('part 2') || l.includes('ii')), order: 12, isCanon: true, watchHint: 'CANON Prequel Film 2'},
      {match: (l) => l.includes('kizumonogatari') && (l.includes('reiketsu') || l.includes('part 3') || l.includes('iii')), order: 14, isCanon: true, watchHint: 'CANON Prequel Film 3'},
      {match: (l) => l.includes('kizumonogatari'), order: 15, isCanon: true, watchHint: 'CANON Prequel'},
      {match: (l) => l.includes('nekomonogatari') && (l.includes('black') || l.includes('kuro')), order: 20, isCanon: true, watchHint: 'CANON Prequel Arc · Watch before Bakemonogatari'},
      {match: (l) => l.includes('bakemonogatari'), order: 30, isCanon: true, watchHint: 'CANON Main Story Start'},
      {match: (l) => l.includes('nisemonogatari'), order: 40, isCanon: true, watchHint: 'CANON Arc'},
      {match: (l) => l.includes('monogatari series: second season'), order: 50, isCanon: true, watchHint: 'CANON Main Saga'},
      {match: (l) => l.includes('tsukimonogatari'), order: 60, isCanon: true, watchHint: 'CANON Arc'},
      {match: (l) => l.includes('koyomimonogatari'), order: 65, isCanon: true, watchHint: 'CANON Short Stories · Leads directly into Owari S2'},
      {match: (l) => l.includes('owarimonogatari') && !l.includes('2nd') && !l.includes('second') && !l.includes('zoku'), order: 70, isCanon: true, watchHint: 'CANON Final Season Part 1'},
      {match: (l) => l.includes('owarimonogatari') && (l.includes('2nd') || l.includes('second')), order: 80, isCanon: true, watchHint: 'CANON Final Season Part 2'},
      {match: (l) => l.includes('zoku owarimonogatari'), order: 90, isCanon: true, watchHint: 'CANON Epilogue'},
      {match: (l) => l.includes('off & monster'), order: 100, isCanon: true, watchHint: 'CANON Sequel Saga'},
    ],
  },

  // 9. JOJO'S BIZARRE ADVENTURE
  {
    id: 'jojo',
    detect: (items) =>
      items.some((i) => i.label.toLowerCase().includes("jojo's bizarre adventure")),
    tvRules: [],
    standaloneCanonRules: [
      {
        match: (l) => l === "jojo's bizarre adventure" || l === "jojo's bizarre adventure (2012)",
        order: 10,
        isCanon: true,
        fixedEpisodeRanges: [
          {start: 1, end: 9, labelSuffix: 'Part 1: Phantom Blood (Ep 1–9)'},
          {start: 10, end: 26, labelSuffix: 'Part 2: Battle Tendency (Ep 10–26)'},
        ],
      },
      {match: (l) => l.includes('stardust crusaders') && !l.includes('egypt'), order: 20, isCanon: true, watchHint: 'CANON Part 3 First Half'},
      {match: (l) => l.includes('stardust crusaders') && l.includes('egypt'), order: 30, isCanon: true, watchHint: 'CANON Part 3 Second Half'},
      {match: (l) => l.includes('diamond is unbreakable'), order: 40, isCanon: true, watchHint: 'CANON Part 4'},
      {match: (l) => l.includes('rohan'), order: 45, isCanon: true, watchHint: 'CANON Side Stories · Watch after Part 4'},
      {match: (l) => l.includes('golden wind') || l.includes('vento aureo'), order: 50, isCanon: true, watchHint: 'CANON Part 5'},
      {match: (l) => l.includes('stone ocean') && !l.includes('part 2') && !l.includes('part 3'), order: 60, isCanon: true, watchHint: 'CANON Part 6 Cour 1'},
      {match: (l) => l.includes('stone ocean') && l.includes('part 2'), order: 62, isCanon: true, watchHint: 'CANON Part 6 Cour 2'},
      {match: (l) => l.includes('stone ocean') && l.includes('part 3'), order: 64, isCanon: true, watchHint: 'CANON Part 6 Finale'},
      {match: (l) => l.includes('steel ball run'), order: 70, isCanon: true, watchHint: 'CANON Part 7 (New Universe)'},
    ],
  },

  // 10. DEMON SLAYER (KIMETSU NO YAIBA)
  {
    id: 'demon_slayer',
    detect: (items) =>
      items.some((i) => {
        const l = i.label.toLowerCase();
        return l.includes('demon slayer') || l.includes('kimetsu no yaiba');
      }),
    tvRules: [],
    standaloneCanonRules: [
      {
        match: (l, it) =>
          it.format === 'TV' &&
          !anyText(l, 'mugen train', 'entertainment district', 'swordsmith', 'hashira', 'infinity castle'),
        order: 10,
        isCanon: true,
        watchHint: 'CANON Season 1 · Ep 1–26',
      },
      {
        match: (l, it) => l.includes('mugen train') && it.format === 'MOVIE',
        order: 20,
        isCanon: true,
        watchHint: 'CANON Film · Watch right after Season 1 Ep 26',
      },
      {
        match: (l, it) => l.includes('mugen train') && it.format !== 'MOVIE',
        order: 22,
        isCanon: false,
        watchHint: 'TV Recut (Ep 1 is original anime prequel; Ep 2–7 recap film)',
      },
      {match: (l) => l.includes('entertainment district'), order: 30, isCanon: true, watchHint: 'CANON Season 2 · After Mugen Train'},
      {match: (l) => l.includes('swordsmith village'), order: 40, isCanon: true, watchHint: 'CANON Season 3'},
      {match: (l) => l.includes('hashira training'), order: 50, isCanon: true, watchHint: 'CANON Season 4'},
      {match: (l) => l.includes('infinity castle'), order: 60, isCanon: true, watchHint: 'CANON Finale Trilogy'},
      {match: (l) => l.includes('to the swordsmith') || l.includes('to the hashira') || l.includes('sibling') || l.includes('mount natagumo'), order: 95, isCanon: false, watchHint: 'Compilation Recap'},
    ],
  },

  // 11. JUJUTSU KAISEN
  {
    id: 'jjk',
    detect: (items) =>
      items.some((i) => i.label.toLowerCase().includes('jujutsu kaisen')),
    tvRules: [],
    standaloneCanonRules: [
      {
        match: (l) => l.includes('jujutsu kaisen 0'),
        order: 10,
        isCanon: true,
        watchHint: 'CANON Prequel Film · Watch before S1 or after S2 Ep 5',
      },
      {
        match: (l, it) => it.format === 'TV' && !anyText(l, 'season 2', '2nd', 'culling', 'season 3', '3rd'),
        order: 20,
        isCanon: true,
        watchHint: 'CANON Season 1 · Ep 1–24',
      },
      {
        match: (l, it) => it.format === 'TV' && anyText(l, 'season 2', '2nd', 'shibuya', 'hidden inventory'),
        order: 30,
        isCanon: true,
        fixedEpisodeRanges: [
          {start: 1, end: 5, labelSuffix: 'Hidden Inventory / Premature Death (Ep 1–5)'},
          {start: 6, end: 23, labelSuffix: 'Shibuya Incident Arc (Ep 6–23)'},
        ],
      },
      {
        match: (l) => anyText(l, 'culling game', 'season 3', '3rd'),
        order: 40,
        isCanon: true,
        watchHint: 'CANON Season 3',
      },
    ],
  },

  // 12. GINTAMA
  {
    id: 'gintama',
    detect: (items) => items.some((i) => i.label.toLowerCase().startsWith('gintama')),
    tvRules: [
      {
        match: (l, it) => (it.format === 'TV' || !it.format) && (l === 'gintama' || it.id === 918),
        defaultMaxEps: 201,
        order: 10,
        breakpoints: [
          {
            afterEp: 57,
            isCanon: true,
            watchHint: 'CANON Upgraded Retelling (Ep 58–61) · Watch after Ep 57',
            match: (l) => l.includes('benizakura'),
          },
        ],
      },
      {
        match: (l, it) => (it.format === 'TV' || !it.format) && l.includes('enchousen'),
        defaultMaxEps: 13,
        order: 40,
        breakpoints: [
          {
            afterEp: 13,
            isCanon: true,
            watchHint: 'CANON Film · Watch after Enchousen (Ep 265)',
            match: (l) => l.includes('forever yorozuya') || l.includes('yorozuya yo eien'),
          },
        ],
      },
    ],
    standaloneCanonRules: [
      {match: (l) => l === 'gintama', order: 10, isCanon: true},
      {match: (l) => l === "gintama'" || l === 'gintama (2011)', order: 30, isCanon: true},
      {match: (l) => l.includes('enchousen'), order: 40, isCanon: true},
      {match: (l) => l.includes('forever yorozuya') || l.includes('yorozuya yo eien'), order: 45, isCanon: true, watchHint: 'CANON Story by Sorachi · After Ep 265'},
      {match: (l) => l.includes('gintama°') || l.includes('2015'), order: 50, isCanon: true},
      {match: (l) => l.includes('love incense') || l.includes('aizome'), order: 55, isCanon: true, watchHint: 'CANON Manga-Adapted OVAs · After Ep 295/316'},
      {match: (l) => l === 'gintama.' && !l.includes('porori') && !l.includes('silver'), order: 60, isCanon: true},
      {match: (l) => l.includes('slip') || l.includes('porori'), order: 70, isCanon: true, watchHint: 'CANON Unadapted Comedy Arcs'},
      {match: (l) => l.includes('silver soul') && !l.includes('2nd'), order: 80, isCanon: true},
      {match: (l) => l.includes('silver soul') && l.includes('2nd'), order: 90, isCanon: true},
      {match: (l) => l.includes('semi-final'), order: 100, isCanon: true, watchHint: 'CANON Bridge Specials before Final Film'},
      {match: (l) => l.includes('very final'), order: 110, isCanon: true, watchHint: 'CANON Grand Finale Film'},
    ],
  },
];

const RECAP_TITLE_RE =
  /(?:recap|summary|omnibus|compilation|prologue recap|digest|picture drama|special edition|\bI\b:|\bII\b:|\bIII:)/i;

export function isRecapRelationOrTitle(item: WatchOrderBaseItem): boolean {
  if (item.relationType === 'SUMMARY' || item.relationType === 'ALTERNATIVE') return true;
  return RECAP_TITLE_RE.test(item.label || '');
}

function isBaseFillerOrRecap(item: WatchOrderBaseItem): boolean {
  if (isRecapRelationOrTitle(item)) return true;
  const l = (item.label || '').toLowerCase();
  if (
    item.relationType === 'SPIN_OFF' ||
    item.relationType === 'SIDE_STORY' ||
    item.format === 'SPECIAL' ||
    item.format === 'ONA' ||
    item.format === 'OVA'
  ) {
    return true;
  }
  if (item.relationType === 'SPIN_OFF' && /\b(chibi|sd |junior high|rock lee|mini|4-koma)\b/i.test(l)) {
    return true;
  }
  return false;
}

export function classifyWatchOrderTier(
  item: WatchOrderBaseItem,
  curatedCanonOverride?: boolean
): {canonTier: WatchOrderCanonTier; isCanon: boolean} {
  if (isRecapRelationOrTitle(item)) {
    return {canonTier: 'recap', isCanon: false};
  }
  if (curatedCanonOverride === true) {
    return {canonTier: 'canon', isCanon: true};
  }
  if (curatedCanonOverride === false) {
    return {canonTier: 'optional', isCanon: false};
  }
  if (
    item.relationType === 'SIDE_STORY' ||
    item.relationType === 'SPIN_OFF' ||
    item.format === 'SPECIAL' ||
    item.format === 'ONA' ||
    item.format === 'OVA'
  ) {
    return {canonTier: 'optional', isCanon: false};
  }
  if (item.format === 'MOVIE') {
    const isDirectCanonMovie =
      item.relationType === 'SEQUEL' ||
      item.relationType === 'PREQUEL' ||
      item.relationType === 'CURRENT' ||
      item.relationType === 'PARENT' ||
      item.isCurrent;
    return isDirectCanonMovie
      ? {canonTier: 'canon', isCanon: true}
      : {canonTier: 'optional', isCanon: false};
  }
  return {canonTier: 'canon', isCanon: true};
}

function finalizeWatchOrderList(
  entries: WatchOrderEntry[],
  filterMode: WatchOrderFilterMode
): WatchOrderEntry[] {
  return filterMode === 'canon'
    ? entries.filter((e) => e.canonTier === 'canon' && e.isCanon)
    : entries;
}

export function resolveActiveWatchOrderEntryKey(
  entries: WatchOrderEntry[],
  currentMediaId: number,
  currentProgress: number
): string | null {
  const matches = entries.filter((e) => e.id === currentMediaId || e.isCurrent);
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0].entryKey;

  const ranged = matches.filter(
    (m) => typeof m.episodeRangeStart === 'number' && typeof m.episodeRangeEnd === 'number'
  );
  if (ranged.length > 0) {
    const targetEp = Math.max(1, Math.round(currentProgress) + 1);
    const hit = ranged.find(
      (m) => targetEp >= (m.episodeRangeStart ?? 1) && targetEp <= (m.episodeRangeEnd ?? 99999)
    );
    if (hit) return hit.entryKey;
    const progressClamped = Math.max(1, Math.round(currentProgress));
    const exactProgress = ranged.find(
      (m) =>
        progressClamped >= (m.episodeRangeStart ?? 1) &&
        progressClamped <= (m.episodeRangeEnd ?? 99999)
    );
    if (exactProgress) return exactProgress.entryKey;
    if (targetEp > (ranged[ranged.length - 1].episodeRangeEnd ?? 0)) {
      return ranged[ranged.length - 1].entryKey;
    }
    return ranged[0].entryKey;
  }

  return matches[0].entryKey;
}

function buildSplitTvEntries(
  tv: WatchOrderBaseItem,
  totalEps: number,
  breakpoints: {afterEp: number; watchHint?: string; isCanon: boolean; items: {item: WatchOrderBaseItem; watchHint?: string; isCanon: boolean}[]}[]
): WatchOrderEntry[] {
  const sortedBps = [...breakpoints]
    .filter((bp) => bp.afterEp > 0 && bp.afterEp < totalEps)
    .sort((a, b) => a.afterEp - b.afterEp);

  const trailingBps = breakpoints.filter((bp) => bp.afterEp >= totalEps);
  const leadingBps = breakpoints.filter((bp) => bp.afterEp <= 0);

  const out: WatchOrderEntry[] = [];

  for (const bp of leadingBps) {
    for (const sub of bp.items) {
      const cls = classifyWatchOrderTier(sub.item, sub.isCanon);
      out.push({
        ...sub.item,
        entryKey: `rel-${sub.item.id}`,
        watchHint: sub.watchHint,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      });
    }
  }

  if (sortedBps.length === 0) {
    out.push({
      ...tv,
      entryKey: `tv-${tv.id}-full`,
      label: totalEps > 1 ? `${tv.label} · Episodes 1–${totalEps}` : tv.label,
      episodeRangeStart: 1,
      episodeRangeEnd: totalEps,
      isCanon: true,
      canonTier: 'canon',
    });
  } else {
    let cursor = 1;
    for (const bp of sortedBps) {
      const endEp = Math.min(totalEps, bp.afterEp);
      if (endEp >= cursor) {
        out.push({
          ...tv,
          entryKey: `tv-${tv.id}-${cursor}-${endEp}`,
          label: `${tv.label} · Episodes ${cursor}–${endEp}`,
          episodeRangeStart: cursor,
          episodeRangeEnd: endEp,
          episodes: endEp - cursor + 1,
          isCanon: true,
          canonTier: 'canon',
        });
        cursor = endEp + 1;
      }
      for (const sub of bp.items) {
        const cls = classifyWatchOrderTier(sub.item, sub.isCanon);
        out.push({
          ...sub.item,
          entryKey: `rel-${sub.item.id}`,
          watchHint: sub.watchHint,
          isCanon: cls.isCanon,
          canonTier: cls.canonTier,
        });
      }
    }
    if (cursor <= totalEps) {
      const plusSuffix = tv.episodes == null ? '+' : '';
      out.push({
        ...tv,
        entryKey: `tv-${tv.id}-${cursor}-${totalEps}`,
        label: `${tv.label} · Episodes ${cursor}–${totalEps}${plusSuffix}`,
        episodeRangeStart: cursor,
        episodeRangeEnd: totalEps,
        episodes: totalEps - cursor + 1,
        isCanon: true,
        canonTier: 'canon',
      });
    }
  }

  for (const bp of trailingBps) {
    for (const sub of bp.items) {
      const cls = classifyWatchOrderTier(sub.item, sub.isCanon);
      out.push({
        ...sub.item,
        entryKey: `rel-${sub.item.id}`,
        watchHint: sub.watchHint,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      });
    }
  }

  return out;
}

function topologicalSortBase(items: WatchOrderBaseItem[]): WatchOrderBaseItem[] {
  const byId = new Map<number, WatchOrderBaseItem>();
  for (const p of items) byId.set(p.id, p);

  const inDeg = new Map<number, number>();
  const outEdges = new Map<number, Set<number>>();
  for (const p of items) {
    inDeg.set(p.id, 0);
    outEdges.set(p.id, new Set());
  }
  for (const p of items) {
    for (const preId of p.prequelIds ?? []) {
      if (byId.has(preId) && preId !== p.id && !outEdges.get(preId)?.has(p.id)) {
        outEdges.get(preId)?.add(p.id);
        inDeg.set(p.id, (inDeg.get(p.id) ?? 0) + 1);
      }
    }
    for (const seqId of p.sequelIds ?? []) {
      if (byId.has(seqId) && seqId !== p.id && !outEdges.get(p.id)?.has(seqId)) {
        outEdges.get(p.id)?.add(seqId);
        inDeg.set(seqId, (inDeg.get(seqId) ?? 0) + 1);
      }
    }
  }

  const fmtWeight = (item: WatchOrderBaseItem) => {
    if (item.relationType === 'SPIN_OFF' || item.relationType === 'ALTERNATIVE') return 4;
    if (item.relationType === 'SUMMARY') return 5;
    if (item.format === 'MOVIE' || item.format === 'OVA' || item.format === 'SPECIAL') return 2;
    return 1;
  };

  const available = items.filter((p) => (inDeg.get(p.id) ?? 0) === 0);
  const ordered: WatchOrderBaseItem[] = [];
  const visited = new Set<number>();

  while (available.length > 0) {
    available.sort((a, b) => {
      const wa = fmtWeight(a);
      const wb = fmtWeight(b);
      if (wa !== wb) return wa - wb;
      return (a.sortDateScore ?? 99999999) - (b.sortDateScore ?? 99999999) || a.id - b.id;
    });
    const next = available.shift()!;
    if (visited.has(next.id)) continue;
    visited.add(next.id);
    ordered.push(next);
    for (const nxtId of outEdges.get(next.id) ?? []) {
      const deg = (inDeg.get(nxtId) ?? 1) - 1;
      inDeg.set(nxtId, deg);
      if (deg <= 0 && !visited.has(nxtId)) {
        const item = byId.get(nxtId);
        if (item) available.push(item);
      }
    }
  }

  for (const p of items) {
    if (!visited.has(p.id)) ordered.push(p);
  }
  return ordered;
}

export function buildWatchOrderEntries(
  seasonPills: WatchOrderBaseItem[],
  sortMode: WatchOrderSortMode,
  filterMode: WatchOrderFilterMode
): WatchOrderEntry[] {
  if (seasonPills.length < 2) return [];

  if (sortMode === 'release') {
    const curated = CURATED_FRANCHISES.find((f) => f.detect(seasonPills));
    const sorted = [...seasonPills].sort(
      (a, b) => (a.sortDateScore ?? 99999999) - (b.sortDateScore ?? 99999999) || a.id - b.id
    );
    const mapped: WatchOrderEntry[] = sorted.map((item) => {
      const l = item.label.toLowerCase();
      let overrideCanon: boolean | undefined;
      if (curated) {
        for (const r of curated.tvRules) {
          for (const bp of r.breakpoints) {
            if (bp.match(l, item)) {
              overrideCanon = bp.isCanon;
            }
          }
        }
        for (const sr of curated.standaloneCanonRules ?? []) {
          if (sr.match(l, item)) {
            overrideCanon = sr.isCanon;
          }
        }
      }
      const cls = classifyWatchOrderTier(item, overrideCanon);
      return {
        ...item,
        entryKey: `rel-${item.id}`,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      };
    });
    return finalizeWatchOrderList(mapped, filterMode);
  }

  // CHRONOLOGICAL INTERLEAVED MODE
  const curated = CURATED_FRANCHISES.find((f) => f.detect(seasonPills));

  if (curated) {
    // 1) Identify curated standalone canon rules with fixedEpisodeRanges first so tvRules never shadow them
    const usedIds = new Set<number>();
    const positionedBlocks: {order: number; entry: WatchOrderEntry}[] = [];

    // Helper to assign chronological score for TV rules & standalone rules
    const topo = topologicalSortBase(seasonPills);

    const fixedRangeRules = (curated.standaloneCanonRules ?? []).filter(
      (sr) => Array.isArray(sr.fixedEpisodeRanges) && sr.fixedEpisodeRanges.length > 0
    );
    if (fixedRangeRules.length > 0) {
      for (const item of topo) {
        if (usedIds.has(item.id)) continue;
        const l = item.label.toLowerCase();
        const matchedFixed = fixedRangeRules.find((sr) => sr.match(l, item));
        if (!matchedFixed || !matchedFixed.fixedEpisodeRanges) continue;
        usedIds.add(item.id);
        const cls = classifyWatchOrderTier(item, matchedFixed.isCanon);
        if (filterMode === 'canon' && cls.canonTier !== 'canon') continue;
        matchedFixed.fixedEpisodeRanges.forEach((rng, idx) => {
          positionedBlocks.push({
            order: matchedFixed.order + idx * 0.1,
            entry: {
              ...item,
              entryKey: `tv-${item.id}-${rng.start}-${rng.end}`,
              label: `${item.label} · ${rng.labelSuffix}`,
              episodeRangeStart: rng.start,
              episodeRangeEnd: rng.end,
              episodes: rng.end - rng.start + 1,
              watchHint: matchedFixed.watchHint,
              isCanon: cls.isCanon,
              canonTier: cls.canonTier,
            },
          });
        });
      }
    }

    // Check TV rules with movie breakpoints
    for (const rule of curated.tvRules) {
      const tvItem = topo.find((item) => !usedIds.has(item.id) && rule.match(item.label.toLowerCase(), item));
      if (!tvItem) continue;
      usedIds.add(tvItem.id);

      const totalEps = Math.max(tvItem.episodes ?? 0, rule.defaultMaxEps);
      const bpMap = new Map<number, {afterEp: number; watchHint?: string; isCanon: boolean; items: {item: WatchOrderBaseItem; watchHint?: string; isCanon: boolean}[]}>();

      for (const bp of rule.breakpoints) {
        const matchedItems = seasonPills.filter(
          (cand) => !usedIds.has(cand.id) && bp.match(cand.label.toLowerCase(), cand)
        );
        for (const cand of matchedItems) {
          const candCls = classifyWatchOrderTier(cand, bp.isCanon);
          if (filterMode === 'canon' && candCls.canonTier !== 'canon') {
            usedIds.add(cand.id);
            continue;
          }
          usedIds.add(cand.id);
          const group = bpMap.get(bp.afterEp) ?? {
            afterEp: bp.afterEp,
            watchHint: bp.watchHint,
            isCanon: candCls.isCanon,
            items: [],
          };
          group.items.push({item: cand, watchHint: bp.watchHint, isCanon: candCls.isCanon});
          bpMap.set(bp.afterEp, group);
        }
      }

      const splitEntries = buildSplitTvEntries(tvItem, totalEps, Array.from(bpMap.values()));
      const baseOrder =
        typeof rule.order === 'number'
          ? rule.order
          : (tvItem.sortDateScore ?? 20000000) / 10000;
      splitEntries.forEach((entry, idx) => {
        positionedBlocks.push({order: baseOrder + idx * 0.001, entry});
      });
    }

    // Check remaining curated standalone rules
    for (const item of topo) {
      if (usedIds.has(item.id)) continue;
      const l = item.label.toLowerCase();
      const matchedRule = (curated.standaloneCanonRules ?? []).find((sr) => sr.match(l, item));
      if (matchedRule) {
        usedIds.add(item.id);
        const cls = classifyWatchOrderTier(item, matchedRule.isCanon);
        if (filterMode === 'canon' && cls.canonTier !== 'canon') continue;
        if (matchedRule.fixedEpisodeRanges && matchedRule.fixedEpisodeRanges.length > 0) {
          matchedRule.fixedEpisodeRanges.forEach((rng, idx) => {
            positionedBlocks.push({
              order: matchedRule.order + idx * 0.1,
              entry: {
                ...item,
                entryKey: `tv-${item.id}-${rng.start}-${rng.end}`,
                label: `${item.label} · ${rng.labelSuffix}`,
                episodeRangeStart: rng.start,
                episodeRangeEnd: rng.end,
                episodes: rng.end - rng.start + 1,
                watchHint: matchedRule.watchHint,
                isCanon: cls.isCanon,
                canonTier: cls.canonTier,
              },
            });
          });
        } else {
          positionedBlocks.push({
            order: matchedRule.order,
            entry: {
              ...item,
              entryKey: `cur-${item.id}`,
              watchHint: matchedRule.watchHint,
              isCanon: cls.isCanon,
              canonTier: cls.canonTier,
            },
          });
        }
      }
    }

    // Any remaining franchise entries (e.g. unlisted OVAs / newer specials) -> estimate placement
    const usesExplicitLowOrderScale =
      (curated.standaloneCanonRules?.some((r) => r.order < 1000) ||
        curated.tvRules.some((r) => typeof r.order === 'number' && r.order < 1000)) ??
      false;
    const remaining = topo.filter((item) => !usedIds.has(item.id));
    for (const rem of remaining) {
      const cls = classifyWatchOrderTier(rem);
      if (filterMode === 'canon' && cls.canonTier !== 'canon') continue;
      const dateScoreOrder = rem.sortDateScore ? rem.sortDateScore / 10000 : 9999;
      const fallbackOrder = usesExplicitLowOrderScale ? 5000 + dateScoreOrder : dateScoreOrder;
      positionedBlocks.push({
        order: fallbackOrder,
        entry: {
          ...rem,
          entryKey: `rem-${rem.id}`,
          watchHint:
            rem.format === 'MOVIE' || rem.format === 'OVA' || rem.format === 'SPECIAL'
              ? `${rem.typeLabel}${rem.year ? ` (${rem.year})` : ''}`
              : undefined,
          isCanon: cls.isCanon,
          canonTier: cls.canonTier,
        },
      });
    }

    positionedBlocks.sort((a, b) => a.order - b.order);
    return finalizeWatchOrderList(
      positionedBlocks.map((b) => b.entry),
      filterMode
    );
  }

  // AUTO-ESTIMATED EPISODE-INTERLEAVED ORDER FOR ANY NON-CURATED FRANCHISE
  const topo = topologicalSortBase(seasonPills);
  const mainTvSeries = topo.filter(
    (item) =>
      (item.format === 'TV' || item.format === 'TV_SHORT') &&
      item.relationType !== 'SPIN_OFF' &&
      item.relationType !== 'SIDE_STORY' &&
      !isRecapRelationOrTitle(item)
  );

  const sideEntries = topo.filter((item) => !mainTvSeries.some((tv) => tv.id === item.id));

  if (mainTvSeries.length === 0) {
    const mapped: WatchOrderEntry[] = topo.map((item) => {
      const cls = classifyWatchOrderTier(item);
      return {
        ...item,
        entryKey: `auto-${item.id}`,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      };
    });
    return finalizeWatchOrderList(mapped, filterMode);
  }

  // Compute start & end timestamps for each main TV season so mid-run movies/OVAs split them cleanly
  const tvWindows = mainTvSeries.map((tv, idx) => {
    const startMs = toTimestampMs(tv);
    const eps = tv.episodes && tv.episodes > 0 ? tv.episodes : 12;
    const nextTvStartMs =
      idx + 1 < mainTvSeries.length ? toTimestampMs(mainTvSeries[idx + 1]) : null;
    const estEndMs =
      startMs !== null
        ? nextTvStartMs && nextTvStartMs > startMs
          ? Math.min(startMs + eps * 7.2 * 86400 * 1000, nextTvStartMs - 86400 * 1000)
          : startMs + eps * 7.2 * 86400 * 1000
        : null;
    return {tv, eps, startMs, estEndMs};
  });

  const tvBreakpoints = new Map<
    number,
    {
      afterEp: number;
      watchHint?: string;
      isCanon: boolean;
      items: {item: WatchOrderBaseItem; watchHint?: string; isCanon: boolean}[];
    }[]
  >();
  for (const w of tvWindows) tvBreakpoints.set(w.tv.id, []);

  const beforeFirst: WatchOrderEntry[] = [];
  const afterLast: WatchOrderEntry[] = [];

  for (const side of sideEntries) {
    const cls = classifyWatchOrderTier(side);
    if (filterMode === 'canon' && cls.canonTier !== 'canon') continue;

    const sideMs = toTimestampMs(side);
    if (sideMs === null || tvWindows.every((w) => w.startMs === null)) {
      afterLast.push({
        ...side,
        entryKey: `side-${side.id}`,
        watchHint: side.relationType === 'PREQUEL' ? 'Prequel' : side.typeLabel,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      });
      continue;
    }

    // Any Prequel, OVA, Special, or Side Story released before Season 1 premieres belongs before Season 1
    const firstTvStartMs = tvWindows[0]?.startMs ?? null;
    if (
      (side.relationType === 'PREQUEL' &&
        (side.sequelIds?.includes(tvWindows[0].tv.id) || sideMs < (firstTvStartMs ?? Infinity))) ||
      (firstTvStartMs !== null && sideMs < firstTvStartMs)
    ) {
      beforeFirst.push({
        ...side,
        entryKey: `side-${side.id}`,
        watchHint:
          side.relationType === 'PREQUEL'
            ? 'Prequel · Watch first'
            : 'Pilot / Pre-Season Special · Watch first',
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      });
      continue;
    }

    // Find matching TV window
    let placed = false;
    for (let i = 0; i < tvWindows.length; i += 1) {
      const w = tvWindows[i];
      if (w.startMs === null || w.estEndMs === null) continue;
      const nextW = tvWindows[i + 1];

      // Released mid-run of a multi-episode TV entry
      if (w.eps >= 20 && sideMs >= w.startMs && sideMs <= w.estEndMs) {
        const span = Math.max(1, w.estEndMs - w.startMs);
        const fraction = Math.max(0.08, Math.min(0.94, (sideMs - w.startMs) / span));
        const estEp = Math.max(1, Math.min(w.eps - 1, Math.round(fraction * w.eps)));
        const list = tvBreakpoints.get(w.tv.id)!;
        const watchHint = `Watch after Ep ~${estEp}`;
        const existingBp = list.find((b) => b.afterEp === estEp);
        if (existingBp) {
          existingBp.items.push({item: side, watchHint, isCanon: cls.isCanon});
        } else {
          list.push({
            afterEp: estEp,
            watchHint,
            isCanon: cls.isCanon,
            items: [{item: side, watchHint, isCanon: cls.isCanon}],
          });
        }
        placed = true;
        break;
      }

      // Released cleanly between Season i end and Season i+1 start
      if (
        sideMs > w.estEndMs &&
        (!nextW || nextW.startMs === null || sideMs <= nextW.startMs)
      ) {
        const list = tvBreakpoints.get(w.tv.id)!;
        const watchHint = `Watch after ${w.tv.prefix} (${w.tv.label})`;
        const existingBp = list.find((b) => b.afterEp === w.eps);
        if (existingBp) {
          existingBp.items.push({item: side, watchHint, isCanon: cls.isCanon});
        } else {
          list.push({
            afterEp: w.eps,
            watchHint,
            isCanon: cls.isCanon,
            items: [{item: side, watchHint, isCanon: cls.isCanon}],
          });
        }
        placed = true;
        break;
      }
    }

    if (!placed) {
      afterLast.push({
        ...side,
        entryKey: `side-${side.id}`,
        watchHint: `${side.typeLabel}${side.year ? ` (${side.year})` : ''}`,
        isCanon: cls.isCanon,
        canonTier: cls.canonTier,
      });
    }
  }

  beforeFirst.sort((a, b) => (toTimestampMs(a) ?? 0) - (toTimestampMs(b) ?? 0));

  const finalEntries: WatchOrderEntry[] = [...beforeFirst];
  for (const w of tvWindows) {
    const bps = tvBreakpoints.get(w.tv.id) ?? [];
    finalEntries.push(...buildSplitTvEntries(w.tv, w.eps, bps));
  }
  finalEntries.push(...afterLast);
  return finalizeWatchOrderList(finalEntries, filterMode);
}
