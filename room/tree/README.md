# Tree-stack build REPORT (incremental)

Builder: tree-stack BUILDER CODER subagent. Spec: /tmp modular design (repo: see
DESIGN summary in room/tools/build_tree.js header + room/TREE_STACK.md).
Installed in repo: build script room/tools/build_tree.js, forked generator copies
room/tools/tree_fork/, schematics + renders here in room/tree/. Rebuild from repo
root: `node room/tools/build_tree.js` (regenerates tree*.schematic in room/tree/,
byte-identical). Orchestrator fixes after first render review: neck carpet raised
to world 11 (disc-clear guard added) and bore-mouth arch micros remapped to
registered materials (ARCH_MAT in build_tree.js).

## Status
- [x] Read DESIGN.md, STAIR_PROBE.md, room/TREE_STACK.md, BUILD_PRACTICES.md in full.
- [x] Copied stair_generator.js + generate_v2.js to fork/ (base = current working tree).
- [x] Step 1: fork banded RG(x,z,y) + per-band smoothed rings; unit-check faceOuterAt steps.
- [x] Step 1: extraction run (frozen params, dressing off); assert stairStepCheck 0, N=8.
- [x] Step 2: regenerated doors table + rotation rule outcomes.
- [x] Step 2: doorSquares tangential leg fork + extended bore validator.
- [x] Step 3: merge (entrance / TG shell+stair / rooms rotated / TG priority re-apply / hand bridges).
- [x] Step 4: export tree.schematic via buildSchematic once; validators.
- [x] Step 5: carved-cell report per room.
Deliverables in /tmp/opencode/tree_build/: fork/ (patched stair_generator.js + generate_v2.js),
build_tree.js, tree.schematic, tree-cut.schematic, tree-plan.schematic, REPORT.md.
Provenance/extras: patch_fork.py, patch_fork2.py, probe_fork.js, validate_bore.js,
probe_fork_doors.json, build_log4.txt (final run log; log1-3 are superseded iterations).
Repo files were never written by the builder (only read/copied out); `git status` at finish
shows only the user's pre-existing dirty working tree.
Run: `node /tmp/opencode/tree_build/build_tree.js` from repo root regenerates all three
schematics cleanly (exit 0, BUILD OK).

Fork provenance: patch_fork.py + patch_fork2.py (applied to pristine copies, asserted
replacements), plus two small follow-up edits applied directly to fork/ and noted here:
hoisted rgForDoor function (TDZ fix: doorSquares is called at stair create-time dfPlan
before the tunnel section const), glow RG test switched to room RG (k8 transition band).
probe_fork.js = step-1 unit check; validate_bore.js = extended bore validator (TG vox).

### Step 1 results (probe_fork.js)
- Extraction run: N=8, stairStepCheck {violations:0, transMax:1, maxStep:0.5}, warn [].
  Foot: arm a0=39.48deg (magic arm, same as probe), footOffset +2.62deg -> foot az 42.1deg
  (probe E foot was 47.9deg; shift from R12 neck disc faceR in foot/wig calc, DESIGN SS3.2 risk noted).
- faceOuterAt unit check (azimuths 0/45/90/200deg): band steps track exactly +-1:
  world11 R12 az0=13.88 -> world12 R11 12.88; world27 11.88 -> world28 R12 12.88;
  world36 12.88 -> world37 R11 11.88; world63 az90 12.88 -> world64 R12 13.88;
  world72 12.88 -> world73 R11 11.88; world82 R12 12.88 -> world83 R13 13.88 (staged +2 over
  world81 R11 11.88 -> world83 R13 13.88). Path-station radius medians also step at the same
  boundaries (world27 12.69 -> world28 13.48; world36 14.13 -> world37 13.25; world63 13.95 ->
  world64 14.85; world72 14.13 -> world73 12.81). No fallback needed (DESIGN risk 2 not triggered).

