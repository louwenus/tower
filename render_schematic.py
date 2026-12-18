#!/usr/bin/env python3
"""Submit a .schematic build + camera views to the Screenshot Job mod.

The mod must be running in a GT:NH singleplayer/LAN creative world and listen on
http://127.0.0.1:<port> (default 8123).

Example views JSON:
[
  {"name":"front", "x":0, "y":25, "z":-45, "yaw":0,   "pitch":10, "fov":70},
  {"name":"back",  "x":0, "y":25, "z":45,  "yaw":180, "pitch":10},
  {"name":"top",   "x":0, "y":80, "z":0,   "yaw":0,   "pitch":90}
]
Coordinates are relative to the schematic's minimum corner (origin). x/y/z are
the camera eye position; yaw/pitch use Minecraft degrees. fov is optional.

On Sway, before submitting the job the script waits for the GTNH window, reuses an active
HEADLESS-* output (or creates HEADLESS-1), moves the game there, parks every other window on
that output to the physical output's workspace 10, fullscreens the game, and restores the
physical output's workspace/focus. Use --no-virtual to skip this.

Usage:
  python3 render_schematic.py --schematic build.schematic --origin 0,64,0 --views views.json
  python3 render_schematic.py --health
"""
import argparse
import json
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request


def post(url, payload, token):
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url + "/render", data=data, method="POST")
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", "Bearer " + token)
    return _send(request)


def get(url):
    return _send(urllib.request.Request(url + "/health", method="GET"))


def _send(request):
    try:
        with urllib.request.urlopen(request, timeout=3600) as response:
            body = response.read().decode("utf-8")
            return json.loads(body)
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", "replace")
        try:
            return json.loads(body)
        except json.JSONDecodeError:
            return {"ok": False, "error": body or str(error)}
    except urllib.error.URLError as error:
        return {"ok": False, "error": "cannot reach mod: " + str(error)}


def _sway_json(kind):
    result = subprocess.run(["swaymsg", "-t", kind, "-r"], capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "swaymsg -t %s failed" % kind)
    return json.loads(result.stdout)


def _sway_cmd(command):
    result = subprocess.run(["swaymsg", command], capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "swaymsg %s failed" % command)
    return result.stdout


def _walk_tree(node, output=None, workspace=None):
    if node.get("type") == "output":
        output = node.get("name")
    if node.get("type") == "workspace":
        workspace = node.get("name")
    yield node, output, workspace
    for child in node.get("nodes", []) + node.get("floating_nodes", []):
        yield from _walk_tree(child, output, workspace)


def _is_window(node):
    return bool(node.get("shell")) or bool(node.get("app_id")) or bool(node.get("window_properties"))


GAME_WINDOW_CLASSES = (
    "com.gtnewhorizons.lwjgl3ifyminecraft",
    "net.minecraft.client.minecraft",
    "net.minecraft.launchwrapper.launch",
)
NON_GAME_APP_IDS = {
    "firefox", "firefox-esr", "chromium", "google-chrome", "brave-browser",
    "org.prismlauncher.prismlauncher", "prismlauncher",
}
NON_GAME_CLASSES = {"firefox", "prismlauncher", "org.prismlauncher.prismlauncher"}


def _window_class(node):
    props = node.get("window_properties") or {}
    return str(props.get("class") or "").strip()


def _find_game(tree, title, game_classes=GAME_WINDOW_CLASSES):
    """Find the actual Minecraft window, not a browser tab or the Prism console.

    Under XWayland the game exposes window_properties.class (for GTNH/lwjgl3ify:
    com.gtnewhorizons.Lwjgl3ifyMinecraft).  A plain title substring is not enough:
    a Discord tab such as "... GT New Horizons — Mozilla Firefox" contains the old
    default "New Horizons".  Prefer a known game class/app_id, then fall back to a
    title match only for windows that still look like a Java/Minecraft client.
    """
    needle = title.lower().strip()
    wanted = {c.lower() for c in game_classes}
    candidates = []
    for node, output, workspace in _walk_tree(tree):
        if not (node.get("shell") or node.get("app_id") or node.get("window_properties")):
            continue
        name = str(node.get("name") or "")
        app_id = str(node.get("app_id") or "").strip().lower()
        cls = _window_class(node).lower()
        if app_id in NON_GAME_APP_IDS or cls in NON_GAME_CLASSES:
            continue
        title_ok = bool(needle) and needle in name.lower()
        exact = bool(cls and cls in wanted) or bool(app_id and app_id in wanted)
        if exact:
            candidates.append((3 if title_ok else 2, node, output, workspace))
        elif title_ok and (not cls or any(k in cls for k in ("minecraft", "lwjgl", "java"))):
            candidates.append((1, node, output, workspace))
    if not candidates:
        return None, None, None
    candidates.sort(key=lambda item: -item[0])
    return candidates[0][1], candidates[0][2], candidates[0][3]


