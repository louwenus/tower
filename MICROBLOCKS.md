# Forge Microblocks in GT:NH schematics — findings, exporter and historical patch

Status: **2026-12-14.** The active export/render path is `view.html` -> `.schematic` ->
**ScreenshotJob**. The `Schematica-Plus/` port is **unused/reference only**. The `Schematica-GTNH/`
GT-pipe printer coremod is **installed again for rooms with GT pipes during
design**; ScreenshotJob remains the active renderer for normal builds. See
`Schematica-GTNH/README.md` and `GT_PIPES.md`. For when/why to use FMB in designs
(human-scale detail, sculpting depth, smooth curves), see `BUILD_PRACTICES.md`.

For the exact legal combinations of parts in one block (corner/face/edge
occlusion, entity collision, 250-part cap, survival consumption), see
`MICROBLOCK_LIMITS.md` and `microblock_limits.py`. This file remains the history
of the FMP printer work and the tower exporter's mask model.

Checked against the local GTNH 2.9.2 instance, the GTNH Schematica source,
Schematica-Plus source, and the ForgeMultipart / GTNH parser sources.

## 1. Did Schematica-Plus support Forge Microblocks? (historical)

**Partially. It can save, preview and count them, but the current survival printer only handles
ProjectRed multiparts, not generic Forge Microblocks (covers, panels, slabs, corners, edges, posts,
hollow covers).**

Evidence from `Schematica-Plus` at `041a85f` / `1.0.0-beta.6` (2026-12-08):

| Area | State before patch | Where |
| --- | --- | --- |
| FMP tile NBT save/load | Works (reflection/proxy) | `nbt/ForgeMultipart.java`, `nbt/NBTHelper.java` |
| Preview rendering | FMP's own `BlockMultipart` renderer is used; visual state adapters exist | `RendererSchematicChunk`, `compat/MultipartVisualAdapter.java` |
| Material list | One item per part (including several parts in one cell) | `client/gui/material/MaterialCache.java`, `MultipartItems.items` |
| ProjectRed multipart printer | Works natively (gates, wires, lamps; material and orientation matching) | `client/printer/MultipartPlacement.java`, `EasyPlace.multipart` |
| Generic FMP microblock printer | **Not supported** | `MultipartPlacement.plan` filters `mrtjp.projectred.*` and probes `newPart`, which `ItemMicroPart` does not implement |

So the reported limitation is real, but narrower than "no FMP at all": the data model and material
list already understand microblocks; the printer is the missing piece.

## 2. Historical survival placement facilities in GT:NH (1.7.10)

### GT:NH stock Schematica

- The local pack `GTNH.2.9.2` now ships `Schematica-1.13.4-GTNH.jar` (the 1.12.8 jar was
  replaced during the 2026-12-13/14 session).
- The 1.13.4 jar contains `MicroblockSupport` / `MicroblockPrinter`; the older 1.12.8 jar did
  not. Either way, **Schematica printing is not used by the current render pipeline** — the
  active path is ScreenshotJob (see `SCREENSHOTJOB.md`).
- The stock printer is a survival auto-placement loop: it consumes items from the player's
  inventory (and the last four hotbar slots by default), places one contiguous block per tick by
  default, and requires orthogonal support.

### GT:NH Schematica upstream (now the installed jar)

- `GTNewHorizons/Schematica` **1.13.4-GTNH** (commit `b93dc8a`, 2026-11-26) adds:
  - `client/printer/MicroblockPrinter.java`
  - `client/compat/MicroblockSupport.java`
  - `client/printer/ArchitectureCraftPrinter.java` / `client/compat/ArchitectureCraftSupport.java`
  - `client/compat/CarpentersBlocksSupport.java` / `CarpentersHammerSupport.java`
- This is a complete microblock printer: it searches real block/part faces, predicts both the
  client and server ray trace (including the 0.08 sneak eye offset), handles additions and
  expansions, and uses `Microblock.getDrops()` plus partial sizes for exact material accounting.
- **It is an official release jar**, not just a branch:
  `https://github.com/GTNewHorizons/Schematica/releases/download/1.13.4-GTNH/Schematica-1.13.4-GTNH.jar`
- The local GTNH 2.9.2 instance already has matching optional dependencies:
  LunatriusCore 1.2.1 (needs 1.1.5+), ForgeMultipart 1.7.18, CodeChickenCore 1.4.24,
  ArchitectureCraft 1.12.19, CarpentersBlocks 3.7.3-GTNH. The 1.13.4 build was compiled against
  1.7.18 / 1.4.22 / 1.12.19 / 3.7.3-GTNH; it replaced `Schematica-1.12.8-GTNH.jar` in this
  instance and is the currently installed jar.
- This was the implementation ported into the (unused) Schematica-Plus clone; that port is
  historical/reference only.

