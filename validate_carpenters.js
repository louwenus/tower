#!/usr/bin/env node
/* Carpenter's Blocks hatch/door export regression validator.
   Loads the inline TowerGen core, builds a synthetic schematic containing a
   hatch and a two-cell door, parses the NBT and checks the block ids/metas,
   TileEntityCarpentersBlock data, cbAttrList skin and BOM material counts.
   Also writes /tmp/opencode/test_carpenters.schematic for the ScreenshotJob. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), zlib = require('zlib');
const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
if (!core) { console.error('Could not find the inline TowerGen core in view.html'); process.exit(2); }
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(dir, 'gtnh_ids.js'), 'utf8'), sandbox, { filename: 'gtnh_ids.js' });
const T = sandbox.TowerGen;
const pal = T.presetPalette('themed');

let failures = 0;
function fail(msg) { failures++; console.error('FAIL: ' + msg); }
function eq(actual, expected, msg) { if (actual !== expected) fail(`${msg}: ${actual} != ${expected}`); }
function ok(value, msg) { if (!value) fail(msg); }
function idAt(root, i) {
  let id = root.Blocks[i] & 255;
  if (root.AddBlocks) id |= ((i & 1) ? (root.AddBlocks[i >> 1] & 15) : ((root.AddBlocks[i >> 1] >> 4) & 15)) << 8;
  return id;
}
function cell(res, x, y, z) { return (y * res.L + z) * res.W + x; }
function tileAt(root, x, y, z) {
  return (root.TileEntities || []).find(t => t.x === x && t.y === y && t.z === z);
}
function attr(tile, id) { return (tile.cbAttrList || []).find(a => a.cbAttribute === id); }

const W = 7, H = 5, L = 7;
const res = { W, H, L, vox: new Uint8Array(W * H * L), met: new Uint8Array(W * H * L).fill(255) };
const put = (x, y, z, slot, meta) => { const i = cell(res, x, y, z); res.vox[i] = slot; res.met[i] = meta == null ? 0 : meta; };
const platform = T.SLOT_INDEX.mesaB;
for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) put(x, 0, z, platform, 0);
/* A small wall gives the door something to stand against and the camera a
   readable silhouette. */
for (let y = 1; y <= 3; y++) for (let x = 3; x <= 5; x++) put(x, y, 1, platform, 0);

/* 1. Plain floor hatch: closed, low, north, solid panel, dark-oak skin. */
T.setCarpenterHatch(res, 2, 1, 2, {
  material: { name: 'minecraft:planks', meta: 5 },
  facing: 'north', type: 'panel', open: false, high: false
});
/* 2. A second hatch exercising every orientation/type bit. */
T.setCarpenterHatch(res, 1, 1, 2, {
  material: { name: 'minecraft:planks', meta: 5 },
  facing: 'east', type: 'window', open: true, high: true, rigid: true
});
/* 3. Door: bottom at y=1, top at y=2, facing south, right-hand hinge. */
T.setCarpenterDoor(res, 4, 1, 2, {
  material: { name: 'minecraft:planks', meta: 5 },
  facing: 'south', hinge: 'right', type: 'panels', open: false
});

const build = T.buildSchematic(res, pal);
const root = T.parseNBT(build.nbt);

/* -- plain hatch -- */
const hi = cell(res, 2, 1, 2);
eq(idAt(root, hi), 3114, 'hatch block id');
eq(root.Data[hi], 0, 'hatch block meta');
const ht = tileAt(root, 2, 1, 2);
ok(ht, 'plain hatch tile missing');
if (ht) {
  eq(ht.id, 'TileEntityCarpentersBlock', 'hatch tile id');
  eq(ht.cbMetadata, 4, 'hatch cbMetadata (panel, low, closed, north)');
  const a = attr(ht, 6);
  ok(a, 'hatch base cover attribute missing');
  if (a) { eq(a.id, 'minecraft:planks', 'hatch cover item'); eq(a.Damage, 5, 'hatch cover damage'); eq(a.Count, 1, 'hatch cover count'); eq(a.cbUniqueId, 'minecraft:planks', 'hatch cbUniqueId'); }
  for (let i = 0; i < 7; i++) eq(ht['cbChiselDesign_' + i], '', `hatch chisel ${i}`);
}

/* -- orientation/type hatch -- */
const h2i = cell(res, 1, 1, 2);
eq(idAt(root, h2i), 3114, 'oriented hatch block id');
eq(root.Data[h2i], 3 | 8, 'oriented hatch block meta (east, high)');
const h2 = tileAt(root, 1, 1, 2);
ok(h2, 'oriented hatch tile missing');
if (h2) eq(h2.cbMetadata, 1 | 8 | 16 | (3 << 5) | 128, 'oriented hatch cbMetadata');

/* -- door -- */
const di = cell(res, 4, 1, 2), ti = cell(res, 4, 2, 2);
eq(idAt(root, di), 3110, 'door bottom block id');
eq(idAt(root, ti), 3110, 'door top block id');
eq(root.Data[di], 0, 'door bottom meta');
eq(root.Data[ti], 0, 'door top meta');
const db = tileAt(root, 4, 1, 2), dt = tileAt(root, 4, 2, 2);
ok(db, 'door bottom tile missing'); ok(dt, 'door top tile missing');
if (db) eq(db.cbMetadata, 2 | (1 << 3) | (1 << 4), 'door bottom cbMetadata (panels, right, south, bottom)');
if (dt) eq(dt.cbMetadata, 2 | (1 << 3) | (1 << 4) | 128, 'door top cbMetadata (panels, right, south, top)');
if (db) { const a = attr(db, 6); ok(a, 'door bottom cover missing'); if (a) eq(a.Damage, 5, 'door bottom cover damage'); }
if (dt) { const a = attr(dt, 6); ok(a, 'door top cover missing'); if (a) eq(a.Damage, 5, 'door top cover damage'); }

/* -- BOM: one door item, one hatch item, three cover items -- */
eq(build.bom['CarpentersBlocks:blockCarpentersHatch@0'] || 0, 2, 'BOM hatch item count');
eq(build.bom['CarpentersBlocks:itemCarpentersDoor@0'] || 0, 1, 'BOM door item count');
eq(build.bom['minecraft:planks@5'] || 0, 4, 'BOM dark-oak cover count');

/* -- clearing a door removes both cells -- */
T.clearCarpenter(res, 4, 1, 2);
ok(!res.tileEntities.has(cell(res, 4, 1, 2)), 'door bottom not cleared');
ok(!res.tileEntities.has(cell(res, 4, 2, 2)), 'door top not cleared');

/* -- ids / mapping -- */
eq(build.ids['CarpentersBlocks:blockCarpentersHatch'], 3114, 'mapping hatch id');
eq(build.ids['CarpentersBlocks:blockCarpentersDoor'], 3110, 'mapping door id');

/* -- write a visual test schematic (gzipped NBT, the normal .schematic form) -- */
fs.writeFileSync('/tmp/opencode/test_carpenters.schematic', zlib.gzipSync(build.nbt));
console.log(`tiles ${root.TileEntities.length}; BOM ${JSON.stringify(build.bom)}; wrote /tmp/opencode/test_carpenters.schematic (${build.nbt.length} bytes NBT)`);

if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
console.log('OK');
