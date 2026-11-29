// The look of the horse ride and the train chase: deep parallax (far mesas, mid buttes, foreground brush), the light going from
// sunset into dusk, set pieces passing by (a homestead, a little station with folk waving, a trestle over a canyon, a tunnel)
// and rail detail (blurred sleepers, wheel sparks on the curves, telegraph poles whipping past in front).
import { ART } from './assets';
import { GROUND } from './level';
import { drawFrame } from './sprites';
import type { Game } from './game';
import type { BossFight } from './boss';

const VW = 960, VH = 540;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const GAUNTLET = 6;
const RIDE_LEN = 24;

export type PieceKind = 'homestead' | 'station' | 'bridge' | 'tunnel';
// x0/x1 in "ground" units: screen x = x - off * par
export interface Piece { kind: PieceKind; x0: number; x1: number; par: number }

export class Scenery {
  dusk = 0; pieces: Piece[] = []; done = new Set<string>(); curveT = 0; curveIn = 7; sparkAcc = 0;
  stars: [number, number, number][] = [];
  constructor() { for (let i = 0; i < 70; i++) this.stars.push([Math.random() * VW, Math.random() * 230, Math.random()]); }
}

// how far the ground has moved under the camera (the chase train sits still in the world, the land streams past)
export function groundOff(gm: Game): number {
  const bf = gm.bf; if (!bf) return gm.camX;
  if (bf.ride) return bf.ride.scroll;
  if (bf.chase) return gm.camX + bf.chase.scroll;
  return gm.camX;
}
function sx(p: Piece, off: number, x: number) { return x - off * p.par; }
function place(S: Scenery, gm: Game, kind: PieceKind, len: number, par: number) {
  if (S.done.has(kind)) return; S.done.add(kind);
  const off = groundOff(gm); const x0 = off * par + VW + 160;
  S.pieces.push({ kind, x0, x1: x0 + len, par });
}
export function tunnelAt(gm: Game, x: number): number {
  // 0..1: how deep in the tunnel this screen x is (feathered at the mouths)
  const S = gm.bf?.scen; if (!S) return 0; const off = groundOff(gm);
  for (const p of S.pieces) if (p.kind === 'tunnel') {
    const a = sx(p, off, p.x0), b = sx(p, off, p.x1);
    if (x > a && x < b) return clamp(Math.min(x - a, b - x) / 140, 0, 1);
  }
  return 0;
}

// ------------------------------------------------------------ per frame
export function updScenery(bf: BossFight, dt: number) {
  const S = bf.scen, gm = bf.g;
  let target = S.dusk;
  if (bf.ride) target = 0.04 + 0.3 * clamp(bf.ride.t / RIDE_LEN, 0, 1);
  else if (bf.chase) target = bf.carsDone || bf.stage === 'laststop' ? 1 : 0.36 + 0.52 * clamp(bf.chase.gate / GAUNTLET, 0, 1);
  S.dusk += (target - S.dusk) * Math.min(1, dt * 0.5);
  const off = groundOff(gm);
  if (bf.ride) {
    if (bf.ride.t > 7.5) place(S, gm, 'homestead', 420, 0.55);
  } else if (bf.chase) {
    const C = bf.chase; const cleared = C.lock ? C.gate - 1 : C.gate;
    if (bf.stage === 'chase' && !bf.carsDone) {
      if (cleared >= 1 && C.t > 1) place(S, gm, 'station', 760, 0.8);
      if (cleared >= 3) place(S, gm, 'bridge', 2300, 1);
      if (cleared >= 5) place(S, gm, 'tunnel', 2600, 1);
    }
    // wheel sparks: a few all the time, a shower on the curves
    S.curveIn -= dt; if (S.curveIn <= 0) { S.curveT = rnd(1.4, 2.2); S.curveIn = rnd(7, 11); }
    S.curveT = Math.max(0, S.curveT - dt);
    S.sparkAcc += dt * (S.curveT > 0 ? 70 : 5);
    while (S.sparkAcc >= 1) {
      S.sparkAcc -= 1;
      const vis = C.cars.filter((c) => c.x + c.w > gm.camX - 20 && c.x < gm.camX + VW + 20); if (!vis.length) break;
      const c = vis[Math.floor(Math.random() * vis.length)]; const wx = c.x + c.w * (Math.random() < 0.5 ? 0.16 : 0.84) + rnd(-26, 26);
      gm.parts.push({ x: wx, y: GROUND - 8, vx: -rnd(160, 460), vy: -rnd(40, 200), life: rnd(0.18, 0.4), max: 0.4, kind: 'spark', s: 2, g: 900 });
    }
  }
  S.pieces = S.pieces.filter((p) => sx(p, off, p.x1) > -700);
}

