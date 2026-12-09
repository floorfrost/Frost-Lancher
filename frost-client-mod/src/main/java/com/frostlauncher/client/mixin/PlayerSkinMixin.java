package com.frostlauncher.client.mixin;

import com.frostlauncher.client.sync.FrostCosmeticsSync;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayer.class)
public abstract class PlayerSkinMixin {
    @Inject(method = "getSkin", at = @At("RETURN"), cancellable = true)
    private void frost$applySyncedCosmetics(CallbackInfoReturnable<PlayerSkin> cir) {
        AbstractClientPlayer self = (AbstractClientPlayer) (Object) this;
        String username = self.getGameProfile() != null ? self.getGameProfile().name() : null;
        if (username == null || username.isBlank()) {
            username = self.getScoreboardName();
        }
        PlayerSkin resolved = FrostCosmeticsSync.resolveSkin(username, cir.getReturnValue());
        if (resolved != cir.getReturnValue()) {
            cir.setReturnValue(resolved);
        }
    }
}
