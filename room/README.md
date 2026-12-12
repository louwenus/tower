# Themed rooms — carved tree tower interiors (R=11, floor-to-floor 9, 5-tall rooms)

Standing brief: [`agent.md`](agent.md). Specs (source of truth): [`rooms.json`](rooms.json).
Builder/validator: `node room/build_rooms.js build` (fails on unknown block, missing texture,
overlap, centre-disc/spoke violations). Renderer: `node room/tools/render_all.js [room] [views…]`.

All azimuths are **relative to the stair tunnel mouth** (rel 0°, generator-fixed — not chosen).
Centre disc (dist ≤ 3, 29 cells) is purple Thaumium in every room with the OpenBlocks elevator at (0,0,0);
no-build spokes (2 wide) for tunnel, balcony (if any) and service (cable pit + underfloor trapdoor).

| room | theme | balcony (rel°) | windows (rel°) | cable pit (rel°) | trapdoor | blocks | micro |
|---|---|---|---|---|---|---:|---:|
| [01-astral-observatory](01-astral-observatory/) | Purple-and-white arcane observatory | 150° | 70°, 310° 2×3 | 240° (blockCarpentersDoor) | 240° r6 | 887 | 76 |
| [02-alchemical-stillroom](02-alchemical-stillroom/) | Steampunk-magic stillroom | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r6 | 864 | 42 |
| [03-silverwood-conservatory](03-silverwood-conservatory/) | Nature-magic conservatory | 90° | 180°, 315° 2×3 | 225° (blockCarpentersDoor) | 225° r6 | 880 | 39 |
| [04-eldritch-archive](04-eldritch-archive/) | Dark archive | — | 90°, 300° 2×2 | 200° (blockCarpentersDoor) | 200° r6 | 864 | 5 |
| [05-thaumium-workshop](05-thaumium-workshop/) | Magic-steampunk workshop | 140° | 70°, 300° 2×3 | 230° (blockCarpentersGarageDoor) | 230° r6 | 888 | 41 |
| [06-boilerworks-engine-room](06-boilerworks-engine-room/) | Steampunk boiler/engine hall | 180° | 90°, 135° 2×3 | 270° (blockCarpentersGarageDoor) | 270° r6 | 880 | 39 |
| [07-amber-foundry-hall](07-amber-foundry-hall/) | Thaumcraft amber foundry | — | 120°, 180°, 240° 3×3 | 60° (blockCarpentersDoor) | 60° r6 | 864 | 39 |
| [08-twilight-lodge](08-twilight-lodge/) | Twilight Forest hunting lodge | 180° | 45°, 270° 2×3 | 90° (blockCarpentersDoor) | 90° r6 | 880 | 39 |
| [09-nether-relay-antechamber](09-nether-relay-antechamber/) | Sealed Nether relay shell | — | 90°, 270° 2×2 | 180° (blockCarpentersGarageDoor) | 180° r5 | 864 | 42 |
| [10-mana-glasshouse](10-mana-glasshouse/) | Botania extremely-early glasshouse | 180° | 225°, 270°, 315° 3×4 | 90° (blockCarpentersDoor) | 90° r6 | 880 | 30 |

Per room: `plan.json` (block 3D plan + microblock trims + openings), `bill_of_materials.json/.md`,
`metadata.json` (theme, balcony, angles, progression pushes, texture check, integration notes),
`renders/{orbit,interior,top,detail}.png`.

Texture rule: every reg:meta is verified against `../gtnh_blocks.js` + `../gtnh_meta.js` icons +
`../gtnh_textures.js`; Carpenters blocks verify via their copied material (placeholder icon in dump).
Build currently: **10/10 OK, 0 texture-missing** (3 width-1 pit voxelisation fallbacks noted in metadata warnings).

Progression pushes are flagged per room in `metadata.json` (`progression.pushes`), notably:
07 Automagy Glowing Amber (fallback: Amber Block + Arcane Lamps), 08 mazestone (mid-TF),
10 managlass/sea-lamp beyond strictly-extremely-early Botania, thaumium/bronze full-block costs in 01/02/05/06.
