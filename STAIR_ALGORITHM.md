# Stair algorithm (current)

`stair_generator.js` (`TowerGen.TowerStairs`, called from `generate_v2.js`) builds
the exterior stair in a **2× world**: every Minecraft block is 2 units in x, y
and z, so a half-column cell is 0.5 in every dimension. The walkable surface is
solved in that half-cell space first; full blocks are emitted only at the end as
`micro` voxels whose metadata is an 8-corner occupancy mask.

## Coordinates and conventions

- Plan half-cell `(u,v)`; its centre is `(u*0.5+0.25, v*0.5+0.25)`.
- Walk-top `H2` in half-block units. `H2/2` is the world-space top.
- Block `bx=floor(u/2)`, `bz=floor(v/2)`; `by=floor((H2-1)/2)`.
- Mask bit = `1 << (xb | (yb<<1) | (zb<<2))`, where `xb=u&1`, `zb=v&1`,
  `yb=1` for an even `H2` (top half) and `0` for an odd `H2` (bottom half).
  This matches `view.html`'s `microGeometry` (`bit0=+x`, `bit1=+y`,
  `bit2=+z`).

## 1. Bark contour

Trace the bark on the fattest (bottom) bark:

1. Sample the outer bark edge at roughly half-block arc spacing.
2. Connect consecutive samples with a 4-neighbour Dijkstra whose cost is lowest
   next to the bark, so the path follows concave bays rather than cutting
   across them.
3. Simplify the closed cycle: remove exact loops and one-cell out-and-back
   spurs. A 45-degree stair cannot enter and leave a one-cell notch.

The resulting cycle is a block-by-block contour. Per station it is later
snapped radially onto the actual bark at that station's own height, which
follows both the outward flare and the inward taper. A rare bark bump that
would force a 2×2 switchback is notched by one half-cell (Forge microblocks
make that a clean shape).

## 2. Height schedule

The user's rule is the maximum allowed step: **+1 half-block on every
half-cell step** (0.5 block rise per 0.5 block run), never more than 0.5.

- Start at `H2=2*(y0+1)` (the ground-floor top).
- Floor `k` top is `2*(y0+k*S+1)`.
- The path advances along the contour; every step rises until the floor is
  reached. The floor-arrival cell starts the flat landing; any extra distance
  to the chosen tunnel mouth is flat approach.

## 3. Landing and 2x2 diagonal tunnel

- The landing starts exactly when the climb reaches floor height; there is no
  distant straight-run search and therefore no long flat run to the tunnel.
- The four landing half-cells (`L0..L0+3`, one full block along the lane) are
  the mouth. Its centre is averaged and the bore follows the **radial inward
  direction** from that centre, so the tunnel can be diagonal relative to the
  block grid.
- Tunnels are carved in full-block coordinates as a **2x2 plan column, two
  blocks high**: clear `y=ys+1..ys+2`, keep the floor block `y=ys`, and stop
  when the square reaches a room (`RG>=3`). `prepareDoors()` reserves the
  squares before the risers are placed; `build()` clears them and lays a full
  stair-material floor at `y=ys`.
- The first rise of the next flight is the cell immediately after the far jamb
  of the 2-block mouth.

## 4. Grand balcony

The grand-balcony floor gets a longer flat pause. The climb reaches floor
height, runs flat through the tunnel mouth and out to the far side of the
balcony, then restarts. The pause is centred on the mouth; `tAlign`/`tEnd`
bracket it and `alignA` is the mouth angle. `generate_v2.js` builds the deck,
railing and catwalk from those values. On this floor `rampRg` returns one ring
further out so the legacy catwalk keeps its inner-gap ring.

## 5. Ribbon width, bark teeth and step safety

- The lane is smoothed with a moving average so one-block right-left bark
  teeth do not fold a 2-block-wide ribbon.
- At each station the ribbon is filled from the lane outward by `2*stairWidth`
  half-cells, **and inward to the real bark**. Inward cells are the same
  station height, so they close the gap between the smoothed lane and a bark
  recess.
- Where real bark intrudes into the outward ribbon it is **cut**: a stair
  microblock replaces the tooth and three full blocks above are cleared for
  player headroom.
- Surface cells are keyed by `(u,v,H2)`, not just `(u,v)`: a later flight may
  pass over an earlier one in plan at a different block height.
- The walking lane itself rises by exactly one half-block per step. The
  validator reports `maxStep`/`transMax` for the whole ribbon; cross-width
  corner fill can be steeper, but it is not the walked lane. Hard failures are
  `holes > 0` (empty plan columns in the nominal ribbon) and lane steps
  `> 0.5` block.

## 6. Conversion to blocks

After the whole surface exists, each half-column is converted to one full block
with a 4-subcell mask:

- `H2` even: top half of block `by=H2/2-1`, `yb=1`.
- `H2` odd: bottom half of block `by=(H2-1)/2`, `yb=0`.
- Masks in the same full block are unioned. The emitted slot is `micro` with
  the mask as metadata; `view.html` renders the 0.5 cubes and the export keeps
  the existing Forge-microblock marker convention.

## API used by `generate_v2.js`

`create(ctx)` exposes immediately:

- `rampSegs`, `rampHeight(t)`, `landingAt(k)`, `doorAngle(k)`, `doorFloors`,
  `alignLand`, `tAlign`, `tEnd`, `alignA`
- `rampRg(a,y)`, `rampInnerRg`, `rampInnerR`, `outerRawR`, `envelopeR`
- `prepareDoors()`, `doorCells()`, `build({cavityPanelSides})`

`build()` returns `{stairPath, stairCol, stairTopSet, stairUnderSet,
stairSteps, microCount, cappedRises, maxStep, violations, transMax,
transViolations, sameHeightStairs, debug}`. `stairPath` points use lane 0 and
carry `{x,z,t,phi,Y,H2,land,type,top}`; `t` is strictly increasing.

## Debug view

`res.info.debug` contains `rawOuter`, `smoothOuter`, `inner`, `micro`
(`[x,y,z,reason,mask]`) and `badSteps` for the magenta failing-pair overlay.
