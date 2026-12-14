#!/usr/bin/env python3
"""FMP legality + coplanar-overlap checker (ForgeMultipart 1.7.10 / 1.7.18 jar-verified).

Extends microblock_limits.py / room/tools/check_fmp.py with:
- shape/idx/class validation (jar: CommonMicroblock.getSlot/getShape, class setShape)
- pairwise occlusion (jar: TMicroOcclusion$class.occlusionTest + edgeCornerOcclusionTest + MicroOcclusion.shapePriority)
- duplicate part detection
- <250 parts cap
- coplanar rendered-face overlap warnings (different material OR same material but
  different UV orientation family) using jar-verified bounds:
    face slot s, size d:  normal axis = s>>1, positive = s&1; thickness d/8 on that face.
    corner idx (slot-7), size d: cube at the idx corner, extent d/8 on all 3 axes.
      idx bits: bit0=y, bit1=z, bit2=x (1 = positive side).
    edge idx (slot-15), size d: runs along axis group (0=Y,1=Z,2=X), extent d/8 on the 2 fixed axes.
      group 0 (Y): bits x=e&1, z=(e>>1)&1
      group 1 (Z): bits y=(e>>1)&1, x=e&1
      group 2 (X): bits z=e&1, y=(e>>1)&1
  Bounds are taken as the render bounds (getBounds() -> aBounds[shape]) which match the
  cuboid used by MicroblockRender.renderCuboid; occlusion shrinking affects only rendered
  faces, not the logical bounds, so coplanar warnings are emitted on logical bound faces.

Usage:
  python3 check_fmp2.py [room_id ...]
  python3 check_fmp2.py --parts '[{"class":"mcr_cnr","shape":97,"material":"etfuturum:smooth_quartz"}, ...]'
  python3 check_fmp2.py --selftest
"""
import argparse, glob, json, os, sys

FACE, CORNER, EDGE = "mcr_face", "mcr_cnr", "mcr_edge"
CLS = {'face': FACE, 'corner': CORNER, 'edge': EDGE}
KIND_FOR_CLS = {FACE: 'face', CORNER: 'corner', EDGE: 'edge'}
MAX_IDX = {'face': 5, 'corner': 7, 'edge': 11}

# --- jar-verified occlusion (TMicroOcclusion$class) ---

def shape_priority(slot):
    # MicroOcclusion.shapePriority
    if slot < 6:
        return 2  # face
    if slot < 15:
        return 1  # corner
    return 0      # edge


def edge_axis_mask(e):
    # PartMap.edgeAxisMask(e), e = slot-15
    return (6, 5, 3)[e >> 2]


def unpack_edge_bits(e):
    # PartMap.unpackEdgeBits(e)
    if e >> 2 == 0:
        return (e & 3) << 1
    if e >> 2 == 1:
        return ((e & 2) >> 1) | ((e & 1) << 2)
    return e & 3


def edge_corner_test(edge, corner):
    # TMicroOcclusion.edgeCornerOcclusionTest: (cornerSlot-7) & edgeAxisMask(e) == unpackEdgeBits(e)
    e = edge.slot - 15
    c = corner.slot - 7
    return (c & edge_axis_mask(e)) == unpack_edge_bits(e)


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
        elif cls == FACE:
            self.slot = self.low
            self.max_low = 5
        else:
            self.slot = self.low
            self.max_low = 15

    def valid(self):
        if self.cls not in (FACE, CORNER, EDGE):
            return False, f"unknown class {self.cls}"
        if not (1 <= self.size <= 7):
            return False, f"size {self.size} outside 1..7 (size 8 => signed-byte index crash in getBounds)"
        if self.low > self.max_low:
            return False, f"slot index {self.low} outside 0..{self.max_low} for {self.cls}"
        return True, "ok"

    @property
    def name(self):
        return f"{self.cls} shape={self.shape} size={self.size} slot={self.slot}"

    def __repr__(self):
        return self.name


