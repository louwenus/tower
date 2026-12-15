# Bill of material — 03-silverwood-conservatory (Silverwood Conservatory)

Total plan blocks: **1894** · microblock trim parts: **120**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 789 | 13 |  |
| `Thaumcraft:blockWoodenDevice@7` | Silverwood Planks | 263 | 5 |  |
| `Botania:livingrock@0` | Livingrock | 164 | 3 |  |
| `Botania:livingrock@1` | Livingrock Brick | 122 | 2 |  |
| `Botania:livingwood@3` | Framed Livingwood | 97 | 2 |  |
| `Thaumcraft:blockMagicalLog@1` | Silverwood Log | 81 | 2 |  |
| `Botania:livingwood@1` | Livingwood Planks | 72 | 2 |  |
| `Thaumcraft:blockWoodenDevice@6` | Greatwood Planks | 71 | 2 |  |
| `ForgeMicroblock:Thaumcraft_blockWoodenDevice@6` | ForgeMicroblock:Thaumcraft_blockWoodenDevice | 69 | 2 | microblock cover x2/8 material Thaumcraft:blockWoodenDevice@6 |
| `Botania:livingwood@0` | Livingwood | 50 | 1 |  |
| `EnderIO:blockFusedQuartz@1` | Quite Clear Glass | 44 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockWoodenDevice@7` | ForgeMicroblock:Thaumcraft_blockWoodenDevice | 33 | 1 | microblock cover x2/8 material Thaumcraft:blockWoodenDevice@7 |
| `Botania:livingwood@5` | Glimmering Livingwood | 31 | 1 |  |
| `Thaumcraft:blockMagicalLeaves@1` | Silverwood Leaves | 28 | 1 |  |
| `Botania:livingrock@2` | Mossy Livingrock Brick | 17 | 1 |  |
| `Thaumcraft:blockMagicalLeaves@0` | Greatwood Leaves | 17 | 1 |  |
| `minecraft:dirt@0` | Dirt | 14 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 10 | 1 |  |
| `ForgeMicroblock:Forestry_resourceStorage@3` | ForgeMicroblock:Forestry_resourceStorage | 8 | 1 | microblock cover x2/8 material Forestry:resourceStorage@3 |
| `Thaumcraft:blockMetalDevice@8` | Lamp of Growth | 7 | 1 |  |
| `minecraft:bookshelf@0` | Bookshelf | 6 | 1 |  |
| `chisel:silverwood_planks@5` | Silverwood Wood Planks | 5 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockMetalDevice@8` | ForgeMicroblock:Thaumcraft_blockMetalDevice | 4 | 1 | microblock cover x2/8 material Thaumcraft:blockMetalDevice@8 |
| `ExtraUtilities:chandelier@0` | Chandelier | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 2 | 1 | cablePitDoor copies Botania:livingwood@1 |
| `ForgeMicroblock:etfuturum_smooth_quartz@0` | ForgeMicroblock:etfuturum_smooth_quartz | 2 | 1 | microblock cover x2/8 material etfuturum:smooth_quartz@0 |
| `ForgeMicroblock:Thaumcraft_blockMagicalLog@0` | ForgeMicroblock:Thaumcraft_blockMagicalLog | 2 | 1 | microblock cover x2/8 material Thaumcraft:blockMagicalLog@0 |
| `ForgeMicroblock:Botania_livingwood@5` | ForgeMicroblock:Botania_livingwood | 2 | 1 | microblock cover x2/8 material Botania:livingwood@5 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies Botania:livingwood@1 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
