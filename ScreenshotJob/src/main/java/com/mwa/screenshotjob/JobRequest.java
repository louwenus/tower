package com.mwa.screenshotjob;

import java.io.File;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import net.minecraft.client.Minecraft;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

public final class JobRequest {

    public static final class View {

        public final double x, y, z;
        public final float yaw, pitch;
        public final Float fov;
        public final String name;

        View(double x, double y, double z, float yaw, float pitch, Float fov, String name) {
            this.x = x;
            this.y = y;
            this.z = z;
            this.yaw = yaw;
            this.pitch = pitch;
            this.fov = fov;
            this.name = name;
        }
    }

    public final LoadedSchematic schematic;
    public final int originX, originY, originZ;
    public final boolean clear;
    public final boolean clearPrevious;
    public final boolean hideHud;
    public final boolean tpToBuild;
    public final boolean clampToWorldOrigin;
    public final boolean restorePlayer;
    public final int settleTicks;
    public final int viewSettleTicks;
    public final File outputDir;
    public final List<View> views;

    private JobRequest(LoadedSchematic schematic, int originX, int originY, int originZ, boolean clear,
        boolean clearPrevious, boolean hideHud, boolean tpToBuild, boolean clampToWorldOrigin,
        boolean restorePlayer, int settleTicks, int viewSettleTicks, File outputDir, List<View> views) {
        this.schematic = schematic;
        this.originX = originX;
        this.originY = originY;
        this.originZ = originZ;
        this.clear = clear;
        this.clearPrevious = clearPrevious;
        this.hideHud = hideHud;
        this.tpToBuild = tpToBuild;
        this.clampToWorldOrigin = clampToWorldOrigin;
        this.restorePlayer = restorePlayer;
        this.settleTicks = settleTicks;
        this.viewSettleTicks = viewSettleTicks;
        this.outputDir = outputDir;
        this.views = views;
    }

    public static JobRequest parse(String body) throws Exception {
        JsonObject json = new JsonParser().parse(body).getAsJsonObject();
        LoadedSchematic schematic;
        if (json.has("schematic")) {
            File file = resolveSchematic(json.get("schematic").getAsString());
            schematic = LoadedSchematic.load(file);
        } else if (json.has("schematicBase64")) {
            byte[] bytes = Base64.getDecoder().decode(json.get("schematicBase64").getAsString());
            schematic = LoadedSchematic.load(bytes);
        } else {
            throw new IllegalArgumentException("missing schematic path or schematicBase64");
        }

        JsonArray origin = json.getAsJsonArray("origin");
        if (origin == null || origin.size() != 3) throw new IllegalArgumentException("origin must be [x,y,z]");
        int ox = origin.get(0).getAsInt(), oy = origin.get(1).getAsInt(), oz = origin.get(2).getAsInt();

        JsonArray viewArray = json.getAsJsonArray("views");
        if (viewArray == null || viewArray.size() == 0) throw new IllegalArgumentException("views must be a non-empty array");
        if (viewArray.size() > 128) throw new IllegalArgumentException("too many views (max 128)");
        List<View> views = new ArrayList<>();
        int index = 0;
        for (JsonElement element : viewArray) {
            JsonObject item = element.getAsJsonObject();
            double x = number(item, "x", 0), y = number(item, "y", 0), z = number(item, "z", 0);
            float yaw = (float) number(item, "yaw", 0), pitch = (float) number(item, "pitch", 0);
            Float fov = item.has("fov") ? Float.valueOf((float) item.get("fov").getAsDouble()) : null;
            String name = item.has("name") ? item.get("name").getAsString() : ("view" + index);
            views.add(new View(x, y, z, yaw, pitch, fov, sanitize(name)));
            index++;
        }

        boolean clear = !json.has("clear") || json.get("clear").getAsBoolean();
        boolean clearPrevious = !json.has("clearPrevious") || json.get("clearPrevious").getAsBoolean();
        boolean hideHud = !json.has("hideHud") || json.get("hideHud").getAsBoolean();
        boolean clampToWorldOrigin = !json.has("clampToWorldOrigin")
            || json.get("clampToWorldOrigin").getAsBoolean();
        boolean tpToBuild = !clampToWorldOrigin && json.has("tpToBuild") && json.get("tpToBuild").getAsBoolean();
        boolean restorePlayer = json.has("restorePlayer") && json.get("restorePlayer").getAsBoolean();
        // clampToWorldOrigin means: use the requested fixed origin and do not teleport the player.
        // Do NOT derive the origin from the player position; that made high-pitch cameras drift
        // after earlier jobs (the player had moved). The camera views are relative to this fixed
        // origin, so they are absolute and independent of player history.
        int settle = json.has("settleTicks") ? json.get("settleTicks").getAsInt() : Config.settleTicks;
        int viewSettle = json.has("viewSettleTicks") ? json.get("viewSettleTicks").getAsInt()
            : Config.viewSettleTicks;
        if (settle < 0 || settle > 600 || viewSettle < 0 || viewSettle > 600) {
            throw new IllegalArgumentException("settleTicks out of range");
        }
        String out = json.has("outputDir") ? json.get("outputDir").getAsString() : Config.outputDir;
        File outputDir = Config.resolveOutputDir(out);
        if (!outputDir.exists() && !outputDir.mkdirs()) {
            throw new IllegalArgumentException("could not create output directory " + outputDir);
        }
        return new JobRequest(schematic, ox, oy, oz, clear, clearPrevious, hideHud, tpToBuild,
            clampToWorldOrigin, restorePlayer, settle, viewSettle, outputDir, views);
    }

    private static double number(JsonObject object, String key, double fallback) {
        return object.has(key) ? object.get(key).getAsDouble() : fallback;
    }

    private static String sanitize(String name) {
        String clean = name == null ? "view" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        return clean.isEmpty() ? "view" : clean;
    }

    private static File resolveSchematic(String path) {
        File file = new File(path);
        if (!file.isAbsolute()) {
            File gameDir = Minecraft.getMinecraft().mcDataDir;
            File direct = new File(gameDir, path);
            file = direct.exists() ? direct : new File(new File(gameDir, "schematics"), path);
        }
        if (!file.isFile()) throw new IllegalArgumentException("schematic not found: " + path);
        return file;
    }
}
