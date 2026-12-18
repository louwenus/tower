/* Shared tree-stack layout helpers for build_stairs.js / build_tree.js.
   Loads stack.json + each room's own plan.json (rooms stay separate, per-room editable).
   All coordinates: world x,z; world y; TG y = world y + 8 (fork rebase). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const wrap180 = d => ((d + 180) % 360 + 360) % 360 - 180;
const rad2deg = r => ((r * R2D) % 360 + 360) % 360;

function rotXZ(x, z, q) { q = ((q % 4) + 4) % 4; for (let i = 0; i < q; i++) { const nx = -z, nz = x; x = nx; z = nz; } return [x, z]; }
function rotInv(x, z, q) { return rotXZ(x, z, (4 - ((q % 4) + 4)) % 4); }

const ringCache = new Map();
function ringRG(R) {
  R = R | 0;
  if (ringCache.has(R)) return ringCache.get(R);
  const S = 61, H = 30, ring = new Int16Array(S * S), inside = new Uint8Array(S * S), dist = new Int16Array(S * S);
  const r2 = (R + 0.5) * (R + 0.5);
  for (let z = -H; z <= H; z++) for (let x = -H; x <= H; x++) if (x * x + z * z <= r2) inside[(z + H) * S + x + H] = 1;
  function bfs(srcInside) {
    dist.fill(-1); let q = [];
    for (let i = 0; i < S * S; i++) if (inside[i] === (srcInside ? 1 : 0)) { dist[i] = 0; q.push(i); }
    while (q.length) { const nq = [];
      for (const i of q) { const x = i % S, z = (i / S) | 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue; const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue; const j = nz * S + nx;
          if (dist[j] < 0) { dist[j] = dist[i] + 1; nq.push(j); } } }
      q = nq; }
    return dist.slice();
  }
  const dOut = bfs(0), dIn = bfs(1);
  for (let i = 0; i < S * S; i++) ring[i] = inside[i] ? dOut[i] - 1 : -dIn[i];
  ringCache.set(R, ring);
  return ring;
}
function ringAt(R, cx, cz, x, z) {
  const lx = Math.round(x - (cx || 0)), lz = Math.round(z - (cz || 0));
  if (lx < -30 || lx > 30 || lz < -30 || lz > 30) return -999;
  return ringRG(R)[(lz + 30) * 61 + lx + 30];
}

function loadStack(stackPath) {
  stackPath = stackPath || path.join(__dirname, 'stack.json');
  const cfg = JSON.parse(fs.readFileSync(stackPath, 'utf8'));
  const floors = cfg.floors.map(f => {
    const id = f.room;
    const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'room', id, 'plan.json'), 'utf8'));
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'room', id, 'metadata.json'), 'utf8'));
    const cs = plan.coordinateSystem || {};
    const R = (cs.trunkRadius || (meta.coordinateSystem && meta.coordinateSystem.trunkRadius) || 11) | 0;
    const elev = plan.blocks.find(b => b.role === 'elevator');
    const ex = elev ? elev.x : ((cs.elevatorOffset || {}).dx || 0);
    const ez = elev ? elev.z : ((cs.elevatorOffset || {}).dz || 0);
    const tun = (plan.openings || []).find(o => o.name === 'stairTunnel');
    const tunnelPlan = tun ? (tun.angleDeg != null ? tun.angleDeg : tun.relAngleDeg) : 0;
    const sw = meta.tunnel.stairWall;
    const mats = meta.materials || {};
    const field = meta.patterns && meta.patterns.floor && meta.patterns.floor.field;
    const fm = (field && mats[field]) || mats.floor || mats.floorBrick || mats.floorAccent;
    return {
      k: f.k | 0, id, floorY: f.floorY | 0, R,
      elevatorLocal: { dx: ex | 0, dz: ez | 0 },
      tunnelPlan: +tunnelPlan,
      stairWall: { name: sw.reg, meta: sw.meta | 0 },
      floorMat: fm ? { name: fm.reg, meta: fm.meta | 0 } : null,
      q: 0, rotDeg: 0, cx: 0, cz: 0, plan, meta, path: path.join(ROOT, 'room', id),
    };
  });
  floors.sort((a, b) => a.k - b.k);
  return { cfg, floors, neckRadius: (cfg.neckRadius != null ? cfg.neckRadius : (floors[0] ? floors[0].R : 12)) | 0 };
}

function applyRotations(stack, qArr) {
  for (const f of stack.floors) {
    const q = ((qArr[f.k - 1] % 4) + 4) % 4;
    f.q = q; f.rotDeg = q * 90;
    const [ex, ez] = rotXZ(f.elevatorLocal.dx, f.elevatorLocal.dz, q);
    // Place e = rot(local elevator) + roomCenter at world (0,0): roomCenter = -rot(elevatorLocal)
    f.cx = -ex; f.cz = -ez;
  }
}

function makeSchedule(stack) {
  const N = stack.floors.length;
  const neckR = stack.neckRadius;
  function atY(worldY) {
    const rel = worldY - 10;
    if (rel < 9) return { R: neckR, cx: 0, cz: 0, k: 0, zone: 'neck' };
    const k = Math.floor(rel / 9);
    if (k >= 1 && k <= N) {
      const base = stack.floors[k - 1], off = rel - 9 * k;
      if (off <= 6 || k === N) return { R: base.R, cx: base.cx, cz: base.cz, k, zone: off <= 6 ? 'room' : 'top', offset: off };
      const next = stack.floors[k];
      const t = (off - 6) / 3;
      return {
        R: Math.round(base.R + (next.R - base.R) * t),
        cx: Math.round(base.cx + (next.cx - base.cx) * t),
        cz: Math.round(base.cz + (next.cz - base.cz) * t),
        k: 0, zone: 'transition', fromK: k, toK: k + 1, offset: off,
      };
    }
    const last = stack.floors[N - 1];
    return { R: last.R, cx: last.cx, cz: last.cz, k: N, zone: 'top' };
  }
  const RGy = (x, z, wy) => { const b = atY(wy); return ringAt(b.R, b.cx, b.cz, x, z); };
  const RGroom = (f, x, z) => ringAt(f.R, f.cx, f.cz, x, z);
  return { atY, RGy, RGroom, N };
}

module.exports = {
  ROOT, D2R, R2D, wrap180, rad2deg, rotXZ, rotInv,
  ringRG, ringAt, loadStack, applyRotations, makeSchedule,
};
