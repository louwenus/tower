/* stair_generator.js — exterior stair/ramp subsystem for the Magic Tree Tower.
   Loaded after the TowerGen core (view.html inline core or generate.js) and
   before generate_v2.js. It owns the ramp schedule, the half-block micro-grid,
   the stair-door/tunnel reservations, the ramp build + tunnel carve, the
   validator and the debug overlay data. generate_v2.js supplies the geometry
   helpers and the shared voxel/reserved state. */
(function (root) {
'use strict';
const T = root.TowerGen;
if (!T) return;                       // nothing to extend (loaded standalone)
const TAU = Math.PI * 2;
const ang = (x, z) => { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; };

/* Create one stair builder for a generation pass.
   ctx: {
     P, R, S, N, SW, half, W, H, L, I, y0, yRoof, th0, ph, AMP,
     alignK, alignOuter, bumpF,
     reserved, rkey, RG, ray, nearestCell, N8,
     set, air, protect, vox, met, warn
   }
   The returned object exposes the ramp schedule/radius helpers immediately;
   prepareDoors() reserves the stair-door tunnels, and build() emits the ramp
   and returns the validator/debug state. */
function create(ctx) {
  const { P, R, S, N, SW, half, W, H, L, I, y0, yRoof, th0, ph, AMP,
    alignK, alignOuter, bumpF, reserved, rkey, RG, ray, nearestCell, N8,
    set, air, protect, vox, met, warn } = ctx;
  const gap = P.stairGap | 0;

  // ---- ramp constants (all exposed in the Stairs group) ----
  const STAIR_EXTRA = Math.max(0, Math.min(2, Math.round(+P.stairClearance || 0)));
  const STAIR_CUT = Math.max(0, Math.min(2, Math.round(+P.stairBarkCut || 0)));
  const STAIR_SYNC = Math.max(0.5, Math.min(3, +P.stairSync || 1.5));

  // ---- ramp schedule: half-block height quantum, one floor per gentle turn ----
  const RAMP_RISE = Math.max(1 / 16, Math.min(1, +P.stairRisePerCell || 1)); // blocks per cell
  const RAMP_REF = Math.max(4, R + gap + SW / 2 + 1);      // reference path radius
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
      const deckW = k === alignK ? 2 * Math.asin(Math.min(0.95, alignOuter / Math.max(4, R + gap + 1))) : landAngle;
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
  const alignA = alignK > 0 ? doorAngle(alignK) : null;

  // ---- outer-lane smoothing at half resolution ----
  // Follow the noisy bark with a raw outer radius, then enforce a maximum
  // inward turn of a half block per half-cell angular step. The outer lane can
  // move outward freely, but cannot cut inward faster than that; the inner
  // lane is derived by subtracting the constant stair width.
  const barkR = (a, y) => R + bumpF(a, y);
  const OUTER_STEP = 1 / 2;                         // blocks per half-cell step
  const SMOOTH_STEPS = ENV_CELLS;                   // number of 1/8 steps each side
  const outerRawR = (a, y) => barkR(a, y) + gap + STAIR_EXTRA + SW + 1; // outer lane cell centre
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

  // ---- stair-door tunnels: reserved before the risers so pipes route around them ----
  let doorCells = [], doorCavity = new Set();
  const prepareDoors = () => {
    // Lead the tunnel a little counter-clockwise of the stair centre. If the
    // angular rounding puts the opening exactly on a stair cell, this picks the
    // next cell over and gives the stair a clean one-block threshold landing.
    const DOOR_LEAD = Math.max(0, Math.min(1, +P.doorLead || 0)) / RAMP_REF;
    doorCells = [];
    doorFloors.forEach(k => { const ys = y0 + k * S, a = doorAngle(k) + DOOR_LEAD;
      const inner = rampRg(a, ys + 1) + 1;
      for (let z = -R - 6; z <= R + 6; z++) for (let x = -R - 6; x <= R + 6; x++) { const rg = RG(x, z);
        if (rg < inner || rg > (k === N ? 3 : 2)) continue; const r = ray(x, z, a); if (r.pr <= 0 || r.pp > 1.0) continue;
        // The landing is the CW/left edge of the opening; the tunnel cells above
        // extend counter-clockwise from it, so the two left edges line up.
        for (let y = ys; y <= ys + 2; y++) { doorCells.push([x, y, z, rg, ys, a]); reserved.add(rkey(x, y, z)); } }
    });
    // reserve the cavity cells that will become the stair-tunnel side panels, so no riser
    // is generated inside an access panel and then silently overwritten by it
    doorCavity = new Set();
    for (const c of doorCells) if (c[3] === 1 && c[1] > c[4]) doorCavity.add(c[0] + ',' + c[2]);
    for (const c of doorCells) if (c[3] === 1 && c[1] > c[4]) {
      for (const [dx, dz] of N8) {
        const px = c[0] + dx, pz = c[2] + dz;
        if (RG(px, pz) === 1 && !doorCavity.has(px + ',' + pz)) reserved.add(rkey(px, c[1], pz));
      }
    }
    return doorCells;
  };

  // ---- ramp build (formerly generate_v2.js section 7 + 7b) ----
  const build = (options) => {
    const cavityPanelSides = options && options.cavityPanelSides;
    const SI = T.SLOT_INDEX;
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
    const bandR = Math.min(half, R + maxBark + gap + SW + 8);
    for (let z = -bandR; z <= bandR; z++) for (let x = -bandR; x <= bandR; x++) {
      const rg = RG(x, z);
      if (rg < -(maxBark + gap + SW + 5) || rg > 2) continue;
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

    // Debug overlay data: lane polylines (raw outer, smoothed outer, inner) and
    // every stair/support micro cell tagged with why it was added. This is a
    // function because the caller collects it after all later passes have run,
    // so cells overwritten by risers/balconies/branches are filtered out.
    const debugData = () => {
      const dbgRaw = [], dbgSmooth = [], dbgInner = [], dbgMicro = [];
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
          ? (actual === SI.micro && actualMeta === microGrid[ii])
          : (actual === SI[m.key] && (m.meta == null ? actualMeta === 255 : actualMeta === m.meta));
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
      return { rawOuter: dbgRaw, smoothOuter: dbgSmooth, inner: dbgInner, micro: dbgMicro, badSteps: dbgBad };
    };

    return {
      stairPath, stairCol, stairTopSet, stairUnderSet,
      stairSteps: stairCount, microCount, cappedRises: stairCapCount,
      maxStep: stairMaxStep, violations: stairBadSteps,
      transMax: stairTransMax, transViolations: stairTransBad, sameHeightStairs,
      debug: debugData
    };
  };

  return {
    rampSegs, rampHeight, landingAt, doorAngle, doorFloors, alignLand, tAlign, tEnd, alignA,
    outerRawR, envelopeR, rampInnerR, rampInnerRg, rampRg,
    prepareDoors, build,
    doorCells: () => doorCells,
  };
}

T.TowerStairs = { create };
})(typeof window !== 'undefined' ? window : globalThis);
