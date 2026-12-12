/* Magic-tree steampunk mesa tower — generator core (shared by the web tool and node build).
   Minecraft 1.7.10 / GTNH. Output = classic MCEdit "Alpha" .schematic with SchematicaMapping. */
(function (G) {
'use strict';
 
/* ---------- vanilla 1.7.10 numeric ids (used when the name is vanilla; mods get 3000+) ---------- */
const VANILLA_IDS = {
  'minecraft:air':0,'minecraft:stone':1,'minecraft:grass':2,'minecraft:dirt':3,'minecraft:cobblestone':4,
  'minecraft:planks':5,'minecraft:sand':12,'minecraft:gravel':13,'minecraft:log':17,'minecraft:leaves':18,
  'minecraft:glass':20,'minecraft:sandstone':24,'minecraft:wool':35,'minecraft:gold_block':41,
  'minecraft:iron_block':42,'minecraft:double_stone_slab':43,'minecraft:stone_slab':44,'minecraft:brick_block':45,
  'minecraft:bookshelf':47,'minecraft:mossy_cobblestone':48,'minecraft:obsidian':49,'minecraft:torch':50,
  'minecraft:oak_stairs':53,'minecraft:diamond_block':57,'minecraft:fence':85,'minecraft:glowstone':89,
  'minecraft:stained_glass':95,'minecraft:trapdoor':96,'minecraft:stonebrick':98,'minecraft:iron_bars':101,
  'minecraft:glass_pane':102,'minecraft:vine':106,'minecraft:brick_stairs':108,'minecraft:stone_brick_stairs':109,
  'minecraft:nether_brick':112,'minecraft:nether_brick_fence':113,'minecraft:end_stone':121,
  'minecraft:redstone_lamp':123,'minecraft:wooden_slab':126,'minecraft:sandstone_stairs':128,
  'minecraft:emerald_block':133,'minecraft:spruce_stairs':134,'minecraft:birch_stairs':135,'minecraft:jungle_stairs':136,
  'minecraft:cobblestone_wall':139,'minecraft:daylight_detector':151,'minecraft:redstone_block':152,
  'minecraft:quartz_block':155,'minecraft:quartz_stairs':156,'minecraft:stained_hardened_clay':159,
  'minecraft:stained_glass_pane':160,'minecraft:leaves2':161,'minecraft:log2':162,'minecraft:acacia_stairs':163,
  'minecraft:dark_oak_stairs':164,'minecraft:hay_block':170,'minecraft:carpet':171,'minecraft:hardened_clay':172,
  'minecraft:coal_block':173,'minecraft:packed_ice':174
};
const VANILLA_BY_ID = {}; for (const k in VANILLA_IDS) VANILLA_BY_ID[VANILLA_IDS[k]] = k;
 
/* ---------- palette slots ----------
   kind: 'log'  -> generator adds axis bits (0 vertical, 12 = bark on all sides) to (meta & 3)
         'stairs','trapdoor','vine' -> generator sets the meta itself (orientation)
         'block' -> meta used as is
   trans: rendered/treated as see-through in the preview
   v = vanilla-safe preset, t = GTNH themed preset (names marked verify = check with the palette sample) */
const SLOTS = [
 {key:'mesaA',   label:'Mesa band A', group:'Mesa', kind:'block', v:['minecraft:stained_hardened_clay',1,'#a15325','minecraft:hardened_clay_stained_orange']},
 {key:'mesaB',   label:'Mesa band B', group:'Mesa', kind:'block', v:['minecraft:hardened_clay',0,'#965d43','minecraft:hardened_clay']},
 {key:'mesaC',   label:'Mesa band C', group:'Mesa', kind:'block', v:['minecraft:stained_hardened_clay',4,'#ba8523','minecraft:hardened_clay_stained_yellow']},
 {key:'mesaD',   label:'Mesa band D', group:'Mesa', kind:'block', v:['minecraft:stained_hardened_clay',0,'#d1b2a1','minecraft:hardened_clay_stained_white']},
 {key:'mesaE',   label:'Mesa band E', group:'Mesa', kind:'block', v:['minecraft:stained_hardened_clay',14,'#8f3d2e','minecraft:hardened_clay_stained_red']},
 {key:'mesaF',   label:'Mesa band F', group:'Mesa', kind:'block', v:['minecraft:stained_hardened_clay',12,'#4d3323','minecraft:hardened_clay_stained_brown']},
 {key:'mesaTop', label:'Mesa top (red sand)', group:'Mesa', kind:'block', v:['minecraft:sand',1,'#a95821','minecraft:red_sand']},
 {key:'mesaFill',label:'Mesa core filler (air = hollow)', group:'Mesa', kind:'block', v:['minecraft:cobblestone',0,'#7a7a7a','minecraft:cobblestone']},
 {key:'path',    label:'Tunnel floor', group:'Mesa', kind:'block', v:['minecraft:sandstone',2,'#d8cb9b','minecraft:sandstone_top']},
 
 {key:'bark',    label:'Trunk bark (log)', group:'Tree', kind:'log', v:['minecraft:log2',1,'#3e2e1a','minecraft:log_big_oak'],
                 t:['TwilightForest:tile.TFLog',3,'#2b2118',null,'verify: Darkwood log']},
 {key:'barkAccent',label:'Bark magic veins (log)', group:'Tree', kind:'log', v:['minecraft:log',2,'#d8d7d2','minecraft:log_birch'],
                 t:['Thaumcraft:blockMagicalLog',1,'#d9dde2',null,'verify: Silverwood log']},
 {key:'leaves',  label:'Canopy leaves', group:'Tree', kind:'block', trans:true, v:['minecraft:leaves2',5,'#3f6b22','minecraft:leaves_big_oak'],
                 t:['TwilightForest:tile.TFLeaves',1,'#3d6b2a',null,'verify: Canopy leaves, no-decay meta']},
 {key:'leavesAccent',label:'Accent leaves', group:'Tree', kind:'block', trans:true, v:['minecraft:leaves',6,'#7fa64a','minecraft:leaves_birch'],
                 t:['Thaumcraft:blockMagicalLeaves',1,'#9fc0c8',null,'verify: Silverwood leaves']},
 {key:'glow',    label:'Magic glow (lights)', group:'Tree', kind:'block', v:['minecraft:glowstone',0,'#f0cf78','minecraft:glowstone']},
 {key:'vine',    label:'Vines', group:'Tree', kind:'vine', trans:true, v:['minecraft:vine',0,'#3a6e1a','minecraft:vine']},
 
 {key:'floor',   label:'Floor surface', group:'Interior', kind:'block', v:['minecraft:planks',5,'#42301c','minecraft:planks_big_oak'],
                 t:['Thaumcraft:blockWoodenDevice',6,'#5a3f2a',null,'verify: Greatwood planks']},
 {key:'ceiling', label:'Ceiling', group:'Interior', kind:'block', v:['minecraft:planks',1,'#684e2e','minecraft:planks_spruce'],
                 t:['Thaumcraft:blockWoodenDevice',7,'#c9c2b0',null,'verify: Silverwood planks']},
 {key:'innerWall',label:'Inner wall', group:'Interior', kind:'block', v:['minecraft:planks',1,'#684e2e','minecraft:planks_spruce'],
                 t:['Thaumcraft:blockWoodenDevice',6,'#5a3f2a',null,'verify: Greatwood planks']},
 {key:'accessPanel',label:'Cable access panel (inner wall)', group:'Interior', kind:'block', trans:true, v:['minecraft:glass',0,'#c0dde0','minecraft:glass']},
 {key:'window',  label:'Windows', group:'Interior', kind:'block', trans:true, v:['minecraft:stained_glass',1,'#d87f33','minecraft:glass_orange']},
 {key:'hatch',   label:'Floor hatch to plenum (trapdoor)', group:'Interior', kind:'trapdoor', trans:true, v:['minecraft:trapdoor',0,'#7e5d2d','minecraft:trapdoor']},
 {key:'elevator',label:'Elevator', group:'Interior', kind:'block', v:['OpenBlocks:elevator',0,'#e8e8e8',null,'OpenBlocks elevator, meta = colour']},
 
 {key:'stairs',  label:'Exterior stairs', group:'Stairs', kind:'stairs', trans:true, v:['minecraft:dark_oak_stairs',0,'#4a3520','minecraft:planks_big_oak']},
 {key:'railing', label:'Stair railing', group:'Stairs', kind:'block', trans:true, v:['minecraft:fence',0,'#9c7f4e','minecraft:planks_oak'],
                 t:['minecraft:iron_bars',0,'#8a8a8a','minecraft:iron_bars']},
 
 {key:'brass',   label:'Steampunk brass (bands, clamps, caps)', group:'Steampunk', kind:'block', v:['minecraft:gold_block',0,'#e8c04a','minecraft:gold_block'],
                 t:['gregtech:gt.blockcasings',10,'#b08a3a',null,'verify: Bronze Plated Bricks']},
 {key:'decorPipe',label:'Steampunk decor pipe (belts, chimneys)', group:'Steampunk', kind:'block', v:['minecraft:brick_block',0,'#96614f','minecraft:brick'],
                 t:['gregtech:gt.blockcasings2',12,'#a9793c',null,'verify: Bronze Pipe Casing']},
 {key:'cableMarker',label:'Functional riser marker (put GT pipe/cable here)', group:'Steampunk', kind:'block', trans:true, v:['minecraft:stained_glass',2,'#c04ce0','minecraft:glass_magenta']},
 {key:'solar',   label:'Solar panel marker', group:'Roof', kind:'block', trans:true, v:['minecraft:daylight_detector',0,'#3d5f8f','minecraft:daylight_detector_top']},
 {key:'dome',    label:'Glass dome', group:'Roof', kind:'block', trans:true, v:['minecraft:glass',0,'#c0dde0','minecraft:glass']}
];
const SLOT_INDEX = {}; SLOTS.forEach((s, i) => SLOT_INDEX[s.key] = i + 1);
 
function presetPalette(which) {
  return SLOTS.map(s => {
    const src = (which === 'themed' && s.t) ? s.t : s.v;
    return { key: s.key, name: src[0], meta: src[1], color: src[2], tex: src[3] || '', note: src[4] || '',
             kind: s.kind, trans: !!s.trans };
  });
}
 
const DEFAULT_PARAMS = {
  seed: 2929,
  mesaHeight: 18, mesaBaseRadius: 34, mesaTopRadius: 26, mesaRough: 0.10, mesaShell: 4,
  towerRadius: 9, towerHeight: 84, floorSpacing: 7,
  stairWidth: 2, stairStartDeg: 200, doorEvery: 1,
  windowsPerFloor: 6, accessPanels: 8, riserCount: 3, floorBelts: 1,
  rootCount: 7, rootLength: 11,
  branchCount: 7, canopyRadius: 19, canopyThickness: 5,
  accentAmount: 0.10, vineDensity: 0.06, glowAmount: 0.012,
  roofStyle: 0, domeHeight: 6,          // 0 = open roof, 1 = glass dome
  desertElevator: 1
};
const PARAM_SPEC = [ // key, label, min, max, step, group
 ['seed','Random seed',1,99999,1,'General'],
 ['mesaHeight','Mesa height',8,30,1,'Mesa'],['mesaBaseRadius','Mesa base radius',16,48,1,'Mesa'],
 ['mesaTopRadius','Mesa top radius',14,44,1,'Mesa'],['mesaRough','Mesa cliff roughness',0,0.3,0.01,'Mesa'],
 ['mesaShell','Mesa shell thickness (0 = solid)',0,10,1,'Mesa'],['desertElevator','Elevator from desert floor (0/1)',0,1,1,'Mesa'],
 ['towerRadius','Trunk outer radius',6,16,1,'Tower'],['towerHeight','Tower height above mesa',40,140,1,'Tower'],
 ['floorSpacing','Floor-to-floor spacing',5,12,1,'Tower'],['windowsPerFloor','Windows per floor',0,12,1,'Tower'],
 ['accessPanels','Cable access panels per floor',0,16,1,'Tower'],
 ['stairWidth','Stair width',1,3,1,'Stairs'],['stairStartDeg','Stair start angle (deg)',0,359,1,'Stairs'],
 ['doorEvery','Stair door every N floors',1,4,1,'Stairs'],
 ['riserCount','Functional exterior risers',0,6,1,'Steampunk'],['floorBelts','Pipe belts at each floor (0/1)',0,1,1,'Steampunk'],
 ['rootCount','Roots',0,12,1,'Tree'],['rootLength','Root length',4,20,1,'Tree'],
 ['branchCount','Branches',0,14,1,'Tree'],['canopyRadius','Canopy radius',10,32,1,'Tree'],
 ['canopyThickness','Canopy thickness',2,9,1,'Tree'],['accentAmount','Magic vein amount',0,0.4,0.01,'Tree'],
 ['vineDensity','Vine density',0,0.3,0.01,'Tree'],['glowAmount','Glow in canopy',0,0.05,0.002,'Tree'],
 ['roofStyle','Roof: 0 open, 1 glass dome',0,1,1,'Roof'],['domeHeight','Dome height',2,12,1,'Roof']
];
 
/* ---------- helpers ---------- */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash3(x, y, z, s) { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const TAU = Math.PI * 2;
function ang(x, z) { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; }
function angDist(a, b) { let d = Math.abs(((a - b) % TAU + TAU) % TAU); return Math.min(d, TAU - d); }
function stairMeta(phi) { const tx = -Math.sin(phi), tz = Math.cos(phi);   // ascending direction (counter-clockwise seen from above with x=east,z=south)
  if (Math.abs(tx) >= Math.abs(tz)) return tx > 0 ? 0 : 1; return tz > 0 ? 2 : 3; }
 
/* ---------- generation ---------- */
function generate(Pin) {
  const P = Object.assign({}, DEFAULT_PARAMS, Pin || {});
  const warn = [];
  const rng = mulberry32(P.seed | 0);
  const R = P.towerRadius | 0, S = Math.max(5, Math.min(20, P.floorSpacing | 0));
  const N = Math.max(2, Math.round(P.towerHeight / S));
  const mH = P.mesaHeight | 0, y0 = mH;               // y0 = ground-floor surface (first layer above mesa top)
  const yRoof = y0 + N * S;
  const SW = P.stairWidth | 0;
  const domeH = P.roofStyle ? (P.domeHeight | 0) : 0;
  const half = Math.max(P.mesaBaseRadius + 3, P.canopyRadius + 7, R + SW + P.rootLength + 4);
  const W = 2 * half + 1, L = W;
  const H = yRoof + 3 + Math.max(domeH + 1, 4) + 3;
  const vox = new Uint8Array(W * H * L), met = new Uint8Array(W * H * L).fill(255), prot = new Uint8Array(W * H * L);
  const I = (x, y, z) => (y * L + (z + half)) * W + (x + half);
  const inb = (x, y, z) => x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H;
  const set = (x, y, z, key, meta, force) => { if (!inb(x, y, z)) return; const i = I(x, y, z);
    if (prot[i] && !force) return; vox[i] = key ? SLOT_INDEX[key] : 0; met[i] = meta == null ? 255 : meta; };
  const get = (x, y, z) => inb(x, y, z) ? vox[I(x, y, z)] : 0;
  const protect = (x, y, z) => { if (inb(x, y, z)) prot[I(x, y, z)] = 1; };
  const air = (x, y, z, force) => set(x, y, z, null, null, force);
 
  /* ring map: 0 = outer bark, 1 = cable cavity, 2 = inner wall, >=3 interior; -1.. outside layers */
  const ring = new Int16Array(W * L);
  (function () {
    const r2 = (R + 0.5) * (R + 0.5), inside = new Uint8Array(W * L), dist = new Int16Array(W * L).fill(-1);
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) if (x * x + z * z <= r2) inside[(z + half) * W + x + half] = 1;
    function bfs(srcInside) { dist.fill(-1); let q = [];
      for (let i = 0; i < W * L; i++) if (inside[i] === (srcInside ? 1 : 0)) { dist[i] = 0; q.push(i); }
      while (q.length) { const nq = []; for (const i of q) { const x = i % W, z = (i / W) | 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= L) continue; const j = nz * W + nx;
          if (dist[j] < 0) { dist[j] = dist[i] + 1; nq.push(j); } } } q = nq; }
      return dist.slice(); }
    const dOut = bfs(false), dIn = bfs(true);
    for (let i = 0; i < W * L; i++) ring[i] = inside[i] ? dOut[i] - 1 : -dIn[i];
  })();
  const RG = (x, z) => (x < -half || x > half || z < -half || z > half) ? -999 : ring[(z + half) * W + x + half];
 
  /* ---- 1. mesa ---- */
  const bandKeys = ['mesaA', 'mesaB', 'mesaC', 'mesaD', 'mesaE', 'mesaF'];
  const bands = []; { let k = Math.floor(rng() * 6); while (bands.length < H) { const t = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < t; i++) bands.push(bandKeys[k]); k = (k + 1 + Math.floor(rng() * 2)) % 6; } }
  const ph = []; for (let k = 0; k < 6; k++) ph.push(rng() * TAU);
  const mesaR = (y, th) => { const t = mH > 1 ? y / (mH - 1) : 1;
    let r = P.mesaTopRadius + (P.mesaBaseRadius - P.mesaTopRadius) * Math.pow(1 - t, 1.6);
    if (y % 5 === 4) r -= 0.9;                                          // little terraces
    const n = 0.5 * Math.sin(2 * th + ph[0] + y * 0.05) + 0.3 * Math.sin(5 * th + ph[1] - y * 0.11) + 0.2 * Math.sin(11 * th + ph[2] + y * 0.3);
    return r * (1 + P.mesaRough * n); };
  for (let y = 0; y < mH; y++) for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
    const d = Math.sqrt(x * x + z * z), th = ang(x, z), r = mesaR(y, th);
    if (d > r) continue;
    if (y === mH - 1) { set(x, y, z, (hash3(x, 0, z, P.seed) < 0.55 && d < r - 1) ? 'mesaTop' : bands[y]); continue; }
    if (P.mesaShell > 0 && d < r - P.mesaShell && y < mH - 3) { set(x, y, z, 'mesaFill'); continue; }
    set(x, y, z, bands[y]);
  }
 
  /* ---- 2. desert elevator: tunnel + shaft ---- */
  const th0 = (P.stairStartDeg % 360) * Math.PI / 180;
  if (P.desertElevator) {
    if (y0 > 20) warn.push('Mesa taller than 20: the desert elevator exceeds the default OpenBlocks range (20). Raise it in OpenBlocks.cfg or lower the mesa.');
    const thT = th0 + Math.PI, c = Math.cos(thT), s = Math.sin(thT), reach = P.mesaBaseRadius + 4;
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
      const pr = x * c + z * s, pp = Math.abs(-x * s + z * c);
      if (pr < -1.2 || pr > reach || pp > 1.3) continue;
      for (let y = 1; y <= 3; y++) if (y < 3 || pp < 0.7) { air(x, y, z); protect(x, y, z); }
      if (get(x, 0, z) || pr < reach - 3) set(x, 0, z, 'path');
      if (pp < 0.5 && Math.round(pr) % 4 === 2 && get(x, 4, z)) set(x, 4, z, 'glow');
    }
    for (let y = 1; y < y0 - 1; y++) { air(0, y, 0, true); protect(0, y, 0); }
    set(0, 0, 0, 'elevator', null, true);
  }
 
  /* ---- 3. roots ---- */
  for (let k = 0; k < P.rootCount; k++) {
    const a0 = th0 + 0.6 + (TAU - 1.2) * (k + 0.5 + (rng() - 0.5) * 0.5) / P.rootCount;  // keep the stair foot clear
    const len = P.rootLength * (0.7 + rng() * 0.5), rise = 3 + rng() * 3, wig = (rng() - 0.5) * 0.6;
    for (let s = 0; s <= len; s += 0.35) {
      const t = s / len, a = a0 + wig * Math.sin(t * 3), rr = R - 0.5 + s;
      const cx = rr * Math.cos(a), cz = rr * Math.sin(a), cy = y0 - 1 + rise * (1 - t) * (1 - t);
      const th = 2.3 * (1 - t) + 0.7;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
        const x = Math.round(cx) + dx, z = Math.round(cz) + dz, y = Math.round(cy) + dy;
        if (y < y0 - 2) continue;
        const ex = x - cx, ez = z - cz, ey = y - cy;
        if (ex * ex + ez * ez + ey * ey * 1.6 <= th * th) set(x, y, z, 'bark', 12);
      }
    }
  }
 
  /* ---- 4. tower shell, floors, cavity ---- */
  const doorAngle = k => th0 + (k * S + 0.5) / (R + 1);
  const doorFloors = []; for (let k = 0; k <= N; k++) if (k === 0 || k === N || k % P.doorEvery === 0) doorFloors.push(k);
  // risers: pick an offset that keeps them far from every door
  const riserAng = [];
  if (P.riserCount > 0) { let best = 0, bestD = -1;
    for (let i = 0; i < 90; i++) { const off = i / 90 * TAU / P.riserCount; let md = 9;
      for (let j = 0; j < P.riserCount; j++) for (const k of doorFloors) md = Math.min(md, angDist(off + j * TAU / P.riserCount, doorAngle(k)));
      if (md > bestD) { bestD = md; best = off; } }
    for (let j = 0; j < P.riserCount; j++) riserAng.push(best + j * TAU / P.riserCount); }
  const riserCells = riserAng.map(a => { let bx = 0, bz = 0, bd = 9;
    for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) if (RG(x, z) === 0) {
      const d = Math.hypot(x - R * Math.cos(a), z - R * Math.sin(a)); if (d < bd) { bd = d; bx = x; bz = z; } }
    return [bx, bz]; });
  const isRiser = (x, z) => riserCells.some(c => c[0] === x && c[1] === z);
  const layerType = y => { const rel = ((y - y0) % S + S) % S;
    if (rel === 0) return 'surface'; if (rel === S - 1) return 'plenum'; if (rel === S - 2 && y > y0) return 'ceiling'; return 'room'; };
  const vein = (x, y, z) => { const a = ang(x, z);
    return Math.sin(3 * a + y * 0.13 + ph[3]) * Math.sin(7 * a - y * 0.06 + ph[4]) > 1 - 2.2 * P.accentAmount; };
 
  for (let y = y0 - 1; y <= yRoof; y++) {
    const lt = layerType(y);
    for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) {
      const rg = RG(x, z); if (rg < 0) continue;
      if (rg === 0) { set(x, y, z, vein(x, y, z) ? 'barkAccent' : 'bark', 0, true); continue; }
      if (y === yRoof) { set(x, y, z, 'floor', null, true); continue; }      // roof deck caps the cavity
      if (rg === 1) { air(x, y, z, true); continue; }
      if (lt === 'surface') set(x, y, z, rg === 2 ? 'innerWall' : 'floor', null, true);
      else if (lt === 'plenum') air(x, y, z, true);                       // plenum opens into the cavity ring
      else if (lt === 'ceiling') set(x, y, z, 'ceiling', null, true);
      else set(x, y, z, rg === 2 ? 'innerWall' : null, null, true);
    }
  }
  // pipe belts at plenum levels
  if (P.floorBelts) for (let k = 1; k <= N; k++) { const y = y0 + k * S - 1;
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (RG(x, z) === 0) set(x, y, z, 'decorPipe', null, true); }
  // functional risers + brass clamps + chimneys
  riserCells.forEach(([rx, rz]) => {
    for (let y = y0 - 1; y <= yRoof + 2; y++) set(rx, y, rz, 'cableMarker', null, true);
    for (let y = y0 + 2; y <= yRoof; y += 6) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (RG(rx + dx, rz + dz) === 0) set(rx + dx, y, rz + dz, 'brass', null, true);
    set(rx, yRoof + 3, rz, 'decorPipe', null, true); set(rx, yRoof + 4, rz, 'decorPipe', null, true); set(rx, yRoof + 5, rz, 'brass', null, true);
  });
  const ray = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return { pr: x * c + z * s, pp: Math.abs(-x * s + z * c) }; };
  for (let k = 0; k < N; k++) {
    const ys = y0 + k * S, top = ys + S - 3;
    // cable access panels in the inner wall
    for (let j = 0; j < P.accessPanels; j++) { const a = (j + 0.5) * TAU / P.accessPanels + k * 0.2;
      for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { if (RG(x, z) !== 2) continue; const r = ray(x, z, a);
        if (r.pr > 0 && r.pp <= 0.5) for (let y = ys + 1; y <= top; y++) set(x, y, z, 'accessPanel', null, true); } }
    // windows (outer + inner, cavity stays open)
    for (let j = 0; j < P.windowsPerFloor; j++) { const a = j * TAU / P.windowsPerFloor + k * 0.37 + ph[5];
      if (doorFloors.includes(k) && angDist(a, doorAngle(k)) < 0.4) continue;
      if (riserAng.some(r => angDist(a, r) < 0.3)) continue;
      for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const rg = RG(x, z); if (rg !== 0 && rg !== 2) continue;
        const r = ray(x, z, a); if (r.pr > 0 && r.pp <= 0.6 && !isRiser(x, z))
          for (let y = ys + 2; y <= Math.min(ys + 3, top); y++) set(x, y, z, 'window', null, true); } }
    // ceiling lights + floor hatches
    const rl = Math.max(2, Math.round((R - 3) / 2));
    if (k > 0) for (let j = 0; j < 4; j++) { const a = Math.PI / 4 + j * Math.PI / 2;
      set(Math.round(rl * Math.cos(a)), ys - 2, Math.round(rl * Math.sin(a)), 'glow', null, true); }
    for (const [hx, hz] of [[rl + 1, 0], [-rl - 1, 0], [0, rl + 1], [0, -rl - 1]]) if (RG(hx, hz) >= 3) set(hx, ys, hz, 'hatch', 8, true);
  }
  // doors from the stair
  doorFloors.forEach(k => { const ys = y0 + k * S, a = doorAngle(k);
    for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) { const rg = RG(x, z); if (rg < 0 || rg > 3) continue;
      const r = ray(x, z, a); if (r.pr <= 0 || r.pp > 1.0) continue;
      if (rg <= 2) set(x, ys, z, 'floor', null, true);
      for (let y = ys + 1; y <= ys + 2; y++) if (rg <= 2 || k === N) air(x, y, z, true); } });
  // elevators: every floor + roof, open shaft between them
  for (let k = 0; k <= N; k++) { const ys = y0 + k * S; set(0, ys, 0, 'elevator', null, true);
    air(0, ys + 1, 0, true); air(0, ys + 2, 0, true); air(0, ys - 1, 0, true); if (k > 0) air(0, ys - 2, 0, true); }
 
  /* ---- 5. roof: parapet, solar markers, dome ---- */
  const roofDoor = doorAngle(N);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const rg = RG(x, z);
    if (rg === 0 && !isRiser(x, z)) { const r = ray(x, z, roofDoor); if (r.pr > 0 && r.pp <= 1.0) continue;
      const hp = 1 + (hash3(x, 7, z, P.seed) < 0.55 ? 1 : 0) + (hash3(x, 9, z, P.seed) < 0.2 ? 1 : 0);
      for (let y = yRoof + 1; y <= yRoof + hp; y++) set(x, y, z, 'bark', 0, true); }
    if (rg >= 3) { const r = ray(x, z, roofDoor);
      const walk = (Math.abs(x) % 3 === 0) || (Math.abs(x) <= 1 && Math.abs(z) <= 1) || (r.pr > 0 && r.pp <= 1.5);
      if (!walk) set(x, yRoof + 1, z, 'solar', null, true); } }
  if (domeH > 0) { const yb = yRoof + 3, hd = {};
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (RG(x, z) >= 0)
      hd[x + ',' + z] = Math.round(domeH * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / ((R + 0.5) * (R + 0.5)))));
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const h = hd[x + ',' + z]; if (h == null) continue;
      let mn = h; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = hd[(x + dx) + ',' + (z + dz)]; mn = Math.min(mn, n == null ? -1 : n); }
      if (RG(x, z) === 0 && !isRiser(x, z)) for (let y = yRoof + 1; y < yb; y++) if (!get(x, y, z)) set(x, y, z, 'dome', null, true);
      if (isRiser(x, z)) continue;
      for (let y = yb + Math.min(h, mn + 1); y <= yb + h; y++) set(x, y, z, 'dome', null, true); } }
 
  /* ---- 6. exterior spiral stairs ---- */
  const rs = R + 1;           // rise per radian (≈ 1:1 slope on the inner lane)
  let stairCount = 0;
  for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
    const rg = RG(x, z); if (rg > -1 || rg < -(SW + 1)) continue;
    const phi = ang(x, z), t0 = ((phi - th0) % TAU + TAU) % TAU;
    for (let rev = 0; ; rev++) { const t = t0 + rev * TAU, y = y0 + Math.floor(t * rs); if (y > yRoof) break;
      const m = stairMeta(phi);
      if (rg === -(SW + 1)) { set(x, y + 1, z, 'railing', null, true); protect(x, y + 1, z); continue; }
      set(x, y, z, 'stairs', m, true); protect(x, y, z); stairCount++;
      for (let h = 1; h <= 3; h++) { air(x, y + h, z, true); protect(x, y + h, z); }
      if (!get(x, y - 1, z)) { set(x, y - 1, z, 'stairs', m | 4, true); protect(x, y - 1, z); } } }
 
  /* ---- 7. branches, canopy, vines (never inside the trunk footprint, never on protected cells) ---- */
  const free = (x, y, z) => inb(x, y, z) && RG(x, z) < 0 && !prot[I(x, y, z)] && y >= y0;
  const leaf = (x, y, z) => { if (!free(x, y, z) || get(x, y, z)) return;
    const r = hash3(x, y, z, P.seed + 5);
    if (r < P.glowAmount) set(x, y, z, 'glow'); else if (r < P.glowAmount + 0.15) set(x, y, z, 'leavesAccent'); else set(x, y, z, 'leaves'); };
  const ends = [];
  for (let b = 0; b < P.branchCount; b++) {
    const a = (b + rng() * 0.6) * TAU / P.branchCount, yb = Math.round(yRoof - 6 - rng() * Math.min(28, N * S * 0.4));
    const a2 = a + (rng() - 0.5) * 0.5, re = P.canopyRadius - 2 - rng() * 3, ye = yRoof - 1 + Math.round((rng() - 0.3) * 4);
    const p0 = [R * Math.cos(a), yb, R * Math.sin(a)], p2 = [re * Math.cos(a2), ye, re * Math.sin(a2)];
    const p1 = [(p0[0] + p2[0]) / 2, Math.max(yb, ye) + 2, (p0[2] + p2[2]) / 2];
    const n = Math.ceil(Math.hypot(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]) * 3);
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t;
      const c = [0, 1, 2].map(j => u * u * p0[j] + 2 * u * t * p1[j] + t * t * p2[j]), th = 1.6 * (1 - t) + 0.6;
      for (let dz = -2; dz <= 2; dz++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = Math.round(c[0]) + dx, y = Math.round(c[1]) + dy, z = Math.round(c[2]) + dz;
        if ((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 <= th * th && free(x, y, z)) set(x, y, z, 'bark', 12); } }
    ends.push(p2);
  }
  ends.forEach(e => { const rx = 4 + rng() * 1.5, ry = 2.6;
    for (let dz = -6; dz <= 6; dz++) for (let dy = -3; dy <= 3; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = Math.round(e[0]) + dx, y = Math.round(e[1]) + 1 + dy, z = Math.round(e[2]) + dz;
      const q = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rx) ** 2; if (q <= 1 && !(q > 0.7 && hash3(x, y, z, P.seed) < 0.35)) leaf(x, y, z); } });
  const CR = P.canopyRadius;
  for (let z = -CR; z <= CR; z++) for (let x = -CR; x <= CR; x++) { const d = Math.sqrt(x * x + z * z); if (RG(x, z) >= 0 || d > CR) continue;
    const tn = Math.max(0, (d - R) / (CR - R)), nz = 0.5 * Math.sin(ang(x, z) * 5 + ph[1]) + hash3(x, 1, z, P.seed) * 0.8;
    const top = Math.round(yRoof + 2 - tn * tn * 4 + nz), bot = Math.round(top - P.canopyThickness * (1 - 0.45 * tn) + hash3(x, 2, z, P.seed) * 1.5);
    for (let y = bot; y <= top; y++) if (!((y === top || y === bot) && hash3(x, y, z, P.seed + 3) < 0.3)) leaf(x, y, z); }
  for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) { if (RG(x, z) !== -1) continue;
    let bits = 0; for (const [dx, dz, b] of [[0, 1, 1], [-1, 0, 2], [0, -1, 4], [1, 0, 8]]) if (RG(x + dx, z + dz) === 0) bits |= b;
    if (!bits) continue;
    for (let y = y0 + 3; y < yRoof - 2; y++) { if (get(x, y, z) || prot[I(x, y, z)] || hash3(x, y, z, P.seed + 11) >= P.vineDensity) continue;
      const len = 1 + Math.floor(hash3(x, y, z, 77) * 4);
      for (let j = 0; j < len; j++) { if (get(x, y - j, z) || prot[I(x, y - j, z)]) break; set(x, y - j, z, 'vine', bits); } } }
 
  if (S - 3 < 2) warn.push('Rooms are less than 2 blocks high: raise floor spacing.');
  return { W, H, L, half, vox, met, P, info: { floors: N, spacing: S, y0, yRoof, roomHeight: S - 3,
    towerAboveMesa: yRoof + 2 - y0, totalHeight: H, stairSteps: stairCount, risers: riserCells.length, warn } };
}
 
