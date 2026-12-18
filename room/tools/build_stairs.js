#!/usr/bin/env node
/* STEP 1 — build the stair/trunk plan with the forked Tower generator.
   Reads:  room/tools/stack.json + each room's plan.json/metadata.json
   Writes: room/tree/stairs.json (stairs, tunnels, neck, doors, footprint, layout;
           contains NO room interiors and NO exterior bark shell — those are merged
           later by build_tree.js together with the separate room files).
   Rebuild from repo root: node room/tools/build_stairs.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const STACK = require('./tree_stack');
const { ROOT } = STACK;
const BUILD = __dirname;
const FORK = path.join(BUILD, 'tree_fork');
const OUT = path.join(BUILD, '..', 'tree');
fs.mkdirSync(OUT, { recursive: true });

/* ---------- sandbox loader (view.html core + forked generator) ---------- */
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
vm.runInContext(fs.readFileSync(path.join(FORK, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'fork/stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(FORK, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'fork/generate_v2.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.buildSchematic !== 'function') { console.error('TowerGen.buildSchematic missing'); process.exit(2); }
const SI = T.SLOT_INDEX;
const SLOT_BY_IDX = {};
(T.SLOTS || []).forEach((s, i) => { SLOT_BY_IDX[i + 1] = s.key; });

const stack = STACK.loadStack();
const sch = STACK.makeSchedule(stack);

const TG_PARAMS = Object.assign({}, T.DEFAULT_PARAMS, {
  seed: 2929, stairStartDeg: 60, floorSpacing: 9, towerHeight: 72, plenumHeight: 2,
  stairWidth: 2, stairGap: 0, balconyEvery: 0, grandBalconyFloor: 0,
  wallNoise: 1, accentAmount: 0.1, rootCount: 7, rootLength: 11, entranceDeg: 20,
  stairSupport: 1, stairEnvelope: 8, stairSync: 1.5, stairFloatThick: 1.5,
  stairClearance: 0, stairBarkCut: 0, stairRisePerCell: 1, doorLead: 0.25, microblocks: 1,
  mesaHeight: 18, towerRadius: 13,
  windowsPerFloor: 0, accessPanels: 0, riserCount: 0, floorBelts: 0, cableTunnel: 0,
  maintenanceShaft: 0, elevatorSupport: 0, desertElevator: 0, branchCount: 0,
  stairBranches: 0, canopyRadius: 19, vineDensity: 0, glowAmount: 0,
});

/* ---------- iterate rotations <-> eccentric room centres ----------
   Rotation rule: pick q (multiple of 90) minimizing |wrap180(tunnelPlan + q*90 -
   direction from the room's shifted centre to the stair door)|. Because a room's
   centre = -rot(elevatorOffset, q), re-run the generator until rotations settle. */
let q0 = stack.floors.map(() => 0);
let tg = null, doors = null, converged = false;
for (let iter = 0; iter < 8; iter++) {
  STACK.applyRotations(stack, q0);
  const stackRooms = stack.floors.map(f => ({ k: f.k, R: f.R, cx: f.cx, cz: f.cz }));
  tg = T.generate(Object.assign({}, TG_PARAMS, {
    stackRooms, neckRadius: stack.neckRadius, roomRot: q0,
    roomTunnelDeg: stack.floors.map(f => f.tunnelPlan),
  }));
  if (tg.info.floors !== stack.floors.length) { console.error('FAIL floors != stack', tg.info.floors); process.exit(1); }
  if (tg.info.stairStepCheck.violations !== 0) { console.error('FAIL stairStepCheck', tg.info.stairStepCheck); process.exit(1); }
  doors = tg.info.debug.doors.slice().sort((a, b) => a.k - b.k);
  const qNext = [];
  for (const f of stack.floors) {
    const d = doors.find(x => x.k === f.k);
    const angleFromCenter = STACK.rad2deg(Math.atan2(d.cz - f.cz, d.cx - f.cx));
    let bestM = 0, bestRes = 1e9;
    for (let m = 0; m < 4; m++) {
      const res = STACK.wrap180(f.tunnelPlan + m * 90 - angleFromCenter);
      if (Math.abs(res) < Math.abs(bestRes)) { bestRes = res; bestM = m; }
    }
    qNext.push(bestM);
  }
  if (qNext.every((q, i) => q === q0[i])) { converged = true; break; }
  q0 = qNext;
}
if (!converged) { console.error('FAIL rotation iteration did not converge'); process.exit(1); }
STACK.applyRotations(stack, q0);
const api = tg.stairAPI;
const tgIdx = (x, yTG, z) => (yTG * tg.L + (z + tg.half)) * tg.W + (x + tg.half);
const tgSlotAt = (x, wy, z) => { const yTG = wy + 8; return (x >= -tg.half && x <= tg.half && z >= -tg.half && z <= tg.half && yTG >= 0 && yTG < tg.H) ? tg.vox[tgIdx(x, yTG, z)] : 0; };
const tgMetAt = (x, wy, z) => { const yTG = wy + 8; return tg.met[tgIdx(x, yTG, z)]; };
const pathTG = tg.info.debug.path || [];

console.log(`stairs: N=${stack.floors.length} stairStepCheck=${JSON.stringify(tg.info.stairStepCheck)} footAz=${STACK.rad2deg(Math.atan2(pathTG[0].z, pathTG[0].x)).toFixed(1)}`);

/* per-room world rotation/centre/doors/footprints */
const layout = [];
const roomsWorld = [];
for (const f of stack.floors) {
  const d = doors.find(x => x.k === f.k);
  const doorDeg = STACK.rad2deg(d.angle);
  const angleFromCenter = STACK.rad2deg(Math.atan2(d.cz - f.cz, d.cx - f.cx));
  const residual = STACK.wrap180(f.tunnelPlan + f.q * 90 - angleFromCenter);
  const tunnelRot = (f.tunnelPlan + f.q * 90) % 360;
  const squares = api.doorSquares(d).map(sq => sq.map(([x, z]) => [x | 0, z | 0]));
  const footprint = [];
  const seen = new Set();
  for (const sq of squares) for (const [x, z] of sq) {
    const rg = sch.RGroom(f, x, z);
    if (rg > 3) continue;
    const kk = x + ',' + z;
    let rec = seen.has(kk) ? footprint.find(e => e.kk === kk) : null;
    if (!rec) {
      rec = { kk, x, z, rgRoom: rg, radial: rg < 3, corridor: rg === 3 };
      footprint.push(rec); seen.add(kk);
    } else {
      rec.radial = rec.radial || rg < 3; rec.corridor = rec.corridor || rg === 3;
    }
  }
  const rec = {
    k: f.k, id: f.id, floorY: f.floorY, R: f.R, Rroom: f.R,
    tunnelPlan: f.tunnelPlan, q: f.q, rotDeg: f.rotDeg, residual,
    cx: f.cx, cz: f.cz,
    elevatorLocal: f.elevatorLocal,
    tunnelRot, rTerm: f.R - 3,
    door: { k: d.k, ys: d.ys, cx: d.cx, cz: d.cz, nx: d.nx, nz: d.nz, angle: d.angle },
    doorDeg, angleFromCenter, squares, footprint: footprint.map(({ kk, ...r }) => r),
    stairWall: f.stairWall, floorMat: f.floorMat,
  };
  layout.push(rec); roomsWorld.push(rec);
  console.log(`stairs room k${rec.k} ${rec.id} R${rec.R} q=${rec.q} (${rec.rotDeg}deg) centre=(${rec.cx},${rec.cz}) door=${doorDeg.toFixed(1)} tunnelRot=${tunnelRot} residual=${residual.toFixed(1)} footprint=${rec.footprint.length}`);
}
const layoutById = Object.fromEntries(layout.map(r => [r.id, r]));
function roomByWorldY(wy) { return layout.find(r => wy >= r.floorY - 1 && wy <= r.floorY + 5); }
function floorMatOf(id) { return layoutById[id] && layoutById[id].floorMat ? layoutById[id].floorMat : { name: 'minecraft:planks', meta: 5 }; }
const SPEC = {
  greatwoodPlanks: { name: 'Thaumcraft:blockWoodenDevice', meta: 6 },
  greatwoodLog: { name: 'Thaumcraft:blockMagicalLog', meta: 0 },
  arcane6: { name: 'Thaumcraft:blockCosmeticSolid', meta: 6 },
  arcane11: { name: 'Thaumcraft:blockCosmeticSolid', meta: 11 },
  livingrock0: { name: 'Botania:livingrock', meta: 0 },
  glowstone: { name: 'minecraft:glowstone', meta: 0 },
};

/* ---------- TG extraction (stairs/neck/tunnel footprint only) ---------- */
// B) neck discs/walls (world 10..18)
const tgNeck = [];
for (let wy = 10; wy <= 18; wy++) for (let z = -18; z <= 18; z++) for (let x = -18; x <= 18; x++) {
  const sk = SLOT_BY_IDX[tgSlotAt(x, wy, z)]; if (!sk) continue;
  let spec = null, role = null;
  if (wy === 10 && sk === 'floor') { spec = SPEC.arcane6; role = 'tgNeckFloor'; }
  else if (wy === 10 && sk === 'innerWall') { spec = SPEC.livingrock0; role = 'tgNeckFloorRing'; }
  else if (wy >= 11 && wy <= 15 && sk === 'innerWall') { spec = SPEC.livingrock0; role = 'tgNeckWall'; }
  else if (wy === 16 && sk === 'ceiling') { spec = SPEC.arcane11; role = 'tgNeckCeiling'; }
  if (spec) tgNeck.push({ x, y: wy, z, entry: blockEntry(spec, role, 'tgNeck') });
}
// C) ribbon micros
function tgMicroMats(x, wy, z) {
  const i = tgIdx(x, wy + 8, z);
  const arr = tg.microMaterials ? tg.microMaterials.get(i) : null;
  const nearest = layout.find(r => wy >= r.floorY - 1 && wy <= r.floorY + 5);
  const mats = new Array(8).fill(null);
  for (let b = 0; b < 8; b++) {
    let spec = SPEC.greatwoodPlanks;
    if (arr && arr[b] != null) {
      const sk = SLOT_BY_IDX[arr[b]];
      if (sk === 'bark' || sk === 'barkAccent' || sk === 'magicRoot') spec = SPEC.greatwoodLog;
      else if (sk === 'stairFull') spec = SPEC.greatwoodPlanks;
      else if (sk === 'floor') spec = nearest ? nearest.floorMat : SPEC.greatwoodPlanks;
      else if (sk) spec = SPEC.greatwoodPlanks;
    }
    mats[b] = spec;
  }
  return mats;
}
const tgRibbon = [];
for (let wy = 10; wy <= 82; wy++) for (let z = -24; z <= 24; z++) for (let x = -24; x <= 24; x++) {
  if (tgSlotAt(x, wy, z) !== SI.micro) continue;
  tgRibbon.push({ x, y: wy, z, entry: { kind: 'microMask', mask: tgMetAt(x, wy, z) & 255, mats: tgMicroMats(x, wy, z), role: 'tgRibbon', source: 'tgStair' } });
}
// D) tunnel floors from TG vox within footprints; E) glow cells
const tgTunnelFloors = [], tgGlow = [];
for (const r of layout) {
  const wy = r.floorY;
  for (const rec of r.footprint) {
    const { x, z } = rec;
    const sk = SLOT_BY_IDX[tgSlotAt(x, wy, z)];
    if (sk === 'stairFull') tgTunnelFloors.push({ x, y: wy, z, entry: blockEntry(SPEC.greatwoodPlanks, 'tgTunnelFloorFull', 'tgStair'), seg: rec.corridor && !rec.radial ? 'corridor' : 'radial', k: r.k });
    else if (sk === 'floor') tgTunnelFloors.push({ x, y: wy, z, entry: blockEntry(r.floorMat, 'tgTunnelFloorRoom', 'tgStair'), seg: rec.corridor && !rec.radial ? 'corridor' : 'radial', k: r.k });
    if (rec.rgRoom < 3 && SLOT_BY_IDX[tgSlotAt(x, wy + 3, z)] === 'glow')
      tgGlow.push({ x, y: wy + 3, z, entry: blockEntry(SPEC.glowstone, 'tgGlow', 'tgStair'), k: r.k });
  }
}
// F) backing / cavity panels candidates
const tgBacking = [];
for (let wy = 10; wy <= 82; wy++) for (let z = -20; z <= 20; z++) for (let x = -20; x <= 20; x++) {
  const slot = tgSlotAt(x, wy, z); if (!slot) continue;
  const sk = SLOT_BY_IDX[slot], rgB = sch.RGy(x, z, wy);
  if (((sk === 'bark' || sk === 'barkAccent') && tgMetAt(x, wy, z) === 0 && rgB >= 1 && rgB <= 2))
    tgBacking.push({ x, y: wy, z, type: 'barkBack' });
  else if (sk === 'innerWall' && rgB === 1)
    tgBacking.push({ x, y: wy, z, type: 'panel' });
}
function blockEntry(spec, role, source, extra) { return Object.assign({ kind: 'block', reg: spec.name, meta: spec.meta | 0, role, source }, extra || {}); }

const out = {
  generatedBy: 'room/tools/build_stairs.js',
  stack: { neckRadius: stack.neckRadius, floors: layout },
  tg: {
    seed: 2929, floors: stack.floors.length, y0: tg.info.y0,
    stairStepCheck: tg.info.stairStepCheck,
    footAzDeg: STACK.rad2deg(Math.atan2(pathTG[0].z, pathTG[0].x)),
    path: pathTG.map(p => ({ x: p.x, z: p.z, Y: p.Y, H2: p.H2, kind: p.kind })),
    microSlot: SI.micro,
  },
  // extracted cells (each already in final merge {kind,reg,meta,role,source,...} shape)
  tgNeck, tgRibbon, tgTunnelFloors, tgGlow, tgBacking,
};
fs.writeFileSync(path.join(OUT, 'stairs.json'), JSON.stringify(out));
console.log(`wrote room/tree/stairs.json: neck=${tgNeck.length} ribbon=${tgRibbon.length} tunnelFloors=${tgTunnelFloors.length} glow=${tgGlow.length} backingCand=${tgBacking.length} path=${pathTG.length}`);
