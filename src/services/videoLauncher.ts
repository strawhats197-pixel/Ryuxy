import {Capacitor} from '@capacitor/core';
import {openExternalReaderUrl} from './mangaReader';
import {buildSearchUrl, deriveTemplateAudioTracks, sanitizeAudioTracks} from './sheets';
import {
  AudioTrackOption,
  DirectLink,
  MediaType,
  PreferredVideoPlayer,
  SearchSiteTemplate,
} from '../types/anime';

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
    subtitle: 'Launch stream in MX Player (Android) with automatic fallback',
  },
  {
    id: 'vlc',
    label: 'VLC Media Player',
    shortLabel: 'VLC',
    packageName: 'org.videolan.vlc',
    subtitle: 'Open video stream directly in VLC for Android',
  },
  {
    id: 'system',
    label: 'System Default',
    shortLabel: 'System',
    subtitle: 'Let Android or OS choose your default video player',
  },
  {
    id: 'browser',
    label: 'In-App / Browser',
    shortLabel: 'Browser',
    subtitle: 'Open episode directly inside Ryuxy Browser / Chrome Custom Tabs',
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
  return /\.(mp4|m3u8|mkv|webm|mov|avi|ts)(\?.*)?$/i.test(url.trim()) ||
    /\/videoplayback|mime=video/i.test(url);
}

export function isTelegramUrl(url: string): boolean {
  return /(t\.me|telegram\.me|^tg:\/\/)/i.test(url.trim());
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

  // 1) Exact audio-matched approved web mirror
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

  // 2) Any approved web mirror if direct media stream or matched site
  if (webMirrors[0]) {
    return {
      url: webMirrors[0].url,
      sourceName: webMirrors[0].buttonLabel || 'Web Mirror',
      isTelegram: false,
      isDirectStream: isDirectMediaStreamUrl(webMirrors[0].url),
    };
  }

  // 3) User's previously used site if still visible & not Telegram
  if (lastUsedSiteUrl && /^https?:\/\//i.test(lastUsedSiteUrl) && !isTelegramUrl(lastUsedSiteUrl)) {
    return {
      url: lastUsedSiteUrl,
      sourceName: lastUsedSiteName || 'Last Used Mirror',
      isTelegram: false,
      isDirectStream: isDirectMediaStreamUrl(lastUsedSiteUrl),
    };
  }

  // 4) Enabled global streaming template matching selected audio track
  const visibleTemplates = siteTemplates.filter(
    (t) => !hiddenSet.has(t.id.toLowerCase()) && !hiddenSet.has(t.name.toLowerCase())
  );
  const trackTemplate =
    visibleTemplates.find((t) => deriveTemplateAudioTracks(t).includes(audioTrack)) ||
    visibleTemplates[0];
  if (trackTemplate) {
    const searchQuery =
      episodeNumber > 1 ? `${title} Episode ${episodeNumber}` : title;
    const formatted = buildSearchUrl(trackTemplate.urlTemplate, searchQuery);
    return {
      url: formatted,
      sourceName: trackTemplate.name,
      isTelegram: false,
      isDirectStream: false,
    };
  }

  // 5) Fall back to approved Telegram drop if only Telegram is available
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

  // 6) Final safe web fallback search
  const fallbackQuery = encodeURIComponent(`${title} Episode ${episodeNumber}`);
  return {
    url: `https://hianime.to/search?keyword=${fallbackQuery}`,
    sourceName: 'HiAnime',
    isTelegram: false,
    isDirectStream: false,
  };
}

export async function launchEpisodeInVideoPlayer(params: {
  url: string;
  player: PreferredVideoPlayer;
  title: string;
  episodeNumber?: number;
}): Promise<{launchedExternally: boolean; usedFallbackBrowser: boolean}> {
  const {url, player, title, episodeNumber} = params;
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    return {launchedExternally: false, usedFallbackBrowser: false};
  }

  // Telegram links always open cleanly via external handler so Android opens Telegram directly
  if (isTelegramUrl(cleanUrl)) {
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: false};
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroid =
    (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') ||
    /Android/i.test(ua);

  const epLabel = episodeNumber ? `${title} · Episode ${episodeNumber}` : title;
  const directStream = isDirectMediaStreamUrl(cleanUrl);

  // If Browser mode OR running on desktop / non-Android web, open seamlessly in Custom Tabs / tab
  if (player === 'browser' || !isAndroid) {
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: player !== 'browser'};
  }

  // On Android native/web: if it's a direct media stream (mp4/m3u8/mkv) we can hand off to MX Player / VLC;
  // for web mirror pages inside Capacitor WebView, openExternalReaderUrl (Custom Tabs) avoids WebView intent:// blocks
  if (Capacitor.isNativePlatform()) {
    if (directStream && player === 'vlc') {
      const stripped = cleanUrl.replace(/^https?:\/\//i, '');
      try {
        const a = document.createElement('a');
        a.href = `vlc://${stripped}`;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return {launchedExternally: true, usedFallbackBrowser: false};
      } catch {
        // fallback to Custom Tabs below
      }
    }
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: !directStream};
  }

  // Mobile Android Chrome / PWA: build Android Intent URI with browser_fallback_url
  const pkg =
    player === 'mx_player'
      ? 'com.mxtech.videoplayer.ad'
      : player === 'vlc'
      ? 'org.videolan.vlc'
      : '';
  const intentParts = [
    `intent:${cleanUrl}#Intent`,
    'action=android.intent.action.VIEW',
    ...(directStream ? ['type=video/*'] : []),
    ...(pkg ? [`package=${pkg}`] : []),
    `S.title=${encodeURIComponent(epLabel)}`,
    `S.browser_fallback_url=${encodeURIComponent(cleanUrl)}`,
    'end',
  ];
  const intentUri = intentParts.join(';');

  try {
    const a = document.createElement('a');
    a.href = intentUri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {launchedExternally: true, usedFallbackBrowser: false};
  } catch {
    await openExternalReaderUrl(cleanUrl);
    return {launchedExternally: true, usedFallbackBrowser: true};
  }
}
