# Archived generator algorithms

- `generate_v2_v3_steep_stairs_2026-12-11.js` — per-lane steep stairs, one-block rise per cell, bark shift/lean era.
- `generate_v2_micro_ramp_v4_2026-12-11.js` — 8-octant microblock ramp, physical-cell scan, merge to slabs/stairs/full, tunnels after the ramp.
- `generate_v2_normal_stairs_2026-12-11.js` — hybrid normal-slope stairs (proven rise-cell type logic) with balcony-floor catwalks; superseded by the microblock rework.
- `generate_v2_micro_ramp_v5_2026-12-11.js` — final microblock ramp with cross-lane level copy, vertical heal, same-height repair, adjacent-lane transverse check, and microblock support fill; default + 70-case sweep 0 violations.
- `generate_v2_micro_ramp_v6_2026-12-11.js` — adds `stairRaw` (raw 1/8 vs merged), wood micro preview, top-pair support microblocks, micro-mask-first healing, `stairGap: 0` default, and 1/8 outer-lane smoothing.
- `generate_v2_micro_ramp_v7_pre_corner_2026-12-12.js` — v7 before the corner-scale surface/tunnel refactor.
- `generate_v2_corner_scale_v8_2026-12-12.js` — corner-scale surface/tunnel masks, filtered debug overlay, debug info panel, wider zoom; 60-case validator 0/0.
- `generate_v2_corner_only_debug_2026-12-12.js` — active corner-only solver build; known 13 longitudinal / 2 transverse failures at shared-cell T-junctions. Stable 60/0 snapshot is `generate_v2_corner_scale_v8_2026-12-12.js`.
- `generate_v2_half_scale_debug_2026-12-12.js` — active half-block-scale corner-only debug build (H2 heights, 2×2×2 half grid, visible-only debug overlay). Known 4 longitudinal / 2 transverse failures.
- `generate_v2_pre_stair_module_2026-12-12.js` — pre-refactor `generate_v2.js` with section 7 (and schedule/door/debug parts) still inline; geometry matches the extracted `stair_generator.js` build byte-for-byte. `view_pre_stair_module_2026-12-12.html` is the matching page. Keep for rollback.
