#!/usr/bin/env node
/* STEP 2 — tree combiner. Reads:
     - room/tree/stairs.json   (built first by build_stairs.js from the forked stairs generator)
     - room/<id>/plan.json     (one separate file per room, independently editable)
     - room/tools/exterior_shell.json  (independent exterior bark shell config)
   Writes room/tree/tree.schematic (+ tree-cut / tree-plan), validates.
   The two builders are independent: edit a room -> run build_rooms.js <id> then build_tree.js;
   edit the exterior shell -> edit exterior_shell.json then build_tree.js;
   edit stairs/order -> edit stack.json then build_stairs.js then build_tree.js.
   Rebuild from repo root:
     node room/tools/build_stairs.js && node room/tools/build_tree.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const STACK = require('./tree_stack');
const { ROOT } = STACK;
const BUILD = __dirname;
const OUT = path.join(BUILD, '..', 'tree');
fs.mkdirSync(OUT, { recursive: true });

/* ---------- sandbox loader (view.html inline core + GTNH static maps only) ---------- */
const html = fs.readFileSync(path.join(ROOT, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.document = undefined;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_ids.js'), 'utf8'), sandbox, { filename: 'gtnh_ids.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_meta.js'), 'utf8'), sandbox, { filename: 'gtnh_meta.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_textures.js'), 'utf8'), sandbox, { filename: 'gtnh_textures.js' });
if (fs.existsSync(path.join(ROOT, 'gtnh_pipes.js')))
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_pipes.js'), 'utf8'), sandbox, { filename: 'gtnh_pipes.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.buildSchematic !== 'function') { console.error('TowerGen.buildSchematic missing'); process.exit(2); }
const MICRO_SLOT = 36; // base view slots 1..32 + v2 slots 33..47; ForgeMultipart micro pinned at slot 36 (view.html exporter convention)
T.SLOT_INDEX.micro = MICRO_SLOT; // core buildSchematic reads SLOT_INDEX.micro for savedMultipart tiles
const SI = T.SLOT_INDEX;

/* ---------- helpers ---------- */
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const rad2deg = STACK.rad2deg, wrap180 = STACK.wrap180;
const key3 = (x, y, z) => x + ',' + y + ',' + z;
const parseKey = k => k.split(',').map(Number);
function hash3(x, y, z, s) { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const rotXZ = STACK.rotXZ;
function rotVec(dx, dz, q) { return rotXZ(dx || 0, dz || 0, q); }
// FMP parts rotation (one +90deg step, applied q times). Corner idx bits: y=bit0,z=bit1,x=bit2 (+side).
// Face idx: 0 down,1 up,2 north(-z),3 south(+z),4 west(-x),5 east(+x).
// Edge idx: group0=Y(x=bit0,z=bit1), group1=Z(x=bit0,y=bit1), group2=X(z=bit0,y=bit1).
function rot90CornerIdx(b) { const y = b & 1, z = (b >> 1) & 1, x = (b >> 2) & 1; return y | (x << 1) | ((1 - z) << 2); }
function rot90FaceIdx(f) { return [0, 1, 4, 5, 3, 2][f]; }
function rot90EdgeIdx(e) { const g = e >> 2, b = e & 3;
  if (g === 0) { const x = b & 1, z = (b >> 1) & 1; return ((x) << 1) | (1 - z); }
  if (g === 1) { const x = b & 1, y = (b >> 1) & 1; return 8 | (y << 1) | x; }
  const z = b & 1, y = (b >> 1) & 1; return 4 | (y << 1) | (1 - z); }
function rotPartIdx(kind, idx, q) { q = ((q % 4) + 4) % 4; let v = idx;
  for (let i = 0; i < q; i++) v = kind === 'corner' ? rot90CornerIdx(v) : kind === 'face' ? rot90FaceIdx(v) : rot90EdgeIdx(v);
  return v; }
function rot90MaskBit(b) { const x = b & 1, y = (b >> 1) & 1, z = (b >> 2) & 1; return (1 - z) | (y << 1) | (x << 2); }
function rotMaskBit(b, q) { q = ((q % 4) + 4) % 4; let v = b; for (let i = 0; i < q; i++) v = rot90MaskBit(v); return v; }
function rotPipeConns(mask, q) { if (mask == null) return null; q = ((q % 4) + 4) % 4; let m = mask & 63;
  for (let i = 0; i < q; i++) { let n = m & 3; if (m & 4) n |= 16; if (m & 8) n |= 32; if (m & 16) n |= 4; if (m & 32) n |= 8; m = n; } return m; }
const faceMaskOf = f => {
  if (!f) return 0x33;
  if (f.dy > 0) return 0xCC; if (f.dy < 0) return 0x33;
  if (f.up) return 0x33; if (f.down) return 0x33;
  if (f.dx > 0) return 0xAA; if (f.dx < 0) return 0x55;
  if (f.dz > 0) return 0xF0; return 0x0F;
};
function rotCoverFace(f, q) {
  if (!f) return f;
  const out = Object.assign({}, f);
  if (f.dx != null || f.dz != null) { const [dx, dz] = rotVec(f.dx || 0, f.dz || 0, q); out.dx = dx; out.dz = dz; }
  return out;
}
const polarCell = (azDeg, r) => [Math.round(r * Math.cos(azDeg * D2R)), Math.round(r * Math.sin(azDeg * D2R))];
const azOf = (x, z) => rad2deg(Math.atan2(z, x));

/* ---------- stack + stairs plan + separate room files ---------- */
const stairs = JSON.parse(fs.readFileSync(path.join(OUT, 'stairs.json'), 'utf8'));
const stack = STACK.loadStack();
if (stairs.stack.floors.length !== stack.floors.length) { console.error('FAIL stairs/stack floor count'); process.exit(1); }
for (const f of stack.floors) {
  const L = stairs.stack.floors.find(x => x.k === f.k);
  if (!L || L.id !== f.id) { console.error('FAIL stairs layout mismatch k' + f.k + ' (run build_stairs.js again after editing stack.json)'); process.exit(1); }
  Object.assign(f, {
    R: L.R, q: L.q, rotDeg: L.rotDeg, rot: L.rotDeg, cx: L.cx, cz: L.cz,
    tunnelPlan: L.tunnelPlan, tunnelRot: L.tunnelRot, residual: L.residual,
    doorDeg: L.doorDeg, angleFromCenter: L.angleFromCenter, door: L.door,
    rTerm: L.rTerm, squares: L.squares,
    footprint: new Map(L.footprint.map(r => [r.x + ',' + r.z, { rgRoom: r.rgRoom, radial: r.radial, corridor: r.corridor }])),
  });
}
const sch = STACK.makeSchedule(stack);
const ROOMS = stack.floors;
const ROOMR = ROOMS.map(r => r.R);
const TUNNEL_PLAN = ROOMS.map(r => r.tunnelPlan);
for (const r of ROOMS) {
  const sw = r.meta.tunnel.stairWall;
  r.stairWall = { name: sw.reg, meta: sw.meta | 0 };
  // Bore-mouth arch FMP micros need a REGISTERED micro material; several stairWall regs
  // (Botania livingrock/stone, Smeltery, chisel obsidian, GT casings@10) checkerboard.
  const ARCH_MAT = {
    '03-silverwood-conservatory': { name: 'minecraft:quartz_block', meta: 0 },
    '07-amber-foundry-hall': { name: 'chisel:bronzeblock', meta: 5 },
    '04-eldritch-archive': { name: 'minecraft:obsidian', meta: 0 },
    '13-mv-grid': { name: 'gregtech:gt.blockcasings2', meta: 0 },
    '14-boilerheart': { name: 'chisel:bronzeblock', meta: 5 },
    '10-mana-glasshouse': { name: 'minecraft:quartz_block', meta: 0 },
  };
  r.archMat = ARCH_MAT[r.id] || r.stairWall;
  const mats = r.meta.materials || {};
  const field = r.meta.patterns && r.meta.patterns.floor && r.meta.patterns.floor.field;
  const fm = (field && mats[field]) || mats.floor || mats.floorBrick || mats.floorAccent;
  r.floorMat = fm ? { name: fm.reg, meta: fm.meta | 0 } : r.floorMat;
  if (!r.floorMat) { console.error('no floorMat for', r.id); process.exit(1); }
  r.elevatorPlan = r.plan.blocks.find(b => b.role === 'elevator') || null;
}
const pathTG = stairs.tg.path || [];
const footAzDeg = stairs.tg.footAzDeg;
function scheduleAt(wy) { return sch.atY(wy); }
function roomRGlocal(r, x, z) { return sch.RGroom(r, x, z); }
const layoutById = Object.fromEntries(ROOMS.map(r => [r.id, r]));

/* ---------- specs ---------- */
const SPEC = {
  greatwoodLog: { name: 'Thaumcraft:blockMagicalLog', meta: 0 },
  silverwoodLog: { name: 'Thaumcraft:blockMagicalLog', meta: 1 },
  greatwoodPlanks: { name: 'Thaumcraft:blockWoodenDevice', meta: 6 },
  greatwoodLeaves: { name: 'Thaumcraft:blockMagicalLeaves', meta: 0 },
  silverwoodLeaves: { name: 'Thaumcraft:blockMagicalLeaves', meta: 1 },
  mossyCobble: { name: 'minecraft:mossy_cobblestone', meta: 0 },
  arcane6: { name: 'Thaumcraft:blockCosmeticSolid', meta: 6 },
  arcane11: { name: 'Thaumcraft:blockCosmeticSolid', meta: 11 },
  thaumium4: { name: 'Thaumcraft:blockCosmeticSolid', meta: 4 },
  livingrock0: { name: 'Botania:livingrock', meta: 0 },
  glowstone: { name: 'minecraft:glowstone', meta: 0 },
  arcaneLamp: { name: 'Thaumcraft:blockMetalDevice', meta: 7 },
  elevator10: { name: 'OpenBlocks:elevator', meta: 10 },
  chandelier0: { name: 'ExtraUtilities:chandelier', meta: 0 },
  carpet10: { name: 'minecraft:carpet', meta: 10 },
};

/* ---------- TG extraction sets (from stairs.json; shell is built below) ---------- */
const tgNeck = stairs.tgNeck || [];
const tgRibbon = stairs.tgRibbon || [];
const tgTunnelFloors = stairs.tgTunnelFloors || [];
const tgGlow = stairs.tgGlow || [];
const tgBacking = stairs.tgBacking || [];
const ribbonSet = new Set(tgRibbon.map(c => key3(c.x, c.y, c.z)));
const shellCfg = JSON.parse(fs.readFileSync(path.join(BUILD, 'exterior_shell.json'), 'utf8'));
console.log(`loaded stairs.json: neck=${tgNeck.length} ribbon=${tgRibbon.length} tunnelFloors=${tgTunnelFloors.length} glow=${tgGlow.length} backingCand=${tgBacking.length}`);
for (const r of ROOMS) console.log(`door k${r.k} ${r.id} R${r.R} q=${r.q} centre=(${r.cx},${r.cz}) door=${r.doorDeg.toFixed(1)} tunnelRot=${r.tunnelRot.toFixed(1)} residual=${r.residual.toFixed(1)} rTerm=${r.rTerm} floorMat=${r.floorMat.name}@${r.floorMat.meta}`);

/* ---------- merged cell store ---------- */
const cells = new Map();
const isCarpEntry = e => e && (e.kind === 'carHatch' || e.kind === 'carDoor' || e.kind === 'carGarage');
function setCell(x, y, z, e, opts = {}) {
  const k = key3(x, y, z), cur = cells.get(k);
  if (cur && isCarpEntry(cur) && !opts.force) return 'carpenter';
  cells.set(k, e); return 'ok';
}
function getCell(x, y, z) { return cells.get(key3(x, y, z)); }
function isGlassEntry(e) { return e && e.kind === 'block' && (/glass/i.test(e.reg || '') || /window/i.test(e.role || '')); }
function blockEntry(spec, role, source, extra) { return Object.assign({ kind: 'block', reg: spec.name, meta: spec.meta | 0, role, source }, extra || {}); }
function specOfEntry(e) { return e && e.reg ? { name: e.reg, meta: e.meta | 0 } : null; }

/* ---------- micro transform (room/entrance plans) ---------- */
const CLSMAP = { face: 'mcr_face', edge: 'mcr_edge', corner: 'mcr_cnr' };
function transformMicro(mc, q) {
  const part = mc.part || {};
  if (part.type === 'parts') {
    return { kind: 'microParts', parts: (part.parts || []).map(p => ({
      cls: CLSMAP[p.kind] || 'mcr_cnr', shape: (((p.size | 0) & 15) << 4) | (rotPartIdx(p.kind, p.idx | 0, q) & 15),
      material: { name: p.reg || mc.reg, meta: (p.meta != null ? p.meta : mc.meta) | 0 } })),
      role: mc.role || 'micro', source: mc._source };
  }
  if (part.type === 'corners') {
    const mask = 0; let m = 0; const mats = new Array(8).fill(null);
    (part.corners || []).forEach((c, b) => { if (c) { const nb = rotMaskBit(b, q); m |= (1 << nb); mats[nb] = { name: c.reg, meta: c.meta | 0 }; } });
    return { kind: 'microMask', mask: m, mats, role: mc.role || 'micro', source: mc._source };
  }
  // cover / generic face
  const f = rotCoverFace(part.face, q);
  const m = faceMaskOf(f);
  const mats = new Array(8).fill(null), spec = { name: mc.reg, meta: mc.meta | 0 };
  for (let b = 0; b < 8; b++) if (m & (1 << b)) mats[b] = spec;
  return { kind: 'microMask', mask: m, mats, role: mc.role || 'micro', source: mc._source };
}
const isHatchReg = reg => reg === 'CarpentersBlocks:blockCarpentersHatch';
const isDoorReg = reg => reg === 'CarpentersBlocks:blockCarpentersDoor';
const isGarageReg = reg => reg === 'CarpentersBlocks:blockCarpentersGarageDoor';
const dirNameOf = f => !f ? 'north' : (f.dx > 0 ? 'east' : f.dx < 0 ? 'west' : f.dz > 0 ? 'south' : 'north');

/* ---------- Step 1: entrance-B ---------- */
const entrance = JSON.parse(fs.readFileSync(path.join(ROOT, 'room/entrance-B/proposal.json'), 'utf8'));
let droppedChandelier = 0, entranceFloorSkin = 0;
{
  const doorCols = new Map();
  const occupiedPlan = new Set();
  for (const b of entrance.cells) {
    if (b.reg === 'ExtraUtilities:chandelier' && b.x === 0 && b.y === 10 && b.z === 0) { droppedChandelier++; continue; }
    occupiedPlan.add(key3(b.x, b.y, b.z));
    if (isHatchReg(b.reg)) {
      setCell(b.x, b.y, b.z, { kind: 'carHatch', reg: b.reg, meta: b.meta | 0, material: b.material ? { reg: b.material.reg, meta: b.material.meta | 0 } : null, facing: b.facing || { dx: 0, dz: -1 }, role: b.role, source: 'entrance' });
    } else if (isDoorReg(b.reg)) {
      const k = b.x + ',' + b.z;
      if (!doorCols.has(k) || b.y < doorCols.get(k).y) doorCols.set(k, b);
    } else if (isGarageReg(b.reg)) {
      setCell(b.x, b.y, b.z, { kind: 'carGarage', reg: b.reg, meta: b.meta | 0, material: b.material ? { reg: b.material.reg, meta: b.material.meta | 0 } : null, facing: b.facing || { dx: 0, dz: -1 }, role: b.role, source: 'entrance' });
    } else {
      const e = blockEntry({ name: b.reg, meta: b.meta | 0 }, b.role, 'entrance');
      if (b.facing) e.facing = b.facing;
      if (b.material && /Carpenters/.test(b.reg)) e.material = b.material;
      setCell(b.x, b.y, b.z, e);
    }
  }
  for (const b of doorCols.values()) {
    const mat = b.material ? { reg: b.material.reg, meta: b.material.meta | 0 } : null;
    setCell(b.x, b.y, b.z, { kind: 'carDoor', reg: b.reg, meta: 0, material: mat, facing: b.facing || { dx: 0, dz: -1 }, role: b.role, source: 'entrance', part: 'bottom' });
    setCell(b.x, b.y + 1, b.z, { kind: 'carDoor', reg: b.reg, meta: 0, material: mat, facing: b.facing || { dx: 0, dz: -1 }, role: b.role, source: 'entrance', part: 'top' });
  }
  for (const mc of (entrance.micro || [])) {
    if (occupiedPlan.has(key3(mc.x, mc.y, mc.z))) { entranceFloorSkin++; continue; }
    const e = transformMicro(Object.assign({}, mc, { _source: 'entrance' }), 0);
    if (setCell(mc.x, mc.y, mc.z, e) === 'carpenter') entranceFloorSkin++;
  }
}
console.log(`step1 entrance: droppedChandelier=${droppedChandelier} floorSkinMicro=${entranceFloorSkin}`);

/* ---------- Step 2: stairs neck ---------- */
for (const c of tgNeck) setCell(c.x, c.y, c.z, c.entry);

/* ---------- Step 3: TG stair (ribbon + tunnel floors; glow/backing re-applied step5) ---------- */
for (const c of tgRibbon) setCell(c.x, c.y, c.z, c.entry);
for (const c of tgTunnelFloors) setCell(c.x, c.y, c.z, c.entry);

/* ---------- Step 4: rooms bottom->top, rotated ---------- */
const roomPlanOccupied = new Map(); // k -> Map worldKey -> {kind,reg,meta,role}
const carved = {}; // k -> {cat:count}
const carvedDetail = {}; // k -> [strings]
const carpenterCollisions = [];
for (const r of ROOMS) {
  roomPlanOccupied.set(r.k, new Map());
  carved[r.k] = {}; carvedDetail[r.k] = [];
  const q = r.q, planOcc = roomPlanOccupied.get(r.k);
  const doorCols = new Map();
  const putRoom = (wx, wy, wz, e) => {
    const res = setCell(wx, wy, wz, e);
    if (res === 'ok') planOcc.set(key3(wx, wy, wz), { kind: e.kind, reg: e.reg, meta: e.meta, role: e.role, pipe: !!e.pipe });
    return res;
  };
  for (const b of r.plan.blocks) {
    const [rx, rz] = rotXZ(b.x, b.z, q);
    const wx = rx + r.cx, wz = rz + r.cz;
    const wy = b.y + r.floorY;
    const facing = b.facing ? (() => { const [dx, dz] = rotVec(b.facing.dx || 0, b.facing.dz || 0, q); return { dx, dz }; })() : null;
    if (isHatchReg(b.reg)) {
      putRoom(wx, wy, wz, { kind: 'carHatch', reg: b.reg, meta: b.meta | 0, material: b.material ? { reg: b.material.reg, meta: b.material.meta | 0 } : null, facing: facing || { dx: 0, dz: -1 }, role: b.role, source: 'room:' + r.id });
    } else if (isDoorReg(b.reg)) {
      const k = wx + ',' + wz;
      if (!doorCols.has(k) || wy < doorCols.get(k).wy) doorCols.set(k, { wx, wy, wz, b, facing });
    } else if (isGarageReg(b.reg)) {
      putRoom(wx, wy, wz, { kind: 'carGarage', reg: b.reg, meta: b.meta | 0, material: b.material ? { reg: b.material.reg, meta: b.material.meta | 0 } : null, facing: facing || { dx: 0, dz: -1 }, role: b.role, source: 'room:' + r.id });
    } else {
      const e = blockEntry({ name: b.reg, meta: b.meta | 0 }, b.role, 'room:' + r.id);
      if (facing) e.facing = facing;
      if (b.pipe) e.pipe = Object.assign({}, b.pipe, { connections: rotPipeConns(typeof b.pipe.connections === 'number' ? b.pipe.connections : null, q) });
      putRoom(wx, wy, wz, e);
    }
  }
  for (const dc of doorCols.values()) {
    const mat = dc.b.material ? { reg: dc.b.material.reg, meta: dc.b.material.meta | 0 } : null;
    const f = dc.facing || { dx: 0, dz: -1 };
    putRoom(dc.wx, dc.wy, dc.wz, { kind: 'carDoor', reg: dc.b.reg, meta: 0, material: mat, facing: f, role: dc.b.role, source: 'room:' + r.id, part: 'bottom' });
    putRoom(dc.wx, dc.wy + 1, dc.wz, { kind: 'carDoor', reg: dc.b.reg, meta: 0, material: mat, facing: f, role: dc.b.role, source: 'room:' + r.id, part: 'top' });
  }
  let floorSkin = 0, microPlaced = 0;
  for (const mc of (r.plan.microblocks || [])) {
    const [rmx, rmz] = rotXZ(mc.x, mc.z, q);
    const wx = rmx + r.cx, wz = rmz + r.cz;
    const wy = mc.y + r.floorY;
    const kk = key3(wx, wy, wz);
    if (planOcc.has(kk)) { floorSkin++; continue; } // exporter precedent: micro on own block cell = floor skin
    const e = transformMicro(Object.assign({}, mc, { _source: 'room:' + r.id }), q);
    e.reg = mc.reg; // for reporting/classification only
    const res = setCell(wx, wy, wz, e);
    if (res === 'ok') { planOcc.set(kk, { kind: e.kind, reg: mc.reg, meta: mc.meta, role: mc.role, micro: true }); microPlaced++; }
    else floorSkin++;
  }
  r._floorSkin = floorSkin; r._microPlaced = microPlaced;
  console.log(`step4 room k${r.k} ${r.id} rot=${r.rot} blocks+carp=${planOcc.size} microPlaced=${microPlaced} floorSkin=${floorSkin}`);
}


/* ---------- Step 4b: exterior bark shell (owned here; smoothing + override room bark) ---------- */
{
  const cfg = shellCfg;
  const barkSpec = { name: cfg.material.reg, meta: cfg.material.meta | 0 };
  const accentCfg = cfg.accentMaterial || cfg.material;
  const accentSpec = { name: accentCfg.reg, meta: accentCfg.meta | 0 };
  const yMin = 10;
  const yMax = ROOMS[ROOMS.length - 1].floorY + 8;
  const bumpChance = cfg.bumps && cfg.bumps.enabled ? (cfg.bumps.tier1Chance || 0) : 0;
  const ribbonClear = new Set();
  if (cfg.bumps && cfg.bumps.enabled && cfg.bumps.keepRibbonClearance !== false) {
    for (const c of tgRibbon) for (let dx = -2; dx <= 2; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -2; dz <= 2; dz++)
      ribbonClear.add(key3(c.x + dx, c.y + dy, c.z + dz));
  }
  function inRoomOpening(r, wx, wy, wz) {
    const relY = wy - r.floorY;
    if (relY < 0 || relY > 8) return false;
    const [lx, lz] = STACK.rotInv(wx - r.cx, wz - r.cz, r.q);
    for (const op of (r.plan.openings || [])) {
      const name = op.name || '';
      if (!(name === 'stairTunnel' || name === 'balcony' || name.startsWith('window'))) continue;
      if (relY < op.yLo || relY > op.yHi) continue;
      const aDeg = op.angleDeg != null ? op.angleDeg : op.relAngleDeg;
      const a = aDeg * D2R, ca = Math.cos(a), sa = Math.sin(a);
      const pr = lx * ca + lz * sa, pt = -lx * sa + lz * ca;
      const w = op.widthCells || 2;
      const lo = (w === 1 ? -1 : -1.5), hi = (w === 1 ? 0 : 0.5) + (w - 2);
      if (pr > 0 && pt >= lo && pt <= hi) return true;
    }
    return false;
  }
  const roomAtY = wy => ROOMS.find(r => wy >= r.floorY && wy <= r.floorY + 8) || null;
  let shellRing = 0, shellOverride = 0, openingSkipped = 0, bumpCount = 0;
  for (let wy = yMin; wy <= yMax; wy++) {
    const room = roomAtY(wy);
    for (let z = -26; z <= 26; z++) for (let x = -26; x <= 26; x++) {
      if (sch.RGy(x, z, wy) !== 0) continue;
      if (room && inRoomOpening(room, x, wy, z)) { openingSkipped++; continue; }
      const kk = key3(x, wy, z);
      if (ribbonSet.has(kk)) continue;
      const cur = getCell(x, wy, z);
      if (cur && cur.kind !== 'air') {
        const isRoomBark = /bark/i.test(cur.role || '') && cur.kind === 'block';
        if (!(cfg.overrideRoomBark && isRoomBark)) continue;
        shellOverride++;
      }
      const a = azOf(x, z) * D2R;
      const accent = wy <= (cfg.accentMaterialBelowY != null ? cfg.accentMaterialBelowY : -1e9)
        && Math.sin(3 * a + wy * 0.13) * Math.sin(7 * a - wy * 0.06) > 1 - 2.2 * (cfg.accentAmount || 0);
      cells.set(kk, blockEntry(accent ? accentSpec : barkSpec, 'shellBark', 'shell'));
      shellRing++;
    }
  }
  if (bumpChance > 0) {
    for (let wy = yMin; wy <= yMax; wy++) {
      const room = roomAtY(wy);
      for (let z = -26; z <= 26; z++) for (let x = -26; x <= 26; x++) {
        if (sch.RGy(x, z, wy) !== -1) continue;
        let adj = false;
        for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) if (sch.RGy(x + dx, z + dz, wy) === 0) { adj = true; break; }
        if (!adj) continue;
        const kk = key3(x, wy, z);
        if (ribbonClear.has(kk)) continue;
        if (room && inRoomOpening(room, x, wy, z)) continue;
        const cur = getCell(x, wy, z);
        if (cur && cur.kind !== 'air') continue;
        if (hash3(x, wy, z, 991) >= bumpChance) continue;
        cells.set(kk, blockEntry(barkSpec, 'shellBarkBump', 'shell'));
        bumpCount++;
      }
    }
  }
  console.log(`step4b exterior shell: ring=${shellRing} overrideRoomBark=${shellOverride} openingSkipped=${openingSkipped} bumps=${bumpCount} y=${yMin}..${yMax}`);
}

/* ---------- Step 5: TG priority re-apply ---------- */
function noteCarve(k, cat, kk, prev, detail) {
  if (!carved[k]) return;
  carved[k][cat] = (carved[k][cat] || 0) + 1;
  if (prev && (/glass|fusedquartz/i.test(prev.reg || '') || /window/i.test(prev.role || ''))) carved[k].glassCarved = (carved[k].glassCarved || 0) + 1;
  const functional = prev && (prev.kind.startsWith('car') || /elevator|chandelier/i.test(prev.reg || '') || prev.pipe);
  if (functional && carvedDetail[k].length < 60) carvedDetail[k].push(`${cat} ${kk} ${prev.kind} ${prev.reg}@${prev.meta} role=${prev.role}`);
  if (prev && prev.kind.startsWith('car')) carpenterCollisions.push(`k${k} ${cat} ${kk} ${prev.reg}`);
}
function roomOfWorldY(wy) { return ROOMS.find(r => wy >= r.floorY && wy <= r.floorY + 8) || null; }
const footprintAirKeys = new Set(); // world keys carved as bore/corridor air (step5b)
const headroomClearedKeys = new Set();
let synthesizedFloors = 0;
const tunnelFloorKeys = new Set(tgTunnelFloors.map(c => key3(c.x, c.y, c.z)));
// 5a bore/corridor floors from TG vox
for (const c of tgTunnelFloors) {
  const kk = key3(c.x, c.y, c.z);
  const cur = getCell(c.x, c.y, c.z);
  if (isCarpEntry(cur)) { carpenterCollisions.push(`floor k${c.k} ${kk}`); continue; }
  const planPrev = roomPlanOccupied.get(c.k) && roomPlanOccupied.get(c.k).get(kk);
  setCell(c.x, c.y, c.z, c.entry, { force: true });
  if (planPrev) noteCarve(c.k, c.seg === 'corridor' ? 'corridorFloor' : 'boreFloor', kk, planPrev);
}
// 5c synthesized floors where TG vox is air but footprint requires solid (RGroom>=0 only)
for (const r of ROOMS) {
  for (const [kk2, rec] of r.footprint) {
    const [x, z] = kk2.split(',').map(Number);
    const wy = r.floorY, kk = key3(x, wy, z);
    if (tunnelFloorKeys.has(kk)) continue;
    if (ribbonSet.has(kk)) continue;
    const cur = getCell(x, wy, z);
    if (isCarpEntry(cur)) { carpenterCollisions.push(`synthFloor k${r.k} ${kk}`); continue; }
    const spec = rec.rgRoom < 2 ? SPEC.greatwoodPlanks : r.floorMat;
    setCell(x, wy, z, blockEntry(spec, 'tgTunnelFloorSynth', 'tgStair'), { force: true });
    synthesizedFloors++;
    const planPrev = roomPlanOccupied.get(r.k).get(kk);
    if (planPrev) noteCarve(r.k, rec.corridor && !rec.radial ? 'corridorFloor' : 'boreFloor', kk, planPrev);
  }
}
// 5b bore/corridor air rel1-2
let microPreservedMerge = 0;
for (const r of ROOMS) {
  for (const [kk2, rec] of r.footprint) {
    const [x, z] = kk2.split(',').map(Number);
    for (const rel of [1, 2]) {
      const wy = r.floorY + rel, kk = key3(x, wy, z);
      const cur = getCell(x, wy, z);
      if (isCarpEntry(cur)) { carpenterCollisions.push(`air k${r.k} ${kk}`); continue; }
      if (ribbonSet.has(kk)) { microPreservedMerge++; continue; }
      const planPrev = roomPlanOccupied.get(r.k).get(kk);
      cells.set(kk, { kind: 'air', role: 'boreAir', source: 'tgStair' });
      footprintAirKeys.add(kk);
      if (planPrev) noteCarve(r.k, rec.corridor && !rec.radial ? 'corridorAir' : 'boreAir', kk, planPrev);
    }
  }
}
// 5d ribbon micros re-apply
for (const c of tgRibbon) {
  const kk = key3(c.x, c.y, c.z);
  const cur = getCell(c.x, c.y, c.z);
  if (isCarpEntry(cur)) { carpenterCollisions.push(`ribbon ${kk}`); continue; }
  const room = roomOfWorldY(c.y);
  const planPrev = room && roomPlanOccupied.get(room.k).get(kk);
  setCell(c.x, c.y, c.z, c.entry, { force: true });
  if (planPrev) noteCarve(room.k, 'ribbon', kk, planPrev);
}
// 5e headroom air (3 blocks over treads, only cells TG aired in bark/bump zone)
for (const c of tgRibbon) {
  for (let dy = 1; dy <= 3; dy++) {
    const wy = c.y + dy, kk = key3(c.x, wy, c.z);
    if (ribbonSet.has(kk)) continue;
    if (sch.RGy(c.x, c.z, wy) > 0) continue;
    const cur = getCell(c.x, wy, c.z);
    if (!cur || cur.kind === 'air') continue;
    if (cur.source !== 'shell') continue;
    if (isCarpEntry(cur)) { carpenterCollisions.push(`headroom ${kk}`); continue; }
    const room = roomOfWorldY(c.y);
    const planPrev = room && roomPlanOccupied.get(room.k).get(kk);
    cells.set(kk, { kind: 'air', role: 'headroomAir', source: 'tgStair' });
    headroomClearedKeys.add(kk);
    if (planPrev) noteCarve(room.k, 'headroom', kk, planPrev);
  }
}
// 5f glow (loses to room window glass)
let glowApplied = 0, glowLostGlass = 0;
for (const c of tgGlow) {
  const cur = getCell(c.x, c.y, c.z);
  if (isCarpEntry(cur)) { carpenterCollisions.push(`glow ${key3(c.x, c.y, c.z)}`); continue; }
  if (isGlassEntry(cur)) { glowLostGlass++; continue; }
  setCell(c.x, c.y, c.z, c.entry, { force: true }); glowApplied++;
}
// 5g backing / cavity panels adjacent to footprint air or headroom-cleared cells
const backingApplied = { borePanel: 0, treadBark: 0, skipped: 0 };
for (const cand of tgBacking) {
  const { x, y: wy, z } = cand;
  const kk = key3(x, wy, z);
  if (footprintAirKeys.has(kk) || headroomClearedKeys.has(kk)) { backingApplied.skipped++; continue; }
  const cur = getCell(x, wy, z);
  if (isCarpEntry(cur) || isGlassEntry(cur)) { backingApplied.skipped++; continue; }
  let boreAdj = false, treadAdj = false;
  for (let dx = -1; dx <= 1 && !(boreAdj && treadAdj); dx++) for (let dz = -1; dz <= 1; dz++) {
    const nk = key3(x + dx, wy, z + dz);
    if (footprintAirKeys.has(nk)) boreAdj = true;
    if (headroomClearedKeys.has(nk)) treadAdj = true;
  }
  if (!boreAdj && !treadAdj) { backingApplied.skipped++; continue; }
  if (cand.type === 'panel') {
    const room = ROOMS.find(r => wy >= r.floorY + 1 && wy <= r.floorY + 2);
    const spec = room ? room.stairWall : SPEC.livingrock0;
    setCell(x, wy, z, blockEntry(spec, 'bridgeBackingPanel', 'tgStair'), { force: true });
    backingApplied.borePanel++;
  } else if (boreAdj) {
    const room = ROOMS.find(r => wy >= r.floorY && wy <= r.floorY + 8);
    const spec = room ? room.stairWall : SPEC.greatwoodLog;
    setCell(x, wy, z, blockEntry(spec, 'bridgeBackingBore', 'tgStair'), { force: true });
    backingApplied.borePanel++;
  } else {
    setCell(x, wy, z, blockEntry(SPEC.greatwoodLog, 'bridgeBackingTread', 'tgStair'), { force: true });
    backingApplied.treadBark++;
  }
  const room = roomOfWorldY(wy);
  const planPrev = room && roomPlanOccupied.get(room.k).get(kk);
  if (planPrev) noteCarve(room.k, 'backing', kk, planPrev);
}
console.log(`step5: synthesizedFloors=${synthesizedFloors} microPreservedInBore=${microPreservedMerge} glowApplied=${glowApplied} glowLostToGlass=${glowLostGlass} backing=${JSON.stringify(backingApplied)} carpenterCollisions=${carpenterCollisions.length}`);

/* ---------- Step 6: hand bridges ---------- */
const bridgeCounts = {};
function bumpBridge(role, n) { bridgeCounts[role] = (bridgeCounts[role] || 0) + (n || 1); }
function putBridge(x, y, z, e, opts = {}) {
  const cur = getCell(x, y, z);
  if (isCarpEntry(cur) && !opts.force) { carpenterCollisions.push(`bridge ${e.role} ${key3(x, y, z)}`); return false; }
  if (opts.skipRibbon && ribbonSet.has(key3(x, y, z))) return false;
  if (opts.onlyAirBark && cur && cur.kind === 'block' && !(cur.reg === SPEC.greatwoodLog.name && cur.meta === 0) && cur.kind !== 'air') return false;
  cells.set(key3(x, y, z), e);
  bumpBridge(e.role);
  return true;
}
const blockB = (spec, role) => blockEntry(spec, role, 'bridge');

// 6b bore-mouth jambs / arch / studs / lamps
function maskForOutward(u) {
  if (Math.abs(u[0]) >= Math.abs(u[1])) return u[0] > 0 ? 0xAA : 0x55;
  return u[1] > 0 ? 0xF0 : 0x0F;
}
for (const r of ROOMS) {
  const tA = r.tunnelRot * D2R;
  const u = [Math.cos(tA), Math.sin(tA)], t = [-u[1], u[0]];
  const F = [r.cx + u[0] * (r.R - 1), r.cz + u[1] * (r.R - 1)];
  const jambCells = [];
  for (const side of [-1, 1]) {
    for (const off of [1.5, 2.0, 2.5, 3.0]) {
      const cx = Math.round(F[0] + t[0] * side * off), cz = Math.round(F[1] + t[1] * side * off);
      const kk = cx + ',' + cz;
      if (r.footprint.has(kk)) continue;
      const c1 = getCell(cx, r.floorY + 1, cz);
      if (isCarpEntry(c1) || isGlassEntry(c1) || (c1 && c1.pipe)) continue;
      if (ribbonSet.has(key3(cx, r.floorY + 1, cz))) continue;
      for (const rel of [1, 2]) putBridge(cx, r.floorY + rel, cz, blockB(r.stairWall, 'bridgeBoreMouthJamb'), { force: true });
      { const below = getCell(cx, r.floorY, cz);
        if (!below || below.kind === 'air') putBridge(cx, r.floorY, cz, blockB(r.stairWall, 'bridgeBoreMouthJambFoundation'), { force: true }); }
      jambCells.push(r.floorY + ':' + cx + ',' + cz);
      break;
    }
  }
  const lintelMask = maskForOutward(u);
  const lintelKeys = new Set();
  for (const side of [-1, 1]) {
    for (const off of [0.75, 1.25, 1.75]) {
      const cx = Math.round(F[0] + t[0] * side * off), cz = Math.round(F[1] + t[1] * side * off);
      if (r.footprint.has(cx + ',' + cz)) continue;
      const kk = key3(cx, r.floorY + 3, cz);
      if (lintelKeys.has(kk)) continue;
      const cur = getCell(cx, r.floorY + 3, cz);
      if (isCarpEntry(cur)) continue;
      const mats = new Array(8).fill(null);
      for (let b = 0; b < 8; b++) if (lintelMask & (1 << b)) mats[b] = r.archMat;
      if (putBridge(cx, r.floorY + 3, cz, { kind: 'microMask', mask: lintelMask, mats, role: 'bridgeBoreMouthArch', source: 'bridge' }, { force: true })) lintelKeys.add(kk);
      break;
    }
  }
  for (const jc of jambCells) {
    const [wyS, xz] = jc.split(':'); const [cx, cz] = xz.split(',').map(Number);
    const wy = Number(wyS) + 2; // rel3
    if (lintelKeys.has(key3(cx, wy, cz))) continue;
    const bit = (u[0] > 0 ? 1 : 0) | (1 << 1) | (u[1] > 0 ? 4 : 0);
    const mats = new Array(8).fill(null); mats[bit] = SPEC.thaumium4;
    putBridge(cx, wy, cz, { kind: 'microMask', mask: 1 << bit, mats, role: 'bridgeBoreMouthStud', source: 'bridge' }, { force: true });
  }
  const stepIn = Math.abs(u[0]) >= Math.abs(u[1]) ? [Math.sign(u[0]), 0] : [0, Math.sign(u[1])];
  for (const side of [-1, 1]) {
    let lampPlacedHere = false;
    for (const off of [2.5, 3.0, 3.5, 2.0]) {
      const cx = Math.round(r.cx + u[0] * (r.R + 0.5) + t[0] * side * off), cz = Math.round(r.cz + u[1] * (r.R + 0.5) + t[1] * side * off);
      if (r.footprint.has(cx + ',' + cz)) continue;
      const cur = getCell(cx, r.floorY + 2, cz);
      const okCur = !cur || cur.kind === 'air' || (cur.kind === 'block' && cur.reg === SPEC.greatwoodLog.name && cur.meta === 0);
      if (!okCur || isCarpEntry(cur) || ribbonSet.has(key3(cx, r.floorY + 2, cz))) continue;
      const bx2 = cx - stepIn[0], bz2 = cz - stepIn[1];
      if (r.footprint.has(bx2 + ',' + bz2)) continue;
      const bcur = getCell(bx2, r.floorY + 2, bz2);
      if (!bcur || bcur.kind === 'air' || (bcur.kind === 'block' && bcur.reg === SPEC.greatwoodLog.name)) {
        if (!isCarpEntry(bcur)) putBridge(bx2, r.floorY + 2, bz2, blockB(SPEC.greatwoodLog, 'bridgeBoreMouthBracket'), { force: true });
      }
      if (putBridge(cx, r.floorY + 2, cz, blockB(SPEC.arcaneLamp, 'bridgeBoreMouthLamp'), { force: true })) lampPlacedHere = true;
      break;
    }
    if (!lampPlacedHere) console.log(`bore-mouth lamp not placed k${r.k} side=${side} (all offsets blocked)`);
  }
}
// 6c neck door + foot platform + teeth
const footU = [Math.cos(footAzDeg * D2R), Math.sin(footAzDeg * D2R)], footT = [-footU[1], footU[0]];
const neckBaseR = stack.neckRadius;
for (const wy of [11, 12]) {
  const Rb = scheduleAt(wy).R;
  for (let x = -Rb - 4; x <= Rb + 4; x++) for (let z = -Rb - 4; z <= Rb + 4; z++) {
    const rg = STACK.ringAt(Rb, 0, 0, x, z);
    const proj = x * footU[0] + z * footU[1], perp = -x * footU[1] + z * footU[0];
    if (Math.abs(perp) > 1.1 || proj < Rb - 2.5 || proj > Rb + 1.5) continue;
    const carve = rg <= 2 && rg >= -2;
    if (!carve) continue;
    const kk = key3(x, wy, z);
    if (ribbonSet.has(kk)) continue;
    const cur = getCell(x, wy, z);
    if (isCarpEntry(cur)) { carpenterCollisions.push(`neckDoor ${kk}`); continue; }
    cells.set(kk, { kind: 'air', role: 'bridgeNeckDoor', source: 'bridge' });
    bumpBridge('bridgeNeckDoor');
  }
  if (wy === 11) {
    for (const side of [-1, 1]) {
      for (const off of [1.8, 2.2, 1.4]) {
        const cx = Math.round(footU[0] * (Rb - 1) + footT[0] * side * off), cz = Math.round(footU[1] * (Rb - 1) + footT[1] * side * off);
        if (ribbonSet.has(key3(cx, wy, cz)) || ribbonSet.has(key3(cx, wy + 1, cz))) continue;
        const cur = getCell(cx, wy, cz);
        if (isCarpEntry(cur) || isGlassEntry(cur)) continue;
        putBridge(cx, wy, cz, blockB(SPEC.greatwoodLog, 'bridgeNeckDoorJamb'), { force: true });
        putBridge(cx, wy + 1, cz, blockB(SPEC.greatwoodLog, 'bridgeNeckDoorJamb'), { force: true });
        break;
      }
    }
  }
}
for (let x = -17; x <= 17; x++) for (let z = -17; z <= 17; z++) {
  const proj = x * footU[0] + z * footU[1], perp = -x * footU[1] + z * footU[0];
  if (Math.abs(perp) > 1.1 || proj < neckBaseR - 1.5 || proj > neckBaseR + 1.0) continue;
  if (ribbonSet.has(key3(x, 10, z))) continue;
  putBridge(x, 10, z, blockB(SPEC.greatwoodPlanks, 'bridgeNeckDoorThreshold'), { force: true });
}
{
  const platformCells = new Map();
  for (let x = -17; x <= 17; x++) for (let z = -17; z <= 17; z++) {
    const rr = Math.hypot(x, z), az = azOf(x, z);
    if (rr < neckBaseR + 0.5 || rr > neckBaseR + 3.5 || Math.abs(wrap180(az - footAzDeg)) > 14) continue;
    platformCells.set(key3(x, 10, z), { x, z, outer: rr > neckBaseR + 3.0 });
  }
  for (const st of pathTG.slice(0, 6)) {
    const cx = Math.round(st.x), cz = Math.round(st.z);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const x = cx + dx, z = cz + dz, rr = Math.hypot(x, z);
      if (rr < neckBaseR || rr > neckBaseR + 4.0 || Math.abs(wrap180(azOf(x, z) - footAzDeg)) > 20) continue;
      const kk = key3(x, 10, z);
      if (!platformCells.has(kk)) platformCells.set(kk, { x, z, outer: rr > neckBaseR + 3.0 });
    }
  }
  for (const c of platformCells.values()) {
    if (ribbonSet.has(key3(c.x, 10, c.z))) continue;
    const cur = getCell(c.x, 10, c.z);
    if (isCarpEntry(cur)) continue;
    if (c.outer) {
      const mats = new Array(8).fill(SPEC.greatwoodPlanks);
      putBridge(c.x, 10, c.z, { kind: 'microMask', mask: 0xCC, mats, role: 'bridgeFootPlatformNosing', source: 'bridge' }, { force: true });
    } else putBridge(c.x, 10, c.z, blockB(SPEC.greatwoodPlanks, 'bridgeFootPlatform'), { force: true });
  }
  for (let a = footAzDeg - 12; a <= footAzDeg + 12; a += 4) {
    const [cx, cz] = polarCell(a, neckBaseR + 2.2);
    const below = getCell(cx, 8, cz);
    if (!below || below.kind === 'air') continue;
    const cur = getCell(cx, 9, cz);
    if (!cur || cur.kind === 'air') putBridge(cx, 9, cz, blockB(SPEC.greatwoodLog, 'bridgeFootPlatformTooth'), { force: true });
  }
}
for (const finAz of [32, 148, 205, 252, 302, 348]) {
  if (Math.abs(wrap180(finAz - footAzDeg)) <= 14) continue;
  const [cx, cz] = polarCell(finAz, neckBaseR + 3.5);
  const below = getCell(cx, 9, cz);
  if (!below || below.kind === 'air') continue;
  const cur = getCell(cx, 10, cz);
  if (!cur || cur.kind === 'air') putBridge(cx, 10, cz, blockB(SPEC.mossyCobble, 'bridgeCollarMossCap'), { force: true });
}
// 6d single-column elevator (all rooms placed with their elevator at world 0,0), chandelier relocation, carpet
// Neck elevator at (0,10,0) only: rooms keep their own purple elevator block at (0, floorY, 0).
cells.set(key3(0, 10, 0), blockB(SPEC.elevator10, 'bridgeElevator')); bumpBridge('bridgeElevator');
cells.set(key3(0, 9, 0), blockB(SPEC.chandelier0, 'bridgeChandelierRelocated')); bumpBridge('bridgeChandelierRelocated');
{
  const doorBase = [footU[0] * 12, footU[1] * 12];
  const segLen2 = doorBase[0] * doorBase[0] + doorBase[1] * doorBase[1];
  let carpetN = 0;
  for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) {
    if (x === 0 && z === 0) continue;
    const tt = Math.max(0, Math.min(1, (x * doorBase[0] + z * doorBase[1]) / segLen2));
    const dx = x - tt * doorBase[0], dz = z - tt * doorBase[1];
    if (Math.hypot(dx, dz) > 1.5) continue;
    if (Math.hypot(x, z) <= 3.5) continue; // keep the single elevator column clear
    const cur = getCell(x, 10, z);
    if (!cur || cur.kind !== 'block') continue;
    if (getCell(x, 11, z)) continue; // carpet lies ON the floor disc (world 11), not in it
    cells.set(key3(x, 11, z), blockB(SPEC.carpet10, 'bridgeNeckCarpet')); bumpBridge('bridgeNeckCarpet'); carpetN++;
  }
  console.log('neck carpet cells', carpetN);
}
let chandelierAudit = {};
{
  const entCellsSet = new Set(entrance.cells.map(b => key3(b.x, b.y, b.z)));
  const entMicroSet = new Set((entrance.micro || []).map(m => key3(m.x, m.y, m.z)));
  let total = 0, uncoveredRelocated = 0, uncoveredOriginal = 0;
  for (let y = 1; y <= 7; y++) for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) {
    if (Math.hypot(x, z) > 16) continue;
    const kk = key3(x, y, z);
    if (entCellsSet.has(kk) || entMicroSet.has(kk)) continue;
    total++;
    if (Math.hypot(x - 0, y - 9, z - 0) > 16) uncoveredRelocated++;
    if (Math.hypot(x - 0, y - 10, z - 0) > 16) uncoveredOriginal++;
  }
  chandelierAudit = { hallAirCells: total, uncoveredFromRelocated09: uncoveredRelocated, uncoveredFromOriginal010: uncoveredOriginal };
  if (uncoveredRelocated > 0) {
    cells.set(key3(3, 17, 0), blockB(SPEC.chandelier0, 'bridgeNeckChandelierFallback')); bumpBridge('bridgeNeckChandelierFallback');
    chandelierAudit.fallbackAdded = 'bridgeNeckChandelierFallback (3,17,0)';
  } else chandelierAudit.fallbackAdded = 'none';
  console.log('chandelier audit', JSON.stringify(chandelierAudit));
}
// 6f between-floor boughs
{
  const stationsWorld = pathTG.map(p => ({ x: p.x, z: p.z, wy: p.Y - 8 }));
  for (const [wy0, az0] of [[19, 180], [28, 270], [37, 110], [46, 320], [55, 90], [64, 150], [73, 200], [82, 255]]) {
    const band0 = scheduleAt(wy0);
    const Rb = band0.R, face = Rb + 0.5, bcx = band0.cx, bcz = band0.cz;
    let chosen = null;
    for (const shift of [0, -10, 10, -20, 20, -30, 30]) {
      const az = az0 + shift, ca = Math.cos(az * D2R), sa = Math.sin(az * D2R);
      const stemPts = [];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const rr = (face - 1.5) + t * 4.0, yy = wy0 + t * 2;
        stemPts.push([Math.round(bcx + rr * ca), Math.round(yy), Math.round(bcz + rr * sa)]);
      }
      const tip = [Math.round(bcx + (face + 3.5) * ca), wy0 + 3, Math.round(bcz + (face + 3.5) * sa)];
      const blob = [tip, [tip[0] + 1, tip[1], tip[2]], [tip[0] - 1, tip[1], tip[2]], [tip[0], tip[1], tip[2] + 1], [tip[0], tip[1], tip[2] - 1], [tip[0], tip[1] + 1, tip[2]], [tip[0], tip[1] - 1, tip[2]]];
      const testCells = [...stemPts.slice(1), ...blob];
      const nearSt = stationsWorld.some(s => Math.abs(s.wy - wy0) <= 2 &&
        testCells.some(c => Math.hypot(c[0] - s.x, c[2] - s.z) < 1.0));
      const ribbonHit = testCells.some(c => ribbonSet.has(key3(c[0], c[1], c[2])));
      if (!nearSt && !ribbonHit) { chosen = { stemPts, tip, blob, shift }; break; }
      if (!chosen) chosen = { stemPts, tip, blob, shift, fallback: true };
    }
    if (!chosen) continue;
    const uniq = new Set();
    for (const c of chosen.stemPts) {
      const kk = key3(c[0], c[1], c[2]); if (uniq.has(kk)) continue; uniq.add(kk);
      if (ribbonSet.has(kk)) continue;
      putBridge(c[0], c[1], c[2], blockB(SPEC.greatwoodLog, 'bridgeBough'), { force: true });
    }
    for (const c of chosen.blob) {
      const kk = key3(c[0], c[1], c[2]); if (uniq.has(kk)) continue; uniq.add(kk);
      if (ribbonSet.has(kk)) continue;
      const cur = getCell(c[0], c[1], c[2]);
      if (isCarpEntry(cur)) continue;
      putBridge(c[0], c[1], c[2], blockB(SPEC.greatwoodLeaves, 'bridgeBoughLeaf'), { force: true });
    }
    const lampY = chosen.tip[1] - 2;
    const above = getCell(chosen.tip[0], lampY + 1, chosen.tip[2]);
    const curLamp = getCell(chosen.tip[0], lampY, chosen.tip[2]);
    if (above && above.kind !== 'air' && (!curLamp || curLamp.kind === 'air'))
      putBridge(chosen.tip[0], lampY, chosen.tip[2], blockB(SPEC.arcaneLamp, 'bridgeBoughLamp'));
    if (chosen.fallback) console.log(`bough wy=${wy0} az0=${az0} FALLBACK shift applied with trimmed cells`);
  }
}
// 6g canopy
{
  const LOBES = [
    { az: 35, r: 16, y: 98, rad: [7, 3, 7], mat: SPEC.greatwoodLeaves, glow: true },
    { az: 140, r: 17, y: 99, rad: [8, 3, 7], mat: SPEC.greatwoodLeaves, glow: true },
    { az: 235, r: 15, y: 97, rad: [6, 3, 6], mat: SPEC.greatwoodLeaves, glow: true },
    { az: 320, r: 16, y: 99, rad: [7, 3, 7], mat: SPEC.silverwoodLeaves, glow: true },
    { az: 0, r: 21, y: 101, rad: [6, 4, 6], mat: SPEC.silverwoodLeaves },
    { az: 90, r: 20, y: 100, rad: [6, 3, 6], mat: SPEC.silverwoodLeaves },
    { az: 180, r: 21, y: 102, rad: [6, 4, 6], mat: SPEC.silverwoodLeaves },
    { az: 270, r: 19, y: 101, rad: [7, 3, 6], mat: SPEC.greatwoodLeaves },
    { az: 0, r: 0, y: 103, rad: [9, 4, 9], mat: SPEC.greatwoodLeaves, topSilver: true, glow: true },
    { az: 60, r: 24, y: 103, rad: [5, 3, 5], mat: SPEC.silverwoodLeaves },
    { az: 205, r: 23, y: 102, rad: [5, 3, 5], mat: SPEC.greatwoodLeaves },
    { az: 285, r: 24, y: 104, rad: [5, 3, 5], mat: SPEC.greatwoodLeaves },
  ].map((L, i) => Object.assign({}, L, {
    cx: Math.round(L.r * Math.cos(L.az * D2R)), cz: Math.round(L.r * Math.sin(L.az * D2R)), idx: i }));
  const skyHoles = [
    { c: polarCell(172, 10), y: 100, r: 3 },
    { c: polarCell(300, 8), y: 101, r: 3 },
  ];
  const inHole = (x, y, z) => skyHoles.some(h => (x - h.c[0]) ** 2 + (y - h.y) ** 2 + (z - h.c[1]) ** 2 <= h.r * h.r);
  for (const L of LOBES) {
    const [rx, ry, rz] = L.rad;
    for (let x = L.cx - rx; x <= L.cx + rx; x++) for (let y = L.y - ry; y <= L.y + ry; y++) for (let z = L.cz - rz; z <= L.cz + rz; z++) {
      const q = ((x - L.cx) / rx) ** 2 + ((y - L.y) / ry) ** 2 + ((z - L.cz) / rz) ** 2;
      if (q > 1) continue;
      if (inHole(x, y, z)) continue;
      const underside = (y - L.y) === -ry;
      const h = hash3(x, y, z, 777 + L.idx * 31);
      const keep = underside || (q > 0.65 ? h < 0.85 : h < 0.40);
      if (!keep) continue;
      let spec = L.mat;
      if (underside) spec = SPEC.greatwoodLeaves;
      else if (L.topSilver && (y - L.y) >= 2) spec = SPEC.silverwoodLeaves;
      putBridge(x, y, z, blockB(spec, 'bridgeCanopy'), { force: true });
    }
  }
  function brushSegment(p0, p1, radiusAt, role) {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const n = Math.max(2, Math.ceil(len / 0.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t, pz = p0[2] + (p1[2] - p0[2]) * t;
      const rad = radiusAt(t), R = Math.ceil(rad);
      for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
        if (dx * dx + dy * dy + dz * dz > rad * rad + 0.2) continue;
        const x = Math.round(px) + dx, y = Math.round(py) + dy, z = Math.round(pz) + dz;
        putBridge(x, y, z, blockB(SPEC.greatwoodLog, role), { force: true });
      }
      if (role === 'bridgeCanopyBough' && Math.abs(t - 0.4) < 1 / n) {
        putBridge(Math.round(px), Math.round(py) + 1, Math.round(pz), blockB(SPEC.greatwoodLog, role), { force: true });
      }
    }
  }
  const topBand = scheduleAt(89);
  const topRootR = topBand.R - 0.5;
  for (const L of LOBES.slice(0, 4)) {
    const ca = Math.cos(L.az * D2R), sa = Math.sin(L.az * D2R);
    const root = [topBand.cx + topRootR * ca, 89.5, topBand.cz + topRootR * sa];
    const tip = [L.cx, L.y, L.cz];
    brushSegment(root, tip, t => 1.5 * (1 - t) + 0.3, 'bridgeCanopyBough');
    const at = t => [root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t, root[2] + (tip[2] - root[2]) * t];
    const sub1Az = (L.az + 25) * D2R, sub1 = [L.r * 0.85 * Math.cos(sub1Az), L.y - 3, L.r * 0.85 * Math.sin(sub1Az)];
    brushSegment(at(0.55), sub1, t => 0.7 * (1 - t) + 0.3, 'bridgeCanopyBough');
    const sub2Az = (L.az - 20) * D2R, sub2 = [L.r * 0.9 * Math.cos(sub2Az), L.y - 2, L.r * 0.9 * Math.sin(sub2Az)];
    brushSegment(at(0.75), sub2, t => 0.6 * (1 - t) + 0.3, 'bridgeCanopyBough');
  }
  for (const L of LOBES) if (L.glow) {
    cells.set(key3(L.cx, L.y - 1, L.cz), blockB(SPEC.glowstone, 'bridgeCanopyGlow')); bumpBridge('bridgeCanopyGlow');
  }
  for (const [az, rr] of [[35, 19], [235, 17], [90, 21]]) {
    const [cx, cz] = polarCell(az, rr);
    let lowest = null;
    for (let y = 80; y <= 106; y++) {
      const e = getCell(cx, y, cz);
      if (e && e.source === 'bridge' && e.kind === 'block' && /Leaves/.test(e.reg)) { lowest = y; break; }
    }
    if (lowest != null) {
      const cur = getCell(cx, lowest - 1, cz);
      if (!cur || cur.kind === 'air') putBridge(cx, lowest - 1, cz, blockB(SPEC.arcaneLamp, 'bridgeCanopyLamp'));
    }
  }
  // Link repair: peripheral lobes (L5-L12) connect only via ellipsoid overlaps, which
  // thinning can sever. For each canopy-family component not anchored (26-conn) to a
  // non-bridge solid, draw a 1-cell greatwood-log link to the nearest anchored cell.
  {
    const FAMILY = new Set(['bridgeCanopy', 'bridgeCanopyBough', 'bridgeCanopyLink', 'bridgeBough', 'bridgeBoughLeaf', 'bridgeCanopyGlow', 'bridgeCanopyLamp']);
    const nb26k = (x, y, z) => {
      const out = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dy && !dz) continue;
        out.push(key3(x + dx, y + dy, z + dz));
      }
      return out;
    };
    let links = 0;
    for (let iter = 0; iter < 30; iter++) {
      const fam = new Map();
      for (const [kk, e] of cells) if (e.source === 'bridge' && FAMILY.has(e.role) && e.kind !== 'air') fam.set(kk, e);
      const anchored = new Set(), queue = [];
      for (const [kk, e] of fam) {
        const [x, y, z] = parseKey(kk);
        let seed = false;
        for (const nk of nb26k(x, y, z)) { const n = cells.get(nk); if (n && n.kind !== 'air' && n.source !== 'bridge') { seed = true; break; } }
        if (seed) { anchored.add(kk); queue.push(kk); }
      }
      for (let qi = 0; qi < queue.length; qi++) {
        const [x, y, z] = parseKey(queue[qi]);
        for (const nk of nb26k(x, y, z)) if (fam.has(nk) && !anchored.has(nk)) { anchored.add(nk); queue.push(nk); }
      }
      const unanchored = [...fam.keys()].filter(kk => !anchored.has(kk));
      if (!unanchored.length) break;
      // first unanchored component (26-conn through fam cells)
      const comp = new Set([unanchored[0]]), cq = [unanchored[0]];
      for (let qi = 0; qi < cq.length; qi++) {
        const [x, y, z] = parseKey(cq[qi]);
        for (const nk of nb26k(x, y, z)) if (fam.has(nk) && !anchored.has(nk) && !comp.has(nk)) { comp.add(nk); cq.push(nk); }
      }
      // nearest anchored cell by expanding Chebyshev shells around comp cells
      let best = null;
      outer: for (let rad = 1; rad <= 10; rad++) {
        for (const kk of comp) {
          const [x, y, z] = parseKey(kk);
          for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) for (let dz = -rad; dz <= rad; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== rad) continue;
            const nk = key3(x + dx, y + dy, z + dz);
            if (anchored.has(nk)) { best = { from: [x, y, z], to: parseKey(nk) }; break outer; }
          }
        }
      }
      if (!best) { console.log('canopy link repair: no anchored cell within 10 for component size', comp.size); break; }
      const [a, b] = [best.from, best.to];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.max(2, Math.ceil(len / 0.5));
      let placedLink = 0;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t), z = Math.round(a[2] + (b[2] - a[2]) * t);
        const cur = getCell(x, y, z);
        if (!cur || cur.kind === 'air') { if (putBridge(x, y, z, blockB(SPEC.greatwoodLog, 'bridgeCanopyLink'), { force: true })) placedLink++; }
      }
      links++;
      if (!placedLink && iter > 2) { console.log('canopy link repair stalled'); break; }
    }
    console.log('canopy link repairs:', links);
  }
  // prune isolated canopy/bough cells (no 6-neighbour solid) iteratively
  let pruned = 0;
  for (let pass = 0; pass < 3; pass++) {
    const drop = [];
    for (const [kk, e] of cells) {
      if (e.source !== 'bridge' || (e.role !== 'bridgeCanopy' && e.role !== 'bridgeCanopyBough' && e.role !== 'bridgeBoughLeaf')) continue;
      const [x, y, z] = parseKey(kk);
      let nb = false;
      for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
        const n = getCell(x + dx, y + dy, z + dz);
        if (n && n.kind !== 'air') { nb = true; break; }
      }
      if (!nb) drop.push(kk);
    }
    for (const kk of drop) { cells.delete(kk); pruned++; }
    if (!drop.length) break;
  }
  console.log('canopy isolated pruned', pruned);
}
console.log('bridge counts', JSON.stringify(bridgeCounts));

