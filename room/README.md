# Themed rooms — carved tree tower interiors (R=11, floor-to-floor 9, 5-tall rooms)

Standing brief: [`agent.md`](agent.md). Build craft: [`../BUILD_PRACTICES.md`](../BUILD_PRACTICES.md). Specs (source of truth): per-room `room/<id>/spec.json` + tower palette `room/tower.json` (the old merged `rooms.json` is archived at `archive/rooms_merged_pre_split_2026-12-16.json`).
Builder/validator: `node room/build_rooms.js build [room-id]` (unknown block, missing texture, overlap,
centre-disc/spoke violations, light + spawn-chandelier audit). Renderer: `node room/tools/render_all.js [room] [views…]`.

Tree pipeline (rooms, stairs and exterior shell are independent): `room/tools/stack.json` sets the bottom→top order; `node room/tools/build_stairs.js` builds `room/tree/stairs.json` with the forked Tower generator; `node room/tools/build_tree.js` combines stairs + each separate `room/<id>/plan.json` + `room/tools/exterior_shell.json` into `room/tree/tree*.schematic`. Room plans contain interior + balcony only — all exterior non-balcony per-room features were removed; the unified exterior bark shell lives in `exterior_shell.json`/`build_tree.js`. See [`TREE_STACK.md`](TREE_STACK.md) and [`tree/README.md`](tree/README.md).
Real-renderer export: `node room/tools/export_schematics.js` (reuses the tower's `buildSchematic`).

All azimuths are **relative to the stair tunnel mouth** (rel 0°, generator-fixed — not chosen).
The one-colour requirement applies to the **dyed elevators** (purple, every elevator in the tower);
the centre disc material around the elevator varies per room. No-build spokes (2 wide): tunnel,
balcony (if any), service (cable pit + underfloor trapdoor). Spawn-proofing is by an Extra Utilities
**chandelier hidden in the plenum at (0,8,0)** (16-block radius) — room lighting is aesthetic,
intentionally dark rooms included (audit in each `metadata.json`: max dist 10.6 < 16, covered).

| room | theme | balcony (rel°) | windows (rel°) | cable pit (rel°) | trapdoor | blocks | micro | min spawn light* |
|---|---|---|---|---|---|---:|---:|---:|
| [01-astral-observatory](01-astral-observatory/) | Purple-and-white arcane observatory | 150° | 70°, 310° 2×3 | 240° (blockCarpentersDoor) | 240° r6 | 888 | 76 | 4 |
| [02-alchemical-stillroom](02-alchemical-stillroom/) | Steampunk-magic stillroom | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r6 | 865 | 42 | 0 |
| [03-silverwood-conservatory](03-silverwood-conservatory/) | Nature-magic conservatory | 90° | 180°, 315° 2×3 | 225° (blockCarpentersDoor) | 225° r6 | 940 | 39 | 1 |
| [04-eldritch-archive](04-eldritch-archive/) | Dark archive | — | 90°, 300° 2×2 | 200° (blockCarpentersDoor) | 200° r6 | 865 | 5 | 1 |
| [05-thaumium-workshop](05-thaumium-workshop/) | Magic-steampunk workshop | 140° | 70°, 300° 2×3 | 230° (blockCarpentersGarageDoor) | 230° r6 | 889 | 121 | 3 |
| [06-boilerworks-engine-room](06-boilerworks-engine-room/) | Steampunk boiler/engine hall | 180° | 90°, 135° 2×3 | 270° (blockCarpentersGarageDoor) | 270° r6 | 881 | 39 | 3 |
| [07-amber-foundry-hall](07-amber-foundry-hall/) | Thaumcraft amber foundry | — | 120°, 180°, 240° 3×3 | 60° (blockCarpentersDoor) | 60° r6 | 865 | 39 | 3 |
| [08-twilight-lodge](08-twilight-lodge/) | Twilight Forest hunting lodge | 180° | 45°, 270° 2×3 | 90° (blockCarpentersDoor) | 90° r6 | 881 | 39 | 4 |
| [09-nether-relay-antechamber](09-nether-relay-antechamber/) | Sealed Nether relay shell | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r5 | 865 | 42 | 3 |
| [10-mana-glasshouse](10-mana-glasshouse/) | Botania extremely-early glasshouse | 180° | 225°, 270°, 315° 3×4 | 90° (blockCarpentersDoor) | 90° r6 | 881 | 30 | 3 |
| [11-essentia-relay](11-essentia-relay/) | Mixed magic-steampunk | — | 90°, 270° 2×3 | 180° (blockCarpentersGarageDoor) | 180° r6 | 865 | 42 | 1 |

* informational darkness level only — spawn-proofing is the plenum chandelier, not light ≥ 8.

Per room: `plan.json` (block 3D plan + microblock trims + openings, incl. plenum chandelier at y8),
`bill_of_materials.json/.md`, `metadata.json`, `renders/game-{exterior,interior,floorplan,ceiling,detail}.png`,
`room.schematic` + `room-cut.schematic` (SE-quadrant cut, exterior view) +
`room-plan.schematic` (ceiling removed, floorplan view) + `cameras.json`
(real-renderer export; conventions documented inside `cameras.json`).

**In-game renders** (`renders/game-*.png`, via ScreenshotJob + `tools/render_game.py`):
interior/detail/floorplan views are verified clean in-game (0 missing-material checker).
Microblock materials must be ones the client actually registers — `microblocks.cfg` is
**not** editable in the multiplayer setup, so this is solved by material/key choice, not
config: Thaumcraft microblocks export with `tile.*` material keys (fixed in the tower
exporter's `fmpMaterialKey`), and Botania livingwood / warded-glass micro were swapped for
registered equivalents (Forestry bronze, Chisel copper, obsidian tile). Remaining known
unregistered: Thaumcraft wooden-device micro (not used in rooms). The mod's effective eye
sits ~1.6 blocks above the requested y (floorplan uses the plan-cut schematic from above
for this reason), and each room job is preceded by a warm-up build to absorb first-view
chunk lag. Exterior/ceiling shots in the current batch were taken at night — to refresh
them in daylight: `/time set day` (optionally `/gamerule doDaylightCycle false`), window
unminimized near spawn, then:
`python3 room/tools/render_game.py --origin -411,2,34`

**Gallery:** `python3 room/tools/build_gallery.py` regenerates `index.html` (interior-card
grid → per-room all-pictures + facts page). `room/tools/sync_rooms.sh` tar-syncs the whole
`room/` tree to vm.mwaaa.fr:/data/www/rooms — live at https://vm.mwaaa.fr/rooms/
(mod ≥1.0.5 waits for builds and teleports safely, so no settle/warm-up workarounds;
origin y=2 keeps the build at platform level).

The pitch≥80 camera drift from mod 1.0.7 is fixed in 1.0.8 (verified: all 11 rooms'
ceiling/floorplan renders centred). `renders/` contains only the current in-game
`game-*.png` set (55 shots); the three.js renderer remains in `tools/` for plan-checks
but its PNGs are no longer kept.

GT pipes: add cells as `customCells: [{x,y,z, pipe:{id|name|material,kind,size, connections|sides|facing}}]`.
`build_rooms.js` resolves the pipe against `../gtnh_pipes.js`, sets block meta
`getTileEntityBaseType()` (4..11), auto-computes the `mConnections` bitmask from adjacent
same-kind pipes / `gt.blockmachines` machines (or uses the explicit mask) and records
`pipe.sides`. A non-pipe cell can opt into auto-connection with `pipeConnect: true` (for
tanks/endpoints that are not `gt.blockmachines`). `export_schematics.js` writes the `BaseMetaPipeEntity` tile NBT. The active renderer
(ScreenshotJob) loads that NBT directly. The `../Schematica-GTNH` pipe-printer
coremod is installed again for rooms with GT pipes during design; it only matters
for a Schematica survival print. A pipe's facing is `mConnections`; there is no
separate `mFacing`.

FMP star/ceiling accents: plan with `python3 room/tools/star_fmb.py --json` (flush
same-block bottom-corner vs non-flush separate-block top-corner tradeoff), verify
with `python3 room/tools/check_fmp.py`, then export/render via the normal
`export_schematics.js` + ScreenshotJob pipeline. Method details:
[`fmp_carving_method.md` §7](fmp_carving_method.md#7-ceiling-star--protruding-fmp-corner-method-planner-roomtoolsstar_fmbpy).

Texture rule: every reg:meta verified against `../gtnh_blocks.js` + `../gtnh_meta.js` icons +
`../gtnh_textures.js`; Carpenters blocks verify via their copied material. Build: **11/11 OK,
0 texture-missing, chandelier coverage complete in all rooms**.

Round-2/3 changes: Glowing Amber confirmed fine; mazestone→Nagastone in 08 (mazestone needs the
Labyrinth/Minoshroom tier, past Lich); sea-lamp→glowstone in 10 (no prismarine); thaumium economised
in 01 (Ztones Cray) and 05 (microblock floor skin over arcane bricks); metal panelling segmented
into Chisel bolted pieces (02/06); lit furnaces removed from 06 floors (glowstone grates instead);
silverwood leaves hung below a plain ceiling (03); rune-segmented carving (01/04/05/11);
new mixed room 11 Essentia Relay; densified audit lighting reverted in favour of the plenum chandelier.

Entrance halls (entrance-A Root Cathedral, entrance-B merged Arcane Atrium): user decision —
the merged large entrance (B) is picked, and it does NOT need to fit the generator trunk:
it serves as a standalone player base with arbitrarily decided dimensions (Ø39, 12 high).
No generator integration constraints apply to entrance-B.
