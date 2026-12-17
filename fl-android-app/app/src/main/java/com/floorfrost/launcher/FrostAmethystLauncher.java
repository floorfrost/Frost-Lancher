package com.floorfrost.launcher;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Bridges Frost Launcher's LaunchService invocation into Amethyst-Android's
 * Minecraft Java Edition downloader & game runtime (net.kdt.pojavlaunch.*) via
 * reflection so this module compiles both standalone and inside Amethyst.
 */
public final class FrostAmethystLauncher {
    private static final String TAG = "FrostAmethystLauncher";

    public interface LaunchEventListener {
        void onProgress(String message, int progress);

        void onError(String message);
    }

    private static volatile LaunchEventListener launchEventListener;
    private static volatile boolean runtimeInitialized = false;

    private FrostAmethystLauncher() {}

    public static void setLaunchEventListener(LaunchEventListener listener) {
        launchEventListener = listener;
    }

    private static void emitProgress(String message, int progress) {
        LaunchEventListener listener = launchEventListener;
        if (listener != null) {
            listener.onProgress(message, progress);
        }
    }

    private static void emitError(String message) {
        LaunchEventListener listener = launchEventListener;
        if (listener != null) {
            listener.onError(message);
        }
    }

    public static boolean isAmethystRuntimeAvailable() {
        try {
            Class.forName("net.kdt.pojavlaunch.MainActivity");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    public static void initAmethystRuntime(Activity activity) {
        if (!isAmethystRuntimeAvailable()) return;
        ensureAmethystComponents(activity);
        setCurrentActivity(activity);
        if (runtimeInitialized) return;
        runtimeInitialized = true;
        try {
            Class<?> keeperServiceClass = Class.forName("net.kdt.pojavlaunch.services.ProgressServiceKeeper");
            Object keeperService = keeperServiceClass.getConstructor(Context.class).newInstance(activity.getApplicationContext());
            Class<?> progressKeeperClass = Class.forName("net.kdt.pojavlaunch.progresskeeper.ProgressKeeper");
            Class<?> taskListenerClass = Class.forName("net.kdt.pojavlaunch.progresskeeper.TaskCountListener");
            progressKeeperClass.getMethod("addTaskCountListener", taskListenerClass).invoke(null, keeperService);
        } catch (Throwable t) {
            Log.w(TAG, "ProgressServiceKeeper registration skipped", t);
        }
        refreshVersionListAsync(null);
    }

    private static void refreshVersionListAsync(CountDownLatch latch) {
        try {
            Class<?> versionListTaskClass = Class.forName("net.kdt.pojavlaunch.tasks.AsyncVersionList");
            Class<?> listenerInterface = Class.forName("net.kdt.pojavlaunch.tasks.AsyncVersionList$VersionDoneListener");
            Object task = versionListTaskClass.getDeclaredConstructor().newInstance();
            Object listener = Proxy.newProxyInstance(
                    FrostAmethystLauncher.class.getClassLoader(),
                    new Class<?>[]{listenerInterface},
                    (proxy, method, args) -> {
                        if ("onVersionDone".equals(method.getName()) && args != null && args.length > 0 && args[0] != null) {
                            try {
                                Class<?> extraCoreClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraCore");
                                Class<?> extraConstClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraConstants");
                                Object key = extraConstClass.getField("RELEASE_TABLE").get(null);
                                extraCoreClass.getMethod("setValue", String.class, Object.class).invoke(null, key, args[0]);
                            } catch (Throwable inner) {
                                Log.w(TAG, "Failed to cache RELEASE_TABLE", inner);
                            }
                        }
                        if (latch != null) latch.countDown();
                        return null;
                    }
            );
            versionListTaskClass.getMethod("getVersionList", listenerInterface, boolean.class)
                    .invoke(task, listener, false);
        } catch (Throwable t) {
            Log.w(TAG, "Failed to fetch Amethyst version list", t);
            if (latch != null) latch.countDown();
        }
    }

    public static void setCurrentActivity(Activity activity) {
        if (!isAmethystRuntimeAvailable()) return;
        try {
            Class<?> execClass = Class.forName("net.kdt.pojavlaunch.lifecycle.ContextExecutor");
            execClass.getMethod("setActivity", Activity.class).invoke(null, activity);
        } catch (Throwable ignored) {
        }
    }

    public static void clearCurrentActivity() {
        if (!isAmethystRuntimeAvailable()) return;
        try {
            Class<?> execClass = Class.forName("net.kdt.pojavlaunch.lifecycle.ContextExecutor");
            execClass.getMethod("clearActivity").invoke(null);
        } catch (Throwable ignored) {
        }
    }

    public static File getAmethystVersionsDir() {
        if (!isAmethystRuntimeAvailable()) return null;
        try {
            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            Object val = toolsClass.getField("DIR_HOME_VERSION").get(null);
            if (val instanceof String && !((String) val).isEmpty()) {
                return new File((String) val);
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    public static void syncAccount(Context context, JSONObject accountJson) {
        if (!isAmethystRuntimeAvailable() || accountJson == null) return;
        try {
            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            Object accDir = toolsClass.getField("DIR_ACCOUNT_NEW").get(null);
            if (!(accDir instanceof String) || ((String) accDir).isEmpty()) {
                ensureAmethystComponents(context);
            }
            Class<?> mcAccountClass = Class.forName("net.kdt.pojavlaunch.value.MinecraftAccount");
            Object acc = mcAccountClass.getDeclaredConstructor().newInstance();

            String username = accountJson.optString("username", "FrostPlayer").trim();
            if (username.isEmpty()) username = "FrostPlayer";
            String rawProfileId = accountJson.optString("profileId", "00000000-0000-0000-0000-000000000000");
            String accessToken = accountJson.optString("accessToken", "0");
            if (accessToken.isEmpty()) accessToken = "0";
            String clientToken = accountJson.optString("clientToken", "0");
            if (clientToken.isEmpty()) clientToken = "0";

            setField(acc, "username", username);
            setField(acc, "profileId", formatUuid(rawProfileId));
            setField(acc, "accessToken", accessToken);
            setField(acc, "clientToken", clientToken);
            setField(acc, "isMicrosoft", accountJson.optBoolean("isMicrosoft", false));
            long expiredAt = accountJson.optLong("expiredAt", 0L);
            if (expiredAt > 0L) {
                setField(acc, "expiresAt", expiredAt);
            }
            String selectedVersion = accountJson.optString("selectedVersion", "");
            if (!selectedVersion.isEmpty()) {
                setField(acc, "selectedVersion", selectedVersion);
            }

            mcAccountClass.getMethod("save").invoke(acc);
            Class<?> profileClass = Class.forName("net.kdt.pojavlaunch.PojavProfile");
            profileClass.getMethod("setCurrentProfile", Context.class, Object.class).invoke(null, context, username);
        } catch (Throwable t) {
            Log.w(TAG, "syncAccount failed", t);
        }
    }

    private static String formatUuid(String raw) {
        if (raw == null) return "00000000-0000-0000-0000-000000000000";
        String clean = raw.replace("-", "").trim();
        if (clean.length() != 32) {
            return raw.isEmpty() ? "00000000-0000-0000-0000-000000000000" : raw;
        }
        return clean.substring(0, 8) + "-"
                + clean.substring(8, 12) + "-"
                + clean.substring(12, 16) + "-"
                + clean.substring(16, 20) + "-"
                + clean.substring(20);
    }

    public static JSONObject launch(Activity activity, JSONObject launchOptions) {
        JSONObject result = new JSONObject();
        if (!isAmethystRuntimeAvailable()) {
            try {
                result.put("ok", false);
                result.put("code", "AMETHYST_RUNTIME_NOT_BUNDLED");
                result.put("message",
                        "Amethyst Android runtime is not linked in this shell build. Build with the Amethyst overlay workflow (.github/workflows/android-apk.yml) to launch Minecraft Java Edition.");
            } catch (Exception ignored) {
            }
            return result;
        }

        try {
            initAmethystRuntime(activity);
            setCurrentActivity(activity);

            String version = launchOptions.optString("version", "1.21.4").trim();
            if (version.isEmpty()) {
                version = launchOptions.optString("minecraftVersion", "1.21.4");
            }
            String gameDir = launchOptions.optString("gameDirectory", "");
            int maxMemory = Math.max(512, launchOptions.optInt("maxMemory", 2048));

            if (launchOptions.has("accountUsername")) {
                JSONObject acc = new JSONObject();
                acc.put("username", launchOptions.optString("accountUsername", "FrostPlayer"));
                acc.put("profileId", launchOptions.optString("accountProfileId", ""));
                acc.put("accessToken", launchOptions.optString("accountAccessToken", "0"));
                acc.put("clientToken", launchOptions.optString("accountClientToken", "0"));
                acc.put("isMicrosoft", launchOptions.optBoolean("isMicrosoft", false));
                acc.put("selectedVersion", version);
                syncAccount(activity, acc);
            }

            // Ensure Amethyst's RELEASE_TABLE is loaded before resolving listed versions
            Class<?> extraCoreClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraCore");
            Class<?> extraConstClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraConstants");
            Object releaseTableKey = extraConstClass.getField("RELEASE_TABLE").get(null);
            if (extraCoreClass.getMethod("getValue", String.class).invoke(null, releaseTableKey) == null) {
                CountDownLatch latch = new CountDownLatch(1);
                refreshVersionListAsync(latch);
                latch.await(6, TimeUnit.SECONDS);
            }

            // Sync JVM & profile parameters into Amethyst's LauncherProfiles
            Class<?> profilesClass = Class.forName("net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles");
            Field mainJsonField = profilesClass.getField("mainProfileJson");
            if (mainJsonField.get(null) == null) {
                try {
                    profilesClass.getMethod("load").invoke(null);
                } catch (Throwable t) {
                    Log.w(TAG, "LauncherProfiles.load() warning", t);
                }
            }
            Class<?> profileClass = Class.forName("net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile");
            Object profile = profileClass.getDeclaredConstructor().newInstance();
            setField(profile, "name", "Frost Android");
            setField(profile, "lastVersionId", version);
            if (!gameDir.isEmpty()) {
                setField(profile, "gameDir", gameDir);
            }
            JSONArray vmArgs = launchOptions.optJSONArray("vmOptions");
            if (vmArgs != null && vmArgs.length() > 0) {
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < vmArgs.length(); i++) {
                    if (i > 0) sb.append(' ');
                    sb.append(vmArgs.optString(i));
                }
                setField(profile, "javaArgs", sb.toString());
            }

            Object mainJson = mainJsonField.get(null);
            if (mainJson != null) {
                Field mapField = mainJson.getClass().getField("profiles");
                @SuppressWarnings("unchecked")
                java.util.Map<String, Object> map = (java.util.Map<String, Object>) mapField.get(mainJson);
                if (map != null) {
                    map.put("FrostAndroid", profile);
                }
                profilesClass.getMethod("write").invoke(null);
            }

            Class<?> prefsClass = Class.forName("net.kdt.pojavlaunch.prefs.LauncherPreferences");
            Field ramField = prefsClass.getField("PREF_RAM_ALLOCATION");
            ramField.setInt(null, maxMemory);
            Field defaultPrefField = prefsClass.getField("DEFAULT_PREF");
            SharedPreferences defaultPref = (SharedPreferences) defaultPrefField.get(null);
            if (defaultPref != null) {
                defaultPref.edit().putString("currentProfile", "FrostAndroid").apply();
            }

            Class<?> asyncDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader");
            String normalizedVersionId = (String) asyncDownloaderClass
                    .getMethod("normalizeVersionId", String.class)
                    .invoke(null, version);
            Object listedVersion = asyncDownloaderClass
                    .getMethod("getListedVersion", String.class)
                    .invoke(null, normalizedVersionId);

            File versionsDir = getAmethystVersionsDir();
            File localJsonFile = versionsDir != null
                    ? new File(versionsDir, normalizedVersionId + File.separator + normalizedVersionId + ".json")
                    : null;
            boolean hasLocalJson = localJsonFile != null && localJsonFile.isFile() && localJsonFile.length() > 0;
            if (listedVersion == null && !hasLocalJson) {
                String missingMsg = "Version " + normalizedVersionId + " metadata is not downloaded yet. Check your internet connection and try again.";
                emitError(missingMsg);
                result.put("ok", false);
                result.put("message", missingMsg);
                return result;
            }

            Class<?> versionClass = Class.forName("net.kdt.pojavlaunch.JMinecraftVersionList$Version");
            Class<?> doneListenerInterface = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader$DoneListener");
            Class<?> contextAwareListenerClass = Class.forName("net.kdt.pojavlaunch.lifecycle.ContextAwareDoneListener");
            Constructor<?> listenerCtor = contextAwareListenerClass.getConstructor(Context.class, String.class);
            Object doneListener = listenerCtor.newInstance(activity, normalizedVersionId);

            Class<?> mcDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.MinecraftDownloader");
            Object downloader = mcDownloaderClass.getDeclaredConstructor().newInstance();
            Method downloadGameMethod = mcDownloaderClass.getDeclaredMethod(
                    "downloadGame",
                    Activity.class,
                    versionClass,
                    String.class
            );
            downloadGameMethod.setAccessible(true);

            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            boolean isOnline = Boolean.TRUE.equals(toolsClass.getMethod("isOnline", Context.class).invoke(null, activity));

            Class<?> appClass = Class.forName("net.kdt.pojavlaunch.PojavApplication");
            ExecutorService executor = (ExecutorService) appClass.getField("sExecutorService").get(null);

            emitProgress("Preparing " + normalizedVersionId + " & Java runtime...", 15);
            final Object targetListed = listedVersion;
            final String targetVersion = normalizedVersionId;

            executor.execute(() -> {
                Class<?> progressLayoutClass = null;
                Object downloadKey = null;
                try {
                    progressLayoutClass = Class.forName("com.kdt.mcgui.ProgressLayout");
                    downloadKey = progressLayoutClass.getField("DOWNLOAD_MINECRAFT").get(null);

                    if (isOnline) {
                        emitProgress("Downloading & verifying " + targetVersion + " files...", 45);
                        downloadGameMethod.invoke(downloader, activity, targetListed, targetVersion);
                    } else if (!hasLocalJson) {
                        throw new IllegalStateException("No internet connection and " + targetVersion + " is not cached locally.");
                    }
                } catch (Throwable t) {
                    Throwable cause = (t instanceof InvocationTargetException && t.getCause() != null)
                            ? t.getCause()
                            : t;
                    String errMsg = cause.getMessage() != null ? cause.getMessage() : cause.getClass().getSimpleName();
                    Log.e(TAG, "Minecraft download/launch failed for " + targetVersion, cause);
                    emitError(errMsg);
                    try {
                        doneListenerInterface.getMethod("onDownloadFailed", Throwable.class).invoke(doneListener, cause);
                    } catch (Throwable ignored) {
                    }
                    return;
                } finally {
                    if (progressLayoutClass != null && downloadKey != null) {
                        try {
                            progressLayoutClass.getMethod("clearProgress", String.class).invoke(null, downloadKey);
                        } catch (Throwable ignored) {
                        }
                    }
                }

                try {
                    setCurrentActivity(activity);
                    emitProgress("Starting Minecraft " + targetVersion + "...", 95);
                    doneListenerInterface.getMethod("onDownloadDone").invoke(doneListener);
                } catch (Throwable t) {
                    Throwable cause = (t instanceof InvocationTargetException && t.getCause() != null)
                            ? t.getCause()
                            : t;
                    String errMsg = cause.getMessage() != null ? cause.getMessage() : cause.getClass().getSimpleName();
                    Log.e(TAG, "Failed to hand off launch to MainActivity", cause);
                    emitError(errMsg);
                }
            });

            result.put("ok", true);
            result.put("pid", android.os.Process.myPid());
            result.put("version", normalizedVersionId);
            return result;
        } catch (Throwable t) {
            Throwable cause = (t instanceof InvocationTargetException && t.getCause() != null)
                    ? t.getCause()
                    : t;
            String errMsg = cause.getMessage() != null ? cause.getMessage() : cause.getClass().getSimpleName();
            Log.e(TAG, "Launch setup failed", cause);
            emitError(errMsg);
            try {
                result.put("ok", false);
                result.put("message", errMsg);
            } catch (Exception ignored) {
            }
            return result;
        }
    }

    public static void ensureAmethystComponents(Context context) {
        if (!isAmethystRuntimeAvailable()) return;
        try {
            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            Method checkStorage = toolsClass.getMethod("checkStorageRoot", Context.class);
            Boolean ok = (Boolean) checkStorage.invoke(null, context);
            if (Boolean.TRUE.equals(ok)) {
                Class<?> prefsClass = Class.forName("net.kdt.pojavlaunch.prefs.LauncherPreferences");
                prefsClass.getMethod("loadPreferences", Context.class).invoke(null, context);
                Class<?> assetMgr = Class.forName("net.kdt.pojavlaunch.tasks.AsyncAssetManager");
                assetMgr.getMethod("unpackComponents", Context.class).invoke(null, context);
                assetMgr.getMethod("unpackSingleFiles", Context.class).invoke(null, context);
            }
        } catch (Throwable t) {
            Log.w(TAG, "ensureAmethystComponents failed", t);
        }
    }

    private static void setField(Object target, String name, Object value) {
        try {
            Field f = target.getClass().getField(name);
            f.set(target, value);
        } catch (Throwable ignored) {
        }
    }
}
