// Headless full-stage check: a bot that aims at the nearest outlaw plays Stage 1 in god mode until the boss.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const hero = process.argv[2] || 'deuce'; const god = process.argv[3] !== 'mortal';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.evaluate(([h, g]) => window.__dms.start([h], g), [hero, god]);
let i = 0, last = '';
for (; i < 600; i++) {
  const st = await p.evaluate((i) => {
    const g = window.__dms.game; const h = g.heroes[0]; const T = window.__dms.testInput;
    const live = g.foes.filter((f) => !f.dead && f.fade > 0.5 && f.x > g.camX - 20 && f.x < g.camX + 980);
    let tgt = null, d = 1e9; for (const f of live) { const dd = Math.abs(f.x - h.x) + Math.abs(f.y - h.y); if (dd < d) { d = dd; tgt = f; } }
    // shoot dynamite first
    const dyn = g.bullets.find((b) => b.kind === 'dyn');
    let x = 1, y = 0, fire = i % 2 === 0, jump = false;
    if (tgt) {
      const dx = tgt.x - h.x, dy = (tgt.y - 50) - (h.y - 60);
      x = Math.abs(dx) > 260 ? Math.sign(dx) : (Math.abs(dx) < 90 ? -Math.sign(dx) : 0);
      if (x === 0 && Math.sign(dx) !== h.face) x = Math.sign(dx);
      if (dy < -70) { y = -1; if (Math.abs(dx) > 60 && x === 0) x = Math.sign(dx); }
      if (h.id === 'mars') fire = i % 3 === 0;
    } else if (g.lockWave >= 0) x = 0;
    if (dyn && Math.abs(dyn.x - h.x) < 300) { y = dyn.y < h.y - 120 ? -1 : 0; x = Math.sign(dyn.x - h.x) || 1; }
    jump = i % 13 === 0;
    T.bot0 = { x, y, fire, jump, special: live.length > 3 && i % 20 === 0 };
    return { cam: Math.round(g.camX), wave: g.waveI, lock: g.lockWave, live: live.length, foes: g.foes.map((f) => f.kind + ':' + f.state + '@' + Math.round(f.x) + ',' + Math.round(f.y)).join(' '), boss: !!g.boss, hp: h.hp, lives: h.lives, out: h.out, scene: window.__dms.scene };
  }, i);
  const key = st.wave + '/' + st.lock;
  if (key !== last || i % 40 === 0) { console.log(i, JSON.stringify({ cam: st.cam, wave: st.wave, lock: st.lock, live: st.live, hp: st.hp, lives: st.lives })); last = key; }
  if (i % 60 === 30) await p.screenshot({ path: `${OUT}/08-run-${hero}-${i}.png` });
  if (st.boss || st.out) { console.log('stop', JSON.stringify(st)); break; }
  if (i > 0 && i % 100 === 0) console.log('foes', st.foes);
  await p.waitForTimeout(300);
}
console.log('end', i);
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
