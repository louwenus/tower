/* Archived: the v1 generate() that used to be inlined in view.html.
   It is kept here so a rollback can restore it. The canonical v1 core is generate.js. */

/* ---------- generation (v1 fallback; generate_v2.js below replaces TowerGen.generate) ---------- */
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
      const walk = (Math.abs(x) % 4 === 0) || (Math.abs(x) <= 1 && Math.abs(z) <= 1) || (r.pr > 0 && r.pp <= 1.5);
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
 
