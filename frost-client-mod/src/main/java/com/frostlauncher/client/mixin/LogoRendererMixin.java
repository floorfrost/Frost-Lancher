package com.frostlauncher.client.mixin;

import com.frostlauncher.client.FrostClientMod;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.LogoRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(LogoRenderer.class)
public class LogoRendererMixin {

    @Inject(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IFI)V", at = @At("HEAD"), cancellable = true)
    private void frost$replaceMinecraftLogo(GuiGraphicsExtractor graphics, int screenWidth, float alpha, int heightOffset, CallbackInfo ci) {
        if (!FrostClientMod.renderingTitleScreen) {
            return;
        }
        Minecraft mc = Minecraft.getInstance();

        int a = Math.max(4, Math.min(255, (int) (alpha * 255.0f)));
        int titleColor = (a << 24) | 0x00F0F9FF;
        int glowColor = ((int) (a * 0.45f) << 24) | 0x000284C7;
        int accentColor = (a << 24) | 0x0038BDF8;
        int pillBg = ((int) (a * 0.78f) << 24) | 0x00091426;

        int centerX = screenWidth / 2;
        int titleY = heightOffset + 12;

        // Crisp geometric frost crystal emblem above title
        int cx = centerX;
        int cy = titleY - 12;
        graphics.fill(cx - 2, cy - 8, cx + 2, cy + 8, accentColor);
        graphics.fill(cx - 8, cy - 2, cx + 8, cy + 2, accentColor);
        graphics.fill(cx - 5, cy - 5, cx + 5, cy + 5, titleColor);
        graphics.fill(cx - 2, cy - 2, cx + 2, cy + 2, glowColor);

        Font font = mc.font;
        String title = "FROST LAUNCHER";
        float scale = 3.0f;
        int titleW = font.width(title);

        // Subtle cyan drop glow + crisp white foreground
        graphics.pose().pushMatrix();
        graphics.pose().translate(centerX - (titleW * scale) / 2.0f + 1.0f, titleY + 1.5f);
        graphics.pose().scale(scale, scale);
        graphics.text(font, title, 0, 0, glowColor, false);
        graphics.pose().popMatrix();

        graphics.pose().pushMatrix();
        graphics.pose().translate(centerX - (titleW * scale) / 2.0f, titleY);
        graphics.pose().scale(scale, scale);
        graphics.text(font, title, 0, 0, titleColor, true);
        graphics.pose().popMatrix();

        String subtitle = "FROST CLIENT  \u2022  MINECRAFT " + FrostClientMod.getMinecraftVersionName();
        int subW = font.width(subtitle) + 20;
        int subX = centerX - subW / 2;
        int subY = titleY + 32;
        graphics.fill(subX, subY, subX + subW, subY + 14, pillBg);
        graphics.fill(subX, subY, subX + subW, subY + 1, ((int) (a * 0.45f) << 24) | 0x0038BDF8);
        graphics.fill(subX, subY, subX + 3, subY + 14, accentColor);
        graphics.centeredText(font, subtitle, centerX, subY + 3, accentColor);

        ci.cancel();
    }
}
