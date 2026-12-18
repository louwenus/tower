package com.mwa.gtpipe;

import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.function.BooleanSupplier;

/**
 * Reflective GT pipe reconciliation for Schematica 1.13.4-GTNH.
 *
 * <p>Everything is accessed by reflection so this coremod has no compile-time
 * dependency on Schematica, GregTech, Forge or Minecraft classes. The runtime
 * names used by 1.7.10 are SRG names; both the SRG and MCP spellings are tried.</p>
 */
public final class GtPipeSupport {

    private static final int[] SIDE_BITS = { 1, 2, 4, 8, 16, 32 };
    private static final int[][] SIDE_OFFSETS = {
        { 0, -1, 0 }, { 0, 1, 0 }, { 0, 0, -1 }, { 0, 0, 1 }, { -1, 0, 0 }, { 1, 0, 0 }
    };

    private static boolean loggedWrench;
    private static boolean loggedMismatch;
    private static boolean loggedError;

    private GtPipeSupport() {}

    /**
     * Called at the start of {@code SchematicPrinter.printCell}. Purely additive:
     * if the cell is a placed GT pipe whose connection mask differs, send wrench
     * clicks and set the printer's own retry delay. The normal flow continues.
     */
    public static void prePrint(Object printer, Object interaction, int x, int y, int z) {
        try {
            if (printer == null || interaction == null) return;
            Object schematic = field(printer, "schematic");
            Object world = field(interaction, "world");
            Object player = field(interaction, "player");
            if (schematic == null || world == null || player == null) return;

            Object position = field(schematic, "position");
            if (position == null) return;
            int ox = intField(position, "x", "getX");
            int oy = intField(position, "y", "getY");
            int oz = intField(position, "z", "getZ");
            int wx = ox + x, wy = oy + y, wz = oz + z;

            Object schematicTile = getTileEntity(schematic, x, y, z);
            Object worldTile = getTileEntity(world, wx, wy, wz);
            if (!isGtPipe(schematicTile) || !isGtPipe(worldTile)) return;

            int savedId = intField(schematicTile, "mID");
            int worldId = intField(worldTile, "mID");
            if (savedId >= 0 && worldId >= 0 && savedId != worldId) {
                if (!loggedMismatch) {
                    loggedMismatch = true;
                    log("pipe id mismatch at " + wx + "," + wy + "," + wz + " (saved " + savedId
                        + ", placed " + worldId + "); destroy/replace needed, not a wrench problem");
                }
                return;
            }

            int want = byteField(schematicTile, "mConnections") & 63;
            int have = byteField(worldTile, "mConnections") & 63;
            int diff = (want ^ have) & 63;
            if (diff == 0) return;

            Object wrench = findWrench(player);
            if (wrench == null) {
                if (!loggedWrench) {
                    loggedWrench = true;
                    log("GT pipe at " + wx + "," + wy + "," + wz
                        + " needs wrench clicks but no GT wrench was found in the inventory");
                }
                return;
            }
            if (!Boolean.TRUE.equals(invoke(interaction, "selectItem", wrench))) return;

            boolean clicked = false;
            for (int side = 0; side < 6; side++) {
                if ((diff & SIDE_BITS[side]) == 0) continue;
                int[] off = SIDE_OFFSETS[side];
                Object hit = makeVec(wx + 0.5D + off[0] * 0.5D,
                    wy + 0.5D + off[1] * 0.5D, wz + 0.5D + off[2] * 0.5D);
                if (hit == null) continue;
                if (click(interaction, wrench, wx, wy, wz, side, hit)) clicked = true;
            }
            if (clicked) setRetry(printer, x, y, z);
        } catch (Throwable t) {
            if (!loggedError) {
                loggedError = true;
                log("GT pipe reconciliation failed: " + t);
                t.printStackTrace();
            }
            return;
        }
    }

    private static boolean click(Object interaction, Object wrench, int x, int y, int z, int side, Object hit) {
        Method withSneaking = method(interaction.getClass(), "withSneaking", 2);
        if (withSneaking != null) {
            BooleanSupplier action = () -> use(interaction, wrench, x, y, z, side, hit);
            Object result = invoke(withSneaking, interaction, Boolean.FALSE, action);
            return Boolean.TRUE.equals(result);
        }
        return use(interaction, wrench, x, y, z, side, hit);
    }

    private static boolean use(Object interaction, Object wrench, int x, int y, int z, int side, Object hit) {
        Method use = method(interaction.getClass(), "useBlockOnServer", 6);
        if (use == null) return false;
        Object result = invoke(use, interaction, wrench, x, y, z, side, hit);
        return Boolean.TRUE.equals(result);
    }

    private static Object makeVec(double x, double y, double z) {
        try {
            Class<?> vec = Class.forName("net.minecraft.util.Vec3");
            Method m = staticMethod(vec, "createVectorHelper", "func_72443_a", 3);
            return m == null ? null : m.invoke(null, x, y, z);
        } catch (Throwable t) {
            return null;
        }
    }

