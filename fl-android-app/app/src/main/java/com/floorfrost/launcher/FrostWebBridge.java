package com.floorfrost.launcher;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.browser.customtabs.CustomTabsIntent;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Bidirectional JavascriptInterface bridge between fl-keystone-ui (WebView)
 * and native Android filesystem, downloads, and Amethyst Minecraft runtime.
 */
public final class FrostWebBridge {
    private final FrostLauncherActivity activity;
    private final WebView webView;
    private final FrostInstanceStore store;
    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public FrostWebBridge(FrostLauncherActivity activity, WebView webView, FrostInstanceStore store) {
        this.activity = activity;
        this.webView = webView;
        this.store = store;
    }

    @JavascriptInterface
    public void callService(String reqId, String serviceKey, String method, String argsJson) {
        executor.execute(() -> {
            try {
                JSONArray args = (argsJson != null && !argsJson.isEmpty())
                        ? new JSONArray(argsJson)
                        : new JSONArray();
                Object response = dispatch(serviceKey, method, args);
                String serialized = response == null ? "null" : JSONObject.wrap(response).toString();
                resolveToJs(reqId, true, serialized);
            } catch (Throwable t) {
                try {
                    String msg = t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName();
                    String errJson = new JSONObject().put("message", msg).toString();
                    resolveToJs(reqId, false, errJson);
                } catch (JSONException ignored) {
                    resolveToJs(reqId, false, "{\"message\":\"Bridge error\"}");
                }
            }
        });
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (url == null || url.isEmpty()) return;
        mainHandler.post(() -> {
            try {
                CustomTabsIntent customTabs = new CustomTabsIntent.Builder().build();
                customTabs.launchUrl(activity, Uri.parse(url));
            } catch (Throwable ignored) {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Throwable ignored2) {
                }
            }
        });
    }

    @JavascriptInterface
    public void minimizeApp() {
        mainHandler.post(() -> activity.moveTaskToBack(true));
    }

    private Object dispatch(String serviceKey, String method, JSONArray args) throws Exception {
        switch (serviceKey) {
            case "BaseService":
                return handleBaseService(method, args);
            case "InstanceService":
                return handleInstanceService(method, args);
            case "InstanceModsService":
                return handleResourceService(method, args, "mods");
            case "InstanceResourcePacksService":
                return handleResourceService(method, args, "resourcepacks");
            case "InstanceShaderPacksService":
                return handleResourceService(method, args, "shaderpacks");
            case "JavaService":
                if ("getJavaState".equals(method)) {
                    return store.scanJavaRuntimes(activity);
                }
                return unhandled();
            case "LaunchService":
                if ("launch".equals(method)) {
                    JSONObject opts = args.optJSONObject(0);
                    return FrostAmethystLauncher.launch(activity, opts != null ? opts : new JSONObject());
                }
                if ("getGameProcesses".equals(method)) {
                    return new JSONArray();
                }
                return unhandled();
            default:
                return unhandled();
        }
    }

    private Object handleBaseService(String method, JSONArray args) throws JSONException {
        switch (method) {
            case "getEnvironment": {
                String abi = Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0
                        ? Build.SUPPORTED_ABIS[0]
                        : "arm64-v8a";
                String versionName = "0.78.8-android";
                int versionCode = 1;
                try {
                    PackageInfo pInfo = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                    if (pInfo.versionName != null) versionName = pInfo.versionName;
                    versionCode = pInfo.versionCode;
                } catch (Throwable ignored) {
                }
                return new JSONObject()
                        .put("os", "linux")
                        .put("arch", abi.contains("64") ? "arm64" : "arm")
                        .put("osRelease", "Android " + Build.VERSION.RELEASE)
                        .put("env", "android")
                        .put("version", versionName)
                        .put("build", versionCode)
                        .put("region", Locale.getDefault().getLanguage())
                        .put("gfw", false)
                        .put("gpu", true)
                        .put("steamDeck", false);
            }
            case "getGameDataDirectory":
                return store.getGameRoot().getAbsolutePath();
            case "getMemoryStatus": {
                ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                if (am != null) am.getMemoryInfo(mi);
                return new JSONObject()
                        .put("total", mi.totalMem > 0 ? mi.totalMem : 4L * 1024 * 1024 * 1024)
                        .put("free", mi.availMem > 0 ? mi.availMem : 2L * 1024 * 1024 * 1024);
            }
            case "handleUrl": {
                String url = args.optString(0, "");
                openUrl(url);
                return true;
            }
            default:
                return unhandled();
        }
    }

    private Object handleInstanceService(String method, JSONArray args) throws JSONException {
        switch (method) {
            case "getSharedInstancesState":
                return store.getSharedInstancesState();
            case "createInstance":
                return store.createInstance(args.optJSONObject(0) != null ? args.optJSONObject(0) : new JSONObject());
            case "editInstance":
                store.editInstance(args.optJSONObject(0) != null ? args.optJSONObject(0) : new JSONObject());
                return null;
            case "deleteInstance":
                store.deleteInstance(args.optString(0, ""));
                return null;
            default:
                return unhandled();
        }
    }

    private Object handleResourceService(String method, JSONArray args, String subdir) throws Exception {
        switch (method) {
            case "watch":
                return store.scanResourceState(args.optString(0, store.getGameRoot().getAbsolutePath()), subdir);
            case "enable":
            case "disable": {
                JSONObject opts = args.optJSONObject(0);
                if (opts != null) {
                    JSONArray files = opts.optJSONArray("files");
                    boolean enable = "enable".equals(method);
                    if (files != null) {
                        for (int i = 0; i < files.length(); i++) {
                            JSONObject f = files.optJSONObject(i);
                            String p = f != null ? f.optString("path", "") : files.optString(i, "");
                            if (!p.isEmpty()) store.toggleModEnabled(p, enable);
                        }
                    }
                }
                return null;
            }
            case "uninstall": {
                JSONObject opts = args.optJSONObject(0);
                if (opts != null) {
                    JSONArray files = opts.optJSONArray("files");
                    if (files != null) {
                        for (int i = 0; i < files.length(); i++) {
                            JSONObject f = files.optJSONObject(i);
                            String p = f != null ? f.optString("path", "") : files.optString(i, "");
                            if (!p.isEmpty()) {
                                //noinspection ResultOfMethodCallIgnored
                                new File(p).delete();
                            }
                        }
                    }
                }
                return null;
            }
            case "installFromMarket": {
                JSONObject opts = args.optJSONObject(0);
                if (opts != null) {
                    String url = opts.optString("url", "");
                    String fileName = opts.optString("fileName", "download.jar");
                    String instancePath = opts.optString("path", "");
                    if (!url.isEmpty() && !instancePath.isEmpty()) {
                        File dest = new File(new File(instancePath, subdir), fileName);
                        downloadFile(url, dest);
                        return new JSONArray().put(dest.getAbsolutePath());
                    }
                }
                return new JSONArray();
            }
            default:
                return unhandled();
        }
    }

    private static void downloadFile(String urlStr, File dest) throws Exception {
        File parent = dest.getParentFile();
        if (parent != null && !parent.exists()) {
            //noinspection ResultOfMethodCallIgnored
            parent.mkdirs();
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", "FrostLauncher-Android/0.78.8");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[16384];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static JSONObject unhandled() throws JSONException {
        return new JSONObject().put("__unhandled", true);
    }

    private void resolveToJs(String reqId, boolean ok, String payloadJson) {
        String quotedReq = JSONObject.quote(reqId);
        String quotedPayload = JSONObject.quote(payloadJson);
        String script = "window.__frostAndroidBridge && window.__frostAndroidBridge.resolve("
                + quotedReq + "," + ok + "," + quotedPayload + ");";
        mainHandler.post(() -> webView.evaluateJavascript(script, null));
    }

    public void shutdown() {
        executor.shutdownNow();
    }
}
