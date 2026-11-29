// Drawing for the Gideon showdown (boss.ts): his poses, wind-up tells, the water tower, the flood, the depot bell,
// the train-top chase, and the cut-scene overlays (letterbox, dialogue, duel close-ups, DRAW!, the WANTED poster).
import { ART, AtlasX } from './assets';
import { drawBridge } from './scenery';
import { drawFrame, drawFrameX, drawProp, PROP } from './sprites';
import { GROUND } from './level';
import type { Game, Foe } from './game';
import type { BossFight } from './boss';

const VW = 960, VH = 540;
type TextFn = (s: string, x: number, y: number, size?: number, col?: string, align?: CanvasTextAlign, outline?: string) => void;

// ---------------------------------------------------------------- Gideon's pose
export function bossLook(bf: BossFight | null, f: Foe): { at: AtlasX | undefined; fr: number; flip: boolean } {
  const old = ART.atlas.boss, b3 = ART.atlas.boss3; const A = f as any;
  const O = (fr: number) => ({ at: old, fr, flip: f.face > 0 });
  const N = (fr: number) => (b3 ? { at: b3, fr, flip: f.face < 0 } : O(fr === 9 ? 4 : fr === 8 ? 0 : 4));
  if (f.state === 'duel') { if (f.stun > 0 || f.flash > 0.06) return O(8); return A.duelShot ? N(9) : N(8); }
  if (bf && bf.phase3 && b3) {
    if (f.state === 'dead') return N(11);
    if (f.state === 'dying') return N(f.st < 0.5 ? 4 : f.st < 1.5 ? 10 : 11);
    if (f.flash > 0.06 || f.stun > 0) return N(4);
    if (!f.onGround) return N(3);
    if (A.post > 0) return N(A.pose === 'aim' || A.pose === 'shot' ? 2 : 6);
    if (A.move !== undefined && A.move < 0.35) return N(5);
    return N(0);
  }
  if (f.state === 'dead') return O(10);
  if (f.state === 'dying') return O(f.st < 0.5 ? 8 : f.st < 1.2 ? 9 : 10);
  if (f.state === 'intro') return O(0);
  if (f.flash > 0.06 || f.stun > 0) return O(f.stun > 0.2 ? 9 : 8);
  if (!f.onGround) return O(6);
  if (A.post > 0) return O(A.pose === 'aim' || A.pose === 'shot' ? 4 : A.pose === 'rain' ? 11 : 3);
  if (A.move !== undefined && A.move < 0.35) return O(5);
  return O(0);
}

