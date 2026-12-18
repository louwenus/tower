# Minecraft build best practices — interior base rooms & large outdoor tree

Targeted at the carved-tree base / magic tree tower: the 5-tall themed interior rooms
(`room/`) and the large outdoor tree/tower exterior. Complements the standing briefs in
`agent.md`, `room/agent.md`, and `MICROBLOCKS.md` / `MICROBLOCK_LIMITS.md`.

**Two rules that override older habits:**

- **The base is for actual use, not just display.** Features people interact with or look
  at up close — fences/railings, door frames, handles, furniture, trim, sills — must be
  **human-sized**. A 1-block-thick fence post or chunky 1-block latch is too coarse.
  **Use and abuse FMB (Forge MicroBlocks) to gain resolution.**
- **Decorative cost is no longer a constraint** (authorized creative for decoration). Spend
  expensive blocks freely when they look right; do not substitute cheaper equivalents just
  to save material.

## Universal (applies to both)

- **Read the silhouette first, then the details.** A build should be recognizable from 30+
  blocks away and from every angle — orbit renders, not one hero shot.
- **Palette discipline:** 3–5 material families, roughly 60% dominant / 30% secondary / 10%
  accent. Control *value* contrast (light/mid/dark) more than hue. Avoid random single-block
  noise across big fields.
- **Depth over paint:** recess windows, doors, carvings, and trim; add plinths, cornices,
  ribs, sills. Avoid flat walls with decorative blocks stuck on the face ("slab-on-wall" spam).
- **Sculpt with FMB, not just stairs/slabs.** Wherever you would normally reach for stairs,
  slabs, or walls to fake a bevel, curve, chamfer, or relief, **use and abuse FMB for depth and
  sub-block rendering**: panels, corners, edges, posts, covers, and 1/8-scale stacks. FMB
  replaces "sculpt with stairs/slabs" as the main shaping tool.
- **Smooth curves with FMB.** Do not settle for stair-stepped circles, arches, or domes.
  Build smooth curved walls, vaults, domes, arches, trunk spirals, branches, and roots from
  FMB corner/edge/panel cells so curves read cleanly at human scale. (Check legal part
  combinations in `MICROBLOCK_LIMITS.md`; stay under the 250-part cap.)
- **Human-scale detail:** railings, gates, trim profiles, furniture legs, curio stands, and
  lamp brackets should be built at real sub-block proportions with FMB cuts — not 1-block
  approximations.
- **Respect a detail budget:** big forms → medium structure → small accents. Over-detailing
  everything kills focal points.
- **Scale consistency:** doorway/arch heights, rail heights, trim thickness should read
  consistently. Oversized proportions beat realistic ones in Minecraft, but functional
  features must still fit a player.
- **Lighting is part of the build:** layer ambient (windows/glow), task (lamps), and accent
  light. Hidden light sources; contrast pools of light and shadow. Avoid torch-spam uniformity.
- **Verify and iterate:** render floorplan/interior/ceiling/cutaway views, test in-game at eye
  level in daylight, and check what looks good *empty* as well as furnished. Verify every
  block/microblock material is available and renders (texture audit).

## Interior base room (5-tall, R=11 cylinder)

**Layout & circulation**
- Plan function first: entry threshold, clear centre disc (elevator, dist ≤ 3),
  balcony/tunnel/service 2-wide spokes, then decorate around them. Keep large usable floor
  area for later contents and player movement.
- Pick one **focal wall** (usually opposite the tunnel mouth) and one hero feature; everything
  else supports it.
- Work in the fixed geometry: floor y0, usable air y1–5, ceiling y6, plenum 7–8. Don't fight
  the 5-block height — use it, and use FMB to make it feel taller (thin cornices, recessed
  coffers, slim ribs).
- Align radial symmetry to the tunnel direction (rel 0°) so the room makes sense from the
  entrance.
- **Clearances are gameplay, not just display:** doors, thresholds, spokes, balcony access,
  cable pit, and the elevator disc must stay usable and human-scaled.

**Walls, floor, ceiling**
- Treat the ceiling as the fifth wall: coffers, ribs, beams, recessed panels, hanging lamps,
  or a leaf canopy hung *below* a plain ceiling (leaves can't be microblock-sliced and are
  partly see-through).
- Compose walls in three bands: plinth/base, field, cornice/frieze. Break the circular wall
  with pilasters or radial ribs — and use FMB to keep those profiles slim and crisp.
- Anchor floor patterns to geometry — concentric rings, radial runes, quadrants — not generic
  checkerboards; change material at thresholds. Use FMB inlays/ticks for rune segments.
