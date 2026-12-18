/* stair_generator.js — exterior stair subsystem for the Magic Tree Tower.
 *
 * Continuous swept ribbon rewrite (2026-12-12):
 * Builds the walkable surface in the 2x2 half-cell world directly from a
 * continuous parametric helix ribbon around a smoothed bark radius profile,
 * instead of extruding a 4-neighbour grid walk.
 *
 * Rules:
 * - 45-degree stair: +1 half-step (0.5 block rise) per 0.5 block of arc run.
 * - Corner-only contact between consecutive 0.5 microcubes is intentional.
 * - Constant 2*SW half-cell ribbon width around the bark, filling inward
 *   recesses to the real bark. Excess noise-bark bump teeth may be trimmed
 *   with 3 blocks of headroom anywhere; structural RG0 wall may be cut only
 *   in the tunnel-approach zone and only up to the bore top (outside it the
 *   tread merges into the bark tooth block instead of excavating the wall).
 * - At each floor: reach floor level, flat tangent landing (2x2 plan mouth),
 *   bore 2x2x2 tunnel with solid floor to interior (RG >= 3), next rise immediately
 *   after the tunnel mouth.
 * - Grand balcony: arrive on a straight edge, pause across the deck without
 *   emitting a thin microplank through the metal deck, restart on the far side.
 */
