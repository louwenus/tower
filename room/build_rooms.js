#!/usr/bin/env node
/* Room plan builder: rooms.json (specs) -> room/<id>/{plan.json,bill_of_materials.*,metadata.json}
   Geometry mirrors generate_v2.js ring map (R=11, S=9, plenum=2 => room y0..y6, usable y1..y5).
   All azimuths are RELATIVE to the stair tunnel mouth (rel 0 deg), atan2(z,x) convention.
   Fails (exit 1) on: unknown block reg:meta, missing texture icon, opening overlap,
   blocks inside the centre keep-clear disc (y1..y5, dist<=3) or no-build spokes,
   pit not on RG2, trapdoor not on RG>=3 interior. Carpenter blocks verify via material. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const mode = process.argv[2] || 'build';           // build | check
const onlyId = process.argv[3] || null;

function loadWindow(file) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
  return ctx.window;
}
const BLOCKS = loadWindow('gtnh_blocks.js').GTNH_BLOCKS || [];
const META = loadWindow('gtnh_meta.js').GTNH_META || {};
const TEX = loadWindow('gtnh_textures.js').GTNH_TEXTURES || {};
const PIPES = (fs.existsSync(path.join(ROOT, 'gtnh_pipes.js')) ? loadWindow('gtnh_pipes.js').GTNH_PIPES : null) || null;
const blockSet = new Set(BLOCKS.map(b => b[0] + '|' + b[6]));
const blockInfo = new Map(BLOCKS.map(b => [b[0] + '|' + b[6], b]));

/* ---------- GregTech pipes (gtnh_pipes.js) ---------- */
const PIPE_SIDES = (() => {
  const bits = (PIPES && PIPES.connectionBits) || { DOWN: 1, UP: 2, NORTH: 4, SOUTH: 8, WEST: 16, EAST: 32 };
  const offs = { DOWN: [0, -1, 0], UP: [0, 1, 0], NORTH: [0, 0, -1], SOUTH: [0, 0, 1], WEST: [-1, 0, 0], EAST: [1, 0, 0] };
  return ((PIPES && PIPES.connectionOrder) || ['DOWN', 'UP', 'NORTH', 'SOUTH', 'WEST', 'EAST'])
    .map(name => ({ name, bit: bits[name] | 0, off: offs[name] }));
})();
function pipeSideMask(sides) {
  if (sides == null) return null;
  if (typeof sides === 'number') return sides & 63;
  let mask = 0;
  for (const s of (Array.isArray(sides) ? sides : [sides])) {
    const hit = PIPE_SIDES.find(x => x.name === String(s).toUpperCase());
    if (hit) mask |= hit.bit;
  }
  return mask;
}
function resolvePipeSpec(spec) {
  if (!PIPES || !PIPES.pipes) return null;
  if (spec == null) return null;
  if (typeof spec === 'number' || (typeof spec === 'string' && /^\d+$/.test(spec))) {
    const idx = PIPES.byId[String(+spec)];
    return idx == null ? null : PIPES.pipes[idx];
  }
  if (typeof spec === 'string') {
    const q = spec.toLowerCase();
    return PIPES.pipes.find(p => (p.name || '').toLowerCase() === q || (p.display || '').toLowerCase() === q)
      || PIPES.pipes.find(p => (p.name || '').toLowerCase().includes(q) || (p.display || '').toLowerCase().includes(q))
      || null;
  }
  if (typeof spec === 'object') {
    if (spec.id != null) {
      const idx = PIPES.byId[String(spec.id)];
      if (idx != null) return PIPES.pipes[idx];
    }
    let list = PIPES.pipes;
    if (spec.kind) list = list.filter(p => p.kind === spec.kind);
    if (spec.material) list = list.filter(p => (p.material || '').toLowerCase() === String(spec.material).toLowerCase());
    if (spec.size) list = list.filter(p => p.size === spec.size);
    if (spec.name) {
      const q = String(spec.name).toLowerCase();
      list = list.filter(p => (p.name || '').toLowerCase().includes(q) || (p.display || '').toLowerCase().includes(q));
    }
    return list[0] || null;
  }
  return null;
}
function pipeEntry(pipe, explicit) {
  return {
    id: pipe.id, kind: pipe.kind, material: pipe.material, size: pipe.size,
    name: pipe.name, display: pipe.display, block: pipe.block, blockMeta: pipe.blockMeta,
    connections: explicit == null ? null : pipeSideMask(explicit),
  };
}

const TE_MODEL_BLOCKS = new Set(['IC2:blockElectric', 'IC2:blockGenerator']); // TESR-model blocks: no flat icon in dump, render via tile-entity models
function texCheck(reg, meta) {
  const key = reg + '|' + (meta & 15) === reg ? '' : '';
  const m = META[reg];
  if (!m) return { ok: false, icon: null, why: 'no GTNH_META entry' };
  const icon = m.icons && m.icons[meta & 15];
  if (!icon && TE_MODEL_BLOCKS.has(reg)) return { ok: true, icon: null };
  if (!icon) return { ok: false, icon: null, why: 'empty icon in gtnh_meta' };
  if (!(icon in TEX)) return { ok: false, icon, why: 'icon missing in gtnh_textures.js' };
  return { ok: true, icon };
}
function shapeOf(reg, meta) {
  const m = META[reg]; if (!m) return 'cube';
  return (m.shapes && m.shapes[meta & 15]) || m.shape || 'cube';
}

/* ---------- ring map (same BFS as generate_v2.js section 4) ---------- */
const R = 11, LIM = 18, W = 2 * LIM + 1;
const _rgCache = new Map();
function RGfor(Rr) {
  if (_rgCache.has(Rr)) return _rgCache.get(Rr);
  const inside = new Uint8Array(W * W), idx = (x, z) => (z + LIM) * W + (x + LIM);
  for (let z = -LIM; z <= LIM; z++) for (let x = -LIM; x <= LIM; x++)
    if (x * x + z * z <= (Rr + 0.5) * (Rr + 0.5)) inside[idx(x, z)] = 1;
  function bfs(src) {
    const d = new Int16Array(W * W).fill(-1); let q = [];
    for (let i = 0; i < W * W; i++) if (inside[i] === src) { d[i] = 0; q.push(i); }
    while (q.length) { const nq = [];
      for (const i of q) { const x = (i % W) - LIM, z = ((i / W) | 0) - LIM;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue; const nx = x + dx, nz = z + dz;
          if (nx < -LIM || nx > LIM || nz < -LIM || nz > LIM) continue;
          const j = idx(nx, nz); if (d[j] < 0) { d[j] = d[i] + 1; nq.push(j); } } }
      q = nq; }
    return d;
  }
  const dOut = bfs(0), dIn = bfs(1), map = new Int16Array(W * W);
  for (let z = -LIM; z <= LIM; z++) for (let x = -LIM; x <= LIM; x++)
    map[idx(x, z)] = inside[idx(x, z)] ? dOut[idx(x, z)] - 1 : -dIn[idx(x, z)];
  const fn = (x, z) => (x < -LIM || x > LIM || z < -LIM || z > LIM) ? -999 : map[idx(x, z)];
  _rgCache.set(Rr, fn); return fn;
}
let RG = RGfor(R);   // reassigned per room (spec.radius); builds are sequential

const D2R = Math.PI / 180;
const polar = (deg, r) => [r * Math.cos(deg * D2R), r * Math.sin(deg * D2R)];
function ptPr(x, z, aDeg) {                       // radial / tangential coords about axis a
  const a = aDeg * D2R, c = Math.cos(a), s = Math.sin(a);
  return { pr: x * c + z * s, pt: -x * s + z * c };
}
function angDistDeg(a, b) { let d = Math.abs((a - b) % 360); return Math.min(d, 360 - d); }
function nearestCellAt(deg, r, rgWanted) {
  const [tx, tz] = polar(deg, r); let best = null, bd = 1e18;
  for (let z = -LIM; z <= LIM; z++) for (let x = -LIM; x <= LIM; x++) {
    if (rgWanted != null && RG(x, z) !== rgWanted) continue;
    const d = (x - tx) ** 2 + (z - tz) ** 2; if (d < bd) { bd = d; best = [x, z]; }
  }
  return best;
}
function sectorHit(x, z, aDeg) {                  // inside a 2-wide spoke along axis aDeg (pt in [-1.5,0.5])
  const { pr, pt } = ptPr(x, z, aDeg);
  return pr > 0 && pt >= -1.5 && pt <= 0.5;
}

