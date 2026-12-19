import {Browser} from '@capacitor/browser';
import {Capacitor, PluginListenerHandle} from '@capacitor/core';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  APP_VERSION,
  checkForSwUpdate,
  clearDismissedReleaseTag,
  dismissReleaseTag,
  fetchLatestGithubRelease,
  getInstalledAppInfo,
  getRenderApkProxyUrl,
  getSkippedVersionTag,
  GITHUB_RELEASE_REPO,
  isNativeAndroidUpdaterAvailable,
  isReleaseDismissed,
  isVersionSkipped,
  normalizeVersionLabel,
  prewarmRenderBackend,
  RYUXY_WEBSITE_URL,
  RyuxyUpdater,
  sanitizeUpdateErrorMessage,
  skipVersionTag,
} from '../services/appMeta';
import {GitHubReleaseInfo} from '../types/anime';

export type DownloadPhase =
  | 'idle'
  | 'downloading'
  | 'downloaded'
  | 'needs_permission'
  | 'installing'
  | 'error';

export interface AppUpdateContextValue {
  installedVersion: string;
  isNativeAndroid: boolean;
  checking: boolean;
  lastCheckedAt: number | null;
  checkError: string;
  release: GitHubReleaseInfo | null;
  swUpdateAvailable: boolean;
  swStatusMessage: string;
  hasUpdate: boolean;
  isCurrentReleaseSkipped: boolean;
  modalOpen: boolean;
  downloadPhase: DownloadPhase;
  downloadPercent: number;
  bytesDownloaded: number;
  totalBytes: number;
  downloadedFilePath: string;
  downloadError: string;
  openModal: () => void;
  closeModal: (dismissForTag?: boolean) => void;
  skipThisVersion: () => void;
  checkForUpdates: (options?: {manual?: boolean}) => Promise<void>;
  startDownloadUpdate: () => Promise<void>;
  installDownloadedApk: () => Promise<void>;
  grantInstallPermissionAndInstall: () => Promise<void>;
  applySwUpdate: () => Promise<void>;
}

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

