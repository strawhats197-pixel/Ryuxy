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
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class RyuxyWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_WIDGET";
    public static final String ACTION_INCREMENT_EPISODE = "com.ryuxy.app.ACTION_INCREMENT_EPISODE";
    public static final String ACTION_PREV_ITEM = "com.ryuxy.app.ACTION_PREV_ITEM";
    public static final String ACTION_NEXT_ITEM = "com.ryuxy.app.ACTION_NEXT_ITEM";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_KEY = "ryuxy_widget_data";
    private static final String PENDING_INC_KEY = "ryuxy_widget_pending_inc";
    private static final String POSTER_CACHE_DIR = "widget_posters";
    private static final int MAX_DISK_CACHE_FILES = 24;
    private static final int MAX_POSTER_BYTES = 4 * 1024 * 1024;
    private static final int MAX_POSTER_WIDTH = 300;
    private static final int MAX_POSTER_HEIGHT = 450;
    private static final int MAX_POSTER_REDIRECTS = 3;
    private static final int POSTER_CONNECT_TIMEOUT_MS = 1800;
    private static final int POSTER_READ_TIMEOUT_MS = 2000;
    private static final long POSTER_TOTAL_DEADLINE_MS = 4500L;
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

    private static final class WidgetState {
        int anilistId = 0;
        String title = "Open Ryuxy";
        String progressText = "Ep 0 · Track anime or manga";
        String statusAlert = "Tap to continue watching";
        String coverImage = "";
        String mediaType = "ANIME";
        int progressPct = 0;
        boolean hasAnime = false;
        boolean canCycle = false;
    }

    private static boolean isBookMediaType(String mediaType) {
        if (mediaType == null) return false;
        String upper = mediaType.trim().toUpperCase(Locale.US);
        return "BOOK".equals(upper) || "EPUB".equals(upper) || "PDF".equals(upper);
    }

    private static boolean isChapterMediaType(String mediaType) {
        if (mediaType == null) return false;
        String upper = mediaType.trim().toUpperCase(Locale.US);
        return "MANGA".equals(upper)
                || "MANHWA".equals(upper)
                || "MANHUA".equals(upper)
                || "NOVEL".equals(upper)
                || "LIGHT_NOVEL".equals(upper)
                || "ONE_SHOT".equals(upper);
    }

    private static String unitPrefixForMedia(String mediaType) {
        if (isBookMediaType(mediaType)) return "Pg ";
        if (isChapterMediaType(mediaType)) return "Ch ";
        return "Ep ";
    }

    private static String plusButtonLabelForMedia(String mediaType) {
        if (isBookMediaType(mediaType)) return "+1 Pg";
        if (isChapterMediaType(mediaType)) return "+1 Ch";
        return "+1 Ep";
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null) return;
        Context appContext = context.getApplicationContext();
        updateAllWidgets(appContext, appWidgetManager, appWidgetIds, null, true);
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
                    ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyWidgetProvider.class));
                }
                scheduledAsync = updateAllWidgets(appContext, manager, ids, pending, true);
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
        Context appContext = context.getApplicationContext();
        final PendingResult pending = receiver != null ? receiver.goAsync() : null;
        boolean scheduledAsync = false;
        try {
            if (ACTION_INCREMENT_EPISODE.equals(action)) {
                handleIncrementEpisode(appContext);
                scheduledAsync = refreshNow(appContext, pending, false);
            } else if (ACTION_PREV_ITEM.equals(action)) {
                handleCycleItem(appContext, -1);
                scheduledAsync = refreshNow(appContext, pending, false);
            } else if (ACTION_NEXT_ITEM.equals(action)) {
                handleCycleItem(appContext, 1);
                scheduledAsync = refreshNow(appContext, pending, false);
            } else if (ACTION_REFRESH.equals(action)) {
                scheduledAsync = refreshNow(appContext, pending, true);
            }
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

    private static boolean refreshNow(Context appContext, PendingResult pending, boolean forceNetwork) {
        AppWidgetManager manager = AppWidgetManager.getInstance(appContext);
        int[] ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyWidgetProvider.class));
        return updateAllWidgets(appContext, manager, ids, pending, forceNetwork);
    }

    private static void handleCycleItem(Context appContext, int delta) {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_KEY, null);
        if (rawJson == null || rawJson.isEmpty()) return;

        try {
            JSONObject data = new JSONObject(rawJson);
            JSONArray items = data.optJSONArray("items");
            if (items == null || items.length() <= 1) return;

            int count = items.length();
            int currentIdx = data.optInt("activeIndex", 0);
            int nextIdx = ((currentIdx + delta) % count + count) % count;
            JSONObject selected = items.optJSONObject(nextIdx);
            if (selected == null) return;

            data.put("activeIndex", nextIdx);
            data.put("anilistId", selected.optInt("anilistId", 0));
            data.put("title", selected.optString("title", "Open Ryuxy"));
            data.put("coverImage", selected.optString("coverImage", ""));
            data.put("episodesWatched", selected.optInt("episodesWatched", 0));
            if (selected.isNull("totalEpisodes")) {
                data.put("totalEpisodes", JSONObject.NULL);
            } else {
                data.put("totalEpisodes", selected.optInt("totalEpisodes", 0));
            }
            data.put("progressLabel", selected.optString("progressLabel", "Ep 0"));
            data.put("nextEpisodeAlert", selected.optString("nextEpisodeAlert", ""));
            data.put("seasonStatus", selected.optString("seasonStatus", ""));
            data.put("mediaType", selected.optString("mediaType", "ANIME"));
            data.put("updatedAt", System.currentTimeMillis());

            prefs.edit().putString(WIDGET_KEY, data.toString()).commit();
        } catch (Exception ignored) {
        }
    }

    private static void handleIncrementEpisode(Context appContext) {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_KEY, null);
        if (rawJson == null || rawJson.isEmpty()) return;

        try {
            JSONObject data = new JSONObject(rawJson);
            int anilistId = data.optInt("anilistId", 0);
            if (anilistId <= 0) return;

            int current = data.optInt("episodesWatched", 0);
            int total = data.isNull("totalEpisodes") ? 0 : data.optInt("totalEpisodes", 0);
            int nextEp = (total > 0 && current >= total) ? total : current + 1;
            if (nextEp == current) return;

            String mediaType = data.optString("mediaType", "ANIME");
            String unit = unitPrefixForMedia(mediaType);
            String totalStr = total > 0 ? " / " + total : "";
            String nextLabel = unit + nextEp + totalStr;

            data.put("episodesWatched", nextEp);
            data.put("progressLabel", nextLabel);
            data.put("updatedAt", System.currentTimeMillis());

            JSONArray items = data.optJSONArray("items");
            int activeIdx = data.optInt("activeIndex", 0);
            if (items != null && activeIdx >= 0 && activeIdx < items.length()) {
                JSONObject itemObj = items.optJSONObject(activeIdx);
                if (itemObj != null && itemObj.optInt("anilistId", 0) == anilistId) {
                    itemObj.put("episodesWatched", nextEp);
                    itemObj.put("progressLabel", nextLabel);
                }
            }

            String pendingRaw = prefs.getString(PENDING_INC_KEY, "{}");
            JSONObject pendingMap = new JSONObject(pendingRaw != null && !pendingRaw.isEmpty() ? pendingRaw : "{}");
            String idKey = String.valueOf(anilistId);
            int prevDelta = Math.max(0, pendingMap.optInt(idKey, 0));
            pendingMap.put(idKey, prevDelta + 1);

            prefs.edit()
                    .putString(WIDGET_KEY, data.toString())
                    .putString(PENDING_INC_KEY, pendingMap.toString())
                    .commit();
        } catch (Exception ignored) {
        }
    }

    private static WidgetState readWidgetState(Context appContext) {
        WidgetState state = new WidgetState();
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_KEY, null);
        if (rawJson != null && !rawJson.isEmpty()) {
            try {
                JSONObject data = new JSONObject(rawJson);
                state.anilistId = data.optInt("anilistId", 0);
                state.hasAnime = state.anilistId > 0;
                state.title = data.optString("title", state.title);
                state.mediaType = data.optString("mediaType", "ANIME");
                int watched = data.optInt("episodesWatched", 0);
                int total = data.isNull("totalEpisodes") ? 0 : data.optInt("totalEpisodes", 0);
                String fallbackUnit = unitPrefixForMedia(state.mediaType);
                String fallbackTotal = total > 0 ? " / " + total : "";
                state.progressText = data.optString("progressLabel", fallbackUnit + watched + fallbackTotal);
                if (state.progressText.trim().isEmpty()) {
                    state.progressText = fallbackUnit + watched + fallbackTotal;
                }
                String seasonStatus = data.optString("seasonStatus", "").trim();
                String nextEpAlert = data.optString("nextEpisodeAlert", "").trim();
                if (!seasonStatus.isEmpty()) {
                    state.statusAlert = seasonStatus;
                } else if (!nextEpAlert.isEmpty()) {
                    state.statusAlert = nextEpAlert;
                }
                state.coverImage = data.optString("coverImage", "");
                JSONArray items = data.optJSONArray("items");
                state.canCycle = items != null && items.length() > 1;
                if (total > 0) {
                    state.progressPct = Math.min(100, Math.max(0, (int) Math.round((watched * 100.0) / total)));
                } else if (watched > 0) {
                    state.progressPct = 35;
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
                prunePosterCacheLocked(dir);
            } catch (Exception ignored) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
            }
        }
    }

    private static void prunePosterCacheLocked(File dir) {
        File[] files = dir.listFiles();
        if (files == null || files.length <= MAX_DISK_CACHE_FILES) return;
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        int toDelete = files.length - MAX_DISK_CACHE_FILES;
        for (int i = 0; i < toDelete; i++) {
            //noinspection ResultOfMethodCallIgnored
            files[i].delete();
        }
    }

    private static boolean updateAllWidgets(
            Context context,
            AppWidgetManager manager,
            int[] appWidgetIds,
            PendingResult pending,
            boolean forceNetwork
    ) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return false;
        final Context appContext = context.getApplicationContext();

        WidgetState initialState = readWidgetState(appContext);
        String initialCover = initialState.coverImage != null ? initialState.coverImage.trim() : "";
        Bitmap cachedPoster = loadCachedPoster(appContext, initialCover);

        for (int widgetId : appWidgetIds) {
            RemoteViews views = buildBaseViews(
                    appContext,
                    initialState.anilistId,
                    initialState.title,
                    initialState.progressText,
                    initialState.statusAlert,
                    initialState.progressPct,
                    initialState.hasAnime,
                    initialState.canCycle,
                    initialState.mediaType
            );
            if (cachedPoster != null) {
                Bitmap roundedPoster = roundBitmapCorners(cachedPoster, 24);
                views.setImageViewBitmap(R.id.widget_poster, roundedPoster != null ? roundedPoster : cachedPoster);
                views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
            }
            safeUpdateWidget(manager, widgetId, views);
        }

        if (!initialCover.startsWith("https://")) {
            return false;
        }
        if (cachedPoster != null && !forceNetwork) {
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
                                runAsyncRefreshPass(appContext, idsToUpdate, fetchNetwork, Math.min(POSTER_TOTAL_DEADLINE_MS, remainingBudget));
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
            long timeoutBudgetMs
    ) {
        WidgetState state = readWidgetState(appContext);
        String targetCover = state.coverImage != null ? state.coverImage.trim() : "";
        if (!targetCover.startsWith("https://")) return;

        Bitmap cached = loadCachedPoster(appContext, targetCover);
        Bitmap bitmap = (cached != null && !forceNetwork) ? cached : downloadPoster(targetCover, timeoutBudgetMs);
        if (bitmap == null) {
            bitmap = cached;
        } else {
            savePosterToCache(appContext, targetCover, bitmap);
        }
        if (bitmap == null) return;

        WidgetState latest = readWidgetState(appContext);
        String latestCover = latest.coverImage != null ? latest.coverImage.trim() : "";
        if (!targetCover.equals(latestCover)) return;

        AppWidgetManager latestManager = AppWidgetManager.getInstance(appContext);
        for (int widgetId : idsCopy) {
            RemoteViews views = buildBaseViews(
                    appContext,
                    latest.anilistId,
                    latest.title,
                    latest.progressText,
                    latest.statusAlert,
                    latest.progressPct,
                    latest.hasAnime,
                    latest.canCycle,
                    latest.mediaType
            );
            Bitmap roundedBitmap = roundBitmapCorners(bitmap, 24);
            views.setImageViewBitmap(R.id.widget_poster, roundedBitmap != null ? roundedBitmap : bitmap);
            views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
            safeUpdateWidget(latestManager, widgetId, views);
        }
    }

    private static RemoteViews buildBaseViews(
            Context appContext,
            int anilistId,
            String title,
            String progress,
            String alertText,
            int progressPct,
            boolean hasAnime,
            boolean canCycle,
            String mediaType
    ) {
        String pkg = appContext.getPackageName();
        RemoteViews views = new RemoteViews(pkg, R.layout.ryuxy_widget);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_progress, progress);
        views.setProgressBar(R.id.widget_progressbar, 100, progressPct, false);

        views.setTextViewText(R.id.widget_plus_btn, plusButtonLabelForMedia(mediaType));

        if (alertText != null && !alertText.trim().isEmpty()) {
            views.setTextViewText(R.id.widget_alert, alertText.trim());
            views.setViewVisibility(R.id.widget_alert, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_alert, View.GONE);
        }

        views.setViewVisibility(R.id.widget_plus_btn, hasAnime ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_prev_btn, canCycle ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_next_btn, canCycle ? View.VISIBLE : View.GONE);

        Intent incIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        incIntent.setAction(ACTION_INCREMENT_EPISODE);
        incIntent.setPackage(pkg);
        PendingIntent incPending = PendingIntent.getBroadcast(
                appContext,
                101,
                incIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_plus_btn, incPending);

        Intent prevIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        prevIntent.setAction(ACTION_PREV_ITEM);
        prevIntent.setPackage(pkg);
        PendingIntent prevPending = PendingIntent.getBroadcast(
                appContext,
                102,
                prevIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_prev_btn, prevPending);

        Intent nextIntent = new Intent(appContext, RyuxyWidgetActionReceiver.class);
        nextIntent.setAction(ACTION_NEXT_ITEM);
        nextIntent.setPackage(pkg);
        PendingIntent nextPending = PendingIntent.getBroadcast(
                appContext,
                103,
                nextIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_next_btn, nextPending);

        Intent launchIntent;
        if (anilistId > 0) {
            launchIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://media/" + anilistId));
            launchIntent.setPackage(pkg);
        } else {
            launchIntent = appContext.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launchIntent == null) {
                launchIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://home"));
                launchIntent.setPackage(pkg);
            }
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                appContext,
                100,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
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
        long deadlineMs = SystemClock.elapsedRealtime() + Math.max(800L, totalBudgetMs);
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
                conn.setRequestProperty("User-Agent", "RyuxyWidget/1.0");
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
