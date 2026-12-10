package com.frostlauncher.client.sync;

import com.frostlauncher.client.FrostClientMod;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;
import org.w3c.dom.NamedNodeMap;
import org.w3c.dom.Node;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.metadata.IIOMetadata;
import javax.imageio.stream.ImageInputStream;
import java.awt.AlphaComposite;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

public final class FrostCosmeticsSync {
    private static final String FIRESTORE_DOC_URL =
        "https://firestore.googleapis.com/v1/projects/frost-lancher/databases/(default)/documents/playerCosmetics/";
    private static final long CACHE_TTL_MS = 20_000L;
    private static final int MAX_GIF_FRAMES = 60;

    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(6))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();

    private static final Map<String, CachedPlayer> CACHE = new ConcurrentHashMap<>();

    private FrostCosmeticsSync() {}

    private static final class CachedPlayer {
        volatile long fetchedAtMs;
        volatile boolean fetching;
        volatile String lastSkinUrl;
        volatile String lastCapeUrl;
        volatile Identifier skinId;
        volatile boolean slim;
        volatile Identifier[] capeFrames;
        volatile int[] capeDelaysMs;
        volatile int capeTotalDurationMs;
        volatile long capeEpochMs;
    }

    private record DecodedFrame(byte[] pngBytes, int delayMs) {}

    public static PlayerSkin resolveSkin(String username, PlayerSkin original) {
        if (username == null || username.isBlank() || original == null) {
            return original;
        }
        String key = username.trim().toLowerCase(Locale.ROOT);
        long now = System.currentTimeMillis();
        CachedPlayer entry = CACHE.computeIfAbsent(key, k -> new CachedPlayer());

        if (!entry.fetching && (now - entry.fetchedAtMs > CACHE_TTL_MS)) {
            entry.fetching = true;
            fetchAsync(key, entry);
        }

        Identifier activeCapeId = resolveActiveCapeFrame(entry, now);
        if (entry.skinId == null && activeCapeId == null) {
            return original;
        }

        ClientAsset.Texture bodyTex = entry.skinId != null
            ? new ClientAsset.ResourceTexture(entry.skinId, entry.skinId)
            : original.body();
        ClientAsset.Texture capeTex = activeCapeId != null
            ? new ClientAsset.ResourceTexture(activeCapeId, activeCapeId)
            : original.cape();
        // Keep original/native Elytra untouched so equipped Elytra wings always look vanilla/default.
        ClientAsset.Texture elytraTex = original.elytra();
        PlayerModelType model = entry.skinId != null
            ? (entry.slim ? PlayerModelType.SLIM : PlayerModelType.WIDE)
            : original.model();

        return PlayerSkin.insecure(bodyTex, capeTex, elytraTex, model);
    }

    private static Identifier resolveActiveCapeFrame(CachedPlayer entry, long nowMs) {
        Identifier[] frames = entry.capeFrames;
        if (frames == null || frames.length == 0) {
            return null;
        }
        if (frames.length == 1 || entry.capeTotalDurationMs <= 0) {
            return frames[0];
        }
        int[] delays = entry.capeDelaysMs;
        if (delays == null || delays.length != frames.length) {
            return frames[0];
        }
        long elapsed = Math.floorMod(nowMs - entry.capeEpochMs, entry.capeTotalDurationMs);
        long cursor = 0;
        for (int i = 0; i < frames.length; i++) {
            cursor += delays[i];
            if (elapsed < cursor) {
                return frames[i];
            }
        }
        return frames[0];
    }

    private static void fetchAsync(String usernameKey, CachedPlayer entry) {
        CompletableFuture.runAsync(() -> {
            try {
                String encoded = URLEncoder.encode(usernameKey, StandardCharsets.UTF_8);
                HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(FIRESTORE_DOC_URL + encoded))
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();

                HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() != 200) {
                    return;
                }

                JsonObject root = JsonParser.parseString(res.body()).getAsJsonObject();
                if (!root.has("fields") || !root.get("fields").isJsonObject()) {
                    return;
                }
                JsonObject fields = root.getAsJsonObject("fields");
                String skinUrl = readStringField(fields, "skinUrl");
                String capeUrl = readStringField(fields, "capeUrl");
                boolean slim = readBooleanField(fields, "slim");

                boolean skinChanged = !Objects.equals(skinUrl, entry.lastSkinUrl);
                boolean capeChanged = !Objects.equals(capeUrl, entry.lastCapeUrl);

                byte[] skinBytes = skinChanged ? normalizeSkinToPng(loadImageBytes(skinUrl)) : null;
                List<DecodedFrame> capeDecoded = capeChanged ? decodeCapeFrames(loadImageBytes(capeUrl), capeUrl) : null;

                String safeId = sanitizeId(usernameKey);
                Minecraft mc = Minecraft.getInstance();
                mc.execute(() -> {
                    if (skinChanged) {
                        entry.lastSkinUrl = skinUrl;
                        if (skinBytes != null) {
                            Identifier id = Identifier.fromNamespaceAndPath(FrostClientMod.MOD_ID, "skins/" + safeId);
                            if (registerTexture(mc, id, skinBytes)) {
                                entry.skinId = id;
                                entry.slim = slim;
                            }
                        } else {
                            entry.skinId = null;
                        }
                    } else if (entry.skinId != null) {
                        entry.slim = slim;
                    }

                    if (capeChanged) {
                        entry.lastCapeUrl = capeUrl;
                        if (capeDecoded != null && !capeDecoded.isEmpty()) {
                            List<Identifier> registeredIds = new ArrayList<>(capeDecoded.size());
                            List<Integer> registeredDelays = new ArrayList<>(capeDecoded.size());
                            int totalDuration = 0;
                            for (int i = 0; i < capeDecoded.size(); i++) {
                                DecodedFrame frame = capeDecoded.get(i);
                                Identifier id = Identifier.fromNamespaceAndPath(
                                    FrostClientMod.MOD_ID,
                                    "capes/" + safeId + "_f" + i
                                );
                                if (registerTexture(mc, id, frame.pngBytes())) {
                                    registeredIds.add(id);
                                    registeredDelays.add(frame.delayMs());
                                    totalDuration += frame.delayMs();
                                }
                            }
                            if (!registeredIds.isEmpty()) {
                                entry.capeFrames = registeredIds.toArray(new Identifier[0]);
                                entry.capeDelaysMs = registeredDelays.stream().mapToInt(Integer::intValue).toArray();
                                entry.capeTotalDurationMs = totalDuration;
                                entry.capeEpochMs = System.currentTimeMillis();
                            } else {
                                entry.capeFrames = null;
                                entry.capeDelaysMs = null;
                                entry.capeTotalDurationMs = 0;
                            }
                        } else {
                            entry.capeFrames = null;
                            entry.capeDelaysMs = null;
                            entry.capeTotalDurationMs = 0;
                        }
                    }
                });
            } catch (Exception e) {
                FrostClientMod.LOGGER.debug("Failed to sync Frost cosmetics for {}: {}", usernameKey, e.getMessage());
            } finally {
                entry.fetchedAtMs = System.currentTimeMillis();
                entry.fetching = false;
            }
        });
    }

    private static byte[] normalizeSkinToPng(byte[] rawBytes) {
        if (rawBytes == null || rawBytes.length == 0) {
            return null;
        }
        if (isPng(rawBytes)) {
            return rawBytes;
        }
        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (img == null) return null;
            return toPngBytes(img);
        } catch (Exception e) {
            return null;
        }
    }

    private static List<DecodedFrame> decodeCapeFrames(byte[] rawBytes, String url) {
        if (rawBytes == null || rawBytes.length == 0) {
            return null;
        }
        if (isGif(rawBytes) || (url != null && (url.startsWith("data:image/gif") || url.toLowerCase(Locale.ROOT).endsWith(".gif")))) {
            List<DecodedFrame> gifFrames = decodeGifFrames(rawBytes);
            if (!gifFrames.isEmpty()) {
                return gifFrames;
            }
        }
        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (img != null) {
                BufferedImage normalized = normalizeCapeLayout(img);
                byte[] pngBytes = (normalized == img && isPng(rawBytes)) ? rawBytes : toPngBytes(normalized);
                if (pngBytes != null) {
                    return List.of(new DecodedFrame(pngBytes, 100));
                }
            }
        } catch (Exception ignored) {
        }
        if (isPng(rawBytes)) {
            return List.of(new DecodedFrame(rawBytes, 100));
        }
        return null;
    }

    private static List<DecodedFrame> decodeGifFrames(byte[] gifBytes) {
        List<DecodedFrame> frames = new ArrayList<>();
        try (ImageInputStream stream = ImageIO.createImageInputStream(new ByteArrayInputStream(gifBytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName("gif");
            if (!readers.hasNext()) {
                return frames;
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(stream, false);
                int count = Math.min(reader.getNumImages(true), MAX_GIF_FRAMES);
                if (count <= 0) {
                    return frames;
                }

                int canvasW = 0;
                int canvasH = 0;
                IIOMetadata streamMeta = reader.getStreamMetadata();
                if (streamMeta != null) {
                    Node root = streamMeta.getAsTree(streamMeta.getNativeMetadataFormatName());
                    Node lsd = findChild(root, "LogicalScreenDescriptor");
                    if (lsd != null) {
                        canvasW = readIntAttr(lsd, "logicalScreenWidth", 0);
                        canvasH = readIntAttr(lsd, "logicalScreenHeight", 0);
                    }
                }

                BufferedImage first = reader.read(0);
                if (canvasW <= 0) canvasW = first.getWidth();
                if (canvasH <= 0) canvasH = first.getHeight();

                BufferedImage master = new BufferedImage(canvasW, canvasH, BufferedImage.TYPE_INT_ARGB);
                BufferedImage previousSnapshot = null;

                for (int i = 0; i < count; i++) {
                    BufferedImage rawFrame = (i == 0) ? first : reader.read(i);
                    IIOMetadata meta = reader.getImageMetadata(i);

                    int left = 0;
                    int top = 0;
                    int delayMs = 100;
                    String disposal = "none";

                    if (meta != null) {
                        Node root = meta.getAsTree(meta.getNativeMetadataFormatName());
                        Node imgDesc = findChild(root, "ImageDescriptor");
                        if (imgDesc != null) {
                            left = readIntAttr(imgDesc, "imageLeftPosition", 0);
                            top = readIntAttr(imgDesc, "imageTopPosition", 0);
                        }
                        Node gce = findChild(root, "GraphicControlExtension");
                        if (gce != null) {
                            int delayCs = readIntAttr(gce, "delayTime", 10);
                            delayMs = delayCs <= 1 ? 100 : Math.max(20, delayCs * 10);
                            disposal = readStrAttr(gce, "disposalMethod", "none");
                        }
                    }

                    if ("restoreToPrevious".equals(disposal)) {
                        previousSnapshot = copyImage(master);
                    }

                    Graphics2D g = master.createGraphics();
                    g.setComposite(AlphaComposite.SrcOver);
                    g.drawImage(rawFrame, left, top, null);
                    g.dispose();

                    BufferedImage frameCopy = copyImage(master);
                    byte[] png = toPngBytes(normalizeCapeLayout(frameCopy));
                    if (png != null) {
                        frames.add(new DecodedFrame(png, delayMs));
                    }

                    if ("restoreToBackgroundColor".equals(disposal)) {
                        Graphics2D clearG = master.createGraphics();
                        clearG.setComposite(AlphaComposite.Clear);
                        clearG.fillRect(left, top, rawFrame.getWidth(), rawFrame.getHeight());
                        clearG.dispose();
                    } else if ("restoreToPrevious".equals(disposal) && previousSnapshot != null) {
                        master = previousSnapshot;
                    }
                }
            } finally {
                reader.dispose();
            }
        } catch (Exception e) {
            FrostClientMod.LOGGER.debug("Failed to decode GIF cape frames: {}", e.getMessage());
        }
        return frames;
    }

    private static BufferedImage normalizeCapeLayout(BufferedImage src) {
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= 0 || h <= 0) {
            return src;
        }
        // Standard Minecraft cape ratios: 2:1 (64x32, 128x64, etc.)
        if (w == 2 * h) {
            return ensureElytraArtwork(src);
        }
        // Cropped 22:17 Mojang-style cape artwork sits at (0, 0) in a standard 64:32 sheet
        if (w * 17 == h * 22) {
            int outW = Math.max(64, (int) Math.round((w * 64.0) / 22.0));
            int outH = Math.max(32, (int) Math.round((h * 32.0) / 17.0));
            BufferedImage canvas = new BufferedImage(outW, outH, BufferedImage.TYPE_INT_ARGB);
            Graphics2D g = canvas.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            g.drawImage(src, 0, 0, w, h, null);
            g.dispose();
            return ensureElytraArtwork(canvas);
        }
        // Map arbitrary image onto standard 128x64 cape UV layout
        // Back face: (2, 2, 20, 32), Front face: (24, 2, 20, 32)
        BufferedImage canvas = new BufferedImage(128, 64, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = canvas.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        g.setColor(new Color(15, 23, 42, 255));
        g.fillRect(0, 0, 46, 36);
        g.drawImage(src, 2, 2, 20, 32, null);
        g.drawImage(src, 24, 2, 20, 32, null);
        g.dispose();
        return ensureElytraArtwork(canvas);
    }

    private static BufferedImage ensureElytraArtwork(BufferedImage sheet) {
        int w = sheet.getWidth();
        int h = sheet.getHeight();
        if (w <= 0 || w != 2 * h) {
            return sheet;
        }
        double s = w / 64.0;
        int ex = (int) Math.round(22 * s);
        int ew = (int) Math.round(24 * s);
        int eh = (int) Math.round(22 * s);
        if (ex + ew > w || eh > h) {
            return sheet;
        }
        int cx0 = (int) Math.round(24 * s);
        int cy0 = (int) Math.round(2 * s);
        int cx1 = Math.min(w, (int) Math.round(44 * s));
        int cy1 = Math.min(h, (int) Math.round(20 * s));
        for (int y = cy0; y < cy1; y++) {
            for (int x = cx0; x < cx1; x++) {
                if (((sheet.getRGB(x, y) >>> 24) & 0xFF) > 0) {
                    return sheet;
                }
            }
        }
        BufferedImage copy = copyImage(sheet);
        Graphics2D g = copy.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        int borderW = Math.max(1, (int) Math.round(12 * s));
        int borderH = Math.max(1, (int) Math.round(17 * s));
        int fx = (int) Math.round(1 * s);
        int fy = (int) Math.round(1 * s);
        int fw = Math.max(1, (int) Math.round(10 * s));
        int fh = Math.max(1, (int) Math.round(16 * s));
        int ix = (int) Math.round(12 * s);
        int edgeY = (int) Math.round(2 * s);
        int wingW = Math.max(1, (int) Math.round(10 * s));
        int wingH = Math.max(1, (int) Math.round(20 * s));
        g.drawImage(copy, ex, 0, ex + ew, eh, 0, 0, borderW, borderH, null);
        g.drawImage(copy, (int) Math.round(24 * s), edgeY, (int) Math.round(24 * s) + wingW, edgeY + wingH, fx, fy, fx + fw, fy + fh, null);
        g.drawImage(copy, (int) Math.round(36 * s), edgeY, (int) Math.round(36 * s) + wingW, edgeY + wingH, ix, fy, ix + fw, fy + fh, null);
        g.dispose();
        return copy;
    }

    private static BufferedImage copyImage(BufferedImage src) {
        BufferedImage copy = new BufferedImage(src.getWidth(), src.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = copy.createGraphics();
        g.drawImage(src, 0, 0, null);
        g.dispose();
        return copy;
    }

    private static byte[] toPngBytes(BufferedImage img) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            ImageIO.write(img, "png", baos);
            return baos.toByteArray();
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean isPng(byte[] bytes) {
        return bytes.length >= 8
            && (bytes[0] & 0xFF) == 0x89
            && bytes[1] == 'P'
            && bytes[2] == 'N'
            && bytes[3] == 'G';
    }

    private static boolean isGif(byte[] bytes) {
        return bytes.length >= 6
            && bytes[0] == 'G'
            && bytes[1] == 'I'
            && bytes[2] == 'F';
    }

    private static Node findChild(Node parent, String name) {
        for (Node child = parent.getFirstChild(); child != null; child = child.getNextSibling()) {
            if (name.equals(child.getNodeName())) {
                return child;
            }
        }
        return null;
    }

    private static int readIntAttr(Node node, String attrName, int fallback) {
        NamedNodeMap attrs = node.getAttributes();
        if (attrs == null) return fallback;
        Node attr = attrs.getNamedItem(attrName);
        if (attr == null) return fallback;
        try {
            return Integer.parseInt(attr.getNodeValue());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String readStrAttr(Node node, String attrName, String fallback) {
        NamedNodeMap attrs = node.getAttributes();
        if (attrs == null) return fallback;
        Node attr = attrs.getNamedItem(attrName);
        return attr != null ? attr.getNodeValue() : fallback;
    }

    private static boolean registerTexture(Minecraft mc, Identifier id, byte[] pngBytes) {
        try {
            NativeImage image = NativeImage.read(pngBytes);
            DynamicTexture texture = new DynamicTexture(() -> id.toString(), image);
            mc.getTextureManager().register(id, texture);
            return true;
        } catch (Exception e) {
            FrostClientMod.LOGGER.debug("Invalid texture for {}: {}", id, e.getMessage());
            return false;
        }
    }

    private static byte[] loadImageBytes(String url) {
        if (url == null || url.isBlank()) {
            return null;
        }
        try {
            if (url.startsWith("data:image/")) {
                int comma = url.indexOf(',');
                if (comma < 0) return null;
                return Base64.getDecoder().decode(url.substring(comma + 1));
            }
            if (url.startsWith("http://") || url.startsWith("https://")) {
                HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();
                HttpResponse<byte[]> res = HTTP.send(req, HttpResponse.BodyHandlers.ofByteArray());
                if (res.statusCode() == 200) {
                    return res.body();
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static String readStringField(JsonObject fields, String name) {
        if (!fields.has(name) || !fields.get(name).isJsonObject()) return null;
        JsonObject field = fields.getAsJsonObject(name);
        return field.has("stringValue") ? field.get("stringValue").getAsString() : null;
    }

    private static boolean readBooleanField(JsonObject fields, String name) {
        if (!fields.has(name) || !fields.get(name).isJsonObject()) return false;
        JsonObject field = fields.getAsJsonObject(name);
        return field.has("booleanValue") && field.get("booleanValue").getAsBoolean();
    }

    private static String sanitizeId(String raw) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-') {
                sb.append(c);
            } else {
                sb.append('_');
            }
        }
        return sb.isEmpty() ? "player" : sb.toString();
    }
}
