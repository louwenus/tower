# Bill of material — 04-eldritch-archive (Eldritch Archive)

Total plan blocks: **1780** · microblock trim parts: **22**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 850 | 14 |  |
| `minecraft:obsidian@0` | Obsidian | 223 | 4 |  |
| `chisel:obsidian@6` | Obsidian | 214 | 4 |  |
| `Thaumcraft:blockCosmeticSolid@12` | Ancient Rock | 106 | 2 |  |
| `Thaumcraft:blockCosmeticSolid@11` | Ancient Stone | 77 | 2 |  |
| `chisel:hempcrete@10` | Hempcrete | 61 | 1 |  |
| `gregtech:gt.blockgranites@1` | Black Granite Cobblestone | 47 | 1 |  |
| `Natura:Natura.bookshelf@11` | Bookshelf | 28 | 1 |  |
| `chisel:obsidian@7` | Obsidian | 23 | 1 |  |
| `gregtech:gt.blockgranites@0` | Black Granite | 22 | 1 |  |
| `chisel:hardened_clay_black@10` | Black Terracotta | 22 | 1 |  |
| `thaumicbases:voidBlock@0` | Void Metal Block | 22 | 1 |  |
| `Ztones:tile.crayBlock@10` | Cray ⑩ | 20 | 1 |  |
| `Natura:Natura.bookshelf@8` | Bookshelf | 17 | 1 |  |
| `chisel:obsidian@12` | Obsidian | 12 | 1 |  |
| `Automagy:blockBookshelfEnchanted@0` | Enchanting Bookshelf | 12 | 1 |  |
| `ForgeMicroblock:chisel_hardened_clay_black@10` | ForgeMicroblock:chisel_hardened_clay_black | 10 | 1 | microblock cover x2/8 material chisel:hardened_clay_black@10 |
| `Thaumcraft:blockCrystal@5` | Entropy Crystal Cluster | 8 | 1 |  |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 4 | 1 |  |
| `minecraft:stained_glass@10` | Purple Stained Glass | 4 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 4 | 1 |  |
| `ForgeMicroblock:chisel_obsidian@12` | ForgeMicroblock:chisel_obsidian | 4 | 1 | microblock cover x2/8 material chisel:obsidian@12 |
| `ForgeMicroblock:chisel_obsidian@6` | ForgeMicroblock:chisel_obsidian | 3 | 1 | microblock cover x2/8 material chisel:obsidian@6 |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 2 | 1 | cablePitDoor copies minecraft:obsidian@0 |
| `ForgeMicroblock:chisel_obsidian@3` | ForgeMicroblock:chisel_obsidian | 2 | 1 | microblock cover x2/8 material chisel:obsidian@3 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |
| `ForgeMicroblock:minecraft_obsidian@0` | ForgeMicroblock:minecraft_obsidian | 1 | 1 | microblock cover x2/8 material minecraft:obsidian@0 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@1` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 1 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@1 |
| `ForgeMicroblock:chisel_hempcrete@10` | ForgeMicroblock:chisel_hempcrete | 1 | 1 | microblock cover x2/8 material chisel:hempcrete@10 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