/* ---------- resolve final (name, meta) for a cell ---------- */
function resolve(slotIdx, m, pal) {
  const p = pal[slotIdx - 1]; if (!p || !p.name || p.name === 'minecraft:air') return null;
  let meta = p.meta | 0;
  if (m !== 255) { if (p.kind === 'log') meta = (p.meta & 3) | m; else if (p.kind !== 'block') meta = m; }
  return [p.name, meta & 15];
}
 
/* ---------- NBT ---------- */
function nbtWriter() {
  let buf = new Uint8Array(1 << 20), n = 0;
  const grow = k => { if (n + k <= buf.length) return; let nb = new Uint8Array(Math.max(buf.length * 2, n + k + 1024)); nb.set(buf); buf = nb; };
  const u8 = v => { grow(1); buf[n++] = v & 255; };
  const i16 = v => { grow(2); buf[n++] = (v >> 8) & 255; buf[n++] = v & 255; };
  const i32 = v => { grow(4); buf[n++] = (v >>> 24) & 255; buf[n++] = (v >>> 16) & 255; buf[n++] = (v >>> 8) & 255; buf[n++] = v & 255; };
  const str = s => { const b = new TextEncoder().encode(s); i16(b.length); grow(b.length); buf.set(b, n); n += b.length; };
  return {
    tag(type, name) { u8(type); str(name); },
    short(name, v) { this.tag(2, name); i16(v); },
    int(name, v) { this.tag(3, name); i32(v); },
    string(name, v) { this.tag(8, name); str(v); },
    bytes(name, arr) { this.tag(7, name); i32(arr.length); grow(arr.length); buf.set(arr, n); n += arr.length; },
    beginCompound(name) { this.tag(10, name); }, end() { u8(0); },
    emptyList(name) { this.tag(9, name); u8(10); i32(0); },
    result() { return buf.slice(0, n); }
  };
}
 
