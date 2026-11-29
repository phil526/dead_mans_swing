// Quick-draw timing: 3-2-1 one second apart, DRAW! on the next beat, and the player has 2 s before Gideon fires.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
async function duel(pressAt) {
  await ev(() => window.__dms.start(['deuce'], false)); await ev(() => window.__dms.skipToBoss());
  for (let i = 0; i < 60 && !(await ev(() => !!window.__dms.game.bf)); i++) await wait(200);
  await ev(() => { const g = window.__dms.game; g.bf.stage = 'fight'; g.bf.lock = false; g.boss.state = 'act'; g.boss.onGround = true; g.bf.startDuel(); });
  const log = []; let last = -1, pressed = false;
  for (let i = 0; i < 400; i++) {
    const s = await ev(() => { const bf = window.__dms.game.bf; const D = bf.duel; return D ? { t: D.t, cue: D.cue, win: D.win, n: bf.countN, res: D.res, draw: bf.drawT > 0 } : null; });
    if (!s) break;
    if (s.n !== last && s.n) { log.push(s.n + '@' + s.t.toFixed(2)); last = s.n; }
    if (s.draw && !log.some((x) => x.startsWith('DRAW'))) log.push('DRAW@' + s.t.toFixed(2));
    if (pressAt !== null && !pressed && s.t >= s.cue + pressAt) { pressed = true; await ev(() => { window.__dms.testInput.bot0 = { fire: true }; }); await wait(60); await ev(() => { window.__dms.testInput.bot0 = {}; }); }
    if (s.res) { log.push(s.res + '@' + (s.t - s.cue).toFixed(2) + ' after DRAW (window ' + s.win + ')'); break; }
    await wait(20);
  }
  return log.join('  ');
}
console.log('no press:   ', await duel(null));
console.log('press +1.7: ', await duel(1.7));
console.log('press +0.3: ', await duel(0.3));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
