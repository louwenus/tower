# Stair rewrite handoff (2026-12-12) — historical

> Status 2026-12-14: this is the historical handoff for the stair rewrite. The
> current project state and active file map are in `agent.md`; the algorithm is
> in `STAIR_ALGORITHM.md`. Keep this file for the decision history only.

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

## Seed-2929 defect round A–I (2026-12-12, later)

Archives before editing: `archive/stair_generator_pre_2929defects_2026-12-12.js`,
`archive/HANDOFF_STAIRS_pre_2929defects_2026-12-12.md`, `archive/render_views_pre_2929_2026-12-12.js`.
Seeds: **1 = regression**, **2929 = user cross-check set**. Catwalk still disabled by default
(`floorBelts=0`), TowerStairs public API unchanged, bore contract preserved (below).
New probes: `/tmp/opencode/audit_2929.js` (A–G audits per seed), `/tmp/opencode/classify_dense.js`
(E tolerance classification + bottom slew), `/tmp/opencode/check_graph.js`.

### A. Bottom foot: platform gone, transverse profiles flat
- Cause: station 0 has no predecessor in the nearest-station partition, so its slice cells behind
  the start (along-track −1.45…0.16, 16 cells at h2=37 on 2929) plus pinhole-chain extension made a
  ~1.6-block flat pad at the first tread height. Fix: station-0 slice clamped to along ≥ −0.26 and
  pinhole fills owned by station 0 clamped to along ≥ −0.30.
- After: src0 cells 16 → 5 (2929) / 6 (seed1), along range −0.27…0.23 (one half-step tread, no pad wider/longer
  than the ribbon), radial span ≤1.92 blocks. Bottom-10 continuous-lane jitter = 0 bad lane-cells / 40 on both
  seeds (was also 0 before; the visible jitter was the pad + flare slew).
- Radial slew: face-following (G) made station radius steps at the flare cone up to −1.25/station
  (max |2nd-diff| 1.14 on 2929, baseline ~0.5 paired pattern). The 0.7/station rate limiter (below) spreads
  face steps over ~2 stations: max |2nd-diff| first-15 = 0.59 (2929) / 0.70 (seed1). Plan silhouette still
  steps with the voxel flare face by design (G); transverse tread profiles are flat per station.

### B+C. Tunnel-approach cutting tightened + bark patch fill (holes closed)
- Before (2929): approach zone = door squares dilated ±1 tangential. Floor-1 hole cells (RG0, cavity behind,
  no tunnel floor backing): `(0,25,9)`, `(0,26,9)` — headroom cuts from the rel-1 approach tread opening into
  RG1 cavity at `(0,8)`; plus just-after-tunnel cut `(-3,27,9)` (dilation-only plan cell).
- Fix: approach zone = **tight door-square footprint only** (dilation removed; same squares that become
  doorFloor), vertical window `[ys-1, ys+1]` and bore-top cap `ys+2` unchanged. Safety net build step 5:
  any RG0 headroom cell that was aired and is not legitimate bore air (`ys+1/ys+2` over a doorFloor cell)
  is re-set to a `bark` block — the specifically-authorised patch for cut cells opening to the cavity.
  With the tightened zone the patch normally has nothing to do (the (0,9) cells are never cut).
- After (both seeds): RG0 air in stair band with `headroom=true` outside bore plan = **0**. Remaining
  non-bore RG0 air cells are pre-existing generate_v2 window openings (`headroom=false`, present before):
  2929 (18): `(1,33,-9) (1,34,-9) (8,47,4) (7,47,5) (8,47,5) (7,47,6) (8,48,4) (7,48,5) (8,48,5) (7,48,6)
  (1,75,-9) (1,76,-9) (9,89,1..3) (9,90,1..3)`; seed1 (14): `(9,33,1) (9,33,2) (9,34,1) (9,34,2) (8,47,3)
  (8,48,3) (0,75,-9) (1,75,-9) (0,76,-9) (1,76,-9) (-3,89,9) (-2,89,9) (-3,90,9) (-2,90,9)` — same window
  cells as baseline (e.g. `(0,76,-9)` has `window` above it). Bore air itself (backed by doorFloor) unchanged.

### D. Joint to tree: face-following radius + extended inward fill
- Cause confirmed: smoothed `rIn` sat outside locally recessed face (69/208 stations on 2929 with
  face-protrusion < −0.12, i.e. rIn beyond face outer by >0.12) and the 4×0.45 inward march stopped short
  between its 3 rays. Fix: station radius follows the local face (G, clamp [−0.75,+1.0] around smoothed,
  target faceOuter−0.25) **and** inward fill extended to 5 rays × 8×0.35 (still stops at bark/RG≥0; RG≥1
  rejection in addCandidate unchanged, so no cavity speckles).
- After: stations with face gap >0.12 = 0–5 (limiter lag only; tread-level joint audit below = 0);
  mean |rIn−faceR| 0.54 → 0.25 (2929). Inner-joint audit (march from lane-0 point to bark at tread height,
  gap = non-bark cell without tread within ±1 half-step): **0 stations with gap on both seeds**
  (208 checked each; depart-1 window st19–34 also 0). Visually `along_depart1.png` (2929) now shows cyan
  tread meeting the brown wall along the full right edge (before: black/brown see-through notch).

### E. 8th step after floor-1 tunnel + lane-jump tolerance classification
- Exact case (2929): landEnd k1 = station 18; 8th step = station 26 (h2 60 = landing 52 +8 half-steps =
  +4 blocks). Before: lane globals hs=[60,**61**,60,60] — cell `[-13,18]` (block (-7,9)) owned by station 27
  via lane-point bias, so lane1 jumped 59→61 between stations 25–26. After face-following schedule:
  hs=[60,60,60,60] exact in all lanes at st26 (and st19–31 depart window exact except sampled artefacts below).
  A post-partition retiming repair was tried and **rejected** (it traded jumps for transverse jitter
  26→51 stations and validator strip conflicts); the schedule fix removed the case.
- Dense (physical lane-curve) jumps >1 half-step, classified vs tolerance (≤0.5 wide / edge / interior /
  filled both lanes): 2929: **2 total, both CONFORMING** (lane0 st116 `[19,-3,114]→[19,-2,116]`,
  lane0 st187 `[-20,1,173]→[-20,0,175]`; adjacent lane filled at both stations in each). Seed1: 4 total —
  2 conforming lane0 (st118, st155) + **2 NONCONFORMING known defects**: lane1 st117 `[20,-2,115]→[20,-1,117]`
  and lane3 st138 `[14,18,134]→[13,18,136]` (both orthogonal entries on the east-face straight; adjacent
  lane tread at intermediate height exists in each case (`fillsBoth=true`), so a ≤1-half-step route exists
  sideways, but they fail the edge/interior criteria and are listed here per tolerance policy).
- Continuous station-sampled jumps (artefact class: sample skips the intermediate cell that the dense walk
  enters via the neighbouring lane; all have fillsBoth=true and the dense walk does not step >1 there):
  2929 cont-jumps 24 → 6 (3 conforming, 3 sampled-nonconforming: lane1 st22→23 `[-8,19]→[-9,18]`,
  lane1 st70→71 `[-13,-18]→[-12,-19]`, lane2 st131→132 `[18,12]→[17,13]`); seed1 cont-jumps 22 → 12
  (2 conforming, 10 sampled-nonconforming listed in `/tmp/opencode/audit_1_final2.txt` §E).
  Overall cont-lane jitter stations: 2929 26 → 6, seed1 26 → 12. Dense totals: 2929 7 → 2, seed1 8 → 4.

### F. Floor-2 tunnel floor no longer truncates arriving flight
- Exact case (2929, before): doorFloor block `(-8,32,7)` (RG −1, bump face) held rel-1 approach quadrants
  (h2 65, mask 0x16); build step 3 overwrote it as full `stairFull` at landing top 66, raising lane0 cells
  `[-16,15]`/`[-17,15]` 65→66: st31 final lanes [66,66,65,65] (only 2/4 at exact tread height), final
  1-block jumps st30→31 in lanes 0+1. Fix: in step 3, RG<0 mixed blocks with bottom bits (0x33, rel-1
  approach quadrants) are preserved as micro regardless of bump classification; in step 4, RG<0 door-square
  cells with a microblock (departing tread at ys+1/ys+2) are preserved even if a bark-bump voxel.
  Bore RG≥0 solid-floor/clear logic untouched. (Door-square march itself unchanged — preservation, not
  footprint shrink, is the applied fix direction.)
- After (2929): st31 final lanes [65,65,65,65] — **arriving width at overlap 4/4 lanes exact** (was 2/4);
  final lane jumps around k2 arrival: 6 → 0 dense / 1 cont-sampled artefact (lane1 st22→23, depart window).
  Seed1 st31 also [65,65,65,65] exact. `door2.png` both seeds: landing + arriving/departing flights all cyan
  micro at full width, no orange truncation block. Bore probe still 0-fail (below).

### G. Excess bark cutting = last resort; face-following on regular convex sections
- Policy now: `rInnerAt` = smoothed radius + clamp(faceOuter−0.25 − smoothed, −0.75, +1.0), where
  `faceOuterAt(a,by)` ray-marches the actual RG0+bump face at the station angle/block height. On regular
  convex sections the ribbon follows the contour (turning more sharply; outer lane = face+2 blocks, so the
  stair reads slightly enlarged in turns) instead of cutting the face to the smoothed circle. Only teeth
  protruding beyond the +1.0 clamp are irregular enough to need cutting, via the existing last-resort rules:
  bump cells (RG<0) trimmed anywhere with **3-block headroom** (unchanged), structural RG0 only in the tight
  tunnel-approach zone up to bore top (B/C above). Per-station (not per-cell) face radius + 0.7/station rate
  limiter avoids the old per-cell width-collapse and centre-slew bugs (experiments: unclamped follow →
  seed1 transViolations=1, rejected; continuous-y bump → worse jitter, rejected; clamp/rate variants in
  `/tmp/opencode/variants/G*.js`).
- Evidence (2929 before → after): bump cuts 99 → 71, bump headroom cells 66 → 49, RG0 headroom cells
  30 → 25 (all inside approach/bore); tread-level RG0 merges 34 → 42 cells (joint, by design target
  faceOuter−0.25, mean protrusion +0.22 — wall face met at tread level, not excavated);
  cont jitter 26 → 6, dense jumps 7 → 2, face-gap meanAbs 0.54 → 0.25. Seed1: bump cuts 97, RG0 headroom 25,
  cont jitter 26 → 12, dense 8 → 4. Grand-deck knock-on fixed: deck-span stations now lie on the straight
  chord between arrival/departure pads (equal ~0.5 steps, 8-adjacent cells) instead of the helix circle —
  surface graph back to 1 component (a face-follow schedule change had broken the single-cell deck chain).

### H+I. Camera correction (along-track), HUD, click readout, debug JSON
- `front_*` (camera outside facing inward) renamed primary **`radial_*`**; `front_*` kept as aliases with
  identical definitions (old views not deleted). New **`along_*`** views: camera over the ribbon centre
  (near bark side, outside the face), +2.8 blocks above the start tread, 1.0 back along tangent, looking
  along +tangent at the tread 6 stations ahead (slight down-tilt, el ≈ −3°), fov 58. Context blocks within
  ~1.5 blocks of an along camera are culled (near-plane wall faces). Views are computed from the actual
  station list in `scene.json` (export.js now captures stations), so they are correct on any seed:
  `along_straight` (minimal-tangent-rotation axis window), `along_turn` (max rotation window),
  `along_depart1` (first station after floor-1 landEnd — the D/E segment), `along_bottom` (station 1, A check).
- HUD: every screenshot PNG has a drawn overlay (seed, view, kind, focusBlock/focusStation, camera pos,
  target, azimuth/elevation, fov). `views_debug.json` per seed set has the same fields per view incl.
  focus station/block. Interactive `render.html`: **click any block** → HUD appends
  `block=[x,y,z] slot=… mask=0x… (micro subcell bit=…|context block)` + current camera pos/target/az/el
  (verified headlessly: click at (700,700) on 2929 along_depart1 → block [-6,29,9] micro mask 0x16 bit1;
  raycast misses report `no block hit`). To get coords for an observation: open the seed's render.html,
  select the view via `?view=along_depart1&tree=1`, click the block of interest and read the HUD;
  or read `views_debug.json` for camera/focus coords without clicking.

### Acceptance (final, both seeds)
- `node validate_stairs.js`: **60/60 OK, 0 hard failures, 0 warnings** (catwalk skipped, floorBelts=0 kept).
- `/tmp/opencode/verify_tunnel.js`: **bore RG0..3 floorFail=0, clearFail=0 on all 12 floors** (both seeds);
  graph **1 component**: seed1 1992/1992 nodes reached, 0/229 stations missed; 2929 1985/1985, 0 missed.
  Approach-classified leftovers (RG<0, by design): seed1 apprPartialTop=11, apprClearFail=3;
  2929 apprPartialTop=7, apprClearFail=1 (preserved approach/departure tread quadrants, F fix).
- Stair checks: maxStep 0.5, violations 0, transMax 1, transViolations 0, holes 0 (both seeds).
  microCount seed1 1349, 2929 1321.
- New audits: bark holes outside backed bore footprint with stair headroom = **0** (pre-existing window
  openings listed in B+C); inner-joint gaps = **0** stations (D); dense lane jumps classified (E: 2929
  2 conforming/0 nonconforming; seed1 2 conforming + 2 listed nonconforming defects at st117/st138);
  floor-2 arriving width 4/4 exact lanes (F); bottom jitter/platform quantified (A).
- Renders regenerated from the final generator and inspected personally (every PNG):
  seed 2929 set `/tmp/opencode/stairs_render/2929/*.png` (+ `scene2929.json`, `views_debug.json`,
  `render2929.html`, `click_test.png`); seed 1 set `/tmp/opencode/stairs_render/seed1/*.png` (also copied
  to top-level `stairs_render/*.png`) + `scene1.json`, `views_debug.json`, `render1.html`.
  Pre-fix 2929 set kept at `/tmp/opencode/stairs_render/2929_before/`.
  Visual judgement: whole/top/side continuous full-width helix; door1/door2 landings full-width with
  immediate climb resumption; cutaway1/2 solid yellow bore floors flanked by bark, no see-through holes;
  radial straight/turn bark solid behind treads; along_bottom foot reads as single half-step treads from
  mesa top (outer silhouette still steps with the voxel flare face — see A); along_depart1 (2929) inner
  edge jointed to wall full length, no mid-tread hole at st26; along_turn shows one RG0 bark tooth
  overhanging above the tread at the turn (merge-only policy outside approach zones — known character,
  not a tread defect); grand arrival/departure flush on the white deck, no cyan plank across it.
  Black notches visible in some along views are riser voids between corner-contact microcubes
  (under-stair fill is a later step per project convention) or exterior background at turn corners —
  joint audit + click raycast confirm no missing tread cells there.

### Files changed
- `stair_generator.js`: faceOuterAt + clamped face-following rInnerAt (~l.90-120), 0.7/station limiter in
  makeStation (~l.140), grand deck chord stations (~l.209), tight approach zone (~l.267-300), station-0
  slice clamp (~l.404) + pinhole start guard (~l.527), extended inward fill (~l.423), step-3 RG<0 tread
  preservation (~l.814), step-4 RG<0 micro preservation (~l.847), step-5 bark patch (~l.860).
  (A rejected retiming-repair experiment was removed again; bias/partition unchanged from previous round.)
- `generate_v2.js`: **unchanged** this round (catwalk default untouched).
- `HANDOFF_STAIRS.md`: this section. Archives listed above.
- /tmp only: `audit_2929.js`, `classify_dense.js`, `check_graph.js`, `dump_local.js`, variants `G*.js/R*.js/D1.js`;
  `stairs_render/export.js` (station capture), `stairs_render/render_views.js` (radial/along views computed
  from stations, HUD, click readout, views_debug.json), renders/scenes/debug JSONs in `stairs_render/2929/`,
  `stairs_render/seed1/`, top-level seed-1 PNGs.
- Remaining caveats: seed1 dense lane1 st117 + lane3 st138 listed defects (E); cont-sampled artefact jumps
  listed in audit files; whole-view framing still crops the very top/bottom edges slightly; RG0 teeth above
  tread outside approach zones merge at tread level only (no headroom cut — wall character); tunnel door
  furniture placement still deferred (previous §5); catwalk-on still not re-verified.

## Regular viewer click debug (2026-12-12, later)

`view.html` now mirrors the render tool's click readout (UI tooling only; no generation/stair logic
changed). Archive before the change: `archive/view_pre_clickhud_2026-12-12.html`.

- **How to use:** open `view.html`, click (no drag) any block in the 3D view. The `#clickHud` overlay
  (lower-left of the 3D view, above the visible-blocks line; static DOM in `#view`, so `draw3D()` mesh
  rebuilds never remove it) shows `CLICK block=[x, y, z] slot=<key> mask=0x<hex> v=<slot>` plus a camera
  line, or `CLICK no block hit` on a miss. Before the first click it shows
  `click a block → coords/slot/mask readout` + the camera line.
