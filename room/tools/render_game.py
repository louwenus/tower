#!/usr/bin/env python3
"""Render all room schematics in-game via ScreenshotJob (../render_schematic.py).

Reads each room's cameras.json, converts to ScreenshotJob views (eye position
relative to schematic minimum corner, MC yaw/pitch/fov), submits one job per
room, and renames outputs to room/<id>/renders/game-<view>.png.

Usage:
  python3 room/tools/render_game.py [--origin 0,64,0] [--rooms 01-... ...] [--views exterior interior ...]

Requires: GTNH client running a creative singleplayer world with the
screenshotjob mod (check: python3 render_schematic.py --health), window
unminimized near the origin (client chunk loading follows the player).
"""
import argparse, json, os, shutil, subprocess, sys

TOWER = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROOMS = os.path.join(TOWER, "room")

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--origin", default="0,64,0", help="world min-corner origin 'x,y,z' (near the player!)")
    ap.add_argument("--rooms", nargs="*", default=None, help="room ids (default: all)")
    ap.add_argument("--views", nargs="*", default=None, help="view names (default: all in cameras.json)")
    ap.add_argument("--settle", type=int, default=20)
    ap.add_argument("--view-settle", type=int, default=10)
    args = ap.parse_args()

    health = subprocess.run([sys.executable, os.path.join(TOWER, "render_schematic.py"), "--health"],
                            capture_output=True, text=True)
    try:
        h = json.loads(health.stdout)
    except Exception:
        h = {}
    if not h.get("ok"):
        print("ScreenshotJob not reachable:", health.stdout.strip(), health.stderr.strip(), file=sys.stderr)
        return 1

    room_ids = sorted(d for d in os.listdir(ROOMS)
                        if d[0].isdigit() and os.path.exists(os.path.join(ROOMS, d, "cameras.json")))
    if args.rooms:
        room_ids = [r for r in room_ids if r in args.rooms]
    failures = 0
    for rid in room_ids:
        rdir = os.path.join(ROOMS, rid)
        cams = json.load(open(os.path.join(rdir, "cameras.json")))
        views = []
        for c in cams["cameras"]:
            if args.views and c["name"] not in args.views:
                continue
            views.append({"name": c["name"], "x": c["position"][0], "y": c["position"][1], "z": c["position"][2],
                          "yaw": c["yawDeg"], "pitch": c["pitchDeg"], "fov": c.get("fov", 60)})
        views_path = os.path.join(rdir, "renders", "game_views.json")
        os.makedirs(os.path.dirname(views_path), exist_ok=True)
        outdir = os.path.join(rdir, "renders", "game_raw")
        # exterior -> cut schematic; floorplan -> plan schematic; rest -> full.
        # Warm-up shot before every job (discarded): the FIRST screenshot of a
        # job can show the previous build (client chunk/render lag).
        # (Mod >=1.0.8 fixed the high-view drift; keep the client window active.)
        # Window views each get their own job: as later views in a multi-view job
        # their eye drifted into the wall (anchor = previous view); first-view
        # shots are always correctly placed.
        jobs = [("room.schematic", [v for v in views if v["name"] not in ("exterior", "floorplan", "exterior-window", "window-closeup", "balcony")]),
                ("room.schematic", [v for v in views if v["name"] == "exterior-window"]),
                ("room.schematic", [v for v in views if v["name"] == "window-closeup"]),
                ("room.schematic", [v for v in views if v["name"] == "balcony"]),
                ("room-cut.schematic", [v for v in views if v["name"] == "exterior"]),
                ("room-plan.schematic", [v for v in views if v["name"] == "floorplan"])]
        for schematic_name, job_views in jobs:
            if not job_views:
                continue
            json.dump(job_views[:1], open(views_path, "w"), indent=1)
            subprocess.run([sys.executable, os.path.join(TOWER, "render_schematic.py"),
                            "--schematic", os.path.join(rdir, schematic_name),
                            "--origin", args.origin, "--views", views_path, "--output", outdir,
                            "--settle", str(args.settle), "--view-settle", str(args.view_settle)],
                           capture_output=True, text=True)
            json.dump(job_views, open(views_path, "w"), indent=1)
            cmd = [sys.executable, os.path.join(TOWER, "render_schematic.py"),
                   "--schematic", os.path.join(rdir, schematic_name),
                   "--origin", args.origin, "--views", views_path, "--output", outdir,
                   "--settle", str(args.settle), "--view-settle", str(args.view_settle)]
            res = subprocess.run(cmd, capture_output=True, text=True)
            try:
                resp = json.loads(res.stdout)
            except Exception:
                resp = {"ok": False, "error": res.stdout + res.stderr}
            if not resp.get("ok"):
                failures += 1
                print(f"FAIL {rid} ({schematic_name}): {resp.get('error')}")
                continue
            for shot in resp["screenshots"]:
                dst = os.path.join(rdir, "renders", f"game-{shot['name']}.png")
                shutil.copyfile(shot["path"], dst)
                print(f"OK {rid}/game-{shot['name']}.png {shot['width']}x{shot['height']}")
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