### Practical recommendation (historical)

If a Schematica-based survival printer is ever needed again, use the installed
**Schematica 1.13.4-GTNH** directly; it already has the tested microblock,
ArchitectureCraft and Carpenter's support. Do not revive the Schematica-Plus port
for this pack unless its Litematica-style feature set is specifically wanted. For
normal build/render work, use ScreenshotJob instead.

### Schematica-Plus

- Survival **printer** and **Easy Place**.
- Native **ProjectRed** multipart printing (gates/wires/lamps), with screwdriver orientation.
- Before this patch: no generic FMP microblock printing. Material list already counted each part.

### Forks / addons found

- `philipxjm/Schematica` branch `microblock-printer` (commit `0119cc7`, 2026-10-23): a GTNH
  Schematica fork that prints Forge Microblocks and ArchitectureCraft shapes. Client-side only.
  It is an earlier take on the same problem; GT:NH 1.13.4 is the newer, more complete reference.
- `SchematicaPlusReforged`: maintenance fork of Schematica-Plus (removes the LunatriusCore
  dependency); no separate microblock printer.
- `philipxjm/MatterManipulator` branch `schematic-import`: server-side schematic paste that
  includes microblocks and ArchitectureCraft shapes, with stock-client `mmschematic`; it is a
  paste tool, not an inventory-driven survival printer.
- Modern mods often named in searches (Litematica Printer, Schematic Printer, AutoBuild,
  BuildPaste) target newer Minecraft versions and are not 1.7.10/GT:NH options.

## 3. What the unused Schematica-Plus port added

**Status: unused / reference only.** The patched source is in `Schematica-Plus/` (clone of
HackerRouter/Schematica-Plus); it is not installed or used by the current pipeline. Keep it only
as an implementation reference, or delete it during cleanup.

New package `com.github.lunatrius.schematica.compat.microblock`:

- `IMicroblocks` — no FMP classes in the interface, so the mod still loads without the mod.
- `NoMicroblocks` — fallback.
- `Microblocks` — loads the real implementation by name only when the `ForgeMicroblock` mod is
  present.
- `MicroblockClick` — one click: item, hit, yaw/pitch, sneak.
- `MicroblockSupportPresent` — port of GT:NH 1.13.4 `MicroblockSupport`:
  - `hasMicroblocks(TileEntity)`.
  - `addMaterials(schematic, world, add)` — uses `Microblock.getDrops()` for total and placed
    counts, and only the remaining power-of-two sizes for a partial part.
  - `findPlacement(...)` — finds one right-click that places/expands the next missing part,
    predicting the server's own `MicroblockPlacement` result from both eye positions.
  - Handles additions (with sneak to bypass block activation) and expansions (normal click).
  - Supports multi-part cells and arbitrary part sizes 1..7 by building/expanding one chunk at a
    time.

Integration:

- `client/printer/MultipartPlacement.java` — microblocks are tried before ProjectRed parts; the
  `Plan` now carries the actual click coordinates and face, not only the target cell.
- `client/printer/EasyPlace.java` — clicks `plan.x/y/z/face` instead of the schematic cell.
- `client/printer/SchematicPrinter.java` — `hasItem(...)` helper for the planning predicate.
- `client/gui/material/MaterialCache.java` — a cell containing microblocks uses
  `addMaterials(...)` for its total build cost.
- `client/gui/material/MaterialScan.java` — missing microblock materials come from
  `addMaterials(schematic, world, ...)`, and stack sizes are summed (so a part that drops two
  items counts as two).
- `dependencies.gradle` — `compileOnly` ForgeMultipart 1.7.18 and CodeChickenCore 1.4.22. Both
  are already in GT:NH; nothing is bundled.

### Consumption / "decounting" semantics

- Forge Multipart's server-side `ItemMicroPart.onItemUse` consumes exactly one `ItemMicroPart`
  per click for both `AdditionPlacement` and `ExpandingPlacement` (`item.stackSize -= 1`).
- The printer selects exactly one item per click. It never fabricates or duplicates items.
- A size-6 part is built as a 4-slab plus a 2-panel (or smaller items if that is what the player
  has), consuming one item per click. A partial part only plans the remaining sizes.
- Creative mode is not charged by Forge Multipart and the material scan is not used as a bill.
- Multi-part cells (for example several corners in one block) are one click and one item per
  part.

## 4. Build (historical, unused)

The GTNH Gradle build needs a Gradle-capable JDK; the system JDK 27 is too new for Gradle 8.13's
Groovy build scripts. A JDK 17 was used locally (the build prints a deprecation notice; JDK 21+
is the forward-compatible choice).

```sh
cd Schematica-Plus
JAVA_HOME=/path/to/jdk17 ./gradlew build
# jar: build/libs/schematica_plus-<version>.jar
```

