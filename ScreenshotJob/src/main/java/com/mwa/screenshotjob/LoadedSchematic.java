package com.mwa.screenshotjob;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import net.minecraft.block.Block;
import net.minecraft.entity.player.EntityPlayerMP;
import net.minecraft.init.Blocks;
import net.minecraft.network.Packet;
import net.minecraft.nbt.CompressedStreamTools;
import net.minecraft.nbt.NBTTagCompound;
import net.minecraft.nbt.NBTTagList;
import net.minecraft.server.MinecraftServer;
import net.minecraft.tileentity.TileEntity;
import net.minecraft.world.World;
import net.minecraft.world.WorldServer;
import net.minecraftforge.common.util.Constants;

import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

/** Classic .schematic loader/placer. Supports 1.7.10 AddBlocks, SchematicaMapping and savedMultipart tiles. */
public final class LoadedSchematic {

    private static final Logger LOG = LogManager.getLogger("ScreenshotJob");

    public final int width, height, length;
    private final byte[] blocks, data, add;
    private final NBTTagList tiles;
    private final Map<Integer, String> idNames = new HashMap<>();
    private final Map<Integer, Block> blockCache = new HashMap<>();
    private final int[][] samples;

    private int cursor;
    private boolean tilesPlaced;

    private LoadedSchematic(int width, int height, int length, byte[] blocks, byte[] data, byte[] add,
        NBTTagList tiles, NBTTagCompound mapping) {
        this.width = width;
        this.height = height;
        this.length = length;
        this.blocks = blocks;
        this.data = data;
        this.add = add;
        this.tiles = tiles == null ? new NBTTagList() : tiles;
        if (mapping != null) {
            for (String name : mapping.func_150296_c()) {
                idNames.put(mapping.getShort(name) & 0xFFFF, name);
            }
        }
        this.samples = buildSamples();
    }

