#!/usr/bin/env node
/* Renders plan.json -> PNGs via headless chromium + tools/render_room.html.
   Usage: node room/tools/render_all.js [roomId] [view ...]   (views: orbit interior top detail) */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const ROOMDIR = path.join(__dirname, '..');
const port = 8937;
const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
const views = process.argv.slice(only ? 3 : 2).filter(a => !a.startsWith('-'));
const useViews = views.length ? views : ['cutaway', 'interior', 'top', 'detail'];
const rooms = fs.readdirSync(ROOMDIR).filter(d => /^\d\d-/.test(d) && fs.existsSync(path.join(ROOMDIR, d, 'plan.json')))
  .filter(d => !only || d === only).sort();
const srv = cp.spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
function shot(room, view) {
  const out = path.join(ROOMDIR, room, 'renders', view + '.png');
  const url = 'http://127.0.0.1:' + port + '/room/tools/render_room.html?room=' + room + '&view=' + view;
  cp.execFileSync('chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1100,870', '--virtual-time-budget=20000', '--screenshot=' + out, url],
    { stdio: 'pipe', timeout: 90000 });
  const kb = Math.round(fs.statSync(out).size / 1024);
  console.log(room + '/' + view + '.png  ' + kb + ' KB');
}
(async () => {
  await new Promise(r => setTimeout(r, 1200));
  try { for (const room of rooms) for (const v of useViews) shot(room, v); }
  finally { srv.kill(); }
})().catch(e => { srv.kill(); console.error(e.message); process.exitCode = 1; });
