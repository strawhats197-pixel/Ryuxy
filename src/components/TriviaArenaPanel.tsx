import React, {useEffect, useMemo, useState} from 'react';
import {Award, CheckCircle2, Clock, Flame, Play, RotateCcw, ShieldCheck, Sparkles, Swords, Trophy, XCircle} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {resolveSafeMemberAvatar} from '../services/appMeta';
import {WatchlistEntry} from '../types/anime';

type ArenaCategory = 'all' | 'ANIME' | 'CINEMA';

interface TriviaQuestion {
  id: string;
  tier: 'Easy' | 'Medium' | 'Hard' | 'Boss';
  xpReward: number;
  points: number;
  timedSeconds?: number;
  prompt: string;
  subtitle?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const FALLBACK_POOL: {
  title: string;
  mediaType: 'ANIME' | 'CINEMA';
  format: string;
  genres: string[];
  yearTag: string;
  fact: string;
}[] = [
  {
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    format: 'TV Series',
    genres: ['Action', 'Fantasy', 'Adventure'],
    yearTag: 'A-1 Pictures',
    fact: 'Sung Jinwoo rises from E-Rank hunter to Shadow Monarch.',
  },
  {
    title: 'Attack on Titan',
    mediaType: 'ANIME',
    format: 'TV Series',
    genres: ['Action', 'Drama', 'Mystery'],
    yearTag: 'WIT / MAPPA',
    fact: 'Humanity battles Titans behind Wall Maria, Rose, and Sina.',
  },
  {
    title: 'Frieren: Beyond Journey’s End',
    mediaType: 'ANIME',
    format: 'TV Series',
    genres: ['Adventure', 'Drama', 'Fantasy'],
    yearTag: 'Madhouse',
    fact: 'Elven mage Frieren reflects on mortality after defeating the Demon King.',
  },
  {
    title: 'Spirited Away',
    mediaType: 'ANIME',
    format: 'Movie',
    genres: ['Adventure', 'Fantasy', 'Supernatural'],
    yearTag: 'Studio Ghibli',
    fact: 'Chihiro works at Yubaba’s bathhouse to rescue her parents.',
  },
  {
    title: 'Death Note',
    mediaType: 'ANIME',
    format: 'TV Series',
    genres: ['Mystery', 'Psychological', 'Thriller'],
    yearTag: 'Madhouse',
    fact: 'Light Yagami and L wage a battle of wits over a shinigami notebook.',
  },
  {
    title: 'Inception',
    mediaType: 'CINEMA',
    format: 'Movie',
    genres: ['Sci-Fi', 'Thriller', 'Action'],
    yearTag: 'Christopher Nolan',
    fact: 'Dom Cobb leads a team entering layered shared dreams.',
  },
  {
    title: 'Interstellar',
    mediaType: 'CINEMA',
    format: 'Movie',
    genres: ['Sci-Fi', 'Drama', 'Adventure'],
    yearTag: '2014 Sci-Fi',
    fact: 'Cooper pilots Endurance through a wormhole near Saturn.',
  },
  {
    title: 'Squid Game',
    mediaType: 'CINEMA',
    format: 'K-Drama Series',
    genres: ['Thriller', 'Drama', 'Mystery'],
    yearTag: 'South Korea',
    fact: '456 debt-ridden players compete in deadly childhood games.',
  },
  {
    title: 'Breaking Bad',
    mediaType: 'CINEMA',
    format: 'TV Series',
    genres: ['Crime', 'Drama', 'Thriller'],
    yearTag: 'Vince Gilligan',
    fact: 'Chemistry teacher Walter White turns to manufacturing crystal meth.',
  },
  {
    title: 'Parasite',
    mediaType: 'CINEMA',
    format: 'Movie',
    genres: ['Thriller', 'Drama', 'Comedy'],
    yearTag: 'Bong Joon-ho',
    fact: 'The Kim family infiltrates the wealthy Park household.',
  },
];

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDailyQuestions(
  category: ArenaCategory,
  dateKey: string,
  myWatchlist: WatchlistEntry[]
): {questions: TriviaQuestion[]; spoilerSafeTitleCount: number} {
  const baseSeed = hashSeed(`${dateKey}:${category}`);

  // Spoiler-safe filter: strictly Completed titles OR titles with >= 50 episodes/chapters watched
  const eligibleRaw = myWatchlist
    .filter((w) => w.status === 'completed' || (w.episodesWatched ?? 0) >= 50)
    .map((w) => ({
      title: w.title,
      mediaType: (w.mediaType || 'ANIME') as 'ANIME' | 'MANGA' | 'CINEMA',
      format:
        w.format === 'MOVIE'
          ? 'Movie'
          : w.countryOfOrigin === 'KR'
          ? 'K-Drama / Manhwa'
          : 'Series',
      genres: w.genres ?? [],
      rating: w.rating ?? null,
      episodes: w.episodesWatched ?? 0,
      completed: w.status === 'completed',
    }));

  const filteredEligible = eligibleRaw.filter((item) => {
    if (category === 'ANIME') return item.mediaType === 'ANIME' || item.mediaType === 'MANGA';
    if (category === 'CINEMA') return item.mediaType === 'CINEMA';
    return true;
  });

  // Deduplicate by title and always prioritize user's own spoiler-safe titles
  const uniqueMap = new Map<string, (typeof filteredEligible)[number]>();
  for (const item of filteredEligible) {
    if (!uniqueMap.has(item.title)) {
      uniqueMap.set(item.title, item);
    }
  }
  const uniqueSafePool = seededShuffle(Array.from(uniqueMap.values()), baseSeed);

  const fallbackFiltered = seededShuffle(
    FALLBACK_POOL.filter((f) => (category === 'all' ? true : f.mediaType === category)),
    baseSeed + 17
  );

  const allGenres = Array.from(
    new Set([
      ...uniqueSafePool.flatMap((u) => u.genres),
      ...fallbackFiltered.flatMap((f) => f.genres),
      'Action',
      'Drama',
      'Fantasy',
      'Mystery',
      'Sci-Fi',
      'Thriller',
      'Comedy',
      'Romance',
    ])
  );

  const pickWithGenres =
    uniqueSafePool.find((u) => u.genres.length > 0) ?? fallbackFiltered[0];
  const primaryGenre = pickWithGenres.genres[0] || 'Action';
  const wrongGenres = seededShuffle(
    allGenres.filter((g) => !pickWithGenres.genres.includes(g)),
    baseSeed + 31
  ).slice(0, 3);
  const q1Opts = seededShuffle([primaryGenre, ...wrongGenres], baseSeed + 41);

  // Q2: Format / Category match
  const pick2 =
    uniqueSafePool[1] ??
    (uniqueSafePool[0] && uniqueSafePool[0].title !== pickWithGenres.title
      ? uniqueSafePool[0]
      : fallbackFiltered[1] ?? fallbackFiltered[0]);
  const formatCandidates = ['Movie', 'TV Series', 'K-Drama Series', 'Manga / Webtoon'];
  const trueFormat = pick2.format.includes('Movie')
    ? 'Movie'
    : pick2.format.includes('K-Drama')
    ? 'K-Drama Series'
    : pick2.mediaType === 'MANGA'
    ? 'Manga / Webtoon'
    : 'TV Series';
  const q2Opts = seededShuffle(
    [trueFormat, ...formatCandidates.filter((c) => c !== trueFormat).slice(0, 3)],
    baseSeed + 53
  );

  // Q3: Spoiler-safe Progress Milestone (strictly capped at or below episodesWatched)
  const q3Target =
    uniqueSafePool.find((u) => !u.completed && u.episodes >= 5) ??
    uniqueSafePool.find((u) => u.episodes >= 5);
  let q3: TriviaQuestion;
  if (q3Target && q3Target.episodes >= 5) {
    const unit = q3Target.mediaType === 'MANGA' ? 'Ch' : 'Ep';
    const safeCap = q3Target.episodes;
    const distractors = seededShuffle(
      [safeCap + 12, safeCap + 25, safeCap + 48].map((n) => `${unit} ${n}`),
      baseSeed + 67
    );
    const ansLabel = `Up to ${unit} ${safeCap}`;
    const opts = seededShuffle([ansLabel, ...distractors.slice(0, 3)], baseSeed + 71);
    q3 = {
      id: 'q3',
      tier: 'Medium',
      xpReward: 10,
      points: 200,
      prompt: `For "${q3Target.title}", which milestone is safely within your recorded progress?`,
      subtitle: 'Spoiler-Safe Progress Check',
      options: opts,
      correctIndex: opts.indexOf(ansLabel),
      explanation: `Questions stay strictly capped at or below your recorded progress (${unit} ${safeCap}).`,
    };
  } else {
    const f = fallbackFiltered[2] ?? fallbackFiltered[0];
    const wrongTitles = seededShuffle(
      FALLBACK_POOL.filter((x) => x.title !== f.title).map((x) => x.title),
      baseSeed + 73
    ).slice(0, 3);
    const opts = seededShuffle([f.title, ...wrongTitles], baseSeed + 79);
    q3 = {
      id: 'q3',
      tier: 'Medium',
      xpReward: 10,
      points: 200,
      prompt: `Which title matches this non-spoiler premise: "${f.fact}"`,
      subtitle: 'Medium Challenge · +10 XP',
      options: opts,
      correctIndex: opts.indexOf(f.title),
      explanation: `${f.title}: ${f.fact}`,
    };
  }

  // Q4: Hard — Progress / Genre Intersection
  const pick4 =
    uniqueSafePool.find((u) => u.title !== pickWithGenres.title && u.genres.length > 0) ??
    uniqueSafePool[2] ??
    fallbackFiltered[3] ??
    fallbackFiltered[0];
  const secondaryGenre = pick4.genres[1] || pick4.genres[0] || 'Drama';
  const wrongTitles4 = seededShuffle(
    [
      ...uniqueSafePool.filter((u) => u.title !== pick4.title && !u.genres.includes(secondaryGenre)).map((u) => u.title),
      ...FALLBACK_POOL.filter((f) => f.title !== pick4.title && !f.genres.includes(secondaryGenre)).map((f) => f.title),
    ],
    baseSeed + 89
  ).slice(0, 3);
  const q4Opts = seededShuffle([pick4.title, ...wrongTitles4], baseSeed + 97);

  // Q5: Timed Boss Question (15s countdown)
  const bossPool = fallbackFiltered[fallbackFiltered.length - 1] ?? fallbackFiltered[0];
  const bossDistractors = seededShuffle(
    FALLBACK_POOL.filter((f) => f.yearTag !== bossPool.yearTag).map((f) => f.yearTag),
    baseSeed + 109
  ).slice(0, 3);
  const q5Opts = seededShuffle([bossPool.yearTag, ...bossDistractors], baseSeed + 113);

  const questions: TriviaQuestion[] = [
    {
      id: 'q1',
      tier: 'Easy',
      xpReward: 5,
      points: 100,
      prompt: `Which genre best matches "${pickWithGenres.title}"?`,
      subtitle: 'Warmup Round · +5 XP',
      options: q1Opts,
      correctIndex: q1Opts.indexOf(primaryGenre),
      explanation: `${pickWithGenres.title} is tagged under ${pickWithGenres.genres.slice(0, 3).join(', ') || primaryGenre}.`,
    },
    {
      id: 'q2',
      tier: 'Easy',
      xpReward: 5,
      points: 100,
      prompt: `What format is "${pick2.title}" listed as?`,
      subtitle: 'Format Check · +5 XP',
      options: q2Opts,
      correctIndex: q2Opts.indexOf(trueFormat),
      explanation: `${pick2.title} is tracked as ${trueFormat}.`,
    },
    q3,
    {
      id: 'q4',
      tier: 'Hard',
      xpReward: 15,
      points: 300,
      prompt: `Which of these belongs to the "${secondaryGenre}" genre?`,
      subtitle: 'Hard Round · +15 XP',
      options: q4Opts,
      correctIndex: q4Opts.indexOf(pick4.title),
      explanation: `${pick4.title} features ${secondaryGenre}.`,
    },
    {
      id: 'q5',
      tier: 'Boss',
      xpReward: 15,
      points: 500,
      timedSeconds: 15,
      prompt: `BOSS ROUND: Who produced or defines "${bossPool.title}"?`,
      subtitle: '15s Timed Boss Question · +15 XP',
      options: q5Opts,
      correctIndex: q5Opts.indexOf(bossPool.yearTag),
      explanation: `${bossPool.title} — ${bossPool.yearTag}.`,
    },
  ];
  return {questions, spoilerSafeTitleCount: uniqueMap.size};
}

export const TriviaArenaPanel: React.FC = () => {
  const {
    user,
    currentUserProfile,
    watchlistArray,
    arenaScores,
    submitArenaScore,
    triviaDaily,
    openPublicProfile,
    deletedUids,
    staffSettings,
    activeAvatarUrl,
  } = useVault();
  const [category, setCategory] = useState<ArenaCategory>('all');
  const [phase, setPhase] = useState<'lobby' | 'playing' | 'summary'>('lobby');
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [xpEarned, setXpEarned] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [roundStreak, setRoundStreak] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const todayKey = useMemo(() => getTodayKey(), []);
  const {questions, spoilerSafeTitleCount} = useMemo(
    () => buildDailyQuestions(category, todayKey, watchlistArray),
    [category, todayKey, watchlistArray]
  );

  const alreadyPlayedToday = triviaDaily.dateKey === todayKey && triviaDaily.completedRuns >= 1;
  const xpToday = triviaDaily.dateKey === todayKey ? triviaDaily.xpEarnedToday : 0;

  const currentQ = questions[qIdx];

  // Countdown for Timed Boss Question
  useEffect(() => {
    if (phase !== 'playing' || !currentQ?.timedSeconds || selectedOpt !== null || timedOut) {
      return;
    }
    if (timeLeft === null) {
      setTimeLeft(currentQ.timedSeconds);
      return;
    }
    if (timeLeft <= 0) {
      setTimedOut(true);
      setRoundStreak(0);
      return;
    }
    const t = setTimeout(() => {
      setTimeLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : 0));
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, currentQ, selectedOpt, timedOut, timeLeft]);

  const startRound = () => {
    if (alreadyPlayedToday) return;
    setPhase('playing');
    setQIdx(0);
    setSelectedOpt(null);
    setTimedOut(false);
    setTimeLeft(questions[0]?.timedSeconds ?? null);
    setScore(0);
    setXpEarned(0);
    setCorrectCount(0);
    setRoundStreak(0);
  };

  const handleChooseOption = (optIdx: number) => {
    if (selectedOpt !== null || timedOut || !currentQ) return;
    setSelectedOpt(optIdx);
    const isCorrect = optIdx === currentQ.correctIndex;
    if (isCorrect) {
      const bonusSpeed = currentQ.timedSeconds && timeLeft ? timeLeft * 10 : 0;
      setScore((s) => s + currentQ.points + bonusSpeed);
      setXpEarned((x) => x + currentQ.xpReward);
      setCorrectCount((c) => c + 1);
      setRoundStreak((st) => st + 1);
    } else {
      setRoundStreak(0);
    }
  };

  const handleNext = async () => {
    if (qIdx + 1 < questions.length) {
      const nextIdx = qIdx + 1;
      setQIdx(nextIdx);
      setSelectedOpt(null);
      setTimedOut(false);
      setTimeLeft(questions[nextIdx]?.timedSeconds ?? null);
    } else {
      setPhase('summary');
      setSubmitting(true);
      try {
        await submitArenaScore({
          category,
          score,
          xpEarned,
          correctCount,
          totalQuestions: questions.length,
        });
      } finally {
        setSubmitting(false);
      }
    }
  };

  const todaysScores = useMemo(() => {
    const excluded = new Set([...(deletedUids ?? []), ...(staffSettings.bannedUids ?? [])]);
    return [...arenaScores]
      .filter((s) => s.dateKey === todayKey && !excluded.has(s.uid))
      .map((s) => ({
        ...s,
        displayName:
          (user && s.uid === user.uid ? currentUserProfile.displayName : undefined) ||
          s.displayName,
        photoURL:
          resolveSafeMemberAvatar(s.uid, s.photoURL, user?.uid, activeAvatarUrl) || undefined,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);
  }, [
    arenaScores,
    todayKey,
    deletedUids,
    staffSettings.bannedUids,
    user?.uid,
    currentUserProfile.displayName,
    activeAvatarUrl,
  ]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Arena Game Card */}
      <div className="lg:col-span-7 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                Daily Trivia Arena
              </h2>
              <p className="text-xs text-[var(--rx-text-muted)] flex flex-wrap items-center gap-1.5">
                <span>Tailored strictly to your Completed &amp; 50+ Ep/Ch progress</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Spoiler-Safe ({spoilerSafeTitleCount > 0 ? `${spoilerSafeTitleCount} eligible` : 'Starter Pool'})
                </span>
                <span>·</span>
                <span className="font-mono">{xpToday} / 50 XP today (1 run/day)</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)]">
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'ANIME', label: 'Anime'},
                {id: 'CINEMA', label: 'Cinema'},
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={phase === 'playing'}
                onClick={() => setCategory(c.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                  category === c.id
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {phase === 'lobby' && (
          <div className="rounded-2xl bg-[var(--rx-bg)]/70 border border-[var(--rx-border)] p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-2.5">
                <div className="text-[10px] text-[var(--rx-text-muted)]">Q1–Q2 Easy</div>
                <div className="font-mono text-xs font-bold text-emerald-400 mt-0.5">+5 XP ea</div>
              </div>
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-2.5">
                <div className="text-[10px] text-[var(--rx-text-muted)]">Q3 Medium</div>
                <div className="font-mono text-xs font-bold text-sky-400 mt-0.5">+10 XP</div>
              </div>
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-2.5">
                <div className="text-[10px] text-[var(--rx-text-muted)]">Q4 Hard</div>
                <div className="font-mono text-xs font-bold text-amber-400 mt-0.5">+15 XP</div>
              </div>
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-2.5">
                <div className="text-[10px] text-[var(--rx-text-muted)]">Q5 Boss (15s)</div>
                <div className="font-mono text-xs font-bold text-[var(--rx-accent-bright)] mt-0.5">
                  +15 XP
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={alreadyPlayedToday}
              onClick={startRound}
              className="rx-pill-cta w-full min-h-[46px] rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-55"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {alreadyPlayedToday
                  ? `Daily Run Completed (${xpToday}/50 XP)`
                  : `Start Today's Challenge (${todayKey})`}
              </span>
            </button>
          </div>
        )}

        {phase === 'playing' && currentQ && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-bold">
                  Q{qIdx + 1} / {questions.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--rx-surface)] border border-[var(--rx-border)] font-semibold text-[var(--rx-text)]">
                  {currentQ.tier} · +{currentQ.xpReward} XP
                </span>
                {roundStreak >= 2 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/20 text-orange-300 font-bold">
                    <Flame className="w-3 h-3" />
                    {roundStreak}x
                  </span>
                )}
              </div>
              <span className="font-mono font-bold text-[var(--rx-text)] tabular-nums">
                Score: {score}
              </span>
            </div>

            {currentQ.timedSeconds && timeLeft !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Boss Countdown
                  </span>
                  <span>{timeLeft}s</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--rx-border)] overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-1000"
                    style={{
                      width: `${Math.round((timeLeft / currentQ.timedSeconds) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[var(--rx-bg)]/80 border border-[var(--rx-border)] p-4 space-y-1">
              {currentQ.subtitle && (
                <div className="text-[11px] font-medium text-[var(--rx-text-muted)]">
                  {currentQ.subtitle}
                </div>
              )}
              <h3 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] leading-snug">
                {currentQ.prompt}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQ.options.map((opt, i) => {
                const answered = selectedOpt !== null || timedOut;
                const isCorrect = i === currentQ.correctIndex;
                const isChosen = selectedOpt === i;
                let styleClass =
                  'bg-[var(--rx-bg)]/70 border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]';
                if (answered) {
                  if (isCorrect) {
                    styleClass =
                      'bg-emerald-500/20 border-emerald-400 text-emerald-200';
                  } else if (isChosen) {
                    styleClass = 'bg-rose-500/20 border-rose-400 text-rose-200';
                  } else {
                    styleClass = 'bg-[var(--rx-bg)]/40 border-[var(--rx-border)] text-[var(--rx-text-muted)] opacity-60';
                  }
                }
                return (
                  <button
                    key={`${currentQ.id}-${i}`}
                    type="button"
                    disabled={answered}
                    onClick={() => handleChooseOption(i)}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${styleClass}`}
                  >
                    <span className="line-clamp-2">
                      <span className="font-mono opacity-70 mr-1.5">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      {opt}
                    </span>
                    {answered && isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    {answered && isChosen && !isCorrect && (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {(selectedOpt !== null || timedOut) && (
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--rx-text-muted)]">
                  {timedOut ? 'Time ran out! ' : ''}
                  {currentQ.explanation}
                </p>
                <button
                  type="button"
                  onClick={() => void handleNext()}
                  className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white shrink-0"
                >
                  {qIdx + 1 < questions.length ? 'Next Question' : 'Finish & Claim XP'}
                </button>
              </div>
            )}
          </div>
        )}

