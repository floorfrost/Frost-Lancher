package com.floorfrost.launcher;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Bridges Frost Launcher's VersionInstallService & LaunchService invocations into
 * Amethyst-Android's Minecraft Java Edition downloader & game runtime (net.kdt.pojavlaunch.*)
 * via reflection so this module compiles both standalone and inside Amethyst.
 */
public final class FrostAmethystLauncher {
    private static final String TAG = "FrostAmethystLauncher";
    private static final String MOJANG_MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
    private static final String USER_AGENT = "FrostLauncher-Android/0.78.8";

    public interface LaunchEventListener {
        void onProgress(String message, int progress);

        void onError(String message);
    }

    public interface InstallEventListener {
        void onInstallProgress(String message, int progress);
    }

    private static volatile LaunchEventListener launchEventListener;
    private static volatile InstallEventListener installEventListener;
    private static volatile boolean runtimeInitialized = false;
    private static volatile boolean componentsUnpacked = false;
    private static volatile boolean launchingToGame = false;

    private FrostAmethystLauncher() {}

    public static void setLaunchEventListener(LaunchEventListener listener) {
        launchEventListener = listener;
    }

    public static void setInstallEventListener(InstallEventListener listener) {
        installEventListener = listener;
    }

    public static boolean consumeReturningFromGame() {
        if (launchingToGame) {
            launchingToGame = false;
            return true;
        }
        return false;
    }

    private static void emitProgress(String message, int progress) {
        LaunchEventListener listener = launchEventListener;
        if (listener != null) {
            listener.onProgress(message, progress);
        }
    }

