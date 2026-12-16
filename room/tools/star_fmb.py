#!/usr/bin/env python3
"""Compute legal FMP part layout for a ceiling star (no visible mixed texture).

Problem (as requested): given star size, star block, star corner, ceiling base
block, ceiling height, and star height relative to the ceiling, output correct
FMP parts (no visible mixed texture, correct ceiling/star placement), or if
impossible, give legal star height/size/corner combinations for this ceiling
height.

Coordinate / FMP facts (ForgeMultipart 1.7.10, 1.7.18; see MICROBLOCK_LIMITS.md
and room/tools/check_fmp.py):
- block local coords are 0..8 eighths on each axis (x east, y up, z south).
- corner part: shape = (size<<4) | idx, idx bits = bit2:+x, bit1:+z, bit0:+y.
  Top corners (touching block top y=8): idx 1(NW,-x+y-z),3(SW,-x+y+z),
  5(NE,+x+y-z),7(SE,+x+y+z). Bottom corners: 0,2,4,6.
  A top corner of size S occupies the SxSxS cube at its corner: y in [8-S,8].
  A bottom corner of size S occupies y in [0,S].
- face part: shape = (size<<4) | slot. slot 1 = top face (+Y), size T means a
  slab occupying y in [8-T,8] over the full x/z footprint.
- Occlusion (TMicroOcclusion): face-vs-corner has NO extra rejection; corner-vs-
  corner allows edge-adjacent / body-diagonal for different materials (rejects
  only face-diagonal xor 3,5,6 when sizes overlap), and allows same-material.
  BUT geometric/rendering rule: two different materials with coplanar outer faces
  over the same rectangle z-fight ("mixed texture"). Same material coplanar faces
  are harmless (identical texture) though different UV orientation may ghost.

Ceiling model used here:
- "ceiling block" is the block whose TOP surface is the ceiling plane (y=8 local
  = ceiling plane). A ceiling thickness T means the solid ceiling occupies the
  top T eighths of that block: y in [8-T,8]. This is a top face slab (slot 1).
- "star height relative to the ceiling" = P eighths the star protrudes BELOW the
  ceiling bottom surface (into the room). P>0 means visible from below.

Two placements exist:
  (A) SAME BLOCK as ceiling (embedded): star is a BOTTOM corner in the ceiling
      block. A bottom corner size S occupies y in [0,S]; it protrudes below the
      ceiling bottom (8-T) by P = S - (8-T) = S + T - 8. Legal only when the
      star does NOT intrude into the ceiling solid (S <= 8-T, i.e. P <= 0 means
      flush/hidden) OR when we accept the star replacing ceiling volume but then
      different materials overlap in the ceiling volume and share coplanar faces.
      => For a visible protruding star (P>0) in the SAME block as a top-face
         ceiling, there is NO legal FMP layout with "no visible mixed texture":
         the star corner must reach above y=8-T to connect to ceiling, which puts
         it inside the ceiling slab (different material, same space) and creates
         coplanar z-fights on outer faces. IMPOSSIBLE for P>0.
  (B) BLOCK BELOW ceiling (separate block, recommended): ceiling occupies top T
      eighths of block Yc. Star is a TOP corner in block Yc-1, size S=P, so it
      occupies y in [8-S,8] of block Yc-1 = just below the ceiling plane,
      protruding P eighths down into the room. No shared block, no overlap, no
      mixed texture. This is always legal for P in 1..7.

The script reports both and gives legal combinations.
"""
from __future__ import annotations
import argparse, json, sys, os

TOP_CORNERS = {1: "NW(-x,+y,-z)", 3: "SW(-x,+y,+z)", 5: "NE(+x,+y,-z)", 7: "SE(+x,+y,+z)"}
BOTTOM_CORNERS = {0: "NW(-x,-y,-z)", 2: "SW(-x,-y,+z)", 4: "NE(+x,-y,-z)", 6: "SE(+x,-y,+z)"}
ALL_CORNERS = {**BOTTOM_CORNERS, **TOP_CORNERS}