/* ---------- pattern evaluation ---------- */
function patternMat(pat, mats, x, z, kind) {
  if (!pat) return null;
  const field = mats[pat.field || (kind === 'floor' ? 'floor' : 'ceiling')];
  const accent = pat.accent ? mats[pat.accent] : null;
  if (!pat.mode || pat.mode === 'field') return field;
  const d = Math.hypot(x, z);
  const tickNear = (x, z, n, w) => {
    let a = Math.atan2(z, x) / D2R; if (a < 0) a += 360;
    const m = a % (360 / n); return m < w || m > 360 / n - w;
  };
  if (pat.mode === 'triMix') {
    for (const band of (pat.bands || [])) {
      if (d <= band.maxR) {
        if (!band.mats || band.mats.length === 1) return mats[band.mats[0]] || field;
        const n = band.mats.length;
        let idx;
        if (band.selector === 'spiral') {
          let deg = Math.atan2(z, x) / D2R; if (deg < 0) deg += 360;
          idx = Math.floor((((deg + d * (band.spin || 18)) % 360) + 360) % 360 / (360 / n));
        } else idx = (((x * 3 + z * 5) % n) + n) % n;
        return mats[band.mats[idx]] || field;
      }
    }
    return field;
  }
  if (pat.mode === 'rune') {
    if (pat.borderR != null && d > pat.borderR) return accent || field;
    for (const [lo, hi] of (pat.runeRadii || []))
      if (d >= lo && d <= hi && tickNear(x, z, pat.runeSpokes || 12, pat.tickDeg || 8)) return accent || field;
    return field;
  }
  if (pat.mode === 'rings' || pat.mode === 'ringsWithStars') {
    if (pat.rune) for (const [lo, hi] of (pat.rune.radii || []))
      if (d >= lo && d <= hi && tickNear(x, z, pat.rune.spokes || 12, pat.rune.tickDeg || 8)) return mats[pat.rune.mat];
    if (pat.mode === 'ringsWithStars' && pat.starMat && pat.starMod) {
      const [slo, shi] = pat.starR || [0, 99];
      const v = pat.starMod.a * x + pat.starMod.b * z;
      if (d >= slo && d <= shi && (((v % pat.starMod.m) + pat.starMod.m) % pat.starMod.m) === 0) return mats[pat.starMat];
    }
    if (pat.accent2 && pat.accentRadii2) for (const [lo, hi] of pat.accentRadii2) if (d >= lo && d <= hi) return mats[pat.accent2];
    if (pat.accentAngles) for (const aDeg of pat.accentAngles) {
      const [px, pz] = polar(aDeg, pat.accentRadius || 4);
      if (Math.hypot(x - px, z - pz) < 0.75) return mats[pat.accent2 || pat.accent];
    }
    for (const [lo, hi] of (pat.accentRadii || [])) if (d >= lo && d <= hi) {
      if (pat.segmented && (((x + z) % 2) + 2) % 2 === 1) return field;
      return accent || field;
    }
    return field;
  }
  if (pat.mode === 'checkerRing') {
    if (d > (pat.borderR || 7)) return accent || field;
    const [lo, hi] = pat.checkerRing || [0, 99];
    if (d >= lo && d <= hi && (((x + z) % 2) + 2) % 2 === 0) return accent || field;
    return field;
  }
  if (pat.mode === 'checkerRim') {
    if (d >= (pat.rimR || 7)) return field;
    return (((x + z) % 2) + 2) % 2 === 0 ? field : (accent || field);
  }
  if (pat.mode === 'checker') {
    const s = pat.checkerSize || 1, v = Math.floor(x / s), u = Math.floor(z / s);
    return (((v + u) % 2 + 2) % 2 === 0) ? field : (accent || field);
  }
  if (pat.mode === 'spokes') {
    const n = pat.spokeCount || 8, w = pat.spokeWidthDeg || 20;
    let a = Math.atan2(z, x) / D2R; if (a < 0) a += 360;
    const m = a % (360 / n);
    return (m < w || m > 360 / n - w) ? (accent || field) : field;
  }
  if (pat.mode === 'beams') {
    const every = pat.beamEvery || 4, ax = pat.beamAxis || 'x';
    const c = ax === 'x' ? x : z;
    return ((((c % every) + every) % every) === 0) ? (mats[pat.beam || 'beam'] || field) : field;
  }
  return field;
}

