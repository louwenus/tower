# Tree stack — entrance + 8 rooms (rebuilt 2026-12-16)

## Pipeline (independent pieces, easy per-room / per-shell / per-stack edits)

1. **Rooms are separate files.** Each room folder is self-contained:
   `room/<id>/spec.json` (room design source, independently editable by a separate
   agent), `room/<id>/plan.json` (generated interior + balcony plan read by the tree
   combiner), `metadata.json`, BOM, schematics. Tower palette metadata is
   `room/tower.json`. Build/check one room with
   `node room/build_rooms.js build <id>` (or all rooms with no id).
   **Exterior non-balcony per-room features are removed from room plans**: no bark
   shell, bark bumps/leaf patches, branch stubs, stair portal or bark-depth opening
   frames. Only interior + balcony (deck/rail/posts/planters/lantern/threshold)
   remain. (The exterior shell owns the openings through its own skip logic.)
2. **Stairs first.** `node room/tools/build_stairs.js` reads `room/tools/stack.json`
   (floor order + `neckRadius`) and each room's `plan.json`, runs the forked Tower
   generator (`room/tools/tree_fork/`, stack-aware rings, eccentric centres, new
   tunnel router), and writes `room/tree/stairs.json` with the stair/trunk plan:
   helix ribbon, tunnel floors/glow, neck, doors, footprint squares, layout, door
   rotation/centre. No room interiors and no exterior bark are in this file.
3. **Combine + exterior bark.** `node room/tools/build_tree.js` reads
   `room/tree/stairs.json`, the separate `room/<id>/plan.json` files and
   `room/tools/exterior_shell.json` (bark material/accent/bump config; owned here,
   overrides any room bark), places each room rot/centre-shifted, generates the
   unified smoothed exterior shell, applies hand bridges/canopy and exports
   `room/tree/tree.schematic` + `tree-cut.schematic` + `tree-plan.schematic`.
   Full rebuild: `node room/build_rooms.js build && node room/tools/build_stairs.js && node room/tools/build_tree.js`.

## Stack order (bottom → top): largest / extension-beneficial rooms low, then thinner

Radii taper monotonically: entrance Ø39 (base) → R13 → R12 → R12 → R11 ×5.
Per-room radius/elevator/tunnel come from that room's own `plan.json`.

| k | world floorY | Room | R | Room centre (world x,z) | Why here |
|---:|---:|---|---:|---|---|
| base | 0 | entrance-B Arcane Atrium | Ø39 | (0,0) | bottom base; single-column lift starts at (0,0,0) |
| 1 | 19 | 10-mana-glasshouse | 13 | (0,0) | largest room / strongest extension benefit (R13); low daylight glasshouse |
| 2 | 28 | 09-nether-relay-antechamber | 12 | (0,0) | demon/Nether relay antechamber; R12 extension; threshold above entrance |
| 3 | 37 | 14-boilerheart | 12 | (0,0) | R12 industrial engine room (un-flattened machinery niches) |
| 4 | 46 | 07-amber-foundry-hall | 11 | **(3,1)** | eccentric elevator (+3,+1 room shift) → tree sways right |
| 5 | 55 | 13-mv-grid | 11 | (0,0) | low tech control room |
| 6 | 64 | 04-eldritch-archive | 11 | (0,0) | dark archive |
| 7 | 73 | 03-silverwood-conservatory | 11 | **(-2,2)** | eccentric elevator (-2,+2 room shift) → tree sways left; canopy-adjacent |
| 8 | 82 | 01-astral-observatory | 11 | (0,0) | quiet star-dome capstone at top |

## Elevators: single column, sway intended

Rooms with a non-centred elevator design (`07` local offset −3,−1; `03` local
offset +2,−2) are **not** given an added transfer elevator at the old room centre.
Instead the whole room is shifted so its elevator cell sits on the world column
**(0, y, 0)** — every floor lift is at (0,0) in x,z: entrance (0,0,0), neck
(0,10,0), all 8 rooms (0, floorY, 0). The shifted room makes the exterior shell
and stair helix sway off-axis at those floors; the shell smoothes the centre/radius
transition over the 2 plenum layers between floors. This sway is intended.

## Rotation rule (auto)

For each floor k, pick q ∈ {0,90,180,270}° minimizing the wrapped angle between
`tunnelPlan + q` and the direction from the room's shifted centre to the stair
door. `build_stairs.js` iterates rotations ↔ eccentric centres to convergence
(a room centre = −rot(elevatorOffset, q)). Current result:
k1 10 q180, k2 09 q0, k3 14 q270, k4 07 q0, k5 13 q0, k6 04 q180, k7 03 q0, k8 01 q90.
The tunnel footprint is routed from the stair door mouth to the room's actual
rotated tunnel mouth then radially inward along the room tunnel spoke, so it
aligns with the designed room opening even for shifted rooms / large residuals.

## Current build result (validators)

`room/tree/tree.schematic` bounds world X[-27..26] Y[-1..107] Z[-27..26]
(54×109×54), 25,914 occupied cells, palette 194, all hard validators pass:
- stairs extraction `stairStepCheck` violations 0 (maxStep 0.5, transViolations 0)
- V2 bore contract all 8 rooms radial/tangential floor+air pass, spoke meets
- V3 elevator disc clear at world (0,0) all 8 rooms + entrance/neck; V4 chandeliers present
- V5 bridge support 0 unsupported; V6 micro caps ok; V7 texture audit 0 failures
- V8 schematic roundtrip exact; V9 FMP/room/entrance micro tiles match
- carpenter collisions 0; room exterior non-balcony cells 0 (0 branch/exterior stubs)

In-game elevator ride / real-render checks and gallery re-shoot are still to be
done (ScreenshotJob was unreachable during this rebuild); old renders were moved to
`archive/tree_renders_pre_rebuild_2026-12-16/`.
