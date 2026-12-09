package com.frostlauncher.client.mixin;

import com.frostlauncher.client.FrostClientMod;
import com.frostlauncher.client.ui.FrostUiRenderer;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(TitleScreen.class)
public abstract class TitleScreenMixin extends Screen {
    protected TitleScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "extractRenderState", at = @At("HEAD"))
    private void frost$beforeTitleRender(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        FrostClientMod.renderingTitleScreen = true;
    }

    @Inject(
        method = "extractRenderState",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/client/gui/screens/TitleScreen;extractPanorama(Lnet/minecraft/client/gui/GuiGraphicsExtractor;F)V",
            shift = At.Shift.AFTER
        )
    )
    private void frost$renderCustomBackdrop(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        FrostUiRenderer.renderAuroraAndSnow(graphics, this.width, this.height, 44);

        // Glassmorphic card with corner brackets framing the central menu buttons
        int cardW = 232;
        int cardH = 152;
        int cardX = (this.width - cardW) / 2;
        int cardY = (this.height / 4) + 36;
        FrostUiRenderer.renderGlassCard(graphics, cardX, cardY, cardW, cardH);
    }

    @Inject(method = "extractRenderState", at = @At("TAIL"))
    private void frost$renderBranding(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        FrostClientMod.renderingTitleScreen = false;
        FrostUiRenderer.renderHeaderPills(graphics, this.font, this.width);
    }
}
