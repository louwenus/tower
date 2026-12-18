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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Tiny GTNH client dumper. It waits for the client to finish loading, then writes
 * dumps/gtnh_block_dump.json with registry name, numeric id, class, shape, bounds,
 * per-side icon names and per-meta tint for every block/meta. It also writes
 * dumps/gtnh_pipe_dump.json with GT MetaPipeEntity (fluid/item/cable) definitions,
 * their connection bitmask semantics, texture-set icon names and example tile NBT.
 * It then shuts the client down.
 *
 * Compiled against the Forge universal jar only; Minecraft classes are accessed by
 * reflection because the Mojang client jar is obfuscated. At runtime FML deobfuscates
 * the Minecraft classes to MCP names, so the reflection names below are valid.
 * GT is also accessed only by reflection so this mod has no compile-time GT/GTNH
 * dependency and can be removed cleanly after the dump.
 */
@Mod(modid = "gtnhdumper", name = "GTNH Block/Item Dumper", version = "1.1")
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
            dumpPipes();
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
        if (o == null) return null;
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
        if (o == null) return null;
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

    private static boolean setField(Object o, String name, Object value) {
        if (o == null) return false;
        try {
            for (Class<?> k = o.getClass(); k != null; k = k.getSuperclass()) {
                try {
                    Field f = k.getDeclaredField(name);
                    f.setAccessible(true);
                    f.set(o, value);
                    return true;
                } catch (NoSuchFieldException ignored) {
                }
            }
        } catch (Throwable ignored) {
        }
        return false;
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

    private static Object staticFieldAny(Class<?> c, String... names) {
        for (String n : names) {
            Object v = staticField(c, n);
            if (v != null) return v;
        }
        return null;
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

    private File outFile(String name) throws Exception {
        File mcDir;
        try {
            Class<?> mc = Class.forName("net.minecraft.client.Minecraft");
            Object m = mc.getMethod("func_71410_x").invoke(null);
            mcDir = (File) mc.getField("field_71412_D").get(m);
        } catch (Throwable t) {
            mcDir = new File(".");
        }
        File outDir = new File(mcDir, "dumps");
        outDir.mkdirs();
        return new File(outDir, name);
    }

    private void dump() throws Exception {
        Class<?> blockClass = Class.forName("net.minecraft.block.Block");
        Class<?> itemClass = Class.forName("net.minecraft.item.Item");
        Class<?> stackClass = Class.forName("net.minecraft.item.ItemStack");
        Class<?> iconClass = Class.forName("net.minecraft.util.IIcon");
        Object blockRegistry = staticField(blockClass, "field_149771_c");
        Object itemRegistry = staticField(itemClass, "field_150901_e");
        if (blockRegistry == null) throw new IllegalStateException("Block.blockRegistry is null");

        File out = outFile("gtnh_block_dump.json");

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

    /* ------------------------------------------------------------------
     * GT pipe extraction. Everything here is reflective so this mod does
     * not depend on GregTech at compile time.
     * ------------------------------------------------------------------ */

    private static String iconName(Object icon, Class<?> iconClass) {
        if (icon == null) return null;
        Object n = call(icon, "func_94215_i");
        return n instanceof String ? (String) n : null;
    }

    private static String iconContainerName(Object container) {
        if (container == null) return null;
        Object icon = call(container, "getIcon");
        if (icon == null) icon = call(container, "getIcon", 0);
        String n = null;
        if (icon != null) n = (String) call(icon, "func_94215_i");
        if (n == null) n = (String) call(container, "getIconName");
        return n;
    }

    private static String materialName(Object material) {
        if (material == null) return null;
        Object n = field(material, "mName");
        return n instanceof String ? (String) n : String.valueOf(material);
    }

    private static String safeClass(Object o) {
        return o == null ? null : o.getClass().getName();
    }

    private void dumpPipes() throws Exception {
        Class<?> gtapi;
        try {
            gtapi = Class.forName("gregtech.api.GregTechAPI");
        } catch (ClassNotFoundException e) {
            log("GregTech not present; skipping pipe dump");
            return;
        }
        Object arrObj = staticField(gtapi, "METATILEENTITIES");
        if (!(arrObj instanceof Object[])) {
            log("GregTechAPI.METATILEENTITIES missing; skipping pipe dump");
            return;
        }
        Object[] mtes = (Object[]) arrObj;
        Class<?> pipeBase;
        Class<?> fluidClass = null, itemClass = null, cableClass = null;
        try {
            pipeBase = Class.forName("gregtech.api.metatileentity.MetaPipeEntity");
            try { fluidClass = Class.forName("gregtech.api.metatileentity.implementations.MTEFluidPipe"); } catch (Throwable ignored) {}
            try { itemClass = Class.forName("gregtech.api.metatileentity.implementations.MTEItemPipe"); } catch (Throwable ignored) {}
            try { cableClass = Class.forName("gregtech.api.metatileentity.implementations.MTECable"); } catch (Throwable ignored) {}
        } catch (ClassNotFoundException e) {
            log("MetaPipeEntity missing; skipping pipe dump");
            return;
        }

        // TileEntity class -> registry id (e.g. GT_BaseMetaPipeEntity).
        Map<String, String> teIds = new LinkedHashMap<String, String>();
        try {
            Class<?> teClass = Class.forName("net.minecraft.tileentity.TileEntity");
            Object map = null;
            String[] mapNames = {"field_145853_j", "classToNameMap"};
            for (String n : mapNames) {
                try {
                    Field f = teClass.getDeclaredField(n);
                    f.setAccessible(true);
                    map = f.get(null);
                    if (map != null) break;
                } catch (Throwable ignored) {
                }
            }
            if (map instanceof Map) {
                for (Object entryObj : ((Map<?, ?>) map).entrySet()) {
                    Map.Entry<?, ?> entry = (Map.Entry<?, ?>) entryObj;
                    if (entry.getKey() instanceof Class && entry.getValue() instanceof String) {
                        teIds.put(((Class<?>) entry.getKey()).getName(), (String) entry.getValue());
                    }
                }
            }
        } catch (Throwable ignored) {
        }

        // ForgeDirection flag values and canonical order.
        Map<String, Integer> bits = new LinkedHashMap<String, Integer>();
        List<String> sides = new ArrayList<String>();
        try {
            Class<?> fd = Class.forName("net.minecraftforge.common.util.ForgeDirection");
            Object validObj = staticField(fd, "VALID_DIRECTIONS");
            if (validObj instanceof Object[]) {
                for (Object dir : (Object[]) validObj) {
                    Object name = call(dir, "name");
                    Object flag = field(dir, "flag");
                    if (name instanceof String && flag instanceof Integer) {
                        sides.add((String) name);
                        bits.put((String) name, (Integer) flag);
                    }
                }
            }
        } catch (Throwable ignored) {
        }

        // OrePrefixes texture indices used by pipes.
        Map<String, Integer> texIndex = new LinkedHashMap<String, Integer>();
        Class<?> orePrefixes = null;
        try {
            orePrefixes = Class.forName("gregtech.api.enums.OrePrefixes");
            String[] names = {"pipe", "pipeTiny", "pipeSmall", "pipeMedium", "pipeLarge", "pipeHuge",
                    "pipeQuadruple", "pipeNonuple"};
            for (String n : names) {
                Object prefix = staticField(orePrefixes, n);
                if (prefix == null) continue;
                Object idx = call(prefix, "getTextureIndex");
                if (idx instanceof Integer) texIndex.put(n, (Integer) idx);
            }
        } catch (Throwable ignored) {
        }

        // Config: GT6 style connections persist and are wrench-toggleable.
        Boolean gt6Pipe = null, gt6Cable = null;
        try {
            Class<?> gtmod = Class.forName("gregtech.GTMod");
            Object proxy = staticField(gtmod, "proxy");
            Object v = field(proxy, "gt6Pipe");
            if (v instanceof Boolean) gt6Pipe = (Boolean) v;
            v = field(proxy, "gt6Cable");
            if (v instanceof Boolean) gt6Cable = (Boolean) v;
        } catch (Throwable ignored) {
        }

        // Sample NBT for the first fluid/item/cable prototype (mConnections=63).
        String sampleFluid = null, sampleItem = null, sampleCable = null;
        int nPipes = 0;
        File out = outFile("gtnh_pipe_dump.json");
        BufferedWriter w = new BufferedWriter(new FileWriter(out));
        w.write("{");
        w.write("\"gt6Pipe\":" + (gt6Pipe == null ? "null" : gt6Pipe.toString()) + ",");
        w.write("\"gt6Cable\":" + (gt6Cable == null ? "null" : gt6Cable.toString()) + ",");
        w.write("\"connectionBits\":{");
        boolean first = true;
        for (Map.Entry<String, Integer> e : bits.entrySet()) {
            if (!first) w.write(',');
            first = false;
            w.write(q(e.getKey()) + ":" + e.getValue());
        }
        w.write("},\"connectionOrder\":[");
        for (int i = 0; i < sides.size(); i++) {
            if (i > 0) w.write(',');
            w.write(q(sides.get(i)));
        }
        w.write("],\"textureIndex\":{");
        first = true;
        for (Map.Entry<String, Integer> e : texIndex.entrySet()) {
            if (!first) w.write(',');
            first = false;
            w.write(q(e.getKey()) + ":" + e.getValue());
        }
        w.write("},\"tileEntityIds\":{");
        first = true;
        for (Map.Entry<String, String> e : teIds.entrySet()) {
            if (!first) w.write(',');
            first = false;
            w.write(q(e.getKey()) + ":" + q(e.getValue()));
        }
        w.write("},\"mechanics\":{");
        w.write("\"storage\":\"BaseMetaPipeEntity.mConnections is a byte bitmask using ForgeDirection.flag (down=1, up=2, north=4, south=8, west=16, east=32). BaseMetaPipeEntity also mirrors it into the tile NBT key mConnections; MTEFluidPipe/MTEItemPipe re-save the same key when gt6Pipe is enabled.\",");
        w.write("\"sideToSide\":\"Two pipes connect only when one pipe class is an instance of the other (fluid<->fluid, item<->item); a fluid pipe never connects to an item pipe. connect() is symmetric: it sets the bit on both tiles.\",");
        w.write("\"colour\":\"A coloured pipe only connects to a neighbour whose colourization is -1 (uncoloured) or equal to its own; an uncoloured pipe accepts any colour.\",");
        w.write("\"cover\":\"A side with a cover blocks the connection unless the cover allows input/output or alwaysLookConnected() is true. A cover on the clicked face also changes which face the wrench acts on.\",");
        w.write("\"fluidMachine\":\"MTEFluidPipe.canConnect accepts IFluidHandler neighbours with non-empty tank info, CoverDrain, a Tinkers' Construct faucet, a fluid regulator cover, or a fluid translocator.\",");
        w.write("\"itemMachine\":\"MTEItemPipe.canConnect accepts GTUtility.isConnectableNonInventoryPipe, a GT meta tile entity whose connectsToItemPipe(side) is true, or any ItemUtil.getItemIO capability.\",");
        w.write("\"gt6Update\":\"gt6Pipe=true (GTNH default) makes mConnections authoritative across loads. A neighbour block change schedules checkConnections(), which only reconnects sides whose bit is already set; a missing bit is connected when the adjacent pipe can connect. To keep a side deliberately blocked, the schematic printer must place the pipe and then wrench that side after neighbours settle.\",");
        w.write("\"wrench\":\"Normal wrench right-click on a pipe toggles the clicked side bit (MTEItemPipe and MTEFluidPipe). Sneak-wrench on a fluid pipe toggles mDisableInput for that side; sneak-wrench with a crowbar removes a cover. The wrench side is determineWrenchingSide(clickedFace, hitX, hitY, hitZ), so click face centres.\",");
        w.write("\"facing\":\"Pipes have no mFacing; visual orientation is entirely mConnections. A pipe's 'facing' for schematic purposes is the set of sides in mConnections, not a separate rotation value.\"},\"pipes\":[");
        first = true;
        for (int id = 0; id < mtes.length; id++) {
            Object mte = mtes[id];
            if (mte == null || !pipeBase.isInstance(mte)) continue;
            String kind = fluidClass != null && fluidClass.isInstance(mte) ? "fluid"
                    : itemClass != null && itemClass.isInstance(mte) ? "item"
                    : cableClass != null && cableClass.isInstance(mte) ? "cable" : "pipe";
            Object base = call(mte, "getBaseMetaTileEntity");
            Object idObj = call(base, "getMetaTileID");
            int mid = idObj instanceof Number ? ((Number) idObj).intValue() : id;
            String name = (String) call(mte, "getLocalName");
            String nameKey = (String) call(mte, "getLocalNameKey");
            String cls = mte.getClass().getName();
            Object material = field(mte, "mMaterial");
            String matName = materialName(material);
            String matColor = null;
            Object rgbaObj = field(material, "mRGBa");
            if (rgbaObj instanceof short[]) {
                short[] rgba = (short[]) rgbaObj;
                if (rgba.length >= 3) {
                    matColor = String.format("#%02x%02x%02x", rgba[0] & 255, rgba[1] & 255, rgba[2] & 255);
                }
            }
            float thickness = num(field(mte, "mThickNess"));
            int capacity = intOf(field(mte, "mCapacity"), -1);
            int heat = intOf(field(mte, "mHeatResistance"), -1);
            int amount = intOf(field(mte, "mPipeAmount"), 1);
            boolean gasProof = Boolean.TRUE.equals(field(mte, "mGasProof"));
            int step = intOf(field(mte, "mStepSize"), -1);
            int tick = intOf(field(mte, "mTickTime"), -1);

            // Item form / block metadata.
            Object stack = call(mte, "getStackForm", 1L);
            if (stack == null) stack = call(mte, "getStackForm", 1);
            String display = stack == null ? null : (String) call(stack, "func_82833_r");
            Object item = stack == null ? null : call(stack, "func_77973_b");
            int itemDamage = intOf(stack == null ? null : call(stack, "func_77960_j"), mid);
            String blockReg = null;
            if (item != null) {
                Object block = callStatic(Class.forName("net.minecraft.block.Block"), "func_149634_a", item);
                if (block != null) {
                    Object blockRegistry = staticField(Class.forName("net.minecraft.block.Block"), "field_149771_c");
                    blockReg = (String) call(blockRegistry, "func_148750_c", block);
                }
            }
            Object baseTypeObj = call(mte, "getTileEntityBaseType");
            int baseType = baseTypeObj instanceof Number ? ((Number) baseTypeObj).intValue() & 255 : -1;

            // Texture-set icon used by the pipe renderer.
            String icon = null;
            if (material != null) {
                Object iconSet = field(material, "mIconSet");
                Object textures = field(iconSet, "mTextures");
                String texKey = null;
                if ("fluid".equals(kind)) {
                    if (amount >= 9) texKey = "pipeNonuple";
                    else if (amount >= 4) texKey = "pipeQuadruple";
                    else if (thickness < 0.124f) texKey = "pipe";
                    else if (thickness < 0.374f) texKey = "pipeTiny";
                    else if (thickness < 0.499f) texKey = "pipeSmall";
                    else if (thickness < 0.749f) texKey = "pipeMedium";
                    else if (thickness < 0.874f) texKey = "pipeLarge";
                    else texKey = "pipeHuge";
                } else {
                    if (thickness < 0.124f) texKey = "pipe";
                    else if (thickness < 0.374f) texKey = "pipeTiny";
                    else if (thickness < 0.499f) texKey = "pipeSmall";
                    else if (thickness < 0.749f) texKey = "pipeMedium";
                    else if (thickness < 0.874f) texKey = "pipeLarge";
                    else texKey = "pipeHuge";
                }
                Integer idx = texIndex.get(texKey);
                if (idx != null && textures instanceof Object[]) {
                    Object[] arr = (Object[]) textures;
                    if (idx >= 0 && idx < arr.length) icon = iconContainerName(arr[idx]);
                }
            }
            String itemIcon = null;
            if (item != null && stack != null) {
                Object ic = call(item, "func_77650_f", stack);
                itemIcon = iconName(ic, Class.forName("net.minecraft.util.IIcon"));
            }

            // Example NBT with all six sides connected. Restore the prototype afterwards.
            String sample = null;
            if (base != null && sampleFluid == null && "fluid".equals(kind)) sampleFluid = samplePipeNbt(base);
            if (base != null && sampleItem == null && "item".equals(kind)) sampleItem = samplePipeNbt(base);
            if (base != null && sampleCable == null && "cable".equals(kind)) sampleCable = samplePipeNbt(base);

            if (!first) w.write(',');
            first = false;
            w.write("{\"id\":" + mid + ",\"class\":" + q(cls) + ",\"kind\":" + q(kind)
                    + ",\"name\":" + q(name) + ",\"nameKey\":" + q(nameKey)
                    + ",\"display\":" + q(display) + ",\"material\":" + q(matName)
                    + ",\"color\":" + q(matColor)
                    + ",\"thickness\":" + thickness + ",\"capacity\":" + capacity
                    + ",\"heatResistance\":" + heat + ",\"pipeAmount\":" + amount
                    + ",\"gasProof\":" + gasProof + ",\"stepSize\":" + step + ",\"tickTime\":" + tick
                    + ",\"block\":" + q(blockReg) + ",\"blockMeta\":" + baseType
                    + ",\"itemDamage\":" + itemDamage + ",\"icon\":" + q(icon)
                    + ",\"itemIcon\":" + q(itemIcon) + ",\"sampleNbt\":" + q(sample) + "}");
            nPipes++;
        }
        w.write("],\"sampleNbt\":{\"fluid\":" + q(sampleFluid) + ",\"item\":" + q(sampleItem)
                + ",\"cable\":" + q(sampleCable) + "}}");
        w.close();
        log("wrote " + out.getAbsolutePath() + " (" + nPipes + " pipes)");
    }

    private static int intOf(Object o, int fallback) {
        return o instanceof Number ? ((Number) o).intValue() : fallback;
    }

    private static String samplePipeNbt(Object base) {
        try {
            Class<?> nbtClass = Class.forName("net.minecraft.nbt.NBTTagCompound");
            Object nbt = nbtClass.getConstructor().newInstance();
            Object old = field(base, "mConnections");
            Object meta = field(base, "mMetaTileEntity");
            Object oldMeta = meta == null ? null : field(meta, "mConnections");
            setField(base, "mConnections", (byte) 63);
            if (meta != null) setField(meta, "mConnections", (byte) 63);
            call(base, "func_145841_b", nbt);
            String s = String.valueOf(nbt);
            if (old instanceof Byte) setField(base, "mConnections", old);
            if (meta != null && oldMeta instanceof Byte) setField(meta, "mConnections", oldMeta);
            return s;
        } catch (Throwable t) {
            return null;
        }
    }

    private static float num(Object o) {
        return o instanceof Number ? ((Number) o).floatValue() : 0f;
    }
}
