#!/usr/bin/env node
/* GT pipe export regression: gtnh_pipes.js -> setGtPipe -> buildSchematic.
   Checks the block meta (getTileEntityBaseType), the BaseMetaPipeEntity NBT keys
   (mID/mConnections/mWorks/mColor and fluid extras), symmetric side bits, BOM and
   the connection-side mapping. Usage: node validate_pipes.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), zlib = require('zlib');
const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
if (!core) { console.error('Could not find the inline TowerGen core in view.html'); process.exit(2); }
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.document = undefined;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(dir, 'gtnh_ids.js'), 'utf8'), sandbox, { filename: 'gtnh_ids.js' });
if (!fs.existsSync(path.join(dir, 'gtnh_pipes.js'))) {
  console.log('SKIP: gtnh_pipes.js missing (run process_gtnh_dump.py first)');
  process.exit(0);
}
vm.runInContext(fs.readFileSync(path.join(dir, 'gtnh_pipes.js'), 'utf8'), sandbox, { filename: 'gtnh_pipes.js' });
const T = sandbox.TowerGen;
const P = sandbox.GTNH_PIPES;
let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.log('FAIL ' + msg); } };

check(!!P && P.pipes.length > 1000, 'pipe registry loaded');
check(P.teId === 'BaseMetaPipeEntity', 'tile entity id is BaseMetaPipeEntity');
check(P.connectionBits.EAST === 32 && P.connectionBits.WEST === 16, 'ForgeDirection bit mapping');

const fluid = P.pipes.find(p => p.kind === 'fluid' && p.material === 'Copper' && p.size === 'small') || P.pipes.find(p => p.kind === 'fluid');
const item = P.pipes.find(p => p.kind === 'item') || fluid;
check(fluid.blockMeta >= 4 && fluid.blockMeta <= 11, 'fluid block meta is a pipe base type');
check(item.blockMeta >= 4 && item.blockMeta <= 11, 'item block meta is a pipe base type');
check(fluid.itemDamage === fluid.id, 'item damage equals meta tile id');

const W = 6, H = 4, L = 4;
const res = { W, H, L, vox: new Uint8Array(W * H * L), met: new Uint8Array(W * H * L).fill(255) };
const pal = T.SLOTS.map(s => ({ name: 'minecraft:air', meta: 0, kind: 'block' }));
pal[T.SLOT_INDEX.gtPipe - 1] = { name: fluid.block, meta: fluid.blockMeta, kind: 'block' };
// L-shaped run: x=1,2,3 at y=1,z=1 then up at x=3.
const cells = [[1, 1, 1], [2, 1, 1], [3, 1, 1], [3, 2, 1]];
for (const [x, y, z] of cells) T.setGtPipe(res, x, y, z, fluid.id);
const out = T.buildSchematic(res, pal);
const root = T.parseNBT(out.nbt);
const tiles = (root.TileEntities || []).filter(t => t.id === 'BaseMetaPipeEntity');
check(tiles.length === cells.length, 'one pipe tile per cell');
const idx = (x, y, z) => (y * L + z) * W + x;
for (const [x, y, z] of cells) {
  const i = idx(x, y, z);
  check((root.Blocks[i] & 255) === (out.ids[fluid.block] & 255), 'block id at ' + x + ',' + y + ',' + z);
  check(root.Data[i] === (fluid.blockMeta & 15), 'block meta at ' + x + ',' + y + ',' + z + ' = ' + root.Data[i]);
  const t = tiles.find(t => t.x === x && t.y === y && t.z === z);
  check(!!t, 'tile at ' + x + ',' + y + ',' + z);
  if (!t) continue;
  check(t.mID === fluid.id, 'mID at ' + x + ',' + y + ',' + z);
  check(t.mWorks === 0, 'mWorks false (working enabled) at ' + x + ',' + y + ',' + z);
  check((t.mConnections & ~63) === 0, 'connections are 6-bit at ' + x + ',' + y + ',' + z);
  if (fluid.kind === 'fluid') {
    check('mDisableInput' in t && 'mLastReceivedFrom' in t, 'fluid extra NBT keys at ' + x + ',' + y + ',' + z);
  }
}
const tile = (x, y, z) => tiles.find(t => t.x === x && t.y === y && t.z === z);
check((tile(1, 1, 1).mConnections & P.connectionBits.EAST) !== 0, 'west end connects east');
check((tile(2, 1, 1).mConnections & P.connectionBits.WEST) !== 0, 'middle connects west');
check((tile(2, 1, 1).mConnections & P.connectionBits.EAST) !== 0, 'middle connects east');
check((tile(3, 1, 1).mConnections & P.connectionBits.UP) !== 0, 'corner connects up');
check((tile(3, 2, 1).mConnections & P.connectionBits.DOWN) !== 0, 'top connects down');
check((tile(1, 1, 1).mConnections & P.connectionBits.WEST) === 0, 'west end is open');
const pipeKey = fluid.block + '@' + fluid.id;
check(out.bom[pipeKey] === cells.length, 'BOM counts pipe item id ' + pipeKey);

// Explicit facing wins and auto stays off for that cell.
const res2 = { W: 3, H: 3, L: 3, vox: new Uint8Array(27), met: new Uint8Array(27).fill(255) };
T.setGtPipe(res2, 0, 1, 0, fluid.id, { facing: 'north' });
T.setGtPipe(res2, 1, 1, 0, fluid.id, { facing: 'east' });
const out2 = T.buildSchematic(res2, pal);
const root2 = T.parseNBT(out2.nbt);
const t2 = (x, y, z) => (root2.TileEntities || []).find(t => t.x === x && t.y === y && t.z === z);
check(t2(0, 1, 0).mConnections === P.connectionBits.NORTH, 'explicit north facing');
check(t2(1, 1, 0).mConnections === P.connectionBits.EAST, 'explicit east facing (no auto connection to neighbour)');

// gzip roundtrip as written by the room exporter
const gz = zlib.gzipSync(Buffer.from(out.nbt));
check(T.parseNBT(new Uint8Array(zlib.gunzipSync(gz))).TileEntities.length === cells.length, 'gzip roundtrip');

console.log((failures ? 'FAIL ' : 'OK ') + 'GT pipes: ' + P.pipes.length + ' definitions, ' +
  'fluid=' + P.pipes.filter(p => p.kind === 'fluid').length + ' item=' + P.pipes.filter(p => p.kind === 'item').length +
  ' cable=' + P.pipes.filter(p => p.kind === 'cable').length + ' other=' + P.pipes.filter(p => !['fluid', 'item', 'cable'].includes(p.kind)).length +
  '; test run ' + cells.length + ' tiles, failures=' + failures);
process.exitCode = failures ? 1 : 0;
