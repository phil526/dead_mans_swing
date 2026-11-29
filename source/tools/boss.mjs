// Headless boss check: skip to the boss in god mode, a bot shoots at Gideon until the stage clears.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.evaluate(() => { window.__dms.start(['deuce'], true); });
await p.waitForTimeout(300);
await p.evaluate(() => window.__dms.skipToBoss());
let i = 0;
for (; i < 200; i++) {
  const st = await p.evaluate((i) => {
    const g = window.__dms.game; const h = g.heroes[0]; const bo = g.boss; const T = window.__dms.testInput;
    if (!bo) { T.bot0 = { x: 0 }; return 'noboss'; }
    const dx = bo.x - h.x, dy = bo.y - h.y;
    T.bot0 = { x: Math.abs(dx) > 340 ? Math.sign(dx) : (i % 6 < 1 ? Math.sign(dx) : 0), y: dy < -60 ? -1 : 0, fire: i % 2 === 0, special: i % 25 === 5 };
    return [bo.state, bo.hp, g.cleared, window.__dms.scene];
  }, i);
  if (i % 10 === 0) console.log(i, JSON.stringify(st));
  if (i === 12) await p.screenshot({ path: OUT + '/06-boss-intro.png' });
  if (i === 40) await p.screenshot({ path: OUT + '/06-boss-mid.png' });
  if (st[3] === 'clear') break;
  await p.waitForTimeout(400);
}
await p.waitForTimeout(3200); await p.screenshot({ path: OUT + '/07-clear.png' });
console.log('end', i, await p.evaluate(() => window.__dms.scene));
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