- **Segment metal panels** (bolted/riveted Chisel variants over contrasting backing) or use
  metal only as trim/pilasters. Continuous metal sheets read badly side-by-side; use FMB
  panels/edges to create seams, rivets, and stepped plating.
- Frame windows properly: recess, sill, lintel, pattern glass or sidelights, aligned heights.
  Sills and mullions are where FMB pays off most at human scale.
- For magic rooms, add segmented **rune-like carving** (glyph rings/ticks) rather than plain
  rings.
- Use FMB freely for furniture, bracket lamps, shelves, altar details, pipes' trims, and
  decorative props at true sub-block resolution.

**Mood, props & cost**
- Reserve the accent colour (purple) for the dyed elevators; the disc around it can vary per
  room.
- **No material economising:** since decoration is creative-authorized, use the best-looking
  block for the job (thaumium, brass, bronze, rare CTM variants, etc.) rather than downgrading
  to cheaper look-alikes. Microblocks are still preferred for *resolution and shaping*, not as
  a cost-saving substitute.
- Integrate functional blocks into the design: cable-pit door/garage door, underfloor
  trapdoor, balcony access, wall lining for the stair bore (human-sized and usable).
- Lighting is aesthetic; spawn-proofing is the hidden Extra Utilities chandelier in the
  plenum at (0,8,0). Intentionally dark rooms are fine.
- Leave breathing room: don't fill every cell; ensure a 5-tall room still reads clearly from
  eye level and from the floorplan view.

## Large outdoor tree (trunk/tower + canopy)

**Trunk & roots**
- Build a tapering, slightly twisted/leaning trunk with a flared root base and buttresses —
  never a straight pipe. Vary the radius per layer and add deliberate bulge/lean.
- **Sculpt curves with FMB** instead of stair-stepped cylinders: use FMB edges/corners/panels
  to round the trunk, buttress flanks, and root flares smoothly at eye level and in silhouette.
- Give the bark visible structure: vertical ridges/streaks, darker crevices, lighter faces,
  knots, hollows, moss/fungi/vines — with FMB relief for ridges and recessed seams, not noisy
  flat textures.
- Make roots spread 4–8 blocks and taper into terrain; seat the base in a slight
  mound/rock/grass so it never floats.
- If the trunk is a building shell, keep wall thickness readable from outside so it still
  reads as a tree, and give exterior openings bark frames/trim at human scale.

**Branching**
- Use 3–5 main boughs at varied heights on alternating sides, with 2 levels of sub-branches.
  Avoid symmetrical Y-forks and repeated angles.
- Thicken branch collars where they leave the trunk, bury the start inside the trunk, and bend
  gradually — no sharp elbows, no floating branches. Use FMB for smooth branch bends and
  tapered joints.
- Taper branch diameter along their length; let a few tips poke out through the canopy.

**Canopy**
- Build layered clusters (3–5 block blobs) forming an irregular silhouette with lobes,
  overhangs, and sky holes — not one ellipsoid/sphere.
- Vary leaf blocks/types and shade: darker undersides and interior, lighter top; blend leaf
  variants to suggest depth instead of speckling single blocks.
- Keep the interior somewhat hollow/less dense: better depth, fewer leaves, less lag, and
  light can pass through.
- Overlap leaf clusters 1–2 blocks past branch tips so branches don't look stuck on.

**Scale, integration & technical**
- Design the tree around the tower's function: align tunnel mouths, balconies, windows, and
  interior rooms with trunk/branch geometry; leave clearance for room walls.
- Add restrained life and night-time readability: hidden glow/lanterns in canopy and branch
  crotches, a few hanging elements, fireflies — imply motion through asymmetry.
- Test from ground level, distance, and aerial orbit; use the viewer's **Hide leaves** toggle
  and cutaway views to verify structure under the foliage.
- Watch performance/state: persistent leaves or proper placement to avoid decay, keep leaf
  counts reasonable, check microblock part caps and occlusion rules, and verify in the real
  renderer (tile entities, material registration, random ticks).

## Biggest mistakes to avoid
- Flat single-material walls and spherical/egg canopies.
- Defaulting to stair/slab "stepped" curves when FMB can make them smooth.
- 1-block-thick "display" fences, frames, handles, and trim in a base meant for actual play.
- Detail spam with no focal hierarchy.
- Symmetry everywhere / copy-pasted branch or room motifs.
- Downgrading materials for cost when creative decoration is authorized.
- Hiding functional blocks (elevator clear zone, spokes, cable access, chandelier) after the
  fact.
- Judging from one viewpoint or from the 3D viewer alone before checking in-game light and
  scale.