### Step 2 results: regenerated doors, rotations (rule SS3.3), vs DESIGN SS3.2 predictions
| k room (Rroom) | door regen | door pred | tunnel plan | rot chosen | tunnel rotated | residual | r_term | tangential? |
|---|---|---|---|---|---|---|---|---|
| 1 03 R11 | 85.8 | 87.4 | 310 | +180 | 130 | +44.2 | 8 | yes |
| 2 09 R12 | 132.4 | 134.0 | 110 | 0 | 110 | -22.4 | 9 | yes |
| 3 07 R11 | 177.1 | 178.2 | 190 | 0 | 190 | +12.9 | 8 | yes (short) |
| 4 04 R11 | 222.0 | 223.5 | 140 | +90 | 230 | +8.0 | 8 | no (diagonal bore) |
| 5 13 R11 | 267.9 | 269.5 | 270 | 0 | 270 | +2.1 | 8 | no |
| 6 14 R12 | 313.0 | 315.1 | 270 | **0 (FLIP from pred +90)** | 270 | -43.0 | 9 | yes |
| 7 01 R11 | 356.5 | 358.5 | 0 | 0 | 0 | +3.5 | 8 | no |
| 8 10 R13 | 41.8 | 44.1 | 230 | +180 | 50 | +8.2 | 10 | no |
- 03 keeps pred rot +180 but margin is only 1.6deg (rot+90 residual would be -45.8).
- 14 FLIPS to rot 0 (residual -43.0 beats rot+90 +47.0). Updated final azimuths for 14:
  tunnel(sealed)=270, bore=313, balcony=90, windows 45/135/200/315, pit=0, elevator (0,0).
  All other rooms keep predicted rotations; their final azimuths follow DESIGN SS6 with
  door azimuths shifted -1.1..-2.3deg from predictions (bore mouths above).
- Extended bore validator (validate_bore.js, TG vox): OK all floors — radial RG<3 floor solid +
  air rel1-2, tangential RG3 leg floor solid + air rel1-2 (k1 5 tan cells, k2 4, k3 2, k6 5),
  glow only on RG_room<3 segment. Micro tread plugs at outside-face approach cells preserved (counted).

## Fork diff summary (as applied; changed +/- lines vs working-tree base: generate_v2.js 113, stair_generator.js 235)
generate_v2.js:
- Band schedule bandRforY(TG y) relative to y0 (TG rel = world-10): rel<2 R12 (neck flare
  world10-11), rel2-17 R11 (neck12-18 + 03), rel18-26 R12 (09), rel27-53 R11 (07/04/13),
  rel54-62 R12 (14), rel63-71 R11 (01), rel72 R12 (10 transition world82), rel73+ R13 (10 world83+).
- Ring maps precomputed for R=11,12,13 (envelope towerRadius:13 kept for sizing/loops);
  RG(x,z,y) selects band ring; y omitted defaults to y0 band (R12).
- bumpF flare cone term removed (teeth = noise term only, <=+1 after round), per DESIGN SS2.2.
- RG call sites threaded with y where a y context exists (shell loop by layer y, balconyCells by ys,
  cavityPanelSides by y, entrance reservation by y, roof by yRoof, etc.).
- ctx passed to TowerStairs gains roomTunnelDeg (plan tunnel azimuths per k) + roomR per k
  (for tangential connector r_term) + bandRforY.

stair_generator.js:
- Per-band baseRingR/smoothRingR/smoothRingRwide for R=11,12,13 selected by bandR(by) in
  smoothBarkR / smoothBarkRwide; faceOuterAt uses RG(x,z,by) and marches to bandR+8.
- RG call sites threaded with the local band y (station by / door ys / cell y) throughout.
- doorSquares: radial march to r_term+1.5, tangential march along r_term circle to rotated
  tunnel azimuth (only if |residual|>10deg), radial-inward march to RG_room>=3.
  r_term = R_room(k)-3 from ctx. Glow step restricted to RG<3 bore segment.

## Regenerated doors / rotations
(pending extraction run)