/* ---------- per-room build ---------- */
function buildRoom(spec, tower) {
  const Rr = spec.radius || R; RG = RGfor(Rr);
  const EO = spec.elevatorOffset || { dx: 0, dz: 0 };   // eccentric elevator/disc centre (default room centre)
  const Lb = Math.min(Rr + 6, LIM);   // loop bound covering bark/exterior features for this radius
  const discD = (x, z) => Math.hypot(x - EO.dx, z - EO.dz);
  const errors = [], warnings = [];
  const mats = spec.materials;
  const grid = new Map();                          // "x,y,z" -> entry
  const micro = [];
  const claimed = new Map();                       // opening-claim conflicts
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const set = (x, y, z, e) => grid.set(key(x, y, z), Object.assign({ x, y, z }, e));
  const del = (x, y, z) => grid.delete(key(x, y, z));
  const get = (x, y, z) => grid.get(key(x, y, z));
  const matEntry = (matKey, role) => {
    const m = mats[matKey]; if (!m) { errors.push('missing material key ' + matKey); return null; }
    return { reg: m.reg, meta: m.meta | 0, role, shape: shapeOf(m.reg, m.meta) };
  };

  // centre disc material varies per room (spec.discMat -> materials key, default floorAccent);
  // the SAME-COLOUR requirement applies to the dyed elevators only (see metadata.elevatorDye).
  const tunnelAngle = spec.tunnelAngleDeg || 0;   // absolute azimuth of the (experimentally placed) stair tunnel mouth
  const discMatKey = spec.discMat || (spec.floorPattern && spec.floorPattern.accent) || 'floorAccent';
  const discMat = mats[discMatKey] || tower.accentDisc, elevMat = tower.elevator;
  const spokes = [{ type: 'tunnel', relAngleDeg: tunnelAngle, widthCells: 2 }];
  if (spec.balcony && spec.balcony.present) spokes.push({ type: 'balcony', relAngleDeg: spec.balcony.relAngleDeg, widthCells: 2 });
  if (spec.cablePit) spokes.push({ type: 'service', relAngleDeg: spec.cablePit.relAngleDeg, widthCells: 2 });
  const inSpoke = (x, z) => spokes.some(s => sectorHit(x, z, s.relAngleDeg));
  const wp = spec.wallPattern || {};

  /* floor y0 */
  for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
    const rg = RG(x, z), d = Math.hypot(x, z);
    let e = null;
    if (rg >= 3) {
      const pm = patternMat(spec.floorPattern, mats, x, z, 'floor');
      const fieldMat = mats[(spec.floorPattern && spec.floorPattern.field) || 'floor'];
      const isAccent = pm && fieldMat && (pm.reg !== fieldMat.reg || pm.meta !== fieldMat.meta);
      e = pm ? { reg: pm.reg, meta: pm.meta, role: discD(x, z) <= 3 ? 'centreDisc' : (isAccent ? 'floorAccent' : 'floor'), shape: shapeOf(pm.reg, pm.meta) } : null;
      if (discD(x, z) <= 3) e = { reg: discMat.reg, meta: discMat.meta, role: 'centreDisc', shape: shapeOf(discMat.reg, discMat.meta) };
    } else if (rg === 2) e = matEntry(wp.lower || 'wallLower', 'wallBase');
    if (e) set(x, 0, z, e);
  }
  set(EO.dx, 0, EO.dz, { reg: elevMat.reg, meta: elevMat.meta, role: 'elevator', shape: shapeOf(elevMat.reg, elevMat.meta), dye: tower.elevatorDye || 'purple' });

  /* ceiling y6 */
  for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
    if (RG(x, z) < 2) continue;
    const pm = patternMat(spec.ceilingPattern, mats, x, z, 'ceiling');
    if (pm) set(x, 6, z, { reg: pm.reg, meta: pm.meta, role: 'ceiling', shape: shapeOf(pm.reg, pm.meta) });
  }

  /* walls y1..y5 (RG2) */
  const pilasterCells = new Set();
  const pilasterAngles = wp.pilasterAnglesDeg || (wp.pilasterEveryDeg ? Array.from({length: 360 / wp.pilasterEveryDeg}, (_, i) => i * wp.pilasterEveryDeg) : []);
  for (const a of pilasterAngles) {
    const c = nearestCellAt(a, Rr - 2, 2); if (c) pilasterCells.add(c[0] + ',' + c[1]);
  }
  const trimRows = new Set(wp.trimRows || []);
  for (let y = 1; y <= 5; y++) for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
    if (RG(x, z) !== 2) continue;
    let mk = y <= (wp.lowerH || 2) ? (wp.lower || 'wallLower') : (wp.upper || 'wallUpper');
    let role = y <= (wp.lowerH || 2) ? 'wallLower' : 'wallUpper';
    const parity = (((x + z) % 2) + 2) % 2;
    if (wp.mixRows && wp.mixRows.rows.includes(y) && !trimRows.has(y) && !pilasterCells.has(x + ',' + z)) {
      const mx = wp.mixRows.mats;
      let mi;
      if (wp.mixRows.selector === 'sector') {
        let deg = Math.atan2(z, x) / D2R; if (deg < 0) deg += 360;
        mi = Math.floor((((deg + y * (wp.mixRows.yShift || 30)) % 360) + 360) % 360 / (360 / mx.length));
      } else mi = (((x * 3 + z * 5) % mx.length) + mx.length) % mx.length;
      mk = mx[mi]; role = 'wallMix';
    }
    if (wp.segmentedLower && wp.segmentedLower.rows.includes(y) && parity === 1) { mk = wp.segmentedLower.backing; role = 'wallLowerBacking'; }
    else if (wp.segmentedLower && wp.segmentedLower.rows.includes(y)) { mk = wp.segmentedLower.mat; role = 'wallLowerPanel'; }
    if (pilasterCells.has(x + ',' + z) && !trimRows.has(y) && wp.pilaster) { mk = wp.pilaster; role = 'wallPilaster'; }
    if (trimRows.has(y) && wp.trim) {
      if (wp.trimSegmented && parity === 1) { mk = wp.upper || 'wallUpper'; role = 'wallUpper'; }
      else { mk = wp.trim; role = 'wallTrim'; }
    }
    const e = matEntry(mk, role); if (e) set(x, y, z, e);
  }

  /* bark shell (RG0, y0..y8 incl. plenum): themed log material, accent stripes at pilaster angles.
     Interior rooms sit inside it; the tower generator's noisy bark outside RG0 remains generator-side. */
  if (spec.bark && spec.bark.mat) {
    const barkAccentCells = new Set();
    for (const a of pilasterAngles) {
      const c = nearestCellAt(a, Rr, 0); if (c) barkAccentCells.add(c[0] + ',' + c[1]);
    }
    const accentKey = spec.bark.accent || wp.pilaster || 'wallTrim';
    for (let y = 0; y <= 8; y++) for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      if (RG(x, z) !== 0) continue;
      const useAccent = spec.bark.accentEveryDeg !== 0 && barkAccentCells.has(x + ',' + z) && y >= 1 && y <= 5;
      const e = matEntry(useAccent ? accentKey : spec.bark.mat, useAccent ? 'barkAccent' : 'bark');
      if (e) set(x, y, z, e);
    }
  }

  /* openings: tunnel / balcony / windows punch RG0..RG2 */
  const openings = [];
  function punch(name, aDeg, width, yLo, yHi, jambMatKey, floorMatKey, glassMatKey) {
    // width2 -> tangential cell-centres pt in [-1.5,0.5]; width1 -> [-1,0]; width3 -> [-1.5,1.5]
    const inWin = pt => pt >= (width === 1 ? -1 : -1.5) && pt <= (width === 1 ? 0 : 0.5) + (width - 2);
    const cells = [];
    for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      const rg = RG(x, z); if (rg < 0 || rg > 2) continue;
      const { pr, pt } = ptPr(x, z, aDeg);
      if (pr <= 0 || !inWin(pt)) continue;
      cells.push([x, z, rg]);
    }
    for (const [x, z] of cells) for (let y = yLo; y <= yHi; y++) {
      const k = key(x, y, z);
      if (claimed.has(k) && claimed.get(k) !== name) errors.push(name + ' overlaps ' + claimed.get(k) + ' at ' + k);
      claimed.set(k, name);
      if (glassMatKey && RG(x, z) === 2) { const e = matEntry(glassMatKey, 'windowGlass'); if (e) set(x, y, z, e); }
      else del(x, y, z);
    }
    // jambs + lintel + sill (RG2 inner wall AND RG0 bark depth, just outside the interval / rows above+below)
    for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      const rgCell = RG(x, z);
      if (rgCell !== 2 && rgCell !== 0) continue;
      const { pr, pt } = ptPr(x, z, aDeg); if (pr <= 0) continue;
      const side = (pt > (width === 1 ? 0 : 0.5) + (width - 2) && pt <= (width === 1 ? 1 : 1.5) + (width - 2)) ||
                   (pt < (width === 1 ? -1 : -1.5) && pt >= (width === 1 ? -2 : -2.5));
      const inSpan = pt >= (width === 1 ? -1 : -1.5) && pt <= (width === 1 ? 0 : 0.5) + (width - 2);
      if (jambMatKey && (side)) for (let y = yLo; y <= yHi; y++) { const e = matEntry(jambMatKey, 'jamb'); if (e && !claimed.has(key(x, y, z))) set(x, y, z, e); }
      if (jambMatKey && inSpan && yHi + 1 <= 5) { const e = matEntry(jambMatKey, 'lintel'); if (e) set(x, yHi + 1, z, e); }
      if (jambMatKey && inSpan && yLo - 1 >= 1) { const e = matEntry(jambMatKey, 'sill'); if (e) set(x, yLo - 1, z, e); }
    }
    if (floorMatKey) for (const [x, z] of cells) { const e = matEntry(floorMatKey, 'threshold'); if (e) set(x, 0, z, e); }
    openings.push({ name, relAngleDeg: aDeg, angleDeg: aDeg, widthCells: width, yLo, yHi, cells: cells.length });
    return cells;
  }

  punch('stairTunnel', tunnelAngle, 2, 1, 2, 'stairWall', 'stairWall', null);
  if (spec.balcony && spec.balcony.present) {
    const b = spec.balcony;
    const cells = punch('balcony', b.relAngleDeg, b.widthCells || 2, 1, 2, b.jamb || 'wallTrim', b.threshold || 'floorAccent', null);
    // Proper balcony (not a branch stub): wide deck RG-1..-4 x tangential pt[-2.5,2.5] at y0,
    // full perimeter railing two blocks high (no walk-off; a jump is required), side-bracket
    // supports under the deck edges, planters inside the front corners.
    const deckPt = (x, z) => ptPr(x, z, b.relAngleDeg);
    // b.custom: deck/barrier/supports come from spec.customCells/customMicro (redesign proposals);
    // the generic deck, railing, brackets and planters below are then skipped (punch + lantern stay).
    for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
      const rg = RG(x, z); if (rg >= 0 || rg < -4 || b.custom) continue;
      const { pr, pt } = deckPt(x, z);
      if (pr <= 0 || pt < -2.5 || pt > 2.5) continue;
      if (!get(x, 0, z) && b.deck) { const e = matEntry(b.deck, 'balconyDeck'); if (e) set(x, 0, z, e); }
    }
    for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
      const rg = RG(x, z); if (rg >= 0 || rg < -4 || b.custom) continue;
      const { pr, pt } = deckPt(x, z);
      if (pr <= 0 || pt < -2.5 || pt > 2.5) continue;
      const sideEdge = pt < -2 || pt > 2;
      const frontEdge = rg === -4;
      if (!get(x, 0, z)) continue;
      const isFrontCorner = frontEdge && sideEdge;
      // perimeter railing: front edge + both side edges, posts at front corners and mid-sides
      if (frontEdge || sideEdge) {
        const midSidePost = sideEdge && rg === -2 && Math.abs(pt) > 2;
        if (isFrontCorner || midSidePost) {
          const postMat = b.post || 'bark';
          for (const yy of [1, 2]) { const e = matEntry(postMat, 'balconyPost'); if (e) set(x, yy, z, e); }
        } else if (b.rail) {
          const e = matEntry(b.rail, 'balconyRail'); if (e) set(x, 1, z, e);
          const e2 = matEntry(b.rail, 'balconyRail'); if (e2) set(x, 2, z, e2);
        }
      }
      // side-bracket supports: beams under both deck side edges + front edge beam (y-1), hugging the wall
      if ((sideEdge || frontEdge) && b.corbel) { const e = matEntry(b.corbel, 'balconyBracket'); if (e) set(x, -1, z, e); }
      // stepped bracket feet against the bark at RG-1 side columns
      if (rg === -1 && sideEdge && b.corbel) { const e = matEntry(b.corbel, 'balconyBracket'); if (e) set(x, -1, z, e); }
    }
    // hanging balcony lantern: EU chandelier on a wall beam over the deck (the plenum
    // chandelier's 16-block sphere does not reach the deck front row: horiz ~15 + dy 7 > 16)
    // spec.balcony.lantern === false suppresses it (hidden under-deck chandelier via customCells instead)
    if (b.lantern !== false) {
      let best = null;
      if (b.lanternCell) best = { x: b.lanternCell[0], z: b.lanternCell[1], pt: 0 };
      for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
        if (best) break;
        if (RG(x, z) !== -3 || get(x, 3, z)) continue;
        const { pr, pt } = deckPt(x, z);
        if (pr <= 0 || pt < -1.5 || pt > 0.5) continue;
        if (!best || Math.abs(pt + 0.5) < Math.abs(best.pt + 0.5)) best = { x, z, pt };
      }
      if (!best) warnings.push('balcony lantern: no RG-3 cell found for chandelier');
      else {
        const dx = Math.abs(best.x) >= Math.abs(best.z) ? -Math.sign(best.x) : 0, dz = dx ? 0 : -Math.sign(best.z);
        // support beam at y4 from the bark outward to above the lantern (chandelier hangs from above);
        // custom balconies supply their own beam cells via customCells, generic beam then skipped.
        for (let s = 0; s <= 2 && !b.custom; s++) {
          const bx = best.x + s * dx, bz = best.z + s * dz;
          if (get(bx, 4, bz)) continue;
          const e = matEntry(b.corbel || 'beam', 'balconyLanternBeam'); if (e) set(bx, 4, bz, e);
        }
        set(best.x, 3, best.z, { reg: 'ExtraUtilities:chandelier', meta: 0, role: 'spawnChandelierBalcony', shape: 'cube' });
      }
    }
    // planter troughs inside the front corners (soil + leaves, acts as corner infill)
    for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
      const rg = RG(x, z); if (rg !== -3 || b.custom) continue;
      const { pr, pt } = deckPt(x, z);
      if (pr <= 0 || !(pt < -2 || pt > 2)) continue;
      if (!get(x, 0, z)) continue;
      set(x, 1, z, { reg: 'minecraft:dirt', meta: 0, role: 'planterSoil', shape: 'cube' });
      set(x, 2, z, { reg: 'minecraft:leaves', meta: 0, role: 'planterLeaves', shape: 'cube' });
    }
    void cells;
  }
  const win = spec.windows;
  if (win) win.relAnglesDeg.forEach((a, wi) => {
    const sz = (win.sizes || [])[wi] || {};
    const sy = sz.sillY ?? (win.sillY || 2), hh = sz.heightCells ?? (win.heightCells || 2), ww = sz.widthCells ?? (win.widthCells || 2);
    punch('window' + a, a, ww, sy, sy + hh - 1, win.frame || 'windowFrame', null, win.glass || 'windowGlass');
  });

  /* cable-cavity isolation: glass sits IN the RG1 hole; edge cells split glass/isolation microblocks;
     panels seal above/below. Balcony/tunnel passages get isolation-only (no glass). */
  function isolateCavity(aDeg, width, yLo, yHi, glassKey) {
    const isoKey = spec.cableIso || 'wallTrim';
    const isoMat = mats[isoKey], glassMat = glassKey ? mats[glassKey] : null;
    if (!isoMat) { errors.push('cable isolation material missing (' + isoKey + ')'); return; }
    const lo = width === 1 ? -1 : -1.5, hi = (width === 1 ? 0 : 0.5) + (width - 2);
    const a = aDeg * D2R, perpx = -Math.sin(a), perpz = Math.cos(a);
    for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      if (RG(x, z) !== 1) continue;
      const { pr, pt } = ptPr(x, z, aDeg);
      if (pr <= 0) continue;
      const inSpan = pt >= lo && pt <= hi;
      const edge = !inSpan && pt >= lo - 0.5 && pt <= hi + 0.5;
      if (!inSpan && !edge) continue;
      for (let y = yLo; y <= yHi; y++) {
        if (inSpan && glassMat) {
          const e = { reg: glassMat.reg, meta: glassMat.meta, role: 'windowGlassCavity', shape: shapeOf(glassMat.reg, glassMat.meta) };
          set(x, y, z, e);
        } else if (edge) {
          // Full isolation block at the edge cell: glass microblocks checker in-game
          // for several glass mats (white/mana glass), full blocks always render.
          const e = { reg: isoMat.reg, meta: isoMat.meta, role: 'cableEdgeIsolation', shape: shapeOf(isoMat.reg, isoMat.meta) };
          set(x, y, z, e);
        }
      }
      if (inSpan) {
        const isoE = role => ({ reg: isoMat.reg, meta: isoMat.meta, role, shape: shapeOf(isoMat.reg, isoMat.meta) });
        if (yLo - 1 >= 1) set(x, yLo - 1, z, isoE('cableIsolation'));
        if (yHi + 1 <= 5) set(x, yHi + 1, z, isoE('cableIsolation'));
      }
    }
  }
  if (win) win.relAnglesDeg.forEach((a, wi) => {
    const sz = (win.sizes || [])[wi] || {};
    const sy = sz.sillY ?? (win.sillY || 2), hh = sz.heightCells ?? (win.heightCells || 2), ww = sz.widthCells ?? (win.widthCells || 2);
    isolateCavity(a, ww, sy, sy + hh - 1, win.glass || 'windowGlass');
  });
  isolateCavity(tunnelAngle, 2, 1, 2, null);
  if (spec.balcony && spec.balcony.present) isolateCavity(spec.balcony.relAngleDeg, spec.balcony.widthCells || 2, 1, 2, null);

  /* cable pit (RG2 only; RG1 cavity + RG0 bark behind stay) */
  if (spec.cablePit) {
    const p = spec.cablePit, w = p.widthCells || 2, yLo = p.sillY || 1, yHi = yLo + (p.heightCells || 2) - 1;
    let n = 0;
    // Collect span candidates, then keep exactly w cells nearest the pit axis
    // (smallest |pt|, then largest pr): at cardinal angles the raw span catches
    // an L-tromino of RG2 cells, which produced 3 door columns for a 2-wide pit.
    const pitCands = [];
    for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      if (RG(x, z) !== 2) continue;
      const { pr, pt } = ptPr(x, z, p.relAngleDeg);
      const inSpan = pt >= (w === 1 ? -1 : -1.5) && pt <= (w === 1 ? 0 : 0.5 + (w - 2));
      if (pr <= 0 || !inSpan) continue;
      pitCands.push({ x, z, pr, pt });
    }
    pitCands.sort((a, b) => (Math.abs(a.pt) - Math.abs(b.pt)) || (b.pr - a.pr));
    for (const cand of pitCands.slice(0, w)) {
      const { x, z } = cand;
      // inward facing = toward centre (cardinal dominant)
      const dx = Math.abs(x) >= Math.abs(z) ? -Math.sign(x) : 0, dz = dx ? 0 : -Math.sign(z);
      for (let y = yLo; y <= yHi; y++) {
        const k = key(x, y, z);
        if (claimed.has(k)) errors.push('cablePit overlaps ' + claimed.get(k) + ' at ' + k);
        claimed.set(k, 'cablePit'); n++;
        const mm = mats[p.material || 'pitDoorMaterial'] || mats.pitDoorMaterial;
        set(x, y, z, { reg: p.door, meta: 0, role: 'cablePitDoor', shape: 'thin', textureViaMaterial: true,
          material: mm ? { reg: mm.reg, meta: mm.meta } : null, facing: { dx, dz } });
      }
      // front cell (facing direction) must be open: at diagonal wall positions it is also RG2
      // and the wall loop filled it, which would hide the door leaf entirely.
      for (let y = yLo; y <= yHi; y++) { const fx = x + dx, fz = z + dz; if (RG(fx, fz) === 2) del(fx, y, fz); }
      if (p.frame) for (let y = yLo; y <= yHi; y++) for (const [ox, oz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        if (ox === dx && oz === dz) continue;
        const fx = x + ox, fz = z + oz;
        if (RG(fx, fz) === 2 && !claimed.has(key(fx, y, fz))) { const e = matEntry(p.frame, 'pitFrame'); if (e) set(fx, y, fz, e); }
      }
    }
    if (!n) { // width-1 interval can miss every RG2 cell diagonally; fall back to the nearest RG2 cell on-axis
      const c = nearestCellAt(p.relAngleDeg, Rr - 2, 2);
      const mm = mats[p.material || 'pitDoorMaterial'] || mats.pitDoorMaterial;
      const dx = Math.abs(c[0]) >= Math.abs(c[1]) ? -Math.sign(c[0]) : 0, dz = dx ? 0 : -Math.sign(c[1]);
      for (let y = yLo; y <= yHi; y++) set(c[0], y, c[1], { reg: p.door, meta: 0, role: 'cablePitDoor', shape: 'thin',
        textureViaMaterial: true, material: mm ? { reg: mm.reg, meta: mm.meta } : null, facing: { dx, dz } });
      for (let y = yLo; y <= yHi; y++) { const fx = c[0] + dx, fz = c[1] + dz; if (RG(fx, fz) === 2) del(fx, y, fz); }
      if (p.frame) for (let y = yLo; y <= yHi; y++) for (const [ox, oz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        if (ox === dx && oz === dz) continue;
        const fx = c[0] + ox, fz = c[1] + oz;
        if (RG(fx, fz) === 2 && !claimed.has(key(fx, y, fz))) { const e = matEntry(p.frame, 'pitFrame'); if (e) set(fx, y, fz, e); }
      }
      warnings.push('cablePit width-1 interval voxelised empty; used nearest RG2 cell ' + c);
      n = yHi - yLo + 1;
    }
    openings.push({ name: 'cablePit', relAngleDeg: p.relAngleDeg, angleDeg: p.relAngleDeg, widthCells: w, yLo, yHi, cells: n });
  }

  /* display niche: open recess in RG2 backed by a solid RG1 panel (no cavity visibility) */
  if (spec.niche) {
    const nch = spec.niche, w = nch.widthCells || 2, yLo = nch.sillY || 2, yHi = yLo + (nch.heightCells || 3) - 1;
    const lo = w === 1 ? -1 : -1.5, hi = (w === 1 ? 0 : 0.5) + (w - 2);
    let nCells = 0;
    for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      const rg = RG(x, z), { pr, pt } = ptPr(x, z, nch.angleDeg);
      if (pr <= 0) continue;
      const inSpan = pt >= lo && pt <= hi;
      if (!inSpan) continue;
      if (rg === 2) for (let y = yLo; y <= yHi; y++) { del(x, y, z); nCells++; }
      if (rg === 1) for (let y = yLo; y <= yHi; y++) { const e = matEntry(nch.back || 'wallTrim', 'nicheBack'); if (e) set(x, y, z, e); }
      if (rg === 2 && nch.frame) {
        if (yLo - 1 >= 1) { const e = matEntry(nch.frame, 'nicheSill'); if (e) set(x, yLo - 1, z, e); }
      }
    }
    if (nch.frame) for (let z = -Lb; z <= Lb; z++) for (let x = -Lb; x <= Lb; x++) {
      if (RG(x, z) !== 2) continue;
      const { pr, pt } = ptPr(x, z, nch.angleDeg);
      if (pr <= 0) continue;
      const side = (pt > hi && pt <= hi + 1) || (pt < lo && pt >= lo - 1);
      if (side) for (let y = yLo; y <= yHi; y++) { const e = matEntry(nch.frame, 'nicheJamb'); if (e) set(x, y, z, e); }
      if (pt >= lo && pt <= hi && yHi + 1 <= 5) { const e = matEntry(nch.frame, 'nicheLintel'); if (e) set(x, yHi + 1, z, e); }
    }
    openings.push({ name: 'niche', relAngleDeg: nch.angleDeg, angleDeg: nch.angleDeg, widthCells: w, yLo, yHi, cells: nCells });
  }

  /* medallion inlays (diamond carving on floor/ceiling, micro-edge precision comes from micro trim system) */
  for (const inl of (spec.inlays || [])) {
    const y = inl.layer === 'ceiling' ? 6 : 0;
    const mm = mats[inl.mat]; if (!mm) { errors.push('inlay material missing ' + inl.mat); continue; }
    for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
      if (Math.abs(x - inl.cx) + Math.abs(z - inl.cz) > (inl.r || 2)) continue;
      const rg = RG(x, z);
      if (y === 0 && (rg < 3 || discD(x, z) <= 3)) continue;
      if (y === 6 && rg < 2) continue;
      const cur = get(x, y, z);
      if (cur && (cur.role === 'elevator' || cur.role === 'centreDisc')) continue;
      set(x, y, z, { reg: mm.reg, meta: mm.meta, role: 'inlay', shape: shapeOf(mm.reg, mm.meta) });
    }
  }

  /* exterior branch stubs peeking out of the bark (stair-band conflict to be patched at integration) */
  for (const br of (spec.branches || [])) {
    const c1 = nearestCellAt(br.angleDeg, Rr + 1, -1);
    if (c1 && !get(c1[0], br.y, c1[1])) { const e = matEntry((spec.bark || {}).mat || 'bark', 'branchStub'); if (e) set(c1[0], br.y, c1[1], e); }
    const c2 = nearestCellAt(br.angleDeg, Rr + 2, -2);
    if (c2 && !get(c2[0], br.y + 1, c2[1])) set(c2[0], br.y + 1, c2[1], { reg: 'minecraft:leaves', meta: 0, role: 'branchLeaves', shape: 'cube' });
  }

  /* stair portal: separate pluggable frame at the tunnel mouth (posts + lintel just outside
     the bark at RG-1), distinct from the balcony; the generator stair ribbon passes between posts. */
  {
    for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
      if (RG(x, z) !== -1) continue;
      const { pr, pt } = ptPr(x, z, tunnelAngle);
      if (pr <= 0) continue;
      const inSpan = pt >= -1.5 && pt <= 0.5;
      const post = (pt >= -2.5 && pt < -1.5) || (pt > 0.5 && pt <= 1.5);
      if (inSpan && !get(x, 3, z)) { const e = matEntry('stairWall', 'stairPortalLintel'); if (e) set(x, 3, z, e); }
      if (post) for (const yy of [0, 1, 2, 3]) if (!get(x, yy, z)) { const e = matEntry('stairWall', 'stairPortalPost'); if (e) set(x, yy, z, e); }
    }
  }

  /* exterior bark noise: seeded protruding bark bumps (RG-1; root flare RG-2 at the base and
     branch bases up high), occasional leaf patches. Skips openings (inward RG0 missing or a
     jamb/lintel/sill cell) and any occupied cell (deck, portal, branches). Deterministic per room. */
  if (spec.bark && spec.bark.mat) {
    let seed = 2166136261 >>> 0;
    for (const ch of spec.id) { seed ^= ch.codePointAt(0); seed = Math.imul(seed, 16777619) >>> 0; }
    const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const accentKey = spec.bark.accent || spec.bark.mat;
    for (let y = 0; y <= 8; y++) for (const tier of [-1, -2]) for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
      if (RG(x, z) !== tier) continue;
      if (get(x, y, z)) continue;
      const dx = Math.abs(x) >= Math.abs(z) ? -Math.sign(x) : 0, dz = dx ? 0 : -Math.sign(z);
      // RG-2 bumps attach to an existing RG-1 bump (tier order guarantees it was placed this pass)
      if (tier === -2 && !get(x + dx, y, z + dz)) continue;
      const behind = get(x + (tier === -1 ? dx : 2 * dx), y, z + (tier === -1 ? dz : 2 * dz));
      if (!behind || /jamb|lintel|sill|threshold/i.test(behind.role || '')) continue;
      // No base root flare: which room lands on the ground is undecided (roots/floor will be
      // added later, probably with a specialized entrance room and great door).
      const dens = tier === -1 ? (y <= 1 ? 0.14 : y >= 6 ? 0.20 : 0.11)
                               : (y >= 7 ? 0.20 : 0);
      if (!dens || rand() >= dens) continue;
      if (tier === -1 && y >= 3 && rand() < 0.10) {
        set(x, y, z, { reg: 'minecraft:leaves', meta: 0, role: 'barkLeafPatch', shape: 'cube' });
      } else {
        const e = matEntry(rand() < 0.22 ? accentKey : spec.bark.mat, 'barkBump'); if (e) set(x, y, z, e);
      }
    }
  }

  /* underfloor trapdoor (Carpenter hatch flush in floor) */
  if (spec.trapdoor) {
    const t = spec.trapdoor, [tx, tz] = polar(t.relAngleDeg, t.radius);
    const c = nearestCellAt(t.relAngleDeg, t.radius, null);
    if (!c || RG(c[0], c[1]) < 3) errors.push('trapdoor cell not interior RG>=3 at ' + c);
    else if (discD(c[0], c[1]) <= 3) errors.push('trapdoor inside centre disc');
    else {
      const mm = mats[t.material || 'trapdoorMaterial'] || mats.trapdoorMaterial;
      const hdx = Math.abs(c[0]) >= Math.abs(c[1]) ? -Math.sign(c[0]) : 0, hdz = hdx ? 0 : -Math.sign(c[1]);
      set(c[0], 0, c[1], { reg: 'CarpentersBlocks:blockCarpentersHatch', meta: 0, role: 'underfloorTrapdoor',
        shape: 'flat', textureViaMaterial: true, material: mm ? { reg: mm.reg, meta: mm.meta } : null, facing: { dx: hdx, dz: hdz } });
      void tx; void tz;
    }
  }

  /* floor skin: expensive material as microblock covers over cheap floor field (only on field cells) */
  if (spec.floorSkin) {
    const mm = mats[spec.floorSkin.mat]; if (!mm) errors.push('floorSkin material missing');
    else {
      const fieldMat = mats[(spec.floorPattern && spec.floorPattern.field) || 'floor'];
      for (const e of [...grid.values()]) {
        if (e.y !== 0 || e.role !== 'floor') continue;
        if (!fieldMat || e.reg !== fieldMat.reg || e.meta !== fieldMat.meta) continue;
        if (inSpoke(e.x, e.z)) continue;   // raised tiles would step the walkway corridors; corridors keep plain field
        // a cover on top of the floor block lives in the air cell ABOVE it (y1, bottom 2/8)
        micro.push({ x: e.x, y: 1, z: e.z, reg: mm.reg, meta: mm.meta, role: 'floorSkinMicro',
          part: { type: 'cover', thicknessEighths: spec.floorSkin.thicknessEighths || 2, face: { up: true }, against: [e.x, 0, e.z] } });
      }
    }
  }

  /* hanging ring (e.g. leaf canopy one block below a plain ceiling): empty cells only */
  if (spec.hangingRing) {
    const hr = spec.hangingRing, mm = mats[hr.mat];
    if (!mm) errors.push('hangingRing material missing');
    else for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
      if (RG(x, z) < (hr.rgMin ?? 3)) continue;
      const d = Math.hypot(x, z);
      if (d < hr.rMin || d > hr.rMax || discD(x, z) <= 3) continue;
      if (inSpoke(x, z)) continue;
      if (get(x, hr.y, z)) continue;
      let e = { reg: mm.reg, meta: mm.meta, role: 'hangingRing', shape: shapeOf(mm.reg, mm.meta) };
      if (hr.starMat && hr.starMod) {
        const v = hr.starMod.a * x + hr.starMod.b * z;
        if ((((v % hr.starMod.m) + hr.starMod.m) % hr.starMod.m) === 0) { const sm = mats[hr.starMat]; e = { reg: sm.reg, meta: sm.meta, role: 'hangingRingStar', shape: shapeOf(sm.reg, sm.meta) }; }
      }
      set(x, hr.y, z, e);
    }
  }

  /* lighting fixtures */
  for (const fx of (spec.lighting || [])) {
    const e0 = matEntry(fx.mat || 'light', 'light'); if (!e0) continue;
    if (fx.type === 'sconce') {
      for (const a of fx.relAnglesDeg) {
        const c = nearestCellAt(a, Rr - 2, 2); if (!c) continue;
        const cur = get(c[0], fx.y || 3, c[1]);
        if (!cur) { warnings.push('sconce at ' + a + 'deg lands on opening/air - skipped'); continue; }
        if (claimed.has(key(c[0], fx.y || 3, c[1]))) { warnings.push('sconce at ' + a + 'deg on opening - skipped'); continue; }
        set(c[0], fx.y || 3, c[1], e0);
      }
    } else if (fx.type === 'ceilingInset') {
      for (const a of fx.relAnglesDeg) {
        const c = nearestCellAt(a, fx.radius || 5, null); if (c) set(c[0], 6, c[1], e0);
      }
    } else if (fx.type === 'floorInset') {
      for (const a of fx.relAnglesDeg) {
        const c = nearestCellAt(a, fx.radius || 6, null); if (!c || RG(c[0], c[1]) < 3) continue;
        if (Math.hypot(c[0], c[1]) <= 3) { warnings.push('floorInset inside disc skipped'); continue; }
        const cur2 = get(c[0], 0, c[1]);
        if (cur2 && cur2.role === 'underfloorTrapdoor') { warnings.push('floorInset would cover trapdoor - skipped'); continue; }
        set(c[0], 0, c[1], Object.assign({}, e0, { role: 'floorInsetLight' }));
      }
    } else if (fx.type === 'wallBand') {
      for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
        if (RG(x, z) !== 2) continue;
        let a = Math.atan2(z, x) / D2R; if (a < 0) a += 360; a = (a - (fx.phaseDeg || 0) + 360) % 360;
        if (a % (fx.everyDeg || 45) < (fx.everyDeg || 45) * 0.18 && !claimed.has(key(x, fx.y || 4, z)))
          set(x, fx.y || 4, z, e0);
      }
    }
  }

  /* Extra Utilities chandelier hidden in the plenum (y8, under the next floor):
     magical spawn-blocker (16-block radius), emits no useful light through the
     ceiling - lighting design is purely aesthetic again, dark rooms allowed. */
  let chandelierCell = null;
  if (spec.chandelier !== false) {
    chandelierCell = [0, 8, 0];
    set(0, 8, 0, { reg: 'ExtraUtilities:chandelier', meta: 0, role: 'spawnChandelier', shape: 'cube' });
  }

  /* microblock trim panels (cover on interior face of a wall cell; part lives in the interior neighbour cell) */
  const microSpec = spec.microTrim;
  if (microSpec && microSpec.mat) {
    const mm = mats[microSpec.mat]; if (!mm) errors.push('microTrim material missing');
    const inwardNeighbour = (x, z) => {
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + dx, nz = z + dz;
        if (RG(nx, nz) >= 3 && Math.hypot(nx, nz) < Math.hypot(x, z)) return [nx, nz, dx, dz];
      }
      return null;
    };
    const spans = [];
    if ((microSpec.places || []).includes('wallRail') && wp.trimRows)
      for (const y of wp.trimRows) spans.push({ y, kind: 'wall' });
    if ((microSpec.places || []).includes('windowSill') && win)
      for (const a of win.relAnglesDeg) {
        const c = nearestCellAt(a, Rr - 2, 2);
        if (c) spans.push({ y: Math.max(1, (win.sillY || 2) - 1), around: c, kind: 'sill' });
      }
    for (const sp of spans) {
      for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
        if (RG(x, z) !== 2 || claimed.has(key(x, sp.y, z))) continue;
        if (sp.around && Math.hypot(x - sp.around[0], z - sp.around[1]) > 1.6) continue;
        const nb = inwardNeighbour(x, z); if (!nb) continue;
        const [nx, nz, dx, dz] = nb;
        if (inSpoke(nx, nz)) continue;
        micro.push({ x: nx, y: sp.y, z: nz, reg: mm.reg, meta: mm.meta, role: 'microTrim',
          part: { type: 'cover', thicknessEighths: microSpec.thicknessEighths || 2, face: { dx: -dx, dz: -dz },
                  against: [x, sp.y, z] } });
      }
    }
  }

  // functional cells (elevator, trapdoor hatch, carpenter doors/garage) must survive custom passes:
  // snapshot them; customCells/customMicro may not overwrite (restored after, micros there dropped).
  const _protected = new Map();
  for (const e of grid.values())
    if (e.role === 'elevator' || e.role === 'underfloorTrapdoor' || /Carpenters(Door|Hatch)|GarageDoor/.test(e.reg))
      _protected.set(key(e.x, e.y, e.z), e);
  /* ---------- redesign custom cells/micros (explicit agent-proposal overrides) ----------
     Applied last so they win over patterns/punches; translator is responsible for disc/spoke/opening hygiene. */
  for (const c of (spec.customCells || [])) {
    let e = null;
    if (c.pipe) {
      const pipe = resolvePipeSpec(c.pipe);
      if (!pipe) { errors.push('customCell unknown pipe at ' + JSON.stringify(c.pipe)); continue; }
      e = { reg: pipe.block, meta: pipe.blockMeta & 15, role: c.role || 'gtPipe', shape: 'pipe',
            pipe: pipeEntry(pipe, c.pipe && (c.pipe.connections != null ? c.pipe.connections
              : c.pipe.sides != null ? c.pipe.sides : c.pipe.facing)) };
    } else if (c.reg) e = { reg: c.reg, meta: c.meta | 0, role: c.role || 'custom', shape: shapeOf(c.reg, c.meta) };
    else if (c.mat) e = matEntry(c.mat, c.role || 'custom');
    if (!e) { errors.push('customCell missing reg/mat/pipe at ' + JSON.stringify(c)); continue; }
    if (c.material) { e.textureViaMaterial = true; e.material = { reg: c.material.reg, meta: c.material.meta | 0 }; }
    if (c.facing) e.facing = c.facing;
    if (c.pipeConnect) e.pipeConnect = true;   // a non-pipe neighbour that a pipe may connect to
    set(c.x, c.y, c.z, e);
    for (let i = micro.length - 1; i >= 0; i--) if (micro[i].x === c.x && micro[i].y === c.y && micro[i].z === c.z) micro.splice(i, 1);
  }

  /* Pipe connections are the pipe's whole facing: a ForgeDirection bitmask.
     Explicit per-cell connections win; otherwise connect to adjacent pipes of the
     same kind and to adjacent GT machine blocks. */
  for (const e of grid.values()) {
    if (!e.pipe || e.pipe.connections != null) continue;
    let mask = 0;
    for (const s of PIPE_SIDES) {
      const n = get(e.x + s.off[0], e.y + s.off[1], e.z + s.off[2]);
      if (!n) continue;
      if (n.pipe) {
        if (n.pipe.kind !== e.pipe.kind) continue;
        const opp = PIPE_SIDES.find(o => o.off[0] === -s.off[0] && o.off[1] === -s.off[1] && o.off[2] === -s.off[2]);
        if (n.pipe.connections == null || (opp && (n.pipe.connections & opp.bit))) mask |= s.bit;
      } else if (n.pipeConnect || n.reg === 'gregtech:gt.blockmachines') {
        mask |= s.bit;
      }
    }
    e.pipe.connections = mask;
  }
  for (const e of grid.values()) {
    if (!e.pipe) continue;
    e.pipe.sides = PIPE_SIDES.filter(s => e.pipe.connections & s.bit).map(s => s.name.toLowerCase());
  }
  for (const mc of (spec.customMicro || [])) {
    const m = mc.reg ? { reg: mc.reg, meta: mc.meta | 0 } : mats[mc.mat];
    if (!m) { errors.push('customMicro missing material at ' + JSON.stringify(mc)); continue; }
    let part = null;
    if (mc.part && mc.part.type === 'cornersList') {
      part = { type: 'corners', corners: mc.part.corners.map(c => c ? { reg: c.reg, meta: c.meta | 0 } : null) };
    } else if (mc.part && mc.part.type === 'corners') {
      const mask = mc.part.mask | 0;
      const corners = [];
      for (let b = 0; b < 8; b++) corners.push(mask & (1 << b) ? { reg: m.reg, meta: m.meta | 0 } : null);
      part = { type: 'corners', corners };
    } else if (mc.part && mc.part.type === 'cover') {
      part = { type: 'cover', thicknessEighths: mc.part.thicknessEighths || 2, face: mc.part.face || { up: true } };
    } else if (mc.part && mc.part.type === 'parts') {
      // Generic FMP part list (face/edge/corner, variable size). Each part:
      // {kind:'face'|'edge'|'corner', size:1..7, idx:
      //  face slot 0-5 | edge slot-15 0-11 | corner slot-7 0-7, reg?, meta?}
      // Missing reg/meta defaults to the cell material. Exporter encodes shape=(size<<4)|idx.
      const parts = (mc.part.parts || []).map(p => ({
        kind: p.kind, size: p.size | 0, idx: p.idx | 0,
        reg: p.reg || m.reg, meta: (p.meta != null ? p.meta : m.meta) | 0 }));
      if (!parts.length || parts.some(p => !['face', 'edge', 'corner'].includes(p.kind) || p.size < 1 || p.size > 7))
        { errors.push('customMicro bad parts list at ' + JSON.stringify(mc)); continue; }
      part = { type: 'parts', parts };
    } else { errors.push('customMicro bad part at ' + JSON.stringify(mc)); continue; }
    for (let i = micro.length - 1; i >= 0; i--) if (micro[i].x === mc.x && micro[i].y === mc.y && micro[i].z === mc.z) micro.splice(i, 1);
    // removeBlock: the micro cell REPLACES any full block at this coord (embedded
    // ceiling stars, carved floor cells) instead of exporting as a floorSkin cover.
    if (mc.removeBlock) del(mc.x, mc.y, mc.z);
    micro.push({ x: mc.x, y: mc.y, z: mc.z, reg: m.reg, meta: m.meta | 0, role: mc.role || 'customMicro', part });
  }
  // restore functional cells overwritten by custom passes; drop micros sharing their cells
  for (const e of _protected.values()) set(e.x, e.y, e.z, e);
  for (let i = micro.length - 1; i >= 0; i--)
    if (_protected.has(key(micro[i].x, micro[i].y, micro[i].z))) micro.splice(i, 1);

  /* ---------- mob-spawn light audit (BFS light propagation) ---------- */
  const EMISSIVE = {
    'minecraft:glowstone|0': 14, 'Thaumcraft:blockMetalDevice|7': 14, 'Thaumcraft:blockMetalDevice|8': 14,
    'Railcraft:lantern.metal|*': 15, 'Ztones:lampf|0': 12, 'Ztones:lampt|0': 12, 'Ztones:lampb|0': 12,
    'Thaumcraft:blockCandle|0': 10, 'Automagy:blockTranslucent|0': 14, 'Botania:blazeBlock|0': 11,
    'minecraft:lit_furnace|*': 13, 'Thaumcraft:blockCrystal|2': 8,
  };
  function emissiveOf(e) {
    const k = e.reg + '|' + e.meta, kw = e.reg + '|*';
    if (EMISSIVE[k] != null) return EMISSIVE[k];
    if (EMISSIVE[kw] != null) return EMISSIVE[kw];
    if (['light', 'floorInsetLight', 'hangingRingStar', 'chandelier', 'spawnChandelierBalcony'].includes(e.role)) return 11;
    return 0;
  }
  const lightAudit = (() => {
    const X0 = -18, X1 = 18, Y0 = -1, Y1 = 6, Z0 = -18, Z1 = 18;
    const solid = new Set(), light = new Map();
    const isGlass = e => e.role === 'windowGlass' || /glass|pane/i.test(e.reg) && e.role !== 'light';
    for (const e of grid.values()) {
      if (!isGlass(e)) solid.add(key(e.x, e.y, e.z));
      const lv = emissiveOf(e); if (lv) light.set(key(e.x, e.y, e.z), Math.max(light.get(key(e.x, e.y, e.z)) || 0, lv));
    }
    let q = [...light.entries()];
    const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    while (q.length) {
      const nq = [];
      for (const [k, lv] of q) {
        if (lv <= 1) continue;
        const [x, y, z] = k.split(',').map(Number);
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (nx < X0 || nx > X1 || ny < Y0 || ny > Y1 || nz < Z0 || nz > Z1) continue;
          const nk = nx + ',' + ny + ',' + nz;
          if (solid.has(nk)) continue;
          const cost = (grid.get(nk) && isGlass(grid.get(nk))) ? 2 : 1;
          const nv = lv - cost;
          if (nv > (light.get(nk) || 0)) { light.set(nk, nv); nq.push([nk, nv]); }
        }
      }
      q = nq;
    }
    let minAll = 15, minSpawn = 15; const darkSpawn = [];
    for (let y = 1; y <= 5; y++) for (let z = -Rr; z <= Rr; z++) for (let x = -Rr; x <= Rr; x++) {
      if (RG(x, z) < 3 || grid.has(key(x, y, z))) continue;
      const lv = light.get(key(x, y, z)) || 0;
      if (lv < minAll) minAll = lv;
      const below = grid.get(key(x, y - 1, z)), above = grid.get(key(x, y + 1, z));
      const spawnable = below && !isGlass(below) && !above;
      if (spawnable) { if (lv < minSpawn) minSpawn = lv; if (lv < 8) darkSpawn.push([x, y, z, lv]); }
    }
    // Spawn protection from EU chandeliers. Verified in extrautilities-1.2.12.jar
    // (TileEntityAntiMobTorch): horizontal range^2 = vertical range^2 = 256, combined as
    // horiz^2/256 + vert^2/256 <= 1, i.e. a 16-block-radius sphere (not diameter).
    // The plenum chandelier alone does NOT reach the balcony deck front row
    // (horizontal ~15.5 at RG-4 plus dy 7 from y8 exceeds 16), hence the balcony lantern.
    const chandeliers = [...grid.values()].filter(e => e.reg === 'ExtraUtilities:chandelier').map(e => [e.x, e.y, e.z]);
    let uncovered = 0, maxChandelierDist = 0;
    if (chandeliers.length) {
      for (let y = 1; y <= 5; y++) for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
        if (grid.has(key(x, y, z))) continue;
        const below = grid.get(key(x, y - 1, z)), above = grid.get(key(x, y + 1, z));
        if (!below || isGlass(below) || above) continue;
        let dd = Infinity;
        for (const c of chandeliers) dd = Math.min(dd, Math.hypot(x - c[0], y - c[1], z - c[2]));
        if (dd > maxChandelierDist) maxChandelierDist = dd;
        if (dd > 16) uncovered++;
      }
    }
    return { minLightAnyAir: minAll, minLightSpawnable: minSpawn, spawnableDarkCells: darkSpawn.length,
             darkSample: darkSpawn.slice(0, 12),
             chandelier: chandeliers.length ? { cell: chandelierCell, cells: chandeliers, block: 'ExtraUtilities:chandelier', radius: 16, maxSpawnableDist: +maxChandelierDist.toFixed(2), uncoveredSpawnableCells: uncovered } : null,
             verdict: chandeliers.length && !uncovered
               ? 'OK: spawn-proof via chandelier 16-block-radius spheres (plenum + balcony lantern where present); light levels are aesthetic only, dark cells below are intentional where present'
               : 'CHECK: spawnable cells outside chandelier radius (or no chandelier) - see uncovered count' };
  })();
  if (lightAudit.chandelier && lightAudit.chandelier.uncoveredSpawnableCells) warnings.push('mob-spawn: ' + lightAudit.chandelier.uncoveredSpawnableCells + ' spawnable cells outside chandelier radius');
  if (!lightAudit.chandelier) warnings.push('mob-spawn: no plenum chandelier in this room');

  /* ---------- validation ---------- */
  const texMissing = new Map();
  const checkMat = (reg, meta, where) => {
    if (!blockSet.has(reg + '|' + meta)) errors.push('unknown block ' + reg + '@' + meta + ' (' + where + ')');
    const t = texCheck(reg, meta & 15);
    if (!t.ok) texMissing.set(reg + '@' + meta + ' :: ' + t.why + ' icon=' + t.icon, true);
  };
  for (const [k, m] of Object.entries(mats)) if (m) checkMat(m.reg, m.meta | 0, 'materials.' + k);
  checkMat(tower.accentDisc.reg, tower.accentDisc.meta, 'tower.accentDisc');
  checkMat(tower.elevator.reg, tower.elevator.meta, 'tower.elevator');
  if (spec.chandelier !== false) checkMat('ExtraUtilities:chandelier', 0, 'plenum spawn chandelier');
  for (const e of grid.values()) {
    if (e.pipe) {
      if (!PIPES) errors.push('gtnh_pipes.js missing: cannot resolve GT pipe ' + e.pipe.display);
      if (e.reg !== e.pipe.block || (e.meta & 15) !== (e.pipe.blockMeta & 15))
        errors.push('pipe block/meta mismatch at ' + e.x + ',' + e.y + ',' + e.z + ' (expected ' + e.pipe.block + '@' + e.pipe.blockMeta + ')');
      if ((e.pipe.connections & ~63) !== 0) errors.push('pipe connections out of range at ' + e.x + ',' + e.y + ',' + e.z);
    } else if (e.textureViaMaterial) { if (e.material) checkMat(e.material.reg, e.material.meta, e.role + ' material'); }
    if (e.y >= 1 && e.y <= 5 && discD(e.x, e.z) <= 3 && !(e.role === 'chandelier' && e.x === 0 && e.z === 0 && e.y === 5)) errors.push('block in centre disc at ' + e.x + ',' + e.y + ',' + e.z);
    if (e.y >= 1 && e.y <= 5 && RG(e.x, e.z) >= 3 && inSpoke(e.x, e.z) && !(e.y >= 4 && (e.pipe || /pipe/i.test(e.reg)))) errors.push('block in no-build spoke at ' + e.x + ',' + e.y + ',' + e.z);
  }
  for (const mc of micro) {
    if (mc.y >= 1 && mc.y <= 5 && discD(mc.x, mc.z) <= 3) errors.push('micro in centre disc');
    if (mc.y >= 1 && mc.y <= 5 && RG(mc.x, mc.z) >= 3 && inSpoke(mc.x, mc.z)) errors.push('micro in no-build spoke at ' + mc.x + ',' + mc.y + ',' + mc.z + ' (' + mc.role + ')');
  }
  // angular separation report (features vs tunnel=0)
  const feats = [{ n: 'tunnel', a: 0 }];
  if (win) for (const a of win.relAnglesDeg) feats.push({ n: 'window', a });
  if (spec.balcony && spec.balcony.present) feats.push({ n: 'balcony', a: spec.balcony.relAngleDeg });
  if (spec.cablePit) feats.push({ n: 'cablePit', a: spec.cablePit.relAngleDeg });
  for (let i = 0; i < feats.length; i++) for (let j = i + 1; j < feats.length; j++) {
    const d = angDistDeg(feats[i].a, feats[j].a);
    const min = (feats[i].n === 'window' && feats[j].n === 'window') ? 30 : 45;
    if (d < min) warnings.push('angle crowding: ' + feats[i].n + '@' + feats[i].a + ' vs ' + feats[j].n + '@' + feats[j].a + ' = ' + d + 'deg (< ' + min + ')');
  }

  const blocks = [...grid.values()].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  return { spec, blocks, micro, openings, spokes, errors, warnings, lightAudit, radius: Rr, elevatorOffset: EO,
           texMissing: [...texMissing.keys()] };
}