- **Coordinates:** `block=[world x,y,z]` with `x/z ∈ [-half..half]` (`bx = xIdx - half`, `bz = zIdx - half`,
  same convention as audits/debug lines) and `y = by = yIdx` (voxel y index). `mask` is the full
  `res.met[(y*L+z)*W+x] & 255` value (packed 2×2×2 half-cell mask, reported for every block, not only
  `micro`; micro instances are one merged geometry per mask group, so there is no per-subcell instance —
  use `point` for a subcell hint). `v` is the 1-based slot index, `key` its slot key.
- **Programmatic:** on hit, `window.__lastClick = {meta:{x,y,z,key,mask,v}, point:[hit.point xyz],
  index:[xIdx,yIdx,zIdx]}`; on miss `window.__lastClick = null` (initialised to `null` at startup).
  `window.__hudInfo = {cam, target, az, el, theta, phi, dist}` (az/el numeric degrees) is refreshed on
  every click and inside `placeCam()`, so orbit/wheel/pan keep the HUD camera line fresh while the CLICK
  line is preserved. Az/el use the render-tool convention `az = atan2(dx,dz)`, `el = atan2(dy,hypot(dx,dz))`
  for `d = cam - target`; the HUD also prints raw `theta`/`phi`/`dist`, so there is no ambiguity.
- **Preserved behaviour:** the existing <5px-movement click still raycasts `meshes` and calls
  `selectSlot(v-1, palette[v-1].name)` on hit (drag >5px still orbits and never retriggers a click);
  `btnDebugInfo`/`dbgInfo`/`window.getDebug()` untouched.
- **Verified** (headless Chromium, `--allow-file-access-from-files`, 1600×1000; CDP test scripts and logs
  in `/tmp/opencode/clickhud/`): initial screenshot `/tmp/opencode/clickhud/view_before_click.png` shows
  the tower + HUD with no JS console errors. Real CDP mouse events at the canvas centre hit
  `block=[6, 48, 7] slot=bark mask=0x0 v=10` (index `[43,48,44]`, `selectSlot` targeted slot 10) with
  meta consistent against `res.vox`/`res.met`; a projected micro candidate hit
  `block=[8, 65, 8] slot=micro mask=0x44 v=33`. A >5px drag kept `__lastClick` unchanged while `theta`
  refreshed (0.800 → 1.520); a corner click set `__lastClick = null` / `CLICK no block hit`; wheel
  refreshed `dist` (214.7 → 168.9). Screenshots: `view_after_click.png`, `view_after_micro_click.png`,
  `view_after_miss.png` in the same directory.

## Regular-viewer click defects B/M/T/X/Y (2026-12-12, later)

Archives before editing: `archive/stair_generator_pre_clickdefects_2026-12-12.js`,
`archive/HANDOFF_STAIRS_pre_clickdefects_2026-12-12.md`, `archive/render_views_pre_clickdefects_2026-12-12.js`.
Only `stair_generator.js` changed (+ this section, /tmp tools/renders). `generate_v2.js` untouched
(catwalk default `floorBelts=0` retained; tunnel doorPanel already `innerWall`, deferred).
Public API preserved; debug gains `orphanJitter` + `healCounts`.

**Parameter note (important):** `view.html` inline defaults were changed concurrently in the shared
workspace during this round (`towerRadius 9->11`, `floorSpacing 7->9`, mtime 21:50). The user's clicked
co-ordinates are for the pre-change geometry (R9/S7: floor1 ys=25 etc.), so every seed audit/render below
passes explicit `{towerRadius:9, floorSpacing:7, seed}`. `validate_stairs.js` was run as-is on the
current on-disk defaults and also passes (60/60). Do not "fix" the co-ordinates to the new defaults.

### Mechanisms (all in the half-cell surface, before blockMasks; §3b of stair_generator.js)

- **Raw healing helpers** (`rawAdd/rawRemove`, transverse guard): healing fills are stacked tread
  entries in a half-cell column, rejected if they would create a >1-block transverse pair
  (|dh2| 3..4 vs an orthogonal neighbour). This guard is what keeps `transMax=1, transViolations=0`;
  without it the first implementation produced 12 transverse violations (rejected fills are listed
  as residuals, not forced).
- **P1 lane conformity + inner/outer march**: every continuous lane-point cell must carry its
  station's exact height (stacked fill when misowned by >=2; on both seeds this fired 0 times —
  remaining misownership is <=1 half-step diagonal artefacts). Inner march from lane0 to the wall
  fills missing/misowned cells at a cliff-clamped height (bark-walking on a bump cell is accepted
  only when its tread is within 1 half-step; RG0 wall face stops the march). Outer march from
  lane3 to the **wide-window smoothed outer radius** (`rOuterSmoothAt`, WIN = A_N/24 ring, outer
  lane only), gated to recesses where that radius extends >0.35 blocks beyond the face-following
  outer edge (X3: width preserved/extended at sharp concave turns/recesses instead of cutting
  the corner; inner lane still face-follows).
- **P2 orthogonal cliff fill**: any orthogonal neighbour pair with |dh2|==2 (same turn) gets the
  intermediate height stacked into the lower cell (two half-steps instead of one 1-block step),
  guarded against creating >2 half-step cliffs. This is the M2/Y1/seed1-known-jumps mechanism.
- **P3 B2-class trim (first pass)**: entry removed iff RG0 block, single-entry block, non-lane-point,
  in a tunnel mouth zone (src in `[l0-6, landEnd+8]` of a floor) at `by >= ys+3`, most-inward
  neighbour opens to cavity with no bark/bore backing, and a route beside exists at h2+-1.
  Trimmed entries are recorded in `debug.orphanJitter` with `removed:true` (not silently deleted).
- **P4 door-corner continuation (T1)**: in RG<0 door-footprint plan cells, a half-cell column whose
  arriving tread stops 2..6 half-steps below landing is continued in-column up to landing-1, so
  the door block becomes a mixed transition block instead of a full landing block over live tread.
- **Bark rebuild (cuts/headroom recomputed from the final surface)**:
  - RG<0 (exterior) tread: dy1..3 headroom cleared+protected for **every** entry, barkStep or not
    (a bump tooth or support branch may start above a tread whose own level is clear; protection
    keeps later generate_v2 systems out of the walking corridor). Never a doorFloor cell.
  - RG0 (structural): headroom only in mouth zones (same src window, or tight approach footprint),
    only up to bore top `ys+2` unless the cell is **bark-backed**, and never when the most-inward
    neighbour (`backingDirect`: minimum-radius neighbour, ties ±0.05) is cavity-only — that class
    is illegal (see-through hole, B2). DoorFloor cells (legit tunnel floor) are never cleared.
  - Build step 3 (RG<0 doorFloor): quadrants with tread bits keep their height; landing top bits
    are added only to quadrants with no tread bit (never raise a live tread quadrant). Fallback
    when the door block has no bits but a quadrant has arriving tread below: landing tops only
    for quadrants without tread below. RG>=0 bore cells unchanged (full `stairFull`/`floor`).
  - Build step 5 (bark patch): **never** restores bark into required headroom — a headroom cell
    with a live walk surface in its plan block 1..3 below is left aired; only RG0 headroom cells
    not above a walk surface (and not bore air) are re-patched with bark.
- **Orphan/filler marking** (`debug.orphanJitter [{x,y,z,u,v,h2,mask,src,superseded,removed}]`):
  an entry is orphan iff (O1) not a lane-point cell of any station in src+-2, (O2) no orthogonal
  neighbour entry at h2+-1 is a lane-point entry (not side-reachable from a lane), (O3) neighbours
  at h2-1 and h2+1 exist beside it (lane route passes beside it, so superseding/building-over it
  cannot disconnect the lane). Orphans are **marked, not deleted** (unnecessary jitter for later
  under-fill); `superseded:true` when a later station stacked an entry 1..2 half-steps above it
  in the same column within src+8. Healing filler cells (inner/outer march, cliff) themselves
  satisfy this definition, which is why the marked count rose (see audits).

### Per-coordinate verdicts (seed 2929 primary; before = archive generator, same explicit params)

- **B1 [-3,26,9]** final `micro 0x16` (RG0 tread block h52 by25 / h53-54 by26, lane0 src18-20):
  dy1 cell (-3,27,9) (= bore top ys+2) **cleared** (bore-backed) — mouth opening taller in
  `defects_after/radial_defect_B1.png`. dy2/dy3 (-3,28/29,9) remain bark: they are **above bore
  top** (ys+3/+4) and most-inward neighbour (-2,8) is RG1 cavity (`backingDirect=cavity`), so
  clearing them is the illegal B2 class; classified legit lintel. Above the h52 landing tread
  (top 26) clearance is now blocks 26(empty quadrant)+27 = 2 blocks.
- **B2 [-4,28,8]** was `micro 0x01` single spur quadrant (u-8,v16,h57,src23, non-lane, RG0,
  by=ys+3, cavity-backed): **trimmed** (P3); final is solid `bark`, wall intact in
  `defects_after/radial_defect_B2.png`. 7 such trims on 2929 (incl. (-5,29,8)h59, (-6,29,7)h60,
  (-6,77,7)h156, (-9,35,3)h71, (6,64,6)h130, (7,64,5)h129), 1 on seed1.
- **B3 [0,24,9]** `micro 0xc6` tread (h49/50 by24, lane0 src13): dy1..3 (0,25..27,9) **cleared**
  (bore-backed via (0,8) doorFloor plan; (0,25,9) backed by stairFull floor at (0,25,8)/( -1,25,9)).
  Bark tooth above tread gone; tunnel mouth widened to include the approach corner in
  `defects_after/radial_defect_B3.png`. Dy cells are backed neighbours, **not** holes (HOLESv2 below).
- **M1 [3,22,11]** spur `micro 0x01` (u6,v22,h45,src8, non-lane) **kept but supported**: neighbours
  filled — [4,21,11] air -> `micro 0x10` (u8,v23,h43 heal) + by20 `micro 0xe0`; [3,21,11]
  `0xc0->0xc8` (u7,v22,h44,src6); [3,21,10] `0x40->0x44` (u6,v21,h44,src7); [1,23,10]
  `0x60->0x6a` (u3,v20,h47/48 stacked fills). Inner-lane-to-bark audit (march must find tread
  within1 at every cell before the wall, bark cells included): seed2929 mismatch stations
  **1 -> 0** (st32 gap (-15,13) filled), seed1 0 -> 0. Inner march fills: 39 (2929) / 41 (seed1).
  Visually the radial close-up is **nearly indistinguishable** before/after (fills are single
  subcubes at the inner corner); numbers above are the evidence. Spur itself breaks no lane
  monotonicity (lane0 route passes via (5,22)h45/(5,21)h44) and is not orphan-marked (side-reachable).
- **M2 [2,23,12]** `micro 0x10` (u4,v25,h47) above [2,22,12] `0x2c`: cliff fill stacked h46 into
  predecessor column (5,25) -> block **[2,22,12] `0x2c->0xac`**, main-direction steps 45->46->47.
  Generalised by P2 (54 fills 2929 / 62 seed1).
- **T1 [-7,32,7]** was full `stairFull` (doorFloor, RG-1 bump-face `isBarkOrTrunk` path) over
  rel-3/-2 quadrants in the block below (h63 by31 bottom / h64 by31 top, u-14v14-15). After P4 +
  step-3 quadrant completion: final `micro 0x33`->(with completion in some quadrants) rel-1 bits
  preserved (u-14v14 h65 premask bit), other quadrants landing tops only where they had no tread
  bit; below block31 filled to successive heights. Neighbour (-8,32,7): `0x13 -> 0x33` (rel-1 all
  quadrants). Door-corner audit (RG<0 door-plan quadrants with arriving tread capped by a full
  floor block): **2929 6 -> 0, seed1 4 -> 0**; arriving lane width at floor2 (final lane cells)
  4/4 exact (surface audit 12/12 both, unchanged). Bore RG>=0 still 0-fail (below). After render:
  yellow overhang gone, cyan plateau meets tunnel mouth (clearly visible in
  `defects_after/radial_defect_T1.png` vs before).
- **X1 [-12,37,1]** `0x90 -> 0xd0` (stacked h76 at u-24,v3) plus outer-fill at (-25,3)h76,src45
  (now in `orphanJitter`, block [-13,37,1]) and outer march fills west of st44-46. The lower
  lane claim at (u-24,v3) is the P2/P3-class filler: it is superseded by the stacked h76 above
  it and marked orphan (see list). Exterior border still steps with the voxel face at st47
  (rIn jump, rate-limited) — outer extension fills (77 on 2929) smooth recesses; border step
  itself is face geometry, not removed. Radial after-view: border slightly wider at top-left.
- **X2 [-13,40,-3]** `0x06 -> 0x16` (u-26,v-5,h81,src54 filled). The pointed exterior tip at the
  frame edge (lane3 border cells u-25/-26 at the turn) remains visually — those cells are
  lane3-border fillers now **marked in orphanJitter** (e.g. (-13,85,1)u-25v3, (-10,40,-3)u-20v-5/-6
  superseded:true) rather than deleted, per the specified semantics (build-on-top + mark for
  later under-fill). Lane-point spikes (station-sampled lateral excursions, see audits) are
  unchanged at 12 per seed — these are the documented diagonal-repeat corner artefacts whose
  intermediate tread exists in the adjacent lane; dense height monotonicity is now exact (0 jumps).
- **X3 outer smoothing**: outer march gated to recess stations (wide-smoothed outer > face outer
  +0.35): 74 stations (2929) / 62 (seed1), fills 77/64. Width-in-smoothed-frame audit
  (`/tmp/opencode/audit_click2.js` WIDTHSM, distinct tread halfcells along the normal in the
  wide-smoothed frame, target >=4): 2929 recess min stays 4, recess stations at width 4:
  5 -> 2 (st163,170); seed1 recess min 4 -> **5**, width-4 recess stations 3 -> 0. No station
  below 4 before or after. Evidence is modest (the face-following ribbon already kept >=4);
  the visible effect is border extension at recesses (X1 after-view).
- **Y1 [-1,51,-12]** (air cell below the grand-approach tread cubes; no tread belongs in it):
  neighbouring columns filled successive half-steps — [-2,52,-12] `0x98->0x99`,
  [-3,51,-12] `0x98->0x99`, [-2,51,-12] unchanged `0x04` (h104 top in by51, h105 fill in by52
  block premask). Dense jumps in the segment: 0 before and after (the 1-block steps were
  transverse/border cliff pairs, now filled by P2; orthogonal diff>=2 pairs in this window
  resolved). Radial after-view is **visually indistinguishable** from before (fills are single
  subcubes under the deck edge) — reported honestly; masks above are the evidence.
- **Y2 residual dense jumps**: dense (physical lane-curve) jumps >1 half-step: 2929 **2 -> 0**
  (both were conforming lane0), seed1 **4 -> 0** (2 conforming + the 2 known nonconforming
  lane1 st117 `[20,-2,115]->[20,-1,117]` and lane3 st138 `[14,18,134]->[13,18,136]` — both now
  filled by P2 stacked intermediates, verified by `classify_dense.js` printing no jumps).
  Tolerance classification therefore: 0 conforming, 0 nonconforming remaining (fills, not exemptions).

### Audits (both seeds, explicit R9/S7 params; before = archive, after = current)

Probes: `/tmp/opencode/audit_click.js` (dense/inner/orphan-provisional), `/tmp/opencode/audit_click2.js`
(mouth headroom v2, holes v2, lane spikes, width-sm, door-corner capped), `/tmp/opencode/verify_tunnel.js`,
`/tmp/opencode/check_graph.js`, `/tmp/opencode/classify_dense.js`, `/tmp/opencode/dump_click.js`.

- `node validate_stairs.js` (current on-disk defaults): **60/60 OK, 0 hard failures, 0 warnings**.
- Seed checks (R9/S7): maxStep 0.5, violations 0, **transMax 1, transViolations 0**, holes(debug) 0,
  microCount 2929: 1321->1500, seed1: 1349->1530. Heal counts 2929 {conform:0, innerMarch:39,
  outerMarch:77, cliff:54, doorContinue:16, trimmed:7}; seed1 {0, 41, 64, 62, 16, 1}.
- Bore (verify_tunnel, final voxels): **RG0..3 floorFail=0, clearFail=0 on all 12 floors, both seeds**
  (2929 bore types floor82/stairFull74; seed1 floor83/stairFull72). Approach-classified RG<0
  leftovers (by design, F/T1 preservation): 2929 apprPartialTop=13, apprClearFail=1;
  seed1 apprPartialTop=13, apprClearFail=4 (departing-flight micro in RG<0 door squares).
- Graph (surface+doorFloor+deck): **1 component both seeds** — 2929 2156/2156 reached, 0/229 stations
  missed; seed1 2173/2173, 0 missed.
- Holes v2 (RG0 final-air near stair, y<=yRoof, outside bore plan): **unbacked = 0 both seeds**
  (2929: backed mouth clearings 7, boreAir 60, above-roof legit air 9; seed1: backed 6, boreAir 56,
  above-roof 11). The 7/6 "backed" cells are the authorised B1/B3-class mouth clearings
  (e.g. (0,25..27,9), (-3,27,9)) whose most-inward neighbour is tunnel floor/bore or bark.
