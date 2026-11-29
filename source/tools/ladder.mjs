// Headless ladder check: climb each ladder to the top, step off onto the platform, walk along it, climb back down.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title');
for (const id of ['deuce', 'mars']) {
  await p.evaluate((id) => { window.__dms.start([id], true); const g = window.__dms.game; g.waveI = 99; g.banner = null; }, id);
  const n = await p.evaluate(() => window.__dms.game.ladders.length);
  for (let li = 0; li < n; li++) {
    await p.evaluate((li) => { const g = window.__dms.game; const L = g.ladders[li]; g.camX = Math.max(0, L.x - 480); const h = g.heroes[0]; h.x = L.x; h.y = 468; h.vy = 0; h.onGround = true; h.plat = null; h.state = 'normal'; if (L.x > 5000) { g.startBoss(); g.bf.lock = false; } window.__dms.testInput.bot0 = { y: -1 }; }, li);
    await p.waitForTimeout(2200);
    const top = await p.evaluate((li) => { const g = window.__dms.game; const h = g.heroes[0]; const L = g.ladders[li]; window.__dms.testInput.bot0 = { x: L.x < (h.plat ? (h.plat.x0 + h.plat.x1) / 2 : L.x) ? 1 : -1 }; return { state: h.state, y: Math.round(h.y), top: Math.round(L.y0), plat: !!h.plat, onGround: h.onGround }; }, li);
    if (id === 'deuce' && li === 0) await p.screenshot({ path: OUT + '/16-ladder-top.png' });
    await p.waitForTimeout(500);
    const walk = await p.evaluate(() => { const h = window.__dms.game.heroes[0]; return { y: Math.round(h.y), plat: !!h.plat, x: Math.round(h.x) }; });
    // back to the ladder and down
    await p.evaluate((li) => { const g = window.__dms.game; const L = g.ladders[li]; const h = g.heroes[0]; h.x = Math.min(Math.max(L.x, h.plat ? h.plat.x0 + 4 : L.x), h.plat ? h.plat.x1 - 4 : L.x); window.__dms.testInput.bot0 = { y: 1 }; }, li);
    await p.waitForTimeout(2200);
    const down = await p.evaluate(() => { const h = window.__dms.game.heroes[0]; window.__dms.testInput.bot0 = {}; return { y: Math.round(h.y), state: h.state }; });
    console.log(id, li, JSON.stringify({ top, walk, down }));
  }
}
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
