package com.mwa.screenshotjob;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiDisconnected;
import net.minecraft.client.gui.GuiMainMenu;
import net.minecraft.client.gui.GuiScreen;
import net.minecraft.world.storage.ISaveFormat;
import net.minecraft.world.storage.SaveFormatComparator;

import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;

/** Clears a network-disconnect screen and joins the latest matching singleplayer world. */
public final class AutoJoin {

    public static final AutoJoin INSTANCE = new AutoJoin();
    private static final Logger LOG = LogManager.getLogger("ScreenshotJob");

    private boolean attempted;
    private boolean loggedScreen;
    private int delay = 20;

    private AutoJoin() {}

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END) return;
        if (!Config.autoJoinEnabled) return;

        Minecraft mc = Minecraft.getMinecraft();
        if (mc.currentScreen instanceof GuiDisconnected && Config.autoCloseDisconnected) {
            LOG.info("AutoJoin: clearing network-disconnect screen");
            mc.displayGuiScreen(new GuiMainMenu());
            this.attempted = false;
            this.delay = Math.max(20, Config.autoJoinDelayTicks);
            return;
        }
        if (mc.theWorld != null) return;
        if (!isMainMenu(mc.currentScreen)) return;
        if (!this.loggedScreen) {
            LOG.info("AutoJoin: main-menu screen is {}", mc.currentScreen == null ? "null" : mc.currentScreen.getClass().getName());
            this.loggedScreen = true;
        }
        if (this.attempted) return;
        if (this.delay > 0) {
            this.delay--;
            return;
        }

        SaveFormatComparator latest = findLatest(mc);
        if (latest == null) {
            this.attempted = true;
            LOG.info("AutoJoin: no singleplayer world matching '{}'", Config.autoJoinPattern);
            return;
        }
        this.attempted = true;
        LOG.info("AutoJoin: joining latest matching world '{}' ({})", latest.getDisplayName(),
            latest.getFileName());
        try {
            mc.launchIntegratedServer(latest.getFileName(), latest.getDisplayName(), null);
        } catch (Throwable error) {
            LOG.error("AutoJoin: failed to join world {}", latest.getFileName(), error);
        }
    }

    /** Custom Main Menu can replace GuiMainMenu, so match by class name as well. */
    private static boolean isMainMenu(GuiScreen screen) {
        if (screen == null) return true;
        if (screen instanceof GuiMainMenu) return true;
        return screen.getClass().getName().toLowerCase(Locale.ROOT).contains("mainmenu");
    }

    private SaveFormatComparator findLatest(Minecraft mc) {
        Pattern pattern;
        try {
            pattern = Pattern.compile(Config.autoJoinPattern);
        } catch (Throwable error) {
            LOG.error("AutoJoin: invalid autoJoinPattern '{}'", Config.autoJoinPattern, error);
            return null;
        }
        ISaveFormat saves = mc.getSaveLoader();
        List<SaveFormatComparator> worlds;
        try {
            worlds = saves.getSaveList();
        } catch (Throwable error) {
            LOG.error("AutoJoin: could not read singleplayer world list", error);
            return null;
        }
        SaveFormatComparator best = null;
        for (SaveFormatComparator world : worlds) {
            if (!saves.canLoadWorld(world.getFileName())) continue;
            if (!pattern.matcher(world.getDisplayName()).find()
                && !pattern.matcher(world.getFileName()).find()) continue;
            if (best == null || world.getLastTimePlayed() > best.getLastTimePlayed()) {
                best = world;
            }
        }
        return best;
    }
}
