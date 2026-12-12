#!/usr/bin/env python3
"""Extract block textures + average colours from Minecraft 1.7.10 / GTNH jars (no resource pack).

Usage (Pillow needed:  pip install pillow):
  python extract_block_colors.py --jar  <path to minecraft 1.7.10 client jar> \
                                 --mods <path to the instance's mods folder>   \
                                 --out  block_textures

  GTNH on Prism/MultiMC: the vanilla jar is usually
    <Prism data>/libraries/com/mojang/minecraft/1.7.10/minecraft-1.7.10-client.jar
  (vanilla launcher: .minecraft/versions/1.7.10/1.7.10.jar), the mods are in <instance>/.minecraft/mods.

Output:
  block_textures/<domain>/<name>.png   every assets/<domain>/textures/blocks/**.png (first frame of animations)
  block_textures/colors.json           {"<domain>:<name>": "#rrggbb"}  -> load it in the generator (Palette > Import colors.json)
  block_textures/index.html            searchable gallery; click a tile to copy its key (or hex colour with Shift)
The generator matches a palette slot's texture key (e.g. "minecraft:log_big_oak") to colors.json.
"""
import argparse, json, os, re, sys, zipfile, io, html
from PIL import Image

PAT = re.compile(r'^assets/([^/]+)/textures/blocks/(.+)\.png$', re.I)

def avg_color(img):
    img = img.convert('RGBA')
    w, h = img.size
    if h > w and h % w == 0:            # animated strip: keep frame 0
        img = img.crop((0, 0, w, w))
    px = [p for p in img.getdata() if p[3] > 24]
    if not px:
        return None, img
    r = sum(p[0] for p in px) // len(px); g = sum(p[1] for p in px) // len(px); b = sum(p[2] for p in px) // len(px)
    return '#%02x%02x%02x' % (r, g, b), img

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--jar', action='append', default=[], help='a jar to scan (repeatable)')
    ap.add_argument('--mods', help='mods folder: every .jar/.zip inside is scanned (recursively)')
    ap.add_argument('--out', default='block_textures')
    a = ap.parse_args()
    jars = list(a.jar)
    if a.mods:
        for root, _, files in os.walk(a.mods):
            jars += [os.path.join(root, f) for f in files if f.lower().endswith(('.jar', '.zip'))]
    if not jars:
        sys.exit('Give at least --jar or --mods')
    colors, tiles = {}, []
    for j in jars:
        try:
            z = zipfile.ZipFile(j)
        except Exception as e:
            print('skip', j, e); continue
        for n in z.namelist():
            m = PAT.match(n)
            if not m: continue
            key = f'{m.group(1)}:{m.group(2)}'
            if key in colors: continue
            try:
                col, img = avg_color(Image.open(io.BytesIO(z.read(n))))
            except Exception:
                continue
            if not col: continue
            dst = os.path.join(a.out, m.group(1), m.group(2) + '.png')
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            img.save(dst)
            colors[key] = col
            tiles.append((key, col, os.path.relpath(dst, a.out).replace(os.sep, '/')))
        print(f'{os.path.basename(j)}: total {len(colors)} textures')
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, 'colors.json'), 'w') as f:
        json.dump(colors, f, indent=0, sort_keys=True)
    cells = ''.join(f'<div class=t data-k="{html.escape(k)}" data-c="{c}"><img src="{html.escape(p)}"><span style="background:{c}"></span>{html.escape(k)}</div>'
                    for k, c, p in sorted(tiles))
    with open(os.path.join(a.out, 'index.html'), 'w') as f:
        f.write('<!DOCTYPE html><meta charset=utf-8><title>Block textures</title><style>body{font:12px sans-serif;background:#222;color:#ddd}'
                '.t{display:inline-block;width:150px;margin:3px;vertical-align:top;word-break:break-all;cursor:pointer}'
                '.t img{width:48px;height:48px;image-rendering:pixelated;display:block}.t span{display:inline-block;width:14px;height:14px;margin-right:4px;vertical-align:middle}'
                'input{width:300px;padding:6px}</style><input id=q placeholder="filter, e.g. twilight log"><p>Click = copy key, Shift+click = copy colour.</p><div id=g>'
                + cells + '</div><script>q.oninput=()=>{const w=q.value.toLowerCase().split(/\\s+/);for(const d of g.children)'
                'd.style.display=w.every(x=>d.dataset.k.toLowerCase().includes(x))?"":"none"};'
                'g.onclick=e=>{const d=e.target.closest(".t");if(d)navigator.clipboard.writeText(e.shiftKey?d.dataset.c:d.dataset.k)}</script>')
    print('wrote', os.path.join(a.out, 'colors.json'), 'and index.html')

if __name__ == '__main__':
    main()
