// Stage 2's Golden Spur saloon: in through the doors, the three rooms, out through the top-floor window. usage: node tools/saloon.mjs [fair]
// fair = the bot has to shoot everyone itself (god mode on so it can't lose); otherwise outlaws are cleared after a few seconds.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/saloon';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const FAIR = process.argv[2] === 'fair';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
await ev(() => window.__dms.start(['deuce'], true, false, 1, 2)); await wait(800);
// skip to just before the saloon with the street wave there cleared
await ev(() => { const g = window.__dms.game; g.god = true; g.camX = 2560; g.waveI = 7; g.lockWave = -1; g.pending = []; g.foes.length = 0; g.heroes[0].x = 2800; });
await wait(500); await shot('00-street-door');
const st = () => ev(() => { const g = window.__dms.game, S = g.sal, h = g.heroes[0], k = S.keep;
  return { active: S.active, done: S.done, room: S.room, phase: S.phase, wave: S.wave, fade: +S.fade.toFixed(2), cam: Math.round(g.camX), hx: Math.round(h.x), hy: Math.round(h.y),
    foes: g.foes.filter((f) => !f.dead).map((f) => f.kind[0] + (f.plat ? '^' : '')).join(''), keep: k ? k.mode + ':' + k.hp + ':' + k.state : '-', banner: g.banner && g.banner.text, covers: g.covers.filter((c) => c.at && c.hp > 0).length, hp: h.hp }; });
let seen = {}, shots = {}, last = '';
const snap = async (key) => { if (shots[key]) return; shots[key] = 1; await shot(key); };
for (let i = 0; i < 1400; i++) {
  const s = await st();
  const key = `r${s.room} ${s.phase}`; if (key !== last) { console.log(i, JSON.stringify(s)); last = key; }
  seen[key] = 1; if (s.keep) seen['keep:' + s.keep.split(':')[0]] = 1;
  // drive the hero: in the street walk to the doors; in a fight hold position and fire at the nearest outlaw; when clear walk right
  await ev(([fair, i]) => { const g = window.__dms.game, S = g.sal, h = g.heroes[0], T = window.__dms.testInput;
    if (!S.active && !S.done) { T.bot0 = { x: Math.abs(h.x - S.door) > 10 ? Math.sign(S.door - h.x) : 0 }; return; }
    if (S.done) { T.bot0 = { x: 1, fire: Math.random() < 0.3 }; return; }
    if (S.phase === 'clear' || S.phase === 'leap') { T.bot0 = { x: 1 }; return; }
    const live = g.foes.filter((f) => !f.dead); const n = live.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
    if (!n) { T.bot0 = {}; return; }
    const dx = n.x - h.x; const up = n.y < 400 ? -1 : 0;
    T.bot0 = { x: Math.abs(dx) > 260 ? Math.sign(dx) : Math.random() < 0.15 ? Math.sign(dx) : 0, y: up, fire: Math.random() < 0.6, jump: Math.random() < 0.02 };
    h.face = Math.sign(dx) || 1;
    if (!fair) for (const f of live) { f._age = (f._age || 0) + 1; if (f._age > (f.kind === 'barkeep' ? 130 : 45) && f.kind !== 'barkeep' || (f.kind === 'barkeep' && f._age > 130 && f.popY === 0)) g.hitFoe(f, 99, h, 100); }
  }, [FAIR, i]);
  if (s.room === 0 && s.phase === 'calm' && i % 3 === 0) await snap('10-bar-calm');
  if (s.keep.startsWith('aim')) await snap('11-keep-aim');
  if (s.keep.startsWith('fire')) await snap('12-keep-fire');
  if (s.keep.startsWith('fall')) await snap('13-keep-fall');
  if (s.room === 0 && s.phase === 'fight' && s.covers) await snap('14-table-flipped');
  if (s.room === 1 && s.phase === 'fight' && s.foes.includes('^')) await snap('20-hall-gallery');
  if (s.room === 2 && s.phase === 'note') await snap('30-note');
  if (s.room === 2 && s.phase === 'fight') await snap('31-trap');
  if (s.phase === 'leap') { await snap('32-leap'); }
  if (s.done && s.phase === 'out') { await wait(150); await snap('40-street-out'); }
  if (s.done && s.cam > 3100) { await snap('41-street-on'); break; }
  await wait(70);
}
console.log('final', JSON.stringify(await st()), 'waveI', await ev(() => window.__dms.game.waveI));
console.log('seen', Object.keys(seen).join(' | '));
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