/* ---------- carved-cell report ---------- */
console.log('--- carved cells by room (step5 bore/connector/ribbon priority vs room plan) ---');
for (const r of ROOMS) {
  const tot = Object.values(carved[r.k]).reduce((a, b) => a + b, 0);
  console.log(`k${r.k} ${r.id} total=${tot} ${JSON.stringify(carved[r.k])} floorSkinMicro=${r._floorSkin}`);
  for (const d of carvedDetail[r.k]) console.log('  functional-casualty-candidate:', d);
}
console.log('carpenter collisions (must be none):', carpenterCollisions.length, carpenterCollisions.slice(0, 20));
// corridor RG3-sector carved counts (DESIGN SS3.3 comparison basis): room plan cells rel1-2, RGroom==3,
// azimuth in short arc door<->tunnel (+-6deg), removed by step5 (final air) vs survived same vs micro tread.
for (const r of ROOMS) {
  let tot = 0, removed = 0, microRepl = 0, survived = 0;
  const examples = [];
  for (const [kk, prev] of roomPlanOccupied.get(r.k)) {
    const [x, wy, z] = parseKey(kk);
    const rel = wy - r.floorY;
    if (rel < 1 || rel > 2) continue;
    { const lx = x - r.cx, lz = z - r.cz, rr = Math.hypot(lx, lz); if (rr < r.rTerm - 1.5 || rr > r.rTerm + 1.5) continue; }
    const az = azOf(x - r.cx, z - r.cz);
    const inSector = Math.abs(wrap180(az - r.doorDeg)) <= Math.abs(r.residual) + 6 && Math.abs(wrap180(az - r.tunnelRot)) <= Math.abs(r.residual) + 6;
    if (!inSector) continue;
    tot++;
    const cur = getCell(x, wy, z);
    if (cur && cur.kind !== 'air' && cur.reg === prev.reg && (cur.meta | 0) === (prev.meta | 0) && cur.kind === prev.kind) survived++;
    else if (cur && (cur.kind === 'microMask' || cur.kind === 'microParts')) { microRepl++; if (examples.length < 6) examples.push(kk + ' micro'); }
    else if (!cur || cur.kind === 'air') { removed++; if (examples.length < 6) examples.push(kk + ' ' + prev.reg + '@' + prev.meta); }
    else if (examples.length < 6) examples.push(kk + ' -> ' + cur.kind + '/' + (cur.reg || ''));
  }
  console.log(`corridorRing(rTerm+-1.5) k${r.k} ${r.id}: planCellsRel12=${tot} removedAir=${removed} replacedMicro=${microRepl} survivedSame=${survived} glassCarvedTotal=${carved[r.k].glassCarved || 0} examples=${examples.join(' ')}`);
}

