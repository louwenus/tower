#!/usr/bin/env node
/* Stair/ramp regression validator. Loads the inline v1 core from view.html and
   generate_v2.js, then runs a grid of seeds and reasonable parameters.
   Usage: node validate_stairs.js [--quick] */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'view.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.length > 1000 && /TowerGen/.test(s));
if (!core) { console.error('Could not find the inline TowerGen core in view.html'); process.exit(2); }
const sandbox = { console, TextEncoder, TextDecoder, Uint8Array, Int16Array, Math, JSON, Date, performance, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.document = undefined;
vm.createContext(sandbox);
vm.runInContext(core, sandbox, { filename: 'view.html:inline-core' });
vm.runInContext(fs.readFileSync(path.join(dir, 'stair_generator.js'), 'utf8'), sandbox, { filename: 'stair_generator.js' });
vm.runInContext(fs.readFileSync(path.join(dir, 'generate_v2.js'), 'utf8'), sandbox, { filename: 'generate_v2.js' });
const T = sandbox.TowerGen;
if (!T || typeof T.generate !== 'function') { console.error('TowerGen.generate missing'); process.exit(2); }

const quick = process.argv.includes('--quick');
const seeds = quick ? [1, 2, 3, 2929] : [1, 2, 3, 4, 5, 7, 11, 42, 777, 2929];
const variants = quick ? [
  {},
  { wallNoise: 2, stairWidth: 3, floorSpacing: 7, grandBalconyFloor: 5 },
  { wallNoise: 1, stairWidth: 2, stairGap: 2, floorSpacing: 8, grandBalconyFloor: 4, balconyEvery: 3 }
] : [
  {},
  { wallNoise: 2, stairWidth: 3, floorSpacing: 7, grandBalconyFloor: 5 },
  { wallNoise: 1, stairWidth: 2, stairGap: 2, floorSpacing: 8, grandBalconyFloor: 4, balconyEvery: 3 },
  { wallNoise: 2, stairWidth: 2, stairGap: 1, floorSpacing: 6, grandBalconyFloor: 6, doorEvery: 2 },
  { wallNoise: 1, stairWidth: 3, stairGap: 1, stairRisePerCell: 0.1875, floorSpacing: 7, grandBalconyFloor: 5 },
  { wallNoise: 2, stairWidth: 2, stairGap: 1, stairRisePerCell: 0.125, floorSpacing: 8, grandBalconyFloor: 4, balconyWidth: 4 }
];

let cases = 0, hard = 0, warned = 0;
const failures = [];
for (const seed of seeds) for (const v of variants) {
  cases++;
  const P = Object.assign({}, T.DEFAULT_PARAMS, v, { seed });
  let a;
  try { a = T.generate(P); }
  catch (e) { hard++; failures.push({ seed, v, error: e.message }); continue; }
  const c = a.info.stairStepCheck;
  let bad = c.violations > 0 || c.sameHeightStairs > 0 ||
    c.balconyArrivalStep > 0.5001 || c.balconyDepartureStep > 0.5001;
  // Catwalk must be on the balcony floors and linked to the balcony deck.
  if (a.P.floorBelts) {
    const keys = T.SLOTS.map(s => s.key);
    const cat = keys.indexOf('catwalk') + 1;
    const metal = keys.indexOf('metal') + 1;
    const rampSlots = new Set(['stairs', 'stairFull', 'stairSlab', 'micro']);
    const ramp = new Set(keys.map((k, i) => rampSlots.has(k) ? i + 1 : 0).filter(Boolean));
    const { W, L, half } = a;
    const at = (x, y, z) => (x >= -half && x <= half && z >= -half && z <= half) ? a.vox[(y * L + (z + half)) * W + (x + half)] : 0;
    const grand = a.info.grandBalcony ? a.info.grandBalcony.floor : -1;
    for (const k of a.info.balconies) {
      const ys = a.info.y0 + k * a.info.spacing;
      let catN = 0, link = 0;
      for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) {
        if (at(x, ys, z) !== cat) continue;
        catN++;
        const n = [at(x + 1, ys, z), at(x - 1, ys, z), at(x, ys, z + 1), at(x, ys, z - 1)];
        if (n.includes(metal) || (k === grand && n.some(v => ramp.has(v)))) link++;
      }
      // The grand balcony keeps its inner-gap ring by design; normal
      // balconies must link to the metal deck.
      if (catN === 0 || (k !== grand && link === 0)) bad = true;
    }
  }
  if (bad) { hard++; failures.push({ seed, v, check: c, warn: a.info.warn }); }
  if (a.info.warn.length) warned++;
}
console.log(`Ran ${cases} cases: ${hard} hard failures, ${warned} cases with warnings.`);
if (failures.length) {
  for (const f of failures.slice(0, 12)) console.log(JSON.stringify(f));
  process.exit(1);
}
console.log('OK');
