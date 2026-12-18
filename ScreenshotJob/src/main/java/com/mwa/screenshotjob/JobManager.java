package com.mwa.screenshotjob;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.Queue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentLinkedQueue;

import net.minecraft.client.Minecraft;
import net.minecraft.client.entity.EntityClientPlayerMP;
import net.minecraft.client.gui.GuiIngameMenu;
import net.minecraft.block.Block;
import net.minecraft.entity.EntityLivingBase;
import net.minecraft.init.Blocks;
import net.minecraft.entity.player.EntityPlayerMP;
import net.minecraft.network.play.server.S39PacketPlayerAbilities;
import net.minecraft.server.MinecraftServer;
import net.minecraft.util.ChunkCoordinates;
import net.minecraft.util.MovingObjectPosition;
import net.minecraft.util.ScreenShotHelper;
import net.minecraft.world.World;
import net.minecraft.world.WorldServer;

import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;

public final class JobManager {

    public static final JobManager INSTANCE = new JobManager();
    private static final Logger LOG = LogManager.getLogger("ScreenshotJob");

    private static final String PLACEMENT_FILE = "config/screenshotjob-last-placement.properties";

    private final Queue<Job> queue = new ConcurrentLinkedQueue<>();
    private final Queue<Runnable> serverTasks = new ConcurrentLinkedQueue<>();
    private volatile Job current;
    private Placement lastPlacement;
    private Placement persistedPlacement;
    private boolean placementLoaded;

    private boolean keepAliveActive;
    private long keepAliveUntil;
    private boolean savedPauseOnLostFocus;
    private int savedLimitFramerate;
    private EntityClientPlayerMP flyingClient;
    private EntityPlayerMP flyingServer;
    private long flyingUntil;
    private int flyingSyncTicks;

    private JobManager() {}

    public CompletableFuture<JobResult> submit(JobRequest request) {
        Job job = new Job(request);
        this.queue.add(job);
        return job.future;
    }

