package com.frostlauncher.client;

import net.fabricmc.api.ClientModInitializer;
import net.minecraft.SharedConstants;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class FrostClientMod implements ClientModInitializer {
    public static final String MOD_ID = "frost-client";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);
    public static boolean renderingTitleScreen = false;

    public static String getMinecraftVersionName() {
        try {
            return SharedConstants.getCurrentVersion().name();
        } catch (Throwable ignored) {
            return "26.x";
        }
    }

    @Override
    public void onInitializeClient() {
        LOGGER.info("Frost Client UI initialized for Minecraft {}", getMinecraftVersionName());
    }
}
