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
import {doc, getDoc, setDoc} from 'firebase/firestore';
import {db} from '../lib/firebase';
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
import {
  buildReleaseGatePayload,
  evaluateMandatoryUpdateStatus,
  isMonarchUid,
  isStagedBuildNewer,
  MandatoryUpdateEvaluation,
  parseReleaseGateDoc,
  RELEASE_GATE_COLLECTION,
  RELEASE_GATE_DOC_ID,
  ReleaseGateDoc,
} from '../utils/releaseGate';
import {useVault} from './VaultContext';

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
  releaseGate: ReleaseGateDoc | null;
  mandatoryStatus: MandatoryUpdateEvaluation | null;
  stagedBuild: GitHubReleaseInfo | null;
  approvingRelease: boolean;
  approveError: string;
  justApprovedTag: string;
  swUpdateAvailable: boolean;
  swStatusMessage: string;
  hasUpdate: boolean;
  isCurrentReleaseSkipped: boolean;
  modalOpen: boolean;
  downloadPhase: DownloadPhase;
  downloadPercent: number;
  bytesDownloaded: number;
  totalBytes: number;
  downloadSpeedBps: number;
  downloadedFilePath: string;
  downloadError: string;
  openModal: () => void;
  closeModal: (dismissForTag?: boolean) => void;
  skipThisVersion: () => void;
  checkForUpdates: (options?: {manual?: boolean}) => Promise<void>;
  startDownloadUpdate: () => Promise<void>;
  cancelDownloadUpdate: () => Promise<void>;
  downloadStagedBuildForMonarch: () => Promise<void>;
  approveStagedBuild: () => Promise<void>;
  installDownloadedApk: () => Promise<void>;
  grantInstallPermissionAndInstall: () => Promise<void>;
  applySwUpdate: () => Promise<void>;
}

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

