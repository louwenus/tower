# Screenshot Job — in-game schematic build + camera screenshots

`ScreenshotJob/` is a small **client-side Forge 1.7.10** mod that turns a running GT:NH
creative world into a render service:

1. submits a `.schematic` (path or base64),
2. builds it at a world origin on the integrated server,
3. positions an invisible camera at each requested schematic-relative view,
4. hides the HUD/hand,
5. writes a PNG per view,
6. returns the absolute paths as JSON.

It is installed as a normal mod jar in the GT:NH instance and exposes a localhost HTTP API.

**Status 2026-12-14: this is the active build/render pipeline.** `Schematica` and
`Schematica-Plus` are not used for normal work. The `Schematica-GTNH/` GT-pipe
coremod is installed for rooms with GT pipes during design; ScreenshotJob remains
the active renderer. `render_schematic.py` now identifies the game window by its
XWayland class (`com.gtnewhorizons.Lwjgl3ifyMinecraft`) and excludes Firefox,
Chromium and PrismLauncher, so a GTNH Discord tab or the Prism console cannot be
mistaken for the game.

This file is the usage documentation. The CLI-level reference is also available with
`python3 render_schematic.py --help`.

Crash hardening (2026-12-14): `LoadedSchematic` drops invalid ForgeMultipart parts
before creating/sending a `savedMultipart` tile (notably face/corner/edge `size=8`,
which makes `FaceMicroblock.getBounds()` index `-126`), and `JobManager` now
refuses/aborts jobs when the client or integrated-server world is unloaded instead
of throwing `world is null` in `clientReady`. Room 04's SLIT SHUTTER panels were
the source of the `0x82` shape; they are now size 7 and the room was rebuilt.

## Why a custom mod?

Searched 1.7.10 options: Camera Studio / MineCamera / Multishot / Minema do camera paths and
screenshots; Schematica / Schematica-Plus / WorldEdit do schematic paste; BlockRenderer6343
renders previews in a GUI. None provides a callable “paste this file + render these viewpoints”
service. `ScreenshotJob` combines those pieces in one small client mod.

## Install

```sh
cd ScreenshotJob
JAVA_HOME=/path/to/jdk17 ./gradlew assemble
# production jar (not -dev / -sources): build/libs/screenshotjob-<version>.jar
cp "$(ls build/libs/screenshotjob-*.jar | grep -v -- '-dev\|-sources' | head -1)" \
  /home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft/mods/screenshotjob-1.0.0.jar
```

The mod is client-only. It is not needed on a server, but it only builds in a
**singleplayer (integrated-server) world**; a remote server is rejected.

**Restart the Minecraft client after replacing the jar** (Forge loads mods at startup).
The GTNH 2.9.2 instance currently has `mods/screenshotjob-1.0.0.jar`. If you rebuild, copy the
new jar and restart; Forge does not hot-reload mods.

Create/enter a **creative world**, preferably a flat or void world. The mod builds real blocks
in that world, so use a disposable copy.

## Configuration

`config/screenshotjob.cfg`:

| key | default | meaning |
| --- | --- | --- |
| `port` | `8123` | localhost HTTP port (bound to 127.0.0.1 only) |
| `settleTicks` | `20` | client ticks after building before the first view |
| `viewSettleTicks` | `10` | client ticks after moving the camera before each screenshot |
| `maxBlocksPerTick` | `20000` | blocks placed per integrated-server task |
| `loadRadiusChunks` | `3` | extra chunk radius loaded around the build and views |
| `jobTimeoutSeconds` | `300` | whole-job HTTP timeout |
| `keepAliveSeconds` | `60` | keep the game unpaused/boosted for this many seconds around a job |
| `keepAliveFps` | `260` | temporary frame limit during jobs and the keep-alive window (`0` = leave unchanged) |
| `outputDir` | `screenshotjob` | default screenshot directory (relative to the game dir) |
| `token` | empty | optional `Authorization: Bearer …` token |
| `autoJoinEnabled` | `true` | auto-join the latest matching singleplayer world on startup / after a network error |
| `autoJoinPattern` | `(?i).*render.*` | Java regex matched against world display name and folder name |
| `autoCloseDisconnected` | `true` | close a `GuiDisconnected` network-error screen and auto-join |
| `autoJoinDelayTicks` | `20` | ticks to wait on the main menu before auto-joining |

