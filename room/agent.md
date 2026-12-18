# Room design — standing instruction (committed for later referral)

Source: user request, 2026-12-12. This file is the durable brief for all work under
`room/`. If a later request conflicts with this file, ask before deviating.
Build craft guidance (FMB-first sculpting & smooth curves, human-scale functional detail,
creative-cost palette freedom): see [`../BUILD_PRACTICES.md`](../BUILD_PRACTICES.md).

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
  **Update (2026-12-12, round 2):** the user is **advanced in Thaumcraft research
  with a good alchemy setup** — Glowing Amber etc. are fine. What is lacking:
  **anything requiring infusion, or large vis cost** (thaumium is expensive per
  block; economise with Ztones equivalents or microblock-cover skins), **prismarine
  access** (no Sea Lanterns), and **mazestone** (Labyrinth/Minoshroom tier — one
  boss past the Lich; Naga-zone Nagastone is available instead). Managlass is fine.
- Rooms are destined to be filled with not-yet-defined things. The design must stay
  **pretty with and without contents** (finished-empty architecture + lighting).
- The room centre (with the elevator) and a **few blocks' radius** around it stay
  free, along with the access to the balcony. Any additional no-build zone to stay
  pretty must be **thin & radial** (a 2-wide spoke), leaving large space fillable.
- **One accent colour for the whole build = the dyed elevators.** The required
  OpenBlocks elevator block can be dyed in-game; dye **every** elevator in the
  tower the SAME colour (this batch: **purple**). The disc/floor *around* the
  elevator may vary per room at will (`spec.discMat` per room). Note: the current
  three.js viewer does not handle in-game light/saturation — colours (e.g. purple
  vs pink) are judged provisionally until the real-Minecraft renderer lands;
  don't reject materials on render saturation alone.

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
4. **A few renderings** — `renders/*.png` (**cutaway** exterior with the SE quadrant
   removed so the interior shows — a plain orbit view is just bark — interior,
   top, detail of balcony or windows), produced by `tools/render_room.html`.
5. **Real-renderer export** — `room.schematic` + `cameras.json` (camera position/
   target/yaw/pitch relative to the schematic, per view), produced by
   `tools/export_schematics.js`, which **reuses the tower's own `buildSchematic`**
   (`view.html` core) instead of duplicating export code, so fixes land in one place.
   Microblock covers on air cells export as FMP corner parts; floor-skin covers and
   Carpenter materials/facings are listed as overrides in `cameras.json` pending
   in-game refinement of the exact method.

11 room ideas (this batch): 01 Astral Observatory, 02 Alchemical Stillroom,
03 Silverwood Conservatory, 04 Eldritch Archive, 05 Thaumium Workshop,
06 Boilerworks Engine Room, 07 Amber Foundry Hall, 08 Twilight Lodge,
09 Nether Relay Antechamber, 10 Mana Glasshouse, 11 Essentia Relay (mixed
magic+steampunk, shell for a Thaumcraft essentia setup).

## Design rules learned (round 2)

- **Mob-spawn-proofing by chandelier, not by light level.** Every room hides an
  **Extra Utilities chandelier** (`ExtraUtilities:chandelier`, a magical block
  preventing monster spawns in a 16-block radius) in the **plenum at (0,8,0)**,
  under the next floor. It needs no visible light through the ceiling. Room
  lighting is therefore purely aesthetic — **intentionally dark rooms are fine**
  (e.g. 04 Eldritch Archive). The builder audits chandelier coverage
  (`metadata.lightingAudit.chandelier`: max spawnable distance ≈10.6 < 16 = covered)
  and still reports light levels as darkness information only.
- **Continuous metal panels look bad side by side.** Use segmented pieces instead:
  Chisel bolted metal variants (`chisel:copperblock@5`, `chisel:bronzeblock@5`,
  `chisel:iron_block@6` rivets) in segmented bands/rings over a contrasting backing,
  or metal only as trim/pilasters/microblock pieces between stone/wood fields.
- **Expensive full-block materials** (thaumium, brass, bronze): substitute Ztones
  colour-equivalents for large fields, and/or skin cheap blocks with microblock
  covers (2/8 plates ≈ ¼ material per cell; a cover lives in the air cell above/
  beside the host block — never in the host's own cell).
- **Leaves can't be microblock-sliced** and are partly see-through: put leaf
  canopies one block *below* a plain ceiling instead of in it.
- Magical rooms should carry **rune-like carving** (segmented glyph rings/ticks in
  floor and ceiling patterns), not just plain rings/checkers.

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

## Tree integration / exterior ownership (2026-12-16)

Rooms are authored as separate `room/<id>/spec.json` + generated `plan.json` files.
Per-room exterior non-balcony features (bark shell, bark bumps/leaf patches, branch
stubs, stair portal, bark-depth opening frames) are removed from room plans; only
interior + balcony cells stay. The unified tree exterior bark shell (smoothing,
material/accent, override of room bark) lives in `room/tools/exterior_shell.json`
and is applied by `room/tools/build_tree.js`. The stair helix/tunnels are built
first by `room/tools/build_stairs.js` (`room/tree/stairs.json`) from the stack
order in `room/tools/stack.json`. Eccentric-elevator rooms are shifted as whole
rooms so every elevator sits on the single world column (0,0); this sway is
intended. Full tree rebuild: `node room/build_rooms.js build && node room/tools/build_stairs.js && node room/tools/build_tree.js`.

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
Keep-clear centre disc: Euclidean `dist ≤ 3` (29 cells) — floor disc material
varies per room, `(0,0,0)` is the (purple-dyed) elevator block, no blocks at
y1..y5 inside it. (The spawn chandelier sits in the plenum at (0,8,0), outside
the room slice y0..y6.)
No-build spokes (2 cells wide, y1..y5, RG≥3): tunnel spoke (mandatory), balcony
spoke (if balcony), service spoke (pit door + underfloor trapdoor aligned).
