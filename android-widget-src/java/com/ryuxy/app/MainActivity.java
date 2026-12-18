package com.ryuxy.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RyuxyUpdaterPlugin.class);
        registerPlugin(DynamicAppIconPlugin.class);
        registerPlugin(RyuxySharePlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent, true);
    }

    private void handleShareIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            return;
        }
        RyuxySharePlugin.captureIntent(
                getApplicationContext(),
                intent,
                dispatchImmediately ? getBridge() : null);
    }
}
