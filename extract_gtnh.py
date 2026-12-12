#!/usr/bin/env python3
"""Build a static GTNH block/colour map from a PrismLauncher GTNH instance.

This is the instance-aware companion to extract_block_colors.py. It scans the
vanilla client jar plus every jar/zip in the instance's mods folder, averages the
block textures (no PNG dump by default), and parses the Forge/GTNH registry-name
lists that ship with the pack.

Usage:
  python3 extract_gtnh.py --instance /path/to/GTNH/.minecraft --out gtnh_data

Outputs (in --out):
  colors.json    {"<domain>:<texture-path>": "#rrggbb"}   (use as colors.json)
  blocks.json    {"<domain>:<registry-name>": {"metas": [...], "name": "..."}}
  lang.json      {"<lang-key>": "<display name>"}          (tile.* / gt.* .name keys)
  textures.txt   one "<domain>:<texture-path>" per line
  index.html     a searchable gallery of block colours (no PNGs unless --png)

Notes:
- Minecraft 1.7.10 assigns numeric block ids at runtime. The durable ids are the
  registry name + metadata, which is what the schematic's SchematicaMapping uses.
  No world save / NEI dump was present in the instance, so there is no static
  numeric-id table to read.
- `--png` writes the first frame of every texture to <out>/textures/... (large).
- `--png-key <prefix>` can be repeated to save only matching texture keys.
"""
import argparse, io, json, os, re, zipfile, html
from PIL import Image

TEX_RE = re.compile(r'^assets/([^/]+)/textures/blocks/(.+)\.png$', re.I)
CFG_RE = re.compile(r'I:"([^"]+)"\s*=')
LANG_RE = re.compile(r'^(tile\..*\.name|gt\..*\.name)\s*=\s*(.*)$')

def avg_color(img):
    img = img.convert('RGBA')
    w, h = img.size
    if h > w and h % w == 0:            # animated strip: keep frame 0
        img = img.crop((0, 0, w, w))
    px = [p for p in img.getdata() if p[3] > 24]
    if not px:
        return None, img
    r = sum(p[0] for p in px) // len(px)
    g = sum(p[1] for p in px) // len(px)
    b = sum(p[2] for p in px) // len(px)
    return '#%02x%02x%02x' % (r, g, b), img

def parse_registry(instance):
    path = os.path.join(instance, 'config', 'IguanaTinkerTweaks', 'BlockDefaults.cfg')
    blocks = {}
    if not os.path.exists(path):
        return blocks
    with open(path, encoding='utf-8', errors='replace') as f:
        for line in f:
            m = CFG_RE.search(line)
            if not m:
                continue
            key = m.group(1)
            reg, sep, meta = key.rpartition(':')
            if not sep:                     # no metadata suffix
                reg, meta = key, '0'
            try:
                meta = int(meta)
            except ValueError:
                continue
            blocks.setdefault(reg, {'metas': set(), 'name': ''})['metas'].add(meta)
    for b in blocks.values():
        b['metas'] = sorted(b['metas'])
    return blocks

