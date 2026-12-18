#!/usr/bin/env node
/* Orthographic plan previews of room/tree/tree.schematic -> room/tree/renders/plan-*.svg.
   Uses the view.html inline core parseNBT; no external renderer needed. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
const sb = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sb.window = sb; sb.globalThis = sb; vm.createContext(sb); vm.runInContext(core, sb);
const root = sb.TowerGen.parseNBT(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'tree', 'tree.schematic')))));
const W = root.Width, H = root.Height, L = root.Length;
const idName = new Map();
for (const [name, id] of Object.entries(root.SchematicaMapping || {})) idName.set(+id, name);
function blockAt(x, y, z) {
  const i = (y * L + z) * W + x;
  const nib = root.AddBlocks ? ((root.AddBlocks[Math.floor(i / 2)] >> ((i & 1) ? 0 : 4)) & 15) : 0;
  const id = root.Blocks[i] + (nib << 8);
  if (!id) return null;
  return idName.get(id) || idName.get(root.Blocks[i]) || null;
}
function color(name) {
  if (!name) return null;
  if (/MagicalLog|Log/.test(name)) return '#76502e';
  if (/Leaves/.test(name)) return '#4f8a3c';
  if (/glass|Glass/i.test(name)) return '#9bd8ff';
  if (/quartz/i.test(name)) return '#ede9de';
  if (/ForgeMultipart/.test(name)) return '#b7b3a8'; // micro stair/trim blocks
  if (/wood|plank|Planks/i.test(name)) return '#aa7846';
  if (/CosmeticSolid|stone|brick|obsidian|concrete|granite/i.test(name)) return '#a798c0';
  if (/elevator/i.test(name)) return '#9b59d0';
  return '#bdbdbd';
}
function writeSVG(file, w, h, cells, scale) {
  const res = []; let open = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cells[y * w + x];
    if (c) res.push(`<rect x="${x * scale}" y="${(h - 1 - y) * scale}" width="${scale}" height="${scale}" fill="${c}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w * scale} ${h * scale}">` +
    `<rect width="100%" height="100%" fill="#14151a"/>${res.join('')}</svg>`;
  fs.writeFileSync(file, svg);
  console.log('wrote', path.relative(ROOT, file), res.length, 'px');
}
const outDir = path.join(__dirname, '..', 'tree', 'renders'); fs.mkdirSync(outDir, { recursive: true });
const front = new Array(W * H).fill(null);
for (let z = 0; z < L; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = blockAt(x, y, z); if (n) front[y * W + x] = color(n); }
writeSVG(path.join(outDir, 'plan-front.svg'), W, H, front, 4);
const side = new Array(L * H).fill(null);
for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) for (let z = 0; z < L; z++) { const n = blockAt(x, y, z); if (n) side[y * L + z] = color(n); }
writeSVG(path.join(outDir, 'plan-side.svg'), L, H, side, 4);
const top = new Array(W * L).fill(null);
for (let y = 0; y < H; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) { const n = blockAt(x, y, z); if (n) top[z * W + x] = color(n); }
writeSVG(path.join(outDir, 'plan-top.svg'), W, L, top, 4);
