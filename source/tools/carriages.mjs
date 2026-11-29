// Train: six carriages of outlaws (window shooters + runners), camera held per car, then the 3-2-1 duel on the roof.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/cars';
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
for (let i = 0; i < 120; i++) { await wait(200); await ev(() => { const bf = window.__dms.game.bf; if (bf.ride && bf.ride.t < 24) { bf.ride.t = 24.5; bf.ride.next = 99; window.__dms.game.foes = window.__dms.game.foes.filter((f) => f.kind === 'boss'); } }); if ((await st()).stage === 'chase') break; }
await wait(2000);
console.log('civ cars', JSON.stringify(await ev(() => window.__dms.game.bf.chase.cars.map((c) => [c.civ, Math.round(c.x), Math.round(c.w), Math.round(c.plat.y), c.pax.length]))));
// a stray shot into a passenger window costs $500
console.log('pax hit', JSON.stringify(await ev(() => { const g = window.__dms.game, c = g.bf.chase.cars.find((c) => c.civ === 0), p = c.pax[2]; const h = g.heroes[0]; const s0 = h.score; const used = g.bf.paxHit({ x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, vx: 0, owner: h, kind: 'deuce' }, (p.x0 + p.x1) / 2); return [used, s0 - h.score, p.hit > 0, g.x.stats.folk]; })));
// bot: walk right; when outlaws are about, aim at the nearest one (down-diagonal if he's below)
const bot = () => ev(() => { const g = window.__dms.game, T = window.__dms.testInput; g.heroes.forEach((h, i) => { if (h.devId === 'cpu') return; const fs = g.foes.filter((f) => f.kind !== 'boss' && !f.dead && f.state !== 'gone'); let near = null, d = 1e9; for (const f of fs) { const dd = Math.abs(f.x - h.x); if (dd < d) { d = dd; near = f; } } if (!near) { T['bot' + i] = { x: 1 }; return; } const dx = near.x - h.x, below = near.y - h.y > 40; T['bot' + i] = { x: below ? (Math.abs(dx) < 120 ? -Math.sign(dx) : Math.sign(dx) * 0.6) : (Math.abs(dx) > 420 ? Math.sign(dx) : 0), y: below ? 1 : 0, fire: Math.random() < 0.7, jump: !below && near.kind === 'knife' && Math.abs(dx) < 90 }; }); });
const seen = new Set(); let lockedCams = [];
for (let i = 0; i < 400; i++) {
  await bot(); await wait(150); const s = await st();
  if (i % 10 === 9) await ev(() => { const g = window.__dms.game; for (const f of g.foes) if (f.kind !== 'boss' && !f.dead && f.st > 2.5) g.hitFoe(f, 99, g.heroes[0], 100); });
  if (s.stage === 'laststop' && !seen.has('ls')) { seen.add('ls'); await wait(1800); await shot('laststop'); console.log('laststop', JSON.stringify(await st())); }
  if (s.stage === 'chase' && (await ev(() => window.__dms.game.bf.carsDone)) && !seen.has('done')) { seen.add('done'); await wait(600); await shot('gideon-car'); console.log('cars done', JSON.stringify(await st())); await ev(() => { window.__dms.game.boss.hp = 10; }); }
  if (s.lock && !seen.has('l' + s.gate)) { seen.add('l' + s.gate); lockedCams.push([s.gate, s.cam]); }
  if (s.foes.some((x) => x.startsWith('rifle:window') || x.startsWith('rifle:act')) && !seen.has('w' + s.gate) && s.lock) { await wait(500); seen.add('w' + s.gate); await shot('car' + s.gate); console.log('car', s.gate, JSON.stringify(s)); }
  if (s.stage === 'duel') break;
}
console.log('locks', JSON.stringify(lockedCams));
const wfoes = await ev(() => window.__dms.game.foes.length);
console.log('at duel', JSON.stringify(await st()));
await ev(() => { for (const k in window.__dms.testInput) window.__dms.testInput[k] = {}; });
// count: wait for 3, 2, 1
for (let i = 0; i < 300; i++) { const s = await st(); if (s.duel && s.duel[1] === 2 && !seen.has('c2')) { seen.add('c2'); await shot('duel-2'); console.log('count', JSON.stringify(s.duel), await ev(() => [Math.round(window.__dms.game.boss.x - window.__dms.game.camX), Math.round(window.__dms.game.heroes[0].x - window.__dms.game.camX)])); } if (s.duel && s.duel[1] === 1 && !seen.has('c1')) { seen.add('c1'); await shot('duel-1'); console.log('count', JSON.stringify(s.duel)); } const d = await ev(() => { const D = window.__dms.game.bf.duel; return D ? D.t - D.cue : 9; }); if (d >= 0.15) break; await wait(50); }
await shot('duel-draw');
const hp0 = (await st()).hp;
await ev(() => { window.__dms.testInput.bot0 = { fire: true }; }); await wait(120); await ev(() => { window.__dms.testInput.bot0 = {}; });
await wait(300); await shot('duel-win'); const s1 = await st(); console.log('duel result', JSON.stringify(s1), 'hp', hp0, '->', s1.hp);
await wait(1500); await shot('duel-finish');
await wait(1800); console.log('after duel', JSON.stringify(await st())); await shot('after-duel');
// early-fire check is in a fresh duel: skip. Finish him.
for (let i = 0; i < 120; i++) { await ev(() => { const g = window.__dms.game, T = window.__dms.testInput, bo = g.boss; g.heroes.forEach((h, i) => { const dx = bo.x - h.x; T['bot' + i] = { x: Math.abs(dx) > 300 ? Math.sign(dx) : 0, y: bo.y - h.y < -60 ? -1 : 0, fire: Math.random() < 0.6 }; }); }); await wait(250); const s = await st(); if (s.stage === 'finish') { console.log('killed after', i); break; } }
await wait(4000); console.log('end', JSON.stringify(await st()), await ev(() => window.__dms.scene));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
