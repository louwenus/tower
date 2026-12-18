#!/usr/bin/env python3
"""Turn dumps/gtnh_block_dump.json into the static files the viewer needs.

Outputs:
  gtnh_data/block_dump_processed.json  full per-meta data
  gtnh_ids.js                          registry name -> real numeric block id
  gtnh_meta.js                         registry -> per-meta icons/colors/shapes/id
  gtnh_blocks.js                       searchable library entries (one per distinct meta)
  gtnh_textures.js                     data-URL icons for the palette + library
  gtnh_data/textures/...               extracted icon PNGs

The dump is produced by gtnh_dumper/ (a tiny Forge mod) after the GTNH client
has loaded its texture atlas.
"""
import base64, hashlib, io, json, os, re, zipfile
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
INSTANCE = '/home/mwa/.local/share/PrismLauncher/instances/GTNH.2.9.2/.minecraft'
VANILLA = '/home/mwa/.local/share/PrismLauncher/libraries/com/mojang/minecraft/1.7.10/minecraft-1.7.10-client.jar'
DUMP = os.path.join(ROOT, 'gtnh_data', 'gtnh_block_dump.json')
if not os.path.exists(DUMP):
    DUMP = os.path.join(INSTANCE, 'dumps', 'gtnh_block_dump.json')
OUT_DATA = os.path.join(ROOT, 'gtnh_data')

def log(*a): print(*a, flush=True)

def color_hex(v):
    if not isinstance(v, int): return ''
    return '#%06x' % (v & 0xFFFFFF)

def shape_override(cls, shape):
    """The dumper only sees bounds, not every block class. Fill in the common
    non-cube classes that report a full cube through getBlockBounds()."""
    s = (cls or '').lower()
    if shape == 'cube':
        if 'trapdoor' in s or 'door' in s: return 'thin'
        if 'snow' in s or 'carpet' in s: return 'flat'
        if 'pane' in s: return 'pane'
        if 'fencegate' in s: return 'fence_gate'
        if 'fence' in s or 'wall' in s: return 'fence'
        if 'ladder' in s: return 'thin'
        if 'vine' in s: return 'vine'
    return shape

def category(reg, disp):
    s = (reg + ' ' + (disp or '')).lower()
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

def build_index():
    mods = os.path.join(INSTANCE, 'mods')
    packs = os.path.join(INSTANCE, 'resourcepacks')
    jars = [VANILLA]
    jars += [os.path.join(mods, f) for f in sorted(os.listdir(mods)) if f.lower().endswith(('.jar', '.zip'))]
    jars += [os.path.join(packs, f) for f in sorted(os.listdir(packs)) if f.lower().endswith(('.jar', '.zip'))] if os.path.isdir(packs) else []
    index, index_ci = {}, {}
    for jar in jars:
        try:
            z = zipfile.ZipFile(jar)
        except Exception:
            continue
        for entry in z.namelist():
            m = re.match(r'assets/([^/]+)/textures/(blocks|items)/(.+)\.png$', entry, re.I)
            if not m:
                continue
            domain, kind, path = m.group(1), m.group(2).lower(), m.group(3)
            rec = (domain, kind, path, jar, entry)       # later entries (resource packs) win
            index[(domain, kind, path)] = rec
            index_ci[(domain.lower(), kind, path.lower())] = rec
    return index, index_ci

def resolve_icon(name, index, index_ci):
    if not name:
        return None
    name = name.strip()
    if ':' in name:
        domain, path = name.split(':', 1)
    else:
        domain, path = 'minecraft', name
    path = path.replace('\\', '/').strip()
    path = re.sub(r'^textures/', '', path)
    path = re.sub(r'\.png$', '', path, flags=re.I)
    if path.lower() in ('missingno', 'missing', 'missing_texture'):
        return None
    if path.startswith('items/'):
        kind, p = 'items', path[6:]
        cands = [(kind, p)]
    else:
        path = re.sub(r'^blocks/', '', path)
        cands = [('blocks', path), ('items', path), ('blocks', path.split('/')[-1])]
    for kind, p in cands:
        rec = index.get((domain, kind, p)) or index_ci.get((domain.lower(), kind, p.lower()))
        if rec:
            adomain, akind, apath, jar, entry = rec
            key = f'{adomain}:{apath}' if akind == 'blocks' else f'{adomain}:items/{apath}'
            return key, (jar, entry)
    return None

def pipe_size(rec):
    """Friendly size key from the extracted thickness/amount, matching GT's own
    texture selection in MTEFluidPipe.getBaseTexture()."""
    t = float(rec.get('thickness') or 0)
    amount = int(rec.get('pipeAmount') or 1)
    if rec.get('kind') == 'fluid':
        if amount >= 9: return 'nonuple'
        if amount >= 4: return 'quadruple'
    if t < 0.124: return 'normal'
    if t < 0.374: return 'tiny'
    if t < 0.499: return 'small'
    if t < 0.749: return 'medium'
    if t < 0.874: return 'large'
    return 'huge'


