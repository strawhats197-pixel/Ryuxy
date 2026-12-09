package com.ryuxy.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONObject;

public class RyuxyRankRaphaelWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.ryuxy.app.ACTION_REFRESH_RANK_WIDGET";
    private static final String PREFS_NAME = "CapacitorStorage";
    private static final String RANK_KEY = "ryuxy_rank_data";
    private static final int EMBER_XP_THRESHOLD = 1000;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAll(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction()) || RyuxyWidgetProvider.ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, RyuxyRankRaphaelWidgetProvider.class));
            updateAll(context, manager, ids);
        }
    }

    private static void updateAll(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        if (appWidgetIds == null || appWidgetIds.length == 0) return;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(RANK_KEY, null);

        String rankTier = "SPARK";
        String levelTitle = "Level 1 · Member";
        String xpLabel = "0 / " + EMBER_XP_THRESHOLD + " XP → Ember";
        String streakLabel = "0d Streak";
        int xpPct = 10;

        if (raw != null && !raw.isEmpty()) {
            try {
                JSONObject data = new JSONObject(raw);
                rankTier = data.optString("seasonalRank", rankTier).toUpperCase();
                int lvl = data.optInt("lifetimeLevel", 1);
                String roleLabel = data.optString("roleLabel", "").trim();
                levelTitle = roleLabel.isEmpty() ? "Level " + lvl : "Lv." + lvl + " · " + roleLabel;
                xpLabel = data.optString("xpSummary", xpLabel);
                int streak = data.optInt("dailyStreak", 0);
                streakLabel = streak + "d Streak";
                xpPct = Math.min(100, Math.max(5, data.optInt("xpProgressPct", 10)));
            } catch (Exception ignored) {
            }
        }

        for (int widgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.ryuxy_rank_widget);
            views.setTextViewText(R.id.rank_tier_badge, rankTier);
            views.setTextViewText(R.id.rank_level_title, levelTitle);
            views.setTextViewText(R.id.rank_xp_label, xpLabel);
            views.setTextViewText(R.id.rank_streak, streakLabel);
            views.setProgressBar(R.id.rank_progressbar, 100, xpPct, false);

            Intent rootIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (rootIntent == null) {
                rootIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://home"));
            }
            rootIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent rootPending = PendingIntent.getActivity(
                    context,
                    301,
                    rootIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.rank_root, rootPending);

            Intent raphaelIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("ryuxy://raphael"));
            raphaelIntent.setPackage(context.getPackageName());
            raphaelIntent.putExtra("open_raphael", true);
            raphaelIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent raphaelPending = PendingIntent.getActivity(
                    context,
                    302,
                    raphaelIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.rank_raphael_btn, raphaelPending);

            manager.updateAppWidget(widgetId, views);
        }
    }
}