## Carved-cell counts (step5 bore/connector/ribbon priority vs room plan, build_log4)
Totals include rel0 floors + rel1-2 bore/corridor air + ribbon/headroom/backing overwrites of
room-plan cells (a room cell counted once per overwriting category pass; glassCarved is a
subset annotation of bore/headroom carves, added to the total by the counter).
| k | total | boreFloor | corridorFloor | boreAir(rel1-2) | corridorAir | ribbon | headroom | backing | glassCarved(subset) |
|---|---|---|---|---|---|---|---|---|---|
| 1 03 | 93 | 14 | 9 | 20 | 0 | 14 | 17 | 7 | 12 |
| 2 09 | 54 | 11 | 5 | 20 | 0 | 9 | 8 | 1 | 0 |
| 3 07 | 32 | 7 | 5 | 13 | 0 | 4 | 3 | 0 | 0 |
| 4 04 | 38 | 10 | 4 | 10 | 0 | 7 | 5 | 2 | 0 |
| 5 13 | 31 | 7 | 3 | 2 | 0 | 5 | 10 | 4 | 0 |
| 6 14 | 77 | 13 | 6 | 28 | 2 | 7 | 9 | 0 | 12 |
| 7 01 | 45 | 7 | 3 | 0 | 0 | 13 | 16 | 6 | 0 |
| 8 10 | 31 | 4 | 4 | 10 | 0 | 8 | 5 | 0 | 0 |
Corridor-ring comparison (room plan cells rel1-2, radius within rTerm+-1.5 of the door<->tunnel
short arc, removedAir): 03: 16 of 18 (DESIGN pred ~12; includes window265 lower glass rel1-2,
12 glass cells — rel3-4 glass transom remains), 09: 12 of 12 (pred ~10, wall/pilaster ring),
07: 6 of 8 (pred 2 jamb cells at plan (-9,0) — both of those cells are in the removed set, plus
4 adjacent jamb cells from the diagonal bore squares), 04: 2/4, 13: 2/2, 14: 24 of 26
(pred ~22 for the rot+90 arc; actual rot0 arc removes a similar count, incl. 12 window315 glass
cells on the radial bore leg — window315 rel3 glass remains), 01: 0/0, 10: 4 of 6.
Functional casualties: carpenter collisions 0 (step5 protection held; no corridor carve hit a
door/hatch/garage cell). Elevator/chandelier cells: none carved (disc/chandelier validators pass).
14 firebox check: firebox mouths at plan az 220/240deg are outside the actual (rot0) corridor arc
270-313deg and untouched; the single RG>=4 corridor-sector plan cell changed is a rel1 floor
bolt-plate micro at (2,65,-6), still present as a bronzeblock microMask. No machinery niche loss.
Branch stub/leaf cells trimmed by step5: k6 2 of 7, k8 1 of 11, all other rooms 0 (DESIGN pred 0;
actual 3 cells total, recorded here).
Room microblocks skipped as floor skins (exporter precedent, micro on own block cell):
03:81, 09:82, 07:105, 04:5, 13:16, 14:8, 01:32, 10:45 (374 total; listed for in-game pass).
Entrance micro floor skins: 0. Micro tread plugs preserved inside bore air carve: 9 cells.

## Palette map
Single merged palette, micro slot pinned at SLOT_INDEX.micro (=36, ForgeMultipart:block).
159 distinct block specs (slots 37..195, first-appearance order in merge order); full numbered
list appended at the end of this file. TG slot remaps by spec (never by index):
bark->Thaumcraft:blockMagicalLog@0; barkAccent->silverwood log@1 in neck band (world<=18),
greatwood log@0 elsewhere (room slices overwrite); neck innerWall->Botania:livingrock@0;
neck floor->Thaumcraft:blockCosmeticSolid@6; neck ceiling->blockCosmeticSolid@11 (only world16);
stairFull (tunnel floors RG<2 + ribbon default corners)->Thaumcraft:blockWoodenDevice@6;
ribbon bark-face corners (TG microMaterials slot numbers translated via slot spec)->log@0;
TG floor in bore footprint (RG>=2)->per-room floorMat (03 livingwood@1, 09 nether_brick@0,
07 Smeltery@4 [patterns floor field], 04 obsidian@0, 13 Botania:stone@5, 14 brickCustom@13,
01 quartz@0, 10 quartz@0); bore backing/panels->per-room stairWall (DESIGN SS7 list verified
against metadata.tunnel.stairWall for all 8 rooms); glow->minecraft:glowstone@0 verbatim.
Carpenter hatch/door vox slots are core SLOT_INDEX values with blockOverrides (exporter
precedent); garage cells carry TE with rotated facing ord; hatch material uses name_meta
unique form when meta>0 (07 bronze hatch). GT pipes (14, 96 cells): TE connections rotated
with room (N4/W16/S8/E32 remapped per quarter turn).
Micro test cells validated against parsed output tiles (V9): TG ribbon cell (8,10,8) mask 0x88
-> 2 mcr_cnr parts tile.blockMagicalLog; room 03 parts cell plan(-2,2,7)->world(2,21,-7) rot180
2 parts shape/id match incl. rotated idx; entrance parts cell (-4,0,-2) 6 parts match.