    public static LoadedSchematic load(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            return load(in);
        }
    }

    public static LoadedSchematic load(byte[] bytes) throws IOException {
        try (InputStream in = new ByteArrayInputStream(bytes)) {
            return load(in);
        }
    }

    private static LoadedSchematic load(InputStream in) throws IOException {
        NBTTagCompound root = CompressedStreamTools.readCompressed(in);
        int width = root.getShort("Width") & 0xFFFF;
        int height = root.getShort("Height") & 0xFFFF;
        int length = root.getShort("Length") & 0xFFFF;
        int total = width * height * length;
        if (width <= 0 || height <= 0 || length <= 0 || total <= 0) {
            throw new IOException("Invalid schematic dimensions " + width + "x" + height + "x" + length);
        }
        byte[] blocks = root.getByteArray("Blocks");
        byte[] data = root.getByteArray("Data");
        if (blocks.length != total || data.length != total) {
            throw new IOException("Schematic array size mismatch (blocks=" + blocks.length + ", data=" + data.length
                + ", expected=" + total + ")");
        }
        byte[] add = root.hasKey("AddBlocks") ? root.getByteArray("AddBlocks") : null;
        NBTTagList tiles = root.getTagList("TileEntities", Constants.NBT.TAG_COMPOUND);
        NBTTagCompound mapping = root.getCompoundTag("SchematicaMapping");
        return new LoadedSchematic(width, height, length, blocks, data, add, tiles, mapping);
    }

    private int blockId(int index) {
        int id = this.blocks[index] & 255;
        if (this.add != null) {
            id |= (((index & 1) != 0) ? (this.add[index >> 1] & 15) : ((this.add[index >> 1] >> 4) & 15)) << 8;
        }
        return id;
    }

    private int[][] buildSamples() {
        int total = this.width * this.height * this.length;
        int stride = Math.max(1, total / 96);
        List<int[]> list = new ArrayList<>();
        for (int i = 0; i < total; i += stride) {
            addSample(list, i);
        }
        // Always include the last non-air cells; they are the most likely to lag behind.
        int added = 0;
        for (int i = total - 1; i >= 0 && added < 16; i--) {
            if (blockId(i) != 0) {
                addSample(list, i);
                added++;
            }
        }
        return list.toArray(new int[0][]);
    }

    private void addSample(List<int[]> list, int index) {
        int id = blockId(index);
        if (id == 0) return;
        int x = index % this.width;
        int z = (index / this.width) % this.length;
        int y = index / (this.width * this.length);
        list.add(new int[] { x, y, z, id, this.data[index] & 15 });
    }

    /** True when the client has every sampled non-air block of the build. */
    public boolean clientReady(World world, int ox, int oy, int oz) {
        if (world == null) return false;
        for (int[] sample : this.samples) {
            int wx = ox + sample[0], wy = oy + sample[1], wz = oz + sample[2];
            if (!world.blockExists(wx, wy, wz)) return false;
            if (world.getBlock(wx, wy, wz) != blockFor(sample[3])) return false;
            if ((world.getBlockMetadata(wx, wy, wz) & 15) != sample[4]) return false;
        }
        return true;
    }

    public int tileCount() {
        return this.tiles.tagCount();
    }

    public boolean isDone() {
        return this.cursor >= this.width * this.height * this.length;
    }

    /** Places at most maxBlocks cells. Must be called on the integrated-server thread. */
    public boolean placeChunk(World world, int ox, int oy, int oz, boolean clear, int maxBlocks) {
        int total = this.width * this.height * this.length;
        int visited = 0;
        while (this.cursor < total && visited < maxBlocks) {
            int i = this.cursor++;
            visited++;
            int x = i % this.width;
            int z = (i / this.width) % this.length;
            int y = i / (this.width * this.length);
            int id = this.blocks[i] & 255;
            if (this.add != null) {
                id |= (((i & 1) != 0) ? (this.add[i >> 1] & 15) : ((this.add[i >> 1] >> 4) & 15)) << 8;
            }
            int meta = this.data[i] & 15;
            Block block = blockFor(id);
            int wx = ox + x, wy = oy + y, wz = oz + z;
            if (wy < 0 || wy >= 256) continue;
            if (clear || block != Blocks.air) {
                // 2 = send to clients, no neighbor updates. Rendering/connection states are recomputed
                // client-side, and avoiding neighbor cascades keeps large builds fast.
                world.setBlock(wx, wy, wz, block, meta, 2);
            }
        }
        return this.cursor >= total;
    }

    /** Creates tile entities after the block pass. Must be called on the integrated-server thread. */
    public void placeTiles(World world, int ox, int oy, int oz) {
        if (this.tilesPlaced) return;
        this.tilesPlaced = true;
        for (int i = 0; i < this.tiles.tagCount(); i++) {
            NBTTagCompound source = this.tiles.getCompoundTagAt(i);
            NBTTagCompound tag = (NBTTagCompound) source.copy();
            int wx = ox + tag.getInteger("x");
            int wy = oy + tag.getInteger("y");
            int wz = oz + tag.getInteger("z");
            if (wy < 0 || wy >= 256) continue;
            tag.setInteger("x", wx);
            tag.setInteger("y", wy);
            tag.setInteger("z", wz);
            String id = tag.getString("id");
            if ("savedMultipart".equals(id) && !sanitizeMultipartTag(tag, wx, wy, wz)) continue;
            TileEntity tile = null;
            try {
                if ("savedMultipart".equals(id)) {
                    tile = FmpTiles.create(world, tag);
                } else {
                    tile = TileEntity.createAndLoadEntity(tag);
                }
            } catch (Throwable error) {
                LOG.warn("Could not create tile entity {} at {}, {}, {}", id, wx, wy, wz, error);
            }
            if (tile != null) {
                tile.setWorldObj(world);
                tile.xCoord = wx;
                tile.yCoord = wy;
                tile.zCoord = wz;
                world.setTileEntity(wx, wy, wz, tile);
                try {
                    if ("savedMultipart".equals(id)) {
                        FmpTiles.send(world, tile);
                    } else {
                        sendDescription(world, tile);
                    }
                } catch (Throwable error) {
                    LOG.debug("Could not send tile description for {} at {}, {}, {}", id, wx, wy, wz, error);
                }
            }
        }
    }

    /**
     * FMP encodes microblock shape as (size << 4) | slot-index, but the shape field is a
     * signed byte and FaceMicroblock/CornerMicroblock index a 256-entry bounds table with
     * it directly. size=8 (0x80..) becomes a negative index and crashes the client while
     * handling the multipart description packet (e.g. face size 8 idx2 = 0x82 -> -126).
     * Reject such parts before creating/sending the tile entity.
     */
    private static boolean sanitizeMultipartTag(NBTTagCompound tag, int wx, int wy, int wz) {
        if (!tag.hasKey("parts", Constants.NBT.TAG_LIST)) return false;
        NBTTagList parts = tag.getTagList("parts", Constants.NBT.TAG_COMPOUND);
        NBTTagList valid = new NBTTagList();
        int dropped = 0;
        for (int i = 0; i < parts.tagCount(); i++) {
            NBTTagCompound part = parts.getCompoundTagAt(i);
            if (validFmpPart(part)) {
                valid.appendTag(part.copy());
            } else {
                dropped++;
                LOG.warn("Dropping invalid FMP part {} shape={} at {}, {}, {}", part.getString("id"),
                    part.getByte("shape") & 255, wx, wy, wz);
            }
        }
        if (valid.tagCount() == 0) {
            LOG.warn("Skipping savedMultipart tile at {}, {}, {}: no valid parts ({} dropped)", wx, wy, wz,
                dropped);
            return false;
        }
        if (dropped > 0) tag.setTag("parts", valid);
        return true;
    }

    private static boolean validFmpPart(NBTTagCompound part) {
        String id = part.getString("id");
        if (!id.startsWith("mcr_")) return true;
        int shape = part.getByte("shape") & 255;
        int size = shape >> 4;
        int idx = shape & 15;
        if (size < 1 || size > 7) return false;
        if ("mcr_face".equals(id) || "mcr_hllw".equals(id)) return idx <= 5;
        if ("mcr_cnr".equals(id)) return idx <= 7;
        if ("mcr_edge".equals(id)) return idx <= 11;
        return true;
    }

    private static void sendDescription(World world, TileEntity tile) {
        if (!(world instanceof WorldServer)) return;
        Packet packet = tile.getDescriptionPacket();
        if (packet == null) return;
        MinecraftServer server = MinecraftServer.getServer();
        if (server == null) return;
        int dimension = world.provider.dimensionId;
        for (Object object : server.getConfigurationManager().playerEntityList) {
            EntityPlayerMP player = (EntityPlayerMP) object;
            if (player.dimension == dimension) player.playerNetServerHandler.sendPacket(packet);
        }
    }

    public void markClientRenderUpdate(World clientWorld, int ox, int oy, int oz) {
        if (clientWorld == null) return;
        clientWorld.markBlockRangeForRenderUpdate(ox, oy, oz, ox + this.width - 1, oy + this.height - 1,
            oz + this.length - 1);
    }

    private Block blockFor(int id) {
        Block cached = this.blockCache.get(id);
        if (cached != null) return cached;
        Block block = null;
        String name = this.idNames.get(id);
        if (name != null) {
            block = Block.getBlockFromName(name);
            if (block == null) {
                LOG.warn("Unknown block name {} (id {}) in SchematicaMapping", name, id);
            }
        }
        if (block == null) block = Block.getBlockById(id);
        if (block == null) {
            LOG.warn("Unknown block id {}; substituting air", id);
            block = Blocks.air;
        }
        this.blockCache.put(id, block);
        return block;
    }
}