/* ---------- BOM ---------- */
function bom(room) {
  const agg = new Map();
  const add = (reg, meta, extra, display) => {
    const k = reg + '@' + meta + (extra ? '|' + extra : '');
    const e = agg.get(k) || { reg, meta, material: extra || null, display, count: 0 };
    e.count++; agg.set(k, e);
  };
  for (const b of room.blocks) {
    if (b.pipe) add(b.reg, b.pipe.id, 'GT ' + b.pipe.kind + ' pipe: ' + b.pipe.display + ' [' + b.pipe.size + ']', b.pipe.display);
    else if (b.textureViaMaterial) add(b.reg, b.meta, b.role + ' copies ' + (b.material ? b.material.reg + '@' + b.material.meta : '?'));
    else add(b.reg, b.meta, null);
  }
  for (const m of room.micro) add('ForgeMicroblock:' + m.reg.replace(':', '_'), m.meta, 'microblock cover x' + (m.part.thicknessEighths || 2) + '/8 material ' + m.reg + '@' + m.meta);
  const rows = [...agg.values()].sort((a, b) => b.count - a.count)
    .map(e => Object.assign(e, { stacks: Math.ceil(e.count / 64),
      display: e.display || (blockInfo.get(e.reg + '|' + e.meta) || [])[1] || e.reg }));
  return rows;
}

