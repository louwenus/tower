# Bill of material — 09-nether-relay-antechamber (Nether Relay Antechamber)

Total plan blocks: **1716** · microblock trim parts: **177**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 820 | 13 |  |
| `Thaumcraft:blockCosmeticSolid@1` | Obsidian Tile | 238 | 4 |  |
| `minecraft:nether_brick@0` | Nether Bricks | 190 | 3 |  |
| `chisel:netherrack@2` | Netherrack | 123 | 2 |  |
| `etfuturum:red_netherbrick@2` | Chiseled Nether Bricks | 112 | 2 |  |
| `etfuturum:red_netherbrick@0` | Red Nether Bricks | 110 | 2 |  |
| `chisel:nether_brick@9` | Nether Brick | 61 | 1 |  |
| `ForgeMicroblock:chisel_nether_brick@4` | ForgeMicroblock:chisel_nether_brick | 58 | 1 | microblock cover x2/8 material chisel:nether_brick@4 |
| `ForgeMicroblock:etfuturum_smooth_quartz@0` | ForgeMicroblock:etfuturum_smooth_quartz | 50 | 1 | microblock cover x2/8 material etfuturum:smooth_quartz@0 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@4` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 32 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@4 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@1` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 28 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@1 |
| `chisel:nether_brick@4` | Nether Brick | 10 | 1 |  |
| `etfuturum:red_netherbrick@1` | Cracked Nether Bricks | 10 | 1 |  |
| `ForgeMicroblock:minecraft_obsidian@0` | ForgeMicroblock:minecraft_obsidian | 8 | 1 | microblock cover x2/8 material minecraft:obsidian@0 |
| `etfuturum:magma@0` | Magma Block | 6 | 1 |  |
| `Ztones:tile.glaxx@8` | Tinted Glass ⑧ | 5 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 5 | 1 |  |
| `CarpentersBlocks:blockCarpentersGarageDoor@0` | Carpenter's Garage Door | 4 | 1 | cablePitDoor copies etfuturum:red_netherbrick@0 |
| `minecraft:glowstone@0` | Glowstone | 4 | 1 |  |
| `chisel:netherrack@9` | Netherrack | 4 | 1 |  |
| `etfuturum:chain@0` | Chain | 4 | 1 |  |
| `Thaumcraft:blockCosmeticSolid@15` | Ancient Stone Pedestal | 2 | 1 |  |
| `Thaumcraft:blockCandle@14` | Red Tallow Candle | 2 | 1 |  |
| `chisel:netherrack@1` | Netherrack | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies minecraft:nether_brick@0 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `etfuturum:smooth_quartz@0` | Smooth Quartz | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |
| `ForgeMicroblock:etfuturum_magma@0` | ForgeMicroblock:etfuturum_magma | 1 | 1 | microblock cover x2/8 material etfuturum:magma@0 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
