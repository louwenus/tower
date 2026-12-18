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
