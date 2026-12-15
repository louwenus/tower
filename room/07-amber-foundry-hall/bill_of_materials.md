# Bill of material — 07-amber-foundry-hall (Amber Foundry Hall)

Total plan blocks: **1812** · microblock trim parts: **177**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 757 | 12 |  |
| `chisel:bronzeblock@5` | Block of Bronze | 286 | 5 |  |
| `TConstruct:Smeltery@2` | Seared Bricks | 269 | 5 |  |
| `TConstruct:Smeltery@9` | Fancy Seared Bricks | 143 | 3 |  |
| `TConstruct:GlassBlock.StainedClear@4` | Yellow Stained Glass | 123 | 2 |  |
| `ForgeMicroblock:chisel_bronzeblock@5` | ForgeMicroblock:chisel_bronzeblock | 116 | 2 | microblock cover x2/8 material chisel:bronzeblock@5 |
| `TConstruct:Smeltery@4` | Seared Stone | 103 | 2 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticOpaque@0` | ForgeMicroblock:Thaumcraft_blockCosmeticOpaque | 49 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticOpaque@0 |
| `TConstruct:Smeltery@6` | Seared Paver | 31 | 1 |  |
| `Automagy:blockTranslucent@0` | Glowing Amber | 31 | 1 |  |
| `TConstruct:Smeltery@7` | Cracked Seared Bricks | 13 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 9 | 1 |  |
| `Thaumcraft:blockCosmeticOpaque@0` | Amber Block | 8 | 1 |  |
| `TConstruct:Smeltery@10` | Chiseled Seared Bricks | 8 | 1 |  |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 8 | 1 |  |
| `ForgeMicroblock:TConstruct_Smeltery@6` | ForgeMicroblock:TConstruct_Smeltery | 5 | 1 | microblock cover x2/8 material TConstruct:Smeltery@6 |
| `ForgeMicroblock:gregtech_gt.blockgem1@1` | ForgeMicroblock:gregtech_gt.blockgem1 | 5 | 1 | microblock cover x2/8 material gregtech:gt.blockgem1@1 |
| `BiomesOPlenty:gemOre@15` | Block of Amber | 4 | 1 |  |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 4 | 1 | cablePitDoor copies Thaumcraft:blockCosmeticOpaque@0 |
| `TConstruct:SearedBlock@2` | Casting Basin | 4 | 1 |  |
| `TConstruct:Smeltery@5` | Seared Cobblestone | 3 | 1 |  |
| `gregtech:gt.blockgem1@1` | Block of Amber | 2 | 1 |  |
| `Thaumcraft:blockMetalDevice@0` | Crucible | 2 | 1 |  |
| `ForgeMicroblock:TConstruct_Smeltery@7` | ForgeMicroblock:TConstruct_Smeltery | 2 | 1 | microblock cover x2/8 material TConstruct:Smeltery@7 |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies chisel:bronzeblock@5 |
| `Thaumcraft:blockCustomOre@7` | Amber Bearing Stone | 1 | 1 |  |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
