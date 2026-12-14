# Carpenter's Blocks hatch/door export

Date: 2026-12-13. Source-checked against `CarpentersBlocks-3.7.3-GTNH`
(`com/carpentersblocks/data/Hatch.java`, `data/Hinge.java`,
`tileentity/TEBase.java`) and `Schematica-1.13.4-GTNH`
(`client/compat/CarpentersBlocksSupport.java`,
`client/printer/CarpentersPrinter.java`, `nbt/CarpentersBlocksNBT.java`).

## What was wrong before

Carpenter's Blocks do not keep their skin, orientation or hatch/door type in the
block metadata. They keep all of it in a `TileEntityCarpentersBlock` (`TEBase`):

- `cbAttrList` — the cover, dye and overlay ItemStacks for each face, including
  the base cover `6` that supplies the hatch/door's visible material (the skin)
- `cbMetadata` — the packed hatch or hinge bitfield: type, direction/facing,
  hinge side, top/bottom, open state, high/low, rigidity
- `cbChiselDesign_0` … `cbChiselDesign_6` — the chisel patterns
- `cbDesign`, `cbOwner`

A `.schematic` that only wrote the Carpenters block id/meta therefore produced a
bare block: the printer had no skin, no type/fill and no orientation. This
exporter now writes the block id/meta **and** the tile entity.

## Using it

The Palette tab has **Carpenter's Blocks hatch / door (export helper)**. Pick a
cell (or use **Use last click** in the 3D view), set:

- **Kind** — hatch (one cell) or door (bottom cell plus the cell above)
- **Material** — the base cover, `block[@meta]`; **Use stair material** copies
  the `stairFull` palette entry. This is the visible skin.
- **Facing** — north/south/west/east
- **Hinge** — left/right (door only)
- **Type / fill** — the hatch/door pattern: panel(s) is solid, window,
  screen, French and hidden are the alternatives
- **Open**, **High** (upper half of a hatch), **Redstone**

**Place** writes the block and tile; **Clear** removes the cell (and the paired
door half). The 3D view uses the ordinary block proxy for these helper slots;
the schematic export contains the real Carpenters tile entity.

Programmatic equivalent (after `generate`):

```js
const T = TowerGen;

T.setCarpenterHatch(res, x, y, z, {
  material: { name: 'minecraft:planks', meta: 5 },
  facing: 'north', type: 'panel', open: false, high: false
});

T.setCarpenterDoor(res, x, y, z, {       // y is the bottom half
  material: { name: 'minecraft:planks', meta: 5 },
  facing: 'south', hinge: 'right', type: 'panels', open: false
});
```

Then refresh the page's export/viewer:

```js
window.applyCarpenter(res => T.setCarpenterHatch(res, x, y, z, {
  material: { name: 'minecraft:planks', meta: 5 }, type: 'panel'
}));
```

`setCarpenterDoor` throws if `y + 1` is outside the schematic. Coordinates are
the 0-based `res.vox` indices (the same coordinates as the layer view), not the
centred 3D display coordinates.

### Material forms

`material` (and `covers`, `dye`, `overlay`, `materialTop`) accepts:

- a block name string, e.g. `'minecraft:planks'`
- a 1-based palette slot number
- `{ name, meta }`
- `{ name, meta, item }` when the cover item's registry name differs from the
  block name; the exporter writes both `id` and `cbUniqueId` from `item`

The default when omitted is the current `stairFull` palette entry, falling back
to `minecraft:planks@5`.

### Advanced tile options

`covers` is an object keyed by face `0..6` (`6` is the base cover used by the
hatch/door renderer). `dye`/`overlay` select base attributes `13`/`20`;
`dyes`/`overlays` are objects keyed by face. `chisel` is a string for the base
face, an array of seven strings, or an object keyed by face. For a door,
`materialTop`, `coversTop`, `dyeTop`, `overlayTop` and `chiselTop` override the
top half. The top and bottom are separate tile entities, as in the world.