(function (root) {
'use strict';
const T = root.TowerGen;
if (!T) return;
const TAU = Math.PI * 2;
const ang = (x, z) => { let a = Math.atan2(z, x); return a < 0 ? a + TAU : a; };
const mod = (n, m) => ((n % m) + m) % m;

function create(ctx) {
  const { P, R, S, N, SW, half, W: VW, H, L, I, y0, yRoof, th0, ph, AMP,
    alignK, alignOuter, bumpF, reserved, rkey, RG, ray, nearestCell, N8,
    set, air, protect, vox, met, warn } = ctx;

  const gap = Math.max(0, Math.min(3, P.stairGap | 0));
  const BW = Math.max(2, (Math.max(1, SW | 0)) * 2); // ribbon width in half-cells (4 for SW=2)
  const BW_BLOCKS = BW * 0.5;
  const uMin = -2 * half, uMax = 2 * half + 1;
  const vMin = uMin, vMax = uMax;
  const inHalf = (u, v) => u >= uMin && u <= uMax && v >= vMin && v <= vMax;
  const cellX = u => u * 0.5 + 0.25;
  const cellZ = v => v * 0.5 + 0.25;
  const stepBlockY = h2 => Math.floor((h2 - 1) / 2);
  const bumpR = (a, y) => Math.round(bumpF(a, y));

  function barkAt(u, v, by) {
    const bx = Math.floor(u / 2), bz = Math.floor(v / 2);
    const rg = RG(bx, bz);
    if (rg >= 0) return true;
    return -rg <= bumpR(ang(bx, bz), by);
  }
  const barkStep = (u, v, h2) => barkAt(u, v, stepBlockY(h2));
  const cuts = new Set();
  const headroom = new Set();

  // --- 1. Smooth bark radius profile rIn(theta, by) ------------------------
  const A_N = 512;
  const baseRingR = new Float64Array(A_N);
  for (let i = 0; i < A_N; i++) {
    const a = i / A_N * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    let rEdge = R;
    for (let r = 0.5; r <= R + 6; r += 0.125) {
      const bx = Math.round(r * ca), bz = Math.round(r * sa);
      if (RG(bx, bz) >= 0) rEdge = r;
    }
    baseRingR[i] = rEdge + 0.5; // outer face of RG=0 block
  }
  const smoothRingR = new Float64Array(A_N);
  const WIN = Math.round(A_N / 48);
  for (let i = 0; i < A_N; i++) {
    let s = 0, wSum = 0;
    for (let k = -WIN; k <= WIN; k++) {
      const w = WIN + 1 - Math.abs(k);
      s += baseRingR[mod(i + k, A_N)] * w;
      wSum += w;
    }
    smoothRingR[i] = s / wSum;
  }

  function smoothBarkR(a, by) {
    const normA = ((a % TAU) + TAU) % TAU;
    const ai = normA / TAU * A_N;
    const i0 = Math.floor(ai) % A_N, i1 = (i0 + 1) % A_N, f = ai - Math.floor(ai);
    const r0 = smoothRingR[i0] * (1 - f) + smoothRingR[i1] * f;
    const b = 0.25 * bumpF(a - 0.05, by) + 0.5 * bumpF(a, by) + 0.25 * bumpF(a + 0.05, by);
    return r0 + b;
  }


  // Actual bark-face outer radius along a ray (RG0 ring + bump teeth at by).
  // Excess-bark policy (seed-2929 defect G): the station inner radius follows
  // this LOCAL face (turning more sharply with the contour, outer lane at
  // face+2 blocks so the stair reads slightly enlarged in turns) instead of
  // cutting the face to a smoothed circle. The follow amount is clamped to
  // [-0.75, +1.0] blocks around the smoothed radius: a tooth protruding well
  // beyond that clamp is genuinely irregular and is handled last-resort by
  // the bump/RG0 cutting rules in addSurface (with 3-block headroom), while
  // a deep recess is jointed by the clamp plus the extended inward fill.
  function faceOuterAt(a, by) {
    let best = 0;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0.5; r <= R + 8; r += 0.125) {
      const bx = Math.round(r * ca), bz = Math.round(r * sa);
      const rg = RG(bx, bz);
      if (rg === 0 || (rg < 0 && -rg <= bumpR(ang(bx, bz), by))) best = r;
    }
    return best + 0.5;
  }
  function rInnerAt(a, by) {
    const sm = smoothBarkR(a, by) + gap;
    const d = Math.max(-0.75, Math.min(1.0, (faceOuterAt(a, by) - 0.25 + gap) - sm));
    return sm + d;
  }
  function rCenterAt(a, by) {
    return rInnerAt(a, by) + BW_BLOCKS * 0.5;
  }

  // --- 2. Continuous Helix Schedule & Stations -----------------------------
  // Ground walking surface is the top of the mesa block at y0-1 (MC top = y0,
  // see generate_v2: y0 = first layer above mesa top). First tread is exactly
  // one half-step above it; there is no initial flat platform station.
  const startH2 = 2 * y0 + 1;
  const floorTopH2 = k => 2 * (y0 + k * S + 1);

  const stations = [];
  const floorRec = [];

  let theta = th0;
  let tAccum = 0;

  let lastStationRIn = null;
  function makeStation(th, tVal, h2, kind, k, skipSurface) {
    const by = stepBlockY(h2);
    let rIn = rInnerAt(th, by);
    // Rate-limit the face-follow along the track: the ray-based local face
    // steps a whole cell at voxel corners (notably the bottom flare cone),
    // which would slew the centre >1 block in one station. 0.7 blocks/station
    // spreads such a step over ~2 stations without lagging genuine contour.
    if (lastStationRIn != null) {
      rIn = Math.max(lastStationRIn - 0.7, Math.min(lastStationRIn + 0.7, rIn));
    }
    lastStationRIn = rIn;
    const rC = rIn + BW_BLOCKS * 0.5;
    const ca = Math.cos(th), sa = Math.sin(th);
    const cx = rC * ca, cz = rC * sa;
    const u = Math.round((cx - 0.25) / 0.5);
    const v = Math.round((cz - 0.25) / 0.5);
    const st = {
      idx: stations.length,
      theta: th,
      t: tVal,
      rIn,
      rC,
      cx,
      cz,
      tx: -sa,
      tz: ca,
      nx: ca,
      nz: sa,
      h2,
      kind,
      k,
      skipSurface: !!skipSurface,
      cell: [u, v]
    };
    stations.push(st);
    return st;
  }

  function advanceStation(h2, kind, k, skipSurface) {
    const by = stepBlockY(h2);
    const rC = rCenterAt(theta, by);
    const dTheta = 0.5 / Math.max(4, rC);
    theta += dTheta;
    tAccum += dTheta;
    return makeStation(theta, tAccum, h2, kind, k, skipSurface);
  }

  // Initial station at ground floor top
  makeStation(theta, tAccum, startH2, 'start', 0, false);

  let h2 = startH2;
  for (let k = 1; k <= N; k++) {
    const target = floorTopH2(k);
    while (h2 < target) {
      h2 += 1;
      advanceStation(h2, 'stairs', k, false);
    }

    if (k === alignK) {
      // Grand balcony floor:
      // Arrive at floor level on a straight edge (`arrivalPad`), pause across
      // the full width of the metal balcony deck (`skipSurface: true`), and
      // place a flush departure landing pad on the far side before rising.
      const arrivalSt = stations[stations.length - 1];
      arrivalSt.kind = 'land';
      const arrivalPad = [arrivalSt];
      while (arrivalPad.length < 3) {
        arrivalPad.push(advanceStation(target, 'land', k, false));
      }
      // Span the metal deck between the arrival and departure landing pads
      const deckSpanHalfCells = Math.max(4, Math.round((alignOuter * 2 - 1.2) * 2));
      const deckStations = [];
      for (let s = 0; s < deckSpanHalfCells; s++) {
        deckStations.push(advanceStation(target, 'land', k, true));
      }
      const departPad = [];
      for (let s = 0; s < 3; s++) {
        departPad.push(advanceStation(target, 'land', k, false));
      }
      // Deck-span stations lie on the straight chord between the arrival and
      // departure pads (the balcony edge is straight), not on the helix
      // circle: equal ~0.5-block steps along the chord keep consecutive
      // station cells 8-adjacent (surface-graph continuity across the deck)
      // and put the door centre mid-chord.
      {
        const arrC = arrivalPad[arrivalPad.length - 1];
        const depC = departPad[0];
        deckStations.forEach((st, s) => {
          const f = (s + 1) / (deckStations.length + 1);
          st.cx = arrC.cx + (depC.cx - arrC.cx) * f;
          st.cz = arrC.cz + (depC.cz - arrC.cz) * f;
          const rr = Math.hypot(st.cx, st.cz) || 1;
          st.rC = rr;
          st.rIn = rr - BW_BLOCKS;
          st.nx = st.cx / rr; st.nz = st.cz / rr;
          st.tx = -st.nz; st.tz = st.nx;
          st.cell = [Math.round((st.cx - 0.25) / 0.5), Math.round((st.cz - 0.25) / 0.5)];
        });
      }
      const allLand = [...arrivalPad, ...deckStations, ...departPad];
      const midSt = allLand[Math.floor(allLand.length / 2)];
      const cxm = midSt.cx, czm = midSt.cz;
      const rl = Math.hypot(cxm, czm) || 1;
      // Keep l0Step and landEndStep one station inward from the deck edges so
      // generate_v2's `t < tAlign` and `t > tEnd` pick the non-skipped arrival
      // and departure landing pads right at the straight deck edges!
      const l0Step = deckStations.length >= 2 ? deckStations[1] : (deckStations[0] || arrivalPad[arrivalPad.length - 1]);
      const landEndStep = deckStations.length >= 2 ? deckStations[deckStations.length - 2] : (deckStations[deckStations.length - 1] || departPad[0]);
      floorRec.push({
        k,
        door: { cx: cxm, cz: czm, nx: -cxm / rl, nz: -czm / rl, angle: ang(cxm, czm) },
        l0Step,
        landEndStep,
        mouthStations: allLand
      });
    } else {
      // Normal floor: 4 half-cells (2 blocks) flat landing mouth starting at arrival
      const arrivalSt = stations[stations.length - 1];
      arrivalSt.kind = 'land';
      const mouthStations = [arrivalSt];
      while (mouthStations.length < 4) {
        mouthStations.push(advanceStation(target, 'land', k, false));
      }
      const cxm = mouthStations.reduce((s, q) => s + q.cx, 0) / mouthStations.length;
      const czm = mouthStations.reduce((s, q) => s + q.cz, 0) / mouthStations.length;
      const rl = Math.hypot(cxm, czm) || 1;
      floorRec.push({
        k,
        door: { cx: cxm, cz: czm, nx: -cxm / rl, nz: -czm / rl, angle: ang(cxm, czm) },
        l0Step: mouthStations[0],
        landEndStep: mouthStations[mouthStations.length - 1],
        mouthStations
      });
    }
  }

  // --- Tunnel-approach zone for structural (RG=0) bark cutting -----------
  // Door-square footprint ONLY (2x2 squares marched inward to RG>=3, as in
  // doorSquares below; tangential dilation removed 2026-12-12, seed-2929
  // defects B/C). Only inside this zone (and only for tread blocks near that
  // floor) may the structural RG0 wall be headroom-cut; the solid doorFloor
  // behind it keeps the cut from becoming a see-through hole. Any residual
  // non-bore RG0 headroom cell is re-patched with bark in build step 5.
  // Excess noise-bark bump cells (RG<0 beyond the RG0 face) may be trimmed
  // anywhere along the stair (last-resort policy, see addSurface).
  const approachByPlan = new Map(); // "bx,bz" -> Set(ys)
  for (const f of floorRec) {
    const dr = f.door, ys = y0 + f.k * S;
    const rStart = Math.hypot(dr.cx, dr.cz) - BW_BLOCKS * 0.6;
    const sx = -dr.nx * rStart, sz = -dr.nz * rStart;
    const addAppr = (x, z) => {
      const k = x + ',' + z;
      let s = approachByPlan.get(k);
      if (!s) { s = new Set(); approachByPlan.set(k, s); }
      s.add(ys);
    };
    for (let q = 0; q <= 16; q += 0.5) {
      const px = sx + dr.nx * q, pz = sz + dr.nz * q;
      const x0 = Math.round(px - 0.5), z0 = Math.round(pz - 0.5);
      const sq = [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]];
      // Tightened 2026-12-12 (seed 2929 defects B/C): NO tangential dilation.
      // The authorised RG0 cutting area is exactly the door-square footprint
      // (the same squares that become the bore floor), so a cut can never open
      // beside the bore where no tunnel floor backs it.
      for (const [x, z] of sq) addAppr(x, z);
      if (sq.every(([x, z]) => RG(x, z) >= 3)) break;
    }
  }
  function approachFloorYs(bx, bz, by) {
    const s = approachByPlan.get(bx + ',' + bz);
    if (!s) return null;
    for (const ys of s) if (by >= ys - 1 && by <= ys + 1) return ys;
    return null;
  }
  // --- 3. Rasterize the Continuous Swept Ribbon ----------------------------
  const surface = new Map();       // "u,v,h2" -> { u, v, h2, src, k }
  const planH2 = new Map();        // "u,v" -> Set(h2)
  const planLayers = new Map();    // "u,v" -> Array(entry)

  function addSurface(u, v, h2, src, isInwardFill, forceStrip) {
    if (!inHalf(u, v)) return false;
    const by = stepBlockY(h2);
    const bx = Math.floor(u / 2), bz = Math.floor(v / 2);
    if (RG(bx, bz) >= 1) return false;
    if (barkStep(u, v, h2)) {
      if (isInwardFill) return false;
      const rgC = RG(bx, bz);
      const isExcessBump = rgC < 0 && -rgC <= bumpR(ang(bx, bz), by);
      const apprYs = rgC === 0 ? approachFloorYs(bx, bz, by) : null;
      if (isExcessBump) {
        cuts.add(u + ',' + v + ',' + h2);
        for (let dy = 1; dy <= 3; dy++) {
          headroom.add(bx + ',' + (by + dy) + ',' + bz);
        }
      } else if (apprYs !== null) {
        // Structural cut only up to the tunnel bore top (ys+2): never notch
        // the lintel block above the bore.
        cuts.add(u + ',' + v + ',' + h2);
        for (let dy = 1; dy <= 2; dy++) {
          if (by + dy <= apprYs + 2) headroom.add(bx + ',' + (by + dy) + ',' + bz);
        }
      }
      // Structural RG0 outside the tunnel approach: merge into the tread
      // block itself (walking on the bark tooth at tread level) and do NOT
      // excavate 3 blocks of headroom into the wall above it.
    }
    const pk = u + ',' + v;
    let hs = planH2.get(pk);
    if (!hs) { hs = new Set(); planH2.set(pk, hs); }
    for (const h of hs) {
      if (Math.abs(h - h2) <= 1) return false;
    }
    // Prevent transverse cliffs (> 1 half-step) on non-strip fill cells
    if (!forceStrip) {
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const npl = planLayers.get((u + du) + ',' + (v + dv));
        if (!npl) continue;
        for (const ne of npl) {
          if (Math.abs(ne.src - src) <= 8 && Math.abs(ne.h2 - h2) > 1 && Math.abs(ne.h2 - h2) <= 6) {
            return false;
          }
        }
      }
    }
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

  // Nearest-station partition along the track (parametric sweep): collect
  // candidate half-cells per station from the bounding-box slice, the radial
  // strip and the inward fill, then assign each plan cell (per turn) to the
  // candidate station minimising |along-track offset| of the cell centre.
  // The winner's h2 becomes the tread height exactly -- no first-wins
  // displacement by a neighbouring station, so a fixed lane advances by the
  // station schedule (+1 half-step per climb station, 0 on landings).
  const candByPlan = new Map(); // "u,v" -> [{u,v,src,along}]
  function addCandidate(u, v, src, along, bias) {
    if (!inHalf(u, v)) return;
    if (RG(Math.floor(u / 2), Math.floor(v / 2)) >= 1) return;
    const pk = u + ',' + v;
    let arr = candByPlan.get(pk);
    if (!arr) { arr = []; candByPlan.set(pk, arr); }
    arr.push({ u, v, src, along, bias: bias || 0 });
  }
  function alongOf(u, v, st) {
    return (cellX(u) - st.cx) * st.tx + (cellZ(v) - st.cz) * st.tz;
  }

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (st.skipSurface) continue;
    addCandidate(st.cell[0], st.cell[1], i, alongOf(st.cell[0], st.cell[1], st));

    const rMinSearch = Math.max(1, st.rIn - 2.0);
    const rMaxSearch = st.rIn + BW_BLOCKS + 1.0;
    const pad = Math.ceil((BW_BLOCKS + 2.5) * 2);
    const u0 = st.cell[0] - pad, u1 = st.cell[0] + pad;
    const v0 = st.cell[1] - pad, v1 = st.cell[1] + pad;

    const alongLimit = (st.kind === 'land') ? 0.60 : 0.55;

    for (let v = v0; v <= v1; v++) {
      for (let u = u0; u <= u1; u++) {
        const wx = cellX(u), wz = cellZ(v);
        const dx = wx - st.cx, dz = wz - st.cz;
        const along = dx * st.tx + dz * st.tz;
        if (Math.abs(along) > alongLimit) continue;
        // Bottom foot (seed-2929 defect A): station 0 has no predecessor to
        // partition cells behind it, so its slice alone made a ~1.6-block flat
        // pad at the first tread height. Clamp the behind-start slice to half
        // a station spacing; the foot is then a single half-step tread.
        if (i === 0 && along < -0.26) continue;
        const r = Math.hypot(wx, wz);
        if (r < rMinSearch || r > rMaxSearch) continue;
        // Use the station's own inner radius so the step width is uniform 4 half-cells
        const localRIn = st.rIn;
        const localROut = localRIn + BW_BLOCKS;
        if (r >= localRIn - 0.12 && r <= localROut + 0.12) {
          addCandidate(u, v, i, along);
        }
      }
    }

    // Inward fill: step radially inward from the inner edge of the ribbon (`st.rIn`)
    // toward the trunk in half-cell increments, stopping immediately as soon as a
    // bark cell is hit.
    for (const alongOff of [-0.4, -0.2, 0, 0.2, 0.4]) {
      const sx = (st.rIn) * st.nx + alongOff * st.tx;
      const sz = (st.rIn) * st.nz + alongOff * st.tz;
      for (let stepIn = 1; stepIn <= 8; stepIn++) {
        const wx = sx - st.nx * (stepIn * 0.35);
        const wz = sz - st.nz * (stepIn * 0.35);
        const u = Math.round((wx - 0.25) / 0.5);
        const v = Math.round((wz - 0.25) / 0.5);
        if (barkStep(u, v, st.h2) || RG(Math.floor(u / 2), Math.floor(v / 2)) >= 0) break;
        addCandidate(u, v, i, alongOf(u, v, st));
      }
    }

    // Radial strip of BW half-cells through the station centre (candidate;
    // the partition below decides its owning station).
    const baseWx = cellX(st.cell[0]) - st.nx * (BW - 1) * 0.25;
    const baseWz = cellZ(st.cell[1]) - st.nz * (BW - 1) * 0.25;
    for (let t = 0; t < BW; t++) {
      const wx = baseWx + st.nx * t * 0.5;
      const wz = baseWz + st.nz * t * 0.5;
      const u = Math.round((wx - 0.25) / 0.5);
      const v = Math.round((wz - 0.25) / 0.5);
      addCandidate(u, v, i, alongOf(u, v, st));
    }
    // Continuous-frame lane points: half-cells actually containing the lane
    // curve points centre + normal*(lane offset). These are the cells a
    // walker on that lane stands on, so they must be candidates for this
    // station even when the rounded-centre strip points elsewhere.
    for (let t = 0; t < BW; t++) {
      const off = (t - (BW - 1) / 2) * 0.5;
      const wx = st.cx + st.nx * off, wz = st.cz + st.nz * off;
      const u = Math.floor(wx / 0.5), v = Math.floor(wz / 0.5);
      // Bias: the cell containing this station's lane point should take this
      // station's height even when the cell centre lies up to ~0.3 blocks
      // along-track from the station centre (diagonal rounding). Neighbour
      // stations sharing the cell may then sit +/-1 half-step off at that
      // corner cell, which is the documented diagonal-corner jitter.
      addCandidate(u, v, i, alongOf(u, v, st), 0.30);
    }
  }

  // Assign winners: cluster candidates by station index (gap > 8 = next
  // turn visiting the same plan cell); winner minimises |along| (ties go
  // to the later station).
  for (const arr of candByPlan.values()) {
    arr.sort((a, b) => a.src - b.src || Math.abs(a.along) - Math.abs(b.along));
    let cluster = [arr[0]];
    const flush = () => {
      let best = cluster[0];
      for (const c of cluster) {
        const ca = Math.abs(c.along) - (c.bias || 0), ba = Math.abs(best.along) - (best.bias || 0);
        if (ca < ba - 1e-9 || (Math.abs(ca - ba) < 1e-9 && c.src > best.src)) best = c;
      }
      const stw = stations[best.src];
      addSurface(best.u, best.v, stw.h2, best.src, false, true);
    };
    for (let ci = 1; ci < arr.length; ci++) {
      if (arr[ci].src - arr[ci - 1].src > 8) { flush(); cluster = []; }
      cluster.push(arr[ci]);
    }
    flush();
  }

  // Pinhole / 1-cell gap closure inside the ribbon (includes diagonal-step gaps)
  for (let pass = 0; pass < 4; pass++) {
    const adds = [];
    for (const e of surface.values()) {
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nu = e.u + du, nv = e.v + dv;
        const pk = nu + ',' + nv;
        const existing = planH2.get(pk);
        if (existing) {
          let hasNear = false;
          for (const h of existing) if (Math.abs(h - e.h2) <= 2) { hasNear = true; break; }
          if (hasNear) continue;
        }
        let orthoSupport = 0, diagSupport = 0;
        for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const hs2 = planH2.get((nu + d2u) + ',' + (nv + d2v));
          if (hs2) {
            for (const h of hs2) if (Math.abs(h - e.h2) <= 1) { orthoSupport++; break; }
          }
        }
        for (const [d2u, d2v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const hs2 = planH2.get((nu + d2u) + ',' + (nv + d2v));
          if (hs2) {
            for (const h of hs2) if (Math.abs(h - e.h2) <= 1) { diagSupport++; break; }
          }
        }
        if (orthoSupport >= 2 || (orthoSupport >= 1 && diagSupport >= 2)) {
          const wx = cellX(nu), wz = cellZ(nv);
          const r = Math.hypot(wx, wz);
          const st = stations[e.src] || stations[0];
          const localRIn = st.rIn;
          if (r >= localRIn - 0.6 && r <= localRIn + BW_BLOCKS + 0.15) {
            // Own the fill by the nearest station along-track, exactly as in
            // the partition above, so its tread height is that station's h2.
            let bestSrc = e.src, bestAlong = Infinity;
            for (let ss = Math.max(0, e.src - 2); ss <= Math.min(stations.length - 1, e.src + 2); ss++) {
              const st2 = stations[ss];
              if (!st2 || st2.skipSurface) continue;
              const al = Math.abs((wx - st2.cx) * st2.tx + (wz - st2.cz) * st2.tz);
              if (al < bestAlong) { bestAlong = al; bestSrc = ss; }
            }
            // Do not let pinhole passes chain-extend the first tread backwards
            // behind station 0 (seed-2929 defect A platform).
            if (bestSrc === 0) {
              const st0 = stations[0];
              const al0 = (wx - st0.cx) * st0.tx + (wz - st0.cz) * st0.tz;
              if (al0 < -0.30) continue;
            }
            adds.push({ u: nu, v: nv, h2: stations[bestSrc].h2, src: bestSrc });
          }
        }
      }
    }
    for (const a of adds) addSurface(a.u, a.v, a.h2, a.src, false, false);
  }

  // Prune any isolated half-cell that has zero 8-connected neighbors within +-1 half-step
  for (const [key, e] of [...surface.entries()]) {
    let hasNeighbor = false;
    for (let du = -1; du <= 1 && !hasNeighbor; du++) {
      for (let dv = -1; dv <= 1 && !hasNeighbor; dv++) {
        if (du === 0 && dv === 0) continue;
        const hs = planH2.get((e.u + du) + ',' + (e.v + dv));
        if (hs) {
          for (const h of hs) if (Math.abs(h - e.h2) <= 1) { hasNeighbor = true; break; }
        }
      }
    }
    if (!hasNeighbor) {
      surface.delete(key);
      const pk = e.u + ',' + e.v;
      const hs = planH2.get(pk);
      if (hs) hs.delete(e.h2);
      const pl = planLayers.get(pk);
      if (pl) {
        const idx = pl.indexOf(e);
        if (idx >= 0) pl.splice(idx, 1);
      }
    }
  }

  // --- 4. Ramp segments / public API ---------------------------------------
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
      const at = prevF.landEndStep.idx;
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

  // --- 5. Tunnels (2x2 plan, 2 blocks high, solid floor) -------------------
  let doorCells = null;
  const doorFloor = new Set();
  const doorCavityByYs = new Map();
  function doorSquares(dr) {
    const out = [];
    // Grand balcony door centre sits mid-deck (skipSurface span): start the
    // march half a block further out so the tunnel floor patch reaches the
    // deck centre line instead of stopping one half-cell short of it.
    const isGrand = alignK > 0 && dr.k === alignK;
    const rStart = Math.hypot(dr.cx, dr.cz) - BW_BLOCKS * (isGrand ? 0.35 : 0.6);
    const sx = -dr.nx * rStart, sz = -dr.nz * rStart;
    for (let q = 0; q <= 16; q += 0.5) {
      const px = sx + dr.nx * q, pz = sz + dr.nz * q;
      const x0 = Math.round(px - 0.5), z0 = Math.round(pz - 0.5);
      const sq = [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]];
      out.push(sq);
      if (sq.every(([x, z]) => RG(x, z) >= 3)) break;
    }
    return out;
  }
  function computeDoorCells() {
    const out = [];
    const seen = new Set();
    for (const dr of doors) {
      let cav = doorCavityByYs.get(dr.ys);
      if (!cav) { cav = new Set(); doorCavityByYs.set(dr.ys, cav); }
      for (const sq of doorSquares(dr)) {
        for (const [x, z] of sq) {
          const rg = RG(x, z);
          if (rg <= 3) {
            if (rg === 1) cav.add(x + ',' + z);
            for (let y = dr.ys + 1; y <= dr.ys + 2; y++) {
              const k = x + ',' + y + ',' + z;
              if (!seen.has(k)) {
                seen.add(k);
                out.push([x, y, z, rg, dr.ys]);
              }
            }
          }
        }
      }
    }
    return out;
  }
  function prepareDoors() {
    doorCells = computeDoorCells();
    for (const dr of doors) {
      for (const sq of doorSquares(dr)) {
        for (const [x, z] of sq) {
          const rg = RG(x, z);
          if (rg <= 3) {
            doorFloor.add(x + ',' + dr.ys + ',' + z);
            for (let y = dr.ys; y <= dr.ys + 2; y++) reserved.add(rkey(x, y, z));
          }
        }
      }
    }
    for (const [x, y, z, rg, ys] of doorCells) {
      if (rg === 1) {
        const cav = doorCavityByYs.get(ys);
        for (const [dx, dz] of N8) {
          const px = x + dx, pz = z + dz;
          if (RG(px, pz) === 1 && (!cav || !cav.has(px + ',' + pz))) {
            reserved.add(rkey(px, y, pz));
          }
        }
      }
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
    const dH = Math.abs(a.h2 - b.h2) / 2;
    if (dH > maxStep) maxStep = dH;
    if (dH > 0.5001) {
      violations++;
      if (badSteps.length < 200) badSteps.push({ p: [a.cx, a.h2 / 2, a.cz], c: [b.cx, b.h2 / 2, b.cz] });
    }
  }
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (st.skipSurface) continue;
    const [nx, nz] = [st.nx, st.nz];
    const baseWx = cellX(st.cell[0]) - nx * (BW - 1) * 0.25;
    const baseWz = cellZ(st.cell[1]) - nz * (BW - 1) * 0.25;
    for (let t = 0; t < BW; t++) {
      const wx = baseWx + nx * t * 0.5;
      const wz = baseWz + nz * t * 0.5;
      const u = Math.round((wx - 0.25) / 0.5);
      const v = Math.round((wz - 0.25) / 0.5);
      const hs = planH2.get(u + ',' + v);
      if (!hs || ![...hs].some(h => Math.abs(h - st.h2) <= 1)) {
        if (!barkStep(u, v, st.h2)) {
          holes++;
          if (badSteps.length < 200) badSteps.push({ p: [st.cx, st.h2 / 2, st.cz], c: [wx, st.h2 / 2, wz] });
        }
      }
    }
  }
  for (const e of surface.values()) {
    for (const [du, dv] of [[1, 0], [0, 1]]) {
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
  function build(options) {
    if (built) return result();
    built = true;
    const cavityPanelSides = options && options.cavityPanelSides;
    if (!doorCells) prepareDoors();

    // 1. Clear 3-block headroom above cut bark teeth (skipping tunnel floors and stair blocks)
    for (const bk of headroom) {
      if (blockMasks.has(bk) || doorFloor.has(bk)) continue;
      const [x, y, z] = bk.split(',').map(Number);
      air(x, y, z, true);
      protect(x, y, z);
    }
    // 2. Emit microblock stair surface
    for (const [bk, mask] of blockMasks) {
      const [x, y, z] = bk.split(',').map(Number);
      set(x, y, z, 'micro', mask, true);
      protect(x, y, z);
    }
    // 3. Place solid tunnel floors AFTER headroom and microblocks so no tunnel
    //    bore floor inside the trunk/bark is erased by headroom or replaced by
    //    a bottom-half microblock!
    // Tunnel contract: the bore proper is RG >= 0 plus the bark-face bump cells
    // (RG < 0 with -RG <= bumpR, i.e. actual bark voxels the tunnel pierces).
    // Door squares start outside the bark face (rStart offset), and RG < 0 cells
    // beyond the bump face are landing-approach / next-flight stair surface, NOT
    // bore: the last approach tread (one half-step below landing) and the first
    // rising treads after the landing mouth legitimately pass through them.
    for (const bk of doorFloor) {
      const [x, y, z] = bk.split(',').map(Number);
      const rg = RG(x, z);
      const isBarkOrTrunk = rg >= 0 || -rg <= bumpR(ang(x, z), y);
      // Seed-2929 defect F: outside the bore proper (RG < 0), a mixed block
      // holding rel-1 arriving-tread quadrants (bottom bits 0x33) must keep
      // those quadrants. Overwriting it as a full landing block raised the
      // arriving lane by a full block and truncated its width (seed 2929
      // floor 2 block (-8,32,7)). Bore cells RG >= 0 are unaffected: they
      // still become solid floor below.
      if (rg < 0 && blockMasks.has(bk) && (blockMasks.get(bk) & 0x33)) continue;
      if (!isBarkOrTrunk && blockMasks.has(bk)) {
        const mask = blockMasks.get(bk);
        // Mixed transition block: bottom bits (0x33) are quadrants one half-step
        // BELOW landing top in this block (h2 = 2*y+1 vs landing 2*y+2), i.e. the
        // final approach tread. Raising them to full top would make a 1.0-block
        // step from their rel-2 predecessors, so keep the microblock unchanged.
        if (mask & 0x33) continue;
        // Top-only but incomplete (only possible when a corner quadrant is missing
        // from the ribbon): complete the landing surface in place. This only ADDS
        // a landing-height quadrant; every existing tread keeps its height.
        if ((mask & 0xCC) !== 0xCC) {
          set(x, y, z, 'micro', mask | 0xCC, true);
          protect(x, y, z);
        }
        continue;
      }
      set(x, y, z, rg >= 2 ? 'floor' : 'stairFull', null, true);
      protect(x, y, z);
    }
    // 4. Carve 2x2x2 tunnel openings AFTER microblocks so no stair corner
    //    blocks the 2x2x2 tunnel headroom, and place cavity side panels.
    //    Outside the bark face (RG < 0 beyond the bump face) an existing stair
    //    microblock at ys+1 is the next flight's first rising tread right after
    //    the landing mouth; preserve it instead of carving the approach corner.
    for (const [x, y, z, rg, ys] of doorCells) {
      const isBarkOrTrunk = rg >= 0 || -rg <= bumpR(ang(x, z), y);
      // Seed-2929 defect F (bore-adjacent extension): outside the bore proper
      // (RG < 0) a departing-flight microblock at ys+1/ys+2 is live stair
      // surface, not bore obstruction -- preserve it even when the cell is a
      // bark-bump voxel. Bore RG >= 0 clearance below is unchanged.
      if (rg < 0 && blockMasks.has(x + ',' + y + ',' + z)) continue;
      if (isBarkOrTrunk || !blockMasks.has(x + ',' + y + ',' + z)) {
        air(x, y, z, true);
        if (rg === 1 && cavityPanelSides) {
          cavityPanelSides(x, z, y, doorCavityByYs.get(ys) || new Set());
        }
        protect(x, y, z);
      }
    }
    // 5. Bark patch for authorised-cut cells that open to the cable cavity
    //    (seed-2929 defect B). The approach-zone RG0 cut (tightened above to
    //    the bore footprint) can still air an RG0 cell that is NOT backed by
    //    the bore: e.g. seed 2929 floor 1 cell (0,25,9) -- headroom from the
    //    rel-1 approach tread, neighbour (0,8) is open RG1 cable cavity, and
    //    (0,9) is in no door square, so the cut left a see-through hole. Where
    //    an RG0 headroom cell was aired and is not legitimate bore air
    //    (ys+1/ys+2 over a doorFloor cell), restore a bark block so the wall
    //    is closed behind/beside the tunnel floor. Bore plan/height
    //    unchanged: RG0..3 solid floor + 2-high clear still governs.
    for (const bk of headroom) {
      if (blockMasks.has(bk) || doorFloor.has(bk)) continue;
      const [x, y, z] = bk.split(',').map(Number);
      if (RG(x, z) !== 0) continue;
      const isBoreAir = doorFloor.has(x + ',' + (y - 1) + ',' + z) || doorFloor.has(x + ',' + (y - 2) + ',' + z);
      if (isBoreAir) continue;
      set(x, y, z, 'bark', 0, true);
      protect(x, y, z);
    }
    return result();
  }

  function makePath() {
    return stations.map(st => {
      const top = st.h2 / 2;
      return {
        x: cellX(st.cell[0]), z: cellZ(st.cell[1]), t: st.t,
        phi: Math.atan2(st.tz, st.tx),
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
      inner.push([st.rIn * st.nx, st.h2 / 2, st.rIn * st.nz]);
      outer.push([(st.rIn + BW_BLOCKS) * st.nx, st.h2 / 2, (st.rIn + BW_BLOCKS) * st.nz]);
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