- Headroom (mouth-zone audit: top-of-cluster tread columns, dy1..3 solid cells at y<=boreTop,
  non-doorFloor): 2929 total 103 -> 63, seed1 98 -> 70. Breakdown after: **lane-point dy1/dy2
  backed/clearable = 0 both seeds** (was 16/14 — all clearable mouth headroom is now cleared);
  remaining lane dy1/dy2 = 17 (2929) / 18 (seed1), **all cavity-backed** (RG0 wall above lane0
  cells on face straights, e.g. east face (9,58..62,-2..1) approaching floor6 — clearing them
  would punch the B2 hole class, so they stand as wall-over-lane (previous merge-only character),
  listed here as residuals); non-lane dy1/dy2 = 27/34 (extension/filler columns under the same
  wall, most now orphan-marked); dy3-only = 19/18 (ceiling >=2 blocks above tread top, not
  player-blocking). Above-bore-top solid cells (legit lintel/wall, listed): 165/128.
  Focus plans (-3,9),(0,9),(-4,8) on 2929: **0 violations** at/below bore top after the fix.
  Seed1 analogue residual: (0,74..76,9) at floor8 is cavity-backed on seed1 (most-inward
  neighbour RG1 non-bore) — same geometry as B3 but clearing would hole; listed, not cleared.
- Inner lane to bark (march from lane0, tread-within1 required at every cell up to the wall,
  bark cells included): mismatch stations **2929 1 -> 0**, seed1 0 -> 0 (208 checked each).
- Dense lane jumps: **0 both seeds** (see Y2). Lane-point spikes (station-sampled lateral
  excursions >=1 halfcell from the prev->next segment; diagonal-repeat artefacts): 12 -> 12 both
  seeds (2929 coords in audit_click2_after2.txt, e.g. lane1 st26 [-13,18], lane3 st1 [15,29];
  unchanged because lane-point ownership is unchanged — intermediate tread exists in the
  adjacent lane at those corners, dense walk is exact). Lane-cell jumps >=2 halfcells between
  consecutive stations: 123 (2929) / 115 (seed1), unchanged (geometric lane-point sampling).
- Orphan marking (`debug.orphanJitter`): **2929: 99 entries (92 present + 7 trimmed/removed),
  seed1: 102 (101 + 1)**, incl. superseded:true examples (-6,-24,h198), (-10,40,-3)u-20v-5/-6.
  Provisional audit definition (same O1-O3 rule, independent implementation) agrees: 16 -> 92
  present on 2929 (the rise is healing filler cells, which are non-lane by construction and are
  exactly the cells to mark for later under-fill), 17 -> 101 on seed1.
- Width-at-sharp-turns: WIDTHSM above (2929 recess width-4 stations 5->2, seed1 min 4->5).
- T arriving (surface lane cells exact, stations landing-3..-1): 2929 12/12 all floors;
  seed1 12/12 except k2/k7/k8/k9 at 11/12 — unchanged from before (conformity fills there are
  rejected by the transverse guard; the missing lane cell is a <=1... diff>=2 diagonal corner
  whose route exists in the adjacent lane; bore/graph/validator all pass). Final-voxel door-corner
  capped quadrants: 6->0 (2929), 4->0 (seed1) — see T1.

### Renders (inspected personally, before/after)

- Defect close-ups (camera outside/above facing bark+stair, HUD focusBlock=clicked coord):
  before `/tmp/opencode/stairs_render/2929/defects_before/radial_defect_{B1,B2,B3,M1,M2,T1,X1,X2,Y1}.png`,
  after same names in `defects_after/`. Judgement: **T1 clear improvement** (yellow floor block over
  the flight gone; cyan plateau meets the mouth), **B3 clear** (tooth above approach tread removed,
  mouth widened), **B1 clear-ish** (mouth opening taller by the cleared bore-top block; lintel above
  remains by design), **B2 subtle** (sparse spur cube and the dark notch in the wall above the
  lintel gone; wall solid), **M2 subtle** (intermediate cube fills the notch under the tunnel
  floor), **X1 subtle widening** of the exterior border, **M1/X2/Y1 visually indistinguishable**
  in these radial framings (single-subcube fills at inner corners / deck edge; numeric masks in
  the verdicts above + dumps `/tmp/opencode/dump_after_final_2929.txt`). No new holes, tunnels or
  width loss seen in any after-view; corner-contact riser voids are under-stair fill (deferred).
- Updated standard sets (export + render_views + CDP screenshots, explicit R9/S7 params):
  2929 set `/tmp/opencode/stairs_render/2929/*.png` (+ `scene2929.json`, `views_debug.json`,
  `render2929.html`, `defects_before/`, `defects_after/`; pre-fix set still at `2929_before/`);
  seed1 set `/tmp/opencode/stairs_render/seed1/*.png` (+ `scene1.json`, `views_debug.json`,
  `render1.html`, also copied to top-level `stairs_render/*.png`). Inspected: whole/top/side
  continuous full-width helix (pre-existing tight framing unchanged), door1/door2 landings
  full-width cyan with immediate resumption (door2 after: no orange truncation over the flight),
  radial_straight/radial_turn bark solid behind treads, along_depart1/along_bottom continuous
  against the wall, grand/grand_ctx flush pads on an intact white deck (headroom corridor
  protection did not eat the deck), cutaway-style tunnel floors solid yellow in radial views.

### Files changed

- `stair_generator.js`: wide outer ring (`rOuterSmoothAt`), §3b healing passes (trim/march/cliff/
  door-continue, transverse-guarded `rawAdd`), bark rebuild (exterior dy1..3 corridor, RG0
  mouth-zone backed/bore-only with bore-top cap), build step-3 quadrant completion + below-tread
  fallback, build step-5 above-walk guard, `debug.orphanJitter` + `debug.healCounts`.
- `generate_v2.js`: **unchanged** this round. `view.html`: not edited by this round (concurrent
  parent/user default change noted above). Catwalk default off retained.
- `HANDOFF_STAIRS.md`: this section. Archives listed above.
- /tmp only: `dump_click.js`, `audit_click.js`, `audit_click2.js`, `probe_b1.js`, `doorfloor_list.js`
  (patched copies of `verify_tunnel.js`/`check_graph.js`/`classify_dense.js` with explicit
  R9/S7 params), renders/scenes in `stairs_render/2929/`, `stairs_render/seed1/`, top-level seed1 PNGs;
  outputs `audit_click2_before.txt`, `audit_click2_after2.txt`, `audit_click_before2.txt`,
  `audit_click_after1.txt`, `dump_after_final_2929.txt`, `verify_2929_after.txt`, `verify_1_after.txt`.

### Remaining caveats

- 17/18 cavity-backed lane dy1/dy2 mouth cells (RG0 wall above lane0 on straights) stand by
  design — clearing them is the illegal hole class; they are listed in audit_click2 output
  (`laneViol` lines). Seed1 (0,74..76,9) is the same class at its floor8 mouth.
- Lane-point spike artefacts (12 per seed) and station-sampled lane jumps (123/115) are
  unchanged diagonal-repeat sampling artefacts; the physical dense walk is exact (0 jumps).
- Seed1 T-arriving surface cells remain 11/12 at k2/k7/k8/k9 (transverse-guarded conformity
  fills declined there); final-voxel bore/graph contracts pass.
- X2 exterior tip and X1 border step remain as face geometry (marked orphan fillers for later
  under-fill, per spec); M1 spur cube remains, now supported by filled neighbours.
- Whole-view framing still crops top/bottom slightly; tunnel door furniture placement and
  catwalk-on remain deferred (previous sections). Validator was also run on the new on-disk
  view.html defaults (R11/S9) — 60/60 — but seed/coordinate audits above are R9/S7 by design.

## New-default residuals (2026-12-12, later)

Archives before editing: `archive/stair_generator_pre_newdefaults_residuals_2026-12-12.js`,
`archive/HANDOFF_STAIRS_pre_newdefaults_residuals_2026-12-12.md`.
Only `stair_generator.js` changed (one healing pass P5, below); `generate_v2.js` untouched
this round, catwalk still off by default, TowerStairs public API unchanged.

### Parameter sets going forward (read this first)

- **Old clicked coordinates** (B/M/T/X/Y rounds above, floor1 ys=25 etc.): explicit
  `{towerRadius:9, floorSpacing:7}` with seed 2929 or 1. The render sets
  `/tmp/opencode/stairs_render/2929/` and `/tmp/opencode/stairs_render/seed1/` (and top-level
  seed-1 PNGs) are **R9/S7** — do not overwrite them with new-default renders.
- **New on-disk defaults**: `view.html` DEFAULT_PARAMS = `{seed:2929, towerRadius:11,
  floorSpacing:9}` (y0=18, 9 floors, yRoof=99, grand balcony alignK=4 at ys=54, 214 stations,
  doors ys=27,36,45,54,63,72,81,90,99). New-default renders live in
  `/tmp/opencode/stairs_render/2929_R11S9/` (below), clearly separated from the R9/S7 set.
- Regression sets used this round: **(a)** seed2929 R9/S7, **(b)** seed1 R9/S7,
  **(c)** seed2929 R11/S9. (Seed1 R11/S9 was also run as an extra; see caveats.)

### Graph-definition clarification (supersedes the centre-only deck graph)

Two definitions, reported side by side in `/tmp/opencode/residual_final_audit.js`:

- **SURF-CENTRE** (previous `check_graph.js`): surface entries + doorFloor quadrants +
  one **centre cell per skipSurface (deck) station**. This treats the grand deck as a
  1-cell-wide polyline. The real deck is a plate of full blocks (4 quadrants each), so
  this definition can report a disconnect where the built tower is walk-connected.
  It is retained only for regression comparison.
- **FINAL-STAIR** (use going forward): final-voxel walk tops in the stair corridor —
  topmost occupied halfcell per column for `micro` blocks, all `stairFull` blocks,
  `floor`/`metal` blocks that are in the doorFloor set, and all quadrants of the grand
  deck plate blocks at alignYs (metal/stairFull blocks 4-flooded from skip-centre blocks).
  Adjacency: 8-neighbour plan, |dh2|<=1 half-step. Normal free balconies, entrance
  forecourt and whole interior floor discs are outside the stair corridor (as in the
  previous definition) and are not counted here; see BROAD-AUX in the audit for the
  all-walkable-types graph (not 1 component by design — 2nd component is the ground
  interior floor disc at h2=38, size 224 on R9/S7 / 528 on R11/S9, plus small bits).

### RESIDUAL 1 — grand-floor doorFloor component under new defaults: ARTEFACT, no geometry change

Diagnosis (set c, before and after this round — geometry for this item unchanged):
grand floor is k=4 (`alignK`, ys=54, landing h2=110, door centre (-0.77,-11.57)).
SURF-CENTRE graph: 2 components (1849 + 40 doorFloor cells at h2=110, blocks
(-1,54,-11),(0,54,-11),(-1,54,-10),(0,54,-10),(-1,54,-9),(0,54,-9),(-1,54,-8),(0,54,-8),
(-1,54,-7),(0,54,-7); final voxels `stairFull`x4 blocks + `floor`x6 blocks).
Exact gap in that abstraction: nearest main-component node is deck centre
(-4,-24,110) to doorFloor cell (-2,-22,110): Chebyshev plan distance **2** half-cells
(du=2, dv=2), dh2=0 — one half-cell too far for the <=1 adjacency. Stations missed: 0/214.
In **final voxels** the deck plate bridges it at the same h2=110: metal block
(-1,54,-12) quadrants (-2,-23) and (-1,-23) are orthogonal neighbours (dv=1) of
doorFloor `stairFull` cells (-2,-22) and (-1,-22); likewise (-1,-23)->(0,-22),
(0,-23)->(0,-22)/(1,-22), (1,-23)->(1,-22), (2,-23)->(1,-22) (all `metal[.]110 ->
stairFull[.]110`, `/tmp/opencode/residual_grand.js`). The metal quadrants at v=-23 are
plate edge cells the centre-polyline (v=-24) omits. Walking route: arrival pad ->
metal plate (h110) -> stairFull tunnel floor (h110) -> interior. **This is a probe
artefact, not a walking disconnect; no geometry change was made for this item.**
A hardening experiment (grand door march factor 0.35->0.10 in `doorSquares`) was tried
and **rejected**: final voxels are identical on sets a/b/c/x (hash-verified), but on the
validator grid it changes 10/60 cases and in two SW=3 variants (seed3, seed42) the
march phase shift *drops* an RG0 bore corner block from doorFloor (e.g. (-3,53,-10)
becomes a bark plug), degrading the tunnel mouth. The monotonic-looking fix is not
monotonic in the sampled-square march.
Before -> after (this item): SURF-CENTRE c: 1887 nodes/2 comps (1847+40) ->
1889/2 comps (1849+40, +2 nodes are the P5 fills of Residual 2, unrelated);
FINAL-STAIR c: 1 component before and after (grand doorFloor final tops 40/40 in the
main component; after: 2019 nodes, 1 comp, non-skip stations missed 0).
SURF-CENTRE a/b unchanged: 2156/2156 and 2173/2173, 1 component, 0 missed.

### RESIDUAL 2 — dense lane jumps under new defaults: FIXED by P5 diagonal cliff fill