## Exact export data

### Hatch

Block: `CarpentersBlocks:blockCarpentersHatch` (GTNH id 3114).

- block meta = `dir | (high ? 8 : 0)`
  - `dir`: `0` north, `1` south, `2` west, `3` east
- `cbMetadata`:
  - bits `0..2` type: `0` hidden, `1` window, `2` screen, `3` French, `4` panel
  - bit `3` high
  - bit `4` open
  - bits `5..6` direction
  - bit `7` rigid/redstone

### Door

Block: `CarpentersBlocks:blockCarpentersDoor` (GTNH id 3110), **two cells**.
The block meta is `0`; all state is in the two tile entities.

- `cbMetadata`:
  - bits `0..2` type: `0` glass top, `1` glass tall, `2` panels, `3` screen
    tall, `4` French, `5` hidden
  - bit `3` hinge: `0` left, `1` right
  - bits `4..5` facing: `0` east, `1` south, `2` west, `3` north
  - bit `6` open
  - bit `7` piece: `0` bottom, `1` top
  - bit `8` rigid/redstone

### Tile entity tags

`id` is `TileEntityCarpentersBlock`; the standard `x`, `y`, `z` are schematic
local coordinates. `cbAttrList` contains one compound per attribute, with a
byte `cbAttribute`, a string ItemStack `id`, short `Damage`, byte `Count` and a
string `cbUniqueId` (the registry name used by Schematica to repair GTNH
EndlessIDs item ids). The base cover is attribute `6`; side covers are `0..5`,
dyes `7..13`, overlays `14..20`. `cbChiselDesign_0..6`, `cbMetadata`,
`cbDesign` and `cbOwner` are also written.

### Materials list

- Hatch: one `CarpentersBlocks:blockCarpentersHatch` per cell, plus one copy of
  the base cover item (and any dye/overlay).
- Door: **one** `CarpentersBlocks:itemCarpentersDoor` per door (not one per
  half; the door item places both cells), plus one cover item for each half
  (and any dye/overlay). `blockCarpentersDoor` is not the item: the door block
  drops `itemCarpentersDoor`.

## Printing (historical; not the current pipeline)

**Status 2026-12-14: normal builds are rendered with ScreenshotJob, not
Schematica.** The exporter writes the real `TileEntityCarpentersBlock` NBT and
ScreenshotJob loads it directly, so no printer patch is needed. The notes below
apply only if a Schematica survival printer is used again.

Use **Schematica 1.13.4-GTNH** (or the patched Schematica-Plus, which is unused).
The older 1.12.8 printer has no Carpenters support and will ignore the tile data.
1.13.4 reads the same `cbAttrList`/`cbMetadata` tags, places the Carpenters item,
then configures the cover/dye/overlay and hammer settings. `itemCarpentersDoor`
must be in the printer inventory; `blockCarpentersDoor` is not usable as the door
item.

## Tests

`node validate_carpenters.js` builds a synthetic 7×5×7 schematic with:

- a low, closed, north-facing panel hatch
- a high, open, east-facing, rigid window hatch
- a two-cell south-facing, right-hinged paneled door

It checks the block ids/metas, `cbMetadata` bitfields, `cbAttrList` base cover,
door bottom/top pieces, BOM counts and clearing. It writes
`/tmp/opencode/test_carpenters.schematic` (gzipped NBT) for the ScreenshotJob.

In-game verification (2026-12-13, ScreenshotJob at origin `-392,20,52`): the
schematic was built in the GTNH test world and rendered from five angles in
5.55 s. The screenshots show the dark-oak-skinned panel door with its handle and
both halves, the floor hatch, and an open high window hatch. Images are in
`/tmp/opencode/carpenter_shots/`; contact sheet
`/tmp/opencode/carpenter_montage.png`. No missing-texture/magenta blocks
appeared, so the client read the exported `TileEntityCarpentersBlock` data.
