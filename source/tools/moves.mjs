// Headless check of run-and-gun legs, dash + roll i-frames, barrel cover and the white death flash.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title');
const ev = (f, a) => p.evaluate(f, a);
await ev(() => { window.__dms.start(['deuce', 'mars'], false); const g = window.__dms.game; g.waveI = 99; g.banner = null; for (const h of g.heroes) h.inv = 0; });
// 1) run right aiming diagonally up, firing
await ev(() => { const T = window.__dms.testInput; T.bot0 = { x: 1, y: -1, fire: true }; T.bot1 = { x: 1, y: -1, fire: true }; });
await p.waitForTimeout(450); await p.screenshot({ path: OUT + '/10-rungun-a.png' });
await p.waitForTimeout(130); await p.screenshot({ path: OUT + '/10-rungun-b.png' });
console.log('legs', await ev(() => window.__dms.game.heroes.map((h) => [h.id, h.frame, h.legs])));
// 2) dash then roll
await ev(() => { const T = window.__dms.testInput; T.bot0 = { x: 1 }; T.bot1 = {}; });
await p.waitForTimeout(100);
await ev(() => { window.__dms.testInput.bot0 = { x: 1, move: true }; }); await p.waitForTimeout(80);
const d1 = await ev(() => { const h = window.__dms.game.heroes[0]; return [h.state, h.iframe]; });
await p.screenshot({ path: OUT + '/11-dash.png' });
await ev(() => { window.__dms.testInput.bot0 = { x: 1 }; }); await p.waitForTimeout(50);
await ev(() => { window.__dms.testInput.bot0 = { x: 1, move: true }; }); await p.waitForTimeout(220);
const d2 = await ev(() => { const h = window.__dms.game.heroes[0]; return [h.state, h.iframe, Math.round(h.st * 100) / 100]; });
await p.screenshot({ path: OUT + '/12-roll.png' });
console.log('dash', JSON.stringify(d1), 'roll', JSON.stringify(d2));
// hurt during roll? fire a foe bullet straight at him
const hit = await ev(() => { const g = window.__dms.game; const h = g.heroes[0]; const hp = h.hp; g.bullets.push({ x: h.x - 30, y: h.y - 20, vx: 600, vy: 0, life: 1, dmg: 1, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 6, t: 0 }); return hp; });
await p.waitForTimeout(150);
console.log('hp before/after roll hit', hit, await ev(() => window.__dms.game.heroes[0].hp));
await ev(() => { window.__dms.testInput.bot0 = {}; }); await p.waitForTimeout(700);
// 3) cover: put Deuce crouched behind the first barrel, rifleman to the right shooting
const cv = await ev(() => {
  const g = window.__dms.game; const c = g.covers.find((c) => c.x > g.camX + 200) || g.covers[0];
  g.camX = c.x - 400; const h = g.heroes[0]; h.x = c.x - 45; h.y = 468; h.face = 1; h.inv = 0; h.state = 'normal'; h.hp = 4;
  const m = g.heroes[1]; m.x = g.camX + 60;
  window.__dms.testInput.bot0 = { y: 1 }; window.__dms.testInput.bot1 = {};
  g.spawn(['rifle', 'R', 0, 0], -1); const f = g.foes[g.foes.length - 1]; f.x = c.x + 330; f.cd = 0.2;
  return [c.x, c.hp];
});
for (let i = 0; i < 12; i++) { await p.waitForTimeout(500); if (i === 3) await p.screenshot({ path: OUT + '/13-cover.png' }); }
console.log('cover', JSON.stringify(cv), await ev(() => { const g = window.__dms.game; return JSON.stringify({ hp: g.heroes[0].hp, covers: g.covers.filter((c) => Math.abs(c.x - g.camX - 400) < 5).map((c) => c.hp) }); }));
await p.screenshot({ path: OUT + '/14-cover-later.png' });
// 4) kill the rifleman, screenshot the white flash
await ev(() => { const g = window.__dms.game; for (const f of g.foes) if (!f.dead) g.hitFoe(f, 99, g.heroes[0], 100); });
await p.waitForTimeout(800); await p.screenshot({ path: OUT + '/15-deathflash.png' });
console.log('dead states', await ev(() => window.__dms.game.foes.map((f) => f.state + ':' + f.st.toFixed(2)).join(' ')));
await p.waitForTimeout(900);
console.log('after', await ev(() => window.__dms.game.foes.length));
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
