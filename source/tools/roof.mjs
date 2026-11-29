// Headless check: outlaws on roofs and balconies aim down; Deuce's slide chains into a roll; death flash.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title');
const ev = (f, a) => p.evaluate(f, a);
await ev(() => { window.__dms.start(['deuce'], true); const g = window.__dms.game; g.waveI = 99; g.banner = null; g.camX = 1800; const h = g.heroes[0]; h.x = 2000; window.__dms.testInput.bot0 = {}; });
await p.waitForTimeout(300);
await ev(() => { const g = window.__dms.game; g.spawn(['rifle', 'roof', 2080, 0], -1); g.spawn(['bomb', 'roof', 2080, 0], -1); g.spawn(['rifle', 'win', 2620 + 0.2, 0], -1); g.spawn(['knife', 'roof', 2620, 0], -1); });
const poses = [];
for (let i = 0; i < 16; i++) { await p.waitForTimeout(250); poses.push(await ev(() => window.__dms.game.foes.map((f) => f.kind + ':' + f.down + ':' + (f.aiming ? 'A' : f.post ? 'P' : '-')).join(' '))); if (i === 6 || i === 10 || i === 13) await p.screenshot({ path: OUT + '/17-roof-' + i + '.png' }); }
console.log(poses.join('\n'));
// slide then quick second press -> roll
await ev(() => { const g = window.__dms.game; g.foes = []; g.bullets = []; window.__dms.testInput.bot0 = { x: 1 }; });
await p.waitForTimeout(80);
await ev(() => { window.__dms.testInput.bot0 = { x: 1, move: true }; }); await p.waitForTimeout(60);
const s1 = await ev(() => { const h = window.__dms.game.heroes[0]; return [h.state, h.iframe]; });
await ev(() => { window.__dms.testInput.bot0 = { x: 1 }; }); await p.waitForTimeout(70);
await ev(() => { window.__dms.testInput.bot0 = { x: 1, move: true }; }); await p.waitForTimeout(60);
await ev(() => { window.__dms.testInput.bot0 = { x: 1 }; });
const states = []; for (let i = 0; i < 10; i++) { await p.waitForTimeout(80); states.push(await ev(() => { const h = window.__dms.game.heroes[0]; return h.state + (h.iframe ? '*' : ''); })); if (i === 6) await p.screenshot({ path: OUT + '/18-slide-roll.png' }); }
console.log('slide', JSON.stringify(s1), states.join(' '));
// death flash
await ev(() => { const g = window.__dms.game; g.spawn(['rifle', 'R', 0, 0], -1); const f = g.foes[0]; f.x = g.heroes[0].x + 200; });
await p.waitForTimeout(300);
await ev(() => { const g = window.__dms.game; g.hitFoe(g.foes[0], 9, g.heroes[0], 100); });
for (let i = 0; i < 4; i++) { await p.waitForTimeout(i ? 70 : 750); await p.screenshot({ path: OUT + '/19-flash-' + i + '.png', clip: { x: 0, y: 300, width: 960, height: 200 } }); }
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