PIPE_MECHANICS = {
    'storage': 'BaseMetaPipeEntity.mConnections is a byte bitmask using ForgeDirection.flag. '
               'The same value is saved in the tile NBT key mConnections (MTEFluidPipe/MTEItemPipe '
               're-save it when GT6 pipe mode is on).',
    'sideToSide': 'Two pipes connect only when one pipe class is an instance of the other '
                  '(fluid<->fluid, item<->item); a fluid pipe never connects to an item pipe. '
                  'connect() is symmetric and sets the bit on both tiles.',
    'colour': 'A coloured pipe connects only to a neighbour whose colourization is -1 '
              '(uncoloured) or equal to its own; an uncoloured pipe accepts any colour.',
    'cover': 'A side with a cover blocks the connection unless the cover allows input/output or '
             'alwaysLookConnected() is true. A cover on the clicked face also changes the face '
             'the wrench acts on.',
    'fluidMachine': 'MTEFluidPipe.canConnect accepts IFluidHandler neighbours with non-empty tank '
                    'info, CoverDrain, a Tinkers Construct faucet, a fluid regulator cover, or a '
                    'fluid translocator.',
    'itemMachine': 'MTEItemPipe.canConnect accepts GTUtility.isConnectableNonInventoryPipe, a GT '
                   'meta tile entity whose connectsToItemPipe(side) is true, or any '
                   'ItemUtil.getItemIO capability.',
    'gt6Update': 'gt6Pipe=true (GTNH default) makes mConnections authoritative across loads. A '
                 'neighbour block change schedules checkConnections(), which reconnects a missing '
                 'bit when the adjacent pipe can connect. Keep a side deliberately blocked by '
                 'placing the pipe first, letting neighbours settle, then wrenching that side.',
    'wrench': 'Normal wrench right-click on a pipe toggles the clicked side bit (MTEItemPipe and '
              'MTEFluidPipe). Sneak-wrench on a fluid pipe toggles mDisableInput for that side. '
              'The wrench side is determineWrenchingSide(clickedFace, hitX, hitY, hitZ), so click '
              'face centres.',
    'facing': 'Pipes have no mFacing. Their visual orientation and their schematic facing are '
              'entirely mConnections; do not write a separate rotation.',
}


def process_pipes(index, index_ci, icon_key, used_icons):
    """Read the optional GT pipe dump and turn it into gtnh_pipes.js.

    The pipe item is a normal gt.blockmachines item whose damage value is the meta
    tile entity id; the placed block metadata is getTileEntityBaseType() (4..11).
    """
    path = os.path.join(ROOT, 'gtnh_data', 'gtnh_pipe_dump.json')
    if not os.path.exists(path):
        alt = os.path.join(INSTANCE, 'dumps', 'gtnh_pipe_dump.json')
        if os.path.exists(alt): path = alt
        else:
            log('no gtnh_pipe_dump.json; skipping GT pipe map')
            return None
    raw = json.load(open(path))
    te_ids = raw.get('tileEntityIds') or {}
    te_id = te_ids.get('gregtech.api.metatileentity.BaseMetaPipeEntity')
    if not te_id:
        for cls, tid in te_ids.items():
            if cls.endswith('BaseMetaPipeEntity'):
                te_id = tid; break
    pipes, by_id = [], {}
    for rec in raw.get('pipes') or []:
        pid = rec.get('id', -1)
        if not isinstance(pid, int) or pid < 0:
            continue
        cls = rec.get('class') or ''
        name = rec.get('name') or ''
        kind = rec.get('kind') or 'pipe'
        # MetaPipeEntity also covers frame boxes and a few GT++/addon pipe
        # subclasses. Normalise by class/name and drop frames (not pipes).
        if 'Frame' in cls or 'Frame' in name:
            continue
        if 'FluidPipe' in cls or 'Fluid Pipe' in name:
            kind = 'fluid'
        elif 'ItemPipe' in cls or 'Item Pipe' in name:
            kind = 'item'
        elif 'Cable' in cls or 'Wire' in cls or ' Wire' in name or ' Cable' in name:
            kind = 'cable'
        elif 'Pipe' in cls or 'Pipe' in name:
            kind = 'pipe'
        else:
            continue
        icon = icon_key(rec.get('icon'))
        item_icon = icon_key(rec.get('itemIcon'))
        if icon: used_icons.add(icon)
        if item_icon: used_icons.add(item_icon)
        out = {
            'id': pid,
            'class': cls,
            'kind': kind,
            'name': rec.get('name'),
            'nameKey': rec.get('nameKey'),
            'display': rec.get('display') or rec.get('name'),
            'material': rec.get('material'),
            'color': rec.get('color'),
            'size': pipe_size(rec),
            'thickness': rec.get('thickness'),
            'capacity': rec.get('capacity'),
            'heatResistance': rec.get('heatResistance'),
            'pipeAmount': rec.get('pipeAmount'),
            'gasProof': rec.get('gasProof'),
            'stepSize': rec.get('stepSize'),
            'tickTime': rec.get('tickTime'),
            'block': rec.get('block') or 'gregtech:gt.blockmachines',
            'blockMeta': rec.get('blockMeta'),
            'itemDamage': rec.get('itemDamage', pid),
            'icon': icon,
            'itemIcon': item_icon,
        }
        by_id[str(pid)] = len(pipes)
        pipes.append(out)
    if not pipes:
        log('pipe dump had no MetaPipeEntity entries; skipping GT pipe map')
        return None
    block = next((p['block'] for p in pipes if p.get('block')), 'gregtech:gt.blockmachines')
    data = {
        'version': 1,
        'block': block,
        'teId': te_id,
        'gt6Pipe': raw.get('gt6Pipe'),
        'gt6Cable': raw.get('gt6Cable'),
        'connectionBits': raw.get('connectionBits') or {
            'DOWN': 1, 'UP': 2, 'NORTH': 4, 'SOUTH': 8, 'WEST': 16, 'EAST': 32},
        'connectionOrder': raw.get('connectionOrder') or [
            'DOWN', 'UP', 'NORTH', 'SOUTH', 'WEST', 'EAST'],
        'textureIndex': raw.get('textureIndex') or {},
        'mechanics': raw.get('mechanics') or PIPE_MECHANICS,
        'sampleNbt': raw.get('sampleNbt') or {},
        'pipes': pipes,
        'byId': by_id,
    }
    target = os.path.join(ROOT, 'gtnh_pipes.js')
    open(target, 'w').write('window.GTNH_PIPES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    log('pipes', len(pipes), 'fluid', sum(1 for p in pipes if p['kind'] == 'fluid'),
        'item', sum(1 for p in pipes if p['kind'] == 'item'),
        'other', sum(1 for p in pipes if p['kind'] not in ('fluid', 'item')))
    return data