## Validation results (final run, build_log4.txt, exit 0)
- TG extraction: N=8, stairStepCheck violations=0 (transMax=1, maxStep=0.5).
- V2 bore contract on merged cells: all 8 doors radial+tangential floor solid / air rel1-2
  (micro tread plugs excepted), glow only RG_room<3, connector meets tunnel spoke: PASS.
- V3 elevator disc clear rel1-5 (dist<=3): all 8 rooms (incl. rotated eccentric 03 (-2,+2),
  07 (-3,-1)), entrance (rel1-7), neck (0,10,0) and paired (-2,10,2): PASS.
- V4 chandeliers: present at (0,floorY+8,0) in all 8 slices; entrance relocated (0,9,0) present.
  Audit (hall air cells y1-7 r<=16, Euclidean sphere r16): original (0,10,0) leaves 317 of 4386
  uncovered; relocated (0,9,0) leaves 173 uncovered -> audit FAILS by that criterion, so the
  DESIGN risk-7 fallback was added: ExtraUtilities:chandelier@0 at neck plenum (3,17,0).
- V5 bridge support (26-connectivity component to anchored non-bridge solid): 4846 bridge cells,
  0 unsupported. (Validator definition documented in build_tree.js; canopy link repair below.)
- V6 micro caps: 1992 micro cells, max 9 parts/cell (<250), all part sizes 1..7: PASS.
- V7 texture audit vs GTNH_META (+GTNH_TEXTURES icon presence, room-builder parity incl.
  IC2 TE-model exemption): 159 palette specs + all micro/carpenter materials, 0 failures.
- V8 schematic roundtrip: 54x109x54, nonAir 27855 == occupied count, 2121 tile entities: PASS.
  tree-cut (SE quadrant x>=0,z>=0,y>=1 removed): 20731 nonAir. tree-plan (per-slice rel>=6 and
  y>90 removed): 17631 nonAir. Both parse with correct dims.
- Bounds (world): X[-27..26] Y[-1..107] Z[-27..26] -> schematic 54x109x54, occupied 27855,
  ~50KB gz. Schematic index = world - (-27,-1,-27) for orchestrator install offset.
  (DESIGN estimated ~65 wide; as-specified canopy lobes reach only axis +-27 — see deviations.)
- Bridge cell counts: sealedTunnel 32, boreMouth jambs 32 (+9 foundations), arch 16, studs 16,
  lamps 15/16 (k3 side+1 blocked at all offsets), brackets 13, neckDoor carve 6, jambs 4,
  threshold 3, footPlatform 17 + nosing 3 + teeth 4, collar moss caps 5 (1 fin in foot sector
  excluded), elevators 2, chandelier relocated 1 + fallback 1, carpet 34, collarShelf 212,
  collarTooth 64, ledgeMoss 7, collarLamp 6, boughs stem 39 / leaves 56 / lamps 8,
  canopy leaves 4006 / boughs 945 / glow 5 / lamps 3 / links 4, veins 40 (20 per floor on 03+10).
- TG extraction counts: shell bark/bump 7795, neck discs/walls 828, ribbon micro cells 503,
  tunnel floor cells 136, glow cells 97 (86 applied, 11 lost to room window glass by design),
  backing candidates 175 (58 bore panels + 58 tread bark applied).

