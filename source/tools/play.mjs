// Headless check: title, select, a run through the stage with a bot, then the boss.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.waitForTimeout(500);
await p.screenshot({ path: OUT + '/01-title.png' });
await p.keyboard.press('Enter'); await p.waitForTimeout(400);
await p.screenshot({ path: OUT + '/02-select.png' });
await p.evaluate(() => window.__dms.start(['deuce', 'mars'], true));
const shot = async (n) => p.screenshot({ path: `${OUT}/${n}.png` });
await p.waitForTimeout(1500); await shot('03-start');
// bot: run right firing, jump now and then
const steps = Number(process.argv[3] || 40);
for (let i = 0; i < steps; i++) {
  await p.evaluate((i) => { const T = window.__dms.testInput; T.bot0 = { x: 1, fire: true, jump: i % 5 === 0, y: i % 7 === 3 ? -1 : 0 }; T.bot1 = { x: 1, fire: i % 2 === 0, jump: i % 6 === 2, move: i % 9 === 4 }; }, i);
  await p.waitForTimeout(450);
  if (i % 8 === 4) await shot('04-run-' + String(i).padStart(2, '0'));
}
const st = await p.evaluate(() => { const g = window.__dms.game; return { cam: Math.round(g.camX), wave: g.waveI, lock: g.lockWave, foes: g.foes.length, heroes: g.heroes.map((h) => [h.id, Math.round(h.x), Math.round(h.y), h.hp, h.score, h.kills]) }; });
console.log(JSON.stringify(st));
await p.evaluate(() => window.__dms.skipToBoss());
for (let i = 0; i < 16; i++) { await p.evaluate((i) => { const T = window.__dms.testInput; T.bot0 = { x: i % 4 < 2 ? 1 : -1, fire: true, y: i % 3 ? -1 : 0, jump: i % 5 === 0 }; T.bot1 = { fire: true, x: 0 }; }, i); await p.waitForTimeout(500); if (i % 4 === 3) await shot('05-boss-' + i); }
const bs = await p.evaluate(() => { const g = window.__dms.game; return { boss: g.boss && [g.boss.state, g.boss.hp, Math.round(g.boss.x), Math.round(g.boss.y)] }; });
console.log(JSON.stringify(bs));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
