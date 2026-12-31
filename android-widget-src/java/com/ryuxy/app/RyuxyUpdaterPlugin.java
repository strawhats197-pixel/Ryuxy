package com.ryuxy.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "RyuxyUpdater")
public class RyuxyUpdaterPlugin extends Plugin {
    private static final ExecutorService DOWNLOAD_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final AtomicBoolean DOWNLOAD_IN_PROGRESS = new AtomicBoolean(false);
    private static final AtomicBoolean CANCEL_REQUESTED = new AtomicBoolean(false);
    private static final String OFFICIAL_REPO_PATH_PREFIX = "/strawhats197-pixel/ryuxy-releases/";
    private static final String RENDER_PROXY_HOST = "ryuxy.onrender.com";
    private static final String RENDER_PROXY_PATH = "/api/releases/latest-apk";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 15000;
    private static final int DOWNLOAD_BUFFER_SIZE = 65536;
    private static final int MAX_REDIRECTS = 8;

    private boolean isAllowedDownloadUrl(String rawUrl) {
        return isAllowedDownloadUrl(rawUrl, false);
    }

    private boolean isAllowedDownloadUrl(String rawUrl, boolean isRedirectFromOfficialRepo) {
        if (rawUrl == null) return false;
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) return false;
        try {
            URI parsed = URI.create(trimmed);
            if (!"https".equalsIgnoreCase(parsed.getScheme())) return false;
            if (parsed.getRawUserInfo() != null && !parsed.getRawUserInfo().isEmpty()) return false;
            int port = parsed.getPort();
            if (port != -1 && port != 443) return false;
            String rawPath = parsed.getRawPath();
            if (rawPath != null) {
                String lowerRawPath = rawPath.toLowerCase(Locale.US);
                if (lowerRawPath.contains("%2e") || rawPath.contains("..") || rawPath.contains("\\")) {
                    return false;
                }
            }
            URI normalized = parsed.normalize();
            String host = normalized.getHost();
            if (host == null || host.isEmpty()) return false;
            String lowerHost = host.toLowerCase(Locale.US);
            String path = normalized.getPath();
            if (path == null || path.contains("..") || path.contains("\\")) return false;
            String lowerPath = path.toLowerCase(Locale.US);

            if (RENDER_PROXY_HOST.equals(lowerHost)) {
                return RENDER_PROXY_PATH.equals(lowerPath);
            }
            if ("github.com".equals(lowerHost)) {
                return lowerPath.startsWith(OFFICIAL_REPO_PATH_PREFIX);
            }
            if (isRedirectFromOfficialRepo
                    && ("githubusercontent.com".equals(lowerHost)
                    || lowerHost.endsWith(".githubusercontent.com"))) {
                return true;
            }
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String toHexString(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    private File getUpdatesDir(Context ctx) {
        File dir = new File(ctx.getCacheDir(), "apk_updates");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private String sanitizeApkName(String rawName) {
        String clean = rawName == null ? "" : rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (clean.isEmpty()) clean = "Ryuxy-update.apk";
        if (!clean.toLowerCase(Locale.US).endsWith(".apk")) clean = clean + ".apk";
        return clean;
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = ctx.getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (ctx.getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
            );
            startActivityForResult(call, intent, "handleInstallPermissionResult");
        } catch (Exception e) {
            call.reject("Unable to open unknown-app installation settings: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleInstallPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = ctx.getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    private long downloadFromUrlWithRedirects(
            String startUrl,
            File partFile,
            long expectedSize,
            String expectedSha256
    ) throws Exception {
        HttpURLConnection conn = null;
        try {
            String currentUrl = startUrl;
            int redirects = 0;
            boolean redirectedFromOfficialRepo = false;
            while (true) {
                if (CANCEL_REQUESTED.get()) {
                    throw new IllegalStateException("Download cancelled.");
                }
                if (!isAllowedDownloadUrl(currentUrl, redirectedFromOfficialRepo)) {
                    throw new SecurityException("Blocked redirect to untrusted host.");
                }
                URL parsed = new URL(currentUrl);
                conn = (HttpURLConnection) parsed.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("User-Agent", "Ryuxy-Android-Updater");
                conn.setRequestProperty("Accept-Encoding", "identity");
                conn.setRequestProperty(
                        "Accept",
                        "application/vnd.android.package-archive, application/octet-stream, */*"
                );
                conn.connect();

                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.isEmpty()) {
                        throw new IllegalStateException("Redirect location missing.");
                    }
                    URL resolved = new URL(parsed, location);
                    currentUrl = resolved.toString();
                    String currentHostLower = parsed.getHost() != null
                            ? parsed.getHost().toLowerCase(Locale.US)
                            : "";
                    if ("github.com".equals(currentHostLower)) {
                        redirectedFromOfficialRepo = true;
                    }
                    redirects++;
                    if (redirects > MAX_REDIRECTS) {
                        throw new IllegalStateException("Too many redirects while downloading APK.");
                    }
                    continue;
                }

                if (code < 200 || code >= 300) {
                    throw new IllegalStateException("Download server returned HTTP " + code);
                }
                break;
            }

            long totalBytes = conn.getContentLengthLong();
            if (totalBytes <= 0 && expectedSize > 0) {
                totalBytes = expectedSize;
            }

            MessageDigest sha256Digest = !expectedSha256.isEmpty()
                    ? MessageDigest.getInstance("SHA-256")
                    : null;

            long downloaded = 0;
            int lastReportedPct = -1;
            byte[] headerBytes = new byte[4];
            int headerLen = 0;

            try (InputStream in = new BufferedInputStream(conn.getInputStream(), DOWNLOAD_BUFFER_SIZE);
                 FileOutputStream out = new FileOutputStream(partFile)) {
                byte[] buffer = new byte[DOWNLOAD_BUFFER_SIZE];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    if (CANCEL_REQUESTED.get()) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                        throw new IllegalStateException("Download cancelled.");
                    }
                    if (headerLen < 2) {
                        int copyCount = Math.min(2 - headerLen, read);
                        System.arraycopy(buffer, 0, headerBytes, headerLen, copyCount);
                        headerLen += copyCount;
                    }
                    if (sha256Digest != null) {
                        sha256Digest.update(buffer, 0, read);
                    }
                    out.write(buffer, 0, read);
                    downloaded += read;

                    int pct = totalBytes > 0
                            ? (int) Math.min(100, Math.round((downloaded * 100.0) / totalBytes))
                            : -1;
                    if (pct != lastReportedPct && (pct == 100 || pct < 0 || pct - lastReportedPct >= 2)) {
                        lastReportedPct = pct;
                        JSObject progress = new JSObject();
                        progress.put("percent", Math.max(0, pct));
                        progress.put("bytesDownloaded", downloaded);
                        progress.put("totalBytes", Math.max(0, totalBytes));
                        notifyListeners("apkDownloadProgress", progress);
                    }
                }
                out.flush();
            }

            if (downloaded < 1024 || headerLen < 2 || headerBytes[0] != 'P' || headerBytes[1] != 'K') {
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
                throw new IllegalStateException("Downloaded file is not a valid Android APK package.");
            }

            if (sha256Digest != null) {
                String actualHex = toHexString(sha256Digest.digest());
                if (!MessageDigest.isEqual(
                        actualHex.getBytes(StandardCharsets.US_ASCII),
                        expectedSha256.getBytes(StandardCharsets.US_ASCII))) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    throw new SecurityException("Downloaded APK failed SHA-256 integrity verification.");
                }
            }

            return downloaded;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String primaryUrl = call.getString("url", "");
        final String rawFallbackUrl = call.getString("fallbackUrl", "");
        final String fallbackUrl = rawFallbackUrl != null ? rawFallbackUrl.trim() : "";
        final boolean primaryAllowed = isAllowedDownloadUrl(primaryUrl, false);
        final boolean fallbackAllowed = !fallbackUrl.isEmpty() && isAllowedDownloadUrl(fallbackUrl, false);
        if (!primaryAllowed && !fallbackAllowed) {
            call.reject("Invalid or unsupported APK download URL.");
            return;
        }
        String rawExpectedSha256 = call.getString("expectedSha256", call.getString("sha256", ""));
        final String expectedSha256 = rawExpectedSha256 != null
                ? rawExpectedSha256.trim().toLowerCase(Locale.US)
                : "";
        if (!expectedSha256.isEmpty() && !expectedSha256.matches("^[0-9a-f]{64}$")) {
            call.reject("Invalid APK SHA-256 checksum configuration.");
            return;
        }

        final Context rawContext = getContext();
        if (rawContext == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        final Context appContext = rawContext.getApplicationContext();

        if (!DOWNLOAD_IN_PROGRESS.compareAndSet(false, true)) {
            call.reject("An update download is already in progress.");
            return;
        }
        CANCEL_REQUESTED.set(false);

        final String fileName = sanitizeApkName(call.getString("fileName", "Ryuxy-update.apk"));
        final long expectedSize = call.getData() != null
                ? Math.max(0L, call.getData().optLong("expectedSize", 0L))
                : 0L;

        try {
            DOWNLOAD_EXECUTOR.execute(() -> {
                File partFile = null;
                try {
                    File updatesDir = getUpdatesDir(appContext);
                    File[] existing = updatesDir.listFiles();
                    if (existing != null) {
                        for (File f : existing) {
                            if (f.isFile()) {
                                //noinspection ResultOfMethodCallIgnored
                                f.delete();
                            }
                        }
                    }

                    partFile = new File(updatesDir, fileName + ".part");
                    File targetFile = new File(updatesDir, fileName);

                    long downloaded = 0;
                    Exception primaryError = null;
                    if (primaryAllowed) {
                        try {
                            downloaded = downloadFromUrlWithRedirects(
                                    primaryUrl,
                                    partFile,
                                    expectedSize,
                                    expectedSha256
                            );
                        } catch (Exception err) {
                            primaryError = err;
                            if (partFile.exists()) {
                                //noinspection ResultOfMethodCallIgnored
                                partFile.delete();
                            }
                        }
                    }

                    if (downloaded <= 0) {
                        if (CANCEL_REQUESTED.get()) {
                            throw new IllegalStateException("Download cancelled.");
                        }
                        if (fallbackAllowed && !fallbackUrl.equals(primaryUrl)) {
                            JSObject resetProgress = new JSObject();
                            resetProgress.put("percent", 0);
                            resetProgress.put("bytesDownloaded", 0L);
                            resetProgress.put("totalBytes", Math.max(0L, expectedSize));
                            notifyListeners("apkDownloadProgress", resetProgress);

                            downloaded = downloadFromUrlWithRedirects(
                                    fallbackUrl,
                                    partFile,
                                    expectedSize,
                                    expectedSha256
                            );
                        } else if (primaryError != null) {
                            throw primaryError;
                        } else {
                            throw new IllegalStateException("APK download URL could not be reached.");
                        }
                    }

                    if (targetFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        targetFile.delete();
                    }
                    if (!partFile.renameTo(targetFile)) {
                        throw new IllegalStateException("Failed to finalize downloaded APK file.");
                    }

                    JSObject finalProgress = new JSObject();
                    finalProgress.put("percent", 100);
                    finalProgress.put("bytesDownloaded", downloaded);
                    finalProgress.put("totalBytes", Math.max(downloaded, expectedSize));
                    notifyListeners("apkDownloadProgress", finalProgress);

                    JSObject result = new JSObject();
                    result.put("filePath", targetFile.getAbsolutePath());
                    result.put("fileName", targetFile.getName());
                    result.put("bytesDownloaded", downloaded);
                    call.resolve(result);
                } catch (Exception e) {
                    if (partFile != null && partFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                    }
                    call.reject(e.getMessage() != null ? e.getMessage() : "APK download failed.");
                } finally {
                    CANCEL_REQUESTED.set(false);
                    DOWNLOAD_IN_PROGRESS.set(false);
                }
            });
        } catch (Exception submitErr) {
            CANCEL_REQUESTED.set(false);
            DOWNLOAD_IN_PROGRESS.set(false);
            call.reject("Unable to start APK download: " + submitErr.getMessage());
        }
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        CANCEL_REQUESTED.set(true);
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    private int getSigningFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private Set<String> extractSigningCertDigests(PackageInfo info) throws Exception {
        Set<String> digests = new HashSet<>();
        if (info == null) return digests;
        Signature[] signatures;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo signingInfo = info.signingInfo;
            if (signingInfo == null) return digests;
            signatures = signingInfo.getApkContentsSigners();
            if (signatures == null || signatures.length == 0) {
                signatures = signingInfo.getSigningCertificateHistory();
            }
        } else {
            signatures = info.signatures;
        }
        if (signatures == null) return digests;
        for (Signature sig : signatures) {
            if (sig == null) continue;
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(sig.toByteArray());
            digests.add(toHexString(hash));
        }
        return digests;
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String rawPath = call.getString("filePath", "");
        if (rawPath == null || rawPath.isEmpty()) {
            call.reject("Missing APK file path.");
            return;
        }
        Context rawContext = getContext();
        if (rawContext == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        Context appContext = rawContext.getApplicationContext();
        try {
            File updatesDir = getUpdatesDir(appContext).getCanonicalFile();
            File apkFile = new File(rawPath).getCanonicalFile();
            if (!apkFile.getPath().startsWith(updatesDir.getPath() + File.separator) || !apkFile.exists()) {
                call.reject("Downloaded APK file was not found. Please download the update again.");
                return;
            }

            PackageManager pm = appContext.getPackageManager();
            String expectedPkg = appContext.getPackageName();
            int signingFlags = getSigningFlags();
            PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), signingFlags);
            if (archiveInfo == null || !expectedPkg.equals(archiveInfo.packageName)) {
                call.reject("Downloaded APK package identifier does not match Ryuxy.");
                return;
            }
            PackageInfo installedInfo = pm.getPackageInfo(expectedPkg, signingFlags);
            Set<String> archiveCerts = extractSigningCertDigests(archiveInfo);
            Set<String> installedCerts = extractSigningCertDigests(installedInfo);
            if (archiveCerts.isEmpty() || installedCerts.isEmpty() || !archiveCerts.equals(installedCerts)) {
                call.reject("Downloaded APK signing certificate does not match the installed app.");
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
                JSObject ret = new JSObject();
                ret.put("started", false);
                ret.put("needsPermission", true);
                call.resolve(ret);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(
                    appContext,
                    expectedPkg + ".fileprovider",
                    apkFile
            );

            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            appContext.startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to launch package installer: " + e.getMessage());
        }
    }

    private Intent buildVideoIntent(
            Uri streamUri,
            String mimeType,
            String targetPackage,
            String title,
            String referer,
            String userAgent
    ) {
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(streamUri, mimeType);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (title != null && !title.trim().isEmpty()) {
            intent.putExtra("title", title.trim());
        }
        ArrayList<String> headersList = new ArrayList<>();
        if (referer != null && !referer.trim().isEmpty()) {
            headersList.add("Referer");
            headersList.add(referer.trim());
        }
        if (userAgent != null && !userAgent.trim().isEmpty()) {
            headersList.add("User-Agent");
            headersList.add(userAgent.trim());
        }
        if (!headersList.isEmpty()) {
            intent.putExtra("headers", headersList.toArray(new String[0]));
        }
        if (targetPackage != null && !targetPackage.trim().isEmpty()) {
            intent.setPackage(targetPackage.trim());
        }
        return intent;
    }

    @PluginMethod
    public void launchVideoIntent(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("Missing video stream URL.");
            return;
        }
        String cleanUrl = rawUrl.trim();
        Uri streamUri;
        try {
            streamUri = Uri.parse(cleanUrl);
            String scheme = streamUri.getScheme() != null ? streamUri.getScheme().toLowerCase(Locale.US) : "";
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                call.reject("Only HTTP/HTTPS video stream URLs are supported.");
                return;
            }
        } catch (Exception e) {
            call.reject("Invalid video stream URL.");
            return;
        }

