package com.ryuxy.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.os.SystemClock;
import android.util.LruCache;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Comparator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class RyuxyRadarWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_RADAR_WIDGET";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String RADAR_KEY = "ryuxy_radar_data";
    private static final String POSTER_CACHE_DIR = "widget_posters";
    private static final int MAX_DISK_CACHE_FILES = 24;
    private static final int MAX_POSTER_BYTES = 4 * 1024 * 1024;
    private static final int MAX_POSTER_WIDTH = 300;
    private static final int MAX_POSTER_HEIGHT = 450;
    private static final int MAX_POSTER_REDIRECTS = 3;
    private static final int POSTER_CONNECT_TIMEOUT_MS = 1600;
    private static final int POSTER_READ_TIMEOUT_MS = 1800;
    private static final long POSTER_PER_ITEM_DEADLINE_MS = 3200L;
    private static final long ASYNC_BROADCAST_BUDGET_MS = 7500L;

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final LruCache<String, Bitmap> MEMORY_CACHE = new LruCache<>(12);
    private static final Object DISK_CACHE_LOCK = new Object();
    private static final Object WORK_LOCK = new Object();
    private static boolean workerRunning = false;
    private static boolean rerunRequested = false;
    private static boolean rerunForceNetwork = false;
    private static int[] latestWidgetIds = null;
    private static PendingResult latestPending = null;

    private static final class RadarState {
        int id1 = 0;
        String title1 = "No upcoming alerts";
        String meta1 = "Track airing anime to see live countdowns";
        String cover1 = "";
        int id2 = 0;
        String title2 = "";
        String meta2 = "";
        String cover2 = "";
        boolean hasSecond = false;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null) return;
        Context appContext = context.getApplicationContext();
        updateAll(appContext, appWidgetManager, appWidgetIds, null, true);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        Context appContext = context.getApplicationContext();
        if (AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)) {
            final PendingResult pending = goAsync();
            boolean scheduledAsync = false;
            try {
                AppWidgetManager manager = AppWidgetManager.getInstance(appContext);
                int[] ids = intent.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS);
                if (ids == null || ids.length == 0) {
                    ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyRadarWidgetProvider.class));
                }
                scheduledAsync = updateAll(appContext, manager, ids, pending, true);
            } finally {
                if (!scheduledAsync) {
                    safeFinish(pending);
                }
            }
            return;
        }
        super.onReceive(context, intent);
    }

    static void handleInternalAction(Context context, String action, BroadcastReceiver receiver) {
        if (context == null || action == null) return;
        if (!ACTION_REFRESH.equals(action) && !RyuxyWidgetProvider.ACTION_REFRESH.equals(action)) {
            return;
        }
        Context appContext = context.getApplicationContext();
        final PendingResult pending = receiver != null ? receiver.goAsync() : null;
        boolean scheduledAsync = false;
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(appContext);
            int[] ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyRadarWidgetProvider.class));
            scheduledAsync = updateAll(appContext, manager, ids, pending, true);
        } finally {
            if (!scheduledAsync) {
                safeFinish(pending);
            }
        }
    }

    private static void safeFinish(PendingResult pending) {
        if (pending != null) {
            try {
                pending.finish();
            } catch (Exception ignored) {
            }
        }
    }

    private static RadarState readRadarState(Context appContext) {
        RadarState state = new RadarState();
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(RADAR_KEY, null);
        if (raw != null && !raw.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(raw);
                JSONArray items = obj.optJSONArray("items");
                if (items != null && items.length() > 0) {
                    JSONObject first = items.getJSONObject(0);
                    state.id1 = first.optInt("anilistId", 0);
                    state.title1 = first.optString("title", state.title1);
                    state.meta1 = first.optString("alert", state.meta1);
                    state.cover1 = first.optString("coverImage", "");
                }
                if (items != null && items.length() > 1) {
                    JSONObject second = items.getJSONObject(1);
                    state.id2 = second.optInt("anilistId", 0);
                    state.title2 = second.optString("title", "");
                    state.meta2 = second.optString("alert", "");
                    state.cover2 = second.optString("coverImage", "");
                    state.hasSecond = !state.title2.isEmpty();
                }
            } catch (Exception ignored) {
            }
        }
        return state;
    }

    private static Bitmap roundBitmapCorners(Bitmap source, int radiusPx) {
        if (source == null || source.isRecycled()) return null;
        int width = source.getWidth();
        int height = source.getHeight();
        if (width <= 0 || height <= 0) return source;
        try {
            Bitmap output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(output);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setFilterBitmap(true);
            paint.setShader(new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
            RectF rect = new RectF(0f, 0f, width, height);
            float r = Math.min(radiusPx, Math.min(width, height) / 2f);
            canvas.drawRoundRect(rect, r, r, paint);
            return output;
        } catch (Throwable ignored) {
            return source;
        }
    }

    private static void safeUpdateWidget(AppWidgetManager manager, int widgetId, RemoteViews views) {
        try {
            manager.updateAppWidget(widgetId, views);
        } catch (Exception ignored) {
        }
    }

    private static String hashCacheKey(String url) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(url.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(Character.forDigit((b >> 4) & 0xF, 16));
                sb.append(Character.forDigit(b & 0xF, 16));
            }
            return sb.toString();
        } catch (Exception ignored) {
            return String.valueOf(url.hashCode());
        }
    }

    private static File getPosterCacheDir(Context appContext) {
        File dir = new File(appContext.getCacheDir(), POSTER_CACHE_DIR);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private static Bitmap loadCachedPoster(Context appContext, String coverUrl) {
        if (coverUrl == null || !coverUrl.startsWith("https://")) return null;
        Bitmap mem = MEMORY_CACHE.get(coverUrl);
        if (mem != null && !mem.isRecycled()) {
            return mem;
        }
        synchronized (DISK_CACHE_LOCK) {
            try {
                File cacheFile = new File(getPosterCacheDir(appContext), hashCacheKey(coverUrl) + ".jpg");
                if (!cacheFile.isFile() || cacheFile.length() == 0) return null;
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inPreferredConfig = Bitmap.Config.RGB_565;
                Bitmap decoded = BitmapFactory.decodeFile(cacheFile.getAbsolutePath(), opts);
                if (decoded != null) {
                    MEMORY_CACHE.put(coverUrl, decoded);
                    //noinspection ResultOfMethodCallIgnored
                    cacheFile.setLastModified(System.currentTimeMillis());
                }
                return decoded;
            } catch (Exception ignored) {
                return null;
            }
        }
    }

    private static void savePosterToCache(Context appContext, String coverUrl, Bitmap bitmap) {
        if (coverUrl == null || bitmap == null || bitmap.isRecycled()) return;
        MEMORY_CACHE.put(coverUrl, bitmap);
        synchronized (DISK_CACHE_LOCK) {
            File tmpFile = null;
            try {
                File dir = getPosterCacheDir(appContext);
                String baseName = hashCacheKey(coverUrl);
                File targetFile = new File(dir, baseName + ".jpg");
                tmpFile = new File(dir, baseName + ".tmp");
                try (FileOutputStream fos = new FileOutputStream(tmpFile)) {
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 88, fos);
                    fos.flush();
                }
                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!tmpFile.renameTo(targetFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
                File[] files = dir.listFiles();
                if (files != null && files.length > MAX_DISK_CACHE_FILES) {
                    Arrays.sort(files, Comparator.comparingLong(File::lastModified));
                    int toDelete = files.length - MAX_DISK_CACHE_FILES;
                    for (int i = 0; i < toDelete; i++) {
                        //noinspection ResultOfMethodCallIgnored
                        files[i].delete();
                    }
                }
            } catch (Exception ignored) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
            }
        }
    }

    private static boolean updateAll(
            Context context,
            AppWidgetManager manager,
            int[] appWidgetIds,
            PendingResult pending,
            boolean forceNetwork
    ) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return false;
        final Context appContext = context.getApplicationContext();

        RadarState initial = readRadarState(appContext);
        String fCover1 = initial.cover1 != null ? initial.cover1.trim() : "";
        String fCover2 = initial.cover2 != null ? initial.cover2.trim() : "";
        Bitmap cached1 = loadCachedPoster(appContext, fCover1);
        Bitmap cached2 = initial.hasSecond ? loadCachedPoster(appContext, fCover2) : null;

        for (int widgetId : appWidgetIds) {
            RemoteViews views = buildViews(
                    appContext,
                    initial.id1,
                    initial.title1,
                    initial.meta1,
                    initial.id2,
                    initial.title2,
                    initial.meta2,
                    initial.hasSecond
            );
            if (cached1 != null) {
                Bitmap rounded1 = roundBitmapCorners(cached1, 18);
                views.setImageViewBitmap(R.id.radar_poster_1, rounded1 != null ? rounded1 : cached1);
            }
            if (cached2 != null) {
                Bitmap rounded2 = roundBitmapCorners(cached2, 18);
                views.setImageViewBitmap(R.id.radar_poster_2, rounded2 != null ? rounded2 : cached2);
            }
            safeUpdateWidget(manager, widgetId, views);
        }

        boolean need1 = fCover1.startsWith("https://");
        boolean need2 = initial.hasSecond && fCover2.startsWith("https://");
        if (!need1 && !need2) {
            return false;
        }
        if (!forceNetwork && (!need1 || cached1 != null) && (!need2 || cached2 != null)) {
            return false;
        }

        return scheduleCoalescedRefresh(appContext, appWidgetIds.clone(), pending, forceNetwork);
    }

    private static boolean scheduleCoalescedRefresh(
            Context appContext,
            int[] idsCopy,
            PendingResult pending,
            boolean forceNetwork
    ) {
        boolean shouldLaunchWorker = false;
        synchronized (WORK_LOCK) {
            latestWidgetIds = idsCopy;
            if (latestPending != null && latestPending != pending) {
                safeFinish(latestPending);
            }
            latestPending = pending;
            if (forceNetwork) {
                rerunForceNetwork = true;
            }
            if (workerRunning) {
                rerunRequested = true;
                return pending != null;
            }
            workerRunning = true;
            rerunRequested = false;
            shouldLaunchWorker = true;
        }

        if (!shouldLaunchWorker) {
            return pending != null;
        }

        final long batchStartMs = SystemClock.elapsedRealtime();
        try {
            EXECUTOR.execute(() -> {
                try {
                    while (true) {
                        int[] idsToUpdate;
                        boolean fetchNetwork;
                        synchronized (WORK_LOCK) {
                            rerunRequested = false;
                            fetchNetwork = rerunForceNetwork;
                            rerunForceNetwork = false;
                            idsToUpdate = latestWidgetIds;
                        }

                        if (idsToUpdate != null && idsToUpdate.length > 0) {
                            long remainingBudget = ASYNC_BROADCAST_BUDGET_MS - (SystemClock.elapsedRealtime() - batchStartMs);
                            if (remainingBudget > 500L) {
                                runAsyncRefreshPass(appContext, idsToUpdate, fetchNetwork, remainingBudget);
                            }
                        }

                        synchronized (WORK_LOCK) {
                            long elapsed = SystemClock.elapsedRealtime() - batchStartMs;
                            if (rerunRequested && elapsed < ASYNC_BROADCAST_BUDGET_MS - 500L) {
                                continue;
                            }
                            PendingResult toFinish = latestPending;
                            latestPending = null;
                            workerRunning = false;
                            rerunRequested = false;
                            rerunForceNetwork = false;
                            safeFinish(toFinish);
                            break;
                        }
                    }
                } catch (Throwable ignored) {
                    synchronized (WORK_LOCK) {
                        PendingResult toFinish = latestPending;
                        latestPending = null;
                        workerRunning = false;
                        rerunRequested = false;
                        rerunForceNetwork = false;
                        safeFinish(toFinish);
                    }
                }
            });
            return pending != null;
        } catch (Exception ignored) {
            synchronized (WORK_LOCK) {
                if (latestPending == pending) {
                    latestPending = null;
                }
                workerRunning = false;
                rerunRequested = false;
                rerunForceNetwork = false;
            }
            return false;
        }
    }

    private static void runAsyncRefreshPass(
            Context appContext,
            int[] idsCopy,
            boolean forceNetwork,
            long remainingBudgetMs
    ) {
        RadarState state = readRadarState(appContext);
        String fCover1 = state.cover1 != null ? state.cover1.trim() : "";
        String fCover2 = state.cover2 != null ? state.cover2.trim() : "";
        boolean need1 = fCover1.startsWith("https://");
        boolean need2 = state.hasSecond && fCover2.startsWith("https://");
        if (!need1 && !need2) return;

        long startMs = SystemClock.elapsedRealtime();
        Bitmap cached1 = need1 ? loadCachedPoster(appContext, fCover1) : null;
        Bitmap cached2 = need2 ? loadCachedPoster(appContext, fCover2) : null;

        Bitmap b1 = cached1;
        if (need1 && (forceNetwork || cached1 == null)) {
            long budget1 = Math.min(POSTER_PER_ITEM_DEADLINE_MS, remainingBudgetMs);
            Bitmap downloaded1 = downloadPoster(fCover1, budget1);
            if (downloaded1 != null) {
                savePosterToCache(appContext, fCover1, downloaded1);
                b1 = downloaded1;
            }
        }

        long usedMs = SystemClock.elapsedRealtime() - startMs;
        long leftMs = remainingBudgetMs - usedMs;
        Bitmap b2 = cached2;
        if (need2 && (forceNetwork || cached2 == null) && leftMs > 500L) {
            long budget2 = Math.min(POSTER_PER_ITEM_DEADLINE_MS, leftMs);
            Bitmap downloaded2 = downloadPoster(fCover2, budget2);
            if (downloaded2 != null) {
                savePosterToCache(appContext, fCover2, downloaded2);
                b2 = downloaded2;
            }
        }

        if (b1 == null && b2 == null) return;

        RadarState latest = readRadarState(appContext);
        String latestCover1 = latest.cover1 != null ? latest.cover1.trim() : "";
        String latestCover2 = latest.cover2 != null ? latest.cover2.trim() : "";
        boolean attach1 = b1 != null && fCover1.equals(latestCover1);
        boolean attach2 = b2 != null && latest.hasSecond && fCover2.equals(latestCover2);
        if (!attach1 && !attach2) return;

        AppWidgetManager latestManager = AppWidgetManager.getInstance(appContext);
        for (int widgetId : idsCopy) {
            RemoteViews views = buildViews(
                    appContext,
                    latest.id1,
                    latest.title1,
                    latest.meta1,
                    latest.id2,
                    latest.title2,
                    latest.meta2,
                    latest.hasSecond
            );
            if (attach1) {
                Bitmap rounded1 = roundBitmapCorners(b1, 18);
                views.setImageViewBitmap(R.id.radar_poster_1, rounded1 != null ? rounded1 : b1);
            }
            if (attach2) {
                Bitmap rounded2 = roundBitmapCorners(b2, 18);
                views.setImageViewBitmap(R.id.radar_poster_2, rounded2 != null ? rounded2 : b2);
            }
            safeUpdateWidget(latestManager, widgetId, views);
        }
    }

    private static RemoteViews buildViews(
            Context appContext,
            int id1,
            String t1,
            String m1,
            int id2,
            String t2,
            String m2,
            boolean hasSecond
    ) {
        String pkg = appContext.getPackageName();
        RemoteViews views = new RemoteViews(pkg, R.layout.ryuxy_radar_widget);
        views.setTextViewText(R.id.radar_title_1, t1);
        views.setTextViewText(R.id.radar_meta_1, m1);
        views.setViewVisibility(R.id.radar_row_2, hasSecond ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.radar_footer_spacer, hasSecond ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.radar_empty_hint, hasSecond ? View.GONE : View.VISIBLE);
        if (hasSecond) {
            views.setTextViewText(R.id.radar_title_2, t2);
            views.setTextViewText(R.id.radar_meta_2, m2);
        }

        Intent refreshIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        refreshIntent.setAction(ACTION_REFRESH);
        refreshIntent.setPackage(pkg);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
                appContext,
                202,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.radar_refresh_btn, refreshPending);

        Intent launchIntent = appContext.getPackageManager().getLaunchIntentForPackage(pkg);
        if (launchIntent == null) {
            launchIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://home"));
            launchIntent.setPackage(pkg);
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                appContext,
                201,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.radar_root, pi);

        if (id1 > 0) {
            Intent row1Intent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://media/" + id1));
            row1Intent.setPackage(pkg);
            row1Intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent row1Pi = PendingIntent.getActivity(
                    appContext,
                    203,
                    row1Intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.radar_row_1, row1Pi);
        }

        if (hasSecond && id2 > 0) {
            Intent row2Intent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://media/" + id2));
            row2Intent.setPackage(pkg);
            row2Intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent row2Pi = PendingIntent.getActivity(
                    appContext,
                    204,
                    row2Intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.radar_row_2, row2Pi);
        }

        return views;
    }

    private static boolean isSafeHttpsUrl(URL url) {
        if (url == null) return false;
        if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
        String host = url.getHost();
        if (host == null || host.trim().isEmpty()) return false;
        int port = url.getPort();
        if (port != -1 && port != 443) return false;
        String userInfo = url.getUserInfo();
        return userInfo == null || userInfo.isEmpty();
    }

    private static Bitmap downloadPoster(String imageUrl, long totalBudgetMs) {
        if (imageUrl == null || !imageUrl.startsWith("https://")) {
            return null;
        }
        long deadlineMs = SystemClock.elapsedRealtime() + Math.max(700L, totalBudgetMs);
        HttpURLConnection conn = null;
        try {
            String currentUrl = imageUrl.trim();
            for (int hop = 0; hop <= MAX_POSTER_REDIRECTS; hop++) {
                long remainingMs = deadlineMs - SystemClock.elapsedRealtime();
                if (remainingMs <= 150L) return null;

                URL url = new URL(currentUrl);
                if (!isSafeHttpsUrl(url)) return null;

                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout((int) Math.min(POSTER_CONNECT_TIMEOUT_MS, remainingMs));
                conn.setReadTimeout((int) Math.min(POSTER_READ_TIMEOUT_MS, remainingMs));
                conn.setInstanceFollowRedirects(false);
                conn.setRequestProperty("User-Agent", "RyuxyRadarWidget/1.0");
                conn.connect();

                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.trim().isEmpty() || hop >= MAX_POSTER_REDIRECTS) {
                        return null;
                    }
                    URL resolved = new URL(url, location.trim());
                    if (!isSafeHttpsUrl(resolved)) {
                        return null;
                    }
                    currentUrl = resolved.toString();
                    continue;
                }

                if (code != HttpURLConnection.HTTP_OK) return null;
                break;
            }

            if (conn == null) return null;

            byte[] bytes;
            try (InputStream is = conn.getInputStream();
                 ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int totalRead = 0;
                int read;
                while ((read = is.read(buffer)) != -1) {
                    if (SystemClock.elapsedRealtime() > deadlineMs) return null;
                    totalRead += read;
                    if (totalRead > MAX_POSTER_BYTES) return null;
                    baos.write(buffer, 0, read);
                }
                bytes = baos.toByteArray();
            }
            if (bytes.length == 0) return null;

            BitmapFactory.Options boundsOpts = new BitmapFactory.Options();
            boundsOpts.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, boundsOpts);
            if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) return null;

            int sampleSize = 1;
            while ((boundsOpts.outWidth / sampleSize) > MAX_POSTER_WIDTH
                    || (boundsOpts.outHeight / sampleSize) > MAX_POSTER_HEIGHT) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            decodeOpts.inPreferredConfig = Bitmap.Config.RGB_565;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, decodeOpts);
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