## API

### `GET /health`

```json
{"ok": true, "mod": "screenshotjob", "port": 8123, "busy": false, "queue": 0}
```

### `POST /render`

```json
{
  "schematic": "/absolute/path/to/build.schematic",
  "origin": [0, 64, 0],
  "clear": true,
  "clearPrevious": true,
  "clampToWorldOrigin": true,
  "tpToBuild": false,
  "restorePlayer": false,
  "settleTicks": 20,
  "viewSettleTicks": 10,
  "outputDir": "/absolute/path/to/shots",
  "views": [
    {"name":"front", "x":0, "y":25, "z":-45, "yaw":0,   "pitch":10, "fov":70},
    {"name":"back",  "x":0, "y":25, "z":45,  "yaw":180, "pitch":10},
    {"name":"top",   "x":0, "y":80, "z":0,   "yaw":0,   "pitch":90}
  ]
}
```

- `schematic` may be omitted in favour of `schematicBase64`.
- `origin` is the fixed world position of the schematic’s minimum corner. With the default
  `clampToWorldOrigin:true`, the player is not teleported, but the schematic and all camera views
  stay at this fixed origin. The views are relative to it, so they are absolute and independent
  of the player’s position or previous views.
- View `x/y/z` are the **camera eye position relative to `origin`**.
- `yaw/pitch` are Minecraft degrees; `fov` is optional.
- `clear` (default `true`) clears the **new** schematic bounding box before building.
- `clearPrevious` (default `true`) clears the previous job's placed footprint at the start of
  the job, so consecutive renders do not stack. The footprint is remembered in memory and in
  `config/screenshotjob-last-placement.properties`, so a client restart does not leave the old
  build behind. It is only cleared when the current world name matches; changing worlds never
  erases another world. Use `false` (or `render_schematic.py --keep-previous`) to keep it.
  The clear is a plain air fill of the previous bounding box, so use a disposable test world.
- `clampToWorldOrigin` (default `true`) uses the request’s **fixed origin** and performs **no
  player teleport**. The player stays where they are; the schematic is built at the fixed origin,
  and the camera view offsets are applied to that same origin (`origin + view`), so camera framing
  is independent of player position and job history. The player is held flying/`noClip` at their
  current position while rendering. After the job (with `restorePlayer:false`), the mod scans the
  player's current column, then the world spawn, then the job-origin column for solid ground and
  places the player there; if the whole area is void it creates a 3×3 stone safety platform. This
  is the fix for void falls after `clearPrevious` removes the floor the player was standing on.
  A player already below Y=1 at job start is rescued the same way. `restorePlayer:true` still
  restores the original position.
- `tpToBuild` only applies when `clampToWorldOrigin` is `false`. It teleports the player to the
  **schematic origin column** (the origin’s x/z, at the build’s base Y). The camera views use the
  same origin. Flight is reasserted during the job so the player cannot fall while chunk/block
  updates settle.
- `restorePlayer` (default `false`) controls the return teleport. In `tpToBuild` mode, when false,
  the mod **does not teleport the player back**; it scans the origin column downward and places
  the player on the **highest solid block** there, with normal visibility and flight state. In
  the default clamp mode, the post-job safety placement above applies (current column, spawn, or
  origin; safety platform as last resort). Set it to `true` to always restore the original
  position, rotation, abilities and visibility.
- `hideHud` (default `true`) hides the HUD; the hand/player model is also hidden.
- `outputDir` is created if needed; if relative, it is under the game directory.

Response:

```json
{
  "ok": true,
  "elapsedMs": 8421,
  "screenshots": [
    {"name":"front", "path":"/…/screenshotjob_…_0_front.png", "width":1920, "height":1080}
  ]
}
```

Errors return HTTP 400/401/404/413/500/504 with `{"ok":false,"error":"…"}`.

## Caller script

`render_schematic.py` in the project root:

```sh
python3 render_schematic.py --health

python3 render_schematic.py \
  --schematic /home/mwa/code/tower/MagicTreeTower_2929.schematic \
  --origin 0,64,0 \
  --views views.json \
  --output /tmp/tower_shots
```

`views.json` is the array shown above. Use `--views-inline '[...]'` for short tests.

## Quick test after restart

