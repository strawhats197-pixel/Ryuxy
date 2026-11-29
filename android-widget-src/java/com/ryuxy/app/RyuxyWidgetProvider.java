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
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String WIDGET_KEY = "ryuxy_widget_data";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAllWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, RyuxyWidgetProvider.class));
            updateAllWidgets(context, manager, ids);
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

        if (rawJson != null && !rawJson.isEmpty()) {
            try {
                JSONObject data = new JSONObject(rawJson);
                title = data.optString("title", title);
                progressText = data.optString("progressLabel", progressText);
                statusAlert = data.optString("seasonStatus", data.optString("nextEpisodeAlert", statusAlert));
                coverImage = data.optString("coverImage", "");
            } catch (Exception ignored) {
            }
        }

        final String finalTitle = title;
        final String finalProgress = progressText;
        final String finalAlert = statusAlert;
        final String finalCover = coverImage;

        for (int widgetId : appWidgetIds) {
            RemoteViews views = buildBaseViews(context, finalTitle, finalProgress, finalAlert);
            manager.updateAppWidget(widgetId, views);
        }

        if (!finalCover.isEmpty() && finalCover.startsWith("http")) {
            EXECUTOR.execute(() -> {
                Bitmap bitmap = downloadPoster(finalCover);
                if (bitmap == null) return;
                for (int widgetId : appWidgetIds) {
                    RemoteViews views = buildBaseViews(context, finalTitle, finalProgress, finalAlert);
                    views.setImageViewBitmap(R.id.widget_poster, bitmap);
                    views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
                    manager.updateAppWidget(widgetId, views);
                }
            });
        }
    }

    private static RemoteViews buildBaseViews(Context context, String title, String progress, String alertText) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.ryuxy_widget);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_progress, progress);

        if (alertText != null && !alertText.trim().isEmpty()) {
            views.setTextViewText(R.id.widget_alert, alertText.trim());
            views.setViewVisibility(R.id.widget_alert, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_alert, View.GONE);
        }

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