def parse_lang(z, domain, out):
    for name in z.namelist():
        if not re.match(rf'assets/{re.escape(domain)}/lang/en_US\.lang$', name):
            continue
        try:
            text = z.read(name).decode('utf-8', 'replace')
        except Exception:
            continue
        for line in text.splitlines():
            m = LANG_RE.match(line)
            if m:
                out[m.group(1)] = m.group(2)
        return

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--instance', required=True, help='the GTNH .minecraft folder')
    ap.add_argument('--vanilla-jar', action='append', default=[], help='extra jar (repeatable)')
    ap.add_argument('--out', default='gtnh_data')
    ap.add_argument('--png', action='store_true', help='write texture PNGs (large)')
    ap.add_argument('--png-key', action='append', default=[], help='only save PNGs whose key starts with this (repeatable)')
    a = ap.parse_args()

    jars = list(a.vanilla_jar)
    mods = os.path.join(a.instance, 'mods')
    if os.path.isdir(mods):
        for f in sorted(os.listdir(mods)):
            if f.lower().endswith(('.jar', '.zip')):
                jars.append(os.path.join(mods, f))
    if not jars:
        raise SystemExit('no jars found')

    os.makedirs(a.out, exist_ok=True)
    colors, textures, lang = {}, [], {}

    for j in jars:
        try:
            z = zipfile.ZipFile(j)
        except Exception as e:
            print('skip', j, e)
            continue
        # lang first (cheap)
        for name in z.namelist():
            m = re.match(r'assets/([^/]+)/lang/en_US\.lang$', name)
            if m:
                try:
                    text = z.read(name).decode('utf-8', 'replace')
                except Exception:
                    continue
                for line in text.splitlines():
                    lm = LANG_RE.match(line)
                    if lm:
                        lang[lm.group(1)] = lm.group(2)
        for n in z.namelist():
            m = TEX_RE.match(n)
            if not m:
                continue
            key = f'{m.group(1)}:{m.group(2)}'
            if key in colors:
                continue
            try:
                col, img = avg_color(Image.open(io.BytesIO(z.read(n))))
            except Exception:
                continue
            if not col:
                continue
            colors[key] = col
            textures.append(key)
            if a.png and (not a.png_key or any(key.startswith(k) for k in a.png_key)):
                dst = os.path.join(a.out, 'textures', m.group(1), m.group(2) + '.png')
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                img.save(dst)
        print(f'{os.path.basename(j)}: {len(colors)} texture colours')

    blocks = parse_registry(a.instance)
    # attach a best-effort display name: lang key may be tile.<reg>.name or gt.<reg>.<meta>.name
    for reg, info in blocks.items():
        n = lang.get(f'tile.{reg}.name')
        if not n:
            for meta in info['metas']:
                n = lang.get(f'gt.{reg}.{meta}.name')
                if n:
                    break
        if n:
            info['name'] = n

    with open(os.path.join(a.out, 'colors.json'), 'w') as f:
        json.dump(colors, f, indent=0, sort_keys=True)
    with open(os.path.join(a.out, 'blocks.json'), 'w') as f:
        json.dump(blocks, f, indent=0, sort_keys=True)
    with open(os.path.join(a.out, 'lang.json'), 'w') as f:
        json.dump(lang, f, indent=0, sort_keys=True)
    with open(os.path.join(a.out, 'textures.txt'), 'w') as f:
        f.write('\n'.join(sorted(textures)))

    cells = ''.join(
        f'<div class=t data-k="{html.escape(k)}" data-c="{colors[k]}"><span style="background:{colors[k]}"></span>{html.escape(k)}</div>'
        for k in sorted(colors))
    with open(os.path.join(a.out, 'index.html'), 'w') as f:
        f.write('<!DOCTYPE html><meta charset=utf-8><title>GTNH block colours</title>'
                '<style>body{font:12px sans-serif;background:#222;color:#ddd}'
                '.t{display:inline-block;width:220px;margin:3px;vertical-align:top;word-break:break-all;cursor:pointer}'
                '.t span{display:inline-block;width:14px;height:14px;margin-right:4px;vertical-align:middle}'
                'input{width:340px;padding:6px}</style><input id=q placeholder="filter, e.g. bronze casing or thaum"><p>Click = copy key.</p><div id=g>'
                + cells + '</div><script>q.oninput=()=>{const w=q.value.toLowerCase().split(/\\s+/);for(const d of g.children)'
                'd.style.display=w.every(x=>d.dataset.k.toLowerCase().includes(x))?"":"none"};'
                'g.onclick=e=>{const d=e.target.closest(".t");if(d)navigator.clipboard.writeText(d.dataset.k)}</script>')

    print(f'wrote {len(colors)} colours, {len(blocks)} registry blocks, {len(lang)} lang entries -> {a.out}')

if __name__ == '__main__':
    main()
