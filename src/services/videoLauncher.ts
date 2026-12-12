import {Capacitor} from '@capacitor/core';
import {RyuxyUpdater} from './appMeta';
import {openExternalReaderUrl} from './mangaReader';
import {
  buildSearchUrl,
  deriveTemplateAudioTracks,
  isDeadOrStaleStreamSite,
  sanitizeAudioTracks,
} from './sheets';
import {
  AudioTrackOption,
  DirectLink,
  MediaType,
  PreferredVideoPlayer,
  SearchSiteTemplate,
} from '../types/anime';
import {isSafeExternalUrl} from './urlSafety';

export const PREFERRED_VIDEO_PLAYER_STORAGE_KEY = 'ryuxy_preferred_video_player_v1';

export const VIDEO_PLAYER_OPTIONS: {
  id: PreferredVideoPlayer;
  label: string;
  shortLabel: string;
  packageName?: string;
  subtitle: string;
}[] = [
  {
    id: 'mx_player',
    label: 'MX Player',
    shortLabel: 'MX Player',
    packageName: 'com.mxtech.videoplayer.ad',
    subtitle: 'Launch direct stream in MX Player with HTTP headers',
  },
  {
    id: 'vlc',
    label: 'VLC Media Player',
    shortLabel: 'VLC',
    packageName: 'org.videolan.vlc',
    subtitle: 'Open direct video stream in VLC for Android',
  },
  {
    id: 'system',
    label: 'System Default',
    shortLabel: 'System',
    subtitle: 'Let Android choose your default external video player',
  },
  {
    id: 'browser',
    label: 'In-App / Browser',
    shortLabel: 'Browser',
    subtitle: 'Open episode web mirror inside Ryuxy Browser / Custom Tabs',
  },
];

export function normalizePreferredVideoPlayer(raw: unknown): PreferredVideoPlayer {
  if (raw === 'vlc' || raw === 'system' || raw === 'browser' || raw === 'mx_player') {
    return raw;
  }
  return 'mx_player';
}

export function getStoredPreferredVideoPlayer(): PreferredVideoPlayer {
  try {
    return normalizePreferredVideoPlayer(localStorage.getItem(PREFERRED_VIDEO_PLAYER_STORAGE_KEY));
  } catch {
    return 'mx_player';
  }
}

export function saveStoredPreferredVideoPlayer(player: PreferredVideoPlayer): void {
  try {
    localStorage.setItem(
      PREFERRED_VIDEO_PLAYER_STORAGE_KEY,
      normalizePreferredVideoPlayer(player)
    );
  } catch {
    // ignore storage errors
  }
}

export function getVideoPlayerLabel(player?: PreferredVideoPlayer | null): string {
  const norm = normalizePreferredVideoPlayer(player);
  const found = VIDEO_PLAYER_OPTIONS.find((o) => o.id === norm);
  return found?.shortLabel || 'MX Player';
}

export function isDirectMediaStreamUrl(url: string): boolean {
  return (
    /\.(mp4|m3u8|mkv|webm|mov|avi|ts)(\?.*)?$/i.test(url.trim()) ||
    /\/videoplayback|mime=video/i.test(url)
  );
}

export function isTelegramUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^tg:\/\//i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 't.me' || host.endsWith('.t.me') || host === 'telegram.me';
  } catch {
    return false;
  }
}

export interface ResolvedEpisodeLaunchSource {
  url: string;
  sourceName: string;
  isTelegram: boolean;
  isDirectStream: boolean;
}

export function resolveBestEpisodeLaunchUrl(params: {
  title: string;
  mediaType?: MediaType;
  episodeNumber: number;
  audioTrack: AudioTrackOption;
  directLinks: DirectLink[];
  siteTemplates: SearchSiteTemplate[];
  hiddenStreamSites?: string[];
  lastUsedSiteUrl?: string | null;
  lastUsedSiteName?: string | null;
}): ResolvedEpisodeLaunchSource {
  const {
    title,
    episodeNumber,
    audioTrack,
    directLinks,
    siteTemplates,
    hiddenStreamSites = [],
    lastUsedSiteUrl,
    lastUsedSiteName,
  } = params;

  const hiddenSet = new Set(hiddenStreamSites.map((s) => s.toLowerCase()));
  const webMirrors = directLinks.filter((l) => l.platformType !== 'telegram' && Boolean(l.url));
  const telegramDrops = directLinks.filter((l) => l.platformType === 'telegram' && Boolean(l.url));

  const exactWebMirror = webMirrors.find((l) => {
    const tracks = sanitizeAudioTracks(l.audioTracks, ['sub']);
    return tracks.includes(audioTrack);
  });
  if (exactWebMirror) {
    return {
      url: exactWebMirror.url,
      sourceName: exactWebMirror.buttonLabel || 'Web Mirror',
      isTelegram: false,
      isDirectStream: isDirectMediaStreamUrl(exactWebMirror.url),
    };
  }

  if (webMirrors[0]) {
    return {
      url: webMirrors[0].url,
      sourceName: webMirrors[0].buttonLabel || 'Web Mirror',
      isTelegram: false,
      isDirectStream: isDirectMediaStreamUrl(webMirrors[0].url),
    };
  }

  if (
    lastUsedSiteUrl &&
    /^https?:\/\//i.test(lastUsedSiteUrl) &&
    !isTelegramUrl(lastUsedSiteUrl) &&
    !isDeadOrStaleStreamSite(lastUsedSiteName, lastUsedSiteUrl)
  ) {
    return {
      url: lastUsedSiteUrl,
      sourceName: lastUsedSiteName || 'Last Used Mirror',
      isTelegram: false,
      isDirectStream: isDirectMediaStreamUrl(lastUsedSiteUrl),
    };
  }

  const visibleTemplates = siteTemplates.filter(
    (t) => !hiddenSet.has(t.id.toLowerCase()) && !hiddenSet.has(t.name.toLowerCase())
  );
  const trackTemplate =
    visibleTemplates.find((t) => deriveTemplateAudioTracks(t).includes(audioTrack)) ||
    visibleTemplates[0];
  if (trackTemplate) {
    const searchQuery = episodeNumber > 1 ? `${title} Episode ${episodeNumber}` : title;
    const formatted = buildSearchUrl(trackTemplate.urlTemplate, searchQuery);
    return {
      url: formatted,
      sourceName: trackTemplate.name,
      isTelegram: false,
      isDirectStream: false,
    };
  }

  const exactTg =
    telegramDrops.find((l) => sanitizeAudioTracks(l.audioTracks, ['sub']).includes(audioTrack)) ||
    telegramDrops[0];
  if (exactTg) {
    return {
      url: exactTg.url,
      sourceName: exactTg.buttonLabel || 'Telegram Drop',
      isTelegram: true,
      isDirectStream: false,
    };
  }

  const fallbackQuery = encodeURIComponent(`${title} Episode ${episodeNumber}`);
  return {
    url: `https://reanime.cz/search?keyword=${fallbackQuery}`,
    sourceName: 'Re:Anime',
    isTelegram: false,
    isDirectStream: false,
  };
}

function resolveStreamMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8')) return 'application/x-mpegURL';
  if (lower.includes('.mp4')) return 'video/mp4';
  if (lower.includes('.mkv')) return 'video/x-matroska';
  return 'video/*';
}

export async function launchEpisodeInVideoPlayer(params: {
  url: string;
  player: PreferredVideoPlayer;
  title: string;
  episodeNumber?: number;
  referer?: string;
  userAgent?: string;
}): Promise<{launchedExternally: boolean; usedFallbackBrowser: boolean; packageUsed?: string}> {
  const {url, player, title, episodeNumber, referer, userAgent} = params;
  const cleanUrl = url.trim();
  if (!cleanUrl || !isSafeExternalUrl(cleanUrl, true)) {
    return {launchedExternally: false, usedFallbackBrowser: false};
  }

  // Explicitly triggered Telegram links open directly in Telegram
  if (isTelegramUrl(cleanUrl)) {
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: false};
  }

  if (!isSafeExternalUrl(cleanUrl, false)) {
    return {launchedExternally: false, usedFallbackBrowser: false};
  }

  // Only open web pages when the user explicitly chose 'In-App / Browser'
  if (player === 'browser') {
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: true};
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isNativeAndroid =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const isAndroidBrowser = !Capacitor.isNativePlatform() && /Android/i.test(ua);
  const epLabel = episodeNumber ? `${title} · Episode ${episodeNumber}` : title;
  const mimeType = resolveStreamMimeType(cleanUrl);

  // Native Android Capacitor APK: fire direct Android ACTION_VIEW intent with title + HTTP headers
  if (isNativeAndroid) {
    const packageName =
      player === 'mx_player'
        ? 'com.mxtech.videoplayer.ad'
        : player === 'vlc'
        ? 'org.videolan.vlc'
        : '';
    const fallbackPackageName = player === 'mx_player' ? 'com.mxtech.videoplayer.pro' : '';

    try {
      const res = await RyuxyUpdater.launchVideoIntent({
        url: cleanUrl,
        mimeType,
        packageName,
        fallbackPackageName,
        title: epLabel,
        referer: referer || '',
        userAgent: userAgent || '',
      });
      return {
        launchedExternally: Boolean(res?.launched),
        usedFallbackBrowser: false,
        packageUsed: res?.packageUsed,
      };
    } catch {
      return {launchedExternally: false, usedFallbackBrowser: false};
    }
  }

  // Mobile Android Web / PWA: trigger Android ACTION_VIEW Intent URI directly into MX Player / VLC / System
  if (isAndroidBrowser) {
    const pkg =
      player === 'mx_player'
        ? 'com.mxtech.videoplayer.ad'
        : player === 'vlc'
        ? 'org.videolan.vlc'
        : '';
    let intentBase = '';
    try {
      const u = new URL(cleanUrl);
      const scheme = u.protocol.replace(':', '');
      if (scheme === 'http' || scheme === 'https') {
        const sanitizedAuthorityPath = `${u.host}${u.pathname}${u.search}`
          .replace(/#/g, '%23')
          .replace(/;/g, '%3B');
        intentBase = `intent://${sanitizedAuthorityPath}#Intent;scheme=${scheme}`;
      }
    } catch {
      return {launchedExternally: false, usedFallbackBrowser: false};
    }
    if (!intentBase) {
      return {launchedExternally: false, usedFallbackBrowser: false};
    }
    const intentParts = [
      intentBase,
      'action=android.intent.action.VIEW',
      `type=${mimeType}`,
      ...(pkg ? [`package=${pkg}`] : []),
      `S.title=${encodeURIComponent(epLabel)}`,
      ...(referer ? [`S.referer=${encodeURIComponent(referer)}`] : []),
      'end',
    ];
    const intentUri = intentParts.join(';');
    const a = document.createElement('a');
    a.href = intentUri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {launchedExternally: true, usedFallbackBrowser: false};
  }

  // Desktop / non-Android Web: hand the direct stream URL directly to the OS/browser media handler
  await openExternalReaderUrl(cleanUrl);
  return {launchedExternally: true, usedFallbackBrowser: false};
}