def occlusion_test(a, b):
    """Return (allowed, reason). Mirrors TMicroOcclusion$class.occlusionTest exactly."""
    if a.size + b.size <= 8:
        return True, f"sizes {a.size}+{b.size} <= 8"
    p1, p2 = shape_priority(a.slot), shape_priority(b.slot)
    # opposite faces always incompatible when sizes overlap
    if p1 == 2 and p2 == 2 and b.slot == (a.slot ^ 1):
        return False, f"opposite faces, sizes {a.size}+{b.size} > 8"
    if a.material == b.material:
        return True, "same material (occlusion allows overlap)"
    # different materials, overlapping sizes
    if p1 == 1 and p2 == 1:
        axis = (a.slot - 7) ^ (b.slot - 7)
        if axis in (3, 5, 6):
            return False, f"corner face-diagonal (slot xor {axis}), different materials, sizes {a.size}+{b.size} > 8"
        return True, f"corner pair xor {axis} allowed"
    if p1 == 0 and p2 == 1:
        return (edge_corner_test(a, b), "corner must lie on the edge" if not edge_corner_test(a, b) else "edge-corner allowed (corner on edge)")
    if p1 == 1 and p2 == 0:
        return (edge_corner_test(b, a), "corner must lie on the edge" if not edge_corner_test(b, a) else "edge-corner allowed (corner on edge)")
    if p1 == 0 and p2 == 0:
        e1, e2 = a.slot - 15, b.slot - 15
        if (e1 & 0xC) == (e2 & 0xC) and ((e1 & 3) ^ (e2 & 3)) == 3:
            return False, f"opposite edges on same axis, different materials, sizes {a.size}+{b.size} > 8"
        return True, "edge pair allowed"
    return True, "no extra rule for this shape pair (face vs corner/edge)"


# --- jar-verified geometry ---

def bounds(part):
    """Return (minx,miny,minz,maxx,maxy,maxz) in 1/8 units (ints 0..8)."""
    d = part.size
    if part.cls == FACE:
        s = part.slot  # 0..5
        axis = s >> 1  # 0=y,1=z,2=x
        positive = s & 1
        if axis == 0:  # y
            return (0, 8 - d if positive else 0, 0, 8, 8 if positive else d, 8)
        if axis == 1:  # z
            return (0, 0, 8 - d if positive else 0, 8, 8, 8 if positive else d)
        # axis == 2 x
        return (8 - d if positive else 0, 0, 0, 8 if positive else d, 8, 8)
    if part.cls == CORNER:
        i = part.slot - 7  # 0..7
        px = bool(i & 4)
        py = bool(i & 1)
        pz = bool(i & 2)
        return ((8 - d if px else 0), (8 - d if py else 0), (8 - d if pz else 0),
                (8 if px else d), (8 if py else d), (8 if pz else d))
    if part.cls == EDGE:
        e = part.slot - 15
        group = e >> 2
        if group == 0:  # Y axis, varies in y
            px = bool(e & 1)
            pz = bool((e >> 1) & 1)
            return ((8 - d if px else 0), 0, (8 - d if pz else 0), (8 if px else d), 8, (8 if pz else d))
        if group == 1:  # Z axis
            py = bool((e >> 1) & 1)
            px = bool(e & 1)
            return ((8 - d if px else 0), (8 - d if py else 0), 0, (8 if px else d), (8 if py else d), 8)
        # group 2: X axis
        pz = bool(e & 1)
        py = bool((e >> 1) & 1)
        return (0, (8 - d if py else 0), (8 - d if pz else 0), 8, (8 if py else d), (8 if pz else d))
    raise ValueError(self.cls)


def face_rects(part):
    """Return list of (axis, coord, u0,v0,u1,v1, outward_positive, material, cls, slot, size) for each exposed outer face of the part's bounds.
    axis 0=x,1=y,2=z; coords in 1/8 units.
    """
    x0, y0, z0, x1, y1, z1 = bounds(part)
    m = part.material
    info = (m, part.cls, part.slot, part.size)
    rects = []
    # -X face at x0, covers y[z]
    rects.append((0, x0, y0, z0, y1, z1, False) + info)
    # +X
    rects.append((0, x1, y0, z0, y1, z1, True) + info)
    # -Y
    rects.append((1, y0, x0, z0, x1, z1, False) + info)
    # +Y
    rects.append((1, y1, x0, z0, x1, z1, True) + info)
    # -Z
    rects.append((2, z0, x0, y0, x1, y1, False) + info)
    # +Z
    rects.append((2, z1, x0, y0, x1, y1, True) + info)
    return [(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10]) for r in rects]


