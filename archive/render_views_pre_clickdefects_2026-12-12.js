#!/usr/bin/env node
'use strict';
// render_views.js — builds render.html + views_debug.json from scene.json.
// Views (2026-12-12 correction):
//  - radial_* (old front_*): camera OUTSIDE tree facing inward at stair+bark.
//    front_* names kept as aliases (old views not deleted).
//  - along_*: camera NEAR THE BARK just inside/above the ribbon at the start
//    station, ~2.6 blocks above tread, looking ALONG +tangent slightly down
//    (judge jitter / joints / holes looking down the stair).
//  - HUD overlay is drawn into every screenshot; interactive render.html
//    supports CLICK on a block -> readout (block xyz, slot/mask, camera).
const fs = require('fs');
const outDir = '/tmp/opencode/stairs_render';
const scene = JSON.parse(fs.readFileSync(outDir + '/scene.json', 'utf8'));
const stations = scene.stations || [];
const doors = scene.doors || [];
const seed = scene.params ? scene.params.seed : null;
const midY = (scene.info.y0 + scene.info.yRoof) / 2;
const r2 = n => Math.round(n * 100) / 100;

function stTop(st) { return [st.cx, st.h2 / 2, st.cz]; }
function stBlock(st) { return [Math.floor(st.cell[0] / 2), Math.floor((st.h2 - 1) / 2), Math.floor(st.cell[1] / 2)]; }
function lanePoint(st, laneOff) { // laneOff blocks along outward normal from centre
  return [st.cx + st.nx * laneOff, st.h2 / 2, st.cz + st.nz * laneOff];
}
function azEl(pos, tgt) {
  const dx = pos[0] - tgt[0], dy = pos[1] - tgt[1], dz = pos[2] - tgt[2];
  return {
    azimuthDeg: r2(Math.atan2(dx, dz) * 180 / Math.PI),
    elevationDeg: r2(Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI)
  };
}
function alongDef(startIdx, ahead) {
  const st = stations[startIdx];
  const tgtSt = stations[Math.min(stations.length - 1, startIdx + (ahead || 11))];
  const inner = lanePoint(st, 0.0); // over ribbon centre, near bark side, outside the face
  const pos = [inner[0] - st.tx * 1.0, inner[1] + 2.8, inner[2] - st.tz * 1.0];
  const tp = lanePoint(tgtSt, -0.5);
  const target = [tp[0], tp[1] + 0.0, tp[2]];
  return {
    pos: pos.map(r2), target: target.map(r2), fov: 58, yC: r2(st.h2 / 2),
    kind: 'along', startStation: startIdx, targetStation: tgtSt.idx,
    focusStation: startIdx, focusBlock: stBlock(st), focusPoint: stTop(st).map(r2)
  };
}
function radialDef(st) {
  const c = stTop(st);
  const pos = [c[0] + st.nx * 17 - st.tx * 3, c[1] + 6, c[2] + st.nz * 17 - st.tz * 3];
  return {
    pos: pos.map(r2), target: [r2(c[0]), r2(c[1] + 0.2), r2(c[2])], fov: 36, yC: r2(c[1]),
    kind: 'radial', focusStation: st.idx, focusBlock: stBlock(st), focusPoint: c.map(r2)
  };
}
// --- pick straight / turn stations from actual station data -------------
function rotWindow(i, w) {
  const a = stations[Math.max(0, i - w)], b = stations[Math.min(stations.length - 1, i + w)];
  if (!a || !b) return 0;
  return Math.abs(Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx));
}
function isAxis(st) { return Math.abs(st.tx) > 0.94 || Math.abs(st.tz) > 0.94; }
let straightSt = null, turnSt = null;
if (stations.length > 40) {
  let bestScore = 1e9;
  for (let i = 20; i < stations.length - 12; i++) {
    const st = stations[i];
    if (st.skipSurface || st.kind !== 'stairs' || !isAxis(st)) continue;
    let ok = true;
    for (let j = i - 4; j <= i + 4; j++) { const s = stations[j]; if (!s || s.skipSurface || !isAxis(s)) { ok = false; break; } }
    if (!ok) continue;
    const rot = rotWindow(i, 4) + Math.abs(i - stations.length * 0.55) * 0.0002;
    if (rot < bestScore) { bestScore = rot; straightSt = st; }
  }
  let maxRot = -1;
  for (let i = 25; i < stations.length - 12; i++) {
    const st = stations[i];
    if (st.skipSurface || st.kind !== 'stairs') continue;
    let bad = false;
    for (let j = i - 4; j <= i + 4; j++) { const s = stations[j]; if (!s || s.skipSurface) { bad = true; break; } }
    if (bad) continue;
    const rot = rotWindow(i, 4);
    if (rot > maxRot) { maxRot = rot; turnSt = st; }
  }
}
// departure after floor-1 tunnel: first 'stairs' station after k1 landEnd.
// landEnd = last k=1 'land' station.
let depart1Idx = null;
{
  let landEnd = -1;
  for (const s of stations) if (s.k === 1 && s.kind === 'land') landEnd = s.idx;
  if (landEnd >= 0 && stations[landEnd + 1]) depart1Idx = landEnd + 1;
}
const DEFS = {};
function addDef(name, def) { DEFS[name] = def; }
addDef('whole', { pos: [78, midY + 30, 78], target: [0, midY, 0], fov: 38, kind: 'whole' });
addDef('whole2', { pos: [-82, midY + 18, 64], target: [0, midY, 0], fov: 38, kind: 'whole' });
addDef('side', { pos: [105, midY + 6, 0], target: [0, midY, 0], fov: 36, kind: 'whole' });
addDef('top', { pos: [0, scene.info.yRoof + 55, 0.1], target: [0, midY - 8, 0], fov: 38, kind: 'top' });
for (const d of doors) {
  const a = d.angle, r = 30;
  addDef('door' + d.k, {
    pos: [r2(Math.cos(a) * r), r2(d.ys + 7), r2(Math.sin(a) * r)],
    target: [r2(d.cx), r2(d.ys + 1.5), r2(d.cz)], fov: 32, kind: 'door',
    focusStation: null, focusBlock: [Math.round(d.cx), d.ys, Math.round(d.cz)], doorK: d.k
  });
  const r2c = 24;
  addDef('cutaway' + d.k, {
    pos: [r2(Math.cos(a - 0.35) * r2c), r2(d.ys + 14), r2(Math.sin(a - 0.35) * r2c)],
    target: [r2(d.cx * 0.6), r2(d.ys + 1), r2(d.cz * 0.6)], fov: 34, kind: 'cutaway',
    focusBlock: [Math.round(d.cx), d.ys, Math.round(d.cz)], doorK: d.k
  });
}
{
  const gd = doors.find(d => scene.info.grandBalcony && d.k === scene.info.grandBalcony.floor) || doors[4];
  if (gd) {
    const a = gd.angle, r = 38;
    const gpos = [r2(Math.cos(a) * r), r2(gd.ys + 10), r2(Math.sin(a) * r)];
    const gtgt = [r2(gd.cx), r2(gd.ys + 1.5), r2(gd.cz)];
    addDef('grand', { pos: gpos, target: gtgt, fov: 34, kind: 'grand', focusBlock: [Math.round(gd.cx), gd.ys, Math.round(gd.cz)], doorK: gd.k });
    addDef('grand_ctx', { pos: gpos, target: gtgt, fov: 34, kind: 'grand', focusBlock: [Math.round(gd.cx), gd.ys, Math.round(gd.cz)], doorK: gd.k });
  }
}
if (straightSt) {
  const d = radialDef(straightSt);
  addDef('radial_straight', d); addDef('front_straight', d);
  addDef('along_straight', alongDef(straightSt.idx - 3, 6));
}
if (turnSt) {
  const d = radialDef(turnSt);
  addDef('radial_turn', d); addDef('front_turn', d);
  addDef('along_turn', alongDef(turnSt.idx - 4, 6));
}
if (depart1Idx != null) addDef('along_depart1', alongDef(depart1Idx, 6));
if (stations.length > 3) addDef('along_bottom', alongDef(1, 6));
// fallback WITHOUT station data (old hardcoded seed-1 front views)
if (!DEFS.front_straight) {
  const fs1 = { pos: [29.5, 64.5, -5.2], target: [10.9, 58.2, -1.4], fov: 36, yC: 58.5, kind: 'radial' };
  const ft1 = { pos: [-12.8, 86.5, 26.5], target: [-5.5, 78.7, 9.7], fov: 36, yC: 79, kind: 'radial' };
  addDef('front_straight', fs1); addDef('radial_straight', fs1);
  addDef('front_turn', ft1); addDef('radial_turn', ft1);
}
// views_debug.json
const debugViews = {};
for (const [name, d] of Object.entries(DEFS)) {
  debugViews[name] = {
    view: name, kind: d.kind, seed,
    camera: d.pos, target: d.target, fov: d.fov,
    azimuthDeg: azEl(d.pos, d.target).azimuthDeg,
    elevationDeg: azEl(d.pos, d.target).elevationDeg,
    focusStation: d.focusStation != null ? d.focusStation : null,
    focusBlock: d.focusBlock || null,
    focusPoint: d.focusPoint || null,
    startStation: d.startStation != null ? d.startStation : null,
    targetStation: d.targetStation != null ? d.targetStation : null,
    doorK: d.doorK || null
  };
}
fs.writeFileSync(outDir + '/views_debug.json', JSON.stringify({ seed, views: debugViews }, null, 2));

