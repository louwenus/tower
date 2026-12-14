# Bill of material — 09-nether-relay-antechamber (Nether Relay Antechamber)

Total plan blocks: **1774** · microblock trim parts: **32**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 820 | 13 |  |
| `Thaumcraft:blockCosmeticSolid@1` | Obsidian Tile | 236 | 4 |  |
| `minecraft:nether_brick@0` | Nether Bricks | 178 | 3 |  |
| `etfuturum:red_netherbrick@2` | Chiseled Nether Bricks | 132 | 3 |  |
| `chisel:netherrack@2` | Netherrack | 126 | 2 |  |
| `etfuturum:red_netherbrick@0` | Red Nether Bricks | 120 | 2 |  |
| `chisel:nether_brick@9` | Nether Brick | 61 | 1 |  |
| `minecraft:soul_sand@0` | Soul Sand | 40 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@4` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 30 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@4 |
| `chisel:bloodRune@2` | Blood Rune | 18 | 1 |  |
| `CarpentersBlocks:blockCarpentersGarageDoor@0` | Carpenter's Garage Door | 6 | 1 | cablePitDoor copies etfuturum:red_netherbrick@0 |
| `etfuturum:magma@0` | Magma Block | 6 | 1 |  |
| `etfuturum:red_netherbrick@1` | Cracked Nether Bricks | 5 | 1 |  |
| `Ztones:tile.glaxx@8` | Tinted Glass ⑧ | 5 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 5 | 1 |  |
| `minecraft:glowstone@0` | Glowstone | 4 | 1 |  |
| `etfuturum:chain@0` | Chain | 4 | 1 |  |
| `Thaumcraft:blockCosmeticSolid@15` | Ancient Stone Pedestal | 2 | 1 |  |
| `Thaumcraft:blockCandle@14` | Red Tallow Candle | 2 | 1 |  |
| `chisel:netherrack@1` | Netherrack | 2 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@1` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 2 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@1 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 1 | 1 |  |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