// branch stub / leaf survival vs ribbon corridor (DESIGN SS5, predicted 0 trimmed)
for (const r of ROOMS) {
  let tot = 0, trimmed = 0;
  for (const [kk, prev] of roomPlanOccupied.get(r.k)) {
    if (!/branch|barkLeaf/i.test(prev.role || '')) continue;
    tot++;
    const [x, wy, z] = parseKey(kk);
    const cur = getCell(x, wy, z);
    if (!cur || cur.kind === 'air' || cur.reg !== prev.reg) trimmed++;
  }
  console.log(`branchStubLeaf k${r.k} ${r.id}: planCells=${tot} trimmedByStep5=${trimmed}`);
}
/* ---------- palette + vox emission ---------- */
const distinctBlocks = new Map();
const paletteReport = [];
function slotForSpec(name, meta) {
  const kk = name + '@' + (meta | 0);
  if (!distinctBlocks.has(kk)) {
    distinctBlocks.set(kk, distinctBlocks.size);
    paletteReport.push(kk);
  }
  return kk;
}
for (const e of cells.values()) {
  if (e.kind === 'block') slotForSpec(e.reg, e.meta);
  else if (e.kind === 'carGarage') slotForSpec(e.reg, e.meta);
  else if (e.kind === 'microMask') for (const m of e.mats) if (m) slotForSpec(m.name, m.meta);
  else if (e.kind === 'microParts') for (const p of e.parts) slotForSpec(p.material.name, p.material.meta);
  else if (e.kind === 'carHatch' || e.kind === 'carDoor') { if (e.material) slotForSpec(e.material.reg, e.material.meta); }
}
const pal = [];
for (let i = 0; i < MICRO_SLOT - 1; i++) pal.push({ name: 'minecraft:air', meta: 0, kind: 'block' });
pal.push({ name: 'ForgeMultipart:block', meta: 0, kind: 'micro' });
const slotOf = new Map();
for (const kk of paletteReport) {
  const [name, meta] = [kk.slice(0, kk.lastIndexOf('@')), Number(kk.slice(kk.lastIndexOf('@') + 1))];
  slotOf.set(kk, pal.length + 1);
  pal.push({ name, meta, kind: 'block' });
}
let X0 = 1e9, Y0 = 1e9, Z0 = 1e9, X1 = -1e9, Y1 = -1e9, Z1 = -1e9, occupiedCount = 0;
for (const [kk, e] of cells) {
  if (e.kind === 'air') continue;
  const [x, y, z] = parseKey(kk);
  occupiedCount++;
  X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); Z0 = Math.min(Z0, z); Z1 = Math.max(Z1, z);
}
const W = X1 - X0 + 1, H = Y1 - Y0 + 1, L = Z1 - Z0 + 1;
const idxOf = (x, y, z) => ((y - Y0) * L + (z - Z0)) * W + (x - X0);
const vox = new Uint8Array(W * H * L), met = new Uint8Array(W * H * L).fill(255);
const microMaterials = new Map(), microPartLists = new Map();
const res0 = { W, H, L, vox, met, microMaterials, microPartLists };
const dirName = f => !f ? 'north' : (f.dx > 0 ? 'east' : f.dx < 0 ? 'west' : f.dz > 0 ? 'south' : 'north');
for (const [kk, e] of cells) {
  if (e.kind === 'air') continue;
  const [x, y, z] = parseKey(kk);
  const sx = x - X0, sy = y - Y0, sz = z - Z0, i = idxOf(x, y, z);
  if (e.kind === 'block') {
    vox[i] = slotOf.get(e.reg + '@' + (e.meta | 0)); met[i] = 255;
    if (e.pipe) {
      const pd = (T.gtPipeDef && T.gtPipeDef(e.pipe.id)) || e.pipe;
      if (!res0.tileEntities) res0.tileEntities = new Map();
      if (!res0.blockOverrides) res0.blockOverrides = new Map();
      res0.tileEntities.set(i, {
        id: (sandbox.GTNH_PIPES && sandbox.GTNH_PIPES.teId) || 'GT_BaseMetaPipeEntity',
        kind: 'gtpipe', block: e.reg, meta: e.meta & 15,
        pipeId: pd.id, pipeKind: pd.kind, display: pd.display || pd.name,
        connections: typeof e.pipe.connections === 'number' ? e.pipe.connections : null,
        autoConnections: typeof e.pipe.connections !== 'number',
        bomBlock: [[e.reg + '@' + pd.id, 1]],
      });
      res0.blockOverrides.set(i, { name: e.reg, meta: e.meta & 15 });
    }
  } else if (e.kind === 'microMask') {
    vox[i] = MICRO_SLOT; met[i] = e.mask & 255;
    microMaterials.set(i, e.mats.map(m => m ? { name: m.name, meta: m.meta | 0 } : null));
  } else if (e.kind === 'microParts') {
    vox[i] = MICRO_SLOT; met[i] = 1;
    microPartLists.set(i, e.parts.map(p => ({ cls: p.cls, shape: p.shape, material: { name: p.material.name, meta: p.material.meta | 0 } })));
  } else if (e.kind === 'carHatch') {
    const hm = e.material && e.material.meta > 0 ? Object.assign({}, e.material, { unique: e.material.reg + '_' + e.material.meta }) : e.material;
    T.setCarpenterHatch(res0, sx, sy, sz, { material: hm, type: 'panel', facing: dirName(e.facing), high: true });
  } else if (e.kind === 'carDoor') {
    if (e.part === 'bottom') T.setCarpenterDoor(res0, sx, sy, sz, { material: e.material, type: 'panels', facing: dirName(e.facing) });
  } else if (e.kind === 'carGarage') {
    vox[i] = slotOf.get(e.reg + '@' + (e.meta | 0)); met[i] = 255;
    const f = e.facing || { dx: 0, dz: -1 };
    const ord = f.dx > 0 ? 5 : f.dx < 0 ? 4 : f.dz > 0 ? 3 : 2;
    if (!res0.tileEntities) res0.tileEntities = new Map();
    if (!res0.blockOverrides) res0.blockOverrides = new Map();
    const gm = e.material;
    res0.tileEntities.set(i, { id: 'TileEntityCarpentersGarageDoor', kind: 'garage', block: e.reg, meta: 0, data: ord << 4, opts: { material: gm, covers: { 0: gm, 1: gm, 2: gm, 3: gm, 4: gm, 5: gm, 6: gm } } });
    res0.blockOverrides.set(i, { name: e.reg, meta: 0 });
  }
}
{
  const cc = {};
  for (const e of cells.values()) if (e.kind.startsWith('car')) cc[e.kind] = (cc[e.kind] || 0) + 1;
  console.log('carpenter cells in merged store:', JSON.stringify(cc));
}
const build = T.buildSchematic(res0, pal);
const gz = zlib.gzipSync(Buffer.from(build.nbt));
fs.writeFileSync(path.join(OUT, 'tree.schematic'), gz);
console.log(`tree.schematic bounds world X[${X0}..${X1}] Y[${Y0}..${Y1}] Z[${Z0}..${Z1}] size ${W}x${H}x${L} occupied=${occupiedCount} palette=${pal.length} fileKB=${Math.round(gz.length / 1024)}`);

