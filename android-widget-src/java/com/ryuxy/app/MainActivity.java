package com.ryuxy.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RyuxyUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
