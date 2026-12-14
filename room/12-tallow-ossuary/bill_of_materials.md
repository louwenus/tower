# Bill of material — 12-tallow-ossuary (Tallow Ossuary)

Total plan blocks: **1810** · microblock trim parts: **118**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 837 | 14 |  |
| `Thaumcraft:blockCosmeticSolid@11` | Ancient Stone | 291 | 5 |  |
| `Thaumcraft:blockCosmeticSolid@12` | Ancient Rock | 225 | 4 |  |
| `Thaumcraft:blockCosmeticSolid@5` | Tallow Block | 170 | 3 |  |
| `chisel:boneBlock@0` | Bone Block | 81 | 2 |  |
| `Thaumcraft:blockCosmeticSolid@7` | Arcane Stone Bricks | 69 | 2 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@4` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 44 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@4 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@6` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 35 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@6 |
| `Thaumcraft:blockCosmeticSolid@14` | Crusted Stone | 24 | 1 |  |
| `Thaumcraft:blockCosmeticSolid@15` | Ancient Stone Pedestal | 19 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@5` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 18 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@5 |
| `Thaumcraft:blockCosmeticSolid@4` | Thaumium Block | 17 | 1 |  |
| `ForgeMicroblock:minecraft_iron_block@0` | ForgeMicroblock:minecraft_iron_block | 16 | 1 | microblock cover x2/8 material minecraft:iron_block@0 |
| `Thaumcraft:blockCandle@0` | White Tallow Candle | 12 | 1 |  |
| `chisel:boneBlock@2` | Bone Block | 10 | 1 |  |
| `Botania:manaGlass@0` | Managlass | 10 | 1 |  |
| `chisel:boneBlock@1` | Bone Block | 8 | 1 |  |
| `chisel:boneBlock@3` | Bone Block | 6 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 6 | 1 |  |
| `chisel:thaumium@1` | Thaumium Block | 5 | 1 |  |
| `ForgeMicroblock:chisel_boneBlock@0` | ForgeMicroblock:chisel_boneBlock | 5 | 1 | microblock cover x2/8 material chisel:boneBlock@0 |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 4 | 1 | cablePitDoor copies Thaumcraft:blockCosmeticSolid@4 |
| `Thaumcraft:blockJar@0` | Warded Jar | 4 | 1 |  |
| `Thaumcraft:blockMetalDevice@8` | Lamp of Growth | 4 | 1 |  |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 3 | 1 |  |
| `minecraft:skull@0` | tile.skull | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies Thaumcraft:blockCosmeticSolid@11 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