// ---------------------------------------------------------------- behind the actors: tower, bell, wreck
export function drawBossBack(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const bf = gm.bf; if (!bf) return; const town = ART.atlas.town, b3 = ART.atlas.boss3;
  const T = bf.tower;
  if (T && town) {
    const b = T.b; const x = b.x - cam;
    if (T.state === 'up' && T.jig > 0) { /* drawn by drawBuildings; add a shudder of dust */ }
    if (T.state === 'up') {
      // splintered legs show how close it is to going
      for (let i = 0; i < 2; i++) {
        const dmg = 7 - T.legs[i]; if (dmg <= 0) continue; const lx = x + b.w * (i ? 0.7 : 0.16);
        g.strokeStyle = 'rgba(30,12,6,0.9)'; g.lineWidth = 2;
        for (let k = 0; k < dmg; k++) { const yy = GROUND - 30 - ((k * 37) % 120); g.beginPath(); g.moveTo(lx - 8, yy - 5); g.lineTo(lx, yy); g.lineTo(lx - 3, yy + 8); g.moveTo(lx, yy); g.lineTo(lx + 9, yy + 3); g.stroke(); }
      }
    } else if (T.state === 'fall') {
      const f = town.frames[b.frame]; const [fx, fy, w, h, ax, ay] = f; const px = x + b.w * 0.12, py = GROUND;
      g.save(); g.translate(px, py); g.rotate(T.ang); g.drawImage(town.img, fx, fy, w, h, x + b.w / 2 - px - ax * b.s, -ay * b.s, w * b.s, h * b.s); g.restore();
    } else {
      // the wreck: broken stumps and a heap of staves
      g.fillStyle = '#5a3018'; for (const fx2 of [0.12, 0.7]) { g.fillRect(x + b.w * fx2, GROUND - 34, 12, 34); g.beginPath(); g.moveTo(x + b.w * fx2, GROUND - 34); g.lineTo(x + b.w * fx2 + 6, GROUND - 46); g.lineTo(x + b.w * fx2 + 12, GROUND - 34); g.fill(); }
      for (let k = 0; k < 9; k++) { const wx = x - 40 - ((k * 53) % 170), wy = GROUND - 6 - ((k * 17) % 22); g.save(); g.translate(wx, wy); g.rotate(((k * 29) % 9 - 4) * 0.12); g.fillStyle = '#7a4424'; g.fillRect(-26, -4, 52, 8); g.fillStyle = '#a8683a'; g.fillRect(-26, -4, 52, 3); g.restore(); }
    }
  }
  const L = bf.bell;
  if (L && b3) { const x = L.x - cam; if (x > -60 && x < VW + 60) { const sc = 0.5; const f = b3.frames[16]; const h = f[3] * sc; drawFrameX(g, b3, 16, x, L.y + h, false, sc, sc, L.ang, 1, h); if (L.hitT > 0) { g.strokeStyle = `rgba(255,230,140,${L.hitT * 4})`; g.lineWidth = 2; for (const r of [18, 28]) { g.beginPath(); g.arc(x, L.y + 30, r + (0.2 - L.hitT) * 60, 0, Math.PI * 2); g.stroke(); } } } }
  // a little prompt so players know the bell and tower are worth a shot
  void t;
}

// ---------------------------------------------------------------- in front of the actors
export function drawBossFront(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const bf = gm.bf; if (!bf) return; const f = bf.f; const A = f as any; const b3 = ART.atlas.boss3;
  // the flood
  const F = bf.flood;
  if (F) {
    const fx = F.x - cam, lv = F.level; const right = (bf.tower ? bf.tower.b.x + bf.tower.b.w + 40 : gm.camX + VW) - cam;
    g.globalAlpha = 0.72 * Math.min(1, lv * 1.5);
    const gr = g.createLinearGradient(0, GROUND - 60, 0, GROUND + 8); gr.addColorStop(0, '#8fd0f0'); gr.addColorStop(1, '#2a6a9a'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(fx - 10, GROUND + 6);
    if (F.v) { g.quadraticCurveTo(fx - 6, GROUND - 56 * lv, fx + 30, GROUND - 58 * lv); g.quadraticCurveTo(fx + 70, GROUND - 40 * lv, fx + 110, GROUND - 24 * lv); }
    else g.lineTo(fx - 10, GROUND - 12 * lv);
    for (let x = fx + 110; x < right; x += 30) g.lineTo(x, GROUND - (20 + Math.sin(t * 6 + x * 0.05) * 3) * lv);
    g.lineTo(right, GROUND + 6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); for (let x = fx + 20; x < right; x += 30) { const y = GROUND - (20 + Math.sin(t * 6 + x * 0.05) * 3) * lv; if (x === fx + 20) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    g.globalAlpha = 1;
  }
  // the hat
  const H = bf.hat; if (H && b3) { g.save(); g.translate(H.x - cam, H.y); g.rotate(H.rot); drawFrame(g, b3, 12, 0, 0, false, 0.42); g.restore(); }
  // the coin in the intro
  const C = bf.coin; if (C && b3) { const f15 = b3.frames[15]; const sx = Math.abs(Math.cos(C.spin)) * 0.22 + 0.02; g.save(); g.translate(C.x - cam, C.y); g.scale(sx, 0.24); g.drawImage(b3.img, f15[0], f15[1], f15[2], f15[3], -f15[2] / 2, -f15[3] / 2, f15[2], f15[3]); g.restore(); }
  // 2. tells: glint on the cards, red aim line before the derringer
  if (A.tell > 0 && !f.dead && f.state === 'act') {
    const k = 1 - A.tell / (A.tellMax || 0.6);
    if (A.tellKind === 'shot') {
      (A.aims || []).forEach((a: { x: number; y: number }, i: number) => {
        const m = bf.muzzle(f, i); const ang = Math.atan2(a.y - m.y, a.x - m.x); const x0 = m.x - cam, y0 = m.y;
        const flick = Math.floor(t * 24) % 2 ? 1 : 0.6;
        g.strokeStyle = `rgba(255,40,40,${(0.25 + 0.55 * k) * flick})`; g.lineWidth = 1 + k * 2; g.setLineDash([10, 6]);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(ang) * 1300, y0 + Math.sin(ang) * 1300); g.stroke(); g.setLineDash([]);
        const r = 26 - k * 16; g.strokeStyle = `rgba(255,60,60,${0.5 + 0.5 * k})`; g.lineWidth = 2; g.beginPath(); g.arc(a.x - cam, a.y, r, 0, Math.PI * 2); g.moveTo(a.x - cam - r - 5, a.y); g.lineTo(a.x - cam + r + 5, a.y); g.moveTo(a.x - cam, a.y - r - 5); g.lineTo(a.x - cam, a.y + r + 5); g.stroke();
      });
    } else {
      const hx = f.x + f.face * 26 - cam, hy = f.y - 84; const s = 5 + k * 11;
      g.save(); g.translate(hx, hy); g.rotate(t * 6);
      g.fillStyle = A.tellKind === 'aces' ? '#ff5040' : '#fffbe0';
      g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.22 : s; const a = (i / 8) * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore();
      g.fillStyle = `rgba(255,240,180,${0.25 * k})`; g.beginPath(); g.arc(hx, hy, 10 + k * 14, 0, Math.PI * 2); g.fill();
    }
  }
  // dazed stars after the bell or the flood
  if (f.stun > 0.3 && f.state === 'act' && !f.dead) for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; const sx = f.x - cam + Math.cos(a) * 22, sy = f.y - (bf.phase3 ? 120 : 132) + Math.sin(a) * 6; g.fillStyle = '#ffd34a'; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 2.2 : 5.5; const b = (k / 10) * Math.PI * 2 + a; g.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r); } g.closePath(); g.fill(); }
}