export const AppUpdateProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {user} = useVault();
  const userUid = user?.uid ?? null;
  const isMonarchUser = isMonarchUid(userUid);
  const prevIsMonarchRef = useRef(isMonarchUser);

  const [installedVersion, setInstalledVersion] = useState(APP_VERSION);
  const [isNativeAndroid, setIsNativeAndroid] = useState(
    () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  );
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [checkError, setCheckError] = useState('');
  const [release, setRelease] = useState<GitHubReleaseInfo | null>(null);
  const [releaseGate, setReleaseGate] = useState<ReleaseGateDoc | null>(null);
  const [stagedBuild, setStagedBuild] = useState<GitHubReleaseInfo | null>(null);
  const [approvingRelease, setApprovingRelease] = useState(false);
  const [approveError, setApproveError] = useState('');
  const [justApprovedTag, setJustApprovedTag] = useState('');
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const [swStatusMessage, setSwStatusMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [skippedVersion, setSkippedVersion] = useState(() => getSkippedVersionTag());

  const [downloadPhase, setDownloadPhase] = useState<DownloadPhase>('idle');
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [bytesDownloaded, setBytesDownloaded] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [downloadSpeedBps, setDownloadSpeedBps] = useState(0);
  const [downloadedFilePath, setDownloadedFilePath] = useState('');
  const [downloadError, setDownloadError] = useState('');

  const startupRanRef = useRef(false);
  const checkingRef = useRef(false);
  const downloadingRef = useRef(false);
  const cancelRequestedRef = useRef(false);
  const speedSampleRef = useRef<{ts: number; bytes: number; bps: number}>({ts: 0, bytes: 0, bps: 0});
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

      // 1) Read approved global release gate (fail open to null if missing or unreachable)
      let gate: ReleaseGateDoc | null = null;
      try {
        const snap = await getDoc(doc(db, RELEASE_GATE_COLLECTION, RELEASE_GATE_DOC_ID));
        if (snap.exists()) {
          gate = parseReleaseGateDoc(snap.data());
        }
      } catch {
        gate = null;
      }
      if (!isMountedRef.current) return;
      setReleaseGate(gate);

      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const evaluation = evaluateMandatoryUpdateStatus({
        installedVersion: appInfo.version,
        gate,
        isMonarch: isMonarchUser,
        hostname,
      });

      // Build user-facing release strictly from approved Firestore release_gate
      // so regular users NEVER see unapproved GitHub releases.
      let approvedRelease: GitHubReleaseInfo | null = null;
      if (gate) {
        approvedRelease = {
          tagName: gate.approvedTag,
          name: `Ryuxy ${gate.approvedTag}`,
          body: gate.releaseNotes,
          publishedAt: gate.approvedAt ? new Date(gate.approvedAt).toISOString() : '',
          htmlUrl: RYUXY_WEBSITE_URL,
          apkAsset: gate.approvedApkUrl
            ? {
                name: `Ryuxy-${gate.approvedTag}.apk`,
                downloadUrl: gate.approvedApkUrl,
                sizeBytes: gate.approvedApkSizeBytes || 0,
                ...(gate.approvedApkSha256 ? {sha256: gate.approvedApkSha256} : {}),
                contentType: 'application/vnd.android.package-archive',
              }
            : null,
          hasUpdate: evaluation.updateAvailable,
          installedVersion: appInfo.version,
        };
      }

      if (
        !downloadingRef.current &&
        downloadedTagRef.current &&
        approvedRelease &&
        normalizeVersionLabel(downloadedTagRef.current) !==
          normalizeVersionLabel(approvedRelease.tagName)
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

      setRelease(approvedRelease);
      setLastCheckedAt(Date.now());

      // 2) Monarch ONLY: check GitHub latest release for staged APK preview & approval
      if (isMonarchUser) {
        try {
          const ghRelease = await fetchLatestGithubRelease(GITHUB_RELEASE_REPO, appInfo.version);
          if (!isMountedRef.current) return;
          if (ghRelease.tagName && isStagedBuildNewer(ghRelease.tagName, gate?.approvedTag)) {
            setStagedBuild(ghRelease);
            setJustApprovedTag('');
          } else {
            setStagedBuild(null);
          }
        } catch {
          // Keep existing stagedBuild state if GitHub check temporarily fails
        }
      } else {
        setStagedBuild(null);
        setJustApprovedTag('');
        setApproveError('');
      }

      if (manual && approvedRelease?.hasUpdate) {
        clearDismissedReleaseTag();
      }

      const autostartSkip =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('autostart') === '1';

      if (approvedRelease?.hasUpdate) {
        if (
          manual ||
          (!autostartSkip &&
            !evaluation.isLocked &&
            !isReleaseDismissed(approvedRelease.tagName) &&
            !isVersionSkipped(approvedRelease.tagName))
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
  }, [isMonarchUser]);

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

  // Re-evaluate gate & staged preview when Monarch signs in or out
  useEffect(() => {
    if (prevIsMonarchRef.current === isMonarchUser) return;
    prevIsMonarchRef.current = isMonarchUser;
    if (!isMonarchUser) {
      setStagedBuild(null);
      setJustApprovedTag('');
      setApproveError('');
    }
    void checkForUpdates({manual: false});
  }, [isMonarchUser, checkForUpdates]);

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
      cancelRequestedRef.current = false;
      downloadedTagRef.current = '';
      speedSampleRef.current = {ts: performance.now(), bytes: 0, bps: 0};
      if (isMountedRef.current) {
        setDownloadedFilePath('');
        setDownloadError('');
        setDownloadPhase('downloading');
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setDownloadSpeedBps(0);
        setTotalBytes(apk.sizeBytes || 0);
      }

      let listener: PluginListenerHandle | null = null;
      try {
        listener = await RyuxyUpdater.addListener('apkDownloadProgress', (evt) => {
          if (!isMountedRef.current) return;
          const nextBytes = Math.max(0, evt.bytesDownloaded);
          const now = performance.now();
          const prev = speedSampleRef.current;
          if (nextBytes < prev.bytes) {
            speedSampleRef.current = {ts: now, bytes: nextBytes, bps: 0};
            setDownloadSpeedBps(0);
          } else if (now - prev.ts >= 250) {
            const instBps = ((nextBytes - prev.bytes) * 1000) / Math.max(1, now - prev.ts);
            const smoothed = prev.bps > 0 ? prev.bps * 0.6 + instBps * 0.4 : instBps;
            speedSampleRef.current = {ts: now, bytes: nextBytes, bps: smoothed};
            setDownloadSpeedBps(smoothed);
          }
          setDownloadPercent(Math.min(100, Math.max(0, evt.percent)));
          setBytesDownloaded(nextBytes);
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
          url: apk.downloadUrl,
          fallbackUrl: getRenderApkProxyUrl(),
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
          setDownloadSpeedBps(0);
          setDownloadPhase('idle');
          setDownloadError('A newer release became available while downloading. Please download the latest version.');
          return;
        }
        downloadedTagRef.current = targetTag;
        setDownloadedFilePath(result.filePath);
        setDownloadPercent(100);
        setBytesDownloaded(result.bytesDownloaded);
        setDownloadSpeedBps(0);
        setDownloadPhase('downloaded');
      } catch (err) {
        if (!isMountedRef.current) return;
        const rawMsg = err instanceof Error ? err.message : '';
        const wasCancelled = cancelRequestedRef.current || /cancel/i.test(rawMsg);
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setDownloadSpeedBps(0);
        if (wasCancelled) {
          setDownloadError('');
          setDownloadPhase('idle');
        } else {
          setDownloadPhase('error');
          setDownloadError(
            sanitizeUpdateErrorMessage(
              rawMsg || undefined,
              'Download interrupted. Check your connection and try again.'
            )
          );
        }
      } finally {
        downloadingRef.current = false;
        cancelRequestedRef.current = false;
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

  const cancelDownloadUpdate = useCallback(async () => {
    if (!downloadingRef.current) return;
    cancelRequestedRef.current = true;
    try {
      await RyuxyUpdater.cancelDownload?.();
    } catch {
      // ignore if native plugin doesn't implement cancelDownload yet
    }
    if (isMountedRef.current) {
      setDownloadSpeedBps(0);
      setDownloadPercent(0);
      setBytesDownloaded(0);
      setDownloadError('');
      setDownloadPhase('idle');
    }
  }, []);

  const downloadStagedBuildForMonarch = useCallback(async () => {
    if (!isMonarchUser || !stagedBuild || downloadingRef.current) return;
    const apk = stagedBuild.apkAsset;
    const targetUrl = apk?.downloadUrl || stagedBuild.htmlUrl || RYUXY_WEBSITE_URL;
    if (isNativeAndroidUpdaterAvailable() && apk?.downloadUrl) {
      downloadingRef.current = true;
      cancelRequestedRef.current = false;
      speedSampleRef.current = {ts: performance.now(), bytes: 0, bps: 0};
      if (isMountedRef.current) {
        setDownloadedFilePath('');
        setDownloadError('');
        setDownloadPhase('downloading');
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setDownloadSpeedBps(0);
        setTotalBytes(apk.sizeBytes || 0);
      }

      let listener: PluginListenerHandle | null = null;
      try {
        listener = await RyuxyUpdater.addListener('apkDownloadProgress', (evt) => {
          if (!isMountedRef.current) return;
          const nextBytes = Math.max(0, evt.bytesDownloaded);
          const now = performance.now();
          const prev = speedSampleRef.current;
          if (nextBytes < prev.bytes) {
            speedSampleRef.current = {ts: now, bytes: nextBytes, bps: 0};
            setDownloadSpeedBps(0);
          } else if (now - prev.ts >= 250) {
            const instBps = ((nextBytes - prev.bytes) * 1000) / Math.max(1, now - prev.ts);
            const smoothed = prev.bps > 0 ? prev.bps * 0.6 + instBps * 0.4 : instBps;
            speedSampleRef.current = {ts: now, bytes: nextBytes, bps: smoothed};
            setDownloadSpeedBps(smoothed);
          }
          setDownloadPercent(Math.min(100, Math.max(0, evt.percent)));
          setBytesDownloaded(nextBytes);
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
          url: apk.downloadUrl,
          fallbackUrl: getRenderApkProxyUrl(),
          fileName: apk.name || `Ryuxy-${stagedBuild.tagName}.apk`,
          expectedSize: apk.sizeBytes,
          ...(apk.sha256 ? {expectedSha256: apk.sha256} : {}),
        });
        if (!isMountedRef.current) return;
        setDownloadedFilePath(result.filePath);
        setDownloadPercent(100);
        setBytesDownloaded(result.bytesDownloaded);
        setDownloadSpeedBps(0);
        setDownloadPhase('downloaded');
        const installRes = await RyuxyUpdater.installApk({filePath: result.filePath});
        if (!isMountedRef.current) return;
        if (installRes.needsPermission) {
          setDownloadPhase('needs_permission');
        }
        return;
      } catch (err) {
        if (!isMountedRef.current) return;
        const rawMsg = err instanceof Error ? err.message : '';
        const wasCancelled = cancelRequestedRef.current || /cancel/i.test(rawMsg);
        setDownloadPercent(0);
        setBytesDownloaded(0);
        setDownloadSpeedBps(0);
        if (wasCancelled) {
          setDownloadError('');
          setDownloadPhase('idle');
          return;
        }
        setDownloadPhase('error');
        setDownloadError(
          sanitizeUpdateErrorMessage(
            rawMsg || undefined,
            'Staged build download failed. Opening browser fallback...'
          )
        );
        // Fall through to opening URL in browser on failure
      } finally {
        downloadingRef.current = false;
        cancelRequestedRef.current = false;
        const activeListener = downloadListenerRef.current ?? listener;
        downloadListenerRef.current = null;
        if (activeListener) {
          await activeListener.remove().catch(() => undefined);
        }
      }
    }
    if (Capacitor.isNativePlatform()) {
      await Browser.open({url: targetUrl}).catch(() => undefined);
    } else {
      const anchor = document.createElement('a');
      anchor.href = targetUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      if (apk?.name) anchor.download = apk.name;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    }
  }, [isMonarchUser, stagedBuild]);

  const approveStagedBuild = useCallback(async () => {
    if (!isMonarchUser || !userUid || !stagedBuild || approvingRelease) return;
    setApprovingRelease(true);
    setApproveError('');
    try {
      const payload = buildReleaseGatePayload({
        tagName: stagedBuild.tagName,
        apkUrl: stagedBuild.apkAsset?.downloadUrl || '',
        apkSizeBytes: stagedBuild.apkAsset?.sizeBytes,
        apkSha256: stagedBuild.apkAsset?.sha256,
        releaseNotes: stagedBuild.body || '',
        approvedBy: userUid,
      });
      await setDoc(doc(db, RELEASE_GATE_COLLECTION, RELEASE_GATE_DOC_ID), payload);
      if (!isMountedRef.current) return;
      setReleaseGate(payload);
      setJustApprovedTag(payload.approvedTag);
      setStagedBuild(null);
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const evalResult = evaluateMandatoryUpdateStatus({
        installedVersion,
        gate: payload,
        isMonarch: true,
        hostname,
      });
      setRelease({
        tagName: payload.approvedTag,
        name: `Ryuxy ${payload.approvedTag}`,
        body: payload.releaseNotes,
        publishedAt: new Date(payload.approvedAt).toISOString(),
        htmlUrl: RYUXY_WEBSITE_URL,
        apkAsset: payload.approvedApkUrl
          ? {
              name: `Ryuxy-${payload.approvedTag}.apk`,
              downloadUrl: payload.approvedApkUrl,
              sizeBytes: payload.approvedApkSizeBytes || 0,
              ...(payload.approvedApkSha256 ? {sha256: payload.approvedApkSha256} : {}),
              contentType: 'application/vnd.android.package-archive',
            }
          : null,
        hasUpdate: evalResult.updateAvailable,
        installedVersion,
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      setApproveError(
        sanitizeUpdateErrorMessage(
          err instanceof Error ? err.message : undefined,
          'Could not publish release approval. Please check your connection and try again.'
        )
      );
    } finally {
      if (isMountedRef.current) {
        setApprovingRelease(false);
      }
    }
  }, [isMonarchUser, userUid, stagedBuild, approvingRelease, installedVersion]);

  const mandatoryStatus = useMemo<MandatoryUpdateEvaluation>(() => {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    return evaluateMandatoryUpdateStatus({
      installedVersion,
      gate: releaseGate,
      isMonarch: isMonarchUser,
      hostname,
    });
  }, [installedVersion, releaseGate, isMonarchUser]);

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
      releaseGate,
      mandatoryStatus,
      stagedBuild,
      approvingRelease,
      approveError,
      justApprovedTag,
      swUpdateAvailable,
      swStatusMessage,
      hasUpdate,
      isCurrentReleaseSkipped,
      modalOpen,
      downloadPhase,
      downloadPercent,
      bytesDownloaded,
      totalBytes,
      downloadSpeedBps,
      downloadedFilePath,
      downloadError,
      openModal,
      closeModal,
      skipThisVersion,
      checkForUpdates,
      startDownloadUpdate,
      cancelDownloadUpdate,
      downloadStagedBuildForMonarch,
      approveStagedBuild,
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
      releaseGate,
      mandatoryStatus,
      stagedBuild,
      approvingRelease,
      approveError,
      justApprovedTag,
      swUpdateAvailable,
      swStatusMessage,
      hasUpdate,
      isCurrentReleaseSkipped,
      modalOpen,
      downloadPhase,
      downloadPercent,
      bytesDownloaded,
      totalBytes,
      downloadSpeedBps,
      downloadedFilePath,
      downloadError,
      openModal,
      closeModal,
      skipThisVersion,
      checkForUpdates,
      startDownloadUpdate,
      cancelDownloadUpdate,
      downloadStagedBuildForMonarch,
      approveStagedBuild,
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
