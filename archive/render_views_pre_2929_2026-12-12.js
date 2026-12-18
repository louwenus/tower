#!/usr/bin/env node
'use strict';
const fs = require('fs');
const outDir = '/tmp/opencode/stairs_render';
const scene = JSON.parse(fs.readFileSync(outDir + '/scene.json', 'utf8'));

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;overflow:hidden;background:#0b1018}
canvas{display:block}
</style></head><body>
<script src="file:///home/mwa/code/tower/three.min.js"></script>
<script>
const SCENE = ${JSON.stringify(scene)};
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
// Front inspection views (user request): camera outside the stair, next to
// the tree, facing inward at stair+bark, elevated, looking slightly down.
// straight: station 118 (k6, h2=117, centre (10.96,-1.14), east face, axis
// travel +z, window st114-122) -- face-residual 0.24, away from doors/grand.
// turn: station 168 (k9, h2=158, centre (-5.53,9.67), window st164-172 with
// dominant cell-move axis switch u->v, tangent rotation 20.6deg/9 stations).
const FRONT = {
  front_straight: { pos: [29.5, 64.5, -5.2], target: [10.9, 58.2, -1.4], yC: 58.5 },
  front_turn:     { pos: [-12.8, 86.5, 26.5], target: [-5.5, 78.7, 9.7], yC: 79 }
};
const isFront = view.startsWith('front');
const frontCfg = FRONT[view] || FRONT.front_straight;

// Micro subcells
const subs = [];
for (const [x, y, z, mask] of SCENE.micro) {
  if (isCutaway && (y < cutawayDoor.ys - 3 || y > cutawayDoor.ys + 3)) continue;
  if (isFront && Math.abs(y - frontCfg.yC) > 7) continue;
  for (let b = 0; b < 8; b++) if (mask & (1 << b)) {
    subs.push([x + ((b & 1) ? 0.25 : -0.25), y + ((b & 2) ? 0.25 : -0.25), z + ((b & 4) ? 0.25 : -0.25)]);
  }
}
const stairMat = new THREE.MeshStandardMaterial({ color: 0x35e0ff, emissive: 0x0a6a80, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.1 });
const sgeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
const smesh = new THREE.InstancedMesh(sgeo, stairMat, subs.length);
{
  const m = new THREE.Matrix4();
  subs.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); smesh.setMatrixAt(i, m); });
  smesh.instanceMatrix.needsUpdate = true; scene.add(smesh);
}

// Context tree (optional, cutaway, or front views)
if (withTree || isCutaway || isFront) {
  const colors = { bark: '#5a3b22', barkAccent: '#6d4a2b', innerWall: '#3b2b20', floor: '#a08c70', metal: '#b8c4d0', metalRail: '#8894a0', stairFull: '#d4883a', catwalk: '#c47a4a', doorPanel: '#9a7a4a' };
  const list = [];
  for (const [x, y, z, key] of SCENE.context) {
    if (key === 'micro') continue;
    if (isCutaway) {
      if (y < cutawayDoor.ys - 1 || y > cutawayDoor.ys + 2) continue;
    }
    if (isFront && Math.abs(y - frontCfg.yC) > 7) continue;
    list.push([x, y, z, colors[key] || '#4e565e']);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const opaque = isCutaway || view === 'grand_ctx' || isFront;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: !opaque,
    opacity: opaque ? 1.0 : 0.18,
    depthWrite: opaque,
    roughness: 0.85
  });
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); mesh.setMatrixAt(i, m); c.set(p[3]); mesh.setColorAt(i, c); });
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.renderOrder = 1; scene.add(mesh);
}

const midY = (SCENE.info.y0 + SCENE.info.yRoof) / 2;
function setCam(pos, target, fov) {
  camera.fov = fov || 38; camera.updateProjectionMatrix();
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.lookAt(new THREE.Vector3(target[0], target[1], target[2]));
}
if (view === 'whole') setCam([62, 72, 62], [0, midY, 0], 36);
else if (view === 'whole2') setCam([-70, 60, 55], [0, midY, 0], 36);
else if (view === 'side') setCam([95, 58, 0], [0, midY, 0], 34);
else if (view === 'top') setCam([0, 155, 0.1], [0, 45, 0], 38);
else if (view.startsWith('door')) {
  const k = +view.slice(4) || 1;
  const d = doorByK.get(k) || doors[0];
  const a = d.angle;
  const r = 30;
  setCam([Math.cos(a) * r, d.ys + 7, Math.sin(a) * r], [d.cx, d.ys + 1.5, d.cz], 32);
} else if (view === 'grand' || view === 'grand_ctx') {
  const d = doorByK.get(SCENE.info.grandBalcony.floor) || doors[0];
  const a = d.angle;
  const r = 36;
  setCam([Math.cos(a) * r, d.ys + 10, Math.sin(a) * r], [d.cx, d.ys + 1.5, d.cz], 34);
} else if (isFront) {
  setCam(frontCfg.pos, frontCfg.target, 36);
} else if (isCutaway) {
  const d = cutawayDoor;
  const a = d.angle;
  const r = 24;
  setCam([Math.cos(a - 0.35) * r, d.ys + 14, Math.sin(a - 0.35) * r], [d.cx * 0.6, d.ys + 1, d.cz * 0.6], 34);
} else setCam([62, 72, 62], [0, midY, 0], 36);

renderer.render(scene, camera);
document.title = 'READY';
</script></body></html>`;
fs.writeFileSync(outDir + '/render.html', html);
console.log('wrote render.html', (html.length / 1e6).toFixed(1) + ' MB');
