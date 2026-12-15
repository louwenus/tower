#!/usr/bin/env python3
"""Dome star mix-and-match: per-star depth class assigned by hash, independent of
original star size. Classes: flush (S=T), inset1 (S=T-1), inset2 (S=T-2),
outset1 (S=T+1, T<=4; opposite quadrant shrunk to 8-S to satisfy XOR-6 occlusion).
Operates on dome v4 lining cells in entrance-B proposal + room 01 spec."""
import json, collections

GRAN = ("gregtech:gt.blockgranites", 0)

def mix(micros, label):
    stats = collections.Counter()
    for m in micros:
        if "dome ceiling lining" not in m.get("role", ""):
            continue
        parts = m["part"]["parts"]
        star_idx = None
        for q in parts:
            if q["kind"] == "corner" and (q["reg"], q["meta"]) != GRAN:
                star_idx = q["idx"]
        if star_idx is None:
            continue
        gran_sizes = [q["size"] for q in parts if q["kind"] == "corner" and (q["reg"], q["meta"]) == GRAN]
        T = max(gran_sizes) if gran_sizes else 1
        h = (m["x"] * 31 + m["z"] * 17 + m["y"] * 7) % 100
        if h < 30:
            kind, S = "flush", T
        elif h < 60:
            kind, S = "inset1", max(1, T - 1)
        elif h < 80:
            kind, S = "inset2", max(1, T - 2)
        else:
            kind, S = "outset1", min(7, T + 1)
            if T >= 5:
                kind, S = "flush", T
        if T == 1 and kind.startswith("inset"):
            kind, S = "flush", 1
        for q in parts:
            if q["kind"] == "corner" and q["idx"] == star_idx:
                q["size"] = S
            elif kind == "outset1" and q["kind"] == "corner" and q["idx"] == (star_idx ^ 6) and (q["reg"], q["meta"]) == GRAN:
                q["size"] = min(q["size"], 8 - S)
        stats[kind] += 1
    print(label, dict(stats))
    return micros

p = json.load(open("room/entrance-B/proposal.json"))
p["micro"] = mix(p["micro"], "B")
for m in p["micro"]:
    if "dome ceiling lining" in m.get("role", ""):
        m["role"] = "dome ceiling lining v5 mixed flush/inset/outset stars (hash-assigned size x depth)"
json.dump(p, open("room/entrance-B/proposal.json", "w"))

data = json.load(open("room/rooms.json"))
room = [r for r in data["rooms"] if r["id"].startswith("01")][0]
room["customMicro"] = mix(room["customMicro"], "01")
for m in room["customMicro"]:
    if "dome ceiling lining" in m.get("role", ""):
        m["role"] = "dome ceiling lining v5 mixed flush/inset/outset stars (hash-assigned size x depth)"
json.dump(data, open("room/rooms.json", "w"), indent=1, ensure_ascii=False)
print("done")
