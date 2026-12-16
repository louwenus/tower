# Bill of material — 10-mana-glasshouse (Mana Glasshouse)

Total plan blocks: **2504** · microblock trim parts: **85**

| block (registry@meta) | display | count | stacks (64) | note |
|---|---|---:|---:|---|
| `Thaumcraft:blockMagicalLog@0` | Greatwood Log | 764 | 12 |  |
| `Botania:livingrock@0` | Livingrock | 397 | 7 |  |
| `minecraft:quartz_block@0` | Block of Quartz | 297 | 5 |  |
| `Botania:livingwood@0` | Livingwood | 295 | 5 |  |
| `Botania:manaGlass@0` | Managlass | 192 | 3 |  |
| `Botania:livingrock@1` | Livingrock Brick | 179 | 3 |  |
| `Botania:livingwood@1` | Livingwood Planks | 171 | 3 |  |
| `ForgeMicroblock:etfuturum_smooth_quartz@0` | ForgeMicroblock:etfuturum_smooth_quartz | 50 | 1 | microblock cover x2/8 material etfuturum:smooth_quartz@0 |
| `Botania:livingwood1Slab@8` | Livingwood Plank Slab | 40 | 1 |  |
| `Botania:petalBlock@13` | Green Petal Block | 31 | 1 |  |
| `ForgeMicroblock:minecraft_lapis_block@0` | ForgeMicroblock:minecraft_lapis_block | 31 | 1 | microblock cover x2/8 material minecraft:lapis_block@0 |
| `Botania:quartzTypeMana@0` | Block of Mana Quartz | 17 | 1 |  |
| `Botania:livingwood1Slab@0` | Livingwood Plank Slab | 17 | 1 |  |
| `Botania:shinyFlower@9` | Glimmering Cyan Flower | 17 | 1 |  |
| `Botania:livingwood0Slab@0` | Livingwood Slab | 15 | 1 |  |
| `Botania:livingwood0Slab@8` | Livingwood Slab | 12 | 1 |  |
| `minecraft:leaves@0` | Oak Leaves | 9 | 1 |  |
| `Botania:livingwood@5` | Glimmering Livingwood | 8 | 1 |  |
| `minecraft:iron_bars@0` | Iron Bars | 7 | 1 |  |
| `minecraft:flower_pot@0` | tile.flowerPot | 6 | 1 |  |
| `Botania:livingrock@2` | Mossy Livingrock Brick | 6 | 1 |  |
| `CarpentersBlocks:blockCarpentersDoor@0` | Carpenter's Door | 4 | 1 | cablePitDoor copies Botania:livingwood@1 |
| `minecraft:glowstone@0` | Glowstone | 4 | 1 |  |
| `ForgeMicroblock:minecraft_quartz_block@0` | ForgeMicroblock:minecraft_quartz_block | 4 | 1 | microblock cover x2/8 material minecraft:quartz_block@0 |
| `Botania:shinyFlower@3` | Glimmering Light Blue Flower | 3 | 1 |  |
| `etfuturum:smooth_quartz@0` | Smooth Quartz | 3 | 1 |  |
| `minecraft:quartz_block@2` | Quartz Pillar | 2 | 1 |  |
| `Botania:blazeBlock@0` | Blaze Lamp | 2 | 1 |  |
| `ExtraUtilities:chandelier@0` | Chandelier | 2 | 1 |  |
| `minecraft:quartz_block@1` | Chiseled Quartz Block | 2 | 1 |  |
| `CarpentersBlocks:blockCarpentersHatch@0` | Carpenter's Hatch | 1 | 1 | underfloorTrapdoor copies Botania:livingrock@1 |
| `OpenBlocks:elevator@10` | Elevator | 1 | 1 |  |

Carpenter's blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.
Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).
GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.
