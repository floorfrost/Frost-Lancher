package com.floorfrost.launcher;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Persists Frost Launcher instances, profiles, and scans local mods/packs/saves
 * under the app's Android storage root.
 */
public final class FrostInstanceStore {
    private final File gameRoot;
    private final File instancesFile;

    public FrostInstanceStore(Context context) {
        File external = context.getExternalFilesDir(null);
        File base = external != null ? external : context.getFilesDir();
        this.gameRoot = new File(base, "frost_game");
        if (!this.gameRoot.exists()) {
            //noinspection ResultOfMethodCallIgnored
            this.gameRoot.mkdirs();
        }
        this.instancesFile = new File(this.gameRoot, "instances.json");
        ensureDefaultInstance();
    }

    public File getGameRoot() {
        return gameRoot;
    }

    public File getModpacksDir() {
        File dir = new File(gameRoot, "modpacks");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public File getVersionsRoot() {
        File amethystVersions = FrostAmethystLauncher.getAmethystVersionsDir();
        File root = amethystVersions != null ? amethystVersions : new File(gameRoot, "versions");
        if (!root.exists()) {
            //noinspection ResultOfMethodCallIgnored
            root.mkdirs();
        }
        return root;
    }

    public interface InstallProgressCallback {
        void onProgress(int completed, int total, String currentFile);
    }
    private void ensureDefaultInstance() {
        if (instancesFile.exists()) {
            File defaultDir = new File(gameRoot, "instances/Frost-Android");
            if (defaultDir.exists()) {
                writeLowestGraphicsOptions(defaultDir, false);
            }
            return;
        }
        File defaultDir = new File(gameRoot, "instances/Frost-Android");
        ensureInstanceDirs(defaultDir);
        writeLowestGraphicsOptions(defaultDir, false);

        JSONArray arr = new JSONArray();
        try {
            long now = System.currentTimeMillis();
            JSONObject runtime = new JSONObject()
                    .put("minecraft", "1.21.4")
                    .put("forge", "")
                    .put("neoForged", "")
                    .put("fabricLoader", "0.16.10")
                    .put("quiltLoader", "")
                    .put("optifine", "")
                    .put("labyMod", "");

            JSONObject inst = new JSONObject()
                    .put("path", defaultDir.getAbsolutePath())
                    .put("name", "Frost Android")
                    .put("author", "Frost Launcher")
                    .put("description", "Minecraft: Java Edition powered by Amethyst runtime")
                    .put("version", "1.21.4")
                    .put("edition", "java")
                    .put("runtime", runtime)
                    .put("url", "")
                    .put("icon", "")
                    .put("fileApi", "")
                    .put("minMemory", 512)
                    .put("maxMemory", 2048)
                    .put("assignMemory", true)
                    .put("vmOptions", new JSONArray())
                    .put("mcOptions", new JSONArray())
                    .put("lastAccessDate", now)
                    .put("lastPlayedDate", 0)
                    .put("playtime", 0)
                    .put("creationDate", now);
            arr.put(inst);
            writeString(instancesFile, arr.toString(2));
        } catch (JSONException ignored) {
        }
    }

    private static void ensureInstanceDirs(File instanceDir) {
        String[] subdirs = {"mods", "resourcepacks", "shaderpacks", "saves", "screenshots"};
        for (String sub : subdirs) {
            File dir = new File(instanceDir, sub);
            if (!dir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
            }
        }
    }

    public synchronized JSONObject getSharedInstancesState() throws JSONException {
        JSONArray instances = readInstancesArray();
        JSONObject all = new JSONObject();
        for (int i = 0; i < instances.length(); i++) {
            JSONObject inst = instances.getJSONObject(i);
            String path = inst.optString("path");
            if (!path.isEmpty()) {
                all.put(path, inst);
            }
        }
        return new JSONObject()
                .put("id", "InstanceState")
                .put("all", all)
                .put("instances", instances)
                .put("groups", new JSONArray());
    }

    public synchronized String createInstance(JSONObject option) throws JSONException {
        String rawName = option.optString("name", "Frost-" + System.currentTimeMillis()).trim();
        if (rawName.isEmpty()) rawName = "Frost-" + System.currentTimeMillis();
        String safeSlug = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeSlug.isEmpty()) safeSlug = "Frost-" + System.currentTimeMillis();
        File dir = new File(gameRoot, "instances/" + safeSlug);
        int suffix = 2;
        while (findInstanceByPath(dir.getAbsolutePath()) != null) {
            dir = new File(gameRoot, "instances/" + safeSlug + "-" + suffix++);
        }
        ensureInstanceDirs(dir);
        writeLowestGraphicsOptions(dir, true);

        long now = System.currentTimeMillis();
        JSONObject runtime = option.optJSONObject("runtime");
        if (runtime == null) runtime = new JSONObject();
        JSONObject mergedRuntime = new JSONObject()
                .put("minecraft", runtime.optString("minecraft", "1.21.4"))
                .put("forge", runtime.optString("forge", ""))
                .put("neoForged", runtime.optString("neoForged", ""))
                .put("fabricLoader", runtime.optString("fabricLoader", ""))
                .put("quiltLoader", runtime.optString("quiltLoader", ""))
                .put("optifine", runtime.optString("optifine", ""))
                .put("labyMod", runtime.optString("labyMod", ""));

        JSONObject inst = new JSONObject(option.toString());
        inst.put("path", dir.getAbsolutePath());
        inst.put("name", rawName);
        inst.put("edition", "java");
        inst.put("runtime", mergedRuntime);
        inst.put("creationDate", now);
        inst.put("lastAccessDate", now);

        JSONArray arr = readInstancesArray();
        arr.put(inst);
        writeString(instancesFile, arr.toString(2));
        return dir.getAbsolutePath();
    }

