# Bill of material — 04-eldritch-archive (Eldritch Archive)

Total plan blocks: **1780** · microblock trim parts: **9**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 850 | 14 |  |
| `Thaumcraft:blockCosmeticSolid@12` | Ancient Rock | 320 | 5 |  |
| `Thaumcraft:blockCosmeticSolid@1` | Obsidian Tile | 219 | 4 |  |
| `Thaumcraft:blockCosmeticSolid@11` | Ancient Stone | 188 | 3 |  |
| `Ztones:tile.crayBlock@10` | Cray ⑩ | 95 | 2 |  |
| `Natura:Natura.bookshelf@11` | Bookshelf | 30 | 1 |  |
| `Thaumcraft:blockCosmeticSolid@14` | Crusted Stone | 24 | 1 |  |
| `Natura:Natura.bookshelf@8` | Bookshelf | 18 | 1 |  |
| `Automagy:blockBookshelfEnchanted@1` | Ensorcelled Bookshelf | 12 | 1 |  |
| `Thaumcraft:blockCrystal@5` | Entropy Crystal Cluster | 8 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@1` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 8 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@1 |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 4 | 1 |  |
| `minecraft:stained_glass@10` | Purple Stained Glass | 4 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 4 | 1 |  |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 2 | 1 | cablePitDoor copies Thaumcraft:blockCosmeticSolid@1 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |
| `ForgeMicroblock:Ztones_tile.crayBlock@10` | ForgeMicroblock:Ztones_tile.crayBlock | 1 | 1 | microblock cover x2/8 material Ztones:tile.crayBlock@10 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
