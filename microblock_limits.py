#!/usr/bin/env python3
"""Exact Forge Microblocks / Forge Multipart coexistence checks.

This mirrors the 1.7.10 ForgeMultipart 1.7.18 code paths that decide whether a
microblock may be added to an existing TileMultipart:

  TileMultipart.canAddPart -> MultipartCompatiblity.canAddPart
      && !partList.contains(part)
      && occlusionTest(partList, part)
  TMicroOcclusion.occlusionTest (shapePriority / edgeCornerOcclusionTest)

It is a *placement compatibility* test, not a geometric non-overlap test:
Forge Microblocks deliberately allows several overlapping parts when the
occlusion rules permit it. Collision boxes stay full solid cuboids.

Usage:
  python3 microblock_limits.py --parts '[{"class":"mcr_cnr","shape":97,"material":"etfuturum:smooth_quartz"}, ...]'
  python3 microblock_limits.py            # runs the 4-part example from the GTNH block
"""
import argparse
import json
import sys

FACE, CORNER, EDGE = "mcr_face", "mcr_cnr", "mcr_edge"


def shape_priority(slot):
    """MicroOcclusion.shapePriority: face=2, corner=1, edge=0."""
    if slot < 6:
        return 2
    if slot < 15:
        return 1
    return 0


def edge_axis_mask(e):
    """PartMap.edgeAxisMask(e), e = slot - 15."""
    return (6, 5, 3)[e >> 2]


def unpack_edge_bits(e):
    """PartMap.unpackEdgeBits(e)."""
    if e >> 2 == 0:
        return (e & 3) << 1
    if e >> 2 == 1:
        return ((e & 2) >> 1) | ((e & 1) << 2)
    return e & 3


def edge_corner_test(corner, edge):
    """TMicroOcclusion.edgeCornerOcclusionTest(corner, edge)."""
    return ((corner.slot - 7) & edge_axis_mask(edge.slot - 15)) == unpack_edge_bits(edge.slot - 15)


class Part:
    def __init__(self, cls, shape, material):
        self.cls = cls
        self.material = material
        self.shape = int(shape) & 0xFF
        self.size = self.shape >> 4
        self.low = self.shape & 0xF
        if cls == CORNER:
            self.slot = self.low + 7
            self.max_low = 7
        elif cls == EDGE:
            self.slot = self.low + 15
            self.max_low = 11
        else:
            self.slot = self.low
            self.max_low = 5

    def valid(self):
        if not (1 <= self.size <= 7):
            return False, "size %d outside 1..7" % self.size
        if self.low > self.max_low:
            return False, "slot index %d outside 0..%d for %s" % (self.low, self.max_low, self.cls)
        return True, "ok"

    @property
    def name(self):
        return "%s shape=%d size=%d slot=%d" % (self.cls, self.shape, self.size, self.slot)

    def __repr__(self):
        return self.name


def occlusion_test(a, b):
    """Return (allowed, reason). Mirrors TMicroOcclusion.occlusionTest both ways."""
    if a.size + b.size <= 8:
        return True, "sizes %d+%d <= 8" % (a.size, b.size)
    p1, p2 = shape_priority(a.slot), shape_priority(b.slot)

    # Opposite faces are always incompatible when the sizes overlap.
    if p1 == 2 and p2 == 2 and b.slot == (a.slot ^ 1):
        return False, "opposite faces, sizes %d+%d > 8" % (a.size, b.size)

    if a.material == b.material:
        return True, "same material"

    if p1 == 1 and p2 == 1:
        axis = (a.slot - 7) ^ (b.slot - 7)
        if axis in (3, 5, 6):
            return False, "corner face-diagonal (slot xor %d), different materials, sizes %d+%d > 8" % (axis, a.size, b.size)
        return True, "corner pair xor %d allowed" % axis

    if p1 == 0 and p2 == 1:
        return (edge_corner_test(a, b), "corner must lie on the edge")
    if p1 == 1 and p2 == 0:
        return (edge_corner_test(b, a), "corner must lie on the edge")

    if p1 == 0 and p2 == 0:
        e1, e2 = a.slot - 15, b.slot - 15
        if (e1 & 0xC) == (e2 & 0xC) and ((e1 & 3) ^ (e2 & 3)) == 3:
            return False, "opposite edges on the same axis, different materials, sizes %d+%d > 8" % (a.size, b.size)
        return True, "edge pair allowed"

    return True, "no extra rule for this shape pair"


def legal_set(parts):
    ok = True
    for a in parts:
        valid, reason = a.valid()
        print(("  OK   " if valid else "  FAIL ") + a.name + " : " + reason)
        ok = ok and valid
    for i, a in enumerate(parts):
        for b in parts[i + 1:]:
            allowed, reason = occlusion_test(a, b)
            print(("  OK   " if allowed else "  FAIL ") + a.name + "  <->  " + b.name + " : " + reason)
            ok = ok and allowed
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--parts", help="JSON list of {class,shape,material}")
    args = parser.parse_args()
    if args.parts:
        raw = json.loads(args.parts)
    else:
        # The four parts from the reported GTNH block at [-406,1,60].
        raw = [
            {"class": CORNER, "shape": 97, "material": "etfuturum:smooth_quartz"},
            {"class": CORNER, "shape": 37, "material": "minecraft:stone"},
            {"class": CORNER, "shape": 35, "material": "minecraft:stone"},
            {"class": CORNER, "shape": 118, "material": "minecraft:stone"},
        ]
    parts = [Part(p["class"], p["shape"], p["material"]) for p in raw]
    print("parts:")
    for p in parts:
        print("  " + p.name + " material=" + p.material)
    print("individual validation:")
    for p in parts:
        print("  " + p.name + ": " + p.valid()[1])
    print("pair checks:")
    ok = legal_set(parts)
    print("RESULT:", "legal" if ok else "has forbidden pair(s)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
