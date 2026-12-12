#!/usr/bin/env python3
"""Embed the palette textures as data URLs in gtnh_textures.js.

WebGL cannot reliably upload file:// images (they taint the texture), so the 3D
viewer needs same-origin data URLs. Only the textures referenced by the palette
presets are embedded; the block library thumbnails can still use file paths.
"""
import base64, json, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
html = open(os.path.join(ROOT, 'view.html')).read()
v2 = open(os.path.join(ROOT, 'generate_v2.js')).read()
pal = open(os.path.join(ROOT, 'gtnh_palette.js')).read()

keys = set()
# core SLOTS v arrays: v:['name', meta, '#color', 'tex']
for src in (html, v2):
    for m in re.finditer(r"v:\s*\[\s*'[^']*'\s*,\s*[^,]+,\s*'#[0-9a-fA-F]+'\s*,\s*'([^']+)'", src):
        keys.add(m.group(1))
# themed palette t arrays: ["name", meta, "#color", "tex", "note"]
for m in re.finditer(r'\[\s*"[^"]+"\s*,\s*\d+\s*,\s*"#[0-9a-fA-F]{6}"\s*,\s*"([^"]+)"', pal):
    keys.add(m.group(1))

out = {}
for key in sorted(keys):
    if ':' not in key: continue
    domain, path = key.split(':', 1)
    fn = os.path.join(ROOT, 'gtnh_data', 'textures', domain, path + '.png')
    if not os.path.exists(fn): continue
    out[key] = 'data:image/png;base64,' + base64.b64encode(open(fn, 'rb').read()).decode()

with open(os.path.join(ROOT, 'gtnh_textures.js'), 'w') as f:
    f.write('window.GTNH_TEXTURES = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print('wrote gtnh_textures.js with', len(out), 'embedded textures')
