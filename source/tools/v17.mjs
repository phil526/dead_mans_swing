// v17 boss ideas: B1 uncoupling, B3 reload window, B9 runaway engine. usage: node tools/v17.mjs [cut|reload|brake|bail|all]
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/b17';
const what = process.argv[2] || 'all';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const T = (o) => ev((o) => { window.__dms.testInput.bot0 = o; }, o);
async function toBoss() {
  await ev(() => { window.__dms.start(['deuce'], false); }); await wait(300); await ev(() => window.__dms.skipToBoss());
  for (let i = 0; i < 60 && !(await ev(() => !!(window.__dms.game.bf && window.__dms.game.bf.stage === 'fight'))); i++) await wait(200);
  await ev(() => { window.__dms.game.god = true; });
}
async function toChase() {
  await toBoss(); await ev(() => { window.__dms.game.boss.hp = 43; });
  for (let i = 0; i < 160; i++) { await wait(200); await ev(() => { const bf = window.__dms.game.bf; if (bf.ride && bf.ride.t < 24) { bf.ride.t = 24.5; bf.ride.next = 99; window.__dms.game.foes = window.__dms.game.foes.filter((f) => f.kind === 'boss'); } }); if (await ev(() => window.__dms.game.bf.stage === 'chase')) break; }
  await wait(800);
}
if (what === 'cut' || what === 'all') {
  for (const jump of [true, false]) {
    await toChase();
    // stand on car 2 with its outlaws cleared, as if the gate just opened
    await ev(() => { const g = window.__dms.game, bf = g.bf, C = bf.chase; for (const f of g.foes) if (f.kind !== 'boss') f.dead = true; C.gate = 3; C.lock = true; C.left = 0; C.t = 5; const c = C.cars[2]; g.camX = c.x - 100; C.gx = g.camX; const h = g.heroes[0]; h.x = c.plat.x1 - 22; h.y = c.plat.y; h.plat = c.plat; h.onGround = true; h.hp = h.maxHp; h.inv = 0; g.god = false; bf.cutAt = 0; for (const k of C.cars) if (k.gone) k.gone = false; });
    const r0 = await ev(() => { const bf = window.__dms.game.bf; bf.updGauntlet(); return [!!bf.f.cut, bf.f.cut && bf.f.cut.ph]; });
    console.log('cut started', JSON.stringify(r0));
    await wait(1150); await shot('cut-aim' + (jump ? '' : '-stay'));
    for (let i = 0; i < 40 && !(await ev(() => !!window.__dms.game.bf.drift)); i++) await wait(50);
    await wait(500); await shot('cut-drift' + (jump ? '' : '-stay'));
    const gap = () => ev(() => { const C = window.__dms.game.bf.chase; return Math.round(C.cars[3].plat.x0 - C.cars[2].plat.x1); });
    console.log('gap after 0.5s', await gap(), 'boss phase', await ev(() => window.__dms.game.boss.cut && window.__dms.game.boss.cut.ph));
    if (jump) { const lg = []; const tk = setInterval(async () => { try { lg.push(await ev(() => { const g = window.__dms.game, C = g.bf.chase, h = g.heroes[0]; return [Math.round(h.x - C.cars[2].plat.x1), Math.round(C.cars[3].plat.x0 - C.cars[2].plat.x1), Math.round(h.y), C.cars.findIndex((c) => c.plat === h.plat), Math.round(h.vx)].join(' '); })); } catch {} }, 60); setTimeout(() => { clearInterval(tk); console.log(lg.join(' | ')); }, 1200); await T({ x: 1, jump: true }); await wait(120); await T({ x: 1 }); await wait(500); await T({}); await wait(400); }
    else await wait(3800);
    await shot('cut-after' + (jump ? '' : '-stay'));
    console.log(jump ? 'jumped:' : 'stayed:', JSON.stringify(await ev(() => { const g = window.__dms.game, C = g.bf.chase, h = g.heroes[0]; return { onCar: C.cars.findIndex((c) => c.plat === h.plat), hp: h.hp + '/' + h.maxHp, gap: Math.round(C.cars[3].plat.x0 - C.cars[2].plat.x1), cutAt: g.bf.cutAt, boss: g.boss.cut ? g.boss.cut.ph : 'home ' + Math.round(g.boss.x - C.cars[6].x), msgs: g.msgs.map((m) => m.text) }; })));
    await wait(1500); console.log('later', JSON.stringify(await ev(() => { const g = window.__dms.game, bf = g.bf; return { drift: !!bf.drift, gone: bf.chase.cars.filter((c) => c.gone).length, plats: g.plats.length, gate: bf.chase.gate }; })));
    await ev(() => { const bf = window.__dms.game.bf; bf.drift = null; window.__dms.game.boss.cut = null; });
  }
}
if (what === 'reload' || what === 'all') {
  await toBoss();
  for (const p3 of [false, true]) {
    const r = await ev((p3) => { const g = window.__dms.game, bf = g.bf, f = g.boss; bf.phase3 = p3; f.hp = 60; f.stun = 0; f.tell = 0; f.cd = 99; bf.attack(f, g.heroes[0], 'shot'); return f.reloadIn; }, p3);
    await wait(600); await shot('reload' + (p3 ? '-p3' : '')); const s = await ev(() => { const g = window.__dms.game, f = g.boss, h0 = f.hp; g.hitFoe(f, 1, g.heroes[0], 0); return { reload: f.reload, dmg: h0 - f.hp, reloading: g.bf.reloading(f) }; });
    await wait(1400); const s2 = await ev(() => { const g = window.__dms.game, f = g.boss, h0 = f.hp; f.flash = 0; g.hitFoe(f, 1, g.heroes[0], 0); return { reload: f.reload, dmg: h0 - f.hp }; });
    console.log('reload p3=' + p3, 'reloadIn', r, 'during', JSON.stringify(s), 'after', JSON.stringify(s2));
  }
}
async function toRunaway() {
  await toChase();
  await ev(() => { const g = window.__dms.game, bf = g.bf, C = bf.chase, f = g.boss; for (const fo of g.foes) if (fo.kind !== 'boss') fo.dead = true; bf.carsDone = true; C.lock = false; bf.stage = 'chase'; f.state = 'act'; const c = C.cars[6]; g.camX = c.x - 200; const h = g.heroes[0]; h.x = c.plat.x0 + 80; h.y = c.plat.y; h.plat = c.plat; h.onGround = true; f.x = c.plat.x1 - 80; f.y = c.plat.y; f.plat = c.plat; bf.duelDone = true; g.hitFoe(f, f.hp + 50, h, 200); });
  await wait(1500); await shot('run-0-death');
  for (let i = 0; i < 40 && (await ev(() => window.__dms.game.bf.run.ph)) === 'wait'; i++) await wait(100);
  await wait(400); await shot('run-1-go');
  console.log('runaway', JSON.stringify(await ev(() => { const bf = window.__dms.game.bf; return { ph: bf.run.ph, R: Math.round(bf.run.R), lock: bf.lock, banner: window.__dms.game.banner && window.__dms.game.banner.text }; })));
}
const runSt = () => ev(() => { const g = window.__dms.game, bf = g.bf, Rn = bf.run; return { ph: Rn.ph, R: Math.round(Rn.R), v: Math.round(bf.chase.speed), step: Rn.step, seq: Rn.seq.join(','), hx: Math.round(g.heroes[0].x - g.camX), cam: Math.round(g.camX), bk: Math.round(bf.breakX() - g.camX), ex: Math.round(bf.engine.x - g.camX), ew: Math.round(bf.engine.w), x1: Math.round(bf.chase.x1 - g.camX), fin: bf.finish && +bf.finish.t.toFixed(2), scene: window.__dms.scene, score: g.heroes[0].score }; });
if (what === 'brake' || what === 'all') {
  await toRunaway();
  // run along the roofs to the cab (jump the gaps)
  for (let i = 0; i < 60; i++) { const s = await runSt(); if (s.ph !== 'go') break; await T({ x: 1, jump: i % 6 === 0 }); await wait(100); }
  await T({}); console.log('at cab', JSON.stringify(await runSt())); await wait(250); await shot('run-2-qte');
  // one wrong press, then the right ones
  await T({ special: false, move: (await runSt()).seq.split(',')[0] !== 'move', fire: (await runSt()).seq.split(',')[0] === 'move' }); await wait(80); await T({}); await wait(100);
  console.log('after wrong', JSON.stringify(await runSt()));
  await wait(500);
  for (let k = 0; k < 8; k++) { const s = await runSt(); if (s.ph !== 'qte') break; const a = s.seq.split(',')[s.step]; await T({ [a]: true }); await wait(70); await T({}); await wait(160); if (k === 1) await shot('run-3-qte2'); }
  console.log('braking', JSON.stringify(await runSt())); await wait(600); await shot('run-4-brake');
  for (let i = 0; i < 120; i++) { const s = await runSt(); if (s.ph === 'stopped') break; await wait(150); }
  console.log('stopped', JSON.stringify(await runSt())); await wait(300); await shot('run-5-stopped');
  await wait(3500); console.log('end', JSON.stringify(await runSt())); await shot('run-6-end');
  for (let i = 0; i < 40; i++) { if ((await ev(() => window.__dms.scene)) !== 'game') break; await wait(250); } console.log('scene after', await ev(() => window.__dms.scene));
}
if (what === 'bail' || what === 'all') {
  await toRunaway();
  for (let i = 0; i < 200; i++) { const s = await runSt(); if (s.ph === 'late') break; await wait(100); }
  await wait(500); await shot('bail-1-late'); console.log('late', JSON.stringify(await runSt()));
  await T({ jump: true }); await wait(100); await T({});
  console.log('bailed', JSON.stringify(await runSt())); await wait(400); await shot('bail-2-leap'); for (let i = 0; i < 60; i++) { if ((await runSt()).R < -250) break; await wait(50); } await shot('bail-2b-plunge');
  for (let i = 0; i < 60; i++) { const s = await runSt(); if (s.ph === 'crash') break; await wait(100); }
  await shot('bail-3-crash'); await wait(800); await shot('bail-4-crash2'); console.log('crash', JSON.stringify(await runSt()));
  await wait(3500); console.log('end', JSON.stringify(await runSt()));
}
if (what === 'crash') {
  // a strip of shots through the plunge: tip, fall, impact, fireball, smoke
  await toRunaway();
  for (let i = 0; i < 200; i++) { const s = await runSt(); if (s.ph === 'late') break; await wait(100); }
  await wait(500); await T({ jump: true }); await wait(100); await T({});
  for (let i = 0; i < 200; i++) { if ((await runSt()).R < 0) break; await wait(40); }
  for (let i = 0; i < 40; i++) { await shot('crash-' + String(i).padStart(2, '0')); const s = await ev(() => { const r = window.__dms.game.bf.run; return r ? { ph: r.ph, R: Math.round(r.R), camY: Math.round(r.camY || 0), eg: r.eg ? { t: +r.eg.t.toFixed(2), y: Math.round(r.eg.y), hit: +r.eg.hit.toFixed(2) } : null } : null; }); console.log(i, JSON.stringify(s)); if (s && s.ph === 'end') break; await wait(160); }
  for (let i = 0; i < 80; i++) { if (await ev(() => window.__dms.scene !== 'game')) break; await wait(100); } console.log('scene', await ev(() => window.__dms.scene));
}
console.log(errs.length ? errs.join('\n') : 'no errors');
await b.close();
