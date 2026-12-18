# Forge Microblock placement limits (1.7.10 / ForgeMultipart 1.7.18)

Status: 2026-12-14. Source-checked against the GTNH 2.9.2 `ForgeMultipart-1.7.18.jar`
(`TileMultipart`, `TMicroOcclusion`, `CornerPlacement`, `CornerPlacementGrid`,
`MicroblockPlacement`, `MicroOcclusion`) and the live block at `[-406,1,60]`.

This is about **which parts may coexist in one `TileMultipart`**, not about the
tower exporter's mask model. The exporter still writes size-4 `mcr_cnr` parts; see
`MICROBLOCKS.md` §6. Use `microblock_limits.py` to test a part list.

## 1. Shape byte

For a corner part (`mcr_cnr`, item name “Nook”):

```text
shape = (size << 4) | (slot - 7)
size  = 1..7   (eighths of a block)
slot  = 7..14  (one of 8 corners)
```

Corner slots (`N` = negative side, `P` = positive side; order x,y,z):

| slot | corner | low nibble |
|---:|---|---:|
| 7 | NNN | 0 |
| 8 | NPN | 1 |
| 9 | NNP | 2 |
| 10 | NPP | 3 |
| 11 | PNN | 4 |
| 12 | PPN | 5 |
| 13 | PNP | 6 |
| 14 | PPP | 7 |

Face parts use `slot` 0..5 and store the slot directly in the low nibble. Edge
parts use slots 15..26 and store `slot - 15`. The `size` high nibble is the same
for all three classes.

## 2. Hard placement gates

A placement is only attempted if the player's ray trace hits a block face
(`MicroblockPlacement.slot >= 0`). Then:

1. **Target block**
   - If there is no `TileMultipart`: the block must be air or replaceable
     (`TileMultipart.canPlacePart` -> `replaceable`).
   - If there is a `TileMultipart`: `canAddPart` must pass.
2. **No entity collision**
   - `TileMultipart.checkNoEntityCollision` tests the new part's **full collision
     cuboid** against every entity in the world, including the player and mobs.
   - This is independent of the occlusion rules. A legal part combination can
     still be refused because the player is standing in the new part's cube.
3. **Existing multipart**
   - `MultipartCompatiblity.canAddPart` (true except MCPC-style servers).
   - The exact part object is not already in the list.
   - `occlusionTest` against every existing part, both directions.
   - `addPart_do` asserts fewer than 250 parts; practical maximum is 250 parts
     per block.
4. **Internal vs external**
   - Clicking the outer block face has hit depth 1.0, so the part goes into the
     **adjacent** block (which must be replaceable).
   - Clicking an existing part's inner surface has depth < 1.0, so the part is
     added to the **same** block. This is how multiple “Nook” parts are layered.
5. **Size**
   - Corner/face/edge microblocks use sizes 1..7. Size 8 is the full block and
     is not a microblock part. **Never emit size 8 as an FMP shape**: `shape` is a
     signed byte and `FaceMicroblock.getBounds()` indexes a 256-entry table with
     it; `size 8, idx 2` = `0x82` becomes index `-126` and crashes the client while
     handling the multipart packet. `view.html`, `room/build_rooms.js` and
     `room/tools/check_fmp.py` reject it, and `ScreenshotJob` drops invalid parts
     before sending the tile entity.

## 3. Exact occlusion rule

`TMicroOcclusion.occlusionTest` is a **compatibility** rule, not a geometric
non-overlap test. Two overlapping parts can be legal; rendering clips them with
`MicroOcclusion.shrink`, while collision boxes remain full solid cuboids.

Let `s1`, `s2` be the part sizes (1..7) and `slot1`, `slot2` their slots.

