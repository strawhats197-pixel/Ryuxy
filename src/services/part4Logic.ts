import {
  AnimeEpisodeInfo,
  AnimeMedia,
  EpisodeKind,
  FillerRange,
  JikanEpisode,
  StoryArc,
} from '../types/anime';
import {getEpisodeKindLabel, normalizeEpisodeKind} from './fillerList';

function normalizeMediaTitleKey(media: AnimeMedia): string {
  const raw =
    media.title?.english ||
    media.title?.romaji ||
    media.title?.native ||
    '';
  return raw
    .toLowerCase()
    .replace(/['’"`]/g, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, ' ')
    .trim();
}

export function dedupeUpcomingMedia(items: AnimeMedia[]): AnimeMedia[] {
  const seenIds = new Set<number>();
  const seenTitles = new Map<string, number>();
  const result: AnimeMedia[] = [];

  for (const item of items) {
    if (!item || typeof item.id !== 'number') continue;
    if (seenIds.has(item.id)) continue;

    const titleKey = normalizeMediaTitleKey(item);
    if (titleKey && seenTitles.has(titleKey)) {
      const existingIdx = seenTitles.get(titleKey)!;
      const existing = result[existingIdx];
      const existingScore =
        (existing.coverImage?.large || existing.coverImage?.extraLarge ? 2 : 0) +
        (existing.startDate?.year ? 2 : 0) +
        (existing.bannerImage ? 1 : 0);
      const nextScore =
        (item.coverImage?.large || item.coverImage?.extraLarge ? 2 : 0) +
        (item.startDate?.year ? 2 : 0) +
        (item.bannerImage ? 1 : 0);
      if (nextScore > existingScore) {
        result[existingIdx] = item;
        seenIds.add(item.id);
      }
      continue;
    }

    seenIds.add(item.id);
    if (titleKey) seenTitles.set(titleKey, result.length);
    result.push(item);
  }

  return result;
}

export interface HorizontalSwipeCheck {
  dx: number;
  dy: number;
  startedInHorizontalScroller?: boolean;
  startedInInteractiveInput?: boolean;
  modalOpen?: boolean;
}

export function shouldHandleHorizontalSwipe(
  params: HorizontalSwipeCheck
): 'next' | 'prev' | null {
  if (
    params.modalOpen ||
    params.startedInHorizontalScroller ||
    params.startedInInteractiveInput
  ) {
    return null;
  }
  const absX = Math.abs(params.dx);
  const absY = Math.abs(params.dy);
  if (absX <= 65) return null;
  if (absX <= absY * 1.6) return null;
  return params.dx < 0 ? 'next' : 'prev';
}

export function isSwipeTargetBlocked(
  target: EventTarget | null,
  boundaryEl?: HTMLElement | null
): {blockedInput: boolean; blockedScroller: boolean} {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return {blockedInput: false, blockedScroller: false};
  }

  const interactiveInput = target.closest(
    'input, textarea, select, [role="slider"], [contenteditable="true"], [data-no-swipe="true"]'
  );
  if (interactiveInput) {
    return {blockedInput: true, blockedScroller: false};
  }

  let cursor: HTMLElement | null = target;
  while (cursor && cursor !== boundaryEl) {
    if (cursor.scrollWidth > cursor.clientWidth + 6) {
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const overflowX = window.getComputedStyle(cursor).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') {
          return {blockedInput: false, blockedScroller: true};
        }
      } else {
        return {blockedInput: false, blockedScroller: true};
      }
    }
    cursor = cursor.parentElement;
  }

  return {blockedInput: false, blockedScroller: false};
}

function isGenericEpisodeTitle(title: string | null | undefined, epNum: number): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

export interface MergedChecklistEpisode extends JikanEpisode {
  kind: EpisodeKind;
  rawType?: string;
}

export function computeArcRequiredJikanPages(start: number, end: number): number[] {
  const s = Math.max(1, Math.floor(start));
  const e = Math.max(s, Math.floor(end));
  const firstPage = Math.ceil(s / 100);
  const lastPage = Math.ceil(e / 100);
  const pages: number[] = [];
  for (let p = firstPage; p <= lastPage; p += 1) {
    pages.push(p);
  }
  return pages;
}