def main():
    if not os.path.exists(DUMP):
        raise SystemExit('missing dump: ' + DUMP)
    raw = json.load(open(DUMP))
    index, index_ci = build_index()
    log('jar index', len(index), 'textures')

    resolved = {}
    def icon_key(name):
        if not name: return None
        if name in resolved: return resolved[name]
        r = resolve_icon(name, index, index_ci)
        if r is None:
            resolved[name] = None
            return None
        key, (jar, entry) = r
        resolved[name] = key
        # extract once
        dst = os.path.join(OUT_DATA, 'textures', key.split(':', 1)[0], key.split(':', 1)[1] + '.png')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if not os.path.exists(dst):
            with zipfile.ZipFile(jar) as z:
                open(dst, 'wb').write(z.read(entry))
        return key

    blocks = []
    ids = {}
    meta_map = {}
    library = []
    used_icons = set()

    for b in raw.get('blocks', []):
        reg = b.get('reg')
        if not reg: continue
        bid = b.get('id', -1)
        if isinstance(bid, int) and bid >= 0:
            ids[reg] = bid
        cls = b.get('class') or ''
        unloc = b.get('unloc') or reg
        bshape = shape_override(cls, b.get('shape') or 'cube')
        invisible = bshape == 'invisible' or 'barrier' in cls.lower()
        metas = []
        first = None
        for m in b.get('metas', []):
            meta = m.get('m', 0)
            if invisible:
                # Invisible barriers return a missing-texture icon (red no-entry
                # square); drop it so the library swatch cannot show a broken image.
                icons, item_icon = [None] * 6, None
            else:
                icons = [icon_key(x) for x in (m.get('icons') or [])]
                item_icon = icon_key(m.get('itemIcon'))
            chosen = None
            for idx in (2, 4, 5, 3, 1, 0):
                if idx < len(icons) and icons[idx]:
                    chosen = icons[idx]; break
            if not chosen: chosen = item_icon
            display = m.get('display') or (unloc if meta == 0 else f'{unloc} @{meta}')
            shape = shape_override(cls, m.get('shape') or bshape)
            col = color_hex(m.get('color', 0xFFFFFF))
            rec = {'m': meta, 'display': display, 'icon': chosen, 'itemIcon': item_icon,
                   'color': col, 'shape': shape, 'icons': icons}
            metas.append(rec)
            if first is None: first = rec
            if chosen: used_icons.add(chosen)
            if item_icon: used_icons.add(item_icon)
        if first is None:
            continue
        blocks.append({'reg': reg, 'id': bid, 'class': cls, 'unloc': unloc, 'shape': bshape,
                       'bounds': b.get('bounds'), 'metas': metas})
        meta_map[reg] = {
            'id': bid,
            'shape': bshape,
            'icons': [m['icon'] for m in metas],
            'colors': [m['color'] for m in metas],
            'shapes': [m['shape'] for m in metas],
            'displays': [m['display'] for m in metas],
        }
        # library entries: meta 0 plus every meta with a distinct display/icon/color/shape.
        # Some chisel/CTM blocks return the missing texture for meta 0; use the first
        # real icon as the visible stand-in so the library entry is not blank.
        fallback_icon = first['icon'] or next((x['icon'] for x in metas if x['icon']), None)
        seen = set()
        if reg == 'minecraft:air':
            continue
        for m in metas:
            key = (m['display'], m['icon'], m['color'], m['shape'])
            if m['m'] != 0 and key == (first['display'], first['icon'], first['color'], first['shape']):
                continue
            if key in seen: continue
            seen.add(key)
            library.append([reg, m['display'], category(reg, m['display']), (m['icon'] or fallback_icon) or '',
                            m['color'], bid, m['m'], m['shape']])

    os.makedirs(OUT_DATA, exist_ok=True)
    json.dump({'blocks': blocks}, open(os.path.join(OUT_DATA, 'block_dump_processed.json'), 'w'), separators=(',', ':'))
    open(os.path.join(ROOT, 'gtnh_ids.js'), 'w').write('window.GTNH_IDS = ' + json.dumps(ids, separators=(',', ':')) + ';\n')
    open(os.path.join(ROOT, 'gtnh_meta.js'), 'w').write('window.GTNH_META = ' + json.dumps(meta_map, separators=(',', ':')) + ';\n')
    open(os.path.join(ROOT, 'gtnh_blocks.js'), 'w').write('window.GTNH_BLOCKS = ' + json.dumps(library, separators=(',', ':')) + ';\n')
    log('blocks', len(blocks), 'ids', len(ids), 'library entries', len(library), 'icons used', len(used_icons))

    process_pipes(index, index_ci, icon_key, used_icons)

    # embed every icon used by the library, plus the palette texture keys already known.
    # Icons are cropped to their first animation frame, resized to 16x16 and
    # deduplicated by content, because the 3D view only needs a small nearest-filtered
    # texture and the raw set is ~19 MB of base64.
    keys = set(used_icons)
    for fn in ('view.html', 'generate_v2.js'):
        text = open(os.path.join(ROOT, fn)).read()
        for m in re.finditer(r"v:\s*\[\s*['\"]([^'\"]*)['\"]\s*,\s*[^,]+,\s*['\"]#[0-9a-fA-F]+['\"]\s*,\s*['\"]([^'\"]+)['\"]", text):
            keys.add(m.group(2))
    pal = open(os.path.join(ROOT, 'gtnh_palette.js')).read()
    for m in re.finditer(r'\[\s*["\']([^"\']+)["\']\s*,\s*\d+\s*,\s*["\']#[0-9a-fA-F]{6}["\']\s*,\s*["\']([^"\']+)["\']', pal):
        keys.add(m.group(2))

    def png16(fn):
        im = Image.open(fn).convert('RGBA')
        w, h = im.size
        if h > w and h % w == 0:
            im = im.crop((0, 0, w, w))          # first frame of an animated strip
        if im.size != (16, 16):
            im = im.resize((16, 16), Image.NEAREST)
        buf = io.BytesIO()
        im.save(buf, format='PNG', optimize=True)
        return buf.getvalue()

    by_hash, key_hash = {}, {}
    for key in sorted(keys):
        if not key or ':' not in key: continue
        domain, path = key.split(':', 1)
        fn = os.path.join(OUT_DATA, 'textures', domain, path + '.png')
        if not os.path.exists(fn): continue
        try:
            png = png16(fn)
        except Exception:
            continue
        h = hashlib.sha1(png).hexdigest()
        by_hash.setdefault(h, png)
        key_hash[key] = h
    hashes = list(by_hash)
    hindex = {h: i for i, h in enumerate(hashes)}
    data = ['data:image/png;base64,' + base64.b64encode(by_hash[h]).decode() for h in hashes]
    textures = {key: hindex[h] for key, h in key_hash.items()}
    out = ('window.GTNH_TEXTURE_DATA = ' + json.dumps(data, separators=(',', ':')) + ';\n'
           'window.GTNH_TEXTURES = ' + json.dumps(textures, separators=(',', ':')) + ';\n')
    open(os.path.join(ROOT, 'gtnh_textures.js'), 'w').write(out)
    log('embedded', len(textures), 'keys /', len(data), 'unique textures,', round(len(out) / 1e6, 2), 'MB')

if __name__ == '__main__':
    main()