## Open issues / deviations
- FMP parts rotation mapping (derived from MICROBLOCK_LIMITS.md + room/tools/check_fmp.py):
  corner idx bits bit0=y+,bit1=z+,bit2=x+; face idx 0=down,1=up,2=north(-z),3=south(+z),4=west(-x),5=east(+x);
  edge idx groups 0=Y-axis(x=bit0,z=bit1),1=Z-axis(x=bit0,y=bit1),2=X-axis(z=bit0,y=bit1).
  Corners-type arrays (TG/exporter mask bits): bit0=x+,bit1=y+,bit2=z+.
  All rotated by repeated +90deg step: (sx,sz)->(-sz,sx).
- 14 lit_furnace/BiblioClock facing fields are inconsistent with their meta (both furnaces meta2,
  intended facings differ). Precedent (room exporter) emits meta verbatim and ignores facing for
  non-carpenter blocks; merge preserves meta, rotates facing field only where functional
  (carpenter TE + GT pipe connection mask). Flagged for orchestrator render check.
- GT pipe connection masks (14, 96 cells) rotate with room: NORTH4<->WEST16 etc under +90deg steps.
- L11 canopy lobe material unspecified in DESIGN SS5 list; assumed greatwood leaves@0 (documented deviation).
- 14 ROTATION FLIP (see Step 2 table): rot 0 chosen by the SS3.3 rule (residual -43.0 vs +47.0
  for pred rot+90). DESIGN SS6 azimuths for 14 superseded: balcony 90 (not 180), windows
  45/135/200/315 (not 135/225/290/45), pit 0 (not 90), tunnel sealed alcove 270 (not 0).
  Bore leg at 313deg punches window315 lower glass (12 glass cells rel1-2 carved; rel3 remains).
- 03 rotation margin is 1.6deg (rot180 residual +44.2 vs rot90 -45.8): any regeneration with a
  different seed/arm could flip it; within this frozen run rot180 is rule-correct.
- Canopy link repair (deviation): ellipsoid thinning severed peripheral lobes from anchored
  components (1216 leaf cells initially unanchored). added 3 greatwood-log link segments
  (4 placed cells, role bridgeCanopyLink) joining nearest anchored neighbours; plus 81 isolated
  leaf cells pruned. Canopy now fully component-anchored; leaf-decay risk addressed.
- Foot platform nosing: outer-row platform cells are microMask top-corner slabs (mask 0xCC,
  surface at platform top height) rather than full blocks with an added micro edge; platform
  cells coinciding with ribbon treads were skipped (ribbon priority kept).
- Bore-mouth jambs gained rel0 foundation cells (9) where the cell below was air, so posts
  actually stand on a floor; jamb placement otherwise per SS7 (no foundation in spec text).
- Collar ledge overwrites bump-tooth leaves/log cells at the shelf ring (placement guard
  skips other room blocks); teeth placed only with a 26-neighbour solid present.
- Ledge/moss counts below spec ideal in places (ledgeMoss 7): moss caps require a solid cell
  directly below at r12.9-13.4, which lower-slice bump rings often lack.
- Bore-mouth lamp missing at k3 side+1 (all tangent offsets 2.0-3.5 blocked by ribbon/glass/
  existing blocks); 15 of 16 mouth lamps placed. Orchestrator may hand-add after render review.
- Bounds 54 wide (X/Z +-27) vs DESIGN rough estimate ~65: the SS5 lobe table as specified
  reaches axis +-27 (L5/L7 centres r21 + radius 6); diagonal extent ~29. Y top 107 (L9 103+4).
- Elevator function NOT tested (orchestrator in-game per instructions): cells placed per SS4
  (entrance (0,0,0) from plan, neck (0,10,0) + paired (-2,10,2) swaps, room elevators rotated
  with plans). Contingency shaft cells from SS4 were NOT placed (baseline only).
