package com.floorfrost.launcher;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/**
 * Bridges Frost Launcher's LaunchService invocation into Amethyst-Android's
 * Minecraft Java Edition downloader & game runtime (net.kdt.pojavlaunch.*) via
 * reflection so this module compiles both standalone and inside Amethyst.
 */
public final class FrostAmethystLauncher {
    private FrostAmethystLauncher() {}

    public static boolean isAmethystRuntimeAvailable() {
        try {
            Class.forName("net.kdt.pojavlaunch.MainActivity");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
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
            String version = launchOptions.optString("version", "1.21.4");
            String gameDir = launchOptions.optString("gameDirectory", "");
            int maxMemory = launchOptions.optInt("maxMemory", 2048);

            // Sync JVM & profile parameters into Amethyst's LauncherProfiles
            Class<?> profilesClass = Class.forName("net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles");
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

            Field mainJsonField = profilesClass.getField("mainProfileJson");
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

            // Use Amethyst's MinecraftDownloader + ContextAwareDoneListener to prepare & launch MainActivity
            Class<?> asyncDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader");
            String normalizedVersionId = (String) asyncDownloaderClass
                    .getMethod("normalizeVersionId", String.class)
                    .invoke(null, version);
            Object listedVersion = asyncDownloaderClass
                    .getMethod("getListedVersion", String.class)
                    .invoke(null, normalizedVersionId);

            Class<?> versionClass = Class.forName("net.kdt.pojavlaunch.JMinecraftVersionList$Version");
            Class<?> doneListenerInterface = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader$DoneListener");
            Class<?> contextAwareListenerClass = Class.forName("net.kdt.pojavlaunch.lifecycle.ContextAwareDoneListener");
            Constructor<?> listenerCtor = contextAwareListenerClass.getConstructor(Context.class, String.class);
            Object listener = listenerCtor.newInstance(activity, normalizedVersionId);

            Class<?> mcDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.MinecraftDownloader");
            Object downloader = mcDownloaderClass.getDeclaredConstructor().newInstance();
            Method startMethod = mcDownloaderClass.getMethod(
                    "start",
                    Activity.class,
                    versionClass,
                    String.class,
                    doneListenerInterface
            );
            activity.runOnUiThread(() -> {
                try {
                    setCurrentActivity(activity);
                    startMethod.invoke(downloader, activity, listedVersion, normalizedVersionId, listener);
                } catch (Throwable ignored) {
                }
            });

            result.put("ok", true);
            result.put("pid", android.os.Process.myPid());
            return result;
        } catch (Throwable t) {
            try {
                result.put("ok", false);
                result.put("message", t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName());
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
        } catch (Throwable ignored) {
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
