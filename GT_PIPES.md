# GT:NH pipes — extraction, placement, connections

This is the human-readable companion to `gtnh_pipes.js` and
`gtnh_data/gtnh_pipe_dump.json`. It records what a GT pipe actually is in the
world, how two pipes decide to connect, and how the tower/room exporter and the
Schematica printer handle them.

## What a GT pipe is

- World block: `gregtech:gt.blockmachines` for every GT pipe, wire and frame.
- Placed block metadata: `HarvestTool.toTileEntityBaseType()` for the pipe (4..11
  for the wrenched pipe levels). It is **not** the pipe identity.
- Item damage / meta tile entity id: `GregTechAPI.METATILEENTITIES[id]`. This is
  what `Block.getPickBlock` returns and what the player places.
- Tile entity: `gregtech.api.metatileentity.BaseMetaPipeEntity`, NBT id
  `BaseMetaPipeEntity`.
- The tile's `mID` is the meta tile entity id; the tile's `mConnections` byte is
  the whole pipe shape/orientation. **Pipes have no `mFacing`.**

`gtnh_pipes.js` has 1,153 entries after filtering frames/non-pipes: 238 fluid,
114 item, 794 cable and 7 other addon pipes. Each entry carries `id`, `kind`,
`material`, `color`, `size`, `thickness`, `capacity`, `heatResistance`,
`gasProof`, `blockMeta`, `itemDamage`, `icon` and `itemIcon`.

## `mConnections` — the between-pipe mechanics

`mConnections` is a `ForgeDirection.flag` bitmask:

| side | bit | value |
|---|---:|---:|
| DOWN | 0 | 1 |
| UP | 1 | 2 |
| NORTH | 2 | 4 |
| SOUTH | 3 | 8 |
| WEST | 4 | 16 |
| EAST | 5 | 32 |

Rules (verified from GregTech 5.09.54.277 and the live config):

- Pipe-to-pipe only when the pipe classes match (fluid↔fluid, item↔item). A fluid
  pipe never connects to an item pipe.
- `connect()` is symmetric: it sets the bit on both tiles.
- Coloured pipes only connect to uncoloured pipes or the same colour.
- A cover blocks a side unless it allows input/output or `alwaysLookConnected()`.
- Fluid pipes connect to `IFluidHandler` neighbours with tank info, CoverDrain,
  a Tinkers' Construct faucet, a fluid regulator cover or a fluid translocator.
- Item pipes connect to `GTUtility.isConnectableNonInventoryPipe`, a GT meta tile
  entity whose `connectsToItemPipe(side)` is true, or any `ItemUtil.getItemIO`
  capability.
- GTNH sets `gt6Pipe=true` and `gt6Cable=true`. In that mode `mConnections`
  persists across loads, and a neighbour change only reconnects sides whose bit
  is already set. A missing bit is not invented; it must be wrenched on.
- A normal wrench right-click toggles the clicked side. Sneak-wrench on a fluid
  pipe toggles `mDisableInput` (input blocked on that side). The wrench acts on
  `determineWrenchingSide(clickedFace, hitX, hitY, hitZ)`, so click face centres.

## Tile entity NBT written by the exporter

`view.html`'s `writeGtPipeTile` writes the minimum safe `BaseMetaPipeEntity`
payload. `@x/@y/@z` are the schematic-local tile coordinates.

```text
id                = "BaseMetaPipeEntity"
x, y, z
mID               = <meta tile entity id, == item damage>
mConnections      = <6-bit ForgeDirection mask>
mWorks            = false (BaseMetaPipeEntity stores the inverse: false = working)
mColor            = 0 (raw 0 means uncoloured / colorization -1)
mLastReceivedFrom = 0 (fluid and item pipes)
mDisableInput     = 0 (fluid pipes; 0 = input allowed)
```

Missing `Inventory`, `nbtVersion`, `mRedstoneSided` and cover tags are safe
defaults; the live dump's sample NBT is included in `gtnh_pipes.js` for reference.

## Exporting a pipe

### From the room builder (`room/build_rooms.js`)

```json
{
  "x": -2, "y": 1, "z": -7,
  "pipe": {
    "name": "Small Copper Fluid Pipe",
    "connections": ["north", "east"]
  }
}
```

`pipe` may be an id, a name/display string, or an object with
`id`/`name`/`material`/`kind`/`size`. `connections` accepts a bitmask, an array of
side names, or `sides`/`facing`. Omit it to auto-connect to adjacent same-kind
pipes and `gregtech:gt.blockmachines` machines. A non-pipe cell can set
`"pipeConnect": true` to make adjacent pipes treat it as connectable.

The builder writes `pipe.blockMeta` to the block, records `pipe.sides`, BOMs one
`gregtech:gt.blockmachines` item at damage `pipe.id`, and `export_schematics.js`
writes the tile entity above.

### From `view.html` / custom JS

```js
const i = T.microCellIndex(res, x, y, z);
T.setGtPipe(res, x, y, z, { name: 'Small Copper Fluid Pipe' }, { facing: ['north', 'east'] });
```

`setGtPipe` sets the per-cell block override, the block metadata and the tile
entity. If `connections` is omitted, `buildSchematic` computes it from adjacent
pipe tiles and `gregtech:gt.blockmachines` cells.

## Schematica printing (optional, currently unused)

**Status: the current build/render pipeline uses ScreenshotJob, not Schematica.**
The `Schematica-GTNH/` patch/coremod is kept as an optional reference and can be
deleted; it is not installed or needed for normal exports. ScreenshotJob loads the
exported `BaseMetaPipeEntity` NBT directly and renders the saved `mConnections`.

If a Schematica survival printer is ever used again: Schematica 1.13.4-GTNH compares block
metadata/item stacks but not tile entities.
A freshly placed pipe may point somewhere else because GT connected it to the
clicked support. `Schematica-GTNH/gtpipe-schematica-patch-1.0.0.jar` is a
client-only coremod that:

1. reads the schematic pipe's saved `mConnections`,
2. reads the world pipe's current `mConnections`,
3. sends normal wrench right-click packets for every differing side,
4. sets Schematica's normal retry delay so the server can sync.

It needs a GT wrench in the player inventory. It never writes tiles on the
server and is compatible with an unmodded server. If the placed pipe has a
different meta tile entity id, a wrench cannot fix it; Schematica's normal
destroy/replace path has to run first.

## Verification

```sh
node validate_pipes.js
node room/build_rooms.js check
python3 process_gtnh_dump.py   # regenerates data if a new dump exists
```

The end-to-end render test used a 15-pipe copper cross/stub placed by
ScreenshotJob; GT rendered the correct cross/elbow geometry and copper tint.
