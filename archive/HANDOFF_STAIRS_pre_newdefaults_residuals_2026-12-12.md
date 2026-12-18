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