        {phase === 'summary' && (
          <div className="rounded-2xl bg-[var(--rx-bg)]/80 border border-[var(--rx-accent)]/40 p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[var(--rx-text)]">
                Arena Complete!
              </h3>
              <p className="text-xs text-[var(--rx-text-muted)] mt-1">
                You answered {correctCount} of {questions.length} correctly
                {submitting ? ' · Saving squad high score...' : ' · Saved to Squad High Scores'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto">
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-3">
                <div className="text-[11px] text-[var(--rx-text-muted)]">Arena Score</div>
                <div className="font-mono text-lg font-bold text-[var(--rx-text)]">{score}</div>
              </div>
              <div className="rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-3">
                <div className="text-[11px] text-[var(--rx-text-muted)]">XP Earned</div>
                <div className="font-mono text-lg font-bold text-emerald-400">+{xpEarned}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPhase('lobby')}
              className="min-h-[42px] px-5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Back to Lobby</span>
            </button>
          </div>
        )}
      </div>

      {/* Today's Squad High Scores Leaderboard */}
      <div className="lg:col-span-5 rx-glass-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[var(--rx-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)]">
              Today&apos;s Squad High Scores
            </h3>
            <p className="text-[11px] text-[var(--rx-text-muted)]">{todayKey}</p>
          </div>
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
        </div>

