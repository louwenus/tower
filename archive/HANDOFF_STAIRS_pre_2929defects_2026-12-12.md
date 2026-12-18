# Stair rewrite handoff (2026-12-12)

## Why this file exists

The stair algorithm has been rewritten to use a continuous parametric swept ribbon (`stair_generator.js`) and visually verified across stairs-only, context, grand-balcony, and cutaway tunnel views.

## User requirements (do not reinterpret)

- 2x2 half-cell world; build the walkable surface first. Filling/support under
  the stairs is added later.
- **45-degree stair**: +1 half-step on every half-cell step (0.5 block rise per
  0.5 block run; 1 block rise per 1 block run in full-block terms).
- Corner-only contact between consecutive 0.5 microcubes is **not a defect**.
  Do not “fix” it; under-stair fill comes later.
- Follow the bark edge block-by-block, both inward and outward, but smoothing
  and filling/cutting to the bark is allowed.
- At each floor: reach floor level, immediately carve a tunnel to the interior.
  Tunnel is **2x2 blocks in plan, 2 blocks high, solid floor**. Diagonal/radial
  bore is fine; do not require a straight tunnel.
- Landing just long enough that the next rise is by the tunnel wall.
- Grand balcony: arrive on a fully straight edge, fill same-height blocks if
  needed, place the balcony, restart the stairs on the other side.
- Catwalk is out of scope for now.
- Prefer a proven online algorithm (curve extrusion, polygon offset, rasterized
  helix, Bresenham/DDA) with small modifications, not a new solver.
- Render and visually inspect the result. Numeric validation alone is not
  acceptance.

## Current state (resolved 2026-12-12)

- `stair_generator.js` now implements the continuous swept helix ribbon:
  - Low-pass smoothed bark radius `rInnerAt(a, by)` from the `RG=0` ring plus angularly smoothed `bumpF(a, by)`.
  - Continuous helix stations at 0.5-block arc spacing rising +1 half-step (`h2 += 1`) per station (45 degrees), with 4-half-cell (2-block) flat landing mouths at each floor and immediate restart after the tunnel mouth.
  - Rasterizes all half-cells `(u, v)` in the 2-block-wide (`BW = 2*SW`) radial band at each station, fills inward recesses to real bark by radial marching (stopping at bark so no floating speckles occur inside the cavity), cuts intruding bark teeth with 3 blocks of headroom, closes diagonal 1-cell rounding pinholes, and prunes any isolated half-cells.
  - On the grand balcony (`k === alignK`), places flush arrival and departure landing pads at the straight edges of the balcony deck and pauses microblock emission across the metal deck so no thin cyan plank cuts through the deck.
  - Carves 2x2x2 tunnels into `RG >= 3` with solid floors (`stairFull` / `floor`) without overwriting climbing stair microblocks outside the bark face.
