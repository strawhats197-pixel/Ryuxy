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
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class RyuxyRadarWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_RADAR_WIDGET";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String RADAR_KEY = "ryuxy_radar_data";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAll(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction()) || RyuxyWidgetProvider.ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, RyuxyRadarWidgetProvider.class));
            updateAll(context, manager, ids);
        }
    }

    private static void updateAll(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(RADAR_KEY, null);

        String title1 = "No upcoming alerts";
        String meta1 = "Track airing anime to see live countdowns";
        String cover1 = "";
        String title2 = "";
        String meta2 = "";
        String cover2 = "";
        boolean hasSecond = false;

        if (raw != null && !raw.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(raw);
                JSONArray items = obj.optJSONArray("items");
                if (items != null && items.length() > 0) {
                    JSONObject first = items.getJSONObject(0);
                    title1 = first.optString("title", title1);
                    meta1 = first.optString("alert", meta1);
                    cover1 = first.optString("coverImage", "");
                }
                if (items != null && items.length() > 1) {
                    JSONObject second = items.getJSONObject(1);
                    title2 = second.optString("title", "");
                    meta2 = second.optString("alert", "");
                    cover2 = second.optString("coverImage", "");
                    hasSecond = !title2.isEmpty();
                }
            } catch (Exception ignored) {
            }
        }

        final String fTitle1 = title1;
        final String fMeta1 = meta1;
        final String fCover1 = cover1;
        final String fTitle2 = title2;
        final String fMeta2 = meta2;
        final String fCover2 = cover2;
        final boolean fHasSecond = hasSecond;

        for (int widgetId : appWidgetIds) {
            RemoteViews views = buildViews(context, fTitle1, fMeta1, fTitle2, fMeta2, fHasSecond);
            manager.updateAppWidget(widgetId, views);
        }

        if ((!fCover1.isEmpty() && fCover1.startsWith("http")) || (!fCover2.isEmpty() && fCover2.startsWith("http"))) {
            EXECUTOR.execute(() -> {
                Bitmap b1 = fCover1.startsWith("http") ? downloadPoster(fCover1) : null;
                Bitmap b2 = fHasSecond && fCover2.startsWith("http") ? downloadPoster(fCover2) : null;
                for (int widgetId : appWidgetIds) {
                    RemoteViews views = buildViews(context, fTitle1, fMeta1, fTitle2, fMeta2, fHasSecond);
                    if (b1 != null) views.setImageViewBitmap(R.id.radar_poster_1, b1);
                    if (b2 != null && fHasSecond) views.setImageViewBitmap(R.id.radar_poster_2, b2);
                    manager.updateAppWidget(widgetId, views);
                }
            });
        }
    }

    private static RemoteViews buildViews(
            Context context,
            String t1,
            String m1,
            String t2,
            String m2,
            boolean hasSecond
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.ryuxy_radar_widget);
        views.setTextViewText(R.id.radar_title_1, t1);
        views.setTextViewText(R.id.radar_meta_1, m1);
        views.setViewVisibility(R.id.radar_row_2, hasSecond ? View.VISIBLE : View.GONE);
        if (hasSecond) {
            views.setTextViewText(R.id.radar_title_2, t2);
            views.setTextViewText(R.id.radar_meta_2, m2);
        }

        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launchIntent == null) {
            launchIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://ryuxy.app"));
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                context,
                201,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.radar_root, pi);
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
            conn.setRequestProperty("User-Agent", "RyuxyRadarWidget/1.0");
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            try (InputStream is = conn.getInputStream()) {
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = 3;
                return BitmapFactory.decodeStream(is, null, opts);
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