Both jumps were non-conforming under the strict tolerance (filled, not exempted):
lane2 st116 `[19,-22,117]->[20,-21,119]` and lane3 st206 `[-25,15,195]->[-26,14,197]`
(half-cell [u,v,h2]). Per-criterion evidence before the fix: ribbon width is 4 half-cells
(2 blocks), so the <=0.5-block criterion fails for the ribbon (the sampled entry is one
cell, as for every lane); lane2 is not an edge lane and lane3 is the outer edge but not
the lane0 interior-edge class used by the tolerance; curvature is regular (~+2.0deg/station
tangent rotation at both sites, no straight-edge exception); `fillsBothLanes=true` in both
cases — indeed **both** orthogonal corner cells carry the exact intermediate tread
((19,-21)h118 and (20,-22)h118; (-25,14)h196 and (-26,15)h196), so a walker could step
around the corner, but the dense lane-curve sampler (the audit definition) cuts the
diagonal corner and jumps 2 half-steps. "Diagonal entry" alone was not accepted as a
tolerance criterion.
Fix: new healing pass **P5** in `stair_generator.js` (§3b, after P4, before the bark
rebuild): replicate the dense audit walk inside the generator (interpolated
centre+normal*offset lane points between consecutive non-skip stations, containing
half-cell, entry nearest interpolated h2); wherever the sampled cell changes with
|dh2|>1, stack the intermediate height into the lower cell (`rawAdd` stacked, src =
higher entry's src, P2's >2-half-step orthogonal guard plus rawAdd's transverse guard),
counted as `debug.healCounts.diagCliff`. Exactly 2 fills on set c:
`(19,-22) h118 src117` (block (9,58,-11)) and `(-25,15) h196 src207`
(block (-13,97,7)); also 2 on seed1 R11/S9 (extra set), **0 on a/b R9/S7** (no-op there).
Dense jumps: c **2 -> 0**, a 0 -> 0, b 0 -> 0 (seed1 R11 extra 2 -> 0).
No remaining dense jumps to classify on any set.

### Acceptance (all sets, after P5)

- `node validate_stairs.js` (on-disk defaults): **60/60 OK, 0 hard failures, 0 warnings**.
- Stair check (a/b/c): maxStep 0.5, violations 0, transMax 1, transViolations 0,
  balconyArrival/Departure 0, debug holes 0; microCount a 1500, b 1530,
  c 1413 -> 1415 (the 2 P5 entries). OrphanJitter present: a 99, b 102, c 101
  (unchanged counts on a/b; c unchanged at 101 — P5 fills are lane-point cells).
  Heal counts c: {conform:0, innerMarch:39, outerMarch:60, cliff:49, doorContinue:6,
  trimmed:4, diagCliff:2}; a/b diagCliff 0, other counts unchanged.
- Bore RG0..3 (final voxels, `/tmp/opencode/residual_final_audit.js` +
  `verify_tunnel_env.js`): **floorFail=0, clearFail=0 on every floor** —
  a 156 bore cells (floor82/stairFull74), b 155 (83/72), c 114 (56/58).
  Approach-classified RG<0 leftovers unchanged from previous round
  (a apprPartialTop=13/clear=1, b 13/4, c 11/3 — preserved approach/departure treads).
- Graphs: SURF-CENTRE a 2156 1-comp, b 2173 1-comp, **c 1889 nodes, 2 comps
  (1849+40, reported honestly — see Residual 1)**; FINAL-STAIR a 2340, b 2370,
  c 2019 nodes, **1 component each**, grand doorFloor final tops in main
  a 60/60, b 60/60, c 40/40, non-skip stations missed 0 on all sets.
  (In FINAL-STAIR, 5 skip-station centres on a and 1 on b fall in non-plate blocks —
  a bark bump column / opening-floor block — skip stations emit no tread by design
  and the plate routes around them; they are not tread misses.)
- Dense jumps: **0 on a, b, c** (was 2 non-conforming on c).
- Holes v2 (`audit_click2_env.js`): **unbacked RG0 holes = 0** on a (backed 7,
  boreAir 60), b (6/56), c (12/48). Mouth headroom residuals unchanged from the
  previous round (cavity-backed lane dy1/dy2 class stands by design, listed there).

### Renders (new defaults only; inspected personally)

Export + render_views with explicit `{seed:2929,towerRadius:11,floorSpacing:9}`, then
headless-Chromium screenshots into **`/tmp/opencode/stairs_render/2929_R11S9/`**:
`whole.png`, `whole_tree.png`, `top.png`, `side.png`, `door1.png`, `door2.png`,
`door4.png`, `cutaway4.png`, `grand.png`, `grand_ctx.png`, `radial_straight.png`,
`radial_turn.png`, `along_straight.png`, `along_turn.png`, `along_depart1.png`,
`along_bottom.png`, plus `scene2929_R11S9.json`, `views_debug.json`,
`render2929_R11S9.html`. The R9/S7 sets and top-level seed-1 scene files were not
overwritten (top-level scene/render restored from backup after export).
Judgement: whole/top/side show a continuous full-width helix (stairs-only view omits
the metal deck at the grand pause, bridged by the white plate in whole_tree/grand_ctx);
grand_ctx shows flush arrival/departure flights on an intact white deck with the
generate_v2 straight riser standing on it (pre-existing; tunnel mouth behind it);
door1 landing flat with immediate climb resumption; cutaway4 tunnel floor solid yellow
between bark walls; along views continuous against the bark (along_turn keeps the known
RG0 tooth overhang character); radial_straight bark solid behind treads. The 2 P5 fills
are single subcubes — invisible at these framings; masks in Residual 2 are the evidence.
No new holes, tunnels or width loss seen.

### Files changed / remaining caveats

- `stair_generator.js`: P5 dense-lane diagonal cliff fill + `diagCliff` heal count only
  (diff vs archive is that pass). `generate_v2.js` untouched this round; `view.html`
  untouched this round.
- `HANDOFF_STAIRS.md`: this section. Archives listed above.
- /tmp only: `residual_probe.js`, `residual_grand.js`, `residual_dense.js`,
  `residual_final_audit.js` (FINAL-STAIR definition), `check_p5fills.js`,
  `find_unreached.js`, accepted/rejected grand-march copies `stair_grand035.js` /
  `stair_grand010.js`, outputs `residual_*_final*.txt`, `ac2_*_final.txt`,
  `vt_final_*.txt`, renders in `stairs_render/2929_R11S9/`.
- Caveats: (i) a centre-polyline probe (bigpickle-style) will still report set c as
  2 SURF-CENTRE components — expected per Residual 1, use FINAL-STAIR; (ii) extra set
  seed1 R11/S9 (not a required set) has 2 pre-existing isolated surf singles
  (-27,-11,94), (10,-27,110) in SURF-CENTRE and 1 isolated micro in FINAL-STAIR,
  present before this round, grand door 52/52 in main there too; (iii) BROAD-AUX
  all-types graph is not 1 component (ground disc/forecourt systems outside the stair
  corridor, see graph clarification); (iv) whole-view framing still tight, door4
  transparent-context view muddy, P5 lower-cell fill raises that quadrant's top by
  one half-step (intended superseding fill, all neighbours within 1); (v) tunnel door
  furniture placement and catwalk-on remain deferred.

## Stale-script hardening, P6 monotonicity pass, mouth-bark audit (2026-12-13)

Archives before editing: `archive/view_pre_stale_hud_2026-12-13.html`,
`archive/stair_generator_pre_monotonicity_2026-12-13.js`. Only `view.html`
(script tags/HUD) and `stair_generator.js` (P6) changed this round;
`generate_v2.js` untouched (catwalk default `floorBelts=0` retained). Public
`TowerStairs` API unchanged; `debug.healCounts` gains `mono` + `monoRemoved`.
The mouth-bark geometry change was **escalated, not guessed** (see
"ESCALATION" below): the current on-disk bark policy is unchanged from the
click-defect round.

### Task 1 — stale-script/cache-bust + active-param HUD (`view.html`)

- External generator tags now carry a bumpable cache-buster:
  `stair_generator.js?v=20261213a` and `generate_v2.js?v=20261213a`, with an
  inline `SCRIPT_VERSION` constant and a comment requiring both tags to be
  bumped together when either generator changes (file:// caching can otherwise
  serve a stale generator, which is a plausible cause of the user's report).
  `three.min.js`/palette/data scripts are unchanged (they are not edited while
  iterating on stairs).
- Click HUD now always shows the **active** generated parameter set, read from
  `res.P` (the merged params actually used), on the line above the camera line:
  `params seed=2929 towerRadius=11 floorSpacing=9 (file defaults)` or
  `params seed=2929 towerRadius=9 floorSpacing=7 (stored UI params override
  file defaults)` when localStorage's `mtt.params` differs. `updateClickHud()`
  is called at the end of `regen()`, so regenerate refreshes it. It also exposes
  `window.__activeParams = {seed,towerRadius,floorSpacing}`. Click/drag/slot
  behaviour is otherwise unchanged (`window.__lastClick`, `__hudInfo`, debug
  button untouched).
- Headless verification (`/tmp/opencode/check_view_load.js`,
  `check_view_stored.js`, screenshots `view_load_hud.png`,
  `view_load_stored.png`): `file:///home/mwa/code/tower/view.html` loads with
  **0 runtime exceptions / console errors**; `window.res` present; HUD shows
  `params seed=2929 towerRadius=11 floorSpacing=9 (file defaults)` on a clean
  profile. With `mtt.params={seed:2929,towerRadius:9,floorSpacing:7}` stored and
  a cache-ignoring reload, HUD shows `...towerRadius=9 floorSpacing=7 (stored UI
  params override file defaults)` — i.e. the user can now see which tower they
  are looking at and whether stored params won.

### Task 3 — P6 monotonicity healing pass (`stair_generator.js` §3b, after P5)

Semantics (code added after P5, before the bark rebuild):
1. **Single-entry orphan removal.** A block whose only surface entry is not a
   lane-point cell of any station within `src±2`, is not side-reachable from a
   lane at `h2±1`, and has neighbours at both `h2-1` and `h2+1` (route passes
   beside it) is removed. On RG0 this restores bark (cut repair); on RG<0 it
   removes a floating filler bit. Every removal is recorded in
   `debug.orphanJitter` with `removed:true` and counted in
   `healCounts.monoRemoved`. This targets the single-quadrant checkerboard bits
   the user flagged (e.g. block **[2,23,12] mask 0x10 → air**, verified).
2. **Late orthogonal intermediate fill.** Repeats the P2 `|dh2|==2` orthogonal
   fill up to 12 passes, because P4 door-continuation / P5 dense diagonal fills
   can *create* new 1-block (`Δh2=2`) pairs after P2 ran. Same `>2`-half-step
   orthogonal guard and `rawAdd` transverse guard; deduplicated by column+target
   height; counted in `healCounts.mono`. No-op when nothing is addable.
- All healing still runs on the half-cell surface before `blockMasks`; bark cut
  rebuild/headroom sets are recomputed afterwards from the healed surface.

Before → after (same explicit params; same-flight pairs use `plan_audit2.js`
clusters with `|src|<=8`, `|dh2|<=6`; `singleQuadOrphan` = final single-bit
micro blocks intersect non-removed `orphanJitter`):

| set | same-flight `|dh|>1` | spikes | singleQuadOrphan | orphanNodes | mono fills | monoRemoved | microCount |
|---|---|---|---|---|---|---|---|
| a 2929 R9/S7 | **24 → 3** | 0 → **0** | **36 → 15** | 84 → 62 | 94 | 27 | 1500 → 1567 |
| b seed1 R9/S7 | **25 → 8** | 0 → **0** | **34 → 12** | 90 → 62 | 71 | 26 | 1530 → 1575 |
| c 2929 R11/S9 | **13 → 0** | 0 → **0** | **35 → 7** | 86 → 60 | 78 | 25 | 1415 → 1468 |
| x seed1 R11/S9 (extra) | 5 → 1 | 0 → 0 | — | 76 | 30 | 30 | 1420 |

Remaining `|Δh2|>1` pairs (all **guard-blocked**, not spikes; each would stack
the intermediate cell but create a 3-half-step pair against a *buried* lower
entry in the neighbouring column, so the fill is declined rather than over-fill
the transverse section):
- a: `(u0,v20)h146s157→(u1,v20)h144s151`; `(u-20,v-1)h177s190→(u-20,v0)h175s188`;
  `(u-19,v-1)h177s190→(u-19,v0)h175s188`.
- b: `(u-13,v17)h63s31→(u-12,v17)h61s27`; `(-13,17)→(-13,18)`; `(-12,16)h63→(-12,17)h61`;
  `(-4,-20)h105→(-3,-20)h107`; `(4,20)h143→(5,20)h141`; `(-20,6)h169→(-20,7)h167`;
  `(-20,3)h173→(-20,4)h171`; `(-19,1)h175→(-19,2)h173`.
- c: none.
- Global topmost-only `plan_audit.js` pairs (which also count vertically stacked
  loops ~40-100 halfsteps apart, not walk defects) are 257→247 (a), 284→270 (b),
  216→217 (c). The legit metric is the same-flight table above.

### Task 4 — [6,20,14] one-block step (evidence; healed by P6)

[6,20,14] is air in both param sets (user clicked a neighbouring tread). Around
it (R9/S7 a) final tread tops per half-cell at z=14 (v28/29) are
`u10=42,u11=41,u12=40,u13=40,u14=39,u15=38` — a clean 0.5-per-half-cell run;
`(6,19,14)=micro 0x2c` (h40 top) and `(5,20,14)=0x06` (h41/42). The nearest
same-flight 1-block steps before P6 were
`(u9,v23)h42s7 → (u10,v23)h40s3` at blocks (4,20,11)/(5,19,11) (~3 blocks away)
and `(u4,v20)h47s12 → (u5,v20)h45s8` at block (2,22,10)/(2,23,10).
P6 filled the intermediates: `(5,19,11)` now `0xe0` + `(5,20,11) 0x10` (h41),
and `(2,22,10)` `0x66→0x6e` (h46 at u5v20). No same-flight `|Δh2|>1` pair
remains in x4..8,z12..16 on a/b/c. Dense physical lane walk was already 0 jumps
on all sets and remains 0. If a step is still visible at the clicked view it is
the half-step *profile* / under-stair void (deferred under-fill), not a lane
jump; the cluttered single-quadrant bits there were removed by P6.

### Task 2 — first-tunnel mouth bark: audit complete, policy ESCALATED

**No bark geometry was changed this round** (the current merge-only/mouth policy
is untouched). Voxel-level hole audits remain clean, but they miss *partial-block*
openings, which explain the user's "unrepaired/holes" language.

#### (i) Cuts + overhang cells at the first tunnel (tight footprint = door
footprint; zone = footprint ±2 blocks; ys floor1 = 25 (R9/S7) / 27 (R11/S9))

- a 2929 R9/S7 floor1 `(-1.5,10.7)`: footprint 14, zone 66; **11 RG0 cut-entry
  blocks / 34 entries** in zone; final of those blocks = 4 `stairFull` + 7
  `micro` + 0 air. **1 tread-overhang**: block **(-4,28,8)** (tread by27 h56
  src22, final `micro 0x60`, `above=bark`, `inFoot=false`, backing=cavity).
  Lane dy1/dy2 solid cells in the wide mouth window: **0**.
  RG0 partial micro blocks with cavity behind: **2** — `(0,24,9) 0xc6`,
  `(-4,27,8) 0x60`.
- c 2929 R11/S9 floor1 `(-2.6,12.7)`: zone 70; **17 RG0 cut-entry blocks / 51
  entries** (4 `stairFull` + 13 `micro`). **7 tread-overhangs**, all
  `inFoot=false`, backing=cavity: `(1,25,11)` h50 s13 lane0; `(0,26,11)` h52
  s15 lane0; `(-4,29,10)` h58 s24 lane0; `(-5,30,10)` h60 s26 lane0 (+ three
  non-lane duplicates of the latter cells). Lane dy1/dy2 solid: **3**
  (`(0,26,11)` by25 h51 s14 lane0; `(0,26,11)` by25 h52 s15 lane0;
  `(-4,29,10)` by28 h58 s24 lane0). Partial micro: **5**
  `(1,24,11)0x60 (0,25,11)0x66 (-1,26,11)0x66 (-4,28,10)0x64 (-5,29,10)0x66`.
- Wider mouth-window residual (the previously documented cavity-backed lane0
  class, all `inFoot=false`, backing=cavity): a **14** cells on floors 6/7
  (`(9,59,-1)…(9,62,1)` dy1/2 lane0, `(6,67,7)…(6,68,7)` dy1/2 lane0);
  b 18; c 12 (`(7,80,9)…(7,81,9)`, `(6,80,9)…(6,81,9)`, `(-3,90,11)…(-3,91,11)`);
  x 24. These are **not** floor1 and not in the tight footprint.
- Full-air unbacked RG0 holes in the mouth zones: **0** on a/b/c (HOLESv2,
  `audit_click2_env.js`, backed 8/6/12). But partial RG0 micro blocks with
  empty quadrants and cavity directly behind exist (2 at a floor1, 5 at c
  floor1; 12/26 across all floor mouths) and are visually see-through at
  sub-block scale — voxel-level audits cannot see them.

#### Why current policy leaves them

The click-defect policy intentionally **merges** a tread into an RG0 wall block
outside the tight footprint (tread block becomes `micro`, empty quadrants open
into the RG1 cavity) instead of excavating headroom, because the bark shell is
one block thick and clearing it punches the B2 see-through class. That is what
the user now reports as "excessive/unrepaired, not cleared above the cut": an
overhanging bark block sits at the tread top (e.g. `(-4,28,8)`) and the partial
block shows dark sub-block openings; the stair has no walking headroom there.

#### Options (need 3D guidance before editing; all are code-implementable)

- **A — repair only (no new clearance).** For every RG0 micro merge block and
  every RG0 headroom-air cell in a mouth zone, fill the more-inward RG1
  cavity-air neighbour(s) with `bark` + `protect` (never door/bore cells, never
  reserved system cells). Effect: closes the sub-block see-throughs; overhangs
  and lack of headroom remain. Expected code counts: a floor1 backs 2 blocks,
  c floor1 5; all-floor mouths ~12 (a) / 26 (c) + headroom backs. Does not
  change tread heights, width or graph; validator/bore unchanged.
- **B — mouth-zone clearance (brief's policy) + A backing.** For each
  tread-overhang cell in the ±2 zone, add 3 blocks of headroom above the tread
  top (cap at bore top `ys+2` only if the cell is in the tight footprint — none
  of the current offenders are), then back the opening with A. This gives the
  first-tunnel stair walkable headroom; the bark face is recessed ~1 block with
  bark behind it. Targets: a floor1 1 cell / 15 across mouth zones; c floor1 7 /
  19. Also optionally clears the lane0 cavity-backed residuals (14 a, 18 b,
  12 c, 24 x) — this is the class previously marked **must-not-clear**; needs
  explicit approval because it changes the wall on east-face straights.
- **C — global merged-tread clearance + backing.** Apply B to all RG0 merges
  (a 37, c ~34 blocks, all floors; ~3 headroom cells each) so every merged
  tread is walkable. Biggest visual change (notches along the wall with bark
  backing); still one-block-thick wall + backing, no B2 hole.
- **D — current state only** (P6 + HUD/cache fixes; mouth geometry unchanged)
  pending guidance.
- Larger alternative not attempted: move the ribbon inner radius outward so
  treads no longer merge into RG0 at all (target `faceOuter+0.25` instead of
  `faceOuter−0.25`); this is a schedule/geometry change with validator/graph
  risk and needs explicit approval.

### Acceptance after P6 (on-disk defaults unless noted)

- `node validate_stairs.js`: **60/60 OK, 0 hard failures, 0 warnings**.
- a/b/c (`residual_final_audit.js`): maxStep 0.5, violations 0, transMax 1,
  transViolations 0, balcony arrival/departure 0, debug.holes 0; microCount
  a 1567, b 1575, c 1468. BORE RG0..3 floorFail=0 clearFail=0 on every floor
  (a 156 cells 82 floor/74 stairFull; b 155; c 114). FINAL-STAIR graph
  **1 component**: a 2315/2315, b 2346/2346, c 1999/1999; non-skip station
  misses 0. SURF-CENTRE: a/b 1 component; c 2 components (1902+40) — expected
  Residual-1 grand-doorFloor probe artefact, unchanged. DENSE jumps **0** on
  a/b/c (c lane2 st116 / lane3 st206 stay fixed by P5).
- Width in smoothed frame: min **4** half-cells a/b, **5** c; recess min 4/5
  (unchanged). RG0 unbacked full-air holes: **0** all sets.
- Mouth headroom: a floor1 overhang 1, c floor1 7; lane dy1/dy2 solid
  (wide window) a 14, b 18, c 12 — unchanged/audited, pending escalation.

### Renders (personally inspected)

- R9/S7 set refreshed: `/tmp/opencode/stairs_render/2929/` with new views
  `radial_mouth1_face|side|top`, `radial_area22312(_top)`,
  `radial_area62014(_top)`, plus updated `door1`, `cutaway1`,
  `scene2929.json`, `render2929.html`, `views_debug.json`.
- R11/S9 set refreshed: `/tmp/opencode/stairs_render/2929_R11S9/` (24 PNGs:
  whole/whole_tree/top/side/door1/cutaway1/grand/grand_ctx/radial_straight/
  radial_turn/along_*/mouth/area) + `scene2929_R11S9.json`,
  `render2929_R11S9.html`, `views_debug.json`.
- Before-P6 comparison: R9 mouth `inv_radial_mouth1_face|side|top.png`,
  `inv_radial_area22312(_top).png` etc. in `/tmp/opencode/`; R11 before
  `/tmp/opencode/stairs_render/2929_R11S9_before_p6/` (render_before.html +
  mouth/area PNGs).
- Judgement: P6 is a **visible but modest** improvement in the [2,23,12]
  window — the lone quadrant cube at block (2,23,12) is gone and the inner edge
  is less checkerboarded; single-subcell fills are invisible at normal framing.
  The first-tunnel mouth looks **unchanged** (as expected: bark policy not
  touched) and still shows bark overhangs above the stair and a dark sub-block
  notch at the wall (R11/S9 floor1 especially). Honest caveat: P6 does not fix
  the user's mouth complaint by itself.

### Files changed

- `stair_generator.js`: P6 pass (§3b, after P5) + `healCounts.mono`,
  `healCounts.monoRemoved`, `removedSpikeEntries` → `debug.orphanJitter`
  (`removed:true`). Diff vs archive is P6 + debug counters only.
- `view.html`: script-tag cache-busters + `SCRIPT_VERSION` comment; HUD active
  params line + `window.__activeParams`; `updateClickHud()` on regenerate.
- `HANDOFF_STAIRS.md`: this section. Archives: `archive/view_pre_stale_hud_2026-12-13.html`,
  `archive/stair_generator_pre_monotonicity_2026-12-13.js`.
- `/tmp` only: `check_view_load.js`, `check_view_stored.js`,
  `plan_audit.js` (STAIR_FILE support), `plan_audit2.js`, `hole_audit.js`,
  `mouth_audit.js`, `mouth_evidence.js`, `mouth_inspect.js`, `mouth_cells.js`,
  `stair_proto.js`/`stair_P2x*` experiments, `dbg_*` guard probes,
  `stairs_render/render_views.js` (mouth/area views), `export.js`
  (STAIR_FILE support), before/after render folders listed above.

### ESCALATION — 3D GUIDANCE NEEDED (mouth bark policy)

Per the orchestrator's role split, I stopped before changing bark geometry.
Questions:
1. Choose **A / B / C / D** (or a hybrid) for the first-tunnel bark. My read:
   B is the brief's intent and fixes the user's complaint; A alone only closes
   the dark sub-block openings; C is the consistent generalisation but cuts
   more wall everywhere.
2. If B/C: approve **bark-backing the cleared opening by filling the inward
   RG1 cavity cell(s)** (1 block behind the stair, skipped for door/bore and
   reserved cells). Without this, clearing a one-block-thick RG0 wall is the
   B2 see-through class. With it, the wall face is recessed but closed.
3. If B/C: should the cavity-backed **lane0 dy1/dy2 residuals** on east-face
   straights (14 a / 18 b / 12 c / 24 x cells listed above) also be cleared and
   backed? They are currently documented as must-not-clear; clearing them is
   the only way to make "headroom-blocked lane tread columns in the mouth
   window = 0", but they are not at floor1 and would notch the wall along
   several flights.
4. For R11/S9 floor1 specifically, the overhang cells are lane0
   `(1,25,11) (0,26,11) (-4,29,10) (-5,30,10)` and the partial micros
   `(1,24,11) (0,25,11) (-1,26,11) (-4,28,10) (-5,29,10)`. Are these the
   intended "first tunnel" cells to fix, or should the fix be limited to the
   R9/S7 set the user's stored params produce?

Dumps for the decision: `/tmp/opencode/mouth_ev_a_f1.txt`,
`mouth_ev_c_f1.txt` (all floors), `mouth_inspect.js SEED=2929 R=9 S=7 FLOOR=1`
full voxel layer dump, `plan_audit2.js` focus grids, and the render paths above.

## First-tunnel bark policy implemented: B + A + C-lite (2026-12-13, decision round)

Archives: `archive/stair_generator_pre_mouthback_2026-12-13.js` (canonical
before), `archive/stair_generator_pre_scopeC_2026-12-13.js` (intermediate before
C-lite). Only `stair_generator.js` changed this round for bark; `generate_v2.js`
untouched (catwalk still off), `view.html` untouched (Task 1 stands).
**This supersedes the previous ESCALATION section and the older caveat
"cavity-backed lane0 dy1/dy2 residuals stand by design — clearing them is the
B2 hole class". New policy: cavity-backed overhangs ARE cleared, but only with a
bark backing cell directly behind the face; unbacked clearing is still illegal.**

### Mechanism (bark rebuild in §3b + build step 6)

- **Required clearance (rule 1).** For every surface tread entry whose same-plan
  column has bark (RG0) at `by+1..by+2`:
  - **Scope A** — plan cell in a tunnel-mouth zone (tight door footprint dilated
    ±2 blocks, all floors, nearest floor with the tread in `[ys-5, ys+2]`):
    clear `by+1..by+3`.
  - **Scope B** — lane0 lane-point cell anywhere in the broad mouth station
    window (`mouthYsForSrc`), cavity-backed: clear `by+1..by+2`.
  - **Scope C (C-lite)** — any other tread in the broad mouth station window
    that actually has bark directly above at `by+1`/`by+2` (a real overhang):
    clear `by+1..by+3` as a tooth trim. This is what the MOUTH-HR audit calls a
    blocked tread column; it is limited to the mouth window, not the tower.
  - Never clear: doorFloor/tunnel-floor cells, legitimate bore air
    (`ys+1/ys+2` in the door plan), live stair blocks (step 1 skips
    `blockMasks`), or the **bore-top lintel** — inside the tight footprint
    clearance stops at `ys+2` (`inFoot && y > ys+2` skipped), so the lintel
    above bore air at `ys+3` stays bark.
  - Exterior RG<0 treads keep the original 3-block corridor.
- **Backing (rule 2, A).** Every cleared RG0 cell is validated against a
  radially-inward backing cell (dominant inward axis first, then a second inward
  candidate only when the first is outside/skipped). It is backed if:
  - the straight-behind cell is tunnel floor or bore air (no fill needed), or
  - a solid voxel (bark / innerWall / cavity panel / etc.) at the same y, or
  - an air RG1/2 cell that is filled with `bark` + `protect`.
  Refused if the candidate is RG>=3 (deep cavity/room), a live tread block, or
  an air `reserved` system cell. If no legal backing exists the cell is **not**
  cleared (bark stays; recorded in `debug.mouthBackResiduals`); the final build
  step re-validates on final voxels and restores bark if a planned clear lost
  its backing (`healCounts.backRestored`). Fill order: after headroom airing and
  after the tunnel carve (build step 6), so bore air/door floors are final.
- **Partial RG0 micros (rule 3).** Every RG0 surface tread block also gets an A
  backing behind the block (no quadrant completion); empty quadrants backed by
  bark read as a recessed bark wall, not a hole.
- **Bookkeeping/debug.** `healCounts.backFilled`, `.backRestored`,
  `.backSkipped`, `debug.mouthBackResiduals` (empty on all sets after this
  round). Build step 6 also protects backing bark from later balcony/branch
  systems. Code: bark rebuild (helper `backingCandidates`/`planBacking`, scope
  A/B/C loop, partial-micro loop) and build step 6 (`finalBacking`).

### Audit semantics updated

- `audit_click2_env.js` **HOLESv2** now counts a final-voxel **solid inward
  neighbour at the same y** as backed (A-fill bark, innerWall/cavity panel, or
  existing wall), not the old geometry-only `backingDirect`. Geometry class is
  still printed for reporting; unbacked is still counted separately.
- New `/tmp/opencode/mouth_final_audit.js` reports, per floor, final-voxel:
  cut-entry blocks, overhang cells dy1/dy2/dy3 excluding the inFoot bore-top
  lintel, lane0 dy1/dy2 blocked columns, partial RG0 micros + final backing,
  unbacked RG0 air, and RG0 air/bark/backing counts in the vertical mouth band.
- `mouth_evidence.js` retains the old geometry backing for reference; the final
  audit is the acceptance authority.

### Per-set before → after (mouth audits, final voxels)

`ov` = solid cells directly above a top tread, split dy1/dy2/dy3, excluding
inFoot `ys>=3` lintels; `pm` = RG0 partial micros; `rg0Air/Bark` = RG0 cells in
the ys-2..ys+3 mouth band (not door/bore); `backBark` = RG1 bark directly behind
an open RG0 face.

| set | ov dy1/2/3 | laneDy12 | blocked dy1/2 | blocked dy3 | pm backed | unbacked | rg0Air | rg0Bark | backFilled (restored) |
|---|---|---|---|---|---|---|---|---|---|
| a 2929 R9/S7 | 36/40/34 → **0/0/0** | 23 → **0** | 76 → **0** | 34 → **0** | 27/34 → **34/34** | **0** | 15 → 57 | 520 → 480 | 68 (0) |
| b seed1 R9/S7 | 26/41/31 → **0/0/0** | 16 → **0** | 67 → **0** | 31 → **0** | 23/33 → **33/33** | **0** | 15 → 54 | 524 → 487 | 66 (0) |
| c 2929 R11/S9 | 37/32/24 → **0/0/0** | 14 → **0** | 69 → **0** | 24 → **0** | 30/34 → **34/34** | **0** | 24 → 58 | 369 → 335 | 92 (0) |
| x seed1 R11/S9 | 48/44/38 → **0/0/0** | 23 → **0** | 92 → **0** | 38 → **0** | 35/39 → **39/39** | **0** | 15 → 63 | 371 → 324 | 89 (0) |

Per-floor first-tunnel (audit band ys-2..ys+3):
- a floor1: cut-entry blocks 11 → 11; ov 2/3/1 → **0/0/0**; blocked dy1/2 5 → 0;
  pm 4 backed 3 → 4; rg0Air 4 → 6, rg0Bark 34 → 32; lintel legit 8.
- c floor1: cut-entry blocks 17 → 18 (**bookkeeping**: the rebuild now records
  every RG0 tread-merge entry as a cut, not only the old src-window ones; final
  cleared set below is the real excavation); ov 13/5/2 → **0/0/0**; laneDy12
  5 → 0; blocked dy1/2 18 → 0; blocked dy3 2 → 0; pm 5 backed 4 → 5;
  rg0Air 5 → 12, rg0Bark 36 → 29; lintel 8.
- `audit_click2_env.js` MOUTH-HR (broad window): **0 lane/non-lane dy1/dy2**
  and **0 dy1/dy2/dy3 in the ±2 decision zone** on a/b/c/x. One dy3-only
  residual remains on a (2929 R9/S7): block **(9,60,-2)**, floor6 ys=60,
  tread by57 h115 src117 — a **lane0 scope-B** tread, so the decision clears
  dy1..2 only (it is Chebyshev distance 3 from the tight footprint, outside
  scope A); the dy3 cell is intentionally kept. b/c/x broad-window violations
  are 0. Above-bore-top legit lintels remain (38/40/53/58 cells). HOLESv2
  **UNBACKED=0** every set; backed count rose (e.g. 8→77 on a) because A-fill
  bark is now counted.

### Exact floor-1 cells changed (pre_mouthback → current)

- **a (2929 R9/S7, ys=25, door −1.5,10.7), 10 cells**: cleared RG0
  `(-4,28,8) (-3,28,9) (-4,29,8) (-3,29,9)`; A-fill RG1 bark
  `(0,24,8) (-4,27,7) (-4,28,7) (-2,28,8) (-4,29,7) (-2,29,8)`.
- **c (2929 R11/S9, ys=27, door −2.6,12.7), 20 cells**: cleared RG0
  `(1,25,11) (0,26,11) (1,26,11) (1,27,11) (-4,29,10) (-5,30,10) (-4,30,10)
  (-5,31,10) (-4,31,10)`; A-fill RG1 bark `(0,25,10) (1,25,10) (-1,26,10)
  (0,26,10) (1,26,10) (0,27,10) (1,27,10) (-4,28,9) (-4,29,9) (-4,30,9)
  (-4,31,9)`. (Straight-behind cells are preferred; the earlier diagonal-only
  backing exposed innerWall through the 1-block wall, so the candidate order now
  puts the dominant-axis cell first.)
- All sets: `backRestored=0`, `mouthBackResiduals=[]` — no listed cell failed
  backing. C-lite additional clears are on floors 5/6 (a) and the grand/other
  mouths (c), included in the per-set totals.

### Renders (before = `*_before_mouthback/`, after = labelled sets)

- a before/after: `/tmp/opencode/stairs_render/2929_before_mouthback/` and
  `/tmp/opencode/stairs_render/2929/` — `radial_mouth1_face|side|top`,
  `along_mouth1|b`, `radial_mouth5|6`, `radial_area22312`, `radial_area62014`.
- c before/after: `/tmp/opencode/stairs_render/2929_R11S9_before_mouthback/`
  and `/tmp/opencode/stairs_render/2929_R11S9/` (same view names + standard set:
  whole/whole_tree/top/side/door1/cutaway1/grand/grand_ctx/radial_*/along_*).
- Personal judgement: R11 floor1 is a clear improvement — the bark blocks that
  previously sat on/over the climb at the upper-left and the grey inner-wall
  exposure on the right jamb are gone; the stair now has 2-3 blocks of open
  headroom against a recessed brown wall, with the bore lintel intact. R9
  floor1 shows a smaller but real change (the overhang above the departing
  tread at `(-4,28,8)`/`(-3,28,9)` is cleared and backed). C-lite floors are
  visible as recessed wall sections where a tooth used to overhang. Honest
  caveat: this is a *recessed bark wall*, not added decorative geometry; from
  some angles the 1-block recess reads as a shadowed notch (bark behind it, no
  void). The yellow tunnel floor and white interior remain unchanged.

### Verification after the bark change (a/b/c; x extra)

- `node validate_stairs.js`: **60/60 OK, 0 hard failures, 0 warnings**.
- `residual_final_audit.js`: maxStep 0.5, violations 0, transMax 1,
  transViolations 0, holes 0; FINAL-STAIR **1 component** (a 2315, b 2346,
  c 1999; non-skip missed 0); BORE RG0..3 **0-fail** all floors; DENSE **0**.
- `verify_tunnel_env.js`: TOTAL boreFloorFail=0 boreClearFail=0 on a/b/c.
- P6 unchanged: same-flight `|dh|>1` a3 / b8 / c0, spikes 0; orphanJitter
  106/105/100; `healCounts` now also has backFilled/backRestored/backSkipped.
- `audit_click2_env.js`: MOUTH-HR violations 0; HOLESv2 UNBACKED 0; width min
  unchanged (4 a/b, 5 c).
- `generate_v2.js` untouched; catwalk default `floorBelts=0` retained.

### Files changed / caveats

- `stair_generator.js`: bark rebuild scope A/B/C + `backingCandidates` /
  `planBacking` + partial-micro backing; build step 6 final backing/restore;
  `healCounts.backFilled/backRestored/backSkipped`; `debug.mouthBackResiduals`.
- `HANDOFF_STAIRS.md`: this section. Archives listed above.
- `/tmp` only: `mouth_final_audit.js`, `mouth_evidence.js`, `diff_floor1.js`
  (exact before/after cells), updated `audit_click2_env.js` HOLESv2 semantics,
  updated `render_views.js` (mouth1/5/6 + along_mouth1), before/after render
  folders.
- Caveats: A-fill bark occupies some RG1 cable-cavity cells directly behind the
  stair face (authorised by the decision; bore/door/reserved air are exempt).
  The cleared face is a one-block recess with bark behind it; no unbacked RG0
  air remains. Above-bore-top lintels stay bark by design. C-lite is limited to
  the broad mouth station window; mid-flight overhangs outside it were not
  audited here. Extra set x (seed1 R11/S9) still has its pre-existing 1 isolated
  FINAL-STAIR micro (2 components) — unchanged, not a required set.

## Polish round: entry approach, top-heightfield monotonicity, dy3 global, glowstone, joint glue, departure shelves, 8-neigh backing (2026-12-13, later)

Archives before editing: `archive/stair_generator_pre_polish_items_2026-12-13.js`,
`archive/HANDOFF_STAIRS_pre_polish_items_2026-12-13.md`,
`archive/generate_v2_pre_stair_entry_2026-12-13.js`. The orchestrator's
`archive/stair_generator_2026-12-13_working_pre_polish.js` and its HANDOFF/view copies were
**not** overwritten. `generate_v2.js` changes are limited to the authorised `stairEntryDeg`
registration (NEW_DEFAULTS + addParam, 2 hunks); catwalk default stays `floorBelts=0`.
`TowerStairs` public API unchanged (debug gains fields only). Primary set c = NEW FILE
DEFAULTS `{seed:2929,towerRadius:11,floorSpacing:9}`; regression a/b = R9/S7, x = seed1 R11/S9.

### ITEM 0 — entry approach (new, prepended stations)

Mechanism (`stair_generator.js` §2b, before the tunnel-approach maps): after the main helix
schedule is built, compute from station 0 `C0`, tangent `T0`, outward radial `R0`. Verified
numerically on every set: `dot(T0,R0)=0`, `cross(R0,T0)=+1`, and for `H=-R0` (entryDeg 0)
`cross(H,T0)=-1`, i.e. the required turn is **left** by the Minecraft facing convention
(facing south/+z your left is east/+x). The path is: straight run along `H`, a left circular
arc (radius `RENTRY=1.8` blocks, sweep = signed angle H→T0, 60..120° for ±60° entryDeg), then a
straight run along `T0` into `C0`. `H=-R0` rotated by `stairEntryDeg` with
`(x,z)->(x cos - z sin, x sin + z cos)`: **positive entryDeg rotates the heading from +x toward
+z (clockwise on a north-up map), so at this start azimuth positive swings the foot toward -z**.
The arc start is placed so the first station sits at radial `rC0 + 4.0` (target +4, >= +3).
Entry stations: flat at `startH2`, `kind:'entry'`, `k=0`, `h2=startH2`, width 2 blocks normal to
travel (entry-specific lateral candidate band), and **negative t** (`s-total`, last entry
station t=-0.5, station 0 t=0) so `tAlign/tEnd`/balcony rules are unchanged. Station indices
shift: a/b 229→242, c/x 214→227 (13 entry stations); audits use station objects, not ids.

Entry regression numbers (seed/R/S, entryDeg 0):

| set | first station radial | dot(H_first,T0) | join dot(T_last,T0) | turn | entry stations |
|---|---|---|---|---|---|
| a 2929 R9/S7 | rC0+4.32 (20.30) | 0.0000 (90.00°) | 1.0000 (0.00°) | left | 13 |
| b seed1 R9/S7 | rC0+4.32 (20.13) | 0.0000 | 1.0000 | left | 13 |
| c 2929 R11/S9 | rC0+4.30 (21.99) | 0.0000 | 1.0000 | left | 13 |
| x seed1 R11/S9 | rC0+4.30 (21.81) | 0.0000 | 1.0000 | left | 13 |

`stairEntryDeg` is registered in `generate_v2.js` (default 0, range -60..60, step 1, Stairs).
`entryDeg=±30/±60` were probed for geometry only (headings/turn remain left; first-station
radial +4.06..+5.87). Renders: `entry_fixed` before/after (same camera) shows the old stair
ending abruptly mid-air at the foot and the new 2-wide flat approach that faces the trunk, turns
left and joins; `radial_entry/entry_side/entry_top/along_entry/along_bottom` on every set.
Pinhole closure is explicitly clamped to the entry ribbon (`|lateral|<=1.15`) so the 90° arc no
longer balloons into a fan (earlier prototype had a ~5-block blob; fixed).

**ROOT CROSSING — ESCALATION (see bottom).** The stair generator cannot see generate_v2's root
voxels (no slot index in its ctx). A pre-stair occupancy snapshot (audit wrapper) shows, at
tread level y0/y0+1, pre-existing bark/root blocks under the entry corridor: c 6 approach blocks
(+1 root block directly above a tread at y0+1), a 4, b 3, x 6. Most are the outward tip of the
entrance-flanking root near the join; the first 2-3 stations are clear. `entryDeg=+30` minimised
the c count (3 blocks, 0 over-tread) in the deg sweep (-60..60); entryDeg 0 is kept because the
brief asks for 0 = aimed at the tree. Options in ESCALATION.

### ITEM 1 — top-heightfield monotonicity (new definition) + healing

Definition (probe `/tmp/opencode/hf_probe.js`): per half-cell column, topmost occupied half-cell
from FINAL voxels (micro topmost bit, full top for stairFull/floor/metal that are doorFloor or
grand-plate blocks); orthogonal plan adjacencies. Reported three ways:
- **rawPair**: every orthogonal pair |ΔH|>1 (includes separate turns stacked ~40-120 half-steps
  apart; not walk steps).
- **walkWindow**: 2 <= |ΔH| <= 6 (same vertical flight band).
- **treadSteps**: walkWindow pairs where neither side is a doorFloor/floor-level landing cell
  (micro-micro real tread skips) — the class that must be 0. **landingLips**: one side is a
  solid tunnel-floor/landing top adjacent to the climbing flight (architecture, not a tread
  skip; see ITEM 5 shelves).
Spikes = live orthogonal neighbours exist but none within 6 half-steps and none within 1.

| set | raw before→after | walkWindow | treadSteps | landingLips | spikes |
|---|---|---|---|---|---|
| a 2929 R9/S7 | 162→166 | 18→22 | **1→4** | 17→18 | 0→0 |
| b seed1 R9/S7 | 154→153 | 13→12 | **4→3** | 9→9 | 0→0 |
| c 2929 R11/S9 | 111→111 | 26→26 | **1→0** | 25→26 | 0→0 |
| x seed1 R11/S9 | 93 | 13 | 1 | 12 | 0 |

New healing passes (surface stage, all rawAdd-guarded): **P7** topmost-entry orthogonal
intermediate fill (2..6 half-step window, up to 10 passes, counts `healCounts.hf`); **P8**
isolated-entry pruning (no live 8-neighbour entry within 2 half-steps, not a lane/station cell;
`isoRemoved`); **P9** departure adapted steps (carried-tread lane walk over landEnd..+4, stacks
intermediates into the current lane cell; `departStep`); **P10** stacked-column gap fill
(`colGap`); **P11** tunnel-landing lip shelves (adds hFloor+1 in neighbour cells whose top is
hFloor+2; `landingStep` = a19/b24/c19/x20); plus **build step 9** post-build micro
heightfield repair (micro tops only, station-cell-burial guard; `topRepair` = 25/18/5/9).

[4,22,13] diagnosis (c): block [4,22,13] is `micro 0x01` (single bottom quadrant u8,v26 h45),
unchanged before/after. It is a width-edge quadrant, not a step: lower-flight neighbours are
u8v27 h44, u9v26 h44, u9v27 h44, u7v26 h45 (all |Δ|<=1). The topmost grid is masked by the
upper flight (h164/h165) in the same columns, which is why a naive top-H view cannot see it; the
lower-flight profile is 43,44,44,45,45 (0.5 steps). It is **not isolated** (same-height
neighbour u7v26 h45) and not removable without narrowing the step; visual close-up
`radial_p_42213.png` shows a regular 0.5 staircase, only the known corner-contact under-fill
void remains (deferred). Honest residual: the lone 1/8 cube is still visible as a small inner
edge protrusion at very close range.

Residual treadSteps (all guard-blocked, not forced):
- **a (4)**: `(u-20,v7,h169)↔(u-20,v8,h167)` and `(u-19,v7,h169)↔(u-19,v8,h167)` blocks
  `[-10,84,3]/[-10,83,4]`; `(u-15,v-15,h189)↔(u-14,v-15,h191)` `[-8,94,-8]/[-7,95,-8]`;
  `(u8,v20,h138)↔(u9,v20,h136)` `[4,68,10]/[4,67,10]`. `topSkipStation=8, topSkipTrans=0`:
  the missing intermediate (h168/190/137) would bury a required station-centre tread in that
  column (FINAL-STAIR would miss it), so declined.
- **b (3)**: `(u-20,v7,h168)↔(u-20,v8,h166)` `[-10,83,3]/[-10,82,4]`;
  `(u-20,v6,h170)↔(u-20,v7,h168)` `[-10,84,3]/[-10,83,3]`;
  `(u-17,v-14,h189)↔(u-17,v-13,h187)` `[-9,94,-7]/[-9,93,-7]`.
  `topSkipStation=13, topSkipTrans=4` (station burial / >2 transverse pair).
- **x (1)**: `(u24,v-7,h132)↔(u24,v-6,h134)` `[12,65,-4]/[12,66,-3]`.
- **c: 0 treadSteps.**
Landing-lip residuals: 26 on c (full list in `/tmp/opencode/hf_2929-11-9.txt`), e.g.
`[−1,27,10]h56 ↔ [−1,26,11]h54` (floor1 arrival lip), `[10,72,5]h146 ↔ [10,73,6]h148`
(user's floor6 departure corner), `[5,81,10]h164 ↔ [5,80,9]h162`, `[−11,99,5]h200 ↔
[−11,97,6]h196`. Each is a solid tunnel-floor/landing top beside a climbing flight cell; the
departure lane walk (dense) is 0 jumps, and P11 adds hFloor+1 shelves at the lip. Close-ups:
`radial_mouth1_face.png`, `radial_p_10736.png`, `radial_p_97710.png`.

### ITEM 2 — glowstone tunnel ceilings

`T.SLOTS` already has `glow` = minecraft:glowstone (verified in view.html core; no new slot).
Build step 7: for every final `doorFloor` column, set the block at `ys+3` (directly above the
bore-top air at ys+2) to `glow`, skipping live stair/tread masks, doorFloor cells, reserved
cells, and RG<0 columns beyond the bump face (only actual bore/tunnel columns RG>= -bump).
It intentionally replaces the bark/innerWall/air ceiling block. Counts per floor (glow cells):
- c (R11/S9): `{27:12,36:14,45:15,54:10,63:13,72:16,81:13,90:13,99:14}` **120**.
- a (R9/S7): `{25:12,32:15,39:13,46:14,53:14,60:12,67:14,74:13,81:16,88:11,95:16,102:14}` **164**.
- b (seed1 R9/S7): `{25:11,32:14,39:11,46:14,53:15,60:15,67:13,74:12,81:15,88:12,95:14,102:12}` **158**.
- x (seed1 R11/S9): `{27:13,36:14,45:12,54:11,63:12,72:13,81:12,90:13,99:13}` **113**.
Bore probe unchanged: floorFail=0 clearFail=0 all floors (glow sits at ys+3; ys/ys+1/ys+2
contract untouched). `debug.glowByFloor` + `healCounts.glow` expose the counts.

### ITEM 3 — 3-block headroom over every live tread (global dy3)

The old Scope A (mouth footprint ±2, tread window ys-5..ys+2), Scope B (lane0 mouth window
dy1..2) and C-lite (mouth-window overhang dy1..3) are **retired** and replaced by one global
rule in the bark rebuild: for every topmost live tread column whose plan cell is structural RG0,
clear bark at dy1..dy3 (by+1..by+3) when a legal backing exists (RG0/bore/solid or RG1-2 bark
fill); never doorFloor/bore air; keep the bore-top lintel inside a tight footprint (`y > ys+2`
skipped); never clear without backing. Exterior RG<0 treads keep the original 3-block corridor.
Audit (bark-blocked cells over topmost treads, lintel-excluded): **dy1/dy2/dy3 = 0/0/0 on
a,b,c,x** (before: c 1/3/3 = 7 bark cells; a/b already 0 under the old scope). The all-solid
counts (incl. stacked stair geometry and glow) are reported separately (e.g. c 13 micro + 11
stairFull above buried flights/landings — not bark blocking). Step-6 restore now refuses to put
bark back into dy1..3 over a walk surface (`final-no-backing-above-walk`, no cases this round).
Cut accounting (`cut_scope_audit.js`, archive→current): cuts c 307→321, a 268→279, b 283→296;
RG0 cleared cells c 107→115, a 91→92, b 85→85; footprint-Chebyshev distance distribution
unchanged except +7 cells at distance 3 on c — the global rule only adds cells where bark
actually blocks a tread, it does **not** restore the ±2 mouth dilation. The user's "excessive
mouth carving" is answered by (i) the tight-footprint structural-cut authorisation unchanged,
(ii) no mouth-window-only clearance, (iii) bump-excess trims still allowed anywhere.

### ITEM 4 — joint-to-tree glue as FINAL surface step

Build step 8 runs after headroom/micros/tunnel floors/carve/patch/final backing: for every
non-entry station's lane-0 point, march inward at the exact tread h2 until bark/RG0, and add the
missing half-cell bit(s) at that h2 (micro block OR-update; never above the tread; stops at
solid non-micro / tunnel floor; skips reserved-only air; P2 transverse guard; `glue`=14/8/11/11).
Build step 9 then repairs micro-top pairs created by the glue (see ITEM 1). Joint audit (march
from lane0 to bark at tread height, every plan cell must own a tread within ±1):
- **c 0, x 0** gap stations (before: c 12, a 7, b 11).
- **a 1**: `[-10,86,0]` (u-19,v0,h174) — `reason: transverse` (filling would create a >2
  half-step orthogonal pair vs the stacked lower flight, `transMax` would exceed 1).
- **b 3**: `[-7,30,8]` (u-13,v16,h62), `[-10,84,2]` (u-20,v4,h170), `[-10,85,1]`
  (u-19,v2,h172) — all `reason: transverse`. Listed in `debug.glueResiduals`.
Close-ups `radial_p_m9357.png` (user [-9,35,7]) and `radial_p_m1243m1.png` ([-12,43,-1]) show
cyan tread meeting the bark wall with no see-through notch; the remaining 1.5-block transverse
shelves are sub-block and guard-protected.

### ITEM 5 — departure width / adapted steps

P9 (carried-tread lane walk over landEnd..+4) stacks the missing intermediate(s) into the lane
cell, and P11 adds hFloor+1 shelves at tunnel-landing lips (top hFloor+2 in a neighbour cell),
so the 1/1.5-block interior steps become two 0.5 steps. Departure audit (dense interpolated lane
walk, 0.05-block sampling, entry nearest interpolated h2, first 5 stations after landEnd, all
doors): **0 jumps on a/b/c/x** (before this round it was already 0 on the dense definition; the
coarse one-cell-per-station probe showed ownership artefacts and was rejected as the metric).
The landing-lip top-heightfield pairs (26 on c) are the lateral mouth corners the user saw at
[10,73,6]; P11 shelves (a19/b24/c19/x20) adapt them; the solid tunnel-floor top itself stays at
landing height (2-high bore contract), with global dy3 over the step-out treads outside the
tunnel. Close-up `radial_p_10736.png` shows the new half-step shelf at the yellow tunnel floor.

### ITEM 6 — isolated entry pruning / lone blocks

P8 removes surface entries with no live 8-neighbour entry within 2 half-steps that are not
lane/station cells (recorded `removed:true` in `debug.orphanJitter`, `isoRemoved`). Independent
isolated audit (same definition, not required): **0 non-required isolated entries before and
after on a/b/c**; x removes 2 (pre-existing). User coords:
- [0,84,14] c: `micro 0x80` (u1,v29 top h170) **unchanged**; it is not isolated — the same
  column has h171 (`[0,85,14]` mask 0x63) and neighbours h171/h172. It is a 0.5 shelf at the
  mouth, not a lone floating block; kept (dropping would narrow/step the mouth). Close-up
  `radial_p_08414.png` (small cube at the mouth edge, connected).
- [9,77,10] c: `micro 0x87` unchanged; neighbours [9,77,9] 0x31, [8,77,9] 0x86, [8,78,10]
  0x63 — connected, no drop; the gap complaint is closed by ITEM 7 backing (below).
- [7,77,8]/[7,79,7] c: backing bark was added at `(6,77,7) (6,77,8) (6,78,7) (6,78,8)
  (6,79,7)` (the previously unpatched second side), audit unbacked=0.

### ITEM 7 — backing completeness (8-neighbour), scope tightening, [8,79,8]

`planBacking`/`finalBacking` now classify **all** strictly-inward 8 neighbours (RG0/bump =
solid; tunnel floor/bore air = backed; RG1/2 cavity air = bark fill; RG>=3 room = ignored; live
tread/reserved/out-of-bounds = not usable) and fill **every** RG1/2 air inward neighbour (not
just the dominant axis / first two). Build step 6b additionally backs 1-block recesses: when two
adjacent RG0 cells are both cleared above treads, the deeper RG1/2 cell along the same inward ray
is filled with bark (never tread/door/bore/reserved). Audit:
- 8-neighbour: cleared RG0 air with any open inward RG1/2 neighbour = **0** on a/b/c/x
  (before: a29/b25/c36); two-cell ray-through open = **0** (new audit).
- [8,79,8] (user: patch reduced clearance): the bark block is now **cleared** (RG0, headroom,
  bark-blocked audit 0) and backed by bark at `(6,79,8)` behind the inner cleared cell; before,
  `(8,79,8)`/`(7,79,8)` were solid bark over the tread and the second-side patch was missing.
  Close-up `radial_p_8798.png`: recessed bark wall, no see-through.
- Mouth scope tightening: the ±2 mouth dilation is no longer used for clearance at all (global
  dy rule); the tight door-square footprint still authorises structural RG0 cuts, and bump-excess
  trims remain allowed anywhere. Cut counts above (ITEM 3) show the change is modest (+14/+11/
  +13 cells) and only where a tread is blocked.

### Acceptance (final, sets a/b/c, x extra)

- `node validate_stairs.js`: **60/60 OK, 0 hard failures, 0 cases with warnings**.
- Stair checks a/b/c/x: maxStep 0.5, violations 0, transMax 1, transViolations 0,
  balcony arrival/departure 0, debug holes 0; microCount a 1683, b 1687, c 1574, x 1518.
- FINAL-STAIR graph (8-neighbour): **1 component all sets** — a 2381, b 2407, c 2061,
  x 2063; non-skip station misses **0**; grand doorFloor tops in main a/b 60/60,
  c/x 40/40-52/52. 4-neighbour cross-check (same nodes): a 2 comps (2380+1 isolated
  sub-block node), b 1, c 1, x 3 (2061+1+1, the 2 pre-existing isolated micro nodes);
  non-skip station reached = 0 missed on all sets under both definitions. SURF-CENTRE
  a/b/x 1 comp; c 2 comps (1992+40) = the known grand-doorFloor centre-polyline artefact.
- Bore RG0..3: floorFail=0 clearFail=0 all floors (a 156, b 155, c 114, x 112); dense lane
  jumps **0** all sets.
- Headroom bark-blocked dy1/2/3 = 0 all sets; backing8 open = 0 and deep ray-through = 0 all
  sets; isolated non-required = 0 all sets; joint gaps c/x 0, a 1 / b 3 transverse-guarded;
  departure dense lane jumps 0 all sets; glowstone present on every floor (counts above).
- Heightfield at polish time: c treadSteps **0**, spikes 0; a 4, b 3, x 1 residuals (coords
  above). These a/b/x values were later reduced by the P7 fixpoint pass — see "P7 fixpoint"
  below (final: a 0, b 1 genuine station guard, c 0, x 0). Landing lips (c26/a18/b9/x12)
  are listed/classified, not same-flight tread skips.
- `generate_v2.js`: only the two `stairEntryDeg` hunks; catwalk `floorBelts=0` retained.
- Entry: param registered, headings/left-turn/first-station distances/root check reported;
  bottom renders before/after inspected.

### Renders (personally inspected)

- c refreshed `/tmp/opencode/stairs_render/2929_R11S9/`: whole, whole_tree, top, side, door1,
  cutaway1, grand, grand_ctx, radial_straight/turn, along_straight/turn/depart1/bottom,
  along_entry, radial_entry, entry_side, entry_top, entry_fixed, entry_fixed_top,
  radial_mouth1_face, and all ITEM 1/4/5/6/7 defect windows
  (`radial_p_42213, _1267m1, _10736, _97710, _08414, _7778, _8798, _m9357, _m1243m1`).
  Before set `/tmp/opencode/stairs_render/2929_R11S9_before_polish/` (archive generator, same
  fixed entry camera + same defect views).
- a `/tmp/opencode/stairs_render/2929_R9S7_new/`, b `/tmp/opencode/stairs_render/seed1/`
  (whole/whole_tree/top/side/door1/cutaway1/grand/grand_ctx/radial/along/entry views).
- Judgement: entry fixed-camera before = stair ending abruptly in mid-air; after = 2-wide flat
  approach facing the trunk with a left turn onto the helix (clear improvement, root tip still
  merges at the join — see ESCALATION). [4,22,13] render shows a regular 0.5 staircase; the
  residual lone quadrant is a small inner-edge cube (honest caveat). [10,73,6] now has a cyan
  half-step shelf at the yellow landing lip; [9,77,10]/[0,84,14] read as connected mouth
  treads, not floating cubes; [-9,35,7]/[-12,43,-1]/[7,77,8]/[8,79,8] show cyan meeting bark
  with bark behind (no dark see-through). whole/top views remain washed-out/ghosted and cropped
  from the canopy exactly as before (no regression; the mid-height cyan clump is present in the
  before set too). Corner-contact riser voids under treads remain (under-fill deferred).

### Files changed / probes

- `stair_generator.js`: entry prepend (§2b), entry rasteriser branch, P1 skip for entry,
  rampSegs start step, P7/P8/P9/P10/P11 healing, global dy3 bark rebuild + 8-neigh planBacking,
  build steps 6 restore guard, 6b deep backing, 7 glowstone, 8 final joint glue, 9 post-build
  micro repair; healCounts gains hf/isoRemoved/departStep/departGuard/Has/Reject/colGap/
  landingStep/deepBack/topRepair/topSkipStation/topSkipTrans/glow/glue; debug gains
  glowByFloor/glueResiduals/departDetected.
- `generate_v2.js`: `stairEntryDeg:0` in NEW_DEFAULTS + addParam, plus the section 7b entry
  root-tip trim hunk below.
- `view.html`: cache-buster `SCRIPT_VERSION`/script tags bumped `20261213a` -> `20261213b` ->
  `20261213d` (generate_v2 trim band).
  (stair_generator changed; the Task-1 rule requires bumping both generator tags). UI
  defaults unchanged, no viewer logic edited.
- `HANDOFF_STAIRS.md`: this section. Archives listed at top.
- `/tmp` probes: `entry_probe.js`, `entry_audit.js`, `hf_probe.js`, `polish_audit.js`,
  `departure_audit.js`, `cut_scope_audit.js`, `root_trim_audit.js`, `p7_probe.js`, `dump_local2.js`, `shots.js`,
  `render_set.sh`; outputs `residual_polish_final.txt`, `polish_<set>.txt`, `hf_<set>.txt`.
  Renders/scenes as above.

### Remaining caveats

- Entry root tip still merges at the join (root voxels invisible to the stair generator);
  see ESCALATION.
- Heightfield treadSteps a=4/b=3/x=1 and joint gaps a=1/b=3 are guard-blocked
  (station-burial / transverse >2), with coords and close-ups.
- 26/18/9/12 landing-lip top-H pairs remain by design (solid tunnel-floor top beside the
  climbing flight); P11 shelves adapt the walk, the flat top cannot move without a bore/floor
  redesign.
- [4,22,13]/[0,84,14] lone 1/8-quadrant cubes remain (connected width-edge/shelf cells).
- whole/top views still ghosted/cropped by the canopy; catwalk-on still unverified; tunnel door
  furniture and under-stair fill remain deferred.

### ESCALATION — entry/root placement needs 3D guidance (RESOLVED: option 3 implemented; see 'Entry root-tip trim' below)

The stair generator cannot read generate_v2 root voxels (its ctx has no SLOT_INDEX). With the
new entry (entryDeg 0, first station at rC0+4.3), a pre-stair snapshot finds these pre-existing
bark/root blocks under the approach corridor at tread level (y0..y0+1):
- c: approach blocks `12,18,14` `12,18,15` `13,18,14` `13,18,15` `14,18,15` (+ `12,19,14` above a tread).
- a: 4 approach blocks; b: 3; x: 6 (all near the outward tip of the entrance-flanking root).
The first 2-3 entry stations are clear; the crossing is near the join where the root tip meets
the first tread. In the fixed-camera render the path passes in front of the root and the tip
merges at the join (no visible hole), but a root block above the tread at (12,19,14) is cleared
by the 3-block headroom policy, i.e. a small root notch.
Options (choose):
1. **Accept** the root-tip merge: the foot now starts 4.3 blocks out in the open and turns left;
   only the join touches the root (current state). No generate_v2 change.
2. **Default entryDeg=+30** (fewest crossings on c: 3 approach blocks, 0 above tread; sweep
   -60..60 tested). Foot still left-turning, first station +4.16; parameter semantics unchanged
   but no longer "0 = straight at the tree".
3. **Carve/skip roots near the stair foot in generate_v2** (needs explicit authorisation; would
   be a new generate_v2 hunk outside the stairEntryDeg registration): e.g. when placing the
   entrance-flanking root, trim its outer tip inside a cone around `th0`/the new entry corridor.
4. **Extend the stair ctx** with a root-occupancy query so the entry can steer within a small
   azimuth band automatically (API/debug addition; needs authorisation and changes param
   semantics).
My recommendation: option 1 for this round (visual foot is fixed; the tip merge is at the join
and not a hole), with option 2 as the cheap parameter-only alternative if the user wants the
foot completely off the root.


### Entry root-tip trim — guidance decision (option 3), entryDeg stays 0

**Decision (orchestrator/Muse):** implement option 3 (targeted magicRoot trim in
`generate_v2.js`) and keep `stairEntryDeg=0`. Rationale: the crossing is at the JOIN azimuth
(a root arm points at the start azimuth radial line); rotating the foot only reduces crossings
(6->3) and breaks the clean "0 = straight at the tree" parameter semantics; accepting leaves
the root-tip notch. Root arms are decorative generate_v2 elements and the user has authorised
cutting tree material where the stair walks (bark precedent). Trim ONLY magicRoot voxels inside
the entry corridor is the minimal general fix.

**Implementation:** `generate_v2.js` section 7b, immediately after `const sr = stair.build(...)`
(roots are authored in section 3, all `magicRoot` writes are before `stair.build`; the trim is
therefore the later of the two — verified by final-voxel audit). Corridor centreline is
`sr.stairPath`: all `kind:'entry'` stations (t<0) plus the first 6 regular stations after the
join (t>=0, still schedule order; note t itself is not a block distance on the helix — a `t<=3`
filter wrongly included half the tower and was rejected). A block is in the corridor if **any of
its four plan half-cells** is within **`ROOT_TRIM_BAND = 1.6` blocks** of that polyline
(tread edge + 0.6 clearing margin); y is limited to `[y0, y0+2]`; only `SLOT_INDEX.magicRoot`
is set to air with `air(x,y,z,true)`. Stub count: remaining ground-slab magicRoot within 2.5
blocks of the corridor with no 26-neighbour magicRoot outside the band and none below y0.
Result is exposed as `info.rootTrim = {cells, cellsList, stubCells, stubList}`. No stair-side
headroom/backing rule was changed. (Band was initially ±1.2 per the first decision; widened to
±1.6 per Muse follow-up because the 1.5–1.8-block root shoulder sat only ~0.5 blocks from the
tread edge at the join.)

**Before/after root-crossing audit (FINAL voxels, definition above; band 1.6):**

| set | pre-stair snapshot (old tread-column method) | final corridor magicRoot BEFORE trim | trim cells | final AFTER trim | stubs |
|---|---|---|---|---|---|
| a 2929 R9/S7 | 4 | 5 | **5** | **0** | 0 |
| b seed1 R9/S7 | 3 | 5 | **5** | **0** | 0 |
| c 2929 R11/S9 | 6 | 13 | **13** | **0** | 1 |
| x seed1 R11/S9 | 6 | 13 | **13** | **0** | 1 |

Trimmed cells are the 3-high root shoulder/arm at the join (c/x: 12 cells in the
`9..12,18..20,12` wall + `14,18,14`; a/b: `8,18..20,11`, `12,18,11`, `13,18,12`). Stub flag:
one upper-cell stub on c/x at `(13,19,12)` — it is **not floating**: it stands on the remaining
`(13,18,12)` magicRoot which stands on mesaTop, a supported 1x2 edge pillar; reported per
guidance and not chased. No stub on a/b. `entryDeg` default remains 0; entry headings/distances
are unchanged (`dot(H,T0)=0`, join dot 1.0, first station rC0+4.30..4.32). Headroom audit over
entry treads: bark-blocked dy1/2/3 = 0 (global audit), final magicRoot in the ribbon = 0, so 0
headroom-blocked entry treads. The corridor now has ~0.6 blocks clear beyond the tread edge
before the root shoulder starts.

**Renders:** post-trim `entry_fixed`, `entry_fixed_top`, `radial_entry`, `along_entry` overwritten
in `/tmp/opencode/stairs_render/2929_R11S9_post_roottrim/` and
`/tmp/opencode/stairs_render/2929_R9S7_post_roottrim/` (a set uses radial_entry/along_entry;
entry_fixed is an R11-only fixed camera). Inspected: the root shoulder is gone from the path
edge, leaving ~0.6 blocks of clearing; the 2-wide flat pad still faces the trunk and turns left;
no root/notch over treads; the one supported edge pillar is visible only as root material at the
trim boundary. Pre-widen (band 1.2) images are the polish-round `2929_R11S9/` and
`2929_R9S7_new/` entry views (identical to each other there); the pre-polish
`2929_R11S9_before_polish/entry_fixed.png` shows the old stair ending abruptly mid-air.
Archive before the trim hunk:
`archive/generate_v2_pre_entry_root_trim_2026-12-13.js` (diff current vs that archive = only the
7b trim + `rootTrim` info field); diff vs
`archive/generate_v2_pre_stair_entry_2026-12-13.js` = stairEntryDeg hunks + 7b trim (+
pre-existing uncommitted doorPanel/floorBelts changes from earlier rounds).


### P7 fixpoint — iteration-cap residuals removed (2026-12-13, later still)

**Problem (tower-validator instrumented audit):** the fixed pass caps in the healing chain left
artificial residuals. On set a, mid168/168/137 and on x mid134 were **not** guard-declined: a
pass raised a neighbouring cell (e.g. a `(-20,7)` 168->169, `(-19,7)` 168->169, `(8,20)`
137->138; x `(24,-5)` 134->135) and the |Δ|=2 pair existed only after the cap stopped iterating.

**Fix:** the six healing loops that can cascade were changed from fixed caps to **fixpoint**
(iterate until a full pass makes zero fills/removals), with a safety max of **64** and a
`healCounts.*Safety` counter per loop:
- P2 orthogonal cliff fill (was 2), P5 diagonal cliff fill (was 3), P6b late orthogonal fill
  (was `MONO_PASSES=12`), P7 topmost heightfield fill (was 10), P10 stacked-column gap fill
  (was 4), and build-step-9 post-build micro top repair (was 8). P8/P9/P11 were already
  single-pass / non-cascading; pinhole closure (4) is left unchanged.
- **No safety max was hit on any set** (`cliffSafety/diagCliffSafety/monoSafety/hfSafety/
  colGapSafety/topRepairSafety` all absent/0).
- **One guard nuance was required to match the validator evidence:** the top-repair
  station-burial guard previously skipped if *any* station in the plan cell had h2 more than 1
  from the candidate mid, including stations far below a stacked flight (e.g. the ground-floor
  station h70 in cell `(-20,8)` on a). That false-blocked the a mid168 fill even though the
  station was already buried. The guard now only skips when a station in that cell is at/just
  below the **current column top** (`hh >= curTop-1`) — i.e. when raising the top would actually
  bury the live station tread. Genuine guard blocks (b station 190 h164 at the lower cell) are
  preserved. `topSkipTrans`/transverse guards are unchanged.

**Final top-heightfield (final voxels):**

| set | rawPair | walkWindow | **treadSteps** | landingLips | spikes | before fixpoint |
|---|---|---|---|---|---|---|
| a 2929 R9/S7 | 164 | 20 | **0** | 20 | 0 | 4 (mid168 x2, mid190, mid137) |
| b seed1 R9/S7 | 151 | 10 | **1** | 9 | 0 | 3 |
| c 2929 R11/S9 | 111 | 26 | **0** | 26 | 0 | 0 |
| x seed1 R11/S9 | 92 | 12 | **0** | 12 | 0 | 1 (mid134) |

- a: mid168 pairs and mid137 pair are gone; mid190 is also gone (the lower cell `(-15,-15)`
  had no station near the top — the old guard's h94 station was a false block). **a = 0**, better
  than the target 1.
- b: **1 remains**, the genuine station-burial guard:
  `(u-20,v9,h167) ↔ (u-20,v10,h165)` blocks `[-10,83,4]/[-10,82,5]`; the lower cell owns
  station 190 at h164 (the floor-9 landing), so raising it to h166 would bury that required
  tread (FINAL-STAIR miss). `topSkipStation=3`, `topSkipTrans=0`. The other two b pairs were the
  same far-below-station false block and are now filled (b 3 -> 1, better than target 3).
- c 0, x 0.
- Micro deltas: a 1683 -> **1691** (+8), b 1687 -> **1701** (+14), c 1574 -> **1575** (+1),
  x 1518 -> **1520** (+2). orphanJitter list grows accordingly (a111/b118/c104/x128) — debug
  only, not a surface defect.

**Regression after fixpoint:** `validate_stairs.js` **60/60, 0 warnings**; FINAL-STAIR 1 comp
(a2382/b2408/c2061/x2063), non-skip misses 0; bore 0-fail (156/155/114/112); dense 0; spikes 0;
headroom dy1/2/3 0/0/0; backing8 open/deep 0; isolated 0; joint c/x0 a1/b3; glow
120/164/158/113; departure 0; maxStep 0.5, transMax 1. Cache-bust `view.html` `20261213d` ->
**`20261213e`**. Files changed this turn: `stair_generator.js` (fixpoint loops + guard nuance),
`view.html` (cache-bust), `HANDOFF_STAIRS.md` (this section). No other polish item reopened.

## Rootstart round: entry approach removed, root-selected start, bark micro-materials, C/D repairs (2026-12-13, rootstart)

Archives untouched: `archive/stair_generator_2026-12-13_pre_rootstart.js`,
`archive/generate_v2_2026-12-13_pre_rootstart.js`, `archive/view_2026-12-13_pre_rootstart.html`.
Final hashes (round bytes): `stair_generator.js` `1886d002a20f654f78efda3e5419527c9b470b9bce670f03f854aca2ef88c733`,
`generate_v2.js` `183926de824a158a94e4e2a5b66906e5a754fd18624c60b061ad4f3c5dd8d9ec`,
`view.html` `ccce6eb5b84d66c2f1ff2c53249f3cf56a1d645d055d0b34235c7c5abea7ceb0`.
Cache-bust `view.html` `20261213e` -> **`20261213f`**. Catwalk still `floorBelts=0`.

### ITEM A — entry approach removed; root-selected start

**Entry removal.** The whole polish-round entry prepend is gone: `stair_generator.js` §2b
(entry stations, RENTRY/ENTRY_EXTRA arc, negative-t), the entry rasteriser branch, entry
pinhole clamp, entry glue skip and entry outer-march gates. Stations return to starting at
index 0 on the helix; no negative t, no flat ground platform. `generate_v2.js` no longer
registers `stairEntryDeg` (NEW_DEFAULTS + addParam removed). Station counts: a/b **229**,
c/x **214** (matches the pre-entry schedule).

**Root selection.** `root()` records `{a0,len,rise,thick,wig,key}` for every arm call
(entrance pair, random roots, ley roots; the vertical anchor-root loop is excluded). After
`bumpF` exists, the arm whose `a0` is angularly closest to `P.stairStartDeg` (still
20->60 load override; the slider is now a PREFERRED azimuth) is chosen. The stair foot
azimuth is the chosen arm's centreline azimuth at the actual foot radius:
`faceR` from the RG0/bump ray at y0, `rC = faceR+0.5+G+1`, `tFoot=(rC-(R-0.5))/len`,
`th0 = a0 + wig*sin(3*tFoot)`. This is the "actual foot azimuth"; it is always within the
arm half-width. `ctx.rootStart` carries the chosen arm; `info.rootStart` reports a0/foot
azimuth/params.

| set | prev deg | chosen root a0 | foot azimuth | offset | len/rise/thick/wig/key | rootstart stations |
|---|---|---|---|---|---|---|
| a 2929 R9/S7 | 60 | **39.481°** | 48.068° | +8.59° | 12.10/6/2.8/0.15/magicRoot | **6** (0..5) |
| b seed1 R9/S7 | 60 | **39.481°** | 47.456° | +7.98° | 12.10/6/2.8/0.15/magicRoot | **7** (0..6) |
| c 2929 R11/S9 | 60 | **39.481°** | 47.911° | +8.43° | 12.10/6/2.8/0.15/magicRoot | **6** (0..5) |
| x seed1 R11/S9 | 60 | **39.481°** | 46.999° | +7.52° | 12.10/6/2.8/0.15/magicRoot | **7** (0..6) |

All four choose the entrance-flanking magicRoot at `thE+0.34` (20.5° from the preferred
slider). `station0.kind='start'`, `rootStart:true`; other rootstart stations are
`kind='rootstart'`. First station radial is the normal rC (no +4 entry offset);
bottom camera now frames the root/foot (`radial_rootstart` renders).

**Rootstart carve/texture.** Stations with centreline plan distance <= arm `thick` and
index < 10 are flagged. Schedule/heights are UNCHANGED (no tip-to-trunk climb). Build
step 1b clears ONLY rootstart tread columns dy1..3 and only where the slot is
bark/barkAccent/magicRoot; final-voxel check: magicRoot/bark in rootstart tread columns
dy1..3 = **0** on all sets. Root-arm top profile dump (first 8 stations, tread top vs arm
top at the station radius) never exceeded tread+3 for >3 consecutive stations, so the
ESCALATION trigger did **not** fire (arm tops are roughly tread+0..+2 early, then below).
§7b is now a rootstart safety net on the first 6 regular stations (band 1.6, magicRoot
only, y0..y0+2) and SKIPS any plan cell in `sr.rootStartPlan`: trim cells
c/a/b/x = **15/11/9/11**, skipped rootstart cells **14/14/17/18**, stubs **0/0/0/0**
(the old stub flag false-positived on supported rootstart cells; those are now excluded).

### ITEM B — bark microblock material

`stair_generator.build()` records per-quadrant bark material during mask assembly:
a quadrant is bark if `barkStep(u,v,h2)` (bump bark), block `RG>=0`, OR the original
voxel slot before the micro overwrite is `bark`/`barkAccent`/`magicRoot`. It returns
`sr.microMaterials` (Map<voxel index, Array(8)>) with `SLOT_INDEX.bark` (bark slot) for
those corners and null otherwise; `generate_v2` exports it as `res.microMaterials`.
Only micro quadrants change; stairFull/full blocks keep stairFull material. The view.html
3D preview already groups micros by per-corner material (`microMaterialView`), so the
preview now shows bark on those cubes.

Counts on final voxels (bark quadrants / blocks with bark / microMaterials map size):

| set | bark quadrants | bark blocks (all/partial) | map | FMP micro parts |
|---|---|---|---|---|
| a | 250 | 103 (97/6) | 121 | 1544 |
| b | 271 | 103 (99/4) | 120 | 1547 |
| c | 279 | 119 (115/4) | 135 | 1362 |
| x | 313 | 126 (121/5) | 143 | 1405 |

Schematic BOM now contains `ForgeMicroblock:microblock@516#tile.TFLog_3` with exactly the
quadrant counts (themed palette bark = TwilightForest Darkwood). `fmpMaterialKey` was
extended: a `namespace:tile.*` name is stripped to `tile.*` (FMP registers 1.7.10 mod
blocks under their unlocalised name), same rule previously verified for Thaumcraft.
**Caveat:** `tile.TFLog_3` still needs an in-game FMP material check on GTNH (if the
server's microblocks.cfg name differs, the part renders as the missing-material checker).
Spot checks: c rootstart block (11,18,13) mask 0x86 has bark on bits 1/2/7;
(11,19,13) 0x10 bark; a/b/x rootstart first-station blocks likewise all bark on their set
bits. Exact 8-corner bark blocks collapse to a full bark block on export.

### ITEM C — external-curve landing notch

Diagnosis: the "hole" is a missing **outer-lane half-cell at a flat landing's convex
corner** where the last climb step (h-1) meets the mouth (h). In the archived entry
geometry it was block (-10,33,11) (single micro 0x2 over h67/68 neighbours). In the new
rootstart geometry the analogous notch moved to block (-10,36,11): u-20,v22 at h74 was
missing while u-20,v21 (h74) and u-19,v22 (h73) existed.

Fix: **P12 landing outer-corner miter fill** — for each `kind='land'` station, an empty
plan half-cell just outside the ribbon (`rC+0.85 < r < rC+2.2`) with an exact-height
neighbour AND a one-half-step-lower neighbour is filled at the landing height
(`rawAdd`, transverse guard kept). Filled cells: c **2**, a **0**, b **1**, x **2**.
c (-10,36,11) now has `u-20v22 h74` + `u-19v22 h73` (mask 0x6), i.e. the external edge is
monotonic. Landing-corner notches before -> after: c 2->0, a 0->0, b 1->0, x 2->0.
Close-up `rootstart_c/radial_c_hole.png` (focus (-10,36,11)); before
`rootstart_before_c/radial_c_hole_before.png` (focus (-10,33,11)).

### ITEM D — [4,22,13] / [4,21,12]

Before (archived entry geometry): [4,22,13] = micro **0x01** (u8v26 h45 lone width-edge
cube), [4,21,12] = micro 0x40 top quadrant (unfilled notch). The rootstart start rotates
the helix, so those exact blocks are no longer on the flight: after, [4,22,13] is **air**
(the lone quadrant is gone) and [4,21,12] is solid **bark** at y21 (notch closed).
Verified in `d_before.txt`/`d_after.txt`; close-ups `rootstart_before_c/radial_d_*_before.png`
vs `rootstart_c/radial_d_*.png`. The general class was also addressed by **P13 redundant
low width-entry trim** (a stacked lower entry that duplicates a plan cell while a higher
entry within 1 of its offending neighbour exists is removed; non-station-centre only).
b `lowTrim=1` removes the (-20,8) h170 width edge that caused the b transMax 1.5 pair;
b transMax is back to 1 / 0 violations. No other set needed a lowTrim.

### Additional build repairs (needed to keep the contract with the new start)

- **P11 cover trim** (b `coverTrim=2`): a repair/glue top bit that sits one half-step
  above its own planned surface entry and hides that intermediate (false |dH|=2 tread
  pair) is removed, iterated to fixpoint; never a station-centre tread.
- **Build step 12 bore re-clear**: any non-air block in a doorCell at ys+1/ys+2 (RG0..3)
  is re-aired after glue/top-repair and removed from blockMasks/microMaterials. b
  `boreClear=1` (floor 6 cell (9,61,2)); bore floor/clear fail = 0 on all sets.
- **Top-repair reserved exception**: a reserved target cell is allowed when its plan
  block already carries a live stair column within the flight band; fixes the c
  u24v3 h148 <-> u24v4 h150 residual (the old silent reserved skip).

### FINAL acceptance (exact final hashes above)

- `node validate_stairs.js`: **60/60 cases, 0 hard failures, 0 warnings**.
- Stair checks: maxStep 0.5, violations 0, transMax **1**, transViolations **0**,
  balcony arrival/departure 0, debug holes 0; microCount a **1615**, b **1622**,
  c **1452**, x **1500**; stations 229/229/214/214.
- FINAL-STAIR (8-neighbour): **1 component all sets** (a 2288, b 2293, c 2006, x 2041);
  nonSkipMissed **0** all; SURF-CENTRE 1 comp all.
- Bore RG0..3: floorFail 0, clearFail 0 all sets (a145/b146/c115/x114 cells).
- Dense lane jumps: a/b/c **0**; x **1** (extra set): lane0 @st157 plan (21,9)h153 ->
  (21,11)h155 (u21v10 has no plan entry; extra-set caveat).
- Top heightfield (final voxels): treadSteps **a 0, b 1, c 0, x 0**; spikes **0** all.
  b residual is the genuine station-burial guard `(u4,v20,h148) <-> (u5,v20,h146)`
  blocks `[2,73,10]/[2,72,10]`: the mid h147 would have to stack under the h148 bit in
  the same block, so the topmost pair remains |dH|=2 (documented, not forced).
- Headroom bark-blocked dy1/2/3: a **0/0/0**, b **0/0/0**, c **0/0/0**, x **0/0/1**
  (extra set: bark at (9,67,-6) over a dy3 tread; no-backing/lintel policy kept).
- Backing8 open inward 0 / deep ray-through 0 all; isolated non-required 0 all;
  joint gaps **0 all** (a/b now 0 too); departure dense 0 all; glow every floor
  (a154, b149, c119, x116 cells); no flat entry platform (station0 at the face,
  kind 'start').
- Entry audits retired: no entry stations/negative t/entry rasteriser; `stairEntryDeg`
  no longer exists (old saved values are ignored).

### Renders (personally inspected)

- `/tmp/opencode/stairs_render/rootstart_c/` (final): whole, whole_tree, top, side,
  door1, cutaway1, grand, grand_ctx, radial_straight/turn, along_straight/turn/bottom,
  radial_rootstart, radial_rootstart_side, radial_rootstart_top, radial_bottom,
  entry_fixed, radial_c_hole, radial_c_hole2, radial_d_drop, radial_d_fill.
- `/tmp/opencode/stairs_render/rootstart_a|b|x/`: whole, side, radial_rootstart,
  along_bottom, radial_straight, radial_turn (final bytes).
- Before: `/tmp/opencode/stairs_render/rootstart_before_c/` (archived entry generator):
  whole, entry_fixed, C/D before views; plus the older `2929_R11S9/entry_fixed.png`
  (flat entry platform) and `2929_R11S9_before_polish/entry_fixed.png` (abrupt foot).
- Judgement: old entry_fixed shows the flat 2-wide pad/blob at ground level (the user's
  complaint); the new radial_rootstart shows the staircase foot merging into the bark
  root arm with no ground platform, root material visibly carved/held under the first
  treads. C close-up shows the filled outer corner (no notch); D close-up shows the
  flight clean at (4,22,13) (now air) and solid bark at (4,21,12). The geometry debug
  renderer still paints stair cubes cyan (it is not the palette viewer); the view.html
  preview now applies the per-corner bark material.

### Files changed

- `stair_generator.js`: entry removal; rootstart flag/carve (§2c, step 1b); bark
  microMaterials; P12 landCorner; P13 lowTrim; P11 coverTrim; step 12 bore re-clear;
  top-repair reserved exception; `_` debug fields (`rootStartStations`,
  `rootStartBlockPlan`). `TowerStairs` API unchanged.
- `generate_v2.js`: `stairEntryDeg` registration removed; root-arm recording + root
  selection + foot-azimuth th0; ctx `rootStart`/`barkSlots`/`barkSlot`; `res.microMaterials`;
  §7b rootstart corridor; `info.rootStart`.
- `view.html`: `fmpMaterialKey` namespace:tile.* rule; cache-bust **20261213f**.
- `HANDOFF_STAIRS.md`: this section.

### Caveats

- x (extra) dense lane jump 1 and headroom dy3=1; a/b/c are clean on both.
- b treadSteps 1 is the genuine station-burial guard above (a/c/x 0).
- Bark FMP key `tile.TFLog_3` needs an in-game GTNH microblocks.cfg check (bark slot
  themed palette). Preview/export otherwise correct.
- Under-stair corner-contact voids and tunnel door furniture remain deferred.

### Root-stub clearing (§7c, 2026-12-13 follow-up)

Archives before this round: `archive/stair_generator_2026-12-13_pre_stubclear.js`,
`archive/generate_v2_2026-12-13_pre_stubclear.js`,
`archive/view_2026-12-13_pre_stubclear.html`,
`archive/HANDOFF_STAIRS_pre_stubclear_2026-12-13.md`.
Final hashes: stair `1886d002a20f654f78efda3e5419527c9b470b9bce670f03f854aca2ef88c733`,
generate_v2 `32fddf9edcc0632c0745405c18d0ebce07fe08b02c59ca371a70a7d3d37385f1`,
view `c97bd1baf4b2e531a535260b03de03fa1c516694183639f248215683fd15fd92`;
cache-bust **20261213g**.

**Diagnosis confirmed.** [13,18,15] is the outer segment of the chosen entrance-flanking
root arm, severed by the stair ribbon slot at the rootstart junction. Ground-slab
components (magicRoot, y0..y0+3, **26-connectivity among slab cells**; trunk-connected =
cell on/plan-adjacent to the RG0 trunk ring or 26-adjacent to a bark/barkAccent voxel,
diagonals included; upward magicRoot at y0+4 reported but not treated as a trunk link):

| set | slab root cells | components | disconnected stubs | stub cells |
|---|---|---|---|---|
| a 2929 R9/S7 | 391 | 6 | **1** | `[13,18,12] [13,18,13] [12,18,13]` (size 3) |
| b seed1 R9/S7 | 321 | 6 | **1** | `[13,18,12] [13,18,13] [12,18,13]` (size 3) |
| c 2929 R11/S9 | 458 | 5 | **1** | `[14,18,13] [14,18,14] [14,18,15] [13,18,15]` (size 4) |
| x seed1 R11/S9 | 405 | 5 | **0** | none (target is in a connected 63-cell arm) |

The c target [13,18,15] is exactly in that size-4 component. No component had upward
magicRoot adjacency (`extendedAbove=false`), so the "clear only <=y0+3" ambiguity did not
arise. Entrance portal roots and the anchor roots are trunk-connected and survive; §7b
corridor trims are unchanged (a11/b9/c15/x11 cells, skipped rootstart 14/17/14/18).

**§7c pass** (generate_v2, immediately after §7b): same slab component analysis; for every
non-trunk-connected component, `air()` its slab cells (magicRoot slot only). It runs after
§7b and after `stair.build`, so it cannot remove a tread (tread columns are micro/stairFull,
not magicRoot); asserted tread-slot counts before/after unchanged: **a 678=678, b 666=666,
c 609=609, x 615=615**. Cleared cells: **a3 / b3 / c4 / x0**. After clearing the audit
shows **0 disconnected slab components on all sets**; the root arm now ends flush at the
ground/trunk, and no floating root cell remains in y0..y0+3. `info.rootStub` exposes
`{slabCells, components, stubs, cleared, clearedList, stubList, treadBefore, treadAfter}`.

**Perpendicular alternative (assessed, not implemented).** Starting perpendicular to the
chosen arm would move the foot from 47.9° (c) to the root azimuth ±90°, i.e. ~137.9° or
317.9°. The recorded arms nearest those options are 125°/166° (bark) and 308°/317° (ley
magicRoot); each option crosses **2 arms within the first floor (18 stations ≈ 0.7 rad)**,
at t<0.3 where the arm top is still y0+3..y0+5 (above tread+1..+3), reproducing the same
sever-and-stub class two more times, and the foot would no longer sit on the requested
root (the foot would be tangential to the bark rather than on an arm). Stub clearing is
therefore superior: it preserves the root start, removes only 3/3/4/0 cells, leaves 0
stubs, and tread counts unchanged.

**Verification on final bytes:** `validate_stairs.js` **60/60, 0 warnings**; transMax 1 /
transViolations 0 all; FINAL-STAIR **1 comp / nonSkip 0** all (a2283,b2274,c2006,x2041);
bore floor/clear fail 0 all; dense a/b/c 0 (x 1 known); treadSteps a0/b1/c0/x0, spikes 0;
headroom a/b/c 0/0/0 (x dy3=1 known); backing/joint/glow/departure unchanged
(glow a154/b149/c119/x116); bark micro counts unchanged (c279, a250, b271, x313
quadrants; `tile.TFLog_3` BOM entries unchanged).

**Renders:** final `/tmp/opencode/stairs_render/rootstart_c/` refreshed (whole, side,
radial_rootstart/_side/_top, radial_bottom, along_bottom, entry_fixed, radial_stub,
radial_c_hole, radial_d_drop); a/b/x rootstart/bottom refreshed. Before
`rootstart_before_c/radial_stub_before.png` vs after `rootstart_c/radial_stub.png`; the
before/after neighbourhood dump is `/tmp/opencode/stub_131815.txt` (y18 magicRoot cells
present before, air after; y17 ground-root cells remain as the supported arm base).
