#!/usr/bin/env node
/* Export each room plan as a classic .schematic + cameras.json for the real-Minecraft renderer.
   REUSES the tower export path (view.html core buildSchematic, loaded exactly like
   ../validate_export.js) so schematic/microblock fixes stay in one place.
   - Full blocks: one palette slot per distinct reg@meta (kind 'block', met=255).
   - Micro cover panels on air cells (wall rail / sill): exported as FMP corner parts
     (mask = the 4 corners on the panel face) via res.microMaterials per-corner objects.
   - Floor-skin covers (cell already has a full block): NOT in the schematic vox; listed in
     cameras.json overrides.floorSkin for the in-game pass.
   - Carpenters blocks: written as their base block; material+facing listed in
     cameras.json overrides.carpenterCells (TE material NBT pending in-game refinement).
   Usage: node room/tools/export_schematics.js [roomId] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const ROOMDIR = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.document = undefined;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_ids.js'), 'utf8'), sandbox, { filename: 'gtnh_ids.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'generate_v2.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.buildSchematic !== 'function') { console.error('TowerGen.buildSchematic missing'); process.exit(2); }
const MICRO_SLOT = T.SLOT_INDEX.micro;

const X0 = -18, Y0 = -1, Z0 = -18, W = 37, H = 10, L = 37;   // plan coords -> schematic indices (+18,+1,+18); height includes plenum chandelier at y8
const OFF = [18, 1, 18];
const faceMask = f => {
  if (f.up) return 0x33;                       // bottom corners (bits 0,1,4,5): cover hugging the top face of the block below
  if (f.dx > 0) return 0xAA; if (f.dx < 0) return 0x55;
  if (f.dz > 0) return 0xF0; return 0x0F;
};
function camPair(name, pos, tgt) {
  const d = [tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]];
  const len = Math.hypot(...d);
  return {
    name,
    position: pos.map((v, i) => +(v + OFF[i]).toFixed(2)),
    target: tgt.map((v, i) => +(v + OFF[i]).toFixed(2)),
    direction: d.map(v => +(v / len).toFixed(4)),
    yawDeg: +(Math.atan2(-d[0], d[2]) * 180 / Math.PI).toFixed(2),
    pitchDeg: +(Math.atan2(-d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI).toFixed(2),
  };
}
const only = process.argv[2] || null;
let failures = 0;
for (const roomId of fs.readdirSync(ROOMDIR).filter(d => /^\d\d-/.test(d)).sort()) {
  if (only && roomId !== only) continue;
  const plan = JSON.parse(fs.readFileSync(path.join(ROOMDIR, roomId, 'plan.json'), 'utf8'));
  const idx = (x, y, z) => ((y - Y0) * L + (z - Z0)) * W + (x - X0);
  // palette: micro slot fixed by core; block slots after it
  const distinct = new Map();
  for (const b of plan.blocks) {
    const k = b.reg + '@' + b.meta;
    if (!distinct.has(k)) distinct.set(k, { name: b.reg, meta: b.meta, kind: 'block' });
  }
  const pal = [];
  for (let i = 0; i < MICRO_SLOT - 1; i++) pal.push({ name: 'minecraft:air', meta: 0, kind: 'block' });
  pal.push({ name: 'ForgeMultipart:block', meta: 0, kind: 'micro' });
  const slotOf = new Map();
  for (const [k, e] of distinct) { slotOf.set(k, pal.length + 1); pal.push(e); }
  const vox = new Uint8Array(W * H * L), met = new Uint8Array(W * H * L).fill(255);
  const microMaterials = new Map();
  const occupied = new Set();
  for (const b of plan.blocks) {
    const i = idx(b.x, b.y, b.z);
    vox[i] = slotOf.get(b.reg + '@' + b.meta); met[i] = 255; occupied.add(i);
  }
  const floorSkin = [], microExported = [];
  for (const mc of (plan.microblocks || [])) {
    const i = idx(mc.x, mc.y, mc.z);
    if (occupied.has(i)) { floorSkin.push(mc); continue; }
    const mask = faceMask(mc.part.face);
    vox[i] = MICRO_SLOT; met[i] = mask; occupied.add(i);
    const arr = new Array(8).fill(null);
    for (let b = 0; b < 8; b++) if (mask & (1 << b)) arr[b] = { name: mc.reg, meta: mc.meta };
    microMaterials.set(i, arr);
    microExported.push(mc);
  }
  const res = { W, H, L, vox, met, microMaterials };
  const build = T.buildSchematic(res, pal);
  const gz = zlib.gzipSync(Buffer.from(build.nbt));
  const outPath = path.join(ROOMDIR, roomId, 'room.schematic');
  fs.writeFileSync(outPath, gz);
  // roundtrip validation with the tower's own parser
  const root = T.parseNBT(new Uint8Array(zlib.gunzipSync(gz)));
  const tiles = (root.TileEntities || []).length;
  let nonAir = 0; for (const v of root.Blocks) if (v) nonAir++;
  const ok = root.Width === W && root.Height === H && root.Length === L && nonAir === occupied.size;
  if (!ok) { failures++; console.log('FAIL', roomId, { w: root.Width, h: root.Height, l: root.Length, nonAir, expect: occupied.size }); }
  const detailOp = (plan.openings || []).find(o => o.name === 'balcony') || (plan.openings || []).find(o => o.name.startsWith('window')) || (plan.openings || [])[0];
  const da = (detailOp ? detailOp.relAngleDeg : 0) * Math.PI / 180;
  const cameras = [
    camPair('cutaway', [21, 17, 21], [0, 2.5, 0]),
    camPair('interior', [-2.6, 3.4, 4.2], [9, 1.9, -1.2]),
    camPair('top', [0, 34, 0.02], [0, 0, 0]),
    camPair('detail', [Math.cos(da) * 1.8, 3.1, Math.sin(da) * 1.8], [Math.cos(da) * 12, 2.3, Math.sin(da) * 12]),
  ];
  const carpenterCells = plan.blocks.filter(b => b.textureViaMaterial).map(b => ({
    x: b.x, y: b.y, z: b.z, reg: b.reg, meta: b.meta, role: b.role,
    material: b.material, facing: b.facing || null,
    planCell: [b.x - X0, b.y - Y0, b.z - Z0],
  }));
  const cams = {
    room: roomId,
    schematic: 'room.schematic',
    exportedBy: 'room/tools/export_schematics.js reusing tower buildSchematic (view.html core) - single code path',
    coordinateConvention: {
      schematic: 'classic .schematic, Width=37 Height=10 Length=37 (includes plenum chandelier layer); block index (i,j,k) centre at (i+0.5, j+0.5, k+0.5) in schematic space',
      planToSchematic: 'plan cell (x,y,z) -> schematic block (x+18, y+1, z+18); plan y in [-1..6], x/z in [-18..18]',
      cameraPositions: 'given in schematic space (block-centre convention above); renderer world pos + (18,1,18)',
      yawPitch: 'Minecraft convention: yawDeg = atan2(-dx, dz) (0 = +Z/south, -90 = +X/east, 180 = -Z/north); pitchDeg = atan2(-dy, hypot(dx,dz)) (positive = looking down). direction[] is authoritative if ambiguous.',
    },
    elevatorCellPlan: [0, 0, 0],
    elevatorDye: 'purple (dye every elevator in the tower)',
    cameras,
    overrides: {
      carpenterCells,
      carpenterNote: 'Schematic contains the base Carpenter block (meta 0). Apply material+facing in-game (or via TE NBT once the exact method is refined): material is copied texture/block, facing is the inward normal.',
      floorSkinCount: floorSkin.length,
      floorSkinSample: floorSkin.slice(0, 5).map(mc => ({ x: mc.x, y: mc.y, z: mc.z, material: mc.reg + '@' + mc.meta, part: mc.part })),
      floorSkinNote: 'Microblock cover skins share the cell with a full block, so they cannot both be in the schematic vox. They are listed here for the in-game pass; the schematic floor cell is the plain field block.',
      microExportedAsCorners: microExported.length,
      microNote: 'Wall-rail/sill covers on air cells are exported as FMP mcr_cnr corner parts (4 corners on the panel face, half-cell deep) via the tower microblock path - chunkier than the planned 2/8 cover panel; refine in-game if a true cover part is wanted.',
    },
    boundsPlanCoords: { x: [-18, 18], y: [-1, 8], z: [-18, 18] },
    note: 'Room slice only (no bark shell; tower generator provides bark/stairs/plenum). Balcony deck stub outside RG0 is included.',
  };
  fs.writeFileSync(path.join(ROOMDIR, roomId, 'cameras.json'), JSON.stringify(cams, null, 1));
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + roomId + ': schematic ' + Math.round(gz.length / 1024) + ' KB, blocks=' + nonAir +
    ' tileEntities(micro)=' + tiles + ' carpenterCells=' + carpenterCells.length + ' floorSkin=' + floorSkin.length);
}
process.exitCode = failures ? 1 : 0;
