// Kneel check: Down on a roof before shooting = kneel and shoot down; already shooting = stay standing. Plus a double-jump frame.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/kneel';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
for (const id of ['deuce', 'mars']) {
  await p.evaluate((id) => { window.__dms.start([id], true); const g = window.__dms.game; g.waveI = 99; g.banner = null; g.foes = []; }, id);
  await p.waitForTimeout(200);
  const put = () => p.evaluate(() => { const g = window.__dms.game; const pl = g.plats.find((q) => q.x0 > 250 && q.x0 < 300); const h = g.heroes[0]; h.x = pl.x1 - 40; h.y = pl.y; h.plat = pl; h.onGround = true; h.vy = 0; h.state = 'normal'; h.face = 1; h.firing = 0; window.__dms.testInput.bot0 = {}; });
  const look = () => p.evaluate(() => { const h = window.__dms.game.heroes[0]; const b = window.__dms.game.bullets.filter((x) => !x.foe).slice(-1)[0]; return { frame: h.frame, kneel: h.kneelL, x: Math.round(h.x), bullet: b ? [Math.round(b.vx), Math.round(b.vy)] : null }; });
  await put(); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__dms.testInput.bot0 = { y: 1 }; }); await p.waitForTimeout(40); const mid = await look();
  await p.waitForTimeout(300); const steep = await look(); await p.screenshot({ path: `${OUT}/${id}-kneel70.png` });
  await p.evaluate(() => { window.__dms.testInput.bot0 = { y: 1, x: 1 }; }); await p.waitForTimeout(300); const diag = await look();
  await p.evaluate(() => { window.__dms.testInput.bot0 = { y: 1, x: 1, fire: true }; }); await p.waitForTimeout(120); const fired = await look(); await p.screenshot({ path: `${OUT}/${id}-kneel45-fire.png` });
  await p.evaluate(() => { window.__dms.testInput.bot0 = {}; }); await p.waitForTimeout(600); await put(); await p.waitForTimeout(200);
  await p.evaluate(() => { window.__dms.testInput.bot0 = { fire: true }; }); await p.waitForTimeout(150);
  await p.evaluate(() => { window.__dms.testInput.bot0 = { fire: true, y: 1 }; }); await p.waitForTimeout(250); const stand = await look(); await p.screenshot({ path: `${OUT}/${id}-standing-down.png` });
  console.log(id, JSON.stringify({ mid, steep, diag, fired, stand }));
  // double jump mid-flip
  await p.evaluate(() => { const g = window.__dms.game; const h = g.heroes[0]; h.x = g.camX + 300; h.y = 468; h.plat = null; h.onGround = true; window.__dms.testInput.bot0 = { jump: true }; });
  await p.waitForTimeout(200); await p.evaluate(() => { window.__dms.testInput.bot0 = {}; }); await p.waitForTimeout(60);
  await p.evaluate(() => { window.__dms.testInput.bot0 = { jump: true }; }); await p.waitForTimeout(90); await p.screenshot({ path: `${OUT}/${id}-djump.png` });
  await p.evaluate(() => { window.__dms.testInput.bot0 = {}; window.__dms.setScene && window.__dms.setScene('title'); }); await p.waitForTimeout(300);
}
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