function buildSchematic(res, pal) {
  const { W, H, L, vox, met } = res, total = W * H * L;
  const ids = { 'minecraft:air': 0 }; let nextId = 3000;
  const idOf = name => { if (ids[name] != null) return ids[name];
    ids[name] = VANILLA_IDS[name] != null ? VANILLA_IDS[name] : nextId++; return ids[name]; };
  const blocks = new Uint8Array(total), data = new Uint8Array(total), add = new Uint8Array(Math.ceil(total / 2));
  let hasAdd = false; const bom = {};
  for (let i = 0; i < total; i++) { if (!vox[i]) continue; const r = resolve(vox[i], met[i], pal); if (!r) continue;
    const id = idOf(r[0]); blocks[i] = id & 255; data[i] = r[1];
    const hi = (id >> 8) & 15; if (hi) { hasAdd = true; add[i >> 1] |= (i & 1) ? hi : (hi << 4); }
    const k = r[0] + '@' + r[1]; bom[k] = (bom[k] || 0) + 1; }
  const w = nbtWriter();
  w.beginCompound('Schematic');
  w.short('Width', W); w.short('Height', H); w.short('Length', L); w.string('Materials', 'Alpha');
  w.bytes('Blocks', blocks); w.bytes('Data', data); if (hasAdd) w.bytes('AddBlocks', add);
  w.emptyList('Entities'); w.emptyList('TileEntities');
  w.beginCompound('SchematicaMapping'); for (const k in ids) w.short(k, ids[k]); w.end();
  w.end();
  return { nbt: w.result(), bom, ids };
}
 
