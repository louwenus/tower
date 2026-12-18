#!/usr/bin/env python3
"""Generate room/index.html gallery from per-room metadata.json + renders/game-*.png.
Run after build_rooms.js. Sync to vm.mwaaa.fr with tools/sync_rooms.sh."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIEWS = [("exterior", "Exterior (cut)"), ("exterior-window", "Window from outside"),
         ("window-closeup", "Window close-up"), ("balcony", "Balcony"), ("interior", "Interior"),
         ("floorplan", "Floorplan"), ("ceiling", "Ceiling"), ("ceilingup", "Ceiling stars (looking up)"),
         ("ceilingup2", "Ceiling stars II"), ("detail", "Detail"), ("console", "Console arc")]
rooms = []
for d in sorted(os.listdir(ROOT)):
    mp = os.path.join(ROOT, d, "metadata.json")
    if d[0].isdigit() and os.path.exists(mp):
        rooms.append((d, json.load(open(mp))))

def esc(s): return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

cards, details = [], []
for rid, m in rooms:
    bal = m["balcony"]
    badge = f"balcony {bal['relAngleDeg']:.0f}°" if bal.get("present") else "no balcony"
    mats = m["materials"]
    def dm(k):
        v = mats.get(k)
        return esc(v["display"]) if v and v.get("display") else "—"
    facts = [
        ("Balcony", f"{bal['relAngleDeg']:.0f}° — {esc(bal.get('passageLook') or '')}" if bal.get("present") else "none"),
        ("Windows", ", ".join(f"{a:.0f}°" for a in m["windows"]["relAnglesDeg"]) + f" ({m['windows']['widthCells']}×{m['windows']['heightCells']}, sill y{m['windows']['sillY']})"),
        ("Cable pit", f"{m['cablePit']['relAngleDeg']:.0f}° · {m['cablePit']['door'].split(':')[-1]} · {m['cablePit']['widthCells']}×{m['cablePit']['heightCells']}"),
        ("Underfloor trap", f"{m['underfloorTrapdoor']['relAngleDeg']:.0f}° r{m['underfloorTrapdoor']['radius']}"),
        ("Floor", dm("floor")), ("Ceiling", dm("ceiling")),
        ("Walls", f"{dm('wallLower')} / {dm('wallUpper')}"),
        ("Light", dm("light")), ("Stair lining", dm("stairWall")),
        ("Bark", (m.get("bark") or {}).get("material", {}).get("display", "—") if isinstance((m.get("bark") or {}).get("material"), dict) else "—"),
        ("Blocks", f"{m['counts']['blocks']} (+{m['counts']['microblockParts']} micro parts)"),
    ]
    cards.append(f'''<a class="card" href="#{esc(rid)}">
      <img loading="lazy" src="{esc(rid)}/renders/game-interior.png" alt="{esc(m['name'])} interior">
      <div class="cardtxt"><strong>{esc(rid.split('-',1)[1].title() if '-' in rid else rid)}</strong>
      <span>{esc(m['theme'].split(':')[0])}</span><em>{badge}</em></div></a>''')
    imgs = "".join(
        f'<figure><img loading="lazy" src="{esc(rid)}/renders/game-{v}.png" alt="{esc(m["name"])} {label}">'
        f'<figcaption>{label}</figcaption></figure>'
        for v, label in VIEWS if os.path.exists(os.path.join(ROOT, rid, "renders", f"game-{v}.png")))
    lis = "".join(f"<li><b>{k}:</b> {v}</li>" for k, v in facts)
    details.append(f'''<section class="detail" id="{esc(rid)}">
      <h2>{esc(m['name'])} <small>{esc(rid)}</small></h2>
      <p class="theme">{esc(m['theme'])}</p>
      <div class="imgs">{imgs}</div>
      <ul class="facts">{lis}</ul>
      <p class="links"><a href="{esc(rid)}/metadata.json">metadata.json</a> ·
      <a href="{esc(rid)}/plan.json">plan.json</a> ·
      <a href="{esc(rid)}/bill_of_materials.md">bill of materials</a> ·
      <a href="{esc(rid)}/room.schematic">room.schematic</a></p>
      <p><a href="#top">↑ all rooms</a></p></section>''')

TREEVIEWS = [("plan-front.svg", "Plan front elevation"), ("plan-side.svg", "Plan side elevation"),
             ("plan-top.svg", "Plan top view")]
treepath = os.path.join(ROOT, "tree", "renders")
tree_card = tree_section = ""
if os.path.isdir(treepath):
    hero = os.path.join(treepath, "plan-front.svg")
    if os.path.exists(hero):
        tree_card = '''<a class="card" href="#tree-stack">
      <img loading="lazy" src="tree/renders/plan-front.svg" alt="Tree stack plan preview">
      <div class="cardtxt"><strong>Tree Stack</strong>
      <span>entrance-B + 8 rooms + TowerGen helix, combined</span><em>54×109×54 schematic</em></div></a>'''
        timgs = "".join(
            f'''<figure><img loading="lazy" src="tree/renders/{v}" alt="Tree stack {label}"><figcaption>{label}</figcaption></figure>'''
            for v, label in TREEVIEWS if os.path.exists(os.path.join(treepath, v)))
        tree_section = f'''<section class="detail" id="tree-stack">
      <h2>Tree Stack <small>tree/</small></h2>
      <p class="theme">entrance-B base + 8 separate room plans stacked at pitch 9, bottom→top largest/thinner:
      10-mana-glasshouse R13 → 09-nether-relay-antechamber R12 → 14-boilerheart R12 → 07-amber-foundry-hall (eccentric, room centre +3,+1) →
      13-mv-grid → 04-eldritch-archive → 03-silverwood-conservatory (eccentric, room centre −2,+2) → 01-astral-observatory R11.
      All elevators sit in a single world column (0,0); eccentric rooms are moved around their lift, causing the intended tree sway.
      Stairs are built first by tools/build_stairs.js (room/tree/stairs.json); tools/build_tree.js combines them with each separate
      room plan.json + independent exterior shell config tools/exterior_shell.json (softened/smoothed bark shell, non-balcony room
      exterior features removed). Plan previews below are orthographic schematic projections; in-game re-shoot pending.
      Bounds world X[−27..26] Y[−1..107] Z[−27..26].</p>
      <div class="imgs">{timgs}</div>
      <p class="links"><a href="tree/tree.schematic">tree.schematic</a> ·
      <a href="tree/tree-cut.schematic">tree-cut.schematic</a> ·
      <a href="tree/tree-plan.schematic">tree-plan.schematic</a> ·
      <a href="tree/README.md">build report</a> ·
      <a href="TREE_STACK.md">stack decision</a></p>
      <p><a href="#top">↑ all rooms</a></p></section>'''

html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tree Tower Rooms</title>
<style>
body{{font-family:system-ui,sans-serif;background:#161310;color:#e8dfcf;margin:0;padding:24px}}
h1{{margin:0 0 4px}} .sub{{color:#a89474;margin-bottom:20px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px}}
.card{{background:#221d17;border:1px solid #3b2f22;border-radius:8px;overflow:hidden;color:inherit;text-decoration:none}}
.card img{{width:100%;display:block;aspect-ratio:16/10;object-fit:cover}}
.cardtxt{{padding:10px 12px;display:flex;flex-direction:column;gap:2px}}
.cardtxt span{{color:#bda985;font-size:13px}} .cardtxt em{{color:#8f7f63;font-size:12px;font-style:normal}}
.card:hover{{border-color:#c47a4a}}
.detail{{margin-top:48px;border-top:1px solid #3b2f22;padding-top:24px}}
.detail:target{{}} .imgs{{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}}
.imgs figure{{margin:0}} .imgs img{{width:100%;border-radius:6px;border:1px solid #3b2f22}}
figcaption{{color:#a89474;font-size:13px;margin-top:4px}}
.facts{{line-height:1.5}} .theme{{color:#bda985}} a{{color:#e0a35a}}
</style></head><body id="top">
<h1>🌳 Tree Tower Rooms</h1>
<div class="sub">{len(rooms)} themed rooms · trunk R11 · floor-to-floor 9 · purple elevators ·
click a room for all its pictures and data</div>
<div class="grid">{tree_card}{''.join(cards)}</div>
{tree_section}{''.join(details)}
</body></html>"""
out = os.path.join(ROOT, "index.html")
open(out, "w").write(html)
print(f"wrote {out} ({len(rooms)} rooms)")
