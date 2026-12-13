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

    private static final Map<String, String> ALIAS_MAP;
    private static final Map<String, String> LEGACY_REMAP;
    static {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("default", "com.ryuxy.app.LauncherDefault");
        map.put("sakura", "com.ryuxy.app.LauncherSakura");
        map.put("summer", "com.ryuxy.app.LauncherSummer");
        map.put("fall", "com.ryuxy.app.LauncherFall");
        map.put("winter", "com.ryuxy.app.LauncherWinter");
        ALIAS_MAP = Collections.unmodifiableMap(map);

        Map<String, String> legacy = new LinkedHashMap<>();
        legacy.put("spring", "sakura");
        legacy.put("newbie", "default");
        legacy.put("wanderer", "default");
        legacy.put("otaku", "default");
        legacy.put("knight", "default");
        legacy.put("elite", "default");
        legacy.put("emperor", "default");
        legacy.put("transcended", "default");
        legacy.put("sentinel", "default");
        legacy.put("monarch", "default");
        legacy.put("spark", "default");
        legacy.put("ember", "default");
        legacy.put("flame", "default");
        legacy.put("nova", "default");
        legacy.put("eclipse", "default");
        legacy.put("celestial", "default");
        legacy.put("transcendent", "default");
        LEGACY_REMAP = Collections.unmodifiableMap(legacy);
    }

    private String normalizeIconKey(String raw) {
        if (raw == null) {
            return "default";
        }
        String key = raw.trim().toLowerCase(Locale.US);
        if (ALIAS_MAP.containsKey(key)) {
            return key;
        }
        String mapped = LEGACY_REMAP.get(key);
        return mapped != null ? mapped : key;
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
            return "default".equals(key);
        } catch (Exception ignored) {
            return "default".equals(key);
        }
    }

    private String resolveCurrentlyEnabledKey(Context ctx) {
        if (ctx == null) {
            return "default";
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
        String defaultAlias = ALIAS_MAP.get("default");
        if (defaultAlias != null && isAliasEffectivelyEnabled(pm, ctx, "default", defaultAlias)) {
            return "default";
        }
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = normalizeIconKey(prefs.getString(KEY_ACTIVE_ICON, "default"));
        return ALIAS_MAP.containsKey(saved) ? saved : "default";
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
        ret.put("activeIcon", supported ? resolveCurrentlyEnabledKey(ctx) : "default");
        ret.put("supported", supported);
        call.resolve(ret);
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String requested = call.getString("icon", "default");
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
        String previousSaved = prefs.getString(KEY_ACTIVE_ICON, "default");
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
