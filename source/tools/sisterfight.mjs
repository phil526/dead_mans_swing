// A fair fight with the Ashford Sisters: the bot keeps its distance, faces the nearest sister and fires all the time
// (no forced kills). Reports how long it takes, how often they dodged, their moves and the hits the hero took.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/sisters';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
await ev(() => window.__dms.start(['deuce'], true, false, 1, 2)); await wait(800);
await ev(() => { const g = window.__dms.game; g.camX = 5259; g.waveI = 99; g.foes.length = 0; g.heroes[0].x = 5400; });
await p.waitForFunction(() => !!window.__dms.game.b2, null, { timeout: 10000 });
const t0 = Date.now(); const moves = {}; let shots = 0; const shotAt = {};
for (let i = 0; i < 1500; i++) {
  const s = await ev(() => { const g = window.__dms.game, b2 = g.b2, T = window.__dms.testInput, h = g.heroes[0];
    const live = b2.foes.filter((f) => !f.dead && f.state === 'act'); let tg = null, best = 1e9; for (const f of live) { const d = Math.abs(f.x - h.x) + (f.plat ? 120 : 0); if (d < best) { best = d; tg = f; } }
    const dx = tg ? tg.x - h.x : 0; const mv = !tg ? 0 : Math.abs(dx) > 420 ? Math.sign(dx) : Math.abs(dx) < 180 && h.x > g.camX + 80 && h.x < g.camX + 880 ? -Math.sign(dx) : 0;
    T.bot0 = tg ? { x: mv, fire: !mv, up: !!tg.plat && Math.abs(dx) < 220 } : {}; if (tg && !mv) h.face = Math.sign(dx) || 1;
    return { hp: b2.foes.map((f) => f.hp), mv: b2.foes.map((f) => f.kind + ':' + (f.b.move || '')), dodges: b2.dodges, rage: b2.rage, taken: g.x.stats.taken, cleared: g.cleared, done: b2.done, t: g.t };
  });
  for (const m of s.mv) if (!m.endsWith(':')) moves[m] = (moves[m] || 0) + 1;
  for (const m of s.mv) { const ty = m.split(':')[1]; if ((ty === 'deadeye' || ty === 'bigbomb') && !shotAt[ty]) { shotAt[ty] = 1; await wait(500); await p.screenshot({ path: `${OUT}/fight-${ty}.png` }); } }
  if (i % 100 === 0) console.log(i, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(s));
  if (s.done || s.cleared) { console.log('DONE at', i, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(s)); break; }
  await wait(60);
}
console.log('moves', JSON.stringify(moves));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
