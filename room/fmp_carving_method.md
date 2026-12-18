# FMP layered carving method (rooms 07 / 09 thin-carved floors)

Status: adopted 2026-12-14, replacing the improvised v3 "seam edge/corner plus
fill corners" entries in `07-amber-foundry-hall` and `09-nether-relay-antechamber`
(`customMicro`, `y=0`, `removeBlock:true`, role containing `thin-carved`).
Pre-rewrite spec archived at `archive/rooms_2026-12-14_pre_layered_carving.json`.

The v3 defect: seam corners and large substrate fill corners of *different*
materials were stacked on the same corner at the same top plane, and some cells
had no fill on a quadrant at all. In the renderer the seam bits were buried /
clipped inconsistently, so lines looked broken. The fix is not more parts — it
is a **layered construction whose visible top faces are exactly tiled**: every
cross-material pair is either disjoint on the visible top footprint, or is one
of the two documented stud exceptions below.

## 1. The two layers

Every carved cell is exactly:

1. **Base slab** — one part: `face idx0, size 6`, substrate material, full
   footprint, occupying the bottom 6/8 (`y 0..6/8`). Its top face (`y=6/8`) is
   the recessed substrate, visible only where the top layer has a gap
   (the stud fallback, §5).
2. **Top layer** — parts whose visible top faces all lie in the plane
   `y=8/8` (the "2/8 band" band of the finished 1-block-tall floor): seam parts
   plus substrate fills that **exactly tile the 8×8 top footprint** — no
   cross-material footprint overlaps, no gaps (except stud fallback).

Internal (non-visible) overlaps between the layers are expected and fine —
e.g. a size-6 fill corner passes down through the slab's interior volume, a
size-4 seam quadrant overlaps the slab in `y 4..6/8` — **provided the pair
passes `occlusion_test`** (§4). Only the visible top footprint must be
unambiguous.

### Coordinates and part indices (as stored in per-room `spec.json` / exporter)

Parts are stored as `{kind, size, idx, reg, meta}` and exported with
`shape = (size << 4) | idx` (class `face→mcr_face`, `edge→mcr_edge`,
`corner→mcr_cnr`). **`size` must be 1..7**; size 8 is not a microblock and
becomes a negative bounds index (`0x82` -> -126) that crashes the client during
pasting. The builder, exporter and `check_fmp.py` reject it. Substrate material = the cell's original `face0` part;
seam material = the entry's top-level `reg/meta`.

- **Corners** — `idx` bits: bit2 = `+x`, bit1 = `+z`, bit0 = `+y`. The four top
  corners used here: `7=(+,+,+)` SE, `5=(+,+,-)` NE, `3=(-,+,+)` SW,
  `1=(-,+,-)` NW (signs in x,y,z; `+z` = south, `-z` = north).
- **Edges** — only two are used, both size 2 top edges (decoded from the FMP
  slot/`PartMap.unpackEdgeBits` like `microblock_limits.py`):
  - `edge idx11` (slot 26): runs **along X at the +z (south) top edge** —
    footprint `x 0..8, z 6..8`.
  - `edge idx7` (slot 22): runs **along Z at the +x (east) top edge** —
    footprint `x 6..8, z 0..8`.
- **Face idx0** — bottom face, size 6 slab (above).

Top view of one cell (north up), quadrant labels:

```
        -x (W)      +x (E)
  -z    NW idx1  |  NE idx5
  (N)   ---------┼---------
  +z    SW idx3  |  SE idx7
  (S)
```

### Seam-neighbour definition

Classify a cell by its 8 neighbours in the **seam set**:

- 07: seam cells = the thin-carved cells **plus pool cells** (`customCells`
  at `y=0` with `pool` in the role; 24 cells). Pools stay full blocks — they
  are connection neighbours only, so a seam line runs into the pool edge.
- 09: seam cells = the thin-carved (pentagram chord) cells only.

Directions: cardinal `E(+x) W(-x) S(+z) N(-z)`, diagonal `NE(+x,-z) SE(+x,+z)
SW(-x,+z) NW(-x,-z)`.