function parseNBT(bytes) {
  let p = 0; const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), td = new TextDecoder();
  const str = () => { const l = dv.getUint16(p); p += 2; const s = td.decode(bytes.subarray(p, p + l)); p += l; return s; };
  function payload(t) {
    switch (t) {
      case 1: return dv.getInt8(p++); case 2: { const v = dv.getInt16(p); p += 2; return v; }
      case 3: { const v = dv.getInt32(p); p += 4; return v; } case 4: { const v = dv.getBigInt64(p); p += 8; return v; }
      case 5: { const v = dv.getFloat32(p); p += 4; return v; } case 6: { const v = dv.getFloat64(p); p += 8; return v; }
      case 7: { const l = dv.getInt32(p); p += 4; const v = bytes.slice(p, p + l); p += l; return v; }
      case 8: return str();
      case 9: { const et = bytes[p++]; const l = dv.getInt32(p); p += 4; const a = []; for (let i = 0; i < l; i++) a.push(payload(et)); return a; }
      case 10: { const o = {}; for (;;) { const tt = bytes[p++]; if (tt === 0) break; const nm = str(); o[nm] = payload(tt); } return o; }
      case 11: { const l = dv.getInt32(p); p += 4; const a = []; for (let i = 0; i < l; i++) { a.push(dv.getInt32(p)); p += 4; } return a; }
      case 12: { const l = dv.getInt32(p); p += 4; const a = []; for (let i = 0; i < l; i++) { a.push(dv.getBigInt64(p)); p += 8; } return a; }
      default: throw new Error('Unknown NBT tag ' + t);
    }
  }
  const t = bytes[p++]; str(); return payload(t);
}
 
