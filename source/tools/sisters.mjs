// The Ashford Sisters: combos, the swap with cover fire, both last stands, and the warnings. usage: node tools/sisters.mjs [ruby|garnet] (who falls first)
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/sisters';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const FIRST = process.argv[2] || 'garnet';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${FIRST}-${n}.png` });
await ev(() => window.__dms.start(['deuce'], true, false, 1, 2)); await wait(800);
await ev(() => { const g = window.__dms.game; g.camX = 5259; g.waveI = 99; g.foes.length = 0; g.heroes[0].x = 5400; });
await wait(400); console.log('boss', await ev(() => !!window.__dms.game.b2));
const seen = {}; let n = 0;
const log = async (i) => {
  const s = await ev(() => { const g = window.__dms.game, b2 = g.b2, T = window.__dms.testInput, h = g.heroes[0];
    // the hero walks back and forth and fires now and then
    T.bot0 = { x: Math.sin(performance.now() / 900) > 0 ? 1 : -1, fire: Math.random() < 0.3 };
    return { combo: b2.combo, beams: b2.beams.length, blaze: b2.blaze, rage: b2.rage, kegs: g.bullets.filter((q) => q.kind === 'rkeg').length, marks: g.bullets.filter((q) => q.mx !== undefined).length,
      foes: b2.foes.map((f) => [f.kind, f.state, f.hp, f.b.move, f.b.tell > 0, !!f.plat, Math.round(f.x)]), banner: g.banner && g.banner.text, heroHurt: h.hurtT, spin: b2.foes.some((f) => f.spin > 0) }; });
  for (const f of s.foes) if (f[3]) seen[f[0] + ':' + f[3]] = 1;
  if (s.kegs) seen.keg = 1; if (s.marks) seen.marker = 1; if (s.beams) seen.beams = 1; if (s.combo > 0) seen['combo'] = 1; if (s.banner) seen['banner:' + s.banner] = 1;
  return s;
};
let shots = 0; const shotN = {}, lastT = {};
for (let i = 0; i < 520; i++) {
  const s = await log(i);
  if (i === 40) await ev(() => { window.__dms.game.b2.comboT = 0; });
  if (i === 140) await ev(() => { window.__dms.game.b2.comboT = 0; });
  if (i === 240) await ev(() => { window.__dms.game.b2.swapT = 0; });
  if (i === 300) { await ev((k) => { const g = window.__dms.game; const f = g.b2.foes.find((f) => f.kind === k); f.b.dodge = 0; g.hitFoe(f, 999, g.heroes[0], 100); }, FIRST); }
  const types = [s.kegs && 'keg', s.beams && 'beams', s.marks && !s.kegs && 'mark', s.foes.some((f) => f[3] === 'charge' && f[4]) && 'charge', s.spin && 'spin', i >= 244 && i <= 262 && 'swap'].filter(Boolean);
  for (const ty of types) { const c = (shotN[ty] || 0); if (c < 2 && i - (lastT[ty] || -99) >= 5) { shotN[ty] = c + 1; lastT[ty] = i; await shot(ty + '-' + c); break; } }
  if (i % 60 === 0) console.log(i, JSON.stringify(s));
  await wait(60);
}
await ev(() => { const g = window.__dms.game; for (const f of g.b2.foes) if (!f.dead) { f.b.dodge = 0; g.hitFoe(f, 999, g.heroes[0], 100); } }); await wait(6000);
console.log('seen', Object.keys(seen).join(' '));
console.log('cleared', await ev(() => window.__dms.game.cleared));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
