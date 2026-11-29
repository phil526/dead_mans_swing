// The horse ride: rider size and where the shots leave the gun. usage: node tools/ridefire.mjs [deuce|mars]
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/ride';
const who = process.argv[2] || 'deuce';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
await ev((w) => window.__dms.start([w], false), who); await wait(300); await ev(() => window.__dms.skipToBoss());
for (let i = 0; i < 60 && !(await ev(() => window.__dms.game.bf && window.__dms.game.bf.stage === 'fight')); i++) await wait(200);
await ev(() => { window.__dms.game.god = true; window.__dms.game.boss.hp = 43; });
for (let i = 0; i < 80 && !(await ev(() => !!window.__dms.game.bf.ride && window.__dms.game.bf.ride.t > 3)); i++) await wait(200);
await wait(1500);
for (const [name, inp] of [['fwd', { fire: true }], ['back', { fire: true, x: -1 }], ['up', { fire: true, y: -1 }]]) {
  await ev((o) => { window.__dms.testInput.bot0 = o; }, inp); await wait(260);
  const info = await ev(() => { const g = window.__dms.game, h = g.heroes[0]; const bs = g.bullets.filter((b) => !b.foe).map((b) => [Math.round(b.x - g.camX), Math.round(b.y)]); return { hx: Math.round(h.x - g.camX), hy: Math.round(h.y), face: h.face, bullets: bs.slice(-3), foes: g.foes.filter((f) => f.kind === 'rider' && !f.dead).map((f) => Math.round(f.y)) }; });
  console.log(name, JSON.stringify(info));
  await p.screenshot({ path: `${OUT}/${who}-${name}.png` });
  await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(400);
}
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
