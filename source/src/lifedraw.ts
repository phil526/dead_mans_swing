// Drawing for street life (life.ts): the far train on the trestle, broken windows, batwing doors, lamp posts,
// hanging signs, townsfolk and the boss-fight train.
import { ART } from './assets';
import { drawFrame, drawFrameX } from './sprites';
import { GROUND } from './level';
import type { Game } from './game';
import { SKY_S, SKY_Y, SKY_PAR, BG_LEN, deckY, skyLocal } from './life';

const FOLK_SCALE = [1, 1, 0.8];
// ---------------------------------------------------------------- far train: a dark sunset silhouette with lit windows
const BG_CARS: [number, number, string][] = [[52, 25, 'loco'], [26, 17, 'tender'], [62, 21, 'coach'], [62, 21, 'coach'], [62, 21, 'coach'], [56, 20, 'box']];
export function drawBgTrain(g: CanvasRenderingContext2D, gm: Game, cam: number) {
  const B = gm.life.bg; const S = SKY_S; const sx = (u: number) => u * S - cam * SKY_PAR; const sy = (u: number) => SKY_Y + deckY(skyLocal(u)) * S;
  // smoke first so the engine sits in front of it
  for (const s of B.smoke) { const k = s.t / s.max; const x = sx(s.u), y = sy(s.u) - 22 * S + s.y; if (x < -30 || x > 990) continue; g.globalAlpha = 0.35 * (1 - k); g.fillStyle = '#4a3040'; g.beginPath(); g.arc(x, y, s.r * S * 1.4, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  if (!B.on) return;
  let u = B.u + BG_LEN; // engine at the front (moving right)
  for (const [len, h, kind] of BG_CARS) {
    const u0 = u - len, u1 = u; u = u0 - 3;
    const x0 = sx(u0), x1 = sx(u1); if (x1 < -10 || x0 > 970) continue;
    const y0 = sy(u0), y1 = sy(u1); const ang = Math.atan2(y1 - y0, x1 - x0); const w = x1 - x0, hh = h * S;
    g.save(); g.translate(x0, y0); g.rotate(ang);
    g.fillStyle = '#3c1c2c';
    if (kind === 'loco') {
      g.fillRect(0, -hh * 0.62, w * 0.72, hh * 0.5); g.fillRect(w * 0.55, -hh, w * 0.38, hh * 0.9); // boiler, cab
      g.fillRect(w * 0.12, -hh * 1.2, w * 0.1, hh * 0.6); g.fillRect(w * 0.08, -hh * 1.28, w * 0.18, hh * 0.12); // stack
      g.beginPath(); g.moveTo(-w * 0.1, -2); g.lineTo(0, -hh * 0.3); g.lineTo(0, -2); g.fill(); // cowcatcher (faces the way it goes: flipped below)
      g.fillStyle = '#ffd36b'; g.fillRect(w * 0.98 - 3, -hh * 0.55, 3, 2); // headlamp glint
    } else if (kind === 'tender') g.fillRect(0, -hh, w, hh - 2);
    else {
      g.fillRect(0, -hh, w, hh - 2); g.fillRect(-1, -hh - 1.5, w + 2, 2);
      if (kind === 'coach') { g.fillStyle = 'rgba(255,200,100,0.9)'; for (let wx = 5; wx < w - 5; wx += 6) g.fillRect(wx, -hh * 0.72, 3, hh * 0.28); }
    }
    g.fillStyle = '#2a1220'; for (const wx of [w * 0.18, w * 0.82]) { g.beginPath(); g.arc(wx, -1.5, 2, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
}
// ---------------------------------------------------------------- props on the street
export function drawStreetLife(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const L = gm.life; const at = ART.atlas.folk;
  // shattered windows: a dark hole with jagged glass teeth and white cracks
  for (const w of L.wins) {
    if (!w.broken) continue; const x = w.x - cam; if (x < -60 || x > 1020) continue;
    let r = w.seed; const rn = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    g.fillStyle = 'rgba(30,12,10,0.82)'; g.beginPath();
    const pts: [number, number][] = [];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const rr = 0.45 + rn() * 0.5; pts.push([x + Math.cos(a) * w.hw * rr, w.y + Math.sin(a) * w.hh * rr]); }
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,250,235,0.75)'; g.lineWidth = 1;
    for (let i = 0; i < 7; i++) { const a = rn() * Math.PI * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * w.hw * 0.4, w.y + Math.sin(a) * w.hh * 0.4); g.lineTo(x + Math.cos(a) * w.hw * 0.98, w.y + Math.sin(a) * w.hh * 0.98); g.stroke(); }
    if (w.t < 0.12) { g.fillStyle = `rgba(255,255,255,${0.6 - w.t * 5})`; g.fillRect(x - w.hw, w.y - w.hh, w.hw * 2, w.hh * 2); }
  }
  // the saloon's batwing doors
  for (const d of L.doors) {
    const x = d.x - cam; if (x < -80 || x > 1040) continue;
    g.fillStyle = '#2c140c'; g.fillRect(x - d.hw - 2, d.y0 - 1, d.hw * 2 + 4, d.y1 - d.y0 + 2);
    g.fillStyle = 'rgba(255,170,80,0.18)'; g.fillRect(x - d.hw - 2, d.y0 - 1, d.hw * 2 + 4, (d.y1 - d.y0) * 0.5);
    if (at) {
      const f = at.frames[22]; const sx = d.hw / f[2], sy = (d.y1 - d.y0) / f[3]; const c = Math.cos(d.ang);
      const wl = Math.max(0.08, Math.abs(c));
      // left leaf hinged at the left post, right leaf mirrored at the right post
      g.save(); g.translate(x - d.hw, d.y1); g.scale(sx * wl, sy); g.drawImage(at.img, f[0], f[1], f[2], f[3], 0, -f[3], f[2], f[3]); g.restore();
      g.save(); g.translate(x + d.hw, d.y1); g.scale(-sx * wl, sy); g.drawImage(at.img, f[0], f[1], f[2], f[3], 0, -f[3], f[2], f[3]); g.restore();
      if (wl < 0.9) { g.fillStyle = `rgba(0,0,0,${(1 - wl) * 0.35})`; g.fillRect(x - d.hw, d.y0, d.hw * wl, d.y1 - d.y0); g.fillRect(x + d.hw - d.hw * wl, d.y0, d.hw * wl, d.y1 - d.y0); }
    }
  }
  // lamp posts and their lanterns
  for (const l of L.lamps) {
    const x = l.x - cam; if (x < -60 || x > 1020) continue;
    const top = GROUND - 158;
    g.fillStyle = '#3a2016'; g.fillRect(x - 4, top, 8, GROUND - top); g.fillStyle = '#6a4026'; g.fillRect(x - 2, top, 3, GROUND - top);
    g.fillStyle = '#3a2016'; g.fillRect(x - 6, top - 4, 12, 6);
    if (!at) continue;
    const f = at.frames[21]; const s = 0.62; const bh = f[3] * 0.24; // bracket part of the sprite
    // the bracket stays on the post
    g.drawImage(at.img, f[0], f[1], f[2], bh, x - 4, top + 2, f[2] * s, bh * s);
    if (l.state === 'hang') {
      const sw = Math.sin(t * 1.7 + l.x) * 0.04;
      g.save(); g.translate(x - 4 + f[2] * s * 0.58, top + 2 + bh * s); g.rotate(sw);
      g.drawImage(at.img, f[0], f[1] + bh, f[2], f[3] - bh, -f[2] * s * 0.58, 0, f[2] * s, (f[3] - bh) * s); g.restore();
      const p = 0.75 + 0.25 * Math.sin(t * 9 + l.x);
      const gr = g.createRadialGradient(x + 13, top + 36, 2, x + 13, top + 36, 46); gr.addColorStop(0, `rgba(255,200,110,${0.32 * p})`); gr.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = gr; g.fillRect(x - 40, top - 10, 106, 92);
    } else if (l.state === 'fall') {
      g.save(); g.translate(x + 13, l.y + 26); g.rotate(l.rot);
      g.drawImage(at.img, f[0], f[1] + bh, f[2], f[3] - bh, -f[2] * s * 0.58, -26, f[2] * s, (f[3] - bh) * s); g.restore();
    } else {
      drawFrame(g, at, 23, x + 13, GROUND + 1, l.x % 2 === 0, 0.5);
      if (l.fire > 0) { const k = Math.min(1, l.fire / 1.5); const gr = g.createRadialGradient(x + 13, GROUND - 14, 2, x + 13, GROUND - 14, 70 * k + 10); gr.addColorStop(0, `rgba(255,150,60,${0.4 * k})`); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(x - 70, GROUND - 90, 170, 110); }
    }
  }
  // hanging signs swing from their chains
  if (at) for (const s of L.signs) {
    const x = s.x - cam; if (x < -60 || x > 1020) continue;
    const f = at.frames[s.frame]; const sc = 0.6; const h = f[3] * sc;
    if (s.fall) { drawFrameX(g, at, s.frame, x, s.y + s.dy + h, false, sc, sc, s.fall === 2 ? 0.12 : s.ang, 1, h); continue; }
    drawFrameX(g, at, s.frame, x, s.y + h, false, sc, sc, s.ang, 1, h);
    if (s.hits) { g.fillStyle = '#3a2a1a'; for (let k = 0; k < s.hits; k++) g.fillRect(x - 6 + k * 5, s.y - 2, 3, 3); }
    if (s.hitT > 0) { g.globalAlpha = 0.5; drawFrameX(g, at, s.frame, x, s.y + h, false, sc, sc, s.ang, 0.5, h); g.globalAlpha = 1; }
  }
}
export function drawFolk(g: CanvasRenderingContext2D, gm: Game, cam: number) {
  const at = ART.atlas.folk; if (!at) return;
  for (const p of gm.life.folk) {
    const x = p.x - cam; if (x < -80 || x > 1040) continue;
    const base = p.kind * 6; let fr = base + (Math.floor(p.anim) % 4);
    if (p.state === 'cower') fr = base + 4;
    if (p.state === 'down') fr = base + 5;
    const s = FOLK_SCALE[p.kind] * (p.state === 'down' ? 0.95 : 1);
    if (p.state !== 'down') { g.fillStyle = 'rgba(40,15,10,0.3)'; g.beginPath(); g.ellipse(x, GROUND, 18 * s, 4, 0, 0, Math.PI * 2); g.fill(); }
    drawFrame(g, at, fr, x, p.y, p.dir < 0, s, p.fade);
  }
}
// ---------------------------------------------------------------- the boss-fight train
export function drawTrain(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const T = gm.life.train; const at = ART.atlas.train; if (!at || T.state === 'none' || T.state === 'done') return;
  const bob = Math.abs(T.v) > 5 ? Math.sin(t * 30) * 1 : 0;
  for (const s of T.smoke) { const k = s.t / s.max; g.globalAlpha = 0.55 * (1 - k); g.fillStyle = k < 0.25 ? '#f0e8e4' : '#b8a8a8'; g.beginPath(); g.arc(s.x - cam, s.y, s.r, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  for (const c of T.cars) {
    const x = T.x + c.off - cam; if (x > 1000 || x + c.w < -40) continue;
    g.fillStyle = 'rgba(30,10,10,0.35)'; g.fillRect(x + 4, GROUND - 6, c.w - 8, 6);
    drawFrame(g, at, c.frame, x + c.w / 2, GROUND - 2 + (c.frame === 0 ? bob : -bob), false, T.scale);
    if (c.off > 0) { g.fillStyle = '#2a1a14'; g.fillRect(x - 8, GROUND - 30, 10, 5); } // coupling
  }
}
