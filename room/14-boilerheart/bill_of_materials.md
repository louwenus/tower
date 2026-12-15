# Bill of material — 14-boilerheart (The Boilerheart)

Total plan blocks: **2170** · microblock trim parts: **155**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 755 | 12 |  |
| `chisel:iron_block@5` | Iron Block | 371 | 6 |  |
| `chisel:brickCustom@5` | Brick Block | 130 | 3 |  |
| `gregtech:gt.blockcasings@1` | LV Machine Casing | 123 | 2 |  |
| `chisel:brickCustom@13` | Brick Block | 116 | 2 |  |
| `chisel:brickCustom@9` | Brick Block | 114 | 2 |  |
| `gregtech:gt.blockcasings@10` | Bronze Plated Bricks | 110 | 2 |  |
| `ForgeMicroblock:chisel_bronzeblock@5` | ForgeMicroblock:chisel_bronzeblock | 79 | 2 | microblock cover x2/8 material chisel:bronzeblock@5 |
| `gregtech:gt.blocktintedglass@4` | Tinted Industrial Glass (Brown) | 72 | 2 |  |
| `gregtech:gt.blockcasings2@0` | Solid Steel Machine Casing | 69 | 2 |  |
| `Railcraft:cube@8` | Creosote Wood Block | 50 | 1 |  |
| `gregtech:gt.blockmachines@5602` | Brass Item Pipe | 48 | 1 | GT item pipe: Brass Item Pipe [medium] |
| `ForgeMicroblock:chisel_iron_block@6` | ForgeMicroblock:chisel_iron_block | 48 | 1 | microblock cover x2/8 material chisel:iron_block@6 |
| `gregtech:gt.blockmachines@5122` | Bronze Fluid Pipe | 45 | 1 | GT fluid pipe: Bronze Fluid Pipe [medium] |
| `chisel:bronzeblock@5` | Block of Bronze | 38 | 1 |  |
| `ForgeMicroblock:gregtech_gt.blockcasings2@0` | ForgeMicroblock:gregtech_gt.blockcasings2 | 28 | 1 | microblock cover x2/8 material gregtech:gt.blockcasings2@0 |
| `minecraft:planks@5` | Dark Oak Planks | 20 | 1 |  |
| `gregtech:gt.blockmetal1@15` | Block of Brass | 19 | 1 |  |
| `gregtech:gt.blockcasings2@2` | Bronze Gear Box Casing | 12 | 1 |  |
| `gregtech:gt.blockcasings3@13` | Bronze Firebox Casing | 9 | 1 |  |
| `gregtech:gt.blockcasings4@15` | Firebricks | 8 | 1 |  |
| `chisel:iron_block@6` | Iron Block | 8 | 1 |  |
| `gregtech:gt.blockcasings2@12` | Bronze Pipe Casing | 7 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 7 | 1 |  |
| `Railcraft:lantern.metal@5` | Steel Lantern | 6 | 1 |  |
| `CarpentersBlocks:blockCarpentersGarageDoor@0` | Carpenter's Garage Door | 4 | 1 | cablePitDoor copies gregtech:gt.blockcasings2@2 |
| `chisel:copperblock@5` | Block of Copper | 4 | 1 |  |
| `gregtech:gt.blockcasings3@10` | Grate Machine Casing | 4 | 1 |  |
| `Railcraft:lantern.metal@2` | Copper Lantern | 4 | 1 |  |
| `minecraft:glowstone@0` | Glowstone | 2 | 1 |  |
| `minecraft:lit_furnace@2` | Furnace | 2 | 1 |  |
| `gregtech:gt.blockmachines@5261` | Small Cast Iron Fluid Pipe | 2 | 1 | GT fluid pipe: Small Cast Iron Fluid Pipe [small] |
| `minecraft:coal_block@0` | Block of Coal | 2 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies chisel:iron_block@6 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `Forestry:engine@4` | Clockwork Engine | 1 | 1 |  |
| `Railcraft:anvil@0` | Steel Anvil | 1 | 1 |  |
| `Forestry:engine@2` | Biogas Engine | 1 | 1 |  |
| `BiblioCraft:BiblioClock@6` | Framed Clock | 1 | 1 |  |
| `gregtech:gt.blockmachines@5111` | Small Copper Fluid Pipe | 1 | 1 | GT fluid pipe: Small Copper Fluid Pipe [small] |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