1. Restart the GT:NH client so Forge loads `mods/screenshotjob-1.0.0.jar`.
2. Enter a creative singleplayer world (or open one to LAN).
3. Check the API:

```sh
python3 render_schematic.py --health
```

4. Submit the small microblock test schematic:

```sh
cat > /tmp/sj_views.json <<'EOF'
[
  {"name":"front", "x":2.5, "y":2,   "z":-6, "yaw":0,  "pitch":20, "fov":60},
  {"name":"close", "x":2.5, "y":1.5, "z":-3, "yaw":0,  "pitch":30, "fov":60},
  {"name":"iso",   "x":7,   "y":3,   "z":-6, "yaw":40, "pitch":20, "fov":60},
  {"name":"top",   "x":2.5, "y":8,   "z":1,  "yaw":0,  "pitch":90, "fov":60}
]
EOF

python3 render_schematic.py \
  --schematic test_microblock.schematic \
  --origin -20,200,0 \
  --views /tmp/sj_views.json \
  --output /tmp/screenshotjob_test
```

The response lists the PNG paths. If the terminal says the schematic is not found, the mod
also looks under `<instance>/schematics/`. Pick a clear origin near the player; the example
uses a sky build at y=200 (adjust for your world).

## Auto-join and network-error recovery

With the mod present, the client automatically joins the **most recently played**
singleplayer world whose display name or folder name matches `autoJoinPattern`
(default `(?i).*render.*`, so `render`, `Copy of render`, etc.).

- It waits `autoJoinDelayTicks` on the main menu, then calls the integrated-server launch for
  the latest matching world (`SaveFormatComparator.getLastTimePlayed()` wins).
- If a `GuiDisconnected` network-error screen appears, it is replaced by the main menu and the
  auto-join is retried.
- A hard crash cannot be cleared from inside the game; on the next launch the same auto-join runs.
- The auto-join happens once per client run. Disable it with `autoJoinEnabled=false`, or change the
  regex in `config/screenshotjob.cfg`.
- 2026-12-13: GTNH's **Custom Main Menu** uses `lumien.custommainmenu.gui.GuiCustom` instead of
  `GuiMainMenu`. The match now accepts `GuiMainMenu`, a null screen, or any screen class name
  containing `mainmenu`; it logs the detected screen and the chosen world. Tested: it auto-joined
  `Copy of Copy of render` from the GTNH title screen (log lines in `logs/fml-client-latest.log`).
  The test client was launched normally (no `--world` argument) for this test.
- The installed test jar has since been **disabled** by renaming it to
  `mods/screenshotjob-1.0.0.jar.disabled`; rename it back to `screenshotjob-1.0.0.jar` to re-enable.
  The current client session may still have the old class loaded until the next restart.
- This is client-side; it does not bypass a dead player. Respawn before running jobs.

## Sway headless output (tested)

On Sway, a window on an **inactive workspace** is hidden and the compositor stops the client
tick/render loop, so jobs stall until the workspace is visible. A **headless output** works
instead: it is an active output, so Minecraft keeps ticking even when it is not on the physical
screen.

Tested procedure (Sway 1.12). Prefer the XWayland class selector; a title selector also works
if it is anchored to the exact game title, e.g. `[title="GT: New Horizons 2.9.2"]`.

```sh
swaymsg create_output HEADLESS-1
swaymsg '[class="com.gtnewhorizons.Lwjgl3ifyMinecraft"] move container to output HEADLESS-1'
# run a job while the physical output stays on another workspace
python3 render_schematic.py --schematic test_microblock.schematic --origin -20,200,0   --views /tmp/sj_views_micro_clear.json --output /tmp/screenshotjob_headless
# restore
swaymsg '[class="com.gtnewhorizons.Lwjgl3ifyMinecraft"] move container to workspace 2'
swaymsg output HEADLESS-1 unplug
```

Test result: the job completed in **2.47 s** with four 2556×1394 PNGs while the game was only on
`HEADLESS-1` and the physical output was on workspace 2. The game can be in the pause menu when
the job is submitted; the mod closes it and keeps the game running.

The Sway window search prefers the XWayland/Wayland game class (for GTNH:
`com.gtnewhorizons.Lwjgl3ifyMinecraft`) and explicitly excludes Firefox, Chromium
and PrismLauncher. This stops a Discord tab titled “... GT New Horizons ...” or the
Prism console from being mistaken for the game.