- Numeric status:
  - `node validate_stairs.js` = 60/60 cases OK, 0 hard failures, 0 warnings.
  - Default seed 1: `maxStep=0.5`, `violations=0`, `holes=0`, `transMax=1`, `transViolations=0`, `balconyArrivalStep=0`, `balconyDepartureStep=0`, `microCount=1296`, 12 doors, 12 floors.
  - Tunnel contract (verified seed 1 by `/tmp/opencode/verify_tunnel.js` against final voxels): the bore proper is `RG=0..3` plus bark-face bump cells. All 152 bore floor cells are solid (`floor`x82 + `stairFull`x70), `boreFloorFail=0`, `boreClearFail=0` (ys+1/ys+2 air) on all 12 floors. `RG<0` door-square cells are landing-approach/next-flight surface, not bore: of 36 such cells, 19 full-top micro, 4 `stairFull`, 4 grand-deck `metal`, and 9 partial-top micro that all contain a genuine rel-1 approach tread in the block (bottom bits `0x33`; 6 mixed landing+approach blocks, 3 approach-only blocks) and are intentionally preserved — raising them would create 1.0-block steps from rel-2 predecessors (in floor 7 the rel-1 quadrant is a station centre itself).
  - `stair_generator.js` build step 3 now replaces the old bogus `mask & 0xAA` keep condition: outside the bark face, blocks with bottom bits (approach tread present) are kept unchanged; top-only incomplete blocks (empty corner quadrant, no bottom bits) are completed in place with `mask | 0xCC` (fixes floors 11/12; only adds a landing-height quadrant, never raises an existing tread). Step 4 keeps preserving outside-bark microblocks at ys+1 (floor 4's next-flight tread; floor 5's `cableMarker` at RG=-2 is generate_v2's straight riser after `stair.build()`, bore RG>=0 there is clear). Half-cell surface graph (surface + doorFloor + deck centres) remains 1 component: 1955/1955 nodes reached, 0/228 stations missed.
  - Catwalk is disabled by default per user (`generate_v2.js`: `if (DEFAULT_PARAMS.floorBelts === 1) DEFAULT_PARAMS.floorBelts = 0;` override near the other DEFAULT_PARAMS overrides; catwalk code untouched and unchanged when `floorBelts=1`). The validator's catwalk check is gated on `P.floorBelts`, so it is now skipped-by-default and still reports 60/60 OK. Catwalk-on (`floorBelts=1`) was NOT re-verified — deferred per user.
- Visual status (verified via rendered PNGs in `/tmp/opencode/stairs_render/`):
  - `whole.png`, `whole_tree.png`, `top.png`, `side.png`: smooth helical plan path hugging the bark with constant 2-block width and no floating speckles or through-holes.
  - `door1.png`, `cutaway1.png`: flat 2-block landing mouth at floor level, immediate 45-degree climb resumption past the tunnel wall, and a clear 2x2x2 tunnel with solid floor into the interior room.
  - `grand.png`, `grand_ctx.png`, `cutaway5.png`: clean pause at the grand balcony with flush straight-edge arrival/departure pads on the metal deck and a 2x2x2 tunnel into the interior.
  - Re-rendered 2026-12-12 after the tunnel-floor fix + catwalk-default change (`node /tmp/opencode/stairs_render/export.js && node /tmp/opencode/stairs_render/render_views.js`, then headless chromium screenshots; pre-change PNGs saved under `/tmp/opencode/stairs_render/before_tunnel_fix/`). Visual caveats (honest): `whole.png` framing is pre-existing tight/cropping (identical before/after; the mid-frame gap is the stairs-only view omitting the metal deck, bridged in `whole_tree.png`/`grand_ctx.png`); `door1.png` shows one small edge notch at a turn (corner rounding, centre route continuous); `grand_ctx.png` is tightly framed and the tunnel mouth sits behind the straight riser, while `cutaway5.png` shows the riser standing on the deck — the riser at RG=-2 is generate_v2's, outside the bore. No visual regression from this change; catwalk rings are absent from context views because `floorBelts` now defaults to 0.

## Bark-cut limits, lane jitter, start step, plain tunnel panels, front views (2026-12-12, later)

Archives created before editing: `archive/stair_generator_pre_barkcut_transverse_2026-12-12.js`,
`archive/generate_v2_pre_doorpanel_plainwall_2026-12-12.js`, `archive/HANDOFF_STAIRS_pre_barkcut_transverse_2026-12-12.md`.
Catwalk default (`floorBelts=0` override, generate_v2.js line ~90) untouched. TowerStairs public API preserved.

### 1. Bark cutting limited (stair_generator.js)
- `addSurface` now classifies bark cells: **excess noise bump** (`RG<0`, `-rg <= bumpR`, i.e. beyond the RG0 face)
  may be trimmed with the original 3-block headroom anywhere; **structural RG0** may be headroom-cut only inside the
  tunnel-approach zone (door-square footprint dilated ±1 block tangentially, tread block `by` within
  `[ys-1, ys+1]`; zone built at lines ~216-255 from `floorRec` doors) and only up to the bore top (`by+dy <= ys+2`,
  dy=1..2 — never the lintel above the bore). Outside the zone an RG0 overlap merges into the tread block only
  (micro replaces that one bark block at tread level; no headroom excavation above it).
- Audit (`/tmp/opencode/audit_stairs.js`, seed 1): RG0 headroom-aired blocks outside approach+bore **41 -> 0**
  (total 95 -> 38, all inside approach/bore; excess-bump aired 63-68), RG0 tread cuts outside **36 -> 0**.
  Final-voxel RG0 air in stair band outside approach+bore: 53 -> 12; the remaining 12 are generate_v2 balcony
  interior openings at balcony floors (`[9,33,-1..1]`, `[9,34,-1..1]`, `[9,47,3]`, `[9,48,3]`, `[9,89,2..3]`,
  `[9,90,2..3]` — same cells present before, stair headroom contributes 0 of them).

### 2. Transverse jitter / per-lane longitudinal steps (corrected defect definition)
Defect = random ±1 half-step transverse jitter flipping between stations, so a fixed lane skips an intermediate
tread (2 half-steps = 1 block longitudinal step). Fix: rasterizer rebuilt as a **nearest-station partition**
(lines ~318-440): slice/strip/inward-fill/continuous-lane-point cells are collected as candidates per plan cell
(clustered per turn, src-gap > 8), each cell assigned to the candidate station minimising |along-track offset|
(cell containing a station's continuous lane point gets a 0.30 bias), tread height = that station's `h2` exactly.
Pinhole fills likewise own by nearest station (±2 window). Non-strip transverse-cliff rejection tightened
`>2 -> >1` half-steps vs same-src-neighbourhood.
Audits (`/tmp/opencode/audit2_stairs.js`, continuous station-frame lanes centre+normal*offset, containing cell;
seed 1, before -> after):
- stations with any lane != station h2: **128 -> 26** (face-planar straights 54/93 -> 11/91; axis-tangent straights 60/94 -> 10/99)
- longitudinal lane jumps >1 half-step (station-sampled): **83 -> 22** (axis straights 24 -> 8)
- dense lane-curve walk (physical path, distinct cells entered): steps >1 half-step **10 -> 8** (face straights 8 -> 3; 3 of the 8 are diagonal corner entries)
- per-turn orthogonal neighbour pairs diff>=2: **76 -> 23** (face straights 37 -> 7); diagonal-corner pairs remain (corner contact, not a defect)
- Residuals are documented diagonal-repeat quantization: successive station lane points fall in the same plan
  cell, then the next cell is a diagonal neighbour whose centre belongs to station+2 — the intermediate tread
  exists in the neighbouring lane/orthogonal intermediate cell (dense examples: lane0 at stations 45, 81, 115,
  148, 198 orthogonal entries; 139/170/173 diagonal entries). One station-sampled d=3 (lane2 st185->186) is this
  artefact skipping an intermediate cell between samples; the dense walk does not step >1 there.
- The older audit in audit_stairs.js samples lanes from the *rounded centre cell* (original guarantee-loop
  formula); forcing those cells was tested and rejected (continuous-lane jitter 26 -> 50, dense 8 -> 12) because
  the rounded centre shifts along-track by up to ~0.35 block station-to-station. Its numbers: jitter 116 -> 85,
  jumps 86 -> 76. Entry-arc-shift assignment was also tested and rejected (validator holes failures).
  `transMax` (validator) remains 1, `transViolations` 0.

### 3. Smoothing / inner lane on straights
- `WIN`: A_N/24 -> **A_N/48** (line 70); bump smoothing offsets ±0.10 -> ±0.05 rad (line 86).
- Experiments: WIN24 vs WIN48 face-gap (`rIn - faceR`) on face-planar straights is nearly identical
  (mean 0.511 vs 0.504, meanAbs 0.557 vs 0.548) — the ring profile is already near-circular, so chord-cutting
  was not the main cause; WIN96 (+bump ±0.025) fails the validator (1 case, seed1 transMax 1.5) and worsens
  ortho defects (33), so rejected. Evidence for the fix is the lane-height profile on straights
  (continuous lanes, face-planar stations): mean lane offset inner->outer before
  **-0.269, -0.194, -0.258, -0.140** (inner lane -1 in 25/93 stations) -> after **-0.011, -0.011, -0.011, +0.022**
  (inner -1 in 3/91). The systematic low bias was first-wins displacement, removed by the partition; the
  moderate WIN48 reduction is kept as suggested.

### 4. Bottom start: first tread = ground + 0.5, no platform
- Ground walking surface = top of mesa block `y0-1` (MC top = y0; generate_v2 y0 = first layer above mesa top).
  `startH2 = 2*y0+1` (line 101, was `2*(y0+1)`): first tread top y0+0.5, exactly one half-step above ground.
  Exactly one `start` station (no flat pad stations); station 1 already climbs. Final-voxel check
  (`/tmp/opencode/check_start.js`): station-0 lane blocks are `micro` (bottom half, masks 0x33/0x66) at y=y0
  directly over `mesaTop` at y0-1. Climb schedule still lands exactly on `floorTopH2(k)`; validator + graph pass.

### 5. Tunnel side panels: doorPanel -> plain inner wall (door placement deferred)
- generate_v2.js line 349 (`cavityPanelSides`): `'doorPanel'` (meta 0) -> `'innerWall'` (meta null, same slot/meta
  the shell uses for RG=2 inner wall, lines 311/314). This helper is shared by stair tunnels and balcony openings,
  so both now get plain inner-wall blocks. Seed-1 final voxels: **doorPanel total 114 -> 0**. Bore geometry
  unchanged (reserved/clear identical; probe below). **Deferred problem (user): actual tunnel door furniture
  placement is wrong and still to be designed later; entrance door at tree foot untouched.**

### Grand door-square reach (connectivity knock-on)
- The extra start station shifts all thetas by ~0.5 block arc; the grand doorFloor patch then stopped one
  half-cell short of the deck centre chain in the surface-graph probe (64 unreached doorFloor nodes at k5).
  `doorSquares` (line 589) now starts the grand march at `hypot - BW_BLOCKS*0.35` instead of `*0.6`
  (half a block further out, grand door only). Graph back to 1 component (below). Knock-on: k5 cell (5,-10)
  RG=-2 is now an approach-classified door-square cell, so verify_tunnel reports its pre-existing
  `cableMarker` riser as apprClearFail=2 — bore RG>=0 remains clear.

### Acceptance (seed 1, final)
- `node validate_stairs.js`: **60/60 OK, 0 hard failures, 0 warnings** (catwalk check skipped, floorBelts=0 default kept).
- Seed1 stairStepCheck: maxStep 0.5, violations 0, transMax 1, transViolations 0, balconyArrival/Departure 0,
  microCount 1281, debug holes 0.
- `node /tmp/opencode/verify_tunnel.js`: bore RG0..3 **floorFail=0, clearFail=0 on all 12 floors**;
  graph **1940/1940 reached, 0 unreached, 0/229 stations missed**; doorPanel at tunnels 0.
  (Approach-classified leftovers, as before: 8 partial-top approach micro in RG<0 door squares — genuine rel-1
  approach treads; 5 apprClear — next-flight micro treads outside bark face + k5 cableMarker riser noted above.)
- New audits: RG0 headroom outside approach+bore **0**; continuous-lane jitter/jumps and dense steps as in §2;
  straight inner-lane mean offset -0.269 -> -0.011; first tread ground+0.5 with single start station.

### New front views + all-view visual inspection
- `/tmp/opencode/stairs_render/render_views.js` extended with `front_straight` / `front_turn`: opaque context
  (bark visible behind stair), micro+context y-filtered to ±7 of segment, camera outside next to tree looking
  inward/down ~20deg. Segment choices from actual station data (`/tmp/opencode/pick_views.js`):
  straight = **station 118** (k6, h2=117, centre (10.96,-1.14), east face, window st114-122 axis travel +z,
  face residual 0.24; camera [29.5,64.5,-5.2] -> target [10.9,58.2,-1.4]);
  turn = **station 168** (k9, h2=158, centre (-5.53,9.67), window st164-172 dominant-axis switch, 20.6deg/9 st;
  camera [-12.8,86.5,26.5] -> target [-5.5,78.7,9.7]).
- Re-rendered all views (export + render_views + CDP screenshots; pre-change PNGs in
  `/tmp/opencode/stairs_render/before_barkfix_views/`) and inspected every PNG personally:
  - `front_straight.png`: continuous 2-block steps against solid bark behind; no see-through holes in the wall
    behind the tread run (light recesses are between bump columns / windows / floor colours); grey window
    patches are generate_v2 windows. One bark bump tooth overlaps the lower-right tread edge (below tread level).
  - `front_turn.png`: continuous winding tread across the turn, bark solid behind, no wall holes; framing still
    tight at the ends.
  - `whole.png` / `whole_tree.png`: helix continuous, constant width; pre-existing tight framing crops top/bottom
    (start tread not visible in these framings — verified numerically instead); grand-deck gap in stairs-only
    view bridged by metal deck in whole_tree.
  - `top.png`: constant-width helical band in plan; small notches at loop ends (grand pads) as before.
  - `side.png`: edge-on helix with grand gap (deck omitted in stairs-only view), unchanged character.
  - `door1.png`: flat landing, immediate climb resumption, approach continuous; small corner notch at the turn
    (centre route continuous), as before.
  - `grand.png` / `grand_ctx.png`: flush arrival/departure pads on metal deck; straight riser (generate_v2,
    RG=-2) stands on deck and hides tunnel mouth in grand_ctx — pre-existing, outside bore.
  - `cutaway1.png` / `cutaway5.png`: 2x2x2 tunnel with solid floor, plain (grey-rendered) inner-wall side
    blocks where doorPanel trapdoors were; landing/flight continuity intact.
- Remaining caveats: whole-view framing crops the stair foot; front views are close/tight at segment ends;
  residual diagonal-repeat lane quantization (§2) remains at the listed stations; catwalk still deferred
  (floorBelts=0 default), tunnel door furniture placement still deferred (§5).

### Files changed
- `stair_generator.js`: WIN (l.70), bump offsets (l.86), startH2 (l.101), tunnel-approach zone (l.216-255),
  bark classification in addSurface (l.268-288), cliff threshold (l.295), nearest-station partition
  rasterizer (l.318-440) + nearest-station pinhole ownership (l.464-475), grand doorSquares reach (l.583-589).
- `generate_v2.js`: cavityPanelSides doorPanel -> innerWall (l.349) only.
- `HANDOFF_STAIRS.md` (this section); archive copies listed above.
- /tmp probes only: `audit_stairs.js`, `audit2_stairs.js`, `pick_views.js`, `check_start.js`, `inspect_*.js`,
  `stairs_render/render_views.js` (front views), renders in `stairs_render/*.png`.