        String requestedMime = call.getString("mimeType", "");
        String resolvedMime = requestedMime != null ? requestedMime.trim() : "";
        if (resolvedMime.isEmpty()) {
            String lower = cleanUrl.toLowerCase(Locale.US);
            if (lower.contains(".m3u8")) {
                resolvedMime = "application/x-mpegURL";
            } else if (lower.contains(".mp4")) {
                resolvedMime = "video/mp4";
            } else if (lower.contains(".mkv")) {
                resolvedMime = "video/x-matroska";
            } else {
                resolvedMime = "video/*";
            }
        }

        String packageName = call.getString("packageName", "");
        String fallbackPackageName = call.getString("fallbackPackageName", "");
        String title = call.getString("title", "");
        String referer = call.getString("referer", "");
        String userAgent = call.getString("userAgent", "");

        ArrayList<String> candidates = new ArrayList<>();
        if (packageName != null && !packageName.trim().isEmpty()) {
            candidates.add(packageName.trim());
        }
        if (fallbackPackageName != null
                && !fallbackPackageName.trim().isEmpty()
                && !candidates.contains(fallbackPackageName.trim())) {
            candidates.add(fallbackPackageName.trim());
        }
        // Final fallback: system video chooser (empty package -> ACTION_VIEW without specific package, never a web browser)
        candidates.add("");

        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Updater context is unavailable.");
            return;
        }

        for (String pkg : candidates) {
            try {
                Intent intent = buildVideoIntent(streamUri, resolvedMime, pkg, title, referer, userAgent);
                ctx.startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("launched", true);
                ret.put("packageUsed", pkg.isEmpty() ? "system" : pkg);
                call.resolve(ret);
                return;
            } catch (ActivityNotFoundException ignored) {
                // Try next player package or system video chooser
            } catch (Exception e) {
                call.reject("Unable to open video player: " + e.getMessage());
                return;
            }
        }

        call.reject("No compatible external video player app found on this device.");
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        Context rawContext = getContext();
        if (rawContext == null) {
            call.reject("Updater context is unavailable.");
            return;
        }
        Context appContext = rawContext.getApplicationContext();
        if (appContext == null) {
            call.reject("Updater application context is unavailable.");
            return;
        }
        String pkg = appContext.getPackageName();

        Intent mainIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        mainIntent.setAction(RyuxyWidgetProvider.ACTION_REFRESH);
        mainIntent.setPackage(pkg);
        appContext.sendBroadcast(mainIntent);

        Intent radarIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        radarIntent.setAction(RyuxyRadarWidgetProvider.ACTION_REFRESH);
        radarIntent.setPackage(pkg);
        appContext.sendBroadcast(radarIntent);

        Intent rankIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        rankIntent.setAction(RyuxyRankRaphaelWidgetProvider.ACTION_REFRESH);
        rankIntent.setPackage(pkg);
        appContext.sendBroadcast(rankIntent);

        JSObject ret = new JSObject();
        ret.put("refreshed", true);
        call.resolve(ret);
    }
}
