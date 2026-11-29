// Headless check of the soundtrack: each song starts, levels sit in a sane range, no NaNs, frame rate holds.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
await p.goto('file:///home/user/dms/dist/dead-mans-swing.html');
await p.waitForFunction(() => window.__dms && window.__dms.scene === 'title', null, { timeout: 20000 });
await p.mouse.click(10, 10); await p.waitForTimeout(300);
async function measure(label, secs) {
  const r = await p.evaluate(async (secs) => {
    let pk = 0, rmsSum = 0, n = 0, bad = 0, song = '', frames = 0, worst = 0, last = performance.now();
    const t0 = performance.now();
    await new Promise((res) => { const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; frames++; const q = window.__dms.probe(); if (q) { pk = Math.max(pk, q.pk); rmsSum += q.rms; n++; bad += q.bad; song = q.song; } if (now - t0 < secs * 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { song, pk: +pk.toFixed(3), rms: +(rmsSum / Math.max(1, n)).toFixed(3), bad, fps: Math.round(frames / secs), worstMs: Math.round(worst) };
  }, secs);
  console.log(label, JSON.stringify(r));
}
await measure('title', 6);
console.log('chip missing', await p.evaluate(() => window.__dms.chipReady()));
await p.evaluate(() => window.__dms.start(['deuce', 'mars'], true));
await p.evaluate(() => { const T = window.__dms.testInput; T.bot0 = { x: 1, fire: true }; T.bot1 = { x: 1, fire: true }; });
await measure('stage', 8);
await p.evaluate(() => window.__dms.skipToBoss());
await p.evaluate(() => { const T = window.__dms.testInput; T.bot0 = { x: 1, fire: true }; T.bot1 = { fire: true }; });
await p.waitForTimeout(3000);
await measure('boss', 8);
console.log('errors', errs);
await b.close();
