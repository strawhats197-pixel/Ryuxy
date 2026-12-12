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
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

public class RyuxyWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_WIDGET";
    public static final String ACTION_INCREMENT_EPISODE = "com.ryuxy.app.ACTION_INCREMENT_EPISODE";
    public static final String ACTION_PREV_ITEM = "com.ryuxy.app.ACTION_PREV_ITEM";
    public static final String ACTION_NEXT_ITEM = "com.ryuxy.app.ACTION_NEXT_ITEM";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_KEY = "ryuxy_widget_data";
    private static final String PENDING_INC_KEY = "ryuxy_widget_pending_inc";
    private static final int MAX_POSTER_BYTES = 4 * 1024 * 1024;
    private static final int MAX_POSTER_WIDTH = 300;
    private static final int MAX_POSTER_HEIGHT = 450;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final AtomicLong REFRESH_GENERATION = new AtomicLong(0L);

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
        Context appContext = context.getApplicationContext();
        updateAllWidgets(appContext, appWidgetManager, appWidgetIds, null);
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
                scheduledAsync = updateAllWidgets(appContext, manager, ids, pending);
            } finally {
                if (!scheduledAsync && pending != null) {
                    pending.finish();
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
                scheduledAsync = refreshNow(appContext, pending);
            } else if (ACTION_PREV_ITEM.equals(action)) {
                handleCycleItem(appContext, -1);
                scheduledAsync = refreshNow(appContext, pending);
            } else if (ACTION_NEXT_ITEM.equals(action)) {
                handleCycleItem(appContext, 1);
                scheduledAsync = refreshNow(appContext, pending);
            } else if (ACTION_REFRESH.equals(action)) {
                scheduledAsync = refreshNow(appContext, pending);
            }
        } finally {
            if (!scheduledAsync && pending != null) {
                pending.finish();
            }
        }
    }

    private static boolean refreshNow(Context appContext, PendingResult pending) {
        AppWidgetManager manager = AppWidgetManager.getInstance(appContext);
        int[] ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyWidgetProvider.class));
        return updateAllWidgets(appContext, manager, ids, pending);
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

            prefs.edit().putString(WIDGET_KEY, data.toString()).apply();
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
                    .apply();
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

    private static void safeUpdateWidget(AppWidgetManager manager, int widgetId, RemoteViews views) {
        try {
            manager.updateAppWidget(widgetId, views);
        } catch (Exception ignored) {
        }
    }

    private static boolean updateAllWidgets(
            Context context,
            AppWidgetManager manager,
            int[] appWidgetIds,
            PendingResult pending
    ) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return false;
        final Context appContext = context.getApplicationContext();

        WidgetState initialState = readWidgetState(appContext);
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
            safeUpdateWidget(manager, widgetId, views);
        }

        final String finalCover = initialState.coverImage != null ? initialState.coverImage.trim() : "";
        if (!finalCover.isEmpty() && finalCover.startsWith("https://")) {
            final long generation = REFRESH_GENERATION.incrementAndGet();
            final int[] idsCopy = appWidgetIds.clone();
            try {
                EXECUTOR.execute(() -> {
                    try {
                        if (generation != REFRESH_GENERATION.get()) {
                            return;
                        }
                        Bitmap bitmap = downloadPoster(finalCover);
                        if (bitmap == null || generation != REFRESH_GENERATION.get()) {
                            return;
                        }
                        WidgetState latest = readWidgetState(appContext);
                        String latestCover = latest.coverImage != null ? latest.coverImage.trim() : "";
                        if (!finalCover.equals(latestCover)) return;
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
                            views.setImageViewBitmap(R.id.widget_poster, bitmap);
                            views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
                            safeUpdateWidget(latestManager, widgetId, views);
                        }
                    } finally {
                        if (pending != null) {
                            pending.finish();
                        }
                    }
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
        return false;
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

    private static Bitmap downloadPoster(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("https://")) {
            return null;
        }
        HttpURLConnection conn = null;
        try {
            URL url = new URL(imageUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(2500);
            conn.setReadTimeout(2500);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "RyuxyWidget/1.0");
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;

            byte[] bytes;
            try (InputStream is = conn.getInputStream();
                 ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int totalRead = 0;
                int read;
                while ((read = is.read(buffer)) != -1) {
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