def rect_area(a0, b0, a1, b1, c0, d0, c1, d1):
    ia0, ia1 = max(a0, c0), min(a1, c1)
    ib0, ib1 = max(b0, d0), min(b1, d1)
    if ia1 > ia0 and ib1 > ib0:
        return (ia1 - ia0) * (ib1 - ib0), (ia0, ib0, ia1, ib1)
    return 0, None


def uv_orientation_family(cls, slot):
    # Heuristic: different part classes / different axis orientations produce different
    # quad vertex windings and UV bases in MicroblockRender/BlockRenderer pipeline.
    # Same class+slot => identical. Same material+same class+same slot => no visible seam.
    # Same material but different class/slot can show rotated/misaligned texture.
    if cls == FACE:
        return ('face', slot)
    if cls == CORNER:
        return ('corner', slot)
    if cls == EDGE:
        e = slot - 15
        return ('edge', e >> 2, e)  # axis group and specific edge
    return (cls, slot)


def coplanar_overlap_warnings(parts):
    """Find coplanar overlapping rendered faces (same plane, same outward sense) from different parts."""
    warnings = []
    rects = []  # (axis,coord,u0,v0,u1,v1,outward, mat,cls,slot,size, part_index)
    for idx, p in enumerate(parts):
        for axis, coord, u0, v0, u1, v1, outward, mat, cls, slot, size in face_rects(p):
            rects.append((axis, coord, u0, v0, u1, v1, outward, mat, cls, slot, size, idx))
    for i in range(len(rects)):
        a = rects[i]
        for j in range(i + 1, len(rects)):
            b = rects[j]
            if a[11] == b[11]:
                continue  # same part
            if a[0] != b[0] or a[1] != b[1] or a[6] != b[6]:
                continue  # different plane or opposite normal
            area, inter = rect_area(a[2], a[3], a[4], a[5], b[2], b[3], b[4], b[5])
            if area <= 0:
                continue
            pa, pb = parts[a[11]], parts[b[11]]
            same_mat = pa.material == pb.material
            same_uv = uv_orientation_family(pa.cls, pa.slot) == uv_orientation_family(pb.cls, pb.slot)
            if same_mat and same_uv:
                # truly invisible (identical face)
                continue
            severity = 'WARN'
            if same_mat and not same_uv:
                kind = 'same-material coplanar overlap with DIFFERENT UV orientation (texture rotation/ghosting possible)'
            else:
                kind = 'DIFFERENT-material coplanar overlap (z-fight / "one over another")'
            warnings.append({
                'severity': severity,
                'kind': kind,
                'area_64th': area,
                'plane': f"axis={a[0]} coord={a[1]}/8 outward={'+' if a[6] else '-'} rect={inter}",
                'a': pa.name + f" mat={pa.material}",
                'b': pb.name + f" mat={pb.material}",
            })
    # also detect one part fully inside another (buried star) as info
    for i, a in enumerate(parts):
        ba = bounds(a)
        for j, b in enumerate(parts):
            if i == j:
                continue
            bb = bounds(b)
            # a strictly inside b?
            if (ba[0] >= bb[0] and ba[1] >= bb[1] and ba[2] >= bb[2] and
                ba[3] <= bb[3] and ba[4] <= bb[4] and ba[5] <= bb[5]):
                # a is inside/equal to b
                if ba != bb:
                    warnings.append({
                        'severity': 'INFO',
                        'kind': 'part A fully inside part B volume (A hidden unless different material on exposed face)',
                        'area_64th': 0,
                        'plane': '-',
                        'a': a.name + f" mat={a.material}",
                        'b': b.name + f" mat={b.material}",
                    })
    return warnings