// ---- page ----
const pageJs = `
const SCENE = __SCENE__;
const VIEW_DEFS = __DEFS__;
const q = new URLSearchParams(location.search);
const view = q.get('view') || 'whole';
const withTree = q.get('tree') === '1';
const W = 1400, H = 1050;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1018);
const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 2000);
scene.add(new THREE.AmbientLight(0xffffff, 1.35));
const d1 = new THREE.DirectionalLight(0xffffff, 1.8); d1.position.set(60, 100, 40); scene.add(d1);
const d2 = new THREE.DirectionalLight(0x88bbff, 0.8); d2.position.set(-50, 30, -60); scene.add(d2);
const doors = SCENE.doors || [];
const doorByK = new Map(doors.map(d => [d.k, d]));
const isCutaway = view.startsWith('cutaway');
const cutawayK = isCutaway ? (+view.slice(7) || 1) : 1;
const cutawayDoor = doorByK.get(cutawayK) || doors[0];
const def = VIEW_DEFS[view] || null;
const isRadial = view.startsWith('radial') || view.startsWith('front');
const isAlong = view.startsWith('along');
const yFilterC = def ? def.yC : null;
const isYFiltered = (isRadial || isAlong) && yFilterC != null;
// Micro subcells (with block meta for click readout)
const subs = []; const subMeta = [];
for (const [x, y, z, mask] of SCENE.micro) {
  if (isCutaway && (y < cutawayDoor.ys - 3 || y > cutawayDoor.ys + 3)) continue;
  if (isYFiltered && Math.abs(y - yFilterC) > 7.5) continue;
  for (let b = 0; b < 8; b++) if (mask & (1 << b)) {
    subs.push([x + ((b & 1) ? 0.25 : -0.25), y + ((b & 2) ? 0.25 : -0.25), z + ((b & 4) ? 0.25 : -0.25)]);
    subMeta.push({ x: x, y: y, z: z, key: 'micro', mask: mask, bit: b });
  }
}
const stairMat = new THREE.MeshStandardMaterial({ color: 0x35e0ff, emissive: 0x0a6a80, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.1 });
const sgeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
const smesh = new THREE.InstancedMesh(sgeo, stairMat, Math.max(1, subs.length));
{
  const m = new THREE.Matrix4();
  subs.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); smesh.setMatrixAt(i, m); });
  smesh.instanceMatrix.needsUpdate = true; scene.add(smesh);
}
let ctxMesh = null; const ctxMeta = [];
if (withTree || isCutaway || isRadial || isAlong) {
  const colors = { bark: '#5a3b22', barkAccent: '#6d4a2b', innerWall: '#3b2b20', floor: '#a08c70', metal: '#b8c4d0', metalRail: '#8894a0', stairFull: '#d4883a', catwalk: '#c47a4a', doorPanel: '#9a7a4a' };
  const list = [];
  for (const [x, y, z, key] of SCENE.context) {
    if (key === 'micro') continue;
    if (isCutaway) { if (y < cutawayDoor.ys - 1 || y > cutawayDoor.ys + 2) continue; }
    if (isYFiltered && Math.abs(y - yFilterC) > 7.5) continue;
    if (isAlong && def) { const ddx = x - def.pos[0], ddy = y - def.pos[1], ddz = z - def.pos[2]; if (ddx*ddx + ddy*ddy + ddz*ddz < 2.4) continue; }
    list.push([x, y, z, colors[key] || '#4e565e', key]);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const opaque = isCutaway || view === 'grand_ctx' || isRadial || isAlong;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, transparent: !opaque, opacity: opaque ? 1.0 : 0.18,
    depthWrite: opaque, roughness: 0.85
  });
  ctxMesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const m = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); ctxMesh.setMatrixAt(i, m); c.set(p[3]); ctxMesh.setColorAt(i, c); ctxMeta.push({ x: p[0], y: p[1], z: p[2], key: p[4] }); });
  ctxMesh.instanceMatrix.needsUpdate = true; if (ctxMesh.instanceColor) ctxMesh.instanceColor.needsUpdate = true;
  ctxMesh.renderOrder = 1; scene.add(ctxMesh);
}
const midY = (SCENE.info.y0 + SCENE.info.yRoof) / 2;
function setCam(pos, target, fov) {
  camera.fov = fov || 38; camera.updateProjectionMatrix();
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.lookAt(new THREE.Vector3(target[0], target[1], target[2]));
}
let curTarget = [0, midY, 0];
if (def) { setCam(def.pos, def.target, def.fov); curTarget = def.target; }
else if (view === 'whole') setCam([62, 72, 62], [0, midY, 0], 36);
else setCam([62, 72, 62], [0, midY, 0], 36);
renderer.render(scene, camera);
// ---- HUD (always drawn; appears in headless screenshots) ----
function fmt3(v) { return v.map(n => n.toFixed(1)).join(', '); }
function azElOf() {
  const dx = camera.position.x - curTarget[0], dy = camera.position.y - curTarget[1], dz = camera.position.z - curTarget[2];
  const az = Math.atan2(dx, dz) * 180 / Math.PI;
  const el = Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI;
  return { az: az.toFixed(1), el: el.toFixed(1) };
}
const hud = document.createElement('div');
hud.id = 'hud';
hud.style.cssText = 'position:fixed;left:10px;top:10px;z-index:10;background:rgba(5,10,16,0.82);color:#bfeaff;font:13px monospace;padding:8px 10px;border:1px solid #2a6a80;max-width:640px;white-space:pre-line;pointer-events:none;';
const ae = azElOf();
const focusTxt = def && def.focusBlock ? (' focusBlock=' + def.focusBlock.join(',') + (def.focusStation != null ? ' focusStation=' + def.focusStation : '')) : '';
hud.textContent = 'seed=' + (SCENE.params ? SCENE.params.seed : '?') + ' view=' + view + (def ? ' kind=' + def.kind : '') + focusTxt
  + '\\ncam=[' + fmt3([camera.position.x, camera.position.y, camera.position.z]) + '] target=[' + fmt3(curTarget) + ']'
  + ' az=' + ae.az + 'deg el=' + ae.el + 'deg fov=' + camera.fov + '\\nclick a block -> coords/slot/mask readout';
document.body.appendChild(hud);
const hudStatic = hud.textContent;
const clickHud = { set textContent(v) { hud.textContent = hudStatic + '\\nCLICK: ' + v; } };
window.__hudInfo = { view: view, cam: [camera.position.x, camera.position.y, camera.position.z], target: curTarget, az: ae.az, el: ae.el, def: def };
// ---- click-to-inspect (interactive use) ----
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', function (ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const targets = ctxMesh ? [smesh, ctxMesh] : [smesh];
  const hits = raycaster.intersectObjects(targets);
  const a2 = azElOf();
  let txt = 'cam=[' + fmt3([camera.position.x, camera.position.y, camera.position.z]) + '] target=[' + fmt3(curTarget) + '] az=' + a2.az + ' el=' + a2.el;
  if (hits.length) {
    const hit = hits[0];
    let meta = null, kind = '';
    if (hit.object === smesh) { meta = subMeta[hit.instanceId]; kind = 'micro subcell bit=' + (meta ? meta.bit : '?'); }
    else { meta = ctxMeta[hit.instanceId]; kind = 'context block'; }
    if (meta) {
      txt = 'CLICK block=[' + meta.x + ', ' + meta.y + ', ' + meta.z + '] slot=' + meta.key
        + (meta.mask != null ? ' mask=0x' + meta.mask.toString(16) + ' (' + kind + ')' : ' (' + kind + ')')
        + '\\n' + txt;
    }
    window.__lastClick = { meta: meta, point: [hit.point.x, hit.point.y, hit.point.z] };
  } else {
    txt = 'CLICK no block hit\\n' + txt;
    window.__lastClick = null;
  }
  clickHud.textContent = txt;
});
document.title = 'READY';
`;
const html = '<!doctype html>\n<html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#0b1018}canvas{display:block}</style></head><body>\n<script src="file:///home/mwa/code/tower/three.min.js"></script>\n<script>\n'
  + pageJs.replace('__SCENE__', JSON.stringify(scene)).replace('__DEFS__', JSON.stringify(DEFS))
  + '\n</script></body></html>';
fs.writeFileSync(outDir + '/render.html', html);
console.log('wrote render.html', (html.length / 1e6).toFixed(1) + ' MB');
console.log('views:', Object.keys(DEFS).join(' '));
console.log('straightSt', straightSt && straightSt.idx, 'turnSt', turnSt && turnSt.idx, 'depart1Idx', depart1Idx);
