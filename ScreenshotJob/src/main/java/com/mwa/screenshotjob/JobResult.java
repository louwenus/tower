package com.mwa.screenshotjob;

import java.util.ArrayList;
import java.util.List;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

public final class JobResult {

    public static final class Shot {

        public final String name;
        public final String path;
        public final int width;
        public final int height;

        Shot(String name, String path, int width, int height) {
            this.name = name;
            this.path = path;
            this.width = width;
            this.height = height;
        }
    }

    final boolean ok;
    final String error;
    final List<Shot> shots = new ArrayList<>();
    long elapsedMs;

    private JobResult(boolean ok, String error) {
        this.ok = ok;
        this.error = error;
    }

    static JobResult success() {
        return new JobResult(true, null);
    }

    static JobResult failure(String error) {
        return new JobResult(false, error);
    }

    JsonObject toJson() {
        JsonObject root = new JsonObject();
        root.addProperty("ok", this.ok);
        if (!this.ok) root.addProperty("error", this.error == null ? "unknown error" : this.error);
        root.addProperty("elapsedMs", this.elapsedMs);
        JsonArray array = new JsonArray();
        for (Shot shot : this.shots) {
            JsonObject item = new JsonObject();
            item.addProperty("name", shot.name);
            item.addProperty("path", shot.path);
            item.addProperty("width", shot.width);
            item.addProperty("height", shot.height);
            array.add(item);
        }
        root.add("screenshots", array);
        return root;
    }
}
