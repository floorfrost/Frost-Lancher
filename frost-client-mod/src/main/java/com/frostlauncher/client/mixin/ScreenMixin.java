package com.frostlauncher.client.mixin;

import com.frostlauncher.client.ui.FrostUiRenderer;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Screen.class)
public abstract class ScreenMixin {
    @Shadow
    public int width;

    @Shadow
    public int height;

    @Inject(method = "extractMenuBackground(Lnet/minecraft/client/gui/GuiGraphicsExtractor;)V", at = @At("HEAD"), cancellable = true)
    private void frost$renderGlobalMenuBackground(GuiGraphicsExtractor graphics, CallbackInfo ci) {
        FrostUiRenderer.renderAuroraAndSnow(graphics, this.width, this.height, 26);
        ci.cancel();
    }

    @Inject(method = "extractMenuBackground(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IIII)V", at = @At("HEAD"), cancellable = true)
    private void frost$renderPanelBackground(GuiGraphicsExtractor graphics, int x, int y, int w, int h, CallbackInfo ci) {
        graphics.fill(x, y, x + w, y + h, 0xCC091426);
        graphics.fill(x, y, x + w, y + 1, 0x5538BDF8);
        graphics.fill(x, y + h - 1, x + w, y + h, 0x5538BDF8);
        ci.cancel();
    }
}
