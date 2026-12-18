package com.github.lunatrius.schematica.client.printer;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Collection;

import net.minecraft.entity.player.EntityPlayer;
import net.minecraft.item.ItemStack;
import net.minecraft.tileentity.TileEntity;
import net.minecraft.util.Vec3;

import com.github.lunatrius.schematica.reference.Reference;

/**
 * GT MetaPipeEntity support for the printer.
 *
 * <p>GT pipes are placed as ordinary gt.blockmachines items and then compute their
 * {@code mConnections} bitmask from the side the player clicked and from neighbour
 * updates. In GTNH {@code gt6Pipe=true}, that byte is saved and loaded, but neighbour
 * changes can reconnect any missing side. Schematica only compares block metadata, so
 * a placed pipe can look correct while its geometry faces the wrong way.</p>
 *
 * <p>This class compares the schematic tile's saved {@code mConnections} with the
 * world tile's current value and toggles the differing sides with real wrench
 * right-click packets. Normal wrench clicks toggle one side at a time, are handled by
 * the server's {@code BaseMetaPipeEntity.onRightclick}, and are therefore fully
 * compatible with an unmodded server. Everything is reflective so Schematica keeps
 * working without GregTech installed.</p>
 */
public final class GtPipeSupport {

    private static final int[] SIDE_FLAGS = { 1, 2, 4, 8, 16, 32 };
    private static final int[][] SIDE_OFFSETS = {
        { 0, -1, 0 }, { 0, 1, 0 }, { 0, 0, -1 }, { 0, 0, 1 }, { -1, 0, 0 }, { 1, 0, 0 }
    };

    private static Class<?> pipeBaseClass;
    private static Class<?> fluidPipeClass;
    private static Class<?> itemPipeClass;
    private static Class<?> wrenchListClass;
    private static Method isStackInList;
    private static Object wrenchList;
    private static boolean initialised;
    private static boolean loggedWrench;
    private static boolean loggedMismatch;

    private GtPipeSupport() {}

    private static synchronized void init() {
        if (initialised) return;
        initialised = true;
        try {
            pipeBaseClass = Class.forName("gregtech.api.metatileentity.MetaPipeEntity");
        } catch (Throwable ignored) {
            return;
        }
        try {
            fluidPipeClass = Class.forName("gregtech.api.metatileentity.implementations.MTEFluidPipe");
        } catch (Throwable ignored) {}
        try {
            itemPipeClass = Class.forName("gregtech.api.metatileentity.implementations.MTEItemPipe");
        } catch (Throwable ignored) {}
        try {
            Class<?> gtapi = Class.forName("gregtech.api.GregTechAPI");
            wrenchList = gtapi.getField("sWrenchList").get(null);
            Class<?> util = Class.forName("gregtech.api.util.GTUtility");
            isStackInList = util.getMethod("isStackInList", ItemStack.class, Collection.class);
        } catch (Throwable ignored) {
            wrenchList = null;
            isStackInList = null;
        }
    }

    public static boolean isGtPipe(TileEntity tile) {
        init();
        return pipeBaseClass != null && tile != null && pipeBaseClass.isInstance(tile);
    }

    private static Field findField(Class<?> type, String name) {
        for (Class<?> c = type; c != null; c = c.getSuperclass()) {
            try {
                Field f = c.getDeclaredField(name);
                f.setAccessible(true);
                return f;
            } catch (NoSuchFieldException ignored) {}
        }
        return null;
    }

    private static int getByteField(TileEntity tile, String name) {
        try {
            Field f = findField(tile.getClass(), name);
            if (f == null) return 0;
            Object v = f.get(tile);
            return v instanceof Number ? ((Number) v).intValue() & 63 : 0;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static int getPipeId(TileEntity tile) {
        try {
            Field f = findField(tile.getClass(), "mID");
            if (f == null) return -1;
            Object v = f.get(tile);
            return v instanceof Number ? ((Number) v).intValue() : -1;
        } catch (Throwable ignored) {
            return -1;
        }
    }

    private static int getConnections(TileEntity tile) {
        return getByteField(tile, "mConnections");
    }

    private static String kindOf(TileEntity tile) {
        if (fluidPipeClass != null && fluidPipeClass.isInstance(tile)) return "fluid";
        if (itemPipeClass != null && itemPipeClass.isInstance(tile)) return "item";
        return "other";
    }

    private static boolean isWrench(ItemStack stack) {
        if (stack == null || stack.getItem() == null) return false;
        try {
            if (isStackInList != null && wrenchList != null) {
                Object r = isStackInList.invoke(null, stack, wrenchList);
                if (r instanceof Boolean && (Boolean) r) return true;
            }
        } catch (Throwable ignored) {}
        String item = stack.getItem().getClass().getName().toLowerCase();
        String name = stack.getUnlocalizedName() == null ? "" : stack.getUnlocalizedName().toLowerCase();
        return item.contains("wrench") || name.contains("wrench");
    }

    private static ItemStack findWrench(EntityPlayer player) {
        if (player == null || player.inventory == null) return null;
        for (ItemStack stack : player.inventory.mainInventory) {
            if (isWrench(stack)) return stack;
        }
        return null;
    }

    /**
     * @return true when at least one wrench click was sent. The caller then backs off
     *         for the normal printer timeout so the server can sync before re-checking.
     */
    public static boolean reconcile(PrinterInteraction interaction, TileEntity schematicTile,
        TileEntity worldTile, int x, int y, int z) {
        if (!isGtPipe(schematicTile) || !isGtPipe(worldTile)) return false;

        int savedId = getPipeId(schematicTile);
        int worldId = getPipeId(worldTile);
        if (savedId >= 0 && worldId >= 0 && savedId != worldId) {
            if (!loggedMismatch) {
                loggedMismatch = true;
                Reference.logger.warn("GT pipe id mismatch at {},{}:{} (saved {}, placed {}); cannot fix with a wrench",
                    x, y, z, savedId, worldId);
            }
            return false;
        }

        int want = getConnections(schematicTile);
        int have = getConnections(worldTile);
        int diff = (want ^ have) & 63;
        if (diff == 0) return false;

        ItemStack wrench = findWrench(interaction.player);
        if (wrench == null) {
            if (!loggedWrench) {
                loggedWrench = true;
                Reference.logger.warn("GT pipe needs wrench clicks but no GT wrench was found in the player inventory");
            }
            return false;
        }
        if (!interaction.selectItem(wrench)) return false;

        boolean clicked = false;
        for (int side = 0; side < 6; side++) {
            if ((diff & SIDE_FLAGS[side]) == 0) continue;
            int[] off = SIDE_OFFSETS[side];
            Vec3 hit = Vec3.createVectorHelper(
                x + 0.5D + off[0] * 0.5D,
                y + 0.5D + off[1] * 0.5D,
                z + 0.5D + off[2] * 0.5D);
            final int clickedSide = side;
            boolean sent = interaction.withSneaking(false,
                () -> interaction.useBlockOnServer(wrench, x, y, z, clickedSide, hit));
            if (sent) {
                clicked = true;
                Reference.logger.debug("GT pipe wrench toggle at {},{}:{} side {} (want {}, have {})",
                    x, y, z, side, want, have);
            }
        }
        return clicked;
    }
}