/* read a palette sample: a 1-block-high row of blocks along +X (air = keep default) */
function readPaletteSample(root) {
  const W = root.Width, H = root.Height, L = root.Length, B = root.Blocks, D = root.Data;
  const add = root.AddBlocks || null, map = root.SchematicaMapping || null, byId = {};
  if (map) for (const k in map) byId[map[k]] = k;
  const nameOf = id => byId[id] || VANILLA_BY_ID[id] || ('#' + id);
  const row = [], found = {};
  for (let x = 0; x < W; x++) { let hit = null;
    for (let y = 0; y < H && !hit; y++) for (let z = 0; z < L && !hit; z++) { const i = (y * L + z) * W + x;
      let id = B[i] & 255; if (add) id |= ((i & 1) ? (add[i >> 1] & 15) : ((add[i >> 1] >> 4) & 15)) << 8;
      if (id) hit = [nameOf(id), D[i] & 15]; }
    row.push(hit); if (hit) found[hit[0] + '@' + hit[1]] = hit; }
  return { row, found: Object.values(found), hasMapping: !!map };
}
 
/* uncompressed (stored) zip, used because the artifact viewer only allows common file extensions */
function crc32(b) { let c, crc = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) { c = (crc ^ b[i]) & 255;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) { // [{name, data:Uint8Array}]
  const parts = [], central = []; let off = 0;
  for (const f of files) { const nm = new TextEncoder().encode(f.name), crc = crc32(f.data), sz = f.data.length;
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true);
    h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, f.data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + sz; }
  const cs = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out; }
 
G.TowerGen = { SLOTS, SLOT_INDEX, DEFAULT_PARAMS, PARAM_SPEC, presetPalette, generate, resolve, buildSchematic,
  parseNBT, readPaletteSample, makeZip, VANILLA_IDS };
})(typeof window !== 'undefined' ? window : globalThis);
 
