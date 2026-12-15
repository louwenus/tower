# Bill of material — 01-astral-observatory (Astral Observatory)

Total plan blocks: **1564** · microblock trim parts: **556**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 755 | 12 |  |
| `ForgeMicroblock:gregtech_gt.blockgranites@0` | ForgeMicroblock:gregtech_gt.blockgranites | 317 | 5 | microblock cover x2/8 material gregtech:gt.blockgranites@0 |
| `Thaumcraft:blockCosmeticSolid@4` | Thaumium Block | 207 | 4 |  |
| `minecraft:quartz_block@0` | Block of Quartz | 202 | 4 |  |
| `Thaumcraft:blockCosmeticSolid@7` | Arcane Stone Bricks | 104 | 2 |  |
| `Thaumcraft:blockCosmeticSolid@6` | Arcane Stone Block | 97 | 2 |  |
| `Ztones:tile.crayBlock@9` | Cray ⑨ | 81 | 2 |  |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@4` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 69 | 2 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@4 |
| `ForgeMicroblock:Thaumcraft_blockCosmeticSolid@6` | ForgeMicroblock:Thaumcraft_blockCosmeticSolid | 47 | 1 | microblock cover x2/8 material Thaumcraft:blockCosmeticSolid@6 |
| `minecraft:stained_glass@10` | Purple Stained Glass | 45 | 1 |  |
| `ForgeMicroblock:minecraft_quartz_block@0` | ForgeMicroblock:minecraft_quartz_block | 41 | 1 | microblock cover x2/8 material minecraft:quartz_block@0 |
| `ForgeMicroblock:Ztones_tile.crayBlock@9` | ForgeMicroblock:Ztones_tile.crayBlock | 31 | 1 | microblock cover x2/8 material Ztones:tile.crayBlock@9 |
| `etfuturum:amethyst_block@0` | Amethyst Block | 20 | 1 |  |
| `ForgeMicroblock:Ztones_tile.bittBlock@9` | ForgeMicroblock:Ztones_tile.bittBlock | 19 | 1 | microblock cover x2/8 material Ztones:tile.bittBlock@9 |
| `etfuturum:smooth_quartz@0` | Smooth Quartz | 12 | 1 |  |
| `Ztones:tile.agonBlock@7` | Agon ⑦ | 12 | 1 |  |
| `gregtech:gt.blockgranites@0` | Black Granite | 12 | 1 |  |
| `ForgeMicroblock:Thaumcraft_blockMetalDevice@7` | ForgeMicroblock:Thaumcraft_blockMetalDevice | 7 | 1 | microblock cover x2/8 material Thaumcraft:blockMetalDevice@7 |
| `minecraft:leaves@0` | Oak Leaves | 6 | 1 |  |
| `ForgeMicroblock:gregtech_gt.blockmetal1@15` | ForgeMicroblock:gregtech_gt.blockmetal1 | 5 | 1 | microblock cover x2/8 material gregtech:gt.blockmetal1@15 |
| `ForgeMicroblock:Ztones_tile.crayBlock@10` | ForgeMicroblock:Ztones_tile.crayBlock | 5 | 1 | microblock cover x2/8 material Ztones:tile.crayBlock@10 |
| `ForgeMicroblock:etfuturum_amethyst_block@0` | ForgeMicroblock:etfuturum_amethyst_block | 4 | 1 | microblock cover x2/8 material etfuturum:amethyst_block@0 |
| `etfuturum:amethyst_cluster_2@6` | Amethyst Cluster | 3 | 1 |  |
| `ForgeMicroblock:etfuturum_smooth_quartz@0` | ForgeMicroblock:etfuturum_smooth_quartz | 3 | 1 | microblock cover x2/8 material etfuturum:smooth_quartz@0 |
| `Ztones:tile.crayBlock@10` | Cray ⑩ | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 2 | 1 | cablePitDoor copies Thaumcraft:blockCosmeticSolid@4 |
| `ExtraUtilities:chandelier@0` | Chandelier | 2 | 1 |  |
| `ForgeMicroblock:minecraft_lapis_block@0` | ForgeMicroblock:minecraft_lapis_block | 2 | 1 | microblock cover x2/8 material minecraft:lapis_block@0 |
| `ForgeMicroblock:Thaumcraft_blockTable@15` | ForgeMicroblock:Thaumcraft_blockTable | 2 | 1 | microblock cover x2/8 material Thaumcraft:blockTable@15 |
| `ForgeMicroblock:Thaumcraft_blockStoneDevice@1` | ForgeMicroblock:Thaumcraft_blockStoneDevice | 2 | 1 | microblock cover x2/8 material Thaumcraft:blockStoneDevice@1 |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies minecraft:quartz_block@0 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |
| `ForgeMicroblock:Ztones_tile.solsBlock@1` | ForgeMicroblock:Ztones_tile.solsBlock | 1 | 1 | microblock cover x2/8 material Ztones:tile.solsBlock@1 |
| `ForgeMicroblock:Thaumcraft_blockCrystal@4` | ForgeMicroblock:Thaumcraft_blockCrystal | 1 | 1 | microblock cover x2/8 material Thaumcraft:blockCrystal@4 |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