## 2. Cases A–E (plus isolated)

In all cases the cell = `[face0 size6 substrate]` + the top layer below.
Strip cases (A/B/C) put the seam on a **fixed edge** (south for X-runs, east
for Z-runs) regardless of neighbour sign — continuity comes from adjacent
cells touching the same border segment in the same place.

### A — straight X (cardinal neighbours only E/W, no Z, no diagonals)

Seam = `edge idx11 size2` (south strip, `z 6..8`, full width).
Fill = `corner size6` substrate at `idx1` and `idx5`.

```
+------------------+   <- north edge
| substrate fills  |     idx1 (-x) and idx5 (+x), 6/8 deep from north:
| (idx1 | idx5,    |     footprints x0..6/z0..6 and x2..8/z0..6
|  overlapping     |     (same material, overlap harmless)
|  same-material)  |
| SEAM edge11 strip|   <- south 2/8, full width, seam material
+------------------+
```
Top footprints: fills cover `z 0..6`, seam covers `z 6..8` — disjoint, full
coverage. The strip touches the E/W borders at `z 6..8`, so it continues
cell-to-cell along the run.

### B — straight Z (cardinal neighbours only N/S, no X, no diagonals)

Seam = `edge idx7 size2` (east strip, `x 6..8`, full height).
Fill = `corner size6` substrate at `idx1` and `idx3`.

Mirror of A rotated 90°: fills cover `x 0..6` (idx1 `x0..6/z0..6`, idx3
`x0..6/z2..8`, same-material overlap), seam covers `x 6..8`. The strip touches
the N/S borders at `x 6..8`.

### C — turn / cross (X and Z cardinal neighbours, no diagonals)

Seam = `edge idx11 size2` **and** `edge idx7 size2` (an L in the SE corner;
the two strips overlap only in the SE 2×2 corner, same seam material).
Fill = `corner size6` substrate at `idx1` only.

```
+-----------------+---+
| fill idx1       | e7|   e7 = east seam strip (x6..8)
| (x0..6, z0..6)  |   |
+---+-------------+---+
| SEAM edge11 strip (z6..8, full width) |
+---------------------------------------+
```
Fill footprint is disjoint from both strips (`z<6` and `x<6`); union is the
full cell. This one recipe covers all four turn directions and crosses: it
touches any cardinal border exactly where the matching straight neighbour's
strip touches it (south segment on E/W borders, east segment on N/S borders).

### D — diagonal only (diagonal neighbours, no cardinal)

Quadrant mode: every quadrant is a `corner size4`. A quadrant is **seam** if
it is the shared corner of a diagonal neighbour (`NE→idx5, SE→idx7, SW→idx3,
NW→idx1`); otherwise it is **substrate fill**.

```
   substrate | SEAM (toward NE neighbour)
   ----------+-----------
   substrate | substrate
```
(example: single NE neighbour). The normal pentagram/diagonal-step case has
two diagonal neighbours → two seam quadrants, two fills. Generalisation used
here: fills are *all* non-seam quadrants, so a single-diagonal cell gets
1 seam + 3 fill quadrants (07 cell `(4,-6)`) and exact tiling is preserved.
Diagonal continuity is corner-point contact: the seam quadrants of two
diagonally adjacent cells meet at the shared corner point.

### E — mixed (cardinal **and** diagonal neighbours)

No edge parts. Quadrant mode again: all four quadrants are `corner size4`;
a quadrant is seam-material if the seam passes through it:

| neighbour direction | seam quadrants |
|---|---|
| E | idx7, idx5 (east half) |
| W | idx3, idx1 (west half) |
| S (+z) | idx7, idx3 (south half) |
| N | idx1, idx5 (north half) |
| NE / SE / SW / NW | idx5 / idx7 / idx3 / idx1 (its own quadrant only) |

Otherwise the quadrant is substrate. Cardinal directions paint a whole half,
so the seam touches the full shared border with a cardinal neighbour; diagonal
directions add their corner quadrant. This is the workhorse case wherever
runs cross, turn diagonally, or pass a cell diagonally (dense vein/pentagram
areas) — most 07/09 cells land here.

