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
