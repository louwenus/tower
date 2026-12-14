import json, math
from PIL import Image, ImageDraw
from collections import Counter

IMG = '/home/mwa/Downloads/minimalist-flat-star-chart-on-pure-black-backgroun.png'
im = Image.open(IMG).convert('RGB')
W, H = im.size
px = im.load()

def lum(r, g, b):
    return 0.299 * r + 0.587 * g + 0.114 * b

bright = {}
for y in range(H):
    for x in range(W):
        r, g, b = px[x, y]
        if lum(r, g, b) > 55:
            bright[(x, y)] = (r, g, b)
parent = {p: p for p in bright}
def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a
for (x, y) in bright:
    for q in ((x + 1, y), (x, y + 1)):
        if q in bright:
            ra, rb = find((x, y)), find(q)
            if ra != rb:
                parent[rb] = ra
clusters = {}
for p in bright:
    clusters.setdefault(find(p), []).append(p)

def plan_of(cx, cy):
    u = (cx / W - 0.5) * 2
    v = (cy / H - 0.5) * 2
    return round(u * 9.0), round(v * 9.0)

stars, trail = [], []
for pts in clusters.values():
    n = len(pts)
    if n < 2:
        continue
    cx = sum(p[0] for p in pts) / n
    cy = sum(p[1] for p in pts) / n
    tw = sum(lum(*bright[p]) for p in pts)
    mr = sum(bright[p][0] * lum(*bright[p]) for p in pts) / tw
    mg = sum(bright[p][1] * lum(*bright[p]) for p in pts) / tw
    mb = sum(bright[p][2] * lum(*bright[p]) for p in pts) / tw
    cell = plan_of(cx, cy)
    if math.hypot(*cell) > 8.4:
        continue
    is_violet = mb > mg + 12 and mb >= mr - 18 and mr > mg
    if is_violet and n < 26:
        trail.append({'cell': cell, 'n': n})
        continue
    if mb > mr + 22 and mg > mr:
        hue = 'blue'
    elif mr > mg + 16 and mg >= mb - 6:
        hue = 'gold'
    elif is_violet:
        hue = 'violet'
    else:
        hue = 'white'
    size = 'large' if n >= 110 else 'medium' if n >= 26 else 'tiny'
    stars.append({'cell': cell, 'hue': hue, 'size': size, 'n': n})

# dedupe stars per cell (largest wins); trail cells set
best = {}
for s in stars:
    c = s['cell']
    rank = {'large': 3, 'medium': 2, 'tiny': 1}[s['size']]
    if c not in best or (rank, s['n']) > ({'large': 3, 'medium': 2, 'tiny': 1}[best[c]['size']], best[c]['n']):
        best[c] = s
stars = list(best.values())
trail_cells = sorted({t['cell'] for t in trail} - set(best))
print(f"stars {len(stars)} {Counter((s['size'], s['hue']) for s in stars)}")
print(f"trail cells {len(trail_cells)}")

dbg = im.copy()
dr = ImageDraw.Draw(dbg)
col = {'white': (255, 255, 255), 'blue': (80, 160, 255), 'gold': (255, 200, 60), 'violet': (200, 120, 255)}
for s in stars:
    x = (s['cell'][0] / 18 + 0.5) * W
    y = (s['cell'][1] / 18 + 0.5) * H
    r = {'large': 18, 'medium': 12, 'tiny': 7}[s['size']]
    dr.ellipse([x - r, y - r, x + r, y + r], outline=col[s['hue']], width=3)
dbg.thumbnail((800, 800))
dbg.save('/tmp/opencode/pass3/star-map2-debug.png')
json.dump({'stars': [{'x': s['cell'][0], 'z': s['cell'][1], 'hue': s['hue'], 'size': s['size']} for s in stars],
           'trail': [{'x': c[0], 'z': c[1]} for c in trail_cells]},
          open('/tmp/opencode/pass3/star-map2.json', 'w'), indent=1)
print('written star-map2.json')