// ------------------------------------------------------------ helpers
// a long strip from the 'strips' sheet, tiled across the screen with every other copy mirrored so the seams meet
function strip(g: CanvasRenderingContext2D, fr: number, par: number, off: number, base: number, scale: number, alpha = 1) {
  const at = ART.atlas.strips; if (!at) return false;
  const [fx, fy, w, h] = at.frames[fr]; const W = w * scale, H = h * scale;
  const o = (off * par) % (W * 2); g.globalAlpha = alpha;
  for (let k = -1; k * W - o < VW + W; k++) {
    const x = k * W - o; if (x + W < 0) continue;
    if (k & 1) { g.save(); g.translate(x + W, base - H); g.scale(-1, 1); g.drawImage(at.img, fx, fy, w, h, 0, 0, W + 0.5, H); g.restore(); }
    else g.drawImage(at.img, fx, fy, w, h, x, base - H, W + 0.5, H);
  }
  g.globalAlpha = 1; return true;
}
function lerpCol(a: number[], b: number[], k: number) { return a.map((v, i) => Math.round(v + (b[i] - v) * k)); }

// ------------------------------------------------------------ behind the action
export function drawSceneryBack(g: CanvasRenderingContext2D, gm: Game, t: number) {
  const bf = gm.bf; if (!bf) return; const S = bf.scen; const off = groundOff(gm); const d = S.dusk;
  // dusk creeping down the sky, the first stars coming out
  if (d > 0.02) {
    const gr = g.createLinearGradient(0, 0, 0, GROUND - 60);
    gr.addColorStop(0, `rgba(34,16,62,${0.92 * d})`); gr.addColorStop(0.55, `rgba(70,30,90,${0.6 * d})`); gr.addColorStop(1, `rgba(120,50,90,${0.25 * d})`);
    g.fillStyle = gr; g.fillRect(0, 0, VW, GROUND);
    const sa = clamp((d - 0.35) / 0.5, 0, 1);
    if (sa > 0) for (const [x, y, k] of S.stars) { const tw = 0.6 + 0.4 * Math.sin(t * (1.5 + k * 3) + k * 20); g.globalAlpha = sa * tw * (1 - y / 260); g.fillStyle = k > 0.85 ? '#ffe9b0' : '#f4f0ff'; const r = k > 0.85 ? 1.8 : 1.1; g.fillRect(((x - off * 0.02) % VW + VW) % VW, y, r, r); }
    g.globalAlpha = 1;
  }
  // far mesas, then the mid-distance buttes and cacti
  strip(g, 0, 0.16, off, GROUND - 40, 1.3, 0.95);
  strip(g, 1, 0.42, off, GROUND - 4, 1.1);
  for (const p of S.pieces) if (p.par < 1) drawPiece(g, gm, p, off, t);
  // over the trestle the land behind falls away into the canyon
  for (const p of S.pieces) if (p.kind === 'bridge') {
    const a = sx(p, off, p.x0), b = sx(p, off, p.x1); if (b < -200 || a > VW + 200) continue;
    const gr = g.createLinearGradient(0, GROUND - 150, 0, GROUND); gr.addColorStop(0, 'rgba(110,60,80,0)'); gr.addColorStop(0.35, 'rgba(96,48,70,0.85)'); gr.addColorStop(1, '#3a2034');
    g.fillStyle = gr; g.beginPath(); g.moveTo(a - 60, GROUND); g.lineTo(a + 40, GROUND - 150); g.lineTo(b - 40, GROUND - 150); g.lineTo(b + 60, GROUND); g.fill();
    // the far canyon wall, banded rock catching the last light
    g.fillStyle = 'rgba(150,70,60,0.55)'; for (let i = 0; i < 3; i++) { const y = GROUND - 70 + i * 22; g.fillRect(Math.max(a + 40, -10), y, Math.min(b - 40, VW + 10) - Math.max(a + 40, -10), 3); }
  }
  // the telegraph line running beside the track, far side
  g.strokeStyle = 'rgba(50,20,36,0.75)'; g.lineWidth = 3; const pOff = off * 0.7;
  for (let k = Math.floor(pOff / 380) - 1; k <= Math.floor((pOff + VW) / 380) + 1; k++) { const x = k * 380 - pOff + 40; g.beginPath(); g.moveTo(x, GROUND - 20); g.lineTo(x, GROUND - 200); g.moveTo(x - 18, GROUND - 188); g.lineTo(x + 18, GROUND - 188); g.stroke(); }
  g.lineWidth = 1.2; g.beginPath();
  for (let k = Math.floor(pOff / 380) - 1; k <= Math.floor((pOff + VW) / 380) + 1; k++) { const x = k * 380 - pOff + 40; g.moveTo(x - 16, GROUND - 186); g.quadraticCurveTo(x + 174, GROUND - 168, x + 364, GROUND - 186); }
  g.stroke();
  // the tunnel's mountain and its dark insides
  for (const p of S.pieces) if (p.kind === 'tunnel') drawTunnelBack(g, p, off, t);
}
function drawPiece(g: CanvasRenderingContext2D, gm: Game, p: Piece, off: number, t: number) {
  const sp = ART.atlas.setpieces; const x0 = sx(p, off, p.x0), x1 = sx(p, off, p.x1); if (x1 < -200 || x0 > VW + 200) return;
  if (p.kind === 'homestead') {
    // a lonely homestead out across the flats: water tower and windmill
    if (sp) drawFrame(g, sp, 2, (x0 + x1) / 2, GROUND - 16, false, 150 / sp.frames[2][3]);
    return;
  }
  if (p.kind === 'station') {
    // a little halt up on the embankment behind the line, folk on the platform waving their hats as the express goes by
    const base = GROUND - 182; const cx = (x0 + x1) / 2;
    g.fillStyle = '#7a4a34'; g.beginPath(); g.moveTo(x0 - 160, GROUND - 40); g.quadraticCurveTo(x0 - 40, base, x0 + 40, base + 2); g.lineTo(x1 - 40, base + 2); g.quadraticCurveTo(x1 + 40, base, x1 + 160, GROUND - 40); g.lineTo(x1 + 160, GROUND); g.lineTo(x0 - 160, GROUND); g.fill();
    g.fillStyle = 'rgba(255,190,120,0.25)'; g.fillRect(x0 + 40, base, x1 - x0 - 80, 3);
    const ss = 190 / (sp ? sp.frames[0][3] : 190), deck = base + 4 - 27 * ss;
    if (sp) {
      drawFrame(g, sp, 0, cx, base + 4, false, ss);
      g.font = `7px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3a1a10'; g.fillText('DRY FORK', cx + 98 * ss, base + 4 - 85 * ss);
    }
    const fo = ART.atlas.folk;
    if (fo) for (let i = 0; i < 4; i++) {
      const kind = i % 3; const fx = cx - 170 * ss + i * 110 * ss; const hop = Math.max(0, Math.sin(t * 7 + i * 1.9)) * 5;
      drawFrame(g, fo, kind * 6, fx, deck - hop, i % 2 === 0, 0.62);
      // a waving hand / hat
      const ax = fx + (i % 2 === 0 ? -10 : 10), ay = deck - 54 - hop; const wv = Math.sin(t * 12 + i) * 7;
      g.strokeStyle = '#3a2016'; g.lineWidth = 3; g.beginPath(); g.moveTo(ax, ay + 14); g.lineTo(ax + wv, ay - 6); g.stroke();
      g.fillStyle = i === 1 ? '#5a3020' : '#f0c8a0'; if (i === 1) g.fillRect(ax + wv - 7, ay - 11, 14, 5); else { g.beginPath(); g.arc(ax + wv, ay - 7, 3, 0, Math.PI * 2); g.fill(); }
    }
  }
}
function drawTunnelBack(g: CanvasRenderingContext2D, p: Piece, off: number, t: number) {
  const a = sx(p, off, p.x0), b = sx(p, off, p.x1); if (b < -500 || a > VW + 500) return;
  // the mountain the line bores through
  g.fillStyle = '#5a2c26'; g.beginPath(); g.moveTo(a - 520, GROUND - 20); g.quadraticCurveTo(a - 300, GROUND - 160, a - 120, 60); g.lineTo(a - 60, -20); g.lineTo(b + 60, -20); g.lineTo(b + 120, 60); g.quadraticCurveTo(b + 300, GROUND - 160, b + 520, GROUND - 20); g.fill();
  g.fillStyle = 'rgba(255,150,90,0.18)'; g.beginPath(); g.moveTo(a - 520, GROUND - 20); g.quadraticCurveTo(a - 300, GROUND - 160, a - 120, 60); g.lineTo(a - 100, 60); g.quadraticCurveTo(a - 290, GROUND - 150, a - 500, GROUND - 20); g.fill();
  // inside: dark rock with timber ribs streaming past and the odd lantern
  const L = Math.max(a, -10), R = Math.min(b, VW + 10);
  if (R > L) {
    g.fillStyle = '#160c0e'; g.fillRect(L, 0, R - L, GROUND);
    for (let x = a + 60; x < b - 40; x += 170) {
      if (x < -40 || x > VW + 40) continue;
      g.fillStyle = '#2e1a12'; g.fillRect(x - 9, 40, 18, GROUND - 40); g.fillRect(x - 70, 40, 140, 16);
      g.fillStyle = '#4a2c1a'; g.fillRect(x - 9, 40, 4, GROUND - 40);
    }
    g.fillStyle = '#0c0608'; g.fillRect(L, 0, R - L, 40);
  }
  // the timber portal at each mouth
  for (const x of [a, b]) {
    if (x < -60 || x > VW + 60) continue;
    g.fillStyle = '#3a2216'; g.fillRect(x - 14, 20, 28, GROUND - 20); g.fillStyle = '#6a4228'; g.fillRect(x - 14, 20, 6, GROUND - 20);
    g.fillStyle = '#3a2216'; g.fillRect(x - 40, 14, 80, 18);
  }
}

// lantern spots inside the tunnel (screen space), shared by the back drawing and the darkness
function tunnelLamps(p: Piece, off: number): number[] {
  const a = sx(p, off, p.x0), b = sx(p, off, p.x1); const out: number[] = [];
  let i = 0; for (let x = a + 60; x < b - 40; x += 170, i++) if (i % 3 === 1 && x > -60 && x < VW + 60) out.push(x);
  return out;
}

// ------------------------------------------------------------ the chase ground under a trestle bridge
export function drawBridge(g: CanvasRenderingContext2D, gm: Game, t: number): [number, number] | null {
  const S = gm.bf?.scen; if (!S) return null; const off = groundOff(gm);
  const p = S.pieces.find((q) => q.kind === 'bridge'); if (!p) return null;
  const a = sx(p, off, p.x0), b = sx(p, off, p.x1); if (b < -300 || a > VW + 300) return null;
  const L = Math.max(a, 0), R = Math.min(b, VW);
  if (R > L) {
    // the drop: canyon air, the far wall, a ribbon of river far below
    const gr = g.createLinearGradient(0, GROUND - 6, 0, VH); gr.addColorStop(0, '#8a4a3a'); gr.addColorStop(0.5, '#4a2430'); gr.addColorStop(1, '#22142a');
    g.fillStyle = gr; g.fillRect(L, GROUND - 6, R - L, VH - GROUND + 6);
    g.fillStyle = '#3a6a8a'; g.fillRect(L, VH - 16, R - L, 16); g.fillStyle = 'rgba(220,240,255,0.55)';
    for (let k = Math.floor(off / 60); k < (off + VW) / 60 + 1; k++) { const x = k * 60 - off * 1.0 + ((k * 37) % 30); if (x > L && x < R - 14) g.fillRect(x, VH - 12 + ((k * 13) % 6), 14 + (k % 3) * 6, 2); }
    // the trestle's timber legs
    const sp = ART.atlas.setpieces;
    if (sp) {
      const f = sp.frames[1]; const sc = 160 / f[3] * 1.0; const W = f[2] * sc;
      g.save(); g.beginPath(); g.rect(L, GROUND - 8, R - L, VH); g.clip();
      for (let x = a; x < b; x += W) drawFrame(g, sp, 1, x + W / 2, GROUND - 8 + 160, false, sc);
      g.restore();
    } else {
      g.strokeStyle = '#3a2216'; g.lineWidth = 6;
      for (let x = a; x < b; x += 90) { if (x < -90 || x > VW + 90) continue; g.beginPath(); g.moveTo(x, GROUND); g.lineTo(x + 20, VH); g.moveTo(x + 90, GROUND); g.lineTo(x + 70, VH); g.moveTo(x, GROUND + 4); g.lineTo(x + 70, VH); g.moveTo(x + 90, GROUND + 4); g.lineTo(x + 20, VH); g.stroke(); }
    }
  }
  // the canyon's lips at each end
  const sp = ART.atlas.setpieces;
  for (const [x, flip] of [[a, false], [b, true]] as [number, boolean][]) {
    if (x < -260 || x > VW + 260) continue;
    if (sp) { const f = sp.frames[3], sc = 0.62, edge = (f[2] - f[4]) * sc; drawFrame(g, sp, 3, flip ? x + edge : x - edge, GROUND - 6 - 25 * sc + f[3] * sc, flip, sc); }
    else { g.fillStyle = '#7a3a26'; g.beginPath(); g.moveTo(x, GROUND - 4); g.lineTo(x + (flip ? 30 : -30), VH); g.lineTo(x + (flip ? 200 : -200), VH); g.lineTo(x + (flip ? 200 : -200), GROUND - 4); g.fill(); }
  }
  return [L, R];
}

// ------------------------------------------------------------ in front of the action
export function drawSceneryFront(g: CanvasRenderingContext2D, gm: Game, t: number) {
  const bf = gm.bf; if (!bf) return; const off = groundOff(gm);
  const bridge = bf.scen.pieces.find((p) => p.kind === 'bridge');
  // brush and boulders whipping past right in front (not over a canyon)
  if (bridge) {
    const a = sx(bridge, off, bridge.x0), b = sx(bridge, off, bridge.x1);
    g.save(); g.beginPath(); g.rect(-10, 0, Math.max(-10, a + 10), VH); g.rect(b - 10, 0, VW + 20 - (b - 10), VH); g.clip();
    strip(g, 2, 1.7, off, VH + 8, 0.75); g.restore();
  } else strip(g, 2, 1.7, off, VH + 8, 0.75);
  if (!bf.chase) return;
  // telegraph poles flashing by in the foreground, their shadows sweeping across the roofs
  const pOff = off * 1.9, gap = 1150;
  for (let k = Math.floor(pOff / gap) - 1; k <= Math.floor((pOff + VW) / gap) + 1; k++) {
    const x = k * gap - pOff + 300; if (x < -120 || x > VW + 120) continue;
    if (bf.scen.pieces.some((p) => (p.kind === 'bridge' || p.kind === 'tunnel') && x > sx(p, off, p.x0) - 60 && x < sx(p, off, p.x1) + 60)) continue;
    g.fillStyle = 'rgba(20,6,14,0.16)'; g.beginPath(); g.moveTo(x + 60, GROUND - 230); g.lineTo(x + 110, GROUND - 230); g.lineTo(x + 70, GROUND); g.lineTo(x + 20, GROUND); g.fill();
    g.fillStyle = '#1e0e10'; g.fillRect(x - 9, -10, 18, VH + 20); g.fillRect(x - 46, 34, 92, 10);
    g.fillStyle = '#4a2a1a'; g.fillRect(x - 9, -10, 4, VH + 20);
    g.fillStyle = '#c8d0d8'; for (const ix of [-38, -18, 18, 38]) g.fillRect(x + ix - 2, 28, 4, 6);
  }
}

// ------------------------------------------------------------ dusk light, lamps, and the dark of the tunnel
let dark: HTMLCanvasElement | null = null;
export function drawSceneryLight(g: CanvasRenderingContext2D, gm: Game, cam: number, t: number) {
  const bf = gm.bf; if (!bf) return; const S = bf.scen; const d = S.dusk; const off = groundOff(gm);
  // everything cools and dims as the sun goes
  if (d > 0.02) {
    const c = lerpCol([255, 255, 255], [150, 120, 190], d);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(0, 0, VW, VH); g.globalCompositeOperation = 'source-over';
  }
  // lamps on the train glow brighter as it darkens
  const lights: [number, number, number, number][] = []; // x, y, radius, strength
  const lit = clamp((d - 0.2) / 0.6, 0, 1);
  if (bf.chase) {
    for (const c of bf.chase.cars) {
      const x = c.x - cam; if (x > VW + 80 || x + c.w < -80) continue; const top = GROUND - 2 - c.h;
      if (c.civ >= 0) for (const p of c.pax) { if (p.hit > 0) continue; lights.push([(p.x0 + p.x1) / 2 - cam, (p.y0 + p.y1) / 2, 46, 0.55]); }
      else if (c.frame === 2) { for (const k of [0.234, 0.344, 0.454, 0.562, 0.672, 0.782]) lights.push([x + c.w * k, top + c.h * 0.42, 34, 0.5]); for (const k of [0.04, 0.96]) lights.push([x + c.w * k, top + c.h * 0.34, 26, 0.9]); }
      if (c.frame === 0) lights.push([x + c.w * 0.81, top + c.h * 0.31, 30, 1]);
    }
  }
  const tun = S.pieces.find((p) => p.kind === 'tunnel');
  if (tun) for (const x of tunnelLamps(tun, off)) lights.push([x, 120, 60, 1]);
  if (lights.length && (lit > 0 || tun)) {
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r, s] of lights) {
      const k = Math.max(lit, tunnelAt(gm, x)) * s * (0.85 + 0.15 * Math.sin(t * 9 + x)); if (k <= 0.01) continue;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,190,100,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }
  // the engine's headlamp throws a beam ahead down the line
  if (bf.chase && lit > 0) {
    const e = bf.chase.cars[bf.chase.cars.length - 1]; const x = e.x - cam + e.w * 0.81, y = GROUND - 2 - e.h + e.h * 0.31;
    if (x > -40 && x < VW + 40) { g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(x, 0, x + 420, 0); gr.addColorStop(0, `rgba(255,230,150,${0.35 * lit})`); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 420, y - 70); g.lineTo(x + 420, y + 90); g.lineTo(x, y + 8); g.fill(); g.globalCompositeOperation = 'source-over'; }
  }
  // the tunnel: near black, but the hunters, muzzle flashes and lanterns cut holes in it
  if (tun) {
    const a = sx(tun, off, tun.x0), b = sx(tun, off, tun.x1);
    if (b > 0 && a < VW) {
      if (!dark) { dark = document.createElement('canvas'); dark.width = VW; dark.height = VH; }
      const D = dark.getContext('2d')!; D.globalCompositeOperation = 'source-over'; D.clearRect(0, 0, VW, VH);
      const gr = D.createLinearGradient(a, 0, b, 0); const fa = 160 / Math.max(1, b - a);
      gr.addColorStop(0, 'rgba(6,2,10,0)'); gr.addColorStop(Math.min(0.49, fa), 'rgba(6,2,10,0.8)'); gr.addColorStop(Math.max(0.51, 1 - fa), 'rgba(6,2,10,0.8)'); gr.addColorStop(1, 'rgba(6,2,10,0)');
      D.fillStyle = gr; D.fillRect(Math.max(0, a), 0, Math.min(VW, b) - Math.max(0, a), VH);
      D.globalCompositeOperation = 'destination-out';
      const hole = (x: number, y: number, r: number, s: number) => { const h = D.createRadialGradient(x, y, 0, x, y, r); h.addColorStop(0, `rgba(0,0,0,${s})`); h.addColorStop(1, 'rgba(0,0,0,0)'); D.fillStyle = h; D.fillRect(x - r, y - r, r * 2, r * 2); };
      for (const h of gm.heroes) if (h.alive && !h.out) hole(h.x - cam, h.y - 70, 140, 0.95);
      for (const f of gm.foes) if (!f.dead) hole(f.x - cam, f.y - 60, 70, 0.4);
      for (const pt of gm.parts) if (pt.kind === 'flash') hole(pt.x - cam, pt.y, 170, 0.95);
      for (const bu of gm.bullets) hole(bu.x - cam, bu.y, 50, 0.6);
      for (const x of tunnelLamps(tun, off)) hole(x, 120, 110, 0.85);
      for (const c of bf.chase?.cars || []) if (c.frame === 2 && c.civ < 0) for (const k of [0.04, 0.96]) hole(c.x - cam + c.w * k, GROUND - 2 - c.h + c.h * 0.34, 70, 0.7);
      g.drawImage(dark, 0, 0);
    }
  }
}