### Automated by `render_schematic.py`

The caller script now performs that setup itself:

- waits for the GTNH window (`--game-class` is the precise selector, default
  `com.gtnewhorizons.Lwjgl3ifyMinecraft`; `--game-title` is only a fallback; `--wait-game`);
- reuses an active `HEADLESS-*` output if one exists, otherwise creates `--virtual-output`
  (default `HEADLESS-1`);
- moves the game window to that output;
- parks every other window on that output to the physical output's workspace
  `--park-workspace` (default `10`);
- fullscreens the game (`--no-fullscreen` disables);
- restores the physical output's original workspace and keyboard focus;
- then submits the job. `--no-virtual` skips all of this; `--health` also skips it.

Tested: reused `HEADLESS-2`; job 2.38 s at 1920×1080; the PrismLauncher console was parked on
workspace 10; the physical output was restored. Six sequential top-down jobs at the same fixed
origin had a dark-oak feature centroid delta of ≤0.3 px and no deaths, confirming the 1.0.8
fixed-origin camera fix.

## Behaviour and caveats

- **Singleplayer/LAN integrated server only.** A remote server would need a server-side companion.
- Builds are real world edits; there is no undo. Use a disposable creative world and `clear:true`.
- Blocks are placed on the integrated server with client sync; chunks around the build and each
  view are force-loaded, then the job waits `settleTicks`.
- Screenshot resolution is the current game window (`mc.displayWidth/Height`); resize the window
  before the request if you need a specific size.
- Screenshots wait for the client to receive the build: after the block/tile pass and the
  `settleTicks` minimum, the mod checks sampled non-air blocks on the client and waits (up to
  240 ticks) until they are all present. This prevents partially pasted screenshots; increase
  `settleTicks` or `viewSettleTicks` if your build is very large.
- While a job runs, the mod sets `pauseOnLostFocus=false`, closes any open GUI each client tick,
  and keeps the game unpaused. For `keepAliveSeconds` (**60 s**) after the last job it also keeps
  `pauseOnLostFocus=false`, closes the automatic pause menu, and raises the frame limit to
  `keepAliveFps` (**260**). Tested unfocused: the job completes (slower, roughly 10 s versus 2 s
  when focused). The keep-alive is what prevents the game from pausing/reducing TPS when you
  switch away during or just after a job.
- A **minimized/occluded** window can still stop frame production and produce a black/stale
  capture; keep the game window unminimized, even if it is not focused. The keep-alive window
  cannot override OS/GPU throttling of a minimized window.
- On **Sway/Wayland**, a window on an inactive workspace is hidden but not technically minimized;
  the compositor can still stop the client tick/render loop, so the job waits until the workspace
  is visible again. Keep the game on the visible workspace/output while jobs run, or use a
  headless/nested output that stays active.
- The keep-alive restores your original `pauseOnLostFocus` and frame-limit settings after the
  60-second window.
- The client loads/renders chunks around the **player**, not the camera. With the default
  `tpToBuild:true` the player is moved to the build center for the job, so the client loads chunks
  there and far origins work up to the client's render distance. With `tpToBuild:false` the old
  limitation applies: a build far from the player can render as blank sky/clouds.
- With the default `clampToWorldOrigin:true` there is **no teleport at job start**. The build and
  all camera views use the requested fixed origin; the player is kept flying/`noClip` where they
  already are. At the end of the job the player is placed on solid ground (current column, world
  spawn, or job origin; a 3×3 stone platform is the last resort), so removing the previous build
  under them cannot leave them to fall. This preserves the camera framing and avoids the old
  high-pitch drift caused by deriving the origin from the player’s changing position.
- With `clampToWorldOrigin:false` and `tpToBuild:true`, the player is teleported to the schematic
  origin column; with `restorePlayer:false` they are placed on the highest solid block in that
  column (original position if void). The camera views use the same origin.
- Jobs are rejected while the player is dead; respawn before submitting. This avoids rendering
  with a corpse/death screen.
- The camera is an invisible render-view entity; `getEyeHeight()==0`, so the view’s `y` is the
  camera/eye Y directly. The player is made invisible; first-person + `hideGUI` suppresses the
  hand and the block outline, with no third-person camera offset.
