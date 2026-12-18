/* stair_generator.js — exterior stair subsystem for the Magic Tree Tower.
 *
 * Rewrite (2026-12-12): build the walkable stair surface in the 2x2 half-cell
 * world first, then let the rest of the generator consume it.  The algorithm
 * follows a curvature-smoothed bark lane, fills the gap back to the real bark
 * (cutting bark teeth that intrude, with player headroom), and rises one
 * half-block on every half-cell step along the lane.  Each floor starts its
 * landing exactly at floor arrival, then bores a diagonal 2x2 tunnel through
 * the bark into the interior.  The grand balcony is a longer pause before the
 * climb restarts on the far side.
 *
 * The module is deliberately independent of the old lane/solver code.  It only
 * keeps the public API that generate_v2.js uses.
 */
(function (root) {
'use strict';
const T = root.TowerGen;
if (!T) return;
const TAU = Math.PI * 2;
const ang = (x, z) => { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; };
const mod = (n, m) => ((n % m) + m) % m;

/* Cardinal directions, counter-clockwise: E, N, W, S. */
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const leftOf = d => (d + 1) & 3;
const rightOf = d => (d + 3) & 3;
const stepCell = (c, d) => [c[0] + DIRS[d][0], c[1] + DIRS[d][1]];

function create(ctx) {
  const { P, R, S, N, SW, half, W: VW, H, L, I, y0, yRoof, th0, ph, AMP,
    alignK, alignOuter, bumpF, reserved, rkey, RG, ray, nearestCell, N8,
    set, air, protect, vox, met, warn } = ctx;

  const gap = Math.max(0, Math.min(3, P.stairGap | 0));
  const BW = Math.max(2, (Math.max(1, SW | 0)) * 2);   // ribbon width in half-cells
  const SNAP = 8;                                      // radial search, in half-cells
  const uMin = -2 * half, uMax = 2 * half + 1;
  const vMin = uMin, vMax = uMax;
  const inHalf = (u, v) => u >= uMin && u <= uMax && v >= vMin && v <= vMax;
  const cellX = c => c[0] * 0.5 + 0.25;
  const cellZ = c => c[1] * 0.5 + 0.25;
  const blockOf = c => [Math.floor(c[0] / 2), Math.floor(c[1] / 2)];
  const bumpR = (a, y) => Math.round(bumpF(a, y));

  /* ---------- bark / free queries (half-cell resolution) ---------- */
  function barkAt(u, v, by) {
    const bx = Math.floor(u / 2), bz = Math.floor(v / 2);
    const rg = RG(bx, bz);
    if (rg === 0) return true;
    if (rg < 0) return -rg <= bumpR(ang(bx, bz), by);
    return false;
  }
  const stepBlockY = h2 => Math.floor((h2 - 1) / 2);
  const barkStep = (u, v, h2) => barkAt(u, v, stepBlockY(h2));
  // A rare bark bump would otherwise force the 45-degree stair into a 2x2
  // switchback with a >0.5-block step.  The stair may notch that half-cell
  // instead (Forge microblocks make the notch a clean 2x2 shape).
  const cuts = new Set();
  const freeStep = (u, v, h2) => inHalf(u, v) && (!barkStep(u, v, h2) || cuts.has(u + ',' + v + ',' + h2));
  const freeAt = (u, v, by) => inHalf(u, v) && !barkAt(u, v, by);

  /* ---------- contour trace on the fattest (bottom) bark ---------- */
  // Tracing the bottom bark and then snapping each step to the real bark at
  // its own height gives both the outward flare and the inward taper without
  // ever cutting through the trunk.
  // Trace at mid-tower: the bottom seven blocks have a large root flare, and
  // tracing there strands every higher flight several blocks away from the
  // actual (much thinner) bark.
  const traceBy = Math.min(yRoof - 1, y0 + Math.max(4, Math.floor(N * S / 2)));
  function traceContour() {
    let start = null;
    for (let v = vMin; v <= vMax; v++) for (let u = uMin; u <= uMax; u++) {
      if (!barkAt(u, v, traceBy)) continue;
      if (!freeAt(u, v - 1, traceBy)) continue;
      if (!barkAt(u, v + 1, traceBy)) continue;
      if (!start || v < start[1] || (v === start[1] && u < start[0])) start = [u, v - 1];
    }
    if (!start) { warn.push('Stair contour has no start cell.'); return null; }
    const path = [start];
    const dirs = [];
    let c = start, d = 0;                     // heading east along the south face
    const maxSteps = Math.max(512, 8 * (2 * half + 2));
    for (let n = 0; n < maxSteps; n++) {
      let nd = -1, nc = null;
      for (const cand of [leftOf(d), d, rightOf(d)]) {
        const q = stepCell(c, cand);
        if (!inHalf(q[0], q[1])) continue;
        if (!freeAt(q[0], q[1], traceBy)) continue;
        const l = stepCell(q, leftOf(cand));
        if (!barkAt(l[0], l[1], traceBy)) continue;
        nd = cand; nc = q; break;
      }
      if (nd < 0) break;
      c = nc; d = nd;
      path.push(c); dirs.push(nd);
      if (path.length > 8 && c[0] === path[0][0] && c[1] === path[0][1] && d === 0) break;
    }
    if (path.length > 8 && c[0] === path[0][0] && c[1] === path[0][1]) {
      path.pop();                              // drop the repeated start cell
    }
    if (path.length < 12) return null;
    // The last edge (from the last cell back to the first) is the last heading.
    dirs.length = path.length;
    const last = path[path.length - 1];
    const d0 = DIRS.findIndex(q => q[0] === path[0][0] - last[0] && q[1] === path[0][1] - last[1]);
    if (d0 < 0) return null;                   // not a closed cycle
    dirs[path.length - 1] = d0;
    // Rotate the cycle so it starts at the stair foot angle.
    let best = 0, bd = 1e9;
    for (let i = 0; i < path.length; i++) {
      const a = ang(cellX(path[i]), cellZ(path[i]));
      const dd = Math.abs(((a - th0 + Math.PI) % TAU + TAU) % TAU - Math.PI);
      if (dd < bd) { bd = dd; best = i; }
    }
    if (best) {
      const p2 = [], d2 = [];
      for (let i = 0; i < path.length; i++) { p2.push(path[(best + i) % path.length]); d2.push(dirs[(best + i) % path.length]); }
      return { path: p2, dirs: d2 };
    }
    return { path, dirs };
  }

  /* Radial contour builder.  The cell-level left-hand walker above gets
     trapped where a rasterised circle steps inward between samples, so the
     production path is built from radial edge samples connected by a
     bark-hugging weighted path.  This is still block-by-block and follows the
     same bark edge, but it is robust at every concave/convex stair-step. */
  function radialContour() {
    const by = traceBy;
    const maxD = 4;
    const dist = new Map();
    const q = [];
    const key = (u, v) => u + ',' + v;
    for (let v = vMin; v <= vMax; v++) for (let u = uMin; u <= uMax; u++) {
      if (barkAt(u, v, by)) { dist.set(key(u, v), 0); q.push([u, v]); }
    }
    for (let head = 0; head < q.length; head++) {
      const [u, v] = q[head];
      const dv = dist.get(key(u, v));
      if (dv >= maxD) continue;
      for (const [du, dvv] of DIRS) {
        const nu = u + du, nv = v + dvv;
        if (!inHalf(nu, nv) || barkAt(nu, nv, by)) continue;
        const k = key(nu, nv);
        if (!dist.has(k)) { dist.set(k, dv + 1); q.push([nu, nv]); }
      }
    }
    function edgeCellAt(a) {
      let best = null, bestR = -1;
      for (let r = 0.25; r <= R + 12; r += 0.25) {
        const wx = r * Math.cos(a), wz = r * Math.sin(a);
        const u = Math.round((wx - 0.25) / 0.5), v = Math.round((wz - 0.25) / 0.5);
        if (barkAt(u, v, by)) { best = [u, v]; bestR = r; }
      }
      if (!best) return null;
      for (let r = bestR + 0.1; r <= bestR + 3; r += 0.25) {
        const wx = r * Math.cos(a), wz = r * Math.sin(a);
        const u = Math.round((wx - 0.25) / 0.5), v = Math.round((wz - 0.25) / 0.5);
        if (freeAt(u, v, by)) return [u, v];
      }
      return best;
    }
    // Binary heap for the weighted path.
    const heap = [];
    const push = (f, k, c) => { heap.push([f, k, c]); let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0;
      for (;;) { const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    function connect(a, b) {
      if (a[0] === b[0] && a[1] === b[1]) return [];
      const start = key(a[0], a[1]), goal = key(b[0], b[1]);
      const prev = new Map(), cost = new Map([[start, 0]]);
      heap.length = 0; push(0, start, null);
      let found = false;
      while (heap.length) {
        const [f, k, par] = pop();
        if (prev.has(k)) continue;
        prev.set(k, par);
        if (k === goal) { found = true; break; }
        const [u, v] = k.split(',').map(Number);
        for (const [du, dvv] of DIRS) {
          const nu = u + du, nv = v + dvv;
          if (!inHalf(nu, nv) || barkAt(nu, nv, by)) continue;
          const nk = key(nu, nv);
          const d = dist.get(nk);
          if (d == null || d > maxD) continue;
          const w = 1 + 8 * Math.max(0, d - 1);
          const nc = (cost.get(k) || 0) + w;
          if (!cost.has(nk) || nc < cost.get(nk)) { cost.set(nk, nc); push(nc + Math.abs(nu - b[0]) + Math.abs(nv - b[1]), nk, k); }
        }
      }
      if (!found) return null;
      const out = [];
      let cur = goal;
      while (cur != null && cur !== start) { const [u, v] = cur.split(',').map(Number); out.push([u, v]); cur = prev.get(cur); }
      return out.reverse();
    }
    // Sample the bark edge at roughly half-block arc spacing.
    const samples = [];
    const M0 = Math.max(64, Math.round(TAU * (R + SW + 2) / 0.5));
    for (let i = 0; i < M0; i++) {
      const a = th0 + i / M0 * TAU;
      const e = edgeCellAt(a);
      if (e && (!samples.length || e[0] !== samples[samples.length - 1][0] || e[1] !== samples[samples.length - 1][1])) samples.push(e);
    }
    if (samples.length < 8) return null;
    let path = [samples[0]];
    for (let i = 1; i <= samples.length; i++) {
      const b = samples[i % samples.length];
      const seg = connect(path[path.length - 1], b);
      if (!seg) continue;
      for (const c of seg) {
        if (path.length && c[0] === path[path.length - 1][0] && c[1] === path[path.length - 1][1]) continue;
        path.push(c);
      }
    }
    // Remove the repeated start, exact loops, and one-cell spurs.  A 45-degree
    // stair cannot walk into a one-cell notch and back out: the return leg is
    // 4-adjacent to the entry but one block higher.
    const adj = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
    const clean = [];
    for (const c of path) {
      let cut = -1;
      for (let k = clean.length - 1; k >= 0 && k >= clean.length - 10; k--) {
        if (clean[k][0] === c[0] && clean[k][1] === c[1]) { cut = k; break; }
      }
      if (cut < 0) for (let k = clean.length - 2; k >= 0 && k >= clean.length - 10; k--) {
        if (adj(clean[k], c)) { cut = k; break; }
      }
      if (cut >= 0) clean.length = cut + 1;
      if (!clean.length || clean[clean.length - 1][0] !== c[0] || clean[clean.length - 1][1] !== c[1]) clean.push(c);
    }
    path.length = 0; for (const c of clean) path.push(c);
    if (path.length > 1 && path[0][0] === path[path.length - 1][0] && path[0][1] === path[path.length - 1][1]) path.pop();
    if (path.length < 12) return null;
    // Low-pass the contour positions.  The rasterised bark has one-cell
    // right-left teeth; a 2-block-wide ribbon cannot fit those without
    // folding, so remove them at the lane level.
    const rawPath = path.slice();
    for (let pass = 0; pass < 20; pass++) {
      const n = path.length, sm = [];
      for (let i = 0; i < n; i++) {
        let sx = 0, sz = 0;
        for (let k = -4; k <= 4; k++) { const q = path[(i + k + n) % n]; sx += cellX(q); sz += cellZ(q); }
        sx /= 9; sz /= 9;
        let u = Math.round((sx - 0.25) / 0.5), v = Math.round((sz - 0.25) / 0.5);
        let guard = 0;
        while (RG(Math.floor(u / 2), Math.floor(v / 2)) >= 1 && guard++ < 20) {
          const a = ang(cellX([u, v]), cellZ([u, v]));
          u += Math.round(Math.cos(a) * 2); v += Math.round(Math.sin(a) * 2);
        }
        sm.push([u, v]);
      }
      path = sm;
    }
    // Averaging moves samples by more than one half-cell.  Reconnect the
    // smoothed samples with unit steps, otherwise the scheduled lane inherits
    // multi-cell jumps and opens holes in the ribbon.
    let rebuilt = [path[0]];
    let linked = true;
    for (let i = 1; i <= path.length; i++) {
      const b = path[i % path.length];
      const seg = connect(rebuilt[rebuilt.length - 1], b);
      if (!seg) { linked = false; break; }
      for (const c of seg) {
        const last = rebuilt[rebuilt.length - 1];
        if (c[0] !== last[0] || c[1] !== last[1]) rebuilt.push(c);
      }
    }
    if (linked) {
      if (rebuilt.length > 1 && rebuilt[0][0] === rebuilt[rebuilt.length - 1][0] && rebuilt[0][1] === rebuilt[rebuilt.length - 1][1]) rebuilt.pop();
      // Remove exact loops/spurs introduced by the reconnection pass.
      const clean2 = [];
      for (const c of rebuilt) {
        let cut = -1;
        for (let k = clean2.length - 1; k >= 0 && k >= clean2.length - 10; k--) {
          if (clean2[k][0] === c[0] && clean2[k][1] === c[1]) { cut = k; break; }
        }
        if (cut < 0) for (let k = clean2.length - 2; k >= 0 && k >= clean2.length - 10; k--) {
          if (adj(clean2[k], c)) { cut = k; break; }
        }
        if (cut >= 0) clean2.length = cut + 1;
        if (!clean2.length || clean2[clean2.length - 1][0] !== c[0] || clean2[clean2.length - 1][1] !== c[1]) clean2.push(c);
      }
      if (clean2.length >= 12) path = clean2;
    } else {
      path = rawPath;              // never return a non-4-connected lane
    }
    const dirs = [];
    for (let i = 0; i < path.length; i++) {
      const a = path[i], b = path[(i + 1) % path.length];
      const du = b[0] - a[0], dv = b[1] - a[1];
      if (Math.abs(du) + Math.abs(dv) !== 1) return null;
      const d = du === 1 ? 0 : du === -1 ? 2 : dv === 1 ? 1 : 3;
      dirs.push(d);
    }
    return { path, dirs };
  }

  let contour = radialContour();
  if (!contour) {
    contour = traceContour();
  }
  if (!contour) {
    // Radial fallback: walk the outside of the bark circle in half-cells.
    const path = [], dirs = [];
    const steps = Math.max(24, Math.round(TAU * (R + gap + SW + 1) * 2));
    for (let i = 0; i < steps; i++) {
      const a = th0 + i / steps * TAU;
      let best = null, bd = 1e9;
      for (let rr = R + 1; rr <= R + 9; rr += 0.25) {
        const u = Math.round(rr * Math.cos(a) * 2), v = Math.round(rr * Math.sin(a) * 2);
        if (!freeAt(u, v, traceBy)) continue;
        const dd = Math.abs(rr - (R + gap + SW + 1));
        if (dd < bd) { bd = dd; best = [u, v]; }
      }
      if (!best) continue;
      if (path.length) {
        const du = best[0] - path[path.length - 1][0], dv = best[1] - path[path.length - 1][1];
        if (Math.abs(du) + Math.abs(dv) !== 1) continue;
        const di = DIRS.findIndex(q => q[0] === du && q[1] === dv);
        if (di >= 0) dirs.push(di);
      }
      path.push(best);
    }
    if (path.length < 8) { throw new Error('Stair contour could not be traced (fallback short).'); }
    dirs.length = path.length;
    const last = path[path.length - 1];
    const d0 = DIRS.findIndex(q => q[0] === path[0][0] - last[0] && q[1] === path[0][1] - last[1]);
    if (d0 < 0) { warn.push('Stair contour could not be closed.'); return null; }
    dirs[path.length - 1] = d0;
    contour = { path, dirs };
  }
  const C = contour.path, CD = contour.dirs, M = C.length;

  /* ---------- floor heights / stair schedule ---------- */
  const startH2 = 2 * (y0 + 1);
  const floorTopH2 = k => 2 * (y0 + k * S + 1);

  /* Take a base contour cell and move it onto the actual bark edge at height h2.
     The normal points outward (bark is on the left of travel). */
  function snapCell(c, dir, h2, prevShift, prevCell, recent) {
    const n = DIRS[rightOf(dir)];
    const collides = (p, hh) => {
      if (!recent) return false;
      for (const r of recent) {
        if (r.cell[0] === p[0] && r.cell[1] === p[1]) return true;
        if (Math.abs(r.cell[0] - p[0]) + Math.abs(r.cell[1] - p[1]) === 1 && Math.abs(r.h2 - hh) > 1) return true;
      }
      return false;
    };
    // Follow the smoothed contour directly instead of snapping to every
    // rasterised bark tooth.  The base contour already hugs the bark; the
    // height-dependent root flare is added by the radial offset below.
    let best = 0;
    let sh = best;
    if (prevShift != null) sh = Math.max(prevShift - 1, Math.min(prevShift + 1, sh));
    let q = [c[0] + n[0] * sh, c[1] + n[1] * sh];
    // Root flare: push the lane outward near the ground, where the bark is
    // fattest, without following the individual block teeth.
    const flare = Math.max(0, (7 - (stepBlockY(h2) - y0)) / 2.2);
    if (flare > 0.05) q = [q[0] + n[0] * Math.round(flare * 2), q[1] + n[1] * Math.round(flare * 2)];
    if (!freeStep(q[0], q[1], h2)) cuts.add(q[0] + ',' + q[1] + ',' + h2);
    if (!freeStep(q[0], q[1], h2)) {
      // keep the old shift if the clamped one happens to be inside bark
      for (let k = 1; k <= 4; k++) {
        const qq = [c[0] + n[0] * (sh + k), c[1] + n[1] * (sh + k)];
        if (freeStep(qq[0], qq[1], h2)) { q = qq; sh += k; break; }
      }
    }
    // Keep the 2x2 path 4-connected even when the bark edge moves inward or
    // outward by a half-cell between stations.
    if (prevCell) {
      const adj = (p) => Math.abs(p[0] - prevCell[0]) + Math.abs(p[1] - prevCell[1]) === 1;
      if (!adj(q)) {
        const fwd = [prevCell[0] + DIRS[dir][0], prevCell[1] + DIRS[dir][1]];
        const tries = [fwd, [q[0], prevCell[1]], [prevCell[0], q[1]],
          [prevCell[0] + n[0], prevCell[1] + n[1]], [prevCell[0] - n[0], prevCell[1] - n[1]]];
        let pick = null;
        for (const p of tries) if (adj(p) && freeStep(p[0], p[1], h2)) {
          if (!pick || (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < (pick[0] - q[0]) ** 2 + (pick[1] - q[1]) ** 2) pick = p;
        }
        if (pick) q = pick;
      }
    }
    // Never let radial snapping fold the path back onto a recent cell (or
    // 4-adjacent to one at a height difference > 0.5).
    if (collides(q, h2)) {
      let pick = null, bd = 1e9;
      for (let t = -SNAP; t <= SNAP; t++) {
        const qq = [c[0] + n[0] * t, c[1] + n[1] * t];
        if (!freeStep(qq[0], qq[1], h2)) continue;
        if (prevCell && Math.abs(qq[0] - prevCell[0]) + Math.abs(qq[1] - prevCell[1]) !== 1) continue;
        if (collides(qq, h2)) continue;
        const dd = Math.abs(t - sh);
        if (dd < bd) { bd = dd; pick = qq; sh = t; }
      }
      if (pick) q = pick;
    }
    if (collides(q, h2)) {
      // Prefer the unsnapped contour cell: it is definitely on the bark edge
      // and is 4-connected to the base contour, without cutting a 2x2 corner.
      const baseQ = c;
      if ((!barkStep(baseQ[0], baseQ[1], h2) || inHalf(baseQ[0], baseQ[1])) &&
          (!prevCell || Math.abs(baseQ[0] - prevCell[0]) + Math.abs(baseQ[1] - prevCell[1]) === 1) &&
          !collides(baseQ, h2)) {
        if (barkStep(baseQ[0], baseQ[1], h2)) cuts.add(baseQ[0] + ',' + baseQ[1] + ',' + h2);
        q = baseQ; sh = 0;
      }
    }
    if (collides(q, h2) && prevCell) {
      // The normal line is blocked; take any free forward-ish neighbour of the
      // previous cell that does not create a >0.5-block step or a revisit.
      let pick = null, bd = 1e9, pickBark = false;
      for (const [du, dv] of DIRS) {
        const qq = [prevCell[0] + du, prevCell[1] + dv];
        const fwd = du * DIRS[dir][0] + dv * DIRS[dir][1];
        if (fwd < 0) continue;                     // never step backwards
        if (collides(qq, h2)) continue;
        const bark = barkStep(qq[0], qq[1], h2);
        if (!bark && !freeStep(qq[0], qq[1], h2)) continue;
        const dd = (qq[0] - q[0]) ** 2 + (qq[1] - q[1]) ** 2 - fwd * 0.5 + (bark ? 0.25 : 0);
        if (dd < bd) { bd = dd; pick = qq; pickBark = bark; }
      }
      if (pick) {
        if (pickBark) cuts.add(pick[0] + ',' + pick[1] + ',' + h2);
        q = pick;
      }
    }
    // Absolute continuity guard: even if every preference failed, the lane
    // must be a 4-neighbour walk.  Notch one bark half-cell if that is what it
    // takes; a 2x2 stair that jumps is worse than a clean cut.
    if (prevCell && Math.abs(q[0] - prevCell[0]) + Math.abs(q[1] - prevCell[1]) !== 1) {
      let pick = null, bd = 1e9, pickBark = false;
      for (const [du, dv] of DIRS) {
        const qq = [prevCell[0] + du, prevCell[1] + dv];
        if (!inHalf(qq[0], qq[1])) continue;
        const bark = barkStep(qq[0], qq[1], h2);
        if (!bark && !freeStep(qq[0], qq[1], h2)) continue;
        if (collides(qq, h2)) continue;
        const dd = (qq[0] - q[0]) ** 2 + (qq[1] - q[1]) ** 2 + (bark ? 0.25 : 0);
        if (dd < bd) { bd = dd; pick = qq; pickBark = bark; }
      }
      if (pick) {
        if (pickBark) cuts.add(pick[0] + ',' + pick[1] + ',' + h2);
        q = pick;
      }
    }
    return { cell: q, shift: sh };
  }

  /* ---------- plan the whole path, floor by floor ---------- */
  const steps = [];          // { cell, dir, h2, kind, k, abs }
  const floorRec = [];       // { k, mouth, t0 ... assigned later }
  let curAbs = 0, curH2 = startH2, curShift = 0;
  {
    const s0 = snapCell(C[0], CD[0], curH2, 0);
    steps.push({ cell: s0.cell, dir: CD[0], h2: curH2, kind: 'start', k: 0, abs: 0 });
  }
  const BAL_EXTRA = Math.max(4, Math.ceil(4 * Math.max(2, alignOuter || 2)));

  function tryFloor(k, d) {
    const target = floorTopH2(k);
    const rise = target - curH2;
    if (rise < 0) return null;
    // Normal stair geometry: one 0.5-block rise per 1.0 block of run.  Build
    // the tread from two half-cell steps at the same height, then rise on the
    // second one.  This gives full-face contact between treads; a rise on
    // every half-cell leaves only edge contact and reads as a broken ribbon.
    const climb = 2 * rise;
    if (d < climb) return null;
    const balcony = k === alignK;
    const extra = balcony ? BAL_EXTRA : 0;
    const extraAfter = balcony ? extra - Math.floor(extra / 2) : 0;
    const landLast = d + 3 + extraAfter;     // absolute offset of landing end
    const nextOffset = landLast + 1;         // first cell of the next climb

    const tmp = [];
    const recent = steps.slice(-90).map(s => ({ cell: s.cell, h2: s.h2 }));
    let h = curH2, sh = curShift;
    for (let e = 1; e <= d; e++) {
      if (e <= climb && e % 2 === 0) h++;
      const ci = mod(curAbs + e, M);
      const prevCell = tmp.length ? tmp[tmp.length - 1].cell : (steps.length ? steps[steps.length - 1].cell : null);
      const sn = snapCell(C[ci], CD[ci], h, sh, prevCell, recent);
      sh = sn.shift;
      tmp.push({ cell: sn.cell, dir: CD[ci], h2: h, kind: 'stairs', k, abs: curAbs + e });
      recent.push({ cell: sn.cell, h2: h });
      if (recent.length > 90) recent.shift();
    }
    if (h !== target) return null;

    // Flat landing: from the floor-arrival cell through L0+3 (+ balcony extra).
    for (let e = d + 1; e <= landLast; e++) {
      const ci = mod(curAbs + e, M);
      const sn = snapCell(C[ci], CD[ci], target, sh, tmp[tmp.length - 1].cell, recent);
      sh = sn.shift;
      tmp.push({ cell: sn.cell, dir: CD[ci], h2: target, kind: 'land', k, abs: curAbs + e });
      recent.push({ cell: sn.cell, h2: target });
      if (recent.length > 90) recent.shift();
    }
    // The four landing cells L0..L0+3 are the 2-block-wide tunnel mouth.
    // The next rise is immediately after the far jamb.
    const mouthCells = tmp.slice(d - 1, d + 3);
    if (mouthCells.length < 4) return null;
    const cx = mouthCells.reduce((s, q) => s + cellX(q.cell), 0) / 4;
    const cz = mouthCells.reduce((s, q) => s + cellZ(q.cell), 0) / 4;
    const rl = Math.hypot(cx, cz) || 1;
    const door = { cx, cz, nx: -cx / rl, nz: -cz / rl, angle: ang(cx, cz) };

    // First step of the next climb: one half-block above the landing.
    if (k < N) {
      const ci = mod(curAbs + nextOffset, M);
      const h2 = target + 1;
      const sn = snapCell(C[ci], CD[ci], h2, sh, tmp[tmp.length - 1].cell, recent);
      sh = sn.shift;
      tmp.push({ cell: sn.cell, dir: CD[ci], h2, kind: 'stairs', k, abs: curAbs + nextOffset });
      recent.push({ cell: sn.cell, h2 });
      if (recent.length > 90) recent.shift();
    }
    // A scheduled flight must be a single 4-connected lane; otherwise the
    // next candidates/landing cannot bridge it without holes.
    for (let i = 1; i < tmp.length; i++) {
      if (Math.abs(tmp[i].cell[0] - tmp[i - 1].cell[0]) + Math.abs(tmp[i].cell[1] - tmp[i - 1].cell[1]) !== 1) return null;
    }
    return { tmp, d, landLast, nextOffset, target, door, shift: sh, h2: k < N ? target + 1 : target };
  }

  // Choose the nearest tunnel mouth at/after the floor's rise distance.
  for (let k = 1; k <= N; k++) {
    const target = floorTopH2(k);
    const rise = target - curH2;
    const balcony = k === alignK;
    // No distant straight-run mouth: the landing starts exactly at floor
    // arrival, so there is no long flat run to the next tunnel.
    let plan = tryFloor(k, 2 * rise);
    if (!plan) {
      warn.push('No stair tunnel/landing could be placed on floor ' + k + '.');
      // Keep the same 0.5 : 1 stair geometry so the tower remains walkable.
      const d = Math.max(2, 2 * rise);
      let h = curH2;
      const recent = steps.slice(-90).map(s => ({ cell: s.cell, h2: s.h2 }));
      for (let e = 1; e <= d; e++) {
        if (e % 2 === 0 && h < target) h++;
        const ci = mod(curAbs + e, M);
        const sn = snapCell(C[ci], CD[ci], h, curShift, steps[steps.length - 1].cell, recent);
        curShift = sn.shift;
        steps.push({ cell: sn.cell, dir: CD[ci], h2: h, kind: 'stairs', k, abs: curAbs + e });
        recent.push({ cell: sn.cell, h2: h });
        if (recent.length > 90) recent.shift();
      }
      curAbs += d; curH2 = h;
      continue;
    }
    for (const st of plan.tmp) steps.push(st);
    floorRec.push({ k, door: plan.door, d: plan.d, landLast: plan.landLast });
    curAbs += plan.nextOffset;
    curH2 = plan.h2;
    curShift = plan.shift;
  }

  /* Flatten the height around actual path turns.  The climb is re-scheduled
     over the real 4-neighbour headings, so a right-left corner no longer has
     two ends a full block apart. */
  {
    const dirOf = [];
    for (let i = 0; i < steps.length; i++) {
      const a = steps[i].cell, b = steps[i + 1] ? steps[i + 1].cell : a;
      const du = b[0] - a[0], dv = b[1] - a[1];
      dirOf.push(Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 0 : 2) : (dv > 0 ? 1 : 3));
    }
    const turn = new Array(steps.length).fill(false);
    for (let i = 1; i < steps.length; i++) if (dirOf[i] !== dirOf[i - 1]) turn[i] = true;
    const flat = steps.map((_, i) => turn[i] || turn[i - 1] || turn[i - 2] || turn[i + 1] || turn[i + 2]);
    for (let k = 1; k <= N; k++) {
      const l0 = steps.findIndex(s => s.k === k && s.kind === 'land');
      if (l0 < 0) continue;
      let start = 0;
      for (let i = l0 - 1; i >= 0; i--) if (steps[i].kind === 'land') { start = i + 1; break; }
      if (start > l0) continue;
      const startH = steps[start].h2, target = steps[l0].h2;
      const rise = target - startH;
      if (rise <= 0) continue;
      const riseSet = new Set([l0]);
      const pool = [];
      for (let e = start + 1; e < l0; e++) if (!flat[e]) pool.push(e);
      const need = rise - 1;
      if (need > 0) {
        if (pool.length >= need) {
          for (let j = 0; j < need; j++) riseSet.add(pool[Math.floor((j + 0.5) * pool.length / need)]);
        } else {
          for (const e of pool) riseSet.add(e);
          for (let e = start + 1; e < l0 && riseSet.size < rise; e++) riseSet.add(e);
        }
      }
      let h = startH;
      for (let e = start + 1; e <= l0; e++) {
        if (riseSet.has(e)) h++;
        steps[e].h2 = h;
      }
    }
  }

  /* Recompute each station's heading from the actual (possibly snapped)
     4-connected cells.  The band strips must use this, not the base contour
     heading, or a shifted station can paint over the path at a turn. */
  for (let i = 0; i < steps.length; i++) {
    const a = steps[i].cell;
    let d = -1;
    if (i + 1 < steps.length) {
      const b = steps[i + 1].cell;
      d = DIRS.findIndex(q => q[0] === b[0] - a[0] && q[1] === b[1] - a[1]);
    }
    if (d < 0 && i > 0) {
      const b = steps[i - 1].cell;
      d = DIRS.findIndex(q => q[0] === a[0] - b[0] && q[1] === a[1] - b[1]);
    }
    if (d >= 0) steps[i].dir = d;
  }

  /* ---------- assign the monotone path coordinate t ---------- */
  function wrapPi(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  let tPrev = 0, aPrev = ang(cellX(steps[0].cell), cellZ(steps[0].cell));
  steps[0].t = 0;
  for (let i = 1; i < steps.length; i++) {
    const a = ang(cellX(steps[i].cell), cellZ(steps[i].cell));
    let da = wrapPi(a - aPrev);
    // Strictly increasing so generate_v2's t-sort always sees the last step
    // before a balcony pause, even on a pure radial/axial station.
    da = Math.max(1e-6, da);
    tPrev += da; aPrev = a;
    steps[i].t = tPrev;
  }

  /* ---------- ramp segments / public helpers ---------- */
  const rampSegs = [];
  const byFloor = new Map();
  for (const f of floorRec) byFloor.set(f.k, f);

  /* Attach the actual steps to each floor record, now that t exists. */
  for (const f of floorRec) {
    const land = steps.filter(s => s.k === f.k && s.kind === 'land');
    f.l0Step = land[0] || null;
    f.landEndStep = land[land.length - 1] || null;
  }
  for (let k = 1; k <= N; k++) {
    const f = byFloor.get(k);
    if (!f || !f.l0Step || !f.landEndStep) continue;
    const target = floorTopH2(k), ys = y0 + k * S;
    const prevF = byFloor.get(k - 1);
    let startStep = steps[0];
    if (k > 1 && prevF && prevF.landEndStep) {
      const at = steps.indexOf(prevF.landEndStep);
      if (at >= 0 && steps[at + 1]) startStep = steps[at + 1];
    }
    const tStart = (k > 1 && prevF && prevF.landEndStep) ? prevF.landEndStep.t : startStep.t;
    rampSegs.push({ type: 'climb', k, t0: tStart, t1: f.l0Step.t, h0: (startStep.h2 / 2) - 1, h1: (target / 2) - 1 });
    rampSegs.push({ type: 'land', k, t0: f.l0Step.t, t1: f.landEndStep.t, h0: (target / 2) - 1, h1: (target / 2) - 1, ys });
  }
  if (!rampSegs.length) {
    rampSegs.push({ type: 'climb', k: 1, t0: 0, t1: Math.max(0.001, tPrev), h0: (startH2 / 2) - 1, h1: (floorTopH2(1) / 2) - 1 });
  }
  rampSegs.end = Math.max(tPrev, rampSegs[rampSegs.length - 1].t1);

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

  /* door data from the committed landing mouth */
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

  /* ---------- radius helpers used by balconies / catwalks / risers ---------- */
  function barkInnerRgAt(a, by) {
    let bestR = -1;
    for (let r = 0.5; r <= R + 12; r += 0.25) {
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      if (RG(bx, bz) === 0 || (RG(bx, bz) < 0 && -RG(bx, bz) <= bumpR(ang(bx, bz), by))) bestR = r;
    }
    if (bestR < 0) return -1;
    for (let k = 0; k < 8; k++) {
      const r = bestR + 0.5 + k * 0.5;
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      if (!(RG(bx, bz) === 0 || (RG(bx, bz) < 0 && -RG(bx, bz) <= bumpR(ang(bx, bz), by)))) return RG(bx, bz);
    }
    return RG(Math.round((bestR + 1) * Math.cos(a)), Math.round((bestR + 1) * Math.sin(a)));
  }
  // `y` is a surface top; the bark beside that tread lives in block y-1.
  const rampInnerRg = (a, y) => barkInnerRgAt(a, Math.floor(y) - 1);
  // On the grand-balcony floor, leave the bark-adjacent half-cell ring free:
  // generate_v2's catwalk keeps its inner-gap ring there (the stair itself
  // occupies the next ring outward).
  const rampRg = (a, y) => {
    const rg = rampInnerRg(a, y);
    return (alignK > 0 && Math.floor(y) - 1 === y0 + alignK * S) ? rg - 1 : rg;
  };
  const rampInnerR = (a, y) => R - rampInnerRg(a, y);
  const outerRawR = (a, y) => rampInnerR(a, y) + SW + 0.5;
  const envelopeR = (a, y) => outerRawR(a, y);

  /* ---------- tunnel reservations / carve data ---------- */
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

  /* ---------- 2x2 walkable surface ----------
     Extrude the ribbon from the lane (inner edge) outward, add a miter patch
     at every turn, then resolve >0.5-block corner steps by *adjusting* the
     offending width cell.  A cell is only deleted if the same plan column
     already has another tread within half a block, so trimming can no longer
     punch a hole through the ribbon. */
  const surface = new Map();       // "u,v,h2" -> { u,v,h2, src }
  const planH2 = new Map();        // "u,v" -> Set(h2)
  const headroom = new Set();      // full blocks to clear above cut bark teeth
  function addSurface(u, v, h2, src, force, fill) {
    if (!freeStep(u, v, h2)) return false;
    const pk = u + ',' + v;
    let hs = planH2.get(pk);
    if (!hs) { hs = new Set(); planH2.set(pk, hs); }
    if (!force) for (const h of hs) if (Math.abs(h - h2) <= 1) return false;
    const k = pk + ',' + h2;
    if (!surface.has(k)) surface.set(k, { u, v, h2, src, k: steps[src] ? steps[src].k : -1, fill: !!fill });
    hs.add(h2);
    return true;
  }
  const IN = Math.max(BW * 2, 8);  // fill inward to the real bark (half-cells)
  const addStrip = (cell, dir, h2, src) => {
    const n = DIRS[rightOf(dir)];
    const by = stepBlockY(h2);
    // Fill the gap between the smoothed lane and the real bark.
    for (let t = -1; t >= -IN; t--) {
      const u = cell[0] + n[0] * t, v = cell[1] + n[1] * t;
      if (!inHalf(u, v)) break;
      if (barkStep(u, v, h2)) break;          // reached the bark face
      if (!freeStep(u, v, h2)) break;
      addSurface(u, v, h2, src, false, true);
      for (const e of surface.values()) if (e.u === u && e.v === v) e.fill = true;
    }
    // Nominal ribbon outward.  Bark teeth that intrude into it are cut; the
    // cleared block also gets enough headroom for a player.
    for (let t = 0; t < BW; t++) {
      const u = cell[0] + n[0] * t, v = cell[1] + n[1] * t;
      if (!inHalf(u, v)) break;
      if (barkStep(u, v, h2)) {
        cuts.add(u + ',' + v + ',' + h2);
        for (let dy = 1; dy <= 3; dy++) headroom.add(Math.floor(u / 2) + ',' + (by + dy) + ',' + Math.floor(v / 2));
      }
      if (!freeStep(u, v, h2)) break;
      addSurface(u, v, h2, src, true, false);
    }
  };
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    // The lane itself may have been snapped into one bark tooth; it is the
    // one place we must cut rather than drop a tread.
    if (barkStep(st.cell[0], st.cell[1], st.h2)) cuts.add(st.cell[0] + ',' + st.cell[1] + ',' + st.h2);
    addSurface(st.cell[0], st.cell[1], st.h2, i, true);
  }
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    addStrip(st.cell, st.dir, st.h2, i);
    if (i === 0) continue;
    const prev = steps[i - 1];
    const din = DIRS.findIndex(q => q[0] === st.cell[0] - prev.cell[0] && q[1] === st.cell[1] - prev.cell[1]);
    if (din < 0 || din === st.dir) continue;
    const nin = DIRS[rightOf(din)], nout = DIRS[rightOf(st.dir)];
    for (let a = 0; a < BW; a++) for (let b = 0; b < BW; b++) {
      const u = st.cell[0] + nin[0] * a + nout[0] * b;
      const v = st.cell[1] + nin[1] * a + nout[1] * b;
      if (freeStep(u, v, st.h2)) addSurface(u, v, st.h2, i);
    }
  }

  /* ---------- convert the surface to full blocks with micro masks ---------- */
  const stairCol = new Map();
  const stairTopSet = new Set(), stairUnderSet = new Set();
  const blockMasks = new Map();
  const planLayers = new Map();    // "u,v" -> surface entries at any height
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
    const pk = c.u + ',' + c.v;
    let pl = planLayers.get(pk);
    if (!pl) { pl = []; planLayers.set(pk, pl); }
    pl.push(c);
    microCount++;
  }

  /* ---------- coverage / bark-contact checks (validator additions) ---------- */
  const planHeights = new Map();
  for (const c of surface.values()) {
    const k = c.u + ',' + c.v;
    let a = planHeights.get(k); if (!a) { a = []; planHeights.set(k, a); }
    a.push(c.h2);
  }
  let holes = 0, farBark = 0;
  const holeSteps = [], farSteps = [];
  for (const st of steps) {
    const n = DIRS[rightOf(st.dir)];
    for (let t = 0; t < BW; t++) {
      const u = st.cell[0] + n[0] * t, v = st.cell[1] + n[1] * t;
      if (!freeStep(u, v, st.h2)) break;
      const hs = planHeights.get(u + ',' + v);
      if (!hs || !hs.some(h2 => Math.abs(h2 - st.h2) <= 1)) {
        holes++;
        if (holeSteps.length < 200) holeSteps.push({ p: [cellX(st.cell), st.h2 / 2, cellZ(st.cell)],
          c: [cellX([u, v]), st.h2 / 2, cellZ([u, v])] });
      }
    }
    let barkDist = 99;
    for (let du = -4; du <= 4; du++) for (let dv = -4; dv <= 4; dv++) {
      if (!barkStep(st.cell[0] + du, st.cell[1] + dv, st.h2)) continue;
      barkDist = Math.min(barkDist, Math.abs(du) + Math.abs(dv));
    }
    if (barkDist > 3) {
      farBark++;
      if (farSteps.length < 200) farSteps.push({ p: [cellX(st.cell), st.h2 / 2, cellZ(st.cell)],
        c: [cellX(st.cell), st.h2 / 2, cellZ(st.cell)] });
    }
  }

  /* ---------- validation stats (local to one flight) ---------- */
  let maxStep = 0, violations = 0, transMax = 0, transViolations = 0;
  const badSteps = [];
  violations += holes;
  badSteps.push(...holeSteps, ...farSteps);
  // Path itself must never exceed half a block between consecutive treads.
  for (let i = 1; i < steps.length; i++) {
    const dH = Math.abs(steps[i].h2 - steps[i - 1].h2) / 2;
    if (dH > maxStep) maxStep = dH;
    if (dH > 0.5001) {
      violations++;
      if (badSteps.length < 200) badSteps.push({ p: [cellX(steps[i - 1].cell), steps[i - 1].h2 / 2, cellZ(steps[i - 1].cell)],
        c: [cellX(steps[i].cell), steps[i].h2 / 2, cellZ(steps[i].cell)] });
    }
  }
  // Neighbouring ribbon cells, but only entries from the same flight/local
  // station window; upper and lower flights are allowed to stack in plan.
  for (const pl of planLayers.values()) for (const c of pl) {
    for (const [du, dv] of DIRS) {
      const other = planLayers.get((c.u + du) + ',' + (c.v + dv));
      if (!other) continue;
      for (const n of other) {
        if (Math.abs(n.src - c.src) > BW + 6) continue;
        if (Math.abs(n.h2 - c.h2) > 4) continue;       // different storey
        if (c.fill || n.fill) continue;                 // bark-fill patch
        if (c.k !== n.k && Math.abs(n.h2 - c.h2) > 2) continue; // different flight
        const dH = Math.abs(n.h2 - c.h2) / 2;
        if (dH > maxStep) maxStep = dH;
        if (dH > transMax) transMax = dH;
        if (dH > 1.0001) {
          transViolations++;
          if (badSteps.length < 200) badSteps.push({ p: [cellX([c.u, c.v]), c.h2 / 2, cellZ([c.u, c.v])],
            c: [cellX([n.u, n.v]), n.h2 / 2, cellZ([n.u, n.v])] });
        }
      }
    }
  }
  if (transMax < maxStep) transMax = maxStep;

  /* ---------- build ---------- */
  let built = false;
  function build() {
    if (built) {
      return {
        stairPath: makePath(), stairCol, stairTopSet, stairUnderSet,
        stairSteps: steps.length, microCount, cappedRises: 0,
        maxStep, violations, transMax, transViolations, sameHeightStairs: 0,
        debug: debugData
      };
    }
    built = true;
    if (!doorCells) prepareDoors();
    // Clear tunnel/headroom first, then lay the stair surface last: a cut bark
    // tooth at a right-left turn must not erase a tread on the flight above.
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
    return {
      stairPath: makePath(), stairCol, stairTopSet, stairUnderSet,
      stairSteps: steps.length, microCount, cappedRises: 0,
      maxStep, violations, transMax, transViolations, sameHeightStairs: 0,
      debug: debugData
    };
  }

  function makePath() {
    return steps.map(st => {
      const top = st.h2 / 2;
      return {
        x: cellX(st.cell), z: cellZ(st.cell), t: st.t,
        phi: Math.atan2(DIRS[st.dir][1], DIRS[st.dir][0]),
        lane: 0, Y: stepBlockY(st.h2), H2: st.h2,
        land: st.kind === 'land', type: st.kind === 'land' ? 'land' : 'stairs',
        meta: 0, top
      };
    });
  }

  function debugData() {
    const inner = [], outer = [];
    for (let i = 0; i < steps.length; i += Math.max(1, Math.floor(steps.length / 260))) {
      const st = steps[i];
      inner.push([cellX(st.cell), st.h2 / 2, cellZ(st.cell)]);
      const n = DIRS[rightOf(st.dir)];
      const e = [st.cell[0] + n[0] * (BW - 1), st.cell[1] + n[1] * (BW - 1)];
      outer.push([cellX(e[0]), st.h2 / 2, cellZ(e[1])]);
    }
    const micro = [];
    for (const [bk, mask] of blockMasks) {
      const [x, y, z] = bk.split(',').map(Number);
      micro.push([x, y, z, 0, mask]);
    }
    const widths = steps.map((_, i) => { let n = 0; for (const e of surface.values()) if (e.src === i) n++; return n; });
    return { rawOuter: outer, smoothOuter: outer, inner, micro, badSteps, holes, farBark, doors, path: makePath(), widths };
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
