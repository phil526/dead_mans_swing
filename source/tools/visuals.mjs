// Train: six carriages of outlaws (window shooters + runners), camera held per car, then the 3-2-1 duel on the roof.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/vis';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ids = process.argv[2] === 'coop' ? ['deuce', 'mars'] : ['deuce'];
const cpu = process.argv[2] === 'cpu';
await p.evaluate(([ids, cpu]) => { window.__dms.start(ids, true, cpu); }, [ids, cpu]);
await p.waitForTimeout(300); await p.evaluate(() => window.__dms.skipToBoss());
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const st = () => ev(() => { const g = window.__dms.game, bf = g.bf, C = bf && bf.chase; return { stage: bf && bf.stage, hp: g.boss && g.boss.hp, gate: C && C.gate, lock: C && C.lock, left: C && C.left, cam: Math.round(g.camX), hero: g.heroes.map((h) => Math.round(h.x) + (h.devId === 'cpu' ? 'c' + h.kills + '/' + h.lives + '/' + h.hp : '')), foes: g.foes.filter((f) => f.kind !== 'boss' && !f.dead).map((f) => f.kind + ':' + f.state), duel: bf && bf.duel && [Math.round(bf.duel.t * 10) / 10, bf.countN, bf.duel.res] }; });
await wait(4500); // intro
await ev(() => { window.__dms.game.boss.hp = 43; });
for (let i = 0; i < 40; i++) { await wait(250); const s = await st(); if (s.stage === 'escape' || s.stage === 'chase') break; }
console.log('escape at 40%', JSON.stringify(await st()));
const rideShots = [3, 9, 15, 21]; for (let i = 0; i < 200; i++) { await wait(200); const rt = await ev(() => window.__dms.game.bf.ride ? window.__dms.game.bf.ride.t : -1); if (rideShots.length && rt >= rideShots[0]) { await shot('ride-' + rideShots.shift()); console.log('ride shot', rt.toFixed(1), JSON.stringify(await ev(() => window.__dms.game.bf.scen.pieces))); } if (rideShots.length) continue; await ev(() => { const bf = window.__dms.game.bf; if (bf.ride && bf.ride.t < 24) { bf.ride.t = 24.5; bf.ride.next = 99; window.__dms.game.foes = window.__dms.game.foes.filter((f) => f.kind === 'boss'); } }); if ((await st()).stage === 'chase') break; }
await wait(2000);

const bot = () => ev(() => { const g = window.__dms.game, T = window.__dms.testInput; g.heroes.forEach((h, i) => { if (h.devId === 'cpu') return; const fs = g.foes.filter((f) => f.kind !== 'boss' && !f.dead && f.state !== 'gone'); let near = null, d = 1e9; for (const f of fs) { const dd = Math.abs(f.x - h.x); if (dd < d) { d = dd; near = f; } } if (!near) { T['bot' + i] = { x: 1 }; return; } const dx = near.x - h.x, below = near.y - h.y > 40; T['bot' + i] = { x: below ? (Math.abs(dx) < 120 ? -Math.sign(dx) : Math.sign(dx) * 0.6) : (Math.abs(dx) > 420 ? Math.sign(dx) : 0), y: below ? 1 : 0, fire: Math.random() < 0.7, jump: !below && near.kind === 'knife' && Math.abs(dx) < 90 }; }); });
const seen = new Set();
const pieceOn = () => ev(() => { const g = window.__dms.game, S = g.bf.scen, off = g.camX + g.bf.chase.scroll; return S.pieces.map((p) => [p.kind, Math.round(p.x0 - off * p.par), Math.round(p.x1 - off * p.par)]); });
for (let i = 0; i < 500; i++) {
  await bot(); await wait(150); const s = await st();
  if (i % 10 === 9) await ev(() => { const g = window.__dms.game; for (const f of g.foes) if (f.kind !== 'boss' && !f.dead && f.st > 2.5) g.hitFoe(f, 99, g.heroes[0], 100); });
  if (i === 5) await shot('chase-start');
  for (const [k, a, b] of await pieceOn()) {
    const mid = (a + b) / 2;
    if (!seen.has(k + 'in') && a < 700) { seen.add(k + 'in'); await shot(k + '-in'); console.log(k, 'in', s.gate, JSON.stringify(await ev(() => window.__dms.game.bf.scen.dusk))); }
    if (!seen.has(k + 'mid') && mid < 480) { seen.add(k + 'mid'); await shot(k + '-mid'); }
  }
  if (s.stage === 'chase' && (await ev(() => window.__dms.game.bf.carsDone)) && !seen.has('done')) { seen.add('done'); await wait(600); await shot('gideon-car'); await ev(() => { window.__dms.game.boss.hp = 10; }); }
  if (s.stage === 'duel') { await wait(1500); await shot('duel'); break; }
}
console.log('end', JSON.stringify(await st()), 'dusk', await ev(() => window.__dms.game.bf.scen.dusk));
console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