// ---------------------------------------------------------------- the boss's special bullets
export function drawBossBullet(g: CanvasRenderingContext2D, b: any, x: number, y: number, t: number): boolean {
  const b3 = ART.atlas.boss3;
  if (b.kind === 'joker') {
    if (b3) { g.save(); g.translate(x, y); g.rotate(b.t * 9 * (b.dir || 1)); drawFrame(g, b3, 13, 0, 49 * 0.55, false, 0.55); g.restore(); }
    else { g.save(); g.translate(x, y); g.rotate(b.t * 9); g.fillStyle = '#fbf4e6'; g.fillRect(-16, -22, 32, 44); g.restore(); }
    return true;
  }
  if (b.kind === 'ace') {
    if (b3) { g.save(); g.translate(x, y); g.rotate(b.bounced ? 0 : b.t * 8); drawFrame(g, b3, 14, 0, 50 * 0.32, false, 0.32); g.restore(); }
    const blink = (b.fuse || 0) < 0.5 && Math.floor(t * 20) % 2; if (blink) { g.fillStyle = 'rgba(255,60,40,0.5)'; g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill(); }
    return true;
  }
  if (b.kind === 'flush') {
    g.save(); g.translate(x, y); g.rotate(Math.sin(t * 8 + y) * 0.08);
    if (!drawProp(g, ART.atlas.props, PROP.cardFront, 0, 0, 0.62)) { g.fillStyle = '#fbf4e6'; g.fillRect(-14, -19, 28, 38); g.strokeStyle = '#c9a060'; g.lineWidth = 2; g.strokeRect(-14, -19, 28, 38); }
    g.fillStyle = '#c0182a'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.rank || 'A', 0, -3);
    g.beginPath(); g.moveTo(0, 6); g.lineTo(5, 12); g.lineTo(0, 17); g.lineTo(-5, 12); g.closePath(); g.fill();
    g.restore(); return true;
  }
  return false;
}

