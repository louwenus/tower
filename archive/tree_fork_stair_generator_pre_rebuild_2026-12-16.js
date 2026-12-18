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
    rootStart = null, barkSlots = null, barkSlot = null,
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
    const rg = RG(bx, bz, by);
    if (rg >= 0) return true;
    return -rg <= bumpR(ang(bx, bz), by);
  }
  const barkStep = (u, v, h2) => barkAt(u, v, stepBlockY(h2));
  function rgForDoor(dr, x, z) { return ctx.roomRG ? ctx.roomRG(dr.k, x, z) : RG(x, z, dr.ys != null ? dr.ys : y0 + dr.k * S); }
  const cuts = new Set();
  const headroom = new Set();

  // --- 1. Smooth bark radius profile rIn(theta, by) ------------------------
  // FORK (tree-stack): per-band smoothed rings. Rings are precomputed for each
  // band radius R=11,12,13 from that band's disc (via a representative TG y in
  // the band) and selected by bandR(by) in smoothBarkR/smoothBarkRwide, so the
  // face-following ribbon tracks the R11<->R12<->R13 steps at floor lines.
  const A_N = 512;
  const bandRofY = (by) => {
    if (ctx.bandRforY) return ctx.bandRforY(by);
    const rel = by - y0;
    if (rel < 2) return 12; if (rel <= 17) return 11; if (rel <= 26) return 12;
    if (rel <= 53) return 11; if (rel <= 62) return 12; if (rel <= 71) return 11;
    if (rel === 72) return 12; return 13;
  };
  const BAND_REP_Y = { 11: y0 + 9, 12: y0, 13: y0 + 73 };
  function makeBaseRing(Rb) {
    const base = new Float64Array(A_N);
    for (let i = 0; i < A_N; i++) {
      const a = i / A_N * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      let rEdge = Rb;
      for (let r = 0.5; r <= Rb + 6; r += 0.125) {
        const bx = Math.round(r * ca), bz = Math.round(r * sa);
        if (RG(bx, bz, BAND_REP_Y[Rb]) >= 0) rEdge = r;
      }
      base[i] = rEdge + 0.5; // outer face of RG=0 block
    }
    return base;
  }
  function makeSmoothRing(base, WIN) {
    const sm = new Float64Array(A_N);
    for (let i = 0; i < A_N; i++) {
      let s = 0, wSum = 0;
      for (let k = -WIN; k <= WIN; k++) {
        const w = WIN + 1 - Math.abs(k);
        s += base[mod(i + k, A_N)] * w;
        wSum += w;
      }
      sm[i] = s / wSum;
    }
    return sm;
  }
  const WIN = Math.round(A_N / 48);
  // Wide-window smoothed ring, used ONLY for the outer lane (click defect
  // X3): the outer border follows this wider-window smoothed centreline
  // instead of the face-following radius, so at sharp concave turns /
  // bark recesses the outer lane bridges the recess (width preserved)
  // instead of cutting the corner / stepping with the voxel face.
  const WINW = Math.round(A_N / 24);
  const bandRings = {};
  for (const Rb of [11, 12, 13]) {
    const base = makeBaseRing(Rb);
    bandRings[Rb] = { base, smooth: makeSmoothRing(base, WIN), wide: makeSmoothRing(base, WINW) };
  }
  function interpRing(arr, a) {
    const normA = ((a % TAU) + TAU) % TAU;
    const ai = normA / TAU * A_N;
    const i0 = Math.floor(ai) % A_N, i1 = (i0 + 1) % A_N, f = ai - Math.floor(ai);
    return arr[i0] * (1 - f) + arr[i1] * f;
  }
  function smoothBarkR(a, by) {
    const ring = bandRings[bandRofY(by)] || bandRings[12];
    const r0 = interpRing(ring.smooth, a);
    const b = 0.25 * bumpF(a - 0.05, by) + 0.5 * bumpF(a, by) + 0.25 * bumpF(a + 0.05, by);
    return r0 + b;
  }
  function smoothBarkRwide(a, by) {
    const ring = bandRings[bandRofY(by)] || bandRings[12];
    const r0 = interpRing(ring.wide, a);
    const b = 0.25 * bumpF(a - 0.05, by) + 0.5 * bumpF(a, by) + 0.25 * bumpF(a + 0.05, by);
    return r0 + b;
  }
  function rOuterSmoothAt(a, by) {
    return smoothBarkRwide(a, by) + gap + BW_BLOCKS;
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
      const rg = RG(bx, bz, by);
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

  // --- 2c. Root-selected start (rootstart round, 2026-12-13) --------------
  // generate_v2 picks the authored root arm closest to the stairStartDeg
  // preference and passes its parameters here. The first stations whose
  // centreline plan distance to the arm's plan centreline is within the arm's
  // half-width (`thick`) are flagged rootstart: their tread columns are
  // minimally carved through the arm and their microblock quadrants get the
  // bark material (see section 6). Schedule and heights are UNCHANGED (no
  // tip-to-trunk climb); the arm's outer top is transformed into the foot.
  const rootStartStations = [];
  const rootStartPlan = new Set();   // "bx,bz" of rootstart tread columns
  if (rootStart && rootStart.len > 0) {
    const armAt = s => {
      const t = Math.max(0, Math.min(1, s / rootStart.len));
      const a = rootStart.a0 + (rootStart.wig || 0) * Math.sin(t * 3);
      const rr = R - 0.5 + s;
      return [rr * Math.cos(a), rr * Math.sin(a)];
    };
    const distToArm = (x, z) => {
      let best = Infinity;
      for (let s = 0; s <= rootStart.len + 1e-9; s += 0.1) {
        const p = armAt(s);
        const d = Math.hypot(x - p[0], z - p[1]);
        if (d < best) best = d;
      }
      return best;
    };
    for (let i = 0; i < stations.length && i < 10; i++) {
      const st = stations[i];
      if (st.skipSurface) continue;
      if (distToArm(st.cx, st.cz) <= rootStart.thick) {
        st.rootStart = true;
        if (i > 0) st.kind = 'rootstart';
        rootStartStations.push(st);
      }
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
      if (sq.every(([x, z]) => RG(x, z, ys) >= 3)) break;
    }
  }
  function approachFloorYs(bx, bz, by) {
    const s = approachByPlan.get(bx + ',' + bz);
    if (!s) return null;
    for (const ys of s) if (by >= ys - 1 && by <= ys + 1) return ys;
    return null;
  }
  // Mouth-zone plan map: tight door footprint dilated ±2 blocks (2026-12-13
  // bark-clearance decision). Used for "3 blocks of clearance around tunnel
  // entrances". Separate from `approachByPlan`, which stays the tight footprint
  // for structural cut authorization.
  const mouthZoneByPlan = new Map(); // "bx,bz" -> Set(ys)
  for (const f of floorRec) {
    const dr = f.door, ys = y0 + f.k * S;
    const rStart = Math.hypot(dr.cx, dr.cz) - BW_BLOCKS * 0.6;
    const sx = -dr.nx * rStart, sz = -dr.nz * rStart;
    for (let q = 0; q <= 16; q += 0.5) {
      const px = sx + dr.nx * q, pz = sz + dr.nz * q;
      const x0 = Math.round(px - 0.5), z0 = Math.round(pz - 0.5);
      const sq = [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]];
      for (const [x, z] of sq) {
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
          const k = (x + dx) + ',' + (z + dz);
          let s = mouthZoneByPlan.get(k);
          if (!s) { s = new Set(); mouthZoneByPlan.set(k, s); }
          s.add(ys);
        }
      }
      if (sq.every(([x, z]) => RG(x, z, ys) >= 3)) break;
    }
  }
  // --- 3. Rasterize the Continuous Swept Ribbon ----------------------------
  const surface = new Map();       // "u,v,h2" -> { u, v, h2, src, k }
  const planH2 = new Map();        // "u,v" -> Set(h2)
  const planLayers = new Map();    // "u,v" -> Array(entry)

  function addSurface(u, v, h2, src, isInwardFill, forceStrip) {
    if (!inHalf(u, v)) return false;
    const by = stepBlockY(h2);
    const bx = Math.floor(u / 2), bz = Math.floor(v / 2);
    if (RG(bx, bz, by) >= 1) return false;
    if (barkStep(u, v, h2)) {
      if (isInwardFill) return false;
      const rgC = RG(bx, bz, by);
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
    if (RG(Math.floor(u / 2), Math.floor(v / 2), stations[src] ? stepBlockY(stations[src].h2) : y0) >= 1) return;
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
        if (barkStep(u, v, st.h2) || RG(Math.floor(u / 2), Math.floor(v / 2), stepBlockY(st.h2)) >= 0) break;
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

  // --- 3b. Healing passes (click-defect round, seed 2929 coords) ---------
  // All passes operate on the half-cell surface (surface/planLayers/planH2)
  // before blockMasks are built. Definitions:
  //  - Lane point cell: half-cell containing centre+normal*offset for a lane.
  //  - Orphan/filler entry: not a lane-point cell of any station within
  //    src+-2, no orthogonal neighbour entry at h2+-1 that is a lane-point
  //    entry (not side-reachable from a lane), yet neighbours at h2-1 and
  //    h2+1 exist beside it (the lane route passes beside it, so it can be
  //    superseded/built-over without disconnecting the lane). Orphans are
  //    MARKED in debug.orphanJitter for later under-fill (not deleted),
  //    with superseded=true when a healing entry was stacked above them.
  const healCounts = { conform: 0, innerMarch: 0, outerMarch: 0, cliff: 0, doorContinue: 0, trimmed: 0, diagCliff: 0, mono: 0, monoRemoved: 0, hf: 0, isoRemoved: 0, departStep: 0, glow: 0, glue: 0 };
  let debugGlowByFloor = {};
  let debugGlueResiduals = [];
  let debugDepartDetected = [];
  const trimmedEntries = [];
  const removedSpikeEntries = [];
  const orphanJitterList = [];

  // Tunnel footprint (door squares) at surface stage, for backing tests.
  // dfPlan: "x,z" -> Set(ys) for cells with RG<=3 in any door square.
  const dfPlan = new Map();
  {
    const doorLike = floorRec.map(f => ({ k: f.k, ys: y0 + f.k * S, cx: f.door.cx, cz: f.door.cz, nx: f.door.nx, nz: f.door.nz }));
    for (const d of doorLike) {
      for (const sq of doorSquares(d)) {
        for (const [x, z] of sq) {
          if ((ctx.roomRG ? ctx.roomRG(d.k, x, z) : RG(x, z, d.ys)) > 3) continue;
          const kk = x + ',' + z;
          let s = dfPlan.get(kk);
          if (!s) { s = new Set(); dfPlan.set(kk, s); }
          s.add(d.ys);
        }
      }
    }
  }
  const isDoorFloorCell = (x, y, z) => {
    const s = dfPlan.get(x + ',' + z);
    return !!s && s.has(y) && RG(x, z, y) <= 3;
  };
  // Backing through the MOST INWARD neighbouring plan cell (minimum radius,
  // ties within 0.05): 'bark' (RG0/bump wall voxel at y), 'bore' (tunnel
  // footprint cell at floor/bore-air level for some ys), 'cavity' (RG>=1
  // interior not in any tunnel footprint), or 'other' (exterior air).
  function backingDirect(x, y, z) {
    let bestR = Infinity; const cands = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const nx = x + dx, nz = z + dz;
      const r = Math.hypot(nx, nz);
      if (r < bestR - 0.05) { bestR = r; cands.length = 0; cands.push([nx, nz]); }
      else if (r <= bestR + 0.05) cands.push([nx, nz]);
    }
    const out = { bark: false, bore: false, cavity: false, other: false };
    for (const [nx, nz] of cands) {
      const ysSet = dfPlan.get(nx + ',' + nz);
      let bore = false;
      if (ysSet) for (const ys of ysSet) if (y >= ys && y <= ys + 2) bore = true;
      if (bore) out.bore = true;
      else if (RG(nx, nz, y) === 0 || (RG(nx, nz, y) < 0 && -RG(nx, nz, y) <= bumpR(ang(nx, nz), y))) out.bark = true;
      else if (RG(nx, nz, y) >= 1) out.cavity = true;
      else out.other = true;
    }
    return out;
  }
  function mouthYsForSrc(src) {
    for (const f of floorRec) {
      if (src >= f.l0Step.idx - 6 && src <= f.landEndStep.idx + 8) return y0 + f.k * S;
    }
    return null;
  }
  function pickedEntry(u, v, h2ref) {
    const pl = planLayers.get(u + ',' + v);
    if (!pl || !pl.length) return null;
    let b = null, bd = Infinity;
    for (const e of pl) { const d = Math.abs(e.h2 - h2ref); if (d < bd) { bd = d; b = e; } }
    return b;
  }
  function isLaneEntryAt(u, v, src) {
    for (let s = src - 2; s <= src + 2; s++) {
      const ss = stations[s];
      if (!ss || ss.skipSurface) continue;
      for (let t = 0; t < BW; t++) {
        const off = (t - (BW - 1) / 2) * 0.5;
        if (Math.floor((ss.cx + ss.nx * off) / 0.5) === u && Math.floor((ss.cz + ss.nz * off) / 0.5) === v) return true;
      }
    }
    return false;
  }
  function rawAdd(u, v, h2, src, allowStacked) {
    if (!inHalf(u, v)) return null;
    if (RG(Math.floor(u / 2), Math.floor(v / 2), stations[src] ? stepBlockY(stations[src].h2) : stepBlockY(h2)) >= 1) return null;
    if (!stations[src]) return null;
    const pk = u + ',' + v;
    const key = pk + ',' + h2;
    if (surface.has(key)) return surface.get(key);
    let hs = planH2.get(pk);
    if (!hs) { hs = new Set(); planH2.set(pk, hs); }
    if (!allowStacked) {
      for (const h of hs) if (Math.abs(h - h2) <= 1) return null;
    }
    // Transverse guard: never create a >1-block transverse cliff pair
    // (|dh2| 3..4 against an orthogonal neighbour entry in the same
    // cluster). Stacked fills beside a still-misowned neighbour are
    // skipped (listed as residuals) rather than traded for violations.
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const npl = planLayers.get((u + du) + ',' + (v + dv));
      if (!npl) continue;
      for (const ne of npl) {
        const adh = Math.abs(ne.h2 - h2);
        if (adh >= 3 && adh <= 4) return null;
      }
    }
    const entry = { u, v, h2, src, k: stations[src].k, key, heal: true };
    surface.set(key, entry);
    hs.add(h2);
    let pl = planLayers.get(pk);
    if (!pl) { pl = []; planLayers.set(pk, pl); }
    pl.push(entry);
    return entry;
  }
  function rawRemove(e) {
    surface.delete(e.key);
    const pk = e.u + ',' + e.v;
    const hs = planH2.get(pk);
    if (hs) hs.delete(e.h2);
    const pl = planLayers.get(pk);
    if (pl) { const i = pl.indexOf(e); if (i >= 0) pl.splice(i, 1); }
  }
  // Height for a march fill cell: choose st.h2-1/st.h2/st.h2+1 minimising
  // orthogonal-neighbour cliff (same-cluster neighbours only).
  function clampHealHeight(u, v, baseH) {
    let best = baseH, bestScore = Infinity;
    for (const cand of [baseH - 1, baseH, baseH + 1]) {
      let score = (cand === baseH ? 0 : 0.5), maxd = 0;
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const pl = planLayers.get((u + du) + ',' + (v + dv));
        if (!pl) continue;
        for (const ne of pl) {
          if (Math.abs(ne.h2 - baseH) > 6) continue;
          const d = Math.abs(ne.h2 - cand);
          if (d > maxd) maxd = d;
          if (d > 1) score += (d - 1) * 10 + d;
        }
      }
      score += maxd * 2;
      if (score < bestScore) { bestScore = score; best = cand; }
    }
    return best;
  }

  // P3 (first, so later fills do not refill): B2-class trim. A sparse
  // single-entry RG0 tread block at/above bore-top+1 in a tunnel mouth
  // zone, not a lane-point cell, whose most-inward neighbour opens to
  // cavity (no bark/bore backing): the tread merge itself punches the
  // see-through hole (empty quadrants of the block connect outside to
  // RG>=1 cavity). Such entries are illegal: remove them (recorded in
  // debug.orphanJitter with removed:true). Lane-point RG0 cells and
  // backed cells are unaffected.
  {
    const blockCount = new Map();
    for (const e of surface.values()) {
      const bk = Math.floor(e.u / 2) + ',' + stepBlockY(e.h2) + ',' + Math.floor(e.v / 2);
      blockCount.set(bk, (blockCount.get(bk) || 0) + 1);
    }
    for (const e of [...surface.values()]) {
      const bx = Math.floor(e.u / 2), bz = Math.floor(e.v / 2), by = stepBlockY(e.h2);
      if (RG(bx, bz, by) !== 0) continue;
      if ((blockCount.get(bx + ',' + by + ',' + bz) || 0) > 1) continue;
      const ys = mouthYsForSrc(e.src);
      if (ys == null || by < ys + 3) continue;
      if (isLaneEntryAt(e.u, e.v, e.src)) continue;
      const back = backingDirect(bx, by, bz);
      if (!back.cavity || back.bark || back.bore) continue;
      // route beside must exist (neighbour tread at h2+-1)
      let beside = false;
      for (let du = -1; du <= 1 && !beside; du++) for (let dv = -1; dv <= 1 && !beside; dv++) {
        if (!du && !dv) continue;
        const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
        if (pl && pl.some(x => Math.abs(x.h2 - e.h2) === 1)) beside = true;
      }
      if (!beside) continue;
      trimmedEntries.push({ u: e.u, v: e.v, h2: e.h2, src: e.src });
      rawRemove(e);
      healCounts.trimmed++;
    }
  }

  // P1: lane conformity + inner march to bark + outer march to the
  // wide-smoothed outer radius.
  for (let si = 0; si < stations.length; si++) {
    const st = stations[si];
    if (st.skipSurface) continue;
    const by = stepBlockY(st.h2);
    const laneCells = [];
    for (let t = 0; t < BW; t++) {
      const off = (t - (BW - 1) / 2) * 0.5;
      laneCells.push([Math.floor((st.cx + st.nx * off) / 0.5), Math.floor((st.cz + st.nz * off) / 0.5)]);
    }
    // Conformity: every continuous lane-point cell must carry this
    // station's exact height (stacked fill when misowned by >=2).
    for (const [u, v] of laneCells) {
      const pk = pickedEntry(u, v, st.h2);
      if (pk && Math.abs(pk.h2 - st.h2) <= 1) continue;
      if (rawAdd(u, v, st.h2, si, false)) healCounts.conform++;
    }
    // Inner march: lane0 -> bark along -normal. Fill missing/misowned
    // cells before the wall; stop at the wall face (RG0) or after a
    // bump-tooth fill. Bark-walking is fine only when the bark/tread
    // cell is within 1 half-step (picked within1 stops the march);
    // otherwise the cell is filled at a cliff-clamped height.
    {
      const off0 = (0 - (BW - 1) / 2) * 0.5;
      const x0 = st.cx + st.nx * off0, z0 = st.cz + st.nz * off0;
      const seen = new Set();
      for (let d = 0.25; d <= 2.6; d += 0.25) {
        const x = x0 - st.nx * d, z = z0 - st.nz * d;
        const u = Math.floor(x / 0.5), v = Math.floor(z / 0.5);
        const ck = u + ',' + v;
        if (seen.has(ck)) continue;
        seen.add(ck);
        if (d < 0.4) continue;
        const bx = Math.floor(u / 2), bz = Math.floor(v / 2), rg = RG(bx, bz, by);
        if (rg >= 1) break;
        const isBarkCell = rg === 0 || (rg < 0 && -rg <= bumpR(ang(bx, bz), by));
        const pk = pickedEntry(u, v, st.h2);
        const ok = pk && Math.abs(pk.h2 - st.h2) <= 1;
        if (isBarkCell) {
          if (rg === 0) {
            // Structural wall face: joint reached. Fill a misowned tread
            // column in the wall (same cluster, diff>=2) stacked, then stop.
            if (!ok && pk && Math.abs(pk.h2 - st.h2) <= 8) {
              const hh = clampHealHeight(u, v, st.h2);
              if (rawAdd(u, v, hh, si, true)) healCounts.innerMarch++;
            }
            break;
          }
          // Bump-tooth cell: a tread at the right height is a joint/
          // bark-walk cell -- keep marching through it toward the wall;
          // a tooth at the wrong height is filled once, then stop.
          if (!ok) {
            const hh = clampHealHeight(u, v, st.h2);
            if (rawAdd(u, v, hh, si, false)) healCounts.innerMarch++;
            break;
          }
          continue;
        }
        if (!ok) {
          const hh = clampHealHeight(u, v, st.h2);
          if (rawAdd(u, v, hh, si, false)) healCounts.innerMarch++;
        }
      }
    }
    // Outer march: lane3 -> wide-smoothed outer radius (X3). Gated to
    // recesses where the wide-smoothed outer radius extends at least
    // 0.35 blocks beyond the current (face-following) outer edge, so
    // width is extended at sharp concave turns/recesses only.
    if (rOuterSmoothAt(st.theta, by) > st.rIn + BW_BLOCKS + 0.35) {
      const off3 = (BW - 1 - (BW - 1) / 2) * 0.5;
      const x0 = st.cx + st.nx * off3, z0 = st.cz + st.nz * off3;
      const rLim = rOuterSmoothAt(st.theta, by) + 0.3;
      const seen = new Set();
      for (let d = 0.25; d <= 2.2; d += 0.25) {
        const x = x0 + st.nx * d, z = z0 + st.nz * d;
        if (Math.hypot(x, z) > rLim) break;
        const u = Math.floor(x / 0.5), v = Math.floor(z / 0.5);
        const ck = u + ',' + v;
        if (seen.has(ck)) continue;
        seen.add(ck);
        if (d < 0.4) continue;
        if (RG(Math.floor(u / 2), Math.floor(v / 2), by) >= 1) break;
        const pk = pickedEntry(u, v, st.h2);
        if (pk && Math.abs(pk.h2 - st.h2) <= 1) continue;
        if (rawAdd(u, v, st.h2, si, false)) healCounts.outerMarch++;
      }
    }
  }

  // P2: orthogonal cliff fill. For every orthogonal neighbour pair in the
  // same turn (|dh2|==2), stack the intermediate height into the lower
  // cell (M2/Y1 class: main-direction/border steps of 1 block become two
  // half-steps). Guarded so the new entry creates no >2 half-step cliff
  // against any same-cluster orthogonal neighbour.
  let p2Hit = false;
  for (let pass = 0; pass < 64; pass++) {
    const adds = [];
    for (const e of [...surface.values()]) {
      for (const [du, dv] of [[1, 0], [0, 1]]) {
        const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
        if (!pl) continue;
        for (const n of pl) {
          if (Math.abs(n.h2 - e.h2) !== 2) continue;
          const low = n.h2 < e.h2 ? n : e;
          const high = n.h2 < e.h2 ? e : n;
          const targetH = low.h2 + 1;
          const colPl = planLayers.get(low.u + ',' + low.v) || [];
          if (colPl.some(x => x.h2 === targetH)) continue;
          let bad = false;
          for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const npl = planLayers.get((low.u + d2u) + ',' + (low.v + d2v));
            if (!npl) continue;
            for (const ne of npl) {
              if (Math.abs(ne.h2 - targetH) > 2 && Math.abs(ne.h2 - targetH) <= 6) { bad = true; break; }
            }
            if (bad) break;
          }
          if (!bad) adds.push({ u: low.u, v: low.v, h2: targetH, src: high.src });
        }
      }
    }
    let added = 0;
    for (const a of adds) if (rawAdd(a.u, a.v, a.h2, a.src, true)) added++;
    healCounts.cliff += added;
    if (!added) break;
    if (pass === 63) p2Hit = true;
  }
  if (p2Hit) healCounts.cliffSafety = (healCounts.cliffSafety || 0) + 1;

  // P4: door-corner continuation (T1 class). In RG<0 door-footprint plan
  // cells, a half-cell column whose arriving tread stops 2..6 half-steps
  // below landing (corner pocket left behind by the partition as the
  // track centre moves away) is continued in-column up to landing-1,
  // so the tunnel-floor block there becomes a mixed transition block
  // (rel-1 bottom bits preserved in build step 3) instead of a full
  // landing block capping live arriving tread.
  {
    const srcByH2 = new Map();
    for (const st of stations) if (!srcByH2.has(st.h2)) srcByH2.set(st.h2, st.idx);
    for (const f of floorRec) {
      const ys = y0 + f.k * S;
      const landing = 2 * (ys + 1);
      const l0 = f.l0Step.idx;
      const planCells = new Set();
      for (const [kk, s] of dfPlan) if (s.has(ys)) planCells.add(kk);
      for (const kk of planCells) {
        const [bx, bz] = kk.split(',').map(Number);
        if (RG(bx, bz, ys) >= 0) continue;
        for (let u = 2 * bx; u <= 2 * bx + 1; u++) for (let v = 2 * bz; v <= 2 * bz + 1; v++) {
          const pl = planLayers.get(u + ',' + v);
          if (!pl || !pl.length) continue;
          let maxH = null;
          for (const e of pl) {
            if (e.h2 < landing && e.h2 >= landing - 6 && e.src >= l0 - 14 && e.src <= l0) {
              if (maxH == null || e.h2 > maxH) maxH = e.h2;
            }
          }
          if (maxH == null || maxH >= landing - 1) continue;
          for (let h = maxH + 1; h <= landing - 1; h++) {
            const src = srcByH2.get(h);
            if (src == null) continue;
            if (rawAdd(u, v, h, src, true)) healCounts.doorContinue++;
          }
        }
      }
    }
  }

  // P5: dense lane-curve diagonal cliff fill (new-defaults residuals).
  // P2 only sees orthogonal neighbour pairs. A continuous lane curve can
  // enter the next tread cell diagonally (corner cut between successive
  // station lane points), so the sampled lane height jumps by 2 half-steps
  // (1 block) even though both orthogonal corner cells carry the exact
  // intermediate height. Replicate the dense audit walk here (interpolate
  // centre+normal*offset lane points between consecutive non-skip
  // stations, containing half-cell, entry nearest the interpolated h2):
  // wherever the sampled cell changes with |dh2| > 1, stack the
  // intermediate height(s) into the lower cell (same superseding fill as
  // P2, same >2-half-step orthogonal guard, plus rawAdd's transverse
  // guard). This is a no-op when no such sampled jump exists (R9/S7).
  let p5Hit = false;
  for (let pass = 0; pass < 64; pass++) {
    const adds = new Map();
    for (let t = 0; t < BW; t++) {
      let prev = null;
      for (let i = 0; i < stations.length - 1; i++) {
        const A = stations[i], B = stations[i + 1];
        if (!A || !B || A.skipSurface || B.skipSurface) { prev = null; continue; }
        const off = (t - (BW - 1) / 2) * 0.5;
        const ax = A.cx + A.nx * off, az = A.cz + A.nz * off;
        const bx = B.cx + B.nx * off, bz = B.cz + B.nz * off;
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.max(2, Math.ceil(len / 0.05));
        for (let ss = 0; ss <= n; ss++) {
          const f = ss / n;
          const u = Math.floor((ax + (bx - ax) * f) / 0.5);
          const v = Math.floor((az + (bz - az) * f) / 0.5);
          const refH = Math.round(A.h2 + (B.h2 - A.h2) * f);
          const e = pickedEntry(u, v, refH);
          const cur = { u, v, h: e ? e.h2 : null, src: e ? e.src : i };
          if (prev && cur.h != null && prev.h != null &&
              (cur.u !== prev.u || cur.v !== prev.v) && Math.abs(cur.h - prev.h) > 1) {
            const low = cur.h < prev.h ? cur : prev;
            const high = cur.h < prev.h ? prev : cur;
            for (let h = low.h + 1; h < high.h; h++) {
              const kk = low.u + ',' + low.v + ',' + h;
              if (!surface.has(kk)) adds.set(kk, { u: low.u, v: low.v, h2: h, src: high.src });
            }
          }
          if (cur.h != null) prev = cur;
        }
      }
    }
    let added = 0;
    for (const a of adds.values()) {
      let bad = false;
      for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const npl = planLayers.get((a.u + d2u) + ',' + (a.v + d2v));
        if (!npl) continue;
        for (const ne of npl) {
          if (Math.abs(ne.h2 - a.h2) > 2 && Math.abs(ne.h2 - a.h2) <= 6) { bad = true; break; }
        }
        if (bad) break;
      }
      if (!bad && rawAdd(a.u, a.v, a.h2, a.src, true)) { added++; healCounts.diagCliff++; }
    }
    if (!added) break;
    if (pass === 63) p5Hit = true;
  }
  if (p5Hit) healCounts.diagCliffSafety = (healCounts.diagCliffSafety || 0) + 1;

  // P6: monotonicity healing pass (new visual-quality round).
  //  (a) Remove single-entry orphan/filler bits (checkerboard): a block whose
  //      only surface entry is not a lane-point cell, is not side-reachable
  //      from a lane at h2+-1, and has neighbours at h2-1 and h2+1 (route
  //      passes beside it). These are the isolated single-quadrant treads the
  //      user flagged as poor visual; removing them restores bark on RG0
  //      (cut repair) and records them with removed=true.
  //  (b) Repeat the orthogonal intermediate fill (P2 class) after P4/P5 so
  //      pairs created by late passes are healed too; same >2-half-step
  //      orthogonal guard + rawAdd transverse guard. Tracks healCounts.mono.
  {
    const blockCount6 = new Map();
    for (const e of surface.values()) {
      const bk = Math.floor(e.u / 2) + ',' + stepBlockY(e.h2) + ',' + Math.floor(e.v / 2);
      blockCount6.set(bk, (blockCount6.get(bk) || 0) + 1);
    }
    for (const e of [...surface.values()]) {
      const bk = Math.floor(e.u / 2) + ',' + stepBlockY(e.h2) + ',' + Math.floor(e.v / 2);
      if ((blockCount6.get(bk) || 0) !== 1) continue;
      if (isLaneEntryAt(e.u, e.v, e.src)) continue;
      let sideReach = false;
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
        if (!pl) continue;
        for (const ne of pl) if (Math.abs(ne.h2 - e.h2) <= 1 && isLaneEntryAt(ne.u, ne.v, ne.src)) { sideReach = true; break; }
        if (sideReach) break;
      }
      if (sideReach) continue;
      let hasBelow = false, hasAbove = false;
      for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
        if (!du && !dv) continue;
        const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
        if (!pl) continue;
        for (const ne of pl) { if (ne.h2 === e.h2 - 1) hasBelow = true; if (ne.h2 === e.h2 + 1) hasAbove = true; }
      }
      if (!hasBelow || !hasAbove) continue;
      removedSpikeEntries.push({ u: e.u, v: e.v, h2: e.h2, src: e.src });
      rawRemove(e);
      healCounts.monoRemoved++;
    }
    // (b) late orthogonal intermediate fill
    let p6Hit = false;
    for (let pass = 0; pass < 64; pass++) {
      const adds = new Map();
      for (const e of [...surface.values()]) {
        for (const [du, dv] of [[1, 0], [0, 1]]) {
          const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
          if (!pl) continue;
          for (const n of pl) {
            if (Math.abs(n.h2 - e.h2) !== 2) continue;
            if (Math.abs(n.src - e.src) > 16) continue;
            const low = n.h2 < e.h2 ? n : e;
            const high = n.h2 < e.h2 ? e : n;
            const targetH = low.h2 + 1;
            const colPl = planLayers.get(low.u + ',' + low.v) || [];
            if (colPl.some(x => x.h2 === targetH)) continue;
            let bad = false;
            for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const npl = planLayers.get((low.u + d2u) + ',' + (low.v + d2v));
              if (!npl) continue;
              for (const ne of npl) {
                if (Math.abs(ne.h2 - targetH) > 2 && Math.abs(ne.h2 - targetH) <= 6) { bad = true; break; }
              }
              if (bad) break;
            }
            if (!bad) adds.set(low.u + ',' + low.v + ',' + targetH, { u: low.u, v: low.v, h2: targetH, src: high.src });
          }
        }
      }
      let added = 0;
      for (const a of adds.values()) if (rawAdd(a.u, a.v, a.h2, a.src, true)) added++;
      healCounts.mono += added;
      if (!added) break;
      if (pass === 63) p6Hit = true;
    }
    if (p6Hit) healCounts.monoSafety = (healCounts.monoSafety || 0) + 1;
  }

  // P7: heightfield monotonicity (polish round, ITEM 1). The user still sees
  // 1-block steps that the same-src P2/P6 passes leave: build the topmost
  // entry per plan cell (final walking surface top), count orthogonal pairs
  // with 2..6 half-steps difference (same-flight window; >6 = a separate
  // stacked turn, not a step), and stack the intermediate heights into the
  // lower column. Guarded exactly like P2 (no new >2-half-step orthogonal
  // cliff) and rawAdd's transverse guard. Counts healCounts.hf.
  let p7Hit = false;
  for (let pass = 0; pass < 64; pass++) {
    const top = new Map();
    for (const e of surface.values()) {
      const pk = e.u + ',' + e.v;
      const cur = top.get(pk);
      if (!cur || e.h2 > cur.h2) top.set(pk, e);
    }
    const adds = new Map();
    for (const [pk, e] of top) {
      const [u, v] = pk.split(',').map(Number);
      for (const [du, dv] of [[1, 0], [0, 1]]) {
        const n = top.get((u + du) + ',' + (v + dv));
        if (!n) continue;
        const dh = Math.abs(n.h2 - e.h2);
        if (dh < 2 || dh > 6) continue;
        if (Math.abs(n.src - e.src) > 40) continue;     // separate turn
        const low = n.h2 < e.h2 ? n : e;
        const high = n.h2 < e.h2 ? e : n;
        const colPl = planLayers.get(low.u + ',' + low.v) || [];
        for (let h = low.h2 + 1; h < high.h2; h++) {
          if (colPl.some(x => x.h2 === h)) continue;
          let bad = false;
          for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const npl = planLayers.get((low.u + d2u) + ',' + (low.v + d2v));
            if (!npl) continue;
            for (const ne of npl) {
              const d = Math.abs(ne.h2 - h);
              if (d > 2 && d <= 6) { bad = true; break; }
            }
            if (bad) break;
          }
          if (!bad) adds.set(low.u + ',' + low.v + ',' + h, { u: low.u, v: low.v, h2: h, src: high.src });
        }
      }
    }
    let added = 0;
    for (const a of adds.values()) if (rawAdd(a.u, a.v, a.h2, a.src, true)) added++;
    healCounts.hf = (healCounts.hf || 0) + added;
    if (!added) break;
    if (pass === 63) p7Hit = true;
  }
  if (p7Hit) healCounts.hfSafety = (healCounts.hfSafety || 0) + 1;

  // P8: isolated-entry pruning (polish round, ITEM 6). Remove surface entries
  // with NO live neighbour in the 8-neighbour plan ring within 2 half-steps
  // and that are not a lane-point / station-centre required tread. These are
  // the lone superseded cubes (user: [0,84,14]) that read as floating blocks.
  // Removal cannot disconnect the walk (there is no neighbour to connect to);
  // the station/lane guard protects required treads. Recorded removed:true.
  {
    for (const e of [...surface.values()]) {
      if (isLaneEntryAt(e.u, e.v, e.src)) continue;
      let isStationCell = false;
      for (let s = Math.max(0, e.src - 1); s <= Math.min(stations.length - 1, e.src + 1); s++) {
        const ss = stations[s];
        if (!ss || ss.skipSurface) continue;
        if (ss.cell[0] === e.u && ss.cell[1] === e.v && Math.abs(ss.h2 - e.h2) <= 1) { isStationCell = true; break; }
        if (ss.cell[0] === e.u && ss.cell[1] === e.v && ss.h2 === e.h2) { isStationCell = true; break; }
      }
      if (isStationCell) continue;
      let near = false;
      for (let du = -1; du <= 1 && !near; du++) for (let dv = -1; dv <= 1 && !near; dv++) {
        if (!du && !dv) continue;
        const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
        if (!pl) continue;
        for (const ne of pl) if (Math.abs(ne.h2 - e.h2) <= 2) { near = true; break; }
      }
      if (near) continue;
      removedSpikeEntries.push({ u: e.u, v: e.v, h2: e.h2, src: e.src });
      rawRemove(e);
      healCounts.isoRemoved = (healCounts.isoRemoved || 0) + 1;
    }
  }

  // P9: departure adapted steps (polish round, ITEM 5). At every door the user
  // steps out of the tunnel landing and the first 4 climb stations must not
  // present a >1 half-step (1-block) per-lane jump. Walk each lane curve
  // across landEnd..landEnd+4, and stack the missing intermediate tread(s)
  // into the lower lane cell (same guards as P2). Counts healCounts.departStep.
  {
    const cellEntries = (u, v) => planLayers.get(u + ',' + v) || [];
    for (const f of floorRec) {
      if (!f.landEndStep) continue;
      const i0 = f.landEndStep.idx;
      const i1 = Math.min(stations.length - 1, i0 + 4);
      for (let t = 0; t < BW; t++) {
        let tread = null;
        for (let i = i0; i <= i1; i++) {
          const st = stations[i];
          if (!st || st.skipSurface) { tread = null; continue; }
          const off = (t - (BW - 1) / 2) * 0.5;
          const u = Math.floor((st.cx + st.nx * off) / 0.5);
          const v = Math.floor((st.cz + st.nz * off) / 0.5);
          const pl = cellEntries(u, v);
          if (!pl.length) continue;
          if (tread == null) {
            // Start on the highest shelf at/below the station height.
            let best = null;
            for (const e of pl) if (e.h2 <= st.h2 && (best == null || e.h2 > best)) best = e.h2;
            if (best == null) { let bd = 1e9; for (const e of pl) { const d = Math.abs(e.h2 - st.h2); if (d < bd) { bd = d; best = e.h2; } } }
            tread = best;
            continue;
          }
          let pick = null, pd = 1e9;
          for (const e of pl) { const d = Math.abs(e.h2 - tread); if (d < pd) { pd = d; pick = e.h2; } }
          if (pick != null && pd > 1) {
            debugDepartDetected.push({ k: f.k, t, cell: [u, v], tread, pick, st: i });
            const low = Math.min(tread, pick), high = Math.max(tread, pick);
            for (let h = low + 1; h < high; h++) {
              if (planLayers.get(u + ',' + v).some(x => x.h2 === h)) { healCounts.departHas = (healCounts.departHas || 0) + 1; continue; }
              let bad = false;
              for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const npl = planLayers.get((u + d2u) + ',' + (v + d2v));
                if (!npl) continue;
                for (const ne of npl) {
                  const d = Math.abs(ne.h2 - h);
                  if (d > 2 && d <= 6) { bad = true; break; }
                }
                if (bad) break;
              }
              if (bad) { healCounts.departGuard = (healCounts.departGuard || 0) + 1; continue; }
              const src = pl.reduce((b, e) => Math.abs(e.h2 - high) < Math.abs(b.h2 - high) ? e : b, pl[0]);
              if (rawAdd(u, v, h, src.src, true)) {
                healCounts.departStep = (healCounts.departStep || 0) + 1;
              } else { healCounts.departReject = (healCounts.departReject || 0) + 1; }
            }
            // Re-evaluate the nearest shelf after the fills.
            let np = null, nd = 1e9;
            for (const e of planLayers.get(u + ',' + v) || []) { const d = Math.abs(e.h2 - tread); if (d < nd) { nd = d; np = e.h2; } }
            if (np != null) pick = np;
          }
          if (pick != null) tread = pick;
        }
      }
    }
  }

  // P10: stacked-column gap fill (polish round). Owner changes along a lane
  // can leave two treads in the same plan column 2..6 half-steps apart with
  // the intermediate missing (the walker then presents a 1-block step even
  // though a shelf exists elsewhere). Fill the gap inside that column, same
  // transverse guard as P2. Counts healCounts.colGap.
  let p10Hit = false;
  for (let pass = 0; pass < 64; pass++) {
    const adds = new Map();
    for (const [pk, pl] of planLayers) {
      if (!pl || pl.length < 2) continue;
      const arr = [...pl].sort((p, q) => p.h2 - q.h2);
      for (let i = 1; i < arr.length; i++) {
        const a = arr[i - 1], b = arr[i];
        const gap = b.h2 - a.h2;
        if (gap < 2 || gap > 6) continue;
        for (let h = a.h2 + 1; h < b.h2; h++) {
          let bad = false;
          const [u, v] = pk.split(',').map(Number);
          for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const npl = planLayers.get((u + d2u) + ',' + (v + d2v));
            if (!npl) continue;
            for (const ne of npl) {
              const d = Math.abs(ne.h2 - h);
              if (d > 2 && d <= 6) { bad = true; break; }
            }
            if (bad) break;
          }
          if (!bad) adds.set(pk + ',' + h, { u, v, h2: h, src: b.src });
        }
      }
    }
    let added = 0;
    for (const a of adds.values()) if (rawAdd(a.u, a.v, a.h2, a.src, true)) added++;
    healCounts.colGap = (healCounts.colGap || 0) + added;
    if (!added) break;
    if (pass === 63) p10Hit = true;
  }
  if (p10Hit) healCounts.colGapSafety = (healCounts.colGapSafety || 0) + 1;

  // P11: adapted steps at tunnel-landing lips (polish round, ITEM 5). The
  // solid tunnel-floor block top (landing level hF) is 2 half-steps below the
  // first climbing tread in some adjacent plan cells; a player leaving the
  // landing sees a 1-block lip at the mouth corner (user [10,73,6]). Add the
  // missing intermediate half-step (hF+1) as a stacked shelf in those
  // neighbour cells, so the exit is two 0.5 steps instead of one 1.0 step.
  {
    const adds = new Map();
    for (const [kk, ysSet] of dfPlan) {
      const [x, z] = kk.split(',').map(Number);
      for (const ys of ysSet) {
        const hF = 2 * (ys + 1);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (nx < -half || nx > half || nz < -half || nz > half) continue;
          for (let u = 2 * nx; u <= 2 * nx + 1; u++) for (let v = 2 * nz; v <= 2 * nz + 1; v++) {
            const pl = planLayers.get(u + ',' + v);
            if (!pl) continue;
            const hi = pl.find(e => e.h2 === hF + 2);
            if (!hi) continue;
            if (pl.some(e => e.h2 === hF + 1)) continue;
            const k2 = u + ',' + v + ',' + (hF + 1);
            if (adds.has(k2)) continue;
            let bad = false;
            for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const npl = planLayers.get((u + d2u) + ',' + (v + d2v));
              if (!npl) continue;
              for (const ne of npl) {
                const d = Math.abs(ne.h2 - (hF + 1));
                if (d > 2 && d <= 6) { bad = true; break; }
              }
              if (bad) break;
            }
            if (!bad) adds.set(k2, { u, v, h2: hF + 1, src: hi.src });
          }
        }
      }
    }
    for (const a of adds.values()) if (rawAdd(a.u, a.v, a.h2, a.src, true)) healCounts.landingStep = (healCounts.landingStep || 0) + 1;
  }

  // P12. Landing outer-corner miter fill (ITEM C, 2026-12-13 rootstart round).
  // A flat mouth leaves a 0.5-block notch on its convex outer corner where the
  // last climb step meets the landing edge: an empty plan half-cell with >=2
  // orthogonal tread neighbours at the landing height, just outside the ribbon
  // (r in (rC+0.85, rC+2.2]). Fill it at the landing height so the external
  // curve is monotonic (user: "add a bloc into the hole"). Stacked flights far
  // above/below are ignored (no tread within 6 half-steps at that height), and
  // rawAdd's transverse guard still applies. Counts healCounts.landCorner.
  {
    let landCorner = 0;
    for (const st of stations) {
      if (st.kind !== 'land' || st.skipSurface) continue;
      const h = st.h2;
      const bx0 = Math.floor(st.cell[0] / 2), bz0 = Math.floor(st.cell[1] / 2);
      for (let z = bz0 - 3; z <= bz0 + 3; z++) for (let x = bx0 - 3; x <= bx0 + 3; x++) {
        for (let xb = 0; xb < 2; xb++) for (let zb = 0; zb < 2; zb++) {
          const u = 2 * x + xb, v = 2 * z + zb, pk = u + ',' + v;
          const hs = planH2.get(pk);
          if (hs && [...hs].some(hh => Math.abs(hh - h) <= 1)) continue;
          if (hs && [...hs].some(hh => Math.abs(hh - h) <= 6)) continue;
          const r = Math.hypot(cellX(u), cellZ(v));
          if (r <= st.rC + 0.85 || r > st.rC + 2.2) continue;
          // The notch is the convex junction between the flat mouth (h) and
          // the last/first climb step (h-1): require both an exact-height
          // neighbour and a one-half-step-lower neighbour, so a plain flat
          // landing corner (both at h) is NOT ballooned outward.
          let nExact = 0, nLow = 0;
          for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nh = planH2.get((u + du) + ',' + (v + dv));
            if (!nh) continue;
            if ([...nh].some(hh => hh === h)) nExact++;
            if ([...nh].some(hh => hh === h - 1)) nLow++;
          }
          if (!(nExact >= 1 && nLow >= 1)) continue;
          if (rawAdd(u, v, h, st.idx, true)) landCorner++;
        }
      }
    }
    if (landCorner) healCounts.landCorner = landCorner;
  }

  // P13. Redundant low width-entry trim (rootstart round, ITEM D class).
  // A plan cell can carry a stacked lower entry from a previous turn while a
  // later turn owns a higher entry in the same cell. The low duplicate forms
  // a >2 half-step transverse pair with an orthogonal neighbour (b: (-20,7)
  // h173 vs (-20,8) h170, while that cell also has h172). Remove ONLY such
  // non-station-centre low duplicates; the cell keeps its higher walk entry,
  // so the pair becomes <=1. Counts healCounts.lowTrim.
  {
    const stationOn = (u, v, h) => stations.some(st => st.cell[0] === u && st.cell[1] === v && Math.abs(st.h2 - h) <= 0);
    const drop = new Set();
    for (const [pk, pl] of planLayers) {
      if (!pl || pl.length < 2) continue;
      for (const e of pl) {
        if (stationOn(e.u, e.v, e.h2)) continue;
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const npl = planLayers.get((e.u + du) + ',' + (e.v + dv));
          if (!npl) continue;
          for (const n of npl) {
            const d = Math.abs(n.h2 - e.h2);
            if (d < 3 || d > 4 || e.h2 >= n.h2) continue;
            if (pl.some(x => x !== e && Math.abs(x.h2 - n.h2) <= 1)) { drop.add(e); break; }
          }
          if (drop.has(e)) break;
        }
      }
    }
    for (const e of drop) if (surface.has(e.key)) { rawRemove(e); healCounts.lowTrim = (healCounts.lowTrim || 0) + 1; }
  }

  // Rebuild bark cuts/headroom from the FINAL surface (after healing).
  //  - Excess bump (RG<0): trim with 3-block headroom anywhere (unchanged),
  //    except never a doorFloor cell.
  //  - Structural RG0: headroom only in tunnel mouth zones (approach
  //    stations l0-6 .. landEnd+8, or tight approach footprint), only to
  //    bore top ys+2 unless the cell is bark-backed (most-inward neighbour
  //    is wall), and never when the most-inward neighbour opens to cavity
  //    with no bark/bore backing (that class is illegal: it would punch a
  //    see-through hole; the wall is left in place instead). DoorFloor
  //    cells (legit tunnel floor) are never cleared.
  // Rebuild bark cuts/headroom from the FINAL surface (after healing).
  // 2026-12-13 bark-clearance decision (B+A, C-lite):
  //  - Every tread in a mouth zone (tight door footprint dilated ±2 blocks)
  //    gets up to 3 blocks of headroom cleared where bark blocks it.
  //  - The cavity-backed lane0 dy1/dy2 residuals (broad mouth station window)
  //    get dy1..dy2 cleared anywhere.
  //  - Overhang tooth cells outside the tight footprint are tooth trims; the
  //    bore lintel stays bark: inside the tight footprint, clearance stops at
  //    the bore top ys+2.
  //  - NEVER clear doorFloor / bore air / live stair blocks.
  //  - Every cleared RG0 cell must have a backing cell behind it: the radially
  //    inward RG1/2 cavity cell is filled with bark (or is already solid /
  //    tunnel floor / bore air). If no legal backing exists the cell is NOT
  //    cleared (B2 see-through class stays illegal). Backing fills are applied
  //    after the tunnel carve (build step 6) and re-validated on final voxels.
  //  - Exterior bump (RG<0) treads keep the original 3-block corridor.
  cuts.clear(); headroom.clear();
  const backingFills = new Set();      // "x,y,z" RG1/2 bark fills planned
  const clearedRG0 = new Set();        // "x,y,z" RG0 cells cleared for treads
  const backingResiduals = [];         // cells kept bark / fills skipped + why
  const treadBlockSet = new Set();
  for (const e of surface.values()) {
    treadBlockSet.add(Math.floor(e.u / 2) + ',' + stepBlockY(e.h2) + ',' + Math.floor(e.v / 2));
  }
  const isBarkGeoAt = (x, y, z) => {
    const rg = RG(x, z, y);
    if (rg === 0) return true;
    if (rg < 0) return -rg <= bumpR(ang(x, z), y);
    return false;
  };
  // Inward backing candidates: the 8 neighbours with a strictly smaller
  // radius, most-inward first. This matches `backingDirect` semantics and
  // copes with diagonal mouth geometry where a single axis points at a jamb.
  const backingCandidates = (x, z) => {
    const r0 = Math.hypot(x, z);
    // Dominant inward axis first: clearing a one-block-thick face needs the
    // straight-behind cell to be closed; a diagonal-only backer can still be
    // seen through along the radial axis.
    const ax = Math.abs(x) >= Math.abs(z) ? (x > 0 ? -1 : (x < 0 ? 1 : 0)) : 0;
    const az = ax !== 0 ? 0 : (z > 0 ? -1 : (z < 0 ? 1 : 0));
    const out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const nx = x + dx, nz = z + dz;
      const r = Math.hypot(nx, nz);
      if (r >= r0 - 1e-6) continue;
      let score = (r0 - r) * 10;
      if (dx === ax && dz === az) score += 100;      // straight inward
      else if (dx === ax || dz === az) score += 10;  // on the inward axis
      out.push({ x: nx, z: nz, r, score });
    }
    out.sort((p, q) => q.score - p.score);
    return out;
  };
  const lane0At = (u, v, src) => {
    for (let s = src - 2; s <= src + 2; s++) {
      const ss = stations[s];
      if (!ss || ss.skipSurface) continue;
      const off = (0 - (BW - 1) / 2) * 0.5;
      if (Math.floor((ss.cx + ss.nx * off) / 0.5) === u && Math.floor((ss.cz + ss.nz * off) / 0.5) === v) return true;
    }
    return false;
  };
  // Planned backing for a cleared RG0 cell (8-neighbour completeness,
  // 2026-12-13 polish round): every strictly-inward neighbour is classified.
  //  - RG0 / bump bark at that y  -> solid wall behind (no fill).
  //  - tunnel floor / bore air    -> legit bore backing.
  //  - RG1/RG2 cavity air         -> fill with bark (all such neighbours, not
  //    only the dominant-axis one: a cleared cell may otherwise stay open
  //    diagonally and read as a see-through notch).
  //  - RG>=3 (room/deep cavity)   -> cannot back; not a valid backer.
  //  - outside the tower / live tread block / reserved -> not usable.
  // Returns {fills:[{x,z}]} or null when no legal backing exists at all.
  // `reserved` is not fully populated yet at create() time; build step 6
  // re-validates everything on final voxels.
  function planBacking(x, y, z) {
    const cands = backingCandidates(x, z);
    const fills = [];
    let valid = false;
    for (const c of cands) {
      if (c.x < -half || c.x > half || c.z < -half || c.z > half) continue;
      const rg = RG(c.x, c.z, y);
      if (rg === 0 || (rg < 0 && -rg <= bumpR(ang(c.x, c.z), y))) { valid = true; continue; }
      if (rg < 1) continue;                       // exterior air: no backer
      if (rg >= 3) continue;                      // deep cavity/room
      if (isDoorFloorCell(c.x, y, c.z)) { valid = true; continue; }
      const ysSet = dfPlan.get(c.x + ',' + c.z);
      let bore = false;
      if (ysSet) for (const ys of ysSet) if (y >= ys + 1 && y <= ys + 2) bore = true;
      if (bore) { valid = true; continue; }
      if (treadBlockSet.has(c.x + ',' + y + ',' + c.z)) continue; // live tread
      valid = true;
      fills.push({ x: c.x, z: c.z });
    }
    return valid ? { fills } : null;
  }
  for (const e of surface.values()) {
    const bx = Math.floor(e.u / 2), bz = Math.floor(e.v / 2), by = stepBlockY(e.h2);
    const rgC = RG(bx, bz, by);
    if (rgC < 0) {
      // Exterior-plan tread: clear+protect dy1..3 whether or not the
      // tread block itself is a bark tooth. A bump tooth or support
      // branch may start 1..3 blocks above a tread whose own level is
      // clear (bumpF/branches are placed by y, after the stair build);
      // the protected headroom corridor keeps later systems out of the
      // walking space. DoorFloor cells are never cleared.
      if (barkStep(e.u, e.v, e.h2)) cuts.add(e.u + ',' + e.v + ',' + e.h2);
      for (let dy = 1; dy <= 3; dy++) {
        if (!isDoorFloorCell(bx, by + dy, bz)) headroom.add(bx + ',' + (by + dy) + ',' + bz);
      }
      continue;
    }
    if (rgC !== 0) continue;
    cuts.add(e.u + ',' + e.v + ',' + e.h2); // structural merge/cut entry
    // GLOBAL 3-block tread clearance (2026-12-13 polish decision): every live
    // tread that has structural RG0 bark in dy1..dy3 gets those cells cleared
    // when a legal backing exists behind them. This supersedes the old mouth
    // window / lane0-only scopes: the user requires 3 blocks of headroom over
    // EVERY tread, not only at tunnel mouths. Exceptions:
    //  - never doorFloor / legit bore air,
    //  - inside a tunnel footprint keep the bore-top lintel (y > ys+2),
    //  - never clear without a backing (RG0/bore/RG1-2 bark fill); unbacked
    //    clearing would punch the B2 see-through hole.
    const ysSetOwn = dfPlan.get(bx + ',' + bz);
    let capYs = null;
    if (ysSetOwn) {
      let best = Infinity;
      for (const ys of ysSetOwn) {
        if (by <= ys + 2 && by >= ys - 5) { const d = Math.abs(by - ys); if (d < best) { best = d; capYs = ys; } }
      }
    }
    for (let dy = 1; dy <= 3; dy++) {
      const y = by + dy;
      if (!isBarkGeoAt(bx, y, bz)) continue;              // already open
      if (isDoorFloorCell(bx, y, bz)) continue;           // tunnel floor
      let boreAir = false;
      if (ysSetOwn) for (const ys of ysSetOwn) if (y >= ys + 1 && y <= ys + 2) boreAir = true;
      if (boreAir) continue;                              // legit bore air
      if (capYs != null && y > capYs + 2) continue;       // bore-top lintel cap
      const b = planBacking(bx, y, bz);
      if (!b) {
        backingResiduals.push({ x: bx, y, z: bz, reason: 'no-backing' });
        continue;
      }
      headroom.add(bx + ',' + y + ',' + bz);
      clearedRG0.add(bx + ',' + y + ',' + bz);
      for (const f of b.fills) backingFills.add(f.x + ',' + y + ',' + f.z);
    }
  }
  // Rootstart minimal carve (rootstart round): the tread columns of the
  // rootstart stations may only be cleared through the arm above the tread,
  // dy1..dy3, and only where the current slot really is bark/root material.
  // The slot test runs in build step 1 (after generate_v2's shell write), so
  // this set only names the candidate columns, never extra cells.
  const rootCarve = new Set();
  for (const e of surface.values()) {
    const st = stations[e.src];
    if (!st || !st.rootStart) continue;
    const bx = Math.floor(e.u / 2), bz = Math.floor(e.v / 2), by = stepBlockY(e.h2);
    for (let dy = 1; dy <= 3; dy++) {
      if (!isDoorFloorCell(bx, by + dy, bz)) rootCarve.add(bx + ',' + (by + dy) + ',' + bz);
    }
  }
  // Rule 3: partial RG0 micro tread blocks that open into the cavity get a
  // bark backing behind the block too (never completing the micro quadrants).
  for (const e of surface.values()) {
    const bx = Math.floor(e.u / 2), bz = Math.floor(e.v / 2), by = stepBlockY(e.h2);
    if (RG(bx, bz, by) !== 0) continue;
    const bAll = planBacking(bx, by, bz);
    if (bAll) for (const f of bAll.fills) backingFills.add(f.x + ',' + by + ',' + f.z);
  }

  // Orphan/filler marking (definition at top of this section). Marked,
  // not deleted: they are unnecessary jitter to be under-filled later.
  // superseded=true when a later station stacked an entry 1..2 half-steps
  // above the orphan in the same half-cell column (building on top).
  for (const e of surface.values()) {
    if (isLaneEntryAt(e.u, e.v, e.src)) continue;
    let sideReach = false;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
      if (!pl) continue;
      for (const ne of pl) {
        if (Math.abs(ne.h2 - e.h2) <= 1 && isLaneEntryAt(ne.u, ne.v, ne.src)) { sideReach = true; break; }
      }
      if (sideReach) break;
    }
    if (sideReach) continue;
    let hasBelow = false, hasAbove = false;
    for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
      if (!du && !dv) continue;
      const pl = planLayers.get((e.u + du) + ',' + (e.v + dv));
      if (!pl) continue;
      for (const ne of pl) {
        if (ne.h2 === e.h2 - 1) hasBelow = true;
        if (ne.h2 === e.h2 + 1) hasAbove = true;
      }
    }
    if (!hasBelow || !hasAbove) continue;
    let superseded = false;
    const colPl = planLayers.get(e.u + ',' + e.v) || [];
    for (const ne of colPl) {
      if (ne.h2 > e.h2 && ne.h2 <= e.h2 + 2 && ne.src > e.src && ne.src <= e.src + 8) superseded = true;
    }
    orphanJitterList.push({ u: e.u, v: e.v, h2: e.h2, src: e.src, superseded, removed: false });
  }
  for (const t of trimmedEntries) {
    orphanJitterList.push({ u: t.u, v: t.v, h2: t.h2, src: t.src, superseded: false, removed: true });
  }
  for (const t of removedSpikeEntries) {
    orphanJitterList.push({ u: t.u, v: t.v, h2: t.h2, src: t.src, superseded: false, removed: true });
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
      if (RG(bx, bz, by) === 0 || (RG(bx, bz, by) < 0 && -RG(bx, bz, by) <= bumpR(ang(bx, bz), by))) bestR = r;
    }
    if (bestR < 0) return -1;
    for (let kk = 0; kk < 8; kk++) {
      const r = bestR + 0.5 + kk * 0.5;
      const bx = Math.round(r * Math.cos(a)), bz = Math.round(r * Math.sin(a));
      if (!(RG(bx, bz, by) === 0 || (RG(bx, bz, by) < 0 && -RG(bx, bz, by) <= bumpR(ang(bx, bz), by)))) return RG(bx, bz, by);
    }
    return RG(Math.round((bestR + 1) * Math.cos(a)), Math.round((bestR + 1) * Math.sin(a)), by);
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
  // rgForDoor is defined as a hoisted function near barkAt (doorSquares is called earlier in create()).
  // FORK (tree-stack): radial bore to r_term+1.5, then (only when the rotated
  // room tunnel azimuth is >10deg off the door azimuth) a tangential leg along
  // the r_term circle (r_term = R_room-3) to the tunnel azimuth, then radial
  // inward along the tunnel spoke until all squares are RG_room>=3. Rotation
  // per floor follows DESIGN SS3.3: rot = 90deg * argmin_m |wrap180(tunnelPlan
  // + m*90 - doorDeg)|, computed here from ctx.roomTunnelDeg. Residual <=10deg
  // floors keep the plain radial march (diagonal squares meet the spoke).
  function doorSquares(dr) {
    const out = [];
    const isGrand = alignK > 0 && dr.k === alignK;
    const rStart = Math.hypot(dr.cx, dr.cz) - BW_BLOCKS * (isGrand ? 0.35 : 0.6);
    const sx = -dr.nx * rStart, sz = -dr.nz * rStart;
    const sqAt = (px, pz) => { const x0 = Math.round(px - 0.5), z0 = Math.round(pz - 0.5);
      return [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]]; };
    const ys = dr.ys != null ? dr.ys : y0 + dr.k * S;
    const Rroom = (ctx.roomR && ctx.roomR[dr.k - 1]) || bandRofY(ys);
    const rTerm = Rroom - 3;
    let residualDeg = 0, haveTunnel = false;
    if (ctx.roomTunnelDeg && ctx.roomTunnelDeg[dr.k - 1] != null) {
      haveTunnel = true;
      const doorDeg = ang(dr.cx, dr.cz) * 180 / Math.PI;
      let bestRes = 1e9;
      for (let m = 0; m < 4; m++) {
        const res = ((ctx.roomTunnelDeg[dr.k - 1] + m * 90 - doorDeg + 180) % 360 + 360) % 360 - 180;
        if (Math.abs(res) < Math.abs(bestRes)) bestRes = res;
      }
      residualDeg = bestRes;
    }
    if (!haveTunnel || Math.abs(residualDeg) <= 10) {
      for (let q = 0; q <= 20; q += 0.5) {
        const px = sx + dr.nx * q, pz = sz + dr.nz * q;
        const sq = sqAt(px, pz);
        out.push(sq);
        if (sq.every(([x, z]) => rgForDoor(dr, x, z) >= 3)) break;
      }
      return out;
    }
    // Radial leg: march inward until the square centre radius <= rTerm+1.5.
    let lastPx = sx, lastPz = sz;
    for (let q = 0; q <= 20; q += 0.5) {
      const px = sx + dr.nx * q, pz = sz + dr.nz * q;
      out.push(sqAt(px, pz));
      lastPx = px; lastPz = pz;
      if (Math.hypot(px, pz) <= rTerm + 1.5) break;
    }
    // Tangential leg along the rTerm circle from door azimuth to tunnel azimuth.
    const doorAz = Math.atan2(dr.cz, dr.cx);
    const targetAz = doorAz + residualDeg * Math.PI / 180;
    const stepAz = Math.sign(residualDeg) * 0.5 / Math.max(4, rTerm);
    let az = doorAz;
    for (let guard = 0; guard < 200; guard++) {
      az += stepAz;
      const done = Math.sign(residualDeg) > 0 ? az >= targetAz : az <= targetAz;
      const aUse = done ? targetAz : az;
      out.push(sqAt(rTerm * Math.cos(aUse), rTerm * Math.sin(aUse)));
      if (done) break;
    }
    // Radial-inward leg along the (rotated) tunnel azimuth to RG_room>=3.
    const ca = Math.cos(targetAz), sa = Math.sin(targetAz);
    for (let r = rTerm - 0.5; r >= 2; r -= 0.5) {
      const sq = sqAt(r * ca, r * sa);
      out.push(sq);
      if (sq.every(([x, z]) => rgForDoor(dr, x, z) >= 3)) break;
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
          const rg = rgForDoor(dr, x, z);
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
          const rg = rgForDoor(dr, x, z);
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
          if (RG(px, pz, y) === 1 && (!cav || !cav.has(px + ',' + pz))) {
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
  const barkBitsByBlock = new Map();   // geometry bark quadrants (material, Item B)
  const microMaterials = new Map();    // cellIndex -> Array(8) per-corner material
  let microCount = 0;
  for (const c of surface.values()) {
    const bx = Math.floor(c.u / 2), bz = Math.floor(c.v / 2);
    const by = stepBlockY(c.h2);
    const xb = c.u & 1, zb = c.v & 1;
    const yb = (c.h2 % 2 === 0) ? 1 : 0;
    const bit = 1 << (xb | (yb << 1) | (zb << 2));
    const bk = bx + ',' + by + ',' + bz;
    blockMasks.set(bk, (blockMasks.get(bk) || 0) | bit);
    // Bark material rule (rootstart round): a quadrant is bark if the tread
    // lands on the bark face (barkStep bump cell or structural RG>=0). The
    // voxel-slot clause (bark/barkAccent/magicRoot) is added at emit time,
    // because generate_v2 writes the bark shell after create().
    if (barkStep(c.u, c.v, c.h2) || RG(bx, bz, by) >= 0) {
      barkBitsByBlock.set(bk, (barkBitsByBlock.get(bk) || 0) | bit);
    }
    const st = stations[c.src];
    if (st && st.rootStart) rootStartPlan.add(bx + ',' + bz);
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
    // 1b. Rootstart minimal carve: ONLY the tread columns of rootstart
    //     stations, dy1..dy3, and only when the slot is actually bark/root
    //     material (the root arm). This is the "root transformed into the
    //     stair start" carve; nothing else is excavated.
    for (const bk of rootCarve) {
      if (blockMasks.has(bk) || doorFloor.has(bk)) continue;
      const [x, y, z] = bk.split(',').map(Number);
      const slot = vox[I(x, y, z)];
      if (!barkSlots || !barkSlots.includes(slot)) continue;
      air(x, y, z, true);
      protect(x, y, z);
    }
    // 2. Emit microblock stair surface
    for (const [bk, mask] of blockMasks) {
      const [x, y, z] = bk.split(',').map(Number);
      // Per-corner bark material (Item B): quadrants that land on the bark
      // face or replace bark/barkAccent/magicRoot voxels are textured as bark.
      let barkBits = barkBitsByBlock.get(bk) || 0;
      if (barkSlots && barkSlots.includes(vox[I(x, y, z)])) barkBits |= mask;
      if (barkBits && barkSlot != null) {
        const arr = new Array(8).fill(null);
        for (let b = 0; b < 8; b++) if (barkBits & (1 << b)) arr[b] = barkSlot;
        microMaterials.set(I(x, y, z), arr);
      }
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
      const rg = RG(x, z, y);
      const isBarkOrTrunk = rg >= 0 || -rg <= bumpR(ang(x, z), y);
      // Seed-2929 defect F: outside the bore proper (RG < 0), a mixed block
      // holding rel-1 arriving-tread quadrants (bottom bits 0x33) must keep
      // those quadrants. Overwriting it as a full landing block raised the
      // arriving lane by a full block and truncated its width (seed 2929
      // floor 2 block (-8,32,7)). Bore cells RG >= 0 are unaffected: they
      // still become solid floor below.
      // Click defect T1 generalisation: this applies in ANY RG<0 block,
      // including RG-1 bump-face cells (isBarkOrTrunk path). The arriving
      // tread quadrants in the block (bottom bits, rel-1 after the P4
      // door-corner continuation) keep their height; landing top bits are
      // added ONLY to quadrants carrying no tread bit at all (empty
      // quadrants), never raising a quadrant that owns a live tread.
      // A quadrant is raised to landing height only when no bit of its
      // own is present in this block.
      if (rg < 0 && blockMasks.has(bk) && (blockMasks.get(bk) & 0x33)) {
        const mask0 = blockMasks.get(bk);
        let mask = mask0;
        for (let xb = 0; xb < 2; xb++) for (let zb = 0; zb < 2; zb++) {
          const bBit = 1 << (xb | (zb << 2));
          const tBit = 1 << (xb | 2 | (zb << 2));
          if (!(mask0 & (bBit | tBit))) mask |= tBit;
        }
        if (mask !== mask0) { set(x, y, z, 'micro', mask, true); protect(x, y, z); }
        continue;
      }
      // T1 fallback: no tread bits in this block, but a quadrant owns a
      // live arriving tread just below (rel-2/rel-3 in the block under
      // the door floor). Do not cap it with a full landing block: add
      // landing top bits only to quadrants without such a tread below.
      if (rg < 0 && !blockMasks.has(bk)) {
        const landingH2 = 2 * (y + 1);
        let mask = 0, anyBelow = false;
        for (let xb = 0; xb < 2; xb++) for (let zb = 0; zb < 2; zb++) {
          const u = 2 * x + xb, v = 2 * z + zb;
          const pl = planLayers.get(u + ',' + v) || [];
          const below = pl.some(en => en.h2 < landingH2 && en.h2 >= landingH2 - 4);
          if (below) anyBelow = true;
          else mask |= 1 << (xb | 2 | (zb << 2));
        }
        if (anyBelow) {
          if (mask) set(x, y, z, 'micro', mask, true);
          else air(x, y, z, true);
          protect(x, y, z);
          continue;
        }
      }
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
      if (RG(x, z, y) !== 0) continue;
      const isBoreAir = doorFloor.has(x + ',' + (y - 1) + ',' + z) || doorFloor.has(x + ',' + (y - 2) + ',' + z);
      if (isBoreAir) continue;
      // Click-defect bark policy: NEVER restore bark into required tread
      // headroom. A headroom cell with a live walk surface in its own plan
      // block 1..3 blocks below is authorised clearing (mouth-zone tread
      // passing under a bark tooth, backed/bore-backed in the rebuild);
      // patching it would recreate the B1/B3 teeth. Only wall cells NOT
      // above a walk surface are restored here.
      let aboveWalk = false;
      for (let dy = 1; dy <= 3 && !aboveWalk; dy++) {
        const yb = y - dy;
        for (let xb = 0; xb < 2 && !aboveWalk; xb++) for (let zb = 0; zb < 2 && !aboveWalk; zb++) {
          const pl = planLayers.get((2 * x + xb) + ',' + (2 * z + zb)) || [];
          if (pl.some(en => stepBlockY(en.h2) === yb)) aboveWalk = true;
        }
      }
      if (aboveWalk) continue;
      set(x, y, z, 'bark', 0, true);
      protect(x, y, z);
    }
    // 6. Final backing / repair (2026-12-13 clearance policy). Re-validate
    //    every cleared RG0 cell and every planned backing fill against the
    //    FINAL voxels (systems/doors are placed by now). A clear whose inward
    //    neighbour is a live tread / reserved / deep cavity again gets bark
    //    restored (never leave an unbacked hole); a fill only writes into
    //    still-air, un-reserved cells. Backing bark is protected so later
    //    balcony/branch systems cannot reopen it.
    {
      const boreSet = new Set((doorCells || []).map(c => c[0] + ',' + c[1] + ',' + c[2]));
      const getV = (x, y, z) => (x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H) ? vox[I(x, y, z)] : 0;
      const finalBacking = (x, y, z) => {
        const cands = backingCandidates(x, z);
        const fills = [];
        let valid = false;
        for (const c of cands) {
          if (c.x < -half || c.x > half || c.z < -half || c.z > half) continue;
          const rg = RG(c.x, c.z, y);
          if (rg === 0 || (rg < 0 && -rg <= bumpR(ang(c.x, c.z), y))) { valid = true; continue; }
          if (rg < 1) continue;
          if (rg >= 3) continue;                       // deep cavity/room
          const ck = c.x + ',' + y + ',' + c.z;
          if (doorFloor.has(ck) || boreSet.has(ck)) { valid = true; continue; }
          if (blockMasks.has(ck)) continue;            // live tread block
          if (getV(c.x, y, c.z) !== 0) { valid = true; continue; }
          if (reserved.has(rkey(c.x, y, c.z))) continue;
          valid = true;
          fills.push(c);
        }
        return valid ? { fills } : null;
      };
      let filled = 0, restored = 0, skipped = 0;
      for (const k of clearedRG0) {
        const [x, y, z] = k.split(',').map(Number);
        if (getV(x, y, z) !== 0) continue;             // not actually aired
        const b = finalBacking(x, y, z);
        if (!b) {
          // Never restore bark into required tread headroom (ITEM 3/7): if
          // this cell sits dy1..3 above a live walk surface, patching it back
          // would re-create the blocked-tread class. Leave it aired and list
          // the residual instead (final audits surface it).
          let aboveWalk = false;
          for (let dy = 1; dy <= 3 && !aboveWalk; dy++) {
            const yb = y - dy;
            for (let xb = 0; xb < 2 && !aboveWalk; xb++) for (let zb = 0; zb < 2 && !aboveWalk; zb++) {
              const pl = planLayers.get((2 * x + xb) + ',' + (2 * z + zb)) || [];
              if (pl.some(en => stepBlockY(en.h2) === yb)) aboveWalk = true;
            }
          }
          if (aboveWalk) {
            backingResiduals.push({ x, y, z, reason: 'final-no-backing-above-walk' });
            continue;
          }
          set(x, y, z, 'bark', 0, true);
          protect(x, y, z);
          restored++;
          backingResiduals.push({ x, y, z, reason: 'final-no-backing' });
          continue;
        }
        for (const f of b.fills) {
          const fk = f.x + ',' + y + ',' + f.z;
          if (!backingFills.has(fk)) { backingFills.add(fk); }
        }
      }
      for (const k of backingFills) {
        const [x, y, z] = k.split(',').map(Number);
        if (getV(x, y, z) !== 0) continue;             // already solid
        if (blockMasks.has(k) || doorFloor.has(k) || boreSet.has(k)) continue;
        if (reserved.has(rkey(x, y, z))) { skipped++; backingResiduals.push({ x, y, z, reason: 'reserved-fill-skipped' }); continue; }
        if (RG(x, z, y) >= 3) { skipped++; continue; }
        set(x, y, z, 'bark', 0, true);
        protect(x, y, z);
        filled++;
      }
      healCounts.backFilled = filled;
      healCounts.backRestored = restored;
      healCounts.backSkipped = skipped;
    }
    // 6b. Deep backing for 1-block recesses (polish round, ITEM 7). Two
    //     adjacent RG0 cells can both be cleared above treads (inner + outer
    //     joint columns); the outer then looks through the inner air cell into
    //     RG1 cavity one block deeper. For every cleared RG0 air cell and every
    //     inward direction, if the first inward cell is also air, require a
    //     solid/bore within one more step along the same ray; otherwise fill
    //     the deeper RG1/2 cavity cell with bark (never a tread / door / bore /
    //     reserved cell). Counts healCounts.deepBack.
    {
      const getV = (x, y, z) => (x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H) ? vox[I(x, y, z)] : 0;
      const DI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      let deep = 0;
      for (const k of clearedRG0) {
        const [x, y, z] = k.split(',').map(Number);
        if (getV(x, y, z) !== 0) continue;
        const r0 = Math.hypot(x, z);
        for (const [dx, dz] of DI) {
          let ax = x + dx, az = z + dz;
          if (Math.hypot(ax, az) >= r0 - 1e-6) continue;
          if (ax < -half || ax > half || az < -half || az > half) continue;
          if (getV(ax, y, az) !== 0) continue;            // first cell solid
          const rg1 = RG(ax, az, y);
          if (rg1 >= 3) continue;
          if (rg1 < 0) continue;                          // outside air: no wall
          if (doorFloor.has(ax + ',' + y + ',' + az) || blockMasks.has(ax + ',' + y + ',' + az)) continue;
          if (reserved.has(rkey(ax, y, az))) continue;
          // Only repair the double-cleared RG0 recess: the first inward cell
          // must itself be a cell this round cleared above a tread. A
          // pre-existing RG0 opening / bore air is not our cut (the tunnel and
          // room sight lines must stay open).
          if (!clearedRG0.has(ax + ',' + y + ',' + az)) continue;
          const ysSet1 = dfPlan.get(ax + ',' + az);
          if (ysSet1) {
            let bore1 = false;
            for (const ys of ysSet1) if (y >= ys + 1 && y <= ys + 2) bore1 = true;
            if (bore1) continue;
          }
          const bx = x + dx * 2, bz = z + dz * 2;
          if (bx < -half || bx > half || bz < -half || bz > half) continue;
          if (getV(bx, y, bz) !== 0) continue;            // deeper solid/bore: backed
          const rg2 = RG(bx, bz, y);
          if (rg2 < 1 || rg2 >= 3) continue;
          const bk2 = bx + ',' + y + ',' + bz;
          if (doorFloor.has(bk2) || blockMasks.has(bk2)) continue;
          if (reserved.has(rkey(bx, y, bz))) continue;
          set(bx, y, bz, 'bark', 0, true);
          protect(bx, y, bz);
          deep++;
        }
      }
      healCounts.deepBack = deep;
    }
    // 7. Glowstone tunnel ceilings (polish round, ITEM 2). For every
    //    door-floor column set the block directly above the bore top
    //    (ys+2 air -> ys+3 ceiling) to glowstone, scoped to the actual
    //    tunnel columns only (door-square footprint, RG >= -bump face;
    //    outside-face RG<0 approach columns are skipped). Never a live
    //    stair/tread block, a tunnel-floor cell, or a reserved system cell.
    {
      let glowCells = 0;
      const perFloor = {};
      const done = new Set();
      for (const bk of doorFloor) {
        const [x, ys, z] = bk.split(',').map(Number);
        const key = x + ',' + (ys + 3) + ',' + z;
        if (done.has(key)) continue;
        done.add(key);
        const rg = ctx.roomRG ? ctx.roomRG(Math.round((ys - y0) / S), x, z) : RG(x, z, ys);
        if (rg >= 3) continue;   // FORK: glow only over the RG<3 radial bore segment (tangential leg keeps room ceiling)
        if (!(rg >= 0 || (rg < 0 && -rg <= bumpR(ang(x, z), ys + 3)))) continue;
        if (blockMasks.has(key) || doorFloor.has(key)) continue;
        if (reserved.has(rkey(x, ys + 3, z))) continue;
        set(x, ys + 3, z, 'glow', null, true);
        protect(x, ys + 3, z);
        glowCells++;
        perFloor[ys] = (perFloor[ys] || 0) + 1;
      }
      healCounts.glow = glowCells;
      debugGlowByFloor = perFloor;
    }
    // 8. FINAL inner-lane-to-bark glue (polish round, ITEM 4). The surface
    //    inner march runs before the tunnel carve / headroom rebuild, so a
    //    few tread-level cells between lane 0 and the bark face can be left
    //    open afterwards (user: [-9,35,7], [-12,43,-1]). As the last surface
    //    step, march inward at each station's exact tread h2 until bark/RG0
    //    and fill the open half-cell(s) at that h2. Fills are tread-level
    //    only (never above the tread), stop at a solid non-micro block /
    //    tunnel floor / reserved cell, and keep the P2 transverse guard.
    {
      const getV = (x, y, z) => (x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H) ? vox[I(x, y, z)] : 0;
      let glue = 0;
      const glueResiduals = [];
      for (const st of stations) {
        if (st.skipSurface) continue;
        const by = stepBlockY(st.h2);
        const x0 = st.cx + st.nx * (-0.75), z0 = st.cz + st.nz * (-0.75);
        const seen = new Set();
        for (let d = 0.25; d <= 3.2; d += 0.25) {
          const x = x0 - st.nx * d, z = z0 - st.nz * d;
          const u = Math.floor(x / 0.5), v = Math.floor(z / 0.5);
          const ck = u + ',' + v;
          if (seen.has(ck)) continue;
          seen.add(ck);
          if (d < 0.4) continue;
          const bx = Math.floor(u / 2), bz = Math.floor(v / 2), rg = RG(bx, bz, by);
          if (rg >= 1) break;
          if (rg === 0 || (rg < 0 && -rg <= bumpR(ang(bx, bz), by))) break; // bark face
          const bk = bx + ',' + by + ',' + bz;
          if (doorFloor.has(bk)) break;
          const haveMicroBlock = blockMasks.has(bk);
          if (reserved.has(rkey(bx, by, bz)) && !haveMicroBlock) { glueResiduals.push({ x: bx, y: by, z: bz, reason: 'reserved' }); break; }
          const vv = getV(bx, by, bz);
          if (vv !== 0 && !blockMasks.has(bk)) break;      // solid non-stair block
          const xb = u & 1, zb = v & 1, yb = (st.h2 % 2 === 0) ? 1 : 0;
          const bit = 1 << (xb | (yb << 1) | (zb << 2));
          const m0 = blockMasks.get(bk) || 0;
          // A tread within one half-step in this quadrant counts as jointed
          // (the audit accepts h2+-1); only a real gap at this level is filled.
          const nearBit = (m0 & bit) ||
            (m0 & (1 << (xb | ((1 - yb) << 1) | (zb << 2))));
          if (nearBit) continue;
          let bad = false;
          for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const npl = planLayers.get((u + du) + ',' + (v + dv));
            if (!npl) continue;
            for (const ne of npl) {
              const adh = Math.abs(ne.h2 - st.h2);
              if (adh >= 3 && adh <= 4) { bad = true; break; }
            }
            if (bad) break;
          }
          if (bad) { glueResiduals.push({ x: bx, y: by, z: bz, reason: 'transverse' }); continue; }
          blockMasks.set(bk, m0 | bit);
          set(bx, by, bz, 'micro', m0 | bit, true);
          protect(bx, by, bz);
          stairTopSet.add(bk);
          microCount++;
          glue++;
          const pl = planLayers.get(ck);
          if (!pl) planLayers.set(ck, [{ u, v, h2: st.h2, src: st.idx, k: st.k, key: ck + ',' + st.h2 }]);
          else pl.push({ u, v, h2: st.h2, src: st.idx, k: st.k, key: ck + ',' + st.h2 });
        }
      }
      healCounts.glue = glue;
      debugGlueResiduals = glueResiduals;
    }
    // 9. Post-build micro heightfield repair (polish round). The glue above
    //    runs after carving and can leave adjacent inner-edge tread cells 2
    //    half-steps apart (a 1-block step along the joint strip). Rebuild the
    //    topmost micro half-cell map from the FINAL masks, and for orthogonal
    //    neighbour pairs differing by exactly 2 half-steps add the missing
    //    intermediate bit to the lower cell. Micro blocks only (never tunnel
    //    floors / stairFull / deck), guarded against creating a >2 transverse
    //    pair. Counts healCounts.topRepair.
    {
      const getV = (x, y, z) => (x >= -half && x <= half && z >= -half && z <= half && y >= 0 && y < H) ? vox[I(x, y, z)] : 0;
      // Required station-centre cells: never raise a repair bit more than one
      // half-step above a station's expected tread height in its own cell, or
      // the station tread becomes buried and the FINAL-STAIR graph misses it.
      const stationCellH2 = new Map();
      for (const st of stations) {
        if (st.skipSurface) continue;
        const k = st.cell[0] + ',' + st.cell[1];
        let arr = stationCellH2.get(k);
        if (!arr) { arr = []; stationCellH2.set(k, arr); }
        arr.push(st.h2);
      }
      let topHit = false;
      for (let pass = 0; pass < 64; pass++) {
        const topM = new Map();
        for (const [bk, mask] of blockMasks) {
          const [x, y, z] = bk.split(',').map(Number);
          for (let xb = 0; xb < 2; xb++) for (let zb = 0; zb < 2; zb++) {
            let yb = -1;
            for (let q = 1; q >= 0; q--) if (mask & (1 << (xb | (q << 1) | (zb << 2)))) { yb = q; break; }
            if (yb < 0) continue;
            const u = 2 * x + xb, v = 2 * z + zb, h2 = 2 * y + yb + 1;
            const cur = topM.get(u + ',' + v);
            if (!cur || h2 > cur) topM.set(u + ',' + v, h2);
          }
        }
        const adds = new Map();
        for (const [pk, h2] of topM) {
          const [u, v] = pk.split(',').map(Number);
          for (const [du, dv] of [[1, 0], [0, 1]]) {
            const nH = topM.get((u + du) + ',' + (v + dv));
            if (nH == null || Math.abs(nH - h2) !== 2) continue;
            const lowH = Math.min(h2, nH), midH = lowH + 1;
            const lu = nH < h2 ? u + du : u, lv = nH < h2 ? v + dv : v;
            const my = Math.floor((midH - 1) / 2), myb = (midH % 2 === 0) ? 1 : 0;
            const midBit = 1 << ((lu & 1) | (myb << 1) | ((lv & 1) << 2));
            const mbk = Math.floor(lu / 2) + ',' + my + ',' + Math.floor(lv / 2);
            const mm = blockMasks.get(mbk) || 0;
            if (mm & midBit) continue;
            // Do not bury a required station-centre tread. Only a station that
            // is still at/just below the current column top can be buried by
            // raising the top; stations far below are already covered by a
            // stacked flight and adding a top half-step does not change them.
            const sc = stationCellH2.get(lu + ',' + lv);
            if (sc && !sc.some(hh => Math.abs(hh - midH) <= 1)) {
              const curTop = topM.get(lu + ',' + lv);
              if (curTop != null && sc.some(hh => hh >= curTop - 1)) {
                healCounts.topSkipStation = (healCounts.topSkipStation || 0) + 1;
                continue;
              }
            }
            if (mm === 0) {
              const vv = getV(Math.floor(lu / 2), my, Math.floor(lv / 2));
              if (vv !== 0) continue;
              if (doorFloor.has(mbk)) continue;
              if (reserved.has(rkey(Math.floor(lu / 2), my, Math.floor(lv / 2)))) {
                // Reserved cells are normally off-limits for repairs. Exception:
                // the target plan block already carries a live stair column in
                // this flight band (the reserved slot is stair-occupied in the
                // neighbouring half-cell, e.g. cavity panel reserved beside the
                // tread). Without this the repair skips and leaves a real
                // 1-block step (c: u24v3 h148 <-> u24v4 h150).
                const bx0 = Math.floor(lu / 2), bz0 = Math.floor(lv / 2);
                let live = false;
                for (let xb = 0; xb < 2 && !live; xb++) for (let zb = 0; zb < 2; zb++) {
                  const pl = planLayers.get((2 * bx0 + xb) + ',' + (2 * bz0 + zb));
                  if (pl && pl.some(en => Math.abs(en.h2 - midH) <= 2)) { live = true; break; }
                }
                if (!live) continue;
              }
            }
            let bad = false;
            for (const [d2u, d2v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nh = topM.get((lu + d2u) + ',' + (lv + d2v));
              if (nh == null) continue;
              const d = Math.abs(nh - midH);
              if (d > 2 && d <= 4) { bad = true; break; }
            }
            if (bad) { healCounts.topSkipTrans = (healCounts.topSkipTrans || 0) + 1; continue; }
            adds.set(mbk, (adds.get(mbk) || 0) | midBit);
          }
        }
        if (!adds.size) break;
        for (const [bk, bits] of adds) {
          const [x, y, z] = bk.split(',').map(Number);
          const m = (blockMasks.get(bk) || 0) | bits;
          blockMasks.set(bk, m);
          set(x, y, z, 'micro', m, true);
          protect(x, y, z);
          stairTopSet.add(bk);
          for (let q = 0; q < 4; q++) if (bits & (1 << q)) microCount++;
          healCounts.topRepair = (healCounts.topRepair || 0) + 1;
        }
        if (pass === 63) topHit = true;
      }
      if (topHit) healCounts.topRepairSafety = (healCounts.topRepairSafety || 0) + 1;
    }
    // 11. Top-cover trim (rootstart round). A repair/glue pass can leave the
    //     topmost micro bit one half-step ABOVE the cell's own planned surface
    //     entry, hiding the planned intermediate and creating a false |dH|=2
    //     tread pair against a neighbour at that intermediate height (c:
    //     u-24v6 h86 cover over its h85 entry vs u-24v7 h84). Remove that cover
    //     bit: the higher cell then exposes its own planned entry, the pair
    //     becomes a 0.5 step. Iterated (fixpoint, max 12) because the cover
    //     chain can continue one cell along the flight. Never a station-centre
    //     tread. Counts healCounts.coverTrim.
    {
      const planH = (u, v, h) => (planLayers.get(u + ',' + v) || []).some(e => e.h2 === h);
      const exposed = new Map();   // "u,v" -> new top h2 after cover trim
      let coverTrim = 0;
      for (let pass = 0; pass < 12; pass++) {
        const topOf = new Map();
        for (const [bk, mask] of blockMasks) {
          const [x, y, z] = bk.split(',').map(Number);
          for (let xb = 0; xb < 2; xb++) for (let zb = 0; zb < 2; zb++) {
            let yb = -1;
            for (let q = 1; q >= 0; q--) if (mask & (1 << (xb | (q << 1) | (zb << 2)))) { yb = q; break; }
            if (yb < 0) continue;
            const u = 2 * x + xb, v = 2 * z + zb, h2 = 2 * y + yb + 1;
            const cur = topOf.get(u + ',' + v);
            if (!cur || h2 > cur.h2) topOf.set(u + ',' + v, { h2, by: y, yb, bx: x, bz: z });
          }
        }
        const removals = new Map();
        for (const [pk, t] of topOf) {
          const [u, v] = pk.split(',').map(Number);
          if (planH(u, v, t.h2)) continue;              // intended surface top
          if (!planH(u, v, t.h2 - 1)) continue;         // no planned intermediate to expose
          let pair = false;
          for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = topOf.get((u + du) + ',' + (v + dv));
            if (n && n.h2 === t.h2 - 2) { pair = true; break; }
          }
          if (!pair) continue;
          let stationOn = false;
          for (const st of stations) {
            if (st.cell[0] === u && st.cell[1] === v && Math.abs(st.h2 - (t.h2 - 1)) <= 1) { stationOn = true; break; }
          }
          if (stationOn) continue;
          const bit = 1 << ((u & 1) | (t.yb << 1) | ((v & 1) << 2));
          const bk = t.bx + ',' + t.by + ',' + t.bz;
          if (!((blockMasks.get(bk) || 0) & bit)) continue;
          removals.set(bk, (removals.get(bk) || 0) | bit);
          exposed.set(u + ',' + v, t.h2 - 1);
        }
        if (!removals.size) break;
        for (const [bk, bits] of removals) {
          const [x, y, z] = bk.split(',').map(Number);
          const m0 = blockMasks.get(bk) || 0, m1 = m0 & ~bits;
          if (m1 === 0) { blockMasks.delete(bk); stairTopSet.delete(bk); air(x, y, z, true); }
          else { blockMasks.set(bk, m1); set(x, y, z, 'micro', m1, true); }
          protect(x, y, z);
          for (let q = 0; q < 8; q++) if (bits & (1 << q)) microCount--;
          coverTrim++;
        }
      }
      if (coverTrim) healCounts.coverTrim = coverTrim;
    }
    // 12. Final bore re-clear (rootstart round). Glue/top-repair passes run
    //     after the tunnel carve and can re-add a tread bit inside the 2-high
    //     bore volume; the 2x2x2 contract (RG0..3 solid floor, air at ys+1/2)
    //     is absolute, so re-air any such block column. Counts healCounts.boreClear.
    {
      let boreClear = 0;
      for (const [x, y, z, rg] of doorCells) {
        if (rg < 0 || rg > 3) continue;
        if (vox[I(x, y, z)] === 0) continue;
        air(x, y, z, true);
        protect(x, y, z);
        const bk = x + ',' + y + ',' + z;
        if (blockMasks.has(bk)) { blockMasks.delete(bk); stairTopSet.delete(bk); microMaterials.delete(I(x, y, z)); }
        boreClear++;
      }
      if (boreClear) healCounts.boreClear = boreClear;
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
        kind: st.kind, rootStart: !!st.rootStart,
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
    const orphanJitter = orphanJitterList.map(o => {
      const bx = Math.floor(o.u / 2), bz = Math.floor(o.v / 2), by = stepBlockY(o.h2);
      const bit = 1 << ((o.u & 1) | (((o.h2 % 2 === 0) ? 1 : 0) << 1) | ((o.v & 1) << 2));
      return {
        x: bx, y: by, z: bz, u: o.u, v: o.v, h2: o.h2, src: o.src,
        mask: blockMasks.get(bx + ',' + by + ',' + bz) || bit,
        superseded: !!o.superseded, removed: !!o.removed
      };
    });
    return { rawOuter: outer, smoothOuter: outer, inner, micro, badSteps, holes, farBark: 0, doors, path: makePath(), widths: [], orphanJitter, healCounts,
      rootStartStations: rootStartStations.map(st => ({ idx: st.idx, theta: st.theta, cx: st.cx, cz: st.cz, h2: st.h2, rC: st.rC, cell: st.cell })),
      rootStartBlockPlan: [...rootStartPlan],
      mouthBackResiduals: backingResiduals.slice(0, 200), glowByFloor: debugGlowByFloor, glueResiduals: debugGlueResiduals.slice(0, 200), departDetected: debugDepartDetected };
  }

  function result() {
    return {
      stairPath: makePath(), stairCol, stairTopSet, stairUnderSet,
      stairSteps: stations.length, microCount, cappedRises: 0,
      microMaterials, rootStartPlan,
      rootStartStations: rootStartStations.map(st => ({ idx: st.idx, theta: st.theta, cx: st.cx, cz: st.cz, h2: st.h2, rC: st.rC })),
      maxStep, violations, transMax, transViolations, sameHeightStairs: 0,
      debug: debugData
    };
  }

  return {
    rampSegs, rampHeight, landingAt, doorAngle, doorFloors, alignLand, tAlign, tEnd, alignA,
    outerRawR, envelopeR, rampInnerR, rampInnerRg, rampRg,
    prepareDoors, build,
    doorCells: () => (doorCells || (doorCells = computeDoorCells())),
    // FORK additive exports (tree-stack unit checks / merge reconstruction):
    faceOuterAt, smoothBarkR, bandRofY, doorSquares, rgForDoor,
  };
}

T.TowerStairs = { create };
})(typeof window !== 'undefined' ? window : globalThis);
