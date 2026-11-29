// Controls screen: default controller layout (RT shoots, B rolls), remap a pad button and a key, reset, back to pause.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/-home-user/f5b244f2-571f-5ce5-9c3a-291605ca8514/scratchpad/shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.addInitScript(() => {
  const pad = { index: 0, connected: true, id: 'Fake Xbox', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad; navigator.getGamepads = () => [pad, null, null, null];
  window.__press = (i, on) => { pad.buttons[i].pressed = on; pad.buttons[i].value = on ? 1 : 0; };
});
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title');
const ev = (f, a) => p.evaluate(f, a); const wait = (ms) => p.waitForTimeout(ms);
const tapBtn = async (i) => { await ev((i) => window.__press(i, true), i); await wait(80); await ev((i) => window.__press(i, false), i); await wait(80); };
const key = async (k) => { await p.keyboard.down(k); await wait(60); await p.keyboard.up(k); await wait(60); };
let ok = true; const check = (name, c, extra = '') => { console.log((c ? 'PASS ' : 'FAIL ') + name, extra); ok &&= !!c; };
console.log('pad defaults', JSON.stringify(await ev(() => window.__dms.bind.pad)));
const pb = await ev(() => window.__dms.bind.pad);
check('RT shoots, B rolls', pb.fire.includes(7) && pb.move.includes(1));
// title -> CONTROLS (6th item)
for (let i = 0; i < 5; i++) await key('ArrowDown');
await p.screenshot({ path: OUT + '/ctl-0-title.png' });
await key('Enter'); await wait(300);
check('controls scene', (await ev(() => window.__dms.scene)) === 'controls');
await p.screenshot({ path: OUT + '/ctl-1-pad.png' });
// remap SHOOT to LB on the controller (A picks the row)
await tapBtn(0); await wait(60);
await p.screenshot({ path: OUT + '/ctl-2-capture.png' });
await tapBtn(4); await wait(400);
const pb2 = await ev(() => window.__dms.bind.pad);
check('shoot -> LB', JSON.stringify(pb2.fire) === '[4]' && !pb2.special.includes(4), JSON.stringify(pb2));
await p.screenshot({ path: OUT + '/ctl-3-remapped.png' });
// LB now fires in play
// keyboard P1 tab, remap SHOOT to U
await key('ArrowRight'); await wait(100);
await key('Enter'); await key('KeyU'); await wait(400);
const ka = await ev(() => window.__dms.bind.kbA);
check('kbA shoot -> U', JSON.stringify(ka.fire) === '["KeyU"]', JSON.stringify(ka.fire));
await p.screenshot({ path: OUT + '/ctl-4-kb.png' });
// capture cancelled by escape keeps the old key
await key('Enter'); await key('Escape'); await wait(400);
check('escape cancels', JSON.stringify((await ev(() => window.__dms.bind.kbA)).fire) === '["KeyU"]' && (await ev(() => window.__dms.scene)) === 'controls');
// persisted
check('saved', (await ev(() => localStorage.getItem('dms_binds_v1') || '')).includes('KeyU'));
// back out with B on the pad
await tapBtn(1); await wait(200);
check('B backs out to title', (await ev(() => window.__dms.scene)) === 'title');
// help shows the new bindings
await ev(() => window.__dms.setScene('help')); await wait(150); await p.screenshot({ path: OUT + '/ctl-5-help.png' }); await ev(() => window.__dms.setScene('title'));
// play: LB fires on controller
await ev(() => { window.__dms.start(['deuce'], true); });
await wait(300);
const firedLB = await ev(async () => { const g = window.__dms.game; g.heroes[0].devId = 'gp0'; return true; });
await ev(() => window.__press(4, true)); await wait(250);
const nb = await ev(() => window.__dms.game.bullets.filter((x) => !x.foe).length); await ev(() => window.__press(4, false));
check('LB fires in game', nb > 0, 'bullets ' + nb);
// pause -> CONTROLS -> reset -> back returns to the paused game
await ev(() => window.__press(9, true)); await wait(120); await ev(() => window.__press(9, false)); await wait(120);
check('paused', await ev(() => window.__dms.paused));
for (let i = 0; i < 4; i++) await key('ArrowDown');
await key('Enter'); await wait(300);
check('controls from pause', (await ev(() => window.__dms.scene)) === 'controls');
await key('ArrowLeft'); await wait(100);
for (let i = 0; i < 5; i++) await key('ArrowDown'); // RESET DEFAULTS on the controller tab
await key('Enter'); await wait(200);
const pb3 = await ev(() => window.__dms.bind.pad);
check('reset pad', JSON.stringify(pb3.fire) === '[7,2]' && JSON.stringify(pb3.move) === '[1,6]', JSON.stringify(pb3));
await p.screenshot({ path: OUT + '/ctl-6-reset.png' });
await key('Escape'); await wait(200);
check('back to paused game', (await ev(() => window.__dms.scene)) === 'game' && await ev(() => window.__dms.paused));
await p.screenshot({ path: OUT + '/ctl-7-pause.png' });
console.log(errs.length ? errs.join('\n') : 'no page errors', ok ? 'ALL PASS' : 'SOME FAILED');
await b.close();