// ---------------------------------------------------------------- the train-top chase
export function drawChaseGround(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const C = gm.bf?.chase; if (!C) return; const off = cam + C.scroll;
  const gr = g.createLinearGradient(0, GROUND - 10, 0, VH); gr.addColorStop(0, '#c98a4c'); gr.addColorStop(0.4, '#9a5a32'); gr.addColorStop(1, '#4e2618'); g.fillStyle = gr; g.fillRect(0, GROUND - 14, VW, VH - GROUND + 14);
  // sagebrush and rocks streaming past
  for (let k = Math.floor(off / 90) - 1; k < (off + VW) / 90 + 1; k++) { const h = (k * 7919) % 97; const x = k * 90 - off + (h % 50); const y = GROUND + 22 + (h % 50); g.fillStyle = h % 3 ? 'rgba(80,90,40,0.6)' : 'rgba(70,35,20,0.5)'; g.fillRect(x, y, 8 + (h % 9), 3); }
  const br = drawBridge(g, gm, t);
  // ballast (or the bridge deck), then sleepers smeared by the speed, then the rails
  g.fillStyle = '#6a4a3a'; g.fillRect(0, GROUND - 6, VW, 20);
  if (br) { g.fillStyle = '#4a2c1c'; g.fillRect(br[0], GROUND - 6, br[1] - br[0], 14); g.fillStyle = '#7a5032'; g.fillRect(br[0], GROUND - 6, br[1] - br[0], 3); }
  const so = off % 26;
  for (const [dx, a] of [[0, 1], [7, 0.35], [14, 0.18]] as [number, number][]) { g.globalAlpha = a; g.fillStyle = '#3a2216'; for (let x = -so + dx; x < VW; x += 26) g.fillRect(x, GROUND - 4, 14, 14); }
  g.globalAlpha = 1; g.fillStyle = 'rgba(160,120,90,0.35)'; for (let x = -so; x < VW; x += 26) g.fillRect(x, GROUND - 4, 14, 2);
  g.fillStyle = '#a8a8b8'; g.fillRect(0, GROUND - 5, VW, 3); g.fillStyle = '#505060'; g.fillRect(0, GROUND - 2, VW, 2);
  // fence posts whipping by up front (none over the canyon)
  g.fillStyle = '#4a2a18'; for (let k = Math.floor((off * 1.4) / 300) - 1; k < (off * 1.4 + VW) / 300 + 1; k++) { const x = k * 300 - off * 1.4; if (br && x > br[0] - 10 && x < br[1]) continue; g.fillRect(x, GROUND + 30, 7, 46); }
}
export function drawChaseTrain(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const C = gm.bf?.chase; const at = ART.atlas.train; if (!C || !at) return;
  const s = 212 / at.frames[0][3];
  C.cars.forEach((c, i) => {
    const x = c.x - cam; if (x > VW + 20 || x + c.w < -20) return;
    const bob = Math.sin(t * 26 + i * 1.7) * 1.2;
    g.fillStyle = 'rgba(30,10,10,0.35)'; g.fillRect(x + 4, GROUND - 6, c.w - 8, 6);
    const ca = ART.atlas.coaches;
    if (c.civ >= 0 && ca) {
      const y = GROUND - 2 + bob; drawFrame(g, ca, c.civ, x + c.w / 2, y, false, 1);
      // passengers panic (scared faces at the glass), then pull the roller blinds down; a hit window stays empty, glass cracked
      const px = ART.atlas.pax;
      for (const p of c.pax) {
        if (p.fear < 0.02 && p.hit <= 0) continue;
        const x0 = p.x0 - cam + 2, x1 = p.x1 - cam - 2, y0 = p.y0 + bob + 2, y1 = p.y1 + bob - 2, w = x1 - x0, h = y1 - y0;
        g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
        if (p.hit > 0 || p.fear > 0.02) {
          g.fillStyle = c.civ ? '#3a1c22' : '#3a2618'; g.fillRect(x0, y0, w, h);
          g.fillStyle = 'rgba(255,200,120,0.18)'; g.fillRect(x0, y0, w, h * 0.5);
          if (p.hit <= 0 && px) {
            // a scared passenger, shaking, filling the window from the chest up
            // the painted passenger comes in its own little window: show just the inside (curtains, face, hands) through ours
            const f = px.frames[p.v % 6]; const shake = Math.sin(t * 40 + p.x0) * 1.2 * p.fear;
            const sx = f[0] + f[2] * 0.075, sy = f[1] + f[3] * 0.13, sw = f[2] * 0.85, sh = f[3] * 0.72;
            const dh = h + 4, dw = Math.max(w + 4, dh * sw / sh * 0.9);
            g.drawImage(px.img as CanvasImageSource, sx, sy, sw, sh, (x0 + x1 - dw) / 2 + shake, y1 + 2 - dh + (1 - p.fear) * h * 0.6, dw, dh);
          }
          if (p.blind > 0) {
            const bh = h * p.blind;
            if (px && px.frames[6]) { const f = px.frames[6], fx = f[0] + f[2] * 0.08, fw = f[2] * 0.84, fy = f[1] + f[3] * 0.04, fh = f[3] * 0.88; g.drawImage(px.img as CanvasImageSource, fx, fy + fh * (1 - p.blind), fw, fh * p.blind, x0 - 1, y0, w + 2, bh); }
            else { g.fillStyle = '#e8d6a8'; g.fillRect(x0, y0, w, bh); g.fillStyle = 'rgba(120,80,40,0.35)'; for (let yy = y0 + 6; yy < y0 + bh; yy += 8) g.fillRect(x0, yy, w, 1); g.fillStyle = '#5a3420'; g.fillRect(x0, y0 + bh - 4, w, 4); }
            g.fillStyle = '#d8b060'; g.fillRect((x0 + x1) / 2 - 1.5, y0 + bh - 1, 3, 4);
          }
        }
        g.restore();
        if (p.hit > 0) { g.strokeStyle = 'rgba(230,240,255,0.85)'; g.lineWidth = 1.5; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 6; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22); } g.stroke(); }
      }
    } else drawFrame(g, at, c.frame, x + c.w / 2, GROUND - 2 + bob, true, s);
    if (i > 0) { g.fillStyle = '#2a1a14'; g.fillRect(x - 36, GROUND - 32, 38, 6); }
  });
}

