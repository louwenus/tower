# Themed rooms — carved tree tower interiors (R=11, floor-to-floor 9, 5-tall rooms)

Standing brief: [`agent.md`](agent.md). Specs (source of truth): [`rooms.json`](rooms.json).
Builder/validator: `node room/build_rooms.js build` (unknown block, missing texture, overlap,
centre-disc/spoke violations, light + spawn-chandelier audit). Renderer: `node room/tools/render_all.js [room] [views…]`.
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
`bill_of_materials.json/.md`, `metadata.json`, `renders/{cutaway,interior,top,detail}.png`,
`room.schematic` + `room-cut.schematic` (SE-quadrant cut, exterior view) +
`room-plan.schematic` (ceiling removed, floorplan view) + `cameras.json`
(real-renderer export; conventions documented inside `cameras.json`).

**In-game renders** (`renders/game-*.png`, via ScreenshotJob + `tools/render_game.py`):
the first batch was shot at night in the `render` world (origin `-411,12,34`, next to the
player at spawn) — interiors are valid and moody, exteriors are dark. Two fixes are already
applied on disk but need a client restart to take effect: (1) six FMP material lines appended
to the instance `config/microblocks.cfg` (backup: `microblocks.cfg.bak-roomtools`) — without a
restart, microblocks in those materials render as pink/black checker; (2) the plan-schematic
floorplan fix (the mod's effective eye sits ~1.6 blocks above the requested y, so a camera just
under the ceiling ends up inside it). To refresh everything: restart the client, set daytime
(`/time set day`, optionally `/gamerule doDaylightCycle false`), keep the window unminimized
near spawn, then run:
`python3 room/tools/render_game.py --origin -411,12,34 --settle 60 --view-settle 20`
(a warm-up build job per room absorbs first-view chunk lag).

Texture rule: every reg:meta verified against `../gtnh_blocks.js` + `../gtnh_meta.js` icons +
`../gtnh_textures.js`; Carpenters blocks verify via their copied material. Build: **11/11 OK,
0 texture-missing, chandelier coverage complete in all rooms**.

Round-2/3 changes: Glowing Amber confirmed fine; mazestone→Nagastone in 08 (mazestone needs the
Labyrinth/Minoshroom tier, past Lich); sea-lamp→glowstone in 10 (no prismarine); thaumium economised
in 01 (Ztones Cray) and 05 (microblock floor skin over arcane bricks); metal panelling segmented
into Chisel bolted pieces (02/06); lit furnaces removed from 06 floors (glowstone grates instead);
silverwood leaves hung below a plain ceiling (03); rune-segmented carving (01/04/05/11);
new mixed room 11 Essentia Relay; densified audit lighting reverted in favour of the plenum chandelier.