    private static Object findWrench(Object player) {
        try {
            Object inventory = field(player, "inventory", "field_71071_by");
            Object main = field(inventory, "mainInventory", "field_70462_a");
            if (!(main instanceof Object[])) return null;
            if (wrenchList() == null) return null;
            for (Object stack : (Object[]) main) {
                if (isWrench(stack)) return stack;
            }
        } catch (Throwable ignored) {}
        return null;
    }

    private static Object wrenchList() {
        try {
            Class<?> api = Class.forName("gregtech.api.GregTechAPI");
            Field f = api.getField("sWrenchList");
            return f.get(null);
        } catch (Throwable t) {
            return null;
        }
    }

    private static boolean isWrench(Object stack) {
        if (stack == null) return false;
        try {
            Object list = wrenchList();
            Class<?> util = Class.forName("gregtech.api.util.GTUtility");
            Method m = method(util, "isStackInList", 2);
            if (m != null && list != null) {
                Object result = m.invoke(null, stack, list);
                if (Boolean.TRUE.equals(result)) return true;
            }
        } catch (Throwable ignored) {}
        try {
            Method getItem = method(stack.getClass(), "getItem", 0);
            if (getItem == null) getItem = method(stack.getClass(), "func_77973_b", 0);
            Object item = getItem == null ? null : invoke(getItem, stack);
            if (item != null && item.getClass().getName().toLowerCase().contains("wrench")) return true;
            Method getName = method(stack.getClass(), "getUnlocalizedName", 0);
            if (getName == null) getName = method(stack.getClass(), "func_77977_a", 0);
            Object name = getName == null ? null : invoke(getName, stack);
            return name instanceof String && ((String) name).toLowerCase().contains("wrench");
        } catch (Throwable t) {
            return false;
        }
    }

    private static void setRetry(Object printer, int x, int y, int z) {
        try {
            Object delays = field(printer, "retryDelay");
            if (delays == null) return;
            Object ax = Array.get(delays, x);
            Object ay = Array.get(ax, y);
            Array.setByte(ay, z, (byte) timeout());
        } catch (Throwable ignored) {}
    }

    private static int timeout() {
        try {
            Class<?> c = Class.forName("com.github.lunatrius.schematica.handler.ConfigurationHandler");
            return c.getField("timeout").getInt(null);
        } catch (Throwable t) {
            return 20;
        }
    }

    private static Object getTileEntity(Object world, int x, int y, int z) {
        Method m = method(world.getClass(), "func_147438_o", 3);
        if (m == null) m = method(world.getClass(), "getTileEntity", 3);
        return m == null ? null : invoke(m, world, x, y, z);
    }

    private static boolean isGtPipe(Object tile) {
        if (tile == null) return false;
        for (Class<?> c = tile.getClass(); c != null; c = c.getSuperclass()) {
            String n = c.getName();
            if (n.equals("gregtech.api.metatileentity.BaseMetaPipeEntity")
                || n.endsWith("BaseMetaPipeEntity")) return true;
        }
        return false;
    }

    private static int byteField(Object object, String name) {
        Object v = field(object, name);
        return v instanceof Number ? ((Number) v).intValue() & 255 : 0;
    }

    private static int intField(Object object, String... names) {
        for (String n : names) {
            Object v = field(object, n);
            if (v instanceof Number) return ((Number) v).intValue();
            try {
                Method m = method(object.getClass(), n, 0);
                if (m != null) {
                    Object r = m.invoke(object);
                    if (r instanceof Number) return ((Number) r).intValue();
                }
            } catch (Throwable ignored) {}
        }
        return 0;
    }

    private static Object field(Object object, String... names) {
        if (object == null) return null;
        for (Class<?> c = object.getClass(); c != null; c = c.getSuperclass()) {
            for (String name : names) {
                try {
                    Field f = c.getDeclaredField(name);
                    f.setAccessible(true);
                    return f.get(object);
                } catch (NoSuchFieldException ignored) {
                } catch (Throwable t) {
                    return null;
                }
            }
        }
        return null;
    }

    private static Method method(Class<?> type, String name, int params) {
        for (Class<?> c = type; c != null; c = c.getSuperclass()) {
            for (Method m : c.getDeclaredMethods()) {
                if (m.getName().equals(name) && m.getParameterTypes().length == params) {
                    m.setAccessible(true);
                    return m;
                }
            }
        }
        for (Method m : type.getMethods()) {
            if (m.getName().equals(name) && m.getParameterTypes().length == params) {
                m.setAccessible(true);
                return m;
            }
        }
        return null;
    }

    private static Method staticMethod(Class<?> type, String name, String alt, int params) {
        for (Method m : type.getMethods()) {
            if ((m.getName().equals(name) || m.getName().equals(alt))
                && m.getParameterTypes().length == params
                && java.lang.reflect.Modifier.isStatic(m.getModifiers())) {
                m.setAccessible(true);
                return m;
            }
        }
        return null;
    }

    private static Object invoke(Object target, String name, Object... args) {
        Method m = method(target.getClass(), name, args.length);
        return m == null ? null : invoke(m, target, args);
    }

    private static Object invoke(Method m, Object target, Object... args) {
        try {
            return m.invoke(target, args);
        } catch (Throwable t) {
            return null;
        }
    }

    private static void log(String s) {
        System.out.println("[GtPipePatch] " + s);
    }
}