// ---------------------------------------------------------------- the duel's darkened street (drawn under the actors)
export function drawDim(g: CanvasRenderingContext2D, gm: Game) {
  const bf = gm.bf; if (!bf || bf.dim < 0.02) return;
  g.fillStyle = `rgba(14,4,12,${0.6 * bf.dim})`; g.fillRect(0, 0, VW, VH);
}

// ---------------------------------------------------------------- screen overlays
function wrap(s: string, n: number) { const out: string[] = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; }
export function drawBossOverlay(g: CanvasRenderingContext2D, gm: Game, t: number, text: TextFn) {
  const bf = gm.bf; if (!bf) return;
  // letterbox
  if (bf.cine > 0.01) { const h = 44 * bf.cine; g.fillStyle = '#000'; g.fillRect(0, 0, VW, h); g.fillRect(0, VH - h, VW, h); }
  // dialogue
  if (bf.line && bf.lineN > 0) {
    const y0 = VH - 170; const port = ART.img.gport;
    g.fillStyle = 'rgba(20,8,14,0.9)'; g.fillRect(150, y0, VW - 300, 104); g.fillStyle = '#e8b04a'; g.fillRect(150, y0, VW - 300, 2); g.fillRect(150, y0 + 102, VW - 300, 2);
    if (port) { const h = 150, w = port.width * h / port.height; g.drawImage(port, 150 - w * 0.25, y0 + 104 - h, w, h); }
    text('GIDEON VANCE', 300, y0 + 22, 10, '#ff6a5a', 'left');
    wrap(bf.line.slice(0, bf.lineN), 40).forEach((l, i) => text(l, 300, y0 + 48 + i * 22, 11, '#fff', 'left'));
  }
  // 3. the duel close-ups
  const D = bf.duel;
  if (D && !D.res && D.t > 0.5 && D.t < bf.countAt) {
    const k = Math.min(1, (D.t - 0.5) * 4); const out = Math.min(1, (bf.countAt - D.t) * 5);
    const ge = ART.img.eyes_gideon; const hs = gm.heroes.filter((h) => h.alive && !h.out);
    const band = (img: HTMLImageElement | undefined, x: number, y: number, w: number, h: number) => {
      if (!img) return; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = Math.max(w / img.width, h / img.height); g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s); g.restore();
      g.fillStyle = '#e8b04a'; g.fillRect(x, y, w, 2); g.fillRect(x, y + h - 2, w, 2);
    };
    g.globalAlpha = out;
    band(ge, VW - (VW * 0.62) * k, 96, VW * 0.62, 120);
    if (D.t > 1.1) { const k2 = Math.min(1, (D.t - 1.1) * 4); const w = hs.length > 1 ? VW * 0.38 : VW * 0.62; hs.forEach((h, i) => band(ART.img['eyes_' + h.id], -w + w * k2 + i * (w + 8), 300, w, 120)); }
    g.globalAlpha = 1;
  }
  if (D && !D.res && D.t < D.cue) { const a = 0.5 + 0.5 * Math.sin(t * 3); g.globalAlpha = a; text('DON\'T SHOOT TILL DRAW!', VW / 2, VH - 64, 10, '#ffd36b'); g.globalAlpha = 1; }
  // 3... 2... 1...
  if (D && !D.res && bf.countN > 0) {
    const k = bf.countT; const s = 1 + Math.max(0, k - 0.55) * 2.2;
    g.save(); g.translate(VW / 2, 176); g.scale(s, s); g.globalAlpha = Math.min(1, k * 4); text(String(bf.countN), 0, 0, 72, '#ffd36b', 'center', '#1a0d14'); g.restore(); g.globalAlpha = 1;
  }
  // DRAW!
  if (bf.drawT > 0) {
    const k = bf.drawT; const s = 1 + Math.max(0, k - 0.6) * 1.5;
    g.save(); g.translate(VW / 2, 250); g.scale(s, s); text(bf.drawText, 0, 0, 64, Math.floor(t * 16) % 2 ? '#ff3a2a' : '#ffd36b', 'center', '#1a0d14'); g.restore();
    if (D) text('FIRE!', VW / 2, 300, 14, '#fff');
  }
  // 10. the WANTED poster, stamped
  const Fi = bf.finish; const post = ART.img.gpost;
  if (Fi && Fi.t > 1.6 && post) {
    const k = Math.min(1, (Fi.t - 1.6) * 3); const ease = 1 - Math.pow(1 - k, 3);
    const w = 220, h = post.height * w / post.width; const x = VW / 2 - w / 2, y = -h + (150 + h) * ease - 40;
    g.save(); g.translate(VW / 2, y + h / 2); g.rotate(-0.04); g.drawImage(post, -w / 2, -h / 2, w, h);
    if (Fi.stamped) {
      const sk = Math.min(1, (Fi.t - 2.7) * 6); const ss = 1.8 - 0.8 * sk;
      g.save(); g.rotate(-0.25); g.scale(ss, ss); g.globalAlpha = sk;
      g.strokeStyle = '#c0182a'; g.lineWidth = 5; g.strokeRect(-104, -28, 208, 56);
      text('COLLECTED', 0, -4, 20, '#d0202a', 'center', 'rgba(0,0,0,0)'); text('$5,000', 0, 18, 12, '#d0202a', 'center', 'rgba(0,0,0,0)');
      g.restore();
    }
    g.restore(); void x;
    if (Fi.stamped && Fi.bonus) text('PARTNERS\' BONUS  $2,000 EACH', VW / 2, y + h + 30, 11, '#7affb0');
  }
  // fade to black
  if (bf.fade > 0) { g.fillStyle = `rgba(0,0,0,${bf.fade})`; g.fillRect(0, 0, VW, VH); }
}
