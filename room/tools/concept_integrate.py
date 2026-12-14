#!/usr/bin/env python3
"""Concept integration for entrance-B (merged hall): passage + tree altar + banners + rim."""
import json, math

P = "room/entrance-B/proposal.json"
p = json.load(open(P))
cells = p["cells"]
occ = {(c["x"], c["y"], c["z"]) for c in cells} | {(m["x"], m["y"], m["z"]) for m in p["micro"]}
added = []

def add(x, y, z, reg, meta, role):
    if (x, y, z) in occ:
        print("skip occupied", x, y, z, role[:40]); return
    cells.append({"x": x, "y": y, "z": z, "reg": reg, "meta": meta, "role": role})
    occ.add((x, y, z)); added.append((x, y, z, role))

# 1) Porch: remove greatwood box walls at z>=17 and roof slabs; z16 columns -> thaumium lantern posts
kept = []
for c in cells:
    r = c.get("role", "")
    if r.startswith("porch roof"):
        continue
    if r.startswith("porch side wall") and c["z"] >= 17:
        continue
    if r.startswith("porch side wall") and c["z"] == 16:
        c = dict(c); c["reg"] = "Thaumcraft:blockCosmeticSolid"; c["meta"] = 4
        c["role"] = "entrance lantern post: thaumium (concept frame post)"
    kept.append(c)
cells = kept

# 2) Planter shrubs -> order crystal clusters on pedestals (concept-art-door)
for c in cells:
    if c.get("role", "").startswith("planter shrub"):
        c["reg"] = "Thaumcraft:blockCrystal"; c["meta"] = 4
        c["role"] = "porch crystal cluster: order crystal on pedestal (concept-art-door)"

# 3) Brass band on frame posts (gold accent, concept studs read)
for c in cells:
    if c.get("role", "").startswith("entrance frame post") and c["y"] == 2:
        c["reg"] = "gregtech:gt.blockmetal1"; c["meta"] = 15
        c["role"] = "entrance post brass band (krea-2 gold accent)"

# 4) Gold carpet borders along runner (interior + porch), purple runner extension to porch front
for z in range(6, 19):
    for sx in (-2, 2):
        add(sx, 1, z, "minecraft:carpet", 4, "gold carpet border along entrance runner (concept gold trim)")
for sx in (-1, 0, 1):
    add(sx, 1, 19, "minecraft:carpet", 10, "entrance runner carpet extends over porch front (concept steps carpet)")

# 5) Tree altar enlargement: canopy layers, branch logs, hanging crystals/lantern, roots
LEAF1 = ("Thaumcraft:blockMagicalLeaves", 1); LEAF0 = ("Thaumcraft:blockMagicalLeaves", 0)
LOG1 = ("Thaumcraft:blockMagicalLog", 1); LOG0 = ("Thaumcraft:blockMagicalLog", 0)
for x in (-3, -2, 2, 3):
    add(x, 6, -13, *LEAF1, "tree altar canopy widened (merged-hall tree)")
for x in (-2, -1, 0, 1, 2):
    add(x, 6, -12, *LEAF1, "tree altar canopy widened (merged-hall tree)")
for x in (-1, 0, 1):
    add(x, 6, -11, *LEAF1, "tree altar canopy front fringe")
    add(x, 7, -13, *LEAF1, "tree altar canopy top fringe at clerestory")
add(0, 7, -12, *LEAF1, "tree altar canopy top fringe at clerestory")
for sx in (-2, 2):
    add(sx, 5, -13, *LOG1, "tree altar branch log")
    add(sx, 5, -12, *LEAF0, "tree altar canopy layer widened")
    add(sx, 4, -11, "Thaumcraft:blockCrystal", 0, "hanging air crystal from canopy (tree painting)")
    add(sx, 1, -12, *LOG0, "tree altar root buttress")
add(0, 5, -11, *LEAF0, "tree altar canopy layer widened")
add(0, 4, -11, "Thaumcraft:blockMetalDevice", 7, "hanging arcane lantern from canopy (tree painting)")

# 6) Pier banners flanking altar axis (merged-hall purple banners): north + south lamp piers
for sx in (-2, 2):
    for zc, tag in ((-8, "north altar banner"), (8, "south entrance banner")):
        add(sx, 3, zc, "minecraft:wool", 10, tag + ": purple wool banner panel")
        add(sx, 4, zc, "minecraft:wool", 10, tag + ": purple wool banner panel")
        add(sx, 2, zc, "gregtech:gt.blockmetal1", 15, tag + ": brass banner trim")

# 7) Ceiling rim: close sky gap ring r14..16.3 at y8 with ancient stone
rim = 0
for x in range(-17, 18):
    for z in range(-17, 18):
        d = math.hypot(x, z)
        if 14.3 < d <= 16.4 and (x, 8, z) not in occ:
            cells.append({"x": x, "y": 8, "z": z, "reg": "Thaumcraft:blockCosmeticSolid", "meta": 11,
                          "role": "ceiling rim close: ancient stone ring over clerestory wall"})
            occ.add((x, 8, z)); rim += 1
print("rim cells added", rim)

p["cells"] = cells
json.dump(p, open(P, "w"))
print("total cells", len(cells), "added", len(added))
for a in added: print(" +", a)
