/* stair_generator.js — exterior stair subsystem for the Magic Tree Tower.
 *
 * Sweep rewrite (2026-12-12b): parametric swept spiral around a smooth bark
 * offset. The centerline follows a monotonic helix (theta increases), stations
 * are 4-connected half-cells, and the ribbon is extruded normal to the path.
 *
 * Slope (user-corrected): +1 half-step per half-cell step during climbs
 * (0.5 block rise per 0.5 block run = 45 degrees). Corner-only contact between
 * consecutive microcubes is intentional; under-stair fill is added later.
 *
 * Public API consumed by generate_v2.js is preserved.
 */
(function (root) {
'use strict';
const T = root.TowerGen;
if (!T) return;
const TAU = Math.PI * 2;
const ang = (x, z) => { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; };
const mod = (n, m) => ((n % m) + m) % m;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function create(ctx) {
  const { P, R, S, N, SW, half, W: VW, H, L, I, y0, yRoof, th0, ph, AMP,
    alignK, alignOuter, bumpF, reserved, rkey, RG, ray, nearestCell, N8,
    set, air, protect, vox, met, warn } = ctx;

  const gap = Math.max(0, Math.min(3, P.stairGap | 0));
  const BW = Math.max(2, (Math.max(1, SW | 0)) * 2); // ribbon width in half-cells
  const uMin = -2 * half, uMax = 2 * half + 1;
  const vMin = uMin, vMax = uMax;
  const inHalf = (u, v) => u >= uMin && u <= uMax && v >= vMin && v <= vMax;
  const cellX = c => c[0] * 0.5 + 0.25;
  const cellZ = c => c[1] * 0.5 + 0.25;
  const stepBlockY = h2 => Math.floor((h2 - 1) / 2);
  const bumpR = (a, y) => Math.round(bumpF(a, y));

  function barkAt(u, v, by) {
    const bx = Math.floor(u / 2), bz = Math.floor(v / 2);
    const rg = RG(bx, bz);
    if (rg === 0) return true;
    if (rg < 0) return -rg <= bumpR(ang(bx, bz), by);
    return false;
  }
  const barkStep = (u, v, h2) => barkAt(u, v, stepBlockY(h2));
  const cuts = new Set();
  const headroom = new Set();
  const freeStep = (u, v, h2) => inHalf(u, v) && (!barkStep(u, v, h2) || cuts.has(u + ',' + v + ',' + h2));

  // --- 1. Smooth bark radius profile ---------------------------------------
  const A_N = Math.max(128, Math.round(TAU * (R + 6) * 2));
  const refBy = Math.min(yRoof - 1, y0 + Math.max(4, Math.floor(N * S / 2)));
  const rawR = new Float64Array(A_N);
  for (let i = 0; i < A_N; i++) {
    const a = th0 + i / A_N * TAU;
    let rEdge = R;
    for (let r = 0.5; r <= R + 12; r += 0.25) {
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      const rg = RG(bx, bz);
      const isBark = rg === 0 || (rg < 0 && -rg <= bumpR(a, refBy));
      if (isBark) rEdge = r;
    }
    rawR[i] = rEdge;
  }
  const smoothR = new Float64Array(A_N);
  const WIN = Math.max(4, Math.round(A_N / 48));
  for (let i = 0; i < A_N; i++) {
    let s = 0, n = 0;
    for (let k = -WIN; k <= WIN; k++) { s += rawR[mod(i + k, A_N)]; n++; }
    smoothR[i] = s / n;
  }
  function rInAt(a, by) {
    let ai = ((a - th0) % TAU + TAU) % TAU / TAU * A_N;
    const i0 = Math.floor(ai) % A_N, i1 = (i0 + 1) % A_N, f = ai - Math.floor(ai);
    const base = smoothR[i0] * (1 - f) + smoothR[i1] * f;
    const flare = Math.max(0, (7 - (by - y0)) / 2.5) * 0.25;
    return base + flare;
  }
  const halfBWBlocks = BW * 0.25;
  function centerR(a, by) { return rInAt(a, by) + gap + 0.5 + halfBWBlocks; }

  const toCell = (x, z) => [Math.round((x - 0.25) / 0.5), Math.round((z - 0.25) / 0.5)];

  // --- 2. 4-connected turtle walk along monotonic helix --------------------
  const startH2 = 2 * (y0 + 1);
  const floorTopH2 = k => 2 * (y0 + k * S + 1);
  const stations = []; // {cell,dir,h2,kind,k,t,theta}
  const floorRec = [];

  let theta = th0;
  let tAccum = 0;
  let prevCell = null;

  function placeStation(cell, h2, kind, k) {
    // enforce 4-connectivity by bridging
    if (prevCell) {
      let cx = prevCell[0], cz = prevCell[1];
      let guard = 0;
      while ((cx !== cell[0] || cz !== cell[1]) && guard++ < 30) {
        const dx = cell[0] - cx, dz = cell[1] - cz;
        let nx = cx, nz = cz;
        // prefer direction that keeps closer to ideal radius
        const opts = [];
        if (dx !== 0) opts.push([cx + Math.sign(dx), cz]);
        if (dz !== 0) opts.push([cx, cz + Math.sign(dz)]);
        // choose option closer to target centerline
        const rC = centerR(theta, stepBlockY(h2));
        const tx = rC * Math.cos(theta), tz = rC * Math.sin(theta);
        let best = opts[0], bd = 1e9;
        for (const o of opts) {
          const d = (cellX(o) - tx) ** 2 + (cellZ(o) - tz) ** 2;
          if (d < bd) { bd = d; best = o; }
        }
        nx = best[0]; nz = best[1];
        if (nx === cell[0] && nz === cell[1]) break;
        // avoid duplicates
        const last = stations[stations.length - 1];
        if (!last || last.cell[0] !== nx || last.cell[1] !== nz || last.h2 !== h2) {
          const bd2 = (nx !== cx) ? (nx > cx ? 0 : 2) : (nz > cz ? 1 : 3);
          stations.push({ cell: [nx, nz], dir: bd2, h2, kind: 'bridge', k, t: tAccum, theta });
        }
        cx = nx; cz = nz;
      }
    }
    const last = stations[stations.length - 1];
    if (last && last.cell[0] === cell[0] && last.cell[1] === cell[1] && last.h2 === h2 && last.kind === kind) {
      prevCell = cell;
      return last;
    }
    const st = { cell: [cell[0], cell[1]], dir: 0, h2, kind, k, t: tAccum, theta };
    stations.push(st);
    prevCell = [cell[0], cell[1]];
    return st;
  }

  function idealCell(th, h2) {
    const rC = centerR(th, stepBlockY(h2));
    return toCell(rC * Math.cos(th), rC * Math.sin(th));
  }

  function stepForward(h2, kind, k) {
    // advance theta by half-block arc at current radius
    const rC = centerR(theta, stepBlockY(h2));
    const dTheta = 0.5 / Math.max(2, rC); // 0.5 block arc
    theta += dTheta;
    tAccum += dTheta;
    const target = idealCell(theta, h2);
    // pick 4-neighbor of prevCell closest to target, preferring forward
    let cell = target;
    if (prevCell) {
      const fwdTx = -Math.sin(theta), fwdTz = Math.cos(theta);
      let best = null, bd = 1e9;
      for (const [du, dv] of DIRS) {
        const cand = [prevCell[0] + du, prevCell[1] + dv];
        const fwd = du * fwdTx + dv * fwdTz;
        // allow slight non-forward for tight curves but avoid hard backtrack
        if (fwd < -0.25) continue;
        const d = (cellX(cand) - cellX(target)) ** 2 + (cellZ(cand) - cellZ(target)) ** 2 - fwd * 0.15;
        if (d < bd) { bd = d; best = cand; }
      }
      if (best) cell = best;
      else {
        // fallback: any neighbor closest to target
        for (const [du, dv] of DIRS) {
          const cand = [prevCell[0] + du, prevCell[1] + dv];
          const d = (cellX(cand) - cellX(target)) ** 2 + (cellZ(cand) - cellZ(target)) ** 2;
          if (d < bd) { bd = d; best = cand; }
        }
        cell = best || target;
      }
    }
    return placeStation(cell, h2, kind, k);
  }

  // initial station
  const c0 = idealCell(theta, startH2);
  placeStation(c0, startH2, 'start', 0);

  // Grand balcony pause: only as wide as needed to cross the deck.
  // alignOuter is in blocks; stations are 0.5 blocks each. Keep it small.
  const BAL_EXTRA = Math.max(2, Math.ceil((alignOuter || 2) * 1.0));

  let h2 = startH2;
  for (let k = 1; k <= N; k++) {
    const target = floorTopH2(k);
    // climb: +1 half-step per half-cell step
    while (h2 < target) {
      h2 += 1;
      stepForward(h2, 'stairs', k);
    }
    // landing mouth: 4 half-cells (2 blocks) at floor level, starting at arrival
    // The arrival station is already at target. Mark it as land start.
    const lastSt = stations[stations.length - 1];
    if (lastSt && lastSt.h2 === target) lastSt.kind = 'land';
    const mouthStations = [];
    if (lastSt) mouthStations.push(lastSt);
    while (mouthStations.length < 4) {
      const st = stepForward(target, 'land', k);
      if (!mouthStations.includes(st)) mouthStations.push(st);
    }
    // grand balcony extra flat: small pause (total ~mouth+BAL_EXTRA stations),
    // just enough to cross the metal deck. No long spur.
    const extra = (k === alignK) ? BAL_EXTRA : 0;
    let extraCount = 0;
    while (extraCount < extra) { stepForward(target, 'land', k); extraCount++; }

    // record floor
    const landStations = stations.filter(s => s.k === k && s.kind === 'land');
    const mouth = landStations.slice(0, 4);
    const cxm = mouth.reduce((s, q) => s + cellX(q.cell), 0) / Math.max(1, mouth.length);
    const czm = mouth.reduce((s, q) => s + cellZ(q.cell), 0) / Math.max(1, mouth.length);
    const rl = Math.hypot(cxm, czm) || 1;
    floorRec.push({
      k,
      door: { cx: cxm, cz: czm, nx: -cxm / rl, nz: -czm / rl, angle: ang(cxm, czm) },
      l0Step: mouth[0] || lastSt,
      landEndStep: landStations[landStations.length - 1] || lastSt
    });

    // next rise is by the tunnel wall (immediately after landing/mouth end)
    // handled naturally by next loop iteration (h2 < target will be false now; it increments)
  }

  // --- 3. Ensure 4-connectivity and fix directions -------------------------
  // (bridging already done in placeStation; do a cleanup pass)
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    let d = -1;
    if (i + 1 < stations.length) {
      const b = stations[i + 1].cell;
      const du = b[0] - st.cell[0], dv = b[1] - st.cell[1];
      if (Math.abs(du) + Math.abs(dv) === 1) d = du === 1 ? 0 : du === -1 ? 2 : dv === 1 ? 1 : 3;
      else {
        // shouldn't happen, but force a direction
        if (Math.abs(du) >= Math.abs(dv)) d = du >= 0 ? 0 : 2; else d = dv >= 0 ? 1 : 3;
      }
    }
    if (d < 0 && i > 0) d = stations[i - 1].dir;
    if (d < 0) d = 0;
    st.dir = d;
  }
  // Make t strictly increasing
  for (let i = 1; i < stations.length; i++) {
    if (stations[i].t <= stations[i - 1].t) stations[i].t = stations[i - 1].t + 0.001;
  }

  // --- 4. Rasterize ribbon -------------------------------------------------
  const surface = new Map();
  const planH2 = new Map();
  const planLayers = new Map();

  function addSurface(u, v, h2, src, force) {
    if (!inHalf(u, v)) return false;
    if (barkStep(u, v, h2)) {
      cuts.add(u + ',' + v + ',' + h2);
      const by = stepBlockY(h2);
      for (let dy = 1; dy <= 3; dy++) headroom.add(Math.floor(u / 2) + ',' + (by + dy) + ',' + Math.floor(v / 2));
    }
    if (!freeStep(u, v, h2)) return false;
    const pk = u + ',' + v;
    let hs = planH2.get(pk);
    if (!hs) { hs = new Set(); planH2.set(pk, hs); }
    for (const h of hs) { if (Math.abs(h - h2) <= 1) return false; }
    const key = pk + ',' + h2;
    if (surface.has(key)) return true;
    const entry = { u, v, h2, src, k: stations[src] ? stations[src].k : -1, key };
    surface.set(key, entry);
    hs.add(h2);
    let pl = planLayers.get(pk);
    if (!pl) { pl = []; planLayers.set(pk, pl); }
    pl.push(entry);
    return true;
  }

  function outwardNormalForStation(i) {
    const st = stations[i];
    let tx = 0, tz = 0;
    const w = 2;
    for (let j = 1; j <= w; j++) {
      if (i + j < stations.length) { tx += cellX(stations[i + j].cell) - cellX(stations[Math.max(0, i + j - 1)].cell); tz += cellZ(stations[i + j].cell) - cellZ(stations[Math.max(0, i + j - 1)].cell); }
      if (i - j >= 0) { tx += cellX(stations[Math.min(stations.length - 1, i - j + 1)].cell) - cellX(stations[i - j].cell); tz += cellZ(stations[Math.min(stations.length - 1, i - j + 1)].cell) - cellZ(stations[i - j].cell); }
    }
    if (Math.abs(tx) + Math.abs(tz) < 0.001) { tx = -Math.sin(st.theta); tz = Math.cos(st.theta); }
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    // normal pointing away from tree center
    const cx = cellX(st.cell), cz = cellZ(st.cell);
    let nx = -tz, nz = tx;
    if (nx * cx + nz * cz < 0) { nx = -nx; nz = -nz; }
    return [nx, nz];
  }

  function stampStrip(cx, cz, nx, nz, h2, src, forceAll) {
    // stamp a BW-wide strip centered slightly outward from centerline.
    // Use integer half-cell steps and also fill axis-aligned neighbors to avoid rounding gaps.
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    for (let t = 0; t < BW; t++) {
      const wx = cx + nx * t * 0.5;
      const wz = cz + nz * t * 0.5;
      const u = Math.round((wx - 0.25) / 0.5);
      const v = Math.round((wz - 0.25) / 0.5);
      addSurface(u, v, h2, src, !!forceAll || t < 2);
      // also stamp the orthogonal neighbor to close diagonal rounding gaps
      const wx2 = cx + nx * t * 0.5 + nx * 0.25;
      const wz2 = cz + nz * t * 0.5 + nz * 0.25;
      addSurface(Math.round((wx2 - 0.25) / 0.5), Math.round((wz2 - 0.25) / 0.5), h2, src, false);
      // ensure lateral 4-connectivity: if this cell is not 4-adjacent to previous t cell, fill bridge
    }
    // fill inward one cell toward bark to close inner gaps
    for (let t = -1; t >= -2; t--) {
      const wx = cx + nx * t * 0.5;
      const wz = cz + nz * t * 0.5;
      const u = Math.round((wx - 0.25) / 0.5);
      const v = Math.round((wz - 0.25) / 0.5);
      if (barkStep(u, v, h2)) break;
      addSurface(u, v, h2, src, false);
    }
  }
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const [nx, nz] = outwardNormalForStation(i);
    stampStrip(cellX(st.cell), cellZ(st.cell), nx, nz, st.h2, i, true);
    addSurface(st.cell[0], st.cell[1], st.h2, i, true);
  }
  // interpolation between stations (denser)
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    if (Math.abs(a.h2 - b.h2) > 2) continue;
    const [anx, anz] = outwardNormalForStation(i - 1);
    const [bnx, bnz] = outwardNormalForStation(i);
    for (let s = 1; s < 6; s++) {
      const f = s / 6;
      const cx = cellX(a.cell) * (1 - f) + cellX(b.cell) * f;
      const cz = cellZ(a.cell) * (1 - f) + cellZ(b.cell) * f;
      const h2 = (f < 0.5 ? a.h2 : b.h2);
      stampStrip(cx, cz, anx * (1 - f) + bnx * f, anz * (1 - f) + bnz * f, h2, i, false);
    }
  }

  // Convex-corner miter patch: at direction changes, fill the BWxBW wedge on
  // the outward side so the outside of the turn has no square holes.
  for (let i = 1; i < stations.length - 1; i++) {
    const prev = stations[i - 1], cur = stations[i], next = stations[i + 1];
    if (Math.abs(cur.h2 - prev.h2) > 1 || Math.abs(next.h2 - cur.h2) > 1) continue;
    const d1 = prev.dir, d2 = cur.dir;
    if (d1 === d2) continue;
    const [nx1, nz1] = outwardNormalForStation(i - 1);
    const [nx2, nz2] = outwardNormalForStation(i + 1);
    const cx = cellX(cur.cell), cz = cellZ(cur.cell);
    // fill a small outward patch covering both outgoing normals
    for (let t1 = 0; t1 < BW; t1++) {
      for (let t2 = 0; t2 < BW; t2++) {
        const wx = cx + nx1 * t1 * 0.5 + nx2 * t2 * 0.5;
        const wz = cz + nz1 * t1 * 0.5 + nz2 * t2 * 0.5;
        const u = Math.round((wx - 0.25) / 0.5);
        const v = Math.round((wz - 0.25) / 0.5);
        addSurface(u, v, cur.h2, i, false);
        // also axis-neighborhood to avoid rounding pinholes
        addSurface(u + 1, v, cur.h2, i, false);
        addSurface(u - 1, v, cur.h2, i, false);
        addSurface(u, v + 1, cur.h2, i, false);
        addSurface(u, v - 1, cur.h2, i, false);
      }
    }
    // also stamp a direct BW strip at the corner using both normals
    stampStrip(cx, cz, nx1, nz1, cur.h2, i, true);
    stampStrip(cx, cz, nx2, nz2, cur.h2, i, true);
  }
  // gap fill pass: bridge 1-cell holes inside the nominal band.
  for (let pass = 0; pass < 4; pass++) {
    const adds = [];
    for (const e of surface.values()) {
      for (const [du, dv] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nu = e.u + du, nv = e.v + dv;
        const pk = nu + ',' + nv;
        if (planH2.has(pk)) continue;
        // bridge to opposite side (1-cell gap) OR diagonal-adjacent support
        let okH = null;
        const far = planH2.get((nu + du) + ',' + (nv + dv));
        if (far) {
          for (const fh of far) { if (Math.abs(fh - e.h2) <= 1) { okH = e.h2; break; } }
        }
        if (okH == null) {
          // also fill if at least 2 orthogonal neighbors exist at compatible height
          let support = 0;
          for (const [d2u,d2v] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const hs2 = planH2.get((nu+d2u)+','+(nv+d2v));
            if (hs2) for (const h of hs2) if (Math.abs(h-e.h2)<=1) { support++; break; }
          }
          if (support >= 2) okH = e.h2;
        }
        if (okH == null) continue;
        let near = false;
        for (let di = -6; di <= 6; di++) {
          const si = e.src + di; if (si < 0 || si >= stations.length) continue;
          const st = stations[si];
          const [nx, nz] = outwardNormalForStation(si);
          const relx = (nu - st.cell[0]), relz = (nv - st.cell[1]);
          const lateral = Math.abs(relx * nx + relz * nz);
          const along = Math.abs(relx * (-nz) + relz * nx);
          if (lateral <= BW + 2 && along <= 3) { near = true; break; }
        }
        if (near) adds.push({ u: nu, v: nv, h2: okH, src: e.src });
      }
    }
    for (const a of adds) addSurface(a.u, a.v, a.h2, a.src, false);
  }

  // --- 5. Ramp segments / public API ---------------------------------------
  const rampSegs = [];
  const byFloor = new Map();
  for (const f of floorRec) byFloor.set(f.k, f);
  for (let k = 1; k <= N; k++) {
    const f = byFloor.get(k);
    if (!f || !f.l0Step || !f.landEndStep) continue;
    const target = floorTopH2(k), ys = y0 + k * S;
    const prevF = byFloor.get(k - 1);
    let startStep = stations[0];
    if (k > 1 && prevF && prevF.landEndStep) {
      const at = stations.indexOf(prevF.landEndStep);
      if (at >= 0 && stations[at + 1]) startStep = stations[at + 1];
    }
    const tStart = (k > 1 && prevF && prevF.landEndStep) ? prevF.landEndStep.t : startStep.t;
    rampSegs.push({ type: 'climb', k, t0: tStart, t1: f.l0Step.t, h0: (startStep.h2 / 2) - 1, h1: (target / 2) - 1 });
    rampSegs.push({ type: 'land', k, t0: f.l0Step.t, t1: f.landEndStep.t, h0: (target / 2) - 1, h1: (target / 2) - 1, ys });
  }
  if (!rampSegs.length) {
    const endH2 = stations.length ? stations[stations.length - 1].h2 : startH2;
    rampSegs.push({ type: 'climb', k: 1, t0: 0, t1: Math.max(0.001, stations.length ? stations[stations.length - 1].t : 1), h0: (startH2 / 2) - 1, h1: (endH2 / 2) - 1 });
  }
  rampSegs.end = stations.length ? stations[stations.length - 1].t : 0.001;

  const rampHeight = t => {
    if (!rampSegs.length) return y0;
    if (t <= rampSegs[0].t0) return rampSegs[0].h0;
    for (const s of rampSegs) {
      if (t <= s.t1) {
        if (s.type === 'land' || s.t1 <= s.t0) return s.h0;
        return s.h0 + (s.h1 - s.h0) * (t - s.t0) / (s.t1 - s.t0);
      }
    }
    return rampSegs[rampSegs.length - 1].h1;
  };
  const landingAt = k => rampSegs.find(s => s.type === 'land' && s.k === k) || null;

  const doors = [];
  for (const f of floorRec) {
    const k = f.k, ys = y0 + k * S;
    doors.push({ k, ys, cx: f.door.cx, cz: f.door.cz, nx: f.door.nx, nz: f.door.nz, angle: f.door.angle });
  }
  const doorMap = new Map(doors.map(d => [d.k, d]));
  const doorFloors = doors.map(d => d.k).sort((a, b) => a - b);
  const doorAngle = k => (doorMap.get(k) ? doorMap.get(k).angle : th0);
  const alignLand = alignK > 0 ? landingAt(alignK) : null;
  const tAlign = alignLand ? alignLand.t0 : 0;
  const tEnd = alignLand ? alignLand.t1 : 0;
  const alignA = alignK > 0 ? doorAngle(alignK) : null;

  function barkInnerRgAt(a, by) {
    let bestR = -1;
    for (let r = 0.5; r <= R + 12; r += 0.25) {
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      if (RG(bx, bz) === 0 || (RG(bx, bz) < 0 && -RG(bx, bz) <= bumpR(ang(bx, bz), by))) bestR = r;
    }
    if (bestR < 0) return -1;
    for (let kk = 0; kk < 8; kk++) {
      const r = bestR + 0.5 + kk * 0.5;
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      if (!(RG(bx, bz) === 0 || (RG(bx, bz) < 0 && -RG(bx, bz) <= bumpR(ang(bx, bz), by)))) return RG(bx, bz);
    }
    return RG(Math.round((bestR + 1) * Math.cos(a)), Math.round((bestR + 1) * Math.sin(a)));
  }
  const rampInnerRg = (a, y) => barkInnerRgAt(a, Math.floor(y) - 1);
  const rampRg = (a, y) => {
    const rg = rampInnerRg(a, y);
    return (alignK > 0 && Math.floor(y) - 1 === y0 + alignK * S) ? rg - 1 : rg;
  };
  const rampInnerR = (a, y) => R - rampInnerRg(a, y);
  const outerRawR = (a, y) => rampInnerR(a, y) + SW + 0.5;
  const envelopeR = (a, y) => outerRawR(a, y);

  // tunnels
  let doorCells = null;
  const doorFloor = new Set();
  function doorSquares(dr) {
    const out = [];
    for (let q = 0; q <= 16; q += 0.5) {
      const px = dr.cx + dr.nx * q, pz = dr.cz + dr.nz * q;
      const x0 = Math.round(px - 0.5), z0 = Math.round(pz - 0.5);
      const sq = [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]];
      out.push(sq);
      if (sq.some(([x, z]) => RG(x, z) >= 3)) break;
    }
    return out;
  }
  function computeDoorCells() {
    const out = [];
    for (const dr of doors) {
      for (const sq of doorSquares(dr)) {
        for (const [x, z] of sq) {
          const rg = RG(x, z);
          if (rg <= 2) for (let y = dr.ys + 1; y <= dr.ys + 2; y++) out.push([x, y, z, rg, dr.ys]);
        }
      }
    }
    return out;
  }
  function prepareDoors() {
    doorCells = computeDoorCells();
    for (const dr of doors) for (const sq of doorSquares(dr)) for (const [x, z] of sq) {
      doorFloor.add(x + ',' + dr.ys + ',' + z);
      for (let y = dr.ys; y <= dr.ys + 2; y++) reserved.add(rkey(x, y, z));
    }
  }

  // --- 6. Build microblocks ------------------------------------------------
  const stairCol = new Map();
  const stairTopSet = new Set(), stairUnderSet = new Set();
  const blockMasks = new Map();
  let microCount = 0;
  for (const c of surface.values()) {
    const bx = Math.floor(c.u / 2), bz = Math.floor(c.v / 2);
    const by = stepBlockY(c.h2);
    const xb = c.u & 1, zb = c.v & 1;
    const yb = (c.h2 % 2 === 0) ? 1 : 0;
    const bit = 1 << (xb | (yb << 1) | (zb << 2));
    const bk = bx + ',' + by + ',' + bz;
    blockMasks.set(bk, (blockMasks.get(bk) || 0) | bit);
    const ck = bx + ',' + bz;
    let arr = stairCol.get(ck);
    if (!arr) { arr = []; stairCol.set(ck, arr); }
    if (!arr.includes(by)) arr.push(by);
    stairTopSet.add(bk);
    if (by > 0) stairUnderSet.add(bx + ',' + (by - 1) + ',' + bz);
    microCount++;
  }

  // --- 7. Validation stats -------------------------------------------------
  let maxStep = 0, violations = 0, transMax = 0, transViolations = 0, holes = 0;
  const badSteps = [];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    const dx = Math.abs(a.cell[0] - b.cell[0]), dz = Math.abs(a.cell[1] - b.cell[1]);
    const manhattan = dx + dz;
    const dH = Math.abs(a.h2 - b.h2) / 2;
    if (dH > maxStep) maxStep = dH;
    if (dH > 0.5001) { violations++; if (badSteps.length < 200) badSteps.push({ p: [cellX(a.cell), a.h2 / 2, cellZ(a.cell)], c: [cellX(b.cell), b.h2 / 2, cellZ(b.cell)] }); }
    if (manhattan > 2) { violations++; if (badSteps.length < 200) badSteps.push({ p: [cellX(a.cell), a.h2 / 2, cellZ(a.cell)], c: [cellX(b.cell), b.h2 / 2, cellZ(b.cell)] }); }
  }
  // holes: ribbon coverage
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const [nx, nz] = outwardNormalForStation(i);
    for (let t = 0; t < BW; t++) {
      const wx = cellX(st.cell) + nx * t * 0.5;
      const wz = cellZ(st.cell) + nz * t * 0.5;
      const u = Math.round((wx - 0.25) / 0.5);
      const v = Math.round((wz - 0.25) / 0.5);
      const hs = planH2.get(u + ',' + v);
      if (!hs || ![...hs].some(h => Math.abs(h - st.h2) <= 1)) {
        if (!barkStep(u, v, st.h2)) { holes++; if (badSteps.length < 200) badSteps.push({ p: [cellX(st.cell), st.h2 / 2, cellZ(st.cell)], c: [wx, st.h2 / 2, wz] }); }
      }
    }
  }
  for (const e of surface.values()) {
    for (const [du, dv] of [[1,0],[0,1]]) {
      const other = planLayers.get((e.u + du) + ',' + (e.v + dv));
      if (!other) continue;
      for (const n of other) {
        if (Math.abs(n.h2 - e.h2) > 4) continue;
        const dH = Math.abs(n.h2 - e.h2) / 2;
        if (dH > transMax) transMax = dH;
        if (dH > 1.0001) transViolations++;
      }
    }
  }
  if (transMax < maxStep) transMax = maxStep;
  violations += holes;

  // --- 8. Build ------------------------------------------------------------
  let built = false;
  function build() {
    if (built) return result();
    built = true;
    if (!doorCells) prepareDoors();
    for (const [x, y, z] of doorCells) { air(x, y, z, true); protect(x, y, z); }
    for (const bk of doorFloor) {
      const [x, y, z] = bk.split(',').map(Number);
      set(x, y, z, 'stairFull', null, true);
      protect(x, y, z);
    }
    for (const bk of headroom) {
      if (blockMasks.has(bk)) continue;
      const [x, y, z] = bk.split(',').map(Number);
      air(x, y, z, true);
      protect(x, y, z);
    }
    for (const [bk, mask] of blockMasks) {
      const [x, y, z] = bk.split(',').map(Number);
      set(x, y, z, 'micro', mask, true);
      protect(x, y, z);
    }
    return result();
  }

  function makePath() {
    return stations.map(st => {
      const top = st.h2 / 2;
      return {
        x: cellX(st.cell), z: cellZ(st.cell), t: st.t,
        phi: Math.atan2((st.dir === 1 ? 1 : st.dir === 3 ? -1 : 0), (st.dir === 0 ? 1 : st.dir === 2 ? -1 : 0)),
        lane: 0, Y: stepBlockY(st.h2), H2: st.h2,
        land: st.kind === 'land', type: st.kind === 'land' ? 'land' : 'stairs',
        meta: 0, top
      };
    });
  }
  function debugData() {
    const inner = [], outer = [];
    for (let i = 0; i < stations.length; i += Math.max(1, Math.floor(stations.length / 260))) {
      const st = stations[i];
      inner.push([cellX(st.cell), st.h2 / 2, cellZ(st.cell)]);
      const [nx, nz] = outwardNormalForStation(i);
      outer.push([cellX(st.cell) + nx * (BW - 1) * 0.5, st.h2 / 2, cellZ(st.cell) + nz * (BW - 1) * 0.5]);
    }
    const micro = [];
    for (const [bk, mask] of blockMasks) {
      const [x, y, z] = bk.split(',').map(Number);
      micro.push([x, y, z, 0, mask]);
    }
    return { rawOuter: outer, smoothOuter: outer, inner, micro, badSteps, holes, farBark: 0, doors, path: makePath(), widths: [] };
  }
  function result() {
    return {
      stairPath: makePath(), stairCol, stairTopSet, stairUnderSet,
      stairSteps: stations.length, microCount, cappedRises: 0,
      maxStep, violations, transMax, transViolations, sameHeightStairs: 0,
      debug: debugData
    };
  }

  return {
    rampSegs, rampHeight, landingAt, doorAngle, doorFloors, alignLand, tAlign, tEnd, alignA,
    outerRawR, envelopeR, rampInnerR, rampInnerRg, rampRg,
    prepareDoors, build,
    doorCells: () => (doorCells || (doorCells = computeDoorCells())),
  };
}

T.TowerStairs = { create };
})(typeof window !== 'undefined' ? window : globalThis);
