# Room design — standing instruction (committed for later referral)

Source: user request, 2026-12-12. This file is the durable brief for all work under
`room/`. If a later request conflicts with this file, ask before deviating.

## Project context

- The project generates a **carved tree base / magic tree tower** (see `../agent.md`,
  `../generate_v2.js`, `../stair_generator.js`). Rooms are the interiors of that
  trunk, one themed room per floor.
- **5-block-tall rooms, floor-to-floor height = 9** (5 usable + 1 ceiling layer +
  2 plenum layers + the floor block itself — see Geometry below).
- **Trunk outer radius = 11** (verify against the produced shape: `view.html`
  default `towerRadius: 11`; ring map in `generate_v2.js` §4).

## What to design per room (user chooses / does NOT choose)

The designer **chooses**:

- the ceiling (material + pattern on the ceiling layer),
- the floor (material + pattern),
- window placement & blocks (count, size, glass, frame),
- the wall (inner-wall ring material(s) + bands/trim/pilasters),
- the **underfloor cable position & look** — a Carpenter's trapdoor/hatch flush in
  the floor dropping into the plenum below,
- the **wall cable pit access position** — a Carpenter's door or garage door in the
  inner wall opening into the cable cavity (RG1),
- the **balcony access position + passage look**, or explicitly **no balcony access**,
- lighting (blocks + placement),
- the wall block used for the stair bore lining/jambs (see below).

The designer does **NOT** choose:

- the **stairs bore position**. The exterior stair tunnel mouth is fixed by the
  tower generator (`stair_generator.js`, per floor). Rooms only choose the tunnel's
  lining material. Therefore **all azimuths in a room spec are relative to the
  tunnel mouth** (rel 0° = tunnel; `atan2(z,x)` convention: 0° = +X/east, 90° = +Z),
  and the room is rotated by the generator's door angle when placed on a floor.

## Themes, planting rules, progression

- Set of themed rooms, **magic and/or steampunk**. First batch: **10 rooms**
  (5 magic-leaning, 5 steampunk-leaning).
- Encouraged: **Ztones blocks/textures** and **Forge microblocks** (as materials for
  trim; microblock parts are specified in the plan, see `../MICROBLOCKS.md`).
- Other blocks should be relatively common, or important to the design. If unsure
  whether a block is obtainable, **ask the user**. Working progression assumption:
  **late MV** (GregTech), **early Thaumcraft** (may push a bit if needed — flag it),
  access to the **Nether** and the **Twilight Forest**, **extremely early Botania**
  if needed (flag anything beyond livingwood/livingrock level).
- Rooms are destined to be filled with not-yet-defined things. The design must stay
  **pretty with and without contents** (finished-empty architecture + lighting).
- The room centre (with the elevator) and a **few blocks' radius** around it stay
  free, along with the access to the balcony. Any additional no-build zone to stay
  pretty must be **thin & radial** (a 2-wide spoke), leaving large space fillable.
- **One accent colour for the whole build** around the centre/elevator: choose
  PURPLE, black, or white (this batch: **purple** — `Thaumcraft:blockCosmeticSolid@4`
  Thaumium Block disc, muted purple + `OpenBlocks:elevator@0`; same in every room.
  Purple Terracotta, Purple Wool and Ztones Cray@10 were tried first and rejected
  on renders: they read salmon-pink, vivid magenta and pink respectively.)

## Deliverables (per room)

Each room is a **folder in `./room`** (i.e. `room/<NN>-<slug>/`) containing:

1. **Block 3D plan** — `plan.json`: every non-air cell `{x,y,z,reg,meta,role}` in
   local coordinates (origin = elevator cell, y0 = floor surface block layer),
   plus microblock trim entries and opening descriptors. Carpenters blocks carry
   their copied `material` (their texture is the material's, stored in TE NBT).
2. **Bill of material** — `bill_of_materials.json` + `.md` (counts + 64-stacks,
   aggregated from the plan; carpenter materials listed separately).
3. **Constraints & metadata** — `metadata.json` (theme, balcony yes/no, all relative
   angles, progression tier, texture-verification result, no-build zones,
   integration notes for the tower generator).
4. **A few renderings** — `renders/*.png` (orbit exterior, interior, top/cutaway,
   detail of balcony or windows), produced by `tools/render_room.html`.

10 room ideas to begin with (this batch): 01 Astral Observatory, 02 Alchemical
Stillroom, 03 Silverwood Conservatory, 04 Eldritch Archive, 05 Thaumium Workshop,
06 Boilerworks Engine Room, 07 Amber Foundry Hall, 08 Twilight Lodge,
09 Nether Relay Antechamber, 10 Mana Glasshouse.

## Process constraints

- **Textures must be available.** Every proposed `registry:meta` must exist in
  `../gtnh_blocks.js` and its texture icon (per `../gtnh_meta.js` `icons[meta]`)
  must be present in `../gtnh_textures.js` (`GTNH_TEXTURES` → `GTNH_TEXTURE_DATA`).
  The builder enforces this and fails the build on a missing texture.
  Exception: `CarpentersBlocks:*` show a placeholder icon in the dump because they
  copy a material block's texture in-game; verify the *material*, and mark
  `textureViaMaterial: true`.
- **If some texture/geometry is genuinely missing (e.g. a Ztones texture, or
  Carpenter's geometry not represented), complain and pause** — the user will get
  the missing assets. Do not silently substitute dull fallbacks for a designed block.
- For code tasks (adapting/using the renderer, building tools), a suitable
  sub-agent may be used. For room detailed setup, sub-agents are encouraged:
  the orchestrator comes up with specific themes to explore and builds the tools;
  sub-agents return verified material/geometry proposals per room.
- Keep the main tower generator (`generate_v2.js` / `stair_generator.js`) untouched
  by room work; rooms are templates to be integrated later (rotation = generator
  door angle per floor; generator slots remapped per floor from the room spec).

## Geometry reference (derived from the produced tower, R=11, S=9, plenum 2)

Local room coordinates: `x,z ∈ [-8..8]` interior, y per floor slice:

| y | layer |
|---|---|
| 0 | floor surface block (RG≥3 floor pattern; RG2 = wall base; RG≤2 along openings = thresholds) |
| 1..5 | usable room air (5 tall); RG2 = inner wall pattern, RG1 = cable cavity (air), RG0 = bark |
| 6 | ceiling block (pattern visible from below) |
| 7..8 | plenum above (not part of the room plan) |
| −1..−2 | plenum below this floor (trapdoor drops into it; not in plan) |

Ring map (BFS from trunk disc `(R+0.5)²` as in `generate_v2.js` §4):
RG0 outer bark (88 cells/layer), RG1 cable cavity (80), RG2 inner wall (72),
RG≥3 interior (181 cells/layer). Openings (tunnel/balcony/windows) punch RG0..RG2;
the cable pit punches RG2 only (RG0 bark stays, RG1 cavity is the pit).
Keep-clear centre disc: Euclidean `dist ≤ 3` (29 cells) — floor disc is purple
accent, `(0,0,0)` is the elevator block, no blocks at y1..y5 inside it.
No-build spokes (2 cells wide, y1..y5, RG≥3): tunnel spoke (mandatory), balcony
spoke (if balcony), service spoke (pit door + underfloor trapdoor aligned).
