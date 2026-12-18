#!/usr/bin/env node
/* Forge Multipart export/material regression validator.
   Loads the inline core, stair generator and generate_v2.js, generates a few towers,
   builds the .schematic and checks that every micro cell is a savedMultipart tile with
   one size-4 mcr_cnr part per set mask bit, and that the BOM counts the matching
   ForgeMicroblock:microblock items instead of the old marker block.
   Usage: node validate_export.js [--quick] */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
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
vm.runInContext(fs.readFileSync(path.join(dir, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(dir, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'generate_v2.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.generate !== 'function') { console.error('TowerGen.generate missing'); process.exit(2); }

const quick = process.argv.includes('--quick');
const cases = quick ? [{ seed: 2929 }] : [
  { seed: 2929 },
  { seed: 1 },
  { seed: 7, wallNoise: 2, stairWidth: 3 },
  { seed: 42, wallNoise: 1, stairWidth: 1, stairGap: 2 }
];
const pal = T.presetPalette('themed');
const microSlot = T.SLOT_INDEX.micro;
const stairSlot = T.SLOT_INDEX.stairFull;
const cableSlot = T.SLOT_INDEX.cableMarker;
const stair = pal[stairSlot - 1];
const matKey = stair.name + ((stair.meta | 0) > 0 ? '_' + (stair.meta | 0) : '');
const microItemKey = 'ForgeMicroblock:microblock@516#' + matKey;
const markerKey = 'minecraft:stained_glass@2';

function cornerIndex(bit) {
  return ((bit & 1) ? 4 : 0) | ((bit & 2) ? 1 : 0) | ((bit & 4) ? 2 : 0);
}
function popcount(mask) { let n = 0; while (mask) { n += mask & 1; mask >>= 1; } return n; }
function idAt(root, i) {
  let id = root.Blocks[i] & 255;
  if (root.AddBlocks) id |= ((i & 1) ? (root.AddBlocks[i >> 1] & 15) : ((root.AddBlocks[i >> 1] >> 4) & 15)) << 8;
  return id;
}

let failures = 0;
const fail = (c, msg) => { failures++; console.error(`FAIL seed=${c.seed}: ${msg}`); };
console.log(`micro material ${matKey}; item ${microItemKey}; cases ${cases.length}`);

for (const c of cases) {
  const P = Object.assign({}, T.DEFAULT_PARAMS, c);
  let res, build, root;
  try {
    res = T.generate(P);
    build = T.buildSchematic(res, pal);
    root = T.parseNBT(build.nbt);
  } catch (e) {
    fail(c, 'exception: ' + e.stack);
    continue;
  }

  const tiles = new Map();
  for (const t of (root.TileEntities || [])) tiles.set(t.x + ',' + t.y + ',' + t.z, t);
  let microCells = 0, microParts = 0, fullMasks = 0, cableCells = 0;
  const W = res.W, H = res.H, L = res.L;
  for (let i = 0; i < res.vox.length; i++) {
    const slot = res.vox[i];
    if (!slot) continue;
    const x = i % W, z = Math.floor(i / W) % L, y = Math.floor(i / (W * L));
    const key = x + ',' + y + ',' + z;
    if (slot === cableSlot) cableCells++;
    if (slot !== microSlot) continue;
    const mask = res.met[i] & 255;
    if (!mask) continue; // generator should not emit this, but it is air on export
    microCells++;

    if (mask === 0xFF && stairSlot) {
      fullMasks++;
      const name = Object.keys(build.ids).find(k => build.ids[k] === idAt(root, i));
      if (name !== stair.name) fail(c, `all-corners cell ${key} exported as ${name}, expected ${stair.name}`);
      if (tiles.has(key)) fail(c, `all-corners cell ${key} still has a multipart tile`);
      continue;
    }

    const tile = tiles.get(key);
    if (!tile || tile.id !== 'savedMultipart') { fail(c, `missing savedMultipart at ${key}`); continue; }
    const bits = [];
    for (let b = 0; b < 8; b++) if (mask & (1 << b)) bits.push(b);
    if (tile.parts.length !== bits.length) { fail(c, `part count at ${key}: ${tile.parts.length} != ${bits.length}`); continue; }
    for (let n = 0; n < bits.length; n++) {
      const p = tile.parts[n], shape = (4 << 4) | cornerIndex(bits[n]);
      if (p.id !== 'mcr_cnr') fail(c, `part ${n} at ${key} id ${p.id}`);
      if (p.shape !== shape) fail(c, `part ${n} at ${key} shape ${p.shape} != ${shape}`);
      if (p.material !== matKey) fail(c, `part ${n} at ${key} material ${p.material} != ${matKey}`);
    }
    microParts += bits.length;
  }

  const bomMicro = build.bom[microItemKey] || 0;
  if (bomMicro !== microParts) fail(c, `BOM micro ${bomMicro} != parts ${microParts}`);
  const bomMarker = build.bom[markerKey] || 0;
  if (bomMarker !== cableCells) fail(c, `BOM ${markerKey} ${bomMarker} != cableMarker cells ${cableCells}`);
  const expectedTiles = microCells - fullMasks;
  if ((root.TileEntities || []).length !== expectedTiles) {
    fail(c, `TileEntities ${(root.TileEntities || []).length} != ${expectedTiles}`);
  }
  console.log(`  seed ${c.seed}: ${W}x${H}x${L}, micro cells ${microCells}, parts ${microParts}, tiles ${(root.TileEntities || []).length}, cable markers ${cableCells}, all-corner cells ${fullMasks}`);
}

/* Mixed per-corner materials: palette slot, Ztones object, full-block collapse and mixed 0xFF. */
(function mixedMaterialTest() {
  const W = 4, H = 1, L = 1, res = { W, H, L, vox: new Uint8Array(W * H * L), met: new Uint8Array(W * H * L) };
  const put = (x, mask) => { const i = x; res.vox[i] = T.SLOT_INDEX.micro; res.met[i] = mask; };
  put(0, 0b00000101); // corners 0 and 2
  T.setMicroMaterial(res, 0, 0, 0, 0, { name: 'Ztones:tile.agonBlock', meta: 3 });
  T.setMicroMaterial(res, 0, 0, 0, 2, T.SLOT_INDEX.bark);
  put(1, 0xFF);
  for (let b = 0; b < 8; b++) T.setMicroMaterial(res, 1, 0, 0, b, { name: 'Ztones:tile.agonBlock', meta: 4 });
  put(2, 0xFF);
  for (let b = 0; b < 8; b++) T.setMicroMaterial(res, 2, 0, 0, b, { name: 'Ztones:tile.agonBlock', meta: 4 });
  T.setMicroMaterial(res, 2, 0, 0, 7, { name: 'Ztones:tile.bittBlock', meta: 1 });

  const build = T.buildSchematic(res, pal);
  const root = T.parseNBT(build.nbt);
  const tiles = new Map((root.TileEntities || []).map(t => [t.x + ',' + t.y + ',' + t.z, t]));
  const barkKey = T.microMaterialKeyOf(T.SLOT_INDEX.bark, pal);

  const t0 = tiles.get('0,0,0');
  if (!t0 || t0.parts.length !== 2) fail('mixed', 'cell 0 tile/parts wrong: ' + JSON.stringify(t0));
  else {
    if (t0.parts[0].material !== 'Ztones:tile.agonBlock_3') fail('mixed', 'cell 0 part 0 material ' + t0.parts[0].material);
    if (t0.parts[1].material !== barkKey) fail('mixed', 'cell 0 part 1 material ' + t0.parts[1].material);
  }
  if ((build.bom['ForgeMicroblock:microblock@516#Ztones:tile.agonBlock_3'] || 0) !== 1) fail('mixed', 'BOM Ztones corner');
  if ((build.bom['ForgeMicroblock:microblock@516#' + barkKey] || 0) !== 1) fail('mixed', 'BOM bark corner');

  if (tiles.has('1,0,0')) fail('mixed', 'all-same 0xFF still has a tile');
  const block1 = Object.keys(build.ids).find(k => build.ids[k] === idAt(root, 1));
  if (block1 !== 'Ztones:tile.agonBlock') fail('mixed', 'all-same 0xFF block ' + block1);
  if ((root.Data[1] & 15) !== 4) fail('mixed', 'all-same 0xFF data ' + root.Data[1]);
  if ((build.bom['Ztones:tile.agonBlock@4'] || 0) !== 1) fail('mixed', 'BOM full Ztones block');

  const t2 = tiles.get('2,0,0');
  if (!t2 || t2.parts.length !== 8) fail('mixed', 'mixed 0xFF parts ' + (t2 ? t2.parts.length : 'none'));
  else {
    const nAgon = t2.parts.filter(p => p.material === 'Ztones:tile.agonBlock_4').length;
    const nBitt = t2.parts.filter(p => p.material === 'Ztones:tile.bittBlock_1').length;
    if (nAgon !== 7 || nBitt !== 1) fail('mixed', `mixed 0xFF materials ${nAgon}/${nBitt}`);
  }
  if ((build.bom['ForgeMicroblock:microblock@516#Ztones:tile.bittBlock_1'] || 0) !== 1) fail('mixed', 'BOM bitt corner');
  if (tiles.size !== 2) fail('mixed', 'mixed tile count ' + tiles.size);
  console.log(`  mixed: tiles ${tiles.size}, cell0 parts ${t0 ? t0.parts.length : 0}, cell2 parts ${t2 ? t2.parts.length : 0}`);
})();

if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
console.log('OK');
