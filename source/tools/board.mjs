// v18 train entrances: outlaws ride up and leap aboard, climb up the car sides, walk in over the roofs, window shooters climb out.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/board';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
await ev(() => { window.__dms.start(['deuce'], false); }); await wait(300); await ev(() => window.__dms.skipToBoss());
for (let i = 0; i < 60 && !(await ev(() => !!(window.__dms.game.bf && window.__dms.game.bf.stage === 'fight'))); i++) await wait(200);
await ev(() => { window.__dms.game.god = true; window.__dms.game.boss.hp = 43; });
for (let i = 0; i < 160; i++) { await wait(200); await ev(() => { const bf = window.__dms.game.bf; if (bf.ride && bf.ride.t < 24) { bf.ride.t = 24.5; bf.ride.next = 99; window.__dms.game.foes = window.__dms.game.foes.filter((f) => f.kind === 'boss'); } }); if (await ev(() => window.__dms.game.bf.stage === 'chase')) break; }
const seen = {}; const ENT = ['mount', 'mstand', 'leap', 'climbup', 'walkin', 'hop', 'winout'];
const counts = {}; let landed = { act: 0 };
for (let i = 0; i < 700; i++) {
  const s = await ev(() => { const g = window.__dms.game, T = window.__dms.testInput, bf = g.bf;
    const fs = g.foes.filter((f) => f.kind !== 'boss' && !f.dead);
    // walk right when nobody's about; kill outlaws only once they've arrived and stood a moment
    for (const f of fs) if (f.state === 'act' && f.st > (f.clipY !== undefined ? 4.5 : 1.6)) g.hitFoe(f, 99, g.heroes[0], 100);
    T.bot0 = fs.length ? {} : { x: 1 };
    return { dbg: fs.map((f) => [f.state, +f.st.toFixed(1), f.hp, Math.round(f.x), g.camX|0]), stage: bf.stage, gate: bf.chase && bf.chase.gate, done: bf.carsDone, foes: fs.map((f) => f.kind + ':' + f.state + (f.state === 'act' && f.plat ? '@roof' : '')), loose: bf.loose.length, ys: fs.map((f) => Math.round(f.y)) }; });
  for (const f of s.foes) { const st = f.split(':')[1].replace('@roof', ''); counts[st] = (counts[st] || 0) + 1; if (ENT.includes(st) && !seen[st]) { seen[st] = 1; const dl = { climbup: 380, mount: 1000, winout: 250, walkin: 900 }[st]; if (dl) await wait(dl); await shot('ent-' + st); console.log(i, st, JSON.stringify(s)); } }
  if (s.done && !seen.done) { seen.done = 1; await ev(() => { window.__dms.game.bf.chase.spawnT = 0; }); }
  if (s.stage !== 'chase' && s.stage !== 'escape' && s.stage !== 'ride') { console.log('stage', s.stage); if (s.stage === 'laststop' || s.stage === 'duel') { if (!seen.ls) { seen.ls = 1; } } }
  if (ENT.every((e) => seen[e])) break;
  if (i % 60 === 59) console.log('dbg', JSON.stringify(s.dbg), s.stage, s.gate);
  await wait(100);
}
console.log('seen', Object.keys(seen).join(','), 'counts', JSON.stringify(counts));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
