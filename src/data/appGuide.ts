import {
  BookOpen,
  CalendarClock,
  Captions,
  Compass,
  Flame,
  Image,
  Layers,
  ListChecks,
  LucideIcon,
  Music,
  Palette,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Swords,
  Upload,
  Users,
} from 'lucide-react';

export type AppGuideCategoryId =
  | 'all'
  | 'tracking'
  | 'media'
  | 'ai'
  | 'social'
  | 'system';

export interface AppGuideFeatureCard {
  id: string;
  category: Exclude<AppGuideCategoryId, 'all'>;
  icon: LucideIcon;
  title: string;
  location: string;
  lines: [string, string, string, string];
}

export const APP_GUIDE_CATEGORIES: {id: AppGuideCategoryId; label: string}[] = [
  {id: 'all', label: 'All Features'},
  {id: 'tracking', label: 'Tracking & Discovery'},
  {id: 'media', label: 'Stream, Manga & Music'},
  {id: 'ai', label: 'Raphael AI & Visuals'},
  {id: 'social', label: 'Social, Arena & Ranks'},
  {id: 'system', label: 'Themes, Import & Android'},
];

export const APP_GUIDE_FEATURES: AppGuideFeatureCard[] = [
  {
    id: 'unified-vault',
    category: 'tracking',
    icon: Layers,
    title: 'Unified Multi-Media Library & Custom Lists',
    location: 'My Lists • Media Details',
    lines: [
      'Track Anime, Manga/Manhwa/Manhua, and TMDB Cinema (Movies, TV Shows, Web Series, and K-Dramas) inside one synced personal vault.',
      'Open My Lists from the bottom bar to switch between Watching, Watch Later, Completed, On Hold, Dropped, and your own Custom Lists.',
      'Use + / - progress steppers on any card or detail sheet to log episodes or chapters, set a 1–10 score, and save private personal notes.',
      'Build color-coded Custom Lists with custom emojis and share public ?share= links so friends can browse your curated collections anytime.',
    ],
  },
  {
    id: 'explore-imdb-filters',
    category: 'tracking',
    icon: Compass,
    title: 'Explore Catalog, Live IMDb Ratings & Smart Filters',
    location: 'Explore • Anime / Cinema',
    lines: [
      'Discover Trending, Most Popular, Top IMDb Rated, and Newest releases with live ★ IMDb scores plus automatic MAL and TMDB fallbacks.',
      'Find the full filter bar inside Explore: switch between Anime and Cinema (Movies, TV, K-Dramas) and combine Genre, Format, Year, and Status filters.',
      'Toggle Seasonal Chart to browse Winter/Spring/Summer/Fall lineups, turn on Combine Seasons to collapse franchises, or tap Display to pick 2-Col, 3-Col, or Detail cards.',
      'Tap Random Pick (the dice button) whenever you are undecided to roll a weighted recommendation filtered to your preferred format or mood.',
    ],
  },
  {
    id: 'audio-badges-status-rules',
    category: 'tracking',
    icon: Captions,
    title: 'Merged Audio Micro-Badges & Ongoing Safety Rule',
    location: 'Poster Cards • Media Details',
    lines: [
      'Every anime poster displays sleek frosted micro-badges at the bottom-left showing CC (Japanese Sub), Mic (English Dub), and HI (Hindi Dub) availability.',
      'When two or more audio tracks share the exact same episode count, Ryuxy automatically merges them into one clean pill (such as CC Mic 10 or CC Mic HI 11).',
      'If episode counts differ or Hindi is available without a fixed count, badges split cleanly side-by-side (such as CC 1180, Mic 1178, HI).',
      'To protect accurate tracking, ongoing RELEASING shows keep +1 episode logging active and prevent marking Completed until the finale officially airs.',
    ],
  },
  {
    id: 'home-airing-schedule',
    category: 'tracking',
    icon: CalendarClock,
    title: 'Hero Spotlight, Airing Schedule & Release Alerts',
    location: 'Home • Media Details 🔔',
    lines: [
      'Start on Home for the curated Hero Spotlight carousel, Continue Watching quick steppers, Trending rows, and All-Time Top Rated Cinema.',
      'Scroll to Weekly Airing Schedule (Mon–Sun) and switch between Watching Only and All Airing to see countdown timers for upcoming episodes.',
      'Open any releasing anime’s Detail sheet and tap the Bell icon to register local episode release reminders on Android or Web.',
      'Turn global episode notifications on or off anytime inside Profile → Account → Security, Airing Alerts & Backup.',
    ],
  },
  {
    id: 'episodes-arcs-seasons',
    category: 'tracking',
    icon: ListChecks,
    title: 'Episode Checklist, Canon Filter & Season Pills',
    location: 'Media Details → Episodes & Seasons',
    lines: [
      'Inside Anime Details, inspect Season Pills and Cinema Franchise Collections at the top to jump directly between prequels, sequels, OVAs, and movies.',
      'Open the Episodes section to browse paginated episode lists, switch between Arcs & Episodes or Quick Guide views, and check off individual episodes.',
      'Toggle Hide Fillers to filter out non-canon filler episodes and view an accurate Canon Remaining episode counter before deciding what to skip.',
      'Scroll down to Related Adaptations to hop straight from an anime season into its source manga, light novel, or side story.',
    ],
  },
  {
    id: 'watch-stream-launcher',
    category: 'media',
    icon: PlayCircle,
    title: 'Dynamic Watch & Stream Launcher + Global Templates',
    location: 'Media Details → Watch & Stream Launcher',
    lines: [
      'Ryuxy dynamically builds Sub, English Dub, and Hindi Dub sections matching each title’s verified audio tracks, placing your Preferred Audio first.',
      'Website search buttons appear in clean 2-column grids (like Anikoto, Aniwaves, Re:Anime) with optional quality tags and quick Hide/Show toggles per site.',
      'Tap + Add Link on any title to attach direct Website links (with optional quality tags like 1080p) or Telegram channel links grouped by audio track.',
      'Use Copy Title, Report Dead Link, Request Link, or Submit Link (+150 XP once approved), and manage your default URLs under Profile → Account → Global Templates.',
    ],
  },
  {
    id: 'manga-reader-offline',
    category: 'media',
    icon: BookOpen,
    title: 'Built-In Manga Reader, Client Sources & Offline Mode',
    location: 'Manga Tab → My Manga / Explore / Downloads / Extensions',
    lines: [
      'Use the single-line top bar in Manga to switch between My Manga, Explore (JP Manga, KR Manhwa, CN Manhua, Webtoons, Light Novels), Downloads, and Extensions.',
      'Chapters load directly on the client in parallel from MangaDex, Comick, WeebCentral, MangaPill, and Asura Scans using Android native HTTP for zero CORS blocks.',
      'Tap Read Now to open the native reader supporting Webtoon Vertical Strip, Vertical Paged, Right-to-Left (RTL), and Left-to-Right (LTR) page modes with zoom controls.',
      'Save 1, 5, or All chapters offline into IndexedDB storage under Downloads, or manage custom Keiyoushi extension repos inside Profile → Extensions.',
    ],
  },
  {
    id: 'music-player-spotify',
    category: 'media',
    icon: Music,
    title: 'In-App OP/ED Music Player & Spotify App Deep-Link',
    location: 'Media Details → Theme Songs • Floating Mini-Player',
    lines: [
      'Expand Opening & Ending Themes inside Anime Details to stream real OP and ED previews fetched from AnimeThemes with automatic split-cour fallback matching.',
      'Control playback from the floating Mini-Music Player bar across tabs using Play/Pause, Previous/Next track cycling, seekable progress scrubber, timer, and Mute.',
      'Ask Raphael AI to play any anime track or 24/7 chill/lofi music stream whenever you want background music while browsing or reading.',
      'Tap Open in Spotify inside the player or theme row to launch the native Spotify Android app directly on that song query instead of a slow web tab.',
    ],
  },
  {
    id: 'raphael-ai-assistant',
    category: 'ai',
    icon: Sparkles,
    title: 'Raphael AI: Text-to-List, Vision Scanner & Voice',
    location: 'Header → Raphael AI Pill',
    lines: [
      'Open the glowing Raphael AI pill in the top header to add or update titles with natural sentences like "I watched Demon Slayer" or "Reading Solo Leveling ch 45".',
      'Raphael strictly maps "watched"/"finished" to Completed, "watching"/"reading" to Watching, and "dropped" to Dropped with a confirm card — even without an API key.',
      'Upload or paste any anime, manga, or movie screenshot into the Vision Scanner to identify the title and jump straight to its detail sheet.',
      'Connect an optional Gemini, OpenRouter, or OpenAI-compatible key in Profile → AI & Key for voice dictation, deep Q&A, and smarter AI music discovery.',
    ],
  },
  {
    id: 'catch-me-up-wallpapers-ai-picks',
    category: 'ai',
    icon: Image,
    title: 'Catch Me Up Recaps, AI Picks & Wallpaper Finder',
    location: 'Media Details ✨ • Explore → AI Picks / Wallpapers',
    lines: [
      'Tap ✨ Catch Me Up inside any Anime or Manga detail sheet for a crisp, spoiler-free recap strictly capped at the exact episode or chapter you have reached.',
      'Tap AI Picks inside Explore to let Raphael analyze your completed favorites and ratings to suggest tailored hidden gems across Anime, Manga, or Cinema.',
      'Open Wallpapers in Explore to browse high-resolution artwork filtered for 9:16 mobile lockscreens, 16:9 desktop backdrops, or 1:1 profile avatars.',
      'Download wallpapers cleanly at full resolution or preview them right inside your device frame before setting your background.',
    ],
  },
  {
    id: 'squad-social-polls-chat',
    category: 'social',
    icon: Users,
    title: 'Squad Social, Taste Match %, Polls & Community Chat',
    location: 'Social Tab → My Friends / Community / Shared Lists / Polls',
    lines: [
      'Copy your unique Friend ID in Profile or Social → My Friends to add squadmates and inspect their Public Profile, 3×3 Favorites, and Content Mix donut chart.',
      'Open Squad & Match to see your live Taste Match Compatibility % with each friend based on overlapping completed shows, ratings, and favorite genres.',
      'Jump into Community Chat to reply to messages, react in real time, and attach interactive Media Cards so friends can open your picks in one tap.',
      'Create collaborative Shared Lists, vote in Squad Polls, or post missing-title Link Requests in Requests to crowdsource streams with your squad.',
    ],
  },
  {
    id: 'daily-trivia-arena',
    category: 'social',
    icon: Swords,
    title: 'Daily Trivia Arena (5 Questions + 15s Boss Battle)',
    location: 'Social Tab → Arena',
    lines: [
      'Visit Social → Arena once every day for 5 fresh multiple-choice trivia questions generated strictly from Anime and Cinema titles already in your vault.',
      'Because questions only draw from titles and episodes you have actually watched, the Daily Arena stays 100% spoiler-free.',
      'Face the timed 15-second Boss Question on question five for maximum bonus points, then check your rank on the live Daily Arena Leaderboard.',
      'Every correct answer awards bonus Astral XP directly toward your seasonal rank and daily streak.',
    ],
  },
  {
    id: 'astral-ranks-wrapped',
    category: 'social',
    icon: Flame,
    title: 'Astral Ranks, Endless XP, Streaks & 9:16 Wrapped',
    location: 'Profile → Account • Social → Squad & Match',
    lines: [
      'Earn +15 XP per episode, +20 XP per manga chapter, +100 XP for finishing a series, +40 XP per movie, and +150 XP for approved community stream links.',
      'Keep watching or reading daily to build your Streak Flame and trigger exponential 5-day milestone XP bonuses (50 × 2^((days/5)-1)).',
      'Climb from F-Rank Adventurer up to Monarch of Shadows on an endless level curve, and open Ranks & XP Guide to inspect every tier or share your PNG Rank Card.',
      'Tap Ryuxy Wrapped in Profile to generate downloadable 9:16 Instagram Story PNG recaps of your Monthly or Yearly episodes, chapters, top genres, and rank.',
    ],
  },
  {
    id: 'themes-fonts-showcase',
    category: 'system',
    icon: Palette,
    title: '3-Mode Themes, 6 Typography Fonts & 3×3 Showcase',
    location: 'Profile → Account & Themes & Playback',
    lines: [
      'Customize your entire workspace under Profile → Themes & Playback by choosing Default Dark, pure AMOLED Black, or crisp Light/White mode.',
      'Pick from 7 curated anime color presets or dial in your own Custom Hex Background, Accent, and Glow colors with instant live preview.',
      'Select any of 6 typography presets, toggle Data Saver (reduces heavy animations and images), and customize Water-Ripple FX or Preferred Default Audio.',
      'In Profile → Account, upload a compressed custom avatar, set your current mood and favorite character, and curate a 4-tab 3×3 Showcase (Anime, Manga, Cinema, Characters).',
    ],
  },
  {
    id: 'imports-exports-backups',
    category: 'system',
    icon: Upload,
    title: 'Watchlist Importer (AniList/MAL/IMDb) & Vault Backup',
    location: 'Profile → Account (Import) & Updates & Backup',
    lines: [
      'Tap Import Watchlist in Profile → Account to pull in your library from an AniList username, MyAnimeList username, AI text/screenshot scan, or IMDb CSV/public list URL.',
      'Imported entries merge cleanly with existing watch progress so you never overwrite episodes, notes, or custom lists you already tracked in Ryuxy.',
      'Head to Profile → Updates & Backup to export your entire vault as an IMDb-compatible CSV file or download a full JSON Backup snapshot.',
      'Restore any saved JSON backup cleanly if you switch devices, reinstall the app, or want to roll back changes.',
    ],
  },
  {
    id: 'security-widgets-updates-staff',
    category: 'system',
    icon: ShieldCheck,
    title: 'Startup PIN Lock, Android Widgets, Updates & Governance',
    location: 'Profile → Security, Updates & System Console',
    lines: [
      'Protect your library inside Profile → Account → Security by setting a 6-digit Startup App Lock PIN alongside Email or Phone account linking.',
      'All episode and chapter updates save immediately to IndexedDB offline storage and auto-sync to Cloud Firestore as soon as your connection returns.',
      'On Android, pin 3 native home-screen widgets (Continue Watching with +/- stepper, Upcoming Radar, and Astral Rank) and install new GitHub APK releases from Updates & Backup.',
      'Workspaces use 2-tier staff governance (Monarch > Sentinel Admins) inside System Console to broadcast announcements, resolve dead link reports, and moderate profiles.',
    ],
  },
];