Install the jar in `mods/` and remove `Schematica-*.jar` (the mod IDs conflict; Plus refuses to
start with both).

## 5. Verification status and remaining gaps (historical)

**The port was never used for this pack.** The notes below are kept for anyone
revisiting it; the active renderer is ScreenshotJob.

- The port is based on the in-game-tested GT:NH 1.13.4 implementation; the exact same search and
  accounting logic is used.
- **Not yet run in a live GT:NH client in this environment.** The next step is a test world with
  covers, panels, slabs, corners, edges, posts and hollow covers, including:
  - several parts in one cell;
  - a non-power-of-two part (for example a 3/8 or 7/8 part) to exercise expansion;
  - survival inventory consumption counts;
  - preview of a saved microblock schematic.
- Not ported yet (deliberately out of scope for the first pass):
  - GT:NH's `MicroblockPrinter` pending-ack map. Schematica-Plus's existing cooldown/cache
    prevents duplicate clicks, but a multi-step expansion waits for the configured timeout
    between steps. Porting the pending map is the natural next improvement.
  - GT:NH's `renderMissingParts` overlay. Plus relies on FMP's own block renderer for the
    schematic tile; verify the preview before adding an overlay.
  - The Carpenter's Blocks sneak-click fallback.
  - ArchitectureCraft shape printing (present in the `philipxjm` fork and in GT:NH 1.13.4).
  - Remote/server-assisted printer reach for microblocks; the planner uses normal player reach.

## 6. Tower generator export (`view.html`)

The tower generator writes real Forge Multipart microblocks instead of the magenta
`minecraft:stained_glass@2` marker for `micro` cells:

- Each `micro` cell is exported as `ForgeMultipart:block` (GTNH id 230, meta 0).
- A `savedMultipart` tile entity is added at that cell with one `mcr_cnr` part per set bit of
  the 8-bit micro mask.
- Each corner cube is 0.5³ = FMP corner class size 4: NBT `shape = (4 << 4) | fmpCornerIndex`.
  `fmpCornerIndex` maps our mask bit to FMP's `+x<<2 | +y<<0 | +z<<1` corner slot.
- **Default material:** `stairFull`, using FMP's key rule `registryName[_meta]`. The themed
  default is `minecraft:planks_5` (dark oak planks). **Exception (2026-12-13, verified
  in-game via ScreenshotJob): Thaumcraft registers its microblock materials under the
  unlocalised `tile.*` names** (e.g. a thaumium slab item carries
  `mat="tile.blockCosmeticSolid_4"`), so `fmpMaterialKey()` in `view.html` maps
  `Thaumcraft:X` → `tile.X[_meta]`; the registry-name key renders as the pink/black
  missing-material checker. Confirmed rendering in-game (ScreenshotJob test grid):
  `tile.blockCosmeticSolid_1/4` (obsidian tile/thaumium) and `tile.blockWoodenDevice_6/7`
  (greatwood/silverwood — there is no "wooden device" display name; the blocks are the
  greatwood/silverwood planks/arcane ear/bellows/bore/pressure plate set). Not available:
  Botania livingwood micro and warded-glass micro (`tile.blockCosmeticOpaque_2` checker;
  warded glass also needs a nether star + infusion as a full block). Note
  `microblocks.cfg` may be uneditable (multiplayer server), so prefer materials the
  client registers by itself (vanilla, GT metals, Forestry, Ztones, Chisel, Thaumcraft
  `tile.*` cosmetic blocks) over cfg-dependent ones.
- **Per-corner override:** a blueprint may assign a different material to any corner (see
  6.1). A material is a 1-based palette slot, a block name string, or `{name, meta}`.
- A 0xFF mask collapses to the normal full block **only when all eight corners resolve to the
  same material**. A mixed 0xFF cell is exported as eight corner parts.
- Material list: one `ForgeMicroblock:microblock` item per corner part, damage **516**
  (`corner class 2 << 8 | size 4`), NBT `mat=<materialKey>`. The BOM key is
  `ForgeMicroblock:microblock@516#<materialKey>`. The remaining `minecraft:stained_glass@2`
  row is the separate `cableMarker` placeholder.
- Modded materials must be registered in `config/microblocks.cfg`; vanilla
  stone/dirt/planks/log/etc. are registered by Forge Microblocks itself. Ztones is registered.
- **Shape scope:** the model is still the existing 8-corner mask (0.5³ cubes). It does not
  expose FMP face panels/slabs/edges/posts/hollow covers as separate part classes; the exporter
  always emits size-4 `mcr_cnr` parts. The per-corner addition is about **materials**, not new
  FMP part classes. Supporting other FMP shapes would need a per-cell part list instead of a
  single mask byte.

### 6.1 Per-corner arbitrary materials (future blueprints, no UI)

