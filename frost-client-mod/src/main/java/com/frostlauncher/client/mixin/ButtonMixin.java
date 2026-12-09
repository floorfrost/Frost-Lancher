package com.frostlauncher.client.mixin;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(AbstractButton.class)
public abstract class ButtonMixin extends AbstractWidget {
    protected ButtonMixin(int x, int y, int width, int height, Component message) {
        super(x, y, width, height, message);
    }

    @Inject(method = "extractDefaultSprite", at = @At("HEAD"), cancellable = true)
    private void frost$renderCustomButton(GuiGraphicsExtractor graphics, CallbackInfo ci) {
        int x = this.getX();
        int y = this.getY();
        int w = this.getWidth();
        int h = this.getHeight();
        boolean hovered = this.isHoveredOrFocused();

        int topBg = !this.active ? 0x88091220 : (hovered ? 0xEA0284C7 : 0xD40E1D34);
        int botBg = !this.active ? 0x88070E1A : (hovered ? 0xEA0369A1 : 0xD4091426);
        int border = !this.active ? 0x551E293B : (hovered ? 0xFF7DD3FC : 0xAA255588);

        graphics.fillGradient(x, y, x + w, y + h, topBg, botBg);

        // Top glass sheen
        if (this.active) {
            graphics.fill(x + 1, y + 1, x + w - 1, y + 2, hovered ? 0x44FFFFFF : 0x1AFFFFFF);
        }

        // 1px icy border
        graphics.fill(x, y, x + w, y + 1, border);
        graphics.fill(x, y + h - 1, x + w, y + h, border);
        graphics.fill(x, y, x + 1, y + h, border);
        graphics.fill(x + w - 1, y, x + w, y + h, border);

        if (hovered && this.active) {
            graphics.fill(x, y, x + 3, y + h, 0xFFBAE6FD);
        }

        ci.cancel();
    }
}
