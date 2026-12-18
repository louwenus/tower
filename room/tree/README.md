# Tree-stack build — rebuilt 2026-12-16

See [`../TREE_STACK.md`](../TREE_STACK.md) for the stack order, sway/elevator rule
and pipeline rationale.

## Files / provenance

- `room/build_rooms.js` — per-room spec -> separate `room/<id>/{plan.json,metadata.json,BOM}`;
  specs live per room at `room/<id>/spec.json`, tower metadata at `room/tower.json`.
  Exterior non-balcony per-room features are stripped from plans (only interior +
  balcony remain; balcony deck/rails/posts/planter/lantern/threshold kept).
- `room/tools/stack.json` — bottom-to-top order + neck radius.
- `room/tools/tree_fork/` — forked Tower generator (`generate_v2.js`,
  `stair_generator.js`): stack-aware ring schedule (per-floor radius + centre),
  eccentric centres, auto-rotation door footprints routed from stair mouth to the
  rotated room tunnel mouth, smoothed ring cache per (R,cx,cz).
- `room/tools/build_stairs.js` + `room/tree/stairs.json` — step 1 output: stair
  helix/tunnels/neck/doors/footprint/layout, **no room interiors / no exterior bark**.
- `room/tools/exterior_shell.json` — independent unified exterior bark shell config
  (material, accent, bumps, override room bark).
- `room/tools/build_tree.js` — step 2 combiner: stairs + separate room plans +
  exterior shell -> `tree.schematic`, `tree-cut.schematic`, `tree-plan.schematic`
  with all validators. Rebuild from repo root:
  `node room/build_rooms.js build && node room/tools/build_stairs.js && node room/tools/build_tree.js`.

## Layout (final)

| k | floorY | room | R | q | room centre | door° | tunnel° | residual° |
|---:|---:|---|---:|---:|---|---:|---:|---:|
| 1 | 19 | 10-mana-glasshouse | 13 | 180 | (0,0) | 82.5 | 50 | -32.5 |
| 2 | 28 | 09-nether-relay-antechamber | 12 | 0 | (0,0) | 124.3 | 110 | -14.3 |
| 3 | 37 | 14-boilerheart | 12 | 270 | (0,0) | 168.5 | 180 | +11.5 |
| 4 | 46 | 07-amber-foundry-hall | 11 | 0 | (3,1) | 214.8 | 190 | -21.0 |
| 5 | 55 | 13-mv-grid | 11 | 0 | (0,0) | 269.1 | 270 | +0.9 |
| 6 | 64 | 04-eldritch-archive | 11 | 180 | (0,0) | 314.8 | 320 | +5.2 |
| 7 | 73 | 03-silverwood-conservatory | 11 | 0 | (-2,2) | 3.2 | 310 | -43.7 |
| 8 | 82 | 01-astral-observatory | 11 | 90 | (0,0) | 53.4 | 90 | +36.6 |

All elevators sit on the single world column (0, y, 0): entrance (0,0,0), neck
(0,10,0), room k at (0, floorY, 0). Eccentric-elevator rooms are shifted as whole
rooms (07 centre +3,+1; 03 centre -2,+2), causing the intended tree sway; the
shell/stair ring transitions smoothly across the plenum layers between floors.

## Exterior shell

`exterior_shell.json` config: greatwood log material, silverwood accent stripes
below y19, deterministic bump density 0.08 (ribbon-clearance guarded), override
room bark. Shell generation covers y10..90 around the schedule ring (neck 12 →
room radii/centres), skips all exterior room openings (tunnel/balcony/window spans
in room-local coords), preserves balcony/threshold/occupied cells, and carves
clearance above stair ribbon cells. Room plans themselves carry no exterior
bark/bump/branch/portal features.

## Validation (last build, exit 0)

`tree.schematic` bounds X[-27..26] Y[-1..107] Z[-27..26], 54×109×54, occupied
25,914, palette 194, tiles 2105.
- stairs: `stairStepCheck {"maxStep":0.5,"violations":0,"transMax":1,"transViolations":0}`
- V2 bore k1..k8 all radFail 0 / tanFail 0 / spokeMeets true
- V3 disc clear at world (0,0) for all 8 rooms + entrance/neck; V4 chandeliers present
  at room shifted centres and entrance/neck fallback
- V5 bridge support 4472 cells / 0 unsupported; V6 micro 1976 cells maxParts 9 bad 0
- V7 texture audit 158 palette specs / 0 failures; V8 roundtrip exact,
  nonAir 25914 == expected 25914
- V9 TG ribbon, room FMP and entrance micro tile checks pass
- carpenter collisions 0; room plan branch/exterior stub cells 0

Real in-game render/elevator ride verification pending (ScreenshotJob not reachable
at rebuild time). Previous renders archived at
`archive/tree_renders_pre_rebuild_2026-12-16/`.