def corner_bounds(idx: int, size: int):
    px = bool(idx & 4); py = bool(idx & 1); pz = bool(idx & 2)
    x0 = 8-size if px else 0; x1 = 8 if px else size
    y0 = 8-size if py else 0; y1 = 8 if py else size
    z0 = 8-size if pz else 0; z1 = 8 if pz else size
    return (x0,y0,z0,x1,y1,z1)

def face_top_bounds(size: int):
    # top face slab slot 1
    return (0, 8-size, 0, 8, 8, 8)

def overlap(a,b):
    return (max(a[0],b[0]) < min(a[3],b[3]) and
            max(a[1],b[1]) < min(a[4],b[4]) and
            max(a[2],b[2]) < min(a[5],b[5]))

def coplanar_conflicts(parts):
    # reuse check_fmp logic by importing
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))
    from room.tools.check_fmp import Part, coplanar_overlap_warnings, occlusion_test
    P = []
    for p in parts:
        P.append(Part(p['class'], p['shape'], p['material']))
    problems = []
    for i,a in enumerate(P):
        ok,reason = a.valid()
        if not ok: problems.append(('INVALID', a.name, reason))
    for i,a in enumerate(P):
        for b in P[i+1:]:
            ok,reason = occlusion_test(a,b)
            if not ok: problems.append(('OCCLUSION', a.name, b.name, reason))
    warns = coplanar_overlap_warnings(P)
    return problems, warns

def fmp_corner(reg, meta, size, idx):
    return {"class":"mcr_cnr","shape":(size<<4)|idx,"material":f"{reg}_{meta}",
            "kind":"corner","size":size,"idx":idx,"reg":reg,"meta":meta}

def fmp_face_top(reg, meta, size):
    return {"class":"mcr_face","shape":(size<<4)|1,"material":f"{reg}_{meta}",
            "kind":"face","size":size,"idx":1,"slot":1,"reg":reg,"meta":meta}

def _validate_parts(parts):
    probs, warns = coplanar_conflicts(parts)
    occ = [p for p in probs if p[0] == 'OCCLUSION']
    invalid = [p for p in probs if p[0] == 'INVALID']
    diff_warns = [w for w in warns if 'DIFFERENT' in w['kind']]
    same_warns = [w for w in warns if 'DIFFERENT' not in w['kind']]
    return probs, warns, occ, invalid, diff_warns, same_warns

