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
if (fs.existsSync(path.join(ROOT, 'gtnh_pipes.js')))
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'gtnh_pipes.js'), 'utf8'), sandbox, { filename: 'gtnh_pipes.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'generate_v2.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.buildSchematic !== 'function') { console.error('TowerGen.buildSchematic missing'); process.exit(2); }
const MICRO_SLOT = T.SLOT_INDEX.micro;

const X0 = -18, Y0 = -1, Z0 = -18, W = 37, H = 10, L = 37;   // plan coords -> schematic indices (+18,+1,+18); height includes plenum chandelier at y8
const OFF = [18, 1, 18];
const faceMask = f => {
  if (f.dy > 0) return 0xCC;                   // top corners: panel on top face of this cell
  if (f.dy < 0) return 0x33;                   // bottom corners: panel on bottom face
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
  const isDoor = b => b.reg === 'CarpentersBlocks:blockCarpentersDoor';
  const isGarage = b => b.reg === 'CarpentersBlocks:blockCarpentersGarageDoor';
  const isHatch = b => b.reg === 'CarpentersBlocks:blockCarpentersHatch';
  const microPartLists = new Map();
  const res0 = { W, H, L, vox, met, microMaterials, microPartLists };
  for (const b of plan.blocks) {
    if (isDoor(b) || isGarage(b) || isHatch(b)) continue;   // placed via Carpenter tile helpers below
    const i = idx(b.x, b.y, b.z);
    vox[i] = slotOf.get(b.reg + '@' + b.meta); met[i] = 255; occupied.add(i);
    if (b.pipe) {
      // GT pipes share gt.blockmachines + a tier metadata; the tile entity carries
      // the actual pipe id and mConnections (the pipe's whole facing).
      const pd = T.gtPipeDef(b.pipe.id) || b.pipe;
      if (!res0.tileEntities) res0.tileEntities = new Map();
      if (!res0.blockOverrides) res0.blockOverrides = new Map();
      res0.tileEntities.set(i, {
        id: (sandbox.GTNH_PIPES && sandbox.GTNH_PIPES.teId) || 'GT_BaseMetaPipeEntity',
        kind: 'gtpipe', block: b.reg, meta: b.meta & 15,
        pipeId: pd.id, pipeKind: pd.kind, display: pd.display || pd.name,
        connections: typeof b.pipe.connections === 'number' ? b.pipe.connections : null,
        autoConnections: typeof b.pipe.connections !== 'number',
        bomBlock: [[b.reg + '@' + pd.id, 1]],
      });
      res0.blockOverrides.set(i, { name: b.reg, meta: b.meta & 15 });
    }
  }
  // Carpenter blocks: real TEBase tiles (material cover 6 + cbMetadata), via the tower exporter helpers.
  const dirName = f => !f ? 'north' : (f.dx > 0 ? 'east' : f.dx < 0 ? 'west' : f.dz > 0 ? 'south' : 'north');
  // Plan materials are {reg,meta}; tower microMaterialSpec accepts {name,meta} or {reg,meta} (merged helper).
  const doorCols = new Map();
  for (const b of plan.blocks) {
    const sx = b.x - X0, sy = b.y - Y0, sz = b.z - Z0;
    if (isHatch(b)) {
      // Hatch material lookup keys on cbUniqueId in FMP-key form (name_meta when
      // meta>0); the suffixless registry name renders checker for meta>0 (07 bronze hatch).
      const hm = b.material && b.material.meta > 0
        ? Object.assign({}, b.material, { unique: (b.material.reg || b.material.name) + '_' + b.material.meta })
        : b.material;
      T.setCarpenterHatch(res0, sx, sy, sz, { material: hm, type: 'panel', facing: dirName(b.facing), high: true });
      occupied.add(idx(b.x, b.y, b.z));
    } else if (isDoor(b)) {
      const k = b.x + ',' + b.z;
      if (!doorCols.has(k) || b.y < doorCols.get(k).y) doorCols.set(k, b);
    } else if (isGarage(b)) {
      const i = idx(b.x, b.y, b.z);
      vox[i] = slotOf.get(b.reg + '@' + b.meta); met[i] = 255; occupied.add(i);
      const f = b.facing || { dx: 0, dz: -1 };
      const ord = f.dx > 0 ? 5 : f.dx < 0 ? 4 : f.dz > 0 ? 3 : 2;
      if (!res0.tileEntities) res0.tileEntities = new Map();
      if (!res0.blockOverrides) res0.blockOverrides = new Map();
      const gm = b.material;
      res0.tileEntities.set(i, { id: 'TileEntityCarpentersGarageDoor', kind: 'garage', block: b.reg, meta: 0,
        data: ord << 4, opts: { material: gm, covers: { 0: gm, 1: gm, 2: gm, 3: gm, 4: gm, 5: gm, 6: gm } } });
      res0.blockOverrides.set(i, { name: b.reg, meta: 0 });
    }
  }
  for (const b of doorCols.values()) {
    T.setCarpenterDoor(res0, b.x - X0, b.y - Y0, b.z - Z0, { material: b.material, type: 'panels', facing: dirName(b.facing) });
    occupied.add(idx(b.x, b.y, b.z)); occupied.add(idx(b.x, b.y + 1, b.z));
  }
  const floorSkin = [], microExported = [];
  for (const mc of (plan.microblocks || [])) {
    const i = idx(mc.x, mc.y, mc.z);
    if (occupied.has(i)) { floorSkin.push(mc); continue; }
    if (mc.part.type === 'parts') {
      // Generic FMP parts (face/edge/corner, variable size) via res.microPartLists;
      // met bit0 set only to mark the cell occupied (tower bypass reads the part list).
      const CLS = { face: 'mcr_face', edge: 'mcr_edge', corner: 'mcr_cnr' };
      const list = mc.part.parts.map(p => ({ cls: CLS[p.kind], shape: ((p.size & 15) << 4) | (p.idx & 15),
        material: { name: p.reg, meta: p.meta | 0 } }));
      vox[i] = MICRO_SLOT; met[i] = 1; occupied.add(i);
      microPartLists.set(i, list);
      microExported.push(mc);
      continue;
    }
    let mask; const arr = new Array(8).fill(null);
    if (mc.part.type === 'corners') {
      mask = 0;
      mc.part.corners.forEach((c, b) => { if (c) { mask |= (1 << b); arr[b] = { name: c.reg, meta: c.meta }; } });
    } else {
      mask = faceMask(mc.part.face);
      for (let b = 0; b < 8; b++) if (mask & (1 << b)) arr[b] = { name: mc.reg, meta: mc.meta };
    }
    vox[i] = MICRO_SLOT; met[i] = mask; occupied.add(i);
    microMaterials.set(i, arr);
    microExported.push(mc);
  }
  const res = res0;   // carries tileEntities/blockOverrides from the Carpenter helpers
  const build = T.buildSchematic(res, pal);
  const gz = zlib.gzipSync(Buffer.from(build.nbt));
  const outPath = path.join(ROOMDIR, roomId, 'room.schematic');
  fs.writeFileSync(outPath, gz);
  // cut schematic: SE quadrant (plan x>=0, z>=0) removed above the floor, for the exterior view
  const voxCut = vox.slice(), metCut = met.slice(), microCut = new Map();
  for (let j = 0; j < H; j++) for (let k = 0; k < L; k++) for (let i = 0; i < W; i++) {
    const px = i + X0, py = j + Y0, pz = k + Z0;
    if (px >= 0 && pz >= 0 && py >= 1) { const ii = idx(px, py, pz); voxCut[ii] = 0; metCut[ii] = 255; }
  }
  for (const [ii, arr] of microMaterials) {
    const x = (ii % W) + X0, z = (Math.floor(ii / W) % L) + Z0, y = Math.floor(ii / (W * L)) + Y0;
    if (!(x >= 0 && z >= 0 && y >= 1)) microCut.set(ii, arr);
  }
  const sliceParts = keep => {
    const m = new Map();
    for (const [ii, list] of microPartLists) {
      const x = (ii % W) + X0, z = (Math.floor(ii / W) % L) + Z0, y = Math.floor(ii / (W * L)) + Y0;
      if (keep(x, y, z)) m.set(ii, list);
    }
    return m;
  };
  // Tile entities (carpenter + GT pipes) must survive into the cut/plan variants, filtered to kept cells;
  // dropping them left pipe top faces magenta-checker in floorplan views (full schematic was correct in-world).
  const sliceTiles = keep => {
    const te = new Map(), bo = new Map();
    for (const [ii, t] of (res0.tileEntities || [])) {
      const x = (ii % W) + X0, z = (Math.floor(ii / W) % L) + Z0, y = Math.floor(ii / (W * L)) + Y0;
      if (!keep(x, y, z)) continue;
      te.set(ii, t);
      if (res0.blockOverrides && res0.blockOverrides.has(ii)) bo.set(ii, res0.blockOverrides.get(ii));
    }
    return { tileEntities: te, blockOverrides: bo };
  };
  const gzCut = zlib.gzipSync(Buffer.from(T.buildSchematic({ W, H, L, vox: voxCut, met: metCut, microMaterials: microCut, microPartLists: sliceParts((x, y, z) => !(x >= 0 && z >= 0 && y >= 1)), ...sliceTiles((x, y, z) => !(x >= 0 && z >= 0 && y >= 1)) }, pal).nbt));
  fs.writeFileSync(path.join(ROOMDIR, roomId, 'room-cut.schematic'), gzCut);
  // plan schematic: ceiling+plenum removed (plan y>=6), for the in-game floorplan view from above
  const voxPlan = vox.slice(), metPlan = met.slice();
  for (let j = 0; j < H; j++) {
    if (j + Y0 < 6) continue;
    for (let k = 0; k < L; k++) for (let i = 0; i < W; i++) { const ii = j * L * W + k * W + i; voxPlan[ii] = 0; metPlan[ii] = 255; }
  }
  const gzPlan = zlib.gzipSync(Buffer.from(T.buildSchematic({ W, H, L, vox: voxPlan, met: metPlan, microMaterials, microPartLists: sliceParts((x, y, z) => y < 6), ...sliceTiles((x, y, z) => y < 6) }, pal).nbt));
  fs.writeFileSync(path.join(ROOMDIR, roomId, 'room-plan.schematic'), gzPlan);
  // roundtrip validation with the tower's own parser
  const root = T.parseNBT(new Uint8Array(zlib.gunzipSync(gz)));
  const tiles = (root.TileEntities || []).length;
  let nonAir = 0; const AB = root.AddBlocks;
  for (let v = 0; v < root.Blocks.length; v++)
    if (root.Blocks[v] || (AB && ((AB[v >> 1] >> ((v & 1) ? 0 : 4)) & 15))) nonAir++;
  const ok = root.Width === W && root.Height === H && root.Length === L && nonAir === occupied.size;
  if (!ok) { failures++; console.log('FAIL', roomId, { w: root.Width, h: root.Height, l: root.Length, nonAir, expect: occupied.size }); }
  const detailOp = (plan.openings || []).find(o => o.name === 'balcony') || (plan.openings || []).find(o => o.name.startsWith('window')) || (plan.openings || [])[0];
  const da = (detailOp ? (detailOp.angleDeg ?? detailOp.relAngleDeg) : 0) * Math.PI / 180;
  // In-game views (ScreenshotJob): camera eye = position, relative to schematic min corner.
  // No quadrant cut exists in-game, so 'exterior' shows the room slice from outside
  // (walls/windows/balcony stub); 'floorplan' is an interior top-down under the ceiling.
  const winOp = (plan.openings || []).find(o => o.name.startsWith('window'));
  const wRad = (winOp ? (winOp.angleDeg ?? winOp.relAngleDeg) : 90) * Math.PI / 180;
  const wMidY = winOp ? (winOp.yLo + winOp.yHi) / 2 + 0.5 : 3;
  const balOp = (plan.openings || []).find(o => o.name === 'balcony');
  const bRad = (balOp ? (balOp.angleDeg ?? balOp.relAngleDeg) : 0) * Math.PI / 180;
  const cameras = [
    Object.assign(camPair('exterior', [21, 17, 21], [0, 2.5, 0]), { fov: 55 }),
    ...(balOp ? [Object.assign(camPair('balcony', [Math.cos(bRad) * 21, 5, Math.sin(bRad) * 21], [Math.cos(bRad) * 11, 1.8, Math.sin(bRad) * 11]), { fov: 55 })] : []),
    Object.assign(camPair('exterior-window', [Math.cos(wRad) * 17, wMidY, Math.sin(wRad) * 17], [Math.cos(wRad) * 10, wMidY - 0.5, Math.sin(wRad) * 10]), { fov: 50 }),
    Object.assign(camPair('window-closeup', [Math.cos(wRad - 0.21) * 16, wMidY + 0.4, Math.sin(wRad - 0.21) * 16], [Math.cos(wRad) * 10, wMidY - 0.3, Math.sin(wRad) * 10]), { fov: 50 }),
    // 12-tallow-ossuary: default eye sits inside the NW bell lobe; use a centre-south eye across to the NE shrine.
    ...(roomId === '12-tallow-ossuary'
      ? [Object.assign(camPair('interior', [-1, 3.6, 3], [6, 1.6, -4.5]), { fov: 70 })]
      : [Object.assign(camPair('interior', [-2.6, 3.4, 4.2], [9, 1.9, -1.2]), { fov: 70 })]),
    Object.assign(camPair('floorplan', [0.5, 26, 0.5], [0.5, 0.5, 0.6]), { fov: 60 }),
    Object.assign(camPair('ceiling', [0.5, 34, 0.02], [0.5, 7, 0.5]), { fov: 55 }),
    Object.assign(camPair('detail', [Math.cos(da) * 1.8, 3.1, Math.sin(da) * 1.8], [Math.cos(da) * 12, 2.3, Math.sin(da) * 12]), { fov: 60 }),
  ];
  const fpCam = cameras.find(c => c.name === 'floorplan');
  if (fpCam) { fpCam.yawDeg = 0; fpCam.pitchDeg = 90; }   // straight-down gimbal: yaw irrelevant, pin it
  const carpenterCells = plan.blocks.filter(b => b.textureViaMaterial).map(b => ({
    x: b.x, y: b.y, z: b.z, reg: b.reg, meta: b.meta, role: b.role,
    material: b.material, facing: b.facing || null,
    planCell: [b.x - X0, b.y - Y0, b.z - Z0],
  }));
  const cams = {
    room: roomId,
    schematic: 'room.schematic',
    cutSchematic: 'room-cut.schematic',
    cutSchematicNote: 'SE-quadrant-cut copy (plan x>=0,z>=0,y>=1 removed) for the exterior view; submit THIS schematic for the exterior camera, the full one for all other views.',
    planSchematic: 'room-plan.schematic',
    planSchematicNote: 'Ceiling+plenum removed (plan y>=6) for the floorplan view from above. NOTE: the ScreenshotJob effective eye sits ~1.6 blocks above the requested y (observed in-game), so interior cameras just under the ceiling must stay ~2 blocks clear of it; the floorplan eye is far above the cut anyway.',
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