    CompletableFuture<Void> runOnServer(Runnable task) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        this.serverTasks.add(() -> {
            try {
                task.run();
                future.complete(null);
            } catch (Throwable error) {
                future.completeExceptionally(error);
            }
        });
        return future;
    }

    @SubscribeEvent
    public void onServerTick(TickEvent.ServerTickEvent event) {
        if (event.phase != TickEvent.Phase.END) return;
        Runnable task;
        while ((task = this.serverTasks.poll()) != null) {
            try {
                task.run();
            } catch (Throwable error) {
                LogManager.getLogger("ScreenshotJob").error("Server task failed", error);
            }
        }
    }

    void activateKeepAlive() {
        Minecraft mc = Minecraft.getMinecraft();
        if (!this.keepAliveActive) {
            this.savedPauseOnLostFocus = mc.gameSettings.pauseOnLostFocus;
            this.savedLimitFramerate = mc.gameSettings.limitFramerate;
            this.keepAliveActive = true;
        }
        mc.gameSettings.pauseOnLostFocus = false;
        if (Config.keepAliveFps > 0) {
            mc.gameSettings.limitFramerate = Math.max(this.savedLimitFramerate, Config.keepAliveFps);
        }
        this.keepAliveUntil = System.currentTimeMillis() + Config.keepAliveSeconds * 1000L;
    }

    private void tickKeepAlive() {
        Minecraft mc = Minecraft.getMinecraft();
        if (System.currentTimeMillis() < this.keepAliveUntil) {
            mc.gameSettings.pauseOnLostFocus = false;
            if (mc.isGamePaused() && mc.currentScreen instanceof GuiIngameMenu) {
                mc.displayGuiScreen(null);
            }
        } else {
            mc.gameSettings.pauseOnLostFocus = this.savedPauseOnLostFocus;
            mc.gameSettings.limitFramerate = this.savedLimitFramerate;
            this.keepAliveActive = false;
        }
    }

    void keepFlying(EntityClientPlayerMP client, EntityPlayerMP server) {
        this.flyingClient = client;
        this.flyingServer = server;
        this.flyingUntil = System.currentTimeMillis() + Config.keepAliveSeconds * 1000L;
        this.flyingSyncTicks = 0;
    }

    private void tickFlyingKeepAlive() {
        if (this.flyingUntil <= System.currentTimeMillis()) {
            this.flyingClient = null;
            this.flyingServer = null;
            return;
        }
        EntityClientPlayerMP client = this.flyingClient != null ? this.flyingClient
            : Minecraft.getMinecraft().thePlayer;
        if (client != null) {
            client.noClip = true;
            client.capabilities.isFlying = true;
            client.capabilities.allowFlying = true;
        }
        if (this.flyingServer != null && ++this.flyingSyncTicks >= 20) {
            this.flyingSyncTicks = 0;
            EntityPlayerMP server = this.flyingServer;
            runOnServer(() -> {
                if (!server.isDead) {
                    server.noClip = true;
                    server.capabilities.isFlying = true;
                    server.capabilities.allowFlying = true;
                    server.playerNetServerHandler.sendPacket(new S39PacketPlayerAbilities(server.capabilities));
                }
            });
        }
    }

    private void loadPersistedPlacement() {
        if (this.placementLoaded) return;
        this.placementLoaded = true;
        this.persistedPlacement = Placement.load();
        if (this.persistedPlacement != null) {
            LOG.info("Loaded previous placement {}x{}x{} at {}, {}, {} in {} (dimension {})",
                this.persistedPlacement.width, this.persistedPlacement.height, this.persistedPlacement.length,
                this.persistedPlacement.x, this.persistedPlacement.y, this.persistedPlacement.z,
                this.persistedPlacement.worldName, this.persistedPlacement.dimension);
        }
    }

    /** Clears the last completed/started placement, then remembers this one for the next job. */
    private void clearPrevious(MinecraftServer server, WorldServer currentWorld, String jobId) {
        String worldName = currentWorld.getWorldInfo().getWorldName();
        List<Placement> targets = new ArrayList<>();
        if (this.lastPlacement != null) targets.add(this.lastPlacement);
        if (this.persistedPlacement != null && !targets.contains(this.persistedPlacement)) {
            targets.add(this.persistedPlacement);
        }
        for (Placement placement : targets) {
            if (!placement.worldName.equals(worldName)) {
                LOG.info("Job {}: previous placement is in world '{}', not '{}'; skipping it", jobId,
                    placement.worldName, worldName);
                continue;
            }
            placement.clear(server, jobId);
        }
        this.lastPlacement = null;
        this.persistedPlacement = null;
    }

    private void rememberPlacement(Placement placement) {
        this.lastPlacement = placement;
        this.persistedPlacement = placement;
        placement.save();
    }

    public boolean busy() {
        return this.current != null;
    }

    public int queueSize() {
        return this.queue.size();
    }

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END) return;
        if (this.keepAliveActive) tickKeepAlive();
        tickFlyingKeepAlive();
        if (this.current == null) {
            this.current = this.queue.poll();
            if (this.current != null) {
                try {
                    this.current.start();
                } catch (Throwable error) {
                    this.current.fail("start: " + error);
                    this.current = null;
                }
            }
        }
        if (this.current != null) this.current.tick();
    }

    @SubscribeEvent
    public void onRenderTick(TickEvent.RenderTickEvent event) {
        if (event.phase != TickEvent.Phase.END) return;
        if (this.current != null) this.current.renderTick();
    }

    private enum State {
        LOAD_CHUNKS,
        PLACE,
        TILES,
        SETTLE,
        VIEW,
        VIEW_WAIT,
        SHOT,
        RESTORE,
        DONE
    }

    private static final class Job {

        final JobRequest request;
        final CompletableFuture<JobResult> future = new CompletableFuture<>();
        final String jobId = Long.toHexString(System.nanoTime());
        final long startedAt = System.currentTimeMillis();
        final JobResult result = JobResult.success();

        Minecraft mc;
        EntityClientPlayerMP player;
        MinecraftServer server;
        WorldServer serverWorld;
        CameraEntity camera;

        EntityLivingBase previousView;
        MovingObjectPosition previousMouseOver;
        int previousThirdPerson;
        boolean previousHideGui;
        float previousFov;
        boolean previousInvisible;

        EntityPlayerMP serverPlayer;
        double previousClientX, previousClientY, previousClientZ;
        float previousClientYaw, previousClientPitch;
        boolean previousClientNoClip, previousClientFlying, previousClientAllowFlying;
        double previousServerX, previousServerY, previousServerZ;
        float previousServerYaw, previousServerPitch;
        boolean previousServerNoClip, previousServerFlying, previousServerAllowFlying;
        boolean previousServerInvisible;
        volatile boolean stopping;

        State state = State.LOAD_CHUNKS;
        CompletableFuture<Void> pending;
        boolean tilesScheduled;
        int settle;
        int settleTimeout;
        int viewIndex;
        int viewTicks;
        boolean screenshotPending;

        private static final class SafePos {
            final double x, y, z;

            SafePos(double x, double y, double z) {
                this.x = x;
                this.y = y;
                this.z = z;
            }
        }

        Job(JobRequest request) {
            this.request = request;
        }

        void start() {
            this.mc = Minecraft.getMinecraft();
            this.player = this.mc.thePlayer;
            if (this.player == null || this.mc.theWorld == null) {
                fail("no client player/world; join a creative world first");
                return;
            }
            if (this.player.isDead || this.player.getHealth() <= 0.0f) {
                fail("player is dead; respawn before running a job");
                return;
            }
            this.server = MinecraftServer.getServer();
            if (this.server == null) {
                fail("no integrated server; this build needs a singleplayer/LAN world");
                return;
            }
            this.serverWorld = this.server.worldServerForDimension(this.player.dimension);
            if (this.serverWorld == null) {
                fail("could not resolve the integrated server world");
                return;
            }
            JobManager.INSTANCE.loadPersistedPlacement();
            this.previousView = this.mc.renderViewEntity;
            this.previousMouseOver = this.mc.objectMouseOver;
            this.previousThirdPerson = this.mc.gameSettings.thirdPersonView;
            this.previousHideGui = this.mc.gameSettings.hideGUI;
            this.previousFov = this.mc.gameSettings.fovSetting;
            this.previousInvisible = this.player.isInvisible();
            this.previousClientX = this.player.posX;
            this.previousClientY = this.player.posY;
            this.previousClientZ = this.player.posZ;
            this.previousClientYaw = this.player.rotationYaw;
            this.previousClientPitch = this.player.rotationPitch;
            this.previousClientNoClip = this.player.noClip;
            this.previousClientFlying = this.player.capabilities.isFlying;
            this.previousClientAllowFlying = this.player.capabilities.allowFlying;
            if (this.request.tpToBuild) {
                // Flight must be active before the position changes, otherwise the client can
                // start falling during the teleport/chunk-load window.
                this.player.noClip = true;
                this.player.capabilities.isFlying = true;
                this.player.capabilities.allowFlying = true;
                this.player.setInvisible(true);
                this.player.motionX = this.player.motionY = this.player.motionZ = 0.0;
                this.player.onGround = true;
                double ax = anchorX(), ay = anchorY(), az = anchorZ();
                this.player.setPosition(ax, ay, az);
                this.player.prevPosX = this.player.lastTickPosX = ax;
                this.player.prevPosY = this.player.lastTickPosY = ay;
                this.player.prevPosZ = this.player.lastTickPosZ = az;
                JobManager.INSTANCE.keepFlying(this.player, null);
            } else if (this.request.clampToWorldOrigin) {
                // No teleport: keep the player exactly where they are, but flying/invisible so the
                // build and clear cannot drop or obscure them.
                this.player.noClip = true;
                this.player.capabilities.isFlying = true;
                this.player.capabilities.allowFlying = true;
                this.player.setInvisible(true);
                JobManager.INSTANCE.keepFlying(this.player, null);
            }
            this.camera = new CameraEntity(this.mc.theWorld);
            this.camera.dimension = this.player.dimension;
            this.camera.setPosition(this.player.posX, this.player.posY, this.player.posZ);
            JobManager.INSTANCE.activateKeepAlive();
            this.mc.displayGuiScreen(null);
            scheduleLoadChunks();
            LOG.info("Job {} started: {}x{}x{}, {} views", this.jobId, this.request.schematic.width,
                this.request.schematic.height, this.request.schematic.length, this.request.views.size());
        }

        void scheduleLoadChunks() {
            this.state = State.LOAD_CHUNKS;
            this.pending = JobManager.INSTANCE.runOnServer(() -> {
                if (this.stopping) return;
                if (this.request.clearPrevious) {
                    JobManager.INSTANCE.clearPrevious(this.server, this.serverWorld, this.jobId);
                }
                if (this.stopping) return;
                JobManager.INSTANCE.rememberPlacement(new Placement(
                    this.serverWorld.getWorldInfo().getWorldName(),
                    this.serverWorld.provider.dimensionId,
                    this.request.originX, this.request.originY, this.request.originZ,
                    this.request.schematic.width, this.request.schematic.height,
                    this.request.schematic.length));
                if (this.request.tpToBuild) teleportToBuild();
                else if (this.request.clampToWorldOrigin) preparePlayerHere();
                if (this.stopping) return;
                if (this.request.clampToWorldOrigin && this.serverPlayer != null && this.serverPlayer.posY < 1.0) {
                    SafePos rescue = findSafePos(this.serverWorld, this.serverPlayer.posX, this.serverPlayer.posZ);
                    if (rescue == null) {
                        rescue = makeSafetyPlatform(this.serverWorld, this.serverPlayer.posX,
                            this.serverPlayer.posZ);
                    }
                    if (rescue != null) {
                        this.serverPlayer.setPositionAndUpdate(rescue.x, rescue.y, rescue.z);
                        this.serverPlayer.fallDistance = 0.0f;
                        this.serverPlayer.motionX = this.serverPlayer.motionY = this.serverPlayer.motionZ = 0.0;
                        LOG.info("Job {}: rescued void player to {}, {}, {}", this.jobId, rescue.x, rescue.y,
                            rescue.z);
                    }
                }
                int radius = Config.loadRadiusChunks;
                int x0 = this.request.originX >> 4;
                int z0 = this.request.originZ >> 4;
                int x1 = (this.request.originX + this.request.schematic.width - 1) >> 4;
                int z1 = (this.request.originZ + this.request.schematic.length - 1) >> 4;
                for (int cx = x0 - radius; cx <= x1 + radius; cx++) {
                    for (int cz = z0 - radius; cz <= z1 + radius; cz++) {
                        this.serverWorld.getChunkFromChunkCoords(cx, cz);
                    }
                }
                for (JobRequest.View view : this.request.views) {
                    int cx = (int) Math.floor(this.request.originX + view.x) >> 4;
                    int cz = (int) Math.floor(this.request.originZ + view.z) >> 4;
                    for (int dx = -radius; dx <= radius; dx++) {
                        for (int dz = -radius; dz <= radius; dz++) {
                            this.serverWorld.getChunkFromChunkCoords(cx + dx, cz + dz);
                        }
                    }
                }
            });
        }

        private double anchorX() {
            return this.request.originX + 0.5;
        }

        private double anchorY() {
            return Math.max(1.0, Math.min(this.request.originY + 0.5, 254.0));
        }

        private double anchorZ() {
            return this.request.originZ + 0.5;
        }

        private int safeStandY(World world) {
            return safeStandY(world, (int) Math.floor(anchorX()), (int) Math.floor(anchorZ()),
                this.request.originY + this.request.schematic.height);
        }

        private static int safeStandY(World world, int x, int z, int aboveY) {
            int top = Math.min(aboveY - 1, 254);
            for (int y = top; y >= 1; y--) {
                Block block = world.getBlock(x, y, z);
                if (block != Blocks.air && block.getMaterial().blocksMovement()) {
                    return y + 1;
                }
            }
            return -1;
        }

        /** Ground at the player's column, then spawn, then the job origin. */
        private SafePos findSafePos(World world, double x, double z) {
            int safeY = safeStandY(world, (int) Math.floor(x), (int) Math.floor(z), 256);
            if (safeY > 0) return new SafePos(x, safeY, z);
            ChunkCoordinates spawn = world.getSpawnPoint();
            if (spawn != null) {
                safeY = safeStandY(world, spawn.posX, spawn.posZ, 256);
                if (safeY > 0) return new SafePos(spawn.posX + 0.5, safeY, spawn.posZ + 0.5);
            }
            safeY = safeStandY(world, this.request.originX, this.request.originZ, 256);
            if (safeY > 0) return new SafePos(this.request.originX + 0.5, safeY, this.request.originZ + 0.5);
            return null;
        }

        /** Last-resort platform if the world has no solid ground anywhere near the player. */
        private SafePos makeSafetyPlatform(World world, double x, double z) {
            int y = (int) Math.floor(this.serverPlayer != null ? this.serverPlayer.posY : this.previousClientY);
            y = Math.max(2, Math.min(250, y));
            int bx = (int) Math.floor(x);
            int bz = (int) Math.floor(z);
            for (int dx = -1; dx <= 1; dx++) {
                for (int dz = -1; dz <= 1; dz++) {
                    world.setBlock(bx + dx, y - 1, bz + dz, Blocks.stone, 0, 2);
                    world.setBlock(bx + dx, y, bz + dz, Blocks.air, 0, 2);
                    world.setBlock(bx + dx, y + 1, bz + dz, Blocks.air, 0, 2);
                }
            }
            LOG.info("Job {}: created a 3x3 safety platform at {}, {}, {}", this.jobId, bx, y - 1, bz);
            return new SafePos(x, y, z);
        }

        private void teleportToBuild() {
            EntityPlayerMP target = null;
            for (Object object : this.server.getConfigurationManager().playerEntityList) {
                EntityPlayerMP candidate = (EntityPlayerMP) object;
                if (candidate.getUniqueID().equals(this.player.getUniqueID())) {
                    target = candidate;
                    break;
                }
            }
            if (target == null) {
                LOG.warn("Job {}: no matching server player; leaving player in place", this.jobId);
                return;
            }
            this.serverPlayer = target;
            this.previousServerX = target.posX;
            this.previousServerY = target.posY;
            this.previousServerZ = target.posZ;
            this.previousServerYaw = target.rotationYaw;
            this.previousServerPitch = target.rotationPitch;
            this.previousServerNoClip = target.noClip;
            this.previousServerFlying = target.capabilities.isFlying;
            this.previousServerAllowFlying = target.capabilities.allowFlying;
            this.previousServerInvisible = target.isInvisible();
            target.noClip = true;
            target.capabilities.isFlying = true;
            target.capabilities.allowFlying = true;
            target.setInvisible(true);
            target.fallDistance = 0.0f;
            target.motionX = target.motionY = target.motionZ = 0.0;
            target.onGround = true;
            target.playerNetServerHandler.sendPacket(new S39PacketPlayerAbilities(target.capabilities));
            // Send abilities before the teleport so the client never spends a tick at the
            // destination with flight still disabled.
            target.setPositionAndUpdate(anchorX(), anchorY(), anchorZ());
            LOG.info("Job {}: teleported player to build anchor {}, {}, {}", this.jobId, anchorX(), anchorY(),
                anchorZ());
        }

        private void preparePlayerHere() {
            EntityPlayerMP target = null;
            for (Object object : this.server.getConfigurationManager().playerEntityList) {
                EntityPlayerMP candidate = (EntityPlayerMP) object;
                if (candidate.getUniqueID().equals(this.player.getUniqueID())) {
                    target = candidate;
                    break;
                }
            }
            if (target == null) {
                LOG.warn("Job {}: no matching server player; keeping player in place", this.jobId);
                return;
            }
            this.serverPlayer = target;
            this.previousServerX = target.posX;
            this.previousServerY = target.posY;
            this.previousServerZ = target.posZ;
            this.previousServerYaw = target.rotationYaw;
            this.previousServerPitch = target.rotationPitch;
            this.previousServerNoClip = target.noClip;
            this.previousServerFlying = target.capabilities.isFlying;
            this.previousServerAllowFlying = target.capabilities.allowFlying;
            this.previousServerInvisible = target.isInvisible();
            target.noClip = true;
            target.capabilities.isFlying = true;
            target.capabilities.allowFlying = true;
            target.setInvisible(true);
            target.fallDistance = 0.0f;
            target.motionX = target.motionY = target.motionZ = 0.0;
            target.onGround = true;
            target.playerNetServerHandler.sendPacket(new S39PacketPlayerAbilities(target.capabilities));
            LOG.info("Job {}: kept player at current position {}, {}, {} (clamped origin)", this.jobId,
                target.posX, target.posY, target.posZ);
        }

        void tick() {
            if (this.mc == null || this.mc.theWorld == null || this.mc.thePlayer == null
                || this.serverWorld == null) {
                fail("client/server world unloaded while job was running");
                return;
            }
            // Keep the integrated server running even if the window lost focus or a menu is open.
            if (this.mc.currentScreen != null) this.mc.displayGuiScreen(null);
            if (this.request.tpToBuild || this.request.clampToWorldOrigin) {
                JobManager.INSTANCE.keepFlying(this.mc.thePlayer, this.serverPlayer);
            }
            switch (this.state) {
                case LOAD_CHUNKS:
                    if (await()) {
                        this.state = State.PLACE;
                    }
                    return;
                case PLACE:
                    if (await()) {
                        if (this.request.schematic.isDone()) {
                            this.state = State.TILES;
                        } else {
                            schedulePlaceChunk();
                        }
                    }
                    return;
                case TILES:
                    if (!this.tilesScheduled) {
                        this.tilesScheduled = true;
                        this.pending = JobManager.INSTANCE.runOnServer(() -> {
                            if (this.stopping) return;
                            this.request.schematic.placeTiles(this.serverWorld, this.request.originX,
                                this.request.originY, this.request.originZ);
                        });
                    } else if (await()) {
                        this.request.schematic
                            .markClientRenderUpdate(this.mc.theWorld, this.request.originX, this.request.originY,
                                this.request.originZ);
                        this.settle = this.request.settleTicks;
                        this.settleTimeout = 0;
                        this.state = State.SETTLE;
                    }
                    return;
                case SETTLE:
                    if (this.settle > 0) {
                        this.settle--;
                    } else if (this.request.schematic.clientReady(this.mc.theWorld, this.request.originX,
                        this.request.originY, this.request.originZ)) {
                        startView(0);
                    } else if (++this.settleTimeout > 240) {
                        LOG.warn("Job {}: build not fully present on client after {} ticks; proceeding", this.jobId,
                            this.settleTimeout);
                        startView(0);
                    }
                    return;
                case VIEW:
                    startView(this.viewIndex);
                    return;
                case VIEW_WAIT:
                    if (--this.viewTicks <= 0) {
                        this.screenshotPending = true;
                        this.state = State.SHOT;
                    }
                    return;
                case SHOT:
                    return;
                case RESTORE:
                    restore();
                    this.result.elapsedMs = System.currentTimeMillis() - this.startedAt;
                    this.future.complete(this.result);
                    this.state = State.DONE;
                    JobManager.INSTANCE.current = null;
                    LOG.info("Job {} done: {} screenshots in {} ms", this.jobId, this.result.shots.size(),
                        this.result.elapsedMs);
                    return;
                default:
                    return;
            }
        }

        void renderTick() {
            if (this.state != State.SHOT || !this.screenshotPending) return;
            this.screenshotPending = false;
            try {
                takeScreenshot();
            } catch (Throwable error) {
                fail("screenshot: " + error);
                return;
            }
            this.viewIndex++;
            if (this.viewIndex < this.request.views.size()) {
                this.state = State.VIEW;
            } else {
                this.state = State.RESTORE;
            }
        }

        private void schedulePlaceChunk() {
            this.pending = JobManager.INSTANCE.runOnServer(() -> {
                if (this.stopping) return;
                this.request.schematic.placeChunk(this.serverWorld, this.request.originX, this.request.originY,
                    this.request.originZ, this.request.clear, Config.maxBlocksPerTick);
            });
        }

        private boolean await() {
            if (this.pending == null) return true;
            if (!this.pending.isDone()) return false;
            try {
                this.pending.get();
            } catch (Throwable error) {
                fail("server task: " + error);
                return false;
            } finally {
                this.pending = null;
            }
            return true;
        }

        private void startView(int index) {
            JobRequest.View view = this.request.views.get(index);
            double x = this.request.originX + view.x;
            double y = this.request.originY + view.y;
            double z = this.request.originZ + view.z;
            this.camera.setPosition(x, y, z);
            this.camera.prevPosX = this.camera.lastTickPosX = x;
            this.camera.prevPosY = this.camera.lastTickPosY = y;
            this.camera.prevPosZ = this.camera.lastTickPosZ = z;
            this.camera.rotationYaw = this.camera.prevRotationYaw = view.yaw;
            this.camera.rotationPitch = this.camera.prevRotationPitch = view.pitch;
            this.camera.setInvisible(true);
            this.mc.renderViewEntity = this.camera;
            // First person + hideGUI: the camera is exactly at the eye and the hand is not rendered.
            this.mc.gameSettings.thirdPersonView = 0;
            this.mc.objectMouseOver = null;
            this.mc.gameSettings.hideGUI = this.request.hideHud;
            this.mc.gameSettings.fovSetting = view.fov == null ? this.previousFov : view.fov;
            if (this.mc.thePlayer != null) this.mc.thePlayer.setInvisible(true);
            this.mc.displayGuiScreen(null);
            this.viewTicks = this.request.viewSettleTicks;
            this.state = State.VIEW_WAIT;
        }

        private void takeScreenshot() throws Exception {
            JobRequest.View view = this.request.views.get(this.viewIndex);
            String name = "screenshotjob_" + this.jobId + "_" + this.viewIndex + "_" + view.name + ".png";
            File screenshots = new File(this.mc.mcDataDir, "screenshots");
            if (!screenshots.exists() && !screenshots.mkdirs()) throw new Exception("cannot create screenshots dir");
            File temporary = new File(screenshots, name);
            if (temporary.exists()) temporary.delete();
            this.mc.objectMouseOver = null;
            ScreenShotHelper.saveScreenshot(this.mc.mcDataDir, name, this.mc.displayWidth, this.mc.displayHeight,
                this.mc.getFramebuffer());
            if (!temporary.isFile()) throw new Exception("screenshot file was not written: " + temporary);
            File target = new File(this.request.outputDir, name);
            Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
            this.result.shots.add(new JobResult.Shot(view.name, target.getAbsolutePath(), this.mc.displayWidth,
                this.mc.displayHeight));
        }

        private void restore() {
            final boolean leaveAtBuild = this.request.tpToBuild && !this.request.restorePlayer;
            final boolean keepHere = this.request.clampToWorldOrigin;
            final boolean clientWorldReady = this.mc != null && this.mc.theWorld != null;
            final int clientSafeY = leaveAtBuild && clientWorldReady ? safeStandY(this.mc.theWorld) : -1;
            final SafePos clientSafe = keepHere && !this.request.restorePlayer && clientWorldReady
                && this.mc.thePlayer != null
                    ? findSafePos(this.mc.theWorld, this.mc.thePlayer.posX, this.mc.thePlayer.posZ)
                    : null;
            if (this.mc != null) {
                this.mc.renderViewEntity = this.previousView;
                this.mc.objectMouseOver = this.previousMouseOver;
                this.mc.gameSettings.thirdPersonView = this.previousThirdPerson;
                this.mc.gameSettings.hideGUI = this.previousHideGui;
                this.mc.gameSettings.fovSetting = this.previousFov;
                if (this.mc.thePlayer != null) {
                    if (this.request.restorePlayer) {
                        this.mc.thePlayer.setPosition(this.previousClientX, this.previousClientY,
                            this.previousClientZ);
                        this.mc.thePlayer.prevPosX = this.mc.thePlayer.lastTickPosX = this.previousClientX;
                        this.mc.thePlayer.prevPosY = this.mc.thePlayer.lastTickPosY = this.previousClientY;
                        this.mc.thePlayer.prevPosZ = this.mc.thePlayer.lastTickPosZ = this.previousClientZ;
                        this.mc.thePlayer.rotationYaw = this.previousClientYaw;
                        this.mc.thePlayer.rotationPitch = this.previousClientPitch;
                    }
                    if (leaveAtBuild) {
                        double px = clientSafeY > 0 ? anchorX() : this.previousClientX;
                        double py = clientSafeY > 0 ? clientSafeY : this.previousClientY;
                        double pz = clientSafeY > 0 ? anchorZ() : this.previousClientZ;
                        this.mc.thePlayer.setPosition(px, py, pz);
                        this.mc.thePlayer.prevPosX = this.mc.thePlayer.lastTickPosX = px;
                        this.mc.thePlayer.prevPosY = this.mc.thePlayer.lastTickPosY = py;
                        this.mc.thePlayer.prevPosZ = this.mc.thePlayer.lastTickPosZ = pz;
                        this.mc.thePlayer.rotationYaw = this.previousClientYaw;
                        this.mc.thePlayer.rotationPitch = this.previousClientPitch;
                    }
                    if (keepHere) {
                        if (clientSafe != null) {
                            this.mc.thePlayer.setPosition(clientSafe.x, clientSafe.y, clientSafe.z);
                            this.mc.thePlayer.prevPosX = this.mc.thePlayer.lastTickPosX = clientSafe.x;
                            this.mc.thePlayer.prevPosY = this.mc.thePlayer.lastTickPosY = clientSafe.y;
                            this.mc.thePlayer.prevPosZ = this.mc.thePlayer.lastTickPosZ = clientSafe.z;
                            this.mc.thePlayer.noClip = this.previousClientNoClip;
                            this.mc.thePlayer.capabilities.isFlying = this.previousClientFlying;
                            this.mc.thePlayer.capabilities.allowFlying = this.previousClientAllowFlying;
                        } else {
                            this.mc.thePlayer.noClip = true;
                            this.mc.thePlayer.capabilities.isFlying = true;
                            this.mc.thePlayer.capabilities.allowFlying = true;
                        }
                    } else {
                        this.mc.thePlayer.noClip = this.previousClientNoClip;
                        this.mc.thePlayer.capabilities.isFlying = this.previousClientFlying;
                        this.mc.thePlayer.capabilities.allowFlying = this.previousClientAllowFlying;
                    }
                    this.mc.thePlayer.setInvisible(this.previousInvisible);
                }
            }
            this.stopping = true;
            EntityPlayerMP target = this.serverPlayer;
            if (target != null) {
                final double sx = this.previousServerX, sy = this.previousServerY, sz = this.previousServerZ;
                final float syaw = this.previousServerYaw, spitch = this.previousServerPitch;
                final boolean noClip = this.previousServerNoClip, flying = this.previousServerFlying;
                final boolean allowFlying = this.previousServerAllowFlying;
                final boolean invisible = this.previousServerInvisible;
                final boolean returnPlayer = this.request.restorePlayer;
                JobManager.INSTANCE.runOnServer(() -> {
                    if (returnPlayer) {
                        target.setPositionAndUpdate(sx, sy, sz);
                        target.rotationYaw = syaw;
                        target.rotationPitch = spitch;
                    }
                    if (leaveAtBuild) {
                        int serverSafeY = this.serverWorld != null
                            ? safeStandY(this.serverWorld, (int) Math.floor(anchorX()),
                                (int) Math.floor(anchorZ()), this.request.originY + this.request.schematic.height)
                            : -1;
                        if (serverSafeY > 0) {
                            target.setPositionAndUpdate(anchorX(), serverSafeY, anchorZ());
                        } else {
                            target.setPositionAndUpdate(sx, sy, sz);
                        }
                        target.rotationYaw = syaw;
                        target.rotationPitch = spitch;
                    }
                    if (keepHere) {
                        if (!returnPlayer && this.serverWorld != null) {
                            SafePos serverSafe = findSafePos(this.serverWorld, target.posX, target.posZ);
                            if (serverSafe == null) {
                                serverSafe = makeSafetyPlatform(this.serverWorld, target.posX, target.posZ);
                            }
                            if (serverSafe != null) {
                                target.setPositionAndUpdate(serverSafe.x, serverSafe.y, serverSafe.z);
                                target.noClip = noClip;
                                target.capabilities.isFlying = flying;
                                target.capabilities.allowFlying = allowFlying;
                                LOG.info("Job {}: placed player safely at {}, {}, {}", this.jobId,
                                    serverSafe.x, serverSafe.y, serverSafe.z);
                            } else {
                                target.noClip = true;
                                target.capabilities.isFlying = true;
                                target.capabilities.allowFlying = true;
                            }
                        } else {
                            target.noClip = true;
                            target.capabilities.isFlying = true;
                            target.capabilities.allowFlying = true;
                        }
                    } else {
                        target.noClip = noClip;
                        target.capabilities.isFlying = flying;
                        target.capabilities.allowFlying = allowFlying;
                    }
                    target.setInvisible(invisible);
                    target.fallDistance = 0.0f;
                    target.motionX = target.motionY = target.motionZ = 0.0;
                    target.onGround = true;
                    target.playerNetServerHandler.sendPacket(new S39PacketPlayerAbilities(target.capabilities));
                });
            }
            if (this.camera != null) this.camera.setDead();
            JobManager.INSTANCE.activateKeepAlive();
            LOG.info("Job {} restore: playerReturn={}, leaveAtBuild={}", this.jobId, this.request.restorePlayer,
                leaveAtBuild);
        }

        void fail(String message) {
            LOG.error("Job {} failed: {}", this.jobId, message);
            this.stopping = true;
            if (this.camera != null) restore();
            this.result.elapsedMs = System.currentTimeMillis() - this.startedAt;
            this.future.complete(JobResult.failure(message));
            this.state = State.DONE;
            JobManager.INSTANCE.current = null;
        }
    }


    /** Bounding box of one placed schematic. Persisted so a restart cannot leave the old build behind. */
    private static final class Placement {
        final String worldName;
        final int dimension, x, y, z, width, height, length;

        Placement(String worldName, int dimension, int x, int y, int z, int width, int height, int length) {
            this.worldName = worldName;
            this.dimension = dimension;
            this.x = x;
            this.y = y;
            this.z = z;
            this.width = width;
            this.height = height;
            this.length = length;
        }

        @Override
        public boolean equals(Object other) {
            if (!(other instanceof Placement)) return false;
            Placement p = (Placement) other;
            return this.dimension == p.dimension && this.x == p.x && this.y == p.y && this.z == p.z
                && this.width == p.width && this.height == p.height && this.length == p.length
                && this.worldName.equals(p.worldName);
        }

        @Override
        public int hashCode() {
            int result = this.worldName.hashCode();
            result = 31 * result + this.dimension;
            result = 31 * result + this.x;
            result = 31 * result + this.y;
            result = 31 * result + this.z;
            result = 31 * result + this.width;
            result = 31 * result + this.height;
            result = 31 * result + this.length;
            return result;
        }

        void clear(MinecraftServer server, String jobId) {
            WorldServer world = server.worldServerForDimension(this.dimension);
            if (world == null) {
                LOG.warn("Job {}: previous placement dimension {} is not available; not cleared", jobId,
                    this.dimension);
                return;
            }
            int x0 = this.x >> 4;
            int z0 = this.z >> 4;
            int x1 = (this.x + this.width - 1) >> 4;
            int z1 = (this.z + this.length - 1) >> 4;
            for (int cx = x0; cx <= x1; cx++) {
                for (int cz = z0; cz <= z1; cz++) {
                    world.getChunkFromChunkCoords(cx, cz);
                }
            }
            int cleared = 0;
            for (int yy = 0; yy < this.height; yy++) {
                int wy = this.y + yy;
                if (wy < 0 || wy >= 256) continue;
                for (int zz = 0; zz < this.length; zz++) {
                    int wz = this.z + zz;
                    for (int xx = 0; xx < this.width; xx++) {
                        int wx = this.x + xx;
                        Block old = world.getBlock(wx, wy, wz);
                        if (old != Blocks.air || world.getBlockMetadata(wx, wy, wz) != 0) {
                            world.setBlock(wx, wy, wz, Blocks.air, 0, 2);
                            world.removeTileEntity(wx, wy, wz);
                            cleared++;
                        }
                    }
                }
            }
            LOG.info("Job {}: cleared previous placement {}x{}x{} at {}, {}, {} in dimension {} ({} blocks)",
                jobId, this.width, this.height, this.length, this.x, this.y, this.z, this.dimension, cleared);
        }

        void save() {
            File file = file();
            File parent = file.getParentFile();
            if (parent != null) parent.mkdirs();
            Properties properties = new Properties();
            properties.setProperty("world", this.worldName);
            properties.setProperty("dimension", Integer.toString(this.dimension));
            properties.setProperty("x", Integer.toString(this.x));
            properties.setProperty("y", Integer.toString(this.y));
            properties.setProperty("z", Integer.toString(this.z));
            properties.setProperty("width", Integer.toString(this.width));
            properties.setProperty("height", Integer.toString(this.height));
            properties.setProperty("length", Integer.toString(this.length));
            try (OutputStream out = new FileOutputStream(file)) {
                properties.store(out, "ScreenshotJob previous placement");
            } catch (Throwable error) {
                LOG.warn("Could not save previous placement", error);
            }
        }

        static Placement load() {
            File file = file();
            if (!file.isFile()) return null;
            Properties properties = new Properties();
            try (InputStream in = new FileInputStream(file)) {
                properties.load(in);
            } catch (Throwable error) {
                LOG.warn("Could not read previous placement {}", file, error);
                return null;
            }
            try {
                return new Placement(
                    properties.getProperty("world"),
                    Integer.parseInt(properties.getProperty("dimension")),
                    Integer.parseInt(properties.getProperty("x")),
                    Integer.parseInt(properties.getProperty("y")),
                    Integer.parseInt(properties.getProperty("z")),
                    Integer.parseInt(properties.getProperty("width")),
                    Integer.parseInt(properties.getProperty("height")),
                    Integer.parseInt(properties.getProperty("length")));
            } catch (Throwable error) {
                LOG.warn("Invalid previous placement file {}", file, error);
                return null;
            }
        }

        private static File file() {
            return new File(Minecraft.getMinecraft().mcDataDir, PLACEMENT_FILE);
        }
    }

}
