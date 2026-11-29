// Boss rework check: intro, tells, duel, tower, bell, last stand, escape, train chase, finish poster. God mode bot.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/boss2';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ids = process.argv[2] === 'coop' ? ['deuce', 'mars'] : ['mars'];
await p.evaluate((ids) => { window.__dms.start(ids, true); }, ids);
await p.waitForTimeout(300);
await p.evaluate(() => window.__dms.skipToBoss());
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const st = () => p.evaluate(() => { const g = window.__dms.game; const bf = g.bf; const bo = g.boss; return bo ? { stage: bf && bf.stage, state: bo.state, hp: bo.hp, x: Math.round(bo.x), y: Math.round(bo.y), tell: bo.tell && bo.tellKind, p3: bf && bf.phase3, tower: bf && bf.tower && bf.tower.state, chase: !!(bf && bf.chase), cam: Math.round(g.camX), scene: window.__dms.scene, heroes: g.heroes.map((h) => [Math.round(h.x), Math.round(h.y), h.state]) } : null; });
// bot: walk toward the boss, shoot at him, aim up when he's high
const bot = (fire) => p.evaluate((fire) => { const g = window.__dms.game; const T = window.__dms.testInput; g.heroes.forEach((h, i) => { const bo = g.boss; if (!bo) return; const dx = bo.x - h.x, dy = bo.y - h.y; T['bot' + i] = { x: Math.abs(dx) > 300 ? Math.sign(dx) : 0, y: dy < -60 ? -1 : 0, fire: fire && Math.random() < 0.6, jump: dy < -100 && Math.random() < 0.05 }; }); }, fire);
await p.waitForTimeout(200); await shot('01-intro-coin');
await p.waitForTimeout(1500); await shot('02-intro-line');
await p.waitForTimeout(1600); await shot('03-draw');
console.log('after intro', JSON.stringify(await st()));
// fight for a while
let tellShot = false;
for (let i = 0; i < 30; i++) { await bot(true); await p.waitForTimeout(250); const s = await st(); if (s.tell && !tellShot) { tellShot = true; await shot('04-tell-' + s.tell); } }
console.log('fight', JSON.stringify(await st()));
// bell
await p.evaluate(() => { const g = window.__dms.game; const L = g.bf.bell; g.bullets.push({ x: L.x - 30, y: L.y + 30, vx: 900, vy: 0, life: 1, dmg: 1, pierce: false, foe: false, kind: 'deuce', hit: new Set(), r: 4, t: 0, owner: g.heroes[0] }); });
await p.waitForTimeout(250); await shot('05-bell'); console.log('bell', JSON.stringify(await st()));
// tower legs
await p.evaluate(() => { const g = window.__dms.game; const T = g.bf.tower; for (let k = 0; k < 7; k++) g.bullets.push({ x: T.b.x - 40 - k * 30, y: 430, vx: 1400, vy: 0, life: 1, dmg: 1, pierce: false, foe: false, kind: 'deuce', hit: new Set(), r: 4, t: 0, owner: g.heroes[0] }); });
await p.waitForTimeout(700); await shot('09-tower-fall');
await p.waitForTimeout(500); await shot('10-flood'); console.log('tower', JSON.stringify(await st()));
for (let i = 0; i < 12; i++) { await bot(true); await p.waitForTimeout(250); }
// escape
await p.evaluate(() => { const g = window.__dms.game; g.boss.hp = 43; });
for (let i = 0; i < 30; i++) { await bot(false); await p.waitForTimeout(200); const s = await st(); if (s.stage === 'escape') break; }
await p.waitForTimeout(400); await shot('13-escape'); console.log('escape', JSON.stringify(await st()));
await p.waitForTimeout(3000); await shot('14-chase'); console.log('chase', JSON.stringify(await st()));
// the carriages, the duel finisher and the poster are covered by tools/carriages.mjs

await p.waitForTimeout(4000); console.log('scene', await p.evaluate(() => window.__dms.scene)); await shot('18-clear');
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
