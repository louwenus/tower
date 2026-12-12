# Stair diagnostic — microblock ramp

**Status: resolved (kept as the broken-state snapshot).** The current generator uses
`stairGap: 0` by default and has `maxStep 0.5, violations 0, transMax 0.5,
transViolations 0, sameHeightStairs 0, balconyArrivalStep 0, balconyDepartureStep 0.5,
microCount 152` with no warnings. `validate_stairs.js` runs 60 cases with 0 hard failures /
0 warnings; a 68-case sweep (noise 0–3, width 1–4, rise 0.5/0.75/1, smoothing window 0–16)
also had 0 failures.

New diagnostic controls: `stairRaw` (UI “Render raw 1/8 microblocks (debug)”) writes the
healed 1/8 grid directly (562 micro cells in the default), so you can compare the raw
microblock surface with the merged stairs/slabs/full output. The micro preview now uses the
stair timber texture instead of the magenta marker; the marker remains only in the export.
Support microblocks are placed as a top-side pair (`0x0C`) so they touch the tread above.
The envelope window was replaced by a 1/8-resolution outer-lane smoothing pass: the outer
lane may move outward freely but cannot turn inward faster than 1/8 block per 1/8-cell step.
The step repairs now rewrite the microblock mask first (`writeMask`), then convert; the
merged type is not patched independently.

Root causes found and fixed: independent lane sampling put outer treads above the inner
lane (now the outer lanes copy the inner lane's level at the nearest angle); flat full
blocks following a lower tread made 1-block steps (now converted to stairs); bottom slabs
followed by higher stairs made 1-block steps (now flipped to top slabs); a higher tread's
support buried a lower tread surface (support now skips surface cells); two same-Y stairs
(now the second becomes a top slab); and the transverse check now compares adjacent lanes
instead of the min/max across the whole station.

The historical broken-state details are below.

# Stair diagnostic — microblock ramp (current broken state)

Date: 2026-12-11
Generator: `generate_v2.js`, section 7 microblock ramp restored from `archive/generate_v2_micro_ramp_v4_2026-12-11.js`, plus heal/normalization/shape fixes. (The stair code moved to `stair_generator.js` on 2026-12-12; the algorithm is unchanged.)

## Metrics (default params)

```json
{
  "stairSteps": 333,
  "stairStepCheck": {
    "maxStep": 1.5,
    "violations": 3,
    "transMax": 1.5,
    "transViolations": 18,
    "sameHeightStairs": 1,
    "cappedRises": 0,
    "balconyArrivalStep": 0,
    "balconyDepartureStep": 1
  }
}
```

Warnings:

- `Ramp check: longitudinal 3 >0.5 (max 1.5), transverse 18 >0.5 (max 1.5), same-height stairs 1.`
- `Grand-balcony stair step: arrival 0, departure 1.`

## Remaining longitudinal steps

These are the actual 1.0–1.5 walking steps left. `p` is the previous cell, `c` the current cell in the same lane.

| lane | p (x,z,Y,type) | c (x,z,Y,type) | step |
|---|---|---|---|
| 1 | (-11, 7, 78, stairSlab@0) | (-11, 6, 79, stairs) | 1.0 |
| 0 | (-11, 2, 35, stairs) | (-11, 1, 36, stairFull) | 1.0 |
| 0 | (-1, -11, 49, stairs) | (0, -11, 50, stairFull) | 1.0 |
| 0 | (3, -12, 97, stairs) | (4, -12, 98, stairFull) | 1.0 |

Two of the older 1.5 jumps were removed by the vertical heal; a few 1.5 station jumps remain in the transverse list.

## Transverse stations > 0.5 (examples)

The transverse check compares the lower lane's high surface with the higher lane's low surface at the same angular station. Examples:

- station 75: (7,-13,Y100,stairFull) vs (7,-10,Y102,stairs) → 1.5
- station 69: (-4,-11,Y93,stairs) vs (-3,-12,Y95,stairs) → 1.5
- station 73: (3,-13,Y97,stairs) vs (4,-12,Y98,stairFull) → 1.0
- station 24: (-4,-11,Y46,stairFull) vs (-3,-12,Y47,stairFull) → 1.0
- station 26: (-1,-12,Y49,stairs) vs (0,-11,Y50,stairFull) → 1.0
- station 27: (1,-12,Y51,stairs) vs (2,-11,Y53,stairs) → 1.5

Full list: `/tmp/opencode/stairs_report.txt`.

## ASCII elevation around (x=3, z=-16..-9, y=96..101)

Legend: `s` stairs, `S` stairFull, `b` stairSlab (bottom), `T` stairSlab (top), `m` micro, `M` metal/catwalk, `#` bark, `F` floor, space = air.

```
x=3  z -16..-9, y 96..101
101   lll ##
100  l ll ##
99  l l  ##
98 llr   ##
97 l  ss v#
96 lll S v#
```

The `S` at y=96 and the `s` at y=97 show the rise-cell/full-block mismatch: the next cell is a full block whose top is one block above the previous stair's high top.

## Tunnels / catwalk check

- `doorCells`: 423; 282 open cells above the landing; 3 dark-bark accent cells (not holes), so the 7b tunnel carving is active again.
- Catwalk (`catwalk` slot) is present on balcony floors 2, 4, 5, 6, 8, 10; no catwalk on non-balcony floors (current rule) and none on the desert floor.
- Metal balcony decks remain on the same floors.

## Archived algorithms

- `archive/generate_v2_v3_steep_stairs_2026-12-11.js`
- `archive/generate_v2_micro_ramp_v4_2026-12-11.js`
- `archive/generate_v2_normal_stairs_2026-12-11.js`
- `archive/README.md`
