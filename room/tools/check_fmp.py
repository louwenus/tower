#!/usr/bin/env python3
"""FMP legality pass over room plan.json microblocks.

For every generic-parts microblock cell ({type:'parts'}), rebuilds the exact
part list the exporter writes (shape=(size<<4)|(idx&15), classes mcr_face/
mcr_cnr/mcr_edge) and checks ForgeMultipart placement legality via
microblock_limits.occlusion_test (tower root): pairwise occlusion rules,
exact-duplicate rejection, and the <250 parts/block cap.
Usage: python3 room/tools/check_fmp.py [room_id ...]   (default: all rooms)
Exit code 1 if any illegal cell found.
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))
from microblock_limits import Part, occlusion_test, FACE, CORNER, EDGE  # noqa: E402

CLS = {'face': FACE, 'corner': CORNER, 'edge': EDGE}


def check_plan(path):
    plan = json.load(open(path))
    problems = []
    cells = 0
    for mc in plan.get('microblocks', []):
        part = mc.get('part') or {}
        if part.get('type') != 'parts':
            continue
        cells += 1
        raw = part['parts']
        where = f"({mc['x']},{mc['y']},{mc['z']}) {mc.get('role','')}"
        if len(raw) >= 250:
            problems.append(f"{where}: {len(raw)} parts >= 250 cap")
        seen = set()
        parts = []
        for p in raw:
            key = (p['kind'], p['size'], p['idx'], p['reg'], p['meta'])
            if key in seen:
                problems.append(f"{where}: exact duplicate part {key}")
            seen.add(key)
            shape = ((p['size'] & 15) << 4) | (p['idx'] & 15)
            if p['size'] < 1 or p['size'] > 7:
                problems.append(f"{where}: invalid size {p['size']} (must be 1..7; size 8 makes FMP index negative)")
            max_idx = {'face': 5, 'corner': 7, 'edge': 11}[p['kind']]
            if p['idx'] < 0 or p['idx'] > max_idx:
                problems.append(f"{where}: invalid idx {p['idx']} for {p['kind']} (0..{max_idx})")
            parts.append(Part(CLS[p['kind']], shape, f"{p['reg']}"))
        for i, a in enumerate(parts):
            for b in parts[i + 1:]:
                ok, reason = occlusion_test(a, b)
                if not ok:
                    problems.append(f"{where}: ILLEGAL {a.name}({a.material}) <-> {b.name}({b.material}): {reason}")
    return cells, problems


def main():
    ids = sys.argv[1:]
    paths = []
    for pat in (ids or ['room/*/plan.json']):
        paths += sorted(glob.glob(pat if '/' in pat else f'room/{pat}*/plan.json'))
    if not paths:
        print('no plans found'); return 1
    bad = 0
    for path in paths:
        cells, problems = check_plan(path)
        room = path.split('/')[1]
        print(f"{room}: {cells} generic-parts cells, {len(problems)} problem(s)")
        for p in problems:
            print('  ' + p)
        bad += len(problems)
        if problems:
            print(f"  ^ {room}: FAIL")
    print('RESULT:', 'LEGAL' if not bad else f'{bad} illegal pair(s)/cell(s) found')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
