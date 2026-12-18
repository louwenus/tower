package com.mwa.screenshotjob;

import java.io.File;

import net.minecraftforge.common.config.Configuration;

public final class Config {

    public static int port = 8123;
    public static int settleTicks = 20;
    public static int viewSettleTicks = 10;
    public static int maxBlocksPerTick = 20000;
    public static int loadRadiusChunks = 3;
    public static int jobTimeoutSeconds = 300;
    public static int keepAliveSeconds = 60;
    public static int keepAliveFps = 260;
    public static String outputDir = "screenshotjob";
    public static String token = "";
    public static boolean autoJoinEnabled = true;
    public static String autoJoinPattern = "(?i).*render.*";
    public static boolean autoCloseDisconnected = true;
    public static int autoJoinDelayTicks = 20;

    private Config() {}

    public static void load(File file) {
        Configuration config = new Configuration(file);
        config.load();
        port = config.getInt("port", "http", port, 1024, 65535, "Local HTTP port (bound to 127.0.0.1 only)");
        settleTicks = config.getInt("settleTicks", "render", settleTicks, 0, 600,
            "Client ticks to wait after building before the first view");
        viewSettleTicks = config.getInt("viewSettleTicks", "render", viewSettleTicks, 0, 600,
            "Client ticks to wait after moving the camera before a screenshot");
        maxBlocksPerTick = config.getInt("maxBlocksPerTick", "build", maxBlocksPerTick, 100, 200000,
            "Maximum schematic blocks placed per integrated-server task");
        loadRadiusChunks = config.getInt("loadRadiusChunks", "build", loadRadiusChunks, 0, 16,
            "Extra chunk radius loaded around the build and camera views");
        jobTimeoutSeconds = config.getInt("jobTimeoutSeconds", "http", jobTimeoutSeconds, 10, 3600,
            "HTTP request timeout for a whole render job");
        keepAliveSeconds = config.getInt("keepAliveSeconds", "render", keepAliveSeconds, 0, 3600,
            "Seconds after a job during which the game is kept unpaused and at the keepAliveFps limit");
        keepAliveFps = config.getInt("keepAliveFps", "render", keepAliveFps, 0, 1000,
            "Temporary frame limit during jobs and the keep-alive window; 0 leaves it unchanged");
        outputDir = config.getString("outputDir", "render", outputDir,
            "Default screenshot directory (absolute, or relative to the game directory)");
        token = config.getString("token", "http", token,
            "Optional bearer token; empty disables authentication");
        autoJoinEnabled = config.getBoolean("autoJoinEnabled", "autoJoin", autoJoinEnabled,
            "Join the latest matching singleplayer world automatically on startup / after a network error");
        autoJoinPattern = config.getString("autoJoinPattern", "autoJoin", autoJoinPattern,
            "Java regex matched against world display name and folder name");
        autoCloseDisconnected = config.getBoolean("autoCloseDisconnected", "autoJoin", autoCloseDisconnected,
            "Close a GuiDisconnected network-error screen and auto-join instead");
        autoJoinDelayTicks = config.getInt("autoJoinDelayTicks", "autoJoin", autoJoinDelayTicks, 0, 200,
            "Client ticks to wait on the main menu before auto-joining");
        config.save();
    }

    public static File resolveOutputDir(String value) {
        String dir = value == null || value.trim().isEmpty() ? outputDir : value.trim();
        File file = new File(dir);
        if (!file.isAbsolute()) file = new File(net.minecraft.client.Minecraft.getMinecraft().mcDataDir, dir);
        return file;
    }
}
