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