// tree-cut: SE quadrant (world x>=0,z>=0) above y>=1 removed (room exporter rule, world coords)
function sliceExport(clearFn, outName) {
  const voxC = vox.slice(), metC = met.slice();
  const mmC = new Map(), mplC = new Map(), teC = new Map(), boC = new Map();
  const keep = i => {
    const x = (i % W) + X0, z = (Math.floor(i / W) % L) + Z0, y = Math.floor(i / (W * L)) + Y0;
    return !clearFn(x, y, z);
  };
  for (const [i, a] of microMaterials) if (keep(i)) mmC.set(i, a);
  for (const [i, a] of microPartLists) if (keep(i)) mplC.set(i, a);
  for (const [i, t] of (res0.tileEntities || [])) if (keep(i)) { teC.set(i, t); if (res0.blockOverrides && res0.blockOverrides.has(i)) boC.set(i, res0.blockOverrides.get(i)); }
  for (let i = 0; i < vox.length; i++) if (voxC[i] && !keep(i)) { voxC[i] = 0; metC[i] = 255; }
  const r = { W, H, L, vox: voxC, met: metC, microMaterials: mmC, microPartLists: mplC };
  if (teC.size) { r.tileEntities = teC; r.blockOverrides = boC; }
  const b = T.buildSchematic(r, pal);
  fs.writeFileSync(path.join(OUT, outName), zlib.gzipSync(Buffer.from(b.nbt)));
  console.log('wrote', outName);
}
sliceExport((x, y, z) => x >= 0 && z >= 0 && y >= 1, 'tree-cut.schematic');
sliceExport((x, y, z) => {
  if (y > 90) return true;
  const r = ROOMS.find(r => y >= r.floorY && y <= r.floorY + 8);
  if (r) return (y - r.floorY) >= 6;
  if (y >= 10 && y <= 18) return (y - 10) >= 6;
  return false;
}, 'tree-plan.schematic');

