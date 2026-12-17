package com.floorfrost.launcher;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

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

    private void ensureDefaultInstance() {
        if (instancesFile.exists()) return;
        File defaultDir = new File(gameRoot, "instances/Frost-Android");
        ensureInstanceDirs(defaultDir);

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
        File dir = new File(gameRoot, "instances/" + safeSlug);
        ensureInstanceDirs(dir);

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
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] data = new byte[(int) file.length()];
            int read = in.read(data);
            return read > 0 ? new String(data, 0, read, StandardCharsets.UTF_8) : "";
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
