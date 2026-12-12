/* Magic-tree steampunk mesa tower — generator v2 (extends the v1 core in generate.js / view.html).
   Load AFTER generate.js (node) or after the inline core <script> (view.html):
     <script src="generate_v2.js"></script>
   It registers the extra palette slots + parameters the v2 generator needs, then replaces
   TowerGen.generate. The v1 core keeps resolve/buildSchematic/parseNBT/... unchanged. */
(function (G) {
'use strict';

const T = G.TowerGen;
if (!T) return;                       // nothing to extend (loaded standalone)
const SLOTS = T.SLOTS, SLOT_INDEX = T.SLOT_INDEX, DEFAULT_PARAMS = T.DEFAULT_PARAMS, PARAM_SPEC = T.PARAM_SPEC;

/* ---------- extra palette slots used by the v2 generator ---------- */
const NEW_SLOTS = [
  {key:'entrance',  label:'Entrance door (tree foot)', group:'Tree', kind:'block',
   v:['minecraft:planks',5,'#3a2a18','minecraft:planks_big_oak'],
   t:['Thaumcraft:blockWoodenDevice',6,'#4a3220',null,'verify: Greatwood planks']},
  {key:'metal',     label:'Balcony deck (metal)', group:'Stairs', kind:'block',
   v:['minecraft:iron_block',0,'#d8d8d8','minecraft:iron_block'],
   t:['gregtech:gt.blockcasings',10,'#b08a3a',null,'verify: Bronze Plated Bricks']},
  {key:'metalRail', label:'Balcony railing', group:'Stairs', kind:'block', trans:true,
   v:['minecraft:iron_bars',0,'#8a8a8a','minecraft:iron_bars'],
   t:['minecraft:iron_bars',0,'#8a8a8a','minecraft:iron_bars']},
  {key:'micro',     label:'Microblock corner marker (1/8)', group:'Stairs', kind:'micro', trans:true,
   v:['minecraft:stained_glass',2,'#c04ce0','minecraft:glass_magenta'],
   t:['minecraft:stained_glass',2,'#c04ce0','minecraft:glass_magenta','Microblock marker']},
  {key:'catwalk',   label:'Catwalk floor (metal trapdoor)', group:'Stairs', kind:'trapdoor', trans:true,
   v:['minecraft:trapdoor',0,'#8a6a3a','minecraft:trapdoor'],
   t:['etfuturum:waxed_copper_trapdoor',0,'#c47a4a','minecraft:copper_trapdoor','Waxed copper trapdoor (closed)']},
  {key:'stairFull', label:'Stair material (full block)', group:'Stairs', kind:'block',
   v:['minecraft:planks',5,'#3d2712','minecraft:planks_big_oak'],
   t:['minecraft:planks',5,'#3d2712','minecraft:planks_big_oak']},
  {key:'stairSlab', label:'Stair material (slab)', group:'Stairs', kind:'slab',
   v:['minecraft:wooden_slab',5,'#3d2712','minecraft:planks_big_oak'],
   t:['minecraft:wooden_slab',5,'#3d2712','minecraft:planks_big_oak']},
  {key:'duct',      label:'Underground cable duct', group:'Steampunk', kind:'block',
   v:['minecraft:stonebrick',0,'#7a7a7a','minecraft:stonebrick'],
   t:['gregtech:gt.blockcasings2',12,'#a9793c',null,'verify: Bronze Pipe Casing']},
  {key:'doorPanel', label:'Tunnel-side cable access panel', group:'Steampunk', kind:'trapdoor', trans:true,
   v:['minecraft:trapdoor',0,'#8a6a3a','minecraft:trapdoor'],
   t:['minecraft:trapdoor',0,'#8a6a3a','minecraft:trapdoor','Vanilla trapdoor']},
  {key:'accessDoor', label:'Cable access door (openable)', group:'Steampunk', kind:'trapdoor', trans:true,
   v:['minecraft:trapdoor',0,'#8a6a3a','minecraft:trapdoor'],
   t:['minecraft:trapdoor',0,'#8a6a3a','minecraft:trapdoor','Vanilla trapdoor']},
  {key:'ladder',    label:'Cable-shaft ladder', group:'Steampunk', kind:'ladder', trans:true,
   v:['minecraft:ladder',0,'#8a6a3a','minecraft:ladder'],
   t:['minecraft:ladder',0,'#8a6a3a','minecraft:ladder']},
  {key:'servicePanel',label:'Cable blanking plate (solid bronze)', group:'Steampunk', kind:'block',
   v:['minecraft:iron_block',0,'#d8d8d8','minecraft:iron_block'],
   t:['gregtech:gt.blockcasings',10,'#bf4710','gregtech:iconsets/MACHINE_BRONZEPLATEDBRICKS','Bronze Plated Bricks']},
  {key:'entryLining',label:'Entrance lining (arcane stone)', group:'Interior', kind:'block',
   v:['minecraft:quartz_block',0,'#ece9e2','minecraft:quartz_block_side'],
   t:['Thaumcraft:blockCosmeticSolid',7,'#494949','thaumcraft:arcane_stone','verify: Arcane Stone Bricks']},
  {key:'magicRoot', label:'Magic root (Transwood)', group:'Tree', kind:'log',
   v:['minecraft:log2',1,'#3e2e1a','minecraft:log_big_oak'],
   t:['TwilightForest:tile.TFMagicLog',1,'#65686d','twilightforest:trans_side','verify: Transwood log']},
  {key:'magicLeaf', label:'Magic leaves', group:'Tree', kind:'block', trans:true,
   v:['minecraft:leaves',6,'#7fa64a','minecraft:leaves_birch'],
   t:['Thaumcraft:blockMagicalLeaves',1,'#4c72ae','thaumcraft:silverwoodleaves','verify: Silverwood leaves']}
];
NEW_SLOTS.forEach(s => {
  if (SLOT_INDEX[s.key] == null) { SLOTS.push(s); SLOT_INDEX[s.key] = SLOTS.length; }
});
T.VANILLA_IDS['minecraft:ladder'] = 65;   // vanilla 1.7.10 ladder, needed for the cable-shaft access

/* ---------- extra parameters (a missing value becomes NaN and kills the whole build) ---------- */
const NEW_DEFAULTS = {
  stairGap: 0, wallNoise: 1, entranceDeg: 20,
  balconyEvery: 2, grandBalconyFloor: 0, balconyWidth: 2, balconyArcMargin: 0.3, balconyPanelCull: 1, stairBranches: 4,
  canopyDrop: 12, canopyBranchHeight: 8, canopyBranchWidth: 3, canopyBranchJitter: 0.5,
  stairFloatThick: 1.5,
  stairClearance: 0, stairBarkCut: 0, stairSync: 1.5, stairSupport: 1,
  stairRisePerCell: 1, stairEnvelope: 8, stairLandingCells: 3, stairRaw: 0,
  doorLead: 0.25,
  walkwayEvery: 1, walkwayWidth: 1, floorBelts: 1, catwalkMeta: 8, microblocks: 1,
  plenumHeight: 2, maintenanceShaft: 1, elevatorSupport: 1,
  cableTunnel: 1, cableTunnelLength: 14, cableTunnelDeg: 140, cableTunnelDepth: 3
};
for (const k in NEW_DEFAULTS) if (DEFAULT_PARAMS[k] === undefined) DEFAULT_PARAMS[k] = NEW_DEFAULTS[k];
// the v2 stairs start just beside the main entrance instead of half a turn away
if (DEFAULT_PARAMS.stairStartDeg === 200) DEFAULT_PARAMS.stairStartDeg = 60;
// a thinner crown reads less bulky; still adjustable in the UI
if (DEFAULT_PARAMS.canopyThickness === 5) DEFAULT_PARAMS.canopyThickness = 4;
// two regular cable panels per floor is enough now that each stair tunnel has side access
if (DEFAULT_PARAMS.accessPanels === 8) DEFAULT_PARAMS.accessPanels = 2;

function addParam(spec) {
  if (PARAM_SPEC.some(e => e[0] === spec[0])) return;
  let idx = -1;
  PARAM_SPEC.forEach((e, i) => { if (e[5] === spec[5]) idx = i; });
  if (idx >= 0) PARAM_SPEC.splice(idx + 1, 0, spec); else PARAM_SPEC.push(spec);
}
addParam(['stairGap',        'Gap between trunk and stairs', 0, 3, 1, 'Stairs']);
addParam(['stairFloatThick', 'Stair float thickness (blocks)', 1, 2, 0.5, 'Stairs']);
addParam(['stairRisePerCell','Ramp rise per cell (1 = normal stairs)', 0.0625, 1, 0.0625, 'Stairs']);
addParam(['stairEnvelope',   'Outer lane smoothing window (half steps)', 0, 16, 1, 'Stairs']);
addParam(['stairRaw',        'Render raw half-block voxels (1/8 volume, debug)', 0, 1, 1, 'Stairs']);
addParam(['stairLandingCells','Ramp landing width at doors (cells)', 1, 8, 1, 'Stairs']);
addParam(['stairClearance',  'Extra clearance outside bark', 0, 2, 1, 'Stairs']);
addParam(['stairBarkCut',    'Cells the stairs may cut into bark', 0, 2, 1, 'Stairs']);
addParam(['stairSync',       'Cross-lane sync window (cells)', 0.5, 3, 0.1, 'Stairs']);
addParam(['stairSupport',    'Stair support: 0 thin, 1 overhang, 2 full', 0, 2, 1, 'Stairs']);
addParam(['doorLead',        'Door / stair landing lead (cells)', 0, 1, 0.05, 'Stairs']);
addParam(['balconyEvery',    'Balcony every N floors (0 = none)', 0, 6, 1, 'Stairs']);
addParam(['grandBalconyFloor','Grand balcony floor (0 = auto mid-tower)', 0, 40, 1, 'Stairs']);
addParam(['balconyWidth',    'Balcony width variation', 0, 6, 0.5, 'Stairs']);
addParam(['balconyArcMargin','Balcony edge inset (blocks)', 0, 1.5, 0.05, 'Stairs']);
addParam(['balconyPanelCull','Remove nearest cable panel on balcony floors (0/1)', 0, 1, 1, 'Stairs']);
addParam(['wallNoise',       'Bark wall noise', 0, 3, 0.1, 'Tower']);
addParam(['plenumHeight',    'Cable plenum height (blocks)', 1, 2, 1, 'Tower']);
addParam(['entranceDeg',     'Entrance angle (deg)', 0, 359, 1, 'Tree']);
addParam(['canopyDrop',      'Outer canopy drop', 0, 16, 1, 'Tree']);
addParam(['canopyBranchHeight', 'Branch height variation', 0, 16, 1, 'Tree']);
addParam(['canopyBranchWidth',  'Branch width variation', 0, 6, 0.5, 'Tree']);
addParam(['canopyBranchJitter', 'Branch random jitter', 0, 1, 0.05, 'Tree']);
addParam(['stairBranches',   'Stair-support branches', 0, 10, 1, 'Tree']);
addParam(['walkwayEvery',    'Catwalk every N balcony floors', 1, 6, 1, 'Steampunk']);
addParam(['walkwayWidth',    'Catwalk width', 1, 3, 1, 'Steampunk']);
addParam(['catwalkMeta',     'Catwalk trapdoor meta (8 = closed top)', 0, 15, 1, 'Steampunk']);
addParam(['microblocks',     'Microblock corner fillers at stair turns (0/1)', 0, 1, 1, 'Stairs']);
addParam(['maintenanceShaft','Cable-shaft access (0/1)', 0, 1, 1, 'Steampunk']);
addParam(['elevatorSupport', 'Elevator support blocks (0/1)', 0, 1, 1, 'Steampunk']);
addParam(['cableTunnel',     'Underground cable duct (0/1)', 0, 1, 1, 'Steampunk']);
addParam(['cableTunnelLength','Cable duct length', 4, 30, 1, 'Steampunk']);
addParam(['cableTunnelDeg',  'Cable duct angle (deg)', 0, 359, 1, 'Steampunk']);
addParam(['cableTunnelDepth','Cable duct depth below ground', 2, 8, 1, 'Steampunk']);

/* ---------- local helper copies (the v1 core keeps these private) ---------- */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash3(x, y, z, s) { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const TAU = Math.PI * 2;
function ang(x, z) { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; }
function angDist(a, b) { let d = Math.abs(((a - b) % TAU + TAU) % TAU); return Math.min(d, TAU - d); }
function stairMeta(phi) { const tx = -Math.sin(phi), tz = Math.cos(phi);
  if (Math.abs(tx) >= Math.abs(tz)) return tx > 0 ? 0 : 1; return tz > 0 ? 2 : 3; }

/* ---------- generation (v2) ---------- */
function generate(Pin) {
  const P = Object.assign({}, DEFAULT_PARAMS, Pin || {});
  const warn = [];
  const rng = mulberry32(P.seed | 0);
  const R = P.towerRadius | 0, S = Math.max(5, Math.min(20, P.floorSpacing | 0));
  const N = Math.max(2, Math.round(P.towerHeight / S));
  const mH = P.mesaHeight | 0, y0 = mH;               // y0 = ground-floor surface (first layer above mesa top)
  const yRoof = y0 + N * S;
  const SW = P.stairWidth | 0, G = P.stairGap | 0, AMP = +P.wallNoise;
  const PH = Math.max(1, Math.min(2, Math.round(+P.plenumHeight || 2)));
  const roomH = S - PH - 2;                                   // usable room layers per floor
  const domeH = P.roofStyle ? (P.domeHeight | 0) : 0;
  const half = Math.max(P.mesaBaseRadius + 3, P.canopyRadius + 7, R + G + SW + P.rootLength + 5, R + P.cableTunnelLength + 3);
  const W = 2 * half + 1, L = W;
  const H = yRoof + 3 + Math.max(domeH + 1, 5) + 3;
  const vox = new Uint8Array(W * H * L), met = new Uint8Array(W * H * L).fill(255), prot = new Uint8Array(W * H * L);
  const I = (x, y, z) => (y * L + (z + half)) * W + (x + half);
  const inb = (x, y, z) => x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H;
  const set = (x, y, z, key, meta, force) => { if (!inb(x, y, z)) return; const i = I(x, y, z);
    if (prot[i] && !force) return; vox[i] = key ? SLOT_INDEX[key] : 0; met[i] = meta == null ? 255 : meta; };
  const get = (x, y, z) => inb(x, y, z) ? vox[I(x, y, z)] : 0;
  const is = (x, y, z, key) => get(x, y, z) === SLOT_INDEX[key];
  const protect = (x, y, z) => { if (inb(x, y, z)) prot[I(x, y, z)] = 1; };
  const isProt = (x, y, z) => inb(x, y, z) && prot[I(x, y, z)] === 1;
  const air = (x, y, z, force) => set(x, y, z, null, null, force);
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

  /* ring map: 0 = outer bark, 1 = cable cavity, 2 = inner wall, >=3 interior; -1.. outside layers */
  const ring = new Int16Array(W * L);
  (function () {
    const r2 = (R + 0.5) * (R + 0.5), inside = new Uint8Array(W * L), dist = new Int16Array(W * L);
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
  const ray = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return { pr: x * c + z * s, pp: Math.abs(-x * s + z * c) }; };
  const nearestCell = (a, rg, rad) => { let b = null, bd = 1e9; const r = rad != null ? rad : R - rg;
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) if (RG(x, z) === rg) {
      const d = Math.hypot(x - r * Math.cos(a), z - r * Math.sin(a)); if (d < bd) { bd = d; b = [x, z]; } }
    return b; };
  const ph = []; for (let k = 0; k < 8; k++) ph.push(rng() * TAU);

  /* ---- 1. mesa (preview; export only if exportMesa) ---- */
  const bandKeys = ['mesaA', 'mesaB', 'mesaC', 'mesaD', 'mesaE', 'mesaF'];
  const bands = []; { let k = Math.floor(rng() * 6); while (bands.length < H) { const t = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < t; i++) bands.push(bandKeys[k]); k = (k + 1 + Math.floor(rng() * 2)) % 6; } }
  const mesaR = (y, th) => { const t = mH > 1 ? y / (mH - 1) : 1;
    let r = P.mesaTopRadius + (P.mesaBaseRadius - P.mesaTopRadius) * Math.pow(1 - t, 1.6);
    if (y % 5 === 4) r -= 0.9;
    const n = 0.5 * Math.sin(2 * th + ph[0] + y * 0.05) + 0.3 * Math.sin(5 * th + ph[1] - y * 0.11) + 0.2 * Math.sin(11 * th + ph[2] + y * 0.3);
    return r * (1 + P.mesaRough * n); };
  for (let y = 0; y < mH; y++) for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
    const d = Math.sqrt(x * x + z * z), th = ang(x, z), r = mesaR(y, th);
    if (d > r) continue;
    if (y === mH - 1) { set(x, y, z, (hash3(x, 0, z, P.seed) < 0.55 && d < r - 1) ? 'mesaTop' : bands[y]); continue; }
    if (P.mesaShell > 0 && d < r - P.mesaShell && y < mH - 3) { set(x, y, z, 'mesaFill'); continue; }
    set(x, y, z, bands[y]);
  }

  const th0 = (P.stairStartDeg % 360) * Math.PI / 180;
  const thE = (P.entranceDeg % 360) * Math.PI / 180;

  /* ---- 2. optional desert elevator (tunnel through the mesa) ---- */
  if (P.desertElevator) {
    if (y0 > 20) warn.push('Mesa taller than 20: the desert elevator exceeds the default OpenBlocks range (20).');
    const thT = thE, c = Math.cos(thT), s = Math.sin(thT), reach = P.mesaBaseRadius + 4;
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
      const pr = x * c + z * s, pp = Math.abs(-x * s + z * c);
      if (pr < -1.2 || pr > reach || pp > 1.3) continue;
      for (let y = 1; y <= 3; y++) if (y < 3 || pp < 0.7) { air(x, y, z); protect(x, y, z); }
      if (get(x, 0, z) || pr < reach - 3) set(x, 0, z, 'path');
    }
    for (let y = 1; y < y0 - 1; y++) { air(0, y, 0, true); protect(0, y, 0); }
    set(0, 0, 0, 'elevator', null, true);
  }

  /* ---- 3. roots (two big magic ones flank the entrance) ---- */
  const root = (a0, len, rise, thick, wig, key) => {
    const col = key || 'bark';
    for (let s = 0; s <= len; s += 0.35) {
      const t = s / len, a = a0 + wig * Math.sin(t * 3), rr = R - 0.5 + s;
      const cx = rr * Math.cos(a), cz = rr * Math.sin(a), cy = y0 - 1 + rise * (1 - t) * (1 - t), th = thick * (1 - t) + 0.7;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) {
        const x = Math.round(cx) + dx, z = Math.round(cz) + dz, y = Math.round(cy) + dy;
        if (y < y0 - 2) continue; const ex = x - cx, ez = z - cz, ey = y - cy;
        if (ex * ex + ez * ez + ey * ey * 1.6 <= th * th) { set(x, y, z, col, 12); protect(x, y, z); } } } };
  root(thE - 0.34, P.rootLength * 1.1, 6, 2.8, -0.15, 'magicRoot');
  root(thE + 0.34, P.rootLength * 1.1, 6, 2.8, 0.15, 'magicRoot');
  for (let k = 0; k < P.rootCount; k++) {
    const a0 = thE + 0.75 + (TAU - 1.5) * (k + 0.5 + (rng() - 0.5) * 0.5) / Math.max(1, P.rootCount);
    if (angDist(a0, th0) < 0.35) continue;                   // keep the stair foot clear
    root(a0, P.rootLength * (0.7 + rng() * 0.5), 3 + rng() * 3, 2.3, (rng() - 0.5) * 0.6);
  }
  // three huge ley-roots splay outward; four anchor roots climb the bark and visually
  // pull the sagging crown down (magic fixes the too-vertical silhouette)
  for (let i = 0; i < 3; i++) {
    const a0 = thE + 0.9 + i * 2.1 + (rng() - 0.5) * 0.5;
    if (angDist(a0, thE) < 0.55 || angDist(a0, th0) < 0.45) continue;
    root(a0, P.rootLength * (1.15 + rng() * 0.3), 4 + rng() * 2, 3.4, (rng() - 0.5) * 0.4, 'magicRoot');
  }
  for (let i = 0; i < 4; i++) {
    const a = thE + Math.PI * 0.5 + i * Math.PI * 0.5 + (rng() - 0.5) * 0.35;
    const h = 8 + rng() * 5;
    for (let y = y0 - 1; y <= y0 + h; y++) {
      const t = (y - y0) / h, rr = R + 0.4 + 0.45 * Math.sin(y * 0.45 + i) - t * 0.2;
      const x = Math.round(rr * Math.cos(a)), z = Math.round(rr * Math.sin(a));
      for (let dy = 0; dy <= 1; dy++) { set(x, y + dy, z, 'magicRoot', 12, true); protect(x, y + dy, z); }
      if (y === y0 + Math.floor(h)) { set(x, y + 1, z, 'glow', null, true); protect(x, y + 1, z); }
    }
  }

  /* ---- 4. tower shell, floors, cavity, noisy bark ---- */
  // Stair/ramp constants (all exposed in the Stairs group).
  const STAIR_EXTRA = Math.max(0, Math.min(2, Math.round(+P.stairClearance || 0)));
  const STAIR_CLEAR = G + STAIR_EXTRA;
  const STAIR_CUT = Math.max(0, Math.min(2, Math.round(+P.stairBarkCut || 0)));
  const STAIR_SYNC = Math.max(0.5, Math.min(3, +P.stairSync || 1.5));
  const alignK = P.grandBalconyFloor > 0
    ? Math.max(1, Math.min(N - 1, Math.round(P.grandBalconyFloor)))
    : (P.balconyEvery > 0 ? Math.max(1, Math.min(N - 1, Math.round(N * 0.45))) : -1);
  const alignYs = alignK > 0 ? y0 + alignK * S : 0;
  const BALCONY_MARGIN = Math.max(0, Math.min(1.5, +P.balconyArcMargin || 0));
  const alignHalfW = 1.5 + P.balconyWidth;
  const alignOuter = Math.max(1.5, 2.6 + alignHalfW - BALCONY_MARGIN);

  // Continuous bark profile for the ramp envelope; the voxel shell uses the
  // rounded version so the ramp can smooth convex turns with float radii.
  const bumpF = (a, y) => {
    const n = 0.45 * Math.sin(5 * a + 0.07 * y + ph[5]) + 0.3 * Math.sin(9 * a - 0.11 * y + ph[6]) +
      0.25 * Math.sin(2 * a + 0.03 * y + ph[7]);
    const flare = Math.max(0, (7 - (y - y0)) / 2.2);
    return Math.max(0, (n + 0.15) * AMP + flare);
  };
  const bump = (a, y) => Math.round(bumpF(a, y));
  const barkKey = (x, y, z) => { const a = ang(x, z);
    return Math.sin(3 * a + y * 0.13 + ph[3]) * Math.sin(7 * a - y * 0.06 + ph[4]) > 1 - 2.2 * P.accentAmount
      ? 'barkAccent' : 'bark'; };
  const layerType = y => { const rel = ((y - y0) % S + S) % S;
    if (rel === 0) return 'surface';
    if (rel >= S - PH) return 'plenum';
    if (rel === S - PH - 1 && y > y0) return 'ceiling';
    return 'room'; };
  const vein = (x, y, z) => { const a = ang(x, z);
    return Math.sin(3 * a + y * 0.13 + ph[3]) * Math.sin(7 * a - y * 0.06 + ph[4]) > 1 - 2.2 * P.accentAmount; };

  // ---- ramp schedule: half-block height quantum, one floor per gentle turn ----
  const RAMP_RISE = Math.max(1 / 16, Math.min(1, +P.stairRisePerCell || 1)); // blocks per cell
  const RAMP_REF = Math.max(4, R + G + SW / 2 + 1);       // reference path radius
  const RAMP_DT = 1 / RAMP_REF;
  const LAND_CELLS = Math.max(1, Math.min(8, Math.round(+P.stairLandingCells || 3)));
  const landAngle = LAND_CELLS / RAMP_REF;
  const ENV_CELLS = Math.max(0, Math.min(8, Math.round(+P.stairEnvelope || 0)));
  const doorFloors = []; for (let k = 0; k <= N; k++) if (k === N || (k > 0 && k % P.doorEvery === 0)) doorFloors.push(k);
  const rampSegs = [];
  {
    let t = 0, h = y0 + 1;
    for (let k = 1; k <= N; k++) {
      const climb = S / Math.max(1e-6, RAMP_RISE * RAMP_REF);
      rampSegs.push({ type: 'climb', k, t0: t, t1: t + climb, h0: h, h1: h + S });
      t += climb; h += S;
      const deckW = k === alignK ? 2 * Math.asin(Math.min(0.95, alignOuter / Math.max(4, R + G + 1))) : landAngle;
      rampSegs.push({ type: 'land', k, t0: t, t1: t + deckW, h0: h, h1: h, ys: y0 + k * S });
      t += deckW;
    }
    rampSegs.end = t;
  }
  const rampHeight = t => {
    if (t <= 0) return y0 + 1;
    for (const s of rampSegs) {
      if (t < s.t0) continue;
      if (t <= s.t1) {
        if (s.type === 'land') return s.h0;
        return s.h0 + (t - s.t0) / Math.max(1e-9, s.t1 - s.t0) * (s.h1 - s.h0);
      }
    }
    const last = rampSegs[rampSegs.length - 1];
    return last.h1 + (t - last.t1) * RAMP_RISE * RAMP_REF;
  };
  const landingAt = k => rampSegs.find(s => s.type === 'land' && s.k === k);
  const doorAngle = k => { const l = landingAt(k);
    return l ? th0 + (l.t0 + l.t1) / 2 : th0 + (k * S) / Math.max(1e-6, RAMP_RISE * RAMP_REF); };
  if (alignK > 0 && !doorFloors.includes(alignK)) doorFloors.push(alignK);
  doorFloors.sort((a, b) => a - b);
  const alignLand = alignK > 0 ? landingAt(alignK) : null;
  const tAlign = alignLand ? alignLand.t0 : 0;
  const tEnd = alignLand ? alignLand.t1 : 0;
  const tHalf = (tEnd - tAlign) / 2;
  const alignA = alignK > 0 ? doorAngle(alignK) : null;

  // ---- outer-lane smoothing at half resolution ----
  // Follow the noisy bark with a raw outer radius, then enforce a maximum
  // inward turn of a half block per half-cell angular step. The outer lane can
  // move outward freely, but cannot cut inward faster than that; the inner
  // lane is derived by subtracting the constant stair width.
  const barkR = (a, y) => R + bumpF(a, y);
  const OUTER_STEP = 1 / 2;                         // blocks per half-cell step
  const SMOOTH_STEPS = ENV_CELLS;                   // number of 1/8 steps each side
  const outerRawR = (a, y) => barkR(a, y) + G + STAIR_EXTRA + SW + 1; // outer lane cell centre
  const envelopeR = (a, y) => {
    if (SMOOTH_STEPS <= 0) return outerRawR(a, y);
    const dt = 1 / (8 * RAMP_REF);
    let f = outerRawR(a, y), b = f;
    for (let i = 1; i <= SMOOTH_STEPS; i++) {
      f = Math.max(outerRawR(a + i * dt, y), f - OUTER_STEP);
      b = Math.max(outerRawR(a - i * dt, y), b - OUTER_STEP);
    }
    return Math.max(f, b);
  };
  const rampInnerR = (a, y) => envelopeR(a, y) - SW;   // cell centre of inner lane
  const rampInnerRg = (a, y) => Math.max(-half, Math.min(2, Math.round(R - rampInnerR(a, y))));
  const rampRg = (a, y) => rampInnerRg(a, y) + STAIR_CUT;
  for (let y = y0 - 1; y <= yRoof; y++) {
    const lt = layerType(y);
    for (let z = -R - 6; z <= R + 6; z++) for (let x = -R - 6; x <= R + 6; x++) {
      const rg = RG(x, z);
      if (rg < 0) { if (-rg <= bump(ang(x, z), y) && y >= y0) set(x, y, z, barkKey(x, y, z), 0); continue; }
      if (rg === 0) { set(x, y, z, barkKey(x, y, z), 0, true); continue; }
      if (y === yRoof) { set(x, y, z, 'floor', null, true); continue; }
      if (rg === 1) { air(x, y, z, true); continue; }
      if (lt === 'surface') set(x, y, z, rg === 2 ? 'innerWall' : 'floor', null, true);
      else if (lt === 'plenum') air(x, y, z, true);
      else if (lt === 'ceiling') set(x, y, z, 'ceiling', null, true);
      else set(x, y, z, rg === 2 ? 'innerWall' : null, null, true);
    }
  }

  /* reserved openings (stair doors + entrance), computed before the risers so pipes route around them */
  const reserved = new Set(), rkey = (x, y, z) => x + ',' + y + ',' + z;
  // Balcony decks are reserved before the stairs so the stair volume stops at
  // the deck edge instead of growing through the grand balcony.
  const balconyDeckSet = new Set();
  const balconyCells = (a, halfW, ys) => {
    const out = [], outer = Math.max(1.5, 2.6 + halfW - BALCONY_MARGIN), outerRg = rampRg(a, ys + 1) - SW - 2;
    const br = Math.min(half, R + SW + 12 + Math.ceil(halfW));
    for (let z = -br; z <= br; z++) for (let x = -br; x <= br; x++) {
      const rg = RG(x, z);
      if (rg > 2 || rg < outerRg) continue;
      const r = ray(x, z, a);
      if (r.pr <= 0 || r.pp > outer) continue;
      out.push([x, z, rg, r.pp]);
    }
    return out;
  };
  let specialBalcony = null;
  if (alignK > 0) {
    const ys = alignYs, halfW = alignHalfW;
    const cells = balconyCells(alignA, halfW, ys);
    const deck = cells.filter(c => c[2] < -bump(ang(c[0], c[1]), ys));
    for (const [x, z] of deck) for (let y = ys + 1; y <= ys + 2; y++) reserved.add(rkey(x, y, z));
    specialBalcony = { k: alignK, a: alignA, ys, halfW, outer: alignOuter, cells, deck };
  }
  // closed cable-shaft access on the two tangential sides of a wall opening.
  // The opening itself stays walkable; the cable cavity is behind these panels.
  const cavityPanelSides = (x, z, y, openSet) => {
    for (const [dx, dz] of N8) {
      const px = x + dx, pz = z + dz;
      if (RG(px, pz) !== 1) continue;                  // only tangential cavity cells
      if (openSet.has(px + ',' + pz)) continue;        // don't panel between adjacent opening cells
      set(px, y, pz, 'doorPanel', 0, true);
      protect(px, y, pz);
      reserved.add(rkey(px, y, pz));
    }
  };
  // Lead the tunnel a little counter-clockwise of the stair centre. If the
  // angular rounding puts the opening exactly on a stair cell, this picks the
  // next cell over and gives the stair a clean one-block threshold landing.
  const DOOR_LEAD = Math.max(0, Math.min(1, +P.doorLead || 0)) / RAMP_REF;
  const doorCells = [];
  doorFloors.forEach(k => { const ys = y0 + k * S, a = doorAngle(k) + DOOR_LEAD;
    const inner = rampRg(a, ys + 1) + 1;
    for (let z = -R - 6; z <= R + 6; z++) for (let x = -R - 6; x <= R + 6; x++) { const rg = RG(x, z);
      if (rg < inner || rg > (k === N ? 3 : 2)) continue; const r = ray(x, z, a); if (r.pr <= 0 || r.pp > 1.0) continue;
      // The landing is the CW/left edge of the opening; the tunnel cells above
      // extend counter-clockwise from it, so the two left edges line up.
      for (let y = ys; y <= ys + 2; y++) { doorCells.push([x, y, z, rg, ys, a]); reserved.add(rkey(x, y, z)); } }
  });
  const entCells = [];
  for (let z = -R - 10; z <= R + 10; z++) for (let x = -R - 10; x <= R + 10; x++) { const rg = RG(x, z);
    if (rg > 2 || rg < -(G + SW + 5)) continue; const r = ray(x, z, thE); if (r.pr <= 0 || r.pp > 2.6) continue;
    for (let y = y0; y <= y0 + 5; y++) { entCells.push([x, y, z, rg, r.pp]); reserved.add(rkey(x, y, z)); } }

  // reserve the cavity cells that will become the stair-tunnel side panels, so no riser
  // is generated inside an access panel and then silently overwritten by it
  const doorCavity = new Set();
  for (const c of doorCells) if (c[3] === 1 && c[1] > c[4]) doorCavity.add(c[0] + ',' + c[2]);
  for (const c of doorCells) if (c[3] === 1 && c[1] > c[4]) {
    for (const [dx, dz] of N8) {
      const px = c[0] + dx, pz = c[2] + dz;
      if (RG(px, pz) === 1 && !doorCavity.has(px + ',' + pz)) reserved.add(rkey(px, c[1], pz));
    }
  }

  /* ---- 5. functional risers ---- */
  const riserSet = new Set(), isRiserCell = (x, y, z) => riserSet.has(rkey(x, y, z));
  // a floor hatch needs a climbable way out of the plenum: a supported ladder right under it
  const addHatchLadder = (hx, ys, hz) => {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = hx + dx, pz = hz + dz;
      if (RG(px, pz) < 3) continue;
      let ok = true;
      for (let y = ys - 1; y >= ys - PH; y--) if (isRiserCell(px, y, pz) || reserved.has(rkey(px, y, pz))) ok = false;
      if (!ok) continue;
      for (let y = ys - PH; y <= ys - 1; y++) { set(px, y, pz, 'brass', null, true); protect(px, y, pz); }
      const meta = dx > 0 ? 5 : dx < 0 ? 4 : dz > 0 ? 3 : 2;
      set(hx, ys, hz, 'hatch', meta, true); protect(hx, ys, hz);
      for (let y = ys - PH; y <= ys - 1; y++) {
        if (isRiserCell(hx, y, hz) || reserved.has(rkey(hx, y, hz))) continue;
        set(hx, y, hz, 'ladder', meta, true); protect(hx, y, hz);
      }
      return true;
    }
    return false;
  };
  const putRiser = (x, y, z) => { set(x, y, z, 'cableMarker', null, true); protect(x, y, z); riserSet.add(rkey(x, y, z)); };
  // BFS within one layer over allowed rings, avoiding reserved cells
  const layerPath = (y, from, to, rmin, rmax) => {
    if (from[0] === to[0] && from[1] === to[1]) return [from];
    const key = c => c[0] + ',' + c[1], prev = new Map([[key(from), null]]); let q = [from];
    while (q.length) { const nq = []; for (const c of q) { for (const [dx, dz] of N4) { const n = [c[0] + dx, c[1] + dz], k = key(n);
      if (prev.has(k)) continue; const rg = RG(n[0], n[1]); if (rg < rmin || rg > rmax || reserved.has(rkey(n[0], y, n[1]))) continue;
      prev.set(k, c); if (n[0] === to[0] && n[1] === to[1]) { const out = [n]; let p = c; while (p) { out.push(p); p = prev.get(key(p)); } return out.reverse(); }
      nq.push(n); } } q = nq; }
    return null; };
  const riserInfo = [];
  const nR = P.riserCount | 0;
  let straightA = null;
  if (nR > 0) { // the straight hanging riser: as far as possible from every stair door
    let best = 0, bd = -1; for (let i = 0; i < 180; i++) { const a = i / 180 * TAU; let md = 9;
      for (const k of doorFloors) md = Math.min(md, angDist(a, doorAngle(k))); md = Math.min(md, angDist(a, thE) - 0.3, angDist(a, th0) * 2);
      if (md > bd) { bd = md; best = a; } }
    // the straight riser deliberately crosses the grand balcony (the real pipe, not a fake one)
    straightA = alignK > 0 ? alignA : best; }

  /* ---- 5b. cable-shaft: a ladder column in the cavity with a side door into every plenum ---- */
  let shaftA = null, shaftCell = null, shaftMeta = 2;
  if (P.maintenanceShaft) {
    let best = 0, bd = -1;
    for (let i = 0; i < 360; i++) {
      const a = i / 360 * TAU; let md = 9;
      for (const k of doorFloors) md = Math.min(md, angDist(a, doorAngle(k)));
      md = Math.min(md, angDist(a, thE) - 0.1, angDist(a, th0), straightA != null ? angDist(a, straightA) : 9);
      if (md > bd) { bd = md; best = a; }
    }
    shaftA = best; shaftCell = nearestCell(shaftA, 1);
    const wall = N4.map(([dx, dz]) => [shaftCell[0] + dx, shaftCell[1] + dz]).find(c => RG(c[0], c[1]) === 2);
    if (wall) {
      const dx = wall[0] - shaftCell[0], dz = wall[1] - shaftCell[1];
      shaftMeta = dx > 0 ? 5 : dx < 0 ? 4 : dz > 0 ? 3 : 2;
    }
    for (let y = y0; y <= yRoof; y++) reserved.add(rkey(shaftCell[0], y, shaftCell[1]));
    // cut the inner wall open into every plenum and into the ground-floor room
    for (let y = y0; y <= yRoof - 1; y++) {
      const lt = layerType(y);
      if (lt !== 'plenum' && !(y >= y0 && y <= y0 + 1)) continue;
      for (const [dx, dz] of N4) {
        const x = shaftCell[0] + dx, z = shaftCell[1] + dz;
        if (RG(x, z) !== 2) continue;
        air(x, y, z, true); reserved.add(rkey(x, y, z));
      }
    }
    for (let y = y0; y <= yRoof; y++) {
      const isFloor = layerType(y) === 'surface';
      if (isFloor) set(shaftCell[0], y, shaftCell[1], 'hatch', shaftMeta, true);
      else set(shaftCell[0], y, shaftCell[1], 'ladder', shaftMeta, true);
      protect(shaftCell[0], y, shaftCell[1]);
      if (y % 4 === 0) {
        const b = nearestCell(shaftA, 0);
        if (b) { set(b[0], y, b[1], 'brass', null, true); protect(b[0], y, b[1]); reserved.add(rkey(b[0], y, b[1])); }
      }
    }
  }
  // weaving risers
  for (let j = 1; j < nR; j++) {
    const a0 = (straightA || 0) + j * TAU / nR, period = 9 + Math.floor(rng() * 5), p2 = rng() * TAU, amp = 0.16;
    const target = y => { const a = a0 + amp * Math.sin(y * 0.21 + p2); const out = Math.sin(y * TAU / period + p2) > -0.15;
      return nearestCell(a, out ? -1 : 0); };
    let cur = nearestCell(a0, 1), y = y0 - 1, n = 0;
    { const t = target(y), p = layerPath(y, cur, t, -1, 1); if (p) { p.forEach(c => putRiser(c[0], y, c[1])); cur = t; } else putRiser(cur[0], y, cur[1]); }
    for (y = y0; y <= yRoof - 1; y++) {
      if (reserved.has(rkey(cur[0], y, cur[1]))) { // dodge an opening: step sideways on the layer below first
        const alt = N4.map(([dx, dz]) => [cur[0] + dx, cur[1] + dz]).find(c => RG(c[0], c[1]) <= 0 && RG(c[0], c[1]) >= -1 && !reserved.has(rkey(c[0], y, c[1])));
        if (alt) { putRiser(alt[0], y - 1, alt[1]); cur = alt; } }
      const was = RG(cur[0], cur[1]); putRiser(cur[0], y, cur[1]); n++;
      const t = (y === yRoof - 1) ? nearestCell(a0, 1) : target(y);
      const p = layerPath(y, cur, t, -1, y === yRoof - 1 ? 1 : 0);
      if (p) { p.forEach(c => putRiser(c[0], y, c[1])); cur = t; }
      const now = RG(cur[0], cur[1]);
      if (was !== now) for (const [dx, dz] of N4) for (let dy = -1; dy <= 1; dy++) {   // the bark grows around the pipe where it dives in
        const x = cur[0] + dx, z = cur[1] + dz, yy = y + dy;
        if (RG(x, z) === -1 && !isProt(x, yy, z) && !reserved.has(rkey(x, yy, z)) && hash3(x, yy, z, 5) < 0.7) set(x, yy, z, 'bark', 12); }
      if (now === -1 && y % 4 === 0) for (const [dx, dz] of N4) { const x = cur[0] + dx, z = cur[1] + dz;
        if (RG(x, z) === -1 && !isRiserCell(x, y, z) && !reserved.has(rkey(x, y, z))) { set(x, y, z, 'brass', null, true); protect(x, y, z); } }
    }
    riserInfo.push('weaving'); }

  /* access panels, windows, lights, hatches */
  for (let k = 0; k < N; k++) {
    const ys = y0 + k * S, top = ys + S - PH - 2;   // last walkable room layer
    for (let j = 0; j < P.accessPanels; j++) { const a = (j + 0.5) * TAU / P.accessPanels + k * 0.2;
      for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { if (RG(x, z) !== 2) continue; const r = ray(x, z, a);
        if (r.pr > 0 && r.pp <= 0.5) for (let y = ys + 1; y <= top; y++) set(x, y, z, 'accessDoor', null, true); } }
    for (let j = 0; j < P.windowsPerFloor; j++) { const a = j * TAU / P.windowsPerFloor + k * 0.37 + ph[5];
      if (doorFloors.includes(k) && angDist(a, doorAngle(k)) < 0.4) continue;
      if (k === 0 && angDist(a, thE) < 0.5) continue;
      for (let z = -R - 6; z <= R; z++) for (let x = -R - 6; x <= R; x++) { const rg = RG(x, z); if (rg !== 0 && rg !== 2 && !(rg < 0 && rg >= -4)) continue;
        const r = ray(x, z, a); if (r.pr <= 0 || r.pp > 0.6) continue;
        for (let y = ys + 2; y <= Math.min(ys + 3, top); y++) { if (isRiserCell(x, y, z)) continue;
          if (rg < 0) { if (get(x, y, z) && !isProt(x, y, z)) air(x, y, z); } else set(x, y, z, 'window', null, true); } } }
    const rl = Math.max(2, Math.round((R - 3) / 2));
    if (k > 0) for (let j = 0; j < 4; j++) { const a = Math.PI / 4 + j * Math.PI / 2;
      set(Math.round(rl * Math.cos(a)), ys - PH - 1, Math.round(rl * Math.sin(a)), 'glow', null, true); }
    for (const [hx, hz] of [[rl + 1, 0], [-rl - 1, 0], [0, rl + 1], [0, -rl - 1]]) if (RG(hx, hz) >= 3) {
      set(hx, ys, hz, 'hatch', 2, true); protect(hx, ys, hz); addHatchLadder(hx, ys, hz);
    }
  }
  // (stair tunnels are carved after the ramp; see section 7b)
  // entrance at the foot of the tree: root portal + door blocks in the bark plane
  const stepMeta = (() => { const tx = -Math.cos(thE), tz = -Math.sin(thE); return Math.abs(tx) >= Math.abs(tz) ? (tx > 0 ? 0 : 1) : (tz > 0 ? 2 : 3); })();
  entCells.forEach(([x, y, z, rg, pp]) => {
    const open = y <= y0 + 3 && pp <= 1.7;
    const arch = y === y0 + 4 || (y === y0 + 5 && pp <= 2.1);
    if (y === y0) {                                  // monumental threshold + steps
      if (rg >= 0) set(x, y, z, 'entryLining', null, true);
      else if (pp <= 1.7) set(x, y, z, rg === -1 ? 'stairs' : 'entryLining', rg === -1 ? stepMeta : null, true);
      else if (pp <= 2.6) set(x, y, z, 'entryLining', null, true);
      protect(x, y, z); return;
    }
    if (open) {
      if (rg === 0) set(x, y, z, 'entrance', null, true);
      else if (rg === 1 || rg === 2) {               // framed passage; shoulders are solid lining
        if (pp <= 1.15) air(x, y, z, true); else set(x, y, z, 'entryLining', null, true);
      } else air(x, y, z, true);
      protect(x, y, z); return;
    }
    if (arch) {                                       // archivolt
      if (rg >= -2 && rg <= 2) set(x, y, z, 'entryLining', null, true);
    } else if (pp > 2.0 && rg >= -2 && rg <= 2) {
      set(x, y, z, 'entryLining', null, true);         // wide reveal / jambs
    }
    protect(x, y, z);
  });
  // bronze forecourt in front of the grand entry
  for (let z = -R - 10; z <= R + 10; z++) for (let x = -R - 10; x <= R + 10; x++) {
    const rg = RG(x, z); if (rg >= 0 || rg < -(G + SW + 5)) continue;
    const r = ray(x, z, thE); if (r.pr <= 0 || r.pp > 2.8) continue;
    const y = y0; if (!get(x, y, z) || get(x, y, z) === SLOT_INDEX.bark) set(x, y, z, 'metal', null, true);
  }
  // ground-floor arcade: magic columns with brass capitals, a brass ceiling ring and a floor inlay
  {
    const arcR = Math.max(3, R - 3), colH = Math.max(2, Math.min(roomH, 3));
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8 + ph[3];
      if (angDist(a, thE) < 0.45) continue;
      const x = Math.round(arcR * Math.cos(a)), z = Math.round(arcR * Math.sin(a));
      if (RG(x, z) < 3) continue;
      for (let y = y0 + 1; y <= y0 + colH; y++) { set(x, y, z, 'magicRoot', 12, true); protect(x, y, z); }
      set(x, y0 + colH + 1, z, 'brass', null, true); protect(x, y0 + colH + 1, z);
      if (colH + 2 <= roomH) { set(x, y0 + colH + 2, z, 'glow', null, true); protect(x, y0 + colH + 2, z); }
    }
    for (let z = -arcR - 1; z <= arcR + 1; z++) for (let x = -arcR - 1; x <= arcR + 1; x++) {
      const d = Math.hypot(x, z); if (RG(x, z) < 3) continue;
      if (Math.abs(d - (arcR - 1)) < 0.55) { set(x, y0, z, 'entryLining', null, true); protect(x, y0, z); }
      if (Math.abs(d - (arcR - 2)) < 0.55) { set(x, y0 + S - PH - 1, z, 'brass', null, true); protect(x, y0 + S - PH - 1, z); }
    }
  }
  // elevators: no carved shaft hole. The landing block is embedded in the floor and
  // a short brass support column bridges the plenum below it.
  for (let k = 0; k <= N; k++) {
    const ys = y0 + k * S;
    set(0, ys, 0, 'elevator', null, true);
    if (P.elevatorSupport && k > 0) {
      for (let dy = 1; dy <= PH; dy++) set(0, ys - dy, 0, 'brass', null, true);
    }
  }

  /* ---- 6. roof ---- */
  const roofDoor = doorAngle(N);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const rg = RG(x, z);
    if (rg === 0) { const r = ray(x, z, roofDoor); if (r.pr > 0 && r.pp <= 1.0) continue;
      const hp = 1 + (hash3(x, 7, z, P.seed) < 0.55 ? 1 : 0) + (hash3(x, 9, z, P.seed) < 0.2 ? 1 : 0);
      for (let y = yRoof + 1; y <= yRoof + hp; y++) set(x, y, z, 'bark', 0, true); }
    if (rg >= 3) { const r = ray(x, z, roofDoor);
      const walk = (Math.abs(x) % 4 === 0) || (Math.abs(x) <= 1 && Math.abs(z) <= 1) || (r.pr > 0 && r.pp <= 1.5);
      if (!walk) set(x, yRoof + 1, z, 'solar', null, true); } }
  if (domeH > 0) { const yb = yRoof + 3, hd = {};
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (RG(x, z) >= 0)
      hd[x + ',' + z] = Math.round(domeH * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / ((R + 0.5) * (R + 0.5)))));
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const h = hd[x + ',' + z]; if (h == null) continue;
      let mn = h; for (const [dx, dz] of N4) { const n = hd[(x + dx) + ',' + (z + dz)]; mn = Math.min(mn, n == null ? -1 : n); }
      if (RG(x, z) === 0) for (let y = yRoof + 1; y < yb; y++) if (!get(x, y, z)) set(x, y, z, 'dome', null, true);
      for (let y = yb + Math.min(h, mn + 1); y <= yb + h; y++) set(x, y, z, 'dome', null, true); } }
  if (shaftCell) { set(shaftCell[0], yRoof, shaftCell[1], 'hatch', shaftMeta, true); protect(shaftCell[0], yRoof, shaftCell[1]); }

  // Compatibility helpers for the normal-slope stair section: the ramp
  // schedule gives the walk-top height; the stair blocks live one cell below.
  const stairY = t => Math.max(y0, Math.round(rampHeight(t)) - 1);
  const stairInner = (a, y) => rampRg(a, y);

  /* ---- 7. exterior microblock ramp (1/2-block base, merged to slabs/stairs/full) ---- */
  const THICK = Math.max(1, Math.min(2, +P.stairFloatThick || 1.5));
  const SUPPORT = Math.max(0, Math.min(2, Math.round(+P.stairSupport || 0)));
  const SUPPORT2 = Math.max(1, Math.round(THICK * 2));
  // Canonical microblock corner bits: bit0 = +x, bit1 = +y, bit2 = +z.
  const LAYER0 = 0x33, LAYER1 = 0xCC;
  const TOP_HALF = [0x88, 0x44, 0xC0, 0x0C];       // +x, -x, +z, -z (y+)
  const BOT_HALF = [0x22, 0x11, 0x30, 0x03];       // +x, -x, +z, -z (y-)
  const microGrid = new Uint8Array(W * H * L);
  const cellData = new Map();
  const pathPoints = [];
  const stairPath = pathPoints;
  const surfaceTop = new Map();                    // "x,y,z" -> merged walking top
  const regKey = (x, y, z) => x + ',' + y + ',' + z;

  const topHalfMask = phi => {
    const tx = -Math.sin(phi), tz = Math.cos(phi);
    if (Math.abs(tx) >= Math.abs(tz)) return tx > 0 ? TOP_HALF[0] : TOP_HALF[1];
    return tz > 0 ? TOP_HALF[2] : TOP_HALF[3];
  };
  const maskHigh = m => { let t = 0; for (let i = 0; i < 8; i++) if (m & (1 << i)) t = Math.max(t, (i & 2) ? 1 : 0.5); return t; };
  const maskLow = m => { if (!m) return 0; let t = 1; for (let i = 0; i < 8; i++) if (m & (1 << i)) t = Math.min(t, (i & 2) ? 1 : 0.5); return t; };
  const isStairMask = m => { for (let d = 0; d < 4; d++) if (m === (LAYER0 | TOP_HALF[d]) || m === (LAYER1 | BOT_HALF[d])) return true; return false; };
  const mergeMask = mask => {
    if (mask === 0xFF) return { key: 'stairFull', meta: null };
    if (mask === LAYER0) return { key: 'stairSlab', meta: 0 };
    if (mask === LAYER1) return { key: 'stairSlab', meta: 8 };
    for (let d = 0; d < 4; d++) if (mask === (LAYER0 | TOP_HALF[d])) return { key: 'stairs', meta: d };
    for (let d = 0; d < 4; d++) if (mask === (LAYER1 | BOT_HALF[d])) return { key: 'stairs', meta: d | 4 };
    return { key: 'micro', meta: mask };
  };
  const topOfMerge = m => {
    if (m.key === 'stairFull') return 1;
    if (m.key === 'stairSlab') return m.meta & 8 ? 1 : 0.5;
    if (m.key === 'stairs') return m.meta & 4 ? 0.5 : 1;
    const mask = m.meta;                           // highest filled octant
    let top = 0;
    for (let i = 0; i < 8; i++) if (mask & (1 << i)) top = Math.max(top, (i & 2) ? 1 : 0.5);
    return top;
  };

  // 1) collect the ramp cells. Interior lane first; every outer lane copies the
  // same surface height, so curves stay level across the width.
  // 1) collect the ramp cells by scanning physical cells. This is the old
  // per-cell band test with the new gentle schedule, so turns cannot leave
  // holes: every cell whose radial position is in the band is considered.
  const SYNC_TOL = Math.max(0.06, STAIR_SYNC / RAMP_REF);
  const maxBark = Math.ceil((0.45 + 0.3 + 0.25 + 0.15) * AMP + 3.3);
  const bandR = Math.min(half, R + maxBark + G + SW + 8);
  for (let z = -bandR; z <= bandR; z++) for (let x = -bandR; x <= bandR; x++) {
    const rg = RG(x, z);
    if (rg < -(maxBark + G + SW + 5) || rg > 2) continue;
    const phi = ang(x, z), t0 = ((phi - th0) % TAU + TAU) % TAU;
    for (let rev = 0; ; rev++) {
      const t = t0 + rev * TAU;
      if (t > rampSegs.end) break;
      const h = rampHeight(t), H2 = Math.round(h * 2);
      const rg0 = rampRg(phi, h);
      const lane = rg0 - rg;
      if (lane < 0 || lane > SW) continue;
      if (lane === SW) {                                  // railing ring
        const ry = Math.ceil(H2 / 2);                     // one block above the walk top
        if (!reserved.has(rkey(x, ry, z)) && RG(x, z) < 0) {
          set(x, ry, z, 'railing', null, true); protect(x, ry, z);
        }
        continue;
      }
      const thin = SUPPORT === 0 || (SUPPORT === 1 && lane === SW - 1);
      const support = Math.max(2, thin ? 4 : SUPPORT2);
      const yTop = Math.ceil(H2 / 2) - 1;
      const yBot = Math.max(0, Math.floor((H2 - support) / 2));
      const seg = rampSegs.find(s => t >= s.t0 && t <= s.t1);
      const isLand = !!seg && seg.type === 'land';
      pathPoints.push({ x, z, t, phi, lane, Y: yTop, H2, land: isLand, type: '?' });
      for (let y = yBot; y <= yTop; y++) {
        const k = regKey(x, y, z);
        let d = cellData.get(k);
        if (!d) { d = { x, y, z, top: -1, surf: -1, bot: 9999, land: false, phi }; cellData.set(k, d); }
        if (H2 > d.surf) d.surf = H2;
        if (y === yTop && H2 > d.top) { d.top = H2; d.phi = phi; }
        if (H2 - support < d.bot) d.bot = H2 - support;
        d.land = d.land || isLand;
      }
    }
  }
  // Heal turns: if consecutive path points are more than one cell apart,
  // insert the cell at the midpoint. These are the missing steps that show up
  // as 1.5-block jumps at sharp bark turns.
  {
    const addAt = (phi, lane, H2, t, isLand) => {
      const rg0 = rampRg(phi, H2 / 2);
      const c = nearestCell(phi, rg0 - lane); if (!c) return null;
      const [x, z] = c, yTop = Math.ceil(H2 / 2) - 1;
      const thin = SUPPORT === 0 || (SUPPORT === 1 && lane === SW - 1);
      const support = Math.max(2, thin ? 4 : SUPPORT2);
      const yBot = Math.max(0, Math.floor((H2 - support) / 2));
      let fresh = false;
      for (let y = yBot; y <= yTop; y++) {
        const k = regKey(x, y, z);
        let d = cellData.get(k);
        if (!d) { d = { x, y, z, top: -1, surf: -1, bot: 9999, land: false, phi }; cellData.set(k, d); fresh = true; }
        if (H2 > d.surf) d.surf = H2;
        if (y === yTop && H2 > d.top) { d.top = H2; d.phi = phi; }
        if (H2 - support < d.bot) d.bot = H2 - support;
        d.land = d.land || isLand;
      }
      if (fresh) return { x, z, t, phi, lane, Y: yTop, H2, land: isLand, type: '?' };
      return null;
    };
    for (let pass = 0; pass < 3; pass++) {
      const byL = new Map();
      for (const p of pathPoints) { let a = byL.get(p.lane); if (!a) { a = []; byL.set(p.lane, a); } a.push(p); }
      for (const a of byL.values()) a.sort((p, q) => p.t - q.t || p.x - q.x || p.z - q.z);
      const adds = [];
      for (const [lane, a] of byL) for (let i = 1; i < a.length; i++) {
        const p = a[i - 1], c = a[i];
        if (p.x === c.x && p.z === c.z && p.Y === c.Y) continue;
        if (Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) <= 1) continue;
        const mt = (p.t + c.t) / 2, mph = ((th0 + mt) % TAU + TAU) % TAU;
        const h = rampHeight(mt), H2 = Math.round(h * 2);
        const seg = rampSegs.find(s => mt >= s.t0 && mt <= s.t1);
        const q = addAt(mph, lane, H2, mt, !!seg && seg.type === 'land');
        if (q) adds.push(q);
      }
      if (!adds.length) break;
      for (const q of adds) pathPoints.push(q);
    }
    // Vertical heal: a lane can jump two block levels at a sharp turn. Insert
    // the missing cell above the lower point so the player has a half step,
    // not a full-block gap.
    const keyset = new Set(pathPoints.map(p => p.x + ',' + p.Y + ',' + p.z + ',' + p.lane));
    const addCell = (x, z, Y, H2, phi, lane, t, isLand) => {
      const k = x + ',' + Y + ',' + z + ',' + lane;
      if (keyset.has(k)) return null;
      keyset.add(k);
      const thin = SUPPORT === 0 || (SUPPORT === 1 && lane === SW - 1);
      const support = Math.max(2, thin ? 4 : SUPPORT2);
      const yBot = Math.max(0, Math.floor((H2 - support) / 2));
      for (let y = yBot; y <= Y; y++) {
        const kk = regKey(x, y, z);
        let d = cellData.get(kk);
        if (!d) { d = { x, y, z, top: -1, surf: -1, bot: 9999, land: false, phi }; cellData.set(kk, d); }
        if (H2 > d.surf) d.surf = H2;
        if (y === Y && H2 > d.top) { d.top = H2; d.phi = phi; }
        if (H2 - support < d.bot) d.bot = H2 - support;
        d.land = d.land || isLand;
      }
      return { x, z, t, phi, lane, Y, H2, land: isLand, type: '?' };
    };
    for (let pass = 0; pass < 3; pass++) {
      const byL = new Map();
      for (const p of pathPoints) { let a = byL.get(p.lane); if (!a) { a = []; byL.set(p.lane, a); } a.push(p); }
      for (const a of byL.values()) a.sort((p, q) => p.t - q.t || p.Y - q.Y || p.x - q.x || p.z - q.z);
      const adds = [];
      for (const [lane, a] of byL) for (let i = 1; i < a.length; i++) {
        const p = a[i - 1], c = a[i];
        if (p.x === c.x && p.z === c.z && p.Y === c.Y) continue;
        if (Math.abs(c.Y - p.Y) < 2) continue;
        const yi = p.Y + 1;
        if (yi >= c.Y) continue;
        const q = addCell(p.x, p.z, yi, (yi + 1) * 2, p.phi, lane, (p.t + c.t) / 2, false);
        if (q) adds.push(q);
      }
      if (!adds.length) break;
      for (const q of adds) pathPoints.push(q);
    }
  }

  // A physical cell can be touched by several lanes/turns at different
  // heights. A voxel only has one surface, so snap every path point in that
  // cell to the cell's highest sampled top and drop duplicate points.
  {
    const seen = new Set(), keep = [];
    for (const p of pathPoints) {
      const d = cellData.get(regKey(p.x, p.Y, p.z));
      if (d && d.top >= 0) { p.Y = Math.ceil(d.top / 2) - 1; p.H2 = d.top; }
      const k = p.x + ',' + p.Y + ',' + p.z + ',' + p.lane;
      if (seen.has(k)) continue;
      seen.add(k); keep.push(p);
    }
    pathPoints.length = 0;
    for (const p of keep) pathPoints.push(p);
  }

  // Rebuild cell tops/supports from the path points after a level edit.
  const rebuildFromPoints = () => {
    cellData.clear();
    const surfaceKeys = new Set(pathPoints.map(p => regKey(p.x, p.Y, p.z)));
    for (const p of pathPoints) {
      const yTop = Math.ceil(p.H2 / 2) - 1;
      p.Y = yTop;
      const thin = SUPPORT === 0 || (SUPPORT === 1 && p.lane === SW - 1);
      const support = Math.max(2, thin ? 4 : SUPPORT2);
      const yBot = Math.max(0, Math.floor((p.H2 - support) / 2));
      for (let y = yBot; y <= yTop; y++) {
        const kk = regKey(p.x, y, p.z);
        // Never fill a lower tread's surface cell with this higher tread's
        // support; the lower tread must stay walkable.
        if (y < yTop && surfaceKeys.has(kk)) continue;
        let d = cellData.get(kk);
        if (!d) { d = { x: p.x, y, z: p.z, top: -1, surf: -1, bot: 9999, land: false, phi: p.phi }; cellData.set(kk, d); }
        if (p.H2 > d.surf) d.surf = p.H2;
        if (y === yTop && p.H2 > d.top) { d.top = p.H2; d.phi = p.phi; }
        if (p.H2 - support < d.bot) d.bot = p.H2 - support;
        d.land = d.land || p.land;
      }
    }
  };
  // Outer lanes follow the inner lane's level at the same angle; independent
  // sampling can put an outer tread a block above the inner one.
  {
    const master = pathPoints.filter(p => p.lane === 0).sort((a, b) => a.t - b.t);
    if (master.length) {
      for (const p of pathPoints) {
        if (p.lane === 0) continue;
        let best = master[0], bd = Infinity;
        for (const q of master) { const d = Math.abs(q.t - p.t); if (d < bd) { bd = d; best = q; } }
        p.H2 = best.H2;
      }
      rebuildFromPoints();
      // The inner lane can jump 1.5 blocks at a turn; split that on the outer
      // lanes with an intermediate whole-level tread (half-block steps).
      for (let pass = 0; pass < 4; pass++) {
        const byL = new Map();
        for (const p of pathPoints) { let a = byL.get(p.lane); if (!a) { a = []; byL.set(p.lane, a); } a.push(p); }
        for (const a of byL.values()) a.sort((p, q) => p.t - q.t || p.x - q.x || p.z - q.z);
        const seen = new Set(pathPoints.map(p => p.x + ',' + p.Y + ',' + p.z + ',' + p.lane));
        const adds = [];
        for (const [lane, a] of byL) for (let i = 1; i < a.length; i++) {
          const p = a[i - 1], c = a[i];
          if (c.H2 - p.H2 <= 8) continue;
          const H2 = p.H2 + 8, Y = Math.ceil(H2 / 2) - 1;
          const k = p.x + ',' + Y + ',' + p.z + ',' + lane;
          if (seen.has(k)) continue;
          seen.add(k);
          adds.push({ x: p.x, z: p.z, t: (p.t + c.t) / 2, phi: ang(p.x, p.z), lane, Y, H2, land: false, type: '?' });
        }
        if (!adds.length) break;
        for (const q of adds) pathPoints.push(q);
        rebuildFromPoints();
      }
    }
  }

  // Corner-scale neighbour heights for each surface cell. The previous/next
  // height is taken from the nearest *different* path cell in the same lane;
  // the two corners on the high side are at hNext/hPrev, the low side at the
  // other one. Nothing here is collapsed to a block until mergeMask().
  {
    const byL = new Map();
    for (const p of pathPoints) { let a = byL.get(p.lane); if (!a) { a = []; byL.set(p.lane, a); } a.push(p); }
    for (const a of byL.values()) {
      a.sort((p, q) => p.t - q.t || p.x - q.x || p.z - q.z);
      for (let i = 0; i < a.length; i++) {
        const p = a[i];
        let j = i - 1;
        while (j >= 0 && a[j].x === p.x && a[j].z === p.z && a[j].Y === p.Y) j--;
        let k = i + 1;
        while (k < a.length && a[k].x === p.x && a[k].z === p.z && a[k].Y === p.Y) k++;
        p.hPrev = j >= 0 ? a[j].H2 : p.H2;
        p.hNext = k < a.length ? a[k].H2 : p.H2;
        const d = cellData.get(regKey(p.x, p.Y, p.z));
        if (d && p.H2 >= d.top) { d.hPrev = p.hPrev; d.hNext = p.hNext; }
      }
    }
  }

  // 2) Build the 1/2 masks directly, surface first, then support from the
  // surface corner columns, and only then convert to Minecraft shapes.
  let stairCount = 0, microCount = 0, stairCapCount = 0;
  const stairCol = new Map();
  const stairTopSet = new Set(), stairUnderSet = new Set(), rampSet = new Set();
  const mergedAt = new Map();
  const emit = d => {
    const i = I(d.x, d.y, d.z);
    const isSurface = d.top >= 0;
    const surfTop = d.surf >= 0 ? d.surf : d.top;
    const surfaceY = isSurface ? Math.ceil(d.top / 2) - 1 : Math.ceil(surfTop / 2) - 1;
    const m = mergeMask(microGrid[i]);
    if (+P.stairRaw) set(d.x, d.y, d.z, 'micro', microGrid[i], true);
    else set(d.x, d.y, d.z, m.key, m.meta, true);
    protect(d.x, d.y, d.z);
    rampSet.add(regKey(d.x, d.y, d.z));
    if (isSurface) {
      stairCount++;
      stairTopSet.add(regKey(d.x, d.y, d.z));
      surfaceTop.set(regKey(d.x, d.y, d.z), d.y + topOfMerge(m));
      const ck = d.x + ',' + d.z;
      if (!stairCol.has(ck)) stairCol.set(ck, []);
      stairCol.get(ck).push(d.y);
    } else {
      stairUnderSet.add(regKey(d.x, d.y, d.z));
    }
    mergedAt.set(regKey(d.x, d.y, d.z), m);
    if (m.key === 'micro') microCount++;
  };

  // Surface cells: build the 1/2 corner mask from the local up/down heights.
  // A corner is filled in the bottom half when its surface is above the cell
  // floor, and in the top half when it rises above mid-cell. The mask is only
  // converted to stairs/slabs/full at emit().
  for (const d of cellData.values()) {
    if (d.top < 0) continue;
    const i = I(d.x, d.y, d.z);
    const hPrev = d.hPrev != null ? d.hPrev : d.top;
    const hNext = d.hNext != null ? d.hNext : d.top;
    const hLow = Math.min(hPrev, hNext) - d.y * 2;
    const hHigh = Math.max(hPrev, hNext) - d.y * 2;
    const up = hNext >= hPrev ? topHalfMask(d.phi) : (LAYER1 & ~topHalfMask(d.phi));
    const down = LAYER1 & ~up;
    let mask = 0;
    if (hHigh - hLow < 1) {
      // Less than half a block across the cell: a flat tread, not a ramp.
      const hc = (hHigh + hLow) * 0.5;
      if (hc > 0) mask |= LAYER0;
      if (hc > 1) mask |= LAYER1;
    } else {
      if (hHigh > 0 || hLow > 0) mask |= LAYER0;
      // A descending cell whose high side is already inside this cell is a
      // flat top, not a reversed stair. This is the local peak that used to
      // become two stairs at the same Y.
      if (hNext < hPrev && hPrev - d.y * 2 > 1 && hPrev - d.y * 2 <= 2) {
        mask |= LAYER1;
      } else {
        if (hHigh > 1) mask |= up;
        if (hLow > 1) mask |= down;
      }
    }
    microGrid[i] |= mask;
  }
  // Support cells: project the microblock corners of the surface above
  // straight down. Thin support keeps only the top (or bottom) 1/2 corners;
  // full-height support fills the whole corner column.
  for (const d of cellData.values()) {
    if (d.top >= 0) continue;
    const i = I(d.x, d.y, d.z);
    const surfTop = d.surf >= 0 ? d.surf : d.top;
    const surfaceY = Math.ceil(surfTop / 2) - 1;
    if (d.y >= surfaceY) continue;
    const above = cellData.get(regKey(d.x, surfaceY, d.z));
    let top = 0, bot = 0;
    if (above) {
      const am = microGrid[I(above.x, above.y, above.z)];
      const seen = new Set();
      for (let b = 0; b < 8; b++) if (am & (1 << b)) {
        const xb = b & 1, zb = (b & 4) ? 1 : 0, q = xb | (zb << 1);
        if (seen.has(q)) continue; seen.add(q);
        top |= 1 << (xb | 2 | (zb ? 4 : 0));
        bot |= 1 << (xb | (zb ? 4 : 0));
      }
    }
    if (!top && !bot) { top = 0x0C; bot = 0x0C; }
    const lo = Math.max(0, d.bot - d.y * 2), hi = Math.min(2, surfTop - d.y * 2);
    if (hi - lo <= 1) microGrid[i] = hi <= 1 ? bot : top;
    else if (hi <= 1) microGrid[i] = bot;
    else if (lo >= 1) microGrid[i] = top;
    else microGrid[i] = top | bot;
  }
  // Corner-space max-step solver. The mask is authoritative; no block is
  // placed here. A cell is a stair (low entry 0.5, high exit 1.0) when an
  // incoming tread is below its mid-cell or an outgoing tread is above its
  // exit. Everything else stays a flat slab/full.
  for (let pass = 0; pass < 6; pass++) {
    const byL = new Map();
    for (const p of pathPoints) { let a = byL.get(p.lane); if (!a) { a = []; byL.set(p.lane, a); } a.push(p); }
    for (const a of byL.values()) a.sort((p, q) => p.t - q.t || p.x - q.x || p.z - q.z);
    const inMin = new Map(), outNeed = new Map();
    for (const a of byL.values()) for (let i = 1; i < a.length; i++) {
      const p = a[i - 1], c = a[i];
      if (c.t - p.t > 0.25 || (p.x === c.x && p.z === c.z)) continue;
      const pk = regKey(p.x, p.Y, p.z), ck = regKey(c.x, c.Y, c.z);
      const pm = microGrid[I(p.x, p.Y, p.z)], cm = microGrid[I(c.x, c.Y, c.z)];
      const inHigh = p.Y + maskHigh(pm), need = c.Y + maskLow(cm) - 0.5;
      if (!inMin.has(ck) || inHigh < inMin.get(ck)) inMin.set(ck, inHigh);
      if (!outNeed.has(pk) || need > outNeed.get(pk)) outNeed.set(pk, need);
    }
    let changed = false;
    for (const d of cellData.values()) {
      if (d.top < 0) continue;
      const i = I(d.x, d.y, d.z), m = microGrid[i], k = regKey(d.x, d.y, d.z);
      const inHigh = inMin.get(k), need = outNeed.get(k);
      const needStair = (inHigh != null && inHigh < d.y + 0.5 - 1e-6) ||
                        (need != null && need > d.y + maskHigh(m) + 1e-6);
      if (needStair && !isStairMask(m)) { microGrid[i] = LAYER0 | topHalfMask(d.phi); changed = true; }
      else if (!needStair && isStairMask(m)) { microGrid[i] = LAYER1; changed = true; }
    }
    if (!changed) break;
  }
  for (const d of cellData.values()) emit(d);
  // Fill the path points with their merged surface type/top for the validator.
  for (const p of pathPoints) {
    const m = mergedAt.get(regKey(p.x, p.Y, p.z));
    if (m) { p.type = m.key; p.meta = m.meta; p.top = p.Y + topOfMerge(m); }
  }

  // 3) validator: max step between neighbouring ramp cells (same lane) and
  // transverse disagreement at the same angular station.
  let stairMaxStep = 0, stairBadSteps = 0, stairTransMax = 0, stairTransBad = 0, sameHeightStairs = 0;
  const dbgBad = [];
  const byLane = new Map();
  for (const p of pathPoints) { let a = byLane.get(p.lane); if (!a) { a = []; byLane.set(p.lane, a); } a.push(p); }
  for (const a of byLane.values()) a.sort((p, q) => p.t - q.t || p.x - q.x || p.z - q.z);
  // Corner-space max-step check. It reads masks only; no merged type is used.
  for (const a of byLane.values()) for (let i = 1; i < a.length; i++) {
    const p = a[i - 1], c = a[i]; if (c.t - p.t > 0.25) continue;
    if (p.x === c.x && p.z === c.z && p.Y === c.Y) continue;
    const pm = microGrid[I(p.x, p.Y, p.z)], cm = microGrid[I(c.x, c.Y, c.z)];
    const d = (c.Y + maskLow(cm)) - (p.Y + maskHigh(pm));
    const step = Math.abs(d);
    if (step > stairMaxStep) stairMaxStep = step;
    if (step > 0.5001) {
      stairBadSteps++;
      dbgBad.push({ kind: 'long', p: [p.x, p.Y, p.z], c: [c.x, c.Y, c.z], step, pm, cm });
    }
    if (isStairMask(pm) && isStairMask(cm) && p.Y === c.Y) sameHeightStairs++;
  }
  const laneOrder = [...byLane.keys()].sort((a, b) => a - b);
  for (let li = 0; li + 1 < laneOrder.length; li++) {
    const A = byLane.get(laneOrder[li]), B = byLane.get(laneOrder[li + 1]);
    for (const p of A) {
      let best = null, bd = Infinity;
      for (const q of B) { const d = Math.abs(q.t - p.t); if (d < bd) { bd = d; best = q; } }
      if (!best || bd > SYNC_TOL) continue;
      const pm = microGrid[I(p.x, p.Y, p.z)], bm = microGrid[I(best.x, best.Y, best.z)];
      const d = Math.max((best.Y + maskLow(bm)) - (p.Y + maskHigh(pm)),
                         (p.Y + maskLow(pm)) - (best.Y + maskHigh(bm)));
      if (d > stairTransMax) stairTransMax = d;
      if (d > 0.5001) {
        stairTransBad++;
        dbgBad.push({ kind: 'trans', p: [p.x, p.Y, p.z], q: [best.x, best.Y, best.z], step: d, pm, qm: bm });
      }
    }
  }
  if (stairBadSteps > 0 || sameHeightStairs > 0 || stairTransBad > Math.max(2, SW * 2))
    warn.push('Ramp check: longitudinal ' + stairBadSteps + ' >0.5 (max ' + stairMaxStep +
      '), transverse ' + stairTransBad + ' >0.5 (max ' + stairTransMax +
      '), same-height stairs ' + sameHeightStairs + '.');

  /* ---- 7b. stair tunnels, carved after the ramp so they align with it ---- */
  // Resolve each tunnel's target surface height once (floor-top in 1/2
  // units), then fill or clear every cell by converting that height to the
  // corner mask for the cell.
  const doorTopH2 = new Map();
  for (const c of doorCells) if (!doorTopH2.has(c[4])) doorTopH2.set(c[4], (c[4] + 1) * 2);
  doorCells.forEach(([x, y, z, rg, ys]) => {
    const targetH2 = doorTopH2.get(ys);
    const cellTopH2 = (y + 1) * 2;
    const mask = targetH2 >= cellTopH2 && targetH2 > y * 2 ? 0xFF : 0;
    if (mask) {
      microGrid[I(x, y, z)] = mask;
      if (rg >= 0) set(x, y, z, 'floor', null, true);
      else set(x, y, z, 'bark', 12, true);
      protect(x, y, z);
    } else {
      air(x, y, z, true);
      if (rg === 1) cavityPanelSides(x, z, y, doorCavity);
      protect(x, y, z);
    }
  });

  /* ---- 8. straight hanging riser: pierces the inner stair lane, the stairs wrap around it ---- */
  if (straightA != null) {
    const laneRg = rampRg(straightA, alignK > 0 ? alignYs + 1 : y0 + S) - (SW >= 2 ? 0 : 1);
    const c = nearestCell(straightA, laneRg);
    const yTop = yRoof - 1;
    for (let y = y0 - 1; y <= yTop; y++) putRiser(c[0], y, c[1]);
    const tap = y => { const t = nearestCell(straightA, 1); const p = layerPath(y, c, t, Math.min(laneRg, -1), 1);
      if (p) p.forEach(q => putRiser(q[0], y, q[1])); return p; };
    tap(y0 - 1); tap(yTop);
    for (let k = 1; k < N; k++) tap(y0 + k * S - 1);                    // a tap into every floor plenum
    for (let y = y0 + 2; y < yTop; y += 4) { if (layerType(y) === 'plenum') continue;   // brass brackets tie it to the trunk
      const p = layerPath(y, c, nearestCell(straightA, 0), Math.min(laneRg, -1), 0);
      if (p) p.slice(1, -1).forEach(q => { if (!isRiserCell(q[0], y, q[1])) { set(q[0], y, q[1], 'brass', null, true); protect(q[0], y, q[1]); } }); }
    for (let y = yTop + 1; y <= yRoof + 4; y++) { set(c[0], y, c[1], y === yRoof + 5 - 1 ? 'brass' : 'decorPipe', null, true); protect(c[0], y, c[1]); }
    set(c[0], yRoof + 5, c[1], 'glow', null, true);
    riserInfo.unshift('straight');
  }

  /* ---- 9. metal balconies, one of them aligned with a stair gap ---- */
  const balc = [], balconyAngles = [];
  const buildBalcony = (k, aHint, halfW, special, pre) => {
    const ys = y0 + k * S, outer = Math.max(1.5, 2.6 + halfW - BALCONY_MARGIN);
    const cellsFor = a => balconyCells(a, halfW, ys);
    const validCell = (x, z) => {
      const ys2 = stairCol.get(x + ',' + z) || [];
      if (ys2.some(sy => sy >= ys && sy <= ys + 2)) return false;
      for (let y = ys - 2; y <= ys + 3; y++) {
        if (isRiserCell(x, y, z)) return false;
        if (reserved.has(rkey(x, y, z))) return false;
      }
      return true;
    };
    const valid = (cells, ignoreStairs, ignoreReserved, ignoreRisers) => { for (const [x, z] of cells) {
      const ys2 = stairCol.get(x + ',' + z) || [];
      if (!ignoreStairs && ys2.some(sy => sy >= ys && sy <= ys + 2)) return false;
      for (let y = ys - 2; y <= ys + 3; y++) {
        if (!ignoreRisers && isRiserCell(x, y, z)) return false;
        if (!ignoreReserved && reserved.has(rkey(x, y, z))) return false;
      } }
      return true; };
    let pick = null;
    if (pre) pick = { a: pre.a, cells: pre.cells };
    else if (special) { const cells = cellsFor(aHint); if (valid(cells, true, true, true)) pick = { a: aHint, cells }; }
    for (let i = 0; i < 96 && !pick; i++) {
      const a = (aHint != null ? aHint : doorAngle(k) + Math.PI) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 96;
      const cells = cellsFor(a); if (valid(cells)) pick = { a, cells };
    }
    if (!pick) {
      // Wide balconies can be partly blocked by the gentle ramp. Keep the
      // largest usable portion instead of dropping the balcony entirely.
      let best = null;
      for (let i = 0; i < 96; i++) {
        const a = (aHint != null ? aHint : doorAngle(k) + Math.PI) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 96;
        const cells = cellsFor(a).filter(([x, z]) => validCell(x, z));
        if (!best || cells.length > best.cells.length) best = { a, cells };
      }
      if (best && best.cells.length >= 6) pick = best;
    }
    if (!pick) { warn.push('No room for a balcony on floor ' + k + '.'); return; }
    balc.push(k); balconyAngles.push({ k, a: pick.a, ys });
    const outerRg = rampRg(pick.a, ys + 1) - SW - 2;
    const openW = 0.55 + 0.22 * (P.balconyWidth + 1);      // wider door into the interior
    // A balcony must never cut through the stair ribbon or its supports.
    const stairCell = (x, y, z) => { const k = x + ',' + y + ',' + z; return stairTopSet.has(k) || stairUnderSet.has(k); };
    const deck = pick.cells.filter(c => c[2] < -bump(ang(c[0], c[1]), ys));
    // Grand-balcony edges: the last/first stair cells outside the pause become
    // stair landings; the rest of the deck is forced to metal. The stair path
    // still runs flat across the deck for the validator, so arrival/departure
    // are guaranteed flush or a single half step.
    let edgeBefore = null, edgeAfter = null;
    if (special) {
      const inner = stairPath.filter(c => c.lane === 0);
      edgeBefore = inner.filter(c => c.t < tAlign).sort((a, b) => b.t - a.t)[0] || null;
      edgeAfter = inner.filter(c => c.t > tEnd).sort((a, b) => a.t - b.t)[0] || null;
    }
    const nearEdge = (x, z, b) => !!b && Math.abs(x - b.x) <= 1 && Math.abs(z - b.z) <= 1;
    for (const [x, z, rg] of deck) {
      const key = x + ',' + ys + ',' + z;
      if (special) {
        const edge = nearEdge(x, z, edgeBefore) || nearEdge(x, z, edgeAfter);
        if (edge) {
          set(x, ys, z, 'stairFull', null, true);
          stairTopSet.add(key);
        } else {
          set(x, ys, z, 'metal', null, true);
          stairTopSet.delete(key); stairUnderSet.delete(x + ',' + (ys - 1) + ',' + z);
        }
      } else if (!isRiserCell(x, ys, z) && !stairCell(x, ys, z)) {
        set(x, ys, z, 'metal', null, true);   // leave the real pipe intact
      }
      protect(x, ys, z);
      balconyDeckSet.add(key);
      for (let y = ys + 1; y <= ys + 2; y++) {
        if (!isRiserCell(x, y, z) && !stairCell(x, y, z)) air(x, y, z, true);
        protect(x, y, z);
      }
    }
    // perimeter railing: outer radial edge, and both angular edges on normal balconies
    for (const [x, z, rg, pp] of deck) {
      const outerEdge = rg === outerRg;
      const sideEdge = rg <= -2 && pp > outer - 1.1;   // keep the inner ring open to the walkway
      if ((outerEdge && special) || (sideEdge && !special)) {
        if (!isRiserCell(x, ys + 1, z) && !stairCell(x, ys + 1, z)) set(x, ys + 1, z, 'metalRail', null, true);
        protect(x, ys + 1, z);
      }
    }
    // interior opening, with closed cable-shaft access on both sides of the tunnel
    const balcOpen = new Set();
    for (const [x, z, rg, pp] of pick.cells) if (rg === 1 && pp <= openW) balcOpen.add(x + ',' + z);
    for (const [x, z, rg, pp] of pick.cells) {
      if (rg >= -bump(ang(x, z), ys) && rg <= 2 && pp <= openW && !(special && reserved.has(rkey(x, ys, z)))) {
        if (!stairCell(x, ys, z)) set(x, ys, z, 'floor', null, true);
        for (let y = ys + 1; y <= ys + 2; y++) {
          if (!stairCell(x, y, z)) { air(x, y, z, true); cavityPanelSides(x, z, y, balcOpen); }
          protect(x, y, z);
        }
        protect(x, ys, z);
      }
    }
    const lc = nearestCell(pick.a + 1.1 / (R + 1), -1);
    if (lc && !isRiserCell(lc[0], ys + 3, lc[1])) { set(lc[0], ys + 3, lc[1], 'glow', null, true); protect(lc[0], ys + 3, lc[1]); }
  };
  const balconyKs = new Set();
  if (P.balconyEvery > 0) for (let k = P.balconyEvery; k < N; k += P.balconyEvery) balconyKs.add(k);
  if (alignK > 0) balconyKs.add(alignK);
  for (const k of [...balconyKs].sort((a, b) => a - b)) {
    const special = k === alignK;
    const halfW = special ? 1.5 + P.balconyWidth : 0.5 + rng() * (P.balconyWidth + 1);
    const pre = special ? specialBalcony : null;
    buildBalcony(k, special ? alignA : doorAngle(k) + Math.PI, halfW, special, pre);
  }

  /* ---- 9b. catwalk on balcony floors, connected to the balcony deck ---- */
  if (P.floorBelts) {
    const every = Math.max(1, Math.round(+P.walkwayEvery || 1));
    const width = Math.max(1, Math.min(3, Math.round(+P.walkwayWidth || 1)));
    const cwMeta = P.catwalkMeta == null ? 8 : Math.max(0, Math.min(15, Math.round(+P.catwalkMeta)));
    const catFloors = [...new Set([...balconyKs, ...(alignK > 0 ? [alignK] : [])])].sort((a, b) => a - b);
    let normalIdx = 0;
    for (const k of catFloors) {
      if (k <= 0) continue;
      if (k !== alignK && (normalIdx++ % every)) continue;
      const ys = y0 + k * S, grand = k === alignK;
      const beltR = Math.min(half, R + 8 + width);
      const placed = [];
      for (let w = 1; w <= width; w++) {
        for (let z = -beltR; z <= beltR; z++) for (let x = -beltR; x <= beltR; x++) {
          // Normal balconies: the catwalk is an outer walkway at the balcony
          // deck edge, so the deck connects directly. The grand balcony keeps
          // the current inner-gap ring.
          const target = grand
            ? rampRg(ang(x, z), ys + 1) + w
            : rampRg(ang(x, z), ys + 1) - SW - 2 - w;
          if (RG(x, z) !== target) continue;
          if (RG(x, z) >= 0) continue;
          const key = x + ',' + ys + ',' + z;
          if (stairTopSet.has(key) || stairUnderSet.has(key) || isProt(x, ys, z) ||
              reserved.has(key) || balconyDeckSet.has(key) || get(x, ys, z)) continue;
          // Normal balconies: cut the ring near the stairs; the deck is the
          // connection. The grand balcony keeps its current direct behaviour.
          if (!grand) {
            let near = false;
            for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++)
              for (let dz = -1; dz <= 1 && !near; dz++) {
                const q = (x + dx) + ',' + (ys + dy) + ',' + (z + dz);
                if (stairTopSet.has(q) || stairUnderSet.has(q)) near = true;
              }
            if (near) continue;
          }
          set(x, ys, z, 'catwalk', cwMeta, true); protect(x, ys, z); placed.push([x, z]);
        }
      }
      // Bridge the ring to the balcony deck when the deck is separated by a
      // one/two-cell gap (common on partial balconies). Only air is filled.
      if (placed.length) {
        const metal = SLOT_INDEX.metal;
        for (const [x, z] of placed) {
          if (get(x + 1, ys, z) === metal || get(x - 1, ys, z) === metal ||
              get(x, ys, z + 1) === metal || get(x, ys, z - 1) === metal) continue;
          let best = null, bd = 17;
          for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) {
            if (get(x + dx, ys, z + dz) !== metal) continue;
            const d = Math.abs(dx) + Math.abs(dz);
            if (d < bd) { bd = d; best = [x + dx, z + dz]; }
          }
          if (!best) continue;
          const [mx, mz] = best, steps = Math.max(Math.abs(mx - x), Math.abs(mz - z));
          for (let i = 1; i < steps; i++) {
            const px = Math.round(x + (mx - x) * i / steps);
            const pz = Math.round(z + (mz - z) * i / steps);
            if (get(px, ys, pz) || reserved.has(rkey(px, ys, pz))) continue;
            set(px, ys, pz, 'catwalk', cwMeta, true); protect(px, ys, pz);
          }
        }
      }
    }
  }

  // Grand-balcony arrival/departure: the deck is flush when the last tread
  // before it exits at deck-top minus a half step, and the first tread after it
  // enters at deck-top or one half step up.
  let balconyArrivalStep = 0, balconyDepartureStep = 0;
  if (specialBalcony) {
    const inner = stairPath.filter(c => c.lane === 0);
    const before = inner.filter(c => c.t < tAlign).sort((a, b) => b.t - a.t)[0];
    const after = inner.filter(c => c.t > tEnd).sort((a, b) => a.t - b.t)[0];
    if (before) balconyArrivalStep = Math.max(0, (alignYs + 1) - (before.top != null ? before.top : alignYs + 1));
    if (after) balconyDepartureStep = Math.max(0, (after.type === 'stairs' ? after.Y + 0.5 : (after.top != null ? after.top : alignYs + 1)) - (alignYs + 1));
  }
  if (balconyArrivalStep > 0.5001 || balconyDepartureStep > 0.5001)
    warn.push('Grand-balcony stair step: arrival ' + balconyArrivalStep + ', departure ' + balconyDepartureStep + '.');

  // on balcony floors the nearest regular cable panel is redundant: the balcony tunnel
  // has its own side access. Keep the other panels in place (configurable).
  if (P.balconyPanelCull) for (const b of balconyAngles) {
    const cols = [];
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
      if (RG(x, z) !== 2) continue;
      if (get(x, b.ys + 1, z) !== SLOT_INDEX.accessDoor) continue;
      cols.push({ x, z, a: ang(x, z), d: angDist(ang(x, z), b.a) });
    }
    if (!cols.length) continue;
    // group the two-cell-wide openings; only cull if at least two regular accesses remain
    const groups = [];
    for (const c of cols) {
      let g = groups.find(q => angDist(q.a, c.a) < 0.16);
      if (!g) { g = { a: c.a, cols: [] }; groups.push(g); }
      g.cols.push(c);
    }
    if (groups.length < 2) continue;
    groups.sort((p, q) => angDist(p.a, b.a) - angDist(q.a, b.a));
    for (const c of groups[0].cols) {
      for (let y = b.ys + 1; y <= b.ys + roomH; y++) { set(c.x, y, c.z, 'servicePanel', null, true); protect(c.x, y, c.z); }
    }
  }

  /* ---- 10. branches, stair-support branches, canopy, vines ---- */
  const free = (x, y, z) => inb(x, y, z) && RG(x, z) < 0 && !isProt(x, y, z) && !reserved.has(rkey(x, y, z)) && y >= y0;
  // Support branches follow the user's rule: they may replace full blocks
  // anywhere; a walked-on stair/slab is never replaced; an underside piece
  // (its top is not a walking surface) may be replaced; empty cells below the
  // ribbon may be filled so the branch adheres to the underside.
  const branchSet = (x, y, z) => {
    if (!inb(x, y, z) || RG(x, z) >= 0 || y < y0 || reserved.has(rkey(x, y, z))) return false;
    const k = x + ',' + y + ',' + z;
    if (stairTopSet.has(k)) return get(x, y, z) === SLOT_INDEX.stairFull;
    if (stairUnderSet.has(k)) return true;
    if (isProt(x, y, z)) return false;
    const v = get(x, y, z);
    return !v || v === SLOT_INDEX.stairFull;
  };
  const leaf = (x, y, z) => { if (!free(x, y, z) || get(x, y, z)) return;
    const r = hash3(x, y, z, P.seed + 5);
    if (r < P.glowAmount) set(x, y, z, 'glow');
    else if (r < P.glowAmount + 0.15) set(x, y, z, 'leavesAccent');
    else if (r < P.glowAmount + 0.22) set(x, y, z, 'magicLeaf');
    else set(x, y, z, 'leaves'); };
  const limb = (p0, p1, p2, t0w, t1w, support) => { const n = Math.ceil(Math.hypot(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]) * 3) + 1;
    const can = support ? branchSet : free;
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t;
      const c = [0, 1, 2].map(j => u * u * p0[j] + 2 * u * t * p1[j] + t * t * p2[j]), th = t0w * (1 - t) + t1w * t;
      const rr = Math.ceil(th);
      for (let dz = -rr; dz <= rr; dz++) for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        const x = Math.round(c[0]) + dx, y = Math.round(c[1]) + dy, z = Math.round(c[2]) + dz;
        if ((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 <= th * th + 0.15 && can(x, y, z)) set(x, y, z, 'bark', 12); } } };
  const tuft = (e, rx, ry) => { for (let dz = -3; dz <= 3; dz++) for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = Math.round(e[0]) + dx, y = Math.round(e[1]) + dy, z = Math.round(e[2]) + dz;
    if ((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rx) ** 2 <= 1 && hash3(x, y, z, 9) < 0.85) leaf(x, y, z); } };
  const P3 = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
  const ends = [];
  const jit = Math.max(0, Math.min(1, +P.canopyBranchJitter));
  for (let b = 0; b < P.branchCount; b++) {
    const bt = P.branchCount > 1 ? b / (P.branchCount - 1) : 0.5;
    // branch start heights climb gradually from mid-trunk to the crown, with per-branch jitter
    const baseT = 0.52 + 0.30 * bt + (rng() - 0.5) * 0.16 * jit;
    const yb = Math.round(y0 + (yRoof - y0) * Math.max(0.35, Math.min(0.92, baseT)));
    const a = (b + rng() * 0.6) * TAU / P.branchCount;
    const a2 = a + (rng() - 0.5) * (0.25 + 0.5 * jit);
    const radT = Math.max(0.35, Math.min(1, 0.55 + 0.45 * (bt + (rng() - 0.5) * 0.5 * jit)));
    const re = R + 2 + (P.canopyRadius - R - 3) * radT;
    // outer branches end lower: this is what turns the flat top into a rounded crown
    const dropT = Math.pow(Math.max(0, (re - R) / Math.max(1, P.canopyRadius - R)), 2);
    const ye = Math.round(yRoof - 1 - dropT * P.canopyDrop + (rng() - 0.5) * P.canopyBranchHeight * jit);
    const p0 = P3(R, a, yb), p2 = P3(re, a2, ye), p1 = [(p0[0] + p2[0]) / 2, Math.max(yb, ye) + 2, (p0[2] + p2[2]) / 2];
    limb(p0, p1, p2, 1.4 + rng() * 0.5, 0.5 + rng() * 0.25); ends.push(p2); }
  // stair supports: a branch grows from the trunk, curls under the outer stair lane and sprouts a tuft past the railing
  const tMax = rampSegs.end;
  for (let i = 0; i < P.stairBranches; i++) {
    const t = tMax * (i + 0.6 + (rng() - 0.5) * 0.4) / Math.max(1, P.stairBranches), a = th0 + t, ys = Math.round(rampHeight(t));
    if (ys < y0 + 4) continue;
    const p0 = P3(R + 0.5, a - 0.12, ys - 5), p1 = P3(R + G + SW, a - 0.04, ys - 4), p2 = P3(R + G + SW + 2.5, a + 0.05, ys - 1);
    limb(p0, p1, p2, 1.1, 0.5, true);
    if (hash3(i, 3, 7, P.seed) < 0.75) tuft(P3(R + G + SW + 3.2, a + 0.07, ys), 1.6, 1.2); }
  ends.forEach(e => { const rx = 3.2 + rng() * (1.8 + P.canopyBranchWidth), ry = 2.2 + rng() * 1.4;
    const Rr = Math.ceil(rx), Ry = Math.ceil(ry);
    for (let dz = -Rr; dz <= Rr; dz++) for (let dy = -Ry; dy <= Ry; dy++) for (let dx = -Rr; dx <= Rr; dx++) {
      const x = Math.round(e[0]) + dx, y = Math.round(e[1]) + 1 + dy, z = Math.round(e[2]) + dz;
      const q = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rx) ** 2; if (q <= 1 && !(q > 0.7 && hash3(x, y, z, P.seed) < 0.35)) leaf(x, y, z); }
    // hanging mana pods lower the visual rim of the crown
    const px = Math.round(e[0]), pz = Math.round(e[2]);
    for (let j = 1; j <= 2 + Math.floor(rng() * 3); j++) {
      const y = Math.round(e[1]) - j;
      if (!get(px, y, pz) && free(px, y, pz)) set(px, y, pz, rng() < 0.3 ? 'glow' : 'magicLeaf');
    } });
  const CR = P.canopyRadius;
  for (let z = -CR; z <= CR; z++) for (let x = -CR; x <= CR; x++) { const d = Math.sqrt(x * x + z * z); if (RG(x, z) >= 0 || d > CR) continue;
    const tn = Math.max(0, Math.min(1, (d - R) / Math.max(1, CR - R)));
    const nz = 0.5 * Math.sin(ang(x, z) * 5 + ph[1]) + hash3(x, 1, z, P.seed) * 0.8;
    // tn=0 at the trunk, tn=1 at the outer edge; the crown drops and thins outward
    const top = Math.round(yRoof + 2 - tn * tn * P.canopyDrop * 0.85 + (1 - tn) * 1.5 + nz);
    const bot = Math.round(top - P.canopyThickness * (1 - 0.5 * tn) - (1 - tn) * 1.5 + hash3(x, 2, z, P.seed) * 1.5);
    for (let y = bot; y <= top; y++) if (!((y === top || y === bot) && hash3(x, y, z, P.seed + 3) < 0.3)) leaf(x, y, z); }
  // vines on any bark face
  const isBark = (x, y, z) => { const v = get(x, y, z); return v === SLOT_INDEX.bark || v === SLOT_INDEX.barkAccent; };
  for (let z = -R - 6; z <= R + 6; z++) for (let x = -R - 6; x <= R + 6; x++) { if (RG(x, z) >= 0) continue;
    for (let y = y0 + 3; y < yRoof - 2; y++) { if (get(x, y, z) || !free(x, y, z) || hash3(x, y, z, P.seed + 11) >= P.vineDensity) continue;
      let bits = 0; for (const [dx, dz, b] of [[0, 1, 1], [-1, 0, 2], [0, -1, 4], [1, 0, 8]]) if (isBark(x + dx, y, z + dz)) bits |= b;
      if (!bits) continue; const len = 1 + Math.floor(hash3(x, y, z, 77) * 4);
      for (let j = 0; j < len; j++) { if (get(x, y - j, z) || !free(x, y - j, z)) break; set(x, y - j, z, 'vine', bits); } } }

  /* ---- 11. underground incoming cable duct: drops from the cavity under the ground plenum, then runs out ---- */
  if (P.cableTunnel) {
    const a = (P.cableTunnelDeg % 360) * Math.PI / 180, yt = Math.max(0, y0 - 2 - Math.max(2, P.cableTunnelDepth | 0));
    const top = nearestCell(a, 1), inner = new Set(), ik = (x, y, z) => x + ',' + y + ',' + z;
    for (let y = yt; y <= y0 - 2; y++) inner.add(ik(top[0], y, top[1]));                  // 1x1 vertical drop under the cavity
    const c = Math.cos(a), s = Math.sin(a), len = P.cableTunnelLength | 0;
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) { const pr = x * c + z * s, pp = Math.abs(-x * s + z * c);
      if (pr < R - 1.5 || pr > R + len || pp > 1.0) continue; inner.add(ik(x, yt, z)); inner.add(ik(x, yt + 1, z)); }
    const lane = (x, z) => Math.abs(-x * s + z * c) <= 0.5;
    inner.forEach(k => { const [x, y, z] = k.split(',').map(Number);
      if (y === yt && (lane(x, z) || (x === top[0] && z === top[1]))) set(x, y, z, 'cableMarker', null, true);
      else if (x === top[0] && z === top[1]) set(x, y, z, 'cableMarker', null, true);
      else air(x, y, z, true);
      protect(x, y, z);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const nx = x + dx, ny = y + dy, nz = z + dz; if (inner.has(ik(nx, ny, nz)) || ny >= y0 - 1) continue;
        if (isProt(nx, ny, nz)) continue; set(nx, ny, nz, 'duct', null, true); } });
  }

  if (roomH < 2) warn.push('Rooms are less than 2 blocks high: raise floor spacing or lower the plenum height.');
  // Debug overlay data: lane polylines (raw outer, smoothed outer, inner) and
  // every stair/support micro cell tagged with why it was added.
  const dbgRaw = [], dbgSmooth = [], dbgInner = [], dbgMicro = [];
  {
    const step = 1 / (4 * RAMP_REF);
    for (let t = 0; t <= rampSegs.end; t += step) {
      const h = rampHeight(t), a = th0 + t;
      const push = (arr, r) => arr.push([Math.round(r * Math.cos(a)), h, Math.round(r * Math.sin(a))]);
      push(dbgRaw, outerRawR(a, h));
      push(dbgSmooth, envelopeR(a, h));
      push(dbgInner, rampInnerR(a, h));
    }
    for (const d of cellData.values()) {
      const m = mergedAt.get(regKey(d.x, d.y, d.z));
      if (!m) continue;
      const ii = I(d.x, d.y, d.z);
      const actual = vox[ii], actualMeta = met[ii];
      const ok = +P.stairRaw
        ? (actual === SLOT_INDEX.micro && actualMeta === microGrid[ii])
        : (actual === SLOT_INDEX[m.key] && (m.meta == null ? actualMeta === 255 : actualMeta === m.meta));
      if (!ok) continue;                            // overwritten by a tunnel/balcony/etc.
      const surfTop = d.surf >= 0 ? d.surf : d.top;
      const surfaceY = Math.ceil(surfTop / 2) - 1;
      let reason = 0;                               // 0 walk, 1 support, 2 thin support
      if (d.y < surfaceY && d.top < 0) {
        const lo = Math.max(0, d.bot - d.y * 2), hi = Math.min(2, surfTop - d.y * 2);
        reason = (hi - lo <= 4) ? 2 : 1;
      }
      dbgMicro.push([d.x, d.y, d.z, reason, microGrid[ii]]);
    }
  }
  return { W, H, L, half, vox, met, P, info: { floors: N, spacing: S, y0, yRoof, roomHeight: roomH,
    towerAboveMesa: yRoof + 2 - y0, totalHeight: H, stairSteps: stairCount, risers: riserInfo.join(' + ') || 'none', balconies: balc,
    stairFloatThick: P.stairFloatThick, stairStepCheck: { maxStep: stairMaxStep, violations: stairBadSteps,
      transMax: stairTransMax, transViolations: stairTransBad, sameHeightStairs, cappedRises: stairCapCount,
      balconyArrivalStep, balconyDepartureStep, microCount },
    grandBalcony: alignK > 0 ? { floor: alignK, angle: alignA, y: alignYs } : null, warn,
    debug: { rawOuter: dbgRaw, smoothOuter: dbgSmooth, inner: dbgInner, micro: dbgMicro, badSteps: dbgBad } } };
}

T.generate = generate;
T.generateV2 = generate;
})(typeof window !== 'undefined' ? window : globalThis);
