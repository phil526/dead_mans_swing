// v9 features: bot runs the street in god mode, screenshots the new outlaws, checks weapons, kegs, melee, revive.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/v9';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message + e.stack)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
const mode = process.argv[2] || 'street';
if (mode === 'street') {
  await ev(() => window.__dms.start(['mars'], true));
  const seen = new Set(); let shots = 0;
  for (let i = 0; i < 700; i++) {
    await ev((i) => { const g = window.__dms.game; window.__dms.testInput.bot0 = { x: g.lockWave >= 0 ? (i % 20 < 10 ? 0.3 : -0.3) : 1, fire: i % 2 === 0, y: i % 7 === 0 ? -1 : 0 };
      g.__stuck = g.lockWave >= 0 ? (g.__stuck || 0) + 1 : 0; if (g.__stuck > 40) { for (const f of g.foes) if (!f.dead && f.kind !== 'boss') g.hitFoe(f, 99, g.heroes[0], 0); g.__stuck = 0; } }, i);
    await wait(150);
    const s = await ev(() => { const g = window.__dms.game; return { cam: Math.round(g.camX), kinds: g.foes.filter((f) => !f.dead).map((f) => f.kind + (f.bounty ? ':' + f.bounty : '')), boss: !!g.boss, w: g.heroes[0].weapon, ammo: g.heroes[0].ammo, combo: g.heroes[0].combo, stats: g.x.stats, bounty: g.x.bounty && g.x.bounty.key, kegs: g.x.kegs.filter((k) => k.dead).length, log: g.x.bountyLog }; });
    for (const k of s.kinds) if (!seen.has(k)) { seen.add(k); console.log(i, 'new', k, 'cam', s.cam); await p.screenshot({ path: `${OUT}/kind-${k.replace(':', '_')}.png` }); }
    if (s.w && !seen.has('w:' + s.w)) { seen.add('w:' + s.w); console.log(i, 'weapon', s.w); await p.screenshot({ path: `${OUT}/weapon-${s.w}.png` }); }
    if (i % 50 === 0) console.log(i, JSON.stringify(s));
    if (s.boss) { console.log('boss reached', i, JSON.stringify(s)); break; }
  }
  await p.screenshot({ path: `${OUT}/street-end.png` });
} else if (mode === 'unit') {
  await ev(() => window.__dms.start(['deuce', 'mars'], false));
  await wait(400);
  // weapons
  const r1 = await ev(async () => { const g = window.__dms.game; const h = g.heroes[0]; g.x.giveWeapon(h, 'scatter'); const n0 = g.bullets.length; h.fireCd = 0; g.heroFire ? 0 : 0; return { w: h.weapon, ammo: h.ammo }; });
  console.log('give', JSON.stringify(r1));
  for (let i = 0; i < 4; i++) { await ev(() => { window.__dms.testInput.bot0 = { fire: true }; }); await wait(80); await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(450); }
  console.log('after 4 scatter shots ammo', await ev(() => window.__dms.game.heroes[0].ammo));
  await p.screenshot({ path: `${OUT}/u-scatter.png` });
  // keg: put one in front of the hero and shoot it
  const k = await ev(() => { const g = window.__dms.game; const h = g.heroes[0]; h.weapon = ''; const k = g.x.kegs[0]; k.x = h.x + 200; g.spawn(['rifle', 'R', 0, 0], -1); const f = g.foes[g.foes.length - 1]; f.x = h.x + 230; f.state = 'act'; f.fade = 1; h.face = 1; return k.x; });
  await p.screenshot({ path: `${OUT}/u-keg0.png` });
  for (let i = 0; i < 6; i++) { await ev(() => { window.__dms.testInput.bot0 = { fire: true }; }); await wait(60); await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(200); }
  await wait(100); await p.screenshot({ path: `${OUT}/u-keg1.png` });
  console.log('keg dead', await ev(() => window.__dms.game.x.kegs[0].dead), 'foe dead', await ev(() => window.__dms.game.foes.filter((f) => f.kind === 'rifle').every((f) => f.dead)));
  // melee counter on a knife man
  const mc = await ev(() => { const g = window.__dms.game; const h = g.heroes[0]; g.spawn(['knife', 'R', 0, 0], -1); const f = g.foes[g.foes.length - 1]; f.x = h.x + 50; f.y = h.y; f.state = 'act'; f.fade = 1; f.vx = -260; h.face = 1; h.fireCd = 0; return g.x.melee(h) && f.dead; });
  console.log('counter kills knife', mc);
  // downed + revive
  const d = await ev(() => { const g = window.__dms.game; const [a, c] = g.heroes; a.inv = 0; a.hp = 1; c.x = a.x + 300; g.hurtHero(a, a.x + 10); return a.state; });
  console.log('state after hit', d); await wait(300); await p.screenshot({ path: `${OUT}/u-downed.png` });
  await ev(() => { const g = window.__dms.game; const [a, c] = g.heroes; c.x = a.x + 30; c.y = a.y; });
  await wait(1500);
  console.log('after revive', await ev(() => { const a = window.__dms.game.heroes[0]; return [a.state, a.hp, a.alive]; }));
  // new kinds on screen
  await ev(() => { const g = window.__dms.game; for (const k of ['shield', 'lasso', 'gatling']) g.spawn([k, 'R', 0, 0], -1); g.spawn(['sniper', 'roof', 820, 0], -1); g.spawn(['bounty:kid', 'R', 0, 0], -1); for (const h of g.heroes) h.inv = 99; });
  for (let i = 0; i < 10; i++) { await wait(400); if (i === 3 || i === 7) await p.screenshot({ path: `${OUT}/u-kinds-${i}.png` }); }
  console.log('kinds', JSON.stringify(await ev(() => window.__dms.game.foes.filter((f) => !f.dead).map((f) => [f.kind, Math.round(f.x - window.__dms.game.camX), Math.round(f.y), f.state]))));
}
if (mode === 'ride') {
  await ev(() => window.__dms.start(['deuce'], false, true));
  await ev(() => window.__dms.skipToBoss()); await wait(300);
  for (let i = 0; i < 40 && !(await ev(() => !!window.__dms.game.bf)); i++) await wait(250);
  await wait(1500);
  await ev(() => { const g = window.__dms.game; g.bf.stage = 'fight'; g.bf.lock = false; g.boss.state = 'act'; g.bf.startEscape(); });
  let hurt = 0;
  for (let i = 0; i < 200; i++) {
    const s = await ev((i) => { const g = window.__dms.game; const R = g.bf.ride; const h = g.heroes[0];
      const log = R && R.logs.find((L) => L.x - h.x > 40 && L.x - h.x < 190);
      window.__dms.testInput.bot0 = { fire: i % 2 === 0, jump: !!log, x: 0 };
      return { stage: g.bf.stage, t: R ? +R.t.toFixed(1) : -1, riders: g.foes.filter((f) => f.kind === 'rider' && !f.dead).length, hp: g.heroes.map((h) => h.hp + '/' + h.lives), kills: g.heroes.map((h) => h.kills), cam: Math.round(g.camX) }; }, i);
    if (i % 12 === 0) { console.log(i, JSON.stringify(s)); await p.screenshot({ path: `${OUT}/ride-${i}.png` }); }
    if (s.stage === 'chase') { console.log('chase reached', i, JSON.stringify(s)); await wait(1500); await p.screenshot({ path: `${OUT}/ride-chase.png` }); break; }
    await wait(150);
  }
}
if (mode === 'bonus') {
  await ev(() => window.__dms.start(['deuce'], false, true, 2));
  await wait(500); await ev(() => { const g = window.__dms.game; g.x.stats.shots = 120; g.x.stats.hits = 70; g.x.stats.taken = 4; g.x.stats.bounties = 2; window.__dms.bonus(); });
  for (let i = 0; i < 130; i++) {
    await ev((i) => { const B = window.__dms.bonusState; const a = B.aims[0]; const T = B.targets.find((T) => !T.dead && T.up > 0.8 && T.kind !== 'lady'); if (T) { a.x = T.x; a.y = T.y - 22; } window.__dms.testInput.bot0 = { fire: i % 2 === 0 }; }, i);
    await wait(200);
    if (i === 30 || i === 70) await p.screenshot({ path: `${OUT}/bonus-${i}.png` });
    if (await ev(() => window.__dms.scene) === 'clear') { console.log('clear at', i, JSON.stringify(await ev(() => { const B = window.__dms.bonusState; return { hit: B.hit, total: B.total, aims: B.aims.map((a) => [a.h.id, a.hits, a.shots]) }; }))); break; }
  }
  await wait(3500); await p.screenshot({ path: `${OUT}/clear.png` });
  console.log('grade', JSON.stringify(await ev(() => window.__dms.grade())));
}
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
