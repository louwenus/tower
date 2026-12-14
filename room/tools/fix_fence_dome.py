#!/usr/bin/env python3
"""Fence v2 + dome v4 transforms for entrance-B proposal and 01 rooms.json spec.

Fence v2 (per existing fence cell): Y-run post size2 at centre-facing corner (thaumium@4),
top+bottom tangent rails size2 (brass gt.blockmetal1@15). No corner cubes.
Dome v4 (per lining cell): face1 size max(1,T-1) granite + top corners idx1,3,5 size T granite
+ idx7 granite/star size T (flush) or T-1 (recessed 1/8 for small stars).
T recovered from existing granite corner sizes.
"""
import json, collections

GRAN = ("gregtech:gt.blockgranites", 0)

def dome_transform(micros, label):
    out = []
    stats = collections.Counter()
    for m in micros:
        if "dome ceiling lining" not in m.get("role", ""):
            out.append(m); continue
        parts = m["part"]["parts"]
        gran_sizes = [q["size"] for q in parts if q["kind"] == "corner" and (q["reg"], q["meta"]) == GRAN and q["idx"] != 7]
        T = max(gran_sizes) if gran_sizes else 1
        star = None
        for q in parts:
            if q["kind"] == "corner" and q["idx"] == 7 and (q["reg"], q["meta"]) != GRAN:
                star = q
        # Star quadrant varies per cell (hash) to break the corner-grid rows.
        star_idx = (7, 5, 3, 1)[(m["x"] * 3 + m["z"] * 11) % 4]
        new = [{"kind": "face", "size": max(1, T - 1), "idx": 1, "reg": GRAN[0], "meta": GRAN[1]}]
        if star is None:
            for idx in (1, 3, 5, 7):
                new.append({"kind": "corner", "size": T, "idx": idx, "reg": GRAN[0], "meta": GRAN[1]})
            stats["plain"] += 1
        else:
            # Mixed flush + inset + outset stars (user request): big stars split
            # flush (size T) vs outset 1/8 (size T+1, only T<=3 or bright mats);
            # mediums/pinpricks inset 1/8 (size T-1).
            s = star["size"]; reg, meta = star["reg"], star["meta"]
            h = (m["x"] * 7 + m["z"] * 13) % 3
            outset = False
            if T <= 2:
                ns = T; stats["star-flush-centre"] += 1
            elif s >= 3:
                bright = reg in ("minecraft:quartz_block", "minecraft:lapis_block", "gregtech:gt.blockmetal1")
                if h == 0 and (T <= 3 or bright):
                    ns = min(7, T + 1); stats["star-outset1"] += 1; outset = True
                else:
                    ns = T; stats["star-flush"] += 1
            else:  # s <= 2: inset 1/8
                ns = T - 1; stats["star-inset1"] += 1
            for idx in (1, 3, 5, 7):
                if idx == star_idx:
                    new.append({"kind": "corner", "size": ns, "idx": idx, "reg": reg, "meta": meta})
                elif outset and T >= 4 and idx == (star_idx ^ 6):
                    # outset corner (T+1) would overlap opposite corner (XOR 6 reject);
                    # shrink opposite granite quadrant by 1/8
                    new.append({"kind": "corner", "size": T - 1, "idx": idx, "reg": GRAN[0], "meta": GRAN[1]})
                    stats["outset-opposite-shrunk"] += 1
                else:
                    new.append({"kind": "corner", "size": T, "idx": idx, "reg": GRAN[0], "meta": GRAN[1]})
        m2 = dict(m)
        m2["part"] = {"type": "parts", "parts": new}
        m2["role"] = "dome ceiling lining v4 flush (face T-1 + quadrant corners size T, star flush at idx7)"
        out.append(m2)
    print(label, "dome stats:", dict(stats))
    return out

def fence_cell(x, y, z, cx0, cz0, guard=False):
    """cx0,cz0 = reference centre for tangent/inner computation."""
    dx, dz = x - cx0, z - cz0
    xbit = 1 if dx < 0 else 0   # post/rail on centre-facing x side
    zbit = 1 if dz < 0 else 0
    post = {"kind": "edge", "size": 2, "idx": xbit | (zbit << 1), "reg": "Thaumcraft:blockCosmeticSolid", "meta": 4}
    brass = ("gregtech:gt.blockmetal1", 15)
    parts = [post]
    if abs(dx) >= abs(dz):  # tangent runs along Z
        for ybit in (1, 0):
            parts.append({"kind": "edge", "size": 1, "idx": 4 | xbit | (ybit << 1), "reg": brass[0], "meta": brass[1]})
    else:  # tangent runs along X
        for ybit in (1, 0):
            parts.append({"kind": "edge", "size": 1, "idx": 8 | zbit | (ybit << 1), "reg": brass[0], "meta": brass[1]})
    role = ("tree altar guard fence v2 (thaumium post + brass rails)" if guard
            else "mezzanine fence v2 (thaumium post + brass top/bottom rails, no corner cubes)")
    return {"x": x, "y": y, "z": z, "reg": "Thaumcraft:blockCosmeticSolid", "meta": 4, "role": role,
            "part": {"type": "parts", "parts": parts}}

def fence_transform(micros):
    out = []
    coords = []
    for m in micros:
        r = m.get("role", "")
        if "fence v4" in r:
            coords.append((m["x"], m["y"], m["z"], 0, 0, False))
        elif "guard fence" in r:
            coords.append((m["x"], m["y"], m["z"], 0, -13, True))
        else:
            out.append(m)
    for (x, y, z, cx0, cz0, g) in coords:
        out.append(fence_cell(x, y, z, cx0, cz0, g))
    print("fence cells rebuilt:", len(coords))
    return out

# --- entrance B ---
p = json.load(open("room/entrance-B/proposal.json"))
p["micro"] = dome_transform(p["micro"], "B")
p["micro"] = fence_transform(p["micro"])
json.dump(p, open("room/entrance-B/proposal.json", "w"))
print("B micro total", len(p["micro"]))

# --- room 01 in rooms.json ---
data = json.load(open("room/rooms.json"))
room = [r for r in data["rooms"] if r["id"].startswith("01")][0]
room["customMicro"] = dome_transform(room["customMicro"], "01")
json.dump(data, open("room/rooms.json", "w"), indent=1, ensure_ascii=False)
print("01 customMicro total", len(room["customMicro"]))
