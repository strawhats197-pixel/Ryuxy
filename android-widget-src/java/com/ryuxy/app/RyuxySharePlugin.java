package com.ryuxy.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "RyuxyShare")
public class RyuxySharePlugin extends Plugin {
    private static final Object LOCK = new Object();
    private static final Pattern URL_PATTERN = Pattern.compile("https?://[^\\s<>\"'`\\)\\]]+");
    private static JSObject pendingShare = null;

    @SuppressWarnings("deprecation")
    private static Uri extractStreamUri(Intent intent) {
        if (intent == null) {
            return null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private static String extractFirstHttpUrl(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return null;
        }
        Matcher matcher = URL_PATTERN.matcher(raw);
        if (matcher.find()) {
            return matcher.group(0);
        }
        return null;
    }

    private static String decodeUriToCompressedDataUrl(Context ctx, Uri uri) {
        if (ctx == null || uri == null) {
            return null;
        }
        ContentResolver resolver = ctx.getContentResolver();
        if (resolver == null) {
            return null;
        }
        try {
            BitmapFactory.Options boundsOpts = new BitmapFactory.Options();
            boundsOpts.inJustDecodeBounds = true;
            try (InputStream boundStream = resolver.openInputStream(uri)) {
                if (boundStream == null) {
                    return null;
                }
                BitmapFactory.decodeStream(boundStream, null, boundsOpts);
            }

            int width = boundsOpts.outWidth;
            int height = boundsOpts.outHeight;
            if (width <= 0 || height <= 0) {
                return null;
            }

            int sampleSize = 1;
            int maxDim = 1280;
            while ((width / sampleSize) > maxDim * 2 || (height / sampleSize) > maxDim * 2) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap decoded;
            try (InputStream imgStream = resolver.openInputStream(uri)) {
                if (imgStream == null) {
                    return null;
                }
                decoded = BitmapFactory.decodeStream(imgStream, null, decodeOpts);
            }
            if (decoded == null) {
                return null;
            }

            int curW = decoded.getWidth();
            int curH = decoded.getHeight();
            float scale = Math.min(1f, (float) maxDim / (float) Math.max(curW, curH));
            Bitmap working = decoded;
            if (scale < 0.99f) {
                int targetW = Math.max(120, Math.round(curW * scale));
                int targetH = Math.max(120, Math.round(curH * scale));
                working = Bitmap.createScaledBitmap(decoded, targetW, targetH, true);
                if (working != decoded) {
                    decoded.recycle();
                }
            }

            int[] qualities = new int[] {84, 72, 60, 48};
            byte[] bestBytes = null;
            for (int q : qualities) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                working.compress(Bitmap.CompressFormat.JPEG, q, out);
                byte[] bytes = out.toByteArray();
                bestBytes = bytes;
                // Keep encoded payload cleanly below Firestore 450,000 char cap
                if (bytes.length <= 280_000) {
                    break;
                }
            }
            working.recycle();
            if (bestBytes == null || bestBytes.length == 0 || bestBytes.length > 330_000) {
                return null;
            }
            String b64 = Base64.encodeToString(bestBytes, Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        }
    }

    public static void captureIntent(Context ctx, Intent intent, Bridge bridge) {
        if (intent == null) {
            return;
        }
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action)) {
            return;
        }

        String mimeType = intent.getType();
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String titleExtra = intent.getStringExtra(Intent.EXTRA_TITLE);
        String textExtra = intent.getStringExtra(Intent.EXTRA_TEXT);
        Uri streamUri = extractStreamUri(intent);

        String imageDataUrl = null;
        if (streamUri != null && (mimeType == null || mimeType.startsWith("image/"))) {
            imageDataUrl = decodeUriToCompressedDataUrl(ctx, streamUri);
        }

        boolean hasText = textExtra != null && !textExtra.trim().isEmpty();
        boolean hasImage = imageDataUrl != null && !imageDataUrl.isEmpty();
        if (!hasText && !hasImage) {
            return;
        }

        String trimmedText = hasText ? textExtra.trim() : "";
        String extractedUrl = extractFirstHttpUrl(trimmedText);

        JSObject payload = new JSObject();
        payload.put("id", "android_" + System.currentTimeMillis());
        if (titleExtra != null && !titleExtra.trim().isEmpty()) {
            payload.put("title", titleExtra.trim());
        } else if (subject != null && !subject.trim().isEmpty()) {
            payload.put("title", subject.trim());
        }
        if (hasImage) {
            payload.put("type", "image");
            payload.put("value", imageDataUrl);
            payload.put("imageDataUrl", imageDataUrl);
        } else {
            payload.put("type", "url");
            payload.put("value", extractedUrl != null ? extractedUrl : trimmedText);
        }
        if (hasText) {
            payload.put("text", trimmedText);
        }
        if (extractedUrl != null) {
            payload.put("url", extractedUrl);
        }

        synchronized (LOCK) {
            pendingShare = payload;
        }

        if (bridge != null) {
            bridge.triggerWindowJSEvent("ryuxy:incoming-share", payload.toString());
            bridge.triggerWindowJSEvent("ryuxy:android-share");
        }
    }

    @PluginMethod
    public void consumePendingShare(PluginCall call) {
        JSObject result = new JSObject();
        JSObject captured;
        synchronized (LOCK) {
            captured = pendingShare;
            pendingShare = null;
        }
        if (captured == null) {
            result.put("hasShare", false);
        } else {
            result.put("hasShare", true);
            if (captured.has("id")) result.put("id", captured.getString("id"));
            if (captured.has("type")) result.put("type", captured.getString("type"));
            if (captured.has("value")) result.put("value", captured.getString("value"));
            if (captured.has("title")) result.put("title", captured.getString("title"));
            if (captured.has("text")) result.put("text", captured.getString("text"));
            if (captured.has("url")) result.put("url", captured.getString("url"));
            if (captured.has("imageDataUrl")) {
                result.put("imageDataUrl", captured.getString("imageDataUrl"));
            }
        }
        call.resolve(result);
    }
}
