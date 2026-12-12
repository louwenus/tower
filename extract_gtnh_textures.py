#!/usr/bin/env python3
"""Extract only the curated GTNH textures used by gtnh_palette.js.

The full 24k-texture dump is available with `extract_gtnh.py --png`; this script keeps
the repository small by pulling just the themed palette textures into
`gtnh_data/textures/<domain>/<path>.png`.
"""
import os, re, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
INSTANCE = '/home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft'
VANILLA = '/home/mwa/.local/share/PrismLauncher/libraries/com/mojang/minecraft/1.7.10/minecraft-1.7.10-client.jar'
OUT = os.path.join(ROOT, 'gtnh_data', 'textures')

# texture keys are the 4th quoted string in each gtnh_palette.js map entry
text = open(os.path.join(ROOT, 'gtnh_palette.js')).read()
keys = set(re.findall(r'\[\s*"[^"]+",\s*\d+,\s*"#[0-9a-fA-F]{6}",\s*"([^"]+)"', text))
print('wanted', len(keys), 'textures')

jars = [VANILLA]
mods = os.path.join(INSTANCE, 'mods')
jars += [os.path.join(mods, f) for f in sorted(os.listdir(mods)) if f.lower().endswith(('.jar', '.zip'))]
found = set()
for jar in jars:
    try:
        z = zipfile.ZipFile(jar)
    except Exception:
        continue
    for name in z.namelist():
        m = re.match(r'assets/([^/]+)/textures/blocks/(.+)\.png$', name, re.I)
        if not m:
            continue
        key = f'{m.group(1)}:{m.group(2)}'
        if key not in keys or key in found:
            continue
        dst = os.path.join(OUT, m.group(1), m.group(2) + '.png')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(z.read(name))
        found.add(key)
print('extracted', len(found), 'of', len(keys), '->', OUT)
missing = sorted(keys - found)
if missing:
    print('missing:', ', '.join(missing))