### Isolated (no seam neighbours)

Seam = `corner size4 idx7`; fills = `corner size4` at `idx5, idx3, idx1`.
(Defined for completeness; no cell in 07/09 is isolated.)

### Obsidian studs (09 knot/tip/ring markers)

A stud is a pre-existing `minecraft:obsidian` corner part in the cell.

- **Case E:** the stud *replaces* its quadrant — that quadrant's part becomes
  the obsidian stud at `size4`, same corner `idx`. Nothing stacks on it;
  quadrants stay disjoint. (8 stud cells in 09.)
- **Cases A/B/C/D/ISO:** keep the stud part exactly as-is (size 2 or 3),
  appended after the fills. It may share top footprint with a fill/edge —
  the only sanctioned visible overlaps in this system (cells `(2,1)`
  case C: stud `corner3@1` over fill `corner6@1`; `(6,0)` case A: stud
  `corner2@7` over seam `edge11`). These are legal because small-vs-large
  pairs pass occlusion (below) and the stud is meant to read as a dot on
  that surface. **Fallback if a stud pairing were occlusion-illegal:**
  shrink the conflicting substrate fill corner to size 3, re-validate, and
  if still illegal drop that fill (the slab's recessed top then shows).
  *No fallback fired in this rewrite.*

## 3. When strip mode vs quadrant mode

- **Strip mode (A/B/C)** — the seam path through the cell is a straight
  cardinal run or a single cardinal turn/cross, with **no diagonal**
  neighbours. The visible seam is a hairline 2/8 strip on one (or two)
  edges; most of the cell reads as plain substrate. Use it for long straight
  veins/runs: cheapest, thinnest line, and neighbouring strip cells align
  border-segment to border-segment.
- **Quadrant mode (D/E)** — the path steps diagonally, or cardinal and
  diagonal neighbours coexist. No single edge strip can exit through a side
  *and* a corner without crossing another material's footprint, so give up
  the hairline and tile by quadrants: seam chunks are 4/8 wide, lines read
  as a 1-cell-wide band following the cell path, and diagonal steps connect
  at corner points. Use it at crossings, junctions, diagonal chords and
  anywhere cell adjacency is diagonal.

Rule of thumb: if any of the 8 neighbours is diagonal and any is cardinal →
E; diagonal only → D; no diagonals → A/B/C by which cardinal axes are present.

## 4. Occlusion and coplanar rules (learned)

Two independent gates must both pass for every pair in a cell:

1. **FMP placement legality** — `microblock_limits.py` `Part` +
   `occlusion_test` (a mirror of `TMicroOcclusion.occlusionTest`; see
   `MICROBLOCK_LIMITS.md`). Exclude nothing: test *every* rebuilt entry.
   - `size1 + size2 <= 8` → always allowed.
   - Same material → always allowed (internal overlaps included).
   - Face vs corner / face vs edge → no extra rejection.
   - Corner vs corner, different materials, sizes overlapping → reject only
     face-diagonal pairs (slot-xor 3, 5, 6); same-corner (0), edge-adjacent
     (1, 2, 4) and body-diagonal (7) are allowed.
   - Corner vs edge → corner must lie on that edge. Edge vs edge → reject
     only same-axis edges differing in both fixed bits. Opposite faces →
     reject (not used here).
2. **Visible-surface rule** — no two *different* materials may present
   coplanar top faces over the same footprint area. All top-layer parts in
   this method have their top at `y=8/8`, so cross-material top parts must
   have disjoint XZ footprints. Same-material overlaps are invisible and
   legal anywhere; internal overlaps (below the top plane, inside the
   slab/fill volume) are fine as long as gate 1 passes. The two stud
   exceptions in §2 are the deliberate, documented breaches of the
   footprint-disjointness half of this rule (still occlusion-legal).

Why the recipes pass gate 1 (worst pairs per case):

| case | pairs that matter | verdict |
|---|---|---|
| A/B/C | face6(sub) × seam edge2 = 8; edge2 × fill6 = 8; fill6 × fill6 same material; C: edge11 × edge7 same material | ≤8 / same-mat |
| D/E/ISO | quadrant4 × quadrant4 = 8 (any materials); face6(sub) × seam/stud quadrant4 = 10 but face-vs-corner has no extra rule | ≤8 / face-corner |
| stud in A/C | stud2–3 × face6 = 8–9 (face-corner ok); × edge2 ≤ 5; × fill6 = 8 (size2) or 9 same-corner xor 0 (size3, cell `(2,1)`) | ok |

Internal overlaps this intentionally relies on: `face0` slab × size-6 fills
(same substrate, `y 2..6/8` shared volume), `face0` × size-4 seam/stud
quadrants (`y 4..6/8` shared volume, face-vs-corner), and same-material
fill×fill / edge×edge corner overlaps. None of these put two materials on a
visible face.

v3 failed gate 2 (and sometimes gate 1) by stacking e.g. a seam `corner4`
and a substrate `corner6` on the *same* corner — same top plane, same
footprint, different materials — and by leaving quadrant fills missing.

### Validation recipe for a new carved entry

```python
import sys; sys.path.insert(0, '.')   # tower root
from microblock_limits import Part, occlusion_test
CLS = {'face': 'mcr_face', 'edge': 'mcr_edge', 'corner': 'mcr_cnr'}
parts = [...]  # {kind,size,idx,reg,meta}
pp = [Part(CLS[p['kind']], (p['size'] << 4) | p['idx'], f"{p['reg']}@{p['meta']}") for p in parts]
bad = [(a, b) for i, a in enumerate(pp) for b in pp[i+1:]
       if not occlusion_test(a, b)[0]]
assert not bad
```
Then check top footprints (corner: anchored  size×size square at its corner;
edge11: `z 8-size..8` full width; edge7: `x 8-size..8` full height) are
cross-material disjoint and union-cover the 8×8 cell. Then:
`node room/build_rooms.js` and `node room/tools/export_schematics.js <room>`.

## 5. Material registration caveats (checker = unregistered micro)

Occlusion legality says nothing about rendering: a part whose material key is
not registered in the client's Forge Microblocks material list renders as the
pink/black missing-material **checker**, in-game and in the schematic render.
`microblocks.cfg` is not editable in the multiplayer setup, so carving must
only use materials the client registers by itself (see `MICROBLOCKS.md` §6;
the exporter maps Thaumcraft keys to `tile.*` via `fmpMaterialKey`).

Verified for this system:

| material | used as | micro renders? |
|---|---|---|
| `Thaumcraft:blockCosmeticOpaque@0` | 07 seam (45 cells) | **yes** (`tile.blockCosmeticOpaque`) |
| `gregtech:gt.blockgem1@1` | 07 seam (6 cells) | **yes** |
| `etfuturum:smooth_quartz@0` | 09 seam | yes (in-game micro in the reported GTNH block) |
| `minecraft:nether_brick@0`, `minecraft:obsidian@0` | 09 substrate / studs | yes (vanilla, FMP-registered) |
| `TConstruct:Smeltery@4` | 07 substrate fills/slab | carried over unchanged from v3 (not re-verified here) |
| `Automagy:blockTranslucent@0`, `BiomesOPlenty:gemOre@15` | 07 **pool full blocks only** | **no — checker as micros** |

So: Automagy/BoP amber materials are fine as full pool blocks (07) but must
never be chosen as a seam/micro material; a carved line that should read
"glowing amber" uses TC cosmetic-raw amber or GT amber block instead.

Renderer caveat: `room/tools/render_all.js` (three.js plan viewer) does not
draw generic `parts` lists — it renders every micro entry as a default cover
panel, so its `top.png` is byte-identical before/after this rewrite and
cannot judge carving. Judge carving from footprints computed directly from
the part lists (top-view tiling diagram) or from the in-game schematic
render, which carries the real part lists through `buildSchematic`.

## 6. Adoption record (2026-12-14)

Per-case counts of the 100 rewritten cells (07 pools counted as neighbours
only, unchanged as blocks):

| room | A | B | C | D | E | isolated | total |
|---|---:|---:|---:|---:|---:|---:|---:|
| 07-amber-foundry-hall | 8 | 2 | 1 | 1 | 39 | 0 | 51 |
| 09-nether-relay-antechamber | 1 | 0 | 2 | 0 | 46 | 0 | 49 |

- Every rebuilt entry passes `occlusion_test` (0 illegal pairs in 07+09).
- Cross-material top-footprint overlaps: none, except the two sanctioned
  stud-as-is cells in 09 (`(2,1)`, `(6,0)`). No stud fallback (shrink/drop)
  fired; no coverage gaps.
- Seam material (entry `reg/meta`), substrate material (original `face0`),
  coordinates, `y=0`, `removeBlock:true` and all stud corners preserved
  (E-case studs resized 2/3 → 4 *in place* as their quadrant, per §2).
  Roles now read `… (layered carving v4, case X: base slab + exact top-layer tiling)`.
- `node room/build_rooms.js` — 9/9 rooms OK. `export_schematics.js` for
  07 and 09 — OK; `plan.json`/schematics regenerated for those two rooms.

## 7. Ceiling star / protruding FMP corner method (planner: `room/tools/star_fmb.py`)

This is the companion to the floor-carving rules above for a different case: a
small star/corner accent that hangs from a ceiling. Use the planner before
hand-writing parts:

```sh
python3 room/tools/star_fmb.py --star-size <1..7> --star-block reg@meta \
  --star-corner <0..7> --ceiling-block reg@meta --ceiling-height <T 1..7> \
  --star-height <P eighths> --json
```

FMP facts (same coordinate system as §1; see also `MICROBLOCKS.md` §6.2 and
`room/tools/check_fmp.py`): `shape=(size<<4)|idx`; size 1..7 only (size 8
crashes client). Corner idx bits: bit0=`+y`, bit1=`+z`, bit2=`+x`. Top corners
`1` NW(-x,+y,-z), `3` SW(-x,+y,+z), `5` NE(+x,+y,-z), `7` SE(+x,+y,+z); bottom
counterparts clear bit0 (`1->0, 3->2, 5->4, 7->6`). A top corner of size `S`
occupies `y=[8-S,8]`; a bottom corner of size `S` occupies `y=[0,S]`. A top-face
slab (slot 1) of thickness `T` occupies `y=[8-T,8]`.

Material encoding matters: room `spec.json` plan parts use `{kind,size,idx,reg,meta}`;
`room/tools/export_schematics.js` converts each to
`{cls,shape,material:{name:reg,meta}}` before `buildSchematic`. Direct
`res.microPartLists` callers must likewise pass a `{name,meta}` spec (or a real
palette slot), **not** a pre-mangled `name_meta` string: a string is treated as a
block name with meta 0 and renders as FMP's magenta/black missing-material
checker. `TowerGen.fmpMaterialKey` turns Ztones `Ztones:tile.bittBlock@9` into
`tile.bittBlock_9`; vanilla `minecraft:quartz_block@0` stays `minecraft:quartz_block`.

### Option B — separate block below ceiling (no mixed texture; not flush for recessed slabs)

Place a **TOP** corner in the block directly below the ceiling (`Yc-1`), size
`S=P`. It occupies `y=[8-S,8]` of block `Yc-1`, so it touches the block boundary
`y=8` of that block / `y=0` of the ceiling block and protrudes `S/8` below the
ceiling plane.

**Important geometric distinction:** if the ceiling is a recessed top-face slab
of thickness `T<8`, ceiling material starts at `y=8-T` in the ceiling block, so
this top-corner placement leaves an `(8-T)/8` air gap to the slab underside. It is
visually clean (0 coplanar different-material warnings), but it is **not flush**
for recessed slabs; only visually acceptable if a floating star / lower-rim
alignment is intended. It remains the safe choice for different materials.

Non-flush separate-block example (`P=S=2`, `T=5`, leaves `3/8` gap under the
recessed slab):

```sh
python3 room/tools/star_fmb.py --star-size 2 --star-block minecraft:quartz_block@0 \
  --star-corner 7 --ceiling-block Ztones:tile.bittBlock@9 --ceiling-height 5 \
  --star-height 2 --json
```

### Option C / flush — bottom corner in the SAME ceiling block (flush to recessed slab)

For a top-face slab ceiling of thickness `T`, place a **BOTTOM** corner in the
**same** ceiling block with size `S = 8-T` and `idx = desired_top_idx & ~1`
(`7->6, 5->4, 3->2, 1->0`). Its bounds `y=[0,S]` touch the slab underside
exactly at `y=S=8-T`; occlusion OK and 0 different-material coplanar warnings.
This creates a flush star that protrudes `S/8` below the block bottom.

Height constraint: the clean flush combination is `P=S` (`=8-T`). If `P < S`
there is an `(S-P)/8` air gap between the star top and the slab underside if
one insists on `P`-sized geometry,
and if `P > S` overlap/gap makes the clean flush layout impossible. Ask the
script for the legal combination.

Flush example (`T=5 => S=3`, bottom `idx6`, protrudes `3/8` below block bottom):

```sh
python3 room/tools/star_fmb.py --star-size 3 --star-block minecraft:quartz_block@0 \
  --star-corner 7 --ceiling-block Ztones:tile.bittBlock@9 --ceiling-height 5 \
  --star-height 3 --json
```

### What is NOT clean (do not use as a "no mixed texture" solution)

- **Same-block top-corner face+corner embedding** (`size T+P` top corner in the
  same block as a top-face slab): can be occlusion-legal for many `P`, but
  creates different-material coplanar outer-face warnings / z-fighting; in-game
  render of the current dome quadrant layout showed severe horizontal-stripe
  z-fighting.
- **Dome/quadrant same-block layout** (four top corners plus one
  different-material replacement): can have `occlusion_errors=0` but still
  produce different-material coplanar warnings (script found 22 for requested
  size 2 / `T=5`), and in-game render showed severe horizontal-stripe z-fighting
  in all 9 recessed pockets.

### Verification evidence

- Numeric: `python3 room/tools/check_fmp.py` (`Part` / `occlusion_test` /
  `coplanar_overlap_warnings`) and `room/tools/star_fmb.py --json`.
- Numeric flush check:
  `python3 room/tools/check_fmp.py --parts '[{"class":"mcr_face","shape":81,"material":"Ztones_tile.bittBlock_9"},{"class":"mcr_cnr","shape":54,"material":"minecraft_quartz_block_0"}]'`
  -> legal, 0 warnings; slab bounds `y=[3,8]`, bottom corner bounds `y=[0,3]`,
  exact contact at `y=3/8` with no overlap. The separate-block star alone
  (`shape 39`) is also legal but is a different cell.
- In-game ScreenshotJob renders (corrected cameras): good separate-block case
  `/tmp/star_fmb_render3/screenshotjob_3953d85dfa08_0_good_below2.png` and
  `_1_good_side2.png` (crisp quartz star, zero visible mixed texture, but `3/8`
  gap under `T=5` recessed slab). Bad same-block render `_2_bad_below2.png` and
  `_3_bad_top2.png` (chunky / coplanar warnings). Dome bad
  `_4_dome_below2.png` (stripe z-fighting).
- Accepted real-texture flush proof:
  `/tmp/star_fmb_flush_real_render/screenshotjob_39bda48b8874_0_flush_below.png`
  and `_1_flush_side.png` show the same-block `size3 idx6` quartz bottom corner
  meeting the recessed Ztones slab dead flush with zero gap, seam, z-fighting or
  mixed texture; `_2_gap_below.png` shows the separate-block top corner floating
  by `3/8`. An earlier render with pre-mangled material strings showed FMP's
  missing-material checker and was rejected as a material-key fixture bug, not
  a geometry result.
