package com.frostlauncher.client.mixin;

import net.minecraft.client.renderer.entity.layers.WingsLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.entity.state.HumanoidRenderState;
import net.minecraft.resources.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(WingsLayer.class)
public abstract class WingsLayerMixin {
    @Inject(method = "getPlayerElytraTexture", at = @At("HEAD"), cancellable = true)
    private static void frost$keepNativeDefaultElytra(
        HumanoidRenderState state,
        CallbackInfoReturnable<Identifier> cir
    ) {
        if (state instanceof AvatarRenderState avatar && avatar.skin != null && avatar.skin.elytra() == null) {
            // Do not fall back to the player's custom cape texture for Elytra wings;
            // returning null tells EquipmentLayerRenderer to draw Minecraft's native default Elytra.
            cir.setReturnValue(null);
        }
    }
}