export const AppUpdateProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [installedVersion, setInstalledVersion] = useState(APP_VERSION);
  const [isNativeAndroid, setIsNativeAndroid] = useState(
    () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  );
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [checkError, setCheckError] = useState('');
  const [release, setRelease] = useState<GitHubReleaseInfo | null>(null);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const [swStatusMessage, setSwStatusMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [skippedVersion, setSkippedVersion] = useState(() => getSkippedVersionTag());

  const [downloadPhase, setDownloadPhase] = useState<DownloadPhase>('idle');
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [bytesDownloaded, setBytesDownloaded] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [downloadedFilePath, setDownloadedFilePath] = useState('');
  const [downloadError, setDownloadError] = useState('');

  const startupRanRef = useRef(false);
  const checkingRef = useRef(false);
  const downloadingRef = useRef(false);
  const isMountedRef = useRef(true);
  const downloadListenerRef = useRef<PluginListenerHandle | null>(null);
  const downloadedTagRef = useRef('');
  const releaseRef = useRef<GitHubReleaseInfo | null>(null);
  releaseRef.current = release;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      const listener = downloadListenerRef.current;
      downloadListenerRef.current = null;
      if (listener) {
        void listener.remove().catch(() => undefined);
      }
    };
  }, []);

  const checkForUpdates = useCallback(async (options?: {manual?: boolean}) => {
    const manual = Boolean(options?.manual);
    if (checkingRef.current) return;
    checkingRef.current = true;
    if (isMountedRef.current) {
      setChecking(true);
      setCheckError('');
    }

    try {
      prewarmRenderBackend();
      const appInfo = await getInstalledAppInfo();
      if (!isMountedRef.current) return;
      setInstalledVersion(appInfo.version);
      setIsNativeAndroid(appInfo.isNativeAndroid);

      let swHasUpdate = false;
      if (!appInfo.isNativeAndroid && 'serviceWorker' in navigator) {
        const swRes = await checkForSwUpdate();
        if (!isMountedRef.current) return;
        swHasUpdate = swRes.status === 'update_available';
        setSwUpdateAvailable(swHasUpdate);
        setSwStatusMessage(swRes.message);
      } else {
        setSwUpdateAvailable(false);
        setSwStatusMessage('');
      }

      const ghRelease = await fetchLatestGithubRelease(GITHUB_RELEASE_REPO, appInfo.version);
      if (!isMountedRef.current) return;
      if (
        !downloadingRef.current &&
        downloadedTagRef.current &&
        normalizeVersionLabel(downloadedTagRef.current) !== normalizeVersionLabel(ghRelease.tagName)
      ) {
        downloadedTagRef.current = '';
        setDownloadedFilePath('');
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setTotalBytes(0);
        setDownloadError('');
        setDownloadPhase((prev) =>
          prev === 'downloaded' || prev === 'needs_permission' ? 'idle' : prev
        );
      }
      setRelease(ghRelease);
      setLastCheckedAt(Date.now());

      if (manual && ghRelease.hasUpdate) {
        clearDismissedReleaseTag();
      }

      const autostartSkip =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('autostart') === '1';

      if (ghRelease.hasUpdate) {
        if (
          manual ||
          (!autostartSkip &&
            !isReleaseDismissed(ghRelease.tagName) &&
            !isVersionSkipped(ghRelease.tagName))
        ) {
          setModalOpen(true);
        }
      } else if (manual && swHasUpdate) {
        setModalOpen(true);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const message = sanitizeUpdateErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to check for updates right now.'
      );
      setCheckError(message);
    } finally {
      checkingRef.current = false;
      if (isMountedRef.current) {
        setChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    if (startupRanRef.current) return;
    startupRanRef.current = true;
    const run = () => void checkForUpdates({manual: false});
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = (window as Window & {requestIdleCallback: (cb: () => void, opts?: {timeout: number}) => number}).requestIdleCallback(
        run,
        {timeout: 2500}
      );
      return () => {
        if ('cancelIdleCallback' in window) {
          (window as Window & {cancelIdleCallback: (id: number) => void}).cancelIdleCallback(idleId);
        }
      };
    }
    const timer = globalThis.setTimeout(run, 2500);
    return () => globalThis.clearTimeout(timer);
  }, [checkForUpdates]);

  const openModal = useCallback(() => {
    prewarmRenderBackend();
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(
    (dismissForTag = true) => {
      setModalOpen(false);
      if (dismissForTag && release?.hasUpdate && release.tagName) {
        dismissReleaseTag(release.tagName);
      }
    },
    [release]
  );

  const skipThisVersion = useCallback(() => {
    setModalOpen(false);
    if (release?.hasUpdate && release.tagName) {
      const normalized = normalizeVersionLabel(release.tagName);
      skipVersionTag(normalized);
      dismissReleaseTag(normalized);
      setSkippedVersion(normalized);
    }
  }, [release]);

  const installDownloadedApk = useCallback(
    async (overridePath?: string) => {
      const targetPath = overridePath || downloadedFilePath;
      if (!targetPath) {
        if (isMountedRef.current) {
          setDownloadPhase('error');
          setDownloadError('Downloaded APK file is missing. Please download the update again.');
        }
        return;
      }

      if (
        !overridePath &&
        release?.tagName &&
        downloadedTagRef.current &&
        normalizeVersionLabel(downloadedTagRef.current) !== normalizeVersionLabel(release.tagName)
      ) {
        downloadedTagRef.current = '';
        if (isMountedRef.current) {
          setDownloadedFilePath('');
          setDownloadPhase('error');
          setDownloadError('A newer release is available. Please download the latest APK first.');
        }
        return;
      }

      if (!isNativeAndroidUpdaterAvailable()) {
        if (release?.apkAsset?.downloadUrl) {
          await Browser.open({url: release.apkAsset.downloadUrl}).catch(() => undefined);
        }
        return;
      }

      if (isMountedRef.current) {
        setDownloadError('');
        setDownloadPhase('installing');
      }
      try {
        const res = await RyuxyUpdater.installApk({filePath: targetPath});
        if (!isMountedRef.current) return;
        if (res.needsPermission) {
          setDownloadPhase('needs_permission');
          return;
        }
        if (res.started) {
          setDownloadPhase('downloaded');
          return;
        }
        setDownloadPhase('downloaded');
        setDownloadError('Could not launch the Android installer. Please tap Install Update again.');
      } catch (err) {
        if (!isMountedRef.current) return;
        setDownloadPhase('error');
        setDownloadError(
          sanitizeUpdateErrorMessage(
            err instanceof Error ? err.message : undefined,
            'Failed to open Android package installer.'
          )
        );
      }
    },
    [downloadedFilePath, release]
  );

  const grantInstallPermissionAndInstall = useCallback(async () => {
    if (!isNativeAndroidUpdaterAvailable()) return;
    if (isMountedRef.current) {
      setDownloadError('');
    }
    try {
      const perm = await RyuxyUpdater.openInstallPermissionSettings();
      if (!isMountedRef.current) return;
      if (perm.granted) {
        await installDownloadedApk();
      } else {
        setDownloadPhase('needs_permission');
        setDownloadError(
          'Allow "Install unknown apps" for Ryuxy in Android Settings, then tap Install Update.'
        );
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setDownloadPhase('needs_permission');
      setDownloadError(
        sanitizeUpdateErrorMessage(
          err instanceof Error ? err.message : undefined,
          'Unable to open Android install permission settings.'
        )
      );
    }
  }, [installDownloadedApk]);

  const startDownloadUpdate = useCallback(async () => {
    if (downloadingRef.current) return;

    const apk = release?.apkAsset;
    if (!apk?.downloadUrl) {
      const fallbackUrl = RYUXY_WEBSITE_URL;
      if (Capacitor.isNativePlatform()) {
        await Browser.open({url: fallbackUrl}).catch(() => undefined);
      } else {
        const anchor = document.createElement('a');
        anchor.href = fallbackUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      }
      return;
    }

    // Native Android direct in-app APK downloader + FileProvider installer
    if (isNativeAndroidUpdaterAvailable()) {
      const targetTag = release?.tagName || '';
      downloadingRef.current = true;
      downloadedTagRef.current = '';
      if (isMountedRef.current) {
        setDownloadedFilePath('');
        setDownloadError('');
        setDownloadPhase('downloading');
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setTotalBytes(apk.sizeBytes || 0);
      }

      let listener: PluginListenerHandle | null = null;
      try {
        listener = await RyuxyUpdater.addListener('apkDownloadProgress', (evt) => {
          if (!isMountedRef.current) return;
          setDownloadPercent(Math.min(100, Math.max(0, evt.percent)));
          setBytesDownloaded(Math.max(0, evt.bytesDownloaded));
          if (evt.totalBytes > 0) {
            setTotalBytes(evt.totalBytes);
          }
        });
        if (!isMountedRef.current) {
          await listener.remove().catch(() => undefined);
          listener = null;
          return;
        }
        downloadListenerRef.current = listener;

        const result = await RyuxyUpdater.downloadApk({
          url: getRenderApkProxyUrl(),
          fallbackUrl: apk.downloadUrl,
          fileName: apk.name,
          expectedSize: apk.sizeBytes,
          ...(apk.sha256 ? {expectedSha256: apk.sha256} : {}),
        });

        if (!isMountedRef.current) return;
        const latestTag = releaseRef.current?.tagName || '';
        if (
          latestTag &&
          targetTag &&
          normalizeVersionLabel(latestTag) !== normalizeVersionLabel(targetTag)
        ) {
          downloadedTagRef.current = '';
          setDownloadedFilePath('');
          setDownloadPercent(0);
          setBytesDownloaded(0);
          setDownloadPhase('idle');
          setDownloadError('A newer release became available while downloading. Please download the latest version.');
          return;
        }
        downloadedTagRef.current = targetTag;
        setDownloadedFilePath(result.filePath);
        setDownloadPercent(100);
        setBytesDownloaded(result.bytesDownloaded);
        setDownloadPhase('downloaded');
      } catch (err) {
        if (!isMountedRef.current) return;
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setDownloadPhase('error');
        setDownloadError(
          sanitizeUpdateErrorMessage(
            err instanceof Error ? err.message : undefined,
            'Download interrupted. Check your connection and try again.'
          )
        );
      } finally {
        downloadingRef.current = false;
        const activeListener = downloadListenerRef.current ?? listener;
        downloadListenerRef.current = null;
        if (activeListener) {
          await activeListener.remove().catch(() => undefined);
        }
      }
      return;
    }

    // Fallback when running on an older native APK without RyuxyUpdaterPlugin, or on Web/PWA
    if (Capacitor.isNativePlatform()) {
      await Browser.open({url: apk.downloadUrl}).catch(() => undefined);
    } else {
      const anchor = document.createElement('a');
      anchor.href = apk.downloadUrl;
      anchor.download = apk.name;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    }
  }, [release]);

  const applySwUpdate = useCallback(async () => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw) {
      window.location.reload();
      return;
    }

    let reloaded = false;
    const triggerReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    const onControllerChange = () => {
      if (fallbackTimer !== undefined) {
        clearTimeout(fallbackTimer);
      }
      sw.removeEventListener('controllerchange', onControllerChange);
      triggerReload();
    };

    try {
      const reg = await sw.getRegistration();
      if (reg?.waiting) {
        sw.addEventListener('controllerchange', onControllerChange);
        fallbackTimer = setTimeout(() => {
          sw.removeEventListener('controllerchange', onControllerChange);
          triggerReload();
        }, 1500);
        reg.waiting.postMessage({type: 'SKIP_WAITING'});
        return;
      }
    } catch {
      // ignore
    }
    triggerReload();
  }, []);

  const hasUpdate = Boolean(release?.hasUpdate || swUpdateAvailable);
  const isCurrentReleaseSkipped = Boolean(
    release?.hasUpdate &&
      release.tagName &&
      skippedVersion &&
      normalizeVersionLabel(skippedVersion) === normalizeVersionLabel(release.tagName)
  );

  const triggerInstallDownloadedApk = useCallback(
    () => installDownloadedApk(),
    [installDownloadedApk]
  );

  const contextValue = useMemo<AppUpdateContextValue>(
    () => ({
      installedVersion,
      isNativeAndroid,
      checking,
      lastCheckedAt,
      checkError,
      release,
      swUpdateAvailable,
      swStatusMessage,
      hasUpdate,
      isCurrentReleaseSkipped,
      modalOpen,
      downloadPhase,
      downloadPercent,
      bytesDownloaded,
      totalBytes,
      downloadedFilePath,
      downloadError,
      openModal,
      closeModal,
      skipThisVersion,
      checkForUpdates,
      startDownloadUpdate,
      installDownloadedApk: triggerInstallDownloadedApk,
      grantInstallPermissionAndInstall,
      applySwUpdate,
    }),
    [
      installedVersion,
      isNativeAndroid,
      checking,
      lastCheckedAt,
      checkError,
      release,
      swUpdateAvailable,
      swStatusMessage,
      hasUpdate,
      isCurrentReleaseSkipped,
      modalOpen,
      downloadPhase,
      downloadPercent,
      bytesDownloaded,
      totalBytes,
      downloadedFilePath,
      downloadError,
      openModal,
      closeModal,
      skipThisVersion,
      checkForUpdates,
      startDownloadUpdate,
      triggerInstallDownloadedApk,
      grantInstallPermissionAndInstall,
      applySwUpdate,
    ]
  );

  return (
    <AppUpdateContext.Provider value={contextValue}>
      {children}
    </AppUpdateContext.Provider>
  );
};

export function useAppUpdater(): AppUpdateContextValue {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    throw new Error('useAppUpdater must be used inside AppUpdateProvider.');
  }
  return ctx;
}