def check_parts(parts, context=''):
    problems = []
    warns = []
    # validate
    for p in parts:
        ok, reason = p.valid()
        if not ok:
            problems.append(f"{context}{p.name}: INVALID {reason}")
    # duplicates
    seen = {}
    for i, p in enumerate(parts):
        key = (p.cls, p.shape, p.material)
        if key in seen:
            problems.append(f"{context}exact duplicate part {p.name} material={p.material} (indices {seen[key]} and {i})")
        else:
            seen[key] = i
    if len(parts) >= 250:
        problems.append(f"{context}{len(parts)} parts >= 250 cap")
    # occlusion
    for i, a in enumerate(parts):
        for j in range(i + 1, len(parts)):
            b = parts[j]
            ok, reason = occlusion_test(a, b)
            if not ok:
                problems.append(f"{context}ILLEGAL {a.name}({a.material}) <-> {b.name}({b.material}): {reason}")
    # coplanar overlaps
    for w in coplanar_overlap_warnings(parts):
        warns.append(f"{context}{w['severity']} {w['kind']}: {w['a']}  <->  {w['b']}  @ {w['plane']}" + (f" area={w['area_64th']}/64" if w['area_64th'] else ''))
    return problems, warns


def _check_micro_list(micro_list, label=''):
    problems=[]; warnings=[]; cells=0
    for mc in micro_list:
        part = mc.get('part') or {}
        if part.get('type') != 'parts':
            continue
        cells += 1
        raw = part['parts']
        where = f"{label}({mc.get('x')},{mc.get('y')},{mc.get('z')}) {mc.get('role','')}: "
        parts = []
        for p in raw:
            if p.get('kind') not in CLS:
                problems.append(f"{where}unknown kind {p.get('kind')}")
                continue
            shape = ((int(p['size']) & 15) << 4) | (int(p['idx']) & 15)
            parts.append(Part(CLS[p['kind']], shape, str(p.get('reg', ''))))
            max_idx = MAX_IDX[p['kind']]
            if int(p['idx']) < 0 or int(p['idx']) > max_idx:
                problems.append(f"{where}invalid idx {p['idx']} for {p['kind']} (0..{max_idx})")
        probs, warns = check_parts(parts, where)
        problems.extend(probs); warnings.extend(warns)
    return cells, problems, warnings

def check_plan(path):
    plan = json.load(open(path))
    # room plan.json: microblocks; proposal json: micro; rooms.json spec: customMicro
    if isinstance(plan, list):
        return _check_micro_list(plan, label=os.path.basename(path)+':')
    if 'microblocks' in plan:
        return _check_micro_list(plan.get('microblocks', []))
    if 'micro' in plan:
        return _check_micro_list(plan.get('micro', []))
    if 'customMicro' in plan:
        return _check_micro_list(plan.get('customMicro', []))
    if 'roomSpecs' in plan:
        all_probs=[]; all_warns=[]; total=0
        for spec in plan.get('roomSpecs',[]):
            cms=spec.get('customMicro',[])
            if not cms: continue
            c,p,w=_check_micro_list(cms, label=spec.get('id','')+':')
            total+=c; all_probs+=p; all_warns+=w
        return total, all_probs, all_warns
    return 0, [f'{path}: unrecognized format'], []