    private static void emitInstallProgress(String message, int progress, boolean alsoEmitLaunch) {
        InstallEventListener instListener = installEventListener;
        if (instListener != null) {
            instListener.onInstallProgress(message, progress);
        }
        if (alsoEmitLaunch) {
            emitProgress(message, progress);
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
        refreshVersionListAsync(null, false);
    }

    private static void refreshVersionListAsync(CountDownLatch latch, boolean forceDownload) {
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
                    .invoke(task, listener, forceDownload);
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

    public static File getAmethystGameHome() {
        if (!isAmethystRuntimeAvailable()) return null;
        try {
            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            Object val = toolsClass.getField("DIR_GAME_HOME").get(null);
            if (val instanceof String && !((String) val).isEmpty()) {
                return new File((String) val);
            }
        } catch (Throwable ignored) {
        }
        return null;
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
        File home = getAmethystGameHome();
        return home != null ? new File(home, "versions") : null;
    }

    public static File getAmethystLibrariesDir() {
        if (isAmethystRuntimeAvailable()) {
            try {
                Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
                Object val = toolsClass.getField("DIR_HOME_LIBRARIES").get(null);
                if (val instanceof String && !((String) val).isEmpty()) {
                    return new File((String) val);
                }
            } catch (Throwable ignored) {
            }
        }
        File home = getAmethystGameHome();
        return home != null ? new File(home, "libraries") : null;
    }

    public static boolean isVersionInstalled(String versionId) {
        if (versionId == null || versionId.isEmpty()) return false;
        File versionsDir = getAmethystVersionsDir();
        if (versionsDir == null) return false;
        File versionJsonFile = new File(versionsDir, versionId + File.separator + versionId + ".json");
        if (!versionJsonFile.isFile() || versionJsonFile.length() == 0) return false;
        try {
            String raw = readFileString(versionJsonFile);
            if (raw == null || raw.isEmpty()) return false;
            JSONObject parsed = new JSONObject(raw);
            String inheritsFrom = parsed.optString("inheritsFrom", "");
            if (!inheritsFrom.isEmpty() && !inheritsFrom.equals(versionId)) {
                File parentJson = new File(versionsDir, inheritsFrom + File.separator + inheritsFrom + ".json");
                if (!parentJson.isFile() || parentJson.length() == 0) {
                    return false;
                }
            }
            String jarId = parsed.optString("jar", !inheritsFrom.isEmpty() ? inheritsFrom : versionId);
            if (jarId.isEmpty()) jarId = !inheritsFrom.isEmpty() ? inheritsFrom : versionId;
            File jarFile = new File(versionsDir, jarId + File.separator + jarId + ".jar");
            if (!jarFile.isFile() || jarFile.length() == 0) {
                return false;
            }
            String baseId = !inheritsFrom.isEmpty() ? inheritsFrom : versionId;
            File baseJsonFile = !inheritsFrom.isEmpty()
                    ? new File(versionsDir, baseId + File.separator + baseId + ".json")
                    : versionJsonFile;
            if (baseJsonFile.isFile() && baseJsonFile.length() > 0) {
                JSONObject baseJson = baseJsonFile.equals(versionJsonFile)
                        ? parsed
                        : new JSONObject(readFileString(baseJsonFile));
                JSONObject assetIndex = baseJson.optJSONObject("assetIndex");
                String assetId = assetIndex != null ? assetIndex.optString("id", "") : baseJson.optString("assets", "");
                File gameHome = getAmethystGameHome();
                if (gameHome != null && !assetId.isEmpty()) {
                    File indexFile = new File(gameHome, "assets/indexes/" + assetId + ".json");
                    if (!indexFile.isFile() || indexFile.length() == 0) {
                        return false;
                    }
                }
            }
            File libsDir = getAmethystLibrariesDir();
            if (libsDir != null) {
                JSONArray libs = parsed.optJSONArray("libraries");
                if (libs != null) {
                    for (int i = 0; i < libs.length(); i++) {
                        JSONObject lib = libs.optJSONObject(i);
                        if (lib == null) continue;
                        if (lib.has("rules")) continue;
                        String name = lib.optString("name", "");
                        if (name.isEmpty()) continue;
                        JSONObject downloads = lib.optJSONObject("downloads");
                        JSONObject artifact = downloads != null ? downloads.optJSONObject("artifact") : null;
                        String url = artifact != null ? artifact.optString("url", "") : "";
                        String relPath = artifact != null ? artifact.optString("path", "") : "";
                        if (relPath.isEmpty()) {
                            relPath = mavenCoordToPath(name);
                        }
                        boolean isCoreLoaderLib = name.contains("fabric-loader") || name.contains("quilt-loader");
                        if (!relPath.isEmpty() && (!url.isEmpty() || isCoreLoaderLib)) {
                            File libFile = new File(libsDir, relPath);
                            if (!libFile.isFile() || libFile.length() == 0) {
                                return false;
                            }
                        }
                    }
                }
            }
            return true;
        } catch (Throwable t) {
            return false;
        }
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

    /**
     * Installs a full Minecraft version (Vanilla, Fabric, Quilt, Forge, or NeoForge)
     * including JSON metadata, client jar, libraries, asset index, and asset objects.
     */
    public static JSONObject installVersion(Activity activity, JSONObject options) {
        JSONObject result = new JSONObject();
        if (!isAmethystRuntimeAvailable()) {
            try {
                result.put("ok", false);
                result.put("code", "AMETHYST_RUNTIME_NOT_BUNDLED");
                result.put("message", "Amethyst Android runtime is not bundled in this build.");
            } catch (Exception ignored) {
            }
            return result;
        }
        try {
            String installedId = installVersionInternal(activity, options, false);
            result.put("ok", true);
            result.put("version", installedId);
            return result;
        } catch (Throwable t) {
            Throwable cause = (t instanceof InvocationTargetException && t.getCause() != null)
                    ? t.getCause()
                    : t;
            String errMsg = cause.getMessage() != null ? cause.getMessage() : cause.getClass().getSimpleName();
            Log.e(TAG, "installVersion failed", cause);
            try {
                result.put("ok", false);
                result.put("message", errMsg);
            } catch (Exception ignored) {
            }
            return result;
        }
    }

    private static String installVersionInternal(
            Activity activity,
            JSONObject options,
            boolean alsoEmitLaunch
    ) throws Exception {
        initAmethystRuntime(activity);
        setCurrentActivity(activity);

        JSONObject runtime = options.optJSONObject("runtime");
        if (runtime == null) runtime = new JSONObject();

        String mcVersion = runtime.optString("minecraft", options.optString("minecraftVersion", "")).trim();
        if (mcVersion.isEmpty()) {
            String explicitVer = options.optString("versionId", options.optString("version", "1.21.4")).trim();
            mcVersion = inferMinecraftFromVersionId(explicitVer);
        }
        if (mcVersion.isEmpty()) mcVersion = "1.21.4";

        String fabricLoader = runtime.optString("fabricLoader", "").trim();
        String quiltLoader = runtime.optString("quiltLoader", "").trim();
        String forgeVer = runtime.optString("forge", "").trim();
        String neoForgedVer = runtime.optString("neoForged", "").trim();
        String requestedId = options.optString("versionId", options.optString("version", "")).trim();
        String mcVersionUrl = options.optString("mcVersionUrl", "").trim();
        String gameDir = options.optString("gameDirectory", "").trim();

        String targetVersionId = requestedId;
        if (targetVersionId.isEmpty()) {
            if (!neoForgedVer.isEmpty()) targetVersionId = mcVersion + "-neoforge-" + neoForgedVer;
            else if (!forgeVer.isEmpty()) targetVersionId = mcVersion + "-forge-" + forgeVer;
            else if (!fabricLoader.isEmpty()) targetVersionId = mcVersion + "-fabric-" + fabricLoader;
            else if (!quiltLoader.isEmpty()) targetVersionId = mcVersion + "-quilt-" + quiltLoader;
            else targetVersionId = mcVersion;
        }

        // Infer loader if caller only passed a composite versionId (e.g. from default instance)
        if (fabricLoader.isEmpty() && quiltLoader.isEmpty() && forgeVer.isEmpty() && neoForgedVer.isEmpty()) {
            if (targetVersionId.contains("-fabric-")) {
                fabricLoader = targetVersionId.substring(targetVersionId.indexOf("-fabric-") + 8);
            } else if (targetVersionId.contains("-quilt-")) {
                quiltLoader = targetVersionId.substring(targetVersionId.indexOf("-quilt-") + 7);
            } else if (targetVersionId.contains("-forge-")) {
                forgeVer = targetVersionId.substring(targetVersionId.indexOf("-forge-") + 7);
            } else if (targetVersionId.contains("-neoforge-")) {
                neoForgedVer = targetVersionId.substring(targetVersionId.indexOf("-neoforge-") + 10);
            } else if (targetVersionId.startsWith("neoforge-")) {
                neoForgedVer = targetVersionId.substring("neoforge-".length());
            }
        }

        emitInstallProgress("Initializing Amethyst storage & Java runtime...", 5, alsoEmitLaunch);
        File versionsDir = getAmethystVersionsDir();
        if (versionsDir == null) {
            throw new IllegalStateException("Amethyst versions directory could not be initialized.");
        }
        if (!versionsDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            versionsDir.mkdirs();
        }
        File libsDir = getAmethystLibrariesDir();
        if (libsDir != null && !libsDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            libsDir.mkdirs();
        }

        // Ensure lowest graphics options exist immediately for the target game directory
        if (!gameDir.isEmpty()) {
            FrostInstanceStore.writeLowestGraphicsOptions(new File(gameDir), false);
        }
        File amethystHome = getAmethystGameHome();
        if (amethystHome != null) {
            FrostInstanceStore.writeLowestGraphicsOptions(amethystHome, false);
        }

        // Ensure Amethyst RELEASE_TABLE is available
        Object listedMc = getListedVersionWithRefresh(mcVersion);

        // Step 1: Ensure Vanilla version JSON is downloaded directly from Mojang manifest if missing
        emitInstallProgress("Fetching Minecraft " + mcVersion + " metadata...", 12, alsoEmitLaunch);
        ensureVanillaVersionJson(versionsDir, mcVersion, mcVersionUrl);

        String finalVersionId = targetVersionId;
        if (!forgeVer.isEmpty()) {
            emitInstallProgress("Downloading base Minecraft " + mcVersion + "...", 25, alsoEmitLaunch);
            runAmethystDownloadGame(activity, listedMc, mcVersion, alsoEmitLaunch);
            ensureLauncherProfilesInitialized();
            emitInstallProgress("Downloading Forge " + forgeVer + " installer...", 50, alsoEmitLaunch);
            File installerJar = downloadForgeInstallerJar(activity, mcVersion, forgeVer);
            emitInstallProgress("Installing Forge " + forgeVer + "...", 68, alsoEmitLaunch);
            finalVersionId = installForgeOrNeoForgeFromJar(
                    activity,
                    installerJar,
                    mcVersion,
                    targetVersionId,
                    false,
                    alsoEmitLaunch
            );
            emitInstallProgress("Verifying Forge & Minecraft assets...", 88, alsoEmitLaunch);
            runAmethystDownloadGame(activity, null, finalVersionId, alsoEmitLaunch);
        } else if (!neoForgedVer.isEmpty()) {
            emitInstallProgress("Downloading base Minecraft " + mcVersion + "...", 25, alsoEmitLaunch);
            runAmethystDownloadGame(activity, listedMc, mcVersion, alsoEmitLaunch);
            ensureLauncherProfilesInitialized();
            emitInstallProgress("Downloading NeoForge " + neoForgedVer + " installer...", 50, alsoEmitLaunch);
            File installerJar = downloadNeoForgeInstallerJar(activity, neoForgedVer);
            emitInstallProgress("Installing NeoForge " + neoForgedVer + "...", 68, alsoEmitLaunch);
            finalVersionId = installForgeOrNeoForgeFromJar(
                    activity,
                    installerJar,
                    mcVersion,
                    targetVersionId,
                    true,
                    alsoEmitLaunch
            );
            emitInstallProgress("Verifying NeoForge & Minecraft assets...", 88, alsoEmitLaunch);
            runAmethystDownloadGame(activity, null, finalVersionId, alsoEmitLaunch);
        } else if (!fabricLoader.isEmpty()) {
            emitInstallProgress("Fetching Fabric " + fabricLoader + " profile...", 25, alsoEmitLaunch);
            ensureFabricProfileJson(versionsDir, mcVersion, fabricLoader, targetVersionId);
            emitInstallProgress("Downloading Minecraft " + mcVersion + " & Fabric files...", 45, alsoEmitLaunch);
            runAmethystDownloadGame(activity, null, targetVersionId, alsoEmitLaunch);
        } else if (!quiltLoader.isEmpty()) {
            emitInstallProgress("Fetching Quilt " + quiltLoader + " profile...", 25, alsoEmitLaunch);
            ensureQuiltProfileJson(versionsDir, mcVersion, quiltLoader, targetVersionId);
            emitInstallProgress("Downloading Minecraft " + mcVersion + " & Quilt files...", 45, alsoEmitLaunch);
            runAmethystDownloadGame(activity, null, targetVersionId, alsoEmitLaunch);
        } else {
            emitInstallProgress("Downloading Minecraft " + mcVersion + " files & assets...", 35, alsoEmitLaunch);
            runAmethystDownloadGame(activity, listedMc, mcVersion, alsoEmitLaunch);
        }

        if (!isVersionInstalled(finalVersionId)) {
            throw new IllegalStateException("Version " + finalVersionId + " did not finish installing completely. Please verify your internet connection and retry.");
        }

        emitInstallProgress("Installed " + finalVersionId + "!", 100, alsoEmitLaunch);
        return finalVersionId;
    }

    private static String inferMinecraftFromVersionId(String versionId) {
        if (versionId == null || versionId.isEmpty()) return "1.21.4";
        int idx;
        if ((idx = versionId.indexOf("-fabric-")) > 0) return versionId.substring(0, idx);
        if ((idx = versionId.indexOf("-quilt-")) > 0) return versionId.substring(0, idx);
        if ((idx = versionId.indexOf("-forge-")) > 0) return versionId.substring(0, idx);
        if ((idx = versionId.indexOf("-neoforge-")) > 0) return versionId.substring(0, idx);
        if (versionId.startsWith("neoforge-")) {
            String neo = versionId.substring("neoforge-".length());
            String[] parts = neo.split("\\.");
            if (parts.length >= 2) {
                try {
                    int major = Integer.parseInt(parts[0]);
                    if (major >= 26) {
                        return major + "." + parts[1];
                    }
                    int minor = Integer.parseInt(parts[1]);
                    return minor == 0 ? "1." + major : "1." + major + "." + minor;
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return versionId;
    }

    private static Object getListedVersionWithRefresh(String mcVersion) {
        try {
            Class<?> extraCoreClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraCore");
            Class<?> extraConstClass = Class.forName("net.kdt.pojavlaunch.extra.ExtraConstants");
            Object releaseTableKey = extraConstClass.getField("RELEASE_TABLE").get(null);
            Class<?> asyncDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader");
            if (extraCoreClass.getMethod("getValue", String.class).invoke(null, releaseTableKey) == null) {
                CountDownLatch latch = new CountDownLatch(1);
                refreshVersionListAsync(latch, false);
                latch.await(6, TimeUnit.SECONDS);
            }
            Object listed = asyncDownloaderClass.getMethod("getListedVersion", String.class).invoke(null, mcVersion);
            if (listed == null) {
                CountDownLatch latch = new CountDownLatch(1);
                refreshVersionListAsync(latch, true);
                latch.await(8, TimeUnit.SECONDS);
                listed = asyncDownloaderClass.getMethod("getListedVersion", String.class).invoke(null, mcVersion);
            }
            return listed;
        } catch (Throwable t) {
            Log.w(TAG, "getListedVersionWithRefresh failed for " + mcVersion, t);
            return null;
        }
    }

    private static void ensureVanillaVersionJson(File versionsDir, String mcVersion, String hintUrl) throws Exception {
        File verDir = new File(versionsDir, mcVersion);
        File jsonFile = new File(verDir, mcVersion + ".json");
        if (jsonFile.isFile() && jsonFile.length() > 0) {
            try {
                JSONObject existing = new JSONObject(readFileString(jsonFile));
                if (!existing.optString("id", "").isEmpty() && existing.has("downloads")) {
                    return;
                }
            } catch (Throwable ignored) {
            }
        }

        String targetUrl = hintUrl;
        String expectedSha1 = "";
        if (targetUrl == null || targetUrl.isEmpty()) {
            String manifestBody = httpGetString(MOJANG_MANIFEST_URL);
            JSONObject manifest = new JSONObject(manifestBody);
            JSONArray versions = manifest.optJSONArray("versions");
            if (versions != null) {
                for (int i = 0; i < versions.length(); i++) {
                    JSONObject item = versions.optJSONObject(i);
                    if (item != null && mcVersion.equals(item.optString("id"))) {
                        targetUrl = item.optString("url", "");
                        expectedSha1 = item.optString("sha1", "");
                        break;
                    }
                }
            }
        }
        if (targetUrl == null || targetUrl.isEmpty()) {
            throw new IOException("Minecraft version " + mcVersion + " was not found in Mojang's version manifest.");
        }
        if (!verDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            verDir.mkdirs();
        }
        downloadUrlToFile(targetUrl, jsonFile, expectedSha1);
    }

    private static void ensureFabricProfileJson(
            File versionsDir,
            String mcVersion,
            String loaderVer,
            String versionId
    ) throws Exception {
        File verDir = new File(versionsDir, versionId);
        File jsonFile = new File(verDir, versionId + ".json");
        if (jsonFile.isFile() && jsonFile.length() > 0) {
            try {
                JSONObject obj = new JSONObject(readFileString(jsonFile));
                if (obj.has("libraries")) return;
            } catch (Throwable ignored) {
            }
        }
        String url = "https://meta.fabricmc.net/v2/versions/loader/"
                + Uri.encode(mcVersion) + "/" + Uri.encode(loaderVer) + "/profile/json";
        String body = httpGetString(url);
        JSONObject obj = new JSONObject(body);
        obj.put("id", versionId);
        if (!verDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            verDir.mkdirs();
        }
        writeFileString(jsonFile, obj.toString(2));
    }

    private static void ensureQuiltProfileJson(
            File versionsDir,
            String mcVersion,
            String loaderVer,
            String versionId
    ) throws Exception {
        File verDir = new File(versionsDir, versionId);
        File jsonFile = new File(verDir, versionId + ".json");
        if (jsonFile.isFile() && jsonFile.length() > 0) {
            try {
                JSONObject obj = new JSONObject(readFileString(jsonFile));
                if (obj.has("libraries")) return;
            } catch (Throwable ignored) {
            }
        }
        String url = "https://meta.quiltmc.org/v3/versions/loader/"
                + Uri.encode(mcVersion) + "/" + Uri.encode(loaderVer) + "/profile/json";
        String body = httpGetString(url);
        JSONObject obj = new JSONObject(body);
        obj.put("id", versionId);
        if (!verDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            verDir.mkdirs();
        }
        writeFileString(jsonFile, obj.toString(2));
    }

    private static File downloadForgeInstallerJar(Context context, String mcVersion, String forgeVer) throws Exception {
        File cacheDir = new File(context.getCacheDir(), "frost_installers");
        if (!cacheDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            cacheDir.mkdirs();
        }
        String coord = forgeVer.startsWith(mcVersion + "-") ? forgeVer : (mcVersion + "-" + forgeVer);
        List<String> candidates = new ArrayList<>();
        candidates.add("https://maven.minecraftforge.net/net/minecraftforge/forge/" + coord + "/forge-" + coord + "-installer.jar");
        candidates.add("https://maven.minecraftforge.net/net/minecraftforge/forge/" + coord + "-" + mcVersion + "/forge-" + coord + "-" + mcVersion + "-installer.jar");

        File dest = new File(cacheDir, "forge-" + coord + "-installer.jar");
        if (dest.isFile() && dest.length() > 1024) {
            return dest;
        }
        Exception lastErr = null;
        for (String url : candidates) {
            try {
                downloadUrlToFile(url, dest, "");
                return dest;
            } catch (Exception e) {
                lastErr = e;
            }
        }
        throw lastErr != null ? lastErr : new IOException("Unable to download Forge installer for " + coord);
    }

    private static File downloadNeoForgeInstallerJar(Context context, String neoVer) throws Exception {
        File cacheDir = new File(context.getCacheDir(), "frost_installers");
        if (!cacheDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            cacheDir.mkdirs();
        }
        File dest = new File(cacheDir, "neoforge-" + neoVer + "-installer.jar");
        if (dest.isFile() && dest.length() > 1024) {
            return dest;
        }
        String url = "https://maven.neoforged.net/releases/net/neoforged/neoforge/"
                + Uri.encode(neoVer) + "/neoforge-" + Uri.encode(neoVer) + "-installer.jar";
        downloadUrlToFile(url, dest, "");
        return dest;
    }

    private static String installForgeOrNeoForgeFromJar(
            Activity activity,
            File installerJar,
            String mcVersion,
            String requestedVersionId,
            boolean isNeoForge,
            boolean alsoEmitLaunch
    ) throws Exception {
        File versionsDir = getAmethystVersionsDir();
        File libsDir = getAmethystLibrariesDir();
        File gameHome = getAmethystGameHome();
        if (versionsDir == null || libsDir == null || gameHome == null) {
            throw new IllegalStateException("Amethyst directories are not initialized.");
        }

        try (ZipFile zip = new ZipFile(installerJar)) {
            ZipEntry installProfileEntry = zip.getEntry("install_profile.json");
            ZipEntry versionJsonEntry = zip.getEntry("version.json");
            if (installProfileEntry == null) {
                throw new IOException("Installer archive missing install_profile.json");
            }
            JSONObject installProfile = new JSONObject(readZipEntryString(zip, installProfileEntry));

            // 1. Extract any bundled maven/ libraries embedded directly inside the installer jar
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                if (entry.isDirectory()) continue;
                String name = entry.getName().replace('\\', '/');
                if (name.startsWith("maven/")) {
                    String rel = name.substring("maven/".length());
                    if (!rel.isEmpty()) {
                        extractZipEntry(zip, entry, new File(libsDir, rel));
                    }
                }
            }

            // 2. Legacy Forge format (<= 1.12.2): versionInfo embedded in install_profile.json
            if (installProfile.has("versionInfo") && versionJsonEntry == null) {
                JSONObject versionInfo = installProfile.getJSONObject("versionInfo");
                versionInfo.put("id", requestedVersionId);
                if (!versionInfo.has("inheritsFrom") || versionInfo.optString("inheritsFrom", "").isEmpty()) {
                    versionInfo.put("inheritsFrom", mcVersion);
                }
                File outDir = new File(versionsDir, requestedVersionId);
                if (!outDir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outDir.mkdirs();
                }
                writeFileString(new File(outDir, requestedVersionId + ".json"), versionInfo.toString(2));

                JSONObject installMeta = installProfile.optJSONObject("install");
                if (installMeta != null) {
                    String filePath = installMeta.optString("filePath", "");
                    String coord = installMeta.optString("path", "");
                    if (!filePath.isEmpty() && !coord.isEmpty()) {
                        ZipEntry uniEntry = zip.getEntry(filePath);
                        if (uniEntry != null) {
                            extractZipEntry(zip, uniEntry, new File(libsDir, mavenCoordToPath(coord)));
                        }
                    }
                }
                downloadLibraryArray(libsDir, versionInfo.optJSONArray("libraries"), isNeoForge);
                return requestedVersionId;
            }

            // 3. Modern Forge (1.13+) & NeoForge
            if (versionJsonEntry == null) {
                throw new IOException("Modloader installer missing version.json");
            }
            JSONObject versionJson = new JSONObject(readZipEntryString(zip, versionJsonEntry));
            String nativeId = versionJson.optString("id", requestedVersionId);
            if (nativeId.isEmpty()) nativeId = requestedVersionId;

            // Download libraries required by install_profile.json and version.json
            emitInstallProgress("Downloading modloader libraries...", 74, alsoEmitLaunch);
            downloadLibraryArray(libsDir, installProfile.optJSONArray("libraries"), isNeoForge);
            downloadLibraryArray(libsDir, versionJson.optJSONArray("libraries"), isNeoForge);

            // Save version.json under nativeId and requestedVersionId (if distinct)
            writeVersionJsonFile(versionsDir, nativeId, versionJson);
            if (!requestedVersionId.equals(nativeId)) {
                JSONObject aliased = new JSONObject(versionJson.toString());
                aliased.put("id", requestedVersionId);
                writeVersionJsonFile(versionsDir, requestedVersionId, aliased);
            }

            JSONArray processors = installProfile.optJSONArray("processors");
            if (processors != null && processors.length() > 0) {
                emitInstallProgress("Running " + (isNeoForge ? "NeoForge" : "Forge") + " installer processors...", 80, alsoEmitLaunch);
                runModernInstallerProcessors(activity, installerJar, gameHome, versionsDir, nativeId, mcVersion);
            }
            return requestedVersionId;
        }
    }

    private static void writeVersionJsonFile(File versionsDir, String id, JSONObject json) {
        File outDir = new File(versionsDir, id);
        if (!outDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            outDir.mkdirs();
        }
        writeFileString(new File(outDir, id + ".json"), json.toString());
    }

    private static void downloadLibraryArray(File libsDir, JSONArray libs, boolean preferNeoForgeMaven) {
        if (libs == null) return;
        for (int i = 0; i < libs.length(); i++) {
            JSONObject lib = libs.optJSONObject(i);
            if (lib == null) continue;
            JSONObject downloads = lib.optJSONObject("downloads");
            JSONObject artifact = downloads != null ? downloads.optJSONObject("artifact") : null;
            String relPath = artifact != null ? artifact.optString("path", "") : "";
            String url = artifact != null ? artifact.optString("url", "") : "";
            String sha1 = artifact != null ? artifact.optString("sha1", "") : "";
            String coord = lib.optString("name", "");
            if (relPath.isEmpty() && !coord.isEmpty()) {
                relPath = mavenCoordToPath(coord);
            }
            if (relPath.isEmpty()) continue;

            File dest = new File(libsDir, relPath);
            if (dest.isFile() && dest.length() > 0) {
                if (sha1.isEmpty() || matchesSha1(dest, sha1)) {
                    continue;
                }
            }

            List<String> urls = new ArrayList<>();
            if (!url.isEmpty()) urls.add(url);
            String baseUrl = lib.optString("url", "");
            if (!baseUrl.isEmpty()) {
                urls.add((baseUrl.endsWith("/") ? baseUrl : baseUrl + "/") + relPath);
            }
            if (preferNeoForgeMaven) {
                urls.add("https://maven.neoforged.net/releases/" + relPath);
            }
            urls.add("https://maven.minecraftforge.net/" + relPath);
            urls.add("https://libraries.minecraft.net/" + relPath);
            urls.add("https://maven.fabricmc.net/" + relPath);
            urls.add("https://repo1.maven.org/maven2/" + relPath);

            for (String candidate : urls) {
                try {
                    downloadUrlToFile(candidate, dest, sha1);
                    break;
                } catch (Exception ignored) {
                }
            }
        }
    }

    private static void runModernInstallerProcessors(
            Activity activity,
            File installerJar,
            File gameHome,
            File versionsDir,
            String nativeId,
            String mcVersion
    ) throws Exception {
        File javaBin = findJavaBinaryForVersion(activity, mcVersion);
        boolean execSucceeded = false;
        if (javaBin != null) {
            try {
                File jreRoot = javaBin.getParentFile() != null ? javaBin.getParentFile().getParentFile() : null;
                ProcessBuilder pb = new ProcessBuilder(
                        javaBin.getAbsolutePath(),
                        "-Djava.awt.headless=true",
                        "-jar",
                        installerJar.getAbsolutePath(),
                        "--installClient",
                        gameHome.getAbsolutePath()
                );
                pb.directory(gameHome);
                pb.redirectErrorStream(true);
                if (jreRoot != null) {
                    String ld = new File(jreRoot, "lib").getAbsolutePath()
                            + ":" + new File(jreRoot, "lib/jli").getAbsolutePath()
                            + ":" + new File(jreRoot, "lib/server").getAbsolutePath()
                            + ":" + new File(jreRoot, "lib/aarch64").getAbsolutePath()
                            + ":" + new File(jreRoot, "lib/aarch64/jli").getAbsolutePath()
                            + ":" + new File(jreRoot, "lib/aarch64/server").getAbsolutePath();
                    String existingLd = pb.environment().get("LD_LIBRARY_PATH");
                    pb.environment().put("LD_LIBRARY_PATH", existingLd != null && !existingLd.isEmpty() ? ld + ":" + existingLd : ld);
                }
                Process proc = pb.start();
                try (InputStream is = proc.getInputStream()) {
                    byte[] buf = new byte[4096];
                    while (is.read(buf) != -1) {
                        // Drain installer output
                    }
                }
                if (proc.waitFor(180, TimeUnit.SECONDS) && proc.exitValue() == 0) {
                    execSucceeded = true;
                }
            } catch (Throwable t) {
                Log.w(TAG, "Headless ProcessBuilder installer failed, trying JavaGUILauncherActivity fallback", t);
            }
        }

        if (!execSucceeded) {
            // Launch Amethyst's native JavaGUILauncherActivity (runs via libpojavexec JNI without execve restrictions)
            try {
                Class<?> guiActivityClass = Class.forName("net.kdt.pojavlaunch.JavaGUILauncherActivity");
                File markerFile = new File(versionsDir, nativeId + File.separator + nativeId + ".json");
                long prevModified = markerFile.exists() ? markerFile.lastModified() : 0L;
                activity.runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(activity, guiActivityClass);
                        intent.putExtra("modFile", installerJar);
                        intent.putExtra("modUri", Uri.fromFile(installerJar));
                        intent.putExtra("skipDetectMod", true);
                        intent.putExtra("force_headless", true);
                        intent.putExtra("javaArgs", "-jar \"" + installerJar.getAbsolutePath()
                                + "\" --installClient \"" + gameHome.getAbsolutePath() + "\"");
                        activity.startActivity(intent);
                    } catch (Throwable inner) {
                        Log.w(TAG, "Failed to start JavaGUILauncherActivity", inner);
                    }
                });
                long deadline = System.currentTimeMillis() + 90_000L;
                while (System.currentTimeMillis() < deadline) {
                    Thread.sleep(1000L);
                    if (markerFile.isFile() && markerFile.lastModified() > prevModified) {
                        break;
                    }
                }
            } catch (ClassNotFoundException ignored) {
            }
        }
    }

    private static File findJavaBinaryForVersion(Context context, String mcVersion) {
        int needed = inferRequiredJavaMajor(mcVersion);
        File runtimeRoot = new File(context.getFilesDir(), "runtimes");
        File[] dirs = runtimeRoot.listFiles();
        if (dirs == null) return null;
        File best = null;
        int bestScore = Integer.MAX_VALUE;
        for (File dir : dirs) {
            File bin = new File(dir, "bin/java");
            if (!dir.isDirectory() || !bin.isFile()) continue;
            int major = inferJavaMajorFromDir(dir.getName());
            int score = major >= needed ? (major - needed) : (1000 + (needed - major));
            if (score < bestScore) {
                bestScore = score;
                best = bin;
            }
        }
        return best;
    }

    private static int inferRequiredJavaMajor(String mcVersion) {
        if (mcVersion == null || mcVersion.isEmpty()) return 21;
        String[] parts = mcVersion.split("\\.");
        try {
            int first = Integer.parseInt(parts[0]);
            if (first >= 26) return 21;
            int minor = parts.length > 1 ? Integer.parseInt(parts[1].replaceAll("[^0-9].*$", "")) : 21;
            int patch = parts.length > 2 ? Integer.parseInt(parts[2].replaceAll("[^0-9].*$", "")) : 0;
            if (minor > 20 || (minor == 20 && patch >= 5)) return 21;
            if (minor >= 17) return 17;
            return 8;
        } catch (NumberFormatException e) {
            return 21;
        }
    }

    private static int inferJavaMajorFromDir(String name) {
        if (name.contains("25")) return 25;
        if (name.contains("21")) return 21;
        if (name.contains("17")) return 17;
        return 8;
    }

    private static void runAmethystDownloadGame(
            Activity activity,
            Object listedVersion,
            String targetVersion,
            boolean alsoEmitLaunch
    ) throws Exception {
        Class<?> versionClass = Class.forName("net.kdt.pojavlaunch.JMinecraftVersionList$Version");
        Class<?> mcDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.MinecraftDownloader");
        Object downloader = mcDownloaderClass.getDeclaredConstructor().newInstance();
        Method downloadGameMethod = mcDownloaderClass.getDeclaredMethod(
                "downloadGame",
                Activity.class,
                versionClass,
                String.class
        );
        downloadGameMethod.setAccessible(true);

        Class<?> progressLayoutClass = null;
        Object downloadKey = null;
        try {
            progressLayoutClass = Class.forName("com.kdt.mcgui.ProgressLayout");
            downloadKey = progressLayoutClass.getField("DOWNLOAD_MINECRAFT").get(null);
            emitInstallProgress("Downloading & verifying " + targetVersion + " files...", 55, alsoEmitLaunch);
            downloadGameMethod.invoke(downloader, activity, listedVersion, targetVersion);
        } finally {
            if (progressLayoutClass != null && downloadKey != null) {
                try {
                    progressLayoutClass.getMethod("clearProgress", String.class).invoke(null, downloadKey);
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private static void ensureLauncherProfilesInitialized() {
        try {
            Class<?> profilesClass = Class.forName("net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles");
            Field mainJsonField = profilesClass.getField("mainProfileJson");
            if (mainJsonField.get(null) == null) {
                profilesClass.getMethod("load").invoke(null);
            }
            profilesClass.getMethod("write").invoke(null);
        } catch (Throwable t) {
            Log.w(TAG, "ensureLauncherProfilesInitialized warning", t);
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

            // Ensure lowest graphics options exist before launching Minecraft
            if (!gameDir.isEmpty()) {
                FrostInstanceStore.writeLowestGraphicsOptions(new File(gameDir), false);
            }
            File amethystHome = getAmethystGameHome();
            if (amethystHome != null) {
                FrostInstanceStore.writeLowestGraphicsOptions(amethystHome, false);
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
                setField(mainJson, "selectedProfile", "FrostAndroid");
                profilesClass.getMethod("write").invoke(null);
            }

            Class<?> prefsClass = Class.forName("net.kdt.pojavlaunch.prefs.LauncherPreferences");
            Field ramField = prefsClass.getField("PREF_RAM_ALLOCATION");
            ramField.setInt(null, maxMemory);
            Field defaultPrefField = prefsClass.getField("DEFAULT_PREF");
            SharedPreferences defaultPref = (SharedPreferences) defaultPrefField.get(null);
            if (defaultPref != null) {
                defaultPref.edit().putString("currentProfile", "FrostAndroid").commit();
            }

            Class<?> asyncDownloaderClass = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader");
            String normalizedVersionId = (String) asyncDownloaderClass
                    .getMethod("normalizeVersionId", String.class)
                    .invoke(null, version);

            Class<?> doneListenerInterface = Class.forName("net.kdt.pojavlaunch.tasks.AsyncMinecraftDownloader$DoneListener");
            Class<?> contextAwareListenerClass = Class.forName("net.kdt.pojavlaunch.lifecycle.ContextAwareDoneListener");
            Constructor<?> listenerCtor = contextAwareListenerClass.getConstructor(Context.class, String.class);
            Object doneListener = listenerCtor.newInstance(activity, normalizedVersionId);

            Class<?> toolsClass = Class.forName("net.kdt.pojavlaunch.Tools");
            boolean isOnline = Boolean.TRUE.equals(toolsClass.getMethod("isOnline", Context.class).invoke(null, activity));

            Class<?> appClass = Class.forName("net.kdt.pojavlaunch.PojavApplication");
            ExecutorService executor = (ExecutorService) appClass.getField("sExecutorService").get(null);

            emitProgress("Preparing " + normalizedVersionId + " & Java runtime...", 15);
            final String targetVersion = normalizedVersionId;

            executor.execute(() -> {
                try {
                    boolean installed = isVersionInstalled(targetVersion);
                    if (!installed) {
                        if (!isOnline) {
                            throw new IllegalStateException("No internet connection and version " + targetVersion + " is not installed yet.");
                        }
                        JSONObject installReq = new JSONObject();
                        installReq.put("versionId", targetVersion);
                        installReq.put("minecraftVersion", launchOptions.optString("minecraftVersion", ""));
                        installReq.put("gameDirectory", gameDir);
                        if (launchOptions.has("runtime")) {
                            installReq.put("runtime", launchOptions.optJSONObject("runtime"));
                        }
                        installVersionInternal(activity, installReq, true);
                    } else if (isOnline) {
                        Object listed = getListedVersionWithRefresh(targetVersion);
                        runAmethystDownloadGame(activity, listed, targetVersion, true);
                    }
                    if (!isVersionInstalled(targetVersion)) {
                        throw new IllegalStateException("Version " + targetVersion + " files are incomplete or missing.");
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
                }

                try {
                    launchingToGame = true;
                    setCurrentActivity(activity);
                    emitProgress("Starting Minecraft " + targetVersion + "...", 95);
                    doneListenerInterface.getMethod("onDownloadDone").invoke(doneListener);
                } catch (Throwable t) {
                    launchingToGame = false;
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
            Object dirVer = toolsClass.getField("DIR_HOME_VERSION").get(null);
            if (!(dirVer instanceof String) || ((String) dirVer).isEmpty()) {
                try {
                    toolsClass.getMethod("initContextConstants", Context.class).invoke(null, context);
                } catch (Throwable ignored) {
                }
            }
            if (Boolean.TRUE.equals(ok)) {
                Class<?> prefsClass = Class.forName("net.kdt.pojavlaunch.prefs.LauncherPreferences");
                prefsClass.getMethod("loadPreferences", Context.class).invoke(null, context);
                if (!componentsUnpacked) {
                    componentsUnpacked = true;
                    Class<?> assetMgr = Class.forName("net.kdt.pojavlaunch.tasks.AsyncAssetManager");
                    assetMgr.getMethod("unpackComponents", Context.class).invoke(null, context);
                    assetMgr.getMethod("unpackSingleFiles", Context.class).invoke(null, context);
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "ensureAmethystComponents failed", t);
        }
    }

    private static String httpGetString(String urlStr) throws Exception {
        URL url = new URL(urlStr);
        for (int redirect = 0; redirect < 5; redirect++) {
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(60000);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirect without Location for " + urlStr);
                }
                url = new URL(url, loc);
                continue;
            }
            if (code >= 400) {
                conn.disconnect();
                throw new IOException("HTTP " + code + " fetching " + url);
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } finally {
                conn.disconnect();
            }
        }
        throw new IOException("Too many redirects fetching " + urlStr);
    }

    private static void downloadUrlToFile(String urlStr, File dest, String expectedSha1) throws Exception {
        if (dest.isFile() && dest.length() > 0 && (expectedSha1 == null || expectedSha1.isEmpty() || matchesSha1(dest, expectedSha1))) {
            return;
        }
        File parent = dest.getParentFile();
        if (parent != null && !parent.exists()) {
            //noinspection ResultOfMethodCallIgnored
            parent.mkdirs();
        }
        URL url = new URL(urlStr);
        for (int redirect = 0; redirect < 5; redirect++) {
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(60000);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirect without Location for " + urlStr);
                }
                url = new URL(url, loc);
                continue;
            }
            if (code >= 400) {
                conn.disconnect();
                throw new IOException("HTTP " + code + " downloading " + url);
            }
            File tmp = new File(parent, dest.getName() + ".part");
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
            } finally {
                conn.disconnect();
            }
            if (dest.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dest.delete();
            }
            if (!tmp.renameTo(dest)) {
                throw new IOException("Failed to write downloaded file to " + dest);
            }
            return;
        }
        throw new IOException("Too many redirects downloading " + urlStr);
    }

    private static boolean matchesSha1(File file, String expectedSha1) {
        if (expectedSha1 == null || expectedSha1.isEmpty()) return true;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            try (FileInputStream in = new FileInputStream(file)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    md.update(buf, 0, n);
                }
            }
            byte[] digest = md.digest();
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format(Locale.ROOT, "%02x", b));
            }
            return sb.toString().equalsIgnoreCase(expectedSha1);
        } catch (Throwable t) {
            return false;
        }
    }

    private static String mavenCoordToPath(String coord) {
        if (coord == null || coord.isEmpty()) return "";
        String ext = "jar";
        String core = coord;
        int atIdx = core.indexOf('@');
        if (atIdx > 0) {
            ext = core.substring(atIdx + 1);
            core = core.substring(0, atIdx);
        }
        String[] parts = core.split(":");
        if (parts.length < 3) return "";
        String groupPath = parts[0].replace('.', '/');
        String artifact = parts[1];
        String version = parts[2];
        String classifier = parts.length > 3 ? "-" + parts[3] : "";
        return groupPath + "/" + artifact + "/" + version + "/" + artifact + "-" + version + classifier + "." + ext;
    }

    private static void extractZipEntry(ZipFile zip, ZipEntry entry, File dest) throws IOException {
        File parent = dest.getParentFile();
        if (parent != null && !parent.exists()) {
            //noinspection ResultOfMethodCallIgnored
            parent.mkdirs();
        }
        try (InputStream in = new BufferedInputStream(zip.getInputStream(entry));
             FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
        }
    }

    private static String readZipEntryString(ZipFile zip, ZipEntry entry) throws IOException {
        try (InputStream in = zip.getInputStream(entry);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static String readFileString(File file) {
        if (!file.exists()) return null;
        try (FileInputStream in = new FileInputStream(file);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    private static void writeFileString(File file, String content) {
        File parent = file.getParentFile();
        if (parent != null && !parent.exists()) {
            //noinspection ResultOfMethodCallIgnored
            parent.mkdirs();
        }
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(content.getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {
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