`res.microMaterials` is an optional `Map<cellIndex, Array(8)>`; each entry is `null`
(default `stairFull`) or a material specification. Missing data means the old behavior.
`x, y, z` are the **0-based voxel indices** used by `res.vox` / `res.met`
(`0..W-1`, `0..H-1`, `0..L-1`), not the viewer's centred display coordinates.
`TowerGen.microInBounds(res, x, y, z)` checks the range; out-of-range reads return null and
writes throw.

Corner index = the micro mask bit:

| bit | corner |
| --- | --- |
| 0 | -x, -y, -z |
| 1 | +x, -y, -z |
| 2 | -x, +y, -z |
| 3 | +x, +y, -z |
| 4 | -x, -y, +z |
| 5 | +x, -y, +z |
| 6 | -x, +y, +z |
| 7 | +x, +y, +z |

Blueprint API (all on `TowerGen`):

```js
const res = TowerGen.generate(params);

// one corner: palette slot, name, or {name, meta}
TowerGen.setMicroMaterial(res, x, y, z, 7, { name: 'Ztones:tile.agonBlock', meta: 3 });
TowerGen.setMicroMaterial(res, x, y, z, 0, TowerGen.SLOT_INDEX.stairFull);

// or all eight at once (null = default)
TowerGen.setMicroMaterials(res, x, y, z, [m0, m1, m2, m3, m4, m5, m6, m7]);

// read/normalize
TowerGen.microMaterialAt(res, x, y, z, corner);
TowerGen.microMaterialKeyOf(spec, palette);   // -> 'Ztones:tile.agonBlock_3'
TowerGen.microMaterialView(spec, palette);    // palette-like view for the renderer
```

The page also exposes a programmatic redraw/export hook (no UI):

```js
window.applyMicroMaterials(res => {
  TowerGen.setMicroMaterial(res, x, y, z, 2, { name: 'Ztones:tile.crayBlock', meta: 5 });
});
```

- **Exporter:** each `mcr_cnr` part gets its own `material` string; the BOM counts each
  material separately.
- **Viewer:** `draw3D` splits a micro cell into one group per corner material and draws the
  matching 0.5³ cubes with that material's texture. The default (no `microMaterials`) renders
  exactly as before. The 2D layer view and hover text still show the cell marker; a per-corner
  UI is intentionally not added yet.
- **Backward compatibility:** `stair_generator.js` and `generate_v2.js` are untouched; the
  stair fillers keep the `stairFull` default.
- **Ztones:** registered in GTNH's `microblocks.cfg` (41 registries), present in
  `gtnh_meta.js` / `gtnh_textures.js`; the `Ztones:<registry>[_meta]` keys work directly.

### 6.2 Legal part combinations

The exporter can emit multiple `mcr_cnr` parts in one cell, and Forge Multipart
allows many overlapping combinations. The exact rules (shape byte, corner slots,
`TMicroOcclusion.occlusionTest`, entity collision, 250-part cap, survival
consumption, sneak/control behavior) are in **`MICROBLOCK_LIMITS.md`**. The
reported four-part smooth-quartz/stone block is legal; its large face-diagonal
stone pairs are only legal because they are the same material.

Use `python3 microblock_limits.py` to check a planned part list before putting it
in a blueprint.

For ceiling-star/protruding-corner layouts (flush vs separate-block, gap/z-fight
tradeoffs, and the legal `T/S/P/idx` combination), use
`python3 room/tools/star_fmb.py --json` and see
[`room/fmp_carving_method.md` §7](room/fmp_carving_method.md#7-ceiling-star--protruding-fmp-corner-method-planner-roomtoolsstar_fmbpy).

### Test files

- `/tmp/opencode/test_microblock.schematic` — default stair material, 12 parts.
- `/tmp/opencode/test_microblock_arbitrary.schematic` — mixed Ztones corners, an all-Ztones
  full block, a mixed 0xFF cell, and eight different Ztones materials in one cell.
- Both are copied to the GTNH 2.9.2 instance's `schematics/` folder.
- `node validate_export.js` includes a mixed-material case (Ztones + palette slot + 0xFF
  collapse/mixed).

## 7. Sources

- `GTNewHorizons/Schematica` 1.13.4-GTNH, `client/compat/MicroblockSupport.java`,
  `client/printer/MicroblockPrinter.java` (LGPL-3.0).
- `HackerRouter/Schematica-Plus` 1.0.0-beta.6 (LGPL-3.0), the patched tree.
- `GTNewHorizons/ForgeMultipart` 1.7.18 (`ItemMicroPart`, `MicroblockPlacement`,
  `AdditionPlacement`, `ExpandingPlacement`, `Microblock.pickItem/getDrops`).
- GT:NH wiki, Schematica page (stock printer limitations).
- `philipxjm/Schematica` branch `microblock-printer`; `philipxjm/gtnh-blueprint` README.
