// Roof check: put an outlaw on every building's roof spot and screenshot it.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/roofs';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.evaluate(() => { window.__dms.start(['deuce'], true); const g = window.__dms.game; g.waveI = 99; g.banner = null; });
const n = await p.evaluate(() => window.__dms.game.blds.length);
for (let i = 0; i < n; i++) {
  const info = await p.evaluate((i) => { const g = window.__dms.game; const bl = g.blds[i]; g.foes = []; g.camX = Math.max(0, Math.min(bl.x + bl.w / 2 - 480, 5070)); g.heroes[0].x = g.camX + 60;
    for (const k of ['rifle', 'bomb', 'knife']) g.spawn([k, 'roof', bl.x, 0], -3);
    return [bl.key, Math.round(bl.x), Math.round(bl.roofY), g.foes.map((f) => [f.kind, Math.round(f.y), !!f.plat])]; }, i);
  await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${String(i).padStart(2, '0')}-${info[0]}.png` }); console.log(JSON.stringify(info));
}
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
