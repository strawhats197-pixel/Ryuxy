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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

public class RyuxyRadarWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_RADAR_WIDGET";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String RADAR_KEY = "ryuxy_radar_data";
    private static final int MAX_POSTER_BYTES = 4 * 1024 * 1024;
    private static final int MAX_POSTER_WIDTH = 300;
    private static final int MAX_POSTER_HEIGHT = 450;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final AtomicLong REFRESH_GENERATION = new AtomicLong(0L);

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
        Context appContext = context.getApplicationContext();
        updateAll(appContext, appWidgetManager, appWidgetIds, null);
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
                scheduledAsync = updateAll(appContext, manager, ids, pending);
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
        if (!ACTION_REFRESH.equals(action) && !RyuxyWidgetProvider.ACTION_REFRESH.equals(action)) {
            return;
        }
        Context appContext = context.getApplicationContext();
        final PendingResult pending = receiver != null ? receiver.goAsync() : null;
        boolean scheduledAsync = false;
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(appContext);
            int[] ids = manager.getAppWidgetIds(new ComponentName(appContext, RyuxyRadarWidgetProvider.class));
            scheduledAsync = updateAll(appContext, manager, ids, pending);
        } finally {
            if (!scheduledAsync && pending != null) {
                pending.finish();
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

    private static void safeUpdateWidget(AppWidgetManager manager, int widgetId, RemoteViews views) {
        try {
            manager.updateAppWidget(widgetId, views);
        } catch (Exception ignored) {
        }
    }

    private static boolean updateAll(
            Context context,
            AppWidgetManager manager,
            int[] appWidgetIds,
            PendingResult pending
    ) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return false;
        final Context appContext = context.getApplicationContext();

        RadarState initial = readRadarState(appContext);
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
            safeUpdateWidget(manager, widgetId, views);
        }

        final String fCover1 = initial.cover1 != null ? initial.cover1.trim() : "";
        final String fCover2 = initial.cover2 != null ? initial.cover2.trim() : "";
        final boolean need1 = fCover1.startsWith("https://");
        final boolean need2 = initial.hasSecond && fCover2.startsWith("https://");

        if (need1 || need2) {
            final long generation = REFRESH_GENERATION.incrementAndGet();
            final int[] idsCopy = appWidgetIds.clone();
            try {
                EXECUTOR.execute(() -> {
                    try {
                        if (generation != REFRESH_GENERATION.get()) {
                            return;
                        }
                        Bitmap b1 = need1 ? downloadPoster(fCover1) : null;
                        if (generation != REFRESH_GENERATION.get()) {
                            return;
                        }
                        Bitmap b2 = need2 ? downloadPoster(fCover2) : null;
                        if ((b1 == null && b2 == null) || generation != REFRESH_GENERATION.get()) {
                            return;
                        }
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
                            if (attach1) views.setImageViewBitmap(R.id.radar_poster_1, b1);
                            if (attach2) views.setImageViewBitmap(R.id.radar_poster_2, b2);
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

    private static Bitmap downloadPoster(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("https://")) {
            return null;
        }
        HttpURLConnection conn = null;
        try {
            URL url = new URL(imageUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(2000);
            conn.setReadTimeout(2000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "RyuxyRadarWidget/1.0");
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
