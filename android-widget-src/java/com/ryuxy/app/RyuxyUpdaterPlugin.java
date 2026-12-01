package com.ryuxy.app;

import android.content.Intent;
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
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "RyuxyUpdater")
public class RyuxyUpdaterPlugin extends Plugin {
    private static final ExecutorService DOWNLOAD_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final int MAX_REDIRECTS = 8;

    private boolean isAllowedDownloadUrl(String rawUrl) {
        if (rawUrl == null) return false;
        try {
            Uri uri = Uri.parse(rawUrl.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String lowerHost = host.toLowerCase();
            return lowerHost.equals("github.com")
                    || lowerHost.endsWith(".github.com")
                    || lowerHost.equals("githubusercontent.com")
                    || lowerHost.endsWith(".githubusercontent.com");
        } catch (Exception ignored) {
            return false;
        }
    }

    private File getUpdatesDir() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private String sanitizeApkName(String rawName) {
        String clean = rawName == null ? "" : rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (clean.isEmpty()) clean = "Ryuxy-update.apk";
        if (!clean.toLowerCase().endsWith(".apk")) clean = clean + ".apk";
        return clean;
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getContext().getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
            );
            startActivityForResult(call, intent, "handleInstallPermissionResult");
        } catch (Exception e) {
            call.reject("Unable to open unknown-app installation settings: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleInstallPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String url = call.getString("url", "");
        if (!isAllowedDownloadUrl(url)) {
            call.reject("Invalid or unsupported APK download URL.");
            return;
        }
        final String fileName = sanitizeApkName(call.getString("fileName", "Ryuxy-update.apk"));
        final long expectedSize = call.getInt("expectedSize", 0);

        DOWNLOAD_EXECUTOR.execute(() -> {
            File updatesDir = getUpdatesDir();
            File[] existing = updatesDir.listFiles();
            if (existing != null) {
                for (File f : existing) {
                    if (f.isFile()) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }

            File partFile = new File(updatesDir, fileName + ".part");
            File targetFile = new File(updatesDir, fileName);
            HttpURLConnection conn = null;

            try {
                String currentUrl = url;
                int redirects = 0;
                while (true) {
                    if (!isAllowedDownloadUrl(currentUrl)) {
                        throw new SecurityException("Blocked redirect to untrusted host.");
                    }
                    URL parsed = new URL(currentUrl);
                    conn = (HttpURLConnection) parsed.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setRequestProperty("User-Agent", "Ryuxy-Android-Updater");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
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

                long downloaded = 0;
                int lastReportedPct = -1;
                byte[] headerBytes = new byte[4];
                int headerLen = 0;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(partFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (headerLen < 2) {
                            int copyCount = Math.min(2 - headerLen, read);
                            System.arraycopy(buffer, 0, headerBytes, headerLen, copyCount);
                            headerLen += copyCount;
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
                finalProgress.put("totalBytes", Math.max(downloaded, totalBytes));
                notifyListeners("apkDownloadProgress", finalProgress);

                JSObject result = new JSObject();
                result.put("filePath", targetFile.getAbsolutePath());
                result.put("fileName", targetFile.getName());
                result.put("bytesDownloaded", downloaded);
                call.resolve(result);
            } catch (Exception e) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                call.reject(e.getMessage() != null ? e.getMessage() : "APK download failed.");
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String rawPath = call.getString("filePath", "");
        if (rawPath == null || rawPath.isEmpty()) {
            call.reject("Missing APK file path.");
            return;
        }
        try {
            File updatesDir = getUpdatesDir().getCanonicalFile();
            File apkFile = new File(rawPath).getCanonicalFile();
            if (!apkFile.getPath().startsWith(updatesDir.getPath() + File.separator) || !apkFile.exists()) {
                call.reject("Downloaded APK file was not found. Please download the update again.");
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getContext().getPackageManager().canRequestPackageInstalls()) {
                JSObject ret = new JSObject();
                ret.put("started", false);
                ret.put("needsPermission", true);
                call.resolve(ret);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
            );

            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to launch package installer: " + e.getMessage());
        }
    }
}
