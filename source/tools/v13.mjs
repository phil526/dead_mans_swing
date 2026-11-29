// Train: six carriages of outlaws (window shooters + runners), camera held per car, then the 3-2-1 duel on the roof.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/v13';
import fs from 'fs'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
const ids = process.argv[2] === 'coop' ? ['deuce', 'mars'] : ['deuce'];
const cpu = process.argv[2] === 'cpu';
await p.evaluate(([ids, cpu]) => { window.__dms.start(ids, true, cpu); }, [ids, cpu]);
await p.waitForTimeout(300); await p.evaluate(() => window.__dms.skipToBoss());
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms); const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const st = () => ev(() => { const g = window.__dms.game, bf = g.bf, C = bf && bf.chase; return { stage: bf && bf.stage, hp: g.boss && g.boss.hp, gate: C && C.gate, lock: C && C.lock, left: C && C.left, cam: Math.round(g.camX), hero: g.heroes.map((h) => Math.round(h.x) + (h.devId === 'cpu' ? 'c' + h.kills + '/' + h.lives + '/' + h.hp : '')), foes: g.foes.filter((f) => f.kind !== 'boss' && !f.dead).map((f) => f.kind + ':' + f.state), duel: bf && bf.duel && [Math.round(bf.duel.t * 10) / 10, bf.countN, bf.duel.res] }; });
await wait(4500); // intro
await ev(() => { window.__dms.game.boss.hp = 43; });
for (let i = 0; i < 40; i++) { await wait(250); const s = await st(); if (s.stage === 'escape' || s.stage === 'chase') break; }
console.log('escape at 40%', JSON.stringify(await st()));
for (let i = 0; i < 120; i++) { await wait(200); await ev(() => { const bf = window.__dms.game.bf; if (bf.ride && bf.ride.t < 24) { bf.ride.t = 24.5; bf.ride.next = 99; window.__dms.game.foes = window.__dms.game.foes.filter((f) => f.kind === 'boss'); } }); if ((await st()).stage === 'chase') break; }
await wait(2000);
await wait(2500);

// 1. Down on a roof crouches (no standing shoot-down)
await ev(() => { window.__dms.game.god = false; window.__dms.testInput.bot0 = { y: 1 }; }); await wait(400);
console.log('down on roof', JSON.stringify(await ev(() => { const h = window.__dms.game.heroes[0], F = h.def.frames; return { plat: !!h.plat, crouch: h.frame === F.crouch, aimY: h.aimY, box: h.box().y1 - h.box().y0 }; })));
await ev(() => { window.__dms.testInput.bot0 = { y: 1, fire: true }; }); await wait(300);
console.log('down+fire on roof', JSON.stringify(await ev(() => { const g = window.__dms.game, h = g.heroes[0], F = h.def.frames; return { crouch: h.frame === F.crouch, aimY: h.aimY, vy: g.bullets.filter((b) => !b.foe).map((b) => Math.round(b.vy)).slice(-2) }; })));
await ev(() => { window.__dms.testInput.bot0 = {}; }); await wait(300);
// 2. killed in the air over the gap between two cars: lands on a roof, never hangs in the sky
for (const where of ['gap', 'mid']) {
  await ev((where) => { const g = window.__dms.game, h = g.heroes[0], C = g.bf.chase, c = C.cars[1]; h.x = where === 'gap' ? c.x - 17 : c.x + c.w / 2; g.camX = h.x - 400; h.y = c.plat.y - 150; h.vy = -200; h.onGround = false; h.plat = null; h.state = 'normal'; h.alive = true; h.inv = 0; h.hp = 1; h.lives = 5; g.hurtHero(h, h.x - 50); }, where);
  const ys = []; for (let i = 0; i < 6; i++) { await wait(250); ys.push(await ev(() => { const h = window.__dms.game.heroes[0]; return [Math.round(h.x), Math.round(h.y), h.onGround, h.frame === h.def.frames.down ? 'down' : 'knock', h.alive]; })); }
  console.log('death', where, JSON.stringify(ys), 'roofs', JSON.stringify(await ev(() => window.__dms.game.bf.chase.cars.slice(0, 3).map((c) => [Math.round(c.plat.x0), Math.round(c.plat.x1), Math.round(c.plat.y)]))));
  await wait(2200);
}
// 3. catching Gideon: health back to 100%
await ev(() => { const g = window.__dms.game; g.god = true; g.boss.hp = 30; g.bf.chase.gate = 6; g.bf.chase.lock = false; for (const f of g.foes) if (f.kind !== 'boss') f.state = 'gone'; g.bf.startLastStop(); });
const hps = []; for (let i = 0; i < 8; i++) { await wait(300); hps.push(await ev(() => Math.round(window.__dms.game.boss.hp))); if (i === 3) await shot('refill'); }
await ev(() => { window.__dms.game.bf.skipReq = true; }); await wait(3000);
console.log('gideon hp during speech', JSON.stringify(hps), 'after', JSON.stringify(await st()), await ev(() => window.__dms.game.boss.hp));
console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
