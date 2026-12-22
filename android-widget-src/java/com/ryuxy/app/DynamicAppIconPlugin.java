package com.ryuxy.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

@CapacitorPlugin(name = "DynamicAppIcon")
public class DynamicAppIconPlugin extends Plugin {
    private static final String PREFS_NAME = "ryuxy_dynamic_icon_prefs";
    private static final String KEY_ACTIVE_ICON = "active_icon";
    private static final String DEFAULT_KEY = "ryuxy_01";

    private static final Map<String, String> ALIAS_MAP;
    static {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("ryuxy_01", "com.ryuxy.app.LauncherRyuxy01");
        map.put("ryuxy_02", "com.ryuxy.app.LauncherRyuxy02");
        map.put("ryuxy_03", "com.ryuxy.app.LauncherRyuxy03");
        map.put("ryuxy_04", "com.ryuxy.app.LauncherRyuxy04");
        map.put("ryuxy_05", "com.ryuxy.app.LauncherRyuxy05");
        map.put("ryuxy_06", "com.ryuxy.app.LauncherRyuxy06");
        map.put("ryuxy_07", "com.ryuxy.app.LauncherRyuxy07");
        map.put("ryuxy_08", "com.ryuxy.app.LauncherRyuxy08");
        map.put("ryuxy_09", "com.ryuxy.app.LauncherRyuxy09");
        map.put("ryuxy_10", "com.ryuxy.app.LauncherRyuxy10");
        map.put("ryuxy_11", "com.ryuxy.app.LauncherRyuxy11");
        map.put("ryuxy_12", "com.ryuxy.app.LauncherRyuxy12");
        ALIAS_MAP = Collections.unmodifiableMap(map);
    }

    private String normalizeIconKey(String raw) {
        if (raw == null) {
            return DEFAULT_KEY;
        }
        String key = raw.trim().toLowerCase(Locale.US);
        if (ALIAS_MAP.containsKey(key)) {
            return key;
        }
        return DEFAULT_KEY;
    }

    @SuppressWarnings("deprecation")
    private int getDisabledComponentLookupFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                ? PackageManager.MATCH_DISABLED_COMPONENTS
                : PackageManager.GET_DISABLED_COMPONENTS;
    }

    private boolean isAliasRegistered(PackageManager pm, Context ctx, String aliasName) {
        try {
            pm.getActivityInfo(new ComponentName(ctx, aliasName), getDisabledComponentLookupFlags());
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean areAliasesRegistered(PackageManager pm, Context ctx) {
        for (String aliasName : ALIAS_MAP.values()) {
            if (!isAliasRegistered(pm, ctx, aliasName)) {
                return false;
            }
        }
        return true;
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
            return DEFAULT_KEY.equals(key);
        } catch (Exception ignored) {
            return DEFAULT_KEY.equals(key);
        }
    }

    private String resolveCurrentlyEnabledKey(Context ctx) {
        if (ctx == null) {
            return DEFAULT_KEY;
        }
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
        String defaultAlias = ALIAS_MAP.get(DEFAULT_KEY);
        if (defaultAlias != null && isAliasEffectivelyEnabled(pm, ctx, DEFAULT_KEY, defaultAlias)) {
            return DEFAULT_KEY;
        }
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = normalizeIconKey(prefs.getString(KEY_ACTIVE_ICON, DEFAULT_KEY));
        return ALIAS_MAP.containsKey(saved) ? saved : DEFAULT_KEY;
    }

    @PluginMethod
    public void getActiveIcon(PluginCall call) {
        Context rawContext = getContext();
        if (rawContext == null) {
            call.reject("DynamicAppIcon context is unavailable.");
            return;
        }
        Context ctx = rawContext.getApplicationContext();
        if (ctx == null) {
            call.reject("DynamicAppIcon application context is unavailable.");
            return;
        }
        PackageManager pm = ctx.getPackageManager();
        boolean supported = areAliasesRegistered(pm, ctx);
        JSObject ret = new JSObject();
        ret.put("activeIcon", supported ? resolveCurrentlyEnabledKey(ctx) : DEFAULT_KEY);
        ret.put("supported", supported);
        call.resolve(ret);
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String requested = call.getString("icon", DEFAULT_KEY);
        String normalized = normalizeIconKey(requested);
        String targetAlias = ALIAS_MAP.get(normalized);
        if (targetAlias == null) {
            call.reject("Unsupported icon variant: " + requested);
            return;
        }

        Context rawContext = getContext();
        if (rawContext == null) {
            call.reject("DynamicAppIcon context is unavailable.");
            return;
        }
        Context ctx = rawContext.getApplicationContext();
        if (ctx == null) {
            call.reject("DynamicAppIcon application context is unavailable.");
            return;
        }
        PackageManager pm = ctx.getPackageManager();
        if (!isAliasRegistered(pm, ctx, targetAlias)) {
            call.reject("DynamicAppIcon alias is not registered in this build.");
            return;
        }

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String previousSaved = prefs.getString(KEY_ACTIVE_ICON, DEFAULT_KEY);
        try {
            String currentActiveKey = resolveCurrentlyEnabledKey(ctx);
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

            if (targetAlias.equals(currentActiveAlias) && targetAlreadyEnabled && othersAlreadyDisabled) {
                if (!normalized.equals(prefs.getString(KEY_ACTIVE_ICON, ""))) {
                    prefs.edit().putString(KEY_ACTIVE_ICON, normalized).commit();
                }
                JSObject ret = new JSObject();
                ret.put("applied", true);
                ret.put("skipped", true);
                ret.put("activeIcon", normalized);
                call.resolve(ret);
                return;
            }

            // Persist selection synchronously before mutating launcher component state
            prefs.edit().putString(KEY_ACTIVE_ICON, normalized).commit();

            // Enable target alias FIRST with DONT_KILL_APP so launcher always has >=1 icon
            if (!targetAlreadyEnabled) {
                pm.setComponentEnabledSetting(
                    new ComponentName(ctx, targetAlias),
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                );
            }

            // Disable every other alias with DONT_KILL_APP so strictly 1 alias stays enabled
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

            JSObject ret = new JSObject();
            ret.put("applied", true);
            ret.put("skipped", false);
            ret.put("activeIcon", normalized);
            call.resolve(ret);
        } catch (Exception ex) {
            prefs.edit().putString(KEY_ACTIVE_ICON, previousSaved).commit();
            call.reject("Unable to switch Android app icon: " + ex.getMessage(), ex);
        }
    }
}
