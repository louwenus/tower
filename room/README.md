# Themed rooms — carved tree tower interiors (R=11, floor-to-floor 9, 5-tall rooms)

Standing brief: [`agent.md`](agent.md). Specs (source of truth): [`rooms.json`](rooms.json).
Builder/validator: `node room/build_rooms.js build` (unknown block, missing texture, overlap,
centre-disc/spoke violations, mob-spawn light audit). Renderer: `node room/tools/render_all.js [room] [views…]`.
Real-renderer export: `node room/tools/export_schematics.js` (reuses the tower's `buildSchematic`).

All azimuths are **relative to the stair tunnel mouth** (rel 0°, generator-fixed — not chosen).
The one-colour requirement applies to the **dyed elevators** (purple, every elevator in the tower);
the centre disc material around the elevator varies per room. No-build spokes (2 wide): tunnel,
balcony (if any), service (cable pit + underfloor trapdoor). Every room is mob-spawn-proof by
audit (all spawnable cells ≥ light 8) via ring fixtures + a centre chandelier at (0,5,0)/(0,6,0).

| room | theme | balcony (rel°) | windows (rel°) | cable pit (rel°) | trapdoor | blocks | micro | light min |
|---|---|---|---|---|---|---:|---:|---:|
| [01-astral-observatory](01-astral-observatory/) | Purple-and-white arcane observatory | 150° | 70°, 310° 2×3 | 240° (blockCarpentersDoor) | 240° r6 | 888 | 76 | 9 |
| [02-alchemical-stillroom](02-alchemical-stillroom/) | Steampunk-magic stillroom | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r6 | 865 | 42 | 9 |
| [03-silverwood-conservatory](03-silverwood-conservatory/) | Nature-magic conservatory | 90° | 180°, 315° 2×3 | 225° (blockCarpentersDoor) | 225° r6 | 940 | 39 | 9 |
| [04-eldritch-archive](04-eldritch-archive/) | Dark archive | — | 90°, 300° 2×2 | 200° (blockCarpentersDoor) | 200° r6 | 865 | 5 | 9 |
| [05-thaumium-workshop](05-thaumium-workshop/) | Magic-steampunk workshop | 140° | 70°, 300° 2×3 | 230° (blockCarpentersGarageDoor) | 230° r6 | 889 | 121 | 9 |
| [06-boilerworks-engine-room](06-boilerworks-engine-room/) | Steampunk boiler/engine hall | 180° | 90°, 135° 2×3 | 270° (blockCarpentersGarageDoor) | 270° r6 | 881 | 39 | 9 |
| [07-amber-foundry-hall](07-amber-foundry-hall/) | Thaumcraft amber foundry | — | 120°, 180°, 240° 3×3 | 60° (blockCarpentersDoor) | 60° r6 | 865 | 39 | 9 |
| [08-twilight-lodge](08-twilight-lodge/) | Twilight Forest hunting lodge | 180° | 45°, 270° 2×3 | 90° (blockCarpentersDoor) | 90° r6 | 881 | 39 | 9 |
| [09-nether-relay-antechamber](09-nether-relay-antechamber/) | Sealed Nether relay shell | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r5 | 865 | 42 | 9 |
| [10-mana-glasshouse](10-mana-glasshouse/) | Botania extremely-early glasshouse | 180° | 225°, 270°, 315° 3×4 | 90° (blockCarpentersDoor) | 90° r6 | 881 | 30 | 9 |
| [11-essentia-relay](11-essentia-relay/) | Mixed magic-steampunk | — | 90°, 270° 2×3 | 180° (blockCarpentersGarageDoor) | 180° r6 | 865 | 42 | 9 |

Per room: `plan.json` (block 3D plan + microblock trims + openings), `bill_of_materials.json/.md`,
`metadata.json` (theme, balcony, angles, progression, texture check, lighting audit, integration notes),
`renders/{cutaway,interior,top,detail}.png`, `room.schematic` + `cameras.json` (real-renderer export;
schematic coords/camera conventions documented inside `cameras.json`).

Texture rule: every reg:meta verified against `../gtnh_blocks.js` + `../gtnh_meta.js` icons +
`../gtnh_textures.js`; Carpenters blocks verify via their copied material. Build: **11/11 OK,
0 texture-missing, 0 mob-spawn dark cells** (emissive assumptions in `build_rooms.js` EMISSIVE table).

Round-2 changes: Glowing Amber confirmed fine (advanced research/alchemy); mazestone→Nagastone in 08
(mazestone needs the Labyrinth/Minoshroom tier, past Lich); sea-lamp→glowstone in 10 (no prismarine);
thaumium economised in 01 (Ztones Cray) and 05 (microblock floor skin over arcane bricks);
metal panelling segmented into Chisel bolted pieces (02/06); lit furnaces removed from 06 floors
(facing up is meaningless — glowstone grates instead); silverwood leaves hung below a plain ceiling (03);
rune-segmented floor/ceiling carving (01/04/05/11); new mixed room 11 Essentia Relay.
