package com.ryuxy.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class RyuxyWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_WIDGET";
    public static final String ACTION_INCREMENT_EPISODE = "com.ryuxy.app.ACTION_INCREMENT_EPISODE";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_KEY = "ryuxy_widget_data";
    private static final String PENDING_INC_KEY = "ryuxy_widget_pending_inc";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAllWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (ACTION_INCREMENT_EPISODE.equals(action)) {
            handleIncrementEpisode(context);
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, RyuxyWidgetProvider.class));
            updateAllWidgets(context, manager, ids);
        } else if (ACTION_REFRESH.equals(action)) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, RyuxyWidgetProvider.class));
            updateAllWidgets(context, manager, ids);
        }
    }

    private static void handleIncrementEpisode(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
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

            data.put("episodesWatched", nextEp);
            String totalStr = total > 0 ? " / " + total : "";
            data.put("progressLabel", "Episode " + nextEp + totalStr);
            data.put("updatedAt", System.currentTimeMillis());

            String pendingRaw = prefs.getString(PENDING_INC_KEY, "{}");
            JSONObject pendingMap = new JSONObject(pendingRaw != null && !pendingRaw.isEmpty() ? pendingRaw : "{}");
            pendingMap.put(String.valueOf(anilistId), nextEp);

            prefs.edit()
                    .putString(WIDGET_KEY, data.toString())
                    .putString(PENDING_INC_KEY, pendingMap.toString())
                    .apply();
        } catch (Exception ignored) {
        }
    }

    private static void updateAllWidgets(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WIDGET_KEY, null);

        String title = "Open Ryuxy";
        String progressText = "Track your currently watching anime";
        String statusAlert = "Tap to continue watching";
        String coverImage = "";
        int progressPct = 0;
        boolean hasAnime = false;

        if (rawJson != null && !rawJson.isEmpty()) {
            try {
                JSONObject data = new JSONObject(rawJson);
                int anilistId = data.optInt("anilistId", 0);
                hasAnime = anilistId > 0;
                title = data.optString("title", title);
                progressText = data.optString("progressLabel", progressText);
                statusAlert = data.optString("seasonStatus", data.optString("nextEpisodeAlert", statusAlert));
                coverImage = data.optString("coverImage", "");
                int watched = data.optInt("episodesWatched", 0);
                int total = data.isNull("totalEpisodes") ? 0 : data.optInt("totalEpisodes", 0);
                if (total > 0) {
                    progressPct = Math.min(100, Math.max(0, (int) Math.round((watched * 100.0) / total)));
                } else if (watched > 0) {
                    progressPct = 35;
                }
            } catch (Exception ignored) {
            }
        }

        final String finalTitle = title;
        final String finalProgress = progressText;
        final String finalAlert = statusAlert;
        final String finalCover = coverImage;
        final int finalPct = progressPct;
        final boolean finalHasAnime = hasAnime;

        for (int widgetId : appWidgetIds) {
            RemoteViews views = buildBaseViews(context, finalTitle, finalProgress, finalAlert, finalPct, finalHasAnime);
            manager.updateAppWidget(widgetId, views);
        }

        if (!finalCover.isEmpty() && finalCover.startsWith("http")) {
            EXECUTOR.execute(() -> {
                Bitmap bitmap = downloadPoster(finalCover);
                if (bitmap == null) return;
                for (int widgetId : appWidgetIds) {
                    RemoteViews views = buildBaseViews(context, finalTitle, finalProgress, finalAlert, finalPct, finalHasAnime);
                    views.setImageViewBitmap(R.id.widget_poster, bitmap);
                    views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
                    manager.updateAppWidget(widgetId, views);
                }
            });
        }
    }

    private static RemoteViews buildBaseViews(
            Context context,
            String title,
            String progress,
            String alertText,
            int progressPct,
            boolean hasAnime
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.ryuxy_widget);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_progress, progress);
        views.setProgressBar(R.id.widget_progressbar, 100, progressPct, false);

        if (alertText != null && !alertText.trim().isEmpty()) {
            views.setTextViewText(R.id.widget_alert, alertText.trim());
            views.setViewVisibility(R.id.widget_alert, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_alert, View.GONE);
        }

        views.setViewVisibility(R.id.widget_plus_btn, hasAnime ? View.VISIBLE : View.GONE);

        Intent incIntent = new Intent(context, RyuxyWidgetProvider.class);
        incIntent.setAction(ACTION_INCREMENT_EPISODE);
        PendingIntent incPending = PendingIntent.getBroadcast(
                context,
                101,
                incIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_plus_btn, incPending);

        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launchIntent == null) {
            launchIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://ryuxy.app"));
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
        return views;
    }

    private static Bitmap downloadPoster(String imageUrl) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(imageUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(4500);
            conn.setReadTimeout(4500);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "RyuxyWidget/1.0");
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            try (InputStream is = conn.getInputStream()) {
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = 2;
                return BitmapFactory.decodeStream(is, null, opts);
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
