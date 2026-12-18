package com.mwa.screenshotjob;

import net.minecraft.nbt.NBTTagCompound;
import net.minecraft.tileentity.TileEntity;
import net.minecraft.world.World;

/**
 * Isolated so the mod still loads when ForgeMultipart is absent. The caller catches Throwable.
 */
final class FmpTiles {

    private FmpTiles() {}

    static TileEntity create(World world, NBTTagCompound tag) {
        return codechicken.multipart.MultipartHelper.createTileFromNBT(world, tag);
    }

    static void send(World world, TileEntity tile) {
        if (tile instanceof codechicken.multipart.TileMultipart) {
            ((codechicken.multipart.TileMultipart) tile).onChunkLoad();
        }
        codechicken.multipart.MultipartHelper.sendDescPacket(world, tile);
    }
}
