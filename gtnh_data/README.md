# GTNH static block map + live dump

Generated from the local PrismLauncher instance:

`/home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft`

## Files

- `colors.json` — `"<domain>:<texture path>" -> "#rrggbb"`, the average colour of every
  block texture in the vanilla jar + 244 mod jars (24,537 entries). This is the file the
  viewer's **Import colors.json** button expects.
- `blocks.json` — `"<domain>:<registry name>" -> { metas: [...], name: "..." }`, parsed from
  the pack's `config/IguanaTinkerTweaks/BlockDefaults.cfg` registry list (1,363 blocks).
- `lang.json` — `tile.*.name` / `gt.*.name` display names from the pack's `en_US.lang`
  files (11,555 entries).
- `textures.txt` — one texture key per line.
- `index.html` — searchable colour gallery; click a key to copy it.
- `textures/` — the curated themed PNGs + the 349 vanilla 1.7.10 block PNGs (749 files).
  The 10k+ icon cache from the live dump was pruned; `gtnh_textures.js` is self-contained.
- `gtnh_block_dump.json` — raw live-client dump (4,293 blocks, 68,688 metas, 19.8 MB):
  registry name, real numeric id, class, render type, opacity, bounds, per-side icon
  names, per-meta item icon/display/tint/shape.
- `../gtnh_ids.js` — registry name -> real runtime numeric block id.
- `../gtnh_meta.js` — per-registry `{id, shape, icons[16], colors[16], shapes[16], displays[16]}`.
- `../gtnh_blocks.js` — 20,557-entry searchable library, one entry per distinct block/meta:
  `[registry, display, category, icon, colour, id, meta, shape]`.
- `../gtnh_textures.js` — 9,765 icon keys / 9,351 unique 16x16 data URLs (11.5 MB),
  content-deduplicated and cropped to the first animation frame.
- `../gtnh_palette.js` — curated themed palette (unchanged).
- `../gtnh_pipes.js` — 1,153 GT `MetaPipeEntity` definitions (238 fluid, 114 item,
  794 cable, 7 addon pipes) from `gtnh_pipe_dump.json`: id, class, kind, material,
  tint, size/thickness, capacity/heat/gas proof, block meta (`getTileEntityBaseType`,
  4..11), item damage (= id), texture-set icon, and the `mConnections` side-bit
  mechanics. Frames and other non-pipe `MetaPipeEntity` subclasses are dropped.

## Numeric block ids

Minecraft 1.7.10 assigns numeric ids at runtime. The tiny Forge mod in `../gtnh_dumper/`
was run on the GTNH client to dump the real table. The classic `.schematic` format only
stores 12-bit ids (0–4095), so `buildSchematic` uses the real id when it fits and otherwise
allocates a free placeholder; the `SchematicaMapping` compound still maps every registry
name + meta, and Schematica resolves by name. 368 blocks have ids above 4095.

## Regenerate

The live dump is the authoritative source for icons/tints/shapes:

```sh
# 1. copy the dumper into the instance mods/ and launch once; it dumps then exits.
#    Disable ScreenshotJob's auto-join first (rename the jar to .disabled); re-enable it
#    after the dump. The dumper writes BOTH block and pipe dumps and shuts the client down.
cp gtnh_dumper/gtnh_dumper.jar \
  /home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft/mods/zzz_gtnh_dumper.jar
prismlauncher -l GTNH.2.9.2 -o Dumper
# leave the window alone until it closes itself, then remove the jar
rm /home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft/mods/zzz_gtnh_dumper.jar

# 2. rebuild the static files
python3 process_gtnh_dump.py
```

`process_gtnh_dump.py` reads `gtnh_data/gtnh_block_dump.json` and
`gtnh_data/gtnh_pipe_dump.json` (falling back to the instance `dumps/` folder), resolves
icon names case-insensitively across mods + resource packs, extracts PNGs, and writes
`gtnh_ids.js`, `gtnh_meta.js`, `gtnh_blocks.js`, `gtnh_textures.js` and
`gtnh_pipes.js`.

The older `extract_gtnh.py` / `build_gtnh_palette.py` / `build_gtnh_blocks.py` /
`build_gtnh_textures_js.py` pipeline still exists for the curated palette and colour map;
the live dump supersedes the heuristic block library and texture embedder.
