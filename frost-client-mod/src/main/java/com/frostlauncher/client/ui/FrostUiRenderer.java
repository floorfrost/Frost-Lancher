package com.frostlauncher.client.ui;

import com.frostlauncher.client.FrostClientMod;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public final class FrostUiRenderer {
    private FrostUiRenderer() {}

    public static void renderAuroraAndSnow(GuiGraphicsExtractor graphics, int width, int height, int particleCount) {
        long timeMs = System.currentTimeMillis();

        // Deep arctic backdrop
        graphics.fillGradient(0, 0, width, height, 0xF5040914, 0xF50D223E);

        // Animated aurora shimmer near top
        double wave = (Math.sin(timeMs / 2400.0) + 1.0) * 0.5;
        int auroraAlpha = 0x16 + (int) (wave * 0x1C);
        int auroraColor = (auroraAlpha << 24) | 0x0038BDF8;
        graphics.fillGradient(0, 0, width, Math.max(40, height / 3), auroraColor, 0x00040914);

        // Drifting two-layer snow motes
        for (int i = 0; i < particleCount; i++) {
            int seed = i * 7919 + 104729;
            boolean foreground = (i % 3 == 0);
            float speed = foreground ? (20.0f + (seed % 14)) : (10.0f + (seed % 10));
            int size = foreground ? 2 : 1;
            int baseX = Math.floorMod(seed * 31, Math.max(1, width));
            float drift = (float) Math.sin((timeMs / 1300.0) + i) * (foreground ? 10.0f : 5.0f);
            int x = Math.floorMod((int) (baseX + drift), Math.max(1, width));
            int y = (int) (((timeMs / 1000.0f) * speed + (seed % 600)) % Math.max(1, height));
            int alpha = foreground ? 0x70 : 0x38;
            graphics.fill(x, y, x + size, y + size, (alpha << 24) | 0x00BAE6FD);
        }

        // Animated top accent bar
        int barColor = (wave > 0.5) ? 0xFF38BDF8 : 0xFF60A5FA;
        graphics.fill(0, 0, width, 3, barColor);
    }

    public static void renderGlassCard(GuiGraphicsExtractor graphics, int x, int y, int w, int h) {
        graphics.fill(x, y, x + w, y + h, 0x80081222);
        graphics.fill(x, y, x + w, y + 1, 0x4438BDF8);
        graphics.fill(x, y + h - 1, x + w, y + h, 0x3338BDF8);
        graphics.fill(x, y, x + 1, y + h, 0x3338BDF8);
        graphics.fill(x + w - 1, y, x + w, y + h, 0x3338BDF8);

        // Crisp 9px icy-blue corner brackets
        int len = 9;
        int c = 0xFF38BDF8;
        // Top-left
        graphics.fill(x, y, x + len, y + 1, c);
        graphics.fill(x, y, x + 1, y + len, c);
        // Top-right
        graphics.fill(x + w - len, y, x + w, y + 1, c);
        graphics.fill(x + w - 1, y, x + w, y + len, c);
        // Bottom-left
        graphics.fill(x, y + h - 1, x + len, y + h, c);
        graphics.fill(x, y + h - len, x + 1, y + h, c);
        // Bottom-right
        graphics.fill(x + w - len, y + h - 1, x + w, y + h, c);
        graphics.fill(x + w - 1, y + h - len, x + w, y + h, c);
    }

    public static void renderHeaderPills(GuiGraphicsExtractor graphics, Font font, int width) {
        // Left: Frost Client badge
        String leftBadge = "FROST CLIENT  \u2022  " + FrostClientMod.getMinecraftVersionName();
        int lw = font.width(leftBadge) + 16;
        graphics.fill(10, 10, 10 + lw, 28, 0xCC091426);
        graphics.fill(10, 10, 13, 28, 0xFF38BDF8);
        graphics.text(font, leftBadge, 18, 15, 0xFFE0F2FE, false);

        // Right: Live Player + FPS pill
        Minecraft mc = Minecraft.getInstance();
        String playerName = mc.getUser().getName();
        int fps = mc.getFps();
        String rightBadge = playerName + "  \u2022  " + fps + " FPS";
        int rw = font.width(rightBadge) + 16;
        int rx = width - rw - 10;
        graphics.fill(rx, 10, rx + rw, 28, 0xCC091426);
        graphics.fill(rx + rw - 3, 10, rx + rw, 28, 0xFF38BDF8);
        graphics.text(font, rightBadge, rx + 8, 15, 0xFFBAE6FD, false);
    }
}
