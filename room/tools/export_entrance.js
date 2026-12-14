#!/usr/bin/env node
/* One-off entrance hall exporter: proposal JSON (cells+micro in plan coords) -> .schematic reusing tower buildSchematic. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = '/home/mwa/code/tower';
const html = fs.readFileSync(path.join(ROOT, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.document = undefined;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_ids.js'), 'utf8'), sandbox, { filename: 'gtnh_ids.js' });
if (fs.existsSync(path.join(ROOT, 'gtnh_pipes.js')))
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_pipes.js'), 'utf8'), sandbox, { filename: 'gtnh_pipes.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'generate_v2.js' });
const T = sandbox.TowerGen;
const MICRO_SLOT = T.SLOT_INDEX.micro;
const faceMask = f => {
  if (!f) return 0x33;
  if (f.dy > 0) return 0xCC; if (f.dy < 0) return 0x33;
  if (f.up) return 0x33;
  if (f.dx > 0) return 0xAA; if (f.dx < 0) return 0x55;
  if (f.dz > 0) return 0xF0; return 0x0F;
};

function exportHall(propPath, outDir) {
  const prop = JSON.parse(fs.readFileSync(propPath, 'utf8'));
  const B = prop.bounds;
  const X0 = B.x0, Y0 = B.y0, Z0 = B.z0, W = B.x1 - B.x0 + 1, H = B.y1 - B.y0 + 1, L = B.z1 - B.z0 + 1;
  const idx = (x, y, z) => ((y - Y0) * L + (z - Z0)) * W + (x - X0);
  const cells = prop.cells || [], micros = prop.micro || [];
  const distinct = new Map();
  for (const b of cells) { const k = b.reg + '@' + b.meta; if (!distinct.has(k)) distinct.set(k, { name: b.reg, meta: b.meta, kind: 'block' }); }
  const pal = [];
  for (let i = 0; i < MICRO_SLOT - 1; i++) pal.push({ name: 'minecraft:air', meta: 0, kind: 'block' });
  pal.push({ name: 'ForgeMultipart:block', meta: 0, kind: 'micro' });
  const slotOf = new Map();
  for (const [k, e] of distinct) { slotOf.set(k, pal.length + 1); pal.push(e); }
  const vox = new Uint8Array(W * H * L), met = new Uint8Array(W * H * L).fill(255);
  const microMaterials = new Map(), microPartLists = new Map(), occupied = new Set();
  const res0 = { W, H, L, vox, met, microMaterials, microPartLists };
  const isDoor = b => /CarpentersDoor/.test(b.reg), isGarage = b => /GarageDoor/.test(b.reg), isHatch = b => /CarpentersHatch/.test(b.reg);
  const dirName = f => !f ? 'north' : (f.dx > 0 ? 'east' : f.dx < 0 ? 'west' : f.dz > 0 ? 'south' : 'north');
  // NEVER use a CarpentersBlocks block as its own cover material (recursive texture crashes the client).
  const cmat = b => {
    const m = b.material ? { name: b.material.reg || b.material.name, meta: b.material.meta | 0 } : { name: b.reg, meta: b.meta | 0 };
    if (/^CarpentersBlocks:/.test(m.name)) { console.warn('WARN carpenter cell without material at', b.x, b.y, b.z, '- falling back to Thaumium cover'); return { name: 'Thaumcraft:blockCosmeticSolid', meta: 4 }; }
    return m;
  };
  for (const b of cells) {
    const i = idx(b.x, b.y, b.z);
    if (isDoor(b) || isGarage(b) || isHatch(b)) continue;
    vox[i] = slotOf.get(b.reg + '@' + b.meta); occupied.add(i);
    if (b.pipe) {
      const pd = T.gtPipeDef(b.pipe.id) || b.pipe;
      if (!res0.tileEntities) res0.tileEntities = new Map();
      if (!res0.blockOverrides) res0.blockOverrides = new Map();
      res0.tileEntities.set(i, { id: (sandbox.GTNH_PIPES && sandbox.GTNH_PIPES.teId) || 'GT_BaseMetaPipeEntity', kind: 'gtpipe', block: b.reg, meta: b.meta & 15, pipeId: pd.id, pipeKind: pd.kind, display: pd.display || pd.name, connections: typeof b.pipe.connections === 'number' ? b.pipe.connections : null, autoConnections: typeof b.pipe.connections !== 'number', bomBlock: [[b.reg + '@' + pd.id, 1]] });
      res0.blockOverrides.set(i, { name: b.reg, meta: b.meta & 15 });
    }
  }
  const doorCols = new Map();
  for (const b of cells) {
    const sx = b.x - X0, sy = b.y - Y0, sz = b.z - Z0;
    if (isHatch(b)) { T.setCarpenterHatch(res0, sx, sy, sz, { material: cmat(b), type: 'panel', facing: dirName(b.facing), high: true }); occupied.add(idx(b.x, b.y, b.z)); }
    else if (isDoor(b)) { const k = b.x + ',' + b.z; if (!doorCols.has(k) || b.y < doorCols.get(k).y) doorCols.set(k, b); }
    else if (isGarage(b)) {
      const i = idx(b.x, b.y, b.z);
      vox[i] = slotOf.get(b.reg + '@' + b.meta); met[i] = 255; occupied.add(i);
      const f = b.facing || { dx: 0, dz: -1 };
      const ord = f.dx > 0 ? 5 : f.dx < 0 ? 4 : f.dz > 0 ? 3 : 2;
      if (!res0.tileEntities) res0.tileEntities = new Map();
      if (!res0.blockOverrides) res0.blockOverrides = new Map();
      const gm = cmat(b);
      res0.tileEntities.set(i, { id: 'TileEntityCarpentersGarageDoor', kind: 'garage', block: b.reg, meta: 0, data: ord << 4, opts: { material: gm, covers: { 0: gm, 1: gm, 2: gm, 3: gm, 4: gm, 5: gm, 6: gm } } });
      res0.blockOverrides.set(i, { name: b.reg, meta: 0 });
    }
  }
  for (const b of doorCols.values()) {
    T.setCarpenterDoor(res0, b.x - X0, b.y - Y0, b.z - Z0, { material: cmat(b), type: 'panels', facing: dirName(b.facing), hinge: b.hinge || 0 });
    occupied.add(idx(b.x, b.y, b.z)); occupied.add(idx(b.x, b.y + 1, b.z));
  }
  const CLS = { face: 'mcr_face', edge: 'mcr_edge', corner: 'mcr_cnr' };
  for (const mc of micros) {
    const i = idx(mc.x, mc.y, mc.z);
    if (occupied.has(i)) continue;
    if (mc.part && mc.part.type === 'parts') {
      const list = mc.part.parts.map(p => ({ cls: CLS[p.kind], shape: ((p.size & 15) << 4) | (p.idx & 15), material: { name: p.reg, meta: p.meta | 0 } }));
      vox[i] = MICRO_SLOT; met[i] = 1; occupied.add(i); microPartLists.set(i, list);
    } else if (mc.part && mc.part.type === 'corners') {
      let mask = 0; const arr = new Array(8).fill(null);
      (mc.part.corners || []).forEach((c, b) => { if (c) { mask |= (1 << b); arr[b] = { name: c.reg, meta: c.meta }; } });
      vox[i] = MICRO_SLOT; met[i] = mask; occupied.add(i); microMaterials.set(i, arr);
    } else {
      const mask = faceMask(mc.part && mc.part.face);
      const arr = new Array(8).fill(null);
      for (let b = 0; b < 8; b++) if (mask & (1 << b)) arr[b] = { name: mc.reg, meta: mc.meta };
      vox[i] = MICRO_SLOT; met[i] = mask; occupied.add(i); microMaterials.set(i, arr);
    }
  }
  const build = T.buildSchematic(res0, pal);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'entrance.schematic'), zlib.gzipSync(Buffer.from(build.nbt)));
  fs.writeFileSync(path.join(outDir, 'proposal.json'), JSON.stringify(prop));
  console.log('OK', outDir, 'cells', cells.length, 'micro', micros.length, 'size', W, H, L);
}
exportHall(process.argv[2], process.argv[3]);
