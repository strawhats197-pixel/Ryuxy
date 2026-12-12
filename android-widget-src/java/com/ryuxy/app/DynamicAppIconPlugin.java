package com.ryuxy.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

@CapacitorPlugin(name = "DynamicAppIcon")
public class DynamicAppIconPlugin extends Plugin {
    private static final String PREFS_NAME = "ryuxy_dynamic_icon_prefs";
    private static final String KEY_ACTIVE_ICON = "active_icon";

    private static final Map<String, String> ALIAS_MAP;
    static {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("default", "com.ryuxy.app.LauncherDefault");
        map.put("monarch", "com.ryuxy.app.LauncherMonarch");
        map.put("sentinel", "com.ryuxy.app.LauncherSentinel");
        map.put("transcendent", "com.ryuxy.app.LauncherTranscendent");
        map.put("celestial", "com.ryuxy.app.LauncherCelestial");
        map.put("eclipse", "com.ryuxy.app.LauncherEclipse");
        map.put("nova", "com.ryuxy.app.LauncherNova");
        map.put("flame", "com.ryuxy.app.LauncherFlame");
        map.put("ember", "com.ryuxy.app.LauncherEmber");
        map.put("spark", "com.ryuxy.app.LauncherSpark");
        map.put("summer", "com.ryuxy.app.LauncherSummer");
        map.put("fall", "com.ryuxy.app.LauncherFall");
        map.put("winter", "com.ryuxy.app.LauncherWinter");
        map.put("sakura", "com.ryuxy.app.LauncherSakura");
        ALIAS_MAP = Collections.unmodifiableMap(map);
    }

    private boolean isAliasEffectivelyEnabled(PackageManager pm, Context ctx, String key, String aliasName) {
        try {
            int state = pm.getComponentEnabledSetting(new ComponentName(ctx, aliasName));
            if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                return true;
            }
            if (state == PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
                return false;
            }
            return "default".equals(key);
        } catch (Exception ignored) {
            return "default".equals(key);
        }
    }

    private String resolveCurrentlyEnabledKey() {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        for (Map.Entry<String, String> entry : ALIAS_MAP.entrySet()) {
            try {
                int state = pm.getComponentEnabledSetting(new ComponentName(ctx, entry.getValue()));
                if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                    return entry.getKey();
                }
            } catch (Exception ignored) {
                // Ignore missing component query errors on unpatched builds
            }
        }
        String defaultAlias = ALIAS_MAP.get("default");
        if (defaultAlias != null && isAliasEffectivelyEnabled(pm, ctx, "default", defaultAlias)) {
            return "default";
        }
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_ACTIVE_ICON, "default");
        return ALIAS_MAP.containsKey(saved) ? saved : "default";
    }

    @PluginMethod
    public void getActiveIcon(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("activeIcon", resolveCurrentlyEnabledKey());
        ret.put("supported", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String requested = call.getString("icon", "default");
        String normalized = requested == null ? "default" : requested.trim().toLowerCase();
        String targetAlias = ALIAS_MAP.get(normalized);
        if (targetAlias == null) {
            call.reject("Unsupported icon variant: " + requested);
            return;
        }

        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        try {
            String currentActiveKey = resolveCurrentlyEnabledKey();
            String currentActiveAlias = ALIAS_MAP.get(currentActiveKey);
            boolean targetAlreadyEnabled = isAliasEffectivelyEnabled(pm, ctx, normalized, targetAlias);
            boolean othersAlreadyDisabled = true;
            for (Map.Entry<String, String> entry : ALIAS_MAP.entrySet()) {
                if (entry.getKey().equals(normalized)) continue;
                if (isAliasEffectivelyEnabled(pm, ctx, entry.getKey(), entry.getValue())) {
                    othersAlreadyDisabled = false;
                    break;
                }
            }

            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (targetAlias.equals(currentActiveAlias) && targetAlreadyEnabled && othersAlreadyDisabled) {
                if (!normalized.equals(prefs.getString(KEY_ACTIVE_ICON, ""))) {
                    prefs.edit().putString(KEY_ACTIVE_ICON, normalized).apply();
                }
                JSObject ret = new JSObject();
                ret.put("applied", true);
                ret.put("skipped", true);
                ret.put("activeIcon", normalized);
                call.resolve(ret);
                return;
            }

            // Enable the target alias first only if not already explicitly enabled
            if (!targetAlreadyEnabled) {
                pm.setComponentEnabledSetting(
                    new ComponentName(ctx, targetAlias),
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                );
            }

            for (Map.Entry<String, String> entry : ALIAS_MAP.entrySet()) {
                if (entry.getKey().equals(normalized)) continue;
                try {
                    if (isAliasEffectivelyEnabled(pm, ctx, entry.getKey(), entry.getValue())) {
                        pm.setComponentEnabledSetting(
                            new ComponentName(ctx, entry.getValue()),
                            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                            PackageManager.DONT_KILL_APP
                        );
                    }
                } catch (Exception ignored) {
                    // Ignore missing/unpatched alias in older builds
                }
            }

            prefs.edit().putString(KEY_ACTIVE_ICON, normalized).apply();

            JSObject ret = new JSObject();
            ret.put("applied", true);
            ret.put("skipped", false);
            ret.put("activeIcon", normalized);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Unable to switch Android app icon: " + ex.getMessage(), ex);
        }
    }
}
