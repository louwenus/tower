#!/usr/bin/env python3
"""Build gtnh_blocks.js: a searchable, categorised block library for the palette UI.

Sources: gtnh_data/blocks.json (registry names + metas), gtnh_data/lang.json
(display names), gtnh_data/colors.json (texture colours) and the curated
gtnh_palette.js entries (which include blocks missing from BlockDefaults.cfg).
"""
import json, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
blocks = json.load(open(os.path.join(ROOT, 'gtnh_data', 'blocks.json')))
lang = json.load(open(os.path.join(ROOT, 'gtnh_data', 'lang.json')))
colors = json.load(open(os.path.join(ROOT, 'gtnh_data', 'colors.json')))

def display_name(reg):
    un = reg.split(':')[-1]
    for key in (f'tile.{un}.name', f'tile.{un}.0.name'):
        if key in lang: return lang[key]
    for m in range(16):
        for key in (f'gt.{un}.{m}.name', f'tile.{un}.{m}.name'):
            if key in lang: return lang[key]
    return ''

def find_color(reg, tex=None):
    if tex and tex in colors: return colors[tex]
    un = reg.split(':')[-1]
    domain = reg.split(':')[0].lower()
    for key in (f'{domain}:{un}', f'{domain}:{un}_side', f'{domain}:{un}_top',
                f'{domain}:{un}_front', f'{domain}:{un.lower()}'):
        if key in colors: return colors[key]
    return ''

def category(reg, disp):
    s = (reg + ' ' + disp).lower()
    if re.search(r'thaum|botania|witchery|bloodmagic|arsmagica|magic|arcane|rune|mana|essentia|eldritch|silverwood|greatwood|transwood|timewood|sortingwood|minewood', s):
        return 'Magic'
    if re.search(r'gregtech|ic2|buildcraft|railcraft|forestry|thermal|enderio|appliedenergistics|mekanism|industrial|machine|casing|pipe|wire|cable|gear|circuit|metal|iron|gold|copper|tin|bronze|steel|aluminium|aluminum|titanium|tungsten|lead|silver|nickel|platinum|uranium|thorium|naquadah|openblocks', s):
        return 'Metal / tech'
    if re.search(r'log|wood|plank|leaves|sapling|tree|forest|nature|plant|flower|grass|dirt|sand|clay|mud|moss|vine|root|bamboo|cactus|mushroom|fungus|biome', s):
        return 'Natural / wood'
    if re.search(r'stone|brick|cobble|marble|granite|basalt|slate|quartz|sandstone|terracotta|concrete|paving|tile|rock|ore', s):
        return 'Stone / terrain'
    if re.search(r'glass|lamp|light|glow|torch|candle|lantern|neon', s):
        return 'Glass / light'
    return 'Other'

entries = {}
for reg, info in blocks.items():
    disp = info.get('name') or display_name(reg)
    entries[reg] = [reg, disp, category(reg, disp), '', find_color(reg)]

# curated palette entries (TwilightForest / Thaumcraft / OpenBlocks etc.)
text = open(os.path.join(ROOT, 'gtnh_palette.js')).read()
for m in re.finditer(r'^\s*([A-Za-z0-9_]+):\s*\[\s*"([^"]+)",\s*(\d+),\s*"#[0-9a-fA-F]{6}",\s*"([^"]+)",\s*"([^"]*)"', text, re.M):
    key, reg, meta, tex, note = m.groups()
    disp = note or display_name(reg) or reg
    col = find_color(reg, tex)
    entries[reg] = [reg, disp, category(reg, disp), tex, col]

out = 'window.GTNH_BLOCKS = ' + json.dumps(list(entries.values()), separators=(',', ':')) + ';\n'
open(os.path.join(ROOT, 'gtnh_blocks.js'), 'w').write(out)
print('wrote gtnh_blocks.js with', len(entries), 'blocks')