export function buildArcEpisodeSlice(params: {
  arc: Pick<StoryArc, 'name' | 'start' | 'end' | 'type'>;
  richEpisodes?: AnimeEpisodeInfo[];
  jikanEpisodes?: JikanEpisode[];
  kitsuTitles?: Record<number, string>;
  fillerRanges?: FillerRange[];
  streamingTitleMap?: Map<number, string>;
}): MergedChecklistEpisode[] {
  const start = Math.max(1, Math.floor(params.arc.start));
  const end = Math.max(start, Math.floor(params.arc.end));

  const jikanMap = new Map<number, JikanEpisode>();
  for (const ep of params.jikanEpisodes ?? []) {
    jikanMap.set(ep.mal_id, ep);
  }

  const richMap = new Map<number, AnimeEpisodeInfo>();
  for (const r of params.richEpisodes ?? []) {
    richMap.set(r.number, r);
  }

  const rows: MergedChecklistEpisode[] = [];
  for (let epNum = start; epNum <= end; epNum += 1) {
    const jikanEp = jikanMap.get(epNum);
    const rich = richMap.get(epNum);
    const rangeMatch = (params.fillerRanges ?? []).find(
      (r) => epNum >= r.start && epNum <= r.end
    );

    const jikanFiller = Boolean(jikanEp?.filler);
    const jikanRecap = Boolean(jikanEp?.recap);

    let kind: EpisodeKind;
    if (
      rich?.source === 'animefillerlist' ||
      rich?.source === 'merged' ||
      (rich?.kind && rich.kind !== 'canon')
    ) {
      kind = normalizeEpisodeKind(rich?.rawType || rich?.kind, jikanFiller, jikanRecap);
    } else if (rich?.kind === 'canon' && (jikanFiller || jikanRecap)) {
      kind = jikanFiller ? 'filler' : 'mixed';
    } else if (jikanFiller) {
      kind = 'filler';
    } else if (jikanRecap) {
      kind = 'mixed';
    } else if (rangeMatch?.type) {
      kind = rangeMatch.type;
    } else {
      kind = rich?.kind || params.arc.type || 'canon';
    }

    const isFiller = kind === 'filler';
    const isRecap = !isFiller && (jikanRecap || Boolean(rich?.recap));

    const jikanTitle = (jikanEp?.title || '').trim();
    const romajiTitle = (jikanEp?.title_romanji || '').trim();
    const richTitle = (rich?.title || '').trim();
    const kitsuTitle = (params.kitsuTitles?.[epNum] || '').trim();
    const streamTitle = (params.streamingTitleMap?.get(epNum) || '').trim();

    const resolvedTitle = !isGenericEpisodeTitle(jikanTitle, epNum)
      ? jikanTitle
      : !isGenericEpisodeTitle(richTitle, epNum)
      ? richTitle
      : !isGenericEpisodeTitle(romajiTitle, epNum)
      ? romajiTitle
      : !isGenericEpisodeTitle(kitsuTitle, epNum)
      ? kitsuTitle
      : !isGenericEpisodeTitle(streamTitle, epNum)
      ? streamTitle
      : `Episode ${epNum}`;

    rows.push({
      mal_id: epNum,
      title: resolvedTitle,
      title_romanji: jikanEp?.title_romanji ?? null,
      aired: jikanEp?.aired || rich?.aired || null,
      filler: isFiller,
      recap: isRecap,
      score: jikanEp?.score ?? null,
      kind,
      rawType: rich?.rawType || getEpisodeKindLabel(kind, isRecap),
    });
  }

  return rows;
}

function resolveChatMs(createdAt: unknown): number {
  if (typeof createdAt === 'number' && Number.isFinite(createdAt)) return createdAt;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (createdAt && typeof createdAt === 'object') {
    const obj = createdAt as {toMillis?: () => number; seconds?: number};
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function getLocalDayKey(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export interface GroupedChatRowMeta {
  id: string;
  isGroupedWithPrev: boolean;
  showDateDivider: boolean;
  spacingClass: 'mt-1' | 'mt-3';
}

export function groupConsecutiveChatMessages(
  messages: Array<{id: string; uid: string; createdAt?: unknown}>
): GroupedChatRowMeta[] {
  return messages.map((msg, idx) => {
    const prev = idx > 0 ? messages[idx - 1] : null;
    const msgMs = resolveChatMs(msg.createdAt);
    const prevMs = prev ? resolveChatMs(prev.createdAt) : 0;
    const msgDayKey = getLocalDayKey(msgMs);
    const prevDayKey = prev ? getLocalDayKey(prevMs) : '';
    const showDateDivider = idx === 0 || Boolean(msgDayKey && msgDayKey !== prevDayKey);
    const isGroupedWithPrev = Boolean(
      prev &&
        prev.uid === msg.uid &&
        !showDateDivider &&
        (!msgDayKey || !prevDayKey || msgDayKey === prevDayKey)
    );
    return {
      id: msg.id,
      isGroupedWithPrev,
      showDateDivider,
      spacingClass: isGroupedWithPrev ? 'mt-1' : 'mt-3',
    };
  });
}
