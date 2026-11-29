// Headless check of street life: townsfolk, signs, lanterns, windows, saloon doors, both trains.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/life';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.mouse.click(10, 10);
await p.evaluate(() => window.__dms.start(['deuce'], true));
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const S = (f) => p.evaluate(f);
const inp = (o) => S((o) => { window.__dms.testInput.bot0 = o; }, o);
await p.evaluate(() => { window.__dms.testInput.bot0 = {}; });
await p.waitForTimeout(1200); await shot('01-start');
// townsfolk on screen?
console.log('folk', await S(() => window.__dms.game.life.folk.map((f) => [f.kind, Math.round(f.x), f.state])));
await p.waitForTimeout(1200); await shot('02-folk');
// shoot up-right under the store's signs
await S(() => { const g = window.__dms.game; g.heroes[0].x = 240; g.foes.length = 0; g.pending.length = 0; });
await p.evaluate(() => { window.__dms.testInput.bot0 = { x: 1, y: -1, fire: true }; });
await p.waitForTimeout(250); await p.evaluate(() => { window.__dms.testInput.bot0 = { fire: true, y: -1, x: 0.0001 }; });
await p.waitForTimeout(700); await shot('03-signs');
console.log('signs', await S(() => window.__dms.game.life.signs.slice(0, 3).map((s) => [s.x, +s.ang.toFixed(2), +s.av.toFixed(2)])));
console.log('wins', await S(() => window.__dms.game.life.wins.slice(0, 4).map((w) => [Math.round(w.x), Math.round(w.y), w.broken])));
// lantern at 700: stand left of it and fire diagonally
await S(() => { const g = window.__dms.game; g.heroes[0].x = 660; g.heroes[0].face = 1; });
await p.evaluate(() => { window.__dms.testInput.bot0 = { x: 1, y: -1, fire: true }; });
await p.waitForTimeout(500); await p.evaluate(() => { window.__dms.testInput.bot0 = {}; }); await shot('04-lamp-fall');
await p.waitForTimeout(500); await shot('05-lamp-fire');
console.log('lamps', await S(() => window.__dms.game.life.lamps.slice(0, 2).map((l) => [l.x, l.state, +l.fire.toFixed(1)])));
// walk through the saloon doors
await S(() => { const g = window.__dms.game; g.heroes[0].x = 1480; g.camX = 1100; });
await p.evaluate(() => { window.__dms.testInput.bot0 = { x: 1 }; });
await p.waitForTimeout(450); await shot('06-doors'); console.log('door', await S(() => window.__dms.game.life.doors.map((d) => +d.ang.toFixed(2))));
await p.evaluate(() => { window.__dms.testInput.bot0 = {}; }); await p.waitForTimeout(500); await shot('07-doors-swing');
// shoot a townsperson
const r = await S(() => { const g = window.__dms.game; const h = g.heroes[0]; h.score = 2000; g.life.folk.push({ kind: 1, x: h.x + 120, y: 468, vy: 0, dir: -1, state: 'run', st: 0, anim: 0, fade: 1, goal: null, scared: 1, cowerCd: 9 }); return g.life.folk.length; });
await p.evaluate(() => { window.__dms.testInput.bot0 = { fire: true }; }); await p.waitForTimeout(400); await p.evaluate(() => { window.__dms.testInput.bot0 = {}; });
await shot('08-innocent'); console.log('score after hitting a townsperson', await S(() => window.__dms.game.heroes[0].score), r);
// far train
await S(() => { const L = window.__dms.game.life; L.bg.next = 0; });
for (let i = 0; i < 4; i++) { await p.waitForTimeout(2500); await shot('09-bgtrain-' + i); }
console.log('bg', await S(() => { const B = window.__dms.game.life.bg; return [B.on, Math.round(B.u), B.whistled]; }));
// boss train
await S(() => window.__dms.skipToBoss()); await p.waitForTimeout(3500);
await S(() => { const g = window.__dms.game; g.boss.hp = 80; });
for (let i = 0; i < 8; i++) { await p.waitForTimeout(1200); await shot('10-train-' + i); console.log('train', await S(() => { const T = window.__dms.game.life.train; return [T.state, Math.round(T.x), Math.round(T.v), window.__dms.game.foes.filter((f) => f.onTrain && !f.dead).length]; })); }
for (let i = 0; i < 6; i++) { await p.waitForTimeout(1500); await shot('11-train-' + i); console.log('train', await S(() => { const T = window.__dms.game.life.train; return [T.state, Math.round(T.x), Math.round(T.v)]; })); }
console.log('errors', errs);
await b.close();