def selftest():
    print('=== selftest ===')
    ok = True
    # 1) known-good simple cell: single corner
    parts = [Part(CORNER, (4 << 4) | 0, 'minecraft:stone')]
    p, w = check_parts(parts)
    print('single corner:', 'PASS' if not p else 'FAIL', p, w)
    ok &= not p

    # 2) microblock_limits.py built-in example (4 corners, mixed materials) - should be legal
    example = [
        Part(CORNER, 97, "etfuturum:smooth_quartz"),
        Part(CORNER, 37, "minecraft:stone"),
        Part(CORNER, 35, "minecraft:stone"),
        Part(CORNER, 118, "minecraft:stone"),
    ]
    p, w = check_parts(example)
    print('microblock_limits built-in example:', 'PASS' if not p else 'FAIL')
    for x in p: print('  PROB', x)
    for x in w: print('  WARN', x)
    ok &= not p

    # 3) dome-like cell: top face + 4 top corners same size same material => redundant but occlusion-legal; corners inside face
    # top face slot 1 idx1, size 5 => shape (5<<4)|1 = 0x51
    # top corners idx 1,3,5,7 => slots 8,10,12,14
    dome = [
        Part(FACE, (5 << 4) | 1, 'gregtech:gt.blockgranites'),
        Part(CORNER, (5 << 4) | 1, 'gregtech:gt.blockgranites'),
        Part(CORNER, (5 << 4) | 3, 'gregtech:gt.blockgranites'),
        Part(CORNER, (5 << 4) | 5, 'gregtech:gt.blockgranites'),
        Part(CORNER, (5 << 4) | 7, 'gregtech:gt.blockgranites'),
    ]
    p, w = check_parts(dome)
    print('dome granite (face+4 top corners same mat/size): problems=', len(p), 'warnings=', len(w))
    for x in p: print('  PROB', x)
    for x in w[:8]: print('  WARN', x)
    ok &= not p
    # should warn about buried/overlap
    ok &= len(w) > 0

    # 4) dome star cell: quartz corner replaces one granite corner (different material) - should flag coplanar z-fight
    star = [
        Part(FACE, (4 << 4) | 1, 'gregtech:gt.blockgranites'),
        Part(CORNER, (4 << 4) | 1, 'gregtech:gt.blockgranites'),
        Part(CORNER, (4 << 4) | 3, 'gregtech:gt.blockgranites'),
        Part(CORNER, (4 << 4) | 5, 'gregtech:gt.blockgranites'),
        Part(CORNER, (4 << 4) | 7, 'minecraft:quartz_block'),  # star
    ]
    p, w = check_parts(star)
    print('dome star (quartz top corner inside granite top face): problems=', len(p), 'warnings=', len(w))
    for x in p: print('  PROB', x)
    for x in w[:10]: print('  WARN', x)
    ok &= not p
    has_zfight = any('DIFFERENT-material coplanar' in x for x in w)
    has_buried = any('fully inside' in x for x in w)
    print('  has_zfight=', has_zfight, 'has_buried=', has_buried)
    ok &= has_zfight

    # 5) size 8 must be invalid
    bad = Part(FACE, (8 << 4) | 1, 'minecraft:stone')
    v, reason = bad.valid()
    print('size 8 invalid:', 'PASS' if not v else 'FAIL', reason)
    ok &= (not v)

    # 6) edge/corner validity
    bad2 = Part(EDGE, (1 << 4) | 12, 'minecraft:stone')
    v, reason = bad2.valid()
    print('edge idx 12 invalid:', 'PASS' if not v else 'FAIL', reason)
    ok &= (not v)

    print('SELFTEST:', 'PASS' if ok else 'FAIL')
    return 0 if ok else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('ids', nargs='*')
    parser.add_argument('--parts', help='JSON list of {class,shape,material}')
    parser.add_argument('--selftest', action='store_true')
    args = parser.parse_args()
    if args.selftest:
        return selftest()
    if args.parts:
        raw = json.loads(args.parts)
        parts = [Part(p['class'], p['shape'], p['material']) for p in raw]
        print('parts:')
        for p in parts:
            print('  ' + p.name + ' material=' + p.material + ' valid=' + str(p.valid()))
        probs, warns = check_parts(parts)
        for x in probs: print('PROBLEM:', x)
        for x in warns: print('WARN:', x)
        print('RESULT:', 'legal/no-problems' if not probs else f'{len(probs)} problem(s)', f'({len(warns)} warnings)')
        return 1 if probs else 0
    # plan mode
    ids = args.ids
    paths = []
    for pat in (ids or ['room/*/plan.json']):
        paths += sorted(glob.glob(pat if '/' in pat else f'room/{pat}*/plan.json'))
    if not paths:
        print('no plans found'); return 1
    bad = 0
    warn_count = 0
    for path in paths:
        cells, problems, warnings = check_plan(path)
        room = path.split('/')[1] if '/' in path else path
        print(f"{room}: {cells} generic-parts cells, {len(problems)} problem(s), {len(warnings)} warning(s)")
        for p in problems:
            print('  PROB ' + p)
        for w in warnings[:20]:
            print('  ' + w)
        if len(warnings) > 20:
            print(f'  ... {len(warnings)-20} more warnings')
        bad += len(problems)
        warn_count += len(warnings)
        if problems:
            print(f"  ^ {room}: FAIL")
    print('RESULT:', 'LEGAL' if not bad else f'{bad} illegal/problem(s) found', f'({warn_count} warnings)')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
