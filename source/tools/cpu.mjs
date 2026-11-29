// CPU partner: plays the street with a do-nothing human, then the boss. Reports kills, deaths, distance kept.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/cpu';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
await ev(() => window.__dms.start(['deuce'], false, true));
await wait(300);
console.log('heroes', JSON.stringify(await ev(() => window.__dms.game.heroes.map((h) => [h.id, h.devId]))));
// the human walks right slowly and shoots now and then (god mode only for the human)
const st = () => ev(() => { const g = window.__dms.game; const [a, c] = g.heroes; return { cam: Math.round(g.camX), wave: g.waveI, human: [Math.round(a.x), Math.round(a.y), a.lives, a.hp], cpu: [Math.round(c.x), Math.round(c.y), c.state, c.lives, c.hp, c.kills, c.out], foes: g.foes.filter((f) => !f.dead).length, boss: !!g.boss }; });
let maxGap = 0;
for (let i = 0; i < 240; i++) {
  await ev((i) => { const g = window.__dms.game; const a = g.heroes[0]; a.inv = 1; a.hp = a.maxHp; window.__dms.testInput.bot0 = { x: g.lockWave >= 0 ? 0 : 1, fire: i % 3 === 0 }; }, i);
  await wait(200);
  const s = await st(); maxGap = Math.max(maxGap, Math.abs(s.human[0] - s.cpu[0]));
  if (i % 40 === 0) { console.log(i, JSON.stringify(s)); await p.screenshot({ path: `${OUT}/street-${i}.png` }); }
  if (s.boss) { console.log('boss reached', i); break; }
}
console.log('max gap', maxGap, JSON.stringify(await st()));
await p.screenshot({ path: `${OUT}/end.png` });
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