/* ---------- validators ---------- */
let hardFail = 0;
const fail = msg => { hardFail++; console.log('VALIDATION FAIL:', msg); };
// V2 bore contract on merged cells
for (const r of ROOMS) {
  let radFail = 0, tanFail = 0, nRad = 0, nTan = 0;
  for (const [kk2, rec] of r.footprint) {
    const [x, z] = kk2.split(',').map(Number);
    const isTan = rec.corridor && !rec.radial;
    if (isTan) nTan++; else nRad++;
    const f = getCell(x, r.floorY, z), a1 = getCell(x, r.floorY + 1, z), a2 = getCell(x, r.floorY + 2, z);
    const microOk = e => e && (e.kind === 'microMask' || e.kind === 'microParts') && e.source === 'tgStair';
    const floorOk = f && f.kind !== 'air';
    const airOk = e => !e || e.kind === 'air' || microOk(e);
    if (!floorOk || !airOk(a1) || !airOk(a2)) { isTan ? tanFail++ : radFail++; if (radFail + tanFail <= 3) console.log(`  bore k${r.k} ${kk2} tan=${isTan} floor=${f && f.kind} a1=${a1 && a1.kind} a2=${a2 && a2.kind} a2d=${a2 ? (a2.source + '/' + a2.role + '/' + a2.reg) : '-'}`); }
  }
  // connector meets spoke: cell inward along tunnel ray at rTerm-1 rel1-2 should be air
  const [sx2, sz2] = polarCell(r.tunnelRot, Math.max(2, r.rTerm - 1));
  const spoke1 = getCell(sx2, r.floorY + 1, sz2), spoke2 = getCell(sx2, r.floorY + 2, sz2);
  const spokeOk = (!spoke1 || spoke1.kind === 'air') && (!spoke2 || spoke2.kind === 'air');
  console.log(`V2 bore k${r.k}: radial=${nRad} tangential=${nTan} radFail=${radFail} tanFail=${tanFail} spokeMeets=${spokeOk}`);
  if (radFail || tanFail || !spokeOk) fail(`bore k${r.k}`);
}
// V3 disc clear rel1-5 around each elevator (rooms + entrance + neck) and V4 chandeliers
function discCheck(cx, cz, y0, label, relLo = 1, relHi = 5) {
  const bad = [];
  for (let y = y0 + relLo; y <= y0 + relHi; y++) for (let x = cx - 3; x <= cx + 3; x++) for (let z = cz - 3; z <= cz + 3; z++) {
    if (Math.hypot(x - cx, z - cz) > 3) continue;
    const e = getCell(x, y, z);
    if (e && e.kind !== 'air') bad.push(`${x},${y},${z}:${e.kind}/${e.reg || ''}@${e.meta} ${e.role}`);
  }
  console.log(`V3 disc ${label}: ${bad.length ? 'FAIL ' + bad.slice(0, 8).join(' ') : 'OK'}`);
  if (bad.length) fail(`disc ${label}`);
  return bad.length === 0;
}
for (const r of ROOMS) {
  if (!r.elevatorPlan) { fail(`no elevator in plan ${r.id}`); continue; }
  // All room elevator cells are placed on the single world column (0,0) by the
  // room-centre offset (eccentric-elevator rooms shift the room, not the lift).
  const el = getCell(0, r.floorY, 0);
  if (!el || el.reg !== 'OpenBlocks:elevator') fail(`elevator cell k${r.k} at 0,${r.floorY},0: ${el && el.reg}`);
  discCheck(0, 0, r.floorY, `room k${r.k} ${r.id} elev(0,0)`);
  const ch = getCell(r.cx, r.floorY + 8, r.cz);
  if (!ch || ch.reg !== 'ExtraUtilities:chandelier') fail(`chandelier k${r.k} at ${r.cx},${r.floorY + 8},${r.cz}`);
  else console.log(`V4 chandelier k${r.k} OK`);
}
discCheck(0, 0, 0, 'entrance elev(0,0)', 1, 7);
discCheck(0, 0, 10, 'neck elev(0,10,0)', 1, 5);
{
  const ech = getCell(0, 9, 0);
  if (!ech || ech.reg !== 'ExtraUtilities:chandelier') fail('entrance relocated chandelier');
  else console.log('V4 entrance relocated chandelier OK');
  const nch = getCell(3, 17, 0);
  console.log('V4 neck fallback chandelier (3,17,0):', nch ? nch.reg : 'absent', '| audit:', JSON.stringify(chandelierAudit));
  if (chandelierAudit.uncoveredFromRelocated09 > 0 && (!nch || nch.reg !== 'ExtraUtilities:chandelier')) fail('neck fallback chandelier missing after failed audit');
}
// V5 support for bridge cells: 26-connectivity component must contain an anchored
// (non-bridge) solid cell. Bridge cells are BFS-expanded from seeds adjacent to any
// non-bridge solid; unreached bridge cells are floating.
{
  const solidKeys = new Set();
  for (const [kk, e] of cells) if (e.kind !== 'air') solidKeys.add(kk);
  const reached = new Set();
  const queue = [];
  const nb26 = (x, y, z) => {
    const out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dy && !dz) continue;
      out.push(key3(x + dx, y + dy, z + dz));
    }
    return out;
  };
  for (const [kk, e] of cells) {
    if (e.source !== 'bridge' || e.kind === 'air') continue;
    const [x, y, z] = parseKey(kk);
    let seeded = false;
    for (const nk of nb26(x, y, z)) {
      const n = cells.get(nk);
      if (n && n.kind !== 'air' && n.source !== 'bridge') { seeded = true; break; }
    }
    if (seeded) { reached.add(kk); queue.push(kk); }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, y, z] = parseKey(queue[qi]);
    for (const nk of nb26(x, y, z)) {
      if (reached.has(nk)) continue;
      const n = cells.get(nk);
      if (n && n.source === 'bridge' && n.kind !== 'air') { reached.add(nk); queue.push(nk); }
    }
  }
  const badByRole = {}, badList = [];
  let bridgeTotal = 0;
  for (const [kk, e] of cells) {
    if (e.source !== 'bridge' || e.kind === 'air') continue;
    bridgeTotal++;
    if (!reached.has(kk)) { badByRole[e.role] = (badByRole[e.role] || 0) + 1; if (badList.length < 14) badList.push(kk + ' ' + e.role); }
  }
  console.log(`V5 bridge support (26-component to anchored): total=${bridgeTotal} unsupported=${bridgeTotal - reached.size} byRole=${JSON.stringify(badByRole)} examples=${badList.join(' ')}`);
  if (bridgeTotal - reached.size > 0) fail('bridge support');
}
// V6 micro caps + sizes
{
  let bad = 0, maxParts = 0, totalMicro = 0;
  for (const [kk, e] of cells) {
    if (e.kind === 'microMask') {
      totalMicro++; let n = 0; for (let b = 0; b < 8; b++) if (e.mask & (1 << b)) n++;
      maxParts = Math.max(maxParts, n);
      if (n >= 250) { bad++; console.log('micro cap', kk, n); }
    } else if (e.kind === 'microParts') {
      totalMicro++; maxParts = Math.max(maxParts, e.parts.length);
      if (e.parts.length >= 250) { bad++; console.log('micro cap', kk, e.parts.length); }
      for (const p of e.parts) { const sz = (p.shape >> 4) & 15; if (sz < 1 || sz > 7) { bad++; console.log('micro size bad', kk, p.shape); } }
    }
  }
  console.log(`V6 micro: cells=${totalMicro} maxParts=${maxParts} bad=${bad}`);
  if (bad) fail('micro caps');
}
// V7 texture audit vs GTNH_META
{
  const META = sandbox.GTNH_META || {};
  const bad = [];
  const TEX = sandbox.GTNH_TEXTURES || {};
  const TE_MODEL = new Set(['IC2:blockElectric', 'IC2:blockGenerator']); // room builder texCheck exemption (TESR models)
  const checkSpec = (name, meta, where) => {
    if (name === 'ForgeMultipart:block' || /^CarpentersBlocks:/.test(name)) return;
    const m = META[name];
    if (!m) { bad.push(`${where} ${name}@${meta} no-meta-entry`); return; }
    const icon = m.icons && m.icons[meta & 15];
    if (!icon) { if (!TE_MODEL.has(name)) bad.push(`${where} ${name}@${meta} null-icon`); return; }
    if (TEX && !(icon in TEX)) bad.push(`${where} ${name}@${meta} icon-not-in-textures:${icon}`);
  };
  for (const kk of paletteReport) {
    const at2 = kk.lastIndexOf('@');
    checkSpec(kk.slice(0, at2), Number(kk.slice(at2 + 1)), 'palette');
  }
  for (const e of cells.values()) {
    if (e.kind === 'microMask') e.mats.forEach((m, b) => { if (m && (e.mask & (1 << b))) checkSpec(m.name, m.meta, 'microMask'); });
    if ((e.kind === 'carHatch' || e.kind === 'carDoor' || e.kind === 'carGarage') && e.material) checkSpec(e.material.reg, e.material.meta, 'carpenter-material');
  }
  const uniqBad = [...new Set(bad)];
  console.log(`V7 texture audit: paletteSpecs=${paletteReport.length} failures=${uniqBad.length} ${uniqBad.slice(0, 15).join(' | ')}`);
  if (uniqBad.length) fail('texture audit');
}
// V8+V9 schematic roundtrip + micro test cells
{
  const root = T.parseNBT(new Uint8Array(zlib.gunzipSync(gz)));
  let nonAir = 0; const AB = root.AddBlocks;
  for (let v = 0; v < root.Blocks.length; v++)
    if (root.Blocks[v] || (AB && ((AB[v >> 1] >> ((v & 1) ? 0 : 4)) & 15))) nonAir++;
  console.log(`V8 roundtrip: ${root.Width}x${root.Height}x${root.Length} nonAir=${nonAir} expected=${occupiedCount} tiles=${(root.TileEntities || []).length}`);
  if (!(root.Width === W && root.Height === H && root.Length === L && nonAir === occupiedCount)) fail('roundtrip size/count');
  const tilesByPos = new Map();
  for (const t of (root.TileEntities || [])) tilesByPos.set(t.x + ',' + t.y + ',' + t.z, t);
  function tileAtWorld(x, y, z) { return tilesByPos.get((x - X0) + ',' + (y - Y0) + ',' + (z - Z0)); }
  // TG ribbon test cell: first ribbon cell with a bark corner
  let ribbonTest = null;
  for (const c of tgRibbon) if (c.entry && c.entry.mats && c.entry.mats.some(v => v != null)) { ribbonTest = c; break; }
  if (ribbonTest) {
    const t = tileAtWorld(ribbonTest.x, ribbonTest.y, ribbonTest.z);
    const e = getCell(ribbonTest.x, ribbonTest.y, ribbonTest.z);
    console.log(`V9 TG ribbon test cell (${ribbonTest.x},${ribbonTest.y},${ribbonTest.z}) mask=${e && e.mask} tileParts=${t ? (t.parts || []).length : 'none'} partMats=${t ? (t.parts || []).map(p => p.material).join('|') : ''}`);
    if (!t || !t.parts || !e || (t.parts.length !== [...Array(8).keys()].filter(b => e.mask & (1 << b)).length)) fail('TG ribbon micro tile');
  }
  // room parts test cell: a 03 microParts cell surviving merge (rot 180)
  {
    const r = ROOMS[0];
    let tested = 0;
    for (const mc of (r.plan.microblocks || [])) {
      if (!mc.part || mc.part.type !== 'parts') continue;
      const [wx, wz] = rotXZ(mc.x, mc.z, r.q), wy = mc.y + r.floorY;
      const e = getCell(wx, wy, wz);
      if (!e || e.kind !== 'microParts' || e.source !== 'room:' + r.id) continue;
      const t = tileAtWorld(wx, wy, wz);
      const ok = t && t.parts && t.parts.length === e.parts.length &&
        e.parts.every(p => t.parts.some(tp => tp.id === p.cls && tp.shape === p.shape));
      console.log(`V9 room parts test cell plan(${mc.x},${mc.y},${mc.z})->world(${wx},${wy},${wz}) parts=${e.parts.length} tile=${t ? (t.parts || []).length : 'none'} match=${ok}`);
      if (!ok) fail('room parts micro tile');
      tested++;
      if (tested >= 1) break;
    }
    if (!tested) console.log('V9 room parts test: no surviving 03 parts cell found (see floorSkin counts)');
  }
  // entrance micro test cell
  {
    let tested = 0;
    for (const mc of (entrance.micro || [])) {
      const e = getCell(mc.x, mc.y, mc.z);
      if (!e || e.kind !== 'microParts' || e.source !== 'entrance') continue;
      const t = tileAtWorld(mc.x, mc.y, mc.z);
      const ok = t && t.parts && t.parts.length === e.parts.length && e.parts.every(p => t.parts.some(tp => tp.id === p.cls && tp.shape === p.shape));
      console.log(`V9 entrance micro test cell (${mc.x},${mc.y},${mc.z}) parts=${e.parts.length} tile=${t ? (t.parts || []).length : 'none'} match=${ok}`);
      if (!ok) fail('entrance micro tile');
      tested++;
      if (tested >= 1) break;
    }
    if (!tested) fail('no entrance micro test cell');
  }
}
for (const fn of ['tree-cut.schematic', 'tree-plan.schematic']) {
  const rr = T.parseNBT(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(OUT, fn)))));
  let na = 0; const AB2 = rr.AddBlocks;
  for (let v = 0; v < rr.Blocks.length; v++) if (rr.Blocks[v] || (AB2 && ((AB2[v >> 1] >> ((v & 1) ? 0 : 4)) & 15))) na++;
  console.log(`slice ${fn}: ${rr.Width}x${rr.Height}x${rr.Length} nonAir=${na}`);
  if (!(rr.Width === W && rr.Height === H && rr.Length === L)) fail(fn + ' dims');
}
console.log('palette (slot order, micro pinned at slot ' + MICRO_SLOT + '):');
paletteReport.forEach((s, i) => console.log(`  ${MICRO_SLOT + 1 + i} ${s}`));
console.log(hardFail ? `BUILD DONE WITH ${hardFail} VALIDATION FAILURES` : 'BUILD OK - all hard validators pass');
process.exitCode = hardFail ? 1 : 0;
