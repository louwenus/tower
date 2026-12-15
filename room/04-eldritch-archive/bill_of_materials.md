# Bill of material — 04-eldritch-archive (Eldritch Archive)

Total plan blocks: **1788** · microblock trim parts: **53**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 850 | 14 |  |
| `minecraft:obsidian@0` | Obsidian | 220 | 4 |  |
| `chisel:obsidian@6` | Obsidian | 214 | 4 |  |
| `Thaumcraft:blockCosmeticSolid@12` | Ancient Rock | 106 | 2 |  |
| `Thaumcraft:blockCosmeticSolid@11` | Ancient Stone | 76 | 2 |  |
| `chisel:hempcrete@10` | Hempcrete | 59 | 1 |  |
| `gregtech:gt.blockgranites@1` | Black Granite Cobblestone | 47 | 1 |  |
| `Natura:Natura.bookshelf@11` | Bookshelf | 28 | 1 |  |
| `gregtech:gt.blockgranites@0` | Black Granite | 22 | 1 |  |
| `thaumicbases:voidBlock@0` | Void Metal Block | 22 | 1 |  |
| `chisel:obsidian@7` | Obsidian | 22 | 1 |  |
| `chisel:hardened_clay_black@10` | Black Terracotta | 21 | 1 |  |
| `Ztones:tile.crayBlock@10` | Cray ⑩ | 20 | 1 |  |
| `Natura:Natura.bookshelf@8` | Bookshelf | 17 | 1 |  |
| `ForgeMicroblock:thaumicbases_voidBlock@0` | ForgeMicroblock:thaumicbases_voidBlock | 15 | 1 | microblock cover x2/8 material thaumicbases:voidBlock@0 |
| `chisel:obsidian@12` | Obsidian | 12 | 1 |  |
| `Automagy:blockBookshelfEnchanted@0` | Enchanting Bookshelf | 12 | 1 |  |
| `Thaumcraft:blockCrystal@5` | Entropy Crystal Cluster | 12 | 1 |  |
| `minecraft:stained_glass@10` | Purple Stained Glass | 12 | 1 |  |
| `ForgeMicroblock:chisel_hardened_clay_black@10` | ForgeMicroblock:chisel_hardened_clay_black | 10 | 1 | microblock cover x2/8 material chisel:hardened_clay_black@10 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@12` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 7 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@12 |
| `ForgeMicroblock:gregtech_gt.blockgranites@1` | ForgeMicroblock:gregtech_gt.blockgranites | 6 | 1 | microblock cover x2/8 material gregtech:gt.blockgranites@1 |
| `ForgeMicroblock:chisel_obsidian@7` | ForgeMicroblock:chisel_obsidian | 5 | 1 | microblock cover x2/8 material chisel:obsidian@7 |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 4 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 4 | 1 |  |
| `ForgeMicroblock:chisel_obsidian@6` | ForgeMicroblock:chisel_obsidian | 3 | 1 | microblock cover x2/8 material chisel:obsidian@6 |
| `ForgeMicroblock:Thaumcraft_blockWoodenDevice@6` | ForgeMicroblock:Thaumcraft_blockWoodenDevice | 3 | 1 | microblock cover x2/8 material Thaumcraft:blockWoodenDevice@6 |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 2 | 1 | cablePitDoor copies minecraft:obsidian@0 |
| `Thaumcraft:blockCandle@0` | White Tallow Candle | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies Thaumcraft:blockCosmeticSolid@11 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `Thaumcraft:blockWoodenDevice@6` | Greatwood Planks | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |
| `ForgeMicroblock:minecraft_obsidian@0` | ForgeMicroblock:minecraft_obsidian | 1 | 1 | microblock cover x2/8 material minecraft:obsidian@0 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@1` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 1 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@1 |
| `ForgeMicroblock:chisel_obsidian@12` | ForgeMicroblock:chisel_obsidian | 1 | 1 | microblock cover x2/8 material chisel:obsidian@12 |
| `ForgeMicroblock:chisel_hempcrete@10` | ForgeMicroblock:chisel_hempcrete | 1 | 1 | microblock cover x2/8 material chisel:hempcrete@10 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
