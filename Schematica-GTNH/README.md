# Schematica 1.13.4-GTNH — GT pipe patch (UNUSED / OPTIONAL)

> **Status 2026-12-14: this patch is not used by the current pipeline.** Normal
> builds are exported as `.schematic` and rendered by **ScreenshotJob**, which
> loads the pipe tile NBT directly. Nothing here is required for that path. The
> installed `Schematica-1.13.4-GTNH.jar` is intentionally untouched. This
> directory (source patch, coremod source and built jar) is reference-only and
> can be deleted during cleanup. The coremod was also removed from the live
> GTNH instance mods directory.

Small source patch on top of **GTNewHorizons/Schematica `1.13.4-GTNH`** (the
Schematica build already used by this pack). It is deliberately *not* the unused
Schematica-Plus port: Schematica GTNH stays client-only, so the server needs no
Schematica/Schematica-Plus install.

## What it adds

GT pipes are `gregtech:gt.blockmachines` blocks whose placed metadata is
`HarvestTool.toTileEntityBaseType()` (4..11), whose item damage is the meta tile
entity id, and whose tile entity is `BaseMetaPipeEntity`. The tile's
`mConnections` byte is the pipe's entire geometry/facing: a
`ForgeDirection.flag` bitmask (`DOWN=1, UP=2, NORTH=4, SOUTH=8, WEST=16, EAST=32`).

Schematica's normal printer places a pipe as an item and only checks block
metadata afterwards. GT then computes `mConnections` from the clicked support and
neighbour updates, so a placed pipe can have the right block/meta and still face
the wrong way. The patch:

1. Reads the saved schematic pipe's `mConnections` from its tile entity.
2. Reads the current world pipe's `mConnections`.
3. Toggles each differing side with a real wrench right-click packet
   (`C08PacketPlayerBlockPlacement`, face centre), using a GT wrench found in the
   player's inventory.
4. Backs off for Schematica's normal retry timeout so the server can sync before
   checking again.

Normal wrench clicks toggle one side of a GT pipe; sneak-wrench on a fluid pipe
toggles `mDisableInput` instead, which is why the patch explicitly forces
non-sneaking.

## Two equivalent delivery forms

1. **Standalone coremod (built and ready):** `gtpipe-schematica-patch-1.0.0.jar`
   (source in `coremod/`, rebuild with `sh coremod/build.sh`). It leaves the
   installed Schematica jar untouched and injects the same check at the start of
   `SchematicPrinter.printCell` at class-load time. This is the recommended form
   when the GTNH Gradle build cannot be run offline: it only needs `javac` and the
   local Forge/ASM/LaunchWrapper jars.
2. **Source patch:** `GtPipeSupport.java` plus a one-block `SchematicPrinter`
   change, in `Schematica-1.13.4-GTNH-gtpipe.patch` against the `1.13.4-GTNH`
   tag. This is what the coremod mirrors.

Both forms are client-only. The coremod jar is a LaunchWrapper coremod
(`FMLCorePlugin: com.mwa.gtpipe.GtPipeCorePlugin`) plus a tiny no-op `@Mod`
container so FML does not warn about a non-mod jar. On a server the Schematica
printer class is absent, so the transformer is a no-op.

## Files

- `coremod/src/com/mwa/gtpipe/GtPipeCorePlugin.java` — coremod entry point.
- `coremod/src/com/mwa/gtpipe/GtPipeTransformer.java` — injects the call into
  `SchematicPrinter.printCell`; verified with ASM `CheckClassAdapter` against the
  installed 1.13.4-GTNH class (no frames/verify errors).
- `coremod/src/com/mwa/gtpipe/GtPipeSupport.java` — fully reflective reconciler
  (works with SRG runtime names; no compile dependency on Schematica/GT/Minecraft).
- `coremod/src/com/mwa/gtpipe/GtPipeMod.java` — tiny `@Mod` container (forces the
  printer class to load once at init so a bad transform fails visibly).
- `gtpipe-schematica-patch-1.0.0.jar` — built coremod, ready to drop in `mods/`.
- `GtPipeSupport.java` / `Schematica-1.13.4-GTNH-gtpipe.patch` — source-patch form
  for a future Schematica rebuild.

## Build / install

Coremod (no network, no Gradle):

```sh
sh coremod/build.sh
cp gtpipe-schematica-patch-1.0.0.jar \
  /home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft/mods/
```

The installed `Schematica-1.13.4-GTNH.jar` stays untouched. Keep
`LunatriusCore` installed; no other dependency is added.

Source-patch form (requires a working GTNH Gradle build and network):

```sh
git checkout 1.13.4-GTNH
git apply /path/to/Schematica-1.13.4-GTNH-gtpipe.patch
export JAVA_HOME=~/.gradle/jdks/azul_systems__inc_-17-amd64-linux.2
./gradlew build
```

Install the non-dev jar from `build/libs/` instead of the coremod. Use one or the
other, not both.

## Limits / notes

- The patch does not write the pipe tile on the server itself. It only sends
  ordinary wrench item-use packets, so it works on an unmodded server.
- A GT wrench must be somewhere in the player inventory. The printer selects it
  through the existing Schematica inventory-swap path.
- If the placed pipe has a different meta tile entity id, a wrench cannot fix it;
  the normal Schematica destroy/replace path must run first (`destroyBlocks`).
- Colours, covers and fluid-pipe `mDisableInput` masks are not synthesized by the
  exporter yet; the pipe data in `gtnh_pipes.js` records colour and the mechanics
  for a later pass.
- Pipes have no `mFacing`. Their “facing” is `mConnections`; writing a separate
  rotation is wrong.
