// Stages 2 and 3: walk the street, then the boss fight (sisters / Calavera), then on to the next stage.
// usage: node tools/stages.mjs [2|3]
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/stages';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const ST = +(process.argv[2] || 2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/s${ST}-${n}.png` });
await shot('title');
await ev((st) => { window.__dms.start(['deuce'], true, false, 1, st); }, ST); await wait(1200);
console.log('stage', await ev(() => [window.__dms.game.stage, window.__dms.game.blds.length, window.__dms.game.plats.length]));
await shot('start');
// walk the street: the bot moves right and shoots; screenshots every so often
let lastShot = -1e9;
for (let i = 0; i < 2200; i++) {
  const s = await ev(() => { const g = window.__dms.game, T = window.__dms.testInput; const h = g.heroes[0];
    const fs = g.foes.filter((f) => !f.dead && f.x > g.camX - 50 && f.x < g.camX + 1000);
    for (const f of fs) if (f.st > 2.5 && f.kind !== 'ruby' && f.kind !== 'garnet' && f.kind !== 'calavera') g.hitFoe(f, 99, h, 100);
    T.bot0 = { x: 1, fire: Math.random() < 0.5 }; return { cam: g.camX | 0, boss: !!g.boss, foes: fs.map((f) => f.kind + ':' + f.state), wave: g.waveI, lock: g.lockWave }; });
  if (s.cam - lastShot > 900) { lastShot = s.cam; await shot('street-' + s.cam); console.log('street', JSON.stringify(s)); }
  if (s.boss) break;
  await wait(60);
}
console.log('boss reached', await ev(() => { const g = window.__dms.game; return [g.camX | 0, g.foes.filter((f) => !f.dead).map((f) => [f.kind, f.state, f.x | 0, f.y | 0, f.fixed]), !!g.b2, g.boss && g.boss.kind, g.boss && g.boss.hp, g.heroes[0].hp]; }));
await ev(() => { window.__dms.testInput.bot0 = {}; });
await wait(1500); await shot('boss-intro');
// the fight: hero stands still and shoots; log the bosses' moves
const moves = {}; let killed = 0;
for (let i = 0; i < (process.env.LONG ? 520 : 400); i++) {
  const s = await ev(() => { const g = window.__dms.game, b2 = g.b2, T = window.__dms.testInput; const h = g.heroes[0];
    const live = b2.foes.filter((f) => !f.dead); const tg = live[0];
    // keep a working distance and always face her (a person would)
    const dx = tg ? tg.x - h.x : 0; const mv = !tg ? 0 : Math.abs(dx) > 420 ? Math.sign(dx) : Math.abs(dx) < 160 && h.x > g.camX + 80 && h.x < g.camX + 880 ? -Math.sign(dx) : 0;
    T.bot0 = tg ? { x: mv, fire: Math.random() < 0.6 && !mv, up: tg.plat && Math.abs(dx) < 200 } : {};
    if (tg && !mv) h.face = Math.sign(dx) || 1;
    return { foes: b2.foes.map((f) => [f.kind, f.state, f.hp, Math.round(f.x), Math.round(f.y), f.b.move, !!f.plat]), hp: b2.hp, max: b2.maxHp, rage: b2.rage, done: b2.done, cleared: g.cleared }; });
  for (const f of s.foes) if (f[5]) moves[f[0] + ':' + f[5]] = (moves[f[0] + ':' + f[5]] || 0) + 1;
  if (i % 40 === 0) { console.log('fight', JSON.stringify(s)); await shot('fight-' + i); }
  if (i === (process.env.LONG ? 330 : 120)) { await ev(() => { const b2 = window.__dms.game.b2; const f = b2.foes[0]; f.b.dodge = 0; window.__dms.game.hitFoe(f, 999, window.__dms.game.heroes[0], 100); }); killed++; await wait(300); await shot('first-down'); }
  if (i === (process.env.LONG ? 390 : 220)) { await ev(() => { const g = window.__dms.game; for (const f of g.b2.foes) if (!f.dead) { f.b.dodge = 0; g.hitFoe(f, 999, g.heroes[0], 100); } }); await wait(400); await shot('all-down'); }
  if (s.cleared) { console.log('cleared at', i); break; }
  await wait(70);
}
console.log('moves', JSON.stringify(moves));
// bonus round then the clear screen, then fire for the next stage
for (let i = 0; i < 120 && (await ev(() => window.__dms.scene)) !== 'bonus'; i++) await wait(200);
console.log('scene', await ev(() => window.__dms.scene));
await ev(() => { const B = window.__dms.bonusState; if (B) B.end = 3; });
for (let i = 0; i < 100 && (await ev(() => window.__dms.scene)) !== 'clear'; i++) { await ev(() => { window.__dms.testInput.bot0 = { start: true }; }); await wait(100); await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(100); }
await wait(3200); await shot('clear');
await ev(() => { window.__dms.testInput.bot0 = { fire: true }; }); await wait(150); await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(1500);
console.log('after clear', await ev(() => [window.__dms.scene, window.__dms.game && window.__dms.game.stage, window.__dms.game && window.__dms.game.heroes[0].score]));
await shot('next');
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
