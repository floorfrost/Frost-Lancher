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

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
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
        FrostAmethystLauncher.setLaunchEventListener(new FrostAmethystLauncher.LaunchEventListener() {
            @Override
            public void onProgress(String message, int progress) {
                try {
                    emitToJs("service:LaunchService:launch-progress", new JSONObject()
                            .put("message", message)
                            .put("progress", progress)
                            .toString());
                } catch (JSONException ignored) {
                }
            }

            @Override
            public void onError(String message) {
                try {
                    emitToJs("service:LaunchService:launch-error", new JSONObject()
                            .put("message", message != null ? message : "Failed to launch Minecraft")
                            .toString());
                } catch (JSONException ignored) {
                }
            }
        });
        FrostAmethystLauncher.setInstallEventListener((message, progress) -> {
            try {
                emitToJs("service:VersionInstallService:install-progress", new JSONObject()
                        .put("message", message)
                        .put("progress", progress)
                        .toString());
            } catch (JSONException ignored) {
            }
        });
    }

    public void notifyReturnedFromGame() {
        try {
            emitToJs("service:LaunchService:minecraft-exit", new JSONObject().put("pid", android.os.Process.myPid()).toString());
        } catch (JSONException ignored) {
        }
    }

    @JavascriptInterface
    public void callService(String reqId, String serviceKey, String method, String argsJson) {
        executor.execute(() -> {
            try {
                JSONArray args = (argsJson != null && !argsJson.isEmpty())
                        ? new JSONArray(argsJson)
                        : new JSONArray();
                Object response = dispatch(serviceKey, method, args);
                String serialized = toJsonValue(response);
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

    private static String toJsonValue(Object response) {
        if (response == null || response == JSONObject.NULL) {
            return "null";
        }
        if (response instanceof String) {
            return JSONObject.quote((String) response);
        }
        if (response instanceof JSONObject || response instanceof JSONArray
                || response instanceof Boolean || response instanceof Number) {
            return response.toString();
        }
        Object wrapped = JSONObject.wrap(response);
        if (wrapped == null || wrapped == JSONObject.NULL) {
            return "null";
        }
        if (wrapped instanceof String) {
            return JSONObject.quote((String) wrapped);
        }
        return wrapped.toString();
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
            case "AndroidHttp":
                if ("fetch".equals(method)) {
                    return handleAndroidHttpFetch(args.optJSONObject(0));
                }
                return unhandled();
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
            case "InstanceInstallService":
                return handleInstanceInstallService(method, args);
            case "ModpackService":
                return handleModpackService(method, args);
            case "InstanceOptionsService":
                if ("getGameOptions".equals(method)) {
                    return store.getGameOptions(args.optString(0, ""));
                }
                if ("editGameSetting".equals(method) || "editGameOptions".equals(method)) {
                    JSONObject opts = args.optJSONObject(0);
                    if (opts != null) {
                        store.editGameSetting(opts.optString("instancePath", opts.optString("path", "")), opts);
                    }
                    return null;
                }
                return unhandled();
            case "UserService":
                if ("syncAccount".equals(method)) {
                    FrostAmethystLauncher.syncAccount(activity, args.optJSONObject(0));
                    return true;
                }
                return unhandled();
            case "VersionService":
                if ("getLocalVersions".equals(method)) {
                    return store.scanLocalVersions();
                }
                return unhandled();
            case "VersionInstallService":
                if ("installVersionJson".equals(method)) {
                    JSONObject opts = args.optJSONObject(0);
                    if (opts != null) {
                        store.installVersionJson(opts.optString("id", ""), opts.optString("json", ""));
                        return true;
                    }
                    return false;
                }
                if ("installVersion".equals(method)) {
                    JSONObject opts = args.optJSONObject(0);
                    return FrostAmethystLauncher.installVersion(activity, opts != null ? opts : new JSONObject());
                }
                if ("isVersionInstalled".equals(method)) {
                    String verId = args.optString(0, "");
                    return FrostAmethystLauncher.isVersionInstalled(verId);
                }
                return unhandled();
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

    private static JSONObject handleAndroidHttpFetch(JSONObject req) throws Exception {
        if (req == null) return unhandled();
        String urlStr = req.optString("url", "");
        String method = req.optString("method", "GET").toUpperCase(Locale.ROOT);
        JSONObject reqHeaders = req.optJSONObject("headers");
        String body = req.has("body") && !req.isNull("body") ? req.optString("body", "") : null;

        URL url = new URL(urlStr);
        for (int redirect = 0; redirect < 5; redirect++) {
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod(method);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "FrostLauncher-Android/0.78.8");

            if (reqHeaders != null) {
                Iterator<String> keys = reqHeaders.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    conn.setRequestProperty(k, reqHeaders.optString(k, ""));
                }
            }

            if (body != null && ("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method))) {
                conn.setDoOutput(true);
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                conn.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out = conn.getOutputStream()) {
                    out.write(bytes);
                }
            }

            int status = conn.getResponseCode();
            if ("GET".equals(method) && (status == HttpURLConnection.HTTP_MOVED_PERM
                    || status == HttpURLConnection.HTTP_MOVED_TEMP
                    || status == HttpURLConnection.HTTP_SEE_OTHER
                    || status == 307 || status == 308)) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc != null && !loc.isEmpty()) {
                    url = new URL(url, loc);
                    continue;
                }
            }

            String statusText = conn.getResponseMessage();
            InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String respBody = "";
            if (stream != null) {
                try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = stream.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    respBody = new String(out.toByteArray(), StandardCharsets.UTF_8);
                } finally {
                    stream.close();
                }
            }

            JSONObject respHeaders = new JSONObject();
            for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
                if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                    respHeaders.put(entry.getKey().toLowerCase(Locale.ROOT), String.join(", ", entry.getValue()));
                }
            }
            conn.disconnect();

            return new JSONObject()
                    .put("status", status)
                    .put("statusText", statusText != null ? statusText : "")
                    .put("headers", respHeaders)
                    .put("body", respBody);
        }
        throw new IllegalStateException("Too many redirects for " + urlStr);
    }

    private Object handleInstanceInstallService(String method, JSONArray args) throws Exception {
        if ("installInstanceFiles".equals(method)) {
            JSONObject opts = args.optJSONObject(0);
            if (opts != null) {
                String instancePath = opts.optString("path", "");
                JSONArray oldFiles = opts.optJSONArray("oldFiles");
                JSONArray files = opts.optJSONArray("files");
                store.installInstanceFiles(instancePath, oldFiles, files, (completed, total, current) -> {
                    try {
                        emitToJs("task-activated", new JSONObject()
                                .put("type", "installInstance")
                                .put("progress", completed)
                                .put("total", total)
                                .put("title", current)
                                .toString());
                    } catch (JSONException ignored) {
                    }
                });
            }
            return null;
        }
        return unhandled();
    }

    private Object handleModpackService(String method, JSONArray args) throws Exception {
        if ("downloadModpack".equals(method)) {
            JSONObject opts = args.optJSONObject(0);
            if (opts == null) return "";
            String url = opts.optString("url", "");
            String fileName = opts.optString("fileName", "modpack.mrpack");
            if (url.isEmpty()) return "";
            File dest = new File(store.getModpacksDir(), new File(fileName).getName());
            FrostInstanceStore.downloadFile(url, dest);
            return dest.getAbsolutePath();
        }
        if ("importModpack".equals(method)) {
            JSONObject opts = args.optJSONObject(0);
            if (opts == null) return unhandled();
            return store.importModpackArchive(opts, (completed, total, current) -> {
                try {
                    emitToJs("task-activated", new JSONObject()
                            .put("type", "importModpack")
                            .put("progress", completed)
                            .put("total", total)
                            .put("title", current)
                            .toString());
                } catch (JSONException ignored) {
                }
            });
        }
        return unhandled();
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
                        FrostInstanceStore.downloadFile(url, dest);
                        return new JSONArray().put(dest.getAbsolutePath());
                    }
                }
                return new JSONArray();
            }
            default:
                return unhandled();
        }
    }

    private static JSONObject unhandled() throws JSONException {
        return new JSONObject().put("__unhandled", true);
    }

    private void emitToJs(String channel, String payloadJson) {
        String quotedChannel = JSONObject.quote(channel);
        String quotedPayload = JSONObject.quote(payloadJson);
        String script = "window.__frostAndroidBridge && window.__frostAndroidBridge.emit("
                + quotedChannel + "," + quotedPayload + ");";
        mainHandler.post(() -> webView.evaluateJavascript(script, null));
    }

    private void resolveToJs(String reqId, boolean ok, String payloadJson) {
        String quotedReq = JSONObject.quote(reqId);
        String quotedPayload = JSONObject.quote(payloadJson);
        String script = "window.__frostAndroidBridge && window.__frostAndroidBridge.resolve("
                + quotedReq + "," + ok + "," + quotedPayload + ");";
        mainHandler.post(() -> webView.evaluateJavascript(script, null));
    }

    public void shutdown() {
        FrostAmethystLauncher.setLaunchEventListener(null);
        FrostAmethystLauncher.setInstallEventListener(null);
        executor.shutdownNow();
    }
}
