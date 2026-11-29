// Drawing for the Gideon showdown (boss.ts): his poses, wind-up tells, the water tower, the flood, the depot bell,
// the train-top chase, and the cut-scene overlays (letterbox, dialogue, duel close-ups, DRAW!, the WANTED poster).
import { ART, AtlasX } from './assets';
import { drawBridge } from './scenery';
import { drawFrame, drawFrameX, drawProp, PROP } from './sprites';
import { GROUND } from './level';
import type { Game, Foe } from './game';
import type { BossFight } from './boss';
import { BIND, bindName } from './input';
import type { Act, Kind } from './input';

const VW = 960, VH = 540;
const FLOOR = GROUND + 300; // the Silver Creek canyon floor (boss.ts CANYON_FLOOR)
type TextFn = (s: string, x: number, y: number, size?: number, col?: string, align?: CanvasTextAlign, outline?: string) => void;

// ---------------------------------------------------------------- Gideon's pose
export function bossLook(bf: BossFight | null, f: Foe): { at: AtlasX | undefined; fr: number; flip: boolean; sc?: number } {
  const old = ART.atlas.boss, b3 = ART.atlas.boss3; const A = f as any;
  // B3: thumbing fresh brass into the derringers (hat on, or hatless and tattered in his last stand)
  const rl = ART.atlas.b9;
  if (rl && bf && A.reload > 0 && f.state === 'act' && f.onGround && f.stun <= 0) {
    const late = A.reload < (A.reloadMax || 1.5) * 0.4;
    return { at: rl, fr: (bf.phase3 ? 2 : 0) + (late ? 1 : 0), flip: f.face < 0, sc: bf.phase3 ? 0.96 : 1 };
  }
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
    if (A.tellKind === 'shot' || A.tellKind === 'couple') {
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
  // B3: RELOADING, with the window running down; every hit counts double while it lasts
  if (A.reload > 0 && f.state === 'act' && !f.dead) {
    const k = A.reload / (A.reloadMax || 1.5); const x = f.x - cam, y = f.y - (bf.phase3 ? 146 : 168);
    const on = Math.floor(t * 8) % 2 === 0;
    g.fillStyle = 'rgba(20,8,14,0.8)'; g.fillRect(x - 46, y - 20, 92, 30);
    g.fillStyle = '#e8b04a'; g.fillRect(x - 46, y - 20, 92, 2);
    g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = on ? '#ffd36b' : '#fff4d0'; g.fillText('RELOADING', x, y - 9);
    g.fillStyle = '#3a2018'; g.fillRect(x - 38, y + 1, 76, 5); g.fillStyle = '#ffd36b'; g.fillRect(x - 38, y + 1, 76 * k, 5);
    g.fillStyle = '#7affb0'; g.font = '7px "Press Start 2P", monospace'; g.fillText('x2 DAMAGE', x, y + 17);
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
  // B9: the broken Silver Creek bridge coming up ahead of the runaway engine
  const bk = brokenAt(gm, cam); const deck = bk === null ? VW + 100 : bk - BK_DECK;
  if (bk !== null) drawBroken(g, bk, off);
  g.save(); g.beginPath(); g.rect(0, 0, Math.max(0, Math.min(VW, deck + 24)), VH); g.clip();
  // ballast (or the bridge deck), then sleepers smeared by the speed, then the rails
  g.fillStyle = '#6a4a3a'; g.fillRect(0, GROUND - 6, VW, 20);
  if (br) { g.fillStyle = '#4a2c1c'; g.fillRect(br[0], GROUND - 6, br[1] - br[0], 14); g.fillStyle = '#7a5032'; g.fillRect(br[0], GROUND - 6, br[1] - br[0], 3); }
  const so = off % 26;
  for (const [dx, a] of [[0, 1], [7, 0.35], [14, 0.18]] as [number, number][]) { g.globalAlpha = a; g.fillStyle = '#3a2216'; for (let x = -so + dx; x < VW; x += 26) g.fillRect(x, GROUND - 4, 14, 14); }
  g.globalAlpha = 1; g.fillStyle = 'rgba(160,120,90,0.35)'; for (let x = -so; x < VW; x += 26) g.fillRect(x, GROUND - 4, 14, 2);
  g.fillStyle = '#a8a8b8'; g.fillRect(0, GROUND - 5, VW, 3); g.fillStyle = '#505060'; g.fillRect(0, GROUND - 2, VW, 2);
  g.restore();
  if (bk !== null) drawBrokenEnd(g, bk);
  // fence posts whipping by up front (none over the canyon)
  g.fillStyle = '#4a2a18'; for (let k = Math.floor((off * 1.4) / 300) - 1; k < (off * 1.4 + VW) / 300 + 1; k++) { const x = k * 300 - off * 1.4; if (br && x > br[0] - 10 && x < br[1]) continue; if (bk !== null && x > bk - BK_LEN - 10) continue; g.fillRect(x, GROUND + 30, 7, 46); }
}
export function drawChaseTrain(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const C = gm.bf?.chase; const at = ART.atlas.train; if (!C || !at) return;
  const s = 212 / at.frames[0][3];
  const cut = gm.bf?.cutAt || 0; const bk = brokenAt(gm, cam); const Rn = gm.bf?.run;
  C.cars.forEach((c, i) => {
    const x = c.x - cam; if (c.gone || x > VW + 20 || x + c.w < -20) return;
    // B9: over the broken end the cars nose down into the canyon one after another
    const over = bk !== null && Rn && (Rn.ph === 'bail' || Rn.ph === 'crash') ? x + c.w - bk : 0;
    let tilted = false;
    // the engine goes over in painted frames: tipping on the edge here, then falling free (drawWreck)
    const cr = ART.atlas.crash;
    if (cr && i === C.cars.length - 1 && over > 0) {
      if (Rn!.eg) return;
      if (over > c.w * 0.12) {
        const ang = Math.min(0.3, ((over - c.w * 0.12) / (c.w * 0.43)) * 0.3);
        g.save(); g.translate(bk!, GROUND); g.rotate(ang); g.translate(-bk!, -GROUND);
        drawFrame(g, cr, 0, x + c.w / 2, GROUND - 2, false, c.w / cr.frames[0][2]); g.restore(); return;
      }
    }
    if (over > 0) {
      const ang = Math.min(1.35, over / (c.w * 0.7)) * 0.95, drop = Math.max(0, over - c.w) * 1.6;
      if (c.landed || GROUND + drop > FLOOR + 40) return;
      g.save(); g.translate(bk!, GROUND); g.rotate(ang); g.translate(-bk!, -GROUND + drop); tilted = true;
    }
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
    // the coupling bar to the car behind (shot through where Gideon cut the train: a stub either side)
    g.fillStyle = '#2a1a14';
    if (i > 0 && i === cut) { g.fillRect(x - 12, GROUND - 32, 14, 6); g.fillStyle = '#c8a060'; g.fillRect(x - 13, GROUND - 31, 2, 4); }
    else if (i > 0) g.fillRect(x - 36, GROUND - 32, 38, 6);
    if (i === cut - 1) { g.fillRect(x + c.w - 2, GROUND - 32, 12, 6); g.fillStyle = '#c8a060'; g.fillRect(x + c.w + 9, GROUND - 31, 2, 4); }
    if (tilted) g.restore();
  });
}

// ---------------------------------------------------------------- B9: the broken bridge at Silver Creek
const BK_SC = 0.45, BK_DECK = 367, BK_LEN = 900; // painted piece scale; its unbroken deck runs this far left of the break; the canyon opens this far back
export function brokenAt(gm: Game, cam: number): number | null {
  const bf = gm.bf, Rn = bf?.run; if (!bf || !Rn || Rn.ph === 'wait' || Rn.ph === 'end') return null;
  const x = bf.breakX() - cam; return x < VW + BK_LEN + 200 ? x : null;
}
function drawBroken(g: CanvasRenderingContext2D, bk: number, off: number) {
  const L = Math.max(0, bk - BK_LEN), R = VW; if (L >= R) return;
  // the land under the track, for when the camera drops into the canyon
  if (L > 0) { g.fillStyle = '#3a2228'; g.fillRect(0, VH - 4, L, FLOOR + 420 - VH); }
  // the drop: canyon air down to the floor far below, the far wall in bands of rock, a ribbon of river at the bottom
  const gr = g.createLinearGradient(0, GROUND - 6, 0, FLOOR); gr.addColorStop(0, '#7a3c38'); gr.addColorStop(0.4, '#4a2230'); gr.addColorStop(1, '#1e0e1c');
  g.fillStyle = gr; g.fillRect(L, GROUND - 6, R - L, FLOOR - GROUND + 6);
  // the far wall of the canyon: a jagged shelf of rock part way down, darker below
  const o2 = off * 0.85; g.fillStyle = 'rgba(28,10,22,0.55)'; g.beginPath(); g.moveTo(L, FLOOR);
  for (let k = Math.floor((o2 + L) / 46) - 1; k < (o2 + R) / 46 + 2; k++) { const x = k * 46 - o2; const n = ((k * 73) % 37) + ((k * 29) % 23); g.lineTo(Math.max(L, Math.min(R, x)), GROUND + 70 + n * 1.6); }
  g.lineTo(R, FLOOR); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(190,90,70,0.35)'; g.lineWidth = 2; g.beginPath();
  for (let k = Math.floor((o2 + L) / 46) - 1; k < (o2 + R) / 46 + 2; k++) { const x = k * 46 - o2; if (x < L || x > R) continue; const n = ((k * 73) % 37) + ((k * 29) % 23); if (x - 46 >= L) g.lineTo(x, GROUND + 70 + n * 1.6); else g.moveTo(x, GROUND + 70 + n * 1.6); }
  g.stroke();
  g.fillStyle = 'rgba(30,10,24,0.32)';
  for (let j = 0; j < 8; j++) { const y = GROUND + 34 + j * 42; for (let k = Math.floor((off * 0.8) / 170) - 1; k < (off * 0.8 + VW) / 170 + 1; k++) { const x = k * 170 - off * 0.8 + ((k * 53 + j * 31) % 70); if (x + 120 > L && x < R) g.fillRect(Math.max(L, x), y + ((k + j) % 3) * 4, 60 + ((k * 7 + j * 13) % 70), 3); } }
  g.fillStyle = '#2a1820'; g.fillRect(L, FLOOR, R - L, 420);
  g.fillStyle = '#3a6a8a'; g.fillRect(L, FLOOR - 14, R - L, 14); g.fillStyle = 'rgba(220,240,255,0.5)';
  for (let k = Math.floor(off / 60); k < (off + VW) / 60 + 1; k++) { const x = k * 60 - off + ((k * 37) % 30); if (x > L && x < R - 14) g.fillRect(x, FLOOR - 10 + ((k * 13) % 5), 14 + (k % 3) * 6, 2); }
  // boulders on the canyon floor
  g.fillStyle = '#4a2a28'; for (let k = Math.floor(off / 140) - 1; k < (off + VW) / 140 + 1; k++) { const x = k * 140 - off + ((k * 61) % 80); if (x > L + 20 && x < R) { const r = 10 + ((k * 17) % 16); g.beginPath(); g.ellipse(x, FLOOR - 12, r * 1.5, r, 0, Math.PI, 0); g.fill(); } }
  // the near canyon lip, then the intact trestle under the deck (legs right down to the floor) up to the painted broken end
  g.fillStyle = '#6a3a22'; g.beginPath(); g.moveTo(bk - BK_LEN - 30, GROUND - 6); g.lineTo(bk - BK_LEN + 40, GROUND - 6); g.lineTo(bk - BK_LEN - 10, FLOOR + 420); g.lineTo(bk - BK_LEN - 60, FLOOR + 420); g.fill();
  const sp = ART.atlas.setpieces;
  if (sp) {
    const f = sp.frames[1]; const sc = 160 / f[3]; const W = f[2] * sc; const a = bk - BK_LEN + 20, b = bk - BK_DECK + 30;
    g.save(); g.beginPath(); g.rect(Math.max(0, a), GROUND - 8, Math.max(0, b - Math.max(0, a)), FLOOR - GROUND - 4); g.clip();
    for (let y = GROUND - 8 + 160; y < FLOOR + 160; y += 150) for (let x = a; x < b; x += W) drawFrame(g, sp, 1, x + W / 2, y, false, sc);
    g.restore();
  }
}
function drawBrokenEnd(g: CanvasRenderingContext2D, bk: number) {
  const at = ART.atlas.b9big; const left = bk - BK_DECK;
  if (at) { const f = at.frames[3]; drawFrame(g, at, 3, left + f[4] * BK_SC, GROUND - 8 + f[3] * BK_SC, false, BK_SC); return; }
  g.fillStyle = '#4a2c1c'; g.fillRect(left, GROUND - 6, BK_DECK, 14); g.fillStyle = '#a8a8b8'; g.fillRect(left, GROUND - 5, BK_DECK, 3);
}
// B9: the engine falling into the canyon, the fireball climbing out over the rim, the smoke column, the fire glow on the walls
export function drawWreck(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number, front: boolean) {
  const bf = gm.bf, Rn = bf?.run, ca = ART.atlas.crash, C = bf?.chase; if (!bf || !Rn || !Rn.eg || !ca || !C) return;
  const E = Rn.eg; const eng = C.cars[C.cars.length - 1]; const k = eng.w / ca.frames[0][2];
  const x = bf.breakX() + E.dx - cam;
  if (!front) {
    if (!E.hit) {
      // nose first, then straight down, then over onto her back
      const fr = E.t < 0.2 ? 1 : E.t < 0.46 ? 2 : 3; const rot = fr === 1 ? Math.min(0.15, E.t * 0.6) : fr === 3 ? Math.min(0.2, (E.t - 0.46) * 0.5) : 0;
      const f = ca.frames[fr]; drawFrameX(g, ca, fr, x, E.y + f[3] * k * 0.5, false, k, k, rot, 1, f[3] * k * 0.5); return;
    }
    const h = E.hit;
    // the smoke column: dark against the dusk sky, growing and leaning with the wind
    if (h > 0.3) { const a = Math.min(0.95, (h - 0.3) * 1.4); const s = Math.min(1.45, 0.9 + h * 0.16) * k; g.globalAlpha = a; drawFrameX(g, ca, 5, x + h * 8, FLOOR + 30, false, s * (1 + Math.sin(t * 2) * 0.02), s, 0.04, 1); g.globalAlpha = 1; }
    // what's left of her, burning on the canyon floor
    drawFrameX(g, ca, 3, x, FLOOR + 6, false, k * 0.95, k * 0.82, 0.08, 1);
    g.fillStyle = 'rgba(20,6,10,0.35)'; g.beginPath(); g.ellipse(x, FLOOR - 4, 190 * k, 22, 0, 0, Math.PI * 2); g.fill();
    return;
  }
  if (!E.hit) return;
  const h = E.hit;
  // the fireball rises up out of the canyon and over the rim
  if (h < 2.1) {
    const grow = Math.min(1, h / 0.45); const s = (0.45 + grow * 0.5) * k; const lift = Math.min(1, h / 1.1) * 260;
    const a = h < 1.3 ? 1 : Math.max(0, 1 - (h - 1.3) / 0.8);
    g.globalAlpha = a; drawFrameX(g, ca, 4, x, FLOOR + 40 - lift, false, s, s, Math.sin(t * 7) * 0.02, 1); g.globalAlpha = 1;
  }
  // fire glow on the canyon walls and up the rim, flickering
  const glow = (h < 0.5 ? 1 : Math.max(0.35, 1 - (h - 0.5) * 0.25)) * (0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7));
  g.globalCompositeOperation = 'lighter';
  const R1 = 560; const gr = g.createRadialGradient(x, FLOOR - 120, 20, x, FLOOR - 120, R1);
  gr.addColorStop(0, `rgba(255,170,70,${0.55 * glow})`); gr.addColorStop(0.5, `rgba(255,100,40,${0.22 * glow})`); gr.addColorStop(1, 'rgba(255,80,30,0)');
  g.fillStyle = gr; g.fillRect(x - R1, FLOOR - 120 - R1, R1 * 2, R1 * 2);
  g.globalCompositeOperation = 'source-over';
}

// horses whose riders leapt onto the train, galloping on riderless and dropping back
export function drawLoose(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const bf = gm.bf, bo = ART.atlas.boarders; if (!bf || !bo || !bf.loose.length) return;
  for (const L of bf.loose) {
    const x = L.x - cam; if (x < -200 || x > VW + 200) continue;
    g.fillStyle = 'rgba(40,15,10,0.28)'; g.beginPath(); g.ellipse(x, GROUND + 2, 60, 5, 0, 0, Math.PI * 2); g.fill();
    drawFrame(g, bo, 4 + (Math.floor(t * 8 + L.x * 0.01) % 2), x, GROUND, false, 1, Math.min(1, (8 - L.t) * 2));
  }
}

// the controller / key name for an action on this player's device
function btn(devId: string, act: Act): string {
  if (devId === 'touch') return act === 'fire' ? 'FIRE' : act === 'jump' ? 'JUMP' : act === 'move' ? 'ROLL' : 'SPECIAL';
  const kind: Kind = devId === 'kbA' || devId === 'kbB' ? devId : 'pad';
  const b = (BIND[kind][act] || [])[0]; return b === undefined ? act.toUpperCase() : bindName(b);
}
const ACT_WORD: Record<string, string> = { fire: 'FIRE', jump: 'JUMP', move: 'ROLL' };
export function drawRunOverlay(g: CanvasRenderingContext2D, gm: Game, t: number, text: TextFn) {
  const bf = gm.bf, Rn = bf?.run; if (!bf || !Rn || Rn.ph === 'wait' || Rn.ph === 'end') return;
  // how far to the broken bridge
  if (Rn.ph !== 'crash' && Rn.ph !== 'stopped') {
    const D0 = 9600, k = Math.max(0, Math.min(1, 1 - Rn.R / D0)); const x0 = VW / 2 - 200, x1 = VW / 2 + 200, y = 70;
    g.fillStyle = 'rgba(20,8,14,0.75)'; g.fillRect(x0 - 16, y - 26, x1 - x0 + 32, 44);
    g.fillStyle = '#5a3a2a'; g.fillRect(x0, y, x1 - x0, 4); g.fillStyle = '#ff5a3a'; g.fillRect(x1 - 8, y - 8, 4, 20); g.fillRect(x1 - 1, y - 8, 4, 20);
    const ex = x0 + (x1 - 20 - x0) * k; g.fillStyle = '#ffd36b'; g.fillRect(ex - 10, y - 8, 20, 10); g.fillRect(ex + 4, y - 14, 4, 6);
    const yds = Math.max(0, Math.round(Rn.R / 8));
    const urgent = Rn.ph === 'late' || Rn.R < 3200;
    text('BRIDGE OUT  ' + yds + ' YDS', VW / 2, y - 13, 8, urgent && Math.floor(t * 8) % 2 ? '#ff5a3a' : '#ffd36b');
  }
  // the brake: a cut-in of the lever, the button to press, and the steps done so far
  const at = ART.atlas.b9big;
  if (Rn.ph === 'qte' || (Rn.ph === 'brake' && Rn.pt < 1.4)) {
    const h = Rn.hero; const k = Rn.ph === 'qte' ? Math.min(1, Rn.pt * 5) : Math.max(0, 1 - (Rn.pt - 1) * 2.5);
    const W = 486, H = 189, x = VW - (W + 30) * k, y = 110;
    if (at) { const fr = Rn.ph === 'brake' ? 2 : Rn.step >= 2 ? 1 : 0; const f = at.frames[fr]; const shake = Rn.slip > 0 ? Math.sin(t * 90) * 4 : 0; g.drawImage(at.img, f[0], f[1], f[2], f[3], x + shake, y, W, H); }
    else { g.fillStyle = '#3a2018'; g.fillRect(x, y, W, H); }
    g.fillStyle = '#e8b04a'; g.fillRect(x, y, W, 2); g.fillRect(x, y + H - 2, W, 2);
    if (Rn.ph === 'qte' && h) {
      const want = Rn.seq[Rn.step]; const lab = btn(h.devId, want);
      const bx = x + 70, by = y + H + 46; const pulse = 1 + Math.max(0, Math.sin(t * 14)) * 0.08;
      g.fillStyle = 'rgba(20,8,14,0.85)'; g.fillRect(bx - 60, by - 34, 330, 74);
      g.save(); g.translate(bx, by); g.scale(pulse, pulse);
      g.fillStyle = Rn.slip > 0 ? '#ff5a3a' : '#ffd36b'; g.beginPath(); g.arc(0, 0, 28, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#1a0d14'; g.lineWidth = 3; g.stroke(); g.restore();
      // the window running out round the button
      const kk = Math.max(0, Rn.win / Math.max(0.8, 1.15 - Rn.step * 0.08));
      g.strokeStyle = '#fff4d0'; g.lineWidth = 4; g.beginPath(); g.arc(bx, by, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kk); g.stroke();
      text(lab, bx, by + 4, lab.length > 3 ? 8 : 12, '#1a0d14');
      text('PRESS ' + ACT_WORD[want], bx + 140, by - 10, 10, '#fff');
      for (let i = 0; i < Rn.seq.length; i++) { g.fillStyle = i < Rn.step ? '#7affb0' : '#5a3a2a'; g.fillRect(bx + 70 + i * 34, by + 8, 26, 10); }
    }
  }
  if (Rn.ph === 'go' && Math.floor(t * 3) % 2 === 0) text('GET TO THE ENGINE CAB  >>', VW / 2, VH - 70, 12, '#ffd36b');
  if (Rn.ph === 'late') {
    const lab = gm.heroes.filter((h) => h.alive && !h.out && h.devId !== 'cpu').map((h) => btn(h.devId, 'jump')).filter((v, i, a) => a.indexOf(v) === i).join(' / ');
    const s = 1 + Math.max(0, Math.sin(t * 16)) * 0.1; g.save(); g.translate(VW / 2, VH - 110); g.scale(s, s);
    text('JUMP CLEAR!  ' + lab, 0, 0, 20, Math.floor(t * 10) % 2 ? '#ff5a3a' : '#ffd36b', 'center', '#1a0d14'); g.restore();
    text('THE LATER YOU JUMP, THE BIGGER THE BONUS', VW / 2, VH - 76, 8, '#fff');
  }
  // the crash: a white-hot flash as the engine hits the canyon floor
  if (Rn.flash > 0) { g.fillStyle = `rgba(255,240,210,${Rn.flash})`; g.fillRect(0, 0, VW, VH); }
  if (Rn.ph === 'crash' && Rn.pt > 0.6) { g.globalAlpha = Math.min(1, (Rn.pt - 0.6) * 2); text('THE 4:15 TOOK THE LONG WAY DOWN', VW / 2, 112, 14, '#ffd36b', 'center', '#1a0d14'); g.globalAlpha = 1; }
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
  drawRunOverlay(g, gm, t, text);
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