/* ---------- main ---------- */
const specFile = JSON.parse(fs.readFileSync(path.join(__dirname, 'rooms.json'), 'utf8'));
const tower = specFile.tower;
let failed = false;
for (const spec of specFile.rooms) {
  if (onlyId && spec.id !== onlyId) continue;
  const room = buildRoom(spec, tower);
  const rows = bom(room);
  const matSummary = {};
  for (const [k, m] of Object.entries(spec.materials)) if (m) matSummary[k] = {
    reg: m.reg, meta: m.meta, display: (blockInfo.get(m.reg + '|' + (m.meta | 0)) || [])[1] || null,
    shape: shapeOf(m.reg, m.meta), texture: texCheck(m.reg, m.meta).icon };
  const status = room.errors.length || room.texMissing.length ? 'FAIL' : 'OK';
  console.log('[' + status + '] ' + spec.id + ': blocks=' + room.blocks.length + ' micro=' + room.micro.length +
    ' bomRows=' + rows.length + (room.errors.length ? ' errors=' + room.errors.length : '') +
    (room.texMissing.length ? ' TEXMISSING=' + room.texMissing.length : ''));
  room.errors.forEach(e => console.log('   ERR ' + e));
  room.texMissing.forEach(e => console.log('   TEX ' + e));
  room.warnings.forEach(e => console.log('   warn ' + e));
  if (status === 'FAIL') failed = true;
  if (mode === 'check') continue;

  const dir = path.join(__dirname, spec.id);
  fs.mkdirSync(path.join(dir, 'renders'), { recursive: true });
  const plan = {
    room: spec.id, name: spec.name,
    coordinateSystem: { origin: 'elevator cell (' + ((room.elevatorOffset || {}).dx || 0) + ',0,' + ((room.elevatorOffset || {}).dz || 0) + '); y=0 floor surface block layer; y1..y5 room air; y6 ceiling; y-1..-2 plenum below',
      angles: 'relative to stair tunnel mouth (rel 0 deg = tunnel, generator-fixed); atan2(z,x): 0=+X, 90=+Z',
      trunkRadius: room.radius || R, elevatorOffset: room.elevatorOffset || { dx: 0, dz: 0 }, floorToFloor: 9, ringMap: 'RG0 bark, RG1 cable cavity, RG2 inner wall, RG>=3 interior' },
    towerAccent: tower,
    openings: room.openings, noBuildSpokes: room.spokes,
    blocks: room.blocks, microblocks: room.micro,
  };
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan, null, 1));
  fs.writeFileSync(path.join(dir, 'bill_of_materials.json'), JSON.stringify(
    { room: spec.id, totalBlocks: room.blocks.length, microblockParts: room.micro.length, items: rows }, null, 1));
  const md = ['# Bill of material — ' + spec.id + ' (' + spec.name + ')', '',
    'Total plan blocks: **' + room.blocks.length + '** · microblock trim parts: **' + room.micro.length + '**', '',
    '| block (registry@meta) | display | count | stacks (64) | note |', '|---|---|---:|---:|---|',
    ...rows.map(r => '| `' + r.reg + '@' + r.meta + '` | ' + r.display + ' | ' + r.count + ' | ' + r.stacks + ' | ' + (r.material || '') + ' |'),
    '', 'Carpenter\'s blocks copy the listed material in-game (tile-entity NBT); count them via the material row of their copying object.',
    'Microblock covers: one Forge microblock item per part (Schematica-Plus printer supported, see ../MICROBLOCKS.md).',
    'GT pipes: one gt.blockmachines item per pipe cell, with item damage = the listed meta tile entity id. The placed block meta and the BaseMetaPipeEntity mConnections bitmask are written by the exporter; use the GT pipe Schematica patch (../Schematica-GTNH) so printed pipes connect in the saved directions.', ''].join('\n');
  fs.writeFileSync(path.join(dir, 'bill_of_materials.md'), md);
  const metaOut = {
    id: spec.id, name: spec.name, theme: spec.theme, mood: spec.mood || null,
    balcony: spec.balcony && spec.balcony.present ? { present: true, relAngleDeg: spec.balcony.relAngleDeg, widthCells: spec.balcony.widthCells || 2, heightCells: 2, passageLook: spec.balcony.passage || null } : { present: false },
    windows: win0(spec), cablePit: spec.cablePit || null, underfloorTrapdoor: spec.trapdoor || null,
    bark: spec.bark ? { material: matSummary.bark, accent: spec.bark.accent || null,
      note: 'RG0 bark shell y0..y8 in plan; window/balcony/tunnel openings are framed through the bark depth (barkJamb/lintel/sill roles). Tower generator keeps its noisy outer bark (RG<0) and stair ribbon outside this ring.' } : null,
    tunnel: { angleDeg: spec.tunnelAngleDeg || 0, relAngleDeg: 0, note: 'FIXED absolute position (experiment): tunnel mouth designed at this azimuth. Final integration: rotate whole room so tunnelAngle matches generator doorAngle(k) (multiples of 90° preferred), distort the stair path, or manually patch the tunnel mouth - see tunnelPatch.',
      stairWall: matSummary.stairWall, patchEasiness: spec.tunnelPatch || 'medium: rotate room by delta to align; jambs/lining are parametric per angle' },
    materials: matSummary, lighting: spec.lighting || [],
    patterns: { floor: spec.floorPattern, ceiling: spec.ceilingPattern, wall: spec.wallPattern },
    noBuildSpokes: room.spokes,
    centreKeepClear: { discRadius: 3, cells: 29, discMaterial: matSummary[spec.discMat || (spec.floorPattern && spec.floorPattern.accent) || 'floorAccent'] || null,
      note: 'disc colour/material varies per room by design; only the elevator dye is tower-wide' },
    elevatorDye: tower.elevatorDye || 'purple',
    elevatorNote: 'OpenBlocks elevator blocks are dyeable in-game: dye EVERY elevator in the tower this colour. This is the one-colour-for-the-whole-build requirement.',
    lightingAudit: room.lightAudit,
    mobSpawnNote: 'Spawn protection is by the Extra Utilities chandelier hidden in the plenum at (0,8,0) (16-block radius, covers the whole room - see lightingAudit.chandelier). Room lighting is therefore purely aesthetic: cells below light 8 in the audit are intentional darkness (notably 04-eldritch-archive), NOT a mob-spawn risk, as long as the chandelier is placed. The chandelier does not need to be visible/lit through the ceiling.',
    progression: spec.progression || {},
    textureCheck: { ok: !room.texMissing.length, missing: room.texMissing,
      note: 'CarpentersBlocks verify via copied material (placeholder icon in dump).' },
    validation: { ok: !room.errors.length, errors: room.errors, warnings: room.warnings },
    counts: { blocks: room.blocks.length, microblockParts: room.micro.length, gtPipes: room.blocks.filter(b => b.pipe).length, openings: room.openings },
    integration: [
      'Rotate room by doorAngle(k) for its floor (rel 0 = tunnel mouth); voxelise openings with generator bore footprint.',
      'Remap generator slots per floor: floor/ceiling/innerWall/window/stairFull-threshold from this room spec; keep plenum (y7..y8 rel) and cable cavity (RG1) air except pit recess.',
      'Bark: replace generator bark at RG0 for this floor slice (y0..y8 rel incl. plenum) with room bark material + accent stripes; openings framed through bark depth per plan barkJamb roles. Generator bark bumps (RG<0) and the stair ribbon remain outside RG0.',
      'Skip windows whose abs angle falls within the generator tunnel mouth; balcony only where a deck is generated (balconyEvery).',
      'Trapdoor cell must remain above plenum air (generator plenum layers y-1,y-2 rel); hatch ladder access is tower-side.',
    ],
    notes: spec.notes || '',
  };
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify(metaOut, null, 1));
}
function win0(spec) {
  if (!spec.windows) return null; const w = spec.windows;
  return { count: w.relAnglesDeg.length, relAnglesDeg: w.relAnglesDeg, widthCells: w.widthCells || 2,
    heightCells: w.heightCells || 2, sillY: w.sillY || 2 };
}
process.exitCode = failed ? 1 : 0;