- Renders not done by builder (orchestrator): SE ground / NE aerial / orbit / 03+14 cutaways
  still to check visually, esp. connector carved dressing, collar shelves, canopy links.

## Appendix: merged palette slot list (micro slot 36; slots 37-195)
  37 Thaumcraft:blockCosmeticSolid@11
  38 Thaumcraft:blockCosmeticSolid@7
  39 Thaumcraft:blockCosmeticSolid@6
  40 minecraft:quartz_block@1
  41 Thaumcraft:blockCosmeticSolid@4
  42 OpenBlocks:elevator@10
  43 minecraft:carpet@10
  44 Thaumcraft:blockMagicalLog@0
  45 minecraft:mossy_cobblestone@0
  46 gregtech:gt.blockmetal1@15
  47 minecraft:stained_glass@10
  48 Thaumcraft:blockMetalDevice@7
  49 Thaumcraft:blockCosmeticSlabStone@0
  50 Thaumcraft:blockCosmeticSlabWood@0
  51 Thaumcraft:blockJar@0
  52 Thaumcraft:blockMagicalLog@1
  53 Thaumcraft:blockStairsArcaneStone@3
  54 Thaumcraft:blockStairsArcaneStone@1
  55 minecraft:stonebrick@0
  56 Thaumcraft:blockCosmeticSolid@15
  57 Thaumcraft:blockCrystal@5
  58 minecraft:wool@10
  59 Thaumcraft:blockMetalDevice@8
  60 Thaumcraft:blockCrystal@4
  61 Thaumcraft:blockJar@2
  62 Thaumcraft:blockCandle@0
  63 minecraft:enchanting_table@0
  64 minecraft:bookshelf@0
  65 Thaumcraft:blockCrystal@0
  66 Thaumcraft:blockCrystal@2
  67 Thaumcraft:blockCrystal@1
  68 Thaumcraft:blockCrystal@3
  69 EnderIO:blockFusedQuartz@1
  70 minecraft:iron_bars@0
  71 Thaumcraft:blockMagicalLog@2
  72 Thaumcraft:blockMagicalLeaves@0
  73 Thaumcraft:blockMagicalLeaves@1
  74 Thaumcraft:blockWoodenDevice@6
  75 ExtraUtilities:chandelier@0
  76 Thaumcraft:blockWoodenDevice@7
  77 Botania:livingrock@0
  78 Botania:livingwood@3
  79 Botania:livingwood@0
  80 minecraft:leaves@0
  81 minecraft:nether_brick@0
  82 Thaumcraft:blockCosmeticSolid@1
  83 TConstruct:Smeltery@2
  84 chisel:bronzeblock@5
  85 chisel:obsidian@6
  86 gregtech:gt.blockgranites@0
  87 minecraft:obsidian@0
  88 Botania:stone@5
  89 gregtech:gt.blockcasings2@0
  90 gregtech:gt.blockcasings@10
  91 minecraft:planks@5
  92 Railcraft:cube@8
  93 gregtech:gt.blockcasings@1
  94 chisel:iron_block@5
  95 chisel:iron_block@6
  96 minecraft:quartz_block@0
  97 Ztones:tile.crayBlock@9
  98 Botania:livingwood@1
  99 TConstruct:Smeltery@4
  100 chisel:brickCustom@13
  101 Botania:livingrock@1
  102 Botania:livingwood@5
  103 Botania:livingrock@2
  104 minecraft:dirt@0
  105 minecraft:glowstone@0
  106 chisel:silverwood_planks@5
  107 chisel:netherrack@2
  108 etfuturum:red_netherbrick@0
  109 chisel:nether_brick@9
  110 etfuturum:red_netherbrick@2
  111 CarpentersBlocks:blockCarpentersGarageDoor@0
  112 chisel:nether_brick@4
  113 etfuturum:magma@0
  114 Ztones:tile.glaxx@8
  115 Thaumcraft:blockCandle@14
  116 etfuturum:red_netherbrick@1
  117 chisel:netherrack@1
  118 etfuturum:smooth_quartz@0
  119 chisel:netherrack@9
  120 etfuturum:chain@0
  121 TConstruct:Smeltery@9
  122 TConstruct:Smeltery@6
  123 Thaumcraft:blockCustomOre@7
  124 Thaumcraft:blockCosmeticOpaque@0
  125 Automagy:blockTranslucent@0
  126 BiomesOPlenty:gemOre@15
  127 TConstruct:Smeltery@7
  128 gregtech:gt.blockgem1@1
  129 TConstruct:SearedBlock@2
  130 Thaumcraft:blockMetalDevice@0
  131 TConstruct:Smeltery@5
  132 TConstruct:GlassBlock.StainedClear@4
  133 TConstruct:Smeltery@10
  134 Thaumcraft:blockCosmeticSolid@12
  135 Ztones:tile.crayBlock@10
  136 gregtech:gt.blockgranites@1
  137 chisel:obsidian@12
  138 Natura:Natura.bookshelf@11
  139 Automagy:blockBookshelfEnchanted@0
  140 chisel:hempcrete@10
  141 Natura:Natura.bookshelf@8
  142 chisel:hardened_clay_black@10
  143 thaumicbases:voidBlock@0
  144 chisel:obsidian@7
  145 gregtech:gt.blockmetal6@13
  146 gregtech:gt.blockcasings@3
  147 gregtech:gt.blockcasings2@11
  148 IC2:blockElectric@7
  149 IC2:blockElectric@4
  150 gregtech:gt.blockcasings@2
  151 gregtech:gt.blockcasings2@3
  152 gregtech:gt.blockcasings2@7
  153 gregtech:gt.blocktintedglass@1
  154 gregtech:gt.blockcasings2@6
  155 minecraft:lit_redstone_lamp@0
  156 minecraft:redstone_block@0
  157 chisel:laboratoryblock@11
  158 minecraft:redstone_lamp@0
  159 gregtech:gt.blockcasings2@13
  160 gregtech:gt.block.longdistancepipe@1
  161 gregtech:gt.blockcasings3@10
  162 chisel:brickCustom@9
  163 gregtech:gt.blockcasings4@15
  164 minecraft:lit_furnace@2
  165 gregtech:gt.blockcasings3@13
  166 gregtech:gt.blockcasings2@12
  167 gregtech:gt.blockcasings2@2
  168 chisel:copperblock@5
  169 Forestry:engine@4
  170 Railcraft:anvil@0
  171 Forestry:engine@2
  172 chisel:brickCustom@5
  173 gregtech:gt.blocktintedglass@4
  174 gregtech:gt.blockmachines@6
  175 minecraft:coal_block@0
  176 Railcraft:lantern.metal@5
  177 BiblioCraft:BiblioClock@6
  178 gregtech:gt.blockmachines@5
  179 Railcraft:lantern.metal@2
  180 etfuturum:amethyst_block@0
  181 Ztones:tile.agonBlock@7
  182 etfuturum:amethyst_cluster_2@6
  183 Botania:quartzTypeMana@0
  184 Botania:manaGlass@0
  185 Botania:petalBlock@13
  186 Botania:livingwood1Slab@8
  187 minecraft:flower_pot@0
  188 Botania:livingwood1Slab@0
  189 Botania:shinyFlower@9
  190 Botania:shinyFlower@3
  191 Botania:livingwood0Slab@0
  192 minecraft:quartz_block@2
  193 Botania:livingwood0Slab@8
  194 Botania:blazeBlock@0
  195 minecraft:lapis_block@0

## Post-build fix: transfer elevators (2026-12-16)
User verified in-game: OpenBlocks elevators link STRICTLY same-column (through ≤4
solid blocks). Eccentric jogs 03→09, 09→07, 07→04 therefore need aligned transfers
in the lower floor at the destination column (bridgeTransferElevator in
tools/build_tree.js): (0,19,0) in 03 replacing centreDisc, (-3,28,-1) in 09
replacing one hexagram carving micro, (0,37,0) in 07 replacing the casting-pool
core block. Neck→03 pair (0,10,0)/(-2,10,2) already aligned. All other hops are
column (0,0) with ≤2 solids between (ceiling+floor).
