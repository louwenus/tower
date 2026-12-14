# Bill of material — 14-boilerheart (The Boilerheart)

Total plan blocks: **1933** · microblock trim parts: **91**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 685 | 11 |  |
| `chisel:iron_block@5` | Iron Block | 333 | 6 |  |
| `chisel:brickCustom@13` | Brick Block | 142 | 3 |  |
| `gregtech:gt.blockcasings@1` | LV Machine Casing | 111 | 2 |  |
| `gregtech:gt.blocktintedglass@4` | Tinted Industrial Glass (Brown) | 74 | 2 |  |
| `chisel:brickCustom@5` | Brick Block | 72 | 2 |  |
| `minecraft:brick_block@0` | Bricks | 65 | 2 |  |
| `gregtech:gt.blockcasings2@0` | Solid Steel Machine Casing | 60 | 1 |  |
| `ForgeMicroblock:chisel_bronzeblock@5` | ForgeMicroblock:chisel_bronzeblock | 52 | 1 | microblock cover x2/8 material chisel:bronzeblock@5 |
| `gregtech:gt.blockcasings@10` | Bronze Plated Bricks | 51 | 1 |  |
| `Railcraft:cube@8` | Creosote Wood Block | 47 | 1 |  |
| `gregtech:gt.blockcasings2@2` | Bronze Gear Box Casing | 47 | 1 |  |
| `gregtech:gt.blockmachines@5122` | Bronze Fluid Pipe | 44 | 1 | GT fluid pipe: Bronze Fluid Pipe [medium] |
| `gregtech:gt.blockmachines@5602` | Brass Item Pipe | 38 | 1 | GT item pipe: Brass Item Pipe [medium] |
| `ForgeMicroblock:chisel_iron_block@6` | ForgeMicroblock:chisel_iron_block | 35 | 1 | microblock cover x2/8 material chisel:iron_block@6 |
| `chisel:bronzeblock@5` | Block of Bronze | 26 | 1 |  |
| `gregtech:gt.blockcasings3@13` | Bronze Firebox Casing | 21 | 1 |  |
| `minecraft:planks@5` | Dark Oak Planks | 20 | 1 |  |
| `gregtech:gt.blockmetal1@15` | Block of Brass | 19 | 1 |  |
| `gregtech:gt.blockcasings4@15` | Firebricks | 11 | 1 |  |
| `gregtech:gt.blockcasings2@12` | Bronze Pipe Casing | 9 | 1 |  |
| `chisel:iron_block@6` | Iron Block | 8 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 7 | 1 |  |
| `chisel:copperblock@5` | Block of Copper | 5 | 1 |  |
| `gregtech:gt.blockcasings3@10` | Grate Machine Casing | 5 | 1 |  |
| `CarpentersBlocks:blockCarpentersGarageDoor@0` | Carpenter's Garage Door | 4 | 1 | cablePitDoor copies gregtech:gt.blockcasings2@2 |
| `Railcraft:lantern.metal@5` | Steel Lantern | 4 | 1 |  |
| `chisel:brickCustom@9` | Brick Block | 4 | 1 |  |
| `Railcraft:lantern.metal@2` | Copper Lantern | 4 | 1 |  |
| `ForgeMicroblock:chisel_bronzeblock@5` | ForgeMicroblock:chisel_bronzeblock | 4 | 1 | microblock cover x1/8 material chisel:bronzeblock@5 |
| `minecraft:glowstone@0` | Glowstone | 2 | 1 |  |
| `minecraft:lit_furnace@2` | Furnace | 2 | 1 |  |
| `minecraft:coal_block@0` | Block of Coal | 2 | 1 |  |
| `gregtech:gt.blockmachines@5261` | Small Cast Iron Fluid Pipe | 2 | 1 | GT fluid pipe: Small Cast Iron Fluid Pipe [small] |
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