def plan(star_size, star_reg, star_meta, star_corner, ceil_reg, ceil_meta, ceil_height, star_rel):
    out = []
    out.append("== inputs ==")
    out.append(f"star: {star_reg}@{star_meta} size={star_size}/8 corner={star_corner} ({ALL_CORNERS.get(star_corner,'?')})")
    out.append(f"ceiling: {ceil_reg}@{ceil_meta} thickness={ceil_height}/8 (top face slab)")
    out.append(f"star height relative to ceiling (protrusion below ceiling bottom): {star_rel}/8")
    out.append("")

    if star_corner not in ALL_CORNERS:
        msg = f"ERROR: corner idx {star_corner} invalid (valid 0..7)"
        out.append(msg)
        return "\n".join(out), False, {'error': msg}
    if not (1 <= star_size <= 7):
        msg = "ERROR: star size must be 1..7"
        out.append(msg); return "\n".join(out), False, {'error': msg}
    if not (1 <= ceil_height <= 7):
        msg = "ERROR: ceiling height/thickness must be 1..7 (8 = full block, not FMP)"
        out.append(msg); return "\n".join(out), False, {'error': msg}

    ceil_bottom = 8 - ceil_height  # y coordinate of ceiling underside in ceiling block
    T = ceil_height
    P = star_rel
    S_req = star_size
    out.append(f"ceiling occupies y=[{ceil_bottom},8] in its block; underside at y={ceil_bottom}/8")
    out.append(f"derived: flush protrusion for same-block bottom-corner is S = 8-T = {8-T}/8 (touches underside, no gap)")
    out.append("")

    # normalize desired top-corner orientation (used for B/C mapping)
    if star_corner in TOP_CORNERS:
        top_corner = star_corner
        top_note = "top corner (touches ceiling above) — correct"
    else:
        top_corner = star_corner | 1
        top_note = f"NOTE: corner {star_corner} is a BOTTOM corner; mapped to top corner {top_corner} ({TOP_CORNERS[top_corner]}) for ceiling-star orientation."
    bottom_counterpart = top_corner & ~1  # bit0 cleared

    # Option B: separate block below ceiling (existing behavior, kept for full-block/floating use)
    out.append("== OPTION B: star in block BELOW ceiling (separate block, full top-corner) ==")
    out.append("  Use when a free-floating/full top corner is desired, or when ceiling is a full block above.")
    out.append("  NOTE: this places a TOP corner in the block below; it reaches that block's y=8.")
    out.append("  With a recessed top-face ceiling slab of thickness T in the block above, the slab underside is at y=8-T of the ceiling block,")
    out.append("  so this option leaves a T/8 AIR GAP between the star top and the ceiling underside (visually floats).")
    ok_b = True
    S = S_req
    parts_b = [fmp_corner(star_reg, star_meta, S, top_corner)]
    probs, warns, occ, invalid, diff_warns, same_warns = _validate_parts(parts_b)
    star_bounds_b = corner_bounds(top_corner, S)
    gap_b = T  # gap below recessed ceiling slab underside when ceiling above is T-thick top slab
    out.append(f"  placement: block Y = ceiling_block_y - 1 (the block directly below ceiling)")
    out.append(f"  star part: corner idx={top_corner} ({TOP_CORNERS[top_corner]}) size={S} material={star_reg}@{star_meta}")
    out.append(f"  star bounds in that block: x={star_bounds_b[0]}..{star_bounds_b[3]} y={star_bounds_b[1]}..{star_bounds_b[4]} z={star_bounds_b[2]}..{star_bounds_b[5]} (eighths)")
    out.append(f"  protrudes {S}/8 below the ceiling plane (block boundary).")
    out.append(f"  gap to recessed T={T}/8 top-slab underside above: {gap_b}/8 ({'flush only if T==0/full-block ceiling above' if gap_b else 'flush'})")
    out.append(f"  FMP part data: {json.dumps([{'kind':'corner','size':S,'idx':top_corner,'reg':star_reg,'meta':star_meta}])}")
    out.append(f"  exporter part: {{cls:'mcr_cnr', shape:{((S<<4)|top_corner)}, material:'{star_reg}_{star_meta}'}} in cell (ceiling_x, ceiling_y - 1, ceiling_z)")
    out.append(f"  occlusion/valid: {'OK' if not occ and not invalid else 'PROBLEM'}; mixed-texture warnings: {len(warns)}")
    for pr in occ + invalid: out.append(f"    PROBLEM: {pr}")
    for w in warns: out.append(f"    WARN: {w['kind']} {w['plane']}")
    out.append(f"  {top_note}")
    option_b = {
        'placement': 'block_below_ceiling',
        'block_offset_y': -1,
        'part': {'kind':'corner','size':S,'idx':top_corner,'reg':star_reg,'meta':star_meta},
        'exporter': {'cls':'mcr_cnr','shape': ((S<<4)|top_corner), 'material': f'{star_reg}_{star_meta}'},
        'cell': {'dx':0,'dy':-1,'dz':0, 'note':'(ceiling_x, ceiling_y - 1, ceiling_z)'},
        'bounds_eighths': {'x':[star_bounds_b[0],star_bounds_b[3]], 'y':[star_bounds_b[1],star_bounds_b[4]], 'z':[star_bounds_b[2],star_bounds_b[5]]},
        'protrusion_below_ceiling_plane_eighths': S,
        'gap_to_recessed_top_slab_underside_eighths': gap_b,
        'touches_recessed_top_slab_underside': gap_b == 0,
        'occlusion_ok': len(occ) == 0 and len(invalid) == 0,
        'mixed_texture_warnings': warns,
        'problems': [list(p) for p in (occ+invalid)],
        'note': 'Top corner in the block below ceiling. Clean by itself, but floats T/8 below a recessed T-thick top-face ceiling slab in the block above.'
    }
    out.append("")

    # Option C: bottom corner in SAME ceiling block as top-face slab (recommended when P == 8-T)
    out.append("== OPTION C (RECOMMENDED when P == 8-T): bottom corner in SAME ceiling block as top-face slab ==")
    out.append("  Flush, no overlap, no mixed texture when star size S == 8-T (equals requested protrusion P).")
    S_flush = 8 - T
    c_corner = bottom_counterpart
    parts_c = [fmp_face_top(ceil_reg, ceil_meta, T), fmp_corner(star_reg, star_meta, S_flush, c_corner)]
    probs, warns, occ, invalid, diff_warns, same_warns = _validate_parts(parts_c)
    star_bounds_c = corner_bounds(c_corner, S_flush)
    touches = (star_bounds_c[4] == ceil_bottom)
    flush_legal = touches and (S_flush == P) and len(occ) == 0 and len(invalid) == 0 and len(diff_warns) == 0
    out.append(f"  placement: SAME block as ceiling top-face slab (ceiling_y)")
    out.append(f"  ceiling part: top face slot=1 size={T} material={ceil_reg}@{ceil_meta} bounds y=[{ceil_bottom},8]")
    out.append(f"  star part (flush/legal): corner idx={c_corner} ({BOTTOM_CORNERS[c_corner]}) size={S_flush} material={star_reg}@{star_meta}")
    out.append(f"  star bounds in ceiling block: x={star_bounds_c[0]}..{star_bounds_c[3]} y={star_bounds_c[1]}..{star_bounds_c[4]} z={star_bounds_c[2]}..{star_bounds_c[5]} (eighths)")
    out.append(f"  star top y={star_bounds_c[4]} meets ceiling underside y={ceil_bottom}: {'YES (flush)' if touches else 'NO'}")
    out.append(f"  protrusion below ceiling underside: {S_flush}/8; requested P={P}/8")
    out.append(f"  occlusion/valid: {'OK' if not occ and not invalid else 'PROBLEM'}; different-material coplanar warnings: {len(diff_warns)}; same-material warnings: {len(same_warns)}")
    for pr in occ + invalid: out.append(f"    PROBLEM: {pr}")
    for w in warns: out.append(f"    WARN: {w['kind']} {w['plane']}")
    if P == S_flush:
        out.append(f"  VERDICT: LEGAL flush fit (requested P matches S=8-T).")
    elif P < S_flush:
        out.append(f"  VERDICT: requested P={P}/8 is SMALLER than flush/legal S={S_flush}/8. A bottom corner of size P would end at y={P}, leaving a {S_flush-P}/8 gap below the ceiling underside (it would float).")
        out.append(f"          Legal no-overlap choices: P={S_flush} (flush, Option C) OR keep P={P} only by using a different mechanism (not a same-block bottom corner).")
    else: # P > S_flush
        out.append(f"  VERDICT: requested P={P}/8 is LARGER than legal same-block size S={S_flush}/8. Size P would occupy y=[0,{P}] and intrude {P-S_flush}/8 into ceiling slab y=[{ceil_bottom},8] (overlap/z-fight). IMPOSSIBLE for same-block no-overlap.")
        out.append(f"          Legal no-overlap choices: P={S_flush} (flush, Option C) OR place a top corner in block below (Option B, but it floats T/8 under recessed slab).")
    out.append(f"  FMP part data: {json.dumps([{'kind':'face','size':T,'slot':1,'reg':ceil_reg,'meta':ceil_meta}, {'kind':'corner','size':S_flush,'idx':c_corner,'reg':star_reg,'meta':star_meta}])}")
    out.append(f"  exporter part: {{cls:'mcr_cnr', shape:{((S_flush<<4)|c_corner)}, material:'{star_reg}_{star_meta}'}} in cell (ceiling_x, ceiling_y, ceiling_z)  (same block as ceiling top-face)")
    out.append(f"  mapping: desired top corner idx={top_corner} -> bottom counterpart idx={c_corner} (idx & ~1)")
    option_c = {
        'placement': 'same_ceiling_block_bottom_corner',
        'block_offset_y': 0,
        'recommended': P == S_flush,
        'flush_legal_size_eighths': S_flush,
        'requested_protrusion_eighths': P,
        'requested_matches_flush': P == S_flush,
        'gap_below_underside_if_requested_used_as_bottom_size_eighths': max(0, S_flush - P) if P < S_flush else 0,
        'overlap_into_ceiling_if_requested_used_as_bottom_size_eighths': max(0, P - S_flush) if P > S_flush else 0,
        'top_corner_requested': top_corner,
        'bottom_corner_counterpart': c_corner,
        'ceiling_part': {'kind':'face','size':T,'slot':1,'reg':ceil_reg,'meta':ceil_meta,
                         'exporter': {'cls':'mcr_face','shape': ((T<<4)|1), 'material': f'{ceil_reg}_{ceil_meta}'}},
        'part': {'kind':'corner','size':S_flush,'idx':c_corner,'reg':star_reg,'meta':star_meta},
        'exporter': {'cls':'mcr_cnr','shape': ((S_flush<<4)|c_corner), 'material': f'{star_reg}_{star_meta}'},
        'cell': {'dx':0,'dy':0,'dz':0, 'note':'(ceiling_x, ceiling_y, ceiling_z) same block as ceiling top-face'},
        'bounds_eighths': {'x':[star_bounds_c[0],star_bounds_c[3]], 'y':[star_bounds_c[1],star_bounds_c[4]], 'z':[star_bounds_c[2],star_bounds_c[5]]},
        'touches_ceiling_underside': touches,
        'occlusion_ok': len(occ) == 0 and len(invalid) == 0,
        'different_material_coplanar_warnings': diff_warns,
        'same_material_coplanar_warnings': same_warns,
        'problems': [list(p) for p in (occ+invalid)],
        'note': 'Bottom corner in same ceiling block as top-face slab. Flush/no-overlap/no-mixed-texture when size S = 8-T.'
    }
    out.append("")

    # Requested-P feasibility note for same-block bottom corner
    out.append("== requested P feasibility (same-block bottom corner) ==")
    if P == S_flush:
        out.append(f"  P={P} == 8-T={S_flush}: flush and legal (Option C).")
    elif P < S_flush:
        out.append(f"  P={P} < 8-T={S_flush}: bottom corner size P leaves {S_flush-P}/8 air gap to underside (floats). Not flush.")
        out.append(f"  Legal options: use P={S_flush} (Option C, flush) OR accept gap (not recommended).")
    else:
        out.append(f"  P={P} > 8-T={S_flush}: bottom corner size P overlaps ceiling slab by {P-S_flush}/8. IMPOSSIBLE without overlap/z-fight.")
        out.append(f"  Legal options: use P={S_flush} (Option C, flush) OR Option B in block below (floats T/8 under recessed slab).")
    out.append("")

    # Option A: same block top-corner / face+corner replacement (kept, with explicit warning)
    out.append("== OPTION A: same block as ceiling top-face, TOP-corner replacement (NOT clean for different materials) ==")
    out.append("  WARNING: same-block top-corner face+corner replacement with different materials causes coplanar z-fighting on shared outer faces.")
    out.append("  It also cannot provide a 'below underside' protrusion without intruding into the top-face slab volume.")
    Ss = T + P
    out.append(f"  top-corner variant size would be Ss = T+P = {T}+{P} = {Ss}")
    if Ss > 7:
        out.append(f"    IMPOSSIBLE: size {Ss} > 7 (FMP max).")
        opt_a = {'possible_no_mixed_texture': False, 'reason': f'size T+P={Ss}>7 invalid'}
    elif Ss <= T:
        out.append(f"    star fully inside ceiling (no protrusion).")
        opt_a = {'possible_no_mixed_texture': False, 'reason': 'no protrusion (inside ceiling)'}
    else:
        parts_a = [fmp_face_top(ceil_reg, ceil_meta, T), fmp_corner(star_reg, star_meta, Ss, top_corner)]
        probs, warns, occ, invalid, diff_warns, same_warns = _validate_parts(parts_a)
        out.append(f"    occlusion/valid errors: {len(occ)+len(invalid)}; different-material coplanar warnings: {len(diff_warns)}; same-material warnings: {len(same_warns)}")
        for pr in occ + invalid: out.append(f"      PROBLEM: {pr}")
        for w in warns[:8]: out.append(f"      WARN: {w['kind']} {w['plane']}")
        if len(warns) > 8: out.append(f"      ... {len(warns)-8} more warnings")
        out.append(f"    VERDICT: IMPOSSIBLE with 'no visible mixed texture' for different materials (coplanar outer-face z-fight).")
        opt_a = {
            'possible_no_mixed_texture': False,
            'reason': 'Different-material top-corner overlaps top-face slab on coplanar outer faces (z-fight) and intrudes into slab volume.',
            'different_material_coplanar_warnings': diff_warns,
            'occlusion_ok': len(occ) == 0 and len(invalid) == 0,
        }
    out.append("")

    # Legal combinations summary
    out.append("== LEGAL combinations for this ceiling height (no visible mixed texture) ==")
    out.append(f"  Ceiling thickness T={T}/8 (top face slab in ceiling block, underside y={ceil_bottom}).")
    out.append(f"  OPTION C (same ceiling block, bottom corner) — LEGAL when P == S == 8-T = {S_flush}:")
    for tidx, name in TOP_CORNERS.items():
        bidx = tidx & ~1
        out.append(f"    desired top {tidx} {name} -> bottom {bidx} {BOTTOM_CORNERS[bidx]} size {S_flush}, same block as ceiling (dy=0)")
    out.append(f"  OPTION B (separate block below ceiling, top corner) — always FMP-legal for size 1..7, but floats T/8 below recessed slab:")
    for idx,name in TOP_CORNERS.items():
        out.append(f"    corner {idx} {name}: top-corner size S=P, place in block (ceiling_y - 1); gap to recessed underside = {T}/8")
    out.append(f"  OPTION A (same block, top corner + top-face slab, different materials) — NO: coplanar z-fighting / overlap.")
    out.append("")

    # Option A' dome case
    out.append("== OPTION A' (dome ceiling: 4 top corners, star replaces one quadrant) ==")
    Tc = T
    out.append(f"  ceiling corners size Tc={Tc} at idx 1,3,5,7 (granite/material). Star replaces corner {top_corner}.")
    sc = top_corner
    legal_sizes = []
    for Ss in range(1,8):
        parts = [fmp_face_top(ceil_reg, ceil_meta, max(1,Tc-1))]  # dome uses face T-1
        for idx in TOP_CORNERS:
            if idx == sc:
                parts.append(fmp_corner(star_reg, star_meta, Ss, idx))
            else:
                parts.append(fmp_corner(ceil_reg, ceil_meta, Tc, idx))
        probs, warns, occ, invalid, diff_warns, same_warns = _validate_parts(parts)
        if not occ and not invalid and not diff_warns:
            legal_sizes.append(Ss)
    if legal_sizes:
        out.append(f"  LEGAL star sizes (no occlusion, no different-material coplanar): {legal_sizes}")
    else:
        out.append(f"  NO fully clean size for different-material star in dome corner layout (different-material coplanar overlaps remain).")
        out.append(f"  Closest clean: use Option C (same block bottom corner, size 8-T) with a top-face slab ceiling, or Option B for full-block ceilings.")
    # show the requested size
    parts = [fmp_face_top(ceil_reg, ceil_meta, max(1,Tc-1))]
    for idx in TOP_CORNERS:
        if idx == sc:
            parts.append(fmp_corner(star_reg, star_meta, S_req, idx))
        else:
            parts.append(fmp_corner(ceil_reg, ceil_meta, Tc, idx))
    probs, warns, occ, invalid, diff_warns, same_warns = _validate_parts(parts)
    out.append(f"  requested size {S_req}: occlusion_errors={len(occ)+len(invalid)} different-material-coplanar={len(diff_warns)} same-material-coplanar={len(same_warns)}")

    result = {
        'inputs': {'star_size':S_req,'star_block':f'{star_reg}@{star_meta}','star_corner':star_corner,
                   'ceiling_block':f'{ceil_reg}@{ceil_meta}','ceiling_height':T,'star_height':P},
        'derived': {'ceiling_underside_y_eighths': ceil_bottom, 'flush_bottom_corner_size_eighths': S_flush,
                    'top_corner': top_corner, 'bottom_corner_counterpart': c_corner},
        'recommended': option_c if P == S_flush else {
            'placement':'same_ceiling_block_bottom_corner',
            'reason':'Option C is flush/legal only when P == 8-T; requested P differs.',
            'legal_flush_option': option_c,
            'fallback_option_B_note': option_b['note'],
        },
        'option_c_same_block_bottom_corner': option_c,
        'option_b_block_below_top_corner': option_b,
        'option_a_same_block_top_corner_face_replacement': opt_a,
        'option_a_prime_dome_quadrant_replacement': {
            'description': 'dome ceiling 4 top corners + top face(T-1), star replaces one quadrant',
            'requested_top_corner': top_corner,
            'legal_sizes_no_occlusion_no_different_material_coplanar': legal_sizes,
            'requested_size_occlusion_errors': len(occ)+len(invalid),
            'requested_size_different_material_coplanar': len(diff_warns),
            'requested_size_same_material_coplanar': len(same_warns),
        },
        'same_block_top_face_ceiling': {'possible_no_mixed_texture': False, 'reason':'Different-material top-corner overlaps top-face slab on coplanar outer faces (z-fight). Use Option C (bottom corner, same block) when P==8-T.'},
    }
    return "\n".join(out), ok_b, result


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--star-size', type=int, required=True, help='star corner size 1..7 (eighths)')
    ap.add_argument('--star-block', required=True, help='star material as reg@meta')
    ap.add_argument('--star-corner', type=int, required=True, help='corner idx 0..7 (1,3,5,7=top corners touching ceiling)')
    ap.add_argument('--ceiling-block', required=True, help='ceiling base material as reg@meta')
    ap.add_argument('--ceiling-height', type=int, required=True, help='ceiling thickness in eighths (1..7)')
    ap.add_argument('--star-height', type=int, required=True, help='star protrusion below ceiling bottom, in eighths')
    ap.add_argument('--json', action='store_true', help='emit JSON summary too')
    args = ap.parse_args()

    def parse_block(s):
        if '@' in s:
            r,m = s.rsplit('@',1); return r,int(m)
        return s,0
    sr,sm = parse_block(args.star_block)
    cr,cm = parse_block(args.ceiling_block)
    text, ok, result = plan(args.star_size, sr, sm, args.star_corner, cr, cm, args.ceiling_height, args.star_height)
    print(text)
    if args.json:
        print('\n== JSON ==')
        print(json.dumps(result, indent=2))

if __name__ == '__main__':
    main()
