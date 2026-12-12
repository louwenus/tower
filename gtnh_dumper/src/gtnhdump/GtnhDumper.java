package gtnhdump;

import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.event.FMLPostInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

/**
 * Tiny GTNH client dumper. It waits for the client to finish loading, then writes
 * dumps/gtnh_block_dump.json with registry name, numeric id, class, shape, bounds,
 * per-side icon names and per-meta tint for every block/meta. It then shuts the
 * client down.
 *
 * Compiled against the Forge universal jar only; Minecraft classes are accessed by
 * reflection because the Mojang client jar is obfuscated. At runtime FML deobfuscates
 * the Minecraft classes to MCP names, so the reflection names below are valid.
 */
@Mod(modid = "gtnhdumper", name = "GTNH Block Dumper", version = "1.0")
public class GtnhDumper {
    private static final int WAIT_TICKS = 160;
    private int ticks = 0;
    private boolean done = false;

    @Mod.EventHandler
    public void postInit(FMLPostInitializationEvent e) {
        FMLCommonHandler.instance().bus().register(this);
        log("registered; waiting for the client");
    }

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent e) {
        if (e.phase != TickEvent.Phase.END || done) return;
        ticks++;
        if (ticks < WAIT_TICKS) return;
        done = true;
        try {
            dump();
        } catch (Throwable t) {
            t.printStackTrace();
        }
        try {
            Class<?> mc = Class.forName("net.minecraft.client.Minecraft");
            Object m = mc.getMethod("func_71410_x").invoke(null);
            mc.getMethod("func_71400_g").invoke(m);
        } catch (Throwable t) {
            t.printStackTrace();
        }
    }

    private static void log(String s) {
        System.out.println("[GTNH-DUMP] " + s);
    }

    private static boolean match(Class<?> p, Object a) {
        if (a == null) return !p.isPrimitive();
        if (p.isInstance(a)) return true;
        if (p == int.class && a instanceof Integer) return true;
        if (p == long.class && a instanceof Long) return true;
        if (p == boolean.class && a instanceof Boolean) return true;
        if (p == float.class && a instanceof Float) return true;
        if (p == double.class && a instanceof Double) return true;
        if (p == short.class && a instanceof Short) return true;
        if (p == byte.class && a instanceof Byte) return true;
        if (p == char.class && a instanceof Character) return true;
        return false;
    }

    private static Method findMethod(Class<?> c, String name, Object... args) {
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            for (Method m : k.getDeclaredMethods()) {
                if (!m.getName().equals(name) || m.getParameterTypes().length != args.length) continue;
                boolean ok = true;
                for (int i = 0; i < args.length; i++) if (!match(m.getParameterTypes()[i], args[i])) { ok = false; break; }
                if (ok) { m.setAccessible(true); return m; }
            }
        }
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            for (Method m : k.getMethods()) {
                if (!m.getName().equals(name) || m.getParameterTypes().length != args.length) continue;
                boolean ok = true;
                for (int i = 0; i < args.length; i++) if (!match(m.getParameterTypes()[i], args[i])) { ok = false; break; }
                if (ok) { m.setAccessible(true); return m; }
            }
        }
        return null;
    }

    private static Object call(Object o, String name, Object... args) {
        try {
            Method m = findMethod(o.getClass(), name, args);
            return m == null ? null : m.invoke(o, args);
        } catch (Throwable t) {
            return null;
        }
    }

    private static Object callStatic(Class<?> c, String name, Object... args) {
        try {
            Method m = findMethod(c, name, args);
            return m == null ? null : m.invoke(null, args);
        } catch (Throwable t) {
            return null;
        }
    }

    private static Object field(Object o, String name) {
        try {
            for (Class<?> k = o.getClass(); k != null; k = k.getSuperclass()) {
                try {
                    Field f = k.getDeclaredField(name);
                    f.setAccessible(true);
                    return f.get(o);
                } catch (NoSuchFieldException ignored) {
                }
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    private static Object staticField(Class<?> c, String name) {
        try {
            Field f = c.getField(name);
            f.setAccessible(true);
            return f.get(null);
        } catch (Throwable t) {
            return null;
        }
    }

    private static String q(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 32) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    private static String shapeOf(String cls, boolean opaque, boolean normal, float minY, float maxY) {
        String s = cls == null ? "" : cls;
        if (s.contains("Barrier")) return "invisible";
        if (s.contains("Stairs")) return "stairs";
        if (s.contains("Slab") || s.contains("Step")) return "slab";
        if (s.contains("Pane")) return "pane";
        if (s.contains("FenceGate")) return "fence_gate";
        if (s.contains("Fence") || s.contains("Wall")) return "fence";
        if (s.contains("Carpet")) return "flat";
        if (s.contains("Ladder")) return "thin";
        if (s.contains("Vine")) return "vine";
        if (s.contains("Torch") || s.contains("Lever") || s.contains("Button") || s.contains("TripWire")
                || s.contains("Flower") || s.contains("Mushroom") || s.contains("Sapling")
                || s.contains("TallGrass") || s.contains("Crop") || s.contains("Reed")) return "small";
        if (opaque && normal) return "cube";
        if (maxY - minY > 0.05f && maxY - minY <= 0.55f) return "slab";
        return "cube";
    }

    private void dump() throws Exception {
        Class<?> blockClass = Class.forName("net.minecraft.block.Block");
        Class<?> itemClass = Class.forName("net.minecraft.item.Item");
        Class<?> stackClass = Class.forName("net.minecraft.item.ItemStack");
        Class<?> iconClass = Class.forName("net.minecraft.util.IIcon");
        Object blockRegistry = staticField(blockClass, "field_149771_c");
        Object itemRegistry = staticField(itemClass, "field_150901_e");
        if (blockRegistry == null) throw new IllegalStateException("Block.blockRegistry is null");

        File mcDir = null;
        try {
            Class<?> mc = Class.forName("net.minecraft.client.Minecraft");
            Object m = mc.getMethod("func_71410_x").invoke(null);
            mcDir = (File) mc.getField("field_71412_D").get(m);
        } catch (Throwable t) {
            mcDir = new File(".");
        }
        File outDir = new File(mcDir, "dumps");
        outDir.mkdirs();
        File out = new File(outDir, "gtnh_block_dump.json");

        BufferedWriter w = new BufferedWriter(new FileWriter(out));
        w.write("{\"blocks\":[");
        boolean firstBlock = true;
        int nBlocks = 0, nMetas = 0;

        Iterable<?> blocks = (Iterable<?>) blockRegistry;
        for (Object block : blocks) {
            if (block == null) continue;
            String reg = (String) call(blockRegistry, "func_148750_c", block);
            if (reg == null || reg.isEmpty()) continue;
            Object idObj = callStatic(blockClass, "func_149682_b", block);
            int id = idObj instanceof Integer ? (Integer) idObj : -1;
            String cls = block.getClass().getName();
            String unloc = (String) call(block, "func_149739_a");
            Object rtObj = call(block, "func_149645_b");
            int renderType = rtObj instanceof Integer ? (Integer) rtObj : -1;
            Object opObj = call(block, "func_149662_c");
            boolean opaque = opObj instanceof Boolean && (Boolean) opObj;
            Object nrObj = call(block, "func_149686_d");
            boolean normal = nrObj instanceof Boolean && (Boolean) nrObj;
            Object passObj = call(block, "func_149701_w");
            int pass = passObj instanceof Integer ? (Integer) passObj : 0;
            float minX = num(call(block, "func_149704_x")), maxX = num(call(block, "func_149753_y"));
            float minY = num(call(block, "func_149665_z")), maxY = num(call(block, "func_149669_A"));
            float minZ = num(call(block, "func_149706_B")), maxZ = num(call(block, "func_149693_C"));
            Object item = callStatic(itemClass, "func_150898_a", block);
            String itemCls = item == null ? null : item.getClass().getName();
            Object itemIdObj = item == null ? null : callStatic(itemClass, "func_150891_b", item);
            int itemId = itemIdObj instanceof Integer ? (Integer) itemIdObj : -1;
            String shape = shapeOf(cls, opaque, normal, minY, maxY);

            if (!firstBlock) w.write(',');
            firstBlock = false;
            w.write("{\"reg\":" + q(reg) + ",\"id\":" + id + ",\"class\":" + q(cls) + ",\"unloc\":" + q(unloc)
                    + ",\"rt\":" + renderType + ",\"opaque\":" + opaque + ",\"normal\":" + normal
                    + ",\"pass\":" + pass + ",\"shape\":" + q(shape) + ",\"itemClass\":" + q(itemCls)
                    + ",\"itemId\":" + itemId + ",\"bounds\":[" + minX + "," + minY + "," + minZ + ","
                    + maxX + "," + maxY + "," + maxZ + "],\"metas\":[");
            nBlocks++;

            for (int meta = 0; meta < 16; meta++) {
                if (meta > 0) w.write(',');
                String display = null;
                Object stack = null;
                try {
                    stack = stackClass.getConstructor(blockClass, int.class, int.class).newInstance(block, 1, meta);
                    Object d = call(stack, "func_82833_r");
                    display = d instanceof String ? (String) d : null;
                } catch (Throwable ignored) {
                }
                Object itemIcon = null;
                if (item != null && stack != null) itemIcon = call(item, "func_77650_f", stack);
                String itemIconName = iconName(itemIcon, iconClass);
                String[] icons = new String[6];
                for (int side = 0; side < 6; side++) {
                    Object icon = call(block, "func_149691_a", side, meta);
                    icons[side] = iconName(icon, iconClass);
                }
                Object colorObj = call(block, "func_149741_i", meta);
                int color = colorObj instanceof Integer ? (Integer) colorObj : 0xFFFFFF;
                String metaShape = shape;
                if ("slab".equals(metaShape) && (meta & 8) != 0) metaShape = "slab_top";
                if ("stairs".equals(metaShape) && (meta & 4) != 0) metaShape = "stairs_flip";
                w.write("{\"m\":" + meta + ",\"display\":" + q(display) + ",\"itemIcon\":" + q(itemIconName)
                        + ",\"color\":" + color + ",\"shape\":" + q(metaShape) + ",\"icons\":[");
                for (int side = 0; side < 6; side++) {
                    if (side > 0) w.write(',');
                    w.write(q(icons[side]));
                }
                w.write("]}");
                nMetas++;
            }
            w.write("]}");
        }
        w.write("]}");
        w.close();
        log("wrote " + out.getAbsolutePath() + " (" + nBlocks + " blocks, " + nMetas + " metas)");
    }

    private static float num(Object o) {
        return o instanceof Number ? ((Number) o).floatValue() : 0f;
    }

    private static String iconName(Object icon, Class<?> iconClass) {
        if (icon == null) return null;
        Object n = call(icon, "func_94215_i");
        return n instanceof String ? (String) n : null;
    }
}