    public synchronized void editInstance(JSONObject option) throws JSONException {
        String targetPath = option.optString("instancePath", option.optString("path", ""));
        if (targetPath.isEmpty()) return;
        JSONArray arr = readInstancesArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject inst = arr.getJSONObject(i);
            if (targetPath.equals(inst.optString("path"))) {
                JSONArray names = option.names();
                if (names != null) {
                    for (int k = 0; k < names.length(); k++) {
                        String key = names.getString(k);
                        if (!"instancePath".equals(key)) {
                            inst.put(key, option.get(key));
                        }
                    }
                }
                break;
            }
        }
        writeString(instancesFile, arr.toString(2));
    }

    public synchronized void deleteInstance(String targetPath) throws JSONException {
        JSONArray arr = readInstancesArray();
        JSONArray next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject inst = arr.getJSONObject(i);
            if (!targetPath.equals(inst.optString("path"))) {
                next.put(inst);
            }
        }
        writeString(instancesFile, next.toString(2));
        if (targetPath != null && !targetPath.isEmpty()) {
            try {
                File instancesRoot = new File(gameRoot, "instances").getCanonicalFile();
                File targetDir = new File(targetPath).getCanonicalFile();
                if (targetDir.exists() && targetDir.getPath().startsWith(instancesRoot.getPath() + File.separator)) {
                    deleteRecursive(targetDir);
                }
            } catch (IOException ignored) {
            }
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursive(child);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    /**
     * Populates Minecraft's options.txt with the absolute lowest graphics profile
     * (minimum chunks, animations off, fast graphics, zero mipmap/shadows/clouds).
     */
    public static void writeLowestGraphicsOptions(File gameDir, boolean forceApplyLowest) {
        if (gameDir == null) return;
        if (!gameDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            gameDir.mkdirs();
        }
        File optionsFile = new File(gameDir, "options.txt");
        if (optionsFile.isFile() && !forceApplyLowest) {
            return;
        }
        Map<String, String> merged = readOptionsMap(optionsFile);
        merged.put("renderDistance", "2");
        merged.put("simulationDistance", "5");
        merged.put("graphicsMode", "0");
        merged.put("fancyGraphics", "false");
        merged.put("ao", "0");
        merged.put("particles", "2");
        merged.put("renderClouds", "false");
        merged.put("entityShadows", "false");
        merged.put("mipmapLevels", "0");
        merged.put("biomeBlendRadius", "0");
        merged.put("entityDistanceScaling", "0.5");
        merged.put("bobView", "false");
        merged.put("fovEffectScale", "0.0");
        merged.put("screenEffectScale", "0.0");
        merged.put("damageTiltStrength", "0.0");
        merged.put("glintSpeed", "0.0");
        merged.put("glintStrength", "0.0");
        merged.put("menuBackgroundBlurriness", "0");
        merged.put("enableVsync", "false");
        merged.put("maxFps", "60");
        merged.put("attackIndicator", "0");
        merged.put("snooperEnabled", "false");
        merged.put("pauseOnLostFocus", "false");
        writeOptionsMap(optionsFile, merged);
    }

    public synchronized JSONObject getGameOptions(String instancePath) throws JSONException {
        JSONObject out = new JSONObject();
        if (instancePath == null || instancePath.isEmpty()) return out;
        File optionsFile = new File(instancePath, "options.txt");
        Map<String, String> map = readOptionsMap(optionsFile);
        for (Map.Entry<String, String> entry : map.entrySet()) {
            String v = entry.getValue();
            if ("true".equals(v)) out.put(entry.getKey(), true);
            else if ("false".equals(v)) out.put(entry.getKey(), false);
            else if (v.matches("^-?\\d+$")) {
                try {
                    out.put(entry.getKey(), Long.parseLong(v));
                } catch (NumberFormatException e) {
                    out.put(entry.getKey(), v);
                }
            } else if (v.matches("^-?\\d+\\.\\d+$")) {
                try {
                    out.put(entry.getKey(), Double.parseDouble(v));
                } catch (NumberFormatException e) {
                    out.put(entry.getKey(), v);
                }
            } else if (v.startsWith("[") && v.endsWith("]")) {
                try {
                    out.put(entry.getKey(), new JSONArray(v));
                } catch (JSONException e) {
                    out.put(entry.getKey(), v);
                }
            } else {
                out.put(entry.getKey(), v);
            }
        }
        return out;
    }

    public synchronized void editGameSetting(String instancePath, JSONObject patch) {
        if (instancePath == null || instancePath.isEmpty() || patch == null) return;
        File dir = new File(instancePath);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        File optionsFile = new File(dir, "options.txt");
        Map<String, String> map = readOptionsMap(optionsFile);
        Iterator<String> keys = patch.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if ("instancePath".equals(key) || patch.isNull(key)) continue;
            Object val = patch.opt(key);
            if (val != null) {
                map.put(key, String.valueOf(val));
            }
        }
        writeOptionsMap(optionsFile, map);
    }

    private static Map<String, String> readOptionsMap(File optionsFile) {
        Map<String, String> map = new LinkedHashMap<>();
        String content = readString(optionsFile);
        if (content == null || content.isEmpty()) return map;
        String[] lines = content.split("\\r?\\n");
        for (String line : lines) {
            int idx = line.indexOf(':');
            if (idx > 0) {
                String k = line.substring(0, idx).trim();
                String v = line.substring(idx + 1).trim();
                if (!k.isEmpty()) {
                    map.put(k, v);
                }
            }
        }
        return map;
    }

    private static void writeOptionsMap(File optionsFile, Map<String, String> map) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : map.entrySet()) {
            sb.append(entry.getKey()).append(':').append(entry.getValue()).append('\n');
        }
        writeString(optionsFile, sb.toString());
    }

    public JSONObject scanResourceState(String instancePath, String subdir) throws JSONException {
        File dir = new File(instancePath, subdir);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        JSONArray files = new JSONArray();
        File[] children = dir.listFiles();
        if (children != null) {
            for (File f : children) {
                if (!f.isFile()) continue;
                String name = f.getName();
                String cleanName = name.endsWith(".disabled")
                        ? name.substring(0, name.length() - ".disabled".length())
                        : name;
                JSONObject item = new JSONObject()
                        .put("path", f.getAbsolutePath())
                        .put("fileName", name)
                        .put("name", cleanName)
                        .put("size", f.length())
                        .put("mtime", f.lastModified())
                        .put("ino", Math.abs(f.getAbsolutePath().hashCode()))
                        .put("hash", Integer.toHexString(f.getAbsolutePath().hashCode()))
                        .put("domain", subdir)
                        .put("storedDate", f.lastModified())
                        .put("metadata", new JSONObject());
                files.put(item);
            }
        }
        return new JSONObject()
                .put("id", instancePath + ":" + subdir)
                .put("files", files)
                .put("errors", new JSONArray());
    }

    public boolean toggleModEnabled(String filePath, boolean enable) {
        File current = new File(filePath);
        if (!current.exists()) return false;
        String name = current.getName();
        File target;
        if (enable && name.endsWith(".disabled")) {
            target = new File(current.getParentFile(), name.substring(0, name.length() - ".disabled".length()));
        } else if (!enable && !name.endsWith(".disabled")) {
            target = new File(current.getParentFile(), name + ".disabled");
        } else {
            return true;
        }
        return current.renameTo(target);
    }

    public JSONObject scanJavaRuntimes(Context context) throws JSONException {
        JSONArray list = new JSONArray();
        File runtimeRoot = new File(context.getFilesDir(), "runtimes");
        File[] dirs = runtimeRoot.listFiles();
        if (dirs != null) {
            for (File dir : dirs) {
                File javaBin = new File(dir, "bin/java");
                if (dir.isDirectory() && javaBin.exists()) {
                    list.put(new JSONObject()
                            .put("path", javaBin.getAbsolutePath())
                            .put("version", dir.getName())
                            .put("majorVersion", inferMajorVersion(dir.getName()))
                            .put("valid", true)
                            .put("arch", "arm64"));
                }
            }
        }
        return new JSONObject().put("id", "JavaState").put("all", list);
    }

    public void installVersionJson(String versionId, String jsonContent) {
        if (versionId == null || versionId.isEmpty() || jsonContent == null || jsonContent.isEmpty()) return;
        File dir = new File(getVersionsRoot(), versionId);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        writeString(new File(dir, versionId + ".json"), jsonContent);
    }

    public JSONObject scanLocalVersions() throws JSONException {
        File versionsRoot = getVersionsRoot();
        JSONArray local = new JSONArray();
        File[] dirs = versionsRoot.listFiles();
        if (dirs != null) {
            for (File dir : dirs) {
                if (!dir.isDirectory()) continue;
                String id = dir.getName();
                File jsonFile = new File(dir, id + ".json");
                if (!jsonFile.isFile() || jsonFile.length() == 0) continue;
                String raw = readString(jsonFile);
                if (raw == null || raw.isEmpty()) continue;
                try {
                    JSONObject parsed = new JSONObject(raw);
                    String inheritsFrom = parsed.optString("inheritsFrom", "");
                    String mc = !inheritsFrom.isEmpty() ? inheritsFrom : id;
                    String jarId = parsed.optString("jar", mc);
                    if (jarId.isEmpty()) jarId = mc;
                    File baseJson = new File(versionsRoot, mc + File.separator + mc + ".json");
                    File baseJar = new File(versionsRoot, jarId + File.separator + jarId + ".jar");
                    if (!inheritsFrom.isEmpty() && (!baseJson.isFile() || baseJson.length() == 0)) {
                        continue;
                    }
                    if (!baseJar.isFile() || baseJar.length() == 0) {
                        continue;
                    }

                    String fabric = id.contains("-fabric-") ? id.substring(id.indexOf("-fabric-") + 8) : "";
                    String quilt = id.contains("-quilt-") ? id.substring(id.indexOf("-quilt-") + 7) : "";
                    String forge = id.contains("-forge-") ? id.substring(id.indexOf("-forge-") + 7) : "";
                    String neoForged = "";
                    if (id.contains("-neoforge-")) {
                        neoForged = id.substring(id.indexOf("-neoforge-") + 10);
                    } else if (id.startsWith("neoforge-")) {
                        neoForged = id.substring("neoforge-".length());
                    }

                    JSONArray chain = new JSONArray().put(dir.getAbsolutePath());
                    JSONArray inheritances = new JSONArray().put(id);
                    if (!inheritsFrom.isEmpty() && !inheritsFrom.equals(id)) {
                        chain.put(new File(versionsRoot, inheritsFrom).getAbsolutePath());
                        inheritances.put(inheritsFrom);
                    }
                    JSONObject assetIndex = parsed.optJSONObject("assetIndex");
                    String assets = parsed.optString("assets", assetIndex != null ? assetIndex.optString("id", "19") : "19");

                    local.put(new JSONObject()
                            .put("id", id)
                            .put("minecraft", mc)
                            .put("fabric", fabric)
                            .put("forge", forge)
                            .put("neoForged", neoForged)
                            .put("quilt", quilt)
                            .put("optifine", "")
                            .put("labyMod", "")
                            .put("installed", true)
                            .put("folder", dir.getAbsolutePath())
                            .put("pathChain", chain)
                            .put("inheritances", inheritances)
                            .put("libraries", new JSONArray())
                            .put("arguments", new JSONObject().put("game", new JSONArray()).put("jvm", new JSONArray()))
                            .put("mainClass", parsed.optString("mainClass", "net.minecraft.client.main.Main"))
                            .put("minimumLauncherVersion", parsed.optInt("minimumLauncherVersion", 21))
                            .put("releaseTime", parsed.optString("releaseTime", ""))
                            .put("time", parsed.optString("time", ""))
                            .put("type", parsed.optString("type", "release"))
                            .put("assets", assets));
                } catch (JSONException ignored) {
                    Log.w("FrostInstanceStore", "Skipping invalid version json for " + id);
                }
            }
        }
        return new JSONObject()
                .put("id", "LocalVersions")
                .put("local", local)
                .put("servers", new JSONArray());
    }

    public void installInstanceFiles(
            String instancePath,
            JSONArray oldFiles,
            JSONArray files,
            InstallProgressCallback callback
    ) throws Exception {
        if (instancePath == null || instancePath.isEmpty()) return;
        File instanceDir = new File(instancePath);
        ensureInstanceDirs(instanceDir);
        String canonicalRoot = instanceDir.getCanonicalPath() + File.separator;

        if (oldFiles != null) {
            for (int i = 0; i < oldFiles.length(); i++) {
                JSONObject old = oldFiles.optJSONObject(i);
                String rel = old != null ? old.optString("path", "") : oldFiles.optString(i, "");
                if (rel.isEmpty()) continue;
                File target = rel.startsWith("/") ? new File(rel) : new File(instanceDir, rel);
                if (target.exists() && target.getCanonicalPath().startsWith(canonicalRoot)) {
                    //noinspection ResultOfMethodCallIgnored
                    target.delete();
                }
            }
        }

        if (files == null || files.length() == 0) return;
        int total = files.length();
        for (int i = 0; i < total; i++) {
            JSONObject f = files.optJSONObject(i);
            if (f == null) continue;
            String rel = f.optString("path", "").replace('\\', '/');
            if (rel.isEmpty()) continue;
            while (rel.startsWith("/")) rel = rel.substring(1);

            File dest = new File(instanceDir, rel);
            if (!dest.getCanonicalPath().startsWith(canonicalRoot)) {
                throw new IOException("Refusing unsafe path traversal: " + rel);
            }
            JSONArray downloads = f.optJSONArray("downloads");
            if (downloads == null || downloads.length() == 0) continue;

            if (callback != null) {
                callback.onProgress(i, total, dest.getName());
            }
            Exception lastErr = null;
            boolean ok = false;
            for (int u = 0; u < downloads.length(); u++) {
                String url = downloads.optString(u, "");
                if (url.isEmpty()) continue;
                try {
                    downloadFile(url, dest);
                    ok = true;
                    break;
                } catch (Exception e) {
                    lastErr = e;
                }
            }
            if (!ok && lastErr != null) {
                throw lastErr;
            }
        }
        if (callback != null) {
            callback.onProgress(total, total, "done");
        }
    }

    public synchronized JSONObject importModpackArchive(
            JSONObject opts,
            InstallProgressCallback callback
    ) throws Exception {
        String modpackPath = opts.optString("path", "");
        String iconUrl = opts.optString("icon", "");
        JSONObject upstream = opts.optJSONObject("upstream");
        String existingPath = opts.optString("instancePath", "");

        File archive = new File(modpackPath);
        if (!archive.isFile()) {
            throw new IOException("Modpack archive not found: " + modpackPath);
        }

        try (ZipFile zip = new ZipFile(archive)) {
            ZipEntry mrEntry = zip.getEntry("modrinth.index.json");
            ZipEntry cfEntry = zip.getEntry("manifest.json");

            String packName = archive.getName().replaceAll("\\.(mrpack|zip)$", "");
            String summary = "";
            JSONObject runtime = new JSONObject()
                    .put("minecraft", "1.21.4")
                    .put("forge", "")
                    .put("neoForged", "")
                    .put("fabricLoader", "")
                    .put("quiltLoader", "")
                    .put("optifine", "")
                    .put("labyMod", "");

            JSONObject mrIndex = null;
            JSONObject cfManifest = null;

            if (mrEntry != null) {
                mrIndex = new JSONObject(readZipEntryString(zip, mrEntry));
                packName = mrIndex.optString("name", packName);
                summary = mrIndex.optString("summary", "");
                JSONObject deps = mrIndex.optJSONObject("dependencies");
                if (deps != null) {
                    runtime.put("minecraft", deps.optString("minecraft", "1.21.4"));
                    runtime.put("fabricLoader", deps.optString("fabric-loader", ""));
                    runtime.put("quiltLoader", deps.optString("quilt-loader", ""));
                    runtime.put("forge", deps.optString("forge", ""));
                    runtime.put("neoForged", deps.optString("neoforge", ""));
                }
            } else if (cfEntry != null) {
                cfManifest = new JSONObject(readZipEntryString(zip, cfEntry));
                packName = cfManifest.optString("name", packName);
                JSONObject mcObj = cfManifest.optJSONObject("minecraft");
                if (mcObj != null) {
                    runtime.put("minecraft", mcObj.optString("version", "1.21.4"));
                    JSONArray loaders = mcObj.optJSONArray("modLoaders");
                    if (loaders != null && loaders.length() > 0) {
                        for (int i = 0; i < loaders.length(); i++) {
                            String loaderId = loaders.getJSONObject(i).optString("id", "");
                            if (loaderId.startsWith("fabric-")) {
                                runtime.put("fabricLoader", loaderId.substring("fabric-".length()));
                            } else if (loaderId.startsWith("quilt-")) {
                                runtime.put("quiltLoader", loaderId.substring("quilt-".length()));
                            } else if (loaderId.startsWith("neoforge-")) {
                                runtime.put("neoForged", loaderId.substring("neoforge-".length()));
                            } else if (loaderId.startsWith("forge-")) {
                                runtime.put("forge", loaderId.substring("forge-".length()));
                            }
                        }
                    }
                }
            }

            String targetPath;
            JSONObject instanceOption = new JSONObject()
                    .put("name", packName)
                    .put("description", summary)
                    .put("icon", iconUrl)
                    .put("runtime", runtime)
                    .put("version", runtime.optString("minecraft", "1.21.4"));
            if (upstream != null) {
                instanceOption.put("upstream", upstream);
            }
            if (!existingPath.isEmpty()) {
                instanceOption.put("instancePath", existingPath);
                editInstance(instanceOption);
                targetPath = existingPath;
            } else {
                targetPath = createInstance(instanceOption);
            }

            File instanceDir = new File(targetPath);
            ensureInstanceDirs(instanceDir);
            String canonicalRoot = instanceDir.getCanonicalPath() + File.separator;

            String cfOverridesPrefix = cfManifest != null
                    ? cfManifest.optString("overrides", "overrides").replaceAll("/+$", "") + "/"
                    : null;

            Enumeration<? extends ZipEntry> entries = zip.entries();
            byte[] buf = new byte[16384];
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                if (entry.isDirectory()) continue;
                String name = entry.getName().replace('\\', '/');
                String relOut = null;
                if (mrIndex != null) {
                    if (name.startsWith("overrides/")) {
                        relOut = name.substring("overrides/".length());
                    } else if (name.startsWith("client-overrides/")) {
                        relOut = name.substring("client-overrides/".length());
                    }
                } else if (cfOverridesPrefix != null && name.startsWith(cfOverridesPrefix)) {
                    relOut = name.substring(cfOverridesPrefix.length());
                } else if (mrIndex == null && cfManifest == null) {
                    relOut = name;
                }
                if (relOut == null || relOut.isEmpty()) continue;

                File dest = new File(instanceDir, relOut);
                if (!dest.getCanonicalPath().startsWith(canonicalRoot)) continue;
                File parent = dest.getParentFile();
                if (parent != null && !parent.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    parent.mkdirs();
                }
                try (InputStream in = new BufferedInputStream(zip.getInputStream(entry));
                     FileOutputStream out = new FileOutputStream(dest)) {
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                }
            }

            JSONArray cfFilesOut = new JSONArray();
            if (mrIndex != null) {
                JSONArray mrFiles = mrIndex.optJSONArray("files");
                if (mrFiles != null) {
                    JSONArray downloadList = new JSONArray();
                    for (int i = 0; i < mrFiles.length(); i++) {
                        JSONObject mf = mrFiles.optJSONObject(i);
                        if (mf == null) continue;
                        JSONObject env = mf.optJSONObject("env");
                        if (env != null && "unsupported".equals(env.optString("client", ""))) {
                            continue;
                        }
                        downloadList.put(new JSONObject()
                                .put("path", mf.optString("path", ""))
                                .put("downloads", mf.optJSONArray("downloads")));
                    }
                    installInstanceFiles(targetPath, null, downloadList, callback);
                }
            } else if (cfManifest != null) {
                JSONArray files = cfManifest.optJSONArray("files");
                if (files != null) {
                    for (int i = 0; i < files.length(); i++) {
                        JSONObject cfItem = files.optJSONObject(i);
                        if (cfItem == null) continue;
                        if (!cfItem.optBoolean("required", true)) continue;
                        cfFilesOut.put(new JSONObject()
                                .put("projectId", cfItem.optInt("projectID", 0))
                                .put("fileId", cfItem.optInt("fileID", 0)));
                    }
                }
            }

            JSONObject updatedInst = findInstanceByPath(targetPath);
            JSONObject out = new JSONObject()
                    .put("instancePath", targetPath)
                    .put("version", "")
                    .put("name", packName)
                    .put("runtime", runtime)
                    .put("curseforgeFiles", cfFilesOut);
            if (updatedInst != null) {
                out.put("instance", updatedInst);
            }
            return out;
        }
    }

    private JSONObject findInstanceByPath(String path) {
        JSONArray arr = readInstancesArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject inst = arr.optJSONObject(i);
            if (inst != null && path.equals(inst.optString("path"))) {
                return inst;
            }
        }
        return null;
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

    public static void downloadFile(String urlStr, File dest) throws Exception {
        File parent = dest.getParentFile();
        if (parent != null && !parent.exists()) {
            //noinspection ResultOfMethodCallIgnored
            parent.mkdirs();
        }
        URL url = new URL(urlStr);
        for (int redirect = 0; redirect < 5; redirect++) {
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "FrostLauncher-Android/0.78.8");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(45000);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirect without Location header for " + urlStr);
                }
                url = new URL(url, loc);
                continue;
            }
            if (code >= 400) {
                conn.disconnect();
                throw new IOException("HTTP " + code + " downloading " + url);
            }
            File tmp = new File(dest.getParentFile(), dest.getName() + ".part");
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int len;
                while ((len = in.read(buf)) != -1) {
                    out.write(buf, 0, len);
                }
            } finally {
                conn.disconnect();
            }
            if (dest.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dest.delete();
            }
            if (!tmp.renameTo(dest)) {
                throw new IOException("Failed to move downloaded file to " + dest);
            }
            return;
        }
        throw new IOException("Too many redirects downloading " + urlStr);
    }

    private static int inferMajorVersion(String name) {
        if (name.contains("25")) return 25;
        if (name.contains("21")) return 21;
        if (name.contains("17")) return 17;
        return 8;
    }

    private JSONArray readInstancesArray() {
        String text = readString(instancesFile);
        if (text == null || text.trim().isEmpty()) return new JSONArray();
        try {
            return new JSONArray(text);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static String readString(File file) {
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

    private static void writeString(File file, String content) {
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
}
