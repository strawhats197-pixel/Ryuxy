package com.ryuxy.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class RyuxyWidgetActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (action == null || action.isEmpty()) {
            return;
        }
        Context appContext = context.getApplicationContext();

        if (RyuxyWidgetProvider.ACTION_INCREMENT_EPISODE.equals(action)
                || RyuxyWidgetProvider.ACTION_PREV_ITEM.equals(action)
                || RyuxyWidgetProvider.ACTION_NEXT_ITEM.equals(action)
                || RyuxyWidgetProvider.ACTION_REFRESH.equals(action)) {
            RyuxyWidgetProvider.handleInternalAction(appContext, action, this);
        } else if (RyuxyRadarWidgetProvider.ACTION_REFRESH.equals(action)) {
            RyuxyRadarWidgetProvider.handleInternalAction(appContext, action, this);
        } else if (RyuxyRankRaphaelWidgetProvider.ACTION_REFRESH.equals(action)) {
            RyuxyRankRaphaelWidgetProvider.handleInternalAction(appContext);
        }
    }
}