```text
if s1 + s2 <= 8:
    allowed

else if both are faces and slot2 == (slot1 ^ 1):
    rejected                       # opposite faces, any material

else if materials are the same:
    allowed                        # no further rejection

else:                              # different materials, sizes overlap
    face vs face:
        allowed except the opposite-face case above
    corner vs corner:
        reject if (slot1 - 7) XOR (slot2 - 7) is 3, 5, or 6
        allow 0, 1, 2, 4, 7
    corner vs edge:
        allow only if the corner lies on that edge
        (TMicroOcclusion.edgeCornerOcclusionTest)
    edge vs edge:
        reject if both are on the same axis and differ in both fixed bits
    face vs corner / face vs edge:
        no extra rejection
```

For corners, the rejected XOR values `3`, `5`, `6` mean the corners differ on
exactly **two axes** — a **face diagonal**:

- allowed: same corner, edge-adjacent (one axis differs), body-diagonal (three
  axes differ)
- forbidden (large, different materials): face-diagonal corners

This is why the reported block is legal even though the quartz and large stone
corner overlap.

## 4. Same-material expansion / merging

Before adding a new part, `MicroblockPlacement` may merge it into an existing
same-class, same-material part:

- only when **not sneaking**;
- only if `existingSize + newSize < 8` (strictly less);
- only if `canReplacePart` passes.

If sneaking, or if the sum is 8 or more, it adds a separate part instead (subject
to the occlusion rule). This is why sneaking is required to layer same-material
parts rather than expand one part.

## 5. Slot selection and controls

`CornerPlacementGrid.getHitSlot` picks the corner nearest the hit point on the
clicked face, with the depth bit on the far side of the clicked surface. For
corner parts, `sneakOpposite` is true, so holding **control** flips to
`CornerPlacement.opposite(slot, side)`, i.e. the corner on the other side of the
clicked surface. Sneak does not bypass occlusion; it only prevents expansion.

## 6. Decoding the reported block

`parts: [97, 37, 35, 118]` with materials
`smooth_quartz, stone, stone, stone`:

| shape | size | slot | corner | material |
|---:|---:|---:|---|---|
| 97 | 6 | 8 | NPN | `etfuturum:smooth_quartz` |
| 37 | 2 | 12 | PPN | `minecraft:stone` |
| 35 | 2 | 10 | NPP | `minecraft:stone` |
| 118 | 7 | 13 | PNP | `minecraft:stone` |

Pair checks:

- quartz `6@8` vs stone `2@12`: `6+2 = 8` -> allowed.
- quartz `6@8` vs stone `2@10`: `6+2 = 8` -> allowed.
- quartz `6@8` vs stone `7@13`: `6+7 > 8`, different materials, XOR `1^6 = 7`
  -> body diagonal -> allowed.
- stone `2@12` vs stone `2@10`: `2+2 = 4` -> allowed.
- stone `2@12` vs stone `7@13`: `2+7 > 8`, XOR `5^6 = 3` -> **would be
  forbidden if the materials differed**, but both are stone -> allowed.
- stone `2@10` vs stone `7@13`: `2+7 > 8`, XOR `3^6 = 5` -> same-material
  exception again -> allowed.

So the block relies on the two large stone face-diagonal pairs being the **same
material**. Changing either to smooth quartz would make those placements fail.

## 7. Survival vs creative

The placement predicate is the same in both modes. `ItemMicroPart` passes
`checkMaterial = !creative` into `MicroblockPlacement`, but that flag is not
consulted by the placement logic. The actual differences are:

- survival consumes one `ItemMicroPart` per placed/expanded part; creative does
  not (`ItemMicroPart.onItemUse` skips `placement.consume` in creative);
- survival has normal reach and line-of-sight, and the player's own collision box
  can block a part at their feet/head;
- creative players often avoid the entity-collision gate by flying.

There is no separate “survival-only” occlusion rule.

## 8. Validator

```sh
python3 microblock_limits.py
python3 microblock_limits.py --parts '[{"class":"mcr_cnr","shape":97,"material":"etfuturum:smooth_quartz"}, ...]'
```

The script mirrors `TMicroOcclusion.occlusionTest`, decodes the shape byte, and
prints the reason for every pair. It is a planning aid; it does not model entity
collision, reach, or item availability.
