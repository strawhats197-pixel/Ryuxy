import {Capacitor} from '@capacitor/core';
import {LocalNotifications} from '@capacitor/local-notifications';
import {fetchWeeklyAiringForIds} from './anilist';
import {isBookMedia} from './mediaUtils';
import {WatchlistEntry} from '../types/anime';

const PER_TITLE_ALERTS_KEY = 'ryuxy_airing_alert_ids_v1';

export function getSubscribedAiringIds(): number[] {
  try {
    const raw = localStorage.getItem(PER_TITLE_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : [];
  } catch {
    return [];
  }
}

export function isTitleAiringAlertSubscribed(anilistId: number): boolean {
  return getSubscribedAiringIds().includes(anilistId);
}

export function setTitleAiringAlertSubscribed(anilistId: number, subscribed: boolean): number[] {
  const current = new Set(getSubscribedAiringIds());
  if (subscribed) current.add(anilistId);
  else current.delete(anilistId);
  const next = Array.from(current).slice(0, 120);
  try {
    localStorage.setItem(PER_TITLE_ALERTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

const AIRING_NOTIFICATION_SOURCE = 'ryuxy_airing';
export const AIRING_CHANNEL_ID = 'ryuxy_airing_alerts';
const AIRING_CHANNEL_NAME = 'Airing & Episode Alerts';

let channelReady = false;

export async function ensureAiringNotificationChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || channelReady) return;
  if (Capacitor.getPlatform() !== 'android') {
    channelReady = true;
    return;
  }
  try {
    await LocalNotifications.createChannel({
      id: AIRING_CHANNEL_ID,
      name: AIRING_CHANNEL_NAME,
      description: 'Local alerts when a new episode drops for shows you track.',
      importance: 4,
      vibration: true,
      visibility: 1,
      lights: true,
    });
    channelReady = true;
  } catch {
    // Allow subsequent attempts to retry channel creation
  }
}

export function makeNotificationId(anilistId: number, episode = 0): number {
  const cleanId = Number.isFinite(anilistId) ? Math.abs(Math.round(anilistId)) : 0;
  const cleanEp = Number.isFinite(episode) ? Math.abs(Math.round(episode)) : 0;
  const key = `${cleanId}:${cleanEp}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const int31 = (hash >>> 0) & 0x7fffffff;
  return int31 > 0 ? int31 : 1001;
}

export async function requestAiringNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAiringNotificationChannel();
      const check = await LocalNotifications.checkPermissions();
      if (check.display === 'granted') return true;
      if (check.display === 'denied') return false;
      const req = await LocalNotifications.requestPermissions();
      return req.display === 'granted';
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

async function scheduleNotificationsWithFallback(
  notifications: Parameters<typeof LocalNotifications.schedule>[0]['notifications']
): Promise<void> {
  await ensureAiringNotificationChannel();
  const withChannel = notifications.map((n) => ({
    ...n,
    channelId: AIRING_CHANNEL_ID,
  }));
  try {
    await LocalNotifications.schedule({notifications: withChannel});
  } catch {
    // Android 12+ may restrict exact alarms (allowWhileIdle); retry inexact so alert still fires
    const relaxed = withChannel.map((n) => ({
      ...n,
      schedule:
        n.schedule && 'at' in n.schedule
          ? {at: n.schedule.at, allowWhileIdle: false}
          : n.schedule,
    }));
    await LocalNotifications.schedule({notifications: relaxed});
  }
}

export async function sendTestAiringNotification(): Promise<{
  ok: boolean;
  reason?: 'denied' | 'unsupported' | 'error';
}> {
  if (Capacitor.isNativePlatform()) {
    const granted = await requestAiringNotificationPermission();
    if (!granted) return {ok: false, reason: 'denied'};
    try {
      const testId = makeNotificationId(999999, 1);
      await LocalNotifications.cancel({notifications: [{id: testId}]}).catch(() => {});
      await scheduleNotificationsWithFallback([
        {
          id: testId,
          title: 'Ryuxy Airing Alert Test',
          body: 'Notifications are working! New episode alerts will arrive right here.',
          schedule: {at: new Date(Date.now() + 3000), allowWhileIdle: true},
          extra: {
            source: 'ryuxy_test',
          },
        },
      ]);
      return {ok: true};
    } catch {
      return {ok: false, reason: 'error'};
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    const granted = await requestAiringNotificationPermission();
    if (!granted) return {ok: false, reason: 'denied'};
    try {
      window.setTimeout(() => {
        try {
          new Notification('Ryuxy Airing Alert Test', {
            body: 'Notifications are working! New episode alerts will arrive right here.',
          });
        } catch {
          // ignore browser notification dispatch error
        }
      }, 3000);
      return {ok: true};
    } catch {
      return {ok: false, reason: 'error'};
    }
  }

  return {ok: false, reason: 'unsupported'};
}

export async function scheduleSingleAiringNotification(params: {
  anilistId: number;
  title: string;
  episode: number;
  airingAtSeconds: number;
}): Promise<boolean> {
  const fireMs = params.airingAtSeconds * 1000;
  if (!Number.isFinite(fireMs) || fireMs <= Date.now() + 15_000) {
    return false;
  }

  if (Capacitor.isNativePlatform()) {
    const granted = await requestAiringNotificationPermission();
    if (!granted) return false;
    try {
      const notifId = makeNotificationId(params.anilistId, params.episode);
      await LocalNotifications.cancel({notifications: [{id: notifId}]}).catch(() => {});
      await scheduleNotificationsWithFallback([
        {
          id: notifId,
          title: `Episode ${params.episode} Airing Now`,
          body: `${params.title} just dropped a new episode. Open Ryuxy to track it!`,
          schedule: {at: new Date(fireMs), allowWhileIdle: true},
          extra: {
            anilistId: params.anilistId,
            episode: params.episode,
            source: AIRING_NOTIFICATION_SOURCE,
          },
        },
      ]);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function cancelTitleAiringNotification(anilistId: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending().catch(() => ({notifications: []}));
    const matching = pending.notifications
      .filter((n) => {
        const extra = n.extra as {source?: string; anilistId?: number} | undefined;
        return extra?.source === AIRING_NOTIFICATION_SOURCE && Number(extra?.anilistId) === anilistId;
      })
      .map((n) => ({id: n.id}));
    const legacyId = makeNotificationId(anilistId, 0);
    if (!matching.some((m) => m.id === legacyId)) {
      matching.push({id: legacyId});
    }
    if (matching.length > 0) {
      await LocalNotifications.cancel({notifications: matching});
    }
  } catch {
    // ignore
  }
}

export async function syncAiringNotifications(params: {
  watchlist: WatchlistEntry[];
  enabled: boolean;
}): Promise<number> {
  const subscribedIds = new Set(getSubscribedAiringIds());
  if (!params.enabled && subscribedIds.size === 0) {
    if (Capacitor.isNativePlatform()) {
      try {
        const pending = await LocalNotifications.getPending();
        const airingPending = pending.notifications.filter(
          (n) => (n.extra as {source?: string} | undefined)?.source === AIRING_NOTIFICATION_SOURCE
        );
        if (airingPending.length > 0) {
          await LocalNotifications.cancel({
            notifications: airingPending.map((n) => ({id: n.id})),
          });
        }
      } catch {
        // ignore
      }
    }
    return 0;
  }

  if (!Capacitor.isNativePlatform()) return 0;
  const granted = await requestAiringNotificationPermission();
  if (!granted) return 0;

  try {
    const watchingAnimeIds = new Set(
      params.watchlist
        .filter(
          (w) =>
            w.anilistId > 0 &&
            w.anilistId < 40_000_000 &&
            w.mediaType !== 'MANGA' &&
            w.mediaType !== 'CINEMA' &&
            !isBookMedia({id: w.anilistId, type: w.mediaType, format: w.format}) &&
            (params.enabled ? w.status === 'watching' : false)
        )
        .map((w) => w.anilistId)
    );
    const targetIds = new Set<number>([...watchingAnimeIds, ...subscribedIds]);
    if (targetIds.size === 0) {
      const pending = await LocalNotifications.getPending().catch(() => ({notifications: []}));
      const airingPending = pending.notifications.filter(
        (n) => (n.extra as {source?: string} | undefined)?.source === AIRING_NOTIFICATION_SOURCE
      );
      if (airingPending.length > 0) {
        await LocalNotifications.cancel({
          notifications: airingPending.map((n) => ({id: n.id})),
        }).catch(() => {});
      }
      return 0;
    }

    const schedule = await fetchWeeklyAiringForIds(Array.from(targetIds));
    const toSchedule = schedule.filter(
      (item) =>
        targetIds.has(item.media.id) &&
        item.airingAt * 1000 > Date.now() + 20_000
    );

    const pending = await LocalNotifications.getPending().catch(() => ({notifications: []}));
    const airingPending = pending.notifications.filter(
      (n) => (n.extra as {source?: string} | undefined)?.source === AIRING_NOTIFICATION_SOURCE
    );
    if (airingPending.length > 0) {
      await LocalNotifications.cancel({
        notifications: airingPending.map((n) => ({id: n.id})),
      }).catch(() => {});
    }

    if (toSchedule.length === 0) return 0;

    const batch = toSchedule.slice(0, 25);
    await scheduleNotificationsWithFallback(
      batch.map((item) => ({
        id: makeNotificationId(item.media.id, item.episode),
        title: `Episode ${item.episode} Airing Now`,
        body: `${
          item.media.title.english || item.media.title.romaji || 'Anime'
        } Ep ${item.episode} is out now!`,
        schedule: {at: new Date(item.airingAt * 1000), allowWhileIdle: true},
        extra: {
          anilistId: item.media.id,
          episode: item.episode,
          source: AIRING_NOTIFICATION_SOURCE,
        },
      }))
    );

    return batch.length;
  } catch {
    return 0;
  }
}