- `.schematic` support: `Blocks`, `Data`, `AddBlocks`, `SchematicaMapping`, `TileEntities`.
  `savedMultipart` tiles are created through ForgeMultipart (`MultipartHelper`), so the tower’s
  microblock exports render correctly. Other tile entities use `TileEntity.createAndLoadEntity`.
- ForgeMultipart/CodeChickenCore are `compileOnly`; if ForgeMultipart is absent the mod still
  loads and non-FMP tiles still work.
- The mod does not set time/weather, create a world, or change render distance; set those up in
  the instance for consistent shots.

## Build/test status

- `./gradlew assemble` compiles, reobfuscates and packages the production jar.
- Verified in-game: default microblock export, per-corner Ztones export, and the full
  75×110×75 `MagicTreeTower_2929.schematic`; focused and unfocused pause behavior; near-origin
  jobs complete in ~2 s focused / ~10 s unfocused.
- Added `tpToBuild` and `restorePlayer:false` (stay at the build, no return teleport) to make far
  origins render without repeated return teleports.
- Added the 60-second keep-alive (`keepAliveSeconds`/`keepAliveFps`) so jobs and the period just
  after them do not pause or drop to the idle frame limit.
- Default mode is **no teleport**: `clampToWorldOrigin:true` uses the request’s fixed origin for
  the build and for the camera views (`origin + view`), and keeps the player where they are.
  Explicit-origin teleporting remains available with `clampToWorldOrigin:false` +
  `tpToBuild:true`. Fixed the high-pitch camera drift caused by using the player’s current
  position as the origin; camera eyes are now absolute and history-independent.
- Added automatic startup/network-error recovery: join the latest singleplayer world matching
  `autoJoinPattern` (default `(?i).*render.*`). Mod version 1.0.9. Rebuild/reinstall and restart
  the client.
- 2026-12-13: auto-join fixed for GTNH Custom Main Menu (`GuiCustom` does not extend
  `GuiMainMenu`). The test jar is now disabled (`.jar.disabled`) per request.

- 2026-12-13: new jobs clear the **previous** placed footprint before building, in addition to
  the current job's `clear`-controlled bounding box. The footprint is tracked in memory and
  persisted to `config/screenshotjob-last-placement.properties`; clearing is skipped when the
  stored world name differs. `clearPrevious` defaults to `true`; `render_schematic.py
  --keep-previous` disables it. Tested with job 1 at `-392,20,52` and job 2 at `-360,20,52`:
  the old location rendered empty after job 2, and the log reported the previous 7x5x7
  footprint cleared. A 75x110x75 tower footprint (73,273 non-air blocks) cleared without
  delaying the next job beyond its normal 3 s; screenshots in `/tmp/opencode/clear_test/`
  and `/tmp/opencode/clear_perf/`. The installed jar has been renamed `.disabled` again
  (current session may keep it until restart); re-enable by renaming it back.

- 2026-12-13 (void-death diagnosis + safety fix): the two `fell out of the world` deaths at
  21:46:42 and 22:04:57 were caused by `clearPrevious`. The room jobs (`37x10x37` at
  `-411,2,34`) include the player column `-392.5, 51.9`; the previous-build air fill removed the
  room floor under the player. Clamp mode kept the player flying only for `keepAliveSeconds`, so
  after the last job the flight expired and they fell; jobs at 22:03 logged the player already at
  `Y=-1.315`, and the death came 60 s after the last job. The mod now rescues a player below Y=1
  at job start and, at restore, places them on solid ground (current column, then spawn, then job
  origin) or creates a 3×3 stone safety platform if none exists. Test logs:
  `created a 3x3 safety platform at 0, 1, 0`, `rescued void player to 0.5, 2.0, 0.5`, then
  `placed player safely at 0.7738, 2.0, 0.5`; two jobs completed and no death occurred after
  65 s. Jobs still reject a dead player; after the 22:04 death and respawn, job
  `690ebb63a8cb` at 23:00 succeeded, so respawn permits jobs again. The installed jar was
  disabled again after testing (`.jar.disabled`); current session may retain it until restart.

## Files

- `ScreenshotJob/` — mod source and Gradle project.
- `render_schematic.py` — HTTP caller.
- `ScreenshotJob/src/main/java/com/mwa/screenshotjob/` — mod classes.