def ensure_sway_virtual_display(virtual, park_workspace, game_title, game_classes, wait_game, fullscreen):
    """Create HEADLESS if needed, move the game there, park other windows on workspace 10."""
    if not shutil.which("swaymsg"):
        print("Sway: swaymsg not found; skipping virtual-display setup", file=sys.stderr)
        return

    deadline = time.time() + max(0, wait_game)
    tree = _sway_json("get_tree")
    game, game_output, _ = _find_game(tree, game_title, game_classes)
    while game is None and time.time() < deadline:
        time.sleep(1)
        tree = _sway_json("get_tree")
        game, game_output, _ = _find_game(tree, game_title, game_classes)
    if game is None:
        raise RuntimeError("game window containing %r (class %s) not found" % (game_title, ", ".join(game_classes)))

    outputs = _sway_json("get_outputs")
    names = {output["name"]: output for output in outputs}
    if virtual not in names:
        existing = [output for output in outputs
                    if output.get("name", "").startswith("HEADLESS") and output.get("active")]
        if existing:
            virtual = existing[0]["name"]
            print("Sway: reusing existing headless output %s" % virtual, file=sys.stderr)
            names = {output["name"]: output for output in outputs}
        else:
            print("Sway: creating virtual output %s" % virtual, file=sys.stderr)
            _sway_cmd("create_output %s" % virtual)
            time.sleep(0.5)
            outputs = _sway_json("get_outputs")
            names = {output["name"]: output for output in outputs}
    if virtual not in names:
        raise RuntimeError("virtual output %s was not created" % virtual)
    if not names[virtual].get("active"):
        _sway_cmd("output %s enable" % virtual)
        time.sleep(0.2)
        outputs = _sway_json("get_outputs")

    physical = next((output for output in outputs
                     if output.get("name") != virtual and output.get("active")), None)
    if physical is None:
        raise RuntimeError("no active physical output found")
    physical_name = physical["name"]
    saved_workspace = physical.get("current_workspace") or "1"

    game_id = game["id"]
    if game_output != virtual:
        print("Sway: moving game window %s to %s" % (game_id, virtual), file=sys.stderr)
        try:
            _sway_cmd("[con_id=%s] fullscreen disable" % game_id)
        except Exception:
            pass
        _sway_cmd("[con_id=%s] move container to output %s" % (game_id, virtual))
        time.sleep(0.5)

    # Move every non-game window currently on the virtual output to workspace 10.
    tree = _sway_json("get_tree")
    others = [node["id"] for node, output, _ in _walk_tree(tree)
              if output == virtual and node.get("id") != game_id and _is_window(node)]
    if others:
        print("Sway: parking %d window(s) on workspace %s" % (len(others), park_workspace), file=sys.stderr)
        _sway_cmd("focus output %s" % physical_name)
        _sway_cmd("workspace %s" % park_workspace)
        for window_id in others:
            try:
                _sway_cmd("[con_id=%s] fullscreen disable" % window_id)
            except Exception:
                pass
            try:
                _sway_cmd("[con_id=%s] move container to workspace %s" % (window_id, park_workspace))
            except Exception as error:
                print("Sway: could not move window %s: %s" % (window_id, error), file=sys.stderr)
        if saved_workspace and saved_workspace != str(park_workspace):
            _sway_cmd("workspace %s" % saved_workspace)

    if fullscreen:
        try:
            _sway_cmd("[con_id=%s] fullscreen enable" % game_id)
        except Exception as error:
            print("Sway: could not fullscreen game: %s" % error, file=sys.stderr)

    # Keep keyboard focus on the physical output; the headless output stays active.
    _sway_cmd("focus output %s" % physical_name)
    if saved_workspace:
        try:
            _sway_cmd("workspace %s" % saved_workspace)
        except Exception:
            pass
    print("Sway: game on %s; physical output %s restored to workspace %s" %
          (virtual, physical_name, saved_workspace), file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--port", type=int, default=8123)
    parser.add_argument("--token", default="")
    parser.add_argument("--health", action="store_true", help="only query the mod health endpoint")
    parser.add_argument("--schematic", help="path to a .schematic file")
    parser.add_argument("--schematic-base64", help="inline base64 .schematic (instead of --schematic)")
    parser.add_argument("--origin", help="world position of the schematic minimum corner, x,y,z")
    parser.add_argument("--views", help="JSON file containing the camera view array")
    parser.add_argument("--views-inline", help="inline JSON camera view array")
    parser.add_argument("--output", help="screenshot output directory")
    parser.add_argument("--settle", type=int, help="ticks to wait after building")
    parser.add_argument("--view-settle", type=int, help="ticks to wait after moving the camera")
    parser.add_argument("--no-clear", action="store_true", help="do not clear the schematic bounding box first")
    parser.add_argument("--keep-previous", action="store_true",
                        help="keep the previous job's build; the default is to air-clear it first")
    parser.add_argument("--request-out", help="write the submitted JSON body to this file")
    parser.add_argument("--virtual-output", default="HEADLESS-1", help="Sway headless output name")
    parser.add_argument("--park-workspace", type=int, default=10,
                        help="Sway workspace for non-game windows found on the virtual output")
    parser.add_argument("--game-title", default="GT: New Horizons", help="game window title substring (fallback; class match is preferred)")
    parser.add_argument("--game-class", default=",".join(GAME_WINDOW_CLASSES),
                        help="comma-separated game window class/app_id(s)")
    parser.add_argument("--wait-game", type=int, default=30, help="seconds to wait for the game window")
    parser.add_argument("--no-fullscreen", action="store_true", help="do not fullscreen the game")
    parser.add_argument("--no-virtual", action="store_true", help="skip Sway virtual-display setup")
    args = parser.parse_args()

    base = "http://127.0.0.1:%d" % args.port
    if args.health:
        result = get(base)
        print(json.dumps(result, indent=2))
        return 0 if result.get("ok") else 1

    if not args.no_virtual:
        try:
            ensure_sway_virtual_display(args.virtual_output, args.park_workspace, args.game_title,
                                        GAME_WINDOW_CLASSES, args.wait_game, not args.no_fullscreen)
        except Exception as error:
            print("Sway virtual-display setup failed: %s" % error, file=sys.stderr)
            return 1

    if not args.schematic and not args.schematic_base64:
        parser.error("--schematic or --schematic-base64 is required")
    if not args.origin:
        parser.error("--origin is required")
    try:
        origin = [int(value) for value in args.origin.split(",")]
        if len(origin) != 3:
            raise ValueError
    except ValueError:
        parser.error("--origin must be x,y,z")

    if args.views:
        with open(args.views, encoding="utf-8") as handle:
            views = json.load(handle)
    elif args.views_inline:
        views = json.loads(args.views_inline)
    else:
        parser.error("--views or --views-inline is required")

    payload = {
        "origin": origin,
        "views": views,
        "clear": not args.no_clear,
        "clearPrevious": not args.keep_previous,
    }
    if args.schematic:
        payload["schematic"] = args.schematic
    else:
        payload["schematicBase64"] = args.schematic_base64
    if args.output:
        payload["outputDir"] = args.output
    if args.settle is not None:
        payload["settleTicks"] = args.settle
    if args.view_settle is not None:
        payload["viewSettleTicks"] = args.view_settle

    if args.request_out:
        with open(args.request_out, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, indent=2)

    result = post(base, payload, args.token)
    print(json.dumps(result, indent=2))
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