        {todaysScores.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--rx-text-muted)] space-y-1.5">
            <Award className="w-6 h-6 text-[var(--rx-accent-bright)] mx-auto" />
            <p>No squad runs recorded today yet. Be the first on the board!</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--rx-border)]">
            {todaysScores.map((entry, idx) => (
              <div
                key={entry.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-xs font-bold w-5 text-center shrink-0 ${
                      idx === 0
                        ? 'text-amber-400'
                        : idx === 1
                        ? 'text-slate-300'
                        : idx === 2
                        ? 'text-amber-600'
                        : 'text-[var(--rx-text-muted)]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  {entry.photoURL ? (
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="shrink-0"
                    >
                      <img
                        src={entry.photoURL}
                        alt={entry.displayName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-[var(--rx-border)]"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="w-8 h-8 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0"
                    >
                      {entry.displayName.charAt(0).toUpperCase()}
                    </button>
                  )}
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="text-xs font-semibold text-[var(--rx-text)] hover:text-[var(--rx-accent-text)] truncate block text-left"
                    >
                      {entry.displayName}
                    </button>
                    <div className="text-[10px] text-[var(--rx-text-muted)]">
                      {entry.correctCount}/{entry.totalQuestions} · {entry.category} · +{entry.xpEarned} XP
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[var(--rx-accent-text)] tabular-nums shrink-0">
                  {entry.score}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
