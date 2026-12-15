# Bill of material — 13-mv-grid (MV Grid Control)

Total plan blocks: **1819** · microblock trim parts: **68**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 822 | 13 |  |
| `Botania:stone@5` | Polished Basalt | 413 | 7 |  |
| `gregtech:gt.blockcasings2@0` | Solid Steel Machine Casing | 214 | 4 |  |
| `gregtech:gt.blockcasings2@13` | Steel Pipe Casing | 69 | 2 |  |
| `minecraft:quartz_block@1` | Chiseled Quartz Block | 61 | 1 |  |
| `gregtech:gt.blockmetal6@13` | Block of Steel | 33 | 1 |  |
| `gregtech:gt.blockcasings2@6` | Processor Machine Casing | 27 | 1 |  |
| `gregtech:gt.blockcasings@2` | MV Machine Casing | 26 | 1 |  |
| `gregtech:gt.blocktintedglass@1` | Tinted Industrial Glass (Light Gray) | 24 | 1 |  |
| `ForgeMicroblock:gregtech_gt.blockmetal6@13` | ForgeMicroblock:gregtech_gt.blockmetal6 | 24 | 1 | microblock cover x2/8 material gregtech:gt.blockmetal6@13 |
| `gregtech:gt.blockcasings2@3` | Steel Gear Box Casing | 20 | 1 |  |
| `gregtech:gt.block.longdistancepipe@1` | Long Distance Item Pipeline Pipe | 19 | 1 |  |
| `ForgeMicroblock:gregtech_gt.blockcasings2@0` | ForgeMicroblock:gregtech_gt.blockcasings2 | 18 | 1 | microblock cover x2/8 material gregtech:gt.blockcasings2@0 |
| `gregtech:gt.blockcasings@3` | HV Machine Casing | 14 | 1 |  |
| `ForgeMicroblock:gregtech_gt.blockcasings2@6` | ForgeMicroblock:gregtech_gt.blockcasings2 | 14 | 1 | microblock cover x2/8 material gregtech:gt.blockcasings2@6 |
| `minecraft:lit_redstone_lamp@0` | tile.redstoneLight | 12 | 1 |  |
| `minecraft:redstone_block@0` | Block of Redstone | 12 | 1 |  |
| `minecraft:redstone_lamp@0` | Redstone Lamp | 12 | 1 |  |
| `ForgeMicroblock:etfuturum_smooth_quartz@0` | ForgeMicroblock:etfuturum_smooth_quartz | 12 | 1 | microblock cover x2/8 material etfuturum:smooth_quartz@0 |
| `minecraft:glowstone@0` | Glowstone | 9 | 1 |  |
| `Thaumcraft:blockMetalDevice@7` | Arcane Lamp | 6 | 1 |  |
| `gregtech:gt.blockcasings3@10` | Grate Machine Casing | 6 | 1 |  |
| `CarpentersBlocks:blockCarpentersGarageDoor@0` | Carpenter's Garage Door | 4 | 1 | cablePitDoor copies gregtech:gt.blockcasings2@0 |
| `gregtech:gt.blockcasings2@7` | Data Drive Machine Casing | 4 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 4 | 1 |  |
| `gregtech:gt.blockcasings2@11` | Motor Machine Casing | 2 | 1 |  |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies gregtech:gt.blockcasings2@0 |
| `IC2:blockElectric@7` | CESU | 1 | 1 |  |
| `IC2:blockElectric@4` | MV-Transformer | 1 | 1 |  |
| `chisel:laboratoryblock@11` | Laboratory Block | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
